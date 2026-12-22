/**
 * Which electronic record system each health center names, year by year: the one place the pages under
 * /health-centers/record-systems/ and their downloads get a number from. Everything is counted when the site is
 * built, from ClinX's copy of the reports health centers file with HRSA (src/data/health-centers/records).
 *
 * Six cells of each report are read. Five are on the health information technology form (Table HIT):
 *   question 1     whether a record system was installed and in use on December 31
 *   question 1a1   the company ("Vendor"): one of the names on HRSA's list, or "Other (Please specify)"
 *   question 1a2   the product name, as the health center typed it
 *   question 1b    whether it switched to its current system that year
 *   question 1c    whether it uses more than one record, data collection or analytics system
 * and one is on Table 3B: line 8, total patients.
 *
 * The rule that groups names into families is LINES and TYPED below, and the page prints it in full:
 *   1. The company the health center picked from HRSA's list decides.
 *   2. HRSA's list has two entries for Epic and two for NextGen. Each entry keeps a line of its own, and the two
 *      lines are also added together.
 *   3. A health center that picked "Other (Please specify)" is counted with a company on the list only when the
 *      product name it typed holds that company's name or the name of one of its products (TYPED). A test proves
 *      each one: a health center that picked the company from the list typed the same name. General names, such as
 *      "Professional EHR", are left as they are.
 *   4. Every other name stays "Other, as named".
 * An answer that is not on the list stops the build: nothing is ever guessed.
 * Nothing is ranked: lists are A to Z, with Epic's lines first. The page's findings are the four systems named by the
 * most health centers, told in one form of words.
 */
import { centerPath, formatDay, headerRows, linesOf, listByName, listByState, listRows, placeName, rawFile, recordsSource, type ListRow } from './hc-records';
import { count } from './kit';
import { SITE_URL } from './site';

export const SYSTEMS_PATH = '/health-centers/record-systems/';
export const SYSTEMS_LIST = `${SYSTEMS_PATH}centers/`;
export const SYSTEMS_DATA = '/data/health-centers/systems/';
export const SYSTEMS_NAME = 'Record systems';

/** The day HRSA's report files were copied: the day every figure here is from. */
export const systemsDay = (): string => formatDay(Object.values(recordsSource().workbooks).map((b) => b.retrieved_utc.slice(0, 10)).sort().pop()!);

// ---------------------------------------------------------------------------------------------
// The rule

export type FamilyId = 'epic' | 'allscripts' | 'amazing' | 'aprima' | 'athena' | 'cerner' | 'compugroup' | 'ecw' | 'emds' | 'ge' | 'greenway' | 'schein' | 'ihs' | 'meditab' | 'netsmart' | 'nextgen' | 'other' | 'none';
export type LineId = Exclude<FamilyId, 'epic' | 'nextgen'> | 'epicdirect' | 'epicochin' | 'nextgendirect' | 'nextgenosis';

/** HRSA's words for an answer that is not on its list, and its mark for a question left out. */
export const OTHER = 'Other (Please specify)';
const NO_ENTRY = '-';

