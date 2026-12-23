/**
 * Totals across the workbooks of a state (Ohio), added by ClinX.
 *
 * In plain words: a filer's own cells are added exactly. Each cell's text is read as a number made of
 * whole digits (scaled to 20 decimal places), so no floating-point number is ever used and the sum is
 * the exact sum of the filed figures. A cell that is empty, holds words where a figure belongs, or is
 * withheld is left out and counted by reason. Each filer counts once: where a filer has more than one
 * workbook, the totals use the workbook whose file name is the 340B ID typed inside it. One workbook uses an
 * earlier layout of the template, with a block of figures for each contract pharmacy: each block is added.
 */
import type { LineItem, WorkbookView } from './data';
import { decimalParts, formatDollars, showCell } from './workbook';

/** Decimal places the sums are kept to. A filed figure has at most 17 digits, so this holds every one exactly. */
export const SUM_SCALE = 20;
const UNIT = 10n ** BigInt(SUM_SCALE);

/** A filed figure as a whole number of 10^-20. Null when the text is not a number. */
export function toScaled(text: string): bigint | null {
  const p = decimalParts(text);
  if (!p) return null;
  if (p.scale > SUM_SCALE) throw new RangeError(`Figure with more than ${SUM_SCALE} decimals: ${text}`);
  const n = BigInt(p.digits) * 10n ** BigInt(SUM_SCALE - p.scale);
  return p.negative ? -n : n;
}

/** A scaled sum as plain decimal text, with the trailing zeros after the point dropped. */
export function scaledToText(value: bigint): string {
  const negative = value < 0n;
  const abs = (negative ? -value : value).toString().padStart(SUM_SCALE + 1, '0');
  const whole = abs.slice(0, abs.length - SUM_SCALE);
  const fraction = abs.slice(abs.length - SUM_SCALE).replace(/0+$/, '');
  return `${negative && /[1-9]/.test(abs) ? '-' : ''}${whole}${fraction === '' ? '' : `.${fraction}`}`;
}

export type LeftOutKind = 'empty' | 'words' | 'withheld';

/** All a sum needs of a workbook: its cells, by schedule and line. */
export type WorkbookCells = Pick<WorkbookView, 'cell'>;

/** What one cell is for a sum: a figure (exact), or the reason it is left out. */
export type CellRead = { kind: 'figure'; value: bigint } | { kind: LeftOutKind };

export function readCell(row: LineItem | undefined): CellRead {
  if (!row) return { kind: 'empty' };
  if (row.claimsWithheld !== '') return { kind: 'withheld' };
  // A count of prescriptions is in the claims column.
  const text = (row.unit === 'count' && row.claimsAsFiled !== '' ? row.claimsAsFiled : row.amountAsFiled).trim();
  if (text === '') return { kind: 'empty' };
  const value = toScaled(text);
  return value === null ? { kind: 'words' } : { kind: 'figure', value };
}

/**
 * The blocks of figures a schedule has in a workbook, as the start of their lines. The template has one block and its
 * lines start with nothing. In the earlier layout each contract pharmacy the workbook names has a block of its own,
 * and that workbook has no total over them.
 */
export function blocksOf(view: WorkbookCells, schedule: string): readonly string[] {
  if (!schedule.startsWith('contract_')) return [''];
  const named: string[] = [];
  while (view.cell('contract_pharmacies', `pharmacy_${named.length + 1}_name`)) named.push(`pharmacy_${named.length + 1}_`);
  return named.length > 0 ? named : [''];
}

export interface SumResult {
  /** The exact sum. */
  value: bigint;
  /** The sum as plain decimal text. */
  text: string;
  /** The sum as the page prints it. */
  shown: string;
  /** Cells added. */
  cells: number;
  /** Workbooks that gave at least one cell to the sum. */
  workbooks: number;
  /** Cells left out, by reason. */
  left: Record<LeftOutKind, number>;
  /** All cells looked at: those added plus those left out. */
  looked: number;
}

/** Adds the figures of the named cells ([schedule, line]) of each workbook, in every block the schedule has there. */
export function sumCells(views: readonly WorkbookCells[], cells: ReadonlyArray<readonly [string, string]>): SumResult {
  let value = 0n;
  let added = 0;
  let books = 0;
  let looked = 0;
  const left: Record<LeftOutKind, number> = { empty: 0, words: 0, withheld: 0 };
  for (const v of views) {
    let own = 0;
    for (const [schedule, line] of cells) {
      for (const block of blocksOf(v, schedule)) {
        const read = readCell(v.cell(schedule, `${block}${line}`));
        looked += 1;
        if (read.kind === 'figure') {
          value += read.value;
          added += 1;
          own += 1;
        } else left[read.kind] += 1;
      }
    }
    if (own > 0) books += 1;
  }
  const text = scaledToText(value);
  return { value, text, shown: formatDollars(text), cells: added, workbooks: books, left, looked };
}

