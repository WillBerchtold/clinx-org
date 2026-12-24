/**
 * What Division A of H.R. 2290 of the 119th Congress says for clinics that use 340B and for federally funded
 * health centers (/bills/119-hr-2290/), from one small dated file (src/data/act-2290/act.json).
 *
 * In plain words: whether the bill is law stands in one field of that file, `state`, with the day it was
 * checked. Every sentence and every start date that depends on it is written here, so changing the field
 * changes them all. While the bill is not law, a start date is given as the rule the text sets, with the
 * earliest day it can be: the rule counted from the Senate's vote, because no bill becomes law before both
 * chambers have passed it. Once it is law, the day is counted from the day it became law.
 */
import file from '../data/act-2290/act.json';
import { getBills } from './bills';
import { toCsv } from './drug-groups';
import { BUILD_DAY, daysBetween } from './freshness';
import { dollars } from './hc-grants';
import { formatDay } from './hc-records';
import { numberWord } from './site';

export const ACT_PATH = '/bills/119-hr-2290/';
export const ACT_CSV = '/data/hr-2290-sections.csv';
/** A check older than this many days is said to be old, while the bill is not law. */
export const CHECK_GOOD_FOR = 7;

export interface Period { dollars: number; from: string; through: string }
export type Starts =
  /** The first day of the first quarter that begins so many months, or more, after the act becomes law. */
  | { rule: 'quarter'; months: number; later: { who: string; months: number } }
  /** Contracts that take effect so many months, or more, after the act becomes law. */
  | { rule: 'contracts'; months: number }
  /** HHS has so many years to write the rules, and a state so many more, from the day they take effect, to show it complies. */
  | { rule: 'rules'; years: number; states: number }
  /** The amounts name their own days. */
  | { rule: 'money' }
  /** The section gives no day of its own. */
  | { rule: 'none' };
/** An amount of an earlier law, with the official text it is in and its words there. */
export interface Earlier extends Period { url: string; words: string }
export interface Section { section: string; topic: string; does: string; who: string; starts: Starts; money?: readonly Period[]; quote: string }
export interface ActFile {
  state: { status: string; law: string | null; became_law: string | null; checked: string; url: string };
  bill: { id: string; number: string; title: string; division: string; act: string; url: string; house: string; senate: string };
  text: { label: string; date: string; url: string; record_url: string; record_pages: string; times_340b: number; absent: readonly string[] };
  before: { read: string; through: string; except: string; services: string; fund: string; drugs: string; contracts: string };
  /** What section 401 strikes and replaces: the amounts of earlier laws for the fund's health centers and for the corps. */
  earlier: { law: string; bill: string; section: string; url: string; read: string; fund: readonly Earlier[]; corps: readonly Earlier[] };
  sections: readonly Section[];
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const actFile = (): ActFile => file as unknown as ActFile;

/** The file, once it holds together: a law has a number and a day, and a bill that is not law has neither. */
export function checked(doc: ActFile = actFile()): ActFile {
  const { state, bill } = doc;
  const stop = (why: string): never => { throw new Error(`act-2290/act.json: ${why}`); };
  for (const day of [state.checked, bill.house, bill.senate, ...(state.became_law === null ? [] : [state.became_law])]) if (!DAY.test(day)) stop(`not a day: ${day}`);
  if (state.checked < bill.senate) stop('checked before the Senate voted');
  if (state.status === 'law') {
    if (!state.law || !/^Public Law \d+-\d+$/.test(state.law) || !state.became_law) stop('a law needs its number and the day it became law');
    if (state.became_law! < bill.senate || state.became_law! > state.checked) stop('it became law before the Senate voted or after the check');
  } else if (state.status === 'passed') {
    if (state.law !== null || state.became_law !== null) stop('a bill that is not law has no law number and no day');
  } else stop(`not a state: ${state.status}`);
  return doc;
}

/** The same day so many months later; the last day of the month where that month is shorter. */
export function monthsAfter(day: string, months: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0));
  return new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), Math.min(d, last.getUTCDate()))).toISOString().slice(0, 10);
}

/** The first day of the first quarter that begins on or after a day. */
export function quarterFrom(day: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const starts = (m - 1) % 3 === 0 && d === 1;
  return new Date(Date.UTC(y, starts ? m - 1 : (Math.floor((m - 1) / 3) + 1) * 3, 1)).toISOString().slice(0, 10);
}

/** When one section starts: the words for the table, a second line, and the day (or the earliest day) for the file. */
export interface When { text: string; sub: string; day: string }

