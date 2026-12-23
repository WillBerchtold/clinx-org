import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import { ENOUGH, FREE_MEASURES, MEASURES, PEER_FILES, RULES, addUp, centerByKey, enoughUnder, hasPeersPage, isInside, isNumber, matchAll, outOf, partWithheld, peerCenters, peerFile, peersCenterPath, peersOf, peersYear, publishedBy, quarter, reachAtMost, reachOf, readFigure, ruleById, shiftOf, shown, spotOf, spotsOf, tenths, withheldTables, type RuleId } from '../src/lib/hc-peers';
import { linesOf, lastYearOf, listRows, recordsSource } from '../src/lib/hc-records';
import { csvText, figure } from '../src/lib/table-csv';
import peersList from '../src/components/hc/PeersList.astro?raw';
import centerPage from '../src/pages/health-centers/peers/[key]/index.astro?raw';
import mainPage from '../src/pages/health-centers/peers/index.astro?raw';
import saver from '../src/scripts/save-table.ts?raw';

// These tests read every report of every health center; a hosted runner needs more than the default five seconds.
vi.setConfig({ testTimeout: 120_000 });

// The second count. It shares no code with the loader: it reads every health center's file itself, takes the cells by
// HRSA's line numbers without regard to case, and matches, ranks and splits with its own arithmetic.
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'health-centers', 'records');
const YEAR = '2025';
type Cell = number | 'hidden' | 'dash';
interface Mine {
  key: string;
  state: string;
  setting: string;
  patients: number;
  /** The published part of each count, as shares of all patients. */
  bare: number;
  aid: number;
  parts: Cell[];
  figures: Record<string, Cell>;
  raw: Map<string, string | null>;
}
type Sites = Record<string, { sites: { columns: string[]; rows: string[][] } }>;
/**
 * The sites of a year: rows alike in every column but the row's own number are one site. Rows alike are counted apart
 * only if some year's list has as many names at that address and of that location type as this year has rows there.
 */
