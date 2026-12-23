/**
 * Medication for opioid use disorder at health centers: the one place the page at /health-centers/opioid-use-disorder/
 * and its downloads get a number from. Everything is counted when the site is built, from ClinX's copy of the reports
 * health centers file with HRSA (src/data/health-centers/records). The count of patients is question 1b of the Other
 * Data Elements form, read by src/lib/hc-care.ts, so this page and the care page cannot differ.
 *
 * The rules:
 *   1. A printed 0, a blank and a withheld count are three answers. "None" is a printed 0 and nothing else. A withheld
 *      count (1 to 15) means at least one patient; it is counted as that, is in no total of patients and is never guessed.
 *   2. HRSA changed the question about providers in 2022, 2023, 2024 and 2025. The question about patients has the same words
 *      in 2021 and 2022, and in 2023 and 2024, but from 2023 it points to the one about providers, so which patients count
 *      changed three times: in 2023, 2024 and 2025. The words of each year are checked below, and
 *      a year with other words, or a new year, stops the build until a person has read them (checkWords).
 *   3. The latest year is counted by itself. Over the years, the page says what holds under every wording, and gives the
 *      moves from one year to the next only beside what was new in the question.
 *   4. A state is shown by the patients page's own rule (STATE_RULE in src/lib/hc-patients.ts), asked of all patients in
 *      the first and the latest year. By the same rule, asked of patients on this medication, almost no state could show
 *      a count of them, so none is given.
 *   5. No health center is named, and no file lists the health centers.
 */
import { headerRows, linesOf, listByState, placeName, rawFile } from './hc-records';
import { careCenters, careDay, careYears, inYear, titleOf, type CareCenter, type CountCell } from './hc-care';
import { STATE_RULE, compare, largeEnough, lineOf } from './hc-patients';

export const OPIOID_PATH = '/health-centers/opioid-use-disorder/';
export const OPIOID_DATA = '/data/health-centers/opioid/';
export const OPIOID_NAME = 'Opioid use disorder';
/** The day HRSA's report files were copied: the day every figure here is from. */
export const opioidDay = careDay;

// ---------------------------------------------------------------------------------------------
// The words of the question

export const YEARS = [2021, 2022, 2023, 2024, 2025] as const;
/** What the question about prescribers must hold, and must not hold, in each year, for the page's account of it to be true. */
const WORDS: Record<(typeof YEARS)[number], { has: readonly string[]; not: readonly string[]; patients: string }> = {
  2021: { has: ['physicians, certified nurse practitioners, physician assistants, and certified nurse midwives', 'have obtained a Drug Addiction Treatment Act of 2000 (DATA) waiver'], not: ['buprenorphine'], patients: 'with a DATA waiver working on behalf of the health center' },
  2022: { has: ['physicians, certified nurse practitioners, physician assistants, and certified nurse midwives', 'have a Drug Addiction Treatment Act of 2000 (DATA) waiver', '(i.e., buprenorphine)'], not: ['have obtained'], patients: 'with a DATA waiver working on behalf of the health center' },
  2023: { has: ['How many providers, on-site or with whom the health center has contracts, treat', '(i.e., buprenorphine)'], not: ['waiver'], patients: 'from a provider accounted for in Question 1a' },
  2024: { has: ['How many providers, on-site or with whom the health center has contracts, treat', '(i.e., buprenorphine, methadone, naltrexone)'], not: ['waiver', 'eligible'], patients: 'from a provider accounted for in Question 1a' },
  2025: { has: ['How many providers, on-site or with whom the health center has contracts, are eligible to treat', '(i.e., buprenorphine, methadone, naltrexone)'], not: ['waiver'], patients: 'from a provider accounted for in Question 1a' },
};
/**
 * HRSA's two questions in one year, as its file of the reports prints them: the prescribers (1a) and the patients (1b).
 * The digit of a footnote, which the files of 2021 and 2022 print after "midwives,", is left out.
 */
export const questions = (year: number): { providers: string; patients: string } => ({ providers: titleOf('opioidProviders', year).replace(/(midwives,)\d /, '$1 '), patients: titleOf('opioid', year) });

