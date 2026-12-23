/**
 * Which health centers reported patients from each ZIP code: the one place /health-centers/zip-codes/, its lookup files
 * and its downloads get a number from. Everything is counted when the site is built, from ClinX's copy of the reports
 * health centers file with HRSA (src/data/health-centers/records): the Patients by ZIP Code Table of each report.
 *
 * What HRSA's file holds, for each health center and year:
 *   - one row for each ZIP code the health center named, with its patients and their main medical insurance in four kinds;
 *   - one row, "Other ZIP Codes", for ZIP codes with 10 or fewer of its patients, added together;
 *   - one row, "Unknown Residence".
 * Only the first kind of row can answer a question about a ZIP code, so only those are used here.
 *
 * What is hidden. HRSA prints "--" in place of any count from 1 to 15. Where it does that to a kind of insurance, the
 * files made here hide more kinds beside it: see hideKinds. Both kinds of hiding carry the same word.
 *
 * What is not said. No count is added across health centers: one person can be a patient of two of them in a year. No
 * health center's own total is printed beside its ZIP codes.
 */
import { formatDay, listRows, placeName, rawFile, recordsSource, type ListRow } from './hc-records';
import { LOOKUP_DATA, LOOKUP_VERSION, WITHHELD, csvLine, firstTwo, tableHead, tableLines, type Held, type LookupCenter, type LookupFile, type LookupRow } from './zip-lookup';

export const ZIPS_PATH = '/health-centers/zip-codes/';
export const ZIPS_DATA = LOOKUP_DATA;
export const ZIPS_NAME = 'ZIP codes';

/** The day HRSA's report files were copied: the day every figure here is from. */
export const zipsDay = (): string => formatDay(Object.values(recordsSource().workbooks).map((b) => b.retrieved_utc.slice(0, 10)).sort().pop()!);

// ---------------------------------------------------------------------------------------------
// Hiding

/** HRSA hides a count from 1 to this. */
export const HRSA_HIDES_TO = 15;
/** Every hidden count could still be any of at least this many numbers. */
export const LEFT_OPEN = 9;
const ROOM = 10;
/** The order further kinds are hidden in. It is fixed, so the choice says nothing about the sizes. */
const HIDE_NEXT = [3, 2, 1, 0] as const;

/** Whether hiding these kinds of a row, `by` of them hidden by HRSA and `more` here, leaves every hidden count open. */
function leftOpen(by: number, more: number, sum: number): boolean {
  if (by + more < 2) return false;
  if (more > 0) return sum - (HRSA_HIDES_TO + 1) * more - (by - 1) >= ROOM;
  return Math.min(HRSA_HIDES_TO, sum - (by - 1)) - Math.max(1, sum - HRSA_HIDES_TO * (by - 1)) + 1 >= ROOM;
}
/**
 * The four kinds of insurance of one row, as this page shows them. Where HRSA hid none, nothing is hidden. Where it hid
 * one or more, kinds over 15 are hidden too, in a fixed order, until every hidden count is left open. If that is not
 * enough, all four are hidden, a zero or an empty kind with them. Where the number of patients is itself hidden, all four
 * are hidden. The page's words for Withheld say so. tests/hc-zips.test.ts tries every small row.
 */
export function hideKinds(total: Held, kinds: readonly Held[]): Held[] {
  if (total === 'h') return kinds.map(() => 'h');
  const by = kinds.filter((k) => k === 'h').length;
  if (by === 0 || typeof total !== 'number') return [...kinds];
  const out = [...kinds];
  let more = 0;
  let sum = total - kinds.reduce<number>((t, k) => t + (typeof k === 'number' ? k : 0), 0);
  for (const i of HIDE_NEXT) {
    if (leftOpen(by, more, sum)) return out;
    const k = out[i]!;
    if (typeof k === 'number' && k > HRSA_HIDES_TO) {
      out[i] = 'h';
      more += 1;
      sum += k;
    }
  }
  return leftOpen(by, more, sum) ? out : kinds.map(() => 'h');
}

