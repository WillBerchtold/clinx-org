/**
 * What Ohio's filers gave as "a detailed accounting" for 2025, and how much of the money left after drug costs
 * (ohio-money.ts) stands behind each kind of answer.
 *
 * How each filer's answer was sorted is a reader's work, so it is kept as a file (src/data/ohio-accounting/answers.csv):
 * the kind of answer, the cells it was read from, and the filer's own words, which a test compares with those cells.
 * Every amount and count is added here from the dataset when the site is built.
 */
import answersCsv from '../data/ohio-accounting/answers.csv?raw';
import { parseCsv } from './csv';
import { buildWorkbookViews, formatDate, getDataset, kindOfId, type WorkbookView } from './data';
import { toCsv } from './drug-groups';
import { moneyOf, tableTotal, totalsReplaced, type FilerMoney } from './ohio-money';
import type { Source } from './kit';
import { asList, retrievalDays } from './retrieval-days';
import { SITE_URL } from './site';
import { STATE_REGISTRY } from './states';
import { filledUses, formatDollars, roundDecimal, textOf } from './workbook';
import { otherSheetsOf, sheetNames } from './workbook-sheets';
import { countedWorkbooks, readCell, scaledToText, toScaled } from './workbook-totals';

export const ACCOUNTING_CSV = '/data/ohio-340b-accounting-2025.csv';
/** The filer whose money moves every share: each headline is given with it and without it. */
export const LARGEST = 'oh-2025-rrc360180';

export type AnswerKind = 'line' | 'sentences' | 'words' | 'attachment' | 'neither';
/** The kinds of answer in the order the page prints them, with the rule for each. */
export const ANSWERS: ReadonlyArray<{ id: AnswerKind; label: string; rule: string }> = [
  { id: 'line', label: 'A line of figures', rule: "At least one named use has an amount of its own on a line, in the form's table or in a list." },
  { id: 'sentences', label: 'Amounts in sentences', rule: 'No such line, but a sentence ties an amount to a named use.' },
  { id: 'words', label: 'Words only', rule: 'An answer in words, or an amount tied to no one use.' },
  { id: 'attachment', label: 'Nothing attached', rule: 'The answer offers a separate narrative that is not in the workbook.' },
  { id: 'neither', label: 'Neither', rule: "Nothing beyond the form's own labels, a 0, a dash or N/A." },
];
export type GroupId = 'hospital' | 'health-center' | 'other';
export const GROUPS: ReadonlyArray<{ id: GroupId; label: string }> = [
  { id: 'hospital', label: 'Hospitals' },
  { id: 'health-center', label: 'Health centers' },
  { id: 'other', label: 'Other grantees' },
];
/** HRSA's letters for hospitals and health centers; every other kind of filer is a grantee of another program. */
const HOSPITALS = new Set(['DSH', 'CAH', 'RRC', 'SCH', 'PED']);
const HEALTH_CENTERS = new Set(['CH', 'CHC', 'FQHCLA']);
/** The group of a filer, from the letters of its 340B ID. Three IDs are not in HRSA's list, and their letters are read as the workbook gives them. */
export function groupOf(view: Pick<WorkbookView, 'entities' | 'spec'>): GroupId {
  const code = kindOfId(view.spec, view.entities[0]!.id).code;
  return HOSPITALS.has(code) ? 'hospital' : HEALTH_CENTERS.has(code) ? 'health-center' : 'other';
}

export interface Filer {
  id: string;
  view: WorkbookView;
  name: string;
  group: GroupId;
  money: FilerMoney;
  answer: AnswerKind;
  /** 'use': an amount for a named use. 'total': an amount tied to no one use. 'none': no amount. Empty for the other kinds. */
  figure: string;
  /** The cells the answer was read from. Empty when it is in a picture or a file inside the workbook. */
  cells: string;
  /** The filer's own words, each as the cell holds it. For a line of the form's table: the use on the first line. */
  words: string[];
  /** The amount on that first line, as shown. Empty for a list inside a narrative, whose words hold the amount, and for every other answer. */
  amount: string;
  /** What ClinX adds about the answer. */
  said: string;
  /** The health system whose hospitals gave one text, when they did. */
  sharedText: string;
}

