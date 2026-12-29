/**
 * Bills as the entries of a kit list of documents (KEntries), for a place's bills page. Each entry
 * carries the bill's number, what it is to the program, its official title, the sentence on it, how
 * far it has got, what it covers, its latest step in the legislature's own words, the passage that
 * names 340B, and where to read it. The heading of an entry is the bill's number; the title sits
 * under it, marked as the source's words. Everything comes from the bills table (bills.ts).
 */
import { formatDate } from './data';
import type { Entry, Tag, TagMeaning } from './kit';
import { DID_NOT_PASS, hostOf, isFinished, namedInWords, sessionOver, stepOf, type Bill, type BillsData } from './bills';
import { numberWord, numberWordCap } from './site';
import type { LawKind } from './laws';

/** The tags of a finished bill: it became law, it did not pass, it was vetoed, or its session ended first. */
const BECAME_LAW: Tag = { label: 'Became law', tone: 'ok' };
const FAILED: Tag = { label: 'Did not pass', tone: 'warn' };
const VETOED: Tag = { label: 'Vetoed', tone: 'warn' };
const SESSION_ENDED: Tag = { label: 'Session ended' };

/** True where every bill in the list is finished and at least one did not become law: the page speaks of them in the past. */
export function allOver(data: BillsData, bills: readonly Bill[]): boolean {
  return bills.every((b) => isFinished(data, b)) && bills.some((b) => stepOf(b) !== 5);
}

/**
 * What became of a place's bills, for the first lines of its page: how many became law, how many are
 * still in progress and how many did neither, with the end of the session where all of them are finished.
 * Empty where every bill is still in progress.
 */
export function outcome(data: BillsData, bills: readonly Bill[]): string {
  const laws = bills.filter((b) => stepOf(b) === 5).length;
  const open = bills.filter((b) => !isFinished(data, b)).length;
  const dead = bills.length - laws - open;
  const one = bills.length === 1;
  if (dead === 0) return laws === 0 ? '' : `${one ? 'It' : numberWordCap(laws)} became law.`;
  const failed = `${numberWord(dead)} did not become law`;
  if (open > 0) {
    const going = `${numberWord(open)} ${open === 1 ? 'is' : 'are'} still in progress`;
    return laws > 0 ? `${numberWordCap(laws)} became law, ${going} and ${failed}.` : `${numberWordCap(open)} ${open === 1 ? 'is' : 'are'} still in progress and ${failed}.`;
  }
  const ends = [...new Map(bills.map((b) => [b.session, b.sessionEnd])).values()];
  const ended = ends.some((day) => day >= data.retrieved) ? '' : ends.length === 1 ? `, and the session ended on ${formatDate(ends[0]!)}` : `, and ${ends.length === 2 ? 'both' : `all ${numberWord(ends.length)}`} sessions have ended`;
  if (laws > 0) return `${numberWordCap(laws)} became law. The ${dead === 1 ? 'other' : 'others'} did not${ended}.`;
  return `${one ? 'It did not become law' : bills.length === 2 ? 'Neither became law' : 'None became law'}${ended}.`;
}

/** "2026-03-24 Motion failed" -> "24 March 2026: Motion failed". */
const dated = (value: string): string => {
  const match = /^(\d{4}-\d{2}-\d{2})\s+(.*)$/.exec(value);
  return match ? `${formatDate(match[1]!)}: ${match[2]}` : value;
};
/** Some legislatures start a step with its own date ("06/27/2025 Signed by Governor"); the entry already gives it. */
const undated = (action: string, iso: string): string => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})\s+(.+)$/.exec(action);
  return match && iso === `${match[3]}-${match[1]}-${match[2]}` ? match[4]! : action;
};
const pdf = (url: string): string => (/\.pdf(?:$|\?)/i.test(url) ? ' (PDF)' : '');

