import { describe, expect, it } from 'vitest';
import printedCsv from '../src/data/minnesota-two-years/printed.csv?raw';
import entitiesCsv from '../src/data/dataset/entities.csv?raw';
import filingsCsv from '../src/data/dataset/filings.csv?raw';
import linesCsv from '../src/data/dataset/line_items.csv?raw';
import { parseCsv } from '../src/lib/csv';
import {
  CSV_COLUMNS, GROUPS, NAMED, YEARS, amount, byChange, change, csvRows, dollars, groupsAdded, inBoth, inWords, listed, namedPrinted2024, on2023Rule, onlyIn, paidLessCosts, perHundred, printed, readOn, share, smallest, sumGaps, total, twoYearsCsv, unadjusted2024,
} from '../src/lib/minnesota-two-years';

/**
 * Minnesota's two years side by side. The printed cells are held against each other and against the rows the
 * dataset has, and each figure the page leads with is counted a second time from the raw files with ordinary numbers.
 */
const num = (t: string): number => Number(t.replace(/[$,%]/g, ''));
const cells = parseCsv(printedCsv);
const cell = (year: string, group: string, measure: string): number => num(cells.find((r) => r['year'] === year && r['group'] === group && r['measure'] === measure)!['as_printed']!);
const five = ['dsh', 'cah', 'other', 'disease', 'safety'];
const add = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);

interface Again {
  y2023?: number;
  y2024?: number;
  scope?: string;
}
const filing = new Map(parseCsv(filingsCsv).filter((f) => f['state'] === 'MN').map((f) => [f['filing_id']!, f]));
const rows = parseCsv(linesCsv).filter((r) => filing.has(r['filing_id']!));
const again = new Map<string, Again>();
for (const r of rows) {
  const f = filing.get(r['filing_id']!)!;
  if (f['record_kind'] !== 'state_report_row') continue;
  const mine: Again = again.get(f['entity_id']!) ?? {};
  if (r['line'] === 'net_revenue') mine[f['reporting_year'] === '2023' ? 'y2023' : 'y2024'] = num(r['amount_as_filed']!);
  if (r['line'] === 'scope') mine.scope = r['answer_as_filed']!;
  again.set(f['entity_id']!, mine);
}
const pairs = [...again.entries()].filter(([, e]) => e.y2023 !== undefined && e.y2024 !== undefined);

describe('the printed cells', () => {
  it('holds each cell once, with its table and page', () => {
    expect(cells).toHaveLength(119);
    expect(new Set(cells.map((r) => `${r['year']}|${r['group']}|${r['measure']}`)).size).toBe(119);
    for (const r of cells) {
      expect(r['printed_in']).not.toBe('');
      expect(Number(r['pdf_page'])).toBeGreaterThan(0);
      expect(num(r['as_printed']!.replace(' million', ''))).not.toBeNaN();
    }
  });

  it('adds up by group to the printed totals, within the dollar of rounding', () => {
    for (const year of YEARS) {
      for (const m of ['entities', 'expected', 'reported', 'analyzed', 'drug_cost', 'running_costs', 'payments']) {
        // The first report's drug costs add up to one dollar more than its total.
        expect(add(five.map((g) => cell(year, g, m))) - cell(year, 'total', m), `${year} ${m}`).toBe(year === '2023' && m === 'drug_cost' ? 1 : 0);
      }
      expect(Math.abs(add(five.map((g) => cell(year, g, 'net'))) - cell(year, 'total', 'net'))).toBeLessThanOrEqual(1);
      expect(cell(year, 'total', 'entities')).toBe(cell(year, 'total', 'analyzed'));
      for (const g of [...five, 'total']) {
        const missing = year === '2024' ? cell(year, g, 'missing_payments') : 0;
        const left = cell(year, g, 'payments') + missing - cell(year, g, 'drug_cost') - cell(year, g, 'running_costs');
        expect(Math.abs(left - cell(year, g, 'net')), `${year} ${g}`).toBeLessThanOrEqual(1);
      }
      expect(add(['share_both_kinds', 'share_dispensed_only', 'share_unknown'].map((m) => cell(year, 'total', m)))).toBeCloseTo(100, 5);
    }
    expect(add(five.map((g) => cell('2024', g, 'missing_payments')))).toBe(64027183);
  });

  it('agrees with the rows the dataset holds and with the rise the state prints', () => {
    const line = (id: string, l: string): number => num(rows.find((r) => r['filing_id'] === id && r['line'] === l)!['amount_as_filed']!);
    const names: Record<string, string> = { dsh: 'general_acute_care', cah: 'critical_access', other: 'other_hospitals', disease: 'disease_specific_grantees', safety: 'safety_net_grantees', total: 'total' };
    for (const g of [...five, 'total']) {
      expect(line('mn-2023-statewide', `${names[g]}_total`)).toBe(cell('2023', g, 'net'));
      // The state prints 154.3% for other hospitals; its own two amounts give 154.2%, and the page says so.
      expect(((cell('2024', g, 'net') / cell('2023', g, 'net') - 1) * 100).toFixed(1), g).toBe(g === 'other' ? '154.2' : cell('2024', g, 'net_increase').toFixed(1));
    }
    expect(line('mn-2024-statewide', 'total_adjusted_net_revenue')).toBe(cell('2024', 'total', 'net'));
    expect(line('mn-2024-statewide', 'total_unadjusted_net_revenue')).toBe(cell('2024', 'total', 'payments') - cell('2024', 'total', 'drug_cost') - cell('2024', 'total', 'running_costs'));
  });
});