const tidy = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** The first line of figures of a filer that gave one: the use in the filer's words, its amount, and how many more lines of the form's table hold an amount. */
function firstLine(view: WorkbookView, cells: string): { use: string; amount: string; more: number } {
  const [wordsCell, amountCell] = cells.split(' ');
  const uses = filledUses(view.rows, view.spec.uses);
  const at = uses.find((u) => u.amount?.sourceCell === amountCell);
  const amount = view.rows.find((r) => r.sourceCell === amountCell);
  const words = view.rows.find((r) => r.sourceCell === wordsCell);
  // A cell outside the template's rows is kept as text, so the amount is read from whichever field holds it.
  const value = toScaled((amount?.amountAsFiled || textOf(amount)).trim());
  if (!words || value === null) throw new Error(`${view.filing.filingId}: cells ${cells} do not hold a use and its amount`);
  const label = (at?.name ?? '').replace(/^(Program\/Service|Item) \d+:?\s*/, '');
  const withAmount = uses.filter((u) => { const read = readCell(u.amount); return read.kind === 'figure' && read.value !== 0n; }).length;
  return { use: tidy(label || textOf(words)), amount: formatDollars(scaledToText(value)), more: at ? withAmount - 1 : 0 };
}
/** What ClinX adds to an answer about the other sheets of the workbook. */
export function sheetNote(view: WorkbookView): string {
  const other = otherSheetsOf(view.filing.sourceFile);
  if (!other) return '';
  if (other.repeats) {
    const { sheet, payer, cost } = other.repeats;
    const [used, count] = [readCell(view.cell('in_house_acquisition_cost', payer)), readCell(view.cell('in_house_rx_340b', payer))];
    if (used.kind !== 'figure' || count.kind !== 'figure') throw new Error(`${view.filing.filingId}: no in-house ${payer} cost and count to set beside the sheet “${sheet}”`);
    const lower = moneyOf(view).left + used.value - toScaled(cost)!;
    return `The sheet “${sheet}” gives two ${payer} drug costs, each beside ${Number(scaledToText(count.value)).toLocaleString('en-US')} prescriptions: ${dollars(used.value)}, used here, and ${formatDollars(cost)}. With the lower one this amount would be ${dollars(lower)}.`;
  }
  const named = `The workbook also has ${other.sheets.length === 1 ? 'a sheet' : 'sheets'} named ${sheetNames(other.sheets)}`;
  if (other.otherId) return `${named}, made out to another 340B ID, ${other.otherId}. The figures here are from the sheet named “${other.read}”.`;
  if (other.read) return `${named}. The figures here are from the sheet named “${other.read}”. The filer’s page says where the sheets differ from it.`;
  if (other.hold === 'figures') return `${named}, with the filer’s own sums of income and expenses. They are not part of the answer shown here. The filer’s page says what the sheet shows.`;
  return `${named}. Its words are not part of the answer shown here. The filer’s page has them.`;
}

/** The one workbook whose other sheet is the answer itself, a picture that the answers file describes. */
const FLYER_FILE = 'PED36330300.xlsx';

