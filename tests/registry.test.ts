import { describe, expect, it } from 'vitest';
import { getLaws } from '../src/lib/laws';
import { H, FULL_RECORD_FROM, at, inbound, lastMonth, shareMap, lawStates, lineChart, niceTicks } from '../src/lib/registry';

describe('registry history data', () => {
  it('has one value per month for every national series, with no gaps in the months', () => {
    const n = H.months.length;
    expect(H.months[0]).toBe('2010-01');
    for (let i = 1; i < n; i++) {
      const [y, m] = H.months[i - 1]!.split('-').map(Number) as [number, number];
      const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
      expect(H.months[i]).toBe(next);
    }
    for (const v of Object.values(H.national)) expect(v).toHaveLength(n);
  });

  it('adds up: chain groups and entity kinds sum to the national arrangements', () => {
    const m = lastMonth();
    const chains = H.chains.groups.reduce((a, g) => a + at(H.chains.arrangements[g]!, m), 0);
    const kinds = H.types.groups.reduce((a, g) => a + at(H.types.arrangements[g]!, m), 0);
    expect(chains).toBe(at(H.national.arrangements, m));
    expect(kinds).toBe(at(H.national.arrangements, m));
    expect(at(H.national.out_of_state, m)).toBeLessThan(at(H.national.arrangements, m));
  });

  it('dates every contract pharmacy law it charts, one chart per state', () => {
    const laws = lawStates();
    expect(new Set(laws.map((l) => l.state)).size).toBe(laws.length);
    for (const l of laws) expect(l.effective).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('charts a law for every state the laws table has one for; a law it does not hold yet is a later one of a state it charts', () => {
    const table = getLaws().laws.filter((l) => l.kinds.includes('contract-pharmacy'));
    const charted = new Map(lawStates().map((l) => [l.state, l]));
    expect([...charted.keys()].sort()).toEqual([...new Set(table.map((l) => l.state))].sort());
    const held = new Set(H.laws.map((l) => l.law_id));
    expect([...held].filter((id) => !table.some((l) => l.lawId === id))).toEqual([]);
    for (const l of table.filter((t) => !held.has(t.lawId))) expect(l.effectiveDate > charted.get(l.state)!.effective, l.lawId).toBe(true);
  });

  it('starts the full record of endings in 2017', () => {
    expect(H.months).toContain(FULL_RECORD_FROM);
  });
});

describe('registry charts', () => {
  it('makes round axis steps that reach the largest value', () => {
    expect(niceTicks(232731, 5)).toEqual([0, 50000, 100000, 150000, 200000, 250000]);
    expect(niceTicks(7.5, 4)).toEqual([0, 2, 4, 6, 8]);
  });

  it('draws both sizes, writes no style attribute, and carries the numbers for the hover layer', () => {
    const c = lineChart({ id: 't', frame: 'hero', title: 'T', desc: 'D', series: [{ key: 'a', label: 'a', values: H.national.arrangements, slot: 1 }] });
    expect(c.wide).toContain('rx-wide');
    expect(c.narrow).toContain('rx-narrow');
    expect(c.wide + c.narrow).not.toMatch(/style=/);
    expect(JSON.parse(c.data).series[0].values).toHaveLength(H.months.length);
  });

  it('shades every state map on one scale and counts only arrangements across a state line', () => {
    const svg = shareMap(lastMonth());
    expect((svg.match(/class="sh-tile /g) ?? []).length).toBeGreaterThanOrEqual(51);
    const r = inbound('2017-01', lastMonth(), 5);
    expect(r).toHaveLength(5);
    for (const x of r) expect(x.now).toBeGreaterThan(x.then);
  });
});

describe('lawAligned', () => {
  it('sets every law state to 100 in its law month and keeps the median to months five states share', async () => {
    const { lawAligned, MIN_STATES } = await import('../src/lib/registry');
    const { rows, median, nation } = lawAligned();
    expect(rows.length).toBeGreaterThanOrEqual(MIN_STATES);
    for (const r of rows) expect(r.index[24]).toBe(100);
    expect(median[24]).toBe(100);
    expect(nation[24]).toBe(100);
    median.forEach((v, k) => {
      const have = rows.filter((r) => r.index[k] !== null).length;
      expect(v === null).toBe(have < MIN_STATES);
    });
  });
});
