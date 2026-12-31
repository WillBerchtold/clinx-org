/**
 * The federal 340B bills of one Congress, the 119th, as a whole: how far each got, which House and
 * Senate bills are one proposal, what they would change, and what the end of the Congress means for
 * them. The page /bills/congress-119/ and its CSV are drawn from this file.
 *
 * In plain words: a Congress lasts two years. A bill it has not passed when it ends goes no further
 * and has to be introduced again. Every count here is made from the bills table (bills.ts) when the
 * site is built, and the sentences that depend on the calendar are chosen by the day of the build
 * (U.S. Eastern), so the page is true before and after the last day without anyone changing it.
 *
 * The table should keep the 119th Congress's bills after the next one opens. If it holds none, the
 * page uses a copy of their rows saved in this repository (src/data/congress-119/bills.json, made by
 * hand with scripts/save-congress.mjs and never written by a refresh), says so, and shows the day of
 * that copy. The last day comes from the Constitution and not from the table.
 */
import { CONGRESS, didNotPass, getBills, parseBills, stepOf, type Bill, type BillsData } from './bills';
import { formatDate } from './data';
import { toCsv } from './drug-groups';
import { BUILD_DAY } from './freshness';
import type { LawKind } from './laws';
import { numberWord } from './site';

/** The Congress, as the bills table names its session. */
export const CONGRESS_SESSION = '119th Congress';
/** The Congress that follows it. */
export const NEXT_CONGRESS = '120th Congress';
/** The day it ends, at noon (the Twentieth Amendment, section 1). */
export const CONGRESS_ENDS = '2027-01-03';
export const CONGRESS_119_PATH = '/bills/congress-119/';
export const CONGRESS_119_CSV = '/data/340b-bills-119th-congress.csv';

/** The official pages the rule is read from, each opened on the day given. */
export const RULE_READ_ON = '2026-12-22';
export const RULE_SOURCES = {
  senate: { href: 'https://www.senate.gov/general/common/generic/NewCongress_faq.htm', label: 'U.S. Senate, questions about a new Congress' },
  house: { href: 'https://www.govinfo.gov/content/pkg/GPO-HPRACTICE-115/html/GPO-HPRACTICE-115-6.htm', label: 'House Practice, chapter 5' },
  amendment: { href: 'https://www.archives.gov/founding-docs/amendments-11-27', label: 'Twentieth Amendment, National Archives' },
  signing: { href: 'https://www.govinfo.gov/content/pkg/CDOC-110hdoc49/html/CDOC-110hdoc49.htm', label: 'How Our Laws Are Made, Government Publishing Office' },
  numbers: { href: 'https://www.govinfo.gov/help/bills', label: 'Congressional bills, Government Publishing Office' },
} as const;

/** How far a bill got, furthest first. */
export const REACHES = ['law', 'both', 'vetoed', 'one', 'voted', 'other', 'sent'] as const;
export type Reach = (typeof REACHES)[number];
export const REACH_LABELS: Readonly<Record<Reach, string>> = {
  law: 'Became law',
  both: 'Passed both chambers',
  vetoed: 'Vetoed',
  one: 'Passed one chamber',
  voted: 'Committee vote',
  other: 'Another step',
  sent: 'Sent to a committee',
};

/** What a bill would change: the site's own kinds, and two subjects the kinds do not name. */
export type Topic = LawKind | 'rebate-model' | 'patient';
/** A bill on rebates in 340B, by its title or our sentence on it. The rebate pilot's page uses it too. */
export const ABOUT_REBATES = /rebate model|paid back later by rebate/i;

/**
 * Two subjects readers ask for that sit inside the kind `other` or beside other kinds. A bill is counted when
 * these words are in its title or in the site's sentence on it. Medicare's own drug inflation
 * rebates are another subject and do not match.
 */
export const WORD_TOPICS: readonly { topic: Topic; label: string; words: RegExp }[] = [
  { topic: 'rebate-model', label: 'Rebate models', words: ABOUT_REBATES },
  { topic: 'patient', label: 'Who counts as a patient', words: /definition of patient/i },
];

