/**
 * What health centers charged for care and what they collected, by who paid: the one place the pages under
 * /health-centers/payers/ and their downloads get a number from. Everything is counted when the site is built, from
 * ClinX's copy of the reports health centers file with HRSA (src/data/health-centers/records).
 *
 * The lines, all from Table 9D, "Patient-related revenue":
 *   line 3    Medicaid              line 12   private insurance
 *   line 6    Medicare              line 13   patients themselves
 *   line 9    other public programs line 14   all of them
 * The columns: a, full charges by the health center's own price list; b, money received in the year; c1 and c2,
 * settlements and top-ups for this year's visits and for earlier years; c3, quality and other payments; c4, money paid
 * back; d, adjustments agreed with an insurer; e, sliding fee discounts and f, bad debt, both on line 13 alone.
 *
 * HRSA withholds the whole table for about half of the health centers. The rules:
 *   1. A withheld table adds nothing to any figure, and nothing is guessed for it. No figure is said to be the country's.
 *   2. A middle, or a quarter point, is given only where ten or more health centers have a published figure for it
 *      (ENOUGH). With fewer the page says "Too few".
 *   3. Dollars are added up for two groups alone: every health center published for a year, and those published in every
 *      year from 2022. The same two groups are the only ones for which a share of dollars is given.
 *   4. A figure for each dollar charged needs a printed amount collected and a charge above 0. A blank is not a 0.
 *   5. Changes over the years are read from 2022, at the same health centers in every year. For 2021 HRSA published the
 *      table of 94 health centers, which is too few of 1,373 to stand beside the rest.
 *   6. Other public programs have no change over the years: the line held the COVID-19 program for uninsured patients
 *      up to 2022 and not after.
 *   7. HRSA gives the lines and columns used here one title in all years from 2022, and line 9 one title since that
 *      program left it. A new title stops the build, and so does a table withheld in part.
 *   8. Nothing is ranked. Lists are A to Z.
 */
import { centerAnchor } from './hc-grants';
import { KINDS as INSURED, inYear as insuredIn, insuranceCenters, type KindId } from './hc-insurance';
import { patientsDay, titleOf } from './hc-patients';
import { ENOUGH } from './hc-peers';
import { MARKS, centerPath, headerRows, linesOf, listByState, listRows, placeName, rawFile, recordsSource, type ListRow } from './hc-records';
import { count } from './kit';
import { SITE_URL } from './site';

export { ENOUGH };
export const PAYERS_PATH = '/health-centers/payers/';
export const PAYERS_DATA = '/data/health-centers/payers/';
export const PAYERS_NAME = 'Charges and payments';
export const payersStatePath = (code: string): string => `${PAYERS_PATH}${code.toLowerCase()}/`;
/** The day HRSA's report files were copied. */
export const payersDay = patientsDay;

// ---------------------------------------------------------------------------------------------
// The lines and the columns

/** In the order of HRSA's form. */
export const PAYERS = [
  { id: 'medicaid', line: 3, name: 'Medicaid' },
  { id: 'medicare', line: 6, name: 'Medicare' },
  { id: 'public', line: 9, name: 'Other public programs' },
  { id: 'private', line: 12, name: 'Private insurance' },
  { id: 'patients', line: 13, name: 'Patients themselves' },
  { id: 'all', line: 14, name: 'All of them' },
] as const;
export type PayerId = (typeof PAYERS)[number]['id'];
export const payerOf = (id: PayerId): (typeof PAYERS)[number] => PAYERS.find((p) => p.id === id)!;

const ON_ALL = { charged: 'a', collected: 'b' } as const;
const ON_MEDICAID = { current: 'c1', earlier: 'c2', other: 'c3', paidBack: 'c4' } as const;
const ON_PATIENTS = { sliding: 'e', badDebt: 'f' } as const;
const TABLE = 'Table 9D';
const SHEET = 'Table9D';
const cellId = (line: number, column: string): string => `t9d_l${line}_c${column}`;
const USED: readonly string[] = [
  ...PAYERS.flatMap((p) => Object.values(ON_ALL).map((c) => cellId(p.line, c))),
  ...Object.values(ON_MEDICAID).map((c) => cellId(payerOf('medicaid').line, c)),
  ...Object.values(ON_PATIENTS).map((c) => cellId(payerOf('patients').line, c)),
];