export interface Line {
  id: LineId;
  family: FamilyId;
  /** The name on ClinX's pages. */
  label: string;
  /** The answer on HRSA's list, word for word. */
  pick: string;
}
/** Every answer on HRSA's list, in every year, and the line it is counted on. */
export const LINES: readonly Line[] = [
  { id: 'epicdirect', family: 'epic', label: 'Epic, named directly', pick: 'Epic Systems Corporation (not including OCHIN)' },
  { id: 'epicochin', family: 'epic', label: 'Epic through OCHIN', pick: 'OCHIN Epic (Epic Systems Corporation)' },
  { id: 'allscripts', family: 'allscripts', label: 'Allscripts or Veradigm', pick: 'Allscripts' },
  { id: 'amazing', family: 'amazing', label: 'Amazing Charts', pick: 'Amazing Charts' },
  { id: 'aprima', family: 'aprima', label: 'Aprima', pick: 'Aprima' },
  { id: 'athena', family: 'athena', label: 'Athenahealth', pick: 'Athenahealth' },
  { id: 'cerner', family: 'cerner', label: 'Cerner or Oracle Health', pick: 'Cerner Corporation' },
  { id: 'compugroup', family: 'compugroup', label: 'CompuGroup Medical', pick: 'CompuGroup Medical, Inc.' },
  { id: 'ecw', family: 'ecw', label: 'eClinicalWorks', pick: 'eClinicalWorks, LLC' },
  { id: 'emds', family: 'emds', label: 'e-MDs', pick: 'e-MDs, Inc.' },
  { id: 'ge', family: 'ge', label: 'GE Healthcare', pick: 'GE Healthcare (e.g. Centricity)' },
  { id: 'greenway', family: 'greenway', label: 'Greenway Health', pick: 'Greenway Health' },
  { id: 'schein', family: 'schein', label: 'Henry Schein (MicroMD)', pick: 'Henry Schein Medical Systems (e.g. MicroMD)' },
  { id: 'ihs', family: 'ihs', label: 'Indian Health Service', pick: 'Indian Health Service (e.g. RPMS)' },
  { id: 'meditab', family: 'meditab', label: 'Meditab', pick: 'Meditab Software Inc.' },
  { id: 'netsmart', family: 'netsmart', label: 'Netsmart', pick: 'Netsmart Technologies' },
  { id: 'nextgendirect', family: 'nextgen', label: 'NextGen, named directly', pick: 'NextGen Healthcare (not including OSIS)' },
  { id: 'nextgenosis', family: 'nextgen', label: 'NextGen through OSIS', pick: 'OSIS (NextGen Ambulatory EHR)' },
  { id: 'other', family: 'other', label: 'Other, as named', pick: OTHER },
  { id: 'none', family: 'none', label: 'No record system', pick: NO_ENTRY },
];
/** The names that count: a typed product name that holds one of them belongs to that company on HRSA's list. */
export const TYPED: readonly { line: LineId; name: RegExp }[] = [
  { line: 'epicdirect', name: /epiccare/i },
  { line: 'allscripts', name: /veradigm/i },
  { line: 'athena', name: /athena/i },
  { line: 'cerner', name: /millennium|oracle health/i },
  { line: 'greenway', name: /greenway/i },
  { line: 'schein', name: /micromd/i },
  { line: 'nextgendirect', name: /nextgen/i },
];
const FAMILY_LABELS: Partial<Record<FamilyId, string>> = { epic: 'Epic', nextgen: 'NextGen' };
export const lineById = (id: LineId): Line => LINES.find((l) => l.id === id)!;
export const familyLabel = (id: FamilyId): string => FAMILY_LABELS[id] ?? LINES.find((l) => l.family === id)!.label;
/** The families in the order the tables list them: Epic, then A to Z, then the names left as they are and no system. */
export const FAMILIES: readonly FamilyId[] = [...new Set(LINES.map((l) => l.family))];

/**
 * Products typed beside a company they do not belong to, in the latest year. The company picked still decides where
 * the health center counts, and the page says how many there are.
 */
const MISFITS = [
  { id: 'ge', family: 'ge', name: /athena ?practice/i },
  { id: 'nextgen', family: 'nextgen', name: /\bepic/i },
  { id: 'epic', family: 'epic', name: /vista/i },
] as const satisfies readonly { id: string; family: FamilyId; name: RegExp }[];
export type MisfitId = (typeof MISFITS)[number]['id'];

/** The line one report is counted on. An answer that is not on HRSA's list stops the build. */
export function lineOf(pick: string, product: string, where: string): Line {
  const line = LINES.find((l) => l.pick === pick);
  if (!line) throw new Error(`${where}: "${pick}" is not an answer on the list in src/lib/hc-systems.ts. Read HRSA's new list before counting it`);
  if (line.id !== 'other') return line;
  const hits = TYPED.filter((t) => t.name.test(product));
  if (hits.length > 1) throw new Error(`${where}: "${product}" names more than one company`);
  return hits[0] ? lineById(hits[0].line) : line;
}

// ---------------------------------------------------------------------------------------------
// The cells

/** What the cells are called in HRSA's files. `title` must open the line's own title in every year. */
export const CELLS = {
  installed: { uiid: 'tehr_l1_ca', table: 'Table HIT', title: 'Does your health center currently have an electronic health record (EHR) system installed and in use, at ' },
  company: { uiid: 'tehr_l1a1_ca', table: 'Table HIT', title: 'Vendor' },
  product: { uiid: 'tehr_l1a2_ca', table: 'Table HIT', title: 'Product Name' },
  switched: { uiid: 'tehr_l1b_ca', table: 'Table HIT', title: 'Did you switch to your current EHR from a previous system ' },
  more: { uiid: 'tehr_l1c_ca', table: 'Table HIT', title: 'Do you use more than one EHR' },
  patients: { uiid: 't3b_l8_cd', table: 'Table 3B', title: 'Total Patients (Sum of Lines 1 + 2 + 3 to 7)' },
} as const;
type CellName = keyof typeof CELLS;
const NAMES = Object.keys(CELLS) as CellName[];

