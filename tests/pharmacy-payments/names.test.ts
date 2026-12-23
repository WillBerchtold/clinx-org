import { describe, expect, it } from 'vitest';
import { readCsv } from '../../src/scripts/file-check/engine/read-csv.js';
import { csvText } from '../../src/lib/table-csv';
import type { Choice } from '../../src/scripts/pharmacy-payments/engine/columns';
import { FEW, compare, namesIn, type Comparison, type Options } from '../../src/scripts/pharmacy-payments/engine/compare';
import { readPrices } from '../../src/scripts/pharmacy-payments/engine/prices';
import { sheetOf, type Grid, type Sheet } from '../../src/scripts/pharmacy-payments/engine/table';
import { drawReport, savedRows, sayings, type Context } from '../../src/scripts/pharmacy-payments/report';
import { TEST_LIST } from '../../src/scripts/pharmacy-payments/selftest';
import { drawn } from './paper';

// Nobody's name may stand in the comparison, on the screen, on paper or in the saved file. Every person here
// is invented. The files are small, as a first try with the tool would be.
const list = readPrices(TEST_LIST);
const TODAY = list.days.at(-1)!;
const GIVEN = ['Ada', 'Bram', 'Celia', 'Dov', 'Edda', 'Finn', 'Greta', 'Hugo', 'Ilse', 'Jonas'];
const FAMILY = ['Marlowe', 'Okafor', 'Zebrafinch', 'Quillwort', 'Tamarack', 'Winterbourne', 'Applegarth', 'Brindlecombe'];
const ANYONE = new RegExp(`\\b(?:${[...GIVEN, ...FAMILY].join('|')})\\b`, 'i');
const FORMS = { 'given first': (i: number) => `${GIVEN[i % 10]} ${FAMILY[Math.floor(i / 10) % 8]}`, 'family first': (i: number) => `"${FAMILY[Math.floor(i / 10) % 8]}, ${GIVEN[i % 10]}"`, capitals: (i: number) => `${FAMILY[Math.floor(i / 10) % 8]!.toUpperCase()} ${GIVEN[i % 10]!.toUpperCase()}` };

type Row = Record<string, string>;
const CODES = ['61958250101', '00591040701', '00003089421'];
/** Rows of a plain export: three pharmacies, three plans, three drugs. */
const plainRow = (i: number): Row => ({ 'Fill Date': `11/${10 + (i % 18)}/2026`, Pharmacy: ['North', 'South', 'East'][i % 3]!, 'Plan Name': ['Plan One', 'Plan Two', 'Plan Three'][i % 3]!, NDC: CODES[i % 3]!, 'Drug Name': 'Tablet', Qty: '30', 'Total Paid': (40 + i).toFixed(2) });
function sheetWith(rows: Row[]): Sheet {
  const headings = Object.keys(rows[0]!);
  const text = [headings.join(','), ...rows.map((row) => headings.map((heading) => row[heading]).join(','))].join('\n');
  return sheetOf((readCsv(new TextEncoder().encode(text)) as Grid[])[0]!);
}
const contextOf = (sheet: Sheet, choice: Choice, options: Options, today = TODAY): Context => ({ fileName: 'export.csv', sheetName: null, columns: sheet.columns, leftOut: sheet.leftOut, choice, options, prices: { first: list.days[0]!, last: list.days.at(-1)! }, today });

/** All that the comparison says: as the page and the paper show it with every fold open, and as the saved file holds it. */
function everything(sheet: Sheet, choice: Choice): { result: Comparison; words: string; tables: string[] } {
  const options: Options = { fee: 'in', packages: false };
  const result = compare(sheet, choice, options, list);
  const context = contextOf(sheet, choice, options);
  const rows = savedRows(result, context);
  const nothing = (): void => {};
  return { result, words: [drawn(() => drawReport(result, context, { print: nothing, save: nothing, packages: nothing })), ...sayings(result, context), csvText(rows)].join('\n'), tables: rows.slice(1).map((row) => row[1]!).filter(Boolean) };
}
const columnOf = (sheet: Sheet, heading: string): number | undefined => sheet.columns.find((one) => one.heading === heading)?.column;

