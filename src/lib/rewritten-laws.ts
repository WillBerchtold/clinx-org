/**
 * Whether the words a letter quotes are still the law. Two acts of one state can set the same section: the later one may
 * leave the quoted words as they were, or write them again. The laws table names the sections each act set, so every
 * later act on the quoted section is found here, and each one needs an answer: its own letter quotes the same words, or
 * the words still stand in the section it left (`stands`), or it wrote them again (`rewrittenBy`), and then no letter is made.
 */
import type { Law } from './laws';

export interface QuotedRule {
  at: string;
  words: string;
}
export interface LetterEntry {
  id: string;
  maker?: QuotedRule;
  payer?: QuotedRule;
  /** The later act that wrote the quoted words again. */
  rewrittenBy?: string;
  /** Later acts on the same section that left the quoted words alone, and the saved text of the section after them. */
  stands?: { after: string; file: string; sha256: string }[];
}
type LawRow = Pick<Law, 'lawId' | 'state' | 'sessionYear' | 'effectiveDate' | 'citation' | 'act' | 'limits'>;

/** What stands in front of a section and holds a number of its own: a title, a chapter of a compilation, a year. */
const NAMES = /\b\d+(?:-[A-Z])? (?:V\.S\.A\.|M\.R\.S\.|ILCS \d+\/)|\bNMSA 1978,|\b\d{4} PA \d+,/g;
/** The sections in a citation, without their subsections: "ORS 735.534(2)(h)" gives 735.534. "A to B" gives both ends. */
const SECTION = /\d[A-Za-z\d]*(?:[-.:]\d[A-Za-z\d]*)*/g;
interface Span {
  from: string;
  to: string;
}
export function sectionsIn(citation: string): Span[] {
  const plain = citation.replace(NAMES, ' ').replace(/\((?:[A-Za-z]{1,5}|\d{1,3})\)/g, '').replace(/, subd\. \d+/g, '');
  const found = [...plain.matchAll(SECTION)].map((m) => ({ text: m[0], start: m.index, end: m.index + m[0].length }));
  const spans: Span[] = [];
  for (let i = 0; i < found.length; i++) {
    const next = found[i + 1];
    const range = next !== undefined && plain.slice(found[i]!.end, next.start).trim() === 'to';
    spans.push({ from: found[i]!.text, to: range ? next.text : found[i]!.text });
    if (range) i++;
  }
  return spans;
}
const ends = (section: string): [string, number] => {
  const [, lead, last] = /^(.*?)(\d+)[A-Za-z]*$/.exec(section)!;
  return [lead!, Number(last)];
};
/** True where a section lies in the span, or in the chapter that the span names ("58-29E" holds 58-29E-15). */
function holds({ from, to }: Span, section: string): boolean {
  if (section === from || section === to || (from === to && section.startsWith(`${from}-`))) return true;
  if (from === to) return false;
  const [[lead, first], [leadTo, last], [own, n]] = [ends(from), ends(to), ends(section)];
  return lead === leadTo && lead === own && n >= first && n <= last;
}

/** The sections a passage stands in. A passage named by the act's own section ("HB 1137 of 2019, section 4") stands where the table says the act went. */
const sectionsOf = (rule: QuotedRule, law: LawRow): string[] => (/^[A-Z]+ \d+ of \d{4}, section/.test(rule.at) ? sectionsIn(law.citation) : sectionsIn(rule.at)).flatMap((s) => [s.from, s.to]);
const isLater = (law: LawRow, than: LawRow): boolean =>
  law.state === than.state && (Number(law.sessionYear) > Number(than.sessionYear) || (law.sessionYear === than.sessionYear && law.effectiveDate > than.effectiveDate));
const plainly = (words: string): string => words.replace(/§\s*/g, '§').replace(/\s+/g, ' ').trim();
const rulesOf = (entry: LetterEntry): QuotedRule[] => [entry.maker, entry.payer].filter((r): r is QuotedRule => r !== undefined);

/** Whether a law's own row says that a later act of the state, by its name, wrote its rule again. That act may have put the rule in another chapter. */
const namedAsLater = (own: LawRow, later: LawRow | undefined): boolean =>
  later !== undefined && isLater(later, own) && new RegExp(`\\b${later.act.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}, which is listed, wrote the rule again`).test(own.limits);

/** What is wrong with the letters: a line for each one that quotes words a later act on the same section may have written again. */
export function rewriteProblems(letters: readonly LetterEntry[], laws: readonly LawRow[]): string[] {
  const law = new Map(laws.map((l) => [l.lawId, l]));
  const entry = new Map(letters.map((l) => [l.id, l]));
  const problems: string[] = [];
  for (const letter of letters) {
    const own = law.get(letter.id)!;
    const open = new Set<string>();
    const settled = new Set<string>();
    for (const rule of rulesOf(letter)) {
      const sections = sectionsOf(rule, own);
      for (const later of laws.filter((l) => isLater(l, own))) {
        if (!sections.some((s) => sectionsIn(later.citation).some((span) => holds(span, s)))) continue;
        const said = entry.get(later.lawId);
        if (said && rulesOf(said).some((r) => plainly(r.words) === plainly(rule.words))) continue;
        if (letter.stands?.some((s) => s.after === later.lawId)) settled.add(later.lawId);
        else open.add(later.lawId);
      }
    }
    for (const s of letter.stands ?? []) if (!settled.has(s.after)) problems.push(`the letter of ${letter.id} says its words still stand after ${s.after}, which is no later act on that section`);
    if (letter.rewrittenBy === undefined) {
      for (const id of open) problems.push(`the letter of ${letter.id} quotes a section that ${id} set later in other words`);
    } else if (!open.has(letter.rewrittenBy) && !namedAsLater(own, law.get(letter.rewrittenBy))) problems.push(`${letter.id} is not rewritten by ${letter.rewrittenBy}, by the sections in the laws table`);
    else if (!entry.has(letter.rewrittenBy) || entry.get(letter.rewrittenBy)!.rewrittenBy !== undefined) problems.push(`${letter.id} sends the reader to the letter of ${letter.rewrittenBy}, which has none`);
  }
  return problems;
}