const idCache = new Map<number, Record<CellName, string>>();
/** The field ID of each cell in one year. HRSA's files write some of them in a different case from year to year. */
function idsOf(year: number): Record<CellName, string> {
  let ids = idCache.get(year);
  if (!ids) {
    const lines = linesOf(year);
    ids = Object.fromEntries(
      NAMES.map((name) => {
        const cell = CELLS[name];
        const hit = lines.filter((l) => l.uiid.toLowerCase() === cell.uiid);
        const line = hit[0];
        if (hit.length !== 1 || !line || line.table !== cell.table) throw new Error(`${year}: ${cell.table} has no single line ${cell.uiid}`);
        if (!line.lineTitle.startsWith(cell.title)) throw new Error(`${year}: ${cell.uiid} is now "${line.lineTitle}". Read the question's new meaning before comparing it with another year`);
        return [name, line.uiid];
      }),
    ) as Record<CellName, string>;
    idCache.set(year, ids);
  }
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

/** One health center's answers for one year. */
export interface SystemYear {
  year: number;
  patients: number;
  /** The company as it stands in HRSA's file: an answer on the list, or a dash. */
  pick: string;
  /** The product name as the health center typed it, or a dash. */
  product: string;
  line: Line;
  /** Answered Yes to having switched to this system that year. */
  switched: boolean;
  /** Answered Yes to using more than one record, data collection or analytics system. */
  more: boolean;
}
export interface SystemCenter {
  key: string;
  row: ListRow;
  /** Earliest first: only the years HRSA's files list the health center. */
  years: SystemYear[];
}

interface CenterFile {
  key: string;
  years: Record<string, { tables: Record<string, { status: string }>; values: Record<string, string | null> }>;
}
const yesNo = (v: string, where: string): boolean => {
  if (v !== 'Yes' && v !== 'No') throw new Error(`${where}: "${v}" is not Yes or No`);
  return v === 'Yes';
};

let cache: SystemCenter[] | undefined;
/** Every health center in HRSA's files, in the order of the records: by state, A to Z, then by name. */
export function systemCenters(): SystemCenter[] {
  if (cache) return cache;
  const listed = new Set(headerRows().map((h) => `${h.key}/${h.year}`));
  let read = 0;
  cache = listRows().map((row) => {
    const doc = JSON.parse(rawFile(`centers/${row.key}.json`)) as CenterFile;
    if (doc.key !== row.key) throw new Error(`centers/${row.key}.json holds ${doc.key}`);
    const years = Object.entries(doc.years)
      .map(([y, report]): SystemYear => {
        const year = Number(y);
        const where = `${row.key} in ${year}`;
        if (!listed.has(`${row.key}/${year}`)) throw new Error(`${where}: health-centers.csv does not list this report`);
        for (const table of ['HITInformation', 'Table3B']) if (report.tables[table]?.status !== 'row_present') throw new Error(`${where}: ${table} is ${report.tables[table]?.status ?? 'missing'}`);
        const ids = idsOf(year);
        const cell = (name: CellName): string => {
          const v = report.values[ids[name]];
          if (typeof v !== 'string' || v.trim() === '' || v === '--' || v === '---') throw new Error(`${where}: ${ids[name]} is ${String(v)}`);
          return v;
        };
        const patients = cell('patients');
        if (!/^[1-9]\d*$/.test(patients)) throw new Error(`${where}: ${patients} is not a number of patients`);
        const pick = cell('company');
        const product = cell('product').replace(/\s+/g, ' ').trim();
        const line = lineOf(pick, product, where);
        const installed = cell('installed');
        if (!/^(?:Yes, |No$)/.test(installed)) throw new Error(`${where}: "${installed}" does not say whether a system is installed`);
        // A dash in the company's place has to mean that there is no system: the health center answered No to question 1.
        const none = installed === 'No';
        if (none !== (line.id === 'none')) throw new Error(`${where}: question 1 says "${installed}" and the company is "${pick}"`);
        const answer = (name: 'switched' | 'more'): boolean => (none ? false : yesNo(cell(name), `${where}, ${ids[name]}`));
        read += 1;
        return { year, patients: Number(patients), pick, product, line, switched: answer('switched'), more: answer('more') };
      })
      .sort((a, b) => a.year - b.year);
    return { key: row.key, row, years };
  });
  if (read !== listed.size) throw new Error(`${read} reports were read, and health-centers.csv lists ${listed.size}`);
  return cache;
}
export const inYear = (c: SystemCenter, year: number): SystemYear | undefined => c.years.find((y) => y.year === year);
/** The first and the latest year of the files: the two years the pages compare. */
export function comparedYears(): { from: number; to: number } {
  const { years, latest_year: to } = recordsSource();
  const from = years[0]!;
  if (from >= to) throw new Error('The records hold one year, so there is nothing to compare');
  return { from, to };
}

// ---------------------------------------------------------------------------------------------
// Counts

export interface Tally {
  centers: number;
  patients: number;
}
export interface YearCount {
  year: number;
  all: Tally;
  family: ReadonlyMap<FamilyId, Tally>;
  line: ReadonlyMap<LineId, Tally>;
}
const ZERO: Tally = { centers: 0, patients: 0 };
function countOf(centers: readonly SystemCenter[], year: number): YearCount {
  const family = new Map<FamilyId, Tally>();
  const line = new Map<LineId, Tally>();
  const all: Tally = { ...ZERO };
  const add = <K>(map: Map<K, Tally>, key: K, patients: number): void => {
    const t = map.get(key) ?? { ...ZERO };
    map.set(key, { centers: t.centers + 1, patients: t.patients + patients });
  };
  for (const c of centers) {
    const y = inYear(c, year);
    if (!y) continue;
    all.centers += 1;
    all.patients += y.patients;
    add(family, y.line.family, y.patients);
    add(line, y.line.id, y.patients);
  }
  return { year, all, family, line };
}
let yearCache: YearCount[] | undefined;
/** Every report of each year, counted by family and by line. */
export const systemYears = (): YearCount[] => (yearCache ??= recordsSource().years.map((year) => countOf(systemCenters(), year)));
export const ofFamily = (y: YearCount, id: FamilyId): Tally => y.family.get(id) ?? ZERO;
export const ofLine = (y: YearCount, id: LineId): Tally => y.line.get(id) ?? ZERO;

export interface Move {
  from: FamilyId;
  to: FamilyId;
  centers: number;
  /** Of them, the health centers that told HRSA, in a year after the first, that they had switched that year. */
  said: number;
}
export interface Pair {
  /** Health centers with a report in both years. */
  reported: number;
  /** Of them, those that named a system in both. */
  named: number;
  from: YearCount;
  to: YearCount;
  moves: Move[];
  moved: number;
  movedSaid: number;
  stayed: number;
  stayedSaid: number;
  /** Of `stayedSaid`, those that had named the other line of the same company in the report before the one that says so. */
  stayedSaidOtherLine: number;
  /** Of the health centers counted elsewhere first and with Epic in the latest year: the line, and how many said they switched. */
  toEpic: { all: number; direct: number; ochin: number; said: number };
  /** Those counted with Epic first and elsewhere in the latest year, and how many of them still typed Epic as the product. */
  fromEpic: { all: number; said: number; typedEpic: number };
  /** Health centers that named Epic both times and changed line: from OCHIN to direct, and the other way. */
  epicLines: { toDirect: number; toOchin: number };
}
/**
 * The first year beside the latest, at the health centers that reported in both. A health center left as "Other, as
 * named" both times has not moved here, though it may have typed two names: the page says so.
 */
export function samePair(centers: readonly SystemCenter[] = systemCenters()): Pair {
  const { from, to } = comparedYears();
  const both = centers.filter((c) => inYear(c, from) && inYear(c, to));
  const named = both.filter((c) => inYear(c, from)!.line.id !== 'none' && inYear(c, to)!.line.id !== 'none');
  const moves = new Map<string, Move>();
  const pair: Pair = { reported: both.length, named: named.length, from: countOf(both, from), to: countOf(both, to), moves: [], moved: 0, movedSaid: 0, stayed: 0, stayedSaid: 0, stayedSaidOtherLine: 0, toEpic: { all: 0, direct: 0, ochin: 0, said: 0 }, fromEpic: { all: 0, said: 0, typedEpic: 0 }, epicLines: { toDirect: 0, toOchin: 0 } };
  for (const c of named) {
    const a = inYear(c, from)!.line;
    const b = inYear(c, to)!.line;
    const said = c.years.some((y) => y.year > from && y.switched);
    if (a.family === b.family) {
      pair.stayed += 1;
      if (said) {
        pair.stayedSaid += 1;
        const before = c.years.flatMap((y, i) => (y.year > from && y.switched && i > 0 ? [{ was: c.years[i - 1]!.line, is: y.line }] : []));
        if (before.some((b) => b.was.family !== b.is.family)) throw new Error(`${c.key} said it switched, came from another company and is counted under the same name in ${from} and ${to}: the page has no words for that`);
        if (before.some((b) => b.was.id !== b.is.id)) pair.stayedSaidOtherLine += 1;
      }
      if (a.id !== b.id && b.id === 'epicdirect') pair.epicLines.toDirect += 1;
      if (a.id !== b.id && b.id === 'epicochin') pair.epicLines.toOchin += 1;
      continue;
    }
    pair.moved += 1;
    if (said) pair.movedSaid += 1;
    if (b.family === 'epic') {
      pair.toEpic.all += 1;
      pair.toEpic[b.id === 'epicochin' ? 'ochin' : 'direct'] += 1;
      if (said) pair.toEpic.said += 1;
    }
    if (a.family === 'epic') {
      pair.fromEpic.all += 1;
      if (said) pair.fromEpic.said += 1;
      if (/\bepic/i.test(inYear(c, to)!.product)) pair.fromEpic.typedEpic += 1;
    }
    const key = `${a.family}>${b.family}`;
    const m = moves.get(key) ?? { from: a.family, to: b.family, centers: 0, said: 0 };
    moves.set(key, { ...m, centers: m.centers + 1, said: m.said + (said ? 1 : 0) });
  }
  pair.moves = [...moves.values()].sort((x, y) => byName(familyLabel(x.from), familyLabel(y.from)) || byName(familyLabel(x.to), familyLabel(y.to)));
  return pair;
}
/** The health centers counted elsewhere first and with this family in the latest year, and the other way round. */
export const movesOf = (pair: Pair, id: FamilyId): { to: number; from: number } => ({
  to: pair.moves.filter((m) => m.to === id).reduce((n, m) => n + m.centers, 0),
  from: pair.moves.filter((m) => m.from === id).reduce((n, m) => n + m.centers, 0),
});
/** A to Z the way a reader looks a name up: capitals and hyphens do not count. */
export const byName = (a: string, b: string): number => a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true });

