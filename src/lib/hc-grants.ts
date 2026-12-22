/**
 * Federal grants to health centers, year by year: the one place the pages under /health-centers/federal-grants/
 * and their downloads get a number from. Everything is counted when the site is built, from ClinX's copy of the
 * reports health centers file with HRSA (src/data/health-centers/records).
 *
 * Seven cells of each report are read:
 *   Table 9E line 1g   the base grant ("Total Health Center")
 *   Table 9E line 1k   capital grants
 *   Table 9E line 1q   the COVID-19 total
 *   Table 9E line 1o   the part of the COVID-19 total that came from the American Rescue Plan
 *   Table 9E line 1    all grants from HRSA's Bureau of Primary Health Care: 1g + 1k + 1q
 *   Table 9E line 5    the total of other federal grants, which no other figure here includes
 *   Table 3B line 8    total patients
 *
 * The rules:
 *   - A dash is HRSA's mark for "no data entry by health center". It is shown as No entry and adds nothing to a total.
 *   - HRSA's files write some round amounts in a short form, 1e+05 for 100,000. It is read as the whole number it
 *     stands for, and line 1 of the same report proves it: the three parts have to add up to it exactly.
 *   - A withheld, missing or odd cell stops the build: a total is never drawn around a hole.
 *   - Line 1 must equal its three parts in every report, or the build stops.
 *   - Two years are compared only at the health centers that reported in both.
 *   - The title of every line is checked in every year. The lines whose title changed are named on the page.
 * Nothing is ranked: lists are A to Z, by state and then by name.
 */
import priceFile from '../data/health-centers/grants/prices.json';
import { centerPath, formatDay, headerRows, linesOf, listByState, listRows, placeName, rawFile, recordsSource, type ListRow } from './hc-records';
import { count } from './kit';
import { SITE_URL } from './site';

export const GRANTS_PATH = '/health-centers/federal-grants/';
export const GRANTS_DATA = '/data/health-centers/grants/';
export const GRANTS_NAME = 'Federal grants';
export const grantsStatePath = (code: string): string => `${GRANTS_PATH}${code.toLowerCase()}/`;
/** The address of one health center's five years on its state's page. The browser opens the row it is in. */
export const centerAnchor = (key: string): string => `c-${key.toLowerCase()}`;
export const grantsCenterPath = (key: string): string => `${grantsStatePath(rowOf(key).state)}#${centerAnchor(key)}`;

/** The day HRSA's report files were copied: the day every figure here is from. */
export const grantsDay = (): string => formatDay(Object.values(recordsSource().workbooks).map((b) => b.retrieved_utc.slice(0, 10)).sort().pop()!);

/** The name as a sentence writes it: its hyphen never ends a line. */
export const COVID = 'COVID\u201119';

export type Part = 'base' | 'capital' | 'covid' | 'all';

/** One health center's cells for one year, in whole dollars and patients. */
export interface GrantYear {
  year: number;
  base: number;
  capital: number;
  covid: number;
  /** The part of `covid` from the American Rescue Plan. */
  arp: number;
  all: number;
  /** Other federal grants, such as Ryan White Part C. Not part of `all`. */
  other: number;
  patients: number;
  /** The dollar cells HRSA's file marks "-": no data entry by the health center. Each counts as nothing in a total. */
  noEntry: Part[];
  /** The dollar cells HRSA's file writes in the short form, such as 1e+05. */
  short: Part[];
}
export interface GrantCenter {
  key: string;
  row: ListRow;
  /** Earliest first: only the years HRSA's files list the health center. */
  years: GrantYear[];
}

