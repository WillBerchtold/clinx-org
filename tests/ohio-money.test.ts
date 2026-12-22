import { describe, expect, it } from 'vitest';
import { buildWorkbookViews, getDataset } from '../src/lib/data';
import { countedWorkbooks, scaledToText } from '../src/lib/workbook-totals';
import { moneyOf, replacedTotals } from '../src/lib/ohio-money';
import { recount, why } from './ohio-recount';

/**
 * Payments less drug cost. Each filer's figure is added a second time here from the dataset's own file, with
 * ordinary numbers and none of the site's functions, and compared to the cent.
 */
const { counted } = countedWorkbooks(buildWorkbookViews(getDataset()));

describe('payments less drug cost, by filer', () => {
  const both = counted.map((v) => ({ id: v.filing.filingId, site: Number(scaledToText(moneyOf(v).left)), counted: moneyOf(v).counted, again: recount(v.filing.filingId) }));

  it('is the same to the cent when added a second way', () => {
    for (const b of both) {
      expect(Math.abs(b.site - b.again.left), b.id).toBeLessThan(0.005);
      expect(b.counted, b.id).toBe(b.again.counted);
    }
    expect(both).toHaveLength(239);
  });

  it('counts 184 filers, who were left $7,029,851,171.26', () => {
    const counted184 = both.filter((b) => b.again.counted).map((b) => ({ id: b.id, left: b.again.left }));
    expect(counted184).toHaveLength(184);
    expect(counted184.filter((b) => b.left < 0)).toHaveLength(17);
    expect(counted184.reduce((a, b) => a + b.left, 0)).toBeCloseTo(7029851171.26, 0);
    expect(counted184.filter((b) => b.id !== 'oh-2025-rrc360180').reduce((a, b) => a + b.left, 0)).toBeCloseTo(4193747508.59, 0);
  });

  it('counts a table only when it has both a cost and payments', () => {
    const of = (id: string) => moneyOf(counted.find((v) => v.filing.filingId === `oh-2025-${id}`)!);
    const text = (value: bigint): string => Number(scaledToText(value)).toFixed(2);
    // Aultman Hospital gives a cost for clinic drugs and no payments; the state prison agency gives payments in none.
    expect([of('rrc360084').ways.administered.state, text(of('rrc360084').left)]).toEqual(['cost only', '6856896.45']);
    expect([of('std43223').counted, text(of('std43223').left)]).toEqual([false, '0.00']);
    // Toledo's Indeterminate column is added, because the form's total leaves it out.
    expect([of('dsh360048').added !== null, text(of('dsh360048').left)]).toEqual([true, '48367536.44']);
  });

  it('reads the rows in 38 tables whose Total cell was never filled in', () => {
    const by = (end: string) => why.filter((w) => w.endsWith(end)).length;
    expect([by('administered_payments_total zero'), by('administered_payments_total no number'), by('contract_payments_received zero'), by('contract_acquisition_cost zero'), by('in_house_payments_received no number')]).toEqual([30, 4, 2, 1, 1]);
    expect(replacedTotals(counted)).toEqual({ tables: 38, workbooks: 36, administered: 34 });
    expect(why).toHaveLength(38);
  });
});
