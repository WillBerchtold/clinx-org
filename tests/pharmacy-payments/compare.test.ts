import { describe, expect, it } from 'vitest';
import { readCsv } from '../../src/scripts/file-check/engine/read-csv.js';
import { readWorkbook } from '../../src/scripts/file-check/engine/read-workbook.js';
import type { Choice } from '../../src/scripts/pharmacy-payments/engine/columns';
import { APART, FEW, compare, type Comparison, type Options, type Sums } from '../../src/scripts/pharmacy-payments/engine/compare';
import { readPrices } from '../../src/scripts/pharmacy-payments/engine/prices';
import { sheetOf, type Grid, type Sheet } from '../../src/scripts/pharmacy-payments/engine/table';
import { TEST_ANSWER, TEST_LIST, answerOf } from '../../src/scripts/pharmacy-payments/selftest';
import nadacRows from './fixtures/nadac-rows.csv?raw';
import * as layouts from './layouts';
import { inDollars, readRows, second, type How, type Second } from './second';

// The tool's comparison held to a second one that was written apart from it, for the three layouts.
const list = readPrices(TEST_LIST);
const prices = readRows(nadacRows);
const csvSheet = (bytes: Uint8Array): Sheet => sheetOf((readCsv(bytes) as Grid[])[0]!);
const headings = (sheet: Sheet, choice: Choice): Record<string, string | undefined> =>
  Object.fromEntries(Object.entries(choice).map(([role, column]) => [role, sheet.columns.find((one) => one.column === column)?.heading]));

const at = (sheet: Sheet, heading: string): number => sheet.columns.find((one) => one.heading === heading)!.column;

/** Dollars of the tool, which counts in ten-thousandths. However many claims are added up, the two are the same to a hundredth of a cent. */
const near = (tool: number, own: bigint): void => expect(Math.abs(tool / 1e4 - inDollars(own))).toBeLessThanOrEqual(1e-4);

function same(tool: Comparison, own: Second, fees: boolean): void {
  const line = (a: Sums, b: Second['all']): void => {
    expect([a.claims, a.priced]).toEqual([b.claims, b.priced]);
    near(a.paid, b.paid);
    near(a.pricedPaid, b.pricedPaid);
    near(a.publicValue, b.worth);
    if (fees) {
      near(a.fees, b.fees);
      near(a.afterFee, b.paid - b.fees);
    }
  };
  line(tool.total, own.all);
  for (const [lines, map] of [[tool.pharmacies, own.pharmacy], [tool.payers, own.payer]] as const) {
    expect(lines.map((one) => one.name).sort()).toEqual([...map.keys()].sort());
    for (const one of lines) line(one, map.get(one.name)!);
  }
  // Drugs: the ones with enough claims are listed, and the rest are counted.
  const listed = [...own.drug].filter(([, tally]) => tally.claims >= FEW);
  const few = [...own.drug].filter(([, tally]) => tally.claims < FEW);
  const keyOf = (drug: Comparison['drugs'][number]): string => (drug.unit === null ? drug.codes[0]! : drug.name);
  expect(tool.drugs.map(keyOf).sort()).toEqual(listed.map(([name]) => name).sort());
  for (const drug of tool.drugs) line(drug, own.drug.get(keyOf(drug))!);
  expect([tool.fewDrugs.drugs, tool.fewDrugs.claims]).toEqual([few.length, few.reduce((sum, [, tally]) => sum + tally.claims, 0)]);

  // The drugs paid less than the public price in all.
  const under = listed.filter(([, tally]) => tally.priced >= FEW && tally.pricedPaid < tally.worth).sort(([, a], [, b]) => Number(b.worth - b.pricedPaid - (a.worth - a.pricedPaid)));
  expect(tool.under.map(keyOf)).toEqual(under.map(([name]) => name));

  // The drugs that stand apart between two pharmacies, or two payers.
  for (const side of ['pharmacy', 'payer'] as const) {
    const pairs = [...own.byUnit[side]].flatMap(([name, groups]) => {
      const sides = [...groups].filter(([, one]) => one.claims >= FEW).map(([who, one]) => ({ who, claims: one.claims, units: Number(one.units) / 1000, each: (Number(one.paid) * 1000) / Number(one.units) / 1e7 }));
      if (sides.length < 2) return [];
      const less = sides.reduce((a, b) => (b.each < a.each ? b : a));
      const more = sides.reduce((a, b) => (b.each > a.each ? b : a));
      return more.each >= less.each * (1 + APART) ? [{ name, less, more, gap: (more.each - less.each) * less.units }] : [];
    });
    pairs.sort((a, b) => b.gap - a.gap);
    expect(tool.apart[side]).toHaveLength(pairs.length);
    tool.apart[side].forEach((pair, i) => {
      const own = pairs[i]!;
      expect([pair.less.name, pair.less.claims, pair.more.name, pair.more.claims]).toEqual([own.less.who, own.less.claims, own.more.who, own.more.claims]);
      expect(pair.less.perUnit).toBeCloseTo(own.less.each, 8);
      expect(pair.more.perUnit).toBeCloseTo(own.more.each, 8);
      expect(pair.gap / 1e4).toBeCloseTo(own.gap, 3);
    });
  }
  const { setAside, notPriced } = own;
  expect([tool.rows.paired.rows, tool.rows.negative.rows, tool.rows.marked.rows, tool.rows.rejected.rows, tool.rows.noPaid.rows]).toEqual([setAside.reversalPairs * 2, setAside.reversalsLeft, setAside.reversedMark, setAside.rejected, setAside.noPayment]);
  expect([tool.price.notListed.rows, tool.price.packages.rows, tool.price.otherUnit.rows]).toEqual([notPriced.notListed, notPriced.packages, notPriced.otherUnit]);
}

