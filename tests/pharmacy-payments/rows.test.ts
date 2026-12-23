import { describe, expect, it } from 'vitest';
import { readCsv } from '../../src/scripts/file-check/engine/read-csv.js';
import type { Role } from '../../src/scripts/pharmacy-payments/engine/columns';
import { ColumnProblem, compare, type Comparison, type Options } from '../../src/scripts/pharmacy-payments/engine/compare';
import { readPrices } from '../../src/scripts/pharmacy-payments/engine/prices';
import { firstRows, sheetOf, shown, type Grid, type Sheet } from '../../src/scripts/pharmacy-payments/engine/table';
import { forget, kept, recall, remember } from '../../src/scripts/pharmacy-payments/remember';
import { TEST_LIST } from '../../src/scripts/pharmacy-payments/selftest';

// Small files, each about one thing, with figures a person can work out by hand.
const list = readPrices(TEST_LIST);
const sheet = (text: string): Sheet => sheetOf((readCsv(new TextEncoder().encode(text)) as Grid[])[0]!);
const run = (text: string, options: Partial<Options> = {}): Comparison => {
  const read = sheet(text);
  return compare(read, read.guess, { fee: 'in', packages: false, ...options }, list);
};
const HEAD = 'Fill Date,Pharmacy,Plan,NDC,Qty,Total Paid';
const ROW = '11/10/2026,North,One,61958250101,30,4000.00';
const file = (...rows: string[]): string => [HEAD, ...rows].join('\n');
const problem = (work: () => unknown): Role | null => {
  try {
    work();
  } catch (error) {
    if (error instanceof ColumnProblem) return error.role;
    throw error;
  }
  return null;
};

