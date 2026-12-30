/**
 * Which states have a 340B delivery rule (drug makers may not deny or restrict 340B drugs going to a contract
 * pharmacy), a payment rule (insurers, pharmacy benefit managers or both may not pay a 340B pharmacy less or treat it
 * differently), or both; since when; and which of these laws carry their own end date.
 *
 * In plain words: which law is of which kind, and its dates, come from the dataset's laws table (laws.ts). What the
 * table does not hold was read by hand from each law's saved text (src/data/law-pairs/law-pairs.json): the day a rule
 * itself begins, the contracts it reaches, the date a text says it ends, and what makes a law hard to place, each
 * with the law's own words. Each law carries the SHA-256 of the copy it was read from, so tests/law-pairs.test.ts asks
 * for a new reading when the dataset saves a new text.
 *
 * Two of the rules are under a court order. The orders stand with the other court papers in when-broken.ts, each with
 * the day it was last looked for (COURTS_READ_ON). This is not a list of every case, and nothing here says whether a law
 * is enforced.
 */
import file from '../data/law-pairs/law-pairs.json';
import { atlasMapSvg, type MapTile } from './atlas-map';
import { getBills, stepOf, type Bill } from './bills';
import { formatDate } from './data';
import { toCsv } from './drug-groups';
import { BUILD_DAY } from './freshness';
import { listWords } from './hc-records';
import { getLaws, lawsPath, type Law, type LawKind, type LawsData } from './laws';
import type { MapCard } from './state-map';
import { STATES } from './states';
import { COURTS_READ_ON, orderAgainst, type Order } from './when-broken';

export const PAIRS_PATH = '/laws/delivery-and-payment/';
export const PAIRS_CSV = '/data/340b-delivery-and-payment-rules.csv';

/** The two rules, each with the dataset's kind it stands for. */
export const RULES = { delivery: 'contract-pharmacy', payment: 'payer-nondiscrimination' } as const satisfies Record<string, LawKind>;
export type Rule = keyof typeof RULES;

/** The law's own words, and where in it they stand. */
interface Words {
  words: string;
  at: string;
}
/** When the rule begins, where the text says more than the table's two dates: a day, or how the day is set. */
interface Begins extends Words {
  day?: string;
  say?: string;
}
/** The contracts a payment rule reaches: those made on or after a day, or after it. */
interface Contracts extends Words {
  day: string;
  after: boolean;
}
/** Why a law was hard to place, how it was placed, and the tag it carries in the table of states, if any. */
export interface Hard extends Words {
  placed: string;
  why: string;
  tag?: string;
  /** True when a later law of the state keeps the limit, so the tag stands although the state has more than one law. */
  kept?: boolean;
  /** The end of the same list, where the words name its first item. */
  more?: string;
}
/** The tag of a rule under a court order, in the table of states. */
export const COURT_TAG = 'Court order';
/** An end date in the law's text: of a whole rule, of a part of one, or of an older copy that another law carries on. */
export interface Ends extends Words {
  day: string;
  scope: 'rule' | 'part' | 'replaced';
  what: string;
  /** More of the same sentence, where the words name a list and the rule is one item of it. */
  more?: string;
}
interface Row {
  id: string;
  text: string;
  more: string;
  begins?: Begins;
  contracts?: Contracts;
  hard?: Hard;
  ends?: Ends;
  /** From when-broken.ts, not from this file. */
  court?: Order;
}
const document = file as unknown as { read: string; laws: Row[]; neither: Record<string, string> };
/** The day the laws were read for this page, as an ISO date. */
export const READ_ON = document.read;
export { COURTS_READ_ON };

/** A law of one of the two kinds, with what was read in its text. */
export interface PairLaw {
  law: Law;
  name: string;
  read: Row;
}
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const nameOf = new Map(STATES.map((s) => [s.code, s.name]));
/** A state's name inside a sentence. */
export const inWords = (code: string): string => (code === 'DC' ? 'the District of Columbia' : (nameOf.get(code) ?? code));
export const namesOf = (places: readonly { code: string }[]): string => listWords(places.map((p) => inWords(p.code)));