const sitesOf = (year: string, years: Sites): number => {
  const spot = (y: string, r: string[]): string => ['location_type', 'street', 'city', 'state'].map((n) => r[years[y]!.sites.columns.indexOf(n)]).join('|');
  const name = (y: string, r: string[]): string => r[years[y]!.sites.columns.indexOf('site_name')]!;
  const { columns, rows } = years[year]!.sites;
  const text = rows.map((r) => r.filter((_, i) => columns[i] !== 'sheet_row').join('|'));
  return rows.filter((r, i) => {
    if (text.indexOf(text[i]!) === i) return true;
    const here = rows.filter((x) => spot(year, x) === spot(year, r)).length;
    return Object.keys(years).some((y) => new Set(years[y]!.sites.rows.filter((x) => spot(y, x) === spot(year, r)).map((x) => name(y, x))).size >= here);
  }).length;
};
const headers = new Map(parseCsv(readFileSync(join(dir, 'health-centers.csv'), 'utf8')).filter((r) => r['year'] === YEAR).map((r) => [r[Object.keys(r).find((k) => /^(key|health_center|health_center_id)$/.test(k))!]!, r]));
const mine: Mine[] = [];
for (const name of readdirSync(join(dir, 'centers')).filter((f) => f.endsWith('.json'))) {
  const doc = JSON.parse(readFileSync(join(dir, 'centers', name), 'utf8')) as { key: string; years: Record<string, { values: Record<string, string | null>; sites: { columns: string[]; rows: string[][] } }> };
  const report = doc.years[YEAR];
  if (!report) continue;
  const raw = new Map(Object.entries(report.values).map(([id, v]) => [id.toUpperCase(), v]));
  const cell = (id: string): Cell => {
    const v = raw.get(id);
    if (v === undefined) throw new Error(`${doc.key} has no ${id}`);
    return v === null || /^-{2,3}$/.test(v) ? 'hidden' : v === '-' ? 'dash' : parseFloat(v);
  };
  const plus = (...ids: string[]): Cell => {
    const all = ids.map(cell);
    if (all.includes('hidden')) return 'hidden';
    const real = all.filter((v): v is number => typeof v === 'number');
    return real.length ? real.reduce((a, b) => a + b) : 'dash';
  };
  const patients = cell('T3B_L8_CD') as number;
  const over = (v: Cell, whole: number, scale: number): Cell => (typeof v === 'number' ? Math.round((v * scale) / whole) : v);
  const unknown = cell('T4_L5_CA');
  const known = patients - (typeof unknown === 'number' ? unknown : 0);
  const seen = (ids: string[]): number => ids.map(cell).filter((v): v is number => typeof v === 'number').reduce((a, b) => a + b, 0);
  mine.push({
    key: doc.key,
    state: headers.get(doc.key)!['state']!,
    setting: Object.values(headers.get(doc.key)!).find((v) => v === 'Urban' || v === 'Rural')!,
    patients,
    bare: seen(['T4_L7_CA', 'T4_L7_CB']) / patients,
    aid: seen(['T4_L8_CA', 'T4_L8_CB']) / patients,
    parts: ['T4_L7_CA', 'T4_L7_CB', 'T4_L8_CA', 'T4_L8_CB'].map(cell),
    raw,
    figures: {
      base: over(cell('T9E_L1G_CA'), patients, 100),
      nonfederal: over(cell('T9E_L9_CA'), patients, 100),
      sites: sitesOf(YEAR, doc.years),
      children: over(cell('T4_L12_CA'), patients, 1000),
      poverty: cell('T4_L1_CA') === 'dash' ? 'dash' : unknown === 'hidden' ? 'hidden' : over(cell('T4_L1_CA'), known, 1000),
      uninsured: over(plus('T4_L7_CA', 'T4_L7_CB'), patients, 1000),
      medicaid: over(plus('T4_L8_CA', 'T4_L8_CB'), patients, 1000),
      medicare: over(cell('T4_L9_CB'), patients, 1000),
      private: over(plus('T4_L11_CA', 'T4_L11_CB'), patients, 1000),
      oral: over(cell('T6A_L28_CB'), patients, 1000),
      depression: over(cell('T6A_L20A_CB'), patients, 1000),
      anxiety: over(cell('T6A_L20B_CB'), patients, 1000),
      bloodpressure: over(cell('T6A_L11_CB'), patients, 1000),
      diabetes: over(cell('T6A_L9_CB'), patients, 1000),
    },
  });
}
// The shares ClinX holds back itself, as [health center, measure]. From here on the second count treats them as hidden.
const heldBack = peerCenters().flatMap((c) => (c.heldBack ? [[c.key, c.heldBack] as const] : []));
const inSource = new Map(heldBack.map(([key, id]) => [key, mine.find((m) => m.key === key)!.figures[id]!]));
for (const [key, id] of heldBack) {
  const m = mine.find((x) => x.key === key)!;
  m.figures[id] = 'hidden';
  // The rule reads such a share only to the nearest 10 points.
  if (id === 'uninsured') m.bare = Math.round(m.bare * 10) / 10;
  if (id === 'medicaid') m.aid = Math.round(m.aid * 10) / 10;
}
const EDGE = 1e-12;
const within = (a: Mine, b: Mine, times: number): boolean => Math.max(a.patients, b.patients) / Math.min(a.patients, b.patients) <= times + EDGE;
const close = (a: Mine, b: Mine, gap: number): boolean => Math.abs(a.bare - b.bare) <= gap + EDGE && Math.abs(a.aid - b.aid) <= gap + EDGE;
const TESTS: Record<RuleId, (a: Mine, b: Mine) => boolean> = {
  page: (a, b) => a.setting === b.setting && within(a, b, 2) && close(a, b, 0.1),
  closer: (a, b) => a.setting === b.setting && within(a, b, 1.5) && close(a, b, 0.05),
  state: (a, b) => a.state === b.state && within(a, b, 2),
};
const lists = Object.fromEntries((Object.keys(TESTS) as RuleId[]).map((id) => [id, new Map(mine.map((a) => [a.key, mine.filter((b) => b.key !== a.key && TESTS[id](a, b))]))])) as Record<RuleId, Map<string, Mine[]>>;
/** A percentile by the straight line between neighbors, on printed figures, rounded half up. */
const percentile = (values: number[], p: number): number => {
  const v = [...values].sort((a, b) => a - b);
  const at = p * (v.length - 1);
  const under = v[Math.trunc(at)]!;
  const over = v[Math.min(Math.trunc(at) + 1, v.length - 1)]!;
  return Math.round(under + (at % 1) * (over - under));
};
const numbersOf = (rows: readonly Mine[], id: string): number[] => rows.map((r) => r.figures[id]!).filter((v): v is number => typeof v === 'number');
const placeOf = (key: string, rule: RuleId, id: string): string => {
  const own = mine.find((m) => m.key === key)!.figures[id]!;
  const values = numbersOf(lists[rule].get(key)!, id);
  if (typeof own !== 'number' || values.length < 10) return '';
  return own < percentile(values, 0.25) ? 'Below' : own > percentile(values, 0.75) ? 'Above' : 'Inside';
};
const word = (v: Cell): string | number => (v === 'hidden' ? 'withheld' : v === 'dash' ? 'none' : v);

