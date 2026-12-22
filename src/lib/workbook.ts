/**
 * How a cell of an Excel workbook (Ohio's reports) is shown.
 *
 * In plain words: a workbook stores each figure as a number the way a spreadsheet does, often with
 * many decimal places. A page shows a dollar amount to the cent (a whole number of dollars with no
 * cents) and a percentage to at most two decimal places, with commas between thousands. The rounding
 * is done on the digits of the stored text, half away from zero, and never through a floating-point
 * number. The dataset and the downloads keep the text as filed. A cell that holds words where a figure
 * belongs shows the words. A cell the small-number rule withholds shows a mark and, in words, why.
 */
import type { LineItem } from './data';
import type { WorkbookFormSpec, WorkbookSection } from './forms';
import { shiftTwoPlaces } from './data';
import { drawFigure } from './money';

export type CellKind = 'figure' | 'words' | 'withheld' | 'none';

export interface ShownCell {
  kind: CellKind;
  /** What the page prints (empty for a cell the workbook does not have). */
  text: string;
  /** A short reason, in words, for a withheld cell. */
  why: string;
  /** A plain number to sort by (the full stored value), or empty. */
  sort: string;
  /** The workbook cell it was read from. */
  at: string;
}

/** Why a cell is withheld, in a few words for the cell and in a sentence for the page. */
export const WITHHELD_SHORT: Readonly<Record<string, string>> = {
  fewer_than_6: 'fewer than 6',
  beside_small: 'next to a small count',
  reveals_small: 'would show a small count',
};

export const WITHHELD_SENTENCE: Readonly<Record<string, string>> = {
  fewer_than_6: 'The count of prescriptions is 1 to 5. A count that small is never published, here or in the data files.',
  beside_small: 'The figure is not withheld because it is small. Next to the printed totals it would let a reader work out a count of 1 to 5 in another cell.',
  reveals_small: 'The percentage would let a reader work out a count of 1 to 5 in another cell.',
};

/** A stored number read as digits: its sign, all its digits, and how many of them follow the decimal point. */
export interface DecimalParts {
  negative: boolean;
  digits: string;
  scale: number;
}

const DECIMAL = /^([+-]?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/;

/** Reads plain or exponent text ("12.5", "-3", "1.31457589E7") without a floating-point number. Null for anything else. */
export function decimalParts(text: string): DecimalParts | null {
  const m = DECIMAL.exec(text.trim());
  if (!m) return null;
  let digits = `${m[2]}${m[3] ?? ''}`;
  let scale = (m[3] ?? '').length - Number(m[4] ?? 0);
  if (scale < 0) {
    digits += '0'.repeat(-scale);
    scale = 0;
  }
  return { negative: m[1] === '-', digits: digits.replace(/^0+(?=\d)/, ''), scale };
}

/** The same number as plain text with no exponent ("1.31457589E7" is "13145758.9"). Text that is not a number comes back as it went in. */
export function plainDecimal(text: string): string {
  const p = decimalParts(text);
  if (!p) return text;
  const padded = p.digits.padStart(p.scale + 1, '0');
  const whole = padded.slice(0, padded.length - p.scale);
  const fraction = padded.slice(padded.length - p.scale);
  return `${p.negative ? '-' : ''}${whole}${fraction === '' ? '' : `.${fraction}`}`;
}

/**
 * A decimal text rounded to a number of decimal places, half away from zero, on the digits of the
 * text: "0.995" to 2 places is "1.00", "999.999" is "1000.00", "-2.345" is "-2.35". A result of zero
 * has no minus sign. Null when the text is not a number.
 */
export function roundDecimal(text: string, places: number): string | null {
  const p = decimalParts(text);
  if (!p) return null;
  let digits = p.digits;
  if (p.scale <= places) digits += '0'.repeat(places - p.scale);
  else {
    const cut = p.scale - places;
    const padded = digits.padStart(cut + 1, '0');
    const kept = padded.slice(0, padded.length - cut);
    const next = padded.charAt(padded.length - cut);
    digits = (BigInt(kept) + (next >= '5' ? 1n : 0n)).toString();
  }
  digits = digits.padStart(places + 1, '0');
  const whole = digits.slice(0, digits.length - places);
  const fraction = digits.slice(digits.length - places);
  const body = places > 0 ? `${whole}.${fraction}` : whole;
  return p.negative && /[1-9]/.test(digits) ? `-${body}` : body;
}

/** Commas between thousands in a plain decimal text such as "-1234567.8". */
function withCommas(plain: string): string {
  const m = /^(-?)(\d+)(\.\d+)?$/.exec(plain)!;
  return `${m[1]}${m[2]!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${m[3] ?? ''}`;
}

/**
 * A dollar amount as the page prints it. A number filed with no decimals (or only zeros after the
 * point) prints with none: "$57,713,925". Any other number prints with exactly two decimals, rounded
 * half away from zero: "$9,764.99". Text that is not a number comes back as it went in.
 */
export function formatDollars(text: string): string {
  const p = decimalParts(text);
  if (!p) return text;
  const whole = p.scale === 0 || /^0*$/.test(p.digits.slice(p.digits.length - p.scale));
  const rounded = roundDecimal(text, whole ? 0 : 2)!;
  return rounded.startsWith('-') ? `-$${withCommas(rounded.slice(1))}` : `$${withCommas(rounded)}`;
}

/** A percentage (the number, without the sign) to at most two decimal places, trailing zeros dropped: "72.6611162503854" is "72.66", "15.000" is "15". */
export function formatPercent(text: string): string {
  const rounded = roundDecimal(text, 2);
  if (rounded === null) return text;
  return withCommas(rounded.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''));
}