/** The laws of the two kinds, in the order of the table. It stops the build when the file and the laws table disagree. */
export function pairLaws(data: LawsData = getLaws()): PairLaw[] {
  const rows = new Map(document.laws.map((r) => [r.id, r]));
  const stop = (id: string, what: string): never => {
    throw new Error(`Delivery and payment rules: ${id} ${what}`);
  };
  if (rows.size !== document.laws.length) stop('a law', 'has two rows');
  const of = data.laws.filter((l) => Object.values(RULES).some((k) => l.kinds.includes(k)));
  const ids = new Set(of.map((l) => l.lawId));
  for (const id of rows.keys()) if (!ids.has(id)) stop(id, 'is not a law of either kind in the laws table');
  return of.map((law) => {
    const own = rows.get(law.lawId) ?? stop(law.lawId, 'has not been read');
    const court = orderAgainst(law.lawId);
    const read: Row = court ? { ...own, court } : own;
    for (const part of [read.begins, read.contracts, read.hard, read.ends]) {
      if (part && (part.words.trim() === '' || part.at.trim() === '')) stop(law.lawId, 'has a reading with no words or no section');
    }
    for (const day of [read.begins?.day, read.contracts?.day, read.ends?.day]) if (day !== undefined && !DAY.test(day)) stop(law.lawId, `has "${day}" where a date belongs`);
    return { law, name: nameOf.get(law.state)!, read };
  });
}

/** How exactly the start of a rule is known. */
export type Basis = 'rule' | 'act' | 'signed' | 'session';
export const BASIS_SAYS: Record<Basis, string> = {
  rule: 'the day the rule begins, in the words of the law',
  act: 'the day the act took effect',
  signed: 'the day it was signed; the saved page prints no start date',
  session: 'the year of the session; the saved page prints no date',
};
export interface Start {
  /** The day (ISO), or the year of the session where no day is printed. */
  day: string;
  basis: Basis;
  /** As the page prints it: "1 July 2021", "Signed 7 October 2023", "2023 session". */
  text: string;
  /** What to know beside it: the contracts the rule reaches, or that no start date is printed. */
  sub: string;
}

/** When a law's rule begins: the day in the rule, else the day the act took effect, else the day it was signed, else its session. */
export function startOf({ law, read }: PairLaw): Start {
  const { begins, contracts } = read;
  const basis: Basis = begins?.day ? 'rule' : law.effectiveDate ? 'act' : law.signedDate ? 'signed' : 'session';
  const day = { rule: begins?.day ?? '', act: law.effectiveDate, signed: law.signedDate, session: law.sessionYear }[basis];
  const text = basis === 'session' ? `${day} session` : basis === 'signed' ? `Signed ${formatDate(day)}` : formatDate(day);
  const reach = contracts ? (contracts.after ? `For contracts made after ${formatDate(contracts.day)}` : contracts.day === day ? 'For contracts made from that day' : `For contracts from ${formatDate(contracts.day)}`) : '';
  const none = (basis === 'signed' || basis === 'session') && !contracts ? 'No start date on the page we saved' : '';
  return { day, basis, text, sub: begins?.say ?? (reach || none) };
}

/** Whether the text ties the rule to contracts made, renewed or changed from a certain day. */
export const byContract = ({ read }: PairLaw): boolean => read.contracts !== undefined || /contracts/.test(read.begins?.say ?? '');

/** One rule of one state: its first law of the kind, when that began, and every law of the kind. */
export interface StateRule {
  first: PairLaw;
  start: Start;
  laws: readonly PairLaw[];
  /** The whole rule's end date, where the text has one (ISO). */
  ends: string;
  /** True once that day has come: the rule is then shown as ended, and the state no longer counts as having it. */
  over: boolean;
  /** The tag for a rule that covers less than its name says. */
  tag: string;
  /** The day of a court order against enforcing the rule (ISO), where one is known. */
  court: string;
}
export type Standing = 'both' | 'payment' | 'delivery' | 'neither';
export const STANDINGS: Record<Standing, string> = { both: 'Both', payment: 'Payment only', delivery: 'Delivery only', neither: 'Neither listed' };
export interface Place {
  code: string;
  name: string;
  delivery: StateRule | null;
  payment: StateRule | null;
  standing: Standing;
  /** The state's laws page, where it has a law of any kind. */
  href: string;
}

/** The rule a court order is about: an act can hold both rules, and the order one of them. */
const courtRule = (l: PairLaw): Rule | null => (l.read.court ? (l.read.court.placed === 'Payment rule' ? 'payment' : 'delivery') : null);

