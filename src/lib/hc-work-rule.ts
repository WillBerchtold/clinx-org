/**
 * Medicaid's work rule and the health centers: how many adult Medicaid patients each center reported,
 * and where the rule stands in its state.
 *
 * The counts come from the health center records (src/data/health-centers/records), HRSA's Uniform Data
 * System as each center reported it. An adult Medicaid patient is Table 4, line 8, column b (field
 * T4_L8_Cb): a patient aged 18 or older whose main medical insurance was Medicaid. HRSA's form files a
 * person who has both Medicare and Medicaid under Medicare, on line 9, so they are not in the count.
 * The marks of HRSA's file stay as published: a cell with no entry is not read as zero and is not added.
 *
 * Where the rule stands comes from one small file, src/data/health-centers/work-rule/status.json, which
 * says the day it was checked and who says so. Every sentence about a state is made here from that file
 * and the day the site is built, so a date that has passed reads as passed, and a check more than
 * CHECK_DAYS old says how old it is.
 *
 * Totals are ClinX's sums of the centers' figures. No center or state is ranked, graded or set against
 * another, and no change between years is calculated: the years stand side by side, for the same centers.
 */
import statusDoc from '../data/health-centers/work-rule/status.json';
import { BUILD_DAY, daysBetween } from './freshness';
import { MARKS, centerKeys, centerPath, formatDay, headerRows, linesOf, listWords, placeName, rawFile, recordsSource } from './hc-records';
import { count, percent } from './kit';
import { STATES } from './state-map';

export const WORK_RULE_PATH = '/health-centers/work-rule/';
export const WORK_RULE_DATA = '/data/health-centers/workrule/';
/** A check older than this many days says so on the pages. */
export const CHECK_DAYS = 7;

// ---------------------------------------------------------------------------------------------
// Where the rule stands

/**
 * no_pause: the rule applies broadly and the state does not use the federal pause. pause: it applies
 * broadly and the state uses the pause. delay: federal approval to start later. waiver: it reaches only
 * people covered through a federal waiver. not_required: no one in the state is covered by it. outside:
 * a territory or freely associated state, which the federal rule leaves out.
 */
export const GROUPS = ['no_pause', 'pause', 'delay', 'waiver', 'not_required', 'outside'] as const;
export type RuleGroup = (typeof GROUPS)[number];

