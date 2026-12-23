/**
 * Which patients health centers reported more of and fewer of from one year to the next: the one place the page at
 * /health-centers/patients/ and its downloads get a number from. Everything is counted when the site is built, from
 * ClinX's copy of the reports health centers file with HRSA (src/data/health-centers/records): Table 3A (age), Table 3B
 * (race, ethnicity and all patients) and Table 4 (income, insurance and special groups).
 *
 * The rules:
 *   1. Two years are compared at the same health centers: those that filed in both years and whose cells for the line
 *      hold a printed number in both. A 0 is a printed number. A blank is not a 0, and a withheld count is never
 *      guessed: either one, in either year, leaves the health center out of that line in both years.
 *   2. A line is compared only over years in which HRSA gave it the same title. A title that changes stops the build.
 *      Two titles that differ by a word and not in meaning are written out below, each with its reason.
 *   3. A line that sorts patients by age starts in 2022: from 2021 to 2022 the number of patients under 1 fell by a
 *      quarter while the number aged 1 stayed about the same, which points to a different day for taking a patient's age.
 *   4. Nothing is printed for a country or a state where exactly one health center's count is withheld in either year,
 *      because HRSA publishes totals elsewhere and a subtraction could then give that one count.
 *   5. A state's figure is printed by its size and by what HRSA withheld (STATE_RULE), never by which way a count moved
 *      or how far. A rule that asked for a clear direction would hide small changes, and so more of the rises than of
 *      the falls on a line that mostly fell.
 *   6. A change without the health center that moved the most stands beside a state's change where that one moved at
 *      least half as much as the state. It is worked out from printed counts alone. HRSA prints no count of 1 to 15 on
 *      these lines, and the build stops if one appears, so no such figure can lead back to one.
 *   7. No health center is named, and no file lists the health centers.
 */
import { MARKS, centerKeys, formatDay, linesOf, listByState, placeName, rawFile, recordsSource } from './hc-records';
import { easternDay } from './freshness';
import { change } from './hc-grants';

export const PATIENTS_PATH = '/health-centers/patients/';
export const PATIENTS_DATA = '/data/health-centers/patients/';
export const PATIENTS_NAME = 'Patients by year';

/** The day HRSA's report files were copied, in U.S. Eastern time: the day every figure here is from. */
export const patientsDay = (): string => formatDay(Object.values(recordsSource().workbooks).map((b) => easternDay(new Date(b.retrieved_utc))).sort().pop()!);

const mark = (name: (typeof MARKS)[number]['name']): string => MARKS.find((m) => m.name === name)!.mark;
const NO_ENTRY = mark('no_entry');
const WITHHELD: readonly string[] = [mark('withheld_small'), mark('withheld_confidential')];

// ---------------------------------------------------------------------------------------------
// The lines

export const GROUPS = {
  all: 'All patients',
  age: 'Age',
  insurance: 'Insurance',
  income: 'Income',
  race: 'Race and ethnicity',
  special: 'Other groups',
} as const;
export type GroupId = keyof typeof GROUPS;

export interface Line {
  id: string;
  group: GroupId;
  /** The patients the line counts, in plain words. */
  name: string;
  /** HRSA's table and line, as the page prints them. */
  where: string;
  /** The cells added up for one health center. */
  cells: readonly string[];
  /** The first year with the title the line has now (rule 2), or the first year its ages can be compared (rule 3). */
  from: number;
  /** An older title that means the same, and why the change of words is not a change of meaning. */
  reworded?: { was: string; why: string };
}

const AGE_FROM = 2022;
const age = (n: number, side: 'a' | 'b'): string => `t4_l${n}_c${side}`;
const race = (n: number): string => `t3b_l${n}_cd`;
const four = (n: number | string): string => `t4_l${n}_ca`;
const line = (group: GroupId, id: string, name: string, where: string, cells: readonly string[], from: number, reworded?: Line['reworded']): Line => ({ id, group, name, where, cells, from, ...(reworded ? { reworded } : {}) });