/** The first year whose tables are compared (rule 5). */
export const SINCE = 2022;
export const payersYears = (): readonly number[] => recordsSource().years;
export const sinceYears = (): number[] => payersYears().filter((y) => y >= SINCE);
export const lastYear = (): number => recordsSource().latest_year;

/** HRSA's own title of each line (rule 7). */
export function titles(): { id: PayerId; line: number; title: string }[] {
  for (const cell of USED) {
    const years = cell.startsWith(cellId(payerOf('public').line, '')) ? sinceYears().filter((y) => !covidLineYears().includes(y)) : sinceYears();
    const seen = new Set(years.map((y) => JSON.stringify(titleOf(cell, y))));
    if (seen.size !== 1) throw new Error(`${TABLE}, ${cell}: HRSA changed the title. Read the new words before comparing the years`);
  }
  return PAYERS.map((p) => ({ id: p.id, line: p.line, title: titleOf(cellId(p.line, 'a'), lastYear()).line }));
}
/** HRSA's own title of each column the page uses. */
export function columnTitles(): { column: string; title: string }[] {
  const [medicaid, patients] = [payerOf('medicaid').line, payerOf('patients').line];
  return [
    ...[...Object.values(ON_ALL), ...Object.values(ON_MEDICAID)].map((c) => ({ column: c, title: titleOf(cellId(medicaid, c), lastYear()).column })),
    ...Object.values(ON_PATIENTS).map((c) => ({ column: c, title: titleOf(cellId(patients, c), lastYear()).column })),
  ];
}
/** The years whose report had a line for the COVID-19 program for uninsured patients (rule 6). */
export const covidLineYears = (): number[] => payersYears().filter((y) => linesOf(y).some((l) => l.uiid.toLowerCase() === 't9d_l8c_ca'));

// ---------------------------------------------------------------------------------------------
// The cells

const markOf = (name: (typeof MARKS)[number]['name']): string => MARKS.find((m) => m.name === name)!.mark;
const NO_ENTRY = markOf('no_entry');
const CONFIDENTIAL = markOf('withheld_confidential');

/** One amount: whole dollars, or `null` for no entry. HRSA's files write some round amounts short, 1e+05 for 100,000. */
export type Amount = number | null;
export function readAmount(value: string | null | undefined, where: string): Amount {
  if (value === NO_ENTRY) return null;
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d*|\d(?:\.\d+)?e\+\d{2})$/.test(value)) throw new Error(`${where}: ${value === undefined ? 'no cell' : `${String(value)} is not whole dollars of 0 or more, or no entry`}`);
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw new Error(`${where}: ${value} is not whole dollars`);
  return n;
}

export interface Money {
  charged: Amount;
  collected: Amount;
}
/** The table of one report, where HRSA published it. */
export interface PayerTable {
  by: Record<PayerId, Money>;
  medicaid: Record<keyof typeof ON_MEDICAID, Amount>;
  patients: Record<keyof typeof ON_PATIENTS, Amount>;
}
export interface PayersYear {
  year: number;
  /** All patients of the report. */
  patients: number;
  urban: boolean;
  /** Undefined where HRSA withholds the table. */
  table?: PayerTable;
}
export interface PayersCenter {
  key: string;
  row: ListRow;
  /** Earliest first: only the years HRSA's files list the health center. */
  years: PayersYear[];
}
interface CenterFile {
  key: string;
  years: Record<string, { tables: Record<string, { status: string }>; values: Record<string, string | null> }>;
}
/** Whether HRSA withholds the table of one report. A table withheld in part stops the build (rule 7). */
export function isWithheld(status: string | undefined, values: readonly (string | null | undefined)[], where: string): boolean {
  const marked = values.filter((v) => v === CONFIDENTIAL).length;
  if (values.length > 0 && (status === 'row_withheld_unnamed' || (status === 'row_present' && marked === values.length))) return true;
  if (status !== 'row_present' || marked > 0) throw new Error(`${where}: ${TABLE} is ${status ?? 'missing'}, with ${marked} of ${values.length} cells withheld`);
  return false;
}