/** What the cells are called in HRSA's files. `title` must open the line's own title in every year. */
export const CELLS = {
  base: { uiid: 't9e_l1g_ca', table: 'Table 9E', title: 'Total Health Center (Sum of Lines 1a through 1e)', exact: true },
  capital: { uiid: 't9e_l1k_ca', table: 'Table 9E', title: 'Capital Development Grants', exact: false },
  covid: { uiid: 't9e_l1q_ca', table: 'Table 9E', title: 'Total COVID-19 Supplemental (Sum of Lines ', exact: false },
  arp: { uiid: 't9e_l1o_ca', table: 'Table 9E', title: 'American Rescue Plan', exact: false },
  all: { uiid: 't9e_l1_ca', table: 'Table 9E', title: /^Total (?:HRSA’s )?BPHC Grants \(Sum of Lines 1g \+ 1k \+ 1q\)$/, exact: false },
  other: { uiid: 't9e_l5_ca', table: 'Table 9E', title: 'Total Other Federal Grants (Sum of Lines 2 through 3', exact: false },
  patients: { uiid: 't3b_l8_cd', table: 'Table 3B', title: 'Total Patients (Sum of Lines 1 + 2 + 3 to 7)', exact: true },
} as const;
type CellName = keyof typeof CELLS;
const NAMES = Object.keys(CELLS) as CellName[];
const PARTS: readonly Part[] = ['base', 'capital', 'covid', 'all'];

let idCache: Map<number, Record<CellName, string>> | undefined;
/** The field ID of each cell in each year. HRSA's files write some of them in a different case from year to year. */
function idsOf(year: number): Record<CellName, string> {
  if (!idCache) {
    idCache = new Map();
    for (const y of recordsSource().years) {
      const lines = linesOf(y);
      const ids = {} as Record<CellName, string>;
      for (const name of NAMES) {
        const cell = CELLS[name];
        const hit = lines.filter((l) => l.uiid.toLowerCase() === cell.uiid);
        const line = hit[0];
        if (hit.length !== 1 || !line || line.table !== cell.table) throw new Error(`${y}: ${cell.table} has no single line ${cell.uiid}`);
        const ok = typeof cell.title === 'string' ? (cell.exact ? line.lineTitle === cell.title : line.lineTitle.startsWith(cell.title)) : cell.title.test(line.lineTitle);
        if (!ok) throw new Error(`${y}: ${cell.uiid} is now "${line.lineTitle}". Read the line's new meaning before comparing it with another year`);
        ids[name] = line.uiid;
      }
      idCache.set(y, ids);
    }
  }
  const ids = idCache.get(year);
  if (!ids) throw new Error(`The records do not cover ${year}`);
  return ids;
}

/** The titles of one line over the years, each with the years that carry it, earliest first. */
export function titlesOf(name: CellName): { title: string; years: number[] }[] {
  const out: { title: string; years: number[] }[] = [];
  for (const year of recordsSource().years) {
    const title = linesOf(year).find((l) => l.uiid === idsOf(year)[name])!.lineTitle;
    const last = out[out.length - 1];
    if (last && last.title === title) last.years.push(year);
    else out.push({ title, years: [year] });
  }
  return out;
}

interface CenterFile {
  key: string;
  years: Record<string, { tables: Record<string, { status: string }>; values: Record<string, string | null> }>;
}

export interface Cell {
  n: number;
  noEntry: boolean;
  short: boolean;
}
/** One cell as a whole number: a dash is 0 and "no entry", 1e+05 is 100,000. Anything else that is not a whole number stops the build. */
export function readCell(value: string | null | undefined, where: string): Cell {
  if (value === '-') return { n: 0, noEntry: true, short: false };
  const short = typeof value === 'string' && /^\d(?:\.\d+)?e\+\d{2}$/.test(value);
  if (typeof value !== 'string' || !(short || /^\d+$/.test(value))) throw new Error(`${where}: ${String(value)} is not a whole number`);
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw new Error(`${where}: ${value} is not a whole number`);
  return { n, noEntry: false, short };
}