describe('the figures the page leads with', () => {
  it('counts the entities in both reports a second way', () => {
    expect([NAMED.length, inBoth.length, onlyIn('2023').length, onlyIn('2024').length, listed('2023').length, listed('2024').length]).toEqual([37, 15, 11, 11, 26, 26]);
    expect([again.size, pairs.length]).toEqual([37, 15]);
    expect(pairs.filter(([, e]) => e.scope === 'Dispensed Only')).toHaveLength(14);
    expect(inBoth.filter((n) => n.scope === 'dispensed')).toHaveLength(14);
    expect(pairs.filter(([, e]) => e.y2024! < e.y2023!).map(([id]) => id).sort()).toEqual(['mn-north-memorial', 'mn-sanford-bemidji']);
    expect(inBoth.filter((n) => change([n]) < 0).map((n) => n.id).sort()).toEqual(['mn-north-memorial', 'mn-sanford-bemidji']);
    const types = new Map(parseCsv(entitiesCsv).map((e) => [e['entity_id'], e['entity_type_as_filed']!]));
    expect(pairs.every(([id]) => types.get(id)!.endsWith('Hospital'))).toBe(true);
  });

  it('adds the named entities a second way', () => {
    const before = add(pairs.map(([, e]) => e.y2023!));
    const after = add(pairs.map(([, e]) => e.y2024!));
    expect([before, after, after - before]).toEqual([489285542, 1019460437, 530174895]);
    expect([total(inBoth, '2023'), total(inBoth, '2024'), change(inBoth)].map(dollars)).toEqual(['$489,285,542', '$1,019,460,437', '$530,174,895']);
    const rises = pairs.map(([id, e]) => ({ id, up: e.y2024! - e.y2023! })).sort((x, y) => y.up - x.up);
    expect(rises.slice(0, 2).map((r) => r.id)).toEqual(['mn-fairview-umn-medical-center', 'mn-abbott-northwestern']);
    expect(byChange.slice(0, 2).map((n) => n.id)).toEqual(['mn-fairview-umn-medical-center', 'mn-abbott-northwestern']);
    expect((((rises[0]!.up + rises[1]!.up) / (after - before)) * 100).toFixed(1)).toBe('61.7');
    expect(share(change(byChange.slice(0, 2)), change(inBoth))).toBe('61.7%');
    expect((((after - before) / (1276243781 - 630262352)) * 100).toFixed(1)).toBe('82.1');
    expect(share(change(inBoth), unadjusted2024.cents - amount('2023', 'total', 'net'))).toBe('82.1%');
    const all = (y: 'y2023' | 'y2024'): number => add([...again.values()].map((e) => e[y] ?? 0));
    expect([all('y2023'), all('y2024')]).toEqual([567254797, 1152403308]);
    expect([total(listed('2023'), '2023') / 100, total(listed('2024'), '2024') / 100]).toEqual([567254797, 1152403308]);
    expect(namedPrinted2024.cents / 100).toBe(1152403307);
  });

  it('gives the sums and shares of the state', () => {
    expect([paidLessCosts('2023', 'total'), paidLessCosts('2024', 'total')].map(dollars)).toEqual(['$630,262,353', '$1,276,243,781']);
    expect(dollars(groupsAdded('2023', 'net'))).toBe('$630,262,353');
    // The page says that every sum agrees with the printed one to within a dollar.
    const left = (y: string): number => cell(y, 'total', 'payments') - cell(y, 'total', 'drug_cost') - cell(y, 'total', 'running_costs');
    const groups = (y: string): number => add(five.map((g) => cell(y, g, 'net')));
    const named = add([...again.values()].map((e) => e.y2024 ?? 0));
    const gaps = [left('2023') - 630262352, left('2024') - 1276243781, left('2024') + cell('2024', 'total', 'missing_payments') - 1340270964, groups('2023') - 630262352, groups('2024') - 1340270964, named - 1152403307];
    expect(gaps).toEqual([1, 0, 0, 1, 0, 1]);
    expect(sumGaps.map((g) => g / 100)).toEqual(gaps);
    expect([inWords(amount('2023', 'total', 'net')), inWords(amount('2024', 'total', 'net')), inWords(on2023Rule)]).toEqual(['$630 million', '$1.34 billion', '$1.30 billion']);
    for (const year of YEARS) {
      for (const m of ['drug_cost', 'running_costs']) {
        const again2 = ((cell(year, 'total', m) / cell(year, 'total', 'payments')) * 100).toFixed(2);
        expect(perHundred(amount(year, 'total', m), amount(year, 'total', 'payments')).slice(1)).toBe(again2);
      }
    }
    // The clinics with grants: their share of the first total, and how many of them each year's figures hold.
    expect((((cell('2023', 'disease', 'net') + cell('2023', 'safety', 'net')) / cell('2023', 'total', 'net')) * 100).toFixed(1)).toBe('4.5');
    expect([120e6 / cell('2023', 'total', 'payments'), 120e6 / cell('2024', 'total', 'payments')].map((x) => Math.round(x * 100))).toEqual([8, 4]);
    expect(YEARS.map((y) => cell(y, 'disease', 'entities') + cell(y, 'safety', 'entities'))).toEqual([85, 79]);
    expect([printed('2023', 'total', 'share_both_kinds').text, printed('2024', 'total', 'share_both_kinds').text]).toEqual(['16.8%', '96.9%']);
  });

  it('gives where each list stops', () => {
    expect([smallest('2023'), smallest('2024')].map((n) => n.id)).toEqual(['mn-winona-health', 'mn-centracare-rice-memorial']);
    const stops = Math.min(...[...again.values()].flatMap((e) => (e.y2024 === undefined ? [] : [e.y2024])));
    expect(stops).toBe(7029723);
    expect([...again.values()].filter((e) => e.y2024 === undefined && e.y2023! < stops)).toHaveLength(6);
  });
});

describe('the download', () => {
  it('has a row for each entity and year, and for each group and the state', () => {
    const file = parseCsv(twoYearsCsv());
    expect(file).toHaveLength(26 + 26 + 2 * (GROUPS.length + 1));
    expect(csvRows).toBe(file.length);
    expect(readOn).toBe('11 and 16 November 2026');
    expect(Object.keys(file[0]!)).toEqual(CSV_COLUMNS.map((c) => c.key));
    const entities = file.filter((r) => r['level'] === 'entity');
    expect(entities.every((r) => r['payments'] === '' && r['drug_cost'] === '' && r['net_340b_revenue'] !== '')).toBe(true);
    expect(add(entities.filter((r) => r['data_year'] === '2024').map((r) => Number(r['net_340b_revenue'])))).toBe(1152403308);
    expect(file.filter((r) => r['data_year'] === '2024').every((r) => r['drugs_counted'] === '')).toBe(true);
  });
});