/** The cell at a row, as the page shows it. */
export function showCell(row: LineItem | undefined, unit: 'usd' | 'count' | 'percent'): ShownCell {
  if (!row) return { kind: 'none', text: '', why: '', sort: '', at: '' };
  const at = row.sourceCell;
  if (row.claimsWithheld !== '') return { kind: 'withheld', text: 'Withheld', why: WITHHELD_SHORT[row.claimsWithheld] ?? row.claimsWithheld, sort: '', at };
  // A count is in the claims column; the one count that is not a prescription count (the number of contract pharmacies) is in the amount.
  const stored = unit === 'count' && row.claimsAsFiled !== '' ? row.claimsAsFiled : row.amountAsFiled;
  const trimmed = stored.trim();
  if (trimmed === '') return { kind: 'none', text: '', why: '', sort: '', at };
  if (decimalParts(trimmed) === null) return { kind: 'words', text: trimmed, why: '', sort: '', at };
  if (unit === 'usd') return { kind: 'figure', text: formatDollars(trimmed), why: '', sort: plainDecimal(trimmed), at };
  if (unit === 'count') return { kind: 'figure', text: drawFigure(trimmed, 'count'), why: '', sort: plainDecimal(trimmed), at };
  // A percentage. A cell formatted as a percentage stores a fraction of one, and the row's note says so.
  const fraction = /fraction of one/.test(row.note);
  const shown = fraction ? shiftTwoPlaces(trimmed) : plainDecimal(trimmed);
  if (shown === null) return { kind: 'words', text: trimmed, why: '', sort: '', at };
  return { kind: 'figure', text: `${formatPercent(shown)}%`, why: '', sort: shown, at };
}

export interface BesideCell {
  cell: string;
  /** The row of the template the cell stands on, in the page's short words. */
  short: string;
  text: string;
}

/** What the template itself prints in the cells beside a table's figures. */
const TEMPLATE_WORDS: ReadonlySet<string> = new Set(['actual payments', 'estimated payments*', 'total']);

