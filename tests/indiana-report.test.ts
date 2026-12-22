import { describe, expect, it } from 'vitest';
import lineItemsCsv from '../src/data/dataset/line_items.csv?raw';
import { parseCsv } from '../src/lib/csv';
import { buildGroupedTotalsViews, getDataset } from '../src/lib/data';
import {
  COLUMN_NAMES, CSV_COLUMNS, LAW_ITEMS, USES_ELSEWHERE, afterPrintedCosts, billions, groupMoney, indiana, indianaCsv, itemsThat,
  largePayments, payerRows, pharmacyColumns, printedFigures, share, shareFloor, state, systemRows, systemsCount,
} from '../src/lib/indiana-report';
import { STATE_REGISTRY, statesWith } from '../src/lib/states';
import { getLaws } from '../src/lib/laws';

/**
 * Indiana's report a second time: straight from the dataset's own file, with ordinary numbers and none of the
 * site's functions. Where the page takes a figure from one table, the test adds it up from another.
 */
const rows = parseCsv(lineItemsCsv).filter((r) => r['filing_id'] === 'in-2025-statewide');
const cells = new Map(rows.filter((r) => r['unit'] !== 'none').map((r) => [`${r['schedule']}|${r['line']}`, Number(r['amount'])]));
const at = (schedule: string, line: string): number => {
  const v = cells.get(`${schedule}|${line}`);
  if (v === undefined || !Number.isFinite(v)) throw new Error(`no cell ${schedule} ${line}`);
  return v;
};
const KINDS = ['sch', 'rrc', 'cah', 'dsh'];
const PAYERS = ['commercial', 'medicaid', 'medicare', 'uninsured'];
const add = (values: readonly number[]): number => values.reduce((a, v) => a + v, 0);
const dollars = (cents: number): number => cents / 100;
const pct = (part: number, whole: number): string => `${((100 * part) / whole).toFixed(1)}%`;

describe('the money, counted from other tables', () => {
  it('finds the same payments, drug cost and remainder from the four kinds of hospital', () => {
    const paid = add(KINDS.flatMap((k) => PAYERS.map((p) => at('table_4', `${k}_payments_${p}`))));
    const cost = add(KINDS.map((k) => at('table_2', `${k}_acquisition_cost`)));
    expect(dollars(state().paid)).toBeCloseTo(paid, 1);
    expect(dollars(state().cost)).toBeCloseTo(cost, 1);
    expect(dollars(state().left)).toBeCloseTo(paid - cost, 1);
    expect(dollars(state().left)).toBeCloseTo(1647167428, 1);
    expect([billions(state().paid), billions(state().cost), billions(state().left)]).toEqual(['$3.20 billion', '$1.55 billion', '$1.65 billion']);
    expect(state().reports).toBe(add(KINDS.map((k) => at('table_2', `${k}_reports`))));
    expect(state().reports).toBe(70);
  });

  it('gives each group its own remainder, and both ways of dividing add up to the state', () => {
    for (const by of ['designation', 'ownership'] as const) {
      const groups = groupMoney(by);
      const parts = groups.slice(0, -1);
      for (const key of ['reports', 'cost', 'paid', 'left'] as const) expect(add(parts.map((g) => g[key])), `${by} ${key}`).toBe(groups.at(-1)![key]);
      for (const g of parts) expect(g.left).toBe(g.paid - g.cost);
    }
  });

  it('takes the other printed costs off, with the larger pharmacy total', () => {
    expect(dollars(pharmacyColumns())).toBeCloseTo(add(PAYERS.map((p) => at('table_2', `total_contract_pharmacy_${p}`))), 1);
    expect(at('statewide', 'contract_pharmacy_payments')).toBeGreaterThan(dollars(pharmacyColumns()));
    const other = add(KINDS.flatMap((k) => [at('table_2', `${k}_management_fees`), at('table_2', `${k}_other_admin`)]));
    expect(dollars(afterPrintedCosts())).toBeCloseTo(dollars(state().left) - at('statewide', 'contract_pharmacy_payments') - other, 1);
    expect(billions(afterPrintedCosts())).toBe('$1.52 billion');
  });

  it('gives each payer its payments, claims and payment per claim', () => {
    for (const p of payerRows()) {
      const [paid, claims] = [add(KINDS.map((k) => at('table_4', `${k}_payments_${p.id}`))), add(KINDS.map((k) => at('table_6', `${k}_claims_${p.id}`)))];
      expect(dollars(p.paid), p.id).toBeCloseTo(paid, 1);
      expect(p.claims, p.id).toBe(claims);
      expect(dollars(p.each), p.id).toBeCloseTo(paid / claims, 2);
    }
    const medicaid = payerRows().find((p) => p.id === 'medicaid')!;
    expect([share(medicaid.claims, at('statewide', 'claims_all_payers')).shown, share(medicaid.paid, state().paid).shown]).toEqual(['13.7%', '3.8%']);
  });
});