describe('the rule', () => {
  it('reads every health center of the latest file, and only those', () => {
    expect(String(peersYear())).toBe(YEAR);
    expect(peerCenters().map((c) => c.key).sort()).toEqual(mine.map((m) => m.key).sort());
    expect(peerCenters().length).toBe(headers.size);
    for (const r of listRows()) expect(hasPeersPage(r.key)).toBe(lastYearOf(r.key) === peersYear());
  });
  it('gives the same peers as a second count, under each of the three rules', () => {
    for (const rule of RULES) for (const m of mine) expect(peersOf(m.key, rule.id).map((p) => p.key).sort(), `${m.key} ${rule.id}`).toEqual(lists[rule.id].get(m.key)!.map((p) => p.key).sort());
  });
  it('reaches as many health centers as the second count says', () => {
    for (const rule of RULES) {
      const sizes = [...lists[rule.id].values()].map((l) => l.length).sort((a, b) => a - b);
      const reach = reachOf(rule.id);
      expect([reach.enough, reach.few, reach.none]).toEqual([sizes.filter((n) => n > 9).length, sizes.filter((n) => n > 0 && n < 10).length, sizes.filter((n) => n === 0).length]);
      expect(reach.enough + reach.few + reach.none).toBe(mine.length);
      expect(reach.middle).toBe((sizes[(sizes.length - 1) >> 1]! + sizes[sizes.length >> 1]!) / 2);
    }
  });
  it('works in both directions and never makes a health center its own peer', () => {
    for (const rule of RULES)
      for (const c of peerCenters()) {
        const peers = peersOf(c.key, rule.id);
        expect(peers.some((p) => p.key === c.key)).toBe(false);
        for (const p of peers) expect(peersOf(p.key, rule.id).some((x) => x.key === c.key), `${c.key} and ${p.key}`).toBe(true);
      }
  });
  it('leaves out services, as the page says: some with no oral exam are matched with one where a fifth of patients or more had one', () => {
    const none = mine.filter((m) => m.figures['oral'] === 0 && lists.page.get(m.key)!.some((p) => Number(p.figures['oral']) >= 200));
    expect(none.length).toBeGreaterThan(50);
  });
  it('keeps its limits: exactly twice the patients and exactly ten points are inside, one more is outside', () => {
    const a = { ...peerCenters()[0]!, key: 'a', setting: 'Urban', patients: 1000, counted: { uninsured: 200, medicaid: 500 } };
    const b = (patients: number, uninsured: number, medicaid: number, setting = 'Urban') => ({ ...a, key: 'b', setting, patients, counted: { uninsured, medicaid } });
    const { peers } = ruleById('page');
    expect(peers(a, b(2000, 600, 1200))).toBe(true);
    expect(peers(a, b(2001, 600, 1200))).toBe(false);
    expect(peers(a, b(500, 50, 200))).toBe(true);
    expect(peers(a, b(499, 50, 200))).toBe(false);
    expect(peers(a, b(1000, 301, 500))).toBe(false);
    expect(peers(a, b(1000, 200, 399))).toBe(false);
    expect(peers(a, b(1000, 200, 500, 'Rural'))).toBe(false);
  });
  it('gives the same three counts if every hidden part of a count is taken at its most, 15 patients', () => {
    const page = reachOf('page');
    const most = reachAtMost();
    expect([most.reach.enough, most.reach.few, most.reach.none]).toEqual([page.enough, page.few, page.none]);
    const hidden = mine.filter((m) => m.parts.includes('hidden'));
    expect(peerCenters().filter(partWithheld).map((c) => c.key).sort()).toEqual(hidden.map((m) => m.key).sort());
  });
  it('then changes the lists the page says it changes, by as many names', () => {
    const full = mine.map((m) => ({ ...m, bare: m.bare + (15 * m.parts.slice(0, 2).filter((p) => p === 'hidden').length) / m.patients, aid: m.aid + (15 * m.parts.slice(2).filter((p) => p === 'hidden').length) / m.patients }));
    const moved = full
      .map((a) => {
        const now = full.filter((b) => b.key !== a.key && TESTS.page(a, b)).map((b) => b.key);
        const was = lists.page.get(a.key)!.map((b) => b.key);
        return now.filter((k) => !was.includes(k)).length + was.filter((k) => !now.includes(k)).length;
      })
      .filter((n) => n > 0);
    const { lists: changed, fewest, most } = reachAtMost();
    expect([changed, fewest, most]).toEqual([moved.length, Math.min(...moved), Math.max(...moved)]);
  });
  it('counts an empty insurance cell as none, at the health centers the page counts', () => {
    expect(peerCenters().filter((c) => c.emptyCell).map((c) => c.key).sort()).toEqual(mine.filter((m) => m.parts.includes('dash')).map((m) => m.key).sort());
  });
  it('can be set beside another rule only where both find ten or more peers, and holds every peer of the closer match', () => {
    for (const id of ['closer', 'state'] as const) expect(enoughUnder(id)).toBe(mine.filter((m) => lists.page.get(m.key)!.length > 9 && lists[id].get(m.key)!.length > 9).length);
    expect(isInside('closer')).toBe(mine.every((m) => lists.closer.get(m.key)!.every((p) => lists.page.get(m.key)!.includes(p))));
    expect(isInside('closer')).toBe(true);
    expect(isInside('state')).toBe(false);
  });
});