export const LINES: readonly Line[] = [
  line('all', 'all', 'All patients', 'Table 3B, line 8', [race(8)], 2021),
  line('age', 'children', 'Children, 17 and under', 'Table 4, line 12', [age(12, 'a')], AGE_FROM),
  line('age', 'older', 'People 65 and over', 'Table 3A, lines 34 to 38', [34, 35, 36, 37, 38].flatMap((n) => [`t3a_l${n}_ca`, `t3a_l${n}_cb`]), AGE_FROM),
  line('insurance', 'uninsured-children', 'Children with no insurance', 'Table 4, line 7', [age(7, 'a')], AGE_FROM),
  line('insurance', 'uninsured-adults', 'Adults with no insurance', 'Table 4, line 7', [age(7, 'b')], AGE_FROM),
  line('insurance', 'medicaid-children', 'Children on Medicaid', 'Table 4, line 8', [age(8, 'a')], AGE_FROM),
  line('insurance', 'medicaid-adults', 'Adults on Medicaid', 'Table 4, line 8', [age(8, 'b')], AGE_FROM),
  line('insurance', 'medicare-adults', 'Adults on Medicare', 'Table 4, line 9', [age(9, 'b')], AGE_FROM),
  line('insurance', 'both-adults', 'Adults on both Medicare and Medicaid', 'Table 4, line 9a', ['t4_l9a_cb'], AGE_FROM),
  line('insurance', 'private-children', 'Children with private insurance', 'Table 4, line 11', [age(11, 'a')], AGE_FROM),
  line('insurance', 'private-adults', 'Adults with private insurance', 'Table 4, line 11', [age(11, 'b')], AGE_FROM),
  line('insurance', 'public-children', 'Children with other public insurance', 'Table 4, line 10', [age(10, 'a')], AGE_FROM),
  line('insurance', 'public-adults', 'Adults with other public insurance', 'Table 4, line 10', [age(10, 'b')], AGE_FROM),
  line('income', 'income-100', 'Income at or under the poverty line', 'Table 4, line 1', [four(1)], 2021),
  line('income', 'income-150', 'Income 101% to 150% of the poverty line', 'Table 4, line 2', [four(2)], 2021),
  line('income', 'income-200', 'Income 151% to 200% of the poverty line', 'Table 4, line 3', [four(3)], 2021),
  line('income', 'income-over', 'Income over 200% of the poverty line', 'Table 4, line 4', [four(4)], 2021),
  line('income', 'income-unknown', 'Income not known', 'Table 4, line 5', [four(5)], 2021),
  line('race', 'asian', 'Asian', 'Table 3B, line 1', [race(1)], 2023),
  line('race', 'pacific', 'Native Hawaiian or other Pacific Islander', 'Table 3B, line 2', [race(2)], 2023),
  line('race', 'black', 'Black or African American', 'Table 3B, line 3', [race(3)], 2021, { was: 'Black/African American', why: 'a slash became the word “or”' }),
  line('race', 'native', 'American Indian or Alaska Native', 'Table 3B, line 4', [race(4)], 2021),
  line('race', 'white', 'White', 'Table 3B, line 5', [race(5)], 2021),
  line('race', 'multiracial', 'More than one race', 'Table 3B, line 6', [race(6)], 2021),
  line('race', 'race-unknown', 'Race not reported', 'Table 3B, line 7', [race(7)], 2022),
  line('race', 'hispanic', 'Hispanic, Latino or of Spanish origin', 'Table 3B, line 8, column a', ['t3b_l8_ca'], 2023),
  line('race', 'not-hispanic', 'Not Hispanic, Latino or of Spanish origin', 'Table 3B, line 8, column b', ['t3b_l8_cb'], 2023),
  line('race', 'ethnicity-unknown', 'Ethnicity not reported', 'Table 3B, line 8, column c', ['t3b_l8_cc'], 2022),
  line('special', 'agricultural', 'Agricultural workers and their families', 'Table 4, line 16', [four(16)], 2024),
  line('special', 'homeless', 'People without a home', 'Table 4, line 23', [four(23)], 2021, { was: 'Total Homeless (All health centers report this line)', why: 'the word “Population” was added' }),
  line('special', 'schools', 'Patients at sites in schools', 'Table 4, line 24', [four(24)], 2022),
  line('special', 'veterans', 'Veterans', 'Table 4, line 25', [four(25)], 2021),
];
export function lineOf(id: string): Line {
  const hit = LINES.find((l) => l.id === id);
  if (!hit) throw new Error(`No line ${id}`);
  return hit;
}

