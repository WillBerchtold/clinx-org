import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import { COVID, GRANT_FILES, bigDollars, change, changeFrom, comparedYears, grantCenters, grantFile, grantStates, grantYears, headline, perPatient, pricesBetween, readCell, samePair, titlesOf } from '../src/lib/hc-grants';
import { nationalPatients } from '../src/lib/hc-national';

// The second count. It shares no code with the loader: it reads every health center's file itself, finds the
// cells by HRSA's line numbers without regard to case, and adds them up year by year.
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'health-centers', 'records', 'centers');
type Row = { key: string; year: number; g: number; k: number; q: number; arp: number; all: number; other: number; five: number; patients: number };
const again: Row[] = [];
for (const name of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const doc = JSON.parse(readFileSync(join(dir, name), 'utf8')) as { key: string; years: Record<string, { values: Record<string, string> }> };
  for (const [year, report] of Object.entries(doc.years)) {
    const cells = new Map(Object.entries(report.values).map(([id, v]) => [id.toUpperCase(), v]));
    const n = (id: string): number => (cells.get(id) === '-' ? 0 : Number(cells.get(id)));
    again.push({ key: doc.key, year: Number(year), g: n('T9E_L1G_CA'), k: n('T9E_L1K_CA'), q: n('T9E_L1Q_CA'), arp: n('T9E_L1O_CA'), all: n('T9E_L1_CA'), other: ['T9E_L2_CA', 'T9E_L3_CA', 'T9E_L3A_CA', 'T9E_L3B_CA'].reduce((t, id) => t + (cells.has(id) ? n(id) : 0), 0), five: n('T9E_L5_CA'), patients: n('T3B_L8_CD') });
  }
}
const sum = (rows: readonly Row[], of: (r: Row) => number): number => rows.reduce((t, r) => t + of(r), 0);
const years = [...new Set(again.map((r) => r.year))].sort((a, b) => a - b);

describe('the yearly totals', () => {
  it('match a second count of every report, line by line', () => {
    expect(grantYears().map((t) => t.year)).toEqual(years);
    for (const t of grantYears()) {
      const rows = again.filter((r) => r.year === t.year);
      expect([t.centers, t.base, t.capital, t.covid, t.arp, t.all, t.patients], String(t.year)).toEqual([rows.length, sum(rows, (r) => r.g), sum(rows, (r) => r.k), sum(rows, (r) => r.q), sum(rows, (r) => r.arp), sum(rows, (r) => r.all), sum(rows, (r) => r.patients)]);
      expect(t.base + t.capital + t.covid).toBe(t.all);
    }
  });
  it('hold other federal grants, line 5, which a second count gets from the lines under it', () => {
    for (const r of again) expect(r.other, `${r.key} ${r.year}`).toBe(r.five);
    for (const t of grantYears()) expect(t.other, String(t.year)).toBe(sum(again.filter((r) => r.year === t.year), (r) => r.other));
  });
  it('count the same health centers and patients as the national page of the section', () => {
    expect(grantYears().map((t) => [t.year, t.centers, t.patients])).toEqual(nationalPatients().map((t) => [t.year, t.centers, t.patients]));
  });
});

describe('the two years compared', () => {
  const { from, to } = comparedYears();
  const before = new Map(again.filter((r) => r.year === from).map((r) => [r.key, r]));
  const both = again.filter((r) => r.year === to && before.has(r.key));

  it('are the year with the most COVID-19 money and the latest year', () => {
    expect(to).toBe(years[years.length - 1]);
    const covid = years.map((y) => sum(again.filter((r) => r.year === y), (r) => r.q));
    expect(from).toBe(years[covid.indexOf(Math.max(...covid))]);
  });
  it('hold only the health centers that reported in both, and match the second count', () => {
    const { pair, fewer, fewerMorePatients, baseSmaller, baseEachSmaller } = headline();
    const old = both.map((r) => before.get(r.key)!);
    expect(pair.centers.length).toBe(both.length);
    for (const [t, rows] of [[pair.from, old], [pair.to, both]] as const) {
      expect([t.base, t.capital, t.covid, t.arp, t.all, t.other, t.patients]).toEqual([sum(rows, (r) => r.g), sum(rows, (r) => r.k), sum(rows, (r) => r.q), sum(rows, (r) => r.arp), sum(rows, (r) => r.all), sum(rows, (r) => r.other), sum(rows, (r) => r.patients)]);
    }
    const less = both.filter((r) => r.all < before.get(r.key)!.all);
    expect(fewer).toBe(less.length);
    expect(fewerMorePatients).toBe(less.filter((r) => r.patients > before.get(r.key)!.patients).length);
    expect(baseSmaller).toBe(both.filter((r) => r.g < before.get(r.key)!.g).length);
    expect(baseEachSmaller).toBe(both.filter((r) => r.g / r.patients < before.get(r.key)!.g / before.get(r.key)!.patients).length);
  });
  it('are beside the totals of every report, from the second count too', () => {
    const { every } = headline();
    for (const t of [every.from, every.to]) {
      const rows = again.filter((r) => r.year === t.year);
      expect([t.centers, t.base, t.all, t.patients]).toEqual([rows.length, sum(rows, (r) => r.g), sum(rows, (r) => r.all), sum(rows, (r) => r.patients)]);
    }
  });
  it('add up over the states and territories to the same totals', () => {
    const { pair } = headline();
    for (const side of ['from', 'to'] as const) for (const k of ['centers', 'base', 'capital', 'covid', 'all', 'patients'] as const) expect(grantStates().reduce((t, s) => t + s.pair[side][k], 0), `${side} ${k}`).toBe(pair[side][k]);
  });
});

