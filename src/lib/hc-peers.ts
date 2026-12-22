/**
 * Which health centers are like one another, and where one's published figures fall among them: the one place the
 * pages under /health-centers/peers/ and their download get a number from. Everything is worked out when the site is
 * built, from ClinX's copy of the reports health centers file with HRSA (src/data/health-centers/records), for the
 * latest year only.
 *
 * The rule (RULES, "page"). Two health centers are peers when all four hold:
 *   1. HRSA gives both the same setting, urban or rural.
 *   2. Each has between half and twice the other's patients.
 *   3. Their shares of patients with no insurance are within 10 percentage points.
 *   4. Their shares of patients on Medicaid are within 10 percentage points.
 * It is tested on whole numbers, before any rounding, and it reads the same in both directions. Two other rules are
 * counted the same way, so a reader can see how far an answer depends on the choice.
 *
 * What is never shown or used:
 *   - A withheld cell ("--", "---", or one ClinX leaves out) has no number in ClinX's copy, so no number here can hold
 *     it. A figure with a withheld part is "Withheld". The rule counts only the part HRSA published.
 *   - A dash is "No entry", never zero. Where a figure adds two cells and one is a dash, the other is the figure.
 *   - A middle half is given only where ten or more peers published the measure.
 *   - Where HRSA hides a part of an insurance count, the file does not give the part the rule used.
 *   - A few health centers have one more insurance share held back by ClinX, to protect a hidden count (heldBy). It is
 *     treated as withheld everywhere: in the table, in the file and in the middle halves of others. If the rule needs
 *     it, the rule reads it only to the nearest 10 points (readShare).
 * A figure is rounded once, to what the page prints. The middle half is taken from the printed figures, and a place
 * (below, inside, above) is read from what is printed, so anyone can repeat both from the download.
 * Nothing here is ranked or graded, and no place is called good or bad.
 */
import { centsPerPatient } from './hc-grants';
import { centerPath, distinctSites, formatDay, headerRows, lastYearOf, linesOf, listByName, rawFile, recordsSource, slugOf, type ListRow } from './hc-records';
import { count, percent } from './kit';
import { SITE_URL } from './site';

export const PEERS_PATH = '/health-centers/peers/';
export const PEERS_DATA = '/data/health-centers/peers/';
export const PEERS_NAME = 'Peers';
export const peersCenterPath = (key: string): string => `${PEERS_PATH}${slugOf(key)}/`;

/** The report year every figure is from. */
export const peersYear = (): number => recordsSource().latest_year;
/** The day that year's file was copied from HRSA. */
export const peersDay = (): string => formatDay(recordsSource().workbooks[String(peersYear())]!.retrieved_utc.slice(0, 10));
/** A health center has a peers page when the latest file lists it. */
export const hasPeersPage = (key: string): boolean => lastYearOf(key) === peersYear();

// ---------------------------------------------------------------------------------------------
// The cells

/** What the cells are called in HRSA's files. The title must be the line's own title in every year, so its meaning held. */
const CELLS = {
  patients: { uiid: 't3b_l8_cd', table: 'Table 3B', title: 'Total Patients (Sum of Lines 1 + 2 + 3 to 7)' },
  base: { uiid: 't9e_l1g_ca', table: 'Table 9E', title: 'Total Health Center (Sum of Lines 1a through 1e)' },
  nonFederal: { uiid: 't9e_l9_ca', table: 'Table 9E', title: 'Total Non-Federal Grants and Contracts (Sum of Lines 6 + 6a + 7 + 8)' },
  uninsuredChildren: { uiid: 't4_l7_ca', table: 'Table 4', title: 'None/Uninsured' },
  uninsuredAdults: { uiid: 't4_l7_cb', table: 'Table 4', title: 'None/Uninsured' },
  medicaidChildren: { uiid: 't4_l8_ca', table: 'Table 4', title: 'Total Medicaid (Line 8a + 8b)' },
  medicaidAdults: { uiid: 't4_l8_cb', table: 'Table 4', title: 'Total Medicaid (Line 8a + 8b)' },
  medicareAdults: { uiid: 't4_l9_cb', table: 'Table 4', title: 'Medicare (Inclusive of dually eligible and other Title XVIII beneficiaries)' },
  privateChildren: { uiid: 't4_l11_ca', table: 'Table 4', title: 'Private Insurance' },
  privateAdults: { uiid: 't4_l11_cb', table: 'Table 4', title: 'Private Insurance' },
  children: { uiid: 't4_l12_ca', table: 'Table 4', title: 'TOTAL (Sum of Lines 7 + 8 + 9 +10 +11)' },
  poverty: { uiid: 't4_l1_ca', table: 'Table 4', title: '100% and below' },
  incomeUnknown: { uiid: 't4_l5_ca', table: 'Table 4', title: 'Unknown' },
  incomeAll: { uiid: 't4_l6_ca', table: 'Table 4', title: 'TOTAL (Sum of Lines 1–5)' },
  diabetes: { uiid: 't6a_l9_cb', table: 'Table 6A', title: 'Diabetes mellitus' },
  bloodPressure: { uiid: 't6a_l11_cb', table: 'Table 6A', title: 'Hypertension' },
  depression: { uiid: 't6a_l20a_cb', table: 'Table 6A', title: 'Depression and other mood disorders' },
  anxiety: { uiid: 't6a_l20b_cb', table: 'Table 6A', title: 'Anxiety disorders, including post-traumatic stress disorder (PTSD)' },
  oralExam: { uiid: 't6a_l28_cb', table: 'Table 6A', title: 'Oral exams' },
} as const;
type CellName = keyof typeof CELLS;
const NAMES = Object.keys(CELLS) as CellName[];
const TABLES = ['Table3B', 'Table4', 'Table6A', 'Table9E'] as const;

