/**
 * The letter about one law, as a Word file: whom it goes to, the law and its words with their section, a table of facts
 * for the clinic to fill in, what is asked for, and a line for a name. It accuses nobody. Everything that ClinX cannot
 * know, and every note to the clinic itself, stands in a gap marked in yellow ("[Your clinic: …]") that is filled in or
 * deleted before the letter goes.
 *
 * One letter is made for each law with a rule on delivery to a contract pharmacy or on payment (takesLetter), at build
 * time (src/pages/laws/letters/[law].docx.ts).
 */
import { readZip, storeZip } from '../scripts/cleaner-copy/engine/zip.js';
import { writeDocx, type Block, type Doc } from '../scripts/clinic-picture/draft/docx';
import { formatDate } from './data';
import { NO_ENFORCER, canDo, shortName } from './kit-when-broken';
import { lawsPath } from './laws';
import { SITE_URL, numberWord } from './site';
import { FACTS_READ_ON, hasLetter, type Broken, type Rule } from './when-broken';

const gap = (text: string): string => `[Your clinic: ${text}]`;
/** A passage inside quotation marks, marks of its own turned into single ones, and the section it stands in. */
const quote = ({ words, at }: Rule): string => `“${words.replace(/["“”]/g, "'")}” (${at})${words.endsWith('.') ? '' : '.'}`;

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

type Row = readonly [string, string];
const MAKER: readonly Row[] = [
  ['The drug maker', 'its name'],
  ['The pharmacy the drug was to go to', 'its name and address'],
  ['The drug', 'its name and NDC'],
  ['The order', 'the day, the order number, and what was refused or limited'],
  ['The reason the drug maker gave', 'its words, and the day of its letter'],
];
const PAYER: readonly Row[] = [
  ['The insurer or pharmacy benefit manager', 'its name, and the plan'],
  ['The pharmacy that filled the claims', 'its name and address'],
  ['The claims', 'their numbers and days, with no patient names'],
  ['What was paid, and what you expected', 'both amounts, and where the second one comes from'],
  ['A fee or a condition for 340B claims, if any', 'what it is, and where it is written'],
];
const NETWORK: readonly Row[] = [
  ['The insurer or pharmacy benefit manager', 'its name, and the plan'],
  ['The pharmacy that was refused', 'its name and address'],
  ['The request to join the network', 'the day, and how it was sent'],
  ['The terms the pharmacy agreed to meet', 'the terms and requirements, with the terms of reimbursement'],
  ['The refusal, and the reason given', 'the day, and the words of the refusal'],
];
const EITHER: readonly Row[] = [
  ['The company', 'its name'],
  ['The pharmacy', 'its name and address'],
  ['The drug', 'its name and NDC'],
  ['The order or the claims', 'their numbers and days, with no patient names'],
  ['What was refused, or what was paid and what you expected', 'the facts, with both amounts for a payment'],
  ['The reason the company gave', 'its words, and the day of its letter'],
];

/**
 * Whom the letter goes to: the office that takes complaints, else the one office the law names to act on this rule. Empty
 * where the clinic has to choose, and where the law gives an office a part but does not say who enforces it. A complaint
 * page that names two offices, each for its own rules, does not say which one a letter goes to: the letter's own office does.
 */
export function letterTo(b: Broken): string {
  const { complaint, agencies } = b.law.whoCanAct;
  if (b.letter?.choice) return '';
  const several = complaint?.to.includes(';') === true && b.letter?.office !== undefined;
  const name = (several ? undefined : complaint?.to) ?? b.letter?.office ?? (agencies.length === 1 && !b.part ? agencies[0]!.name : '');
  return name === '' || name.includes(b.name) ? name : `${name}, ${b.name}`;
}