const order = (a: PairLaw, b: PairLaw): number => {
  const key = (l: PairLaw): string => `${l.law.sessionYear} ${l.read.begins?.day || l.law.effectiveDate || l.law.signedDate || '9999'} ${l.law.lawId}`;
  return key(a).localeCompare(key(b), 'en');
};

/** The 50 states and the District of Columbia, A to Z, each with its two rules as they stand on `today`. */
export function places(data: LawsData = getLaws(), today: string = BUILD_DAY): Place[] {
  const laws = pairLaws(data);
  const withAny = new Set(data.laws.map((l) => l.state));
  const ruleOf = (code: string, rule: Rule): StateRule | null => {
    const own = laws.filter((l) => l.law.state === code && l.law.kinds.includes(RULES[rule])).sort(order);
    const first = own[0];
    if (!first) return null;
    // An end date lapses the rule only where every law that carries it ends.
    const ending = own.map((l) => (l.read.ends?.scope === 'rule' ? l.read.ends.day : ''));
    const ends = ending.every(Boolean) ? ending.sort().at(-1)! : '';
    return { first, start: startOf(first), laws: own, ends, over: ends !== '' && ends <= today, tag: own.length === 1 || first.read.hard?.kept ? (first.read.hard?.tag ?? '') : '', court: own.find((l) => courtRule(l) === rule)?.read.court?.day ?? '' };
  };
  return [...STATES]
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))
    .map(({ code, name }) => {
      const [delivery, payment] = [ruleOf(code, 'delivery'), ruleOf(code, 'payment')];
      const [delivers, pays] = [delivery !== null && !delivery.over, payment !== null && !payment.over];
      const standing: Standing = delivers && pays ? 'both' : pays ? 'payment' : delivers ? 'delivery' : 'neither';
      return { code, name, delivery, payment, standing, href: withAny.has(code) ? lawsPath(code) : '' };
    });
}

export const standingOf = (all: readonly Place[], standing: Standing): Place[] => all.filter((p) => p.standing === standing);

/** The session year of a state's first law of a rule. */
const yearOf = (rule: StateRule): number => Number(rule.first.law.sessionYear);
/** The session year in which a state had both rules for the first time. */
export const bothSince = (p: Place): number => Math.max(yearOf(p.delivery!), yearOf(p.payment!));

export interface YearRow {
  year: number;
  payment: Place[];
  delivery: Place[];
  /** States with both rules passed by the end of the year's session, and those that got there that year. */
  both: number;
  newBoth: Place[];
}
/** Year by year: the states that passed their first law of each rule, and how many had both. */
export function byYear(all: readonly Place[]): YearRow[] {
  const years = all.flatMap((p) => [p.payment, p.delivery].filter((r): r is StateRule => r !== null).map(yearOf));
  const both = all.filter((p) => p.payment && p.delivery);
  const rows: YearRow[] = [];
  for (let year = Math.min(...years); year <= Math.max(...years); year += 1) {
    rows.push({
      year,
      payment: all.filter((p) => p.payment && yearOf(p.payment) === year),
      delivery: all.filter((p) => p.delivery && yearOf(p.delivery) === year),
      both: both.filter((p) => bothSince(p) <= year).length,
      newBoth: both.filter((p) => bothSince(p) === year),
    });
  }
  return rows;
}

/** The laws with an end date in their text, the earliest first. */
export const endingLaws = (data: LawsData = getLaws()): (PairLaw & { ends: Ends })[] =>
  pairLaws(data)
    .filter((l) => l.read.ends)
    .map((l) => ({ ...l, ends: l.read.ends! }))
    .sort((a, b) => a.ends.day.localeCompare(b.ends.day));

/** The bills of 2025 and 2026 that would have taken the end date out of Minnesota's delivery rule, by what each says in the bills table. */
const MINNESOTA_BILLS = ['HF 2703', 'HF 3609', 'SF 2959', 'SF 3769', 'SF 4365'];
/** What became of those bills: how many there were, and the one that got furthest. Null once one of them is law, or the bills table no longer holds them. */
export function endDateBills(): { bills: readonly Bill[]; furthest: Bill } | null {
  const bills = getBills().bills.filter((b) => b.place === 'MN' && b.session === '2025-2026 Regular Session' && MINNESOTA_BILLS.includes(b.bill));
  const furthest = [...bills].sort((a, b) => stepOf(b) - stepOf(a))[0];
  return bills.length === MINNESOTA_BILLS.length && furthest && stepOf(furthest) < 5 ? { bills, furthest } : null;
}