/** `session` names the bill's session after how far it has got ("Introduced, 16 March 2026, in the 2026 Regular Session"), for a page that lists more than one session. */
export function billEntries(bills: readonly Bill[], data: BillsData, kindLabels: ReadonlyMap<LawKind, string>, options: { session?: boolean } = {}): Entry[] {
  return bills.map((bill) => {
    const over = sessionOver(data, bill);
    // Each session numbers its bills from 1 again, so a number can stand twice on a page.
    const twice = data.bills.some((b) => b !== bill && b.place === bill.place && b.bill === bill.bill);
    const tags: Tag[] = [bill.role ? { label: data.roleLabels.get(bill.role)!, tone: 'accent' } : { label: namedInWords(bill) }];
    if (bill.stage === 'Became law') tags.push(BECAME_LAW);
    else if (bill.stage === DID_NOT_PASS) tags.push(FAILED);
    else if (bill.stage === 'Vetoed') tags.push(VETOED);
    else if (over) tags.push(SESSION_ENDED);

    const facts: { label: string; value: string }[] = [];
    if (bill.stage) facts.push({ label: 'How far it has got', value: `${bill.stage}${bill.stageDate ? `, ${formatDate(bill.stageDate)}` : ''}${options.session ? `, in the ${bill.session}` : ''}` });
    // The kind "other" alone tells a reader nothing, so a bill whose only kind it is has no line for it.
    if (bill.kinds.some((k) => k !== 'other')) facts.push({ label: 'What it covers', value: bill.kinds.map((k) => kindLabels.get(k) ?? k).join(', ') });
    if (bill.latestAction) facts.push({ label: 'Latest step', value: `${bill.latestActionDate ? `${formatDate(bill.latestActionDate)}: ` : ''}${undated(bill.latestAction, bill.latestActionDate)}` });
    // A failed vote that is also the latest step is said once, as the latest step.
    const latest = facts.find((f) => f.label === 'Latest step')?.value;
    if (bill.failedVote && dated(bill.failedVote) !== latest) facts.push({ label: 'Failed vote', value: dated(bill.failedVote) });
    if (bill.law) facts.push({ label: 'Became', value: bill.law });
    const others = bill.cosponsors ?? 0;
    // The day a bill was introduced is already its stage while that is as far as it has got.
    const introduced = bill.introducedDate && !(bill.stage === 'Introduced' && bill.stageDate === bill.introducedDate) ? formatDate(bill.introducedDate) : '';
    if (bill.sponsor) facts.push({ label: 'Sponsor', value: `${bill.sponsor}${others > 0 ? `, with ${others} ${others === 1 ? 'cosponsor' : 'cosponsors'}` : ''}${introduced ? `; introduced ${introduced}` : ''}` });
    else if (introduced) facts.push({ label: 'Introduced', value: introduced });
    facts.push({ label: 'Last checked', value: formatDate(bill.retrieved) });

    const links = [{ href: bill.billUrl, label: `Bill page, ${hostOf(bill.billUrl)}` }];
    if (bill.textUrl && bill.textUrl !== bill.billUrl) links.push({ href: bill.textUrl, label: `Read the text, ${hostOf(bill.textUrl)}${pdf(bill.textUrl)}` });

    // The passage is shown where it comes from the bill's text or its official summary; a title is already on the entry.
    const inText = bill.namedIn.includes('text');
    const inEarlier = bill.namedIn.includes('earlier text');
    const showPassage = bill.quote !== '' && (inText || inEarlier || bill.namedIn.includes('summary'));
    const times = bill.textMentions === null ? '' : bill.textMentions === 1 ? ' It names 340B once.' : ` It names 340B ${bill.textMentions} times.`;
    // An amendment is a proposal filed to the bill, not a version of it, so it is named for what it is.
    const earlier = /amendment/i.test(bill.textVersion)
      ? 'From an amendment filed to the bill. The bill’s own newest text does not name 340B.'
      : 'From an earlier version of the bill. The newest version does not name 340B.';
    const from = inText ? `From the bill’s text.${times}` : inEarlier ? earlier : 'From the official summary.';

    return {
      id: bill.billId,
      cite: bill.bill,
      ...(twice ? { of: `of the ${bill.session}` } : {}),
      title: bill.title,
      tags,
      ...(bill.summary ? { ours: bill.summary } : {}),
      facts,
      ...(showPassage ? { passage: { summary: 'Where it names 340B', text: bill.quote, meta: from, open: bill.summary === '' } } : {}),
      links,
    };
  });
}

const ROLE_MEANS: Readonly<Record<string, string>> = {
  main: 'the program is its subject.',
  part: 'one part of it is on the program.',
  mention: 'it names the program in passing.',
};

/**
 * What each tag on a list of bills means, for the list's legend (KTagKey): only the tags the entries
 * carry. A bill nobody has read yet is tagged with where it names the program.
 */
export function billTagKey(entries: readonly Entry[], data: BillsData): TagMeaning[] {
  const shown = new Set(entries.flatMap((e) => e.tags ?? []).map((t) => t.label));
  const key: TagMeaning[] = [];
  for (const [role, label] of data.roleLabels) if (shown.has(label)) key.push({ label, tone: 'accent', means: ROLE_MEANS[role]! });
  // A bill not yet read is tagged with where it names the program; each such tag gets a line too.
  const known = new Set([...data.roleLabels.values(), BECAME_LAW.label, VETOED.label, FAILED.label, SESSION_ENDED.label]);
  for (const label of shown) if (!known.has(label)) key.push({ label, means: 'not yet read for what it would do; the tag says where it names the program.' });
  if (shown.has(BECAME_LAW.label)) key.push({ ...BECAME_LAW, means: 'signed, or law without a signature.' });
  if (shown.has(VETOED.label)) key.push({ ...VETOED, means: 'passed both chambers and was vetoed.' });
  if (shown.has(FAILED.label)) key.push({ ...FAILED, means: 'it failed and will go no further.' });
  if (shown.has(SESSION_ENDED.label)) key.push({ ...SESSION_ENDED, means: 'its session ended before it became law.' });
  return key;
}