/** The field ID of each cell in the latest year. The build stops if a line has another title in any year of the files. */
function idsNow(): Record<CellName, string> {
  const { years, latest_year: latest } = recordsSource();
  const ids = {} as Record<CellName, string>;
  for (const year of years) {
    const lines = new Map(linesOf(year).map((l) => [l.uiid.toLowerCase(), l]));
    for (const name of NAMES) {
      const cell = CELLS[name];
      const line = lines.get(cell.uiid);
      if (!line || line.table !== cell.table || line.lineTitle !== cell.title) throw new Error(`${year}: ${cell.table} ${cell.uiid} is ${line ? `"${line.lineTitle}"` : 'missing'}. Read the line's new meaning before showing it as a measure`);
      if (year === latest) ids[name] = line.uiid;
    }
  }
  return ids;
}

/** Why a figure is not a number: HRSA withholds a part of it, or the health center left it out. */
export type Gap = 'withheld' | 'none';
export type Figure = number | Gap;
export const GAP_WORDS: Record<Gap, string> = { withheld: 'Withheld', none: 'No entry' };
export const isNumber = (f: Figure): f is number => typeof f === 'number';

/** One cell: a whole number, or why there is none. Anything else in HRSA's file stops the build. */
export function readFigure(value: string | null | undefined, where: string): Figure {
  if (value === null || value === '--' || value === '---') return 'withheld';
  if (value === '-') return 'none';
  if (value === undefined || !/^(?:\d+|\d(?:\.\d+)?e\+\d{2})$/.test(value)) throw new Error(`${where}: ${String(value)} is not a whole number`);
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw new Error(`${where}: ${value} is not a whole number`);
  return n;
}
/** Two or more cells added. One withheld part withholds the whole; a dash beside a number adds nothing. */
export function addUp(parts: readonly Figure[]): Figure {
  if (parts.includes('withheld')) return 'withheld';
  const numbers = parts.filter(isNumber);
  return numbers.length === 0 ? 'none' : numbers.reduce((a, b) => a + b, 0);
}
/** A part of a whole in tenths of a percent, rounded half up: 156 is 15.6%. */
export const tenths = (part: number, whole: number): number => Math.floor((part * 2000 + whole) / (whole * 2));

// ---------------------------------------------------------------------------------------------
// The measures

export type Unit = 'money' | 'share' | 'sites';
type Cells = Record<CellName, Figure>;
export interface Measure {
  id: string;
  label: string;
  /** What the figure is out of, or for, under its label. */
  of: string;
  unit: Unit;
  /** Where it stands in HRSA's file. */
  where: string;
  /** The column of the download. */
  column: string;
  /** True for the two shares the rule itself uses: peers are close on them by design. */
  inRule?: boolean;
  /** The figure as printed: cents, tenths of a percent, or sites. */
  read: (cells: Cells, sites: number) => Figure;
}
const shareOf = (...names: CellName[]) => (cells: Cells): Figure => {
  const part = addUp(names.map((n) => cells[n]));
  return isNumber(part) ? tenths(part, cells.patients as number) : part;
};
const eachPatient = (name: CellName) => (cells: Cells): Figure => {
  const amount = cells[name];
  return isNumber(amount) ? centsPerPatient(amount, cells.patients as number) : amount;
};
const PATIENTS = 'of all patients';
/**
 * The measures. Each has a figure in HRSA's file for at least 95 in 100 health centers (NEARLY_ALL; the build stops
 * otherwise), from a line whose title is the same in every year of the files. Staffing and visits (Table 5), costs
 * (Table 8A) and charges (Table 9D) are withheld for about half of all health centers and are left out.
 */
