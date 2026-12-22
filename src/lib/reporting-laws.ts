/**
 * What each state reporting law asks of a 340B filer, by when, what its text says if a report is late or
 * missing, what it asks of the body that must publish or report next, and when it ends.
 *
 * Each row was read by hand from the law's saved text in the dataset (src/data/reporting-laws/reporting-laws.json),
 * with the law's own words and the section they stand in. A row carries the SHA-256 of the copy it was read from,
 * so tests/reporting-laws.test.ts asks for a new reading when the dataset saves a new text. The law's name and its
 * links come from the laws table; what a state has posted comes from the registry of states (states.ts).
 */
import file from '../data/reporting-laws/reporting-laws.json';
import { calendarFile, getCalendar, type CalendarEvent } from './calendar';
import { formatDate } from './data';
import { toCsv } from './drug-groups';
import { BUILD_DAY } from './freshness';
import { getLaws, lawName, lawsPath, type Law, type LawsData } from './laws';
import { STATE_REGISTRY, stateName } from './states';

export const REPORTING_LAWS_PATH = '/scorecard/reporting-laws/';
export const REPORTING_LAWS_CSV = '/data/340b-reporting-laws.csv';
export const REPORTING_LAWS_FEED = '/scorecard/reporting-laws/due-dates.ics';

/** The law's own words, and where in it they stand. */
interface Words {
  words: string;
  at: string;
}
/** A day that comes back each year. `before` is true where the law says "before" the day, so the last day is the one before it. */
export interface Yearly extends Words {
  kind: 'yearly';
  month: number;
  day: number;
  before: boolean;
  /** The first date of the rule (ISO). */
  first: string;
  /** True where the first date is ClinX's reading and not a date the law names. */
  ours?: boolean;
  say?: string;
}
/** A report made once, on a day the law names. */
export interface Once extends Words {
  kind: 'once';
  day: string;
  before: boolean;
  say?: string;
}
/** A duty with no day of the year in the law. `short` says how the day is set, if at all. */
export interface Open extends Words {
  kind: 'open';
  short: string;
  say?: string;
}
export type Rule = Yearly | Once | Open;

/** What the law says about a report that is late or missing. */
export interface Late extends Words {
  /** True when the text says that a late or missing report can bring a fine or the loss of a license. */
  names: boolean;
  /**
   * For a law that does not say so: what may still reach the report. An officer who can enforce the whole law, an
   * agreement that carries the duty, a general penalty in the code the section sits in, or another statute on the
   * same report. Null where ClinX knows of none.
   */
  reach?: 'officer' | 'agreement' | 'code' | 'statute' | null;
  /** The official page of the words, where they are not in the law's saved text. */
  href?: string;
  short: string;
  say: string;
}

/** A due date that had passed on the day the laws were read. */
export interface Passed {
  side: 'filers' | 'next';
  /** ISO, or blank where the law names no day. */
  day: string;
  before: boolean;
  what: string;
}

/** What ClinX found of a law's reports: in the Scorecard, posted by the state but not in it, not found, not due in public yet, or never posted under the law. */
export type FoundState = 'scorecard' | 'posted' | 'nothing' | 'later' | 'no-report';
export interface Found {
  state: FoundState;
  short: string;
  say: string;
  /** The day ClinX looked, where it is not the day the state's entry was last read. */
  looked?: string;
  href?: string;
}

export interface ReportingLaw {
  id: string;
  state: string;
  name: string;
  law: Law;
  who: string;
  to: string;
  due: Yearly | Open;
  late: Late;
  /** The body that must publish the reports, or report on them, what it must do, and whether the text names a penalty for that body if it is late. */
  next: { who: string; does: string; rule: Rule | null; late: boolean };
  ends: (Words & { day: string; say: string }) | null;
  passed: readonly Passed[];
  found: (Found & { looked: string }) | null;
  /** The hashes of the saved texts the row was read from. */
  read: { text: string; more: string };
}

