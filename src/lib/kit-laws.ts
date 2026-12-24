/**
 * Laws as the entries of a kit list of documents (KEntries), for a state's laws page, and the side
 * panel the laws pages share. Each entry carries the law's bill or act number, its name, what it does,
 * who it applies to, its kind, its dates, the passage that names the program, and the official pages.
 * A law's limits run to a paragraph, so the page sets them in a table (limitRows); who can act when
 * a law is broken has a part of its own (kit-when-broken.ts). Everything
 * comes from the dataset's laws table (laws.ts).
 */
import { BILLS_HOME, CONGRESS, billsPath } from './bills';
import { FAMILY_HOME } from './bill-family';
import { formatDate } from './data';
import type { Cell, Entry, LinkRow, Source } from './kit';
import { listWords } from './hc-records';
import { PAIRS_PATH, places } from './law-pairs';
import { KIND_PAGES, LAWS_HOME, checkSentence, kindCounts, kindPath, lawName, lawsDay, ownerOf, type Law, type LawKind, type LawsData } from './laws';
import { numberWord, numberWordCap } from './site';
import { stateName } from './states';
import { BROKEN_PATH, brokenId, whenBroken, type Broken } from './when-broken';

const pdf = (form: string): string => (form.includes('pdf') ? ' (PDF)' : '');
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** The laws table as a source, with the latest day any law in it was read. */
export function lawsSource(data: LawsData): Source {
  return { href: '/data/#filings', label: 'The state laws table (state-laws.csv)', date: formatDate(lawsDay(data)) };
}

/**
 * What a law of each kind does, in the words of the table's own list of kinds: in full the first time, then short.
 * "One" is the verb for one law, "several" for more than one.
 */
interface KindWords { one: string; several: string; first: string; again: string }
const DOES: Partial<Record<LawKind, KindWords>> = {
  'contract-pharmacy': { one: 'limits', several: 'limit', first: 'what drug makers may do about 340B drugs for contract pharmacies', again: 'drug makers' },
  'payer-nondiscrimination': { one: 'limits', several: 'limit', first: 'what insurers, pharmacy benefit managers (PBMs) or other payers may do to a 340B clinic, hospital or pharmacy', again: 'payers' },
  reporting: { one: 'calls for', several: 'call for', first: '340B figures to be reported or published', again: '340B reports' },
  medicaid: { one: 'sets', several: 'set', first: 'rules for 340B drugs in Medicaid', again: 'Medicaid rules' },
  'use-of-savings': { one: 'says', several: 'say', first: 'how 340B savings are to be used', again: 'how savings are used' },
  study: { one: 'orders', several: 'order', first: 'a study or a one-time report on 340B', again: 'a study' },
};

/** The name of an act that has one, for a sentence. A code citation or a public act's number is no name: it stands with the law below. */
function actName(law: Law): string | undefined {
  const name = lawName(law);
  if (!/\bAct\b/.test(name) || /^(Public Act|Acts?)\b/.test(name) || /[,;]/.test(name)) return undefined;
  return `The ${name}${name.includes(law.sessionYear) ? '' : ` (${law.sessionYear})`}`;
}

/** The laws on drug makers that a court has ruled against in an order that is reported to be on hold. The orders that stand come with `places`. */
export const heldRulings = (data: LawsData): Broken[] => whenBroken(data).filter((b) => b.letter?.maker !== undefined && b.standing?.kind === 'hold');

/**
 * A state's laws in words, for the head of its page: how many this table has, then what each does, by name where it
 * has one and else by its session. Laws of the same kinds share a sentence. The words are the kinds' own and no more:
 * who a law reaches and what it leaves out stand with the law. Last comes a court order, a ruling or an end date that
 * we know of for the law on contract pharmacies, so the head does not promise more than the law gives today. `brief`
 * is that last part in a short line, for the page's description.
 */