/** The four systems the page's findings tell, in their order: those named by the most health centers in the latest year. */
export const LEADING = ['ecw', 'epic', 'athena', 'nextgen'] as const satisfies readonly FamilyId[];
/**
 * What the page's sentences take as given: LEADING are the four systems named by the most health centers, in that
 * order, and none of the health centers that no longer count with Epic said it had switched. If new files make one
 * of these untrue, the build stops here, and the page needs new words.
 */
export function headline(): { from: YearCount; to: YearCount; pair: Pair } {
  const all = systemYears();
  const from = all[0]!;
  const to = all[all.length - 1]!;
  const pair = samePair();
  const order = FAMILIES.filter((f) => f !== 'other' && f !== 'none').sort((a, b) => ofFamily(to, b).centers - ofFamily(to, a).centers);
  const holds = LEADING.every((f, i) => order[i] === f && ofFamily(to, f).centers > ofFamily(to, order[i + 1]!).centers) && pair.fromEpic.all > 1 && pair.fromEpic.said === 0;
  if (!holds) throw new Error('The findings on /health-centers/record-systems/ no longer hold. Read the new counts and rewrite its first screen');
  return { from, to, pair };
}

export interface StateSystems {
  code: string;
  name: string;
  centers: number;
  /** The family or families named by the most health centers, A to Z when there is more than one. */
  most: FamilyId[];
  /** How many health centers named each of them. */
  named: number;
}
/** Each state and territory with a report in the latest year, A to Z, with the system named by the most health centers. */
export function systemStates(): StateSystems[] {
  const { to } = comparedYears();
  const by = new Map<string, SystemCenter[]>();
  for (const c of systemCenters()) if (inYear(c, to)) by.set(c.row.state, [...(by.get(c.row.state) ?? []), c]);
  return listByState()
    .filter((g) => by.has(g.code))
    .map((g) => {
      const y = countOf(by.get(g.code)!, to);
      // A name left as it is stands for many systems, so "Other" and "No record system" are never the most named one.
      const systems = [...y.family].filter(([id]) => id !== 'other' && id !== 'none');
      const named = Math.max(0, ...systems.map(([, t]) => t.centers));
      const most = systems.filter(([, t]) => t.centers === named).map(([id]) => id).sort((a, b) => byName(familyLabel(a), familyLabel(b)));
      return { code: g.code, name: placeName(g.code), centers: y.all.centers, most, named };
    });
}