describe('the figures', () => {
  it('match a second reading, health center by health center', () => {
    for (const m of mine) {
      const { figures } = centerByKey(m.key);
      expect(Object.keys(figures)).toEqual(MEASURES.map((x) => x.id));
      for (const id of Object.keys(figures)) expect(figures[id], `${m.key} ${id}`).toBe(word(m.figures[id]!));
    }
  });
  it('are published for at least 95 in 100 health centers, from lines whose titles never changed', () => {
    for (const m of MEASURES) {
      expect(publishedBy(m)).toBe(numbersOf(mine, m.id).length);
      expect(publishedBy(m) / mine.length).toBeGreaterThanOrEqual(0.95);
    }
    for (const id of ['t3b_l8_cd', 't9e_l1g_ca', 't9e_l9_ca', 't4_l1_ca', 't4_l5_ca', 't4_l7_ca', 't4_l8_ca', 't4_l9_cb', 't4_l11_ca', 't4_l12_ca', 't6a_l9_cb', 't6a_l11_cb', 't6a_l20a_cb', 't6a_l20b_cb', 't6a_l28_cb']) {
      const titles = new Set(recordsSource().years.map((y) => linesOf(y).find((l) => l.uiid.toLowerCase() === id)!.lineTitle));
      expect([...titles], id).toHaveLength(1);
    }
  });
  it('leave out the tables HRSA withholds for about half of all health centers', () => {
    const whole = (prefix: string): number => mine.filter((m) => [...m.raw].filter(([id]) => id.startsWith(prefix)).every(([, v]) => v === '---')).length;
    expect(withheldTables()).toEqual({ 'Table 5': whole('T5_'), 'Table 8A': whole('T8A_'), 'Table 9D': whole('T9D_') });
    for (const m of MEASURES) expect(m.where).not.toMatch(/Table (?:5|8A|9D|6B|7)\b/);
  });
  it('say so where the poverty share stands for fewer than half of the patients', () => {
    const poverty = MEASURES.find((m) => m.id === 'poverty')!;
    const few = mine.filter((m) => typeof m.figures['poverty'] === 'number' && Number(m.raw.get('T4_L5_CA')) / m.patients > 0.5).map((m) => m.key);
    expect(few.length).toBeGreaterThan(0);
    expect(peerCenters().filter((c) => c.incomeOfFew).map((c) => c.key).sort()).toEqual([...few].sort());
    for (const c of peerCenters()) expect(outOf(c, poverty).endsWith('fewer than half of all patients here')).toBe(few.includes(c.key));
  });
  it('split the peers where the second count splits them, and place each figure the same', () => {
    for (const m of mine) {
      const peers = lists.page.get(m.key)!;
      for (const s of spotsOf(m.key)) {
        const values = numbersOf(peers, s.measure.id);
        const at = `${m.key} ${s.measure.id}`;
        expect([s.published, s.peers], at).toEqual([values.length, peers.length]);
        expect([s.low, s.high], at).toEqual(values.length < 10 ? [undefined, undefined] : [percentile(values, 0.25), percentile(values, 0.75)]);
        expect(s.place ?? '', at).toBe(placeOf(m.key, 'page', s.measure.id));
      }
    }
  });
  it('hold their place under the other rules as often as the second count says', () => {
    for (const rule of ['closer', 'state'] as const)
      for (const measures of [FREE_MEASURES, FREE_MEASURES.filter((x) => x.id === 'base')]) {
        const pairs = mine.flatMap((m) => measures.map((x) => [placeOf(m.key, 'page', x.id), placeOf(m.key, rule, x.id)] as const)).filter(([a, b]) => a && b);
        expect(shiftOf(rule, measures)).toEqual({ both: pairs.length, same: pairs.filter(([a, b]) => a === b).length, crossed: pairs.filter(([a, b]) => a !== b && a !== 'Inside' && b !== 'Inside').length });
      }
  });
  it('are rounded once, half up, and printed in plain units', () => {
    expect([tenths(1, 2000), tenths(1, 2001), tenths(1, 8), tenths(3, 3)]).toEqual([1, 0, 125, 1000]);
    expect(quarter([1, 2, 3, 4], 1)).toBe(2);
    expect(quarter([10, 20, 30, 40, 50], 3)).toBe(40);
    expect([shown(26253, 'money'), shown(156, 'share'), shown(12, 'sites'), shown('withheld', 'share'), shown('none', 'money')]).toEqual(['$262.53', '15.6%', '12', 'Withheld', 'No entry']);
  });
});