// ---------------------------------------------------------------------------------------------
// Reading

interface CenterFile {
  key: string;
  years: Record<string, { zip_codes: { columns: string[]; rows: string[][] }; sites: { columns: string[]; rows: string[][] } }>;
}
const STEMS = ['uninsured', 'medicaid_chip_other_public', 'medicare', 'private'] as const;
const held = (published: string, where: string): Held => {
  if (published === '--') return 'h';
  if (published === '-') return 'b';
  if (!/^\d+$/.test(published)) throw new Error(`${where}: "${published}" is neither a count nor one of HRSA's marks`);
  return Number(published);
};

export interface Entry {
  center: ListRow;
  /** Patients in each year, in the order of `years`. */
  patients: Held[];
  /** The kinds of insurance of the latest year, already hidden as the page shows them. */
  kinds?: Held[];
}
interface Everything {
  years: number[];
  /** Every ZIP code named in any year, in order. */
  zips: Map<string, Entry[]>;
  /** Every row of HRSA's table by year, with the rows that name no ZIP code. */
  rows: Map<number, { all: number; named: number }>;
  /** By year: the health centers with a report, and those of them that list care sites at more than one address. */
  centers: Map<number, { all: number; spread: number }>;
  states: Map<string, string>;
}

/** Shown counts first, largest first; then hidden; then no entry; then no row that year. Equal ones by name. */
const rank = (v: Held): number => (typeof v === 'number' ? 0 : v === 'h' ? 1 : v === 'b' ? 2 : 3);
const byLatest = (a: Entry, b: Entry): number => {
  const [x, y] = [a.patients[a.patients.length - 1]!, b.patients[b.patients.length - 1]!];
  if (rank(x) !== rank(y)) return rank(x) - rank(y);
  if (typeof x === 'number' && typeof y === 'number' && x !== y) return y - x;
  return a.center.name.localeCompare(b.center.name, 'en') || a.center.key.localeCompare(b.center.key, 'en');
};

/**
 * One address of a health center's sites: the number in the street and the ZIP code. HRSA's list writes one building in
 * several ways ("Ave" and "Avenue", with a suite and without), and two suites are not two places.
 */
const addressOf = (street: string, zip: string): string => {
  const words = street.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return `${/^\d+/.exec(words)?.[0] ?? words} ${zip}`;
};