export function lawsInWords(data: LawsData, code: string): { count: string; laws: string; limits: string; brief: string } {
  const own = data.laws.filter((l) => l.state === code);
  const groups = new Map<string, Law[]>();
  for (const law of own) {
    const key = (Object.keys(DOES) as LawKind[]).filter((k) => law.kinds.includes(k)).join(' ');
    groups.set(key, [...(groups.get(key) ?? []), law]);
  }
  const said = new Set<LawKind>();
  const years = new Set<string>();
  const laws = [...groups.values()].map((group) => {
    const several = group.length > 1;
    const sessions = [...new Set(group.map((l) => l.sessionYear))];
    const named = several ? undefined : actName(group[0]!);
    const who = several
      ? `${numberWordCap(group.length)} ${sessions.length === 1 ? `${sessions[0]!} laws` : `laws (${listWords(sessions)})`}`
      : (named ?? `${years.has(sessions[0]!) ? 'Another' : 'A'} ${sessions[0]!} law`);
    for (const y of sessions) years.add(y);
    const kinds = (Object.keys(DOES) as LawKind[]).filter((kind) => group[0]!.kinds.includes(kind));
    const again = kinds.length > 0 && said.has(kinds[0]!) ? 'also ' : '';
    // Two limits in one law share the verb: "limits what drug makers may do ... and what insurers ... may do".
    const byVerb = new Map<string, string[]>();
    for (const kind of kinds) {
      const words = DOES[kind]!;
      const verb = several ? words.several : words.one;
      byVerb.set(verb, [...(byVerb.get(verb) ?? []), said.has(kind) ? words.again : words.first]);
      said.add(kind);
    }
    const does = [...byVerb].map(([verb, objects]) => `${verb} ${objects.join(' and ')}`);
    if (does.length === 0) return `${who} ${several ? 'name' : 'names'} 340B for another purpose, set out below.`;
    const [last, ...before] = [...does].reverse();
    const comma = byVerb.size > 1 && [...byVerb.values()].some((objects) => objects.length > 1) ? ',' : '';
    return `${who} ${again}${before.length === 0 ? last! : `${before.reverse().join(', ')}${comma} and ${last!}`}.`;
  });
  const delivery = places(data).find((p) => p.code === code)?.delivery;
  const held = heldRulings(data).find((b) => b.law.state === code);
  const ends = delivery?.ends ? [`Its contract pharmacy law ${delivery.over ? 'ended' : 'ends'} on ${formatDate(delivery.ends)}.`] : [];
  const limits = [
    ...(delivery?.court ? ['A federal court has told the state not to enforce its contract pharmacy law against some drug makers.'] : []),
    ...(held ? [`A federal court ruled against its contract pharmacy law for some drug makers in ${formatDate(held.standing!.day).replace(/^\d+ /, '')}, and that order is reported to be on hold.`] : []),
    ...ends,
  ];
  const brief = [
    ...(delivery?.court ? ['A court has blocked its contract pharmacy law for some drug makers.'] : []),
    ...(held ? ['A court blocked its contract pharmacy law for some drug makers, and that order is reported to be on hold.'] : []),
    ...ends,
  ];
  return { count: `${stateName(code)} has ${numberWord(own.length)} 340B ${own.length === 1 ? 'law' : 'laws'} in this table.`, laws: laws.join(' '), limits: limits.join(' '), brief: brief.join(' ') };
}

/**
 * The heading of a law's entry: its bill, else its act, else its place in the code, leaving out the one
 * that is already its name. A law known by its act alone is headed by its session.
 */
export function lawCite(law: Law): string {
  const name = lawName(law);
  return [law.bill, law.act, law.citation].find((n) => n !== '' && n !== name) ?? `${law.sessionYear} session`;
}