/** Lines of the same three tables that the page leaves out, because HRSA gave them new words. */
export const LEFT_OUT = [
  { id: 'language', cell: 't3b_l12_ca', where: 'Table 3B, line 12' },
  { id: 'housing', cell: 't4_l26_ca', where: 'Table 4, line 26' },
] as const;

/** A title without what does not change its meaning: capitals, and the spaces between words and after a slash. */
const same = (title: string): string => title.toLowerCase().replace(/\s+/g, ' ').replace(/\/ /g, '/').trim();
/** HRSA's titles of one cell in one year: the line's, and the column's. */
export function titleOf(cell: string, year: number): { line: string; column: string } {
  const hit = linesOf(year).find((l) => l.uiid.toLowerCase() === cell);
  if (!hit) throw new Error(`${year}: HRSA's file has no cell ${cell}`);
  return { line: hit.lineTitle, column: hit.columnTitle };
}

/** The years a report file is held for, earliest first. */
export const patientYears = (): readonly number[] => recordsSource().years;
/** The two years the page compares: the latest, and the one before it. */
export function latestPair(): { from: number; to: number } {
  const years = patientYears();
  const [from, to] = [years[years.length - 2], years[years.length - 1]];
  if (from === undefined || to === undefined || from !== to - 1) throw new Error('The records do not hold two years in a row');
  return { from, to };
}

let checked = false;
/** Rule 2: every line has one title over the years it is compared, and another title, or another age day, before them. */
function checkTitles(): void {
  if (checked) return;
  const { to } = latestPair();
  for (const l of LINES) {
    for (const cell of l.cells) {
      const now = titleOf(cell, to);
      for (const year of patientYears()) {
        const then = titleOf(cell, year);
        const alike = same(then.column) === same(now.column) && (same(then.line) === same(now.line) || (l.reworded !== undefined && same(then.line) === same(l.reworded.was)));
        if (year >= l.from && !alike) throw new Error(`${year}: ${cell} is "${then.line}", "${then.column}", and in ${to} it is "${now.line}", "${now.column}". Read what changed before comparing the years`);
      }
    }
  }
  checked = true;
}

// ---------------------------------------------------------------------------------------------
// The cells

/** One health center's count on one line in one year: a printed number, a withheld count, or no entry. */
type Got = number | 'withheld' | 'blank';
interface Report {
  key: string;
  /** By year, then by the line's place in LINES. */
  years: Map<number, Got[]>;
}
interface CenterFile {
  key: string;
  years: Record<string, { values: Record<string, string | null> }>;
}

interface AgeDay {
  from: number;
  to: number;
  /** Patients under 1, and patients aged 1, in the two years. */
  under: { a: number; b: number };
  one: { a: number; b: number };
}
/** Lines 1 and 2 of Table 3A, in the last year before the ages can be compared and the first year after. */
const ages: AgeDay = { from: AGE_FROM - 1, to: AGE_FROM, under: { a: 0, b: 0 }, one: { a: 0, b: 0 } };