/** The laws that were hard to place, by state: those that cover less or left a question, and those under a court order. */
export const hardLaws = (data: LawsData = getLaws()): (PairLaw & { hard: Hard })[] =>
  pairLaws(data)
    .filter((l) => l.read.hard || l.read.court)
    .map((l) => {
      if (l.read.hard && l.read.court) throw new Error(`Delivery and payment rules: ${l.law.lawId} is hard to place for two reasons, and the page has one row for it`);
      return { ...l, hard: l.read.hard ?? l.read.court! };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));

export const NOTHING_FOUND = 'Our search found no state law that names the program.';
/**
 * What ClinX knows of a state with neither rule. It stops the build when a state that has a law of another kind, or
 * one that was found and left out, has no sentence, or when a sentence is about a state that has one of the two rules.
 */
export function neitherSays(all: readonly Place[], data: LawsData = getLaws()): { place: Place; say: string }[] {
  const none = standingOf(all, 'neither');
  const codes = new Set(none.map((p) => p.code));
  for (const code of Object.keys(document.neither)) if (!codes.has(code)) throw new Error(`Delivery and payment rules: ${code} has one of the two rules, so it is not among the states with neither`);
  const known = new Set([...data.laws.map((l) => l.state), ...data.notListed.map((l) => l.state)]);
  return none.map((place) => {
    const say = document.neither[place.code];
    if (say === undefined && known.has(place.code)) throw new Error(`Delivery and payment rules: nothing says what is known of ${place.code}`);
    return { place, say: say ?? NOTHING_FOUND };
  });
}

/** A law's entry on its state's laws page, which links to the official text and the saved copy. */
export const entryPath = (l: PairLaw): string => `${lawsPath(l.law.state)}#${l.law.lawId}`;
/** What a law is called beside its state's name: its bill and the year. */
export const billLabel = (l: PairLaw): string => `${l.law.bill || l.law.citation || l.law.act} (${l.law.sessionYear})`;

// ---------- The map ----------

const TONES: Record<Standing, Pick<MapTile, 'tone' | 'shade'>> = {
  both: { tone: 'has' },
  payment: { tone: 'has', shade: 'lines' },
  delivery: { tone: 'has', shade: 'dots' },
  neither: { tone: 'none' },
};
/** A state whose delivery rule a court has blocked for some drug makers is striped, whatever else it has: the rule may give no protection there. */
const BLOCKED = { tone: 'has', shade: 'stripes' } as const;
const blocked = (p: Place): boolean => Boolean(p.delivery?.court) && !p.delivery!.over;
const BLOCKED_SAYS = 'a court has blocked the delivery rule for some drug makers';
type KeyEntry = Pick<MapTile, 'tone' | 'shade'> & { label: string };
const KEY: readonly KeyEntry[] = [
  { ...TONES.both, label: 'Both rules' },
  { ...TONES.payment, label: 'Payment rule only' },
  { ...TONES.delivery, label: 'Delivery rule only' },
  { ...TONES.neither, label: 'Neither listed' },
];
/** The map's key: the stripes stand in it only while a state has them. */
export const mapKey = (all: readonly Place[]): readonly KeyEntry[] => (all.some(blocked) ? [{ ...BLOCKED, label: 'Delivery rule blocked by a court for some drug makers' }, ...KEY] : KEY);
const SAYS: Record<Standing, string> = { both: 'Both rules', payment: 'Payment rule only', delivery: 'Delivery rule only', neither: 'Neither rule listed' };
/** A rule's start inside a sentence: "from 1 July 2021", "signed 7 October 2023", "passed in the 2023 session". */
const startWords = (s: Start): string => (s.basis === 'signed' ? s.text.replace('Signed', 'signed') : s.basis === 'session' ? `passed in the ${s.text}` : `from ${s.text}`);
const cardNote = (p: Place): string => {
  const say = (name: string, rule: StateRule | null) => rule && `${name} rule ${startWords(rule.start)}${rule.court ? ', under a court order' : ''}.`;
  const bits = [say('Delivery', p.delivery), say('Payment', p.payment)].filter(Boolean);
  return bits.length > 0 ? bits.join(' ') : 'Neither rule is in our table.';
};
export const pairCards = (all: readonly Place[]): MapCard[] => all.map((p) => ({ code: p.code, name: p.name, note: cardNote(p) }));
export function pairMapSvg(all: readonly Place[], id: string): string {
  const by = new Map(all.map((p) => [p.code, p]));
  const striped = all.filter(blocked);
  return atlasMapSvg({
    id,
    title: 'Which 340B rules each state has',
    desc: `A map of the 50 states and the District of Columbia. Both rules: ${namesOf(standingOf(all, 'both'))}. Delivery rule only: ${namesOf(standingOf(all, 'delivery'))}. Neither listed: ${namesOf(standingOf(all, 'neither'))}. The rest have a payment rule only.${striped.length > 0 ? ` Striped, because ${BLOCKED_SAYS}: ${namesOf(striped)}.` : ''}`,
    tile: (s) => {
      const p = by.get(s.code)!;
      // A state with no law of any kind has no page to open.
      const ink = blocked(p) ? BLOCKED : TONES[p.standing];
      return p.href ? { ...ink, href: p.href, label: blocked(p) ? `${SAYS[p.standing]}, but ${BLOCKED_SAYS}` : SAYS[p.standing], card: true } : { ...ink, card: true };
    },
  });
}