export interface CongressBill {
  bill: Bill;
  chamber: 'House' | 'Senate';
  reach: Reach;
  topics: readonly Topic[];
  /** Its twins in the other chamber: by the official record ("identical"), or by the same title. */
  twins: readonly { number: string; by: 'record' | 'title' }[];
}

/** One idea: a bill alone, or a House bill and its Senate twin. The furthest along comes first. */
export interface Proposal {
  bills: readonly CongressBill[];
  reach: Reach;
}

export interface CongressTable {
  /** The day the bills table was last built, or the day of the saved copy (ISO). */
  retrieved: string;
  /** True when the bills table holds none of these bills and the rows come from the saved copy. */
  saved: boolean;
  /** The file the rows come from: the bills table or the saved copy. */
  from: BillsData;
  bills: readonly CongressBill[];
  proposals: readonly Proposal[];
}

const chamberOf = (bill: Bill): 'House' | 'Senate' => {
  if (/^H\./.test(bill.bill)) return 'House';
  if (/^S\./.test(bill.bill)) return 'Senate';
  throw new Error(`Bills of Congress: ${bill.billId} has the number "${bill.bill}", which names no chamber`);
};

/**
 * How far a bill got. The table's stage says it, except for a committee's vote to send a bill on,
 * which stays "Introduced" until the committee's report is filed and shows only in the latest step.
 */
export function reachOf(bill: Bill): Reach {
  const step = stepOf(bill);
  if (step === 5) return 'law';
  if (bill.stage === 'Vetoed') return 'vetoed';
  if (step === 4) return 'both';
  if (step === 3) return 'one';
  if (step === 2 || /^ordered to be reported|^reported (?:by|to|with|without|in)\b/i.test(bill.latestAction)) return 'voted';
  if (!didNotPass(bill) && /\breferred to\b/i.test(bill.latestAction)) return 'sent';
  return 'other';
}