describe('the two counts that look alike', () => {
  it('gives two hospitals most of the prescriptions and few of the claims', () => {
    const claimsOf = (k: string): number => add(PAYERS.map((p) => at('table_6', `${k}_claims_${p}`)));
    expect(at('table_2', 'sch_reports')).toBe(2);
    expect(pct(at('table_2', 'sch_prescriptions'), add(KINDS.map((k) => at('table_2', `${k}_prescriptions`))))).toBe('61.8%');
    expect(pct(claimsOf('sch'), add(KINDS.map(claimsOf)))).toBe('5.4%');
  });
});

describe('the large systems', () => {
  it("has their share of payments from the row's own cells, and the figure their own share is above", () => {
    const large = add(PAYERS.map((p) => at('table_1_5', `lrg_np_payments_${p}`)));
    const all = at('statewide', 'payments_all_payers');
    expect(dollars(largePayments())).toBeCloseTo(large, 1);
    expect(share(largePayments(), state().paid).shown).toBe(pct(large, all));
    expect(pct(large, all)).toBe('71.6%');
    expect(shareFloor().shown).toBe(pct(large - add(PAYERS.map((p) => at('table_1', `gov_payments_${p}`))), all));
    expect(shareFloor().shown).toBe('62.4%');
    // The row cannot hold all of the government-owned hospitals' money: it has less in Medicaid payments than they had.
    expect(at('table_1', 'gov_payments_medicaid')).toBe(45_807_710.59);
    expect(at('table_1_5', 'lrg_np_payments_medicaid')).toBe(30_303_694.16);
    expect(at('table_1_5', 'lrg_np_payments_medicaid')).toBeLessThan(at('table_1', 'gov_payments_medicaid'));
    // Taking out the most that each payer's column allows leaves more than the figure on the page.
    const most = add(PAYERS.map((p) => Math.min(at('table_1_5', `lrg_np_payments_${p}`), at('table_1', `gov_payments_${p}`))));
    expect(pct(large - most, all)).toBe('62.9%');
    expect(systemsCount()).toBe(5);
  });

  it('sets each measure of the row beside the whole state', () => {
    const shown = Object.fromEntries(systemRows().map((s) => [s.id, share(s.large, s.whole).shown]));
    const smaller = (schedule: string, id: string): string => { const l = at(schedule, `lrg_np_${id}`); return pct(l, l + at(schedule, `sml_np_${id}`)); };
    for (const id of ['acquisition_cost', 'operating_costs']) expect(shown[id]).toBe(smaller('table_1_5', id));
    expect(shown['charity_care_costs']).toBe(pct(at('table_7_5', 'lrg_np_charity_care_costs'), at('table_7', 'gov_charity_care_costs') + at('table_7', 'np_charity_care_costs')));
    expect(shown['sliding_fee_patients']).toBe(pct(at('table_7_5', 'lrg_np_sliding_fee_patients'), at('statewide', 'sliding_fee_patients')));
    expect(shown['operating_costs']).toBe('64.6%');
    expect(at('table_1_5', 'lrg_np_reports')).toBe(35);
  });

  it('is right that the two rows of nonprofits hold the money of the whole state', () => {
    for (const c of ['acquisition_cost', 'operating_costs', 'management_fees', 'other_admin', ...PAYERS.map((p) => `payments_${p}`)]) {
      expect(at('table_1_5', `lrg_np_${c}`) + at('table_1_5', `sml_np_${c}`), c).toBeCloseTo(at('table_1', `gov_${c}`) + at('table_1', `np_${c}`), 1);
    }
    // For Medicaid contract pharmacies the smaller row holds the government-owned hospitals' amount.
    expect(at('table_1_5', 'lrg_np_contract_pharmacy_medicaid')).toBe(0);
    expect(at('table_1_5', 'sml_np_contract_pharmacy_medicaid')).toBeCloseTo(at('table_1', 'gov_contract_pharmacy_medicaid') + at('table_1', 'np_contract_pharmacy_medicaid'), 2);
  });
});

