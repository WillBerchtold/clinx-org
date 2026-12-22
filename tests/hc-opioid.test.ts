import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import { OPIOID_FILES, WHOSE, everyYear, latest, opioidFile, opioidHeadline, opioidStates, opioidYears, places, questions, ruralWithinSize, statesByPatients, step, steps } from '../src/lib/hc-opioid';
import page from '../src/pages/health-centers/opioid-use-disorder/index.astro?raw';

// These tests read every report of every health center; a hosted runner needs more than the default five seconds.
vi.setConfig({ testTimeout: 60_000 });

// The second count. It shares no code with src/lib/hc-opioid.ts or src/lib/hc-care.ts: it reads every health center's
// file itself and finds the cells by HRSA's line numbers, written out again here.
const data = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'health-centers', 'records');
const centers = parseCsv(readFileSync(join(data, 'health-centers.csv'), 'utf8'));
const lines = parseCsv(readFileSync(join(data, 'lines.csv'), 'utf8'));
const listed = new Map(centers.map((c) => [`${c['health_center']}/${c['year']}`, c]));
const stateOf = new Map([...centers].sort((a, b) => Number(a['year']) - Number(b['year'])).map((c) => [c['health_center']!, c['state']!]));
type Cell = string | null | undefined;
interface Row { key: string; year: number; n: Cell; providers: Cell; all: number; children: Cell; drugs: Cell; again: Cell; setting: string }
const rows: Row[] = readdirSync(join(data, 'centers')).filter((f) => f.endsWith('.json')).flatMap((name) => {
  const doc = JSON.parse(readFileSync(join(data, 'centers', name), 'utf8')) as { key: string; years: Record<string, { values: Record<string, string | null> }> };
  return Object.entries(doc.years).map(([year, r]) => {
    const at = new Map(Object.entries(r.values).map(([id, v]) => [id.toUpperCase(), v]));
    return { key: doc.key, year: Number(year), n: at.get('TODE_L1B_CA'), providers: at.get('TODE_L1A_CA'), all: Number(at.get('T3B_L8_CD')), children: at.get('T4_L12_CA'), drugs: at.get('T6A_L19_CB'), again: at.get('T6A_L26C3_CB'), setting: Object.values(listed.get(`${doc.key}/${year}`)!).find((v) => v === 'Urban' || v === 'Rural')! };
  });
});
const years = [2021, 2022, 2023, 2024, 2025];
const at = (year: number, keep: (r: Row) => boolean = () => true): Row[] => rows.filter((r) => r.year === year && keep(r));
const zero = (r: { n: Cell }): boolean => r.n === '0';
const isNumber = (c: Cell): c is string => typeof c === 'string' && /^\d+$/.test(c);
const total = (list: number[]): number => list.reduce((t, n) => t + n, 0);
const by = new Map<string, Map<number, Row>>();
for (const r of rows) by.set(r.key, (by.get(r.key) ?? new Map<number, Row>()).set(r.year, r));

