/**
 * Where Ohio's 340B money comes in: payments less drug cost by the way a drug reached the patient, what contract
 * pharmacies and administrators were paid out of it, and the uninsured column beside the commercial one.
 *
 * In plain words, the rule for an amount on this page:
 *  1. A drug table counts when it gives both a cost and payments above 0. With only one of the two there is nothing
 *     to subtract, and a cost with no payments may be a cell left empty.
 *  2. A table's total is the one ohio-money.ts reads.
 *  3. The form's total for contract pharmacies adds five payer columns and leaves the Indeterminate column out.
 *     Where a filer filled that column for cost and for payments, and the total does leave it out, it is added. A
 *     column that repeats the total is not.
 * Every amount is added from the dataset when the site is built, exactly (see workbook-totals.ts).
 */
import { toCsv } from './drug-groups';
import { LARGEST, PRISONS, estimated, filers, share, sum, type Filer, type GroupId } from './ohio-accounting';
import type { MoneyChannel } from './ohio-money';
import { SITE_URL } from './site';
import { roundDecimal } from './workbook';
import { payerSplits } from './workbook-split';
import { SUM_SCALE, blocksOf, indeterminateInTotal, readCell, scaledToText } from './workbook-totals';

export const MONEY_CSV = '/data/ohio-340b-money-2025.csv';
const UNIT = 10n ** BigInt(SUM_SCALE);

/** The three ways, in the order the page prints them. */
export const WAYS: ReadonlyArray<{ id: MoneyChannel; label: string }> = [
  { id: 'in-house', label: 'Own pharmacy' },
  { id: 'contract', label: 'Contract pharmacies' },
  { id: 'administered', label: 'Clinic' },
];

export type WayState = 'counted' | 'cost only' | 'payments only' | 'none';
export interface Way {
  cost: bigint;
  paid: bigint;
  /** Payments less cost of a table that counts; 0 for one that does not. */
  left: bigint;
  state: WayState;
}
export interface FilerWays {
  filer: Filer;
  ways: Record<MoneyChannel, Way>;
  /** The tables that count, added. */
  left: bigint;
  counted: boolean;
  /** What the Indeterminate column added to the contract pharmacy table. Null when nothing was added. */
  added: { cost: bigint; paid: bigint; prescriptions: bigint } | null;
}

const figure = (f: Filer, schedule: string, line: string): bigint | null => {
  const read = readCell(f.view.cell(schedule, line));
  return read.kind === 'figure' ? read.value : null;
};

/** The Indeterminate column of a contract pharmacy table, when the form's own total leaves it out. */
export function indeterminateLeftOut(f: Filer): FilerWays['added'] {
  const [costs, payments] = ['contract_acquisition_cost', 'contract_payments_received'] as const;
  const out = [costs, payments].map((schedule) => {
    const [own, total] = [figure(f, schedule, 'indeterminate'), figure(f, schedule, 'total')];
    if (own === null || total === null || own <= 0n || total === 0n || indeterminateInTotal(f.view, schedule) !== 'left out') return null;
    // A column within a dollar of the total repeats it.
    const gap = own > total ? own - total : total - own;
    return gap < UNIT ? null : own;
  });
  const [cost, paid] = out;
  return cost && paid ? { cost, paid, prescriptions: figure(f, 'contract_rx_340b', 'indeterminate') ?? 0n } : null;
}

function wayOf(cost: bigint, paid: bigint): Way {
  const state: WayState = cost > 0n && paid > 0n ? 'counted' : cost !== 0n ? 'cost only' : paid !== 0n ? 'payments only' : 'none';
  return { cost, paid, left: state === 'counted' ? paid - cost : 0n, state };
}

let cached: FilerWays[] | null = null;
/** Every filer, by name, with its three ways. */
export function filerWays(): FilerWays[] {
  cached ??= filers().map((filer) => {
    const added = indeterminateLeftOut(filer);
    const ways = Object.fromEntries(WAYS.map(({ id }) => {
      const { cost, paid } = filer.money.channels[id];
      const more = id === 'contract' && added ? added : { cost: 0n, paid: 0n };
      return [id, wayOf(cost.value + more.cost, paid.value + more.paid)];
    })) as Record<MoneyChannel, Way>;
    return { filer, ways, added, left: sum(Object.values(ways).map((w) => w.left)), counted: Object.values(ways).some((w) => w.state === 'counted') };
  });
  return cached;
}