export const MEASURES: readonly Measure[] = [
  { id: 'base', label: 'Base federal grant', of: 'drawn in the year, for each patient', unit: 'money', where: 'Table 9E, line 1g', column: 'base_grant_per_patient', read: eachPatient('base') },
  { id: 'nonfederal', label: 'State, local and private grants', of: 'and contracts, for each patient', unit: 'money', where: 'Table 9E, line 9', column: 'non_federal_grants_per_patient', read: eachPatient('nonFederal') },
  { id: 'sites', label: 'Sites', of: 'on HRSA’s list, of every type', unit: 'sites', where: 'List of sites', column: 'sites', read: (_, sites) => sites },
  { id: 'children', label: 'Children under 18', of: PATIENTS, unit: 'share', where: 'Table 4, line 12, column a', column: 'children_percent', read: shareOf('children') },
  {
    id: 'poverty', label: 'Income at or below the poverty guideline', of: 'of patients whose income is known', unit: 'share', where: 'Table 4, line 1, over line 6 less line 5', column: 'poverty_percent',
    read: (cells) => {
      const known = cells.incomeUnknown === 'none' ? cells.incomeAll : isNumber(cells.incomeUnknown) && isNumber(cells.incomeAll) ? cells.incomeAll - cells.incomeUnknown : 'withheld';
      if (!isNumber(cells.poverty)) return cells.poverty;
      return isNumber(known) ? (known > 0 ? tenths(cells.poverty, known) : 'none') : known;
    },
  },
  { id: 'uninsured', label: 'No insurance', of: PATIENTS, unit: 'share', where: 'Table 4, line 7, columns a and b', column: 'uninsured_percent', inRule: true, read: shareOf('uninsuredChildren', 'uninsuredAdults') },
  { id: 'medicaid', label: 'Medicaid', of: `${PATIENTS}, as main insurance`, unit: 'share', where: 'Table 4, line 8, columns a and b', column: 'medicaid_percent', inRule: true, read: shareOf('medicaidChildren', 'medicaidAdults') },
  { id: 'medicare', label: 'Adults with Medicare', of: `${PATIENTS}, including those who also have Medicaid`, unit: 'share', where: 'Table 4, line 9, column b', column: 'adults_with_medicare_percent', read: shareOf('medicareAdults') },
  { id: 'private', label: 'Private insurance', of: PATIENTS, unit: 'share', where: 'Table 4, line 11, columns a and b', column: 'private_insurance_percent', read: shareOf('privateChildren', 'privateAdults') },
  { id: 'oral', label: 'Had an oral exam', of: PATIENTS, unit: 'share', where: 'Table 6A, line 28, column b', column: 'oral_exam_percent', read: shareOf('oralExam') },
  { id: 'depression', label: 'Depression or another mood disorder', of: PATIENTS, unit: 'share', where: 'Table 6A, line 20a, column b', column: 'depression_percent', read: shareOf('depression') },
  { id: 'anxiety', label: 'Anxiety, including PTSD', of: PATIENTS, unit: 'share', where: 'Table 6A, line 20b, column b', column: 'anxiety_percent', read: shareOf('anxiety') },
  { id: 'bloodpressure', label: 'High blood pressure', of: PATIENTS, unit: 'share', where: 'Table 6A, line 11, column b', column: 'high_blood_pressure_percent', read: shareOf('bloodPressure') },
  { id: 'diabetes', label: 'Diabetes', of: PATIENTS, unit: 'share', where: 'Table 6A, line 9, column b', column: 'diabetes_percent', read: shareOf('diabetes') },
];
/** The measures the rule does not use: the ones two rules can be compared on. */
export const FREE_MEASURES = MEASURES.filter((m) => !m.inRule);
const NEARLY_ALL = 0.95;