let cache: Everything | undefined;
function everything(): Everything {
  if (cache) return cache;
  const years = [...recordsSource().years].sort((a, b) => a - b);
  const last = years[years.length - 1]!;
  const zips = new Map<string, Entry[]>();
  const rows = new Map(years.map((y) => [y, { all: 0, named: 0 }]));
  const centers = new Map(years.map((y) => [y, { all: 0, spread: 0 }]));
  const sites = new Map<string, Map<string, number>>();
  for (const center of listRows()) {
    const doc = JSON.parse(rawFile(`centers/${center.key}.json`)) as CenterFile;
    const mine = new Map<string, Entry>();
    for (const [year, report] of Object.entries(doc.years)) {
      const y = Number(year);
      const at = years.indexOf(y);
      const c = report.zip_codes.columns;
      const [zipAt, typeAt, totalAt] = [c.indexOf('zip'), c.indexOf('zip_type'), c.indexOf('total_as_published')];
      const kindsAt = STEMS.map((s) => c.indexOf(`${s}_as_published`));
      if ([at, zipAt, typeAt, totalAt, ...kindsAt].some((n) => n < 0)) throw new Error(`${center.key} ${year}: the ZIP code rows do not have the columns this page reads`);
      const seen = rows.get(y)!;
      for (const row of report.zip_codes.rows) {
        seen.all += 1;
        const type = row[typeAt]!;
        if (type === 'Other ZIP Codes' || type === 'Unknown Residence') continue;
        const zip = row[zipAt]!;
        const where = `${center.key} ${year} ${zip}`;
        if (type !== 'ZipCode' || !/^\d{5}$/.test(zip)) throw new Error(`${where}: a row of a kind this page does not know, "${type}"`);
        seen.named += 1;
        const entry = mine.get(zip) ?? { center, patients: years.map((): Held => null) };
        if (entry.patients[at] !== null) throw new Error(`${where}: the ZIP code is listed twice`);
        const total = held(row[totalAt]!, where);
        const kinds = kindsAt.map((k) => held(row[k]!, where));
        if (typeof total === 'number' && !kinds.includes('h') && kinds.reduce<number>((t, k) => t + (typeof k === 'number' ? k : 0), 0) !== total) throw new Error(`${where}: the kinds of insurance do not add up to the total`);
        entry.patients[at] = total;
        if (y === last) entry.kinds = hideKinds(total, kinds);
        mine.set(zip, entry);
      }
      // The states on HRSA's own addresses of health center sites say which state a ZIP code is in.
      const [siteZip, siteState, siteStreet] = ['zip', 'state', 'street'].map((name) => report.sites.columns.indexOf(name)) as [number, number, number];
      if (siteZip < 0 || siteState < 0 || siteStreet < 0) throw new Error(`${center.key} ${year}: the list of sites has no ZIP code, no state or no street`);
      const places = new Set<string>();
      for (const site of report.sites.rows) {
        const zip = (site[siteZip] ?? '').slice(0, 5);
        const state = site[siteState] ?? '';
        places.add(addressOf(site[siteStreet] ?? '', zip));
        if (!/^\d{5}$/.test(zip) || !/^[A-Z]{2}$/.test(state)) continue;
        for (const place of [zip, zip.slice(0, 3)]) {
          const tally = sites.get(place) ?? new Map<string, number>();
          tally.set(state, (tally.get(state) ?? 0) + 1);
          sites.set(place, tally);
        }
      }
      const ofYear = centers.get(y)!;
      ofYear.all += 1;
      if (places.size > 1) ofYear.spread += 1;
    }
    for (const [zip, entry] of mine) zips.set(zip, [...(zips.get(zip) ?? []), entry]);
  }
  const ordered = new Map([...zips].sort((a, b) => a[0].localeCompare(b[0], 'en')).map(([zip, list]) => [zip, list.sort(byLatest)]));
  cache = { years, zips: ordered, rows, centers, states: placeAll(ordered, sites) };
  return cache;
}

/** The place of a ZIP code that the rule below cannot put in a state. */
export const UNPLACED = '';
/** Nine in ten of the addresses that share the digits must name one state. */
const MOSTLY = 0.9;
/**
 * The state each ZIP code is filed under, from HRSA's own addresses of health center sites, in every year:
 *   1. the state on the sites with the same ZIP code;
 *   2. failing that, the state on the sites with the same first three digits;
 *   3. failing that, the state of the nearest first three digits on both sides, if it is the same state and a health
 *      center there reported patients from the ZIP code.
 * A ZIP code that fits none is not placed. The state decides only which file and which line of the state table holds a
 * ZIP code. It decides nothing about which health centers are listed.
 */
function placeAll(zips: ReadonlyMap<string, Entry[]>, sites: ReadonlyMap<string, ReadonlyMap<string, number>>): Map<string, string> {
  const mostly = (place: string): string => {
    const tally = sites.get(place);
    if (!tally) return UNPLACED;
    const all = [...tally.values()].reduce((a, b) => a + b, 0);
    return [...tally].find(([, n]) => n >= MOSTLY * all)?.[0] ?? UNPLACED;
  };
  const known = [...sites.keys()].filter((p) => p.length === 3 && mostly(p) !== UNPLACED).sort();
  return new Map(
    [...zips].map(([zip, entries]) => {
      const first = zip.slice(0, 3);
      const own = mostly(zip) || mostly(first);
      if (own || sites.has(first)) return [zip, own];
      const before = known.filter((p) => p < first).pop();
      const after = known.find((p) => p > first);
      const state = before && after && mostly(before) === mostly(after) ? mostly(before) : UNPLACED;
      return [zip, entries.some((e) => e.center.state === state) ? state : UNPLACED];
    }),
  );
}