export interface Misfit {
  id: MisfitId;
  centers: number;
  /** The states and territories where counting one of them by the product it typed would change the most named system. */
  decides: { state: string; ahead: number; most: FamilyId; next: FamilyId }[];
}
/** The health centers of the latest year whose typed product does not fit the company they picked (MISFITS). */
export function misfits(): Misfit[] {
  const { to } = comparedYears();
  return MISFITS.map(({ id, family, name }) => {
    const found = systemCenters().filter((c) => inYear(c, to)?.line.family === family && inYear(c, to)!.pick !== OTHER && name.test(inYear(c, to)!.product));
    const decides = [...new Set(found.map((c) => c.row.state))].flatMap((code) => {
      const y = countOf(systemCenters().filter((c) => c.row.state === code), to);
      const [first, second] = [...y.family].filter(([f]) => f !== 'other' && f !== 'none').sort(([, a], [, b]) => b.centers - a.centers);
      const ahead = first && second ? first[1].centers - second[1].centers : Infinity;
      const here = found.filter((c) => c.row.state === code).length;
      return first && second && first[0] === family && ahead <= here ? [{ state: placeName(code), ahead, most: first[0], next: second[0] }] : [];
    });
    return { id, centers: found.length, decides };
  });
}

export interface NameCount {
  /** The product name as typed. */
  name: string;
  line: Line;
  /** How many reports of each year hold it, in the order of the years. */
  years: number[];
}
/** The product names typed after "Other (Please specify)", each spelling on its own, A to Z. */
export function otherNames(): NameCount[] {
  const { years } = recordsSource();
  const by = new Map<string, NameCount>();
  for (const c of systemCenters()) {
    for (const y of c.years) {
      if (y.pick !== OTHER) continue;
      const n = by.get(y.product) ?? { name: y.product, line: y.line, years: years.map(() => 0) };
      n.years[years.indexOf(y.year)]! += 1;
      by.set(y.product, n);
    }
  }
  return [...by.values()].sort((a, b) => byName(a.name, b.name) || (a.name < b.name ? -1 : 1));
}
/** How many reports of each year answered Yes to using more than one system, and to having switched. */
export const answersOf = (year: number): { more: number; switched: number; none: number; all: number } => {
  const all = systemCenters().flatMap((c) => c.years.filter((y) => y.year === year));
  return { more: all.filter((y) => y.more).length, switched: all.filter((y) => y.switched).length, none: all.filter((y) => y.line.id === 'none').length, all: all.length };
};

