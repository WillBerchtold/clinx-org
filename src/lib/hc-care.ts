/**
 * Which care each health center reported to HRSA, year by year: the one place the pages under /health-centers/care/ and
 * their downloads get a number from. Everything is counted when the site is built, from ClinX's copy of the reports
 * health centers file with HRSA (src/data/health-centers/records).
 *
 * Four kinds of care are read, each from cells HRSA publishes for every health center:
 *   dental     Table 6A, lines 27 to 34: patients who got each of eight dental services
 *   schools    Table 4, line 24: patients seen at service sites in schools; and the report's own list of sites
 *   prenatal   Table 6B: the box "Prenatal Care Provided by Referral Only", and the count of prenatal patients
 *   opioid     Other Data Elements, question 1b: patients who got medication for opioid use disorder
 *
 * The rules:
 *   1. An answer is "some" when a count of 16 or more is published, "small" when a count of 1 to 15 is withheld (by HRSA
 *      or by ClinX), "none" only when the cell is filled with 0, and "blank" when the health center made no entry. HRSA's
 *      2025 manual does not say that a blank means none, so a blank is never counted as none.
 *   2. Dental care is none when all eight lines are 0. Fluoride (line 31) can be given by a medical provider, so a report
 *      with fluoride alone is "fluoride" and counts neither as some nor as none.
 *   3. A change is counted only at a health center that filed in both years, said none in one and published a count in
 *      the other.
 *   4. A change is named only when a second figure of the center's own reports agrees with it. For dental care: the year
 *      before the latest gives the same answer as the latest, or the latest year's dental visits or costs do, and the
 *      report with none shows no dental staff, visits or costs. For care at schools: the list of sites holds no school in
 *      the year with none and at least one in the other year. The others are counted and never named.
 *   5. A health center that is not in the latest file is not counted as a change.
 *   6. Years are compared only where the line kept its title. A title that changes stops the build.
 */
import { MARKS, centerPath, formatDay, headerRows, linesOf, listByName, listByState, listRows, placeName, rawFile, recordsSource, type ListRow } from './hc-records';
import { SITE_URL } from './site';

export const CARE_PATH = '/health-centers/care/';
export const CARE_LIST = `${CARE_PATH}centers/`;
export const CARE_DATA = '/data/health-centers/care/';
export const CARE_NAME = 'Care by year';

/** The day HRSA's report files were copied: the day every figure here is from. */
export const careDay = (): string => formatDay(Object.values(recordsSource().workbooks).map((b) => b.retrieved_utc.slice(0, 10)).sort().pop()!);

const mark = (name: (typeof MARKS)[number]['name']): string => MARKS.find((m) => m.name === name)!.mark;
const NO_ENTRY = mark('no_entry');
const SMALL = mark('withheld_small');
const CONFIDENTIAL = mark('withheld_confidential');

// ---------------------------------------------------------------------------------------------
// The cells

interface CellAt {
  uiid: string;
  table: string;
  /** What the line's own title must hold, in every year it is read. */
  title: string;
}
/** Table 6A's dental lines. Fluoride is the one a medical provider may give (2025 manual, Table 6A). */
export const DENTAL_LINES = [
  { line: 27, title: 'Emergency services' },
  { line: 28, title: 'Oral exams' },
  { line: 29, title: 'Prophylaxis' },
  { line: 30, title: 'Sealants' },
  { line: 31, title: 'Fluoride treatment' },
  { line: 32, title: 'Restorative services' },
  { line: 33, title: 'Oral surgery' },
  { line: 34, title: 'Rehabilitative services' },
] as const;
const FLUORIDE = 31;
const EXAMS = 28;
const dentalId = (line: number): string => `t6a_l${line}_cb`;