let cache: Map<string, Report> | undefined;
function reports(): Map<string, Report> {
  if (cache) return cache;
  checkTitles();
  // HRSA's files write some field IDs in a different case from year to year.
  const ids = new Map(patientYears().map((year) => [year, LINES.map((l) => l.cells.map((cell) => linesOf(year).find((x) => x.uiid.toLowerCase() === cell)!.uiid))]));
  const ageCells = (year: number, l: number): string[] => ['ca', 'cb'].map((c) => linesOf(year).find((x) => x.uiid.toLowerCase() === `t3a_l${l}_${c}`)!.uiid);
  const ageIds = ([['under', 1], ['one', 2]] as const).map(([name, l]) => ({ name, then: ageCells(ages.from, l), now: ageCells(ages.to, l) }));
  const out = new Map<string, Report>();
  for (const key of centerKeys()) {
    const doc = JSON.parse(rawFile(`centers/${key}.json`)) as CenterFile;
    if (doc.key !== key) throw new Error(`centers/${key}.json holds ${doc.key}`);
    const years = new Map<number, Got[]>();
    for (const [y, report] of Object.entries(doc.years)) {
      const year = Number(y);
      years.set(year, ids.get(year)!.map((cells) => {
        let sum = 0;
        let blank = false;
        let withheld = false;
        for (const id of cells) {
          const v = report.values[id];
          if (v === undefined) throw new Error(`${key} in ${year}: no cell ${id}`);
          if (v === null || WITHHELD.includes(v)) withheld = true;
          else if (v === NO_ENTRY) blank = true;
          else if (/^\d+$/.test(v)) {
            if (Number(v) >= 1 && Number(v) <= 15) throw new Error(`${key} in ${year}: ${id} is a printed count of 1 to 15. Read rule 6 before a figure uses it`);
            sum += Number(v);
          }
          else throw new Error(`${key} in ${year}: ${id} is "${v}", which is not a count`);
        }
        return withheld ? 'withheld' : blank ? 'blank' : sum;
      }));
    }
    for (const { name, then, now } of ageIds) {
      const cells = [...then.map((id) => doc.years[ages.from]?.values[id]), ...now.map((id) => doc.years[ages.to]?.values[id])];
      if (!cells.every((v): v is string => typeof v === 'string' && /^\d+$/.test(v))) continue;
      ages[name].a += Number(cells[0]) + Number(cells[1]);
      ages[name].b += Number(cells[2]) + Number(cells[3]);
    }
    out.set(key, { key, years });
  }
  cache = out;
  return cache;
}
const at = (r: Report, year: number, l: Line): Got | undefined => r.years.get(year)?.[LINES.indexOf(l)];
const everyKey = (): string[] => [...reports().keys()];

/** The number of reports in HRSA's file for a year. */
export const reportsIn = (year: number, keys: readonly string[] = everyKey()): number => keys.filter((k) => reports().get(k)!.years.has(year)).length;
/** The number of health centers whose count on a line is withheld in a year. */
const withheldIn = (l: Line, year: number, keys: readonly string[]): number => keys.filter((k) => at(reports().get(k)!, year, l) === 'withheld').length;

// ---------------------------------------------------------------------------------------------
// Two years, the same health centers

export interface Pair {
  line: Line;
  from: number;
  to: number;
  /** Health centers counted: a printed number in both years. */
  centers: number;
  /** Health centers that filed in both years and are left out: a withheld count, or no entry. */
  left: { all: number; withheld: number };
  /** Their patients in the two years. */
  a: number;
  b: number;
  up: number;
  down: number;
  /** The same number in both years, above 0. */
  level: number;
  /** 0 in both years. */
  zero: number;
  /** The two totals without the one health center whose count moved the most, up or down. Used for the change alone, never printed. */
  rest: { a: number; b: number };
  /** That one health center moved at least half as much as all of them together. */
  leans: boolean;
  /** More than half of either total stands at one health center. */
  oneHolds: boolean;
  /** Leaving out some one health center would turn the rise into a fall or no change, or the fall into a rise or no change. */
  oneDecides: boolean;
}

type Two = { a: number; b: number };
/**
 * The printed counts of the two years, one for each health center that has both, the largest move first. Of two that
 * moved alike, the one with more patients in the first year comes first, so that "the one that moved the most" is one.
 */
function moves(l: Line, from: number, to: number, keys: readonly string[]): { rows: Two[]; left: Pair['left'] } {
  if (from < l.from) throw new Error(`${l.id} is not compared before ${l.from}`);
  const rows: Two[] = [];
  const left = { all: 0, withheld: 0 };
  for (const key of keys) {
    const r = reports().get(key)!;
    const [a, b] = [at(r, from, l), at(r, to, l)];
    if (a === undefined || b === undefined) continue;
    if (typeof a === 'number' && typeof b === 'number') rows.push({ a, b });
    else {
      left.all += 1;
      if (a === 'withheld' || b === 'withheld') left.withheld += 1;
    }
  }
  return { rows: rows.sort((x, y) => Math.abs(y.b - y.a) - Math.abs(x.b - x.a) || y.a - x.a), left };
}
const total = (rows: readonly Two[]): Two => ({ a: rows.reduce((t, r) => t + r.a, 0), b: rows.reduce((t, r) => t + r.b, 0) });
/** Rule 4: exactly one health center's count is withheld in one of the two years. */
const oneWithheld = (l: Line, from: number, to: number, keys: readonly string[]): boolean => withheldIn(l, from, keys) === 1 || withheldIn(l, to, keys) === 1;