const WAIVER = 'Doctors, nurse practitioners, physician assistants and nurse midwives who held a federal waiver';
/** Whose patients HRSA asked for in each year, in short: read from the two questions, whose words checkWords holds fixed. */
export const WHOSE: Readonly<Record<number, string>> = {
  2021: WAIVER,
  2022: WAIVER,
  2023: 'Providers who treat with buprenorphine. The question no longer names the waiver',
  2024: 'Providers who treat with buprenorphine, methadone or naltrexone',
  2025: 'Providers who are eligible to treat with one of the three',
};

let checked = false;
function checkWords(): void {
  if (checked) return;
  if (careYears().all.join() !== YEARS.join()) throw new Error('The records hold another year. Read the opioid question in its form before a figure stands beside the others (HRSA’s 2026 form moves it to question 14)');
  for (const year of YEARS) {
    const { providers, patients } = questions(year);
    const w = WORDS[year];
    if (!w.has.every((t) => providers.includes(t)) || w.not.some((t) => providers.includes(t)) || !patients.includes(w.patients)) throw new Error(`${year}: HRSA's opioid question has other words. Read them and rewrite /health-centers/opioid-use-disorder/`);
  }
  if (questions(2021).patients !== questions(2022).patients) throw new Error('The question on patients is no longer the same in 2021 and 2022');
  if (questions(2023).patients !== questions(2024).patients) throw new Error('The question on patients is no longer the same in 2023 and 2024');
  checked = true;
}

// ---------------------------------------------------------------------------------------------
// The cells

interface CenterFile {
  key: string;
  years: Record<string, { values: Record<string, string | null> }>;
}
/** A cell as it stands: a printed number, a withheld count, or no entry. */
type Got = number | 'withheld' | 'blank';
interface More {
  /** Question 1a. It counts clinicians, and HRSA prints it at any size; it is used in totals alone. */
  providers: number;
  /** Table 3B, line 8: all patients. */
  all: number;
  /** Table 4, line 12: patients aged 17 and under. */
  children: Got;
  /** Table 6A, line 19: patients with a diagnosis of a substance use disorder other than alcohol or tobacco. */
  drugs: Got;
  /** Table 6A, line 26c3, asked from 2025: the same count of patients a second time. */
  again: Got | undefined;
  rural: boolean;
}
const CELLS = {
  providers: ['tode_l1a_ca', 'How many '],
  all: ['t3b_l8_cd', 'Total Patients'],
  children: ['t4_l12_ca', 'TOTAL (Sum of Lines 7 + 8 + 9 +10 +11)'],
  drugs: ['t6a_l19_cb', 'Other substance-related disorders (excluding tobacco use disorders)'],
} as const;
const AGAIN = ['t6a_l26c3_cb', 'Medications for opioid use disorder (MOUD)'] as const;