/** A title without its year, for telling a House bill and its Senate twin. */
export const plainTitle = (title: string): string =>
  title
    .toLowerCase()
    .replace(/\s+of\s+\d{4}\.?$/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

function topicsOf(bill: Bill): Topic[] {
  const words = `${bill.title} ${bill.summary}`;
  return [...bill.kinds, ...WORD_TOPICS.filter((t) => t.words.test(words)).map((t) => t.topic)];
}

const roleRank = (bill: Bill): number => (bill.role === 'main' ? 0 : bill.role === 'part' ? 1 : bill.role === '' ? 2 : 3);
const byNumber = (a: Bill, b: Bill): number => a.bill.localeCompare(b.bill, 'en', { numeric: true });

const ofCongress = (data: BillsData): Bill[] => data.bills.filter((b) => b.place === CONGRESS && b.session === CONGRESS_SESSION);

let savedCopy: BillsData | undefined;
/** The saved copy of the 119th Congress's rows, for the day the bills table no longer holds them. */
export function savedCongress(): BillsData {
  if (savedCopy) return savedCopy;
  const modules = import.meta.glob('../data/congress-119/bills.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const json = Object.values(modules)[0];
  if (json === undefined) throw new Error('src/data/congress-119/bills.json is missing');
  savedCopy = parseBills(json);
  return savedCopy;
}

/**
 * The bills of the 119th Congress, twins put together: furthest along first, then by what they are to
 * 340B, then newest first. A table that holds none of them gives the saved copy.
 */
export function congressTable(data: BillsData = getBills()): CongressTable {
  const saved = ofCongress(data).length === 0;
  const from = saved ? savedCongress() : data;
  const bills = ofCongress(from);

  const linked = (a: Bill, b: Bill): 'record' | 'title' | null =>
    chamberOf(a) === chamberOf(b) ? null : a.sameAs.includes(b.bill) || b.sameAs.includes(a.bill) ? 'record' : plainTitle(a.title) === plainTitle(b.title) ? 'title' : null;
  const rows = new Map<Bill, CongressBill>(
    bills.map((bill) => [
      bill,
      {
        bill,
        chamber: chamberOf(bill),
        reach: reachOf(bill),
        topics: topicsOf(bill),
        twins: bills.flatMap((other) => {
          const by = linked(bill, other);
          return by ? [{ number: other.bill, by }] : [];
        }),
      },
    ]),
  );
  const rank = (r: Reach): number => REACHES.indexOf(r);
  const order = (a: CongressBill, b: CongressBill): number =>
    rank(a.reach) - rank(b.reach) || roleRank(a.bill) - roleRank(b.bill) || b.bill.introducedDate.localeCompare(a.bill.introducedDate) || byNumber(a.bill, b.bill);

  // A proposal is every bill that can be reached from one of them through twins.
  const byName = new Map(bills.map((b) => [b.bill, rows.get(b)!]));
  const placed = new Set<CongressBill>();
  const proposals: Proposal[] = [];
  for (const start of [...rows.values()].sort(order)) {
    if (placed.has(start)) continue;
    const group: CongressBill[] = [];
    const next = [start];
    while (next.length > 0) {
      const at = next.pop()!;
      if (placed.has(at)) continue;
      placed.add(at);
      group.push(at);
      next.push(...at.twins.map((t) => byName.get(t.number)!));
    }
    group.sort(order);
    proposals.push({ bills: group, reach: group[0]!.reach });
  }
  return { retrieved: from.retrieved, saved, from, bills: proposals.flatMap((p) => p.bills), proposals };
}

export const withReach = (table: CongressTable, reach: Reach): CongressBill[] => table.bills.filter((b) => b.reach === reach);
/** Proposals that stand in both chambers. */
export const inBothChambers = (table: CongressTable): Proposal[] => table.proposals.filter((p) => new Set(p.bills.map((b) => b.chamber)).size === 2);
/** Bills that end with the Congress: not law, and not passed by both chambers and waiting for a signature. */
export const unfinished = (table: CongressTable): CongressBill[] => table.bills.filter((b) => b.reach !== 'law' && b.reach !== 'both');

/** A list of House and Senate numbers in words: "H.R. 1 and H.R. 7148". */
export const numbersOf = (bills: readonly CongressBill[]): string => {
  const items = bills.map((b) => b.bill.bill);
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
};

const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${numberWord(n)} times`);
/**
 * What the laws' own texts have to do with 340B, for the first screen. Two laws of which the first
 * names the program and the final text of the second does not get a sentence of their own; otherwise
 * the sentence says only that 340B is not the main subject, and nothing once a law is about it.
 */
export function lawsAnd340B(laws: readonly CongressBill[]): string {
  if (laws.length === 0 || laws.some((b) => b.bill.role === 'main')) return '';
  const named = laws.map((b) => (/^enrolled/i.test(b.bill.textVersion) ? b.bill.textMentions : null));
  if (named.length === 2 && named[0] && named[1] === 0) return `The first names 340B ${times(named[0])}, and the final text of the second does not name it.`;
  return `340B is not ${laws.length === 1 ? 'its main subject' : `the main subject of ${laws.length === 2 ? 'either' : 'any of them'}`}.`;
}

/** Two bills whose texts are nearly the same under different titles: the example the page gives of what the count keeps apart. */
export const CLOSE_TEXTS = ['H.R. 1768', 'S. 891'] as const;
/** True while both bills are in the table and stand in two proposals. */
export const closeTextsApart = (table: CongressTable): boolean => {
  const at = CLOSE_TEXTS.map((n) => table.proposals.findIndex((p) => p.bills.some((b) => b.bill.bill === n)));
  return at.every((i) => i >= 0) && at[0] !== at[1];
};

/** What the page says about the end of the Congress on a given day. */
export interface CongressNow {
  /** True from the day after the last day. */
  over: boolean;
  /** The rule, in the tense of the day. */
  rule: string;
  /** What it means for the bills Congress has not passed, finishing the figure "42 of 44". */
  bills: string;
  /** Bills both chambers passed that the table does not show as law, or an empty text. */
  waiting: string;
  /** Set when later steps may be missing: the rows are the saved copy, or the Congress is over and the table was read before it ended. */
  lag: string;
  /** The Congress that follows. */
  next: string;
}

/** The sentences for a day. `today` is the day the site is built (U.S. Eastern) unless a test gives another. */
export function congressNow(table: CongressTable, today: string = BUILD_DAY): CongressNow {
  const over = today > CONGRESS_ENDS;
  const end = formatDate(CONGRESS_ENDS);
  const read = formatDate(table.retrieved);
  // A table last read on or before the last day cannot say what became of a bill in the last hours.
  const early = over && table.retrieved <= CONGRESS_ENDS;
  const both = withReach(table, 'both');
  const one = both.length === 1;
  const ourTable = table.saved ? 'our saved copy' : 'our table';
  return {
    over,
    rule: over
      ? `The ${CONGRESS_SESSION} ended at noon on ${end}. Any bill it had not passed ended too, and members who want one back must introduce it again.`
      : `The ${CONGRESS_SESSION} ends at noon on ${end}. Any bill it has not passed by then ends too, and members who want one back must introduce it again.`,
    bills: `federal bills that touch the 340B drug program ${
      early || (table.saved && !over) ? `had not passed Congress on ${read}, ${table.saved ? 'the day of our saved copy' : 'when our table was last read'}` : over ? 'did not pass Congress' : 'have not passed Congress'
    }. ${!over ? `They end on ${end} unless Congress passes them first` : early ? `They ended on ${end} unless Congress had passed them first` : `They ended on ${end}`}.`,
    waiting:
      both.length === 0
        ? ''
        : `${numbersOf(both)} passed both chambers, and on ${read} ${ourTable} did not show ${one ? 'it' : 'them'} as law. ${one ? 'It is' : 'They are'} not counted among the bills that end. The President has ten days to sign a bill or send it back, not counting Sundays, from the day it arrives. If they run out while Congress is in session, the bill becomes law unsigned; if Congress has adjourned for good, it does not. Those days can run past the end of the Congress.`,
    lag: table.saved
      ? `The rows on this page are a saved copy of our bills table as of ${read}. The table no longer holds this Congress, and a step taken after that day is not here.`
      : early
        ? `Our table was last read on ${read}, before the ${CONGRESS_SESSION} ended. A step taken after that day is not here.`
        : '',
    next: over
      ? `The ${NEXT_CONGRESS} followed at once: its members’ terms began at the same noon.`
      : `The ${NEXT_CONGRESS} follows at once: its members’ terms begin at the same noon.`,
  };
}

const CSV_COLUMNS: readonly { key: string; value: (b: CongressBill, table: CongressTable) => string }[] = [
  { key: 'bill', value: (b) => b.bill.bill },
  { key: 'chamber', value: (b) => b.chamber },
  { key: 'congress', value: () => CONGRESS_SESSION },
  { key: 'title', value: (b) => b.bill.title },
  { key: 'proposal', value: (b, t) => String(t.proposals.findIndex((p) => p.bills.includes(b)) + 1) },
  { key: 'twin', value: (b) => b.twins.map((t) => t.number).join('; ') },
  { key: 'twin_by', value: (b) => [...new Set(b.twins.map((t) => (t.by === 'record' ? 'official record: identical bill' : 'same title, the year left out')))].join('; ') },
  { key: 'role', value: (b) => b.bill.role || 'not read yet' },
  { key: 'topics', value: (b) => b.topics.join('; ') },
  { key: 'what_it_would_do', value: (b) => b.bill.summary },
  { key: 'sponsor', value: (b) => b.bill.sponsor },
  { key: 'cosponsors', value: (b) => (b.bill.cosponsors === null ? '' : String(b.bill.cosponsors)) },
  { key: 'introduced', value: (b) => b.bill.introducedDate },
  { key: 'how_far', value: (b) => REACH_LABELS[b.reach] },
  { key: 'last_step', value: (b) => b.bill.latestAction },
  { key: 'last_step_date', value: (b) => b.bill.latestActionDate },
  { key: 'law', value: (b) => b.bill.law },
  { key: 'official_page', value: (b) => b.bill.billUrl },
  { key: 'official_text', value: (b) => b.bill.textUrl },
  { key: 'table_read_on', value: (_b, t) => t.retrieved },
];
export const CSV_KEYS: readonly string[] = CSV_COLUMNS.map((c) => c.key);

/** The page's table as a file: one row for each bill, in the page's order. */
export function congressCsv(table: CongressTable = congressTable()): string {
  return toCsv(CSV_KEYS, table.bills.map((b) => CSV_COLUMNS.map((c) => c.value(b, table))));
}