let cached: Filer[] | null = null;
/** Every filer once, by name, with its answer and its money. The build stops when the answers and the workbooks do not pair up. */
export function filers(): Filer[] {
  if (cached) return cached;
  const answers = new Map(parseCsv(answersCsv).map((r) => [r['filing_id']!, r]));
  const { counted } = countedWorkbooks(buildWorkbookViews(getDataset()).filter((v) => v.filing.state === 'OH'));
  if (counted.length !== answers.size) throw new Error(`Ohio: ${counted.length} filers and ${answers.size} sorted answers`);
  const out = counted.map((view): Filer => {
    const id = view.filing.filingId;
    const a = answers.get(id);
    if (!a) throw new Error(`Ohio: ${id} has no sorted answer`);
    const answer = a['answer'] as AnswerKind;
    if (!ANSWERS.some((k) => k.id === answer)) throw new Error(`Ohio: ${id} has the unknown answer "${a['answer']}"`);
    const cells = a['cells']!;
    // A list inside a narrative is kept as words, with the amounts in them. Every other line is read from the form's table.
    const line = answer === 'line' && cells !== '' && a['words'] === '' ? firstLine(view, cells) : null;
    const more = line && line.more > 0 ? `One of ${line.more + 1} lines.` : '';
    return {
      id, view, answer, cells,
      name: view.name !== '' ? view.name : view.entities[0]!.id,
      group: groupOf(view),
      money: moneyOf(view),
      figure: a['figure']!,
      amount: line?.amount ?? '',
      words: line ? [line.use] : a['words']!.split(' | ').filter((w) => w !== ''),
      said: [a['said']!, more, view.filing.sourceFile === FLYER_FILE ? '' : sheetNote(view)].filter((t) => t !== '').join(' '),
      sharedText: a['shared_text']!,
    };
  });
  cached = out.sort((x, y) => x.name.localeCompare(y.name, 'en', { sensitivity: 'base' }) || x.id.localeCompare(y.id));
  return cached;
}

/** Where the workbooks are, and the days ClinX read them: the source line of what is made from them. */
export function workbooksSource(list: readonly Filer[] = filers()): Source & { date: string } {
  const collection = STATE_REGISTRY['OH']?.sources?.find((s) => /collection/i.test(s.label));
  if (!collection) throw new Error('Ohio: the registry names no collection of the workbooks');
  const days = retrievalDays(list.map((f) => f.view.filing.retrievedAt)).map((d) => formatDate(d.day));
  return { href: collection.href, label: "The Ohio Department of Health's collection of the workbooks", date: `retrieved ${asList(days)}` };
}

export const sum = (values: readonly bigint[]): bigint => values.reduce((a, b) => a + b, 0n);
/** One figure's share of another, as a number with one decimal and as the page prints it. A part under 0.05% that is not nothing is said to be under 0.1%. */
export function share(part: bigint, whole: bigint): { value: number; shown: string } {
  if (whole <= 0n) return { value: 0, shown: 'none' };
  // Rounded half away from zero, so a loss and a gain of one size get one figure.
  const size = part < 0n ? -part : part;
  const value = (Number((size * 2000n + whole) / (2n * whole)) / 10) * (part < 0n ? -1 : 1);
  return { value, shown: part > 0n && value === 0 ? 'under 0.1%' : `${value.toFixed(1)}%` };
}
/** An amount in billions, to ten million dollars: "$7.03 billion". */
export const billions = (value: bigint): string => `$${roundDecimal(scaledToText(value / 1_000_000_000n), 2) ?? ''} billion`;
/** An amount in millions, to one hundred thousand dollars: "$278.4 million". */
export const millions = (value: bigint): string => `$${roundDecimal(scaledToText(value / 1_000_000n), 1) ?? ''} million`;
export const dollars = (value: bigint): string => formatDollars(scaledToText(value));

/** Filers that gave both a cost and payments: the ones whose money the page divides, also where less was paid than the drugs cost. */
export const withMoney = (list: readonly Filer[]): Filer[] => list.filter((f) => f.money.counted);
export const without = (list: readonly Filer[], id: string): Filer[] => list.filter((f) => f.id !== id);
export const left = (list: readonly Filer[]): bigint => sum(list.map((f) => f.money.left));
/** What stands in place of an amount for a filer with no table that counts. One gives a cost in one table and payments in another. */
export function noAmount(f: Filer): string {
  const states = new Set(Object.values(f.money.ways).map((w) => w.state));
  if (states.has('counted')) throw new Error(`${f.id} has an amount`);
  if (states.has('cost only')) return states.has('payments only') ? 'One side only' : 'Cost only';
  return states.has('payments only') ? 'Payments only' : 'None';
}