const CELLS: Readonly<Record<string, CellAt>> = {
  ...Object.fromEntries(DENTAL_LINES.map((d) => [dentalId(d.line), { uiid: dentalId(d.line), table: 'Table 6A', title: d.title }])),
  schools: { uiid: 't4_l24_ca', table: 'Table 4', title: 'Total School-Based ' },
  referral: { uiid: 't6b_l0_c0', table: 'Table 6B', title: 'Prenatal Care Provided by Referral Only (Yes or No)' },
  prenatal: { uiid: 't6b_l6_ca', table: 'Table 6B', title: 'Total Patients (Sum of Lines 1–5)' },
  deliveries: { uiid: 't7_l2_c0', table: 'Table 7', title: 'Deliveries Performed by Health Center’s Providers' },
  opioidProviders: { uiid: 'tode_l1a_ca', table: 'ODE', title: 'How many ' },
  opioid: { uiid: 'tode_l1b_ca', table: 'ODE', title: 'During the calendar year, how many patients received M' },
  // What else can show dental care in a report: its staff and visits on Table 5, its cost on Table 8A. HRSA withholds
  // both tables for many health centers.
  dentalStaff: { uiid: 't5_l19_ca', table: 'Table 5', title: 'Total Dental Services' },
  dentalVisits: { uiid: 't5_l19_cb', table: 'Table 5', title: 'Total Dental Services' },
  dentalPatients: { uiid: 't5_l19_cc', table: 'Table 5', title: 'Total Dental Services' },
  dentalCost: { uiid: 't8a_l5_ca', table: 'Table 8A', title: 'Dental' },
  dentalShared: { uiid: 't8a_l5_cb', table: 'Table 8A', title: 'Dental' },
  dentalTotal: { uiid: 't8a_l5_cc', table: 'Table 8A', title: 'Dental' },
  mentalPatients: { uiid: 't5_l20_cc', table: 'Table 5', title: 'Total Mental Health Services' },
};
const COSTS = ['dentalCost', 'dentalShared', 'dentalTotal'] as const;
const TRACES = ['dentalStaff', 'dentalVisits', 'dentalPatients', ...COSTS] as const;

const idCache = new Map<number, Map<string, { uiid: string; title: string }>>();
/** The field ID and title of each cell in one year. HRSA's files write some IDs in a different case from year to year. */
function idsOf(year: number): Map<string, { uiid: string; title: string }> {
  let ids = idCache.get(year);
  if (!ids) {
    const by = new Map(linesOf(year).map((l) => [l.uiid.toLowerCase(), l]));
    ids = new Map(
      Object.entries(CELLS).map(([name, cell]) => {
        const line = by.get(cell.uiid);
        if (!line || line.table !== cell.table) throw new Error(`${year}: ${cell.table} has no line ${cell.uiid}`);
        if (!line.lineTitle.startsWith(cell.title)) throw new Error(`${year}: ${cell.uiid} is now "${line.lineTitle}". Read the line's new meaning before comparing it with another year`);
        return [name, { uiid: line.uiid, title: line.lineTitle }];
      }),
    );
    idCache.set(year, ids);
  }
  return ids;
}
/** HRSA's title of one line in one year, word for word. */
export const titleOf = (name: 'schools' | 'opioidProviders' | 'opioid' | 'prenatal', year: number): string => idsOf(year).get(name)!.title;

// ---------------------------------------------------------------------------------------------
// One report

export type Answer = 'some' | 'small' | 'none' | 'blank' | 'fluoride';
export interface CountCell {
  answer: Exclude<Answer, 'fluoride'>;
  /** The published count, when it is 16 or more. */
  n: number | undefined;
}
export interface CareYear {
  year: number;
  dental: {
    answer: Answer;
    exams: CountCell;
    /** 0 on each of the seven lines that only a dental provider may do: every dental line but fluoride. */
    clinicNone: boolean;
    /** Something above zero in the dental staff, visits, patients or costs; and in anything but the costs. */
    traces: boolean;
    tracesBeyondCosts: boolean;
    /** Whether HRSA's file gives any figure for them. A blank and a withheld table give none. */
    checked: boolean;
    /** What the dental visits and costs say: something above zero, a 0, or nothing that can be read. */
    second: 'some' | 'none' | undefined;
  };
  schools: CountCell & { sites: number };
  prenatal: CountCell & { referralOnly: boolean; deliveries: CountCell };
  opioid: CountCell;
}
export interface CareCenter {
  key: string;
  row: ListRow;
  /** Earliest first: only the years HRSA's files list the health center. */
  years: CareYear[];
}
interface CenterFile {
  key: string;
  years: Record<string, { tables: Record<string, { status: string }>; values: Record<string, string | null>; sites: { columns: string[]; rows: string[][] } }>;
}