function got(v: string | null | undefined, where: string): Got {
  if (v === null || v === '--') return 'withheld';
  if (v === '-') return 'blank';
  if (v === undefined || !/^\d+$/.test(v)) throw new Error(`${where} is "${String(v)}", which is not a count`);
  return Number(v);
}
let cache: Map<string, More> | undefined;
function more(): Map<string, More> {
  if (cache) return cache;
  checkWords();
  const { to } = careYears();
  const idOf = (year: number, [cell, title]: readonly [string, string]): string => {
    const line = linesOf(year).find((l) => l.uiid.toLowerCase() === cell);
    if (!line || !line.lineTitle.startsWith(title)) throw new Error(`${year}: ${cell} is ${line ? `now "${line.lineTitle}"` : 'missing'}`);
    return line.uiid;
  };
  const ids = new Map(YEARS.map((y) => [y as number, { providers: idOf(y, CELLS.providers), all: idOf(y, CELLS.all), children: idOf(y, CELLS.children), drugs: idOf(y, CELLS.drugs), again: y === to ? idOf(y, AGAIN) : undefined }]));
  const setting = new Map(headerRows().map((h) => [`${h.key}/${h.year}`, h.urbanRural]));
  const out = new Map<string, More>();
  for (const c of careCenters()) {
    const doc = JSON.parse(rawFile(`centers/${c.key}.json`)) as CenterFile;
    for (const { year } of c.years) {
      const where = `${c.key}/${year}`;
      const values = doc.years[year]!.values;
      const id = ids.get(year)!;
      const printed = (name: 'providers' | 'all'): number => {
        const v = got(values[id[name]], `${where}: ${id[name]}`);
        if (typeof v !== 'number') throw new Error(`${where}: ${id[name]} is ${v}, and it used to be printed for every health center`);
        return v;
      };
      const place = setting.get(where);
      if (place !== 'Rural' && place !== 'Urban') throw new Error(`${where}: HRSA calls it neither urban nor rural`);
      out.set(where, { providers: printed('providers'), all: printed('all'), children: got(values[id.children], where), drugs: got(values[id.drugs], where), again: id.again === undefined ? undefined : got(values[id.again], where), rural: place === 'Rural' });
    }
  }
  cache = out;
  return cache;
}
interface Report extends More {
  key: string;
  cell: CountCell;
}
/** The reports of one year, with the count of patients on this medication as the care page reads it. */
const reportsOf = (year: number, centers: readonly CareCenter[] = careCenters()): Report[] =>
  centers.flatMap((c) => {
    const y = inYear(c, year);
    if (!y) return [];
    if (y.opioid.answer === 'blank') throw new Error(`${c.key} in ${year} left the count blank. No health center used to: say on the page how blanks are counted`);
    return [{ key: c.key, cell: y.opioid, ...more().get(`${c.key}/${year}`)! }];
  });
const none = (r: { cell: CountCell }): boolean => r.cell.answer === 'none';
const sum = (list: readonly number[]): number => list.reduce((t, n) => t + n, 0);

// ---------------------------------------------------------------------------------------------
// Year by year

export interface OpioidYear {
  year: number;
  reports: number;
  /** A printed 0. */
  none: number;
  /** At least one patient: a printed count, or one of 1 to 15 that is withheld. */
  some: number;
  /** The printed counts added up. */
  patients: number;
  /** Clinicians counted under question 1a, and the health centers that reported none. */
  providers: number;
  noProviders: number;
}
export function opioidYears(): OpioidYear[] {
  return YEARS.map((year) => {
    const rows = reportsOf(year);
    return { year, reports: rows.length, none: rows.filter(none).length, some: rows.filter((r) => !none(r)).length, patients: sum(rows.map((r) => r.cell.n ?? 0)), providers: sum(rows.map((r) => r.providers)), noProviders: rows.filter((r) => r.providers === 0).length };
  });
}

export interface Step {
  from: number;
  to: number;
  /** Health centers that filed in both years. */
  both: number;
  /** From a printed 0 to at least one patient, and the other way round. */
  toSome: number;
  toNone: number;
  noneTwice: number;
  someTwice: number;
  /** Health centers with a printed number in both years (a 0 is one), and their patients. */
  printed: number;
  a: number;
  b: number;
  /** The same patients without the ten health centers whose counts moved the most. Used for the change alone. */
  rest: { a: number; b: number };
}
export function step(from: number, to: number): Step {
  const pairs = careCenters().flatMap((c) => {
    const [a, b] = [inYear(c, from)?.opioid, inYear(c, to)?.opioid];
    return a && b ? [{ a, b }] : [];
  });
  const number = (c: CountCell): number | undefined => (c.answer === 'none' ? 0 : c.n);
  const rows = pairs.map((p) => ({ a: number(p.a), b: number(p.b) })).filter((r): r is { a: number; b: number } => r.a !== undefined && r.b !== undefined).sort((x, y) => Math.abs(y.b - y.a) - Math.abs(x.b - x.a) || y.a - x.a);
  const rest = rows.slice(10);
  const count = (a: boolean, b: boolean): number => pairs.filter((p) => (p.a.answer === 'none') === a && (p.b.answer === 'none') === b).length;
  return { from, to, both: pairs.length, toSome: count(true, false), toNone: count(false, true), noneTwice: count(true, true), someTwice: count(false, false), printed: rows.length, a: sum(rows.map((r) => r.a)), b: sum(rows.map((r) => r.b)), rest: { a: sum(rest.map((r) => r.a)), b: sum(rest.map((r) => r.b)) } };
}
export const steps = (): Step[] => YEARS.slice(1).map((to) => step(to - 1, to));