/** A figure as the pages print it: "$262.53", "15.6%", "12", "Withheld", "No entry". */
export function shown(f: Figure, unit: Unit): string {
  if (!isNumber(f)) return GAP_WORDS[f];
  if (unit === 'sites') return count(f);
  if (unit === 'share') return `${Math.floor(f / 10)}.${f % 10}%`;
  return `$${count(Math.floor(f / 100))}.${String(f % 100).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------------------------
// The health centers

export interface PeerCenter {
  key: string;
  row: ListRow;
  /** Urban or Rural, as HRSA's file labels the health center. */
  setting: string;
  patients: number;
  /** The two counts as the rule uses them: the part HRSA published. */
  counted: { uninsured: number; medicaid: number };
  /** How many cells of each count HRSA withholds, each a count of 1 to 15 patients by its own mark. */
  hidden: { uninsured: number; medicaid: number };
  figures: Readonly<Record<string, Figure>>;
  /** The measure ClinX holds back here. Its figure is Withheld, in the same word as HRSA's, and no page says which it is. */
  heldBack?: string;
  /** True where the poverty share stands for fewer than half of the patients, because the income of the rest is unknown. */
  incomeOfFew: boolean;
  /** True where a health center left one of the rule's four insurance cells empty. The rule counts it as none. */
  emptyCell: boolean;
}
interface CenterFile {
  key: string;
  years: Record<string, { tables: Record<string, { status: string }>; values: Record<string, string | null>; sites: { columns: string[]; rows: string[][] } }>;
}
const published = (...parts: Figure[]): number => parts.filter(isNumber).reduce((a, b) => a + b, 0);
const hiddenIn = (...parts: Figure[]): number => parts.filter((p) => p === 'withheld').length;

/** HRSA's mark for a withheld count of patients stands for 1 to 15. */
const HIDDEN_MOST = 15;
const INSURANCE = ['uninsured', 'medicaid', 'medicare', 'private'] as const;
/** The order in which a share is chosen to be held back: first the two the rule does not use. */
const HOLD_ORDER = ['private', 'medicare', 'medicaid', 'uninsured'] as const;
/** The most health centers at which this may happen. More would need another rule, so the build stops. */
const HELD_MOST = 10;
/** The count heldBy goes by for one share. */
function leastOf(c: PeerCenter, id: (typeof INSURANCE)[number], peers: readonly PeerCenter[], held: boolean): number {
  const f = c.figures[id]!;
  const open = isNumber(f) && !held;
  if (id === 'medicare' || id === 'private') return open && f > 0 ? Math.ceil(((2 * f - 1) * c.patients) / 2000) : 0;
  if (open) return c.counted[id];
  const beside = peers.filter((p) => isNumber(p.figures[id]!)).map((p) => Math.ceil(((10 * p.counted[id] - p.patients) * c.patients) / (10 * p.patients)));
  return Math.max(0, ...beside);
}
/**
 * The one insurance share ClinX holds back at a health center, or none. It is the first in HOLD_ORDER that keeps the
 * other shares, the download and the list of peers from saying more about a hidden count than HRSA's mark does.
 */
function heldBy(c: PeerCenter, peers: readonly PeerCenter[]): string | undefined {
  if (!INSURANCE.some((id) => c.figures[id] === 'withheld')) return undefined;
  const open = (without?: string): boolean => {
    const gone = INSURANCE.filter((id) => id === without || c.figures[id] === 'withheld').length;
    return c.patients - INSURANCE.reduce((sum, id) => sum + leastOf(c, id, peers, id === without), 0) - (gone - 1) >= HIDDEN_MOST;
  };
  if (open()) return undefined;
  const held = HOLD_ORDER.find((id) => isNumber(c.figures[id]!) && open(id));
  if (!held) throw new Error(`${c.key}: one more share held back is not enough. Read the row before it is shown`);
  return held;
}
/** The same health centers, each with the share ClinX holds back marked Withheld. */
function holdBack(centers: readonly PeerCenter[]): PeerCenter[] {
  const matches = matchAll(centers, ruleById('page'));
  return centers.map((c) => {
    const heldBack = heldBy(c, matches.get(c.key)!);
    return heldBack ? { ...c, heldBack, figures: { ...c.figures, [heldBack]: 'withheld' as const } } : c;
  });
}

/** One health center from its cells. Split out so a test can hand it cells of its own. */
export function centerFrom(row: ListRow, setting: string, cells: Cells, sites: number): PeerCenter {
  const { patients } = cells;
  if (!isNumber(patients) || patients === 0) throw new Error(`${row.key}: no patients are reported`);
  if (cells.incomeAll !== patients) throw new Error(`${row.key}: Table 4 and Table 3B give two totals of patients`);
  for (const name of NAMES) if (CELLS[name].table !== 'Table 9E' && isNumber(cells[name]) && (cells[name] as number) > patients) throw new Error(`${row.key}: ${CELLS[name].uiid} is more than all patients`);
  const figures: Record<string, Figure> = Object.fromEntries(MEASURES.map((m) => [m.id, m.read(cells, sites)]));
  return {
    key: row.key,
    row,
    setting,
    patients,
    counted: { uninsured: published(cells.uninsuredChildren, cells.uninsuredAdults), medicaid: published(cells.medicaidChildren, cells.medicaidAdults) },
    hidden: { uninsured: hiddenIn(cells.uninsuredChildren, cells.uninsuredAdults), medicaid: hiddenIn(cells.medicaidChildren, cells.medicaidAdults) },
    figures,
    incomeOfFew: isNumber(figures['poverty']!) && isNumber(cells.incomeUnknown) && 2 * cells.incomeUnknown > patients,
    emptyCell: [cells.uninsuredChildren, cells.uninsuredAdults, cells.medicaidChildren, cells.medicaidAdults].includes('none'),
  };
}

let cache: PeerCenter[] | undefined;
/** Every health center in HRSA's latest file, A to Z by name. */
export function peerCenters(): PeerCenter[] {
  if (cache) return cache;
  const year = peersYear();
  const ids = idsNow();
  const headers = new Map(headerRows().filter((h) => h.year === year).map((h) => [h.key, h]));
  const read = listByName().filter((r) => r.lastYear === year).map((row) => {
    const doc = JSON.parse(rawFile(`centers/${row.key}.json`)) as CenterFile;
    const report = doc.years[String(year)];
    const header = headers.get(row.key);
    if (doc.key !== row.key || !report || !header) throw new Error(`centers/${row.key}.json has no report for ${year}`);
    if (!['Urban', 'Rural'].includes(header.urbanRural)) throw new Error(`${row.key}: "${header.urbanRural}" is not a setting the rule knows`);
    for (const table of TABLES) if (report.tables[table]?.status !== 'row_present') throw new Error(`${row.key}: ${table} is ${report.tables[table]?.status ?? 'missing'}`);
    const cells = Object.fromEntries(NAMES.map((n) => [n, readFigure(report.values[ids[n]], `${row.key}, ${ids[n]}`)])) as Cells;
    const sites = distinctSites(year, Object.fromEntries(Object.entries(doc.years).map(([y, r]) => [y, r.sites]))).rows.length;
    return centerFrom(row, header.urbanRural, cells, sites);
  });
  if (read.length !== headers.size) throw new Error(`${read.length} health centers were read, and health-centers.csv lists ${headers.size} for ${year}`);
  cache = holdBack(read);
  if (cache.filter((c) => c.heldBack).length > HELD_MOST) throw new Error(`ClinX would hold back a share at more than ${HELD_MOST} health centers: find another rule`);
  for (const m of MEASURES) if (publishedBy(m) < NEARLY_ALL * cache.length) throw new Error(`Only ${publishedBy(m)} of ${cache.length} health centers have a figure for "${m.label}": it is no longer a measure for nearly all`);
  return cache;
}
/** What a measure is out of at one health center: the poverty share says so where it stands for fewer than half of the patients. */
export const outOf = (c: PeerCenter, m: Measure): string => (m.id === 'poverty' && c.incomeOfFew ? `${m.of}, fewer than half of all patients here` : m.of);
/** How many health centers have a figure for a measure. */
export const publishedBy = (m: Measure): number => peerCenters().filter((c) => isNumber(c.figures[m.id]!)).length;

// ---------------------------------------------------------------------------------------------
// The rules

export type RuleId = 'page' | 'closer' | 'state';
export interface Rule {
  id: RuleId;
  label: string;
  /** The rule in one line. */
  say: string;
  peers: (a: PeerCenter, b: PeerCenter) => boolean;
}
/** No more than `points` percentage points between two shares, on whole numbers: |a/p − b/q| ≤ points/100. */
const near = (a: number, p: number, b: number, q: number, points: number): boolean => 100 * Math.abs(a * q - b * p) <= points * p * q;
/** A share as the rule reads it, part and whole: the exact count, or the nearest tenth where ClinX holds the share back. */
const readShare = (c: PeerCenter, id: 'uninsured' | 'medicaid'): [number, number] => (c.heldBack === id ? [Math.round((10 * c.counted[id]) / c.patients), 10] : [c.counted[id], c.patients]);
const sharesNear = (a: PeerCenter, b: PeerCenter, points: number): boolean => (['uninsured', 'medicaid'] as const).every((id) => near(...readShare(a, id), ...readShare(b, id), points));
const halfToTwice = (a: PeerCenter, b: PeerCenter): boolean => a.patients <= 2 * b.patients && b.patients <= 2 * a.patients;

/** The page's rule first, then the two it is held against: one asks for a closer match, one stays inside a state. */
export const RULES: readonly Rule[] = [
  { id: 'page', label: 'This rule', say: 'Same setting, half to twice the patients, both shares within 10 points', peers: (a, b) => a.setting === b.setting && halfToTwice(a, b) && sharesNear(a, b, 10) },
  { id: 'closer', label: 'Closer match', say: 'Same setting, two thirds to one and a half times the patients, both shares within 5 points', peers: (a, b) => a.setting === b.setting && 2 * a.patients <= 3 * b.patients && 2 * b.patients <= 3 * a.patients && sharesNear(a, b, 5) },
  { id: 'state', label: 'Same state', say: 'Same state or territory, half to twice the patients, nothing else', peers: (a, b) => a.row.state === b.row.state && halfToTwice(a, b) },
];
export const ruleById = (id: RuleId): Rule => RULES.find((r) => r.id === id)!;

/** The peers of each health center of a set, by key, in the order of the set. */
export function matchAll(centers: readonly PeerCenter[], rule: Rule): Map<string, PeerCenter[]> {
  const out = new Map(centers.map((c) => [c.key, [] as PeerCenter[]]));
  for (const a of centers) for (const b of centers) if (a !== b && rule.peers(a, b)) out.get(a.key)!.push(b);
  return out;
}
const matchCache = new Map<RuleId, Map<string, PeerCenter[]>>();
/** The peers of one health center under one rule, A to Z by name. */
export function peersOf(key: string, rule: RuleId = 'page'): PeerCenter[] {
  if (!matchCache.has(rule)) matchCache.set(rule, matchAll(peerCenters(), ruleById(rule)));
  const list = matchCache.get(rule)!.get(key);
  if (!list) throw new Error(`HRSA's latest file does not list ${key}`);
  return list;
}

