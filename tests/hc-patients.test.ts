import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import {
  CHARTS,
  LEFT_OUT,
  LINES,
  PATIENT_FILES,
  STATE_RULE,
  ageDay,
  agriculturalBefore,
  compare,
  insured,
  latestPair,
  latestPairs,
  lineOf,
  mustCompare,
  onlyOneYear,
  pairChange,
  patientFile,
  patientStates,
  patientYears,
  patientsDay,
  patientsHeadline,
  restChange,
  series,
  statesOn,
  titleOf,
  withoutMost,
  yearly,
  type Pair,
} from '../src/lib/hc-patients';
import { change } from '../src/lib/hc-grants';
import { nationalPatients } from '../src/lib/hc-national';

// These tests read every report of every health center; a hosted runner needs more than the default five seconds.
vi.setConfig({ testTimeout: 60_000 });

// The second count. It shares no code with src/lib/hc-patients.ts: it reads every health center's file itself, finds
// the cells by HRSA's line numbers written out again here, and takes each state from HRSA's list of health centers.
const data = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'health-centers', 'records');
const FORM: Record<string, string[]> = {
  all: ['T3B_L8_CD'],
  children: ['T4_L12_CA'],
  older: ['T3A_L34_CA', 'T3A_L34_CB', 'T3A_L35_CA', 'T3A_L35_CB', 'T3A_L36_CA', 'T3A_L36_CB', 'T3A_L37_CA', 'T3A_L37_CB', 'T3A_L38_CA', 'T3A_L38_CB'],
  'uninsured-children': ['T4_L7_CA'], 'uninsured-adults': ['T4_L7_CB'],
  'medicaid-children': ['T4_L8_CA'], 'medicaid-adults': ['T4_L8_CB'],
  'medicare-adults': ['T4_L9_CB'], 'both-adults': ['T4_L9A_CB'],
  'public-children': ['T4_L10_CA'], 'public-adults': ['T4_L10_CB'],
  'private-children': ['T4_L11_CA'], 'private-adults': ['T4_L11_CB'],
  'income-100': ['T4_L1_CA'], 'income-150': ['T4_L2_CA'], 'income-200': ['T4_L3_CA'], 'income-over': ['T4_L4_CA'], 'income-unknown': ['T4_L5_CA'],
  asian: ['T3B_L1_CD'], pacific: ['T3B_L2_CD'], black: ['T3B_L3_CD'], native: ['T3B_L4_CD'], white: ['T3B_L5_CD'], multiracial: ['T3B_L6_CD'], 'race-unknown': ['T3B_L7_CD'],
  hispanic: ['T3B_L8_CA'], 'not-hispanic': ['T3B_L8_CB'], 'ethnicity-unknown': ['T3B_L8_CC'],
  agricultural: ['T4_L16_CA'], homeless: ['T4_L23_CA'], schools: ['T4_L24_CA'], veterans: ['T4_L25_CA'],
};
type Cell = string | null | undefined;
const book = new Map<string, Map<number, Map<string, Cell>>>();
for (const name of readdirSync(join(data, 'centers')).filter((f) => f.endsWith('.json'))) {
  const doc = JSON.parse(readFileSync(join(data, 'centers', name), 'utf8')) as { key: string; years: Record<string, { values: Record<string, string | null> }> };
  book.set(doc.key, new Map(Object.entries(doc.years).map(([y, r]) => [Number(y), new Map(Object.entries(r.values).map(([id, v]) => [id.toUpperCase(), v]))])));
}
const centers = parseCsv(readFileSync(join(data, 'health-centers.csv'), 'utf8'));
// A row for each health center and year, the years in order: the last one read gives the state it is listed in now.
const stateOf = new Map([...centers].sort((a, b) => Number(a['year']) - Number(b['year'])).map((c) => [c['health_center']!, c['state']!]));
const years = [...new Set([...book.values()].flatMap((m) => [...m.keys()]))].sort((a, b) => a - b);
const [before, last] = [years[years.length - 2]!, years[years.length - 1]!];
const cells = (key: string, year: number, id: string): Cell[] | undefined => {
  const report = book.get(key)?.get(year);
  return report && FORM[id]!.map((c) => report.get(c));
};
const isCount = (c: Cell): c is string => typeof c === 'string' && /^[0-9]+$/.test(c);
const isHidden = (c: Cell): boolean => c === null || c === '--' || c === '---';
const sum = (list: Cell[]): number => list.reduce((t, c) => t + Number(c), 0);
/** [first year, second year] at each health center whose cells hold a printed number in both. */
const twice = (id: string, a: number, b: number, keys: string[] = [...book.keys()]): [number, number][] =>
  keys.flatMap((k) => {
    const [x, y] = [cells(k, a, id), cells(k, b, id)];
    return x && y && x.every(isCount) && y.every(isCount) ? [[sum(x), sum(y)] as [number, number]] : [];
  });
