/**
 * Health center patients by kind of insurance, every year held: the one place the pages under
 * /health-centers/insurance/ and their downloads get a number from. Everything is counted when the site is built,
 * from ClinX's copy of the reports health centers file with HRSA (src/data/health-centers/records).
 *
 * The lines, all from Table 4, column a (17 and under) and column b (18 and over):
 *   line 7    no insurance
 *   line 8    Medicaid, with the children's program where Medicaid runs it
 *   line 9    Medicare, with everyone who has both Medicare and Medicaid
 *   line 10   other public insurance
 *   line 11   private insurance
 * All patients are Table 3B, line 8.
 *
 * The rules:
 *   1. A withheld count is never guessed and a blank is not a 0. Neither adds to a total.
 *   2. A total by age group is left out ("Not shown") where the rule of /health-centers/patients/ leaves one out: its
 *      rule 4, in src/lib/hc-patients.ts. It is asked of the country and of every state, each year by itself. A total
 *      is also left out where the withheld counts could be more than 5% of it, since it would be too low to trust.
 *   3. Children and adults added together are given as a share or in millions, never as an exact count, so that they
 *      say nothing more about a total that is left out. A state's shares are whole percents, and one is given only
 *      where half a percent of the state's patients is more than its withheld counts can be together.
 *   4. A change is worked out from 2022 on, at the same health centers. In 2021 a patient's age seems to have been
 *      taken on another day (ageDay in hc-patients.ts), so the counts of that year by age stand beside the others and
 *      no change is worked out from them. Both ages together can be read from 2021 on.
 *   5. A state's change needs what the patients page asks of one: 10 health centers and 10,000 patients in both years,
 *      and no one health center with more than half.
 *   6. HRSA gives every line the same title in all years. A new title stops the build.
 *   7. Nothing is ranked. Lists are A to Z, and a health center's row holds its own printed counts with no total.
 */
import { SMALL_WORDS } from './hc-care';
import { centerAnchor, change } from './hc-grants';
import { STATE_RULE, compare, lineOf, patientsDay, titleOf, type Pair } from './hc-patients';
import { MARKS, centerPath, headerRows, linesOf, listByState, listRows, placeName, rawFile, recordsSource, type ListRow } from './hc-records';
import { count } from './kit';
import { SITE_URL } from './site';

export const INSURANCE_PATH = '/health-centers/insurance/';
export const INSURANCE_DATA = '/data/health-centers/insurance/';
export const INSURANCE_NAME = 'Insurance by year';
export const insuranceStatePath = (code: string): string => `${INSURANCE_PATH}${code.toLowerCase()}/`;
/** The address of one health center's five years on its state's page. The browser opens the row it is in. */
export const insuranceCenterPath = (key: string): string => `${insuranceStatePath(rowOf(key).state)}#${centerAnchor(key)}`;
/** The day HRSA's report files were copied. */
export const insuranceDay = patientsDay;

// ---------------------------------------------------------------------------------------------
// The lines

export const NOT_SHOWN = 'Not shown';
export const AGES = ['adults', 'children'] as const;
export type Age = (typeof AGES)[number];
const COLUMN: Record<Age, 'a' | 'b'> = { children: 'a', adults: 'b' };

/** In the order of HRSA's form. */
export const KINDS = [
  { id: 'none', line: 7, name: 'No insurance', adults: 'uninsured-adults', children: 'uninsured-children' },
  { id: 'medicaid', line: 8, name: 'Medicaid', adults: 'medicaid-adults', children: 'medicaid-children' },
  { id: 'medicare', line: 9, name: 'Medicare', adults: 'medicare-adults', children: null },
  { id: 'public', line: 10, name: 'Other public', adults: 'public-adults', children: 'public-children' },
  { id: 'private', line: 11, name: 'Private insurance', adults: 'private-adults', children: 'private-children' },
] as const;
export type KindId = (typeof KINDS)[number]['id'];
export const kindOf = (id: KindId): (typeof KINDS)[number] => KINDS.find((k) => k.id === id)!;
/** The rows of a table by age: adults with each kind, then children. Children on Medicare are left out: at close to half of the health centers HRSA withholds the count. */
export const ROWS: readonly { age: Age; kind: KindId }[] = AGES.flatMap((age) => KINDS.filter((k) => k[age] !== null).map((k) => ({ age, kind: k.id })));