let cache: PayersCenter[] | undefined;
/** Every health center in HRSA's files, in the order of the records: by state, A to Z, then by name. */
export function payersCenters(): PayersCenter[] {
  if (cache) return cache;
  titles();
  // HRSA's files write some field IDs in a different case from year to year.
  const ids = new Map(payersYears().map((year) => [year, new Map(linesOf(year).map((l) => [l.uiid.toLowerCase(), l.uiid]))]));
  const inTable = new Map(payersYears().map((year) => [year, linesOf(year).filter((l) => l.table === TABLE).map((l) => l.uiid)]));
  const setting = new Map(headerRows().map((h) => [`${h.key}/${h.year}`, h.urbanRural]));
  let read = 0;
  cache = listRows().map((row) => {
    const doc = JSON.parse(rawFile(`centers/${row.key}.json`)) as CenterFile;
    if (doc.key !== row.key) throw new Error(`centers/${row.key}.json holds ${doc.key}`);
    const years = Object.entries(doc.years)
      .map(([y, report]): PayersYear => {
        const year = Number(y);
        const where = `${row.key} in ${year}`;
        const got = (cell: string): Amount => readAmount(report.values[ids.get(year)?.get(cell) ?? ''], `${where}, ${cell}`);
        const patients = got('t3b_l8_cd');
        if (patients === null || patients === 0) throw new Error(`${where}: no patients are reported`);
        const place = setting.get(`${row.key}/${year}`);
        if (place !== 'Urban' && place !== 'Rural') throw new Error(`${where}: "${place ?? 'nothing'}" is not a setting the page knows`);
        read += 1;
        const base = { year, patients, urban: place === 'Urban' };
        if (isWithheld(report.tables[SHEET]?.status, inTable.get(year)!.map((id) => report.values[id]), where)) return base;
        const side = <K extends string>(line: number, columns: Record<K, string>): Record<K, Amount> => Object.fromEntries(Object.entries<string>(columns).map(([k, c]) => [k, got(cellId(line, c))])) as Record<K, Amount>;
        const by = Object.fromEntries(PAYERS.map((p) => [p.id, side(p.line, ON_ALL)])) as Record<PayerId, Money>;
        for (const c of ['charged', 'collected'] as const) {
          const parts = PAYERS.filter((p) => p.id !== 'all').reduce((t, p) => t + (by[p.id][c] ?? 0), 0);
          if (parts !== (by.all[c] ?? 0)) throw new Error(`${where}: the lines of ${TABLE} do not add up to its total, ${c}`);
        }
        return { ...base, table: { by, medicaid: side(payerOf('medicaid').line, ON_MEDICAID), patients: side(payerOf('patients').line, ON_PATIENTS) } };
      })
      .sort((a, b) => a.year - b.year);
    return { key: row.key, row, years };
  });
  if (read !== headerRows().length) throw new Error(`${read} reports were read, and health-centers.csv lists ${headerRows().length}`);
  return cache;
}
export const inYear = (c: PayersCenter, year: number): PayersYear | undefined => c.years.find((y) => y.year === year);
export const tableOf = (c: PayersCenter, year: number): PayerTable | undefined => inYear(c, year)?.table;
export const publishedYears = (c: PayersCenter): number[] => c.years.filter((y) => y.table).map((y) => y.year);

let byKey: Map<string, PayersCenter> | undefined;
/** The address of one health center's figures on its state's page, or nothing where HRSA withholds the table in every year. */
export function payersCenterPath(key: string): string | undefined {
  byKey ??= new Map(payersCenters().map((c) => [c.key, c]));
  const center = byKey.get(key);
  if (!center) throw new Error(`No health center ${key}`);
  return publishedYears(center).length === 0 ? undefined : `${payersStatePath(center.row.state)}#${centerAnchor(key)}`;
}

// ---------------------------------------------------------------------------------------------
// For each dollar charged

/** Collected for each dollar charged on one line, or nothing (rule 4). */
export const perDollar = (m: Money | undefined): number | undefined => (m && m.charged !== null && m.charged > 0 && m.collected !== null ? m.collected / m.charged : undefined);
/** A discount or a write-off for each dollar charged to patients. */
export const offPerDollar = (t: PayerTable, what: keyof typeof ON_PATIENTS): number | undefined => {
  const [off, charged] = [t.patients[what], t.by.patients.charged];
  return off !== null && charged !== null && charged > 0 ? off / charged : undefined;
};

