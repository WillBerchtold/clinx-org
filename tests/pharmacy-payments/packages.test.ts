import { describe, expect, it } from 'vitest';
import PRICES from '../../src/data/nadac/prices.js';
import { readCsv } from '../../src/scripts/file-check/engine/read-csv.js';
import { compare, type Comparison } from '../../src/scripts/pharmacy-payments/engine/compare';
import { PRICE_PARTS, priceAt, readPrices, type Run } from '../../src/scripts/pharmacy-payments/engine/prices';
import { isoOf } from '../../src/scripts/pharmacy-payments/engine/sample';
import { sheetOf, type Grid } from '../../src/scripts/pharmacy-payments/engine/table';

// Pens and syringes that hold less than a milliliter, on Medicaid's own list. A file that counts four pens
// of 0.5 ML as 4 seems to hold twice the drug it does.
const list = readPrices(PRICES);
const newest = list.days.length - 1;
const find = (name: RegExp): [string, Run] => [...list.runs].find(([, run]) => name.test(run.name) && run.unit === 'ML' && priceAt(run, newest) !== null)!;
const run = (code: string, quantity: number, paid: number, unit = ''): Comparison => {
  const text = `Fill Date,Pharmacy,Plan,NDC,Qty,UOM,Total Paid\n${isoOf(list.days[newest]!)},North,One,${code},${quantity},${unit},${paid.toFixed(2)}`;
  const sheet = sheetOf((readCsv(new TextEncoder().encode(text)) as Grid[])[0]!);
  return compare(sheet, sheet.guess, { fee: 'in', packages: false }, list);
};

describe('Pharmacy Payments: small pens and syringes', () => {
  for (const [name, size, pens] of [
    [/^TRULICITY 1\.5 MG\/0\.5 ML/, 0.5, 4],
    [/^MOUNJARO 5 MG\/0\.5 ML/, 0.5, 4],
    [/^WEGOVY 1 MG\/0\.5 ML/, 0.5, 4],
    [/^WEGOVY 2\.4 MG\/0\.75 ML/, 0.75, 4],
    [/^GVOKE HYPOPEN 2-PK 1 MG\/0\.2 ML/, 0.2, 2],
    [/^INVEGA SUSTENNA 39 MG\/0\.25 ML/, 0.25, 1],
    [/^ENOXAPARIN 40 MG\/0\.4 ML/, 0.4, 14],
  ] as const) {
    const [code, drug] = find(name);
    const each = priceAt(drug, newest)! / PRICE_PARTS;
    it(`${drug.name}: ${pens} counted as pens is set aside, and the same in milliliters is compared`, () => {
      for (const share of [0.95, 1, 1.05]) {
        const paid = pens * size * each * share;
        expect(run(code, pens, paid).price.packages.rows, `paid ${share} of the price`).toBe(1);
        expect(run(code, pens * size, paid).price.priced.rows).toBe(1);
        // As many whole milliliters, paid for as milliliters.
        expect(run(code, pens, pens * each * share).price.priced.rows).toBe(1);
      }
      // A file that names its unit is taken at its word.
      expect(run(code, pens, pens * size * each, 'ML').price.priced.rows).toBe(1);
      expect(run(code, pens, pens * size * each, 'EA').price.otherUnit.rows).toBe(1);
    });
  }
  it('leaves a pen of a milliliter or more to the first rule', () => {
    const [code, drug] = find(/^OZEMPIC .*3 ML/);
    const each = priceAt(drug, newest)! / PRICE_PARTS;
    expect(run(code, 3, 3 * each * 0.6).price.priced.rows).toBe(1);
    expect(run(code, 1, 3 * each).price.packages.rows).toBe(1);
  });
});
