import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import { INSURANCE_FILES, KINDS, ROWS, gotWords, insuranceFile, insuranceHeadline, insuranceStates, joinedOrLeft, nationalLines, readCount, sameChange, sameLines, stateShare, statesWithMorePrivate, titles, total, type Age, type KindId } from '../src/lib/hc-insurance';
import { ageDay } from '../src/lib/hc-patients';
import { placeRows } from '../src/lib/hc-work-rule';

// The second count. It shares no code with the loader: it reads every health center's file itself, finds the
// cells by HRSA's line numbers without regard to case, and adds them up.
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'health-centers', 'records', 'centers');
type Row = { key: string; year: number; patients: number; cells: Record<string, string> };
const again: Row[] = [];
for (const name of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const doc = JSON.parse(readFileSync(join(dir, name), 'utf8')) as { key: string; years: Record<string, { values: Record<string, string> }> };
  for (const [year, report] of Object.entries(doc.years)) {
    const all = new Map(Object.entries(report.values).map(([id, v]) => [id.toUpperCase(), v]));
    const cells: Record<string, string> = {};
    for (const line of [7, 8, 9, 10, 11]) for (const c of ['A', 'B']) cells[`${line}${c}`] = all.get(`T4_L${line}_C${c}`)!;
    again.push({ key: doc.key, year: Number(year), patients: Number(all.get('T3B_L8_CD')), cells });
  }
}
const years = [...new Set(again.map((r) => r.year))].sort((a, b) => a - b);
const [first, last] = [years[0]!, years[years.length - 1]!];
const printed = (v: string): boolean => /^\d+$/.test(v);
const add = (values: readonly string[]): number => values.filter(printed).reduce((t, v) => t + Number(v), 0);
const LINE: Record<KindId, number> = { none: 7, medicaid: 8, medicare: 9, public: 10, private: 11 };
const cell = (age: Age, kind: KindId): string => `${LINE[kind]}${age === 'adults' ? 'B' : 'A'}`;
/** What the page may print for a total: nothing with exactly one count withheld, or with withheld counts that could be over 5% of it. */
const allowed = (values: readonly string[]): number | 'hidden' | 'blank' => {
  const small = values.filter((v) => v === '--').length;
  if (small === 0 && !values.some(printed)) return 'blank';
  return small === 1 || small * 15 > add(values) * 0.05 ? 'hidden' : add(values);
};
const table = (name: string): Record<string, string>[] => parseCsv(insuranceFile(name));

describe('the country, year by year', () => {
  it('has the shares and the rounded counts of a second count of every report', () => {
    for (const line of nationalLines()) {
      expect(line.years.map((y) => y.year)).toEqual(years);
      for (const y of line.years) {
        const rows = again.filter((r) => r.year === y.year);
        const n = add(rows.flatMap((r) => [r.cells[cell('adults', line.kind)]!, r.cells[cell('children', line.kind)]!]));
        expect(y.share, `${line.kind} ${y.year}`).toBe(`${((n / rows.reduce((t, r) => t + r.patients, 0)) * 100).toFixed(1)}%`);
        expect(Math.abs(Number(y.millions) - n / 1_000_000), `${line.kind} ${y.year}`).toBeLessThanOrEqual(0.005);
      }
    }
  });
  it('has the adults and the children of a second count, and leaves a total out where it must', () => {
    const everyone = insuranceStates().flatMap((s) => s.centers);
    for (const year of years)
      for (const { age, kind } of ROWS) expect(total(everyone, year, kind, age), `${age} ${kind} ${year}`).toBe(allowed(again.filter((r) => r.year === year).map((r) => r.cells[cell(age, kind)]!)));
  });
  it('gives children on Medicare no row', () => {
    expect(ROWS.some((r) => r.age === 'children' && r.kind === 'medicare')).toBe(false);
    for (const r of table('national.csv').filter((x) => x['insurance'] === 'Medicare')) expect(r['children']).toBe('not shown');
  });
});