/** The first year whose ages can be compared with later ones (rule 4). */
export const AGE_FROM = 2022;
export const insuranceYears = (): readonly number[] => recordsSource().years;
export const firstYear = (): number => insuranceYears()[0]!;
export const lastYear = (): number => recordsSource().latest_year;

const cellId = (kind: KindId, age: Age): string => `t4_l${kindOf(kind).line}_c${COLUMN[age]}`;
const ALL_PATIENTS = 't3b_l8_cd';

/** HRSA's own title of each line (rule 6). */
export function titles(): { kind: KindId; line: number; title: string }[] {
  return KINDS.map((k) => {
    for (const age of AGES) {
      const seen = new Set(insuranceYears().map((y) => JSON.stringify(titleOf(cellId(k.id, age), y))));
      if (seen.size !== 1) throw new Error(`Table 4, line ${k.line}: HRSA changed the title. Read the new words before comparing the years`);
    }
    return { kind: k.id, line: k.line, title: titleOf(cellId(k.id, 'adults'), lastYear()).line };
  });
}

// ---------------------------------------------------------------------------------------------
// The cells

/** One count of one report: a printed number, a count of 1 to 15 that HRSA withholds, or no entry. */
export type Got = number | 'withheld' | 'blank';
export interface InsuranceYear {
  year: number;
  patients: number;
  adults: Record<KindId, Got>;
  children: Record<KindId, Got>;
}
export interface InsuranceCenter {
  key: string;
  row: ListRow;
  /** Earliest first: only the years HRSA's files list the health center. */
  years: InsuranceYear[];
}
const markOf = (name: (typeof MARKS)[number]['name']): string => MARKS.find((m) => m.name === name)!.mark;
const NO_ENTRY = markOf('no_entry');
const SMALL = markOf('withheld_small');
/** The largest count HRSA withholds as small. */
const LARGEST_SMALL = 15;

export function readCount(value: string | null | undefined, where: string): Got {
  if (value === SMALL) return 'withheld';
  if (value === NO_ENTRY) return 'blank';
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d*)$/.test(value)) throw new Error(`${where}: ${value === undefined ? 'no cell' : 'not a count, a withheld small count or no entry'}`);
  const n = Number(value);
  if (n >= 1 && n <= LARGEST_SMALL) throw new Error(`${where} is a printed count of 1 to 15. Read rule 2 before a figure uses it`);
  return n;
}

interface CenterFile {
  key: string;
  years: Record<string, { values: Record<string, string | null> }>;
}
let cache: InsuranceCenter[] | undefined;
/** Every health center in HRSA's files, in the order of the records: by state, A to Z, then by name. */
export function insuranceCenters(): InsuranceCenter[] {
  if (cache) return cache;
  titles();
  // HRSA's files write some field IDs in a different case from year to year.
  const ids = new Map(insuranceYears().map((year) => [year, new Map(linesOf(year).map((l) => [l.uiid.toLowerCase(), l.uiid]))]));
  let read = 0;
  cache = listRows().map((row) => {
    const doc = JSON.parse(rawFile(`centers/${row.key}.json`)) as CenterFile;
    if (doc.key !== row.key) throw new Error(`centers/${row.key}.json holds ${doc.key}`);
    const years = Object.entries(doc.years)
      .map(([y, report]): InsuranceYear => {
        const year = Number(y);
        const got = (cell: string): Got => readCount(report.values[ids.get(year)?.get(cell) ?? ''], `${row.key} in ${year}, ${cell}`);
        const patients = got(ALL_PATIENTS);
        if (typeof patients !== 'number' || patients === 0) throw new Error(`${row.key} in ${year}: no patients are reported`);
        const side = (age: Age) => Object.fromEntries(KINDS.map((k) => [k.id, got(cellId(k.id, age))])) as Record<KindId, Got>;
        read += 1;
        return { year, patients, adults: side('adults'), children: side('children') };
      })
      .sort((a, b) => a.year - b.year);
    return { key: row.key, row, years };
  });
  if (read !== headerRows().length) throw new Error(`${read} reports were read, and health-centers.csv lists ${headerRows().length}`);
  return cache;
}
let rowCache: Map<string, ListRow> | undefined;
function rowOf(key: string): ListRow {
  rowCache ??= new Map(listRows().map((r) => [r.key, r]));
  const row = rowCache.get(key);
  if (!row) throw new Error(`No health center ${key}`);
  return row;
}
export const inYear = (c: InsuranceCenter, year: number): InsuranceYear | undefined => c.years.find((y) => y.year === year);
/** Children and adults of one report on one line, where both counts are printed. */
const bothAges = (y: InsuranceYear | undefined, kind: KindId): number | null => {
  const [a, c] = [y?.adults[kind], y?.children[kind]];
  return typeof a === 'number' && typeof c === 'number' ? a + c : null;
};

