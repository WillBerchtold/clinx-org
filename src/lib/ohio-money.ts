/**
 * What the 340B drugs left an Ohio filer after their cost, added by ClinX. Every Ohio page that prints such an
 * amount takes it from here.
 *
 * In plain words: a workbook has three drug tables (dispensed in house, dispensed through contract pharmacies, and
 * administered), each with a total for what the drugs cost and a total for what the filer was paid.
 *
 *  1. A table counts when it gives both a cost and payments above 0. With only one of the two there is nothing to
 *     subtract, and a cost with no payments may be a cell left empty. A blank is not a zero.
 *  2. A filer counts when one of its tables does, also when the drugs cost more than was paid for them.
 *  3. The form's total for contract pharmacies adds five payer columns and leaves the Indeterminate column out. Where
 *     a filer filled that column for cost and for payments, and the total does leave it out, it is added. A column
 *     that repeats the total is not.
 *
 * Which figure is a table's total:
 *  a. The table's own Total cell, as filed, even where it disagrees with the payer cells beside it.
 *  b. If that cell holds no number, or holds 0 while the rows it should add hold payments, it was never filled in.
 *     The rows are added instead: for payments on drugs administered, the totals of the Actual and Estimated rows;
 *     for any other table, its payer cells, with the Indeterminate cell where there is one.
 *  c. In the one workbook with a block for each contract pharmacy, the blocks' Total cells are added.
 *
 * What is left is not profit: staff, fees and care are not taken out. Every sum is exact (see workbook-totals.ts).
 */
import { CHANNELS, PAYERS, SUM_SCALE, blocksOf, indeterminateInTotal, readCell, type WorkbookCells } from './workbook-totals';

export type MoneyChannel = 'in-house' | 'contract' | 'administered';
export type Replaced = 'zero' | 'not a number';

export interface TableTotal {
  value: bigint;
  /** Why the rows were added in place of the Total cell. Null when the Total cell was used. */
  replaced: Replaced | null;
}

const LINES = [...PAYERS.map((p) => p.line), 'indeterminate'];

function rowsAdded(view: WorkbookCells, schedule: string, block: string): { value: bigint; cells: number } {
  const cells: ReadonlyArray<readonly [string, string]> =
    schedule === 'administered_payments_total'
      ? [['administered_payments_actual', 'total'], ['administered_payments_estimated', 'total']]
      : LINES.map((l) => [schedule, l] as const);
  let value = 0n;
  let count = 0;
  for (const [s, l] of cells) {
    const read = readCell(view.cell(s, `${block}${l}`));
    if (read.kind === 'figure') {
      value += read.value;
      count += 1;
    }
  }
  return { value, cells: count };
}

/** The total of one table of a workbook, by rules a to c at the top of this file. */
export function tableTotal(view: WorkbookCells, schedule: string): TableTotal {
  const parts = blocksOf(view, schedule).map((block): TableTotal => {
    const own = readCell(view.cell(schedule, `${block}total`));
    const rows = rowsAdded(view, schedule, block);
    if (own.kind === 'figure' && !(own.value === 0n && rows.value !== 0n)) return { value: own.value, replaced: null };
    return { value: rows.value, replaced: rows.cells === 0 ? null : own.kind === 'figure' ? 'zero' : 'not a number' };
  });
  return { value: parts.reduce((a, p) => a + p.value, 0n), replaced: parts.find((p) => p.replaced)?.replaced ?? null };
}

export type WayState = 'counted' | 'cost only' | 'payments only' | 'none';
/** One of the three ways a drug reaches a patient. */
export interface Way {
  cost: bigint;
  paid: bigint;
  /** Payments less cost of a table that counts; 0 for one that does not. */
  left: bigint;
  state: WayState;
}

export interface FilerMoney {
  ways: Record<MoneyChannel, Way>;
  /** What the Indeterminate column added to the contract pharmacy table. Null when nothing was added. */
  added: { cost: bigint; paid: bigint; prescriptions: bigint } | null;
  /** The tables that count, added: payments, cost, and the first less the second. */
  paid: bigint;
  cost: bigint;
  left: bigint;
  /** Whether any table counts. */
  counted: boolean;
}