/** The share of a list's money by a reading of the answers. */
export const heldBy = (list: readonly Filer[], keep: (f: Filer) => boolean) => share(left(list.filter(keep)), left(list));

/** Filers whose one amount covers all of the 340B money: a stricter reader calls it a total, a generous one a line. */
const ONE_TOTAL = new Set(['oh-2025-dsh360012', 'oh-2025-dsh360035', 'oh-2025-sch36019700']);
const AKRON = 'oh-2025-ped36330300';
/** Hospitals whose only named use is their own financial assistance, and four closer calls: a stricter reader puts them with words only. */
const STRICT = new Set([
  'cah36130600', 'cah36131000', 'cah36131200', 'dsh360086', 'dsh360089', 'dsh360161', 'dsh360172', 'dsh360236', 'dsh360276',
  'rrc36006400', 'rrc36006600', 'ped36330500', 'sch36004000', 'dsh360059', 'fqhcla415', 'fp44857', 'tb44615',
].map((id) => `oh-2025-${id}`));
const STRICT_SYSTEMS = new Set(['Cleveland Clinic', 'Premier Health']);
export const UNIVERSITY_OF_CINCINNATI = 'oh-2025-dsh360003';
export const KETTERING = 'oh-2025-dsh360132';
const listInNarrative = (f: Filer): boolean => f.id === UNIVERSITY_OF_CINCINNATI || f.sharedText === 'Kettering Health';

/** The same answers sorted by stricter and by more generous rules, to show how far the shares move. */
export const READINGS: ReadonlyArray<{ id: string; label: string; why: string; kind: (f: Filer) => AnswerKind }> = [
  { id: 'main', label: 'As sorted here', why: 'The rule above.', kind: (f) => f.answer },
  {
    id: 'generous', label: 'Every amount in a sentence counts as a line',
    why: 'So do one amount for all the money, at three hospitals, and the narrative Firelands Regional Medical Center offers.',
    kind: (f) => (f.answer === 'sentences' || f.answer === 'attachment' || ONE_TOTAL.has(f.id) ? 'line' : f.answer),
  },
  {
    id: 'metrohealth', label: "MetroHealth's bullets count as lines",
    why: 'Each is a paragraph, with an amount inside two of them.',
    kind: (f) => (f.answer === 'sentences' && f.sharedText === 'MetroHealth' ? 'line' : f.answer),
  },
  {
    id: 'lists', label: 'Kettering Health and University of Cincinnati Medical Center do not count as lines',
    why: 'Their lists stand inside a narrative.',
    kind: (f) => (f.answer === 'line' && listInNarrative(f) ? 'sentences' : f.answer),
  },
  {
    id: 'flyer', label: "Akron Children's flyer does not count as a line",
    why: 'It is a picture. It gives no year for its amounts, and one of its projects opens in 2028.',
    kind: (f) => (f.id === AKRON ? 'words' : f.answer),
  },
  {
    id: 'strict', label: "A hospital's own financial assistance does not count as a named use",
    why: 'Nor do four closer calls.',
    kind: (f) => (STRICT.has(f.id) || (f.answer === 'sentences' && STRICT_SYSTEMS.has(f.sharedText)) ? 'words' : f.answer),
  },
];