export interface StateQuote {
  words: string;
  label: string;
  url: string;
  /** The day the page or release carries; null when it shows none. */
  day: string | null;
}
export interface StateStatus {
  state: string;
  group: RuleGroup;
  /** The day the rule starts in the state. */
  start?: string;
  /** With no pause: the day coverage can first be refused or ended over the rule, or the month ("2026-10") when the state gives no day. */
  enforced?: string;
  /** The last day of the pause or the delay. */
  pause_end?: string;
  /** With no pause: who is checked first, in a few words with their dates. */
  first?: string;
  said_by: 'state' | 'tracker' | 'rule';
  note?: string;
  quote?: StateQuote;
}
export interface RuleSource {
  id: string;
  label: string;
  who: string;
  day: string;
  /** True when the day is the day it was read, for a page that carries no date of its own. */
  read?: boolean;
  url: string;
  says: string;
  /** For a tracker: how many places it lists with the pause, the District of Columbia among them. */
  places?: number;
}
export interface RuleStatus {
  checked: string;
  start: string;
  pause_end: string;
  hours: number;
  income_usd: number;
  sources: RuleSource[];
  states: StateStatus[];
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_OR_MONTH = /^\d{4}-\d{2}(-\d{2})?$/;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "1 January 2027", or "October 2026" for a month with no day. */
const dayOrMonth = (d: string): string => (DAY.test(d) ? formatDay(d) : `${MONTHS[Number(d.slice(5)) - 1]} ${d.slice(0, 4)}`);
const fail = (why: string): never => {
  throw new Error(`work-rule/status.json: ${why}`);
};

let statusCache: RuleStatus | undefined;
/** The status file, checked: one entry for each place HRSA's latest file lists, each with what its group needs. */
export function ruleStatus(): RuleStatus {
  if (statusCache) return statusCache;
  const doc = statusDoc as unknown as RuleStatus;
  for (const d of [doc.checked, doc.start, doc.pause_end, ...doc.sources.map((s) => s.day)]) if (!DAY.test(d)) fail(`"${d}" is not a day`);
  for (const s of doc.sources) if (!/^https:\/\//.test(s.url)) fail(`the source ${s.id} has no address`);
  const seen = new Set<string>();
  for (const s of doc.states) {
    placeName(s.state);
    if (seen.has(s.state)) fail(`${s.state} is listed twice`);
    seen.add(s.state);
    if (!GROUPS.includes(s.group)) fail(`${s.state} is in no known group (${s.group})`);
    if (s.enforced && !DAY_OR_MONTH.test(s.enforced)) fail(`${s.state}: "${s.enforced}" is neither a day nor a month`);
    for (const d of [s.start, s.pause_end, s.quote?.day]) if (d && !DAY.test(d)) fail(`${s.state}: "${d}" is not a day`);
    if (s.group === 'no_pause' && (!s.start || !s.enforced)) fail(`${s.state} has no pause, so it needs its start and the day coverage can end`);
    if ((s.group === 'pause' || s.group === 'delay') && !s.pause_end) fail(`${s.state} needs the last day of its ${s.group}`);
    if (s.said_by === 'state' && !s.quote) fail(`${s.state} is said to speak for itself, so it needs its own words`);
    if (s.quote && !/^https:\/\//.test(s.quote.url)) fail(`${s.state}: its words need an address`);
  }
  const latest = recordsSource().latest_year;
  const listed = new Set(headerRows().filter((h) => h.year === latest).map((h) => h.state));
  for (const code of listed) if (!seen.has(code)) fail(`${code} has health centers in ${latest} and no entry`);
  for (const place of STATES) if (!seen.has(place.code)) fail(`${place.code} has no entry`);
  statusCache = doc;
  return doc;
}
export function statusOf(code: string): StateStatus {
  return ruleStatus().states.find((s) => s.state === code) ?? fail(`${code} has no entry`);
}
export function sourceOf(id: string): RuleSource {
  return ruleStatus().sources.find((s) => s.id === id) ?? fail(`no source "${id}"`);
}
/** A source in the form the kit's parts take: its name with whose it is, its address and its day. */
export function kitSource(id: string): { href: string; label: string; date: string } {
  const s = sourceOf(id);
  return { href: s.url, label: `${s.who}: ${s.label}`, date: s.read ? `read on ${formatDay(s.day)}` : formatDay(s.day) };
}

/** The states where the rule applies broadly: to every adult covered by the 2010 expansion of Medicaid. */
export const isBroad = (group: RuleGroup): boolean => group === 'no_pause' || group === 'pause' || group === 'delay';

/** How many days ago the status was checked, when that is more than CHECK_DAYS; otherwise null. */
export function checkAge(today: string = BUILD_DAY): number | null {
  const age = daysBetween(ruleStatus().checked, today);
  return age > CHECK_DAYS ? age : null;
}
/** The sentence a page shows when the check is old. Empty while it is fresh. */
export function ageSentence(today: string = BUILD_DAY): string {
  const age = checkAge(today);
  return age === null ? '' : `ClinX last checked where each state stands ${age} days ago, on ${formatDay(ruleStatus().checked)}. A state may have changed course since. Ask your state Medicaid agency before you act on a date here.`;
}

/** A state's standing in a few words that stay true whatever the day: "Pause to 30 June 2027". */
export function standing(s: StateStatus): string {
  switch (s.group) {
    case 'no_pause':
      return 'No pause';
    case 'pause':
      return `Pause to ${formatDay(s.pause_end!)}`;
    case 'delay':
      return `Start put off to after ${formatDay(s.pause_end!)}`;
    case 'waiver':
      return 'Waiver members only';
    case 'not_required':
      return 'Rule does not apply';
    case 'outside':
      return 'Outside the federal rule';
  }
}
/** From when a person can be refused or lose Medicaid over the rule. */
export function bites(s: StateStatus): string {
  if (s.group === 'no_pause') return dayOrMonth(s.enforced!);
  if (s.pause_end) return `After ${formatDay(s.pause_end)}`;
  return s.group === 'waiver' ? 'Met by income on file' : 'Does not apply';
}

/** "the District of Columbia" in a sentence; a state by its name. */
const inWords = (code: string): string => (/^(District|Federated|Marshall|Northern|U\.S\.)/.test(placeName(code)) ? `the ${placeName(code)}` : placeName(code));

/** One or two sentences on where a state stands, in the tense of the day the site is built. */
export function stateSentence(s: StateStatus, today: string = BUILD_DAY): string {
  const place = inWords(s.state);
  const Place = place.charAt(0).toUpperCase() + place.slice(1);
  const rule = ruleStatus();
  const over = (day: string): boolean => today > day;
  switch (s.group) {
    case 'no_pause': {
      const on = dayOrMonth(s.enforced!);
      return today >= s.enforced!
        ? `${Place} is enforcing Medicaid’s work rule. Since ${on}, an adult it covers who does not show they meet it can be turned down, or lose Medicaid when their coverage is next reviewed.`
        : `${Place} is not using the federal pause on Medicaid’s work rule. From ${on}, an adult it covers who does not show they meet it can be turned down, or lose Medicaid when their coverage is next reviewed.`;
    }
    case 'pause': {
      const end = formatDay(s.pause_end!);
      return over(s.pause_end!)
        ? `${Place} used the federal pause on Medicaid’s work rule, which ran through ${end}. Since then, an adult the rule covers who does not show they meet it can be turned down, or lose Medicaid when their coverage is next reviewed.`
        : `${Place} is using the federal pause on Medicaid’s work rule. The rule ${today >= rule.start ? 'started' : 'starts'} on ${formatDay(rule.start)}, but through ${end} the state is holding off on turning anyone down or ending anyone’s Medicaid over it.`;
    }
    case 'delay': {
      const end = formatDay(s.pause_end!);
      return over(s.pause_end!)
        ? `${Place} had federal approval to put off Medicaid’s work rule through ${end}. That day has passed.`
        : `${Place} has federal approval to put off Medicaid’s work rule through ${end}. No one there has to meet it before then.`;
    }
    case 'waiver':
      return s.pause_end
        ? `In ${place}, Medicaid’s work rule reaches only adults covered through a federal waiver. ${over(s.pause_end) ? `The state’s pause on ending their coverage ran through ${formatDay(s.pause_end)}.` : `The state is holding off on ending their coverage over the rule through ${formatDay(s.pause_end)}.`}`
        : `In ${place}, Medicaid’s work rule reaches only a small number of people covered through a federal waiver, and the state says the income it has on file already shows they meet it.`;
    case 'not_required':
      return `Medicaid’s work rule does not apply in ${place}. It reaches states that cover adults through the 2010 expansion of Medicaid, or through certain federal waivers, and ${place} does neither.`;
    case 'outside':
      return `Medicaid’s work rule does not apply in ${place}. The federal rule covers the 50 states and the District of Columbia only.`;
  }
}
/** Who says so, in a sentence. */
export function saidBy(s: StateStatus): string {
  const tracker = `KFF’s tracker, updated ${formatDay(sourceOf('tracker').day)}`;
  if (s.said_by === 'rule') return 'The federal rule';
  if (s.said_by === 'state') return 'The state’s own page';
  return s.group === 'no_pause' ? `The dates are the state’s own. That it does not use the pause is from ${tracker}` : tracker.charAt(0).toUpperCase() + tracker.slice(1);
}

// ---------------------------------------------------------------------------------------------
// The counts

/** The lines the pages count, with HRSA's own titles: the build stops if a year's dictionary words one differently. */
export const MEDICAID_FIELD = 'T4_L8_Cb';
export const PATIENTS_FIELD = 'T3b_L8_Cd';
export const ADULT_LINES = [
  { field: MEDICAID_FIELD, label: 'Medicaid', title: 'Total Medicaid (Line 8a + 8b)' },
  { field: 'T4_L7_Cb', label: 'No insurance', title: 'None/Uninsured' },
  { field: 'T4_L11_Cb', label: 'Private insurance', title: 'Private Insurance' },
] as const;
/** The years set side by side, for the health centers that reported in every one of them. */
export const SPAN = 3;

interface CenterFile {
  key: string;
  years: Record<string, { tables: Record<string, { status: string }>; values: Record<string, string | null> }>;
}
/** What a cell holds: a whole number, or the words for its mark. */
interface Figure {
  /** The number, or null when the cell carries a mark or is withheld. */
  n: number | null;
  /** As the page shows it. */
  text: string;
  /** As HRSA's file has it. */
  raw: string;
}
export interface CenterRow {
  key: string;
  name: string;
  city: string;
  state: string;
  path: string;
  medicaid: Figure;
  patients: number;
  /** Adult Medicaid patients as a share of all patients, or null when there is no count. */
  share: number | null;
}

let docsCache: Map<string, CenterFile> | undefined;
function docs(): Map<string, CenterFile> {
  docsCache ??= new Map(
    centerKeys().map((key) => {
      const doc = JSON.parse(rawFile(`centers/${key}.json`)) as CenterFile;
      if (doc.key !== key) throw new Error(`centers/${key}.json holds ${doc.key}`);
      return [key, doc];
    }),
  );
  return docsCache;
}
function checkTitles(year: number): void {
  const lines = linesOf(year);
  const total = lines.find((l) => l.uiid === PATIENTS_FIELD);
  if (!total || total.table !== 'Table 3B' || !/^Total Patients\b/.test(total.lineTitle) || !/^Total \(d\)/.test(total.columnTitle)) throw new Error(`${PATIENTS_FIELD} is not Table 3B's total patients in ${year}`);
  for (const l of ADULT_LINES) {
    const row = lines.find((x) => x.uiid === l.field);
    if (!row || row.table !== 'Table 4' || row.lineTitle !== l.title || row.columnTitle !== '18 and older (b)') throw new Error(`${l.field} is not "${l.title}", 18 and older, in ${year}`);
  }
}
function figure(key: string, year: number, field: string): Figure {
  const report = docs().get(key)?.years[String(year)];
  const table = field.startsWith('T3b') ? 'Table3B' : 'Table4';
  if (!report || report.tables[table]?.status !== 'row_present') throw new Error(`${key} has no ${table} in ${year}`);
  const raw = report.values[field];
  if (raw === null) return { n: null, text: 'Withheld by ClinX', raw: '' };
  const mark = MARKS.find((m) => m.mark === raw);
  if (mark) return { n: null, text: mark.cell, raw: raw! };
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) throw new Error(`${key}, ${year}, ${field}: not a count: ${String(raw)}`);
  return { n: Number(raw), text: count(Number(raw)), raw };
}

export const latestYear = (): number => recordsSource().latest_year;

let rowsCache: CenterRow[] | undefined;
/** Every health center in HRSA's latest file, A to Z by name within its state. */
export function centerRows(): CenterRow[] {
  if (rowsCache) return rowsCache;
  const year = latestYear();
  checkTitles(year);
  rowsCache = headerRows()
    .filter((h) => h.year === year)
    .map((h): CenterRow => {
      const medicaid = figure(h.key, year, MEDICAID_FIELD);
      const patients = figure(h.key, year, PATIENTS_FIELD).n;
      if (patients === null || patients <= 0) throw new Error(`${h.key} has no total patients in ${year}`);
      if (medicaid.n !== null && medicaid.n > patients) throw new Error(`${h.key}: more adult Medicaid patients than patients`);
      return { key: h.key, name: h.name, city: h.city, state: h.state, path: centerPath(h.key, year), medicaid, patients, share: medicaid.n === null ? null : medicaid.n / patients };
    })
    .sort((a, b) => a.state.localeCompare(b.state, 'en') || a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true }) || a.key.localeCompare(b.key, 'en'));
  return rowsCache;
}