describe('what HRSA withholds', () => {
  const holds = (m: Mine, ids: string[]): boolean => ids.some((id) => m.raw.get(id) === null || /^-{2,3}$/.test(m.raw.get(id)!));
  const USED: Record<string, string[]> = {
    base: ['T9E_L1G_CA'], nonfederal: ['T9E_L9_CA'], children: ['T4_L12_CA'], poverty: ['T4_L1_CA', 'T4_L5_CA'], uninsured: ['T4_L7_CA', 'T4_L7_CB'], medicaid: ['T4_L8_CA', 'T4_L8_CB'], medicare: ['T4_L9_CB'],
    private: ['T4_L11_CA', 'T4_L11_CB'], oral: ['T6A_L28_CB'], depression: ['T6A_L20A_CB'], anxiety: ['T6A_L20B_CB'], bloodpressure: ['T6A_L11_CB'], diabetes: ['T6A_L9_CB'],
  };
  it('is never given a number: the mark is all the copy holds, and a figure with a withheld part has none', () => {
    expect(readFigure('--', 'x')).toBe('withheld');
    expect(readFigure('---', 'x')).toBe('withheld');
    expect(readFigure(null, 'x')).toBe('withheld');
    expect(readFigure('-', 'x')).toBe('none');
    expect(() => readFigure('<16', 'x')).toThrow();
    expect(() => readFigure(undefined, 'x')).toThrow();
    expect(addUp([500, 'withheld'])).toBe('withheld');
    expect(addUp([500, 'none'])).toBe(500);
    let seen = 0;
    for (const m of mine)
      for (const [id, cells] of Object.entries(USED)) {
        if (!holds(m, cells)) continue;
        const own = centerByKey(m.key).figures[id]!;
        expect(isNumber(own), `${m.key} ${id}`).toBe(false);
        seen += 1;
      }
    expect(seen).toBeGreaterThan(100);
  });
  it('cannot be worked out from a middle half: it is the same with the health centers that lack the figure taken away', () => {
    for (const c of peerCenters()) {
      const peers = peersOf(c.key);
      for (const s of spotsOf(c.key)) {
        const open = peers.filter((p) => isNumber(p.figures[s.measure.id]!));
        if (open.length === peers.length) continue;
        const again = spotOf(c, open, s.measure);
        expect([again.low, again.high, again.place, again.published]).toEqual([s.low, s.high, s.place, s.published]);
      }
    }
  });
  it('shows no middle half and no place where fewer than ten peers published the figure', () => {
    expect(ENOUGH).toBe(10);
    let short = 0;
    for (const c of peerCenters())
      for (const s of spotsOf(c.key)) {
        if (s.published >= 10) expect(s.low! <= s.high!).toBe(true);
        else {
          short += 1;
          expect([s.low, s.high, s.place]).toEqual([undefined, undefined, undefined]);
        }
      }
    expect(short).toBeGreaterThan(0);
  });
  it('leaves no count of 1 to 15 patients behind any share: every published count used is zero or 16 or more', () => {
    for (const m of mine)
      for (const [id, cells] of Object.entries(USED)) {
        if (id === 'base' || id === 'nonfederal') continue;
        for (const cell of cells) {
          const v = m.raw.get(cell);
          if (v && /^\d/.test(v)) expect(Number(v) === 0 || Number(v) > 15, `${m.key} ${cell}`).toBe(true);
        }
      }
  });
});

