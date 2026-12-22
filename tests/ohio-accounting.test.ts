import { describe, expect, it } from 'vitest';
import answersCsv from '../src/data/ohio-accounting/answers.csv?raw';
import { ACCOUNTING_CSV, ANSWERS, CSV_COLUMNS, LARGEST, READINGS, accountingCsv, cents, dollars, estimated, estimates, filers, heldBy, left, middle, noAmount, withMoney, without } from '../src/lib/ohio-accounting';
import { parseCsv } from '../src/lib/csv';
import { scaledToText } from '../src/lib/workbook-totals';
import { recount, rows, table, WAY_IDS } from './ohio-recount';

/**
 * What Ohio's filers gave as an accounting. The words are compared with the cells they were read from, and each
 * headline figure is added a second time from the dataset's own file (tests/ohio-recount.ts).
 */
const answers = parseCsv(answersCsv);
const all = filers();
const tidy = (t: string): string => t.replace(/\s+/g, ' ').trim();
const kind = new Map(answers.map((r) => [r['filing_id']!, r['answer']!]));
const group = (id: string): string => (/^oh-2025-(dsh|cah|rrc|sch|ped)/.test(id) ? 'hospital' : /^oh-2025-(ch\d|chc|fqhcla)/.test(id) ? 'health-center' : 'other');
const again = answers.map((r) => { const id = r['filing_id']!; return { ...recount(id), answer: kind.get(id)!, group: group(id) }; });
const up = again.filter((r) => r.counted);
const add = (list: readonly { left: number }[]): number => list.reduce((a, r) => a + r.left, 0);
/** A share above 0 that rounds to 0.0 is printed as “under 0.1%”. */
const shareOf = (list: typeof up, keep: (r: (typeof up)[number]) => boolean): string => { const s = (100 * add(list.filter(keep))) / add(list); return s > 0 && s < 0.05 ? 'under 0.1%' : `${s.toFixed(1)}%`; };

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
    const site = withMoney(all);
    const rest = without(site, LARGEST);
    const restAgain = up.filter((r) => r.id !== LARGEST);
    expect([site.length, up.length]).toEqual([184, 184]);
    expect([left(site), left(rest)].map(dollars)).toEqual(['$7,029,851,171.26', '$4,193,747,508.59']);
    expect(add(up)).toBeCloseTo(7029851171.26, 0);
    // The three shares at the top of the page: a line, an amount in a sentence, and words only or nothing.
    const three = [['line'], ['sentences'], ['words', 'attachment', 'neither']];
    expect(three.map((k) => heldBy(site, (f) => k.includes(f.answer)).shown)).toEqual(['18.5%', '60.6%', '20.9%']);
    expect(three.map((k) => shareOf(up, (r) => k.includes(r.answer)))).toEqual(['18.5%', '60.6%', '20.9%']);
    expect(three.map((k) => heldBy(rest, (f) => k.includes(f.answer)).shown)).toEqual(['31.0%', '34.0%', '35.0%']);
    expect(three.map((k) => shareOf(restAgain, (r) => k.includes(r.answer)))).toEqual(['31.0%', '34.0%', '35.0%']);
    expect(ANSWERS.map((a) => shareOf(up, (r) => r.answer === a.id))).toEqual(['18.5%', '60.6%', '20.7%', '0.1%', 'under 0.1%']);
    expect(ANSWERS.map((a) => shareOf(restAgain, (r) => r.answer === a.id))).toEqual(['31.0%', '34.0%', '34.7%', '0.2%', '0.1%']);
    expect(ANSWERS.map((a) => up.filter((r) => r.answer === a.id).length)).toEqual([77, 31, 61, 1, 14]);
    expect(['total', 'none'].map((k) => up.filter((r) => r.answer === 'words' && answers.find((a) => a['filing_id'] === r.id)!['figure'] === k).length)).toEqual([15, 46]);
  });

  it('gives the shares under each other rule, counted twice', () => {
    const site = withMoney(all);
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
      main: ['18.5%', '31.0%', '20.7%', '34.7%'], generous: ['80.2%', '66.7%', '19.8%', '33.2%'], metrohealth: ['22.5%', '37.7%', '20.7%', '34.7%'],
      lists: ['11.5%', '19.2%', '20.7%', '34.7%'], flyer: ['17.5%', '29.3%', '21.7%', '36.4%'], strict: ['18.5%', '31.0%', '80.2%', '66.9%'],
    };
    expect(READINGS.map((r) => r.id)).toEqual(Object.keys(printed));
    for (const r of READINGS) {
      const of = (kind: string): string[] => [site, restSite].map((l) => heldBy(l, (f) => r.kind(f) === kind).shown);
      expect([...of('line'), ...of('words')], r.id).toEqual(printed[r.id]);
      expect([shareOf(up, again2[r.id]!), shareOf(up.filter((f) => f.id !== LARGEST), again2[r.id]!)], r.id).toEqual(printed[r.id]!.slice(0, 2));
    }
    expect(site.filter((f) => READINGS[1]!.kind(f) === 'line')).toHaveLength(112);
  });

  it('gives what the filers estimated, counted twice', () => {
    const site = estimates(withMoney(all));
    const est = (r: (typeof up)[number]): number => (r.ways.administered.counts ? table(r.id, 'administered_payments_estimated') : 0);
    const total = up.reduce((a, r) => a + est(r), 0);
    const paid = (ways: typeof WAY_IDS): number => up.reduce((a, r) => a + ways.reduce((s, w) => s + (r.ways[w].counts ? r.ways[w].paid : 0), 0), 0);
    expect(dollars(site.total)).toBe('$4,326,067,234.47');
    expect(total).toBeCloseTo(4326067234.47, 1);
    expect([site.filers, up.filter((r) => est(r) !== 0).length]).toEqual([71, 71]);
    expect([site.ofClinic.shown, `${((100 * total) / paid(['administered'])).toFixed(1)}%`]).toEqual(['62.1%', '62.1%']);
    expect([site.ofAll.shown, `${((100 * total) / paid(WAY_IDS)).toFixed(1)}%`]).toEqual(['37.8%', '37.8%']);
    expect(paid(WAY_IDS) / 1e9).toBeCloseTo(11.4441, 4);
    expect(dollars(estimated(all.find((f) => f.id === LARGEST)!))).toBe('$2,177,532,110.82');
  });

  it('puts every filer in the group its ID names', () => {
    for (const f of all) expect(f.group, f.id).toBe(group(f.id));
    expect(['hospital', 'health-center', 'other'].map((g) => shareOf(up.filter((r) => r.group === g), (r) => r.answer === 'line'))).toEqual(['14.6%', '89.6%', '61.6%']);
  });

  it('gives the middle filer of two groups, and the one health center below 0', () => {
    const of = (g: string): string => cents(middle(withMoney(all).filter((f) => f.group === g).map((f) => Number(scaledToText(f.money.left)))));
    const mine = (g: string): number => { const s = up.filter((r) => r.group === g).map((r) => r.left).sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length % 2 ? s[h]! : (s[h - 1]! + s[h]!) / 2; };
    expect([of('health-center'), of('hospital')]).toEqual(['$2,920,351', '$6,960,984.03']);
    expect([mine('health-center'), mine('hospital')].map((v) => v.toFixed(2))).toEqual(['2920351.00', '6960984.03']);
    expect(up.filter((r) => r.group === 'health-center' && ['attachment', 'neither'].includes(r.answer)).map((r) => [r.id, r.left.toFixed(2)])).toEqual([['oh-2025-fqhcla467', '-1182765.22']]);
  });

  it('says why a filer has no amount, counted twice', () => {
    const out = all.filter((f) => !f.money.counted);
    const count = (list: readonly string[]): Record<string, number> => Object.fromEntries([...new Set(list)].sort().map((k) => [k, list.filter((x) => x === k).length]));
    const mine = again.filter((r) => !r.counted).map((r) => {
      const some = WAY_IDS.map((w) => r.ways[w]).filter((w) => w.cost !== 0 || w.paid !== 0);
      return some.length === 0 ? 'None' : some.every((w) => w.paid === 0) ? 'Cost only' : some.every((w) => w.cost === 0) ? 'Payments only' : 'Cost or payments only';
    });
    expect(count(out.map(noAmount))).toEqual({ 'Cost only': 10, 'Cost or payments only': 1, None: 39, 'Payments only': 5 });
    expect(count(mine)).toEqual(count(out.map(noAmount)));
    expect([all.filter((f) => f.money.left < 0n).length, up.filter((r) => r.left < 0).length]).toEqual([17, 17]);
  });
});

describe('the download', () => {
  it('has a row for each filer and a described column for each field', () => {
    const file = parseCsv(accountingCsv());
    expect(ACCOUNTING_CSV).toBe('/data/ohio-340b-accounting-2025.csv');
    expect(file).toHaveLength(239);
    expect(Object.keys(file[0]!)).toEqual(CSV_COLUMNS.map((c) => c.key));
    expect(file.reduce((a, r) => a + Number(r['payments_less_drug_cost']), 0)).toBeCloseTo(7029851171.26, 0);
    expect(file.filter((r) => r['payments_less_drug_cost'] === '')).toHaveLength(55);
  });
});