// ---------------------------------------------------------------------------------------------
// Every report of a year

interface Sum {
  /** The printed counts, added up. */
  n: number;
  printed: number;
  withheld: number;
}
function sumOf(centers: readonly InsuranceCenter[], year: number, kind: KindId, ages: readonly Age[]): Sum {
  const sum: Sum = { n: 0, printed: 0, withheld: 0 };
  for (const c of centers) {
    const y = inYear(c, year);
    if (!y) continue;
    for (const age of ages) {
      const got = y[age][kind];
      if (typeof got === 'number') {
        sum.n += got;
        sum.printed += 1;
      } else if (got === 'withheld') sum.withheld += 1;
    }
  }
  return sum;
}
export const reportsIn = (centers: readonly InsuranceCenter[], year: number): number => centers.filter((c) => inYear(c, year)).length;
export const patientsIn = (centers: readonly InsuranceCenter[], year: number): number => centers.reduce((n, c) => n + (inYear(c, year)?.patients ?? 0), 0);

/** A total by age group: the number, `hidden` where it is left out (rule 2), or `blank` where no report has an entry. */
export type Total = number | 'hidden' | 'blank';
const TRUSTED = 0.05;
/** The patients of one age group on one line in every report of a year. */
export function total(centers: readonly InsuranceCenter[], year: number, kind: KindId, age: Age): Total {
  const { n, printed, withheld } = sumOf(centers, year, kind, [age]);
  if (printed + withheld === 0) return 'blank';
  return withheld === 1 || withheld * LARGEST_SMALL > n * TRUSTED ? 'hidden' : n;
}
/** Patients of all ages on one line, for a share or a figure in millions alone (rule 3). */
const allAges = (centers: readonly InsuranceCenter[], year: number, kind: KindId): number => sumOf(centers, year, kind, AGES).n;

export interface NationalLine {
  kind: KindId;
  name: string;
  /** For each year: the share of all patients, to one decimal, and the patients in millions, to two. */
  years: { year: number; share: string; millions: string; value: number }[];
}
const hundredths = (n: number): string => (Math.round(n / 10_000) / 100).toFixed(2);
export function nationalLines(): NationalLine[] {
  const centers = insuranceCenters();
  return KINDS.map((k) => ({
    kind: k.id,
    name: k.name,
    years: insuranceYears().map((year) => {
      const n = allAges(centers, year, k.id);
      return { year, share: `${((n / patientsIn(centers, year)) * 100).toFixed(1)}%`, millions: hundredths(n), value: Number(hundredths(n)) };
    }),
  }));
}
export const nationalLine = (kind: KindId): NationalLine => nationalLines().find((l) => l.kind === kind)!;
/** A figure of patients in millions, to one decimal: "7.5 million". */
export const millions = (n: number): string => `${(Math.round(n / 100_000) / 10).toFixed(1)} million`;

// ---------------------------------------------------------------------------------------------
// The same health centers