let cache: GrantCenter[] | undefined;
/** Every health center in HRSA's files, in the order of the records: by state, A to Z, then by name. */
export function grantCenters(): GrantCenter[] {
  if (cache) return cache;
  const listed = new Set(headerRows().map((h) => `${h.key}/${h.year}`));
  let read = 0;
  cache = listRows().map((row) => {
    const doc = JSON.parse(rawFile(`centers/${row.key}.json`)) as CenterFile;
    if (doc.key !== row.key) throw new Error(`centers/${row.key}.json holds ${doc.key}`);
    const years = Object.entries(doc.years)
      .map(([y, report]): GrantYear => {
        const year = Number(y);
        const where = `${row.key} in ${year}`;
        if (!listed.has(`${row.key}/${year}`)) throw new Error(`${where}: health-centers.csv does not list this report`);
        for (const table of ['Table9E', 'Table3B']) if (report.tables[table]?.status !== 'row_present') throw new Error(`${where}: ${table} is ${report.tables[table]?.status ?? 'missing'}`);
        const ids = idsOf(year);
        const cells = Object.fromEntries(NAMES.map((name) => [name, readCell(report.values[ids[name]], `${where}, ${ids[name]}`)])) as Record<CellName, Cell>;
        if (cells.base.n + cells.capital.n + cells.covid.n !== cells.all.n) throw new Error(`${where}: line 1 is not the sum of lines 1g, 1k and 1q`);
        if (cells.arp.n > cells.covid.n) throw new Error(`${where}: the American Rescue Plan line is more than the COVID-19 total`);
        if (cells.patients.noEntry || cells.patients.short || cells.patients.n === 0) throw new Error(`${where}: no patients are reported`);
        read += 1;
        return { year, base: cells.base.n, capital: cells.capital.n, covid: cells.covid.n, arp: cells.arp.n, all: cells.all.n, other: cells.other.n, patients: cells.patients.n, noEntry: PARTS.filter((p) => cells[p].noEntry), short: PARTS.filter((p) => cells[p].short) };
      })
      .sort((a, b) => a.year - b.year);
    return { key: row.key, row, years };
  });
  if (read !== listed.size) throw new Error(`${read} reports were read, and health-centers.csv lists ${listed.size}`);
  return cache;
}

let rowCache: Map<string, ListRow> | undefined;
function rowOf(key: string): ListRow {
  rowCache ??= new Map(listRows().map((r) => [r.key, r]));
  const row = rowCache.get(key);
  if (!row) throw new Error(`No health center ${key}`);
  return row;
}
/** How many of the dollar cells read are dashes, and how many are in the short form. */
export function cellNotes(): { cells: number; noEntry: number; short: number } {
  const all = grantCenters().flatMap((c) => c.years);
  return { cells: all.length * PARTS.length, noEntry: all.reduce((n, y) => n + y.noEntry.length, 0), short: all.reduce((n, y) => n + y.short.length, 0) };
}
export const inYear = (c: GrantCenter, year: number): GrantYear | undefined => c.years.find((y) => y.year === year);
let yearsCache: Map<string, GrantYear[]> | undefined;
/** Every year one health center reported, earliest first, for the strip of amounts on its record page. */
export function yearsDrawn(key: string): GrantYear[] {
  yearsCache ??= new Map(grantCenters().map((c) => [c.key, c.years]));
  const years = yearsCache.get(key);
  if (!years) throw new Error(`No health center ${key}`);
  return years;
}

// ---------------------------------------------------------------------------------------------
// Totals

export interface Total {
  year: number;
  centers: number;
  base: number;
  capital: number;
  covid: number;
  arp: number;
  all: number;
  other: number;
  patients: number;
}
/** The sum of some health centers' reports for one year. A health center with no report for the year is not in it. */
export function totalOf(centers: readonly GrantCenter[], year: number): Total {
  const total: Total = { year, centers: 0, base: 0, capital: 0, covid: 0, arp: 0, all: 0, other: 0, patients: 0 };
  for (const c of centers) {
    const y = inYear(c, year);
    if (!y) continue;
    total.centers += 1;
    for (const k of ['base', 'capital', 'covid', 'arp', 'all', 'other', 'patients'] as const) total[k] += y[k];
  }
  if (![total.all, total.patients].every(Number.isSafeInteger)) throw new Error(`${year}: a total is too large to add exactly`);
  return total;
}
/** Every report of each year, added up. */
export const grantYears = (): Total[] => recordsSource().years.map((year) => totalOf(grantCenters(), year));

