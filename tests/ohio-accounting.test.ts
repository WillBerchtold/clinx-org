import { describe, expect, it } from 'vitest';
import answersCsv from '../src/data/ohio-accounting/answers.csv?raw';
import { ACCOUNTING_CSV, ANSWERS, CSV_COLUMNS, LARGEST, READINGS, aboveZero, accountingCsv, cents, costWithoutPayments, dollars, estimated, estimates, feeShares, fees, filers, heldBy, less, middle, uninsured, without } from '../src/lib/ohio-accounting';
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
    expect(ANSWERS.map((a) => count(a.id))).toEqual([77, 31, 93, 1, 37]);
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
    // The three shares at the top of the page: a line, an amount in a sentence, and words only or nothing.
    const three = [['line'], ['sentences'], ['words', 'attachment', 'neither']];
    expect(three.map((k) => heldBy(site, (f) => k.includes(f.answer)).shown)).toEqual(['18.5%', '60.5%', '21.0%']);
    expect(three.map((k) => shareOf(up, (r) => k.includes(r.answer)))).toEqual(['18.5%', '60.5%', '21.0%']);
    expect(three.map((k) => heldBy(rest, (f) => k.includes(f.answer)).shown)).toEqual(['31.3%', '33.3%', '35.5%']);
    expect(three.map((k) => shareOf(restAgain, (r) => k.includes(r.answer)))).toEqual(['31.3%', '33.3%', '35.5%']);
    expect(ANSWERS.map((a) => shareOf(up, (r) => r.answer === a.id))).toEqual(['18.5%', '60.5%', '20.8%', '0.1%', '0.1%']);
    expect(ANSWERS.map((a) => shareOf(restAgain, (r) => r.answer === a.id))).toEqual(['31.3%', '33.3%', '35.1%', '0.2%', '0.1%']);
    expect(ANSWERS.map((a) => up.filter((r) => r.answer === a.id).length)).toEqual([75, 28, 56, 1, 10]);
    expect(['total', 'none'].map((k) => up.filter((r) => r.answer === 'words' && answers.find((a) => a['filing_id'] === r.id)!['figure'] === k).length)).toEqual([17, 39]);
  });

  it('gives the shares under each other rule, counted twice', () => {
    const site = aboveZero(all);
    const restSite = without(site, LARGEST);
    const system = new Map(answers.map((r) => [r['filing_id']!, r['shared_text']!]));
    const is = (r: { id: string }, ...ids: string[]): boolean => ids.some((id) => r.id === `oh-2025-${id}`);
    const again2: Record<string, (r: (typeof up)[number]) => boolean> = {
      main: (r) => r.answer === 'line',
      generous: (r) => ['line', 'sentences', 'attachment'].includes(r.answer) || is(r, 'dsh360012', 'dsh360035', 'sch36019700'),
      metrohealth: (r) => r.answer === 'line' || is(r, 'dsh360059', 'fqhcla415'),
      lists: (r) => r.answer === 'line' && !is(r, 'dsh360003') && system.get(r.id) !== 'Kettering Health',
      flyer: (r) => r.answer === 'line' && !is(r, 'ped36330300'),
      strict: (r) => r.answer === 'line',
    };
    const printed: Record<string, string[]> = {
      main: ['18.5%', '31.3%', '20.8%', '35.1%'], generous: ['80.1%', '66.3%', '19.9%', '33.6%'], metrohealth: ['21.7%', '36.6%', '20.8%', '35.1%'],
      lists: ['11.4%', '19.2%', '20.8%', '35.1%'], flyer: ['17.5%', '29.6%', '21.8%', '36.8%'], strict: ['18.5%', '31.3%', '80.2%', '66.5%'],
    };
    expect(READINGS.map((r) => r.id)).toEqual(Object.keys(printed));
    for (const r of READINGS) {
      const of = (kind: string): string[] => [site, restSite].map((l) => heldBy(l, (f) => r.kind(f) === kind).shown);
      expect([...of('line'), ...of('words')], r.id).toEqual(printed[r.id]);
      expect([shareOf(up, again2[r.id]!), shareOf(up.filter((f) => f.id !== LARGEST), again2[r.id]!)], r.id).toEqual(printed[r.id]!.slice(0, 2));
    }
    expect(site.filter((f) => READINGS[1]!.kind(f) === 'line')).toHaveLength(107);
  });

  it('gives what the filers estimated, and the tables with a cost and no payments, counted twice', () => {
    const site = estimates(aboveZero(all));
    const est = (id: string): number => table(id, 'administered_payments_estimated');
    const total = up.reduce((a, r) => a + est(r.id), 0);
    const paid = (schedules: string[]): number => up.reduce((a, r) => a + schedules.reduce((s, x) => s + table(r.id, x), 0), 0);
    expect(dollars(site.total)).toBe('$4,326,011,720.57');
    expect(total).toBeCloseTo(4326011720.57, 1);
    expect([site.filers, up.filter((r) => est(r.id) !== 0).length]).toEqual([70, 70]);
    expect([site.ofClinic.shown, `${((100 * total) / paid(['administered_payments_total'])).toFixed(1)}%`]).toEqual(['62.1%', '62.1%']);
    expect([site.ofAll.shown, `${((100 * total) / paid(['in_house_payments_received', 'contract_payments_received', 'administered_payments_total'])).toFixed(1)}%`]).toEqual(['38.2%', '38.2%']);
    expect(dollars(estimated(all.find((f) => f.id === LARGEST)!))).toBe('$2,177,532,110.82');

    const none = costWithoutPayments(all);
    const pairs = [['in_house_acquisition_cost', 'in_house_payments_received'], ['contract_acquisition_cost', 'contract_payments_received'], ['administered_acquisition_cost', 'administered_payments_total']] as const;
    const noneAgain = again.flatMap((r) => pairs.filter(([cost, paidIn]) => table(r.id, cost) > 0 && table(r.id, paidIn) === 0).map(([cost]) => `${r.id} ${cost}`));
    expect([none.length, noneAgain.length, new Set(none.map((t) => t.filer.id)).size]).toEqual([25, 25, 21]);
    expect([none.filter((t) => t.channel === 'administered').length, noneAgain.filter((t) => t.endsWith('administered_acquisition_cost')).length]).toEqual([16, 16]);
  });

  it('puts every filer in the group its ID names', () => {
    for (const f of all) expect(f.group, f.id).toBe(group(f.id));
    expect(['hospital', 'health-center', 'other'].map((g) => shareOf(up.filter((r) => r.group === g), (r) => r.answer === 'line'))).toEqual(['14.6%', '88.9%', '57.3%']);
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