function pairOf(l: Line, from: number, to: number, keys: readonly string[]): Pair {
  const { rows, left } = moves(l, from, to, keys);
  const { a, b } = total(rows);
  const net = b - a;
  const most = rows[0] ? Math.abs(rows[0].b - rows[0].a) : 0;
  return {
    line: l, from, to, centers: rows.length, left, a, b,
    up: rows.filter((r) => r.b > r.a).length,
    down: rows.filter((r) => r.b < r.a).length,
    level: rows.filter((r) => r.b === r.a && r.a > 0).length,
    zero: rows.filter((r) => r.a === 0 && r.b === 0).length,
    rest: total(rows.slice(1)),
    leans: most * 2 >= Math.abs(net),
    oneHolds: rows.some((r) => r.a * 2 > a || r.b * 2 > b),
    oneDecides: net === 0 || rows.some((r) => (net > 0 ? r.b - r.a >= net : r.a - r.b >= -net)),
  };
}
/** The two years at the same health centers, for one line. `null` when exactly one count is withheld (rule 4). */
export const compare = (l: Line, from: number, to: number, keys: readonly string[] = everyKey()): Pair | null => {
  const pair = pairOf(l, from, to, keys);
  return oneWithheld(l, from, to, keys) ? null : pair;
};
/** The country's two totals without the health centers that moved the most, and how much of the net change was theirs. */
export function withoutMost(id: string, n: number): { rest: Two; theirs: number } {
  const { from, to } = latestPair();
  mustCompare(id);
  const { rows } = moves(lineOf(id), from, to, everyKey());
  const [all, rest] = [total(rows), total(rows.slice(n))];
  return { rest, theirs: (all.b - all.a - (rest.b - rest.a)) / (all.b - all.a) };
}
/** The comparison, where the page cannot do without it. */
export function mustCompare(id: string, from = latestPair().from, to = latestPair().to): Pair {
  const pair = compare(lineOf(id), from, to);
  if (!pair) throw new Error(`One health center's count of ${id} is withheld in ${from} or ${to}, so the page cannot print the line`);
  return pair;
}
/** The change in percent, to one decimal and with its sign: "+6.3%", "−8.7%". */
export const pairChange = (p: Pair): string => change(p.a, p.b);
/** The change without the one health center whose count moved the most. */
export const restChange = (p: Pair): string => change(p.rest.a, p.rest.b);
/** The change as a number, for sorting. */
export const changeNumber = (p: Pair): number => ((p.b - p.a) / p.a) * 100;

let pairsCache: Pair[] | undefined;
/** Every line in the latest two years, the largest rise first and the largest fall last. */
export function latestPairs(): Pair[] {
  const { from, to } = latestPair();
  pairsCache ??= LINES.map((l) => compare(l, from, to))
    .filter((p) => p !== null)
    .sort((x, y) => changeNumber(y) - changeNumber(x) || x.line.id.localeCompare(y.line.id));
  return pairsCache;
}

/** Each year beside the next, for one line: `undefined` where the title or the age day changed, `null` under rule 4. */
export function yearly(l: Line): { from: number; to: number; pair: Pair | null | undefined }[] {
  return patientYears().slice(1).map((to) => ({ from: to - 1, to, pair: to - 1 < l.from ? undefined : compare(l, to - 1, to) }));
}

/** The groups with a chart, and the first year of the charts: the first in which ages can be compared. */
export const CHARTS: readonly string[] = ['all', 'older', 'private-adults', 'uninsured-adults', 'uninsured-children', 'agricultural'];
export const CHART_FROM = AGE_FROM;
/**
 * One line's patients in every year of the charts, at the health centers with a printed number in all of them. The
 * agricultural line had other titles before 2024. Its chart marks the year of the last one (mark), `retitled` has every
 * year in which the words changed, and no change is worked out across them.
 */
export function series(id: string): { line: Line; years: number[]; centers: number; values: number[]; mark: number | undefined; retitled: number[] } {
  const l = lineOf(id);
  const years = patientYears().filter((y) => y >= CHART_FROM);
  for (const y of years) if (withheldIn(l, y, everyKey()) === 1) throw new Error(`One health center's count of ${id} is withheld in ${y}, so its chart cannot be drawn`);
  const rows = [...reports().values()].map((r) => years.map((y) => at(r, y, l))).filter((v): v is number[] => v.every((x) => typeof x === 'number'));
  return { line: l, years, centers: rows.length, values: years.map((_, i) => rows.reduce((t, v) => t + v[i]!, 0)), mark: l.from > CHART_FROM ? l.from : undefined, retitled: years.slice(1).filter((y) => same(titleOf(l.cells[0]!, y).line) !== same(titleOf(l.cells[0]!, y - 1).line)) };
}