export interface EveryYear {
  /** Health centers that filed in every year. */
  filed: number;
  none: number;
  some: number;
  /** A 0 in some years and patients in others; and those of them whose first patients are in the latest year. */
  mixed: number;
  onlyLatest: number;
}
/** What does not turn on the words: the health centers that gave the same answer in all five years. */
export function everyYear(centers: readonly CareCenter[] = careCenters()): EveryYear {
  const rows = centers.filter((c) => YEARS.every((y) => inYear(c, y))).map((c) => YEARS.map((y) => inYear(c, y)!.opioid.answer === 'none'));
  const [zero, some] = [rows.filter((r) => r.every(Boolean)).length, rows.filter((r) => !r.some(Boolean)).length];
  return { filed: rows.length, none: zero, some, mixed: rows.length - zero - some, onlyLatest: rows.filter((r) => r.slice(0, -1).every(Boolean) && !r[r.length - 1]).length };
}

// ---------------------------------------------------------------------------------------------
// The latest year by itself

export interface Latest {
  reports: number;
  none: number;
  some: number;
  /** Of those that reported 0: 16 or more patients with a drug diagnosis on Table 6A; children more than half of the patients; at least one clinician under question 1a. */
  drugs: number;
  children: number;
  withProviders: number;
  /** The second place HRSA asks for the count: the same printed number (0 is one), withheld in both, and a 0 beside a blank. */
  again: { same: number; withheld: number; blank: number };
  /** Printed patients, and how few health centers hold half of them. */
  patients: number;
  half: number;
  printed: number;
}
export function latest(): Latest {
  const rows = reportsOf(careYears().to);
  const zero = rows.filter(none);
  const again = { same: 0, withheld: 0, blank: 0 };
  for (const r of rows) {
    const first = r.cell.answer === 'small' ? 'withheld' : (r.cell.n ?? 0);
    if (first === r.again) again[first === 'withheld' ? 'withheld' : 'same'] += 1;
    else if (first === 0 && r.again === 'blank') again.blank += 1;
    else throw new Error(`${r.key}: the two counts of patients on opioid medication differ. The page says that none do`);
  }
  const counts = rows.flatMap((r) => r.cell.n ?? []).sort((a, b) => b - a);
  const patients = sum(counts);
  let [half, held] = [0, 0];
  while (held * 2 < patients) held += counts[half++]!;
  return {
    reports: rows.length, none: zero.length, some: rows.length - zero.length,
    drugs: zero.filter((r) => typeof r.drugs === 'number' && r.drugs > 0).length,
    children: zero.filter((r) => typeof r.children === 'number' && r.children * 2 > r.all).length,
    withProviders: zero.filter((r) => r.providers > 0).length,
    again, patients, half, printed: counts.length,
  };
}