/** The middle of a list and its quarter points, by the straight line between the two nearest (QUARTILE.INC in Excel). */
export interface Middle {
  n: number;
  low: number;
  middle: number;
  high: number;
}
/** Nothing with fewer than ten figures (rule 2). */
export function middleOf(values: readonly (number | undefined)[]): Middle | undefined {
  const sorted = values.filter((v): v is number => v !== undefined).sort((a, b) => a - b);
  if (sorted.length < ENOUGH) return undefined;
  const at = (q: number): number => {
    const x = (sorted.length - 1) * q;
    const i = Math.floor(x);
    return sorted[i]! + ((sorted[i + 1] ?? sorted[i]!) - sorted[i]!) * (x - i);
  };
  return { n: sorted.length, low: at(0.25), middle: at(0.5), high: at(0.75) };
}
/** The middle health center of a group on one line in one year. */
export const middleIn = (centers: readonly PayersCenter[], year: number, id: PayerId): Middle | undefined => middleOf(centers.map((c) => perDollar(tableOf(c, year)?.by[id])));
export const must = <T>(value: T | undefined, what: string): T => {
  if (value === undefined) throw new Error(`${what} on ${PAYERS_PATH} has too few health centers`);
  return value;
};
const countryCache = new Map<string, Middle>();
const kept = (key: string, find: () => Middle): Middle => {
  if (!countryCache.has(key)) countryCache.set(key, find());
  return countryCache.get(key)!;
};
/** The middle of every health center published for a year. */
export const countryMiddle = (year: number, id: PayerId): Middle => kept(`${id}/${year}`, () => must(middleIn(payersCenters(), year, id), `${id} in ${year}`));
/** The same, for what was taken off each dollar charged to patients. */
export const countryOff = (year: number, what: keyof typeof ON_PATIENTS): Middle =>
  kept(`${what}/${year}`, () => must(middleOf(payersCenters().map((c) => (tableOf(c, year) ? offPerDollar(tableOf(c, year)!, what) : undefined))), `${what} in ${year}`));

// ---------------------------------------------------------------------------------------------
// Who is published

export interface YearCount {
  year: number;
  reports: number;
  published: number;
  withheld: number;
  /** The published health centers' share of all patients, from 0 to 1. */
  patients: number;
}
export function yearCounts(): YearCount[] {
  return payersYears().map((year) => {
    const rows = payersCenters().flatMap((c) => inYear(c, year) ?? []);
    const out = rows.filter((r) => r.table);
    const add = (list: readonly PayersYear[]): number => list.reduce((t, r) => t + r.patients, 0);
    return { year, reports: rows.length, published: out.length, withheld: rows.length - out.length, patients: add(out) / add(rows) };
  });
}
export interface Group {
  centers: number;
  /** Patients at the middle health center. */
  size: number;
  /** Shares from 0 to 1: health centers that HRSA labels urban, and patients by main insurance. */
  urban: number;
  insured: Record<KindId, number>;
}
/** The published and the withheld side by side in one year, from the tables HRSA publishes for all of them. */
export function sideBySide(year = lastYear()): { published: Group; withheld: Group } {
  const insured = new Map(insuranceCenters().map((c) => [c.key, insuredIn(c, year)]));
  const group = (want: boolean): Group => {
    const list = payersCenters().flatMap((c) => {
      const y = inYear(c, year);
      return y && Boolean(y.table) === want ? [{ ...y, key: c.key }] : [];
    });
    const patients = list.reduce((t, y) => t + y.patients, 0);
    const on = (kind: KindId): number =>
      list.reduce((t, y) => {
        const i = insured.get(y.key)!;
        return t + [i.adults[kind], i.children[kind]].reduce<number>((n, v) => n + (typeof v === 'number' ? v : 0), 0);
      }, 0) / patients;
    return { centers: list.length, size: must(middleOf(list.map((y) => y.patients)), 'A group').middle, urban: list.filter((y) => y.urban).length / list.length, insured: Object.fromEntries(INSURED.map((k) => [k.id, on(k.id)])) as Record<KindId, number> };
  };
  return { published: group(true), withheld: group(false) };
}
/** The first compared year's middles, for the health centers still published in the latest year and for those withheld since. */
export function sinceWithheld(id: PayerId): { still: Middle; since: Middle } {
  const before = payersCenters().filter((c) => tableOf(c, SINCE) && inYear(c, lastYear()));
  return { still: must(middleIn(before.filter((c) => tableOf(c, lastYear())), SINCE, id), 'Still published'), since: must(middleIn(before.filter((c) => !tableOf(c, lastYear())), SINCE, id), 'Withheld since') };
}