/** Patients with insurance of any kind: all patients less those with none, where both counts of patients with none are printed in both years. */
export function insured(): { centers: number; a: number; b: number; none: { a: number; b: number } } {
  const { from, to } = latestPair();
  const [all, children, adults] = [lineOf('all'), lineOf('uninsured-children'), lineOf('uninsured-adults')];
  const out = { centers: 0, a: 0, b: 0, none: { a: 0, b: 0 } };
  for (const r of reports().values()) {
    const v = [at(r, from, all), at(r, from, children), at(r, from, adults), at(r, to, all), at(r, to, children), at(r, to, adults)];
    if (!v.every((x): x is number => typeof x === 'number')) continue;
    const [a, ak, aa, b, bk, ba] = v as [number, number, number, number, number, number];
    out.centers += 1;
    out.none.a += ak + aa;
    out.none.b += bk + ba;
    out.a += a - ak - aa;
    out.b += b - bk - ba;
  }
  return out;
}

/** Health centers in one of the two files and not in the other. They are in no comparison. */
export function onlyOneYear(): { onlyFirst: number; onlyLast: number; both: number } {
  const { from, to } = latestPair();
  const rows = [...reports().values()].map((r) => [r.years.has(from), r.years.has(to)] as const);
  return { onlyFirst: rows.filter(([a, b]) => a && !b).length, onlyLast: rows.filter(([a, b]) => !a && b).length, both: rows.filter(([a, b]) => a && b).length };
}

// ---------------------------------------------------------------------------------------------
// The states

/**
 * What a state's figure needs before it is printed: health centers counted, and patients on the line in each of the two
 * years. Asking it of one year alone would let in a state that fell below the number and keep out one that rose past it.
 * Beside this, no one health center may have more than half of the patients, and rule 4 holds. None of it looks at
 * which way a count moved, or how far.
 */
export const STATE_RULE = { centers: 10, patients: 10_000 } as const;
/** The size a state needs. The page on opioid use disorder asks the same of all patients in the years it covers. */
export const largeEnough = (p: Pair): boolean => p.centers >= STATE_RULE.centers && p.a >= STATE_RULE.patients && p.b >= STATE_RULE.patients;
export interface StatePatients {
  code: string;
  name: string;
  /** By line: the comparison, or `null` when the state's figure is too small, rests on one health center, or could give away a withheld count. */
  pairs: Map<string, Pair | null>;
  /** The lines on which the state is large enough, shown or not, and which way the count went, as the change is printed (0.0% is level): for the counts of states alone. */
  large: Map<string, 'up' | 'down' | 'level'>;
}
let stateCache: StatePatients[] | undefined;
export function patientStates(): StatePatients[] {
  const { from, to } = latestPair();
  stateCache ??= listByState().map((g) => {
    const keys = g.rows.map((r) => r.key);
    const pairs: StatePatients['pairs'] = new Map();
    const large: StatePatients['large'] = new Map();
    for (const l of LINES) {
      const p = pairOf(l, from, to, keys);
      if (largeEnough(p)) large.set(l.id, pairChange(p) === '0.0%' ? 'level' : p.b > p.a ? 'up' : 'down');
      pairs.set(l.id, largeEnough(p) && !p.oneHolds && !oneWithheld(l, from, to, keys) ? p : null);
    }
    return { code: g.code, name: placeName(g.code), pairs, large };
  });
  return stateCache;
}
export interface StateCount {
  all: number;
  up: number;
  down: number;
  level: number;
}
/** For one line, how many states are large enough and which way they went: all of them, and those the rule leaves out. */
export function statesOn(id: string): { large: StateCount; hidden: StateCount } {
  const of = (list: readonly StatePatients[]): StateCount => {
    const went = (way: 'up' | 'down' | 'level'): number => list.filter((s) => s.large.get(id) === way).length;
    return { all: list.length, up: went('up'), down: went('down'), level: went('level') };
  };
  const large = patientStates().filter((s) => s.large.has(id));
  return { large: of(large), hidden: of(large.filter((s) => !s.pairs.get(id))) };
}