describe('what ClinX holds back', () => {
  it('is one insurance share that HRSA publishes, at ten health centers at most', () => {
    expect(heldBack.length).toBeGreaterThan(0);
    expect(heldBack.length).toBeLessThanOrEqual(10);
    for (const [key, id] of heldBack) {
      expect(['private', 'medicare', 'medicaid', 'uninsured']).toContain(id);
      expect(typeof inSource.get(key)).toBe('number');
      expect(['uninsured', 'medicaid', 'medicare', 'private'].filter((x) => x !== id && centerByKey(key).figures[x] === 'withheld').length).toBeGreaterThan(0);
    }
  });
  it('is Withheld on the page and in the file, has no place, and is in no middle half', () => {
    const rows = parseCsv(peerFile('centers.csv'));
    for (const [key, id] of heldBack) {
      const spot = spotsOf(key).find((s) => s.measure.id === id)!;
      expect([shown(spot.own, 'share'), spot.place]).toEqual(['Withheld', undefined]);
      const row = rows.find((r) => r['health_center'] === key)!;
      expect([row[spot.measure.column], row[`${spot.measure.column}_place`]]).toEqual(['withheld', '']);
      for (const p of peersOf(key)) expect(spotsOf(p.key).find((s) => s.measure.id === id)!.published).toBe(peersOf(p.key).filter((x) => isNumber(x.figures[id]!)).length);
    }
  });
  it('is not pointed out: every page has the one line on what Withheld means, and none asks which shares ClinX withheld', () => {
    const line = 'Withheld means that HRSA hides a count of 1 to 15 patients, or that ClinX withholds a share beside one.';
    expect(centerPage.match(/^ *<li>Withheld means .*$/m)![0]).toContain(line);
    for (const page of [centerPage, peersList]) expect(page).not.toMatch(/heldBack|partWithheld|held back|hold back/);
    expect(mainPage.match(/heldBack/g)).toHaveLength(1);
    expect(Object.keys(parseCsv(peerFile('centers.csv'))[0]!).join(' ')).not.toMatch(/held|hidden|clinx/i);
  });

  // What a reader has: the file, the figures on the pages (the same ones) and the lists of names.
  type Row = Record<string, string>;
  const file = parseCsv(peerFile('centers.csv')) as Row[];
  const FOUR = ['uninsured_percent', 'medicaid_percent', 'adults_with_medicare_percent', 'private_insurance_percent'];
  const TWO = ['uninsured_counted_by_rule', 'medicaid_counted_by_rule'];
  const digits = (v: string): boolean => /^[\d.]+$/.test(v);
  const people = (r: Row): number => Number(r['patients']);
  const floor = (r: Row, column: string): number => (digits(r[column]!) ? Math.max(0, Math.ceil(((Number(r[column]) - 0.05) / 100) * people(r) - EDGE)) : 0);
  const given = file.filter((r) => TWO.every((x) => digits(r[x]!)));
  const names = (id: RuleId, key: string): Set<string> => new Set(peersOf(key, id).map((p) => p.key));
  /** True when all of 1 to 15 stays possible for each count the row marks as withheld. */
  const staysOpen = (r: Row): boolean => {
    const all = people(r);
    const beside = given
      .filter((b) => b['health_center'] !== r['health_center'] && b['setting'] === r['setting'])
      .map((b) => ({ key: b['health_center']!, times: Math.max(all, people(b)) / Math.min(all, people(b)), shares: TWO.map((x) => Number(b[x]) / people(b)) }))
      .filter((b) => b.times <= 2 + EDGE);
    const [listed, closer] = [names('page', r['health_center']!), names('closer', r['health_center']!)];
    const coarse = ['uninsured', 'medicaid'].map((id) => heldBack.some(([key, held]) => key === r['health_center'] && held === id && r[`${id}_counted_by_rule`] === 'withheld'));
    const fits = (...counts: number[]): boolean =>
      beside.every((b) => {
        const gap = Math.max(...counts.map((n, i) => Math.abs((coarse[i] ? Math.round((10 * n) / all) / 10 : n / all) - b.shares[i]!)));
        return gap <= 0.1 + EDGE === listed.has(b.key) && (b.times <= 1.5 + EDGE && gap <= 0.05 + EDGE) === closer.has(b.key);
      });
    const [first, second] = TWO.map((x) => (digits(r[x]!) ? Number(r[x]) : undefined));
    let least = -1;
    for (let sum = 0; least < 0 && sum <= all; sum += 1)
      for (let a = first ?? 0; least < 0 && a <= (first ?? sum); a += 1) if (sum >= a && (second ?? sum - a) === sum - a && fits(a, sum - a)) least = sum;
    if (least < 0) throw new Error(`${r['health_center']}: the lists fit no count`);
    const gone = FOUR.filter((x) => r[x] === 'withheld').length;
    const room = all - least - floor(r, FOUR[2]!) - floor(r, FOUR[3]!) - (gone - 1);
    return room >= 15 && (r[FOUR[2]!] !== 'withheld' || all - floor(r, 'children_percent') >= 15);
  };
  it('leaves every hidden insurance count as open as HRSA’s mark does, for a reader of the file, the pages and the lists', () => {
    expect(file).toHaveLength(mine.length);
    const marked = file.filter((r) => FOUR.some((x) => r[x] === 'withheld'));
    expect(marked.length).toBeGreaterThan(50);
    expect(marked.filter((r) => !staysOpen(r)).map((r) => r['health_center'])).toEqual([]);
  });
  it('is held back only where it is needed', () => {
    for (const [key, id] of heldBack) {
      const measure = MEASURES.find((m) => m.id === id)!;
      const back = { ...file.find((r) => r['health_center'] === key)!, [measure.column]: (Number(inSource.get(key)) / 10).toFixed(1) };
      if (measure.inRule) back[`${id}_counted_by_rule`] = String(centerByKey(key).counted[id as 'uninsured' | 'medicaid']);
      expect(staysOpen(back), key).toBe(false);
    }
  });
});