interface Row {
  id: string;
  text: string;
  more: string;
  who: string;
  to: string;
  due: Yearly | Open;
  late: Late;
  next: { who: string; does: string; late: boolean; kind: 'yearly' | 'once' | 'open' | 'none' } & Record<string, unknown>;
  ends: ReportingLaw['ends'];
  passed: Passed[];
  found: Found | null;
}

const document = file as unknown as { read: string; laws: Row[] };
/** The day the laws were read for this page, as an ISO date. */
export const READ_ON = document.read;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const iso = (y: number, m: number, d: number): string => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
const dayBefore = (day: string): string => new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** The last day on which a report is on time: the day the law names, or the day before it where the law says "before". */
export const lastDay = (rule: { before: boolean }, day: string): string => (rule.before ? dayBefore(day) : day);

/** The next day a rule names, on or after `today`: blank where the law names none, or where a report made once is behind us. */
export function nextDay(rule: Rule | null, today: string = BUILD_DAY): string {
  if (rule === null || rule.kind === 'open') return '';
  if (rule.kind === 'once') return lastDay(rule, rule.day) >= today ? rule.day : '';
  for (let year = Number(today.slice(0, 4)); ; year += 1) {
    const day = iso(year, rule.month, rule.day);
    if (day >= rule.first && lastDay(rule, day) >= today) return day;
  }
}

/** A date as the page prints it: "Before 1 April 2027", or "By 1 July 2027". */
export const dueText = (rule: { before: boolean }, day: string): string => `${rule.before ? 'Before' : 'By'} ${formatDate(day)}`;

/** A rule's next date in words, saying so where it is ClinX's reading: "By 1 January 2028, on our reading". */
export function whenText(rule: Rule, today: string = BUILD_DAY): string {
  if (rule.kind === 'open') return rule.short;
  const day = rule.kind === 'once' ? rule.day : nextDay(rule, today);
  return `${dueText(rule, day)}${rule.kind === 'yearly' && rule.ours && day === rule.first ? ', on our reading' : ''}`;
}

/** What to say when a filer's last day in time is on a weekend: none of the 14 texts says whether the day moves. */
export function weekendNote(rule: Rule, today: string = BUILD_DAY): string {
  const next = nextDay(rule, today);
  if (next === '' || rule.kind === 'open') return '';
  const day = lastDay(rule, next);
  const name = new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  return /^S/.test(name) ? `${formatDate(day)} is a ${name}. The law does not say whether the day moves.` : '';
}

/**
 * The laws, by the state's name and then the bill. It stops the build when the file and the laws table disagree: a
 * reporting law with no row, a row for a law the table does not tag as reporting, an empty cell, or a report said to
 * be in the Scorecard, or posted, that the registry of states does not have so.
 */
export function reportingLaws(data: LawsData = getLaws()): ReportingLaw[] {
  const tagged = new Map(data.laws.filter((l) => l.kinds.includes('reporting')).map((l) => [l.lawId, l]));
  const stop = (id: string, what: string): never => {
    throw new Error(`Reporting laws: ${id} ${what}`);
  };
  const ids = new Set(document.laws.map((r) => r.id));
  for (const id of tagged.keys()) if (!ids.has(id)) stop(id, 'has no row');
  if (ids.size !== document.laws.length) stop('a law', 'has two rows');
  return document.laws
    .map((r): ReportingLaw => {
      const law = tagged.get(r.id) ?? stop(r.id, 'is not a reporting law in the laws table');
      const { who, does, late, ...rule } = r.next;
      const next = rule.kind === 'none' ? null : (rule as unknown as Rule);
      const filled: unknown[] = [r.who, r.to, does, r.due.words, r.due.at, r.late.short, r.late.words, r.late.at, r.late.say];
      if (next) filled.push(who, next.words, next.at);
      if (r.ends) filled.push(r.ends.words, r.ends.at, r.ends.say);
      if (filled.some((v) => typeof v !== 'string' || v.trim() === '')) stop(r.id, 'has an empty cell');
      if (typeof late !== 'boolean') stop(r.id, 'does not say whether it names a penalty for the publishing body');
      if (r.late.names === (r.late.reach !== undefined)) stop(r.id, 'says what may still reach a late report only where its text does not');
      if (r.ends && !DAY.test(r.ends.day)) stop(r.id, 'ends on something that is not a date');
      const entry = STATE_REGISTRY[law.state];
      const looked = r.found ? (r.found.looked ?? entry?.readOn ?? READ_ON) : READ_ON;
      if (r.found) {
        if ((r.found.state === 'scorecard') !== (entry?.status === 'live')) stop(r.id, 'and the registry of states disagree on what is in the Scorecard');
        if ((r.found.state === 'scorecard' || r.found.state === 'posted') !== (entry?.reportPosted ?? false)) stop(r.id, 'and the registry of states disagree on what is posted');
      }
      return { id: r.id, state: law.state, name: stateName(law.state), law, who: r.who, to: r.to, due: r.due, late: r.late, next: { who, does, rule: next, late }, ends: r.ends, passed: r.passed, found: r.found ? { ...r.found, looked } : null, read: { text: r.text, more: r.more } };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id, 'en'));
}