// ---------------------------------------------------------------------------------------------
// The middle half

/** A middle half is given only when this many peers published the measure. */
export const ENOUGH = 10;
export type Place = 'Below' | 'Inside' | 'Above';
export interface Spot {
  measure: Measure;
  own: Figure;
  /** Peers with a published figure, of all peers. */
  published: number;
  peers: number;
  /** The 25th and 75th percentiles, as printed. Undefined when fewer than ENOUGH peers published the measure. */
  low?: number;
  high?: number;
  /** Where the health center's own figure falls. Undefined when it has none, or there is no middle half. */
  place?: Place;
}
/**
 * A quarter point (1 or 3) of sorted whole numbers, by the straight line between the two nearest (QUARTILE.INC in
 * Excel), rounded half up to a whole number.
 */
export function quarter(sorted: readonly number[], q: 1 | 3): number {
  const at = (sorted.length - 1) * q;
  const i = Math.floor(at / 4);
  const rest = at % 4;
  const fourfold = sorted[i]! * (4 - rest) + (sorted[i + 1] ?? 0) * rest;
  return Math.floor((fourfold + 2) / 4);
}
export function spotOf(center: PeerCenter, peers: readonly PeerCenter[], measure: Measure): Spot {
  const own = center.figures[measure.id]!;
  const values = peers.map((p) => p.figures[measure.id]!).filter(isNumber).sort((a, b) => a - b);
  const spot: Spot = { measure, own, published: values.length, peers: peers.length };
  if (values.length < ENOUGH) return spot;
  const [low, high] = [quarter(values, 1), quarter(values, 3)];
  return { ...spot, low, high, ...(isNumber(own) ? { place: own < low ? ('Below' as const) : own > high ? ('Above' as const) : ('Inside' as const) } : {}) };
}
const spotCache = new Map<string, Spot[]>();
/** Every measure of one health center beside its peers under one rule. */
export function spotsOf(key: string, rule: RuleId = 'page'): Spot[] {
  const id = `${rule}/${key}`;
  let spots = spotCache.get(id);
  if (!spots) {
    const center = centerByKey(key);
    const peers = peersOf(key, rule);
    spots = MEASURES.map((m) => spotOf(center, peers, m));
    spotCache.set(id, spots);
  }
  return spots;
}
let byKey: Map<string, PeerCenter> | undefined;
export function centerByKey(key: string): PeerCenter {
  byKey ??= new Map(peerCenters().map((c) => [c.key, c]));
  const center = byKey.get(key);
  if (!center) throw new Error(`HRSA's latest file does not list ${key}`);
  return center;
}