// ---------------------------------------------------------------------------------------------
// Figures as the pages write them

/** A share in percent to one decimal, rounded half up: "31.8%". */
export function share(part: number, whole: number): string {
  if (whole <= 0) throw new Error('A share needs a whole');
  const tenths = Math.floor((part * 2000 + whole) / (whole * 2));
  return `${count(Math.floor(tenths / 10))}.${tenths % 10}%`;
}
export const shareValue = (part: number, whole: number): number => (part / whole) * 100;
/** One report's system in a few words: the line, or the name typed after "Other". */
export const shortName = (y: SystemYear): string => (y.line.id === 'other' ? `Other: ${y.product}` : y.line.label);

/** The health centers of the latest year, A to Z by name, each with the first year's report when there is one. */
export function latestCenters(): { center: SystemCenter; now: SystemYear; then: SystemYear | undefined }[] {
  const { from, to } = comparedYears();
  const order = new Map(listByName().map((r, i) => [r.key, i]));
  return systemCenters()
    .flatMap((center) => {
      const now = inYear(center, to);
      return now ? [{ center, now, then: inYear(center, from) }] : [];
    })
    .sort((a, b) => byName(a.center.row.name, b.center.row.name) || order.get(a.center.key)! - order.get(b.center.key)!);
}

// ---------------------------------------------------------------------------------------------
// The downloads