export function lawLetter(b: Broken): Doc {
  const { law, letter, standing } = b;
  if (!letter || !hasLetter(b)) throw new Error(`${law.lawId} takes no letter`);
  const { complaint, agencies } = law.whoCanAct;
  const both = Boolean(letter.maker && letter.payer);
  const about = both
    ? 'an order for a 340B drug, or the payment for one'
    : letter.maker
      ? 'an order for a 340B drug that was to go to a contract pharmacy'
      : letter.on === 'network'
        ? 'a pharmacy that dispenses our 340B drugs and was refused a place in a health plan’s network'
        : letter.on === 'medicaid' ? 'what Medicaid paid for 340B drugs' : 'the payment for 340B drugs';
  const facts: readonly Row[] = both
    ? EITHER
    : letter.maker
      ? MAKER
      : letter.on === 'network'
        ? NETWORK
        : letter.on === 'medicaid' ? [['Who paid for Medicaid', 'the department, a Medicaid plan or its pharmacy benefit manager, by name'], ...PAYER.slice(1)] : PAYER;
  /** What each office the law names can do, as sentences for the clinic's own note. */
  const powers = agencies.map((a) => `The ${a.name} ${canDo(a.can)}`).join(' ');
  const to = letterTo(b);
  const title = `Request under ${b.name}’s 340B law`;
  const law_ = [shortName(law), law.act && !shortName(law).startsWith(law.act) ? law.act : '', law.citation && !shortName(law).startsWith(law.citation) ? law.citation : ''].filter(Boolean).join('; ');
  const blocks: Block[] = [{ kind: 'title', text: title }];
  const say = (text: string): void => void blocks.push({ kind: 'text', pieces: [text] });
  const fill = (text: string): void => void blocks.push({ kind: 'gap', text });

  if (standing?.kind === 'ordered' || standing?.kind === 'hold') fill(`read this first, then delete it. ${standing.lead} ${standing.say}`);
  if (to) say(`To: ${to}`);
  else {
    const names = letter.choice ?? (agencies.length === 0 ? 'The law names none.' : b.part ? `${NO_ENFORCER} ${powers}` : `The law names ${numberWord(agencies.length)}: ${agencies.map((a) => a.name).join('; ')}.`);
    fill(`the office you write to, and its address. ${names}`);
  }
  // Where the page serves two offices, the note's sentences on the office this letter does not go to are left out.
  const others = letter.office && complaint?.to.includes(';') ? agencies.map((a) => a.name).filter((name) => name !== letter.office) : [];
  const note = (complaint?.note ?? '').split(/(?<=\.) (?=[A-Z])/).filter((sentence) => !others.some((name) => sentence.includes(name)))
    // With one office left, what the note asks of a complaint to either office is asked of this one.
    .map((sentence) => (others.length > 0 ? sentence.replace(/^Either must cite\b/, 'A complaint must cite').replace(/, whose (section [\d.]+) sets out both routes/, ', at $1') : sentence))
    .join(' ');
  if (complaint) fill(`${to ? 'its' : `the ${complaint.to}’s`} page for complaints is ${complaint.url}${note ? `. ${note.replace(/\.$/, '')}` : ''}. Delete this line.`);
  if (letter.suit) fill(`${lowerFirst(letter.suit)} Delete this line.`);
  fill('your name and address, your 340B ID, and the day you write');
  say(`About: ${law_}`);
  say(`We are a covered entity in the federal 340B drug pricing program. We write about ${about}. The facts we have are set out below.`);

  blocks.push({ kind: 'heading', text: 'What the law says' });
  if (both) fill('keep the passage that fits, and delete the other.');
  if (letter.maker) say(`${both ? 'On drug makers: ' : ''}${quote(letter.maker)}`);
  if (letter.payer) say(`${both ? 'On payers: ' : ''}${quote(letter.payer)}`);

  blocks.push({ kind: 'heading', text: 'What happened' });
  blocks.push({
    kind: 'table',
    id: 'facts',
    about: 'The facts of the case, for the clinic to fill in',
    columns: [{ head: 'Fact', wide: 2 }, { head: 'What we know', wide: 3 }],
    rows: [...facts, ...(letter.on === 'network' ? [] : [['Since when, and how often', 'the first day, and the number of times'] as const])].map(([fact, what]) => [fact, gap(what)]),
  });

  blocks.push({ kind: 'heading', text: 'What we ask' });
  say('Please look at these facts under the law quoted above, and tell us in writing whether what happened is allowed.');
  const power = !to || b.part ? undefined : letter.office ? agencies.find((a) => a.name === letter.office) : agencies.length === 1 ? agencies[0] : undefined;
  // A power that a court describes is not our reading of the law: the sentence names the court itself.
  if (power && canDo(power.can)) say(`${/^[^;]*\bas a (?:federal|state)\b/.test(power.can) ? 'The' : 'As we read the law, the'} ${power.name} ${canDo(power.can)}${letter.court ? ` ${letter.court}` : ''}`);
  say('If you need more from us, or if another office handles this, please let us know.');
  fill(`the papers you add, such as ${letter.on === 'network' ? 'the request to join, the plan’s terms and its refusal' : 'the company’s letter, the order, the invoice or the remittance'}. Take out patient names.`);
  fill('your name, role, telephone number and signature');
  blocks.push({ kind: 'source', text: `The law was read on ${formatDate(law.whoCanAct.readOn)} at ${law.sourceUrl}. This draft was made by ClinX from open data (${SITE_URL}${lawsPath(law.state)}). It is not legal advice.` });
  return { title: `${title}: ${shortName(law)}`, date: FACTS_READ_ON, blocks };
}

const DOCUMENT = 'word/document.xml';
/** The run a table cell's gap is written as, and the same run on yellow, as the writer marks a gap between two paragraphs. */
const PLAIN_GAP = /<w:r>(<w:t xml:space="preserve">\[Your clinic: [^<]*\]<\/w:t><\/w:r>)/g;
const YELLOW_GAP = '<w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr>$1';

/** The letter as a Word file. The writer takes a table's cells as plain text, so the gaps inside the table are marked here. */
export function letterFile(b: Broken): Uint8Array {
  const parts = readZip(writeDocx(lawLetter(b))).map(({ name, method, packed }) => {
    if (method !== 0) throw new Error(`${b.law.lawId}: the part ${name} of the letter is packed`);
    return { name, data: packed };
  });
  const main = parts.find((p) => p.name === DOCUMENT);
  if (!main) throw new Error(`${b.law.lawId}: the letter has no ${DOCUMENT}`);
  main.data = new TextEncoder().encode(new TextDecoder().decode(main.data).replace(PLAIN_GAP, YELLOW_GAP));
  return storeZip(parts);
}
