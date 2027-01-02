import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { change, grantStates } from '../src/lib/hc-grants';
import { insuranceStates, lastYear, patientsIn, reportsIn, stateShare } from '../src/lib/hc-insurance';
import { centsIn, middleIn, payersCenters } from '../src/lib/hc-payers';
import { nearFile } from '../src/lib/near';
import { peerCenters, isNumber } from '../src/lib/hc-peers';
import { STATES } from '../src/lib/state-map';
import { ROLES, statesOf } from '../src/lib/your-role';
import { centersOf, reported, rulesOf, stateOf } from '../src/lib/your-role-numbers';
import { lateOf, payOf } from '../src/lib/your-role-pictures';
import { aloneFrom, amountOf, briefOf, caseOf, gapOn, owedOn, resultsOf, worthOf } from '../src/scripts/your-role-results';

// Each center's file is read once: the drug cell is kept as the page's own code reads it from HRSA's file.
const DRUGS = 'T8a_L8b_Ca';
const cells = vi.hoisted(() => new Map<string, string | undefined>());
vi.mock('../src/lib/hc-records', async (original) => {
  const real = await original<typeof import('../src/lib/hc-records')>();
  return { ...real, reportedValue: (key: string, year: number, id: string) => { const cell = real.reportedValue(key, year, id); cells.set(`${key} ${year} ${id}`, cell); return cell; } };
});

const day = (s: string): number => Date.parse(s);
describe('a health center on a role page', () => {
  const byKey = new Map<string, ReturnType<typeof centersOf>[number]>();
  // Every center's file is opened here, which takes most of a minute on a busy machine.
  beforeAll(() => { for (const st of new Set(peerCenters().map((c) => c.row.state))) for (const x of centersOf(st)) byKey.set(x.k, x); }, 180_000);
  it('shows a figure only where the file has one', () => {
    for (const c of peerCenters()) {
      const here = byKey.get(c.key)!;
      expect(here.p).toBe(c.patients);
      expect(here.g, `${c.key} base`).toBe(isNumber(c.figures['base']!) ? c.figures['base'] : null);
      for (const [id, name] of [['m', 'medicaid'], ['u', 'uninsured'], ['r', 'medicare'], ['v', 'private']] as const) { const f = c.figures[name]!; if (isNumber(f)) expect(Math.abs(here[id]! - f), `${c.key} ${name}`).toBeLessThanOrEqual(0.5001); else expect(here[id], `${c.key} ${name}`).toBeNull(); }
      const at = `${c.key} 2025 ${DRUGS}`, drugs = cells.get(at);
      expect(cells.has(at), at).toBe(true);
      if (here.d === null) expect(Number.isFinite(Number(drugs || 'x'))).toBe(false); else expect(here.d).toBe(Number(drugs));
    }
  });
  it('gives every state page and every center at least one whole sentence', () => {
    for (const role of ROLES) for (const code of statesOf(role.slug)) {
      const s = stateOf(code), r = rulesOf(code);
      for (const c of [null, ...centersOf(code)]) {
        const said = resultsOf(role.slug, c, s, r);
        for (const x of said) expect(`${x.big} ${x.say}`, `${role.slug} ${code} ${c?.n ?? ''}`).not.toMatch(/NaN|undefined|null|Infinity|\$0(?!\.)| {2}/);
        if (s.n > 0) expect(said.length, `${role.slug} ${code} ${c?.n ?? ''}`).toBeGreaterThan(0);
        expect(briefOf(c, s, r)).not.toMatch(/NaN|undefined|null/);
      }
    }
  });
});