const LARGEST_SMALL = 15;
/** A patient count as published. A count of 1 to 15 is held back by HRSA (its mark) or by ClinX (null in the copy). */
function countCell(v: string | null | undefined, where: string): CountCell {
  if (v === undefined || v === CONFIDENTIAL) throw new Error(`${where} is ${v ?? 'missing'}: this line used to be published for every health center`);
  if (v === null || v === SMALL) return { answer: 'small', n: undefined };
  if (v === NO_ENTRY) return { answer: 'blank', n: undefined };
  if (v === '0') return { answer: 'none', n: undefined };
  if (!/^[1-9]\d*$/.test(v) || Number(v) <= LARGEST_SMALL) throw new Error(`${where}: "${v}" is not a published count`);
  return { answer: 'some', n: Number(v) };
}
/** Whether a cell of a table that may be withheld shows something above zero. A withheld small count does. */
const above = (v: string | null | undefined): boolean => v === null || v === SMALL || (v !== undefined && Number(v) > 0);
/** Whether such a cell holds a published 0. */
const isZero = (v: string | null | undefined): boolean => typeof v === 'string' && v.trim() !== '' && Number(v) === 0;

let cache: CareCenter[] | undefined;
let hidden: Map<number, number> | undefined;
/** Every health center in HRSA's files, in the order of the records: by state, A to Z, then by name. */
export function careCenters(): CareCenter[] {
  if (cache) return cache;
  const listed = new Set(headerRows().map((h) => `${h.key}/${h.year}`));
  const noStaffTable = new Map<number, number>(recordsSource().years.map((y) => [y, 0]));
  let read = 0;
  const out = listRows().map((row) => {
    const doc = JSON.parse(rawFile(`centers/${row.key}.json`)) as CenterFile;
    if (doc.key !== row.key) throw new Error(`centers/${row.key}.json holds ${doc.key}`);
    const years = Object.entries(doc.years)
      .map(([y, report]): CareYear => {
        const year = Number(y);
        const where = `${row.key} in ${year}`;
        if (!listed.has(`${row.key}/${year}`)) throw new Error(`${where}: health-centers.csv does not list this report`);
        const ids = idsOf(year);
        const at = (name: string): string | null | undefined => report.values[ids.get(name)!.uiid];
        const cell = (name: string): CountCell => countCell(at(name), `${where}: ${ids.get(name)!.uiid}`);

        const lines = DENTAL_LINES.map((d) => ({ line: d.line as number, cell: cell(dentalId(d.line)) }));
        const has = (answer: Answer, fluoride: boolean): boolean => lines.some((l) => l.cell.answer === answer && (l.line === FLUORIDE) === fluoride);
        const dental: Answer = has('some', false) ? 'some' : has('small', false) ? 'small' : has('some', true) || has('small', true) ? 'fluoride' : lines.every((l) => l.cell.answer === 'none') ? 'none' : 'blank';

        const box = at('referral');
        if (box !== 'True' && box !== 'False') throw new Error(`${where}: the box on prenatal care by referral is "${String(box)}"`);
        const setting = report.sites.columns.indexOf('location_setting');
        if (setting < 0) throw new Error(`${where}: the list of sites does not say where a site is`);
        // HRSA's list repeats a few rows word for word; each site counts once. The first column is the row's number.
        const sites = new Set(report.sites.rows.filter((r) => r[setting] === 'School').map((r) => JSON.stringify(r.slice(1)))).size;

        const staff = at('mentalPatients');
        if (staff === undefined || staff === CONFIDENTIAL) noStaffTable.set(year, noStaffTable.get(year)! + 1);
        read += 1;
        return {
          year,
          dental: {
            answer: dental,
            exams: lines.find((l) => l.line === EXAMS)!.cell,
            clinicNone: lines.every((l) => l.line === FLUORIDE || l.cell.answer === 'none'),
            traces: TRACES.some((t) => above(at(t))),
            tracesBeyondCosts: TRACES.some((t) => !(COSTS as readonly string[]).includes(t) && above(at(t))),
            checked: TRACES.some((t) => above(at(t)) || isZero(at(t))),
            second: above(at('dentalVisits')) || above(at('dentalCost')) ? 'some' : isZero(at('dentalVisits')) || isZero(at('dentalCost')) ? 'none' : undefined,
          },
          schools: { ...cell('schools'), sites },
          prenatal: { ...cell('prenatal'), referralOnly: box === 'True', deliveries: cell('deliveries') },
          opioid: cell('opioid'),
        };
      })
      .sort((a, b) => a.year - b.year);
    return { key: row.key, row, years };
  });
  if (read !== listed.size) throw new Error(`${read} reports were read, and health-centers.csv lists ${listed.size}`);
  hidden = noStaffTable;
  cache = out;
  return cache;
}
export const inYear = (c: CareCenter, year: number): CareYear | undefined => c.years.find((y) => y.year === year);
/** In how many reports of a year HRSA withholds the mental health, substance use disorder and vision patients of Table 5. */
export function tableFiveWithheld(year: number): number {
  careCenters();
  return hidden!.get(year)!;
}

