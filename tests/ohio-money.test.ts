import { describe, expect, it } from 'vitest';
import { buildWorkbookViews, getDataset } from '../src/lib/data';
import { countedWorkbooks, scaledToText } from '../src/lib/workbook-totals';
import { moneyOf, replacedTotals } from '../src/lib/ohio-money';
import { left, why } from './ohio-recount';

/**
 * Payments less drug cost. Each filer's figure is added a second time here from the dataset's own file, with
 * ordinary numbers and none of the site's functions, and compared to the cent.
 */
const { counted } = countedWorkbooks(buildWorkbookViews(getDataset()));

describe('payments less drug cost, by filer', () => {
  const both = counted.map((v) => ({ id: v.filing.filingId, site: Number(scaledToText(moneyOf(v).less)), again: left(v.filing.filingId) }));

  it('is the same to the cent when added a second way', () => {
    for (const b of both) expect(Math.abs(b.site - b.again), b.id).toBeLessThan(0.005);
    expect(both).toHaveLength(239);
  });

  it('is above zero for 170 filers, who hold $6,944,378,716.08', () => {
    const above = both.filter((b) => b.again > 0);
    expect(above).toHaveLength(170);
    expect(above.reduce((a, b) => a + b.again, 0)).toBeCloseTo(6944378716.08, 1);
    expect(above.filter((b) => b.id !== 'oh-2025-rrc360180').reduce((a, b) => a + b.again, 0)).toBeCloseTo(4108275053.41, 1);
  });

  it('reads the rows in 38 tables whose Total cell was never filled in', () => {
    const by = (end: string) => why.filter((w) => w.endsWith(end)).length;
    expect([by('administered_payments_total zero'), by('administered_payments_total no number'), by('contract_payments_received zero'), by('contract_acquisition_cost zero'), by('in_house_payments_received no number')]).toEqual([30, 4, 2, 1, 1]);
    expect(replacedTotals(counted)).toEqual({ tables: 38, workbooks: 36, administered: 34 });
    expect(why).toHaveLength(38);
  });
});