export interface Pair {
  from: Total;
  to: Total;
  centers: GrantCenter[];
}
/** The same health centers in two years: only those that reported in both. */
export function samePair(centers: readonly GrantCenter[], from: number, to: number): Pair {
  const both = centers.filter((c) => inYear(c, from) && inYear(c, to));
  return { from: totalOf(both, from), to: totalOf(both, to), centers: both };
}

/** The latest report year, and the year with the most COVID-19 money: the two years the pages compare. */
export function comparedYears(): { from: number; to: number } {
  const years = grantYears();
  const to = years[years.length - 1]!.year;
  const from = years.reduce((a, b) => (b.covid > a.covid ? b : a)).year;
  if (from >= to) throw new Error('The year with the most COVID-19 money is the latest year, so the page has no fall to show');
  return { from, to };
}

/** The rise in consumer prices from one year to the next, as HHS's poverty guideline notices state it. */
export interface PriceStep {
  from: number;
  to: number;
  percent: string;
  url: string;
}
/** Each yearly step between two years, and the whole rise in percent. A year with no step on file stops the build. */
export function pricesBetween(from: number, to: number, file: readonly PriceStep[] = priceFile.steps): { steps: PriceStep[]; percent: number } {
  const steps = file.filter((s) => s.from >= from && s.to <= to).sort((a, b) => a.from - b.from);
  if (steps.length !== to - from || steps.some((s, i) => s.from !== from + i || s.to !== s.from + 1)) throw new Error(`grants/prices.json does not hold every yearly step from ${from} to ${to}. Add it from the HHS poverty guideline notice for the next year`);
  return { steps, percent: (steps.reduce((n, s) => n * (1 + Number(s.percent) / 100), 1) - 1) * 100 };
}

export interface Headline {
  pair: Pair;
  /** Health centers that drew fewer dollars in the later year. */
  fewer: number;
  /** Of those, the health centers that also saw more patients. */
  fewerMorePatients: number;
  /** Health centers whose base grant was smaller in the later year. */
  baseSmaller: number;
  /** Health centers whose base grant for each patient was smaller in the later year. */
  baseEachSmaller: number;
  /** Every report of the two years, the health centers that reported in only one of them included. */
  every: { from: Total; to: Total };
  /** The rise in consumer prices between the two years, in percent. */
  prices: { steps: PriceStep[]; percent: number };
}
/**
 * The page's findings. The page says that the COVID-19 money fell by more than all grants together and fell every
 * year since its peak, that the base grant rose, that patients rose, that the base grant for each patient was
 * about the same (within 2%) while prices rose, and that counting every report gives nearly the same result.
 * If new files make one of these untrue, the build stops here, and the page needs new words.
 */
export function headline(): Headline {
  const { from, to } = comparedYears();
  const pair = samePair(grantCenters(), from, to);
  const fewer = pair.centers.filter((c) => inYear(c, to)!.all < inYear(c, from)!.all);
  const fewerMorePatients = fewer.filter((c) => inYear(c, to)!.patients > inYear(c, from)!.patients).length;
  const fell = pair.from.all - pair.to.all;
  const covidFell = pair.from.covid - pair.to.covid;
  const covidByYear = grantYears().filter((y) => y.year >= from).map((y) => y.covid);
  const each = (t: { base: number; patients: number }): number => t.base / t.patients;
  const baseSmaller = pair.centers.filter((c) => inYear(c, to)!.base < inYear(c, from)!.base).length;
  const baseEachSmaller = pair.centers.filter((c) => inYear(c, to)!.base * inYear(c, from)!.patients < inYear(c, from)!.base * inYear(c, to)!.patients).length;
  const every = { from: totalOf(grantCenters(), from), to: totalOf(grantCenters(), to) };
  const prices = pricesBetween(from, to);
  const sameEach = Math.abs(each(pair.to) / each(pair.from) - 1) < 0.02 && prices.percent > 2;
  const nearly = Math.abs(every.to.all / every.from.all - pair.to.all / pair.from.all) < 0.02 && Math.abs(each(every.to) / each(pair.to) - 1) < 0.02 && Math.abs(each(every.from) / each(pair.from) - 1) < 0.02;
  const fellEveryYear = covidByYear.every((n, i) => i === 0 || n < covidByYear[i - 1]!);
  if (!(fellEveryYear && sameEach && nearly && fell > 0 && covidFell > fell && pair.to.base > pair.from.base && pair.to.patients > pair.from.patients)) {
    throw new Error('The findings on /health-centers/federal-grants/ no longer hold. Read the new totals and rewrite its first screen');
  }
  return { pair, fewer: fewer.length, fewerMorePatients, baseSmaller, baseEachSmaller, every, prices };
}