export function when(starts: Starts, doc: ActFile = actFile()): When {
  const { state, bill } = checked(doc);
  const law = state.became_law;
  const from = law ?? bill.senate;
  const becomes = law ? 'became' : 'becomes';
  if (starts.rule === 'quarter') {
    const [first, later] = [quarterFrom(monthsAfter(from, starts.months)), quarterFrom(monthsAfter(from, starts.later.months))];
    const rule = `the first quarter that begins ${starts.months} months or more after the act ${becomes} law; ${starts.later.months} months for ${starts.later.who}`;
    return law
      ? { text: `${formatDay(first)}; ${formatDay(later)} for ${starts.later.who}`, sub: `${rule[0]!.toUpperCase()}${rule.slice(1)}`, day: first }
      : { text: `${rule[0]!.toUpperCase()}${rule.slice(1)}`, sub: `Not before ${formatDay(first)}, and ${formatDay(later)}`, day: first };
  }
  if (starts.rule === 'contracts') {
    const day = monthsAfter(from, starts.months);
    return law
      ? { text: `Contracts that take effect on or after ${formatDay(day)}`, sub: `${starts.months} months after the act became law`, day }
      : { text: `Contracts that take effect ${starts.months} months or more after the act becomes law`, sub: `Not before ${formatDay(day)}`, day };
  }
  if (starts.rule === 'rules') {
    const sub = `States must show they comply by the first fiscal year that starts ${starts.states} years or more after the rules take effect`;
    return law
      ? { text: `HHS has until ${formatDay(monthsAfter(law, starts.years * 12))} to write the rules`, sub, day: '' }
      : { text: `HHS has ${starts.years} years to write the rules after the act becomes law`, sub, day: '' };
  }
  if (starts.rule === 'none') return law ? { text: formatDay(law), sub: 'The day the act became law; the section names no other', day: law } : { text: 'The day the act becomes law', sub: 'The section names no other day', day: '' };
  return { text: '', sub: '', day: '' };
}

export const sum = (money: readonly Period[] = []): number => money.reduce((n, p) => n + p.dollars, 0);

/** The section with this number, which must be in the file. */
export function section(number: string, doc: ActFile = actFile()): Section {
  const s = doc.sections.find((x) => x.section === number);
  if (!s) throw new Error(`act-2290/act.json: no section ${number}`);
  return s;
}

/** When a section starts, its amounts' own days included. */
export function startOf(s: Section, doc: ActFile = actFile()): When {
  if (s.starts.rule !== 'money') return when(s.starts, doc);
  const [first, second] = s.money!;
  return { text: `${formatDay(first!.from)} to ${formatDay(first!.through)}, then to ${formatDay(second!.through)}`, sub: `${dollars(first!.dollars)}, then ${dollars(second!.dollars)}`, day: first!.from };
}

export interface ActNow {
  /** True once the file says the bill is law. */
  law: boolean;
  /** The day of the check: "22 December 2026". */
  checked: string;
  /** Where the act stands, in one to three sentences. The first screen shows it. */
  stands: string;
  /** The same in a few words, for a list of facts. */
  short: string;
  /** "after the act becomes law", or "after the act became law". */
  after: string;
  /** From which day the start dates are counted. */
  counted: string;
  /** What a later reader should do. Empty once the bill is law. */
  later: string;
  /** Set when the bill is not law in the file and the check is more than CHECK_GOOD_FOR days old when the page is built. */
  old: string;
  /** Set when this site's bills table, refreshed daily, shows the bill as law and the file does not yet. */
  ahead: string;
}

/** A step after the Senate's vote that the daily bills table shows, and the day the table was read. */
export interface TableStep {
  stage: 'Sent to the President' | 'Vetoed';
  date: string;
  read: string;
  /** The day of a later step the table shows, or an empty text. */
  since: string;
}

