import { describe, expect, it } from 'vitest';
import answersCsv from '../src/data/ohio-accounting/answers.csv?raw';
import { ACCOUNTING_CSV, ANSWERS, CSV_COLUMNS, LARGEST, READINGS, aboveZero, accountingCsv, cents, dollars, feeShares, fees, filers, heldBy, less, middle, uninsured, without } from '../src/lib/ohio-accounting';
import { parseCsv } from '../src/lib/csv';
import { administered, contract, inHouse, left, num, rows, table } from './ohio-recount';

/**
 * What Ohio's filers gave as an accounting. The words are compared with the cells they were read from, and each
 * headline figure is added a second time from the dataset's own file (tests/ohio-recount.ts).
 */
const answers = parseCsv(answersCsv);
const all = filers();
const tidy = (t: string): string => t.replace(/\s+/g, ' ').trim();
const kind = new Map(answers.map((r) => [r['filing_id']!, r['answer']!]));
const group = (id: string): string => (/^oh-2025-(dsh|cah|rrc|sch|ped)/.test(id) ? 'hospital' : /^oh-2025-(ch\d|chc|fqhcla)/.test(id) ? 'health-center' : 'other');
const again = answers.map((r) => { const id = r['filing_id']!; return { id, left: left(id), answer: kind.get(id)!, group: group(id) }; });
const up = again.filter((r) => r.left > 0);
const add = (list: readonly { left: number }[]): number => list.reduce((a, r) => a + r.left, 0);
const shareOf = (list: typeof up, keep: (r: (typeof up)[number]) => boolean): string => `${((100 * add(list.filter(keep))) / add(list)).toFixed(1)}%`;

describe('the answers file', () => {
  it('has one answer for each filer, and only known kinds', () => {
    expect(new Set(answers.map((r) => r['filing_id'])).size).toBe(239);
    expect(all).toHaveLength(239);
    const count = (k: string) => answers.filter((r) => r['answer'] === k).length;
    expect(ANSWERS.map((a) => count(a.id))).toEqual([71, 28, 102, 1, 37]);
  });

  it('quotes each filer exactly as its cells read', () => {
    const cells = new Map<string, string[]>();
    for (const r of rows) if (r['source_cell']) cells.set(`${r['filing_id']}|${r['source_cell']}`, [r['answer_as_filed']!, r['amount_as_filed']!, r['name_as_filed'] ?? ''].map(tidy));
    let quotes = 0;
    for (const r of answers) {
      const held = r['cells']!.split(' ').filter(Boolean).flatMap((c) => { const text = cells.get(`${r['filing_id']}|${c}`); expect(text, `${r['filing_id']} ${c}`).toBeDefined(); return text!; });
      for (const words of r['words']!.split(' | ').filter(Boolean)) {
        const text = tidy(words.replace(/…$/, ''));
        expect(held.some((h) => h.includes(text)), `${r['filing_id']}: ${words}`).toBe(true);
        quotes++;
      }
    }
    expect(quotes).toBeGreaterThan(100);
  });
});