const figure = (view: WorkbookCells, schedule: string, line: string): bigint | null => {
  const read = readCell(view.cell(schedule, line));
  return read.kind === 'figure' ? read.value : null;
};

const UNIT = 10n ** BigInt(SUM_SCALE);
/** The Indeterminate column of a contract pharmacy table, when the form's own total leaves it out. */
export function indeterminateLeftOut(view: WorkbookCells): FilerMoney['added'] {
  const [cost, paid] = ['contract_acquisition_cost', 'contract_payments_received'].map((schedule) => {
    const [own, total] = [figure(view, schedule, 'indeterminate'), figure(view, schedule, 'total')];
    if (own === null || total === null || own <= 0n || total === 0n || indeterminateInTotal(view, schedule) !== 'left out') return null;
    // A column within a dollar of the total repeats it.
    const gap = own > total ? own - total : total - own;
    return gap < UNIT ? null : own;
  });
  return cost && paid ? { cost, paid, prescriptions: figure(view, 'contract_rx_340b', 'indeterminate') ?? 0n } : null;
}

function wayOf(cost: bigint, paid: bigint): Way {
  const state: WayState = cost > 0n && paid > 0n ? 'counted' : cost !== 0n ? 'cost only' : paid !== 0n ? 'payments only' : 'none';
  return { cost, paid, left: state === 'counted' ? paid - cost : 0n, state };
}

export function moneyOf(view: WorkbookCells): FilerMoney {
  const added = indeterminateLeftOut(view);
  const ways = Object.fromEntries(CHANNELS.map((c) => {
    const more = c.id === 'contract' && added ? added : { cost: 0n, paid: 0n };
    return [c.id, wayOf(tableTotal(view, c.cost).value + more.cost, tableTotal(view, c.paid).value + more.paid)];
  })) as Record<MoneyChannel, Way>;
  const counted = Object.values(ways).filter((w) => w.state === 'counted');
  const add = (of: (w: Way) => bigint): bigint => counted.reduce((a, w) => a + of(w), 0n);
  return { ways, added, paid: add((w) => w.paid), cost: add((w) => w.cost), left: add((w) => w.left), counted: counted.length > 0 };
}

/**
 * The line at a drug table with a cost and no payments (rule 1), so that a reader does not subtract. Undefined for any
 * other table. A workbook with two such tables gives the reason at the first and does not repeat it at the second.
 */
export function costOnlyMark(view: WorkbookCells, id: string): string | undefined {
  const { ways } = moneyOf(view);
  const alike = CHANNELS.filter((c) => ways[c.id as MoneyChannel].state === 'cost only');
  const at = alike.findIndex((c) => c.id === id);
  if (at < 0) return undefined;
  const why = at === 0 ? 'A 0 can mean none was paid or none was reported, so do not subtract.' : 'Here too, do not subtract.';
  return `Drugs ${alike[at]!.label.toLowerCase()} have a cost here and no payments above 0. ${why}`;
}

/** The tables of a workbook whose Total cell was never filled in, so that their rows were added instead. */
export const totalsReplaced = (view: WorkbookCells): { id: string; payments: boolean }[] =>
  CHANNELS.flatMap((c) => [{ schedule: c.cost, id: c.id, payments: false }, { schedule: c.paid, id: c.id, payments: true }])
    .filter((t) => tableTotal(view, t.schedule).replaced !== null)
    .map(({ id, payments }) => ({ id, payments }));
/** How many such tables there are, and the workbooks they are in. */
export function replacedTotals(views: readonly WorkbookCells[]): { tables: number; workbooks: number; administered: number } {
  const books = views.map(totalsReplaced);
  const all = books.flat();
  return { tables: all.length, workbooks: books.filter((b) => b.length > 0).length, administered: all.filter((t) => t.id === 'administered' && t.payments).length };
}
