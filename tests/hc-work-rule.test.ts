import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import {
  ADULT_LINES,
  CHECK_DAYS,
  GROUPS,
  MEDICAID_FIELD,
  WORK_RULE_DOWNLOADS,
  adultsByInsurance,
  ageSentence,
  bites,
  centerRows,
  checkAge,
  insuranceYears,
  isBroad,
  placeRows,
  placesCount,
  ruleStatus,
  standing,
  stateSentence,
  statusOf,
  totalWhere,
  workRuleFile,
} from '../src/lib/hc-work-rule';

/**
 * The page's figures counted a second time, straight from the center files and by other lines of the
 * form: line 8 is lines 8a and 8b together, and an adult is on line 7, 8, 9, 10 or 11 and no other.
 */
const folder = 'src/data/health-centers/records/centers';
type Values = Record<string, string | null | undefined>;
// Each file is opened once and only what the tests add up is kept: there are more than a thousand of them.
const kept = readdirSync(folder).map((f) => ({ key: f.replace('.json', ''), years: JSON.parse(readFileSync(`${folder}/${f}`, 'utf8')).years as Record<string, { values?: Values }> }))
  .map(({ key, years }) => ({ key, years: new Map(Object.entries(years).map(([year, y]) => [Number(year), Object.fromEntries(Object.entries(y.values ?? {}).filter(([field]) => /^T(3b|4)_/i.test(field)))])) }));
const reports = (year: number): { key: string; v: Values }[] => kept.flatMap(({ key, years }) => (years.get(year) ? [{ key, v: years.get(year)! }] : []));
const num = (v: string | null | undefined): number => (v && /^\d+$/.test(v) ? Number(v) : 0);
const small = (v: string | null | undefined): boolean => v === '--';
const stateIn = new Map(
  parseCsv(readFileSync('src/data/health-centers/records/health-centers.csv', 'utf8'))
    .filter((r) => r['year'] === '2025')
    .map((r) => [r['health_center']!, r['state']!]),
);

describe('the counts, a second way', () => {
  const raw = reports(2025);

  it('reads every health center in the latest file once', () => {
    expect(raw.length).toBe(1356);
    expect(centerRows().map((r) => r.key).sort()).toEqual(raw.map((r) => r.key).sort());
    for (const r of centerRows()) expect(r.state).toBe(stateIn.get(r.key));
  });

  it('counts the same adult Medicaid patients as the two lines under line 8, center by center', () => {
    const rows = new Map(centerRows().map((r) => [r.key, r]));
    for (const { key, v } of raw) {
      const parts = num(v['T4_L8a_Cb']) + num(v['T4_L8b_Cb']);
      const hidden = [v['T4_L8a_Cb'], v['T4_L8b_Cb']].filter(small).length;
      const n = rows.get(key)!.medicaid.n;
      if (n === null) expect(parts, key).toBe(0);
      else {
        expect(n - parts, key).toBeGreaterThanOrEqual(hidden);
        expect(n - parts, key).toBeLessThanOrEqual(hidden * 15);
      }
      // Every adult is on one line only, so the count is also what the other lines leave.
      const others = ['T4_L7_Cb', 'T4_L9_Cb', 'T4_L10_Cb', 'T4_L11_Cb'];
      const gaps = others.filter((f) => small(v[f])).length;
      const left = num(v['T4_L12_Cb']) - others.reduce((sum, f) => sum + num(v[f]), 0);
      expect(left - (n ?? 0), key).toBeGreaterThanOrEqual(gaps);
      expect(left - (n ?? 0), key).toBeLessThanOrEqual(gaps * 15);
    }
  });

  it('adds to the same totals by group and by place', () => {
    const inGroup = (pick: (code: string) => boolean): number => raw.filter((r) => pick(stateIn.get(r.key)!)).reduce((sum, r) => sum + num(r.v[MEDICAID_FIELD]), 0);
    const list = (...codes: string[]) => (code: string): boolean => codes.includes(code);
    const none = list('AR', 'ID', 'IN', 'IA', 'MO', 'MT', 'NE', 'ND', 'OK', 'SD', 'UT');
    const waiver = list('GA', 'TN', 'WI');
    const not = list('AL', 'FL', 'KS', 'MS', 'SC', 'TX', 'WY');
    const outside = list('AS', 'FM', 'GU', 'MH', 'MP', 'PR', 'PW', 'VI');
    const broad = (code: string): boolean => !waiver(code) && !not(code) && !outside(code);
    expect(inGroup(broad)).toBe(7_783_059);
    expect(totalWhere((g) => isBroad(g)).medicaid).toBe(inGroup(broad));
    expect(totalWhere((g) => g === 'no_pause').medicaid).toBe(inGroup(none));
    expect(totalWhere((g) => g === 'waiver').medicaid).toBe(inGroup(waiver));
    expect(totalWhere((g) => g === 'not_required').medicaid).toBe(inGroup(not));
    expect(totalWhere((g) => g === 'outside').medicaid).toBe(inGroup(outside));
    expect(placeRows().reduce((sum, p) => sum + p.medicaid, 0)).toBe(inGroup(() => true));
    expect(placeRows().reduce((sum, p) => sum + p.centers, 0)).toBe(raw.length);
  });

  it('sets the years side by side for the same health centers only', () => {
    expect(insuranceYears()).toEqual([2023, 2024, 2025]);
    const years = insuranceYears().map((y) => new Map(reports(y).map((r) => [r.key, r.v])));
    for (const [i, line] of ADULT_LINES.entries()) {
      const row = adultsByInsurance()[i]!;
      const keys = [...years[0]!.keys()].filter((k) => years.every((y) => /^\d+$/.test(y.get(k)?.[line.field] ?? '')));
      expect(row.centers, line.label).toBe(keys.length);
      expect(row.sums, line.label).toEqual(years.map((y) => keys.reduce((sum, k) => sum + num(y.get(k)![line.field]), 0)));
    }
  });
});