export interface SameLine {
  age: Age;
  kind: KindId;
  /** Health centers with a printed count in every year from 2022. */
  centers: number;
  /** Health centers with a report in every one of those years. */
  of: number;
  years: { year: number; n: number }[];
}
export const sinceYears = (): number[] => insuranceYears().filter((y) => y >= AGE_FROM);
/** What a line needs before its change is worked out for the country: a printed count in every year at 9 of 10 health centers. */
export const ENOUGH = 0.9;
/** Each line in every year from 2022, at the health centers that printed a count in all of them. Lines with too many gaps are left out. */
export function sameLines(): SameLine[] {
  const years = sinceYears();
  const every = insuranceCenters().filter((c) => years.every((y) => inYear(c, y)));
  return ROWS.map(({ age, kind }) => {
    if (years.some((y) => sumOf(every, y, kind, [age]).withheld === 1)) throw new Error(`${age}, ${kind}: this total cannot be printed for the same health centers. Read rule 2 and say so on the page`);
    const rows = every.map((c) => years.map((y) => inYear(c, y)![age][kind])).filter((r): r is number[] => r.every((v) => typeof v === 'number'));
    return { age, kind, centers: rows.length, of: every.length, years: years.map((year, i) => ({ year, n: rows.reduce((t, r) => t + r[i]!, 0) })) };
  }).filter((l) => l.centers >= l.of * ENOUGH);
}
export const sameLine = (age: Age, kind: KindId): SameLine => {
  const hit = sameLines().find((l) => l.age === age && l.kind === kind);
  if (!hit) throw new Error(`${age}, ${kind} is not compared`);
  return hit;
};
const nOf = (l: SameLine, year: number): number => l.years.find((y) => y.year === year)!.n;
/** The change on a line from one year to another: "+25.7%". */
export const sameChange = (l: SameLine, from = AGE_FROM, to = lastYear()): string => change(nOf(l, from), nOf(l, to));

/** The comparison of the patients page for one line, over any two years from 2022. */
export function pairOn(age: Age, kind: KindId, from: number, to: number, keys?: readonly string[]): Pair | null {
  const id = kindOf(kind)[age];
  if (!id) throw new Error(`${age}, ${kind} is not compared`);
  return keys ? compare(lineOf(id), from, to, keys) : compare(lineOf(id), from, to);
}

// ---------------------------------------------------------------------------------------------
// The states

export interface StateInsurance {
  code: string;
  name: string;
  centers: InsuranceCenter[];
}
let stateCache: StateInsurance[] | undefined;
/** Each state and territory, A to Z, with its health centers. */
export function insuranceStates(): StateInsurance[] {
  if (stateCache) return stateCache;
  const by = new Map<string, InsuranceCenter[]>();
  for (const c of insuranceCenters()) by.set(c.row.state, [...(by.get(c.row.state) ?? []), c]);
  stateCache = listByState().map((g) => ({ code: g.code, name: placeName(g.code), centers: by.get(g.code)! }));
  return stateCache;
}