// ---------------------------------------------------------------------------------------------
// Counts

export const zipYears = (): number[] => everything().years;
/** Every ZIP code named in any year with the health centers that named it, for the clinic picture (clinic-picture-cut.ts). */
export const namedZips = (): ReadonlyMap<string, readonly Entry[]> => everything().zips;
export const latestYear = (): number => zipYears()[zipYears().length - 1]!;
/** The first and the latest year HRSA's files hold here. */
export const yearSpan = (): [number, number] => [zipYears()[0]!, latestYear()];
/** The rows of HRSA's table in one year: all of them, and those that name a ZIP code. */
export const rowsOf = (year: number): { all: number; named: number } => everything().rows.get(year)!;
/** The health centers with a report in one year, and those of them that list care sites at more than one address. */
export const centersOf = (year: number): { all: number; spread: number } => everything().centers.get(year)!;

export interface ZipTally {
  /** ZIP codes named by at least one health center. */
  zips: number;
  /** Those named by exactly one. */
  one: number;
  /** Patients in the rows that show a total: every ZIP code, and those one health center named. */
  shown: number;
  oneShown: number;
  /** ZIP codes one health center named, with its count hidden. */
  oneHidden: number;
}
/** The counts of one year, over every ZIP code or those of one state. The patients are sums of rows, used only to weigh one group of rows against another. */
export function tallyOf(year: number, state?: string): ZipTally {
  const { years, zips, states } = everything();
  const at = years.indexOf(year);
  const t: ZipTally = { zips: 0, one: 0, shown: 0, oneShown: 0, oneHidden: 0 };
  for (const [zip, entries] of zips) {
    if (state !== undefined && states.get(zip) !== state) continue;
    const counts = entries.map((e) => e.patients[at]!).filter((v) => v !== null);
    if (counts.length === 0) continue;
    const shown = counts.reduce<number>((s, v) => s + (typeof v === 'number' ? v : 0), 0);
    t.zips += 1;
    t.shown += shown;
    if (counts.length > 1) continue;
    t.one += 1;
    t.oneShown += shown;
    if (counts[0] === 'h') t.oneHidden += 1;
  }
  return t;
}

export interface ZipState {
  /** Two letters, or UNPLACED. */
  code: string;
  name: string;
  file: string;
  now: ZipTally;
}
export const UNPLACED_NAME = 'ZIP codes not placed in a state';
let statesCache: ZipState[] | undefined;
/** Each state and territory with a ZIP code in the files, A to Z, then the ZIP codes that could not be placed. */
export function zipStates(): ZipState[] {
  statesCache ??= [...new Set(everything().states.values())]
    .map((code) => ({ code, name: code === UNPLACED ? UNPLACED_NAME : placeName(code), file: code === UNPLACED ? 'not-placed.csv' : `${code.toLowerCase()}.csv`, now: tallyOf(latestYear(), code) }))
    .sort((a, b) => Number(a.code === UNPLACED) - Number(b.code === UNPLACED) || a.name.localeCompare(b.name, 'en'));
  return statesCache;
}

/** The rows of the latest year that name a ZIP code, and those of them with a count hidden, by HRSA or here. */
export function hiddenHere(): { rows: number; withHidden: number } {
  let [rows, withHidden] = [0, 0];
  for (const entries of everything().zips.values()) {
    for (const e of entries) {
      if (!e.kinds) continue;
      rows += 1;
      if (e.kinds.includes('h') || e.patients[e.patients.length - 1] === 'h') withHidden += 1;
    }
  }
  return { rows, withHidden };
}

// ---------------------------------------------------------------------------------------------
// Files