// ---------------------------------------------------------------------------------------------
// The same health centers

let sameCache: PayersCenter[] | undefined;
/** The health centers whose table HRSA published in every year from 2022. */
export function sameCenters(): PayersCenter[] {
  sameCache ??= payersCenters().filter((c) => sinceYears().every((y) => tableOf(c, y)));
  return sameCache;
}
export interface SameLine {
  id: PayerId;
  /** The health centers with a figure in every year: the same ones each time. */
  n: number;
  years: { year: number; middle: number }[];
}
/** The health centers whose middles are compared on one line: those of `sameCenters()` with a figure on it in every year. */
function sameOn(id: PayerId): PayersCenter[] {
  if (id === 'public') throw new Error('Other public programs are not compared over the years (rule 6)');
  return sameCenters().filter((c) => sinceYears().every((y) => perDollar(tableOf(c, y)!.by[id]) !== undefined));
}
export function sameLine(id: PayerId): SameLine {
  const centers = sameOn(id);
  return { id, n: centers.length, years: sinceYears().map((year) => ({ year, middle: must(middleIn(centers, year, id), id).middle })) };
}
/** The four kinds of payer with a change over the years. */
export const COMPARED = ['medicaid', 'medicare', 'private', 'patients'] as const;

const sum = (values: readonly Amount[]): number => values.reduce<number>((t, v) => t + (v ?? 0), 0);
/** The two groups with dollars added up (rule 3): every health center published for the year, or the same ones each year. */
export type Together = 'published' | 'same';
const tablesOf = (who: Together, year: number): PayerTable[] => (who === 'same' ? sameCenters() : payersCenters()).flatMap((c) => tableOf(c, year) ?? []);
export function moneyOf(who: Together, year: number, id: PayerId): { charged: number; collected: number } {
  const tables = tablesOf(who, year);
  return { charged: sum(tables.map((t) => t.by[id].charged)), collected: sum(tables.map((t) => t.by[id].collected)) };
}
export interface PatientDollar {
  year: number;
  charged: number;
  collected: number;
  sliding: number;
  badDebt: number;
  /** What is left: the change in what patients owe, from the start of the year to its end. */
  rest: number;
}
/** What became of the dollars charged to patients. */
export function patientDollar(who: Together, year: number): PatientDollar {
  const tables = tablesOf(who, year);
  const { charged, collected } = moneyOf(who, year, 'patients');
  const [sliding, badDebt] = [sum(tables.map((t) => t.patients.sliding)), sum(tables.map((t) => t.patients.badDebt))];
  return { year, charged, collected, sliding, badDebt, rest: charged - collected - sliding - badDebt };
}
export interface MedicaidDollar {
  year: number;
  collected: number;
  current: number;
  earlier: number;
  other: number;
  /** Everything collected that is in none of the three. */
  usual: number;
  paidBack: number;
}
/** What the dollars collected from Medicaid were for. */
export function medicaidDollar(year: number): MedicaidDollar {
  const tables = tablesOf('same', year);
  const { collected } = moneyOf('same', year, 'medicaid');
  const of = (k: keyof typeof ON_MEDICAID): number => sum(tables.map((t) => t.medicaid[k]));
  const [current, earlier, other] = [of('current'), of('earlier'), of('other')];
  return { year, collected, current, earlier, other, usual: collected - current - earlier - other, paidBack: of('paidBack') };
}
/** The middle for Medicaid with money for earlier years left out, at the health centers of `sameLine('medicaid')`. */
export function withoutEarlier(year: number): number {
  const id = 'medicaid';
  const centers = sameOn(id);
  return must(
    middleOf(
      centers.map((c) => {
        const t = tableOf(c, year)!;
        return (t.by[id].collected! - (t.medicaid.earlier ?? 0)) / t.by[id].charged!;
      }),
    ),
    id,
  ).middle;
}

// ---------------------------------------------------------------------------------------------
// For each Medicaid patient