// ---------------------------------------------------------------------------------------------
// The whole country

export interface Reach {
  rule: Rule;
  enough: number;
  few: number;
  none: number;
  /** The middle number of peers over all health centers. */
  middle: number;
}
const reachFrom = (id: RuleId, matches: ReadonlyMap<string, readonly PeerCenter[]>): Reach => {
  const sizes = [...matches.values()].map((list) => list.length).sort((a, b) => a - b);
  const half = sizes.length / 2;
  const middle = Number.isInteger(half) ? (sizes[half - 1]! + sizes[half]!) / 2 : sizes[Math.floor(half)]!;
  return { rule: ruleById(id), enough: sizes.filter((n) => n >= ENOUGH).length, few: sizes.filter((n) => n > 0 && n < ENOUGH).length, none: sizes.filter((n) => n === 0).length, middle };
};
/** How many health centers have ten or more peers under a rule, 1 to 9, and none. */
export const reachOf = (id: RuleId): Reach => reachFrom(id, new Map(peerCenters().map((c) => [c.key, peersOf(c.key, id)])));
export interface AtMost {
  reach: Reach;
  /** How many health centers get another list of peers, and by how many names, from the fewest to the most. */
  lists: number;
  fewest: number;
  most: number;
}
/** The page's rule again, with each withheld part counted at the most it can be. The page says the three counts stay the same and how many lists change. */
export function reachAtMost(): AtMost {
  const fuller = peerCenters().map((c) => ({ ...c, counted: { uninsured: c.counted.uninsured + HIDDEN_MOST * c.hidden.uninsured, medicaid: c.counted.medicaid + HIDDEN_MOST * c.hidden.medicaid } }));
  const matches = matchAll(fuller, ruleById('page'));
  const names = peerCenters().map((c) => {
    const [before, after] = [new Set(peersOf(c.key).map((p) => p.key)), new Set(matches.get(c.key)!.map((p) => p.key))];
    return [...before].filter((k) => !after.has(k)).length + [...after].filter((k) => !before.has(k)).length;
  });
  const changed = names.filter((n) => n > 0);
  return { reach: reachFrom('page', matches), lists: changed.length, fewest: Math.min(...changed), most: Math.max(...changed) };
}
/** How many health centers have ten or more peers under the page's rule and under another: the ones whose places can be compared. */
export const enoughUnder = (id: RuleId): number => peerCenters().filter((c) => peersOf(c.key).length >= ENOUGH && peersOf(c.key, id).length >= ENOUGH).length;
/** True where every peer under a rule is also a peer under the page's rule. */
export const isInside = (id: RuleId): boolean => peerCenters().every((c) => peersOf(c.key, id).every((p) => peersOf(c.key).includes(p)));
export interface Shift {
  /** Comparisons with a place under both rules. */
  both: number;
  same: number;
  /** Moved from below the middle half to above it, or the other way. */
  crossed: number;
}
/** What becomes of a place under the page's rule when another rule picks the peers, over the measures given. */
export function shiftOf(id: RuleId, measures: readonly Measure[]): Shift {
  const ids = new Set(measures.map((m) => m.id));
  const out: Shift = { both: 0, same: 0, crossed: 0 };
  for (const c of peerCenters()) {
    const other = spotsOf(c.key, id);
    spotsOf(c.key).forEach((spot, i) => {
      const b = other[i]!.place;
      if (!ids.has(spot.measure.id) || !spot.place || !b) return;
      out.both += 1;
      if (spot.place === b) out.same += 1;
      else if (spot.place !== 'Inside' && b !== 'Inside') out.crossed += 1;
    });
  }
  return out;
}
export const shareWords = (n: number, of: number): string => percent(n / of);