describe('the download', () => {
  const rows = parseCsv(peerFile('centers.csv'));
  it('has one row for each health center, with the numbers of the pages', () => {
    expect(PEER_FILES.map((f) => f.name)).toEqual(['centers.csv']);
    expect(rows.map((r) => r['health_center'])).toEqual(peerCenters().map((c) => c.key));
    for (const r of rows) {
      const key = r['health_center']!;
      expect([r['peers'], r['peers_closer_match'], r['peers_same_state']].map(Number)).toEqual([lists.page.get(key)!.length, lists.closer.get(key)!.length, lists.state.get(key)!.length]);
      expect(r['peers_url']).toBe(`https://clinx.org${peersCenterPath(key)}`);
      for (const s of spotsOf(key)) {
        const { column, unit } = s.measure;
        const [own, low, high] = [r[column]!, r[`${column}_peers_25th`]!, r[`${column}_peers_75th`]!];
        const scale = unit === 'money' ? 100 : unit === 'share' ? 10 : 1;
        expect(isNumber(s.own) ? Math.round(Number(own) * scale) : own).toBe(isNumber(s.own) ? s.own : s.own === 'none' ? 'no entry' : 'withheld');
        expect([low, high].map((v) => (v === '' ? undefined : Math.round(Number(v) * scale)))).toEqual([s.low, s.high]);
        expect(r[`${column}_place`]).toBe(s.place?.toLowerCase() ?? '');
      }
    }
  });
  it('gives no count the rule used where HRSA hides a part of it', () => {
    let marked = 0;
    for (const r of rows) {
      const { parts } = mine.find((m) => m.key === r['health_center'])!;
      const counts = [parts.slice(0, 2), parts.slice(2)];
      ['uninsured_counted_by_rule', 'medicaid_counted_by_rule'].forEach((column, i) => {
        const hidden = counts[i]!.includes('hidden') || heldBack.some(([key, id]) => key === r['health_center'] && column.startsWith(id));
        if (hidden) expect(r[column], `${r['health_center']} ${column}`).toBe('withheld');
        else expect(r[column], `${r['health_center']} ${column}`).toMatch(/^\d+$/);
      });
      if (parts.includes('hidden')) marked += 1;
    }
    expect(marked).toBe(peerCenters().filter(partWithheld).length);
    expect(marked).toBeGreaterThan(0);
  });
  it('is enough to find the peers again, among the health centers whose counts it gives', () => {
    const open = rows.filter((r) => r['uninsured_counted_by_rule'] !== 'withheld' && r['medicaid_counted_by_rule'] !== 'withheld');
    const from = open.map((r) => ({ key: r['health_center']!, row: { state: r['state']! }, setting: r['setting']!, patients: Number(r['patients']), counted: { uninsured: Number(r['uninsured_counted_by_rule']), medicaid: Number(r['medicaid_counted_by_rule']) } }));
    const again = matchAll(from as unknown as Parameters<typeof matchAll>[0], ruleById('page'));
    const given = new Set(open.map((r) => r['health_center']!));
    for (const r of open) expect(again.get(r['health_center']!)!.length).toBe(lists.page.get(r['health_center']!)!.filter((p) => given.has(p.key)).length);
  });
  it('holds no rank, grade or score', () => {
    expect(Object.keys(rows[0]!).join(' ')).not.toMatch(/rank|grade|score|decile|quintile/);
  });
});