export interface PerPatient {
  n: number;
  years: { year: number; collected: Middle; charged: Middle }[];
}
/** Patients with Medicaid as their main insurance in one report, where HRSA printed both ages. */
export function medicaidPatients(key: string, year: number): number | undefined {
  insuredByKey ??= new Map(insuranceCenters().map((c) => [c.key, c]));
  const y = insuredIn(insuredByKey.get(key)!, year);
  const [a, c] = [y?.adults.medicaid, y?.children.medicaid];
  return typeof a === 'number' && typeof c === 'number' && a + c > 0 ? a + c : undefined;
}
let insuredByKey: Map<string, ReturnType<typeof insuranceCenters>[number]> | undefined;
/** Medicaid's money for each Medicaid patient of one report, or nothing where the table or a count is withheld or blank. */
export function eachMedicaidPatient(c: PayersCenter, year: number, what: keyof Money = 'collected'): number | undefined {
  const [amount, patients] = [tableOf(c, year)?.by.medicaid[what] ?? null, medicaidPatients(c.key, year)];
  return amount !== null && patients !== undefined ? amount / patients : undefined;
}
/** The middle of every health center published for a year, for each Medicaid patient. */
export const countryEach = (year: number): Middle => kept(`each/${year}`, () => must(middleOf(payersCenters().map((c) => eachMedicaidPatient(c, year))), `For each Medicaid patient in ${year}`));
/** Collected and charged for each Medicaid patient at the middle health center, at the same ones in every year. */
export function perMedicaidPatient(): PerPatient {
  const centers = sameCenters().filter((c) => sinceYears().every((y) => eachMedicaidPatient(c, y, 'collected') !== undefined && eachMedicaidPatient(c, y, 'charged') !== undefined));
  const middle = (year: number, what: keyof Money): Middle => must(middleOf(centers.map((c) => eachMedicaidPatient(c, year, what))), 'For each Medicaid patient');
  return { n: centers.length, years: sinceYears().map((year) => ({ year, collected: middle(year, 'collected'), charged: middle(year, 'charged') })) };
}

// ---------------------------------------------------------------------------------------------
// The states

export interface StatePayers {
  code: string;
  name: string;
  centers: PayersCenter[];
}
let stateCache: StatePayers[] | undefined;
/** Each state and territory, A to Z, with its health centers. */
export function payersStates(): StatePayers[] {
  if (stateCache) return stateCache;
  const by = new Map<string, PayersCenter[]>();
  for (const c of payersCenters()) by.set(c.row.state, [...(by.get(c.row.state) ?? []), c]);
  stateCache = listByState().map((g) => ({ code: g.code, name: placeName(g.code), centers: by.get(g.code)! }));
  return stateCache;
}
export const reportsIn = (centers: readonly PayersCenter[], year: number): number => centers.filter((c) => inYear(c, year)).length;
export const publishedIn = (centers: readonly PayersCenter[], year: number): number => centers.filter((c) => tableOf(c, year)).length;
/** The states with a page: those with a published table in at least one year. */
export const pagedStates = (): StatePayers[] => payersStates().filter((s) => s.centers.some((c) => publishedYears(c).length > 0));
/** The states with enough health centers published in the latest year for a middle of their own (rule 2). */
export const comparedStates = (): StatePayers[] => payersStates().filter((s) => publishedIn(s.centers, lastYear()) >= ENOUGH);

// ---------------------------------------------------------------------------------------------
// Figures as the pages write them

export const TOO_FEW = 'Too few';
export const WITHHELD = 'Withheld';
/** Whole cents, rounded half up. */
export const centsIn = (perOne: number): number => Math.round(perOne * 100);
/** "83 cents", for a figure under a dollar. */
export function cents(perOne: number): string {
  const n = centsIn(perOne);
  if (n === 1 || n >= 100) throw new Error(`${n} cents needs other words`);
  return `${n} cents`;
}
/** "$0.83", or "$1,204" for a figure of ten dollars or more. Less than half a cent is not nothing, so it never reads "$0.00". */
export function forOne(perOne: number): string {
  if (perOne > 0 && centsIn(perOne) === 0) return 'Under $0.01';
  return perOne >= 10 ? `$${count(Math.round(perOne))}` : `$${(centsIn(perOne) / 100).toFixed(2)}`;
}
/** A line of one published report: the figure for each dollar charged, or why there is none. */
export function lineWords(m: Money): string {
  const value = perDollar(m);
  if (value !== undefined) return forOne(value);
  return m.charged === 0 ? 'No charges' : 'No entry';
}
export const percent = (share: number, places = 0): string => `${(share * 100).toFixed(places)}%`;

// ---------------------------------------------------------------------------------------------
// What the page's sentences take as given

