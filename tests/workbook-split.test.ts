import { describe, expect, it } from 'vitest';
import { buildWorkbookViews, getDataset, totalsViewFor } from '../src/lib/data';
import { countedWorkbooks, scaledToText } from '../src/lib/workbook-totals';
import { payerSplits, saysSplit, stateRatios, tested, within } from '../src/lib/workbook-split';
import lineItemsCsv from '../src/data/dataset/line_items.csv?raw';
import { parseCsv } from '../src/lib/csv';

/**
 * The mark on tables whose payer figures repeat one ratio of payments to cost. The tables are counted a second
 * time here with ordinary numbers, straight from the dataset's own file.
 */
const data = getDataset();
const books = buildWorkbookViews(data);
const { counted } = countedWorkbooks(books);

const cells = new Map<string, number>();
for (const r of parseCsv(lineItemsCsv)) {
  const text = r['amount_as_filed']!.trim();
  if (r['filing_id']!.startsWith('oh-') && r['unit'] === 'usd' && /^-?\d+(\.\d+)?(E-?\d+)?$/i.test(text)) cells.set(`${r['filing_id']}|${r['schedule']}|${r['line']}`, Number(text));
}
const PAYER = ['commercial', 'medicare', 'medicaid', 'other_third_party', 'uninsured'];
const TABLES = { 'in-house': ['in_house_acquisition_cost', 'in_house_payments_received'], contract: ['contract_acquisition_cost', 'contract_payments_received'], administered: ['administered_acquisition_cost', 'administered_payments_total'] } as const;
const again = (id: string, table: keyof typeof TABLES, tolerance: number, block = '', ownRows = true): { spread: number; high: number; columns: number } | null => {
  const [cost, paid] = TABLES[table];
  const at = (s: string, p: string) => cells.get(`${id}|${s}|${block}${p}`);
  const empty = ownRows && table === 'administered' && PAYER.every((p) => !at(paid, p));
  const pay = (p: string): number | undefined => {
    const [a, e] = [at('administered_payments_actual', p), at('administered_payments_estimated', p)];
    return empty && (a !== undefined || e !== undefined) ? (a ?? 0) + (e ?? 0) : at(paid, p);
  };
  const ratios = PAYER.filter((p) => (at(cost, p) ?? 0) > 100 && pay(p) !== undefined).map((p) => pay(p)! / at(cost, p)!);
  if (ratios.length < 3) return null;
  const high = Math.max(...ratios);
  const spread = high > 0 ? (high - Math.min(...ratios)) / high : 1;
  return spread <= tolerance ? { spread, high, columns: ratios.length } : null;
};

describe('tables that repeat one ratio in every payer column', () => {
  const marked = counted.flatMap((b) => payerSplits(b).map((s) => ({ slug: b.filing.slug, id: b.filing.filingId, ...s })));

  it('are the same tables when counted a second way', () => {
    const second = counted.flatMap((b) => (Object.keys(TABLES) as (keyof typeof TABLES)[]).flatMap((t) => { const r = again(b.filing.filingId, t, 0.01); return r ? [`${b.filing.slug} ${t} ${r.columns} ${r.high.toFixed(2)}`] : []; }));
    expect(marked.map((m) => `${m.slug} ${m.channel} ${m.columns} ${m.ratio}`)).toEqual(second);
    const by = (t: string) => marked.filter((m) => m.channel === t).length;
    expect([by('in-house'), by('contract'), by('administered')]).toEqual([10, 14, 10]);
    expect(new Set(marked.map((m) => m.slug)).size).toBe(23);
  });

  it('have one small column that does not share the ratio, on one page, and that page says so', () => {
    expect(marked.filter((m) => m.butOne).map((m) => [m.slug, m.channel, m.ratio, m.butOne!.label, scaledToText(m.butOne!.cost), scaledToText(m.butOne!.paid)])).toEqual([['rrc36007600', 'administered', '0.38', 'Uninsured or self-pay', '2', '8']]);
  });

  it('are twenty filers on the TOTAL table alone; the Actual and Estimated tables add three', () => {
    const total = (ownRows: boolean) => new Set(counted.filter((b) => (Object.keys(TABLES) as (keyof typeof TABLES)[]).some((t) => again(b.filing.filingId, t, 0.01, '', ownRows))).map((b) => b.filing.slug));
    const [narrow, wide] = [total(false), total(true)];
    expect(narrow.size).toBe(20);
    expect([...wide].filter((s) => !narrow.has(s)).sort()).toEqual(['ch0537630', 'dsh360051', 'rrc36007600']);
  });

  it('do not hang on where the line of 1% is drawn: a tenth of that gives all but one', () => {
    const at = (tolerance: number) => counted.flatMap((b) => (Object.keys(TABLES) as (keyof typeof TABLES)[]).filter((t) => again(b.filing.filingId, t, tolerance))).length;
    expect([at(0.001), at(0.01), at(0.02), at(0.05)]).toEqual([33, 34, 34, 37]);
  });

  it('are none of the eleven blocks of the workbook in the earlier layout', () => {
    const book = books.find((b) => b.filing.slug === 'dsh360003')!;
    const blocks = tested(book, 'contract');
    expect(blocks).toHaveLength(6);
    expect(blocks.filter((r) => within(r, 1n))).toEqual([]);
  });

  it('are said by the filer itself in two workbooks', () => {
    const say = books.flatMap((b) => { const s = saysSplit(b); return s ? [`${b.filing.slug} ${s.cell}: ${s.words}`] : []; });
    expect(say.sort()).toEqual(['cah36132900 I32: Based on Payor Mix', 'chc11332 I32: aggregate acquistion cost allocated based on payments received']);
    for (const s of ['cah36132900', 'chc11332']) expect(marked.some((m) => m.slug === s), s).toBe(true);
  });
});

describe("Idaho's totals by payer", () => {
  it('have nearly one ratio in every row, which is not within the 1% of the test', () => {
    const r = stateRatios(totalsViewFor(data, 'ID'))!;
    expect(r).toMatchObject({ rows: 6, low: '1.98', high: '2.04' });
    // By hand: 30,834,625.73 / 15,558,352.43 = 1.9819 (Other); 78,847,226.49 / 38,571,842.44 = 2.0442 (Medicaid).
    expect((30834625.73 / 15558352.43).toFixed(2)).toBe('1.98');
    expect((78847226.49 / 38571842.44).toFixed(2)).toBe('2.04');
    expect(1 - 1.9819 / 2.0442).toBeGreaterThan(0.01);
  });
});