export interface Total {
  centers: number;
  /** The centers whose cell holds a number. */
  counted: number;
  medicaid: number;
  /** All patients of the centers whose cell holds a number: what the share is a share of. */
  patients: number;
  /** The share, or null when no center has a number. */
  share: number | null;
}
export function totalOf(rows: readonly CenterRow[]): Total {
  const has = rows.filter((r) => r.medicaid.n !== null);
  const medicaid = has.reduce((sum, r) => sum + r.medicaid.n!, 0);
  const patients = has.reduce((sum, r) => sum + r.patients, 0);
  return { centers: rows.length, counted: has.length, medicaid, patients, share: patients > 0 ? medicaid / patients : null };
}
export interface PlaceRow extends Total {
  code: string;
  name: string;
  status: StateStatus;
  path: string;
}
export const statePagePath = (code: string): string => `${WORK_RULE_PATH}${code.toLowerCase()}/`;

let placesCache: PlaceRow[] | undefined;
/** Every state and territory with a health center in the latest file, A to Z by name. */
export function placeRows(): PlaceRow[] {
  if (placesCache) return placesCache;
  const by = new Map<string, CenterRow[]>();
  for (const r of centerRows()) by.set(r.state, [...(by.get(r.state) ?? []), r]);
  placesCache = [...by]
    .map(([code, rows]) => ({ code, name: placeName(code), status: statusOf(code), path: statePagePath(code), ...totalOf(rows) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true }));
  return placesCache;
}
/** The total over the places a test picks. */
export function totalWhere(pick: (group: RuleGroup, code: string) => boolean): Total & { places: PlaceRow[] } {
  const places = placeRows().filter((p) => pick(p.status.group, p.code));
  const codes = new Set(places.map((p) => p.code));
  return { ...totalOf(centerRows().filter((r) => codes.has(r.state))), places };
}
/** "40 states and the District of Columbia", in figures. */
export function placesCount(places: readonly { code: string }[]): string {
  const dc = places.some((p) => p.code === 'DC');
  const n = places.length - (dc ? 1 : 0);
  return `${n} ${n === 1 ? 'state' : 'states'}${dc ? ' and the District of Columbia' : ''}`;
}
export const shareText = (share: number | null): string => (share === null ? 'None' : percent(share));