describe('Pharmacy Payments: where each row goes', () => {
  it('sets a claim beside the price in force on its day', () => {
    // Biktarvy on the made-up list: a price on 4 November, another from 18 November.
    const [before, after] = [run(file(ROW)), run(file(ROW.replace('11/10', '11/20')))];
    expect(before.total.publicValue).not.toBe(after.total.publicValue);
    expect(before.price.priced.rows).toBe(1);
    expect(run(file(ROW.replace('11/10', '11/3'))).price.before.rows).toBe(1);
    expect(run(file(ROW.replace('11/10', '12/8'))).afterLast).toBe(0);
    expect(run(file(ROW.replace('11/10', '12/9'))).afterLast).toBe(1);
  });
  it('sets a payment and its reversal aside together, and shows a reversal that matches nothing', () => {
    const result = run(file(ROW, ROW.replace('4000.00', '-4000.00'), ROW, ROW.replace('4000.00', '(3999.00)')));
    expect([result.total.claims, result.total.paid, result.rows.paired.rows, result.rows.negative]).toEqual([1, 40000000, 2, { rows: 1, paid: -39990000 }]);
  });
  it('matches a reversal to the claim the file marks as reversed, so the claim billed again stays', () => {
    const text = [`${HEAD},Status`, `${ROW.replace('4000.00', '100.00')},Reversed`, `${ROW.replace('4000.00', '-100.00')},Reversed`, `${ROW.replace('4000.00', '100.00')},Paid`].join('\n');
    const result = run(text);
    expect([result.total.claims, result.total.paid, result.rows.paired.rows, result.rows.negative.rows, result.rows.marked.rows]).toEqual([1, 1000000, 2, 0, 0]);
  });
  it('reads a quantity below zero as a reversal, whatever sign the payment has', () => {
    const result = run(file(ROW, ROW.replace(',30,', ',-30,'), ROW));
    expect([result.total.claims, result.total.paid, result.rows.paired.rows]).toEqual([1, 40000000, 2]);
  });
  it('knows the short words for a reversal, and says which words it does not know', () => {
    const words = ['B2', 'REV', 'RVSL', 'RVRS', 'Void', 'B1', 'R', 'Paid', 'P', 'Captured', 'Reversed by Ada Marlowe', 'Ada Marlowe'];
    const result = run([`${HEAD},Status`, ...words.map((word, i) => `${ROW.replace(',30,', `,${30 + i},`)},${word}`), ...Array.from({ length: 40 }, (_, i) => `${ROW.replace(',30,', `,${60 + i},`)},Paid`)].join('\n'));
    expect([result.rows.marked.rows, result.total.claims]).toEqual([6, 46]);
    const said = result.status.map((one) => [one.word, one.rows, one.read, one.known]);
    for (const line of [['B1', 1, 'counted', false], ['R', 1, 'counted', false], ['Captured', 1, 'counted', true], ['', 1, 'marked', true], ['', 1, 'counted', false]]) expect(said).toContainEqual(line);
    expect(JSON.stringify(said)).not.toMatch(/Marlowe/);
  });
  it('does not pair a reversal with a claim of another pharmacy, payer, drug or quantity', () => {
    for (const [from, to] of [['North', 'South'], ['One', 'Two'], ['61958250101', '61958200201'], [',30,', ',60,']] as const) {
      const result = run(file(ROW, ROW.replace(from, to).replace('4000.00', '-4000.00')));
      expect([result.total.claims, result.rows.paired.rows, result.rows.negative.rows]).toEqual([1, 0, 1]);
    }
  });
  it('keeps a claim that a fee takes below zero', () => {
    const text = ['Fill Date,Pharmacy,Plan,NDC,Qty,Net Paid,Fee', '11/10/2026,North,One,00591040701,30,-9.50,12.00'].join('\n');
    const after = run(text, { fee: 'out' });
    expect([after.total.claims, after.total.paid, after.total.fees, after.total.afterFee]).toEqual([1, 25000, 120000, -95000]);
    expect(run(text, { fee: 'in' }).rows.negative.rows).toBe(1);
  });
  it('tells a blank payment from a payment of zero', () => {
    const result = run(file(ROW.replace('4000.00', ''), ROW.replace('4000.00', '0'), ROW.replace('4000.00', 'pending')));
    expect([result.rows.noPaid.rows, result.rows.badPaid.rows, result.total.claims, result.zeroPaid]).toEqual([1, 1, 1, 1]);
  });
  it('leaves rows of totals out of the figures', () => {
    const result = run(file(ROW, ROW, 'North subtotal,,,,60,8000.00', 'Grand total,,,,,8000.00', ',,,,,8000.00'));
    expect([result.total.claims, result.total.paid, result.rows.total.rows]).toEqual([2, 80000000, 3]);
    // A total with no word beside it, though it also adds up the quantity.
    const bare = run(file(ROW.replace('4000.00', '150.00'), ROW.replace('4000.00', '150.00'), ',,,,60,300.00'));
    expect([bare.total.claims, bare.total.paid, bare.rows.total.rows]).toEqual([2, 3000000, 1]);
  });
  it('counts what cannot be matched, each kind apart', () => {
    const result = run(file(ROW, ROW.replace('61958250101', '99999000101'), ROW.replace('61958250101', '6.19583E+10'), ROW.replace('61958250101', 'cream'), ROW.replace('61958250101', ''), ROW.replace(',30,', ',,'), ROW.replace('11/10/2026', 'soon')));
    const { price } = result;
    expect([price.priced.rows, price.notListed.rows, price.rounded.rows, price.badCode.rows, price.noCode.rows, price.noQuantity.rows, price.noDate.rows]).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(result.total.claims).toBe(7);
  });
  it('sets aside a quantity that looks like a count of packages, and puts it back when asked', () => {
    const inhaler = file('11/10/2026,North,One,00093317431,1,14.00', '11/10/2026,North,One,00093317431,1,40.00', '11/10/2026,North,One,00093317431,8.5,40.00');
    const result = run(inhaler);
    expect([result.price.packages.rows, result.price.priced.rows]).toEqual([1, 2]);
    expect(run(inhaler, { packages: true }).price.priced.rows).toBe(3);
  });
  it('reads names that differ only in case or spaces as one', () => {
    expect(run(file(ROW, ROW.replace('North', 'NORTH '), ROW.replace('North', ''))).pharmacies.map((one) => [one.name, one.claims])).toEqual([['North', 2], ['', 1]]);
  });
});