describe('the counts, a second time from every health center’s file', () => {
  it('match year by year, and no cell is blank', () => {
    expect([...new Set(rows.map((r) => r.year))].sort()).toEqual(years);
    expect(rows.filter((r) => r.n === '-' || r.n === undefined || r.providers === '-')).toHaveLength(0);
    expect(opioidYears()).toEqual(years.map((year) => {
      const all = at(year);
      return { year, reports: all.length, none: all.filter(zero).length, some: all.filter((r) => !zero(r)).length, patients: total(all.map((r) => (isNumber(r.n) ? Number(r.n) : 0))), providers: total(all.map((r) => Number(r.providers))), noProviders: all.filter((r) => r.providers === '0').length };
    }));
  });

  it('match for the answers that moved, at the health centers that filed in both years', () => {
    for (const s of [...steps(), step(2021, 2025)]) {
      const pairs = [...by.values()].flatMap((m) => (m.has(s.from) && m.has(s.to) ? [[m.get(s.from)!, m.get(s.to)!] as const] : []));
      expect([s.both, s.toSome, s.toNone, s.noneTwice, s.someTwice]).toEqual([pairs.length, pairs.filter(([a, b]) => zero(a) && !zero(b)).length, pairs.filter(([a, b]) => !zero(a) && zero(b)).length, pairs.filter(([a, b]) => zero(a) && zero(b)).length, pairs.filter(([a, b]) => !zero(a) && !zero(b)).length]);
      const printed = pairs.flatMap(([a, b]) => (isNumber(a.n) && isNumber(b.n) ? [[Number(a.n), Number(b.n)] as const] : []));
      expect([s.printed, s.a, s.b]).toEqual([printed.length, total(printed.map((p) => p[0])), total(printed.map((p) => p[1]))]);
      const gone = [...printed].sort((x, y) => Math.abs(y[1] - y[0]) - Math.abs(x[1] - x[0]) || y[0] - x[0]).slice(0, 10);
      expect([s.rest.a, s.rest.b]).toEqual([s.a - total(gone.map((p) => p[0])), s.b - total(gone.map((p) => p[1]))]);
    }
  });

  it('match for the same answer in all five years', () => {
    const five = [...by.values()].filter((m) => m.size === 5).map((m) => years.map((y) => zero(m.get(y)!)).join());
    const none = five.filter((f) => !f.includes('false')).length;
    const some = five.filter((f) => !f.includes('true')).length;
    expect(everyYear()).toEqual({ filed: five.length, none, some, mixed: five.length - none - some, onlyLatest: five.filter((f) => f === 'true,true,true,true,false').length });
  });

  it('match for the latest year: what stands beside a 0, and the second place the count is asked for', () => {
    const last = at(2025);
    const none = last.filter(zero);
    const now = latest();
    expect([now.reports, now.none, now.some]).toEqual([last.length, none.length, last.length - none.length]);
    expect(now.drugs).toBe(none.filter((r) => isNumber(r.drugs) && Number(r.drugs) >= 16).length);
    expect(now.children).toBe(none.filter((r) => isNumber(r.children) && Number(r.children) > r.all / 2).length);
    expect(now.withProviders).toBe(none.filter((r) => Number(r.providers) > 0).length);
    expect(now.again).toEqual({ same: last.filter((r) => isNumber(r.n) && r.again === r.n).length, withheld: last.filter((r) => r.again !== '-' && !isNumber(r.n) && !isNumber(r.again)).length, blank: none.filter((r) => r.again === '-').length });
    expect(now.again.same + now.again.withheld + now.again.blank).toBe(last.length);
    const counts = last.flatMap((r) => (isNumber(r.n) && r.n !== '0' ? [Number(r.n)] : [])).sort((a, b) => b - a);
    expect(now.printed).toBe(counts.length);
    expect(total(counts.slice(0, now.half)) * 2).toBeGreaterThanOrEqual(now.patients);
    expect(total(counts.slice(0, now.half - 1)) * 2).toBeLessThan(now.patients);
  });

  it('match by setting and size, and each way of grouping holds every health center once', () => {
    const groups: [string, (r: Row) => boolean][] = [
      ['All health centers', () => true], ['Rural', (r) => r.setting === 'Rural'], ['Urban', (r) => r.setting === 'Urban'],
      ['Fewer than 10,000', (r) => r.all < 10_000], ['10,000 to 19,999', (r) => r.all >= 10_000 && r.all <= 19_999], ['20,000 to 39,999', (r) => r.all >= 20_000 && r.all <= 39_999], ['40,000 or more', (r) => r.all >= 40_000],
    ];
    expect(places().map((p) => [p.name, p.reports, p.none, p.all, p.allAtNone])).toEqual(groups.map(([name, keep]) => {
      const list = at(2025, keep);
      return [name, list.length, list.filter(zero).length, total(list.map((r) => r.all)), total(list.filter(zero).map((r) => r.all))];
    }));
    for (const kind of ['Setting', 'Patients of all kinds'] as const) expect(total(places().filter((p) => p.kind === kind).map((p) => p.reports))).toBe(at(2025).length);
    const rate = (list: Row[]): number => list.filter(zero).length / list.length;
    const higher = groups.slice(3).filter(([, keep]) => rate(at(2025, (r) => keep(r) && r.setting === 'Rural')) > rate(at(2025, (r) => keep(r) && r.setting === 'Urban'))).length;
    expect(ruralWithinSize()).toEqual({ groups: 4, higher, smallRural: at(2025, (r) => r.all < 10_000 && r.setting === 'Rural').length, smallUrban: at(2025, (r) => r.all < 10_000 && r.setting === 'Urban').length });
  });

  it('match by state, and a state is shown by its size and never by its answers', () => {
    const states = [...new Set(stateOf.values())].sort();
    expect(opioidStates().map((s) => s.code).sort()).toEqual(states);
    for (const s of opioidStates()) {
      const list = at(2025, (r) => stateOf.get(r.key) === s.code);
      expect([s.code, s.reports, s.none]).toEqual([s.code, list.length, list.filter(zero).length]);
      const both = [...by.entries()].filter(([k, m]) => stateOf.get(k) === s.code && m.has(2021) && m.has(2025)).map(([, m]) => [m.get(2021)!.all, m.get(2025)!.all] as const);
      const [a, b] = [total(both.map((p) => p[0])), total(both.map((p) => p[1]))];
      expect([s.code, s.shown]).toEqual([s.code, both.length >= 10 && a >= 10_000 && b >= 10_000 && both.every((p) => p[0] * 2 <= a && p[1] * 2 <= b)]);
    }
    expect(total(opioidStates().map((s) => s.reports))).toBe(at(2025).length);
    expect(total(opioidStates().map((s) => s.every.none))).toBe(everyYear().none);
    expect(statesByPatients()).toBe(2);
  });
});