/** The first and the latest year of the files. */
export function careYears(): { all: readonly number[]; from: number; to: number } {
  const { years, latest_year: to } = recordsSource();
  if (years[0]! >= to) throw new Error('The records hold one year, so there is nothing to compare');
  return { all: years, from: years[0]!, to };
}
/** The first year whose school line has the title it has now: the year the page compares from. */
export function schoolsFrom(): number {
  const { all, to } = careYears();
  const now = titleOf('schools', to);
  return all.find((y) => y <= to && all.filter((x) => x >= y).every((x) => titleOf('schools', x) === now))!;
}

// ---------------------------------------------------------------------------------------------
// Counts

/** Whether the answer is a count above zero: published, or too small to publish. */
export const reported = (a: Answer): boolean => a === 'some' || a === 'small';
export interface YearCare {
  year: number;
  /** Reports of the year. */
  all: number;
  dental: { centers: number; none: number; fluoride: number; blank: number; exams: number; small: number };
  schools: { centers: number; none: number; blank: number; patients: number; sites: number; listing: number; unlisted: number; idle: number };
  prenatal: { own: number; referralOnly: number; ownPatients: number; delivering: number };
  opioid: { centers: number; none: number; patients: number };
}
const sum = (cells: readonly CountCell[]): number => cells.reduce((t, c) => t + (c.n ?? 0), 0);
export function careOf(centers: readonly CareCenter[], year: number): YearCare {
  const rows = centers.flatMap((c) => inYear(c, year) ?? []);
  const dental = (a: Answer): number => rows.filter((r) => r.dental.answer === a).length;
  const own = rows.filter((r) => !r.prenatal.referralOnly);
  return {
    year,
    all: rows.length,
    dental: { centers: dental('some') + dental('small'), none: dental('none'), fluoride: dental('fluoride'), blank: dental('blank'), exams: sum(rows.map((r) => r.dental.exams)), small: rows.filter((r) => r.dental.exams.answer === 'small').length },
    schools: {
      centers: rows.filter((r) => reported(r.schools.answer)).length,
      none: rows.filter((r) => r.schools.answer === 'none').length,
      blank: rows.filter((r) => r.schools.answer === 'blank').length,
      patients: sum(rows.map((r) => r.schools)),
      sites: rows.reduce((t, r) => t + r.schools.sites, 0),
      listing: rows.filter((r) => r.schools.sites > 0).length,
      // Where the two parts of a report do not agree: patients at schools and no site listed there, and a site with 0 patients.
      unlisted: rows.filter((r) => reported(r.schools.answer) && r.schools.sites === 0).length,
      idle: rows.filter((r) => r.schools.answer === 'none' && r.schools.sites > 0).length,
    },
    prenatal: {
      own: own.filter((r) => reported(r.prenatal.answer)).length,
      referralOnly: rows.length - own.length,
      ownPatients: sum(own.map((r) => r.prenatal)),
      delivering: rows.filter((r) => r.prenatal.referralOnly && r.prenatal.deliveries.answer === 'some').length,
    },
    opioid: { centers: rows.filter((r) => reported(r.opioid.answer)).length, none: rows.filter((r) => r.opioid.answer === 'none').length, patients: sum(rows.map((r) => r.opioid)) },
  };
}
let yearCache: YearCare[] | undefined;
export const everyYear = (): YearCare[] => (yearCache ??= careYears().all.map((y) => careOf(careCenters(), y)));