/** The facts of one law, each said once: what is already its heading or its name is left out. */
export function lawFacts(law: Law, kindLabels: ReadonlyMap<LawKind, string>): { label: string; value: string }[] {
  const shown = new Set([lawName(law), lawCite(law)]);
  const facts = [
    { label: 'Applies to', value: law.binds },
    { label: 'Kind of law', value: law.kinds.map((k) => kindLabels.get(k) ?? k).join(', ') },
  ];
  const act = law.act && !shown.has(law.act) ? law.act : '';
  const code = law.citation && !shown.has(law.citation) ? law.citation : '';
  if (act || code) facts.push({ label: act && code ? 'Act and code' : act ? 'Act' : 'In the code', value: [act, code].filter(Boolean).join('; ') });
  const dates = [`${law.sessionYear} session`];
  if (law.signedDate) dates.push(`signed ${formatDate(law.signedDate)}`);
  // An act in effect from its passage can be signed later; said in one line, the two dates need the word.
  if (law.effectiveDate) dates.push(`in effect ${formatDate(law.effectiveDate)}${law.signedDate && law.effectiveDate < law.signedDate ? ', before it was signed' : ''}`);
  facts.push({ label: dates.length > 1 ? 'Session and dates' : 'Session', value: dates.length > 1 ? dates.join('; ') : law.sessionYear });
  return facts;
}

/** A state's laws as entries, in the order of the table: oldest session first. `today` dates the line on when the text was last checked. */
export function lawEntries(laws: readonly Law[], data: LawsData, today: string): Entry[] {
  const kindLabels = new Map(data.kinds.map((k) => [k.kind, k.label]));
  return laws.map((law) => {
    const links = [{ href: law.sourceUrl, label: `Read the law, ${ownerOf(data, law.state, law.sourceUrl)}${pdf(law.sourceForm)}` }];
    if (law.moreUrl) links.push({ href: law.moreUrl, label: `Related official page, ${ownerOf(data, law.state, law.moreUrl)}` });
    links.push({ href: `#${brokenId(law.lawId)}`, label: 'Who can act when it is broken' });
    return {
      id: law.lawId,
      cite: lawCite(law),
      title: lawName(law),
      ours: law.summary,
      facts: lawFacts(law, kindLabels),
      passage: { summary: 'Where it names the program', text: law.quote, meta: `From the law’s text. ${checkSentence(law, today)}`, open: true },
      links,
    };
  });
}

/** A law as the first cell of a table's row: its number, its name under it, and a link up to its entry. */
export function lawCell(law: Law): Cell {
  return { text: lawCite(law), href: `#${law.lawId}`, sub: lawName(law) };
}

/** What a link to a law is called where only its state is shown: two acts can stand on the same section, so the session tells them apart. */
export function lawLinkLabel(law: Law): string {
  return `${stateName(law.state)}, ${lawName(law)}, ${law.sessionYear} session`;
}

/** What the table holds for a law with no limit on record. It does not say that the law has none. */
export const NOT_NOTED = 'Not noted';

/** Each law's limits, word for word from the table. */
export function limitRows(laws: readonly Law[]): Record<string, Cell>[] {
  return laws.map((law) => ({ law: lawCell(law), limits: law.limits || NOT_NOTED }));
}

/**
 * The kinds of law as rows of links, each with what a law of the kind does and how many there are. A list
 * that leaves kinds out (`keep`) says a kind in the words that stand alone, not "the kinds above".
 */
export function kindRows(data: LawsData, keep?: (kind: LawKind) => boolean): LinkRow[] {
  return kindCounts(data)
    .filter((k) => !keep || keep(k.kind))
    .map((k) => ({ href: kindPath(k.kind), title: k.label, say: (keep && KIND_PAGES[k.kind].opening) || k.description, meta: plural(k.laws, 'law', 'laws') }));
}

/** The side panel's list of the 340B bills and laws pages, the same on every laws page. `here` is the page it is on. */
export function billsAndLawsLinks(here: string): { href: string; label: string; current: boolean }[] {
  return [
    { href: LAWS_HOME, label: 'All state laws' },
    { href: PAIRS_PATH, label: 'Delivery and payment rules' },
    { href: BROKEN_PATH, label: 'When a law is broken' },
    { href: BILLS_HOME, label: 'All 340B bills' },
    { href: billsPath(CONGRESS), label: 'Bills in Congress' },
    { href: FAMILY_HOME, label: 'Bill family tree' },
  ].map((l) => ({ ...l, current: l.href === here }));
}