export const inGroup = (list: readonly FilerWays[], id: GroupId): FilerWays[] => list.filter((r) => r.filer.group === id);
/** The seven hospitals that filed Cleveland Clinic's one text, the largest filer among them. */
export const inLargestSystem = (r: FilerWays): boolean => r.filer.sharedText === 'Cleveland Clinic';
export const isLargest = (r: FilerWays): boolean => r.filer.id === LARGEST;
export const withEstimate = (r: FilerWays): boolean => estimated(r.filer) !== 0n;

export function waysOf(list: readonly FilerWays[]) {
  const total = sum(list.map((r) => r.left));
  const row = (id: MoneyChannel) => {
    const left = sum(list.map((r) => r.ways[id].left));
    return { left, filers: list.filter((r) => r.ways[id].state === 'counted').length, ...share(left, total) };
  };
  return { filers: list.length, total, by: { 'in-house': row('in-house'), contract: row('contract'), administered: row('administered') } };
}
/** Filers' own estimates of what they were paid for drugs given in the clinic, over the tables that count. */
export function clinicEstimates(list: readonly FilerWays[]) {
  const mine = list.filter((r) => r.ways.administered.state === 'counted');
  const total = sum(mine.map((r) => estimated(r.filer)));
  return { total, filers: mine.filter(withEstimate).length, tables: mine.length, share: share(total, sum(mine.map((r) => r.ways.administered.paid))) };
}
/** Filers whose own pharmacy table and clinic table hold the same cost and the same payments. Both tables count. */
export const sameInBoth = (rows: readonly FilerWays[]): FilerWays[] =>
  rows.filter(({ ways: { 'in-house': own, administered: clinic } }) => own.state === 'counted' && clinic.state === 'counted' && own.cost === clinic.cost && own.paid === clinic.paid);

/** The way that brought a filer the most. Null for a filer with no table that counts. */
export const mainWay = (r: FilerWays): MoneyChannel | null =>
  WAYS.map((w) => w.id).filter((id) => r.ways[id].state === 'counted').reduce<MoneyChannel | null>((a, b) => (a === null || r.ways[b].left > r.ways[a].left ? b : a), null);
export const tablesThat = (list: readonly FilerWays[], state: WayState): { row: FilerWays; way: MoneyChannel }[] =>
  list.flatMap((row) => WAYS.filter((w) => row.ways[w.id].state === state).map((w) => ({ row, way: w.id })));

/** From the total of the page on accountings to the total of this one, step by step. */
export function bridge(list: readonly FilerWays[]) {
  const up = list.filter((r) => r.filer.money.less > 0n);
  const costOnly = tablesThat(list, 'cost only');
  const paymentsOnly = tablesThat(list, 'payments only');
  const of = (t: { row: FilerWays; way: MoneyChannel }): Way => t.row.ways[t.way];
  const steps = {
    accounting: { count: up.length, amount: sum(up.map((r) => r.filer.money.less)) },
    below: { count: list.filter((r) => r.filer.money.less < 0n).length, amount: sum(list.filter((r) => r.filer.money.less < 0n).map((r) => r.filer.money.less)) },
    indeterminate: { count: list.filter((r) => r.added).length, amount: sum(list.map((r) => (r.added ? r.added.paid - r.added.cost : 0n))) },
    costOnly: { count: costOnly.length, amount: sum(costOnly.map((t) => of(t).cost - of(t).paid)) },
    paymentsOnly: { count: paymentsOnly.length, amount: -sum(paymentsOnly.map((t) => of(t).paid - of(t).cost)) },
  };
  const total = sum(list.map((r) => r.left));
  if (sum(Object.values(steps).map((s) => s.amount)) !== total) throw new Error('Ohio: the steps from one total to the other do not add up');
  return { ...steps, total };
}