export interface InsuranceRow {
  label: string;
  field: string;
  /** The health centers with a number on this line in every year shown. */
  centers: number;
  /** One sum for each year of insuranceYears(). */
  sums: number[];
}
/** The last SPAN years of the records, earliest first. */
export function insuranceYears(): number[] {
  return recordsSource().years.slice(-SPAN);
}
let insuranceCache: InsuranceRow[] | undefined;
/** Adult patients by main insurance, each line added over the health centers that have a number on it in every year shown. */
export function adultsByInsurance(): InsuranceRow[] {
  if (insuranceCache) return insuranceCache;
  const years = insuranceYears();
  years.forEach(checkTitles);
  const listed = years.map((y) => new Set(headerRows().filter((h) => h.year === y).map((h) => h.key)));
  const same = centerKeys().filter((key) => listed.every((set) => set.has(key)));
  insuranceCache = ADULT_LINES.map((line) => {
    const rows = same.map((key) => years.map((y) => figure(key, y, line.field).n)).filter((r): r is number[] => r.every((n) => n !== null));
    return { label: line.label, field: line.field, centers: rows.length, sums: years.map((_, i) => rows.reduce((sum, r) => sum + r[i]!, 0)) };
  });
  return insuranceCache;
}

/** The states with no pause, in one sentence that keeps to the day the site is built. */
export function noPauseSentence(today: string = BUILD_DAY): string {
  const places = placeRows().filter((p) => p.status.group === 'no_pause');
  const going = places.filter((p) => today >= p.status.enforced!);
  const ahead = places.filter((p) => today < p.status.enforced!);
  if (ahead.length === 0) return 'All of them are enforcing it.';
  const days = [...new Set(ahead.map((p) => dayOrMonth(p.status.enforced!)))];
  const next = days.length === 1 ? `on ${days[0]}` : `between ${days[0]} and ${days[days.length - 1]}`;
  return going.length === 0 ? `They start ${next}.` : `${namesOf(going)} ${going.length === 1 ? 'has' : 'have'} started; the other ${ahead.length} ${ahead.length === 1 ? 'starts' : 'start'} ${next}.`;
}
/** The places KFF's tracker lists with the pause where the state's own page did not say so. */
export function pauseByTracker(): PlaceRow[] {
  return placeRows().filter((p) => p.status.group === 'pause' && p.status.said_by === 'tracker');
}