/** The laws in the order of the filers' next due date; those with no day of the year in the law come after, by name. */
export function byNextDue(laws: readonly ReportingLaw[], today: string = BUILD_DAY): ReportingLaw[] {
  const key = (l: ReportingLaw): string => lastDay(l.due.kind === 'yearly' ? l.due : { before: false }, nextDay(l.due, today) || '9999-12-31');
  return [...laws].sort((a, b) => key(a).localeCompare(key(b)));
}

export const namesOne = (l: ReportingLaw): boolean => l.late.names;
export const namesNone = (l: ReportingLaw): boolean => !l.late.names;
/** The close calls: the text does not say what a late report leads to, and an officer, an agreement, a code or another statute may still reach it. */
export const closeCall = (l: ReportingLaw): boolean => !l.late.names && Boolean(l.late.reach);

/** The names of the laws' states, each once, as a list in a sentence. A state whose laws differ is named with its bill. */
export function stateList(laws: readonly ReportingLaw[], all: readonly ReportingLaw[]): string {
  const names = laws.map((l) => (all.filter((o) => o.state === l.state).length > 1 ? `${l.name} (${l.law.bill})` : l.name));
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** What a law is called beside its state's name: its bill or ballot measure and the year. */
export const lawLabel = (l: ReportingLaw): string => `${l.law.bill.replace(/ Substitute A| \(.*\)/g, '')} (${l.law.sessionYear})`;

/** A law's entry on its state's laws page, which links to the official text and the saved copy. */
export const entryPath = (l: ReportingLaw): string => `${lawsPath(l.state)}#${l.id}`;

// ---------- The file ----------

/** How a rule reads in one line of the file. */
const ruleText = (rule: Rule | null): string => (rule === null ? '' : rule.kind === 'open' ? rule.short : rule.kind === 'once' ? `Once, ${rule.before ? 'before' : 'by'} ${formatDate(rule.day)}` : 'Every year');

/** The columns of the file, each with what it holds. */
export const CSV_COLUMNS: ReadonlyArray<{ key: string; holds: string; value: (l: ReportingLaw) => string }> = [
  { key: 'law_id', holds: "The law's name in state-laws.csv.", value: (l) => l.id },
  { key: 'state', holds: 'The two letters of the state.', value: (l) => l.state },
  { key: 'law', holds: 'What the law is called, or its bill.', value: (l) => lawName(l.law) },
  { key: 'who_files', holds: 'Who must report.', value: (l) => l.who },
  { key: 'sent_to', holds: 'Who receives the report.', value: (l) => l.to },
  { key: 'filers_rule', holds: 'How often filers report, or how their day is set.', value: (l) => ruleText(l.due) },
  { key: 'filers_next_day', holds: 'The next date for filers when the file was made. Blank where the law names none.', value: (l) => nextDay(l.due) },
  { key: 'filers_day_is', holds: '"before" where the report must come before that day, "by" where the day itself is in time.', value: (l) => (l.due.kind === 'yearly' ? (l.due.before ? 'before' : 'by') : '') },
  { key: 'filers_words', holds: 'The words that set the date, as the law has them.', value: (l) => l.due.words },
  { key: 'filers_section', holds: 'The section they stand in.', value: (l) => l.due.at },
  { key: 'names_fine_or_license_loss', holds: '"yes" where the text says a late or missing report can lead to a fine or a lost license, else "no". Read late_note with it.', value: (l) => (l.late.names ? 'yes' : 'no') },
  { key: 'late_words', holds: 'The words that bear on it, or the nearest ClinX found.', value: (l) => l.late.words },
  { key: 'late_section', holds: 'Their section.', value: (l) => l.late.at },
  { key: 'late_note', holds: 'What ClinX reads in them.', value: (l) => l.late.say },
  { key: 'next_body', holds: 'Who must publish the reports, or make one from them.', value: (l) => l.next.who },
  { key: 'next_does', holds: 'What that body must do.', value: (l) => l.next.does },
  { key: 'next_rule', holds: 'How often, or how its day is set.', value: (l) => ruleText(l.next.rule) },
  { key: 'next_day', holds: 'Its next date, worked out on the same day as filers_next_day.', value: (l) => nextDay(l.next.rule) },
  { key: 'next_words', holds: 'The words that set its duty or its date.', value: (l) => l.next.rule?.words ?? '' },
  { key: 'next_section', holds: 'The section of those words.', value: (l) => l.next.rule?.at ?? '' },
  { key: 'ends', holds: 'The day the law ends the duty to report. Blank where its text names none.', value: (l) => l.ends?.day ?? '' },
  { key: 'source_url', holds: "The law's official page.", value: (l) => l.law.sourceUrl },
  { key: 'text_checked', holds: "The day the saved text was last checked against the law's official page.", value: (l) => l.law.textChecked },
  { key: 'read', holds: 'The day ClinX read the saved text for this file.', value: () => READ_ON },
];
export const reportingLawsCsv = (): string => toCsv(CSV_COLUMNS.map((c) => c.key), reportingLaws().map((l) => CSV_COLUMNS.map((c) => c.value(l))));

// ---------- The calendar file (.ics) ----------

/**
 * The coming due dates as events: each law's next day for filers, and the next day for the body that must publish or
 * report. Where the law says "before" a day, the event stands on the last day in time and says so.
 */
export function dueEvents(laws: readonly ReportingLaw[] = reportingLaws(), today: string = BUILD_DAY): CalendarEvent[] {
  const event = (l: ReportingLaw, side: 'filers' | 'next', rule: Rule | null, what: string, body: string): CalendarEvent[] => {
    const day = nextDay(rule, today);
    if (day === '' || rule === null || rule.kind === 'open') return [];
    const note = [
      rule.before ? ` The law says before ${formatDate(day)}, so this is the last day.` : '',
      side === 'filers' && weekendNote(rule, today) ? ` ${weekendNote(rule, today)}` : '',
      rule.kind === 'yearly' && rule.ours && day === rule.first ? ` The year is our reading. ${rule.say ?? ''}` : '',
    ].join('');
    return [{ eventId: `reporting-law-${l.id}-${side}-${day}`, day: lastDay(rule, day), time: '', place: l.state, kind: 'report due', billId: '', bill: '', noticeId: '', what, body: `${body}${note} ClinX read the law on ${formatDate(READ_ON)}. Check the day with the state before you rely on it.`, where: '', link: l.law.sourceUrl, source: rule.at }];
  };
  return laws
    .flatMap((l) => [
      ...event(l, 'filers', l.due, '340B report from filers', `${l.who.replace(/\.$/, '')}. ${rulePlace(l.due)}`),
      ...event(l, 'next', l.next.rule, `340B report by ${l.next.who.replace(/^The /, 'the ')}`, `${l.next.does} ${l.next.rule ? rulePlace(l.next.rule) : ''}`),
    ])
    .sort((a, b) => a.day.localeCompare(b.day) || a.eventId.localeCompare(b.eventId, 'en'));
}
const rulePlace = (rule: Words): string => `In the law: "${rule.words}" (${rule.at}).`;

export const dueCalendarFile = (): string => calendarFile(getCalendar(), dueEvents(), '340B state reports: due dates');