const run = (sheet: Sheet, choice: Choice, options: Options): Comparison => compare(sheet, choice, options, list);
const every = (result: Comparison): number => Object.values(result.rows).reduce((sum, one) => sum + one.rows, 0);

describe('Pharmacy Payments: the comparison against a second calculation', () => {
  it('gives the same figures for the made-up file the page offers', () => {
    const { bytes, claims } = layouts.first(list);
    const sheet = csvSheet(bytes);
    expect(headings(sheet, sheet.guess)).toEqual({ pharmacy: 'Store Name', payer: 'Plan Name', code: 'NDC', quantity: 'Qty Dispensed', paid: 'Plan Paid', patientPart: 'Patient Pay Amount', fee: 'Dispensing Fee', date: 'Fill Date' });
    expect(sheet.leftOut).toEqual(['Rx Number', 'Patient Last Name', 'Patient First Name', 'DOB']);
    const how: How = { addPatient: true, feeOut: false };
    const result = run(sheet, sheet.guess, { fee: 'in', packages: false });
    same(result, second(claims, prices, how), true);
    expect(every(result)).toBe(claims.length);
    // The file has something of each kind for the page to show.
    expect(result.under.length).toBeGreaterThan(0);
    expect(result.apart.pharmacy.length).toBeGreaterThan(0);
    expect(result.apart.payer.length).toBeGreaterThan(0);
    for (const count of [result.rows.paired.rows, result.rows.negative.rows, result.rows.noPaid.rows, result.price.packages.rows, result.price.notListed.rows, result.fewDrugs.drugs, result.codes.zeros]) expect(count).toBeGreaterThan(0);
  });

  it('gives the same figures for an administrator’s workbook with titles, subtotals, units and a status', async () => {
    const { bytes, claims } = await layouts.second(list);
    const sheet = sheetOf(((await readWorkbook(bytes)) as Grid[])[0]!);
    // "Carrier" does not say payer or plan plainly, so the page leaves it to the person.
    expect(headings(sheet, sheet.guess)).toEqual({ pharmacy: 'Pharmacy Name', code: 'NDC-11', quantity: 'Metric Qty', unit: 'UOM', paid: 'Total Reimbursement', fee: 'TPA Fee', date: 'Service Date', status: 'Claim Status' });
    expect(sheet.leftOut).toEqual(['Claim ID', 'Patient MRN']);
    const result = run(sheet, { ...sheet.guess, payer: at(sheet, 'Carrier') }, { fee: 'in', packages: false });
    same(result, second(claims, prices, { addPatient: false, feeOut: false }), true);
    expect(result.rows.total.rows).toBe(4);
    expect(result.price.otherUnit.rows).toBeGreaterThan(0);
    expect(result.rows.rejected.rows).toBeGreaterThan(0);
  });

  it('gives the same figures for an old system’s file, with the fee already taken out', () => {
    const { bytes, claims } = layouts.third(list);
    const sheet = csvSheet(bytes);
    expect(headings(sheet, sheet.guess)).toEqual({ payer: 'PLAN_NM', code: 'NDC', quantity: 'QTY_DISP', paid: 'NET_PD', fee: 'DISP_FEE', date: 'FILLDT' });
    expect(sheet.leftOut).toEqual(['PTNAME', 'PATDOB', 'RX_NBR']);
    const result = run(sheet, { ...sheet.guess, pharmacy: at(sheet, 'PHCY_NM'), patientPart: at(sheet, 'COPAY') }, { fee: 'out', packages: false });
    same(result, second(claims, prices, { addPatient: true, feeOut: true }), true);
    expect(result.codes.dashes).toBe(result.total.claims);
  });

  it('the three layouts of the same claims agree with each other', () => {
    const a = csvSheet(layouts.first(list).bytes);
    const b = csvSheet(layouts.third(list).bytes);
    const one = run(a, a.guess, { fee: 'in', packages: false });
    const other = run(b, { ...b.guess, pharmacy: at(b, 'PHCY_NM'), patientPart: at(b, 'COPAY') }, { fee: 'out', packages: false });
    expect([other.total.claims, other.total.paid, other.total.publicValue, other.total.fees]).toEqual([one.total.claims, one.total.paid, one.total.publicValue, one.total.fees]);
  });

  it('gives the same figures over 40,000 claims, with nothing lost to rounding', () => {
    const { bytes, claims } = layouts.first(list, 40_000);
    const sheet = csvSheet(bytes);
    same(run(sheet, sheet.guess, { fee: 'in', packages: false }), second(claims, prices, { addPatient: true, feeOut: false }), true);
  }, 60_000);

  it('the answer the page tests itself against is the one the comparison gives', () => {
    const sheet = csvSheet(layouts.first(list).bytes);
    expect(answerOf(run(sheet, sheet.guess, { fee: 'in', packages: false }))).toBe(TEST_ANSWER);
  });
});