// ---------------------------------------------------------------------------------------------
// The files

const cell = (v: string | number | null | undefined): string => {
  const t = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};
const csv = (head: readonly string[], rows: readonly (readonly (string | number | null | undefined)[])[]): string => `${[head, ...rows].map((r) => r.map(cell).join(',')).join('\n')}\n`;
const share3 = (share: number | null): string => (share === null ? '' : (share * 100).toFixed(1));

/** The downloads, by file name. */
export function workRuleFile(name: string): string {
  const year = latestYear();
  switch (name) {
    case 'by-center.csv':
      return csv(
        ['health_center', 'name_as_published', 'city', 'state', 'year', 'adult_medicaid_patients', 'total_patients', 'share_percent'],
        centerRows().map((r) => [r.key, r.name, r.city, r.state, year, r.medicaid.raw, r.patients, share3(r.share)]),
      );
    case 'by-state.csv': {
      const rule = ruleStatus();
      return csv(
        ['state', 'name', 'standing', 'rule_starts', 'can_cost_coverage_from', 'said_by', 'state_page', 'state_page_day', 'checked', 'year', 'health_centers', 'health_centers_with_a_count', 'adult_medicaid_patients', 'their_total_patients', 'share_percent'],
        placeRows().map((p) => [p.code, p.name, standing(p.status), p.status.start, bites(p.status), { state: 'state', tracker: 'KFF', rule: 'federal rule' }[p.status.said_by], p.status.quote?.url, p.status.quote?.day, rule.checked, year, p.centers, p.counted, p.counted > 0 ? p.medicaid : '', p.counted > 0 ? p.patients : '', share3(p.share)]),
      );
    }
    case 'by-insurance.csv': {
      const years = insuranceYears();
      return csv(
        ['line', 'field', 'health_centers_in_every_year', ...years.map((y) => `adult_patients_${y}`)],
        adultsByInsurance().map((r) => [r.label, r.field, r.centers, ...r.sums]),
      );
    }
    default:
      throw new Error(`No work rule file is named ${name}`);
  }
}
export const WORK_RULE_DOWNLOADS: readonly { name: string; what: string }[] = [
  { name: 'by-center.csv', what: 'One row for each health center: its adult Medicaid patients as published, all its patients, and the share' },
  { name: 'by-state.csv', what: 'One row for each state and territory: where the rule stands, who says so, and the totals of its health centers' },
  { name: 'by-insurance.csv', what: 'Adult patients by main insurance, year by year, for the same health centers' },
];
/** The day a file's contents are from: the day HRSA refreshed its workbook, or the day the status was checked where the file carries it. */
export function fileDay(name: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(recordsSource().workbooks[String(latestYear())]!.report_last_refreshed);
  if (!m) throw new Error('No refresh day for the latest workbook');
  return name === 'by-state.csv' ? ruleStatus().checked : `${m[3]}-${m[1]}-${m[2]}`;
}

/** Names of places in a sentence: "Iowa, Montana and Nebraska". */
export const namesOf = (places: readonly { code: string }[]): string => listWords(places.map((p) => inWords(p.code)));
export { inWords as placeWords };