describe('the list a reader saves', () => {
  it('is quoted where it has to be, keeps numbers plain, and runs no formula', () => {
    expect([figure('12,345'), figure('1,234,567'), figure('15.6%'), figure('Smith, 12')]).toEqual(['12345', '1234567', '15.6%', 'Smith, 12']);
    expect(csvText([['Name', 'City'], ['A, "B" Clinic', 'Añasco'], ['=SUM(A1)', '-5'], ['-x', '@y']])).toBe('\uFEFFName,City\r\n"A, ""B"" Clinic",Añasco\r\n\'=SUM(A1),-5\r\n\'-x,\'@y\r\n');
    expect(csvText([['-2+3+cmd|x', '-5', '-12.5%', '-1,204.50', '-5-1', '\r=1+1']])).toBe('\uFEFF\'-2+3+cmd|x,-5,-12.5%,"-1,204.50",\'-5-1,"\'\r=1+1"\r\n');
  });
  it('is made in the browser from the table: nothing is fetched or sent, and without scripts the button is not drawn', () => {
    expect(saver).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|localStorage|innerHTML/);
    expect(peersList).toMatch(/<button[^>]*data-save-table="peers-table"[^>]*hidden>/);
    expect(peersList).toContain('id="peers-table"');
  });
});

describe('the pages', () => {
  it('type no figure of their own', () => {
    for (const page of [mainPage, centerPage, peersList]) {
      const words = page.slice(page.indexOf('\n---\n', 4)).replace(/\{[^{}]*\}/g, ' ');
      expect(words).not.toMatch(/\b(?:1,356|1,199|144|645|675|693|20\d\d)\b/);
      expect(page).not.toMatch(/style=|<style|set:html|is:inline|—/);
    }
  });
  it('say that no one is ranked, and use no word of praise or blame for a place', () => {
    expect(mainPage).toContain('It does not say who does better.');
    expect(centerPage).toContain('It does not say who does better.');
    for (const page of [mainPage, centerPage, peersList]) expect(page).not.toMatch(/\bfair/i);
    for (const page of [mainPage, centerPage]) expect(page.replace(/\/\*[\s\S]*?\*\/|<\/?strong>/g, '')).not.toMatch(/\b(?:highest|lowest|worst|outperform|underperform|poor|excellent|strong|weak)\b/i);
  });
  it('has an address of its own for every health center, and each is named once', () => {
    const paths = peerCenters().map((c) => peersCenterPath(c.key));
    expect(new Set(paths).size).toBe(mine.length);
    for (const p of paths) expect(p).toMatch(/^\/health-centers\/peers\/[a-z0-9-]+\/$/);
  });
});