export interface Place {
  kind: 'All' | 'Setting' | 'Patients of all kinds';
  name: string;
  reports: number;
  none: number;
  /** Patients of all kinds, at all of them and at those that reported 0. */
  all: number;
  allAtNone: number;
}
const SIZES: readonly { name: string; from: number; to: number }[] = [
  { name: 'Fewer than 10,000', from: 0, to: 10_000 },
  { name: '10,000 to 19,999', from: 10_000, to: 20_000 },
  { name: '20,000 to 39,999', from: 20_000, to: 40_000 },
  { name: '40,000 or more', from: 40_000, to: Infinity },
];
/** Who reported 0 in the latest year: all health centers, then by HRSA's label for the setting, and by the health center's number of patients of all kinds. */
export function places(): Place[] {
  const rows = reportsOf(careYears().to);
  const row = (kind: Place['kind'], name: string, list: readonly Report[]): Place => ({ kind, name, reports: list.length, none: list.filter(none).length, all: sum(list.map((r) => r.all)), allAtNone: sum(list.filter(none).map((r) => r.all)) });
  return [
    row('All', 'All health centers', rows),
    row('Setting', 'Rural', rows.filter((r) => r.rural)),
    row('Setting', 'Urban', rows.filter((r) => !r.rural)),
    ...SIZES.map((s) => row('Patients of all kinds', s.name, rows.filter((r) => r.all >= s.from && r.all < s.to))),
  ];
}
/** In how many of the size groups a larger share of rural than of urban health centers reported 0, and how many of each are in the smallest group. */
export function ruralWithinSize(): { groups: number; higher: number; smallRural: number; smallUrban: number } {
  const rows = reportsOf(careYears().to);
  const small = rows.filter((r) => r.all < SIZES[0]!.to);
  const share = (list: readonly Report[]): number => list.filter(none).length / list.length;
  const higher = SIZES.filter((s) => {
    const of = rows.filter((r) => r.all >= s.from && r.all < s.to);
    return share(of.filter((r) => r.rural)) > share(of.filter((r) => !r.rural));
  }).length;
  return { groups: SIZES.length, higher, smallRural: small.filter((r) => r.rural).length, smallUrban: small.filter((r) => !r.rural).length };
}

// ---------------------------------------------------------------------------------------------
// The states

export interface StateOpioid {
  code: string;
  name: string;
  /** Whether the patients page's rule lets the state be shown. */
  shown: boolean;
  reports: number;
  none: number;
  every: EveryYear;
}
let stateCache: StateOpioid[] | undefined;
export function opioidStates(): StateOpioid[] {
  if (stateCache) return stateCache;
  const { from, to } = careYears();
  const by = new Map(careCenters().map((c) => [c.key, c]));
  stateCache = listByState().map((g) => {
    const pair = compare(lineOf('all'), from, to, g.rows.map((r) => r.key));
    const centers = g.rows.map((r) => by.get(r.key)!);
    const rows = reportsOf(to, centers);
    return { code: g.code, name: placeName(g.code), shown: pair !== null && largeEnough(pair) && !pair.oneHolds && rows.length >= STATE_RULE.centers, reports: rows.length, none: rows.filter(none).length, every: everyYear(centers) };
  });
  return stateCache;
}
/** How many states could show a count of patients on this medication by the same rule: enough health centers with a printed number, enough patients in both years, no one health center with more than half, and not exactly one count withheld. */
export function statesByPatients(): number {
  const { from, to } = careYears();
  const by = new Map(careCenters().map((c) => [c.key, c]));
  return listByState().filter((g) => {
    const cells = g.rows.map((r) => by.get(r.key)!).map((c) => [inYear(c, from)?.opioid, inYear(c, to)?.opioid] as const);
    if ([0, 1].some((i) => cells.filter((p) => p[i]?.answer === 'small').length === 1)) return false;
    const rows = cells.filter(([a, b]) => a && b && a.answer !== 'small' && b.answer !== 'small').map(([a, b]) => [a!.n ?? 0, b!.n ?? 0] as const);
    const [a, b] = [sum(rows.map((r) => r[0])), sum(rows.map((r) => r[1]))];
    return rows.length >= STATE_RULE.centers && a >= STATE_RULE.patients && b >= STATE_RULE.patients && !rows.some((r) => r[0] * 2 > a || r[1] * 2 > b);
  }).length;
}

// ---------------------------------------------------------------------------------------------
// What the page's sentences take as given

