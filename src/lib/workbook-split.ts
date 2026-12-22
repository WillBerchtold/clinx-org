/**
 * Tables whose payer figures look like one total split by a share.
 *
 * In plain words: take one of a workbook's three drug tables. For each payer column, divide the payments by the
 * acquisition cost. If the answer is the same in every column, the filer did not have five separate figures. It had
 * a total and split it. The table is still the filer's own answer, and splitting is ordinary accounting, but what
 * it says about any one payer is an estimate, so the page says that beside it.
 *
 * The test: three payer columns or more with an acquisition cost over $100 and a figure for payments, and the
 * ratios no more than 1% apart (the largest less the smallest, over the largest). For drugs administered, payments
 * are the template's TOTAL table; where every payer cell there is 0 or holds no figure, they are the Actual and
 * Estimated tables added. The figures are read exactly, as whole numbers, like the sums in workbook-totals.ts.
 */
import type { WorkbookView } from './data';
import { CHANNELS, PAYERS, SUM_SCALE, blocksOf, readCell, scaledToText, toScaled, type WorkbookCells } from './workbook-totals';
import { roundDecimal } from './workbook';

const UNIT = 10n ** BigInt(SUM_SCALE);
/** Payer columns with a cost at or under this are left out of the test: a ratio of two small figures says little. */
const SMALL_COST = 100n * UNIT;
const MIN_COLUMNS = 3;

/** The words the pages put on such a table. */
export const SPLIT_MARK = 'One ratio in every payer column. Read these as an estimate.';
/** The same where a column too small for the test has a ratio of its own. */
export const SPLIT_MARK_BUT_ONE = 'One ratio in every payer column but one. Read these as an estimate.';

export interface Ratios {
  /** Payer columns tested. */
  columns: number;
  /** The smallest and the largest ratio, scaled as the sums are. */
  low: bigint;
  high: bigint;
}

/** Payments over cost for each pair that can be tested. Null when fewer than three can. */
export function ratiosOf(pairs: readonly { cost: bigint; paid: bigint }[]): Ratios | null {
  const ratios = pairs.filter((p) => p.cost > SMALL_COST).map((p) => (p.paid * UNIT) / p.cost);
  if (ratios.length < MIN_COLUMNS) return null;
  return { columns: ratios.length, low: ratios.reduce((a, b) => (b < a ? b : a)), high: ratios.reduce((a, b) => (b > a ? b : a)) };
}

/** True when the ratios are no more than `percent` apart. A table whose payments are all 0 has no ratio to share. */
export const within = (r: Ratios, percent: bigint): boolean => r.high > 0n && (r.high - r.low) * 100n <= r.high * percent;

/** A ratio to two decimals: "3.15". */
export const shownRatio = (value: bigint): string => roundDecimal(scaledToText(value), 2) ?? '';

/** The payer pairs of one drug table of a workbook, in one block of figures. */
function pairsOf(view: WorkbookCells, channel: string, block: string): { label: string; cost: bigint; paid: bigint }[] {
  const ch = CHANNELS.find((c) => c.id === channel)!;
  const figure = (schedule: string, line: string): bigint | null => {
    const read = readCell(view.cell(schedule, `${block}${line}`));
    return read.kind === 'figure' ? read.value : null;
  };
  const totals = PAYERS.map((p) => figure(ch.paid, p.line));
  const own = channel === 'administered' && totals.every((v) => v === null || v === 0n);
  return PAYERS.flatMap((p, i) => {
    const cost = figure(ch.cost, p.line);
    const parts = own ? [figure('administered_payments_actual', p.line), figure('administered_payments_estimated', p.line)].filter((v) => v !== null) : [];
    const paid = parts.length > 0 ? parts.reduce((a, b) => a + b, 0n) : totals[i]!;
    return cost === null || paid === null ? [] : [{ label: p.label, cost, paid }];
  });
}

export interface PayerSplit {
  channel: string;
  /** Payments for each dollar of cost, to two decimals. */
  ratio: string;
  columns: number;
  /** A column the test leaves out because its cost is small, when its ratio is not the one the others share. */
  butOne?: { label: string; cost: bigint; paid: bigint };
}