describe('the finding', () => {
  const h = insuranceHeadline();
  it('is about one to one in the first year and four to three in the latest, in every report and at the same health centers', () => {
    const of = (year: number, line: number): number => add(again.filter((r) => r.year === year).flatMap((r) => [r.cells[`${line}A`]!, r.cells[`${line}B`]!]));
    expect(h.every).toEqual({ private: { a: of(first, 11), b: of(last, 11) }, none: { a: of(first, 7), b: of(last, 7) } });
    expect(of(first, 11) / of(first, 7)).toBeCloseTo(1, 2);
    expect(Math.abs(of(last, 11) / of(last, 7) - 4 / 3)).toBeLessThan(0.03);
  });
  it('counts the health centers where private insurance was the larger, both ages printed in both years', () => {
    const old = new Map(again.filter((r) => r.year === first).map((r) => [r.key, r.cells]));
    const ids = ['11A', '11B', '7A', '7B'];
    const both = again.filter((r) => r.year === last && old.has(r.key)).map((r) => [old.get(r.key)!, r.cells] as const).filter(([a, b]) => ids.every((id) => printed(a[id]!) && printed(b[id]!)));
    const pair = (c: Record<string, string>): [number, number] => [Number(c['11A']) + Number(c['11B']), Number(c['7A']) + Number(c['7B'])];
    const [a, b] = [both.map((x) => pair(x[0])), both.map((x) => pair(x[1]))];
    const more = (list: [number, number][]): number => list.filter(([p, n]) => p > n).length;
    expect([h.same.centers, h.same.more.a, h.same.more.b]).toEqual([both.length, more(a), more(b)]);
    expect(h.same.private).toEqual({ a: a.reduce((t, x) => t + x[0], 0), b: b.reduce((t, x) => t + x[0], 0) });
    expect(h.same.none).toEqual({ a: a.reduce((t, x) => t + x[1], 0), b: b.reduce((t, x) => t + x[1], 0) });
    // The objection beside it: it does not hold everywhere.
    expect(h.same.more.b).toBeLessThan(h.same.centers * 0.75);
  });
  it('names a bound that the withheld counts cannot pass', () => {
    for (const year of [first, last]) for (const line of [7, 11]) expect(again.filter((r) => r.year === year).flatMap((r) => [r.cells[`${line}A`]!, r.cells[`${line}B`]!]).filter((v) => v === '--').length * 15).toBeLessThanOrEqual(h.atMost);
  });
});

describe('the same health centers', () => {
  it('hold a printed count in every year from the second, and match the second count', () => {
    const since = years.slice(1);
    const by = new Map<string, Map<number, Row>>();
    for (const r of again) (by.get(r.key) ?? by.set(r.key, new Map()).get(r.key)!).set(r.year, r);
    const every = [...by.values()].filter((m) => since.every((y) => m.has(y)));
    expect(sameLines().length).toBe(7);
    for (const l of sameLines()) {
      const rows = every.filter((m) => since.every((y) => printed(m.get(y)!.cells[cell(l.age, l.kind)]!)));
      expect([l.centers, l.of], `${l.age} ${l.kind}`).toEqual([rows.length, every.length]);
      expect(l.years, `${l.age} ${l.kind}`).toEqual(since.map((year) => ({ year, n: rows.reduce((t, m) => t + Number(m.get(year)!.cells[cell(l.age, l.kind)]), 0) })));
      const [a, b] = [l.years[0]!.n, l.years[l.years.length - 1]!.n];
      expect(Number(sameChange(l).replace(/[%+]/g, '').replace('−', '-'))).toBeCloseTo((b / a - 1) * 100, 1);
    }
  });
  it('start in the year ages can be compared from', () => {
    expect(ageDay().to).toBe(years[1]);
    expect(sameLines().every((l) => l.years[0]!.year === ageDay().to)).toBe(true);
  });
  it('are not all of them: some joined or left', () => {
    const [a, b] = [first, last].map((y) => new Set(again.filter((r) => r.year === y).map((r) => r.key))) as [Set<string>, Set<string>];
    expect(joinedOrLeft(first, last)).toEqual({ left: [...a].filter((k) => !b.has(k)).length, joined: [...b].filter((k) => !a.has(k)).length });
  });
});