describe('Pharmacy Payments: columns that cannot be what they were chosen as', () => {
  const many = (heading: string, cell: (i: number) => string, length = 60): string => [HEAD.replace('Pharmacy', heading), ...Array.from({ length }, (_, i) => ROW.replace('North', cell(i)))].join('\n');
  it('makes no table of a pharmacy or payer column with mostly different values, also in a small file', () => {
    for (const count of [10, 12, 30, 40, 60]) {
      const text = many('Pharmacy', (i) => `Place ${i}`, count);
      const result = run(text);
      expect(result.mixed, `${count} rows`).toEqual({ pharmacy: { values: count, rows: count }, payer: null });
      expect([result.pharmacies, result.apart.pharmacy, result.payers.map((one) => one.claims)]).toEqual([[], [], [count]]);
      // A few places over and over is what such a column looks like.
      expect(run(many('Pharmacy', (i) => `Place ${i % 5}`, count)).mixed.pharmacy, `${count} rows`).toBeNull();
    }
    // Forty pharmacies in a year of claims are pharmacies.
    expect(run(many('Pharmacy', (i) => `Place ${i % 40}`, 400)).mixed.pharmacy).toBeNull();
  });
  it('refuses a status column with mostly different values', () => {
    const text = [`${HEAD},Status`, ...Array.from({ length: 12 }, (_, i) => `${ROW},Word${i}`)].join('\n');
    expect(problem(() => run(text))).toBe('status');
  });
  it('refuses a column of birth dates for the fill date', () => {
    const text = [HEAD, ...Array.from({ length: 60 }, (_, i) => ROW.replace('11/10/2026', `3/${1 + (i % 28)}/${1940 + i}`))].join('\n');
    expect(problem(() => run(text))).toBe('date');
  });
  it('asks for the paid column, and for something to compare', () => {
    const read = sheet(file(ROW, ROW));
    expect(problem(() => compare(read, { pharmacy: read.guess.pharmacy! }, { fee: 'in', packages: false }, list))).toBe('paid');
    expect(problem(() => compare(read, { paid: read.guess.paid! }, { fee: 'in', packages: false }, list))).toBe('pharmacy');
  });
  it('shows nothing of a file with no headings', () => {
    const read = sheet(Array.from({ length: 30 }, (_, i) => `Marlowe ${i},Ada,North,One`).join('\n'));
    expect([read.headingRow, read.columns, read.leftOut]).toEqual([0, [], []]);
  });
  it('never holds the cells of a column about people', () => {
    const read = sheet(['Fill Date,Patient Name,Pharmacy,NDC,Qty,Total Paid', '11/10/2026,"Marlowe, Ada",North,61958250101,30,4000.00', '11/11/2026,"Okafor, Bram",North,61958250101,30,4000.00'].join('\n'));
    expect(read.leftOut).toEqual(['Patient Name']);
    expect(JSON.stringify([read, ...read.cells.values(), firstRows(read, 5).map((row) => read.columns.map(({ column }) => shown(read, column, row)))])).not.toMatch(/Marlowe|Okafor/);
  });
});

describe('Pharmacy Payments: what is remembered', () => {
  function store(): { held: Map<string, string> } & Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
    const held = new Map<string, string>();
    return { held, getItem: (key) => held.get(key) ?? null, setItem: (key, value) => void held.set(key, value), removeItem: (key) => void held.delete(key) };
  }
  const read = sheet(file(ROW, ROW));
  it('keeps the headings and nothing from under them, and forgets when asked', () => {
    const own = store();
    expect(remember(read.columns, read.guess, 'out', own)).toBe(true);
    expect([...own.held.keys()]).toEqual(['clinx-pharmacy-payments']);
    expect([...own.held.values()].join()).not.toMatch(/North|One|61958250101|4000|2026/);
    expect(recall(read.columns, kept(own))).toEqual({ choice: read.guess, fee: 'out' });
    forget(own);
    expect(own.held.size).toBe(0);
    expect(kept(own)).toEqual([]);
  });
  it('uses a layout only when all of its headings are in the file', () => {
    const own = store();
    remember(read.columns, read.guess, 'in', own);
    expect(recall(read.columns.slice(1), kept(own))).toBeNull();
  });
  it('keeps six layouts at most, the newest first', () => {
    const own = store();
    for (let i = 0; i < 9; i++) remember([{ column: 1, heading: `Paid ${i}` }], { paid: 1 }, 'in', own);
    expect(kept(own).map((one) => one.headings.paid)).toEqual(['Paid 8', 'Paid 7', 'Paid 6', 'Paid 5', 'Paid 4', 'Paid 3']);
  });
  it('lives with a browser that refuses, or holds something else', () => {
    expect(remember(read.columns, read.guess, 'in', null)).toBe(false);
    const own = store();
    own.held.set('clinx-pharmacy-payments', '{"a":1}');
    expect(kept(own)).toEqual([]);
    own.held.set('clinx-pharmacy-payments', 'nonsense');
    expect(kept(own)).toEqual([]);
  });
});
