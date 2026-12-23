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
import { PAIRS_PATH } from './law-pairs';
import { KIND_PAGES, LAWS_HOME, checkSentence, kindCounts, kindPath, lawName, lawsDay, ownerOf, type Law, type LawKind, type LawsData } from './laws';
import { stateName } from './states';
import { BROKEN_PATH, brokenId } from './when-broken';

const pdf = (form: string): string => (form.includes('pdf') ? ' (PDF)' : '');
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** The laws table as a source, with the latest day any law in it was read. */
export function lawsSource(data: LawsData): Source {
  return { href: '/data/#filings', label: 'The state laws table (state-laws.csv)', date: formatDate(lawsDay(data)) };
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