describe('prices', () => {
  it('rose by the yearly steps multiplied together, each from an HHS notice', () => {
    const { from, to } = comparedYears();
    const { steps, percent } = headline().prices;
    expect(steps.map((s) => s.to)).toEqual(years.filter((y) => y > from && y <= to));
    for (const s of steps) expect(s.url).toMatch(/^https:\/\/www\.govinfo\.gov\/content\/pkg\/FR-/);
    let level = 1;
    for (const s of steps) level += (level * Number(s.percent)) / 100;
    expect(percent).toBeCloseTo((level - 1) * 100, 8);
  });
  it('stop the build when a year has no step', () => {
    const step = (a: number) => ({ from: a, to: a + 1, percent: '10', url: 'x' });
    expect(pricesBetween(2001, 2003, [step(2001), step(2002)]).percent).toBeCloseTo(21, 8);
    expect(() => pricesBetween(2001, 2003, [step(2001)])).toThrow();
    expect(() => pricesBetween(2001, 2003, [step(2001), step(2001)])).toThrow();
  });
});

describe('every health center', () => {
  it('is listed once, by state and then by name, A to Z', () => {
    const centers = grantCenters();
    expect(new Set(centers.map((c) => c.key)).size).toBe(centers.length);
    expect(centers.length).toBe(new Set(again.map((r) => r.key)).size);
    const names = centers.map((c) => [c.row.stateName, c.row.name] as const);
    for (let i = 1; i < names.length; i += 1) {
      const [a, b] = [names[i - 1]!, names[i]!];
      expect(a[0].localeCompare(b[0], 'en') || a[1].localeCompare(b[1], 'en')).toBeLessThanOrEqual(0);
    }
  });
  it('has parts that add up to line 1, the short amounts included', () => {
    for (const r of again) expect(r.g + r.k + r.q, `${r.key} ${r.year}`).toBe(r.all);
    const raw = grantCenters().flatMap((c) => c.years).filter((y) => y.short.length > 0);
    expect(raw.length).toBeGreaterThan(0);
  });
  it('has more than 15 patients in every report, so no small count is shown', () => {
    expect(Math.min(...again.map((r) => r.patients))).toBeGreaterThan(15);
  });
  it('keeps the years it reported and no other', () => {
    expect(grantCenters().reduce((n, c) => n + c.years.length, 0)).toBe(again.length);
  });
});

describe('a cell', () => {
  it('is a whole number, a dash that counts as nothing, or a round number in the short form', () => {
    expect(readCell('5207488', 'x')).toEqual({ n: 5207488, noEntry: false, short: false });
    expect(readCell('0', 'x')).toEqual({ n: 0, noEntry: false, short: false });
    expect(readCell('-', 'x')).toEqual({ n: 0, noEntry: true, short: false });
    expect(readCell('1e+05', 'x')).toEqual({ n: 100000, noEntry: false, short: true });
  });
  it('stops the build when it is withheld, missing or odd', () => {
    for (const v of ['--', '---', '', ' 1', '1e-05', '1.234567e+02', '-5', '1.5', null, undefined]) expect(() => readCell(v, 'x')).toThrow();
  });
});

describe('the lines compared', () => {
  it('keep one title in every year for the base grant and for patients', () => {
    expect(titlesOf('base')).toHaveLength(1);
    expect(titlesOf('patients')).toHaveLength(1);
  });
  it('are the ones the page says changed: line 1 by one word, the COVID-19 total by the lines it adds', () => {
    expect(titlesOf('all').map((t) => t.title.replace('HRSA’s ', ''))).toEqual(Array(2).fill('Total BPHC Grants (Sum of Lines 1g + 1k + 1q)'));
    expect(titlesOf('covid').map((t) => t.title.replace(/ \(Sum of Lines .*\)$/, ''))).toEqual(Array(3).fill('Total COVID-19 Supplemental'));
  });
});

describe('the figures as written', () => {
  it('round half up', () => {
    expect(perPatient(100, 3)).toBe('$33.33');
    expect(perPatient(1, 200)).toBe('$0.01');
    expect(perPatient(123456, 100)).toBe('$1,234.56');
    expect(bigDollars(5_685_006_446)).toBe('$5.69 billion');
    expect(bigDollars(160_892_609)).toBe('$160.9 million');
    expect(bigDollars(45_000)).toBe('$45,000');
    expect(change(1000, 690)).toBe('−31.0%');
    expect(change(1000, 1087)).toBe('+8.7%');
    expect(change(1000, 1000)).toBe('0.0%');
    expect(change(0, 5)).toBe('No amount to compare');
    expect(changeFrom(1000, 690)).toBe('down 31.0% from');
    expect(changeFrom(1000, 1087)).toBe('up 8.7% from');
    expect(() => changeFrom(0, 5)).toThrow();
    expect(COVID.replace('\u2011', '-')).toBe('COVID-19');
    expect(samePair([], 2022, 2025).centers).toEqual([]);
  });
});

describe('the downloads', () => {
  it('hold one row for each report, year and state, and the same totals', () => {
    const rows = parseCsv(grantFile('centers.csv'));
    expect(rows.length).toBe(again.length);
    const total = grantYears().at(-1)!;
    const latest = rows.filter((r) => r['year'] === String(total.year));
    expect(latest.reduce((n, r) => n + Number(r['all_health_center_grants_1'] === '-' ? 0 : r['all_health_center_grants_1']), 0)).toBe(total.all);
    expect(parseCsv(grantFile('years.csv')).length).toBe(years.length + 2);
    expect(parseCsv(grantFile('states.csv')).length).toBe(grantStates().length * 2);
    expect(GRANT_FILES.map((f) => f.name)).toEqual(['centers.csv', 'years.csv', 'states.csv']);
  });
});
