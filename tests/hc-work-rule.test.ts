import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import {
  ADULT_LINES,
  GROUPS,
  MEDICAID_FIELD,
  WORK_RULE_DOWNLOADS,
  adultsByInsurance,
  bites,
  centerRows,
  checkSentence,
  dateSentence,
  fromTracker,
  insuranceYears,
  isBroad,
  januarySentence,
  laterStartSentence,
  laterStartSummary,
  lookBackSentence,
  checkedDays,
  monthsFinding,
  noPauseSentence,
  ownPage,
  pauseByTracker,
  placeRows,
  placesCount,
  ruleStatus,
  saidBy,
  signedStatementSentence,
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
    for (const s of ruleStatus().states) if (s.quote?.day) expect(s.quote.day <= s.checked, s.state).toBe(true);
  });

  it('says where each kind of place stood on the day it was checked', () => {
    expect(stateSentence(statusOf('IA'))).toMatch(/^As of 1 January 2027, adults in Iowa .* from 1 December 2026 /);
    expect(stateSentence(statusOf('RI'))).toMatch(/^On 21 December 2026 Rhode Island was using the federal pause .* asked to start the rule on 1 April 2027 instead of 1 January\. On 21 December 2026 ClinX had found no approval\.$/);
    expect(stateSentence(statusOf('NJ'))).toMatch(/asked to start the rule on 1 July 2027 instead of 1 January/);
    expect(stateSentence(statusOf('AZ'))).toMatch(/^On 1 January 2027 Arizona had federal approval for more time .* no sooner than 1 April 2027\./);
    expect([standing(statusOf('AZ')), bites(statusOf('AZ'))]).toEqual(['Start no sooner than 1 April 2027', '1 April 2027 at the earliest']);
    expect(stateSentence(statusOf('VA'))).toMatch(/was due to start Medicaid’s work rule on 1 March 2027 and to use the federal pause until it ends on 30 June 2027\./);
    for (const code of ['CA', 'NH']) expect(stateSentence(statusOf(code)), code).toMatch(/planned to use the federal pause .*, subject to federal approval/);
    expect(stateSentence(statusOf('AK'))).toMatch(/had federal approval to put off .* asked about the month before\.$/);
    expect(stateSentence(statusOf('DC'))).toMatch(/^On 1 January 2027 the District of Columbia was using/);
    expect(noPauseSentence()).toBe('Iowa, Montana and Nebraska started in 2026; the other 8 started on 1 January 2027.');
    expect(lookBackSentence()).toContain('someone who applies in July 2027 has to show at least June 2027');
  });

  it('gives the months that count for every state with no pause, in the state’s own words', () => {
    const none = ruleStatus().states.filter((s) => s.group === 'no_pause');
    expect(none.map((s) => [s.state, s.months!.before]).sort()).toEqual([['AR', 1], ['IA', 1], ['ID', 3], ['IN', 3], ['MO', 1], ['MT', 1], ['ND', 1], ['NE', 1], ['OK', 1], ['SD', 1], ['UT', 1]]);
    for (const s of none) {
      expect(s.months!.words.length, s.state).toBeGreaterThan(0);
      expect(s.first, s.state).toBeTruthy();
      expect(ownPage(s)?.url, s.state).toMatch(/^https:/);
      expect(dateSentence(s), s.state).toContain('Who comes first: ');
    }
    expect(monthsFinding(statusOf('IN'))).toMatchObject({ figure: 'The three months before', say: expect.stringContaining('that is October, November and December 2026.') });
    expect(monthsFinding(statusOf('UT'))).toMatchObject({ figure: 'The month before', say: expect.stringContaining('that is December 2026.') });
    expect(januarySentence()).toMatch(/December 2026 in Arkansas, .* and Utah; and on October, November and December 2026 in Idaho and Indiana\.$/);
    expect(monthsFinding(statusOf('RI'))).toBeNull();
  });

  it('names the 17 places on MACPAC’s map whose request the pages did not already tell', () => {
    const told = ruleStatus().states.filter((s) => laterStartSentence(s) !== '').map((s) => s.state).sort();
    expect(told).toEqual(['CO', 'DC', 'DE', 'HI', 'IL', 'MA', 'MD', 'ME', 'MI', 'NC', 'NM', 'NV', 'NY', 'OR', 'PA', 'VA', 'WA']);
    expect(laterStartSentence(statusOf('VA'))).toBe('KFF’s tracker says CMS approved a later start for Virginia, through 28 February 2027. The state is to use the pause after that.');
    expect(ruleStatus().later_start.states.filter((c) => !told.includes(c))).toEqual(['AK', 'CA', 'NJ', 'RI']);
    expect(laterStartSummary()).toMatch(/21 places.*Approval is public for Alaska, through 30 June 2027; for Arizona, to no sooner than 1 April 2027; and for Virginia, through 28 February 2027\.$/);
  });

  it('names the seven states MACPAC says take no signed statement for medical frailty', () => {
    expect(ruleStatus().states.filter((s) => signedStatementSentence(s) !== '').map((s) => s.state).sort()).toEqual(['AR', 'GA', 'HI', 'ID', 'IN', 'NC', 'OH']);
  });

  it('marks every standing that rests on KFF alone', () => {
    expect(pauseByTracker().map((p) => p.code).sort()).toEqual(['HI', 'NH', 'OH', 'VT', 'WV']);
    for (const s of ruleStatus().states) if (s.group === 'no_pause' || s.group === 'not_required') expect(fromTracker(s), s.state).toBe(s.state !== 'MO');
  });

  it('gives each state the day it was checked, and keeps the earlier day where its page could not be opened', () => {
    const early = ['HI', 'MA', 'ME', 'MI', 'NH', 'NY', 'RI', 'VT'];
    expect(ruleStatus().states.filter((s) => s.checked === '2026-12-21').map((s) => s.state).sort()).toEqual(early);
    expect(checkedDays()).toBe('1 January 2027, or 21 December 2026 for 8 states');
    for (const s of ruleStatus().states) expect(checkSentence(s), s.state).toContain(early.includes(s.state) ? '21 December 2026' : '1 January 2027');
    expect([places('pause'), places('delay'), places('no_pause')]).toEqual([28, 2, 11]);
  });

  it('gives each place one standing and one day it bites', () => {
    expect([standing(statusOf('RI')), bites(statusOf('RI'))]).toEqual(['Pause to 30 June 2027', 'After 30 June 2027']);
    expect([standing(statusOf('MT')), bites(statusOf('MT'))]).toEqual(['No pause', 'October 2026']);
    expect([standing(statusOf('TN')), bites(statusOf('TN'))]).toEqual(['Waiver members only', 'Met by income on file']);
    expect([standing(statusOf('TX')), bites(statusOf('TX'))]).toEqual(['Rule does not apply', 'Does not apply']);
  });

  it('counts places in words', () => {
    expect(placesCount(totalWhere((g) => isBroad(g)).places)).toBe('40 states and the District of Columbia');
    expect(placesCount(totalWhere((g) => g === 'no_pause').places)).toBe('11 states');
  });
});