/** The health centers whose no-insurance or Medicaid count has a withheld part, so the rule used the rest. */
export const partWithheld = (c: PeerCenter): boolean => c.hidden.uninsured + c.hidden.medicaid > 0;

/** The tables HRSA withholds whole for about half of all health centers, so nothing here is taken from them. */
const LEFT_OUT = [
  { table: 'Table 5', sheet: 'Table5' },
  { table: 'Table 8A', sheet: 'Table8A' },
  { table: 'Table 9D', sheet: 'Table9D' },
] as const;
export type LeftOut = (typeof LEFT_OUT)[number]['table'];
let leftCache: Record<LeftOut, number> | undefined;
/** For how many health centers each of those tables is withheld whole, in the latest file. */
export function withheldTables(): Record<LeftOut, number> {
  if (leftCache) return leftCache;
  const year = peersYear();
  const ids = LEFT_OUT.map((t) => linesOf(year).filter((l) => l.table === t.table).map((l) => l.uiid));
  const counts = LEFT_OUT.map(() => 0);
  for (const c of peerCenters()) {
    const report = (JSON.parse(rawFile(`centers/${c.key}.json`)) as CenterFile).years[String(year)]!;
    LEFT_OUT.forEach((t, i) => {
      if (report.tables[t.sheet]?.status !== 'row_present' || ids[i]!.length === 0) throw new Error(`${c.key}: ${t.table} is ${report.tables[t.sheet]?.status ?? 'missing'}`);
      if (ids[i]!.every((id) => report.values[id] === '---')) counts[i]! += 1;
    });
  }
  leftCache = Object.fromEntries(LEFT_OUT.map((t, i) => [t.table, counts[i]!])) as Record<LeftOut, number>;
  return leftCache;
}