/** What a filer typed in the cells beside one section's figures, where the template asks for nothing. */
export const besideCells = (rows: readonly LineItem[], section: Pick<WorkbookSection, 'tables'>): BesideCell[] =>
  rows.flatMap((row) => {
    const table = section.tables.find((t) => t.schedule === row.schedule);
    if (!table || !/^cell_[A-Z]+$/.test(row.line)) return [];
    const shown = showCell(row, table.unit);
    if (shown.kind === 'none' || TEMPLATE_WORDS.has(shown.text.toLowerCase())) return [];
    return [{ cell: row.sourceCell, short: table.short, text: shown.kind === 'withheld' ? `Withheld: ${shown.why}` : shown.text }];
  });

/** The name of a cell, in the workbook's own words, for a cell that is not one of a table's. */
export const cellLabel = (row: LineItem): string => row.labelAsFiled || row.descriptionAsFiled || row.sourceCell;

/** Text a filer typed, as HTML for a table's cell: escaped, with its line breaks kept and no other markup. */
export const typedHtml = (text: string): string =>
  text
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\s*\n\s*/g, '<br>');

/** The words a filer typed in a row's cell: an answer, or an amount as stored. */
export const textOf = (row: LineItem | undefined): string => (row ? (row.unit === 'none' ? row.answerAsFiled : row.amountAsFiled) : '');

/** Whether a cell is empty or holds only the dash the template puts in it. */
export const isDash = (text: string): boolean => text.trim() === '' || text.trim() === '-';

/** What a cell with nothing to read holds: nothing ("blank"), or the dash that is in it. Null for a cell that holds something. */
export const blankOrDash = (row: LineItem | undefined): string | null => (textOf(row).trim() === '' ? 'blank' : isDash(textOf(row)) ? '-' : null);

/**
 * The 340B ID as the filer typed it. The template asks for it whole in one cell and again as letters and a number
 * in two; some filers filled in only the two, and then the page names those cells. Dashes in all three stay a dash.
 * An earlier layout of the template has two cells for it; `second` is the one the dataset does not hold (ohio-id-cells.json).
 */
export function typedId(cell: (schedule: string, line: string) => LineItem | undefined, spec: Pick<WorkbookFormSpec, 'identity' | 'noun'>, second?: { cell: string; text: string }): string {
  const { schedule, id, prefix, number } = spec.identity;
  const whole = cell(schedule, id);
  if (whole && second) {
    // The letters in one cell and the number in the next are one ID; two cells with a number each are two.
    const first = textOf(whole).trim();
    return `${first}${/\d/.test(first) ? ' and ' : ' '}${second.text}, in cells ${whole.sourceCell} and ${second.cell}`;
  }
  if (whole && !isDash(textOf(whole))) return whole.answerAsFiled;
  const parts = [cell(schedule, prefix), cell(schedule, number)].filter((r): r is LineItem => !isDash(textOf(r)));
  if (parts.length === 0) return textOf(whole).trim() || `The ${spec.noun} gives none.`;
  return `${parts.map((r) => textOf(r).trim()).join(' ')}, in cell${parts.length === 1 ? '' : 's'} ${parts.map((r) => r.sourceCell).join(' and ')}`;
}

/**
 * What a filer typed in a cell no table asks for. A bare number in the column of the uses' amounts, at or below
 * their first row, is an amount and is drawn as one; every other cell is as stored (some hold provider numbers).
 */
export function otherCellText(row: LineItem, firstAmountCell: string | undefined): string {
  const text = row.answerAsFiled !== '' ? row.answerAsFiled : row.amountAsFiled !== '' ? row.amountAsFiled : row.claimsAsFiled;
  const [, column, line] = /^([A-Z]+)(\d+)$/.exec(row.sourceCell) ?? [];
  const [, amounts, first] = /^([A-Z]+)(\d+)$/.exec(firstAmountCell ?? '') ?? [];
  return column && column === amounts && Number(line) >= Number(first) ? formatDollars(text) : text;
}