// ---- Middles ----
const number = (value: bigint): number => Number(scaledToText(value));
/** The value a given part of the way through a list in order, between two neighbors when it falls between them. */
export function partWay(values: readonly number[], part: number): number {
  const s = [...values].sort((a, b) => a - b);
  if (s.length === 0) throw new Error('No middle of an empty list');
  const at = (s.length - 1) * part;
  const low = Math.floor(at);
  return s[low]! + (at - low) * ((s[low + 1] ?? s[low]!) - s[low]!);
}
/** Under this many filers a middle says little, and the page prints none. */
export const FEW = 5;
export interface Spread { filers: number; middle: number; low: number; high: number }
/** The middle of a list and the ends of its middle half. Null for a short list. */
export const spread = (values: readonly number[]): Spread | null =>
  values.length < FEW ? null : { filers: values.length, middle: partWay(values, 0.5), low: partWay(values, 0.25), high: partWay(values, 0.75) };

// ---- What contract pharmacies and administrators were paid ----
/** A fee as typed, when the cell holds a figure. */
export const feeCell = (f: Filer, line: 'contract_pharmacies' | 'third_party_administrators'): bigint | null => figure(f, 'costs', line);
export interface FeeRow {
  row: FilerWays;
  left: bigint;
  toPharmacies: bigint;
  toAdministrators: bigint;
  /** 340B prescriptions at contract pharmacies. Null when a count is withheld or not a figure. */
  prescriptions: bigint | null;
}
/** 340B prescriptions filled by contract pharmacies, with the Indeterminate column where its money was added. */
export function contractPrescriptions(r: FilerWays): bigint | null {
  const totals = blocksOf(r.filer.view, 'contract_rx_340b').map((b) => figure(r.filer, 'contract_rx_340b', `${b}total`));
  return totals.some((t) => t === null) ? null : sum(totals as bigint[]) + (r.added?.prescriptions ?? 0n);
}
/** Contract pharmacy tables that count and left money, and the ones among them with a payment to pharmacies. */
export function feeLists(list: readonly FilerWays[]) {
  const tables = list.filter((r) => r.ways.contract.state === 'counted');
  const above = tables.filter((r) => r.ways.contract.left > 0n);
  const paying = above.flatMap((row): FeeRow[] => {
    const to = feeCell(row.filer, 'contract_pharmacies');
    return to !== null && to > 0n ? [{ row, left: row.ways.contract.left, toPharmacies: to, toAdministrators: feeCell(row.filer, 'third_party_administrators') ?? 0n, prescriptions: contractPrescriptions(row) }] : [];
  });
  return { tables, above, paying };
}
export const MIN_PRESCRIPTIONS = 100n;
export function feeSummary(rows: readonly FeeRow[]) {
  const left = sum(rows.map((r) => r.left));
  const withAdministrator = rows.filter((r) => r.toAdministrators > 0n);
  const enough = rows.filter((r) => r.prescriptions !== null && r.prescriptions >= MIN_PRESCRIPTIONS * UNIT);
  const each = (list: readonly FeeRow[], of: (r: FeeRow) => bigint): Spread | null => spread(list.map((r) => number(of(r)) / number(r.prescriptions!)));
  return {
    filers: rows.length,
    left,
    toPharmacies: share(sum(rows.map((r) => r.toPharmacies)), left),
    toAdministrators: share(sum(rows.map((r) => r.toAdministrators)), left),
    pharmacies: spread(rows.map((r) => (100 * number(r.toPharmacies)) / number(r.left))),
    administrators: spread(withAdministrator.map((r) => (100 * number(r.toAdministrators)) / number(r.left))),
    withAdministrator: withAdministrator.length,
    both: spread(rows.map((r) => (100 * number(r.toPharmacies + r.toAdministrators)) / number(r.left))),
    more: rows.filter((r) => r.toPharmacies > r.left).length,
    each: {
      filers: enough.length,
      withheld: rows.filter((r) => r.prescriptions === null).length,
      few: rows.filter((r) => r.prescriptions !== null && r.prescriptions < MIN_PRESCRIPTIONS * UNIT).length,
      left: each(enough, (r) => r.left),
      pharmacies: each(enough, (r) => r.toPharmacies),
      administrators: each(enough.filter((r) => r.toAdministrators > 0n), (r) => r.toAdministrators),
    },
  };
}