const addDays = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

describe('where the rule stands', () => {
  const places = (group: string): number => ruleStatus().states.filter((s) => s.group === group).length;

  it('covers the 50 states, the District of Columbia and the eight other places, once each', () => {
    expect(ruleStatus().states.length).toBe(59);
    expect(new Set(ruleStatus().states.map((s) => s.state)).size).toBe(59);
    // CMS counts 43 states and the District of Columbia under the rule.
    expect(GROUPS.filter((g) => g !== 'not_required' && g !== 'outside').reduce((sum, g) => sum + places(g), 0)).toBe(44);
    expect(places('outside')).toBe(8);
  });

  it('names its sources, with a day no later than the check', () => {
    for (const s of ruleStatus().sources) expect(s.day <= ruleStatus().checked, s.id).toBe(true);
    for (const s of ruleStatus().states) if (s.quote?.day) expect(s.quote.day <= ruleStatus().checked, s.state).toBe(true);
  });

  it('speaks in the tense of the day the site is built', () => {
    const ia = statusOf('IA');
    expect(stateSentence(ia, '2026-11-30')).toMatch(/^Iowa is not using the federal pause .* From 1 December 2026,/);
    expect(stateSentence(ia, '2026-12-01')).toMatch(/^Iowa is enforcing .* Since 1 December 2026,/);
    const ri = statusOf('RI');
    expect(stateSentence(ri, '2026-12-21')).toMatch(/The rule starts on 1 January 2027, but through 30 June 2027 the state is holding off/);
    expect(stateSentence(ri, '2027-01-01')).toMatch(/The rule started on 1 January 2027, but/);
    expect(stateSentence(ri, '2027-06-30')).toMatch(/is using the federal pause/);
    expect(stateSentence(ri, '2027-07-01')).toMatch(/used the federal pause .* Since then/);
    expect(stateSentence(statusOf('AK'), '2027-07-01')).toMatch(/That day has passed/);
    expect(stateSentence(statusOf('DC'), '2026-12-21')).toMatch(/^The District of Columbia is using/);
    for (const s of ruleStatus().states) for (const day of ['2026-12-21', '2027-03-01', '2028-01-01']) expect(stateSentence(s, day), s.state).not.toMatch(/undefined|null|—/);
  });

  it('gives each place one standing and one day it bites', () => {
    expect([standing(statusOf('RI')), bites(statusOf('RI'))]).toEqual(['Pause to 30 June 2027', 'After 30 June 2027']);
    expect([standing(statusOf('MT')), bites(statusOf('MT'))]).toEqual(['No pause', 'October 2026']);
    expect([standing(statusOf('TN')), bites(statusOf('TN'))]).toEqual(['Waiver members only', 'Met by income on file']);
    expect([standing(statusOf('TX')), bites(statusOf('TX'))]).toEqual(['Rule does not apply', 'Does not apply']);
  });

  it('says how old the check is once it is more than a week old', () => {
    const { checked } = ruleStatus();
    expect(checkAge(addDays(checked, CHECK_DAYS))).toBeNull();
    expect(ageSentence(addDays(checked, CHECK_DAYS))).toBe('');
    expect(checkAge(addDays(checked, CHECK_DAYS + 1))).toBe(CHECK_DAYS + 1);
    expect(ageSentence(addDays(checked, 40))).toContain('40 days ago');
  });

  it('counts places in words', () => {
    expect(placesCount(totalWhere((g) => isBroad(g)).places)).toBe('40 states and the District of Columbia');
    expect(placesCount(totalWhere((g) => g === 'no_pause').places)).toBe('11 states');
  });
});

describe('the files', () => {
  it('carry the marks as published and the same totals as the pages', () => {
    const rows = parseCsv(workRuleFile('by-center.csv'));
    expect(rows.length).toBe(centerRows().length);
    expect(rows.reduce((sum, r) => sum + num(r['adult_medicaid_patients']), 0)).toBe(placeRows().reduce((sum, p) => sum + p.medicaid, 0));
    for (const r of rows.filter((x) => x['adult_medicaid_patients'] === '-')) expect(r['share_percent']).toBe('');
    expect(parseCsv(workRuleFile('by-state.csv')).length).toBe(placeRows().length);
    expect(parseCsv(workRuleFile('by-insurance.csv')).length).toBe(ADULT_LINES.length);
    for (const d of WORK_RULE_DOWNLOADS) expect(workRuleFile(d.name)).toMatch(/\n$/);
    expect(() => workRuleFile('other.csv')).toThrow();
  });
});

describe('the pages', () => {
  it('each give search engines the trail that leads to them', () => {
    for (const page of ['index.astro', '[st]/index.astro']) {
      const source = readFileSync(`src/pages/health-centers/work-rule/${page}`, 'utf8');
      expect(source, page).toMatch(/crumbs=\{\[/);
      expect(source, page).toContain("{ name: 'Work rule', path: WORK_RULE_PATH }");
    }
  });
});