export interface Share {
  /** "22%", "Under 1%", "Not shown" or "No entry". */
  text: string;
  /** The whole percent, for sorting, where there is one. */
  value?: number;
}
/** A kind's share of all of a state's patients in a year, in whole percents (rule 3). */
export const stateShare = (centers: readonly InsuranceCenter[], year: number, kind: KindId): Share => stateCount(centers, year, kind).share;
/** The same share, with the counts it is made of. */
export function stateCount(centers: readonly InsuranceCenter[], year: number, kind: KindId): { n: number; all: number; share: Share } {
  const all = patientsIn(centers, year);
  const is = (share: Share, n = 0) => ({ n, all, share });
  const { n, printed, withheld } = sumOf(centers, year, kind, AGES);
  if (printed + withheld === 0) return is({ text: shown('blank') });
  if (all * 0.005 <= LARGEST_SMALL * Math.max(1, withheld)) return is({ text: NOT_SHOWN });
  const value = Math.round((n / all) * 100);
  return is({ text: value === 0 && n + withheld > 0 ? 'Under 1%' : `${value}%`, value }, n);
}
/** A state's change on a line from 2022 to the latest year, at the same health centers, or `null` (rules 2 and 5). */
export function stateChange(centers: readonly InsuranceCenter[], age: Age, kind: KindId): Pair | null {
  const p = pairOn(age, kind, AGE_FROM, lastYear(), centers.map((c) => c.key));
  return p && p.centers >= STATE_RULE.centers && p.a >= STATE_RULE.patients && p.b >= STATE_RULE.patients && !p.oneHolds ? p : null;
}
/** In how many states and territories patients with private insurance outnumbered those with none, in one year. */
export function statesWithMorePrivate(year: number): number {
  return insuranceStates().filter(({ centers }) => {
    const [p, u] = [sumOf(centers, year, 'private', AGES), sumOf(centers, year, 'none', AGES)];
    const gap = p.n - u.n;
    // Which one is larger must not hang on what is withheld.
    if (reportsIn(centers, year) > 0 && gap !== 0 && Math.abs(gap) <= LARGEST_SMALL * (p.withheld + u.withheld)) throw new Error(`A state in ${year} is too close to call. Say so on the page`);
    return gap > 0;
  }).length;
}

// ---------------------------------------------------------------------------------------------
// What the page's sentences take as given

export interface Headline {
  from: number;
  to: number;
  /** Every report: patients with private insurance and patients with none, in the two years. For figures in millions alone. */
  every: { private: { a: number; b: number }; none: { a: number; b: number } };
  /** The health centers with all of these counts printed in both years. */
  same: { centers: number; private: { a: number; b: number }; none: { a: number; b: number }; /** Where private was the larger of the two. */ more: { a: number; b: number } };
  /** The most patients the withheld counts could add to any one of the four totals, rounded up to a hundred. */
  atMost: number;
  privateAdults: SameLine;
  privateChildren: SameLine;
  noneAdults: SameLine;
  noneChildren: SameLine;
}
/**
 * The page says: that patients with private insurance and patients with none were about as many in the first year, and
 * that by the latest there were about four with private insurance for every three with none; that the same health
 * centers show the same; that private insurance was the larger at more health centers than before, and not at all of
 * them; that adults and children with private insurance rose; that children with none rose since 2022 and fell in the
 * last year; that no one health center decides any of the rises; and that Medicaid stayed the largest, at about half.
 * If new files make one of these untrue, the build stops here, and the page needs new words.
 */
let headlineCache: Headline | undefined;
export function insuranceHeadline(): Headline {
  if (headlineCache) return headlineCache;
  const centers = insuranceCenters();
  const [from, to] = [firstYear(), lastYear()];
  const two = (kind: KindId) => ({ a: allAges(centers, from, kind), b: allAges(centers, to, kind) });
  const every = { private: two('private'), none: two('none') };
  const held = [from, to].flatMap((y) => (['private', 'none'] as const).map((k) => sumOf(centers, y, k, AGES).withheld));
  const atMost = Math.ceil((Math.max(...held) * LARGEST_SMALL) / 100) * 100;

  const rows = centers
    .map((c) => [from, to].flatMap((y) => [bothAges(inYear(c, y), 'private'), bothAges(inYear(c, y), 'none')]))
    .filter((r): r is [number, number, number, number] => r.every((v) => v !== null));
  const add = (i: 0 | 1 | 2 | 3): number => rows.reduce((t, r) => t + r[i], 0);
  const same = {
    centers: rows.length,
    private: { a: add(0), b: add(2) },
    none: { a: add(1), b: add(3) },
    more: { a: rows.filter((r) => r[0] > r[1]).length, b: rows.filter((r) => r[2] > r[3]).length },
  };
  const h: Headline = { from, to, every, same, atMost, privateAdults: sameLine('adults', 'private'), privateChildren: sameLine('children', 'private'), noneAdults: sameLine('adults', 'none'), noneChildren: sameLine('children', 'none') };

  const ratio = (t: { private: { a: number; b: number }; none: { a: number; b: number } }, y: 'a' | 'b'): number => t.private[y] / t.none[y];
  const near = (x: number, want: number, by: number): boolean => Math.abs(x - want) <= by;
  const firm = (age: Age, kind: KindId): boolean => {
    const p = pairOn(age, kind, AGE_FROM, to);
    return p !== null && p.b > p.a && !p.oneDecides && p.up > p.down;
  };
  const medicaid = nationalLine('medicaid').years.map((y) => Number.parseFloat(y.share));
  const holds =
    near(ratio(every, 'a'), 1, 0.01) && near(ratio(same, 'a'), 1, 0.03) &&
    near(ratio(every, 'b'), 4 / 3, 0.03) && near(ratio(same, 'b'), 4 / 3, 0.03) &&
    same.more.b > same.more.a && same.more.b < same.centers && same.centers >= reportsIn(centers, to) * 0.8 &&
    firm('adults', 'private') && firm('children', 'private') && firm('children', 'none') &&
    nOf(h.noneChildren, to) < nOf(h.noneChildren, to - 1) && nOf(h.noneChildren, to - 1) > nOf(h.noneChildren, AGE_FROM) &&
    nOf(h.noneAdults, to) < nOf(h.noneAdults, AGE_FROM) &&
    medicaid.every((s, i) => near(s, 50, 3) && KINDS.every((k) => k.id === 'medicaid' || Number.parseFloat(nationalLine(k.id).years[i]!.share) < s));
  if (!holds) throw new Error('The findings on /health-centers/insurance/ no longer hold. Read the new counts and rewrite its first screen');
  headlineCache = h;
  return h;
}