export type ChangeKind = 'dental' | 'schools';
export interface Change {
  center: CareCenter;
  from: CareYear;
  to: CareYear;
  /** The reports that say none, of those from the first year compared to the latest. */
  zeros: number;
}
/** One figure for each direction: from none to some, and from some to none. */
export interface EachWay {
  toSome: number;
  toNone: number;
}
export interface Changes {
  from: number;
  to: number;
  /** Health centers with a report in both years. */
  both: number;
  /** The changes a second figure agrees with, by name: none in the first year and a published count in the latest, and the other way round. */
  toSome: Change[];
  toNone: Change[];
  /** Counted and not named: another part of the report with none shows this care. */
  against: EachWay;
  /** Counted and not named: no second figure agrees with the change. */
  unconfirmed: EachWay;
  /** From none to a count too small to publish, and the other way round. They are counted here and in no list. */
  small: EachWay;
  /** The published patients of the health centers in both years: oral exams, or patients at schools. */
  patients: { from: number; to: number };
}
const answerOf = (y: CareYear, kind: ChangeKind): Answer => y[kind].answer;
const patientsOf = (y: CareYear, kind: ChangeKind): CountCell => (kind === 'dental' ? y.dental.exams : y.schools);
/** Something else in the report shows this care although its line says none. */
const saysOtherwise = (y: CareYear, kind: ChangeKind): boolean => (kind === 'dental' ? y.dental.traces : y.schools.sites > 0);
/** Whether a second figure agrees with the change (rule 4). `some` is the report with patients, `now` the later of the two. */
function agreed(center: CareCenter, kind: ChangeKind, way: keyof EachWay, some: CareYear, now: CareYear): boolean {
  if (kind === 'schools') return some.schools.sites > 0;
  const before = inYear(center, now.year - 1);
  return way === 'toSome'
    ? (before !== undefined && reported(before.dental.answer)) || now.dental.second === 'some'
    : (before !== undefined && before.dental.clinicNone) || now.dental.second === 'none';
}

const changeCache = new Map<ChangeKind, Changes>();
export function changesOf(kind: ChangeKind): Changes {
  const had = changeCache.get(kind);
  if (had) return had;
  const { from: first, to } = careYears();
  const from = kind === 'schools' ? schoolsFrom() : first;
  const none = (): EachWay => ({ toSome: 0, toNone: 0 });
  const out: Changes = { from, to, both: 0, toSome: [], toNone: [], against: none(), unconfirmed: none(), small: none(), patients: { from: 0, to: 0 } };
  const order = new Map(listByName().map((r, i) => [r.key, i]));
  for (const center of [...careCenters()].sort((a, b) => order.get(a.key)! - order.get(b.key)!)) {
    const [a, b] = [inYear(center, from), inYear(center, to)];
    if (!a || !b) continue;
    out.both += 1;
    out.patients.from += patientsOf(a, kind).n ?? 0;
    out.patients.to += patientsOf(b, kind).n ?? 0;
    const way = answerOf(a, kind) === 'none' ? 'toSome' : 'toNone';
    const [withNone, withSome] = way === 'toSome' ? [a, b] : [b, a];
    if (answerOf(withNone, kind) !== 'none' || !reported(answerOf(withSome, kind))) continue;
    if (answerOf(withSome, kind) === 'small') out.small[way] += 1;
    else if (saysOtherwise(withNone, kind)) out.against[way] += 1;
    else if (!agreed(center, kind, way, withSome, b)) out.unconfirmed[way] += 1;
    else out[way].push({ center, from: a, to: b, zeros: center.years.filter((y) => y.year >= from && answerOf(y, kind) === 'none').length });
  }
  changeCache.set(kind, out);
  return out;
}
/** Health centers whose line went between none and a published count, and that no page names. */
export const unnamed = (c: Changes): number => c.against.toSome + c.against.toNone + c.unconfirmed.toSome + c.unconfirmed.toNone;