// ---- The uninsured column beside the commercial one ----
export interface PayerColumn { prescriptions: number; cost: number; paid: number; over: number; ratio: number }
export interface Beside { row: FilerWays; uninsured: PayerColumn; commercial: PayerColumn | null }
type Pharmacy = 'in-house' | 'contract';
const payerColumn = (f: Filer, way: Pharmacy, payer: string): PayerColumn | null => {
  const key = way === 'contract' ? 'contract' : 'in_house';
  const [count, cost, paid] = ['rx_340b', 'acquisition_cost', 'payments_received'].map((s) => figure(f, `${key}_${s}`, payer)) as [bigint | null, bigint | null, bigint | null];
  if (count === null || cost === null || paid === null || count < MIN_PRESCRIPTIONS * UNIT || cost <= 0n) return null;
  const n = number(count);
  return { prescriptions: n, cost: number(cost) / n, paid: number(paid) / n, over: number(paid - cost) / n, ratio: number(paid) / number(cost) };
};
/** Filers with 100 uninsured prescriptions or more and a cost for them. Left out: the prisons, and tables that split one number by payer. */
export function besideCommercial(list: readonly FilerWays[], way: Pharmacy) {
  const all = list.flatMap((row): Beside[] => {
    const uninsured = row.filer.id === PRISONS ? null : payerColumn(row.filer, way, 'uninsured');
    return uninsured ? [{ row, uninsured, commercial: payerColumn(row.filer, way, 'commercial') }] : [];
  });
  const rows = all.filter((r) => !payerSplits(r.row.filer.view).some((s) => s.channel === way));
  const pairs = rows.filter((r): r is Beside & { commercial: PayerColumn } => r.commercial !== null);
  const middle = (of: (r: (typeof pairs)[number]) => number, from: readonly (typeof pairs)[number][] = pairs): number => partWay(from.map(of), 0.5);
  return { rows, pairs, splitLeftOut: all.length - rows.length, middle };
}

// ---- The download ----
const plain = (value: bigint): string => roundDecimal(scaledToText(value), 2) ?? '';
/** Shares of one filer's amount: printed only when no way of the filer is below zero, so that they add to the whole. */
export const shareOf = (r: FilerWays, way: MoneyChannel): { value: number; shown: string } | null =>
  r.left > 0n && r.ways[way].state === 'counted' && Object.values(r.ways).every((w) => w.left >= 0n) ? share(r.ways[way].left, r.left) : null;