describe('the law beside the report', () => {
  it('has items 2 to 14 once each: nine shown, one in part, three not', () => {
    expect(LAW_ITEMS.map((i) => i.item)).toEqual(Array.from({ length: 13 }, (_, i) => i + 2));
    expect([itemsThat('yes'), itemsThat('part'), itemsThat('no')].map((l) => l.map((i) => i.item))).toEqual([[2, 3, 4, 5, 7, 8, 9, 12, 13], [11], [6, 10, 14]]);
  });

  it('ties every column of the report to one item, and an item with no column is one the report does not show', () => {
    const columns = new Set(indiana().tables.flatMap((t) => t.spec.columns.map((c) => c.id)).filter((id) => id !== 'reports'));
    const named = LAW_ITEMS.flatMap((i) => i.columns);
    expect(new Set(named).size).toBe(named.length);
    expect([...columns].sort()).toEqual([...named].sort());
    for (const i of LAW_ITEMS) expect(i.columns.length === 0, `item ${i.item}`).toBe(i.shown === 'no');
  });

  it("has the report's own word that three things are not in its tables", () => {
    const said = indiana().notes.get('note_27')!.labelAsFiled;
    for (const words of [/savings/i, /percentages/i, /financial assistance polic/i]) expect(said).toMatch(words);
  });

  it('lists every other state in the Scorecard once, and matches the laws compared on which ask', async () => {
    expect(USES_ELSEWHERE.map((u) => u.code).sort()).toEqual(statesWith('live').map((s) => s.code).filter((c) => c !== 'IN').sort());
    for (const u of USES_ELSEWHERE) expect(u.href.startsWith(STATE_REGISTRY[u.code]!.href!), u.code).toBe(true);
    expect(USES_ELSEWHERE.filter((u) => !u.asks).map((u) => u.code)).toEqual(['MN']);
    expect(getLaws().laws.filter((l) => l.state === 'IN' && l.kinds.includes('reporting'))).toHaveLength(1);
  });
});

describe('every printed figure', () => {
  it('is on the page and in the file once', () => {
    const numbers = rows.filter((r) => r['unit'] !== 'none');
    expect(printedFigures()).toHaveLength(numbers.length);
    expect(numbers).toHaveLength(287);
    const file = parseCsv(indianaCsv());
    expect(file).toHaveLength(287);
    expect(Object.keys(file[0]!)).toEqual(CSV_COLUMNS.map((c) => c.key));
    const order = (list: string[]): string[] => list.sort();
    expect(order(file.map((r) => `${r['page']}|${r['as_printed']}|${Number(r['value'])}`))).toEqual(order(numbers.map((r) => `${r['page']}|${r['amount_as_filed']}|${Number(r['amount'])}`)));
    for (const r of file) expect(Number(r['as_printed']!.replaceAll(/[$,]/g, ''))).toBe(Number(r['value']));
  });

  it('has a plain name for every column and none to spare', () => {
    const used = new Set([...indiana().tables.flatMap((t) => t.spec.columns.map((c) => c.id)), ...indiana().sentences.map((s) => s.figure.line)]);
    expect(Object.keys(COLUMN_NAMES).sort()).toEqual([...used].sort());
  });
});

describe('the view', () => {
  it('is one record with no filer, and lists the two places that differ', () => {
    const data = getDataset();
    expect(data.filings.filter((f) => f.state === 'IN').map((f) => [f.filingId, f.recordKind])).toEqual([['in-2025-statewide', 'state_report_totals']]);
    expect(data.entities.filter((e) => e.state === 'IN').map((e) => e.entityType)).toEqual(['state_total']);
    expect(indiana().differences).toHaveLength(2);
    expect(at('statewide', 'contract_pharmacy_payments') - add(PAYERS.map((p) => at('table_1', `total_contract_pharmacy_${p}`)))).toBeCloseTo(40991718.33, 2);
  });

  it('stops when a row is missing, changed or new', () => {
    const data = getDataset();
    const mine = data.lineItems.filter((r) => r.filingId === 'in-2025-statewide');
    const others = data.lineItems.filter((r) => r.filingId !== 'in-2025-statewide');
    const withRows = (list: typeof mine) => () => buildGroupedTotalsViews({ ...data, lineItems: [...others, ...list] });
    expect(withRows(mine)).not.toThrow();
    expect(withRows(mine.slice(1))).toThrow();
    expect(withRows([...mine, { ...mine[0]!, line: 'another_line' }])).toThrow();
    expect(withRows(mine.map((r, i) => (i === 0 ? { ...r, labelAsFiled: 'Other' } : r)))).toThrow();
  });
});