// ---------------------------------------------------------------------------------------------
// The download

const quote = (v: string | number): string => {
  const t = String(v);
  return /[",\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};
/** A figure as the file holds it: dollars and cents, a percent to one decimal, or a whole number. */
const plain = (f: Figure | undefined, unit: Unit): string => (f === undefined ? '' : !isNumber(f) ? GAP_WORDS[f].toLowerCase() : unit === 'money' ? (f / 100).toFixed(2) : unit === 'share' ? (f / 10).toFixed(1) : String(f));
/** The count the rule used, for a reader who repeats it. Where a part of the count is hidden, the rest is not given beside the shares. */
const countedWord = (c: PeerCenter, which: 'uninsured' | 'medicaid'): string => (c.figures[which] === 'withheld' ? GAP_WORDS.withheld.toLowerCase() : String(c.counted[which]));
function centersCsv(): string {
  const rows: (string | number)[][] = [
    [
      'health_center', 'name', 'city', 'state', 'setting', 'patients', 'uninsured_counted_by_rule', 'medicaid_counted_by_rule', 'peers', 'peers_closer_match', 'peers_same_state',
      ...MEASURES.flatMap((m) => [m.column, `${m.column}_peers_25th`, `${m.column}_peers_75th`, `${m.column}_peers_published`, `${m.column}_place`]),
      'peers_url', 'report_url',
    ],
    ...peerCenters().map((c) => [
      c.key, c.row.name, c.row.city, c.row.state, c.setting, c.patients, countedWord(c, 'uninsured'), countedWord(c, 'medicaid'), ...RULES.map((r) => peersOf(c.key, r.id).length),
      ...spotsOf(c.key).flatMap((s) => [plain(s.own, s.measure.unit), plain(s.low, s.measure.unit), plain(s.high, s.measure.unit), s.published, s.place?.toLowerCase() ?? '']),
      `${SITE_URL}${peersCenterPath(c.key)}`, `${SITE_URL}${centerPath(c.key, peersYear())}`,
    ]),
  ];
  return `${rows.map((r) => r.map(quote).join(',')).join('\n')}\n`;
}

export interface PeerFile {
  name: string;
  what: string;
  text: () => string;
}
/** The one file offered: everything the pages show except the lists of names. */
export const PEER_FILES: readonly PeerFile[] = [
  {
    name: 'centers.csv',
    what: 'Every health center with its number of peers under three rules, and for each measure its own figure, the middle half of its peers, how many peers published it, and where it falls. Where fewer than ten peers published a measure, its middle half is left empty. Where a part of an insurance count is hidden, the count the rule used is marked withheld',
    text: centersCsv,
  },
];
const textCache = new Map<string, string>();
export function peerFile(name: string): string {
  const file = PEER_FILES.find((f) => f.name === name);
  if (!file) throw new Error(`No file ${name}`);
  if (!textCache.has(name)) textCache.set(name, file.text());
  return textCache.get(name)!;
}