export interface Throughout {
  /** Health centers with a report in every year, and those of them with dental patients in every year. */
  reporting: number;
  dental: number;
}
export function dentalThroughout(): Throughout {
  const { all } = careYears();
  const rows = careCenters().filter((c) => all.every((y) => inYear(c, y)));
  return { reporting: rows.length, dental: rows.filter((c) => c.years.every((y) => reported(y.dental.answer))).length };
}
/** Health centers of the first file that are not in the latest one, and those of them that reported dental patients in the first. */
export function notInLatest(): { centers: number; dental: number } {
  const { from, to } = careYears();
  const rows = careCenters().flatMap((c) => (inYear(c, to) ? [] : (inYear(c, from) ?? [])));
  return { centers: rows.length, dental: rows.filter((y) => reported(y.dental.answer)).length };
}

export interface PrenatalPair {
  both: number;
  ownTwice: number;
  referralTwice: number;
  toReferral: number;
  toOwn: number;
  /** Health centers with a report in every year whose answer changed more than once. */
  backAndForth: number;
}
/** The answers to "referral only" in the first and the latest year, at the health centers that reported in both. */
export function prenatalPair(): PrenatalPair {
  const { from, to } = careYears();
  const out: PrenatalPair = { both: 0, ownTwice: 0, referralTwice: 0, toReferral: 0, toOwn: 0, backAndForth: 0 };
  for (const c of careCenters()) {
    const [a, b] = [inYear(c, from), inYear(c, to)];
    if (!a || !b) continue;
    out.both += 1;
    out[a.prenatal.referralOnly ? (b.prenatal.referralOnly ? 'referralTwice' : 'toOwn') : b.prenatal.referralOnly ? 'toReferral' : 'ownTwice'] += 1;
    if (c.years.filter((y, i) => i > 0 && y.prenatal.referralOnly !== c.years[i - 1]!.prenatal.referralOnly).length > 1) out.backAndForth += 1;
  }
  return out;
}

export interface StateCare {
  code: string;
  name: string;
  /** Every year of the files, earliest first. */
  years: YearCare[];
}
/** Each state and territory with a report in the latest year, A to Z. */
export function careStates(): StateCare[] {
  const { all, to } = careYears();
  const by = new Map<string, CareCenter[]>();
  for (const c of careCenters()) by.set(c.row.state, [...(by.get(c.row.state) ?? []), c]);
  return listByState()
    .filter((g) => by.get(g.code)?.some((c) => inYear(c, to)))
    .map((g) => ({ code: g.code, name: placeName(g.code), years: all.map((y) => careOf(by.get(g.code)!, y)) }));
}

/** The health centers of the latest year, A to Z by name. */
export function latestCare(): { center: CareCenter; now: CareYear }[] {
  const { to } = careYears();
  const by = new Map(careCenters().map((c) => [c.key, c]));
  return listByName().flatMap((r) => {
    const center = by.get(r.key)!;
    const now = inYear(center, to);
    return now ? [{ center, now }] : [];
  });
}

/** Whether each dental change left out because of another part of the report was left out on its costs alone. */
function dentalLeftOutOnCosts(): boolean {
  const { from, to } = careYears();
  return careCenters().every((c) => {
    const [a, b] = [inYear(c, from)?.dental, inYear(c, to)?.dental];
    return !((a?.answer === 'none' && b?.answer === 'some' && a.tracesBeyondCosts) || (a?.answer === 'some' && b?.answer === 'none' && b.tracesBeyondCosts));
  });
}

/**
 * What the page's sentences take as given. If new files make one of these untrue, the build stops here, and the page
 * needs new words: most health centers had dental patients in every year, more oral exam patients at about as many
 * health centers, more changes from none to some than the other way, more centers and patients at schools, referral
 * only at about one in three, and an opioid question whose words changed in the years the page names.
 */