describe('a state’s figures', () => {
  it('are the live pages’ own: shares, patients, centers, the change and the cents on a dollar', () => {
    const year = lastYear(), seen: string[] = [];
    for (const g of insuranceStates().filter((x) => statesOf('yearly-report').includes(x.code))) {
      seen.push(g.code);
      const s = stateOf(g.code), r = rulesOf(g.code), at = (x: number | null): number | undefined => (x === null ? undefined : Math.round(x / 10));
      // Shares of patients: the insurance pages.
      for (const [mine, kind] of [[s.m, 'medicaid'], [s.u, 'none'], [s.v, 'private'], [s.r, 'medicare']] as const) expect(at(mine), `${g.code} ${kind}`).toBe(stateShare(g.centers, year, kind).value);
      // Patients and the number of health centers: the insurance pages, and the list a reader picks from.
      const patients = patientsIn(g.centers, year), centers = reportsIn(g.centers, year), say = patients.toLocaleString('en-US');
      expect([s.p, s.n, centersOf(g.code).length], g.code).toEqual([patients, centers, centers]);
      // The change: the federal grants pages, from the same first year at the same health centers.
      const pair = grantStates().find((x) => x.code === g.code)!.pair, live = change(pair.from.patients, pair.to.patients);
      expect([pair.from.year, pair.to.year, r.first, r.year], g.code).toEqual([pair.from.year, year, pair.from.year, year]);
      const moved = live === '0.0%' ? 'about the same as' : `${live.startsWith('+') ? 'up' : 'down'} ${live.slice(1)} from`;
      // Each place that prints them, in the words of the page.
      const who = `${centers === 1 ? 'one health center' : `${centers} health centers`} with a HRSA grant`;
      for (const role of ['front-desk', 'community-health-worker']) expect(resultsOf(role, null, s, r).map((x) => `${x.big} ${x.say}`), `${g.code} ${role}`).toContain(`${say} patients in ${year}, ${moved} ${pair.from.year} at the centers that reported both years.`);
      expect(resultsOf('leadership', null, s, r).map((x) => `${x.big} ${x.say}`), g.code).toContain(`${say} patients in ${year} at the ${who} that reported.`);
      expect(briefOf(null, s, r), g.code).toContain(`The ${who} in ${r.the} that reported cared for ${say} people in ${year}.`);
      expect(reported(g.code), g.code).toBe(`${centers} health center${centers === 1 ? '' : 's'} with a HRSA grant here reported for ${year}.`);
      expect(caseOf(null, s, r), g.code).toContain(`In ${year}, the ${who} in ${r.the} that reported cared for ${say} people.`);
      const paid = payersCenters().filter((c) => c.row.state === g.code);
      for (const [mine, id] of [[s.cm, 'medicaid'], [s.cv, 'private']] as const) { const middle = middleIn(paid, year, id)?.middle; if (middle !== undefined) expect(Math.round(mine!), `${g.code} ${id}`).toBe(centsIn(middle)); }
    }
    expect(seen.sort()).toEqual(STATES.map((x) => x.code).sort());
  });
});

describe('the sums', () => {
  it('reads dollars as people type them', () => {
    expect([amountOf('$1,250.50'), amountOf('.5'), amountOf('40'), amountOf('1,25'), amountOf('ten'), amountOf('')]).toEqual([1250.5, 0.5, 40, null, null, null]);
  });
  it('works out late interest from each state’s own rule', () => {
    const owes = (code: string, got: string, today: string) => owedOn(1000, day(got), day(today), lateOf(payOf(code)!));
    // Ohio: 18% a year past day 30. Day 130 is 100 days late.
    expect(owes('OH', '2026-01-01', '2026-05-11')).toEqual({ kind: 'late', days: 100, owes: expect.closeTo(1000 * 0.18 * 100 / 365, 6) });
    expect(owes('OH', '2026-01-01', '2026-01-31')).toEqual({ kind: 'early', left: 0 });
    // Utah: 0.033% of the claim for each day.
    expect(owes('UT', '2026-01-01', '2026-02-10')).toEqual({ kind: 'late', days: 10, owes: expect.closeTo(3.3, 6) });
    // Arkansas: due on day 30, interest from day 61.
    expect(owes('AR', '2026-01-01', '2026-02-20')).toEqual({ kind: 'late', days: 20, owes: 0 });
    // A rate that goes up with time is not worked out as if it stood still.
    for (const c of ['DC', 'KY', 'MD', 'WA']) expect(lateOf(payOf(c)!).rate, c).toBeNull();
    // Louisiana's rule covers claims from 1 January 2027.
    expect(owes('LA', '2026-12-31', '2027-03-01')).toEqual({ kind: 'before' });
    expect(owes('LA', '2027-01-01', '2027-02-05')).toEqual({ kind: 'late', days: 10, owes: expect.closeTo(1000 * 0.12 * 10 / 365, 6) });
  });
  it('works out the gap, a pharmacy’s worth and the first day alone', () => {
    expect(gapOn(240, 160.25, 30)).toBeCloseTo(2392.5);
    expect(gapOn(100, 120, 3)).toBe(0);
    expect(worthOf(310, 122.4, 400)).toBeCloseTo(900480);
    expect(aloneFrom(day('2026-08-31'), 6, 'months', 40)).toBe(day('2027-02-28'));
    expect(aloneFrom(day('2026-01-01'), 1040, 'hours', 40)).toBe(day('2026-07-02'));
  });
});

describe('clinics near a ZIP code', () => {
  it('lists the closest clinic of each center, nearest first, with counts from the file', () => {
    const f = nearFile('44'), rows = f.zips['44107']!;
    expect(rows.map((r) => r[1])).toEqual([...rows.map((r) => r[1])].sort((a, b) => a - b));
    expect(new Set(rows.map((r) => f.sites[r[0]]![0])).size).toBe(rows.length);
    expect(f.sites[rows[0]![0]]![3]).toBe('Lakewood, OH');
  });
  it('leaves out a village clinic filed under a city office', () => {
    const f = nearFile('99');
    expect(f.zips['99501']!.map((r) => f.sites[r[0]]![0])).not.toContain('Yukon Kuskokwim Health Corporation');
  });
});

it('writes no style in the markup, which the pages’ policy blocks', () => {
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.astro') ? [join(dir, e.name)] : []));
  for (const file of [...walk('src/components/your-role'), ...walk('src/pages/your-role'), ...walk('src/pages/patients/what-happened'), 'src/components/patients/Near.astro']) expect(readFileSync(file, 'utf8'), file).not.toMatch(/\sstyle=/);
});