describe('where the money went', () => {
  it('gives the headline shares, counted twice', () => {
    const site = aboveZero(all);
    const rest = without(site, LARGEST);
    const restAgain = up.filter((r) => r.id !== LARGEST);
    expect([site.length, up.length]).toEqual([170, 170]);
    expect(dollars(less(site))).toBe('$6,944,378,716.08');
    expect(add(up)).toBeCloseTo(6944378716.08, 1);
    expect([heldBy(site, (f) => f.answer !== 'line').shown, shareOf(up, (r) => r.answer !== 'line')]).toEqual(['88.6%', '88.6%']);
    expect([heldBy(rest, (f) => f.answer !== 'line').shown, shareOf(restAgain, (r) => r.answer !== 'line')]).toEqual(['80.8%', '80.8%']);
    expect(ANSWERS.map((a) => shareOf(up, (r) => r.answer === a.id))).toEqual(['11.4%', '15.7%', '72.7%', '0.1%', '0.1%']);
    expect(ANSWERS.map((a) => shareOf(restAgain, (r) => r.answer === a.id))).toEqual(['19.2%', '26.5%', '53.9%', '0.2%', '0.1%']);
    expect(ANSWERS.map((a) => up.filter((r) => r.answer === a.id).length)).toEqual([69, 26, 64, 1, 10]);
  });

  it('holds under every reading: no rule brings the money without a line of figures under half', () => {
    const site = aboveZero(all);
    for (const list of [site, without(site, LARGEST)]) for (const r of READINGS) expect(heldBy(list, (f) => r.kind(f) !== 'line').value, r.id).toBeGreaterThan(50);
    expect(READINGS.map((r) => heldBy(site, (f) => r.kind(f) === 'words').shown)).toEqual(['72.7%', '71.8%', '80.2%', '72.7%', '21.1%', '73.7%']);
  });

  it('puts every filer in the group its ID names', () => {
    for (const f of all) expect(f.group, f.id).toBe(group(f.id));
    expect(['hospital', 'health-center', 'other'].map((g) => shareOf(up.filter((r) => r.group === g), (r) => r.answer === 'line'))).toEqual(['7.0%', '88.9%', '57.3%']);
  });

  it('gives the hospitals’ ways of dispensing, counted twice', () => {
    const hospitals = up.filter((r) => r.group === 'hospital');
    const by = (list: typeof up, f: (id: string) => number): string => `${((100 * list.reduce((a, r) => a + f(r.id), 0)) / add(list)).toFixed(1)}%`;
    expect([inHouse, contract, administered].map((f) => by(hospitals, f))).toEqual(['20.5%', '6.9%', '72.5%']);
    expect([contract, administered].map((f) => by(hospitals.filter((r) => r.id !== LARGEST), f))).toEqual(['11.0%', '61.6%']);
  });

  it('gives what pharmacies and administrators were paid, counted twice', () => {
    const paid = again.filter((r) => table(r.id, 'contract_acquisition_cost') > 0 && table(r.id, 'contract_payments_received') > 0);
    const total = paid.reduce((a, r) => a + contract(r.id), 0);
    const to = (line: string): string => `${((100 * paid.reduce((a, r) => a + (num(`${r.id}|costs|${line}`) ?? 0), 0)) / total).toFixed(1)}%`;
    const site = feeShares(fees(all));
    expect([paid.length, site.filers]).toEqual([114, 114]);
    expect([to('contract_pharmacies'), to('third_party_administrators')]).toEqual(['17.0%', '6.5%']);
    expect([site.toPharmacies.shown, site.toAdministrators.shown]).toEqual(['17.0%', '6.5%']);
  });
});

describe('the uninsured column', () => {
  it('gives the filer in the middle, counted twice', () => {
    const site = uninsured(all, 'in-house');
    const over = site.rows.map(({ filer: { id } }) => (num(`${id}|in_house_payments_received|uninsured`)! - num(`${id}|in_house_acquisition_cost|uninsured`)!) / num(`${id}|in_house_rx_340b|uninsured`)!).sort((a, b) => a - b);
    expect([site.rows.length, site.splitLeftOut]).toEqual([61, 9]);
    expect([cents(middle(site.rows.map((r) => r.over))), `$${over[30]!.toFixed(2)}`]).toEqual(['$7.02', '$7.02']);
    const all100 = again.filter((r) => r.id !== 'oh-2025-std43223' && (num(`${r.id}|in_house_rx_340b|uninsured`) ?? 0) >= 100 && (num(`${r.id}|in_house_acquisition_cost|uninsured`) ?? 0) > 0 && num(`${r.id}|in_house_payments_received|uninsured`) !== null);
    expect(all100).toHaveLength(70);
  });
});

describe('the download', () => {
  it('has a row for each filer and a described column for each field', () => {
    const file = parseCsv(accountingCsv());
    expect(ACCOUNTING_CSV).toBe('/data/ohio-340b-accounting-2025.csv');
    expect(file).toHaveLength(239);
    expect(Object.keys(file[0]!)).toEqual(CSV_COLUMNS.map((c) => c.key));
    expect(file.reduce((a, r) => a + Math.max(0, Number(r['payments_less_drug_cost'])), 0)).toBeCloseTo(6944378716.08, 0);
  });
});
