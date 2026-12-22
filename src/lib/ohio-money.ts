/**
 * Payments less drug cost for each Ohio filer, added by ClinX.
 *
 * In plain words: a workbook has three drug tables (dispensed in house, dispensed through contract pharmacies, and
 * administered), each with a total for what the drugs cost and a total for what the filer was paid. This adds the
 * three payments and takes away the three costs. It is not profit: staff, fees and care are not taken out.
 *
 * Which figure is a table's total:
 *  1. The table's own Total cell, as filed, even where it disagrees with the payer cells beside it.
 *  2. If that cell holds no number, or holds 0 while the rows it should add hold payments, it was never filled in.
 *     The rows are added instead: for payments on drugs administered, the totals of the Actual and Estimated rows;
 *     for any other table, its payer cells, with the Indeterminate cell where there is one.
 *  3. In the one workbook with a block for each contract pharmacy, the blocks' Total cells are added.
 * Every sum is exact (see workbook-totals.ts).
 */
import type { WorkbookView } from './data';
import { CHANNELS, PAYERS, blocksOf, readCell, type WorkbookCells } from './workbook-totals';

export type MoneyChannel = 'in-house' | 'contract' | 'administered';
export type Replaced = 'zero' | 'not a number';

export interface TableTotal {
  value: bigint;
  /** Why the rows were added in place of the Total cell. Null when the Total cell was used. */
  replaced: Replaced | null;
  /** False when the table holds no figure at all. */
  filled: boolean;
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

/** The total of one table of a workbook, by the rule at the top of this file. */
export function tableTotal(view: WorkbookCells, schedule: string): TableTotal {
  const parts = blocksOf(view, schedule).map((block): TableTotal => {
    const own = readCell(view.cell(schedule, `${block}total`));
    const rows = rowsAdded(view, schedule, block);
    if (own.kind === 'figure' && !(own.value === 0n && rows.value !== 0n)) return { value: own.value, replaced: null, filled: true };
    return { value: rows.value, replaced: rows.cells === 0 ? null : own.kind === 'figure' ? 'zero' : 'not a number', filled: rows.cells > 0 };
  });
  return {
    value: parts.reduce((a, p) => a + p.value, 0n),
    replaced: parts.find((p) => p.replaced)?.replaced ?? null,
    filled: parts.some((p) => p.filled),
  };
}

export interface ChannelMoney {
  cost: TableTotal;
  paid: TableTotal;
}

export interface FilerMoney {
  channels: Record<MoneyChannel, ChannelMoney>;
  /** Payments and cost over the three channels, and the first less the second. Scaled whole numbers. */
  paid: bigint;
  cost: bigint;
  less: bigint;
  /** 'none': no table holds a figure. 'zero': every total is 0. */
  state: 'figures' | 'zero' | 'none';
}

export function moneyOf(view: Pick<WorkbookView, 'cell'>): FilerMoney {
  const channels = Object.fromEntries(CHANNELS.map((c) => [c.id, { cost: tableTotal(view, c.cost), paid: tableTotal(view, c.paid) }])) as Record<MoneyChannel, ChannelMoney>;
  const all = Object.values(channels);
  const paid = all.reduce((a, c) => a + c.paid.value, 0n);
  const cost = all.reduce((a, c) => a + c.cost.value, 0n);
  const state = !all.some((c) => c.cost.filled || c.paid.filled) ? 'none' : all.every((c) => c.cost.value === 0n && c.paid.value === 0n) ? 'zero' : 'figures';
  return { channels, paid, cost, less: paid - cost, state };
}

/** The tables whose Total cell was never filled in, so that their rows were added instead, and the workbooks they are in. */
export function replacedTotals(views: readonly Pick<WorkbookView, 'cell'>[]): { tables: number; workbooks: number; administered: number } {
  const books = views.map((v) => Object.entries(moneyOf(v).channels).flatMap(([id, c]) => [c.cost, c.paid].filter((t) => t.replaced).map((t) => ({ id, payments: t === c.paid }))));
  const all = books.flat();
  return { tables: all.length, workbooks: books.filter((b) => b.length > 0).length, administered: all.filter((t) => t.id === 'administered' && t.payments).length };
}