// ---------------------------------------------------------------------------------------------
// What the page's sentences take as given

/**
 * If new files make one of these untrue, the build stops here, and the page needs new words: more patients in all; more
 * with insurance and fewer without; private insurance and Medicare up; Medicaid about level; uninsured children and
 * agricultural workers down, with and without the one health center that moved the most and the ten that did, those ten
 * with more than half of the fall, after a rise the year before.
 */
export function patientsHeadline(): Record<'all' | 'older' | 'children' | 'privateAdults' | 'privateChildren' | 'medicare' | 'medicaidAdults' | 'medicaidChildren' | 'noneChildren' | 'noneAdults' | 'agricultural' | 'raceUnknown' | 'ethnicityUnknown' | 'incomeUnknown' | 'incomeLow', Pair> {
  const p = {
    all: mustCompare('all'), older: mustCompare('older'), children: mustCompare('children'),
    privateAdults: mustCompare('private-adults'), privateChildren: mustCompare('private-children'), medicare: mustCompare('medicare-adults'),
    medicaidAdults: mustCompare('medicaid-adults'), medicaidChildren: mustCompare('medicaid-children'),
    noneChildren: mustCompare('uninsured-children'), noneAdults: mustCompare('uninsured-adults'), agricultural: mustCompare('agricultural'),
    raceUnknown: mustCompare('race-unknown'), ethnicityUnknown: mustCompare('ethnicity-unknown'), incomeUnknown: mustCompare('income-unknown'), incomeLow: mustCompare('income-100'),
  };
  const cover = insured();
  const before = (id: string): Pair => mustCompare(id, latestPair().from - 1, latestPair().from);
  const since = (id: string): Pair => mustCompare(id, latestPair().from - 1, latestPair().to);
  const rises = [p.all, p.older, p.privateAdults, p.privateChildren, p.medicare, p.raceUnknown, p.ethnicityUnknown, p.incomeLow];
  const falls = [p.noneChildren, p.noneAdults, p.agricultural, p.incomeUnknown];
  const ordered = latestPairs();
  const ten = withoutMost('agricultural', 10);
  const holds =
    [...rises, ...falls].every((x) => !x.oneDecides) &&
    rises.every((x) => x.b > x.a && x.up > x.down) &&
    falls.every((x) => x.b < x.a) &&
    [p.noneChildren, p.noneAdults, p.agricultural].every((x) => x.down > x.up) &&
    cover.b > cover.a && cover.none.b < cover.none.a &&
    ten.rest.b < ten.rest.a && ten.theirs > 0.5 &&
    [p.medicaidAdults, p.medicaidChildren, p.children].every((x) => Math.abs(changeNumber(x)) < 0.5) &&
    ordered[ordered.length - 1] === p2(ordered, 'uninsured-children') && ordered[ordered.length - 2] === p2(ordered, 'agricultural') &&
    before('uninsured-children').b > before('uninsured-children').a && since('uninsured-children').b > since('uninsured-children').a;
  if (!holds) throw new Error('The findings on /health-centers/patients/ no longer hold. Read the new counts and rewrite its first screen');
  return p;
}
const p2 = (pairs: readonly Pair[], id: string): Pair | undefined => pairs.find((x) => x.line.id === id);

/**
 * The agricultural line before the years it can be compared in: its title was another one, so this is said in a
 * sentence with that caution and stands in no table.
 */
export function agriculturalBefore(): { year: number; a: number; b: number; now: { a: number; b: number }; was: string; is: string } {
  const l = lineOf('agricultural');
  const { from, to } = latestPair();
  const year = from - 1;
  if (l.from !== from) throw new Error('The agricultural line can now be compared over more than two years: rewrite the sentence about the year before');
  const sums = (x: number, y: number): Two => {
    const rows = [...reports().values()].map((r) => [at(r, x, l), at(r, y, l)] as const).filter((v): v is readonly [number, number] => typeof v[0] === 'number' && typeof v[1] === 'number');
    return total(rows.map(([a, b]) => ({ a, b })));
  };
  const words = (y: number): string => titleOf(l.cells[0]!, y).line.replace(/ \(All health centers report this line\)$/, '');
  return { year, ...sums(year, from), now: sums(year, to), was: words(year), is: words(from) };
}