/** Health centers in the first file and not in the latest, and the other way around. */
export function joinedOrLeft(from: number, to: number): { left: number; joined: number } {
  const centers = insuranceCenters();
  return { left: centers.filter((c) => inYear(c, from) && !inYear(c, to)).length, joined: centers.filter((c) => !inYear(c, from) && inYear(c, to)).length };
}

// ---------------------------------------------------------------------------------------------
// Figures as the pages write them

export const shown = (n: Total): string => (n === 'hidden' ? NOT_SHOWN : n === 'blank' ? 'No entry' : count(n));
/** One printed cell of one report: the count, "1 to 15" or "No entry". */
export const gotWords = (got: Got): string => (got === 'withheld' ? SMALL_WORDS : got === 'blank' ? 'No entry' : count(got));
/** "Adults, no insurance": the row of a table that holds both ages. */
export const rowName = (age: Age, kind: KindId): string => {
  const name = kindOf(kind).name;
  return `${age === 'adults' ? 'Adults' : 'Children'}, ${kind === 'medicaid' || kind === 'medicare' ? name : name.charAt(0).toLowerCase() + name.slice(1)}`;
};

// ---------------------------------------------------------------------------------------------
// The downloads

const quote = (v: string | number): string => {
  const t = String(v);
  return /[",\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};
const csv = (rows: readonly (readonly (string | number)[])[]): string => `${rows.map((r) => r.map(quote).join(',')).join('\n')}\n`;
const plain = (percent: string): string => percent.replace(/[+%,]/g, '').replace('−', '-');
const HIDDEN = 'not shown';
const shareInFile = (s: Share): string => (s.text === NOT_SHOWN ? HIDDEN : s.value === undefined ? NO_ENTRY : s.text.replace('%', '').replace('Under', 'under'));
const inFile = (n: Total): string | number => (n === 'hidden' ? HIDDEN : n === 'blank' ? NO_ENTRY : n);
const kindWords: Record<KindId, string> = { none: 'no_insurance', medicaid: 'medicaid', medicare: 'medicare', public: 'other_public', private: 'private' };

function nationalCsv(): string {
  const centers = insuranceCenters();
  const lines = nationalLines();
  return csv([
    ['year', 'reports', 'insurance', 'hrsa_table_and_line', 'share_of_all_patients_percent', 'patients_all_ages_millions', 'adults', 'children'],
    ...insuranceYears().flatMap((year, i) =>
      KINDS.map((k) => {
        const y = lines.find((l) => l.kind === k.id)!.years[i]!;
        const by = (age: Age): string | number => (k[age] === null ? HIDDEN : inFile(total(centers, year, k.id, age)));
        return [year, reportsIn(centers, year), k.name, `Table 4, line ${k.line}`, plain(y.share), y.millions, by('adults'), by('children')];
      }),
    ),
  ]);
}
function sameCsv(): string {
  const years = sinceYears();
  return csv([
    ['age_group', 'insurance', 'hrsa_table_and_line', 'health_centers_counted', 'health_centers_with_every_report', ...years.map((y) => `patients_${y}`), `change_percent_${years[0]}_to_${years[years.length - 1]}`],
    ...sameLines().map((l) => [l.age, kindOf(l.kind).name, `Table 4, line ${kindOf(l.kind).line}, column ${COLUMN[l.age]}`, l.centers, l.of, ...l.years.map((y) => y.n), plain(sameChange(l))]),
  ]);
}
function statesCsv(): string {
  return csv([
    ['state', 'name', 'year', 'reports', ...KINDS.map((k) => `${kindWords[k.id]}_percent_of_all_patients`), ...ROWS.map((r) => `${r.age}_${kindWords[r.kind]}`)],
    ...insuranceStates().flatMap((s) =>
      insuranceYears()
        .filter((year) => reportsIn(s.centers, year) > 0)
        .map((year) => [
          s.code, s.name, year, reportsIn(s.centers, year),
          ...KINDS.map((k) => shareInFile(stateShare(s.centers, year, k.id))),
          ...ROWS.map((r) => inFile(total(s.centers, year, r.kind, r.age))),
        ]),
    ),
  ]);
}
function changesCsv(): string {
  const [from, to] = [AGE_FROM, lastYear()];
  return csv([
    ['state', 'name', 'age_group', 'insurance', 'health_centers_counted', `change_percent_${from}_to_${to}`],
    ...insuranceStates().flatMap((s) =>
      ROWS.flatMap((r) => {
        const p = stateChange(s.centers, r.age, r.kind);
        return p ? [[s.code, s.name, r.age, kindOf(r.kind).name, p.centers, plain(change(p.a, p.b))]] : [];
      }),
    ),
  ]);
}
function centersCsv(): string {
  const cell = (got: Got): string | number => (got === 'withheld' ? `withheld (${SMALL_WORDS})` : got === 'blank' ? NO_ENTRY : got);
  return csv([
    ['health_center', 'name', 'city', 'state', 'year', ...ROWS.map((r) => `${r.age}_${kindWords[r.kind]}`), 'report_url'],
    ...insuranceCenters().flatMap((c) => c.years.map((y) => [c.key, c.row.name, c.row.city, c.row.state, y.year, ...ROWS.map((r) => cell(y[r.age][r.kind])), `${SITE_URL}${centerPath(c.key, y.year)}`])),
  ]);
}

export interface InsuranceFile {
  name: string;
  what: string;
  text: () => string;
}
/** The files offered, each made from the same counts the pages show. */
export const INSURANCE_FILES: readonly InsuranceFile[] = [
  { name: 'national.csv', what: 'Every report of each year: the share of all patients with each kind of insurance, and the adults and children on each line', text: nationalCsv },
  { name: 'same-centers.csv', what: 'Adults and children by insurance, year by year from 2022, for the health centers whose numbers HRSA published each time', text: sameCsv },
  { name: 'states.csv', what: 'Each state and territory in each year: the shares, and the adults and children on each line', text: statesCsv },
  { name: 'state-changes.csv', what: 'The change from 2022 in each state where it can be worked out, at the same health centers', text: changesCsv },
  { name: 'centers.csv', what: 'Each health center’s own reports: its adults and children by insurance in every year, as published', text: centersCsv },
];
const textCache = new Map<string, string>();
export function insuranceFile(name: string): string {
  const file = INSURANCE_FILES.find((f) => f.name === name);
  if (!file) throw new Error(`No file ${name}`);
  if (!textCache.has(name)) textCache.set(name, file.text());
  return textCache.get(name)!;
}