/** A fee as a share of what contract pharmacy drugs left. Null without a fee, or with nothing left to take a share of. */
export const feeShare = (r: FilerWays, line: 'contract_pharmacies' | 'third_party_administrators'): { value: number; shown: string } | null => {
  const fee = feeCell(r.filer, line);
  return fee !== null && fee > 0n && r.ways.contract.left > 0n ? share(fee, r.ways.contract.left) : null;
};
/** The four columns of one way, each with its own words, since the page lists them all. */
const ofWay = (id: MoneyChannel, name: string, [cost, paid, left, part]: readonly [string, string, string, string]): { key: string; holds: string; value: (r: FilerWays) => string }[] => {
  const w = (r: FilerWays): Way => r.ways[id];
  return [
    { key: `${name}_drug_cost`, holds: cost, value: (r) => (w(r).cost === 0n ? '' : plain(w(r).cost)) },
    { key: `${name}_payments`, holds: paid, value: (r) => (w(r).paid === 0n ? '' : plain(w(r).paid)) },
    { key: `${name}_left`, holds: left, value: (r) => (w(r).state === 'counted' ? plain(w(r).left) : '') },
    { key: `${name}_share`, holds: part, value: (r) => shareOf(r, id)?.value.toFixed(1) ?? '' },
  ];
};
const each = (way: Pharmacy, payer: 'uninsured' | 'commercial') => (r: FilerWays): string => {
  const found = besideCommercial([r], way).rows[0]?.[payer];
  return found ? found.over.toFixed(2) : '';
};
export const MONEY_COLUMNS: ReadonlyArray<{ key: string; holds: string; value: (r: FilerWays) => string }> = [
  { key: 'id_340b', holds: 'The 340B ID or IDs on the workbook.', value: (r) => r.filer.view.entities.map((e) => e.id).join(' ') },
  { key: 'filer', holds: "The name in HRSA's list, or the ID when the list does not have it.", value: (r) => r.filer.name },
  { key: 'group', holds: 'Hospital, health center or other grantee.', value: (r) => ({ hospital: 'hospital', 'health-center': 'health center', other: 'other grantee' })[r.filer.group] },
  ...ofWay('in-house', 'own_pharmacy', [
    "Acquisition cost of 340B drugs filled at the filer's own pharmacies, in dollars. Empty with no figure or 0.", 'Payments received for those drugs, empty by the same rule.',
    'Payments less cost. Empty when either is missing, and then not in the total.', "Percent of the filer's total. Empty when one of its three amounts is below 0.",
  ]),
  ...ofWay('contract', 'contract', ['Acquisition cost at contract pharmacies.', 'Payments received for drugs filled there.', 'Contract pharmacy payments less cost.', 'Percent of the total that contract pharmacies brought.']),
  { key: 'indeterminate_added', holds: 'yes where the contract amounts hold the Indeterminate column, which the total on the form leaves out.', value: (r) => (r.added ? 'yes' : 'no') },
  ...ofWay('administered', 'clinic', ['Acquisition cost of clinic and infusion drugs.', 'Payments for them, actual and estimated.', 'Clinic payments less cost.', 'Percent of the total that clinic drugs brought.']),
  { key: 'clinic_payments_estimated', holds: "The part of the clinic payments that is the filer's estimate.", value: (r) => (estimated(r.filer) === 0n ? '' : plain(estimated(r.filer))) },
  { key: 'total_left', holds: 'The three amounts left, added.', value: (r) => (r.counted ? plain(r.left) : '') },
  { key: 'paid_to_pharmacies', holds: 'What the filer says it paid contract pharmacies. Empty when the cell holds no figure.', value: (r) => { const v = feeCell(r.filer, 'contract_pharmacies'); return v === null ? '' : plain(v); } },
  { key: 'pharmacies_share', holds: 'paid_to_pharmacies as a percent of contract_left. Empty when either is missing or nothing was left.', value: (r) => feeShare(r, 'contract_pharmacies')?.value.toFixed(1) ?? '' },
  { key: 'paid_to_administrators', holds: 'What it says it paid 340B administrators, for any of its pharmacies.', value: (r) => { const v = feeCell(r.filer, 'third_party_administrators'); return v === null ? '' : plain(v); } },
  { key: 'administrators_share', holds: 'paid_to_administrators as a percent of contract_left, by the same rule.', value: (r) => feeShare(r, 'third_party_administrators')?.value.toFixed(1) ?? '' },
  { key: 'own_uninsured_over_cost', holds: 'Own pharmacies, uninsured column: payments less cost for each prescription. Empty for a filer the page does not count.', value: each('in-house', 'uninsured') },
  { key: 'own_commercial_over_cost', holds: 'The commercial column of the same table.', value: each('in-house', 'commercial') },
  { key: 'contract_uninsured_over_cost', holds: 'Contract pharmacies, uninsured column, counted the same way.', value: each('contract', 'uninsured') },
  { key: 'contract_commercial_over_cost', holds: 'And its commercial column.', value: each('contract', 'commercial') },
  { key: 'workbook_page', holds: "The filer's page on ClinX.", value: (r) => `${SITE_URL}${r.filer.view.path}` },
];
export const moneyCsv = (): string => toCsv(MONEY_COLUMNS.map((c) => c.key), filerWays().map((r) => MONEY_COLUMNS.map((c) => c.value(r))));