/**
 * Why ages start in 2022 (rule 3): patients under 1 at the health centers with printed counts in the last year before
 * and the first year after, and patients aged 1 beside them. The build stops if the two no longer look like that.
 */
export function ageDay(): AgeDay {
  reports();
  const { under, one } = ages;
  if (under.a === 0 || under.b > under.a * 0.8 || Math.abs(one.b / one.a - 1) > 0.05) throw new Error('The ages under 1 and at 1 no longer look like a new day for taking a patient’s age');
  return ages;
}

// ---------------------------------------------------------------------------------------------
// The downloads

const quote = (v: string | number): string => {
  const t = String(v);
  return /[",\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};
const csv = (rows: readonly (readonly (string | number)[])[]): string => `${rows.map((r) => r.map(quote).join(',')).join('\n')}\n`;
/** A percentage as a plain number, for a spreadsheet: -8.7. */
const plain = (percent: string): string => percent.replace(/[+%,]/g, '').replace('−', '-');

function nationalCsv(): string {
  const rows = LINES.flatMap((l) =>
    yearly(l).flatMap(({ pair: p }) =>
      p ? [[GROUPS[l.group], l.name, l.where, p.from, p.to, p.centers, p.left.all, p.a, p.b, plain(pairChange(p)), p.up, p.down, p.level, p.zero, plain(restChange(p))]] : [],
    ),
  );
  return csv([['group', 'patients', 'hrsa_table_and_line', 'first_year', 'second_year', 'health_centers_counted', 'health_centers_left_out', 'patients_first_year', 'patients_second_year', 'change_percent', 'health_centers_up', 'health_centers_down', 'health_centers_same_above_0', 'health_centers_0_in_both_years', 'change_percent_without_the_one_that_moved_most'], ...rows]);
}
function statesCsv(): string {
  const { from, to } = latestPair();
  const rows = patientStates().flatMap((s) =>
    LINES.map((l) => {
      const p = s.pairs.get(l.id);
      const start = [s.code, s.name, GROUPS[l.group], l.name, from, to];
      return p ? [...start, 'yes', p.centers, p.left.all, p.a, p.b, plain(pairChange(p)), p.up, p.down, p.level, p.zero, plain(restChange(p))] : [...start, 'no', '', '', '', '', '', '', '', '', '', ''];
    }),
  );
  return csv([['state', 'name', 'group', 'patients', 'first_year', 'second_year', 'shown', 'health_centers_counted', 'health_centers_left_out', 'patients_first_year', 'patients_second_year', 'change_percent', 'health_centers_up', 'health_centers_down', 'health_centers_same_above_0', 'health_centers_0_in_both_years', 'change_percent_without_the_one_that_moved_most'], ...rows]);
}

function chartsCsv(): string {
  const all = CHARTS.map((id) => series(id));
  return csv([['patients', 'hrsa_table_and_line', 'health_centers_counted', ...all[0]!.years.map((y) => `patients_${y}`), 'title_changed_in'], ...all.map((s) => [s.line.name, s.line.where, s.centers, ...s.values, s.retitled.join(' and ')])]);
}

export interface PatientFile {
  name: string;
  what: string;
  text: () => string;
}
/** The files offered, each made from the same counts the page shows. */
export const PATIENT_FILES: readonly PatientFile[] = [
  { name: 'national.csv', what: 'Each group of patients, each year beside the next: the health centers counted and left out, their patients in both years, the change with and without the one health center that moved the most, and how many went up or down', text: nationalCsv },
  { name: 'states.csv', what: 'The latest two years for each group in each state and territory, where the figure can be shown: the change with and without the one health center that moved the most', text: statesCsv },
  { name: 'charts.csv', what: 'The counts behind the six charts, at the health centers with a printed count in every year', text: chartsCsv },
];
const textCache = new Map<string, string>();
export function patientFile(name: string): string {
  const file = PATIENT_FILES.find((f) => f.name === name);
  if (!file) throw new Error(`No file ${name}`);
  if (!textCache.has(name)) textCache.set(name, file.text());
  return textCache.get(name)!;
}