describe('Pharmacy Payments: no person is named', () => {
  for (const count of [12, 30, 80]) {
    for (const [form, person] of Object.entries(FORMS)) {
      const rows = Array.from({ length: count }, (_, i) => plainRow(i));
      const clean = (sheet: Sheet, choice: Choice): void => {
        const { words, result, tables } = everything(sheet, choice);
        expect(result.total.claims).toBe(count);
        expect(words).toMatch(/Claims counted/);
        expect(words).not.toMatch(ANYONE);
        const listed = namesIn(result, choice);
        expect(JSON.stringify(listed)).not.toMatch(ANYONE);
        // Whatever is named in a table was in the list the person saw first.
        const seen = new Set([listed.pharmacy, listed.payer].flatMap((one) => one?.names.map(({ name }) => name) ?? []));
        for (const name of tables) if (!/^\d+ (?:pharmac|payer).* with fewer than 5 claims$|^No (?:pharmacy|payer) written$/.test(name)) expect(seen.has(name), name).toBe(true);
      };
      it(`${count} rows, ${form}: a name in the payer column, on every row and on some`, () => {
        for (const heading of ['Plan Name', 'Payer', 'Insurance Name']) {
          for (const every of [1, 2, 4]) {
            const sheet = sheetWith(rows.map(({ 'Plan Name': plan, ...row }, i) => ({ ...row, [heading]: i % every === 0 ? person(i) : plan! })));
            clean(sheet, sheet.guess);
            const column = columnOf(sheet, heading);
            if (column !== undefined) clean(sheet, { ...sheet.guess, payer: column });
          }
        }
      });
      it(`${count} rows, ${form}: a column of customers or clients is not offered, and a place column is not chosen by the page`, () => {
        for (const heading of ['Customer', 'Client', 'Pharmacy Customer Name', 'Store Customer', 'Client Name']) {
          const sheet = sheetWith(rows.map(({ Pharmacy: _, ...row }, i) => ({ [heading]: person(i), ...row })));
          expect(sheet.leftOut).toContain(heading);
          expect(sheet.guess.pharmacy).toBeUndefined();
          clean(sheet, sheet.guess);
        }
        for (const every of [1, 4]) {
          const sheet = sheetWith(rows.map(({ Pharmacy: place, ...row }, i) => ({ Location: i % every === 0 ? person(i) : place!, ...row })));
          expect(sheet.guess.pharmacy).toBeUndefined();
          clean(sheet, sheet.guess);
          const column = columnOf(sheet, 'Location');
          if (column !== undefined) clean(sheet, { ...sheet.guess, pharmacy: column });
        }
      });
      it(`${count} rows, ${form}: a name in the drug name column, also when the code is not on the list`, () => {
        for (const code of [null, '99999000101']) {
          const sheet = sheetWith(rows.map((row, i) => ({ ...row, NDC: code ?? row['NDC']!, 'Drug Name': `${person(i).replaceAll('"', '').replace(',', '')} cream` })));
          clean(sheet, sheet.guess);
          const { result, words } = everything(sheet, sheet.guess);
          if (code && count >= 5) {
            expect(result.drugs.map((drug) => drug.name)).toEqual(['99999-0001-01']);
            expect(words).toContain('99999-0001-01');
          }
        }
      });
    }
  }

  it('one name that stands often is in the list of step 2 before it can be in a table', () => {
    // No count can tell one person with ten fills from a payer with ten claims, so the person who knows decides.
    for (const [heading, which] of [['Plan Name', 'payer'], ['Pharmacy', 'pharmacy']] as const) {
      const sheet = sheetWith(Array.from({ length: 30 }, (_, i) => ({ ...plainRow(i), ...(i % 3 === 0 ? { [heading]: 'Ada Marlowe' } : {}) })));
      const { result, tables } = everything(sheet, sheet.guess);
      expect(tables).toContain('Ada Marlowe');
      expect(namesIn(result, sheet.guess)[which]!.names).toContainEqual({ name: 'Ada Marlowe', claims: 10 });
      // Left out by the person, the column is in nothing.
      const { [which]: _, ...without } = sheet.guess;
      expect(everything(sheet, without).words).not.toMatch(ANYONE);
      expect(namesIn(compare(sheet, without, { fee: 'in', packages: false }, list), without)[which]).toBeNull();
    }
  });
  it('adds up the groups with few claims in one line, and the lines still come to the whole', () => {
    const sheet = sheetWith(Array.from({ length: 30 }, (_, i) => ({ ...plainRow(i), 'Plan Name': i < 20 ? 'Plan One' : i < 24 ? 'Plan Two' : i < 28 ? 'Plan Three' : 'Plan Four' })));
    const { result, tables } = everything(sheet, sheet.guess);
    expect(tables.filter((name) => /Plan|payer/.test(name))).toEqual(['Plan One', '3 payers with fewer than 5 claims']);
    const lines = savedRows(result, contextOf(sheet, sheet.guess, { fee: 'in', packages: false })).filter((row) => row[0] === 'By payer');
    expect(lines.reduce((sum, row) => sum + Number(row[5]), 0)).toBe(30);
    expect(lines.reduce((sum, row) => sum + Number(row[6]) * 100, 0)).toBeCloseTo(result.total.paid / 100, 4);
    expect(namesIn(result, sheet.guess).payer).toEqual({ names: [{ name: 'Plan One', claims: 20 }], few: 3, mixed: null });
  });
  it('names a drug from the public list, whatever the file calls it', () => {
    const sheet = sheetWith(Array.from({ length: 30 }, (_, i) => plainRow(i)));
    expect(everything(sheet, sheet.guess).result.drugs.map((drug) => drug.name).sort()).toEqual(['BIKTARVY 50-200-25 MG TABLET', 'ELIQUIS 5 MG TABLET', 'LISINOPRIL 10 MG TABLET']);
  });
});