describe('a page built once stays true', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.resetModules();
  });
  type Loader = typeof import('../src/lib/hc-work-rule');
  /** Every sentence the pages take from the loader, for every place, as built on the day the clock shows. */
  const said = (m: Loader): string[] => [
    m.checkSentence(),
    m.noPauseSentence(),
    m.januarySentence(),
    m.lookBackSentence(),
    m.laterStartSummary(),
    ...m.ruleStatus().states.flatMap((s) => [m.stateSentence(s), m.dateSentence(s), m.laterStartSentence(s), m.signedStatementSentence(s), m.monthsFinding(s)?.say ?? '', m.bites(s), m.standing(s), m.saidBy(s), s.note ?? '', s.first ?? '']),
    ...m.WORK_RULE_DOWNLOADS.map((d) => m.workRuleFile(d.name)),
  ];

  it('says the same on any day it is built', async () => {
    const now = said(await import('../src/lib/hc-work-rule'));
    for (const day of ['2026-12-30', '2027-01-02', '2027-07-02']) {
      vi.useFakeTimers({ now: new Date(`${day}T12:00:00Z`), toFake: ['Date'] });
      vi.resetModules();
      expect(said(await import('../src/lib/hc-work-rule')), day).toEqual(now);
      vi.useRealTimers();
    }
    // Each day reads every health center's file again, which is slow on a small machine.
  }, 90_000);

  it('asks nowhere what day it is', () => {
    for (const file of ['src/lib/hc-work-rule.ts', 'src/components/hc/WorkRuleText.astro', 'src/pages/health-centers/work-rule/index.astro', 'src/pages/health-centers/work-rule/[st]/index.astro']) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/BUILD_DAY|new Date\(\)|Date\.now|lib\/freshness/);
    }
  });

  it('uses no word that a later day makes false', () => {
    const words = [checkSentence(), noPauseSentence(), ...ruleStatus().states.flatMap((s) => [stateSentence(s), dateSentence(s), laterStartSentence(s), saidBy(s), s.note ?? '', s.first ?? ''])];
    for (const line of words) {
      expect(line).not.toMatch(/\b(today|tomorrow|yesterday|now|currently|recently|soon|days ago|is using|are using|has started|have started|will|this (week|month|year)|next (week|month|year))\b/i);
      expect(line).not.toMatch(/undefined|null|—/);
    }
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