export function careHeadline(): { from: YearCare; to: YearCare; schools: YearCare } {
  const all = everyYear();
  const from = all[0]!;
  const to = all[all.length - 1]!;
  const schools = all.find((y) => y.year === schoolsFrom())!;
  const [dental, school] = [changesOf('dental'), changesOf('schools')];
  const third = to.prenatal.referralOnly / to.all;
  const words = (year: number): string => `${titleOf('opioidProviders', year)} ${titleOf('opioid', year)}`;
  const holds =
    to.dental.exams > from.dental.exams &&
    Math.abs(to.dental.centers - from.dental.centers) <= 0.01 * from.dental.centers &&
    dentalThroughout().dental > 0.75 * dentalThroughout().reporting &&
    dentalThroughout().reporting === dental.both &&
    dental.toSome.length > dental.toNone.length &&
    to.dental.centers - from.dental.centers < dental.toSome.length - dental.toNone.length &&
    dentalLeftOutOnCosts() &&
    school.toSome.length > school.toNone.length &&
    to.schools.centers > schools.schools.centers &&
    to.schools.patients > schools.schools.patients &&
    Math.abs(to.prenatal.own - from.prenatal.own) <= 0.01 * from.prenatal.own &&
    third > 0.3 && third < 0.36 &&
    all.every((y, i) => i === 0 || y.opioid.none < all[i - 1]!.opioid.none) &&
    to.opioid.patients > from.opioid.patients;
  if (!holds) throw new Error('The findings on /health-centers/care/ no longer hold. Read the new counts and rewrite its first screen');
  const asked =
    all.length === 5 && from.year === 2021 && schools.year === 2022 &&
    [2021, 2022].every((y) => titleOf('opioid', y).includes('with a DATA waiver')) &&
    !words(2023).includes('waiver') && titleOf('opioidProviders', 2023).includes('(i.e., buprenorphine)') &&
    [2024, 2025].every((y) => titleOf('opioidProviders', y).includes('(i.e., buprenorphine, methadone, naltrexone)')) &&
    !titleOf('opioidProviders', 2024).includes('eligible to treat') && titleOf('opioidProviders', 2025).includes('are eligible to treat');
  if (!asked) throw new Error('HRSA changed the words of a question on /health-centers/care/, or added a year. Read them and rewrite the page');
  return { from, to, schools };
}

// ---------------------------------------------------------------------------------------------
// Words for a cell

export const SMALL_WORDS = '1 to 15';
export const BLANK_WORDS = 'No entry';
const shown = (n: number): string => n.toLocaleString('en-US');
/** A patient count as the pages print it: the number, 0, "1 to 15" or "No entry". */
export const countWords = (c: CountCell): string => (c.answer === 'some' ? shown(c.n!) : c.answer === 'small' ? SMALL_WORDS : c.answer === 'none' ? '0' : BLANK_WORDS);
/** Dental care in one report: its oral exam patients, or what stands on the other lines when that count is not above zero. */
export function dentalWords(y: CareYear): string {
  const { answer, exams } = y.dental;
  if (answer === 'none' || answer === 'blank') return countWords(exams);
  if (answer === 'fluoride') return 'Fluoride only';
  return reported(exams.answer) ? countWords(exams) : 'Other dental';
}
/** What the lists print for one year of a health center. */
export const printed = (y: CareYear, kind: ChangeKind): string => (kind === 'dental' ? dentalWords(y) : countWords(y.schools));
/** How many of the health centers named as going to none show no 0 on the list before the latest year. */
export function onlyLatestZero(kind: ChangeKind): number {
  const { from, to, toNone } = changesOf(kind);
  return toNone.filter(({ center }) => !center.years.some((y) => y.year >= from && y.year < to && printed(y, kind) === '0')).length;
}

// ---------------------------------------------------------------------------------------------
// The downloads