export interface LineAnswers {
  sum: SumResult;
  /** Filers whose cell holds a number above 0. */
  above: number;
  /** Filers whose cell holds 0. */
  zero: number;
  /** Filers whose cell holds no number: it is empty, or holds a dash or words. */
  none: number;
  /** Cells that begin with an amount and go on in words. They hold no number, so the sum leaves the amount out. */
  worded: { view: WorkbookView; amount: string }[];
}

/** One line that every workbook has once, added, with how the filers answered it. */
export function lineAnswers(views: readonly WorkbookView[], schedule: string, line: string): LineAnswers {
  const sum = sumCells(views, [[schedule, line]]);
  let above = 0;
  let zero = 0;
  const worded: LineAnswers['worded'] = [];
  for (const view of views) {
    const cell = view.cell(schedule, line);
    const read = readCell(cell);
    if (read.kind === 'figure' && read.value > 0n) above += 1;
    if (read.kind === 'figure' && read.value === 0n) zero += 1;
    const amount = read.kind === 'words' ? /^\$?(\d[\d,]*(?:\.\d+)?)/.exec(cell!.amountAsFiled.trim())?.[1] : undefined;
    if (amount) worded.push({ view, amount: amount.replaceAll(',', '') });
  }
  return { sum, above, zero, none: sum.looked - sum.cells, worded };
}