/** What the page says of the act's state. `today` is the day the site is built unless a test gives another. */
export function actNow(doc: ActFile = actFile(), today: string = BUILD_DAY, tableLaw: string | null = lawInTable(doc), step: TableStep | null = stepInTable(doc)): ActNow {
  const { state, bill } = checked(doc);
  const on = formatDay(state.checked);
  const votes = `The House agreed to its text on ${formatDay(bill.house)} and the Senate on ${formatDay(bill.senate)}.`;
  if (state.status === 'law') {
    return { law: true, checked: on, stands: `${votes} It became law on ${formatDay(state.became_law!)}, as ${state.law}.`, short: `${state.law}, ${formatDay(state.became_law!)}`, after: 'after the act became law', counted: 'The start dates are counted from the day the act became law.', later: '', old: '', ahead: '' };
  }
  // With a step from the daily table, the day that counts is the day the table was read.
  const after = tableLaw === null ? step : null;
  const seen = after && after.read > state.checked ? after.read : state.checked;
  const age = daysBetween(seen, today);
  const stepWords = after === null ? '' : after.stage === 'Vetoed' ? `The President vetoed it on ${formatDay(after.date)}.` : `It was sent to the President on ${formatDay(after.date)}.`;
  return {
    law: false,
    checked: on,
    stands: after ? `${votes} ${stepWords} It was not shown as law on ${formatDay(seen)}.` : `${votes} It was not shown as law on ${on}.${tableLaw === null ? '' : ` This site's bills table has since shown it as law${tableLaw ? `, ${tableLaw}` : ''}.`}`,
    short: after ? `${after.stage} on ${formatDay(after.date)}; not shown as law on ${formatDay(seen)}` : `Not shown as law on ${on}`,
    after: 'after the act becomes law',
    counted: 'The earliest dates are counted from the Senate vote, because no bill becomes law before both chambers pass it.',
    later: `${!after ? `ClinX read the bill's record on ${on}. It showed no step after the Senate's vote` : after.since ? `On ${formatDay(after.read)} ClinX's bills table showed a later step, of ${formatDay(after.since)}` : `On ${formatDay(after.read)} ClinX's bills table showed no step after that one`}, and a bill at that point can fail to become law. ${after?.since ? 'Each step shows' : 'A later step shows'} on the bill's page at Congress.gov and in its status file at govinfo.`,
    old: age > CHECK_GOOD_FOR ? `That was ${age} days before this page was built, so open one of them first.` : '',
    ahead: tableLaw === null ? '' : `The daily bills table has since shown the bill as law${tableLaw ? `, ${tableLaw}` : ''}. The start dates on this page are not yet counted from the day it became law.`,
  };
}

/** The law number the bills table gives the bill, an empty text when it shows a law with no number, or null when it shows none. */
function lawInTable(doc: ActFile): string | null {
  const row = getBills().bills.find((b) => b.billId === doc.bill.id);
  return row && (row.law || row.stage === 'Became law') ? row.law : null;
}

/** The step after both votes that the bills table gives the bill, or null when it gives none. */
export function stepInTable(doc: ActFile, { bills, retrieved }: Pick<ReturnType<typeof getBills>, 'bills' | 'retrieved'> = getBills()): TableStep | null {
  const row = bills.find((b) => b.billId === doc.bill.id);
  return row && (row.stage === 'Sent to the President' || row.stage === 'Vetoed') && row.stageDate >= doc.bill.senate ? { stage: row.stage, date: row.stageDate, read: retrieved, since: row.latestActionDate > row.stageDate ? row.latestActionDate : '' } : null;
}

/** How long after the act becomes law the 340B ceiling starts, in months. */
export function ceilingMonths(doc: ActFile = actFile()): number {
  const { starts } = section('113(b)', doc);
  if (starts.rule !== 'contracts') throw new Error('act-2290/act.json: section 113(b) starts with contracts');
  return starts.months;
}

/** "contract pharmacy, rebate model, telehealth and look-alike". */
export const listed = (words: readonly string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

export const CSV_COLUMNS: ReadonlyArray<{ key: string; holds: string; value: (s: Section, doc: ActFile) => string }> = [
  { key: 'section', holds: 'The section of Division A.', value: (s) => s.section },
  { key: 'topic', holds: 'What it is about, in a few words.', value: (s) => s.topic },
  { key: 'what_it_does', holds: 'What the text does, in ClinX’s words.', value: (s) => s.does },
  { key: 'who_it_reaches', holds: 'Whom it reaches, in ClinX’s words.', value: (s) => s.who },
  { key: 'starts', holds: 'When it starts, as the section sets it.', value: (s, doc) => startOf(s, doc).text },
  { key: 'first_day', holds: 'That day. For a rule counted from the day the act becomes law, the earliest it can be while the bill is not law. Blank where no day can be given.', value: (s, doc) => startOf(s, doc).day },
  { key: 'dollars', holds: 'The amounts of the section added together. Blank where it gives none.', value: (s) => (s.money ? String(sum(s.money)) : '') },
  { key: 'words', holds: 'Words of the section, exactly.', value: (s) => s.quote },
  // The file's own check, not the daily table's: the pages print that day beside the download.
  { key: 'state', holds: 'Where the bill stood on the day it was checked.', value: (_, doc) => actNow(doc, doc.state.checked, null, null).short },
  { key: 'text_url', holds: 'The official text that was read.', value: (_, doc) => doc.text.url },
];
export const actCsv = (doc: ActFile = actFile()): string => toCsv(CSV_COLUMNS.map((c) => c.key), doc.sections.map((s) => CSV_COLUMNS.map((c) => c.value(s, doc))));

/** "ten sections": how many rows the table and the file hold. */
export const howMany = (doc: ActFile = actFile()): string => `${numberWord(doc.sections.length)} parts`;
