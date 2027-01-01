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
 * and from nothing else: none of them asks what day it is. Each names the day it was checked, or a date,
 * so a page built once stays true on any later day, and every page says a state may have changed course.
 *
 * Totals are ClinX's sums of the centers' figures. No center or state is ranked, graded or set against
 * another, and no change between years is calculated: the years stand side by side, for the same centers.
 */
import statusDoc from '../data/health-centers/work-rule/status.json';
import { MARKS, centerKeys, centerPath, formatDay, headerRows, linesOf, listWords, placeName, rawFile, recordsSource } from './hc-records';
import { count, percent } from './kit';
import { STATES } from './state-map';

export const WORK_RULE_PATH = '/health-centers/work-rule/';
export const WORK_RULE_DATA = '/data/health-centers/workrule/';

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
/** The months a state looks at, from its own page. */
export interface MonthsChecked {
  /** For someone who applies: how many months, right before the month of applying. */
  before: number;
  /** For a member, finishing the sentence "For a member, the state looks for ...". */
  members: string;
  label: string;
  url: string;
  day: string | null;
  /** The state's own words, copied from its page. */
  words: string[];
}
export interface StateStatus {
  state: string;
  group: RuleGroup;
  /** The day this state’s standing was last checked. */
  checked: string;
  /** The first day a delayed start can fall on, where the state says it starts no sooner than that. */
  no_sooner?: string;
  /** The day the rule starts in the state. */
  start?: string;
  /** With no pause: the day coverage can first be refused or ended over the rule, or the month ("2026-10") when the state gives no day. */
  enforced?: string;
  /** The last day of the pause or the delay. */
  pause_end?: string;
  /** True when the state's own page says its pause still needs federal approval. */
  pending?: boolean;
  /** When the state's own page says it has asked to start the rule later: from which day, if it names one. */
  asked?: { start?: string };
  /** When KFF's tracker says CMS approved a later start that ends before the pause does: its last day. */
  approved_through?: string;
  /** Who is checked first, in a few words with their dates: people who apply, and members. */
  first?: string;
  months?: MonthsChecked;
  said_by: 'state' | 'tracker' | 'rule';
  note?: string;
  /** Words of the note that open its source. */
  note_link?: { words: string; url: string };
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
/** A list of places another body published: whose it is (a source's id), the day it speaks for, and the places. */
export interface PlaceList {
  about: string;
  source: string;
  day: string;
  states: string[];
}
export interface RuleStatus {
  checked: string;
  start: string;
  pause_end: string;
  hours: number;
  income_usd: number;
  sources: RuleSource[];
  /** The places that had asked CMS for a later start, by MACPAC's map. */
  later_start: PlaceList;
  /** The states that reported not taking a signed statement for medical frailty, by MACPAC. */
  no_signed_statement: PlaceList;
  states: StateStatus[];
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_OR_MONTH = /^\d{4}-\d{2}(-\d{2})?$/;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "1 January 2027", or "October 2026" for a month with no day. */
const dayOrMonth = (d: string): string => (DAY.test(d) ? formatDay(d) : monthYear(d));
/** "June 2027" for any day in it. */
const monthYear = (d: string): string => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
/** The first day of the month some months before or after a day's own month. */
const monthFrom = (d: string, by: number): string => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1 + by, 1)).toISOString().slice(0, 10);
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
    if (!DAY.test(s.checked ?? '') || s.checked > doc.checked) fail(`${s.state} needs the day it was checked, no later than the file’s own`);
    if (s.no_sooner && (s.group !== 'delay' || monthFrom(s.pause_end!, 1) !== s.no_sooner)) fail(`${s.state}: a start no sooner than a day is a delay through the day before`);
    for (const d of [s.start, s.pause_end, s.no_sooner, s.quote?.day]) if (d && !DAY.test(d)) fail(`${s.state}: "${d}" is not a day`);
    if (s.group === 'no_pause' && (!s.start || !s.enforced)) fail(`${s.state} has no pause, so it needs its start and the day coverage can end`);
    if ((s.group === 'pause' || s.group === 'delay') && !s.pause_end) fail(`${s.state} needs the last day of its ${s.group}`);
    if (s.group === 'no_pause' && (!s.first || !s.months)) fail(`${s.state} has no pause, so it needs who comes first and the months it looks at`);
    if (s.months && (s.months.before < 1 || s.months.before > 3 || !/^https:\/\//.test(s.months.url))) fail(`${s.state}: the federal rule lets a state look at one to three months, each from a page with an address`);
    if (s.asked?.start && !DAY.test(s.asked.start)) fail(`${s.state}: "${s.asked.start}" is not a day`);
    if (s.said_by === 'state' && !s.quote) fail(`${s.state} is said to speak for itself, so it needs its own words`);
    if (s.quote && !/^https:\/\//.test(s.quote.url)) fail(`${s.state}: its words need an address`);
  }
  const latest = recordsSource().latest_year;
  const listed = new Set(headerRows().filter((h) => h.year === latest).map((h) => h.state));
  for (const code of listed) if (!seen.has(code)) fail(`${code} has health centers in ${latest} and no entry`);
  for (const place of STATES) if (!seen.has(place.code)) fail(`${place.code} has no entry`);
  for (const list of [doc.later_start, doc.no_signed_statement]) {
    if (!DAY.test(list.day) || !doc.sources.some((s) => s.id === list.source)) fail(`a list of places needs its day and its source (${list.about})`);
    for (const code of list.states) if (!seen.has(code)) fail(`${code} is on a list and has no entry`);
  }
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
  return { href: s.url, label: `${s.who}: ${s.label}`, date: s.read ? `read ${formatDay(s.day)}` : formatDay(s.day) };
}

/** The states where the rule applies broadly: to every adult covered by the 2010 expansion of Medicaid. */
export const isBroad = (group: RuleGroup): boolean => group === 'no_pause' || group === 'pause' || group === 'delay';

/** The day a state was checked, or the latest check of them all, as the pages print it. */
export const checkedDay = (s?: StateStatus): string => formatDay(s?.checked ?? ruleStatus().checked);
/** The states whose own pages could not be opened at the latest check, so that an earlier day stands. */
export const checkedEarlier = (): StateStatus[] => ruleStatus().states.filter((s) => s.checked < ruleStatus().checked);
/** The line every page carries: when the check was made, and that a state may have moved since. */
export function checkSentence(s?: StateStatus): string {
  if (s) return `ClinX last checked this on ${checkedDay(s)}. A state may have changed course since. Ask the state Medicaid agency before acting on a date here.`;
  const early = checkedEarlier(), days = [...new Set(early.map((x) => x.checked))].sort();
  return `ClinX last checked where each state stands on ${checkedDay()}${days.length === 0 ? '' : `, or for ${days.map((d) => `${listWords(early.filter((x) => x.checked === d).map((x) => inWords(x.state)))} on ${formatDay(d)}`).join(', and for ')}`}. A state may have changed course since. Ask the state Medicaid agency before acting on a date here.`;
}
/** Whether a standing rests on KFF's tracker alone. */
export const fromTracker = (s: StateStatus): boolean => s.said_by === 'tracker';

/** A state's standing in a few words that stay true whatever the day: "Pause to 30 June 2027". */
export function standing(s: StateStatus): string {
  switch (s.group) {
    case 'no_pause':
      return 'No pause';
    case 'pause':
      return `Pause to ${formatDay(s.pause_end!)}${s.pending ? ', if the federal agency approves' : ''}`;
    case 'delay':
      return s.no_sooner ? `Start no sooner than ${formatDay(s.no_sooner)}` : `Start put off to after ${formatDay(s.pause_end!)}`;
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
  if (s.no_sooner) return `${formatDay(s.no_sooner)} at the earliest`;
  if (s.pause_end) return `After ${formatDay(s.pause_end)}`;
  return s.group === 'waiver' ? 'Met by income on file' : 'Does not apply';
}

/** "the District of Columbia" in a sentence; a state by its name. */
const inWords = (code: string): string => (/^(District|Federated|Marshall|Northern|U\.S\.)/.test(placeName(code)) ? `the ${placeName(code)}` : placeName(code));

/** What the pause does while it lasts: true before its first day, in it and after it. */
const WHILE_PAUSED = 'While the pause lasts, no one there is turned down or loses Medicaid over the rule. The state still checks each person, and can still end coverage for another reason, such as income or a renewal form not sent back.';

/** Where a state stands and what that means for a person, in two to four sentences that name their day. */
export function stateSentence(s: StateStatus): string {
  const place = inWords(s.state);
  const on = `On ${checkedDay(s)}`;
  const end = s.pause_end ? formatDay(s.pause_end) : '';
  switch (s.group) {
    case 'no_pause':
      return `As of ${checkedDay(s)}, adults in ${place} covered by Medicaid’s work rule can be turned down, or lose Medicaid,${s.enforced === s.checked ? '' : ` from ${dayOrMonth(s.enforced!)}`} if they do not show they meet it. The state was not using the federal pause.`;
    case 'pause': {
      const uses = s.pending
        ? `${on} ${place} planned to use the federal pause on Medicaid’s work rule, subject to federal approval. It was due to end on ${end}.`
        : s.start! > ruleStatus().start
          ? `${on} ${place} was due to start Medicaid’s work rule on ${formatDay(s.start!)} and to use the federal pause until it ends on ${end}.`
          : `${on} ${place} was using the federal pause on Medicaid’s work rule, which was due to end on ${end}.`;
      return [uses, WHILE_PAUSED, askedSentence(s)].filter((x) => x !== '').join(' ');
    }
    case 'delay':
      if (s.no_sooner) return `${on} ${place} had federal approval for more time before Medicaid’s work rule starts there, and gave a start date no sooner than ${formatDay(s.no_sooner)}. Before it starts, no one there is turned down or loses Medicaid over the rule. Someone who applies after it starts can be asked about the month before.`;
      return `${on} ${place} had federal approval to put off Medicaid’s work rule through ${end}. Under it, no one there is turned down or loses Medicaid over the rule through that day. Someone who applies after that day can be asked about the month before.`;
    case 'waiver':
      return s.pause_end
        ? `In ${place}, Medicaid’s work rule reaches only adults covered through a federal waiver. ${on} the state was using the federal pause, which was due to end on ${end}. ${WHILE_PAUSED}`
        : `In ${place}, Medicaid’s work rule reaches only a small number of people covered through a federal waiver. ${on} the state’s own page said the income it has on file already shows they meet it.`;
    case 'not_required':
      return `${on} Medicaid’s work rule did not apply in ${place}. It reaches states that cover adults through the 2010 expansion of Medicaid, or through certain federal waivers, and ${place} did neither.`;
    case 'outside':
      return `Medicaid’s work rule does not apply in ${place}. The federal rule covers the 50 states and the District of Columbia only.`;
  }
}
/** What the state's own page says of its request to start later. Empty when it says nothing of one. */
function askedSentence(s: StateStatus): string {
  if (!s.asked) return '';
  return s.asked.start
    ? `The state had also asked to start the rule on ${formatDay(s.asked.start)} instead of ${formatDay(ruleStatus().start).replace(/ \d{4}$/, '')}. On ${checkedDay(s)} ClinX had found no approval.`
    : 'The state had also asked to start the rule later. Its own page said the request had not yet been approved.';
}
/** What MACPAC's map says of a request to start later, for a place whose own request or approval is not already told. */
export function laterStartSentence(s: StateStatus): string {
  const list = ruleStatus().later_start;
  if (s.asked || s.group === 'delay' || !list.states.includes(s.state)) return '';
  if (s.approved_through) return `KFF’s tracker says CMS approved a later start for ${inWords(s.state)}, through ${formatDay(s.approved_through)}. The state is to use the pause after that.`;
  return `MACPAC lists ${inWords(s.state)} among the states that asked CMS for a later start. No approval was public on ${formatDay(list.day)}.`;
}
/** Whether the state is one MACPAC names as taking no signed statement for medical frailty. */
export function signedStatementSentence(s: StateStatus): string {
  const list = ruleStatus().no_signed_statement;
  if (!list.states.includes(s.state)) return '';
  return `In ${monthYear(list.day)} MACPAC named ${inWords(s.state)} as one of ${WORDS[list.states.length] ?? list.states.length} states that reported they do not take a person’s own signed statement as proof of medical frailty.`;
}
const WORDS: Record<number, string> = { 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine' };

/** What follows the last day of the pause: the months before it still count. */
export function lookBackSentence(): string {
  const end = ruleStatus().pause_end;
  return `The pause covers applications sent and renewals begun through its last day. After that, the state looks back: someone who applies in ${monthYear(monthFrom(end, 1))} has to show at least ${monthYear(end)}.`;
}
/** What stands under a state's date: who comes first, what is judged without the rule, and what is looked back on. */
export function dateSentence(s: StateStatus): string {
  const cost = 'is when the rule can start to cost someone there their Medicaid';
  const first = s.first ? ` Who comes first: ${s.first}.` : '';
  switch (s.group) {
    case 'no_pause':
      return `${cost}, by the state’s own page.${first}${s.enforced === ruleStatus().start ? ' An application the state receives before that day is judged without the rule, even if it is decided later.' : ''}`;
    case 'delay':
      return `${cost}, under the approval the state had on ${checkedDay(s)}.`;
    default:
      if (!s.pause_end) return s.group === 'waiver' ? 'is how members of the waiver program meet the rule, by the state’s account.' : 'is where the rule stands there.';
      return `${cost}, if the pause runs to its last day.${first} ${lookBackSentence()}`;
  }
}
/** The months before the first January under the rule, for a state that looks at so many: "October, November and December 2026". */
export function januaryMonths(before: number): string {
  const start = ruleStatus().start;
  const months = Array.from({ length: before }, (_, i) => monthFrom(start, i - before));
  return `${listWords(months.map((d) => MONTHS[Number(d.slice(5, 7)) - 1]!))} ${months[months.length - 1]!.slice(0, 4)}`;
}
/** The months a state looks at, as a figure and what it means. Null where ClinX did not look them up. */
export function monthsFinding(s: StateStatus): { figure: string; say: string } | null {
  if (!s.months) return null;
  const { before, members } = s.months;
  return {
    figure: before === 1 ? 'The month before' : `The ${before === 2 ? 'two' : 'three'} months before`,
    say: `${before === 1 ? 'is' : 'are'} what the state checks when someone applies: for an application in ${monthYear(ruleStatus().start)}, that is ${januaryMonths(before)}. For a member, it looks for ${members}.`,
  };
}
/** The page of the state's own to open: the one with its months, else the one its words are from. */
export const ownPage = (s: StateStatus): { label: string; url: string; day: string | null } | null => s.months ?? s.quote ?? null;

/** Who says so, in a sentence. */
export function saidBy(s: StateStatus): string {
  const tracker = `KFF’s tracker, updated ${formatDay(sourceOf('tracker').day)}`;
  if (s.said_by === 'rule') return 'The federal rule';
  if (s.said_by === 'state') return 'The state’s own page';
  return s.group === 'no_pause' ? `The dates are the state’s own. That it was not using the pause is from ${tracker}` : tracker.charAt(0).toUpperCase() + tracker.slice(1);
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

/** The months the states were checked in: “December 2026 and January 2027”. */
export const checkedMonths = (): string => listWords([...new Set([ruleStatus().checked, ...ruleStatus().states.map((s) => s.checked)].map((d) => d.slice(0, 7)))].sort().map((m) => formatDay(`${m}-01`).replace(/^\d+ /, '')));

/** The states with no pause, in one sentence: those that had started when it was checked, and the first day in the others. */
export function noPauseSentence(): string {
  const { checked } = ruleStatus();
  const places = placeRows().filter((p) => p.status.group === 'no_pause');
  const first = ruleStatus().start;
  const early = places.filter((p) => p.status.enforced! < first);
  const going = places.filter((p) => p.status.enforced! <= checked);
  const ahead = places.filter((p) => p.status.enforced! > checked);
  // Once the rule's own first day has come, the states that started on it are told from those that started before it.
  if (ahead.length === 0 && early.length > 0 && early.length < places.length) return `${namesOf(early)} started in ${listWords([...new Set(early.map((p) => p.status.enforced!.slice(0, 4)))].sort())}; the other ${places.length - early.length} started on ${formatDay(first)}.`;
  const years = listWords([...new Set(going.map((p) => p.status.enforced!.slice(0, 4)))].sort());
  const days = listWords([...new Set(ahead.map((p) => dayOrMonth(p.status.enforced!)))]);
  const started = going.length > 0 ? `${namesOf(going)} started in ${years}` : '';
  const next = ahead.length > 0 ? `the first day in ${going.length > 0 ? `the other ${ahead.length}` : `all ${ahead.length}`} is ${days}` : '';
  const said = [started, next].filter((x) => x !== '').join('; ');
  return `${said.charAt(0).toUpperCase()}${said.slice(1)}.`;
}
/** Which months an application in the rule's first January is checked on, state by state, for the states whose months ClinX read. */
export function januarySentence(): string {
  const by = new Map<number, PlaceRow[]>();
  for (const p of placeRows()) if (p.status.months) by.set(p.status.months.before, [...(by.get(p.status.months.before) ?? []), p]);
  return `Someone who applies in ${monthYear(ruleStatus().start)} is checked on ${[...by].sort((a, b) => a[0] - b[0]).map(([n, places]) => `${januaryMonths(n)} in ${namesOf(places)}`).join('; and on ')}.`;
}
/** Who had asked for a later start, by MACPAC's count and by the states' own pages. */
export function laterStartSummary(): string {
  const list = ruleStatus().later_start;
  const more = placeRows().filter((p) => p.status.asked && !list.states.includes(p.code));
  const approved = placeRows().filter((p) => p.status.group === 'delay' || p.status.approved_through).map((p) => (p.status.no_sooner ? `${p.name}, to no sooner than ${formatDay(p.status.no_sooner)}` : `${p.name}, through ${formatDay(p.status.approved_through ?? p.status.pause_end!)}`));
  return `By MACPAC’s count, ${list.states.length} places, with the District of Columbia among them, had asked CMS for a later start by ${formatDay(list.day)}.${more.length > 0 ? ` ${namesOf(more)} is not on that list, but ${more.length === 1 ? 'its' : 'their'} own page says it had asked.` : ''} Approval is public for ${approved.length > 2 ? `${approved.slice(0, -1).join('; for ')}; and for ${approved.at(-1)}` : approved.join(', and for ')}.`;
}
/** The places KFF's tracker lists with the pause where the state's own page did not say so. */
export function pauseByTracker(): PlaceRow[] {
  return placeRows().filter((p) => p.status.group === 'pause' && p.status.said_by === 'tracker');
}
/** The days of the check in a few words, for a page that shows every state at once: "1 January 2027, or 21 December 2026 for 8 states". */
export function checkedDays(): string {
  const early = checkedEarlier(), days = [...new Set(early.map((s) => s.checked))].sort();
  return [checkedDay(), ...days.map((d) => { const n = early.filter((s) => s.checked === d).length; return `${formatDay(d)} for ${n === 1 ? 'one state' : `${n} states`}`; })].join(', or ');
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
        ['state', 'name', 'standing', 'rule_starts', 'can_cost_coverage_from', 'who_comes_first', 'months_checked_when_applying', 'months_checked_for_members', 'months_page', 'asked_for_a_later_start', 'takes_no_signed_statement_for_frailty', 'said_by', 'state_page', 'state_page_day', 'checked', 'year', 'health_centers', 'health_centers_with_a_count', 'adult_medicaid_patients', 'their_total_patients', 'share_percent'],
        placeRows().map((p) => [p.code, p.name, standing(p.status), p.status.start, bites(p.status), p.status.first, p.status.months?.before, p.status.months?.members, p.status.months?.url, p.status.asked ? 'state' : rule.later_start.states.includes(p.code) ? 'MACPAC' : '', rule.no_signed_statement.states.includes(p.code) ? 'MACPAC' : '', { state: 'state', tracker: 'KFF', rule: 'federal rule' }[p.status.said_by], p.status.quote?.url, p.status.quote?.day, p.status.checked, year, p.centers, p.counted, p.counted > 0 ? p.medicaid : '', p.counted > 0 ? p.patients : '', share3(p.share)]),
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
  { name: 'by-center.csv', what: 'Each health center’s adult Medicaid patients as published, all its patients, and the share' },
  { name: 'by-state.csv', what: 'Each state and territory: where the rule stands, who says so, the months it checks where ClinX read them, and its health centers’ totals' },
  { name: 'by-insurance.csv', what: 'Adult patients by main insurance, year by year, for the same health centers' },
];
/** The day a file's contents are from: the day ClinX copied HRSA's workbook, or the day the status was checked where the file carries it. */
export function fileDay(name: string): string {
  return name === 'by-state.csv' ? ruleStatus().checked : recordsSource().workbooks[String(latestYear())]!.retrieved_utc.slice(0, 10);
}

/** Names of places in a sentence: "Iowa, Montana and Nebraska". */
export const namesOf = (places: readonly { code: string }[]): string => listWords(places.map((p) => inWords(p.code)));
export { inWords as placeWords };