const quote = (v: string | number): string => {
  const t = String(v);
  return /[",\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};
const csv = (rows: readonly (readonly (string | number)[])[]): string => `${rows.map((r) => r.map(quote).join(',')).join('\n')}\n`;
const plain = (c: CountCell): string => (c.answer === 'some' ? String(c.n) : c.answer === 'small' ? 'withheld (1 to 15)' : c.answer === 'none' ? '0' : NO_ENTRY);
const DENTAL_WORDS: Record<Answer, string> = { some: 'some', small: 'some, small count', none: 'none', fluoride: 'fluoride only', blank: 'no entry' };

function centersCsv(): string {
  return csv([
    ['health_center', 'name', 'city', 'state', 'year', 'dental_care', 'oral_exam_patients', 'school_site_patients', 'school_sites_listed', 'prenatal_by_referral_only', 'prenatal_patients_own_and_referred', 'opioid_medication_patients', 'report_url'],
    ...careCenters().flatMap((c) =>
      c.years.map((y) => [c.key, c.row.name, c.row.city, c.row.state, y.year, DENTAL_WORDS[y.dental.answer], plain(y.dental.exams), plain(y.schools), y.schools.sites, y.prenatal.referralOnly ? 'Yes' : 'No', plain(y.prenatal), plain(y.opioid), `${SITE_URL}${centerPath(c.key, y.year)}`]),
    ),
  ]);
}
const YEAR_COLUMNS = ['reports', 'dental_centers', 'dental_none', 'dental_fluoride_only', 'dental_no_entry', 'oral_exam_patients', 'school_centers', 'school_none', 'school_no_entry', 'school_patients', 'school_sites_listed', 'prenatal_own_provider_centers', 'prenatal_referral_only_centers', 'prenatal_patients_at_own_provider_centers', 'opioid_medication_centers', 'opioid_medication_none', 'opioid_medication_patients'];
const yearCells = (y: YearCare): number[] => [y.all, y.dental.centers, y.dental.none, y.dental.fluoride, y.dental.blank, y.dental.exams, y.schools.centers, y.schools.none, y.schools.blank, y.schools.patients, y.schools.sites, y.prenatal.own, y.prenatal.referralOnly, y.prenatal.ownPatients, y.opioid.centers, y.opioid.none, y.opioid.patients];
const yearsCsv = (): string => csv([['year', ...YEAR_COLUMNS], ...everyYear().map((y) => [y.year, ...yearCells(y)])]);
const statesCsv = (): string => csv([['state', 'name', 'year', ...YEAR_COLUMNS], ...careStates().flatMap((s) => s.years.map((y) => [s.code, s.name, y.year, ...yearCells(y)]))]);
function changesCsv(): string {
  const words = (kind: ChangeKind, y: CareYear): string => (kind === 'dental' ? (y.dental.answer === 'none' ? '0' : plain(y.dental.exams)) : plain(y.schools));
  const list = (kind: ChangeKind, care: string, column: string) => {
    const c = changesOf(kind);
    const row = (change: string, x: Change) => [care, change, x.center.key, x.center.row.name, x.center.row.city, x.center.row.state, c.from, words(kind, x.from), c.to, words(kind, x.to), column, x.zeros];
    return [...c.toSome.map((x) => row('none to some', x)), ...c.toNone.map((x) => row('some to none', x))];
  };
  return csv([
    ['care', 'change', 'health_center', 'name', 'city', 'state', 'first_year', 'patients_first_year', 'latest_year', 'patients_latest_year', 'patients_are', 'reports_with_none'],
    ...list('dental', 'dental care', 'patients with an oral exam'),
    ...list('schools', 'care at schools', 'patients at service sites in schools'),
  ]);
}

export interface CareFile {
  name: string;
  what: string;
  text: () => string;
}
/** The files offered, each made from the same counts the pages show. */
export const CARE_FILES: readonly CareFile[] = [
  { name: 'centers.csv', what: 'Every health center in every year: its dental care and oral exams, its patients and sites at schools, its answer on prenatal referrals, and its patients on opioid medication', text: centersCsv },
  { name: 'years.csv', what: 'How many health centers reported each kind of care in each year, and how many patients', text: yearsCsv },
  { name: 'states.csv', what: 'The same counts, by state and territory', text: statesCsv },
  { name: 'changes.csv', what: 'The health centers whose reports went between none and some in dental care or care at schools, where a second figure agrees, and their figures for both years', text: changesCsv },
];
const textCache = new Map<string, string>();
export function careFile(name: string): string {
  const file = CARE_FILES.find((f) => f.name === name);
  if (!file) throw new Error(`No file ${name}`);
  if (!textCache.has(name)) textCache.set(name, file.text());
  return textCache.get(name)!;
}
