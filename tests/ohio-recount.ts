import { parseCsv } from '../src/lib/csv';
import lineItemsCsv from '../src/data/dataset/line_items.csv?raw';

/**
 * Ohio's workbooks read a second time for the tests: straight from the dataset's own file, with ordinary numbers
 * and none of the site's functions.
 */
const LINES = ['commercial', 'medicare', 'medicaid', 'other_third_party', 'uninsured', 'indeterminate'];
export const rows = parseCsv(lineItemsCsv).filter((r) => r['filing_id']!.startsWith('oh-'));
const cells = new Map(rows.filter((r) => r['unit'] !== 'text').map((r) => [`${r['filing_id']}|${r['schedule']}|${r['line']}`, (r['unit'] === 'count' ? r['claims_as_filed'] || r['amount_as_filed'] : r['amount_as_filed'])!.trim()]));
export const num = (key: string): number | null => { const t = cells.get(key) ?? ''; return t !== '' && Number.isFinite(Number(t)) ? Number(t) : null; };

/** The tables whose own Total was not used, each with why. Filled as the totals are read. */
export const why: string[] = [];
export function table(id: string, schedule: string): number {
  const blocks = cells.has(`${id}|${schedule}|pharmacy_1_total`) ? Array.from({ length: 11 }, (_, i) => `pharmacy_${i + 1}_`) : [''];
  return blocks.reduce((sum, b) => {
    const own = num(`${id}|${schedule}|${b}total`);
    const parts = schedule === 'administered_payments_total'
      ? [num(`${id}|administered_payments_actual|total`), num(`${id}|administered_payments_estimated|total`)]
      : LINES.map((l) => num(`${id}|${schedule}|${b}${l}`));
    const added = parts.reduce<number>((a, v) => a + (v ?? 0), 0);
    if (own !== null && !(own === 0 && added !== 0)) return sum + own;
    if (parts.some((v) => v !== null)) why.push(`${id} ${schedule} ${own === null ? 'no number' : 'zero'}`);
    return sum + added;
  }, 0);
}

/** The figure in a cell, or 0. */
export const n = (id: string, schedule: string, line: string): number => num(`${id}|${schedule}|${line}`) ?? 0;
/** The payer columns the form's own total adds: all but Indeterminate. */
export const PAYERS = LINES.slice(0, 5);
export type Way = 'in-house' | 'contract' | 'administered';
export const WAY_IDS: Way[] = ['in-house', 'contract', 'administered'];
const TABLES: Record<Way, [string, string]> = {
  'in-house': ['in_house_acquisition_cost', 'in_house_payments_received'],
  contract: ['contract_acquisition_cost', 'contract_payments_received'],
  administered: ['administered_acquisition_cost', 'administered_payments_total'],
};
/** The Indeterminate column of the contract pharmacy table, where the form's total is the five payers without it. */
export function indeterminate(id: string): { cost: number; paid: number; count: number } | null {
  const [cost, paid] = ['contract_acquisition_cost', 'contract_payments_received'].map((s) => {
    const [own, total] = [n(id, s, 'indeterminate'), n(id, s, 'total')];
    const five = PAYERS.reduce((a, p) => a + n(id, s, p), 0);
    return own > 0 && total !== 0 && Math.abs(five - total) < 0.005 && Math.abs(own - total) >= 1 ? own : 0;
  }) as [number, number];
  return cost > 0 && paid > 0 ? { cost, paid, count: n(id, 'contract_rx_340b', 'indeterminate') } : null;
}
/** One filer by the rule for every Ohio page: a table counts with both a cost and payments, and Indeterminate is added where the total leaves it out. */
export function recount(id: string) {
  const extra = indeterminate(id);
  const ways = Object.fromEntries(WAY_IDS.map((w) => {
    const more = w === 'contract' && extra ? extra : { cost: 0, paid: 0 };
    const [cost, paid] = [table(id, TABLES[w][0]) + more.cost, table(id, TABLES[w][1]) + more.paid];
    const counts = cost > 0 && paid > 0;
    return [w, { cost, paid, counts, left: counts ? paid - cost : 0 }];
  })) as Record<Way, { cost: number; paid: number; counts: boolean; left: number }>;
  return { id, extra, ways, left: WAY_IDS.reduce((a, w) => a + ways[w].left, 0), counted: WAY_IDS.some((w) => ways[w].counts) };
}