export interface StateGrants {
  code: string;
  name: string;
  centers: GrantCenter[];
  pair: Pair;
}
let stateCache: StateGrants[] | undefined;
/** Each state and territory, A to Z, with its health centers and the two years compared. */
export function grantStates(): StateGrants[] {
  if (stateCache) return stateCache;
  const { from, to } = comparedYears();
  const by = new Map<string, GrantCenter[]>();
  for (const c of grantCenters()) by.set(c.row.state, [...(by.get(c.row.state) ?? []), c]);
  stateCache = listByState().map((g) => {
    const centers = by.get(g.code)!;
    return { code: g.code, name: placeName(g.code), centers, pair: samePair(centers, from, to) };
  });
  return stateCache;
}

// ---------------------------------------------------------------------------------------------
// Figures as the pages write them

/** Whole dollars, as reported: "$5,207,488". */
export const dollars = (n: number): string => `$${count(n)}`;
/** Dollars for each patient, in whole cents, rounded half up. */
export const centsPerPatient = (amount: number, patients: number): number => Math.floor((amount * 200 + patients) / (patients * 2));
/** The same, to the cent: "$166.01". */
export function perPatient(amount: number, patients: number): string {
  const cents = centsPerPatient(amount, patients);
  return `$${count(Math.floor(cents / 100))}.${String(cents % 100).padStart(2, '0')}`;
}
/** Billions to two decimals or millions to one, rounded half up: "$5.69 billion", "$160.9 million". */
export function bigDollars(n: number): string {
  if (n >= 1_000_000_000) return `$${(Math.floor((n + 5_000_000) / 10_000_000) / 100).toFixed(2)} billion`;
  if (n >= 1_000_000) return `$${(Math.floor((n + 50_000) / 100_000) / 10).toFixed(1)} million`;
  return dollars(n);
}
/** The change from one amount to another as a percent to one decimal, with its sign: "+8.7%", "−31.0%". */
export function change(from: number, to: number): string {
  if (from === 0) return 'No amount to compare';
  const tenths = Math.floor((Math.abs(to - from) * 2000 + from) / (from * 2));
  if (tenths === 0) return '0.0%';
  return `${to < from ? '−' : '+'}${count(Math.floor(tenths / 10))}.${tenths % 10}%`;
}
export const changeValue = (from: number, to: number): number | undefined => (from === 0 ? undefined : ((to - from) / from) * 100);
/** The same change as a sentence says it: "down 41.5% from". */
export function changeFrom(from: number, to: number): string {
  const say = change(from, to);
  if (from === 0 || say === '0.0%') throw new Error(`No change to put in words between ${from} and ${to}`);
  return `${to < from ? 'down' : 'up'} ${say.slice(1)} from`;
}
/** A dollar cell of one report: the amount, or HRSA's mark in words. */
export const amountOf = (y: GrantYear, part: Part): string => (y.noEntry.includes(part) ? 'No entry' : dollars(y[part]));