/** If new files make one of these untrue, the build stops here, and the page needs new words. */
export function opioidHeadline(): { first: OpioidYear; last: OpioidYear; now: Latest; same: EveryYear } {
  checkWords();
  const years = opioidYears();
  const [first, last] = [years[0]!, years[years.length - 1]!];
  const now = latest();
  const same = everyYear();
  const share = now.some / now.reports;
  const shares = (kind: Place['kind']): number[] => places().filter((p) => p.kind === kind).map((p) => p.none / p.reports);
  const size = shares('Patients of all kinds');
  const [rural, urban] = shares('Setting') as [number, number];
  const all = step(first.year, last.year);
  const holds =
    share > 0.815 && share < 0.85 &&
    years.every((y, i) => i === 0 || (y.none < years[i - 1]!.none && y.patients > years[i - 1]!.patients && y.providers > years[i - 1]!.providers)) &&
    steps().every((s) => s.toSome > s.toNone && s.b > s.a) &&
    all.b > all.a && all.rest.b > all.rest.a &&
    rural > urban && ruralWithinSize().higher < ruralWithinSize().groups && ruralWithinSize().higher > 1 &&
    size.every((s, i) => i === 0 || s < size[i - 1]!) &&
    now.drugs > now.none * 0.8 && now.children > 1 && now.again.blank > 1 &&
    same.some > same.none && same.onlyLatest > 0 &&
    now.half * 4 < now.printed;
  if (!holds) throw new Error('The findings on /health-centers/opioid-use-disorder/ no longer hold. Read the new counts and rewrite it');
  return { first, last, now, same };
}

// ---------------------------------------------------------------------------------------------
// The downloads

const quote = (v: string | number): string => {
  const t = String(v);
  return /[",\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};
const csv = (rows: readonly (readonly (string | number)[])[]): string => `${rows.map((r) => r.map(quote).join(',')).join('\n')}\n`;

function yearsCsv(): string {
  const moves = new Map(steps().map((s) => [s.to, s]));
  return csv([
    ['year', 'health_centers', 'reported_0', 'reported_at_least_1', 'patients_where_printed', 'providers', 'health_centers_with_0_providers', 'filed_the_year_before_too', 'from_0_to_at_least_1', 'from_at_least_1_to_0', 'question_1a_providers', 'question_1b_patients'],
    ...opioidYears().map((y) => {
      const s = moves.get(y.year);
      return [y.year, y.reports, y.none, y.some, y.patients, y.providers, y.noProviders, s?.both ?? '', s?.toSome ?? '', s?.toNone ?? '', questions(y.year).providers, questions(y.year).patients];
    }),
  ]);
}
const placesCsv = (): string => csv([['year', 'grouped_by', 'group', 'health_centers', 'reported_0', 'patients_of_all_kinds', 'patients_of_all_kinds_where_0_was_reported'], ...places().map((p) => [careYears().to, p.kind.toLowerCase(), p.name, p.reports, p.none, p.all, p.allAtNone])]);
/** What a 0 in a state's row means, in the file itself, so that a copied row carries it. */
const ZERO_MEANS = 'The health center counted no patients on this medication on its form. It is not a finding that care is missing.';
const statesCsv = (): string =>
  csv([
    ['state', 'name', 'year', 'shown', 'health_centers', 'reported_0', 'filed_in_all_five_years', 'reported_0_in_all_five_years', 'reported_at_least_1_in_all_five_years', 'what_a_reported_0_means'],
    ...opioidStates().map((s) => [s.code, s.name, careYears().to, ...(s.shown ? ['yes', s.reports, s.none, s.every.filed, s.every.none, s.every.some, ZERO_MEANS] : ['no', '', '', '', '', '', ''])]),
  ]);

export interface OpioidFile {
  name: string;
  what: string;
  text: () => string;
}
/** The files offered, each made from the same counts the page shows. */
export const OPIOID_FILES: readonly OpioidFile[] = [
  { name: 'years.csv', what: 'Each year from 2021 to 2025: how many health centers reported 0 and how many at least one patient, the patients and providers counted, the moves from the year before, and HRSA’s two questions word for word', text: yearsCsv },
  { name: 'places.csv', what: 'The health centers that reported 0 in 2025 and their patients of all kinds: in all, by rural or urban setting, and by size', text: placesCsv },
  { name: 'states.csv', what: 'Each state and territory in 2025, where it can be shown: how many centers reported 0 and what a 0 means, and how many gave the same answer in all five years', text: statesCsv },
];
const textCache = new Map<string, string>();
export function opioidFile(name: string): string {
  const file = OPIOID_FILES.find((f) => f.name === name);
  if (!file) throw new Error(`No file ${name}`);
  if (!textCache.has(name)) textCache.set(name, file.text());
  return textCache.get(name)!;
}