/**
 * The page says: that HRSA withholds the table for about half of the health centers, and those served more than half of
 * the patients; that the middle health center collected the most of a dollar from Medicaid, then Medicare, then private
 * insurance, then patients; that from 2022 to the latest year none of the four moved by two cents, and that Medicaid's
 * went down in 2023 and came back; that a third or so were paid more by Medicaid than they charged it; that sliding fee
 * discounts were the largest part of the dollars charged to patients, more than half; that money for each Medicaid
 * patient rose every year, and charges did too; that more than half of all the money collected was Medicaid's; that the
 * withheld health centers are larger and more of their patients have Medicaid; and that those withheld since 2022 had
 * close to the same middles for Medicaid and private insurance then, and lower ones for Medicare and patients.
 * If new files make one of these untrue, the build stops here, and the page needs new words.
 */
let checked = false;
export function checkFindings(): void {
  if (checked) return;
  const [since, to] = [SINCE, lastYear()];
  const [latest] = yearCounts().slice(-1) as [YearCount];
  const at = (id: PayerId): number => countryMiddle(to, id).middle;
  const order = COMPARED.map(at);
  const moved = COMPARED.map((id) => {
    const l = sameLine(id).years;
    return Math.abs(l[l.length - 1]!.middle - l[0]!.middle);
  });
  const above = payersCenters().filter((c) => (perDollar(tableOf(c, to)?.by.medicaid) ?? 0) > 1).length / countryMiddle(to, 'medicaid').n;
  const dollars = [patientDollar('published', to), ...sinceYears().map((y) => patientDollar('same', y))];
  const patient = perMedicaidPatient().years;
  const rising = (of: (y: (typeof patient)[number]) => number): boolean => patient.every((y, i) => i === 0 || of(y) > of(patient[i - 1]!));
  const medicaid = sameLine('medicaid').years.map((y) => y.middle);
  const dip = medicaid[sinceYears().indexOf(2023)]!;
  const sides = sideBySide();
  const holds =
    latest.withheld / latest.reports > 0.45 && latest.withheld / latest.reports < 0.55 && latest.patients < 0.5 &&
    order.every((v, i) => i === 0 || v < order[i - 1]! - 0.02) && moved.every((m) => m < 0.02) && medicaid[0]! - dip > 0.02 && medicaid[2]! - dip > 0.02 && above > 0.25 && above < 0.4 &&
    dollars.every((d) => d.sliding > d.charged / 2 && d.collected > d.badDebt && d.rest > 0) && rising((y) => y.collected.middle) && rising((y) => y.charged.middle) &&
    moneyOf('published', to, 'medicaid').collected > moneyOf('published', to, 'all').collected / 2 &&
    sides.withheld.size > sides.published.size && sides.withheld.insured.medicaid - sides.published.insured.medicaid > 0.01 &&
    (['medicaid', 'private'] as const).every((id) => Math.abs(sinceWithheld(id).still.middle - sinceWithheld(id).since.middle) < 0.02) &&
    (['medicare', 'patients'] as const).every((id) => sinceWithheld(id).still.middle - sinceWithheld(id).since.middle > 0.02) &&
    covidLineYears().includes(since) && !covidLineYears().includes(since + 1);
  if (!holds) throw new Error(`The findings on ${PAYERS_PATH} no longer hold. Read the new counts and rewrite its words`);
  checked = true;
}

// ---------------------------------------------------------------------------------------------
// The downloads