const hidden = (id: string, year: number, keys: string[] = [...book.keys()]): number => keys.filter((k) => cells(k, year, id)?.some(isHidden)).length;
const totals = (rows: [number, number][]): [number, number] => [rows.reduce((t, r) => t + r[0], 0), rows.reduce((t, r) => t + r[1], 0)];
const move = (r: [number, number]): number => Math.abs(r[1] - r[0]);
/** The rows left when the n with the largest moves are taken out; of two that moved alike, the one with more patients in the first year goes first. */
const less = (rows: [number, number][], n: number): [number, number][] => {
  const left = [...rows];
  for (let i = 0; i < n; i += 1) {
    let at = 0;
    left.forEach((r, k) => {
      if (move(r) > move(left[at]!) || (move(r) === move(left[at]!) && r[0] > left[at]![0])) at = k;
    });
    left.splice(at, 1);
  }
  return left;
};
const inWords = (a: number, b: number): string => {
  const v = ((b - a) / a) * 100;
  const text = Math.abs(v).toFixed(1);
  return text === '0.0' ? '0.0%' : `${v > 0 ? '+' : '−'}${text}%`;
};
/** The percentages of the page, beside a plain division. Within 0.05 of each other: rounding aside, the same figure. */
const near = (text: string, a: number, b: number): void => expect(Math.abs(Number(text.replace('−', '-').replace(/[+%]/g, '')) - ((b - a) / a) * 100)).toBeLessThan(0.0501);