describe('the words of the question', () => {
  it('are HRSA’s own, less the digit of a footnote', () => {
    for (const year of years) {
      const title = (id: string): string => lines.find((l) => l['year'] === String(year) && l['uiid'] === id)!['line_title']!;
      expect(questions(year).providers).toBe(title('Tode_L1a_Ca').replace('midwives,1 ', 'midwives, ').replace('midwives,2 ', 'midwives, '));
      expect(questions(year).patients).toBe(title('Tode_L1b_Ca'));
    }
  });
  it('changed every year for providers, and changed which patients count in 2023, 2024 and 2025', () => {
    const { providers, patients } = Object.fromEntries((['providers', 'patients'] as const).map((k) => [k, years.map((y) => questions(y)[k])])) as Record<'providers' | 'patients', string[]>;
    expect(new Set(providers).size).toBe(5);
    expect(patients[0]).toBe(patients[1]);
    expect(patients[2]).toBe(patients[3]);
    expect(patients.map((p) => /with a DATA waiver/.test(p))).toEqual([true, true, false, false, false]);
    expect(patients.map((p) => /accounted for in Question 1a/.test(p))).toEqual([false, false, true, true, true]);
    // Whose patients counted, as both pages say it: one line for each year, the same only where the patients are the same.
    expect(WHOSE[2021]).toBe(WHOSE[2022]);
    expect(new Set(years.map((y) => WHOSE[y])).size).toBe(4);
  });
  it('sets no two years side by side in the head or the findings', () => {
    const top = page.slice(page.indexOf('const findings'), page.indexOf('// What was new each year'));
    expect(top).not.toMatch(/first\.|same\./);
  });
  it('says at the state table, and in each row of its file, what a 0 means', () => {
    expect(page).toContain('It is not a finding that care is missing.');
    for (const r of parseCsv(opioidFile('states.csv'))) expect(r['what_a_reported_0_means']!.includes('not a finding that care is missing'), r['name']).toBe(r['shown'] === 'yes');
  });
});

describe('the page and its files', () => {
  it('hold their sentences', () => {
    expect(() => opioidHeadline()).not.toThrow();
  });
  it('name no health center, and give a hidden state no figure', () => {
    const names = new Set(centers.map((c) => c['name_as_published']!).filter((n) => n.length > 8));
    for (const f of OPIOID_FILES) {
      const text = opioidFile(f.name);
      for (const n of names) expect(text.includes(n), `${f.name}: ${n}`).toBe(false);
    }
    const states = parseCsv(opioidFile('states.csv'));
    expect(states).toHaveLength(opioidStates().length);
    for (const r of states.filter((s) => s['shown'] === 'no')) expect(Object.values(r).filter((v) => v !== '')).toHaveLength(4);
  });
  it('do not say how many counts are withheld in a state, or guess at one', () => {
    for (const f of OPIOID_FILES) expect(opioidFile(f.name).split('\n')[0]).not.toMatch(/withheld|1_to_15/);
  });
  it('speak of people first', () => {
    const words = page.replace(/---[\s\S]*?---/, '');
    expect(words).not.toMatch(/\b(addicts?|abusers?|abuse|clean|junkies|users?)\b/i);
  });
});