const quote = (v: string | number): string => {
  const t = String(v);
  return /[",\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};
const csv = (rows: readonly (readonly (string | number)[])[]): string => `${rows.map((r) => r.map(quote).join(',')).join('\n')}\n`;
const FEW = 'too few';
const HIDDEN = 'withheld';
const ratio = (v: number | undefined): string => (v === undefined ? NO_ENTRY : v.toFixed(4));
const amount = (v: Amount): string | number => v ?? NO_ENTRY;
const fileName: Record<PayerId, string> = { medicaid: 'medicaid', medicare: 'medicare', public: 'other_public', private: 'private', patients: 'patients', all: 'all' };

function publishedCsv(): string {
  return csv([
    ['year', 'reports', 'table_published', 'table_withheld', 'published_share_of_all_patients_percent'],
    ...yearCounts().map((y) => [y.year, y.reports, y.published, y.withheld, (y.patients * 100).toFixed(1)]),
  ]);
}
function payersCsv(): string {
  const groups: { who: Together; name: string }[] = [{ who: 'published', name: 'every health center published for the year' }, { who: 'same', name: `published in every year from ${SINCE}` }];
  return csv([
    ['group', 'year', 'payer', 'hrsa_table_and_line', 'health_centers_counted', 'collected_per_dollar_charged_lower_quarter', 'collected_per_dollar_charged_middle', 'collected_per_dollar_charged_upper_quarter', 'charged_dollars_together', 'collected_dollars_together', 'sliding_fee_discount_dollars_together', 'bad_debt_dollars_together'],
    ...groups.flatMap(({ who, name }) =>
      sinceYears().flatMap((year) =>
        // The same health centers as on the page: those with a figure on the line in every year, and no other public programs (rule 6).
        PAYERS.filter((p) => who === 'published' || p.id !== 'public').map((p) => {
          const m = must(middleIn(who === 'same' ? sameOn(p.id) : payersCenters(), year, p.id), `${p.id} in ${year}`);
          const money = moneyOf(who, year, p.id);
          const d = patientDollar(who, year);
          return [name, year, p.name, `${TABLE}, line ${p.line}`, m.n, ratio(m.low), ratio(m.middle), ratio(m.high), money.charged, money.collected, ...(p.id === 'patients' ? [d.sliding, d.badDebt] : [NO_ENTRY, NO_ENTRY])];
        }),
      ),
    ),
  ]);
}
function statesCsv(): string {
  return csv([
    ['state', 'name', 'year', 'reports', 'table_published', ...PAYERS.flatMap((p) => [`${fileName[p.id]}_health_centers`, `${fileName[p.id]}_collected_per_dollar_charged_middle`])],
    ...payersStates().flatMap((s) =>
      sinceYears()
        .filter((year) => reportsIn(s.centers, year) > 0)
        .map((year) => [
          s.code, s.name, year, reportsIn(s.centers, year), publishedIn(s.centers, year),
          ...PAYERS.flatMap((p) => {
            const m = middleIn(s.centers, year, p.id);
            return m ? [m.n, ratio(m.middle)] : [FEW, FEW];
          }),
        ]),
    ),
  ]);
}
function centersCsv(): string {
  return csv([
    ['health_center', 'name', 'city', 'state', 'year', 'table', ...PAYERS.flatMap((p) => [`${fileName[p.id]}_charged`, `${fileName[p.id]}_collected`, `${fileName[p.id]}_collected_per_dollar_charged`]), 'patients_sliding_fee_discounts', 'patients_bad_debt', 'report_url'],
    ...payersCenters().flatMap((c) =>
      c.years.map(({ year, table: t }) => [
        c.key, c.row.name, c.row.city, c.row.state, year, t ? 'published' : HIDDEN,
        ...PAYERS.flatMap((p) => (t ? [amount(t.by[p.id].charged), amount(t.by[p.id].collected), ratio(perDollar(t.by[p.id]))] : [HIDDEN, HIDDEN, HIDDEN])),
        ...(t ? [amount(t.patients.sliding), amount(t.patients.badDebt)] : [HIDDEN, HIDDEN]),
        `${SITE_URL}${centerPath(c.key, year)}`,
      ]),
    ),
  ]);
}

export interface PayersFile {
  name: string;
  what: string;
  text: () => string;
}
/** The files offered, each made from the same counts the pages show. */
export const PAYERS_FILES: readonly PayersFile[] = [
  { name: 'who-is-published.csv', what: 'Each year’s reports, how many payment tables HRSA published and withheld, and the published health centers’ share of patients', text: publishedCsv },
  { name: 'by-payer.csv', what: 'Collected for each dollar charged, by who paid, year by year from 2022: the middle health center, the quarter points and the dollars together', text: payersCsv },
  { name: 'states.csv', what: 'The middle health center of each state and year with ten or more published', text: statesCsv },
  { name: 'centers.csv', what: 'Each health center’s own reports: charged and collected by who paid, sliding fee discounts and bad debt, as published, or marked withheld', text: centersCsv },
];
const textCache = new Map<string, string>();
export function payersFile(name: string): string {
  const file = PAYERS_FILES.find((f) => f.name === name);
  if (!file) throw new Error(`No file ${name}`);
  if (!textCache.has(name)) textCache.set(name, file.text());
  return textCache.get(name)!;
}