// ---------- The file ----------

const lawIds = (rule: StateRule | null): string => rule?.laws.map((l) => l.law.lawId).join('|') ?? '';
const otherEnds = (p: Place): string => {
  const own = new Map([...(p.delivery?.laws ?? []), ...(p.payment?.laws ?? [])].map((l) => [l.law.lawId, l]));
  return [...own.values()].filter((l) => l.read.ends && l.read.ends.scope !== 'rule').map((l) => `${l.read.ends!.day}: ${l.read.ends!.scope === 'part' ? 'part of the payment rule' : 'an older copy of the payment rule'} (${l.law.lawId})`).join('|');
};
/** The columns of the file, each with what it holds. */
export const CSV_COLUMNS: ReadonlyArray<{ key: string; holds: string; value: (p: Place) => string }> = [
  { key: 'state', holds: 'The two letters of the state.', value: (p) => p.code },
  { key: 'state_name', holds: "The state's name.", value: (p) => p.name },
  { key: 'rules', holds: '"both", "payment only", "delivery only" or "neither listed". "Neither listed" does not mean that the state has none.', value: (p) => STANDINGS[p.standing].toLowerCase() },
  { key: 'delivery_since', holds: 'When the delivery rule began: a day, or a year where the saved page prints no day. Blank where none is listed.', value: (p) => p.delivery?.start.day ?? '' },
  { key: 'delivery_since_is', holds: 'What that date is.', value: (p) => (p.delivery ? BASIS_SAYS[p.delivery.start.basis] : '') },
  { key: 'delivery_ends', holds: 'The day the whole rule ends, where its text gives one.', value: (p) => p.delivery?.ends ?? '' },
  { key: 'delivery_laws', holds: 'The laws with the rule, the first one first, by their names in state-laws.csv, with a bar between them.', value: (p) => lawIds(p.delivery) },
  { key: 'payment_since', holds: 'The same as delivery_since, for the payment rule.', value: (p) => p.payment?.start.day ?? '' },
  { key: 'payment_since_is', holds: 'What that date is.', value: (p) => (p.payment ? BASIS_SAYS[p.payment.start.basis] : '') },
  { key: 'payment_contracts', holds: 'The contracts the first payment law reaches, where its text gives a day.', value: (p) => (p.payment && byContract(p.payment.first) ? p.payment.start.sub : '') },
  { key: 'payment_laws', holds: 'The laws with the rule, as in delivery_laws.', value: (p) => lawIds(p.payment) },
  { key: 'other_end_dates', holds: 'End dates in the text of these laws that do not end a whole rule: the day, what ends, and the law.', value: (p) => otherEnds(p) },
  { key: 'court_order', holds: `A court order that we know of against enforcing the delivery rule: its day. It covers those who sued. Looked for on ${formatDate(COURTS_READ_ON)}. A blank does not mean that there is none.`, value: (p) => p.delivery?.court ?? '' },
  { key: 'covers_less', holds: 'A limit that leaves out much of what the rule covers elsewhere, where we marked one.', value: (p) => [p.delivery?.tag, p.payment?.tag].filter(Boolean).join('|') },
];
export const pairsCsv = (): string =>
  toCsv(
    CSV_COLUMNS.map((c) => c.key),
    places().map((p) => CSV_COLUMNS.map((c) => c.value(p))),
  );