/** The cells left out, in words: "2 empty and 1 with words". Empty text when none. */
export function leftOutWords(left: Record<LeftOutKind, number>): string {
  const parts = [
    left.empty > 0 ? `${left.empty} empty` : '',
    left.words > 0 ? `${left.words} with words where a figure belongs` : '',
    left.withheld > 0 ? `${left.withheld} withheld` : '',
  ].filter((p) => p !== '');
  return parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/** The file name without its extension. */
export const fileStem = (sourceFile: string): string => sourceFile.replace(/\.[^.]+$/, '');

/** The 340B ID typed inside a workbook (the identity cell), or empty. */
export const typedId = (v: WorkbookView): string => (v.cell('identity', 'hrsa_id')?.answerAsFiled ?? '').trim();

export interface FilerGroup {
  entityId: string;
  views: WorkbookView[];
}

/** The filers that have more than one workbook, found from the data (entities with more than one filing). */
export function repeatedFilers(views: readonly WorkbookView[]): FilerGroup[] {
  const byEntity = new Map<string, WorkbookView[]>();
  for (const v of views) {
    const list = byEntity.get(v.filing.entityId) ?? [];
    list.push(v);
    byEntity.set(v.filing.entityId, list);
  }
  return [...byEntity.entries()].filter(([, list]) => list.length > 1).map(([entityId, list]) => ({ entityId, views: list }));
}

export interface OneWorkbook {
  group: FilerGroup;
  /** The workbook the totals use. */
  used: WorkbookView;
  /** The others, left out. */
  leftOut: WorkbookView[];
}

/**
 * For each filer with more than one workbook, the one whose file name equals the 340B ID typed inside
 * it. A filer for whom that is not exactly one workbook stops the build: the rule would be guessing.
 */
export function chooseWorkbooks(views: readonly WorkbookView[]): OneWorkbook[] {
  return repeatedFilers(views).map((group) => {
    const matching = group.views.filter((v) => fileStem(v.filing.sourceFile).toUpperCase() === typedId(v).toUpperCase() && typedId(v) !== '');
    if (matching.length !== 1) {
      throw new Error(`${group.entityId}: ${matching.length} of ${group.views.length} workbooks have a file name equal to the typed ID (${group.views.map((v) => `${v.filing.sourceFile} types "${typedId(v)}"`).join('; ')})`);
    }
    return { group, used: matching[0]!, leftOut: group.views.filter((v) => v !== matching[0]) };
  });
}

/** The workbooks the totals add: every workbook, except those left out where a filer has more than one. */
export function countedWorkbooks(views: readonly WorkbookView[]): { counted: WorkbookView[]; leftOut: WorkbookView[]; rule: OneWorkbook[] } {
  const rule = chooseWorkbooks(views);
  const out = new Set(rule.flatMap((r) => r.leftOut));
  return { counted: views.filter((v) => !out.has(v)), leftOut: [...out], rule };
}

/** The five payers every table has, in the template's order, with the words for the page. */
export const PAYERS: ReadonlyArray<{ line: string; label: string }> = [
  { line: 'commercial', label: 'Commercial insurance' },
  { line: 'medicare', label: 'Medicare' },
  { line: 'medicaid', label: 'Medicaid' },
  { line: 'other_third_party', label: 'Other third-party payers' },
  { line: 'uninsured', label: 'Uninsured or self-pay' },
];

/** The schedules of each kind of figure, for the three ways a drug reaches a patient. */
export const CHANNELS: ReadonlyArray<{ id: string; label: string; cost: string; paid: string }> = [
  { id: 'in-house', label: 'Dispensed in house', cost: 'in_house_acquisition_cost', paid: 'in_house_payments_received' },
  { id: 'contract', label: 'Dispensed through contract pharmacies', cost: 'contract_acquisition_cost', paid: 'contract_payments_received' },
  { id: 'administered', label: 'Administered', cost: 'administered_acquisition_cost', paid: 'administered_payments_total' },
];

/**
 * How a table's Total cell treats its Indeterminate column. The template's total is the five payer cells, but some
 * filers' Total cell holds those and the Indeterminate cell added together. 'neither' is a total that is not
 * either sum, to the cent. Null where the Indeterminate cell or the Total holds no figure, or holds 0.
 */
export function indeterminateInTotal(view: WorkbookCells, schedule: string): 'left out' | 'added' | 'neither' | null {
  const own = readCell(view.cell(schedule, 'indeterminate'));
  const total = readCell(view.cell(schedule, 'total'));
  if (own.kind !== 'figure' || own.value === 0n || total.kind !== 'figure') return null;
  const payers = sumCells([view], PAYERS.map((p) => [schedule, p.line] as const)).value;
  const cent = 10n ** BigInt(SUM_SCALE - 2);
  const same = (a: bigint, b: bigint): boolean => (a > b ? a - b : b - a) < cent;
  if (same(total.value, payers)) return 'left out';
  return same(total.value, payers + own.value) ? 'added' : 'neither';
}

/**
 * What the Total cells of actual and of estimated payments add to, for drugs administered, as the page prints it.
 * The template's own Total cell should hold this sum. An empty cell adds nothing; null when neither cell holds a
 * figure, or when one holds words or is withheld.
 */
export function administeredAdded(view: WorkbookCells): string | null {
  const sum = sumCells([view], [['administered_payments_actual', 'total'], ['administered_payments_estimated', 'total']]);
  return sum.cells > 0 && sum.left.words === 0 && sum.left.withheld === 0 ? sum.shown : null;
}

/** What the page says when the Total cell for payments on drugs administered holds an Excel error, which is no figure. Empty otherwise. */
export function administeredError(view: WorkbookCells): string {
  const text = view.cell('administered_payments_total', 'total')?.amountAsFiled.trim() ?? '';
  const added = administeredAdded(view);
  return text.startsWith('#') && added !== null ? `The Total cell for payments on drugs administered holds an error, ${text}. The actual and estimated totals add to ${added}.` : '';
}

/** An acquisition cost typed beside the table of drugs administered while that table's own total is 0, as the page prints it. */
export function costBesideTable(view: Pick<WorkbookView, 'cell' | 'rows'>): string | null {
  const schedule = 'administered_acquisition_cost';
  const total = readCell(view.cell(schedule, 'total'));
  if (total.kind !== 'figure' || total.value !== 0n) return null;
  const typed = view.rows.filter((r) => r.schedule === schedule && /^cell_[A-Z]+$/.test(r.line)).map((r) => showCell(r, 'usd')).filter((c) => c.kind === 'figure');
  return typed.length === 1 ? typed[0]!.text : null;
}

/**
 * Tables in which a workbook's total cell and its five payer cells all hold figures, and how many of
 * those do not add to the table's own total cell (more than a tenth of a cent apart, the tolerance
 * the dataset's own checks use).
 */
export function payerCellsAgree(views: readonly WorkbookView[]): { compared: number; differ: number } {
  const tolerance = UNIT / 1000n;
  let compared = 0;
  let differ = 0;
  for (const v of views) {
    for (const ch of CHANNELS) {
      for (const schedule of [ch.cost, ch.paid]) {
        for (const block of blocksOf(v, schedule)) {
          const total = readCell(v.cell(schedule, `${block}total`));
          const parts = PAYERS.map((p) => readCell(v.cell(schedule, `${block}${p.line}`)));
          if (total.kind !== 'figure' || parts.some((p) => p.kind !== 'figure')) continue;
          compared += 1;
          const added = parts.reduce((s, p) => s + (p.kind === 'figure' ? p.value : 0n), 0n);
          const gap = added - total.value;
          if ((gap < 0n ? -gap : gap) > tolerance) differ += 1;
        }
      }
    }
  }
  return { compared, differ };
}

/** A sum short enough for a tile: "$5.40B", "$812.90M". Rounded half up from the exact sum; the tables give it to the cent. */
export function shortDollars(value: bigint): string {
  const unit = 10n ** BigInt(SUM_SCALE);
  const steps = [
    [1_000_000_000n, 'B'],
    [1_000_000n, 'M'],
    [1_000n, 'K'],
  ] as const;
  for (const [size, letter] of steps) {
    if (value >= size * unit) {
      const hundredths = (value * 100n + (size * unit) / 2n) / (size * unit);
      return `$${hundredths / 100n}.${String(hundredths % 100n).padStart(2, '0')}${letter}`;
    }
  }
  return `$${value / unit}`;
}

/** A bar's width as a percentage of a scale, to one decimal place, from exact integers. Never below 0 or above 100. */
export function barWidth(value: bigint, scale: bigint): string {
  if (scale <= 0n || value <= 0n) return '0.0';
  const tenths = (value * 1000n + scale / 2n) / scale;
  const capped = tenths > 1000n ? 1000n : tenths;
  return `${capped / 10n}.${capped % 10n}`;
}