const quote = (v: string | number): string => {
  const t = String(v);
  return /[",\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};
const csv = (rows: readonly (readonly (string | number)[])[]): string => `${rows.map((r) => r.map(quote).join(',')).join('\n')}\n`;
const percent = (part: number, whole: number): string => share(part, whole).replace('%', '').replaceAll(',', '');
const yes = (y: SystemYear, v: boolean): string => (y.line.id === 'none' ? NO_ENTRY : v ? 'Yes' : 'No');

function centersCsv(): string {
  return csv([
    ['health_center', 'name', 'city', 'state', 'year', 'company_picked', 'product_name_typed', 'counted_on_line', 'counted_in', 'switched_this_year', 'more_than_one_system', 'patients', 'report_url'],
    ...systemCenters().flatMap((c) =>
      c.years.map((y) => [c.key, c.row.name, c.row.city, c.row.state, y.year, y.pick, y.product, y.line.label, familyLabel(y.line.family), yes(y, y.switched), yes(y, y.more), y.patients, `${SITE_URL}${centerPath(c.key, y.year)}`]),
    ),
  ]);
}
function yearsCsv(): string {
  return csv([
    ['year', 'counted_on_line', 'counted_in', 'health_centers', 'share_of_health_centers', 'patients', 'share_of_patients'],
    ...systemYears().flatMap((y) =>
      LINES.map((l) => {
        const t = ofLine(y, l.id);
        return [y.year, l.label, familyLabel(l.family), t.centers, percent(t.centers, y.all.centers), t.patients, percent(t.patients, y.all.patients)];
      }),
    ),
  ]);
}
function statesCsv(): string {
  const years = recordsSource().years;
  return csv([
    ['state', 'name', 'year', 'counted_in', 'health_centers', 'health_centers_in_state', 'patients', 'patients_in_state'],
    ...listByState().flatMap((g) => {
      const centers = systemCenters().filter((c) => c.row.state === g.code);
      return years.flatMap((year) => {
        const y = countOf(centers, year);
        return FAMILIES.filter((f) => y.family.has(f)).map((f) => [g.code, g.name, year, familyLabel(f), ofFamily(y, f).centers, y.all.centers, ofFamily(y, f).patients, y.all.patients]);
      });
    }),
  ]);
}
function movesCsv(): string {
  const { from, to } = comparedYears();
  return csv([[`counted_in_${from}`, `counted_in_${to}`, 'health_centers', 'said_they_switched'], ...samePair().moves.map((m) => [familyLabel(m.from), familyLabel(m.to), m.centers, m.said])]);
}
function namesCsv(): string {
  const years = recordsSource().years;
  const picks = LINES.filter((l) => l.id !== 'none').map((l) => ['picked from the list', l.pick, l.id === 'other' ? 'By the name typed' : familyLabel(l.family), ...years.map((year) => systemCenters().filter((c) => inYear(c, year)?.pick === l.pick).length)]);
  return csv([['kind', 'name', 'counted_in', ...years.map((y) => `reports_${y}`)], ...picks, ...otherNames().map((n) => ['typed after Other', n.name, familyLabel(n.line.family), ...n.years])]);
}

export interface SystemFile {
  name: string;
  what: string;
  text: () => string;
}
/** The files offered, each made from the same counts the pages show. */
export const SYSTEM_FILES: readonly SystemFile[] = [
  { name: 'centers.csv', what: `Every health center in every year: the company it picked, the product name it typed, where ClinX counts it, whether it said it had switched, and its patients. The question on more than one system was worded differently in ${comparedYears().from}`, text: centersCsv },
  { name: 'years.csv', what: 'Health centers and patients of each system in each year, with their shares', text: yearsCsv },
  { name: 'states.csv', what: 'The same for each state and territory', text: statesCsv },
  { name: 'moves.csv', what: 'Every pair of systems with a health center counted in one in the first year and in the other in the latest', text: movesCsv },
  { name: 'names.csv', what: 'The rule: every answer on HRSA’s list and every name typed after Other, with the system it is counted in', text: namesCsv },
];
const textCache = new Map<string, string>();
export function systemFile(name: string): string {
  const file = SYSTEM_FILES.find((f) => f.name === name);
  if (!file) throw new Error(`No file ${name}`);
  if (!textCache.has(name)) textCache.set(name, file.text());
  return textCache.get(name)!;
}