/** The ratios of one drug table, block by block; a block that cannot be tested is left out. */
export const tested = (view: WorkbookCells, channel: string): Ratios[] =>
  blocksOf(view, CHANNELS.find((c) => c.id === channel)!.cost).flatMap((b) => ratiosOf(pairsOf(view, channel, b)) ?? []);

/** The one column with a cost of $100 or less that does not fit the ratio of the others, to the two decimals shown. The build stops at two. */
function smallOdd(view: WorkbookCells, channel: string, r: Ratios): Pick<PayerSplit, 'butOne'> {
  const odd = pairsOf(view, channel, '').filter((p) => p.cost > 0n && p.cost <= SMALL_COST && shownRatio((p.paid * UNIT) / p.cost) !== shownRatio(r.high));
  if (odd.length > 1) throw new Error(`${channel}: two small payer columns with a ratio of their own; the page has words for one`);
  return odd[0] ? { butOne: odd[0] } : {};
}

/** The drug tables of a workbook that repeat one ratio of payments to cost in every payer column. */
export function payerSplits(view: WorkbookCells): PayerSplit[] {
  return CHANNELS.flatMap((ch): PayerSplit[] => {
    const [r, ...more] = tested(view, ch.id);
    // The one workbook with a block for each contract pharmacy is not marked as a whole; a test holds that none of its blocks repeats a ratio.
    return r && more.length === 0 && within(r, 1n) ? [{ channel: ch.id, ratio: shownRatio(r.high), columns: r.columns, ...smallOdd(view, ch.id, r) }] : [];
  });
}

/** Filers whose workbook says it splits by payer: the file, and the words, which stand in the cell for notes on contract pharmacies. */
const SAY_SO: Readonly<Record<string, string>> = {
  'CAH36132900.xlsx': 'Based on Payor Mix',
  'CHC11332.xlsx': 'aggregate acquistion cost allocated based on payments received',
};

/** The filer's own words on its split, with the cell they are in. The build stops when the cell no longer holds them. */
export function saysSplit(view: Pick<WorkbookView, 'cell' | 'filing'>): { words: string; cell: string } | null {
  const words = SAY_SO[view.filing.sourceFile];
  if (!words) return null;
  const row = view.cell('contract_pharmacy_notes', 'indeterminate_explanation');
  if (!row?.answerAsFiled.includes(words)) throw new Error(`${view.filing.sourceFile}: the note on its split no longer says "${words}"`);
  return { words, cell: row.sourceCell };
}

/** What a page says of its split tables, once, with the ratio of each: "3.15 in house and 2.20 for contract pharmacies". */
export function splitRatios(splits: readonly PayerSplit[]): string {
  const where: Readonly<Record<string, string>> = { 'in-house': 'in house', contract: 'for contract pharmacies', administered: 'for drugs administered' };
  const said = splits.map((s) => `${s.ratio} ${where[s.channel]}`);
  return said.length < 2 ? said.join('') : `${said.slice(0, -1).join(', ')} and ${said.at(-1)}`;
}

/**
 * The same division for a state's report of totals by payer (Idaho): payments over acquisition cost, row by row.
 * Its ratios are about 3% apart, so it does not pass the test above and is marked in words of its own. Null when
 * the report lacks one of the two tables or the ratios are more than 5% apart.
 */
export function stateRatios(view: { payerTables: readonly { spec: { schedule: string }; rows: readonly { row: { label: string }; figure: { printed: string } }[] }[] }): { rows: number; low: string; high: string } | null {
  const table = (schedule: string) => view.payerTables.find((t) => t.spec.schedule === schedule)?.rows.slice(0, -1);
  const [cost, paid] = [table('acquisition_cost'), table('payments_received')];
  if (!cost || !paid) return null;
  const figure = (printed: string): bigint => toScaled(printed.replace(/[$,]/g, '')) ?? 0n;
  const r = ratiosOf(cost.flatMap((c) => { const p = paid.find((x) => x.row.label === c.row.label); return p ? [{ cost: figure(c.figure.printed), paid: figure(p.figure.printed) }] : []; }));
  return r && within(r, 5n) ? { rows: r.columns, low: shownRatio(r.low), high: shownRatio(r.high) } : null;
}