describe('the states', () => {
  const byKey = new Map<string, Row[]>();
  for (const r of again) byKey.set(r.key, [...(byKey.get(r.key) ?? []), r]);
  it('hold every report once, each with a page of the work rule beside it', () => {
    expect(insuranceStates().flatMap((s) => s.centers).length).toBe(byKey.size);
    expect(new Set(placeRows().map((p) => p.code))).toEqual(new Set(insuranceStates().map((s) => s.code)));
  });
  it('have the shares and totals of a second count, and leave out what must be', () => {
    for (const s of insuranceStates())
      for (const year of years) {
        const rows = s.centers.flatMap((c) => byKey.get(c.key)!.filter((r) => r.year === year));
        const patients = rows.reduce((t, r) => t + r.patients, 0);
        for (const { age, kind } of ROWS) expect(total(s.centers, year, kind, age), `${s.code} ${year} ${age} ${kind}`).toBe(allowed(rows.map((r) => r.cells[cell(age, kind)]!)));
        for (const k of KINDS) {
          const values = rows.flatMap((r) => [r.cells[cell('adults', k.id)]!, r.cells[cell('children', k.id)]!]);
          const small = values.filter((v) => v === '--').length;
          const got = stateShare(s.centers, year, k.id);
          if (got.value === undefined) expect(['Not shown', 'No entry']).toContain(got.text);
          else {
            expect(patients * 0.005, `${s.code} ${year} ${k.id}`).toBeGreaterThan(15 * Math.max(1, small));
            expect(got.value).toBe(Math.round((add(values) / patients) * 100));
            // A share that rounds to 0 says so only when every count is a printed 0 or a blank.
            expect(got.text).toBe(got.value === 0 && (small > 0 || add(values) > 0) ? 'Under 1%' : `${got.value}%`);
          }
        }
      }
  });
  it('are counted by which of the two groups was larger', () => {
    for (const year of years) {
      const larger = insuranceStates().filter((s) => {
        const rows = s.centers.flatMap((c) => byKey.get(c.key)!.filter((r) => r.year === year));
        const n = (line: number): number => add(rows.flatMap((r) => [r.cells[`${line}A`]!, r.cells[`${line}B`]!]));
        return n(11) > n(7);
      }).length;
      expect(statesWithMorePrivate(year), String(year)).toBe(larger);
    }
  });
});

describe('what HRSA withholds', () => {
  it('is read as withheld, and never as a number or a blank', () => {
    expect([readCount('--', 'x'), readCount('-', 'x'), readCount('0', 'x'), readCount('16', 'x')]).toEqual(['withheld', 'blank', 0, 16]);
    for (const odd of ['7', '15', '', '1e+05', '3.5', '---', null, undefined]) expect(() => readCount(odd, 'x')).toThrow();
    expect([gotWords('withheld'), gotWords('blank'), gotWords(0)]).toEqual(['1 to 15', 'No entry', '0']);
  });
  it('stays marked in the file of health centers, cell by cell', () => {
    const byReport = new Map(again.map((r) => [`${r.key} ${r.year}`, r.cells]));
    const rows = table('centers.csv');
    expect(rows.length).toBe(again.length);
    const word: Record<KindId, string> = { none: 'no_insurance', medicaid: 'medicaid', medicare: 'medicare', public: 'other_public', private: 'private' };
    for (const r of rows) {
      const cells = byReport.get(`${r['health_center']} ${r['year']}`)!;
      for (const { age, kind } of ROWS) {
        const v = cells[cell(age, kind)]!;
        const want = v === '--' ? 'withheld (1 to 15)' : v;
        if (r[`${age}_${word[kind]}`] !== want) throw new Error(`${r['health_center']} ${r['year']} ${age} ${kind}`);
      }
    }
  });
  it('leaves no count from 1 to 15 in any file, but for whole percents, changes and numbers of health centers', () => {
    for (const f of INSURANCE_FILES)
      for (const r of table(f.name))
        for (const [column, v] of Object.entries(r)) if (/^(adults|children|patients)(_|$)/.test(column) && /^\d+$/.test(v)) expect(Number(v) === 0 || Number(v) > 15, `${f.name} ${column}`).toBe(true);
  });
});

describe('the lines', () => {
  it('keep one title each, in all years', () => {
    expect(titles().map((t) => t.line)).toEqual([7, 8, 9, 10, 11]);
    expect(titles().every((t) => t.title.length > 0)).toBe(true);
  });
});
