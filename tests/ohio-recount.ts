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
export const inHouse = (id: string): number => table(id, 'in_house_payments_received') - table(id, 'in_house_acquisition_cost');
export const contract = (id: string): number => table(id, 'contract_payments_received') - table(id, 'contract_acquisition_cost');
export const administered = (id: string): number => table(id, 'administered_payments_total') - table(id, 'administered_acquisition_cost');
export const left = (id: string): number => inHouse(id) + contract(id) + administered(id);