describe('the latest two years', () => {
  it('match a second count of every report, line by line', () => {
    expect(latestPair()).toEqual({ from: before, to: last });
    expect(LINES.map((l) => l.id).sort()).toEqual(Object.keys(FORM).sort());
    expect(latestPairs()).toHaveLength(LINES.length);
    for (const p of latestPairs()) {
      const id = p.line.id;
      const rows = twice(id, before, last);
      const filed = [...book.values()].filter((m) => m.has(before) && m.has(last)).length;
      expect([id, p.centers, p.left.all, p.a, p.b]).toEqual([id, rows.length, filed - rows.length, ...totals(rows)]);
      expect([id, p.up, p.down]).toEqual([id, rows.filter((r) => r[1] > r[0]).length, rows.filter((r) => r[1] < r[0]).length]);
      // The same number twice, with 0 twice counted apart.
      expect([id, p.zero, p.level]).toEqual([id, rows.filter((r) => r[0] + r[1] === 0).length, rows.filter((r) => r[1] === r[0] && r[0] !== 0).length]);
      expect(p.up + p.down + p.level + p.zero).toBe(p.centers);
      const [a, b] = totals(less(rows, 1));
      expect([id, p.rest.a, p.rest.b]).toEqual([id, a, b]);
      near(pairChange(p), p.a, p.b);
      near(restChange(p), a, b);
    }
  });

  it('hold the main figures, written out', () => {
    // Typed here so that a change in the files, or in the count, is seen and read before it is published.
    const row = (id: string): (number | string)[] => {
      const p = mustCompare(id);
      return [p.centers, p.a, p.b, pairChange(p), restChange(p), p.up, p.down];
    };
    expect(row('all')).toEqual([1355, 32365678, 32732008, '+1.1%', '+1.3%', 772, 583]);
    expect(row('private-adults')).toEqual([1341, 5795810, 6159640, '+6.3%', '+6.6%', 922, 412]);
    expect(row('uninsured-children')).toEqual([1279, 1157077, 1056011, '−8.7%', '−9.4%', 496, 771]);
    expect(row('agricultural')).toEqual([1022, 1101417, 1026381, '−6.8%', '−4.9%', 417, 451]);
    expect(() => patientsHeadline()).not.toThrow();
    expect(patientsDay()).toBe('16 November 2026');
  });

  it('say how much of a fall is a few health centers', () => {
    for (const [id, n, printed] of [['agricultural', 10, '−1.5%'], ['agricultural', 1, '−4.9%'], ['income-unknown', 5, '−0.3%']] as const) {
      const rows = twice(id, before, last);
      const [a, b] = totals(less(rows, n));
      const got = withoutMost(id, n);
      expect([id, n, got.rest.a, got.rest.b, change(got.rest.a, got.rest.b)]).toEqual([id, n, a, b, printed]);
      const [x, y] = totals(rows);
      expect(got.theirs).toBeCloseTo((y - x - (b - a)) / (y - x), 10);
    }
    expect(withoutMost('agricultural', 10).theirs).toBeGreaterThan(0.8);
    const farm = twice('agricultural', before, last);
    expect([farm.filter((r) => r[0] === r[1]).length, farm.filter((r) => r[0] === 0 && r[1] === 0).length]).toEqual([154, 141]);
  });

  it('name the groups in which one health center decides the direction', () => {
    const decided = LINES.filter((l) => {
      const rows = twice(l.id, before, last);
      const [a, b] = totals(rows);
      return a === b || rows.some((r) => Math.sign(b - a - (r[1] - r[0])) !== Math.sign(b - a));
    }).map((l) => l.id);
    expect(latestPairs().filter((p) => p.oneDecides).map((p) => p.line.id).sort()).toEqual([...decided].sort());
    expect([...decided].sort()).toEqual(['hispanic', 'medicaid-children', 'public-children', 'white']);
  });

  it('are in order from the largest rise to the largest fall, and all patients agree with the national totals', () => {
    const order = latestPairs().map((p) => (p.b - p.a) / p.a);
    expect(order).toEqual([...order].sort((x, y) => y - x));
    // Every health center in the file of a year, against the total the records' own library gives.
    for (const y of [before, last]) expect([...book.values()].reduce((t, m) => t + Number(m.get(y)?.get('T3B_L8_CD') ?? 0), 0)).toBe(nationalPatients().find((n) => n.year === y)!.patients);
  });

  it('count patients with insurance as all patients less those with none', () => {
    const rows = [...book.keys()].flatMap((k) => {
      const get = (id: string, y: number): Cell[] | undefined => cells(k, y, id);
      const all = [before, last].flatMap((y) => ['all', 'uninsured-children', 'uninsured-adults'].map((id) => get(id, y)?.[0]));
      return all.every(isCount) ? [all.map(Number)] : [];
    });
    const add = (f: (r: number[]) => number): number => rows.reduce((t, r) => t + f(r), 0);
    expect(insured()).toEqual({ centers: rows.length, a: add((r) => r[0]! - r[1]! - r[2]!), b: add((r) => r[3]! - r[4]! - r[5]!), none: { a: add((r) => r[1]! + r[2]!), b: add((r) => r[4]! + r[5]!) } });
    // The insurance lines of the form add up to all patients at a health center that has all of them printed.
    let checked = 0;
    for (const [k, m] of book) {
      const r = m.get(last);
      if (!r) continue;
      const list = [7, 8, 9, 10, 11].flatMap((n) => [r.get(`T4_L${n}_CA`), r.get(`T4_L${n}_CB`)]);
      if (!list.every(isCount) || !isCount(r.get('T3B_L8_CD'))) continue;
      expect([k, sum(list)]).toEqual([k, Number(r.get('T3B_L8_CD'))]);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(400);
  });

  it('say how many health centers are in one file and not the other', () => {
    const has = (y: number) => (m: Map<number, unknown>): boolean => m.has(y);
    const all = [...book.values()];
    expect(onlyOneYear()).toEqual({ onlyFirst: all.filter((m) => has(before)(m) && !has(last)(m)).length, onlyLast: all.filter((m) => !has(before)(m) && has(last)(m)).length, both: all.filter((m) => has(before)(m) && has(last)(m)).length });
  });
});

describe('the other years', () => {
  it('match the second count, and are left empty before a title or the age day changed', () => {
    for (const l of LINES) {
      for (const { from, to, pair } of yearly(l)) {
        expect([l.id, from, pair === undefined]).toEqual([l.id, from, from < l.from]);
        if (!pair) continue;
        const rows = twice(l.id, from, to);
        expect([l.id, from, pair.centers, pair.a, pair.b]).toEqual([l.id, from, rows.length, ...totals(rows)]);
      }
    }
    expect(yearly(lineOf('all'))).toHaveLength(years.length - 1);
    expect(patientYears()).toEqual(years);
  });

  it('draw the charts from the health centers with a printed count in every year', () => {
    for (const id of CHARTS) {
      const s = series(id);
      const rows = [...book.keys()].map((k) => s.years.map((y) => cells(k, y, id))).filter((r) => r.every((c) => c?.every(isCount)));
      expect([id, s.centers, ...s.values]).toEqual([id, rows.length, ...s.years.map((_, i) => rows.reduce((t, r) => t + sum(r[i]!), 0))]);
    }
    expect(CHARTS.filter((id) => series(id).mark !== undefined)).toEqual(['agricultural']);
    expect(CHARTS.filter((id) => series(id).retitled.length > 0)).toEqual(['agricultural']);
    expect(series('agricultural').retitled).toEqual([2023, 2024]);
  });

  it('give the agricultural line before its new title only as a caution', () => {
    const b = agriculturalBefore();
    expect([b.a, b.b]).toEqual(totals(twice('agricultural', before - 1, before)));
    expect([b.now.a, b.now.b]).toEqual(totals(twice('agricultural', before - 1, last)));
    expect(b.was).not.toBe(b.is);
    expect(() => compare(lineOf('agricultural'), before - 1, before)).toThrow(/not compared before/);
  });

  it('show a new age day from the first year of the age lines', () => {
    const age = (n: number): [number, number] => {
      const rows = [...book.values()].map((m) => [2021, 2022].map((y) => [m.get(y)?.get(`T3A_L${n}_CA`), m.get(y)?.get(`T3A_L${n}_CB`)])).filter((r) => r.flat().every(isCount));
      return totals(rows.map((r) => [sum(r[0]!), sum(r[1]!)] as [number, number]));
    };
    const got = ageDay();
    expect([got.under.a, got.under.b]).toEqual(age(1));
    expect([got.one.a, got.one.b]).toEqual(age(2));
    expect(LINES.filter((l) => ['age', 'insurance'].includes(l.group)).every((l) => l.from === 2022)).toBe(true);
  });
});

describe('the titles', () => {
  const words = (cell: string, year: number): string => titleOf(cell, year).line.toLowerCase().replace(/\s+/g, ' ');
  it('are the same in every year compared, but for the two rewordings the page names', () => {
    const changed = LINES.flatMap((l) => l.cells.flatMap((c) => years.filter((y) => y >= l.from && words(c, y) !== words(c, last)).map((y) => `${l.id} ${y}`)));
    expect(changed.filter((c) => !/^(black|homeless) /.test(c))).toEqual([]);
    expect(titleOf('t3b_l3_cd', 2023).line).toBe('Black/African American');
    expect(titleOf('t3b_l3_cd', 2024).line).toBe('Black or African American');
    expect(titleOf('t4_l23_ca', 2024).line).toMatch(/^Total Homeless \(/);
    expect(titleOf('t4_l23_ca', 2025).line).toMatch(/^Total Homeless Population \(/);
  });

  it('of the agricultural line changed as the page says', () => {
    const [then, next, now] = [2022, 2023, 2024].map((y) => titleOf('t4_l16_ca', y).line);
    expect(then).toMatch(/^Total Agricultural Workers or Dependents \(/);
    expect(next).toMatch(/^Total Agricultural Workers or Their Family Members \(/);
    expect(now).toMatch(/^Total Migratory and Seasonal Agricultural Workers or Their Family Members \(/);
    expect(titleOf('t4_l16_ca', 2025).line).toBe(now);
    for (const part of ['t4_l14_ca', 't4_l15_ca']) {
      expect(titleOf(part, 2024).line).not.toContain('or Their Family Members');
      expect(titleOf(part, 2025).line).toBe(titleOf(part, 2024).line.replace(' (330g', ' or Their Family Members (330g'));
    }
  });

  it('changed for the two lines left out, which no line of the page uses', () => {
    for (const l of LEFT_OUT) {
      expect(words(l.cell, before)).not.toBe(words(l.cell, last));
      expect(LINES.flatMap((x) => x.cells)).not.toContain(l.cell);
    }
  });
});

describe('withheld counts and small figures', () => {
  it('print nothing for the country where exactly one count is withheld', () => {
    for (const l of LINES) for (const y of years.filter((x) => x >= l.from)) expect([l.id, y, hidden(l.id, y) === 1]).toEqual([l.id, y, false]);
  });

  const keysOf = (st: string): string[] => [...stateOf].filter(([, s]) => s === st).map(([k]) => k);
  const large = (rows: [number, number][]): boolean => rows.length >= 10 && totals(rows).every((t) => t >= 10_000);

  it('show a state only by the written rule, by a second count', () => {
    let shown = 0;
    let leaning = 0;
    for (const s of patientStates()) {
      const keys = keysOf(s.code);
      expect(keys.every((k) => book.has(k)) && keys.length > 0).toBe(true);
      for (const l of LINES) {
        const rows = twice(l.id, before, last, keys);
        const [a, b] = totals(rows);
        const passes = hidden(l.id, before, keys) !== 1 && hidden(l.id, last, keys) !== 1 && large(rows) && rows.every((r) => r[0] * 2 <= a && r[1] * 2 <= b);
        const p: Pair | null = s.pairs.get(l.id)!;
        expect([s.code, l.id, p !== null]).toEqual([s.code, l.id, passes]);
        if (!p) continue;
        shown += 1;
        expect([s.code, l.id, p.centers, p.a, p.b]).toEqual([s.code, l.id, rows.length, a, b]);
        expect([s.code, l.id, p.rest.a, p.rest.b]).toEqual([s.code, l.id, ...totals(less(rows, 1))]);
        expect([s.code, l.id, p.leans]).toEqual([s.code, l.id, Math.max(...rows.map(move)) >= Math.abs(b - a) / 2]);
        if (p.leans && ['all', 'older', 'private-adults', 'medicaid-adults', 'uninsured-adults', 'uninsured-children'].includes(l.id)) leaning += 1;
      }
    }
    expect(shown).toBeGreaterThan(700);
    expect(leaning).toBe(108);
    expect(STATE_RULE).toEqual({ centers: 10, patients: 10_000 });
    expect(patientStates().filter((s) => s.pairs.get('agricultural')).map((s) => s.code)).toEqual(['CA', 'FL', 'GA', 'IL', 'NY', 'NC', 'OR', 'PA', 'SC', 'TX', 'VA', 'WA']);
  });

  it('count every state that is large enough, shown or not, whichever way it went', () => {
    const places = [...new Set(stateOf.values())];
    for (const [id, want] of [['private-adults', [43, 37, 6]], ['uninsured-children', [30, 7, 23]], ['agricultural', [16, 4, 11]]] as const) {
      const all = places.map((st) => ({ st, rows: twice(id, before, last, keysOf(st)) })).filter((x) => large(x.rows));
      const way = (x: { rows: [number, number][] }): string => inWords(...totals(x.rows))[0]!;
      const of = (list: typeof all) => ({ all: list.length, up: list.filter((x) => way(x) === '+').length, down: list.filter((x) => way(x) === '−').length, level: list.filter((x) => way(x) === '0').length });
      const out = all.filter((x) => patientStates().find((s) => s.code === x.st)!.pairs.get(id) === null);
      expect(statesOn(id)).toEqual({ large: of(all), hidden: of(out) });
      expect([of(all).all, of(all).up, of(all).down]).toEqual(want);
      // The rule leaves out both: neither only rises nor only falls.
      expect(of(out).up > 0 && of(out).down > 0).toBe(true);
    }
  });

  it('let no change without one health center lead back to a hidden count', () => {
    // It is made of printed counts alone, and none of those is 1 to 15, in any year or cell the page uses.
    for (const m of book.values()) for (const report of m.values()) for (const list of Object.values(FORM)) for (const c of list) {
      const v = report.get(c);
      if (isCount(v)) expect(Number(v) === 0 || Number(v) > 15).toBe(true);
    }
    // For every group, so many states are not shown that the country less the states shown is never one state.
    for (const l of LINES) expect(patientStates().filter((s) => !s.pairs.get(l.id)).length).toBeGreaterThan(5);
  });
});

describe('the files', () => {
  it('hold what the page shows, with no health center in them', () => {
    const national = parseCsv(patientFile('national.csv'));
    expect(national).toHaveLength(LINES.reduce((t, l) => t + years.filter((y) => y > l.from).length, 0));
    const children = national.find((r) => r['patients'] === 'Children with no insurance' && r['second_year'] === String(last))!;
    expect([children['patients_first_year'], children['patients_second_year'], children['change_percent']]).toEqual(['1157077', '1056011', '-8.7']);
    const states = parseCsv(patientFile('states.csv'));
    expect(states).toHaveLength(patientStates().length * LINES.length);
    for (const r of states.filter((x) => x['shown'] === 'no')) expect(Object.entries(r).slice(7).map(([, v]) => v).join('')).toBe('');
    const tennessee = states.find((r) => r['state'] === 'TN' && r['patients'] === 'Adults with no insurance')!;
    expect([tennessee['change_percent'], tennessee['change_percent_without_the_one_that_moved_most']]).toEqual(['-7.1', '-0.6']);
    const farm = national.find((r) => r['patients'] === 'Agricultural workers and their families')!;
    expect([farm['health_centers_same_above_0'], farm['health_centers_0_in_both_years']]).toEqual(['13', '141']);
    expect(parseCsv(patientFile('charts.csv')).map((r) => r['title_changed_in'])).toEqual(['', '', '', '', '', '2023 and 2024']);
    expect(parseCsv(patientFile('charts.csv'))).toHaveLength(CHARTS.length);
    const all = PATIENT_FILES.map((f) => patientFile(f.name)).join('\n');
    for (const c of centers) expect(all).not.toContain(c['name_as_published']!);
  });

  it('write a change the way a plain division gives it', () => {
    for (const id of ['older', 'uninsured-adults', 'medicare-adults', 'veterans', 'schools']) {
      const [a, b] = totals(twice(id, before, last));
      expect(pairChange(mustCompare(id))).toBe(inWords(a, b));
    }
  });
});