/** One row of the uses of the money: what kind of row it is, the name the filer typed in place of the template's label, if any, and its two cells. */
export interface UseRow {
  kind: string;
  name: string;
  description: LineItem | undefined;
  amount: LineItem | undefined;
}

/**
 * Every row of the uses that a filer filled in, however many there are, in the order of the template. A row of
 * dashes or empty cells is left out. A line this page would not show stops the build.
 */
export function filledUses(rows: readonly LineItem[], uses: WorkbookFormSpec['uses']): UseRow[] {
  const found = new Map<string, UseRow & { place: number }>();
  for (const r of rows) {
    if (r.schedule !== uses.schedule || r.line === uses.narrative || r.line === uses.alternativeNarrative) continue;
    const [, key, cell] = /^(.+)_(description|amount)$/.exec(r.line) ?? [];
    const at = uses.kinds.findIndex((k) => key === k.line || (key?.startsWith(`${k.line}_`) && /^\d+$/.test(key.slice(k.line.length + 1))));
    if (!key || at < 0) throw new Error(`${r.filingId}: "${r.line}" is not a row of the uses this page shows`);
    const kind = uses.kinds[at]!;
    const row = found.get(key) ?? { kind: kind.kind, name: r.labelAsFiled.replace(kind.label, '').trim(), description: undefined, amount: undefined, place: at * 1000 + Number(key.slice(kind.line.length + 1)) };
    row[cell as 'description' | 'amount'] = r;
    found.set(key, row);
  }
  return [...found.values()].filter((r) => !isDash(textOf(r.description)) || !isDash(textOf(r.amount))).sort((a, b) => a.place - b.place).map(({ place: _place, ...r }) => r);
}

/** Rows of figures that a workbook holds and the dataset does not yet: the section they belong to, and the rows it was read up to and from. */
export interface UnreadRows {
  section: string;
  /** The last row read above them, and the first one read below. */
  after: number;
  before: number;
  /** The last row of the workbook that was read. */
  last: number;
  /** The row of the workbook that holds a table of another section. */
  rowOf: (schedule: string) => number | undefined;
}

/**
 * The dataset keeps no line for an empty cell, so a section of figures without a line is either empty in the
 * workbook or not transcribed. The cells read above and below it tell which. In the template the sections stand
 * a set number of rows apart. Where a workbook holds the next section further down than that, by the room of a
 * whole section or more, there are rows between the two that nobody read: an earlier layout of the template
 * gives a block of figures to each contract pharmacy. A page must not call such a section empty.
 */
export function unreadRows(rows: readonly LineItem[], sections: readonly WorkbookSection[]): UnreadRows | undefined {
  const rowNumber = (r: LineItem): number => Number(/\d+$/.exec(r.sourceCell)?.[0] ?? NaN);
  const read = sections.map((s) => {
    const lines = rows.flatMap((r) => { const table = s.tables.findIndex((t) => t.schedule === r.schedule); return table < 0 || Number.isNaN(rowNumber(r)) ? [] : [{ row: rowNumber(r), template: s.firstRow + table }]; }).sort((a, b) => a.row - b.row);
    const first = lines[0];
    // How much further down than in the template the section stands.
    return first ? { first: first.row, last: lines.at(-1)!.row, down: first.row - first.template } : undefined;
  });
  const at = sections.findIndex((s, i) => {
    const [above, below] = [read[i - 1], read[i + 1]];
    return !read[i] && above !== undefined && below !== undefined && below.down - above.down >= s.tables.length;
  });
  if (at < 0) return undefined;
  return {
    section: sections[at]!.id,
    after: read[at - 1]!.last,
    before: read[at + 1]!.first,
    last: Math.max(...rows.map(rowNumber).filter((n) => !Number.isNaN(n))),
    rowOf: (schedule) => {
      const i = sections.findIndex((s) => s.tables.some((t) => t.schedule === schedule));
      const place = read[i];
      return place && place.down + sections[i]!.firstRow + sections[i]!.tables.findIndex((t) => t.schedule === schedule);
    },
  };
}