const centerOf = (c: ListRow): LookupCenter => [c.key, c.name, c.city, c.state];
/** The rows of some ZIP codes with the list of health centers they point into, in order of first use. */
function lookupOf(zips: readonly string[]): LookupFile {
  const { years, zips: all } = everything();
  const centers: LookupCenter[] = [];
  const at = new Map<string, number>();
  const place = (c: ListRow): number => {
    if (!at.has(c.key)) at.set(c.key, centers.push(centerOf(c)) - 1);
    return at.get(c.key)!;
  };
  const out: Record<string, LookupRow[]> = {};
  for (const zip of zips) out[zip] = all.get(zip)!.map((e): LookupRow => (e.kinds ? [place(e.center), e.patients, e.kinds] : [place(e.center), e.patients]));
  return { v: LOOKUP_VERSION, years, centers, zips: out };
}

let firstsCache: Map<string, string[]> | undefined;
/** The ZIP codes of the files by their first two digits, 00 to 99. Each has a file, even with no ZIP code in it, so a lookup never asks for a file that is not there. */
export function byFirstTwo(): Map<string, string[]> {
  if (!firstsCache) {
    firstsCache = new Map(Array.from({ length: 100 }, (_, n) => [String(n).padStart(2, '0'), []]));
    for (const zip of everything().zips.keys()) firstsCache.get(firstTwo(zip))!.push(zip);
  }
  return firstsCache;
}
export const lookupFile = (first: string): LookupFile => lookupOf(byFirstTwo().get(first)!);
/** A lookup file as the page's script imports it: a module of public counts, with no program in it. */
export const lookupModule = (first: string): string => `export default ${JSON.stringify(lookupFile(first))};\n`;

/** One state's table: each ZIP code filed there with every health center, from any state, that named it. */
function stateCsv(code: string): string {
  const { years, zips, states } = everything();
  const mine = [...zips.keys()].filter((z) => states.get(z) === code);
  const { centers, zips: rows } = lookupOf(mine);
  return csvLine(tableHead(years)) + mine.flatMap((z) => tableLines(z, rows[z]!, centers)).join('');
}
/** One row for each ZIP code: where it is filed, and how many health centers named it in each year. */
function zipsCsv(): string {
  const { years, zips, states } = everything();
  return csvLine(['zip', 'filed_under', ...years.map((y) => `health_centers_${y}`)]) + [...zips].map(([zip, entries]) => csvLine([zip, states.get(zip) || 'not placed', ...years.map((_, i) => String(entries.filter((e) => e.patients[i] !== null).length))])).join('');
}
function statesCsv(): string {
  const [first, last] = yearSpan();
  const head = ['state', 'name', ...[first, last].flatMap((y) => [`zip_codes_${y}`, `one_health_center_${y}`])];
  const line = (code: string, name: string, of: (y: number) => ZipTally): string => csvLine([code, name, ...[first, last].flatMap((y) => [String(of(y).zips), String(of(y).one)])]);
  return csvLine(head) + zipStates().map((s) => line(s.code, s.name, (y) => tallyOf(y, s.code))).join('') + line('all', 'All', (y) => tallyOf(y));
}

export interface ZipFile {
  name: string;
  what: string;
}
/** The files of the whole country. Each state's own file is in the page's state table. */
export const ZIP_FILES: readonly (ZipFile & { text: () => string })[] = [
  { name: 'zip-codes.csv', what: 'Every ZIP code in the files, with the state it is filed under and how many health centers named it in each year', text: zipsCsv },
  { name: 'states.csv', what: 'ZIP codes the files name, and those a single health center named, by state, in the first year and the latest', text: statesCsv },
];
/** What each state's file holds, in one sentence. */
export const STATE_FILE_WHAT = `It has a line for each ZIP code and health center, with the patients reported in each year and their insurance in the latest. The word ${WITHHELD} stands where a count is withheld`;

const textCache = new Map<string, string>();
export function zipFile(name: string): string {
  if (!textCache.has(name)) {
    const file = ZIP_FILES.find((f) => f.name === name);
    const state = zipStates().find((s) => s.file === name);
    if (!file && !state) throw new Error(`No file ${name}`);
    textCache.set(name, file ? file.text() : stateCsv(state!.code));
  }
  return textCache.get(name)!;
}
export const zipFileNames = (): string[] => [...ZIP_FILES.map((f) => f.name), ...zipStates().map((s) => s.file)];