describe('Pharmacy Payments: what the summary says', () => {
  const said = (rows: Row[], change: (choice: Choice, sheet: Sheet) => Choice = (choice) => choice, options: Partial<Options> = {}, today = TODAY): string[] => {
    const sheet = sheetWith(rows);
    const choice = change(sheet.guess, sheet);
    const all: Options = { fee: 'in', packages: false, ...options };
    return sayings(compare(sheet, choice, all, list), contextOf(sheet, choice, all, today));
  };
  const rows = Array.from({ length: 12 }, (_, i): Row => ({ ...plainRow(i), 'Dispensing Fee': '10.00', Copay: '5.00', Status: 'Paid' }));
  it('says first what is in the payment', () => {
    const with2 = (choice: Choice, sheet: Sheet): Choice => ({ ...choice, patientPart: columnOf(sheet, 'Copay')! });
    expect(said(rows, with2, { fee: 'out' }).slice(0, 2)).toEqual(['Paid here is what the plan and the patient paid together.', 'You said the fee was already taken out, so it was added back.']);
    expect(said(rows).join(' ')).not.toMatch(/paid together|added back/);
  });
  it('counts the payments that are not a number, and the status words it does not know', () => {
    const lines = said(rows.map((row, i) => ({ ...row, ...(i < 2 ? { 'Total Paid': 'pending' } : {}), ...(i === 5 ? { Status: 'B1' } : i === 6 ? { Status: 'R' } : {}) })));
    expect(lines).toContain('2 rows have a paid amount that is not a number, so they are not counted.');
    expect(lines).toContain('The status column has words this page does not know (B1, R). Those rows are counted as claims.');
    expect(said(rows).join(' ')).not.toMatch(/not a number|does not know/);
  });
  it('says that a reversal with no claim is in no average and not taken off the total', () => {
    const lines = said(rows.map((row, i) => (i === 0 ? { ...row, 'Total Paid': '-77.00' } : row)));
    expect(lines).toContain('1 reversal of -$77.00 matched no claim in this file. It is in no average and is not taken off the total paid.');
  });
  it('says so when the newest list is more than 45 days old', () => {
    expect(said(rows, undefined, {}, TODAY + 45).join(' ')).not.toMatch(/newest list here/);
    expect(said(rows, undefined, {}, TODAY + 46)).toContain('The newest list here is from 2 December 2026.');
  });
  it('gives no average below the same count the names need', () => {
    expect(FEW).toBe(5);
  });
});