// ---- What the amounts rest on ----
/** What the filers entered as their own estimate of payments for drugs given in the clinic, the row "Estimated Payments*" of the form. */
export const estimated = (f: Filer): bigint => tableTotal(f.view, 'administered_payments_estimated').value;
/** The estimates in the clinic tables that count: how much, from how many filers, and as a share of those tables' payments and of all payments. */
export function estimates(list: readonly Filer[]) {
  const mine = list.filter((f) => f.money.ways.administered.state === 'counted');
  const total = sum(mine.map(estimated));
  return {
    total,
    filers: mine.filter((f) => estimated(f) !== 0n).length,
    ofClinic: share(total, sum(mine.map((f) => f.money.ways.administered.paid))),
    ofAll: share(total, sum(list.map((f) => f.money.paid))),
  };
}
/** The state prison agency: its patients have no insurance and pay nothing, so its uninsured column answers another question. */
export const PRISONS = 'oh-2025-std43223';

/** The middle of a list of numbers: the average of the two middle ones when the list is even. */
export function middle(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b);
  if (s.length === 0) throw new Error('No middle of an empty list');
  return s.length % 2 === 1 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
}
/** Dollars and cents of an ordinary number: "$7.02", "-$1.50". */
export const cents = (value: number): string => formatDollars(roundDecimal(value.toFixed(6), 2) ?? '');

/** The download: one row for each filer, in the order of the page. */
export const CSV_COLUMNS: ReadonlyArray<{ key: string; holds: string; value: (f: Filer) => string }> = [
  { key: 'id_340b', holds: 'The 340B ID or IDs the workbook is filed under.', value: (f) => f.view.entities.map((e) => e.id).join(' ') },
  { key: 'filer', holds: "The filer's name in HRSA's list, or its ID when the list has no such ID.", value: (f) => f.name },
  { key: 'group', holds: 'Hospital, health center or other grantee, from the letters of the ID.', value: (f) => ({ hospital: 'hospital', 'health-center': 'health center', other: 'other grantee' })[f.group] },
  { key: 'answer', holds: 'What the filer gave when asked for an accounting, as ClinX sorted it.', value: (f) => ANSWERS.find((a) => a.id === f.answer)!.label },
  { key: 'amount_given', holds: 'use: an amount for a named use. total: an amount tied to no one use. none: no amount. Empty where nothing was given.', value: (f) => f.figure },
  { key: 'cells', holds: 'The cells of the workbook that decided it. Empty for a picture or a PDF.', value: (f) => f.cells },
  { key: 'words', holds: "The filer's own words from those cells. A cut ends with an ellipsis.", value: (f) => f.words.join(' | ') },
  { key: 'first_amount', holds: "For a line of the form's table: the amount beside those words.", value: (f) => f.amount },
  { key: 'note', holds: 'What ClinX adds about the answer.', value: (f) => f.said },
  { key: 'shared_text', holds: 'The health system whose hospitals filed one text.', value: (f) => f.sharedText },
  { key: 'payments', holds: 'Payments received for 340B drugs, in dollars, added over the drug tables that give both a cost and payments. Empty when none does.', value: (f) => plain(f, f.money.paid) },
  { key: 'drug_cost', holds: 'Acquisition cost of the same drugs, in dollars.', value: (f) => plain(f, f.money.cost) },
  { key: 'payments_less_drug_cost', holds: 'The first amount less the second. Staff, fees and care are not taken out.', value: (f) => plain(f, f.money.left) },
  { key: 'totals_replaced', holds: "yes where a total of 0, or one that cannot be read, was replaced by the sum of its own rows.", value: (f) => (totalsReplaced(f.view).length > 0 ? 'yes' : 'no') },
  { key: 'workbook_page', holds: "The filer's page on ClinX, which links to the state's file.", value: (f) => `${SITE_URL}${f.view.path}` },
];
const plain = (f: Filer, value: bigint): string => (f.money.counted ? roundDecimal(scaledToText(value), 2) ?? '' : '');
export const accountingCsv = (): string => toCsv(CSV_COLUMNS.map((c) => c.key), filers().map((f) => CSV_COLUMNS.map((c) => c.value(f))));