/** The base grant for each patient of one report, or HRSA's mark in words. */
export const basePerPatient = (y: GrantYear): string => (y.noEntry.includes('base') ? 'No entry' : perPatient(y.base, y.patients));
/** "2022", or "2021 to 2023". */
export const span = (years: readonly number[]): string => (years.length === 1 ? String(years[0]) : `${years[0]} to ${years[years.length - 1]}`);

// ---------------------------------------------------------------------------------------------
// The downloads

const quote = (v: string | number): string => {
  const t = String(v);
  return /[",\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};
const csv = (rows: readonly (readonly (string | number)[])[]): string => `${rows.map((r) => r.map(quote).join(',')).join('\n')}\n`;

function centersCsv(): string {
  const cell = (y: GrantYear, part: Part): string | number => (y.noEntry.includes(part) ? '-' : y[part]);
  const each = (y: GrantYear, part: Part): string => (y.noEntry.includes(part) ? '-' : (centsPerPatient(y[part], y.patients) / 100).toFixed(2));
  return csv([
    ['health_center', 'name', 'city', 'state', 'year', 'base_grant_1g', 'capital_grants_1k', 'covid_19_total_1q', 'all_health_center_grants_1', 'patients', 'base_grant_per_patient', 'all_grants_per_patient', 'report_url'],
    ...grantCenters().flatMap((c) =>
      c.years.map((y) => [c.key, c.row.name, c.row.city, c.row.state, y.year, cell(y, 'base'), cell(y, 'capital'), cell(y, 'covid'), cell(y, 'all'), y.patients, each(y, 'base'), each(y, 'all'), `${SITE_URL}${centerPath(c.key, y.year)}`]),
    ),
  ]);
}
function yearsCsv(): string {
  const { from, to } = comparedYears();
  const same = samePair(grantCenters(), from, to);
  const row = (set: string, t: Total): (string | number)[] => [set, t.year, t.centers, t.base, t.capital, t.covid, t.all, t.patients, (centsPerPatient(t.base, t.patients) / 100).toFixed(2), (centsPerPatient(t.all, t.patients) / 100).toFixed(2), t.other];
  return csv([
    ['health_centers_counted', 'year', 'health_centers', 'base_grant_1g', 'capital_grants_1k', 'covid_19_total_1q', 'all_health_center_grants_1', 'patients', 'base_grant_per_patient', 'all_grants_per_patient', 'other_federal_grants_5'],
    ...grantYears().map((t) => row('every report of the year', t)),
    ...[same.from, same.to].map((t) => row(`reported in both ${from} and ${to}`, t)),
  ]);
}
function statesCsv(): string {
  return csv([
    ['state', 'name', 'year', 'health_centers_in_both_years', 'base_grant_1g', 'capital_grants_1k', 'covid_19_total_1q', 'all_health_center_grants_1', 'patients'],
    ...grantStates().flatMap((s) => [s.pair.from, s.pair.to].map((t) => [s.code, s.name, t.year, t.centers, t.base, t.capital, t.covid, t.all, t.patients])),
  ]);
}

export interface GrantFile {
  name: string;
  what: string;
  text: () => string;
}
/** The three files offered, each made from the same numbers the pages show. */
export const GRANT_FILES: readonly GrantFile[] = [
  { name: 'centers.csv', what: 'One row for each health center and year: base grant, capital grants, COVID-19 total, all health center grants, patients and dollars for each patient', text: centersCsv },
  { name: 'years.csv', what: 'The totals of each year: every report, and only the health centers with a report in both years compared. Its last column is other federal grants, which no other amount includes', text: yearsCsv },
  { name: 'states.csv', what: 'The two years compared, for each state and territory, at the same health centers', text: statesCsv },
];
const textCache = new Map<string, string>();
export function grantFile(name: string): string {
  const file = GRANT_FILES.find((f) => f.name === name);
  if (!file) throw new Error(`No file ${name}`);
  if (!textCache.has(name)) textCache.set(name, file.text());
  return textCache.get(name)!;
}
