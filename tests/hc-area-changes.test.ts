import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { tableProblems } from '../scripts/hc/area-sites.mjs';
import {
  CARE, CHANGE_FILES, aboveOwn, bonusAreas, bonusCounties, bonusSites, byCare, byState, cannotTell, careList, careWords, centers, centersInside, changeFile, couldEnd, countyChanges, countyStates, coveredFor, goneFor, has, holdsAll, inside, markChanges, markedSites, markedUpdatedAfter,
  movingAreas, nothingElse, physicianSites, stillPrimary, ownWithdrawn, proposedDesignations, sitesIndex, withSites, withdrawalDay, withdrawnOn, withdrawnUnmarked, withoutAll, withoutCounty, type Care,
} from '../src/lib/hc-area-changes';
import { parseCsv } from '../src/lib/csv';
import changesPage from '../src/pages/health-centers/shortage-areas/changes/index.astro?raw';
import library from '../src/lib/hc-area-changes.ts?raw';

vi.setConfig({ testTimeout: 60_000 });

// The second count. It shares no code with src/lib/hc-area-changes.ts: it adds up the file of each state, which
// scripts/hc/areas.mjs writes apart from the national tables, and reads the counted files line by line.
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'health-centers');
type Row = Record<string, string>;
const states = readdirSync(join(root, 'areas', 'states')).map((f) => JSON.parse(readFileSync(join(root, 'areas', 'states', f), 'utf8')) as { proposed: Row[]; recent: Row[]; counts: { designations: Record<string, Record<string, { designations: number }>> } });
const inFile = (name: string): Row[] => {
  // A small reader of its own: every field of these files is plain or in double quotes, and none holds a line break.
  const [head, ...lines] = readFileSync(join(root, 'area-sites', name), 'utf8').trimEnd().split('\n').map((line) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^",]*))/g)].map((m) => (m[1] ?? m[2] ?? '').replaceAll('""', '"')));
  return lines.map((cells) => Object.fromEntries(head!.map((h, i) => [h, cells[i]!])));
};
const isArea = (r: Row): boolean => r['file'] === 'hpsa' && /geographic|population/i.test(r['designation_type']!);
const isCenter = (r: Row): boolean => r['file'] === 'hpsa' && /federally qualified health center/i.test(r['designation_type']!);
const proposed = states.flatMap((s) => s.proposed);
const withdrawn = states.flatMap((s) => s.recent).filter((r) => r['event'] === 'withdrawn');
const once = (rows: readonly Row[]): Map<string, Row> => new Map(rows.map((r) => [r['key']!, r]));
const areasProposed = once(proposed.filter(isArea));
const areasWithdrawn = once(withdrawn.filter(isArea));

describe('the areas', () => {
  it('match a second count from the file of each state, by kind of care', () => {
    for (const c of byCare()) {
      const of = (rows: Map<string, Row>): number => [...rows.values()].filter((r) => c.care === 'all' || r['discipline'] === c.care).length;
      expect([c.proposed, c.withdrawn], c.care).toEqual([of(areasProposed), of(areasWithdrawn)]);
      const twins = (status: string): number => inFile('areas.csv').filter((a) => a['status'] === status && a['same_area_in_force'] !== '' && (c.care === 'all' || a['discipline'] === c.care)).length;
      expect([c.proposedSame, c.withdrawnSame], c.care).toEqual([twins('Proposed For Withdrawal'), twins('Withdrawn')]);
    }
    expect(bonusAreas()).toBe([...areasProposed.values()].filter((r) => /geographic/i.test(r['designation_type']!) && r['discipline'] !== 'DH').length);
  });
  it('are part of every designation HRSA marks proposed, which the counts by state add up to', () => {
    const counted = states.reduce((t, s) => t + ['hpsa-pc', 'hpsa-dh', 'hpsa-mh'].reduce((n, k) => n + s.counts.designations[k]!['Proposed For Withdrawal']!.designations, 0), 0);
    expect(proposedDesignations()).toBe(counted);
  });
  it('name one withdrawal day only when every area carries it', () => {
    const days = new Set([...areasWithdrawn.values()].map((r) => r['event_date_iso']));
    expect(withdrawalDay()).toBe(days.size === 1 ? [...days][0] : '');
  });
  // Read as plain text: the lines of the changes to the day of the file whose status field goes from the one word to the other.
  const moved = (before: string, after: string): string[] => readFileSync(join(root, 'areas', 'changes.csv'), 'utf8').split('\n').filter((l) => l.split(',')[1] === sitesIndex().snapshot_day && l.split(',')[2] === 'hpsa' && l.endsWith(`,status,${before},${after}`));
  it('lost or got the mark only where the last two copies of the file say so', () => {
    const got = [moved('Designated', 'Proposed For Withdrawal'), moved('Withdrawn', 'Proposed For Withdrawal'), moved('', 'Proposed For Withdrawal')].flat();
    const lost = moved('Proposed For Withdrawal', 'Designated');
    expect([markChanges().back, markChanges().marked]).toEqual([lost.length, got.length]);
    expect([...lost, ...got].every((l) => l.startsWith(`${markChanges().from},`))).toBe(true);
  });
  it('were last updated after September 2025 as often as the file of each state says', () => {
    const months = [...once(proposed.filter((r) => r['file'] === 'hpsa')).values()].map((r) => r['last_update_date_as_published']!.split('/'));
    expect(months).toHaveLength(proposedDesignations());
    expect(markedUpdatedAfter('2025-09-30')).toBe(months.filter(([m, , y]) => Number(y) > 2025 || (y === '2025' && Number(m) > 9)).length);
  });
  it('withdrawn on the day of a notice, and the same area now, match the files', () => {
    for (const on of new Set([...areasWithdrawn.values()].map((r) => r['event_date_iso']!))) {
      const keys = [...areasWithdrawn.values()].filter((r) => r['event_date_iso'] === on).map((r) => r['key']);
      const now = inFile('areas.csv').filter((a) => a['status'] === 'Withdrawn' && keys.includes(a['key']) && a['same_area_in_force'] !== '');
      expect(withdrawnOn(on), on).toEqual({ all: keys.length, same: now.length });
    }
    expect(withdrawnOn('2020-01-01')).toEqual({ all: 0, same: 0 });
  });
  it('are never called replaced by themselves', () => {
    for (const a of movingAreas()) if (a.sameArea !== '') { expect(a.sameArea).not.toBe(a.key); expect(a.sameArea.slice(0, 2)).toBe(a.care); }
  });
});

describe('the health centers', () => {
  const rows = inFile('centers.csv');
  it('match a second count of the ones with a designation of their own in all three kinds of care', () => {
    expect(centers()).toHaveLength(rows.length);
    expect(sitesIndex().health_centers).toBe(rows.length);
    expect(centers().filter(holdsAll)).toHaveLength(rows.filter((r) => [r['own_pc'], r['own_dh'], r['own_mh']].join() === 'Designated,Designated,Designated').length);
    expect(withoutAll().length + centers().filter(holdsAll).length).toBe(rows.length);
    expect(rows.reduce((t, r) => t + Number(r['sites']), 0)).toBe(sitesIndex().sites);
  });
  it('have no own designation proposed that the index does not count', () => {
    expect(proposed.filter(isCenter)).toHaveLength(sitesIndex().own_designations['Proposed For Withdrawal']);
  });
  it('whose own was withdrawn are the ones in the file of each state, with every kind of care', () => {
    const own = once(withdrawn.filter(isCenter));
    expect(own.size).toBe(sitesIndex().own_designations_withdrawn_in_window);
    expect(ownWithdrawn().reduce((t, g) => t + g.care.length, 0)).toBe(own.size);
    const names = [...new Set([...own.values()].map((r) => r['name']))].sort();
    expect(ownWithdrawn().map((g) => g.name).sort()).toEqual(names);
    const listed = new Map(rows.map((r) => [r['organization_id'], r]));
    for (const g of ownWithdrawn()) expect(g.sites, g.name).toBe(Number(listed.get(g.id)?.['sites'] ?? 0));
  });
});

describe('the health centers withdrawn with no mark before it', () => {
  it('are the ones the file before still showed as Designated', () => {
    const lines = readFileSync(join(root, 'areas', 'changes.csv'), 'utf8').split('\n').filter((l) => l.split(',')[1] === sitesIndex().snapshot_day && l.endsWith(',status,Designated,Withdrawn'));
    const keys = new Set(lines.map((l) => l.split(',')[3]));
    const names = new Set([...once(withdrawn.filter(isCenter)).values()].filter((r) => keys.has(r['key'])).map((r) => r['name']));
    expect(withdrawnUnmarked().map((g) => g.name).sort()).toEqual([...names].sort());
    for (const g of withdrawnUnmarked()) expect(g.on > markChanges().from, g.name).toBe(true);
  });
});

describe('the counties', () => {
  const places = new Map(inFile('counties.csv').map((r) => [`${r['county']}, ${r['state']}`, r]));
  const naming = (rows: Map<string, Row>, place: string, care: Care): number => [...rows.values()].filter((r) => r['discipline'] === care && r['counties']!.split(';').includes(place)).length;
  it('match a second count, county by county', () => {
    for (const c of countyChanges()) {
      const place = `${c.county}, ${c.state}`;
      for (const k of CARE) expect([c.proposed[k], c.withdrawn[k]], `${place} ${k}`).toEqual([naming(areasProposed, place, k), naming(areasWithdrawn, place, k)]);
      expect(c.sites, place).toBe(Number(places.get(place)!['sites']));
    }
  });
  it('are every one a change names, but for the state whose names do not match', () => {
    const named = new Set([...areasProposed.values(), ...areasWithdrawn.values()].flatMap((r) => r['counties']!.split(';')).filter((p) => p !== '' && p !== 'Not Determined' && !p.endsWith(', CT')));
    expect(countyChanges()).toHaveLength(named.size);
  });
  it('would have none left only where HRSA marks no area Designated', () => {
    let left = 0;
    for (const c of withSites().filter((x) => has(x, 'proposed'))) {
      const place = places.get(`${c.county}, ${c.state}`)!;
      const none = CARE.filter((k) => c.proposed[k] > 0 && place[`designated_${k.toLowerCase()}`] === '0');
      expect(nothingElse(c), c.county).toEqual(none);
      if (none.length > 0) left++;
      expect(goneFor(c).every((k) => c.withdrawn[k] > 0 && c.designated[k] === 0)).toBe(true);
    }
    expect(left).toBeGreaterThan(0);
  });
  it('lost an area Medicare pays its bonus in, and have none now, as often as the file of each state says', () => {
    // Counted from the other side: from each county with a site to the withdrawn geographic areas that name it.
    const pays = [...areasWithdrawn.values()].filter((r) => /geographic/i.test(r['designation_type']!) && ['PC', 'MH'].includes(r['discipline']!));
    let some = 0;
    let none = 0;
    let still = 0;
    for (const [place, r] of places) {
      if (r['sites'] === '0') continue;
      const care = new Set(pays.filter((a) => a['counties']!.split(';').map((c) => c.trim()).includes(place)).map((a) => a['discipline']!));
      if (care.size === 0) continue;
      some++;
      if ((care.has('PC') && r['geographic_pc'] === '0') || (care.has('MH') && r['geographic_mh'] === '0')) none++;
      if (care.has('MH') && r['geographic_mh'] === '0' && r['geographic_pc'] !== '0') still++;
    }
    expect([bonusCounties().withdrawn.length, bonusCounties().noneNow.length]).toEqual([some, none]);
    expect(stillPrimary().length).toBe(still);
    expect(some).toBeGreaterThanOrEqual(none);
  });
  it('never have more geographic areas designated than areas', () => {
    for (const c of countyChanges()) for (const k of ['PC', 'MH'] as const) expect(c.geographic[k] <= c.designated[k] && c.geographicWithdrawn[k] <= c.withdrawn[k], `${c.county}, ${c.state}`).toBe(true);
  });
  it('are offered by state in the filter, each with a row', () => {
    expect(countyStates().map((s) => s.value).sort()).toEqual([...new Set(withSites().map((c) => c.state))].sort());
  });
});

describe('the sites in a marked area', () => {
  // Counted from the county's side: the areas of each state's file that are whole counties, the sites counties.csv
  // gives those counties, and the scores of the two designations, read apart from sites.csv.
  const wholeKeys = new Set(inFile('areas.csv').filter((a) => a['status'] === 'Proposed For Withdrawal' && a['whole_counties'] === 'yes').map((a) => a['key']!));
  const score = new Map<string, number>();
  for (const r of areasProposed.values()) {
    if (!wholeKeys.has(r['key']!)) continue;
    for (const place of new Set(r['counties']!.split(';').map((p) => p.trim()))) score.set(`${place}|${r['discipline']}`, Math.max(score.get(`${place}|${r['discipline']}`) ?? -1, Number(r['score'])));
  }
  const sitesOf = new Map(inFile('counties.csv').map((r) => [`${r['county']}, ${r['state']}`, Number(r['sites'])]));
  const covered = new Set([...score.keys()].map((k) => k.split('|')[0]!).filter((p) => (sitesOf.get(p) ?? 0) > 0));
  const sum = (places: Iterable<string>): number => [...places].reduce((t, p) => t + (sitesOf.get(p) ?? 0), 0);
  const lines = inFile('sites.csv');
  const own = new Map(inFile('centers.csv').map((r) => [r['organization_id']!, r]));

  it('match a second count from the counties, for the country, each kind of care and each state', () => {
    expect(inside().sites).toBe(sum(covered));
    expect(new Set(lines.map((r) => r['site'])).size).toBe(sum(covered));
    for (const k of CARE) expect(markedSites().filter((s) => s.care === k), k).toHaveLength(sum([...covered].filter((p) => score.has(`${p}|${k}`))));
    for (const s of byState()) expect(s.inside.sites, s.state).toBe(sum([...covered].filter((p) => p.endsWith(`, ${s.state}`))));
    expect(byState().reduce((t, s) => t + s.inside.sites, 0)).toBe(inside().sites);
    expect(withSites().filter((c) => coveredFor(c).length > 0)).toHaveLength(covered.size);
  });
  it('are counted apart where the marked area is for physicians, and where it is a kind Medicare pays its bonus in', () => {
    const places = (holds: (r: Row) => boolean): string[] => [...new Set([...areasProposed.values()].filter((r) => wholeKeys.has(r['key']!) && r['discipline'] !== 'DH' && holds(r)).flatMap((r) => r['counties']!.split(';').map((p) => p.trim())))];
    const physician = places(() => true);
    const geographic = places((r) => /geographic/i.test(r['designation_type']!));
    expect([physicianSites(), bonusSites()]).toEqual([sum(physician), sum(geographic)]);
    for (const { state } of byState()) expect([physicianSites(state), bonusSites(state)], state).toEqual([physician, geographic].map((list) => sum(list.filter((p) => p.endsWith(`, ${state}`)))));
  });
  it('say what a withdrawal could end only where an area of that kind covers a site', () => {
    for (const { state, inside: { sites } } of byState()) {
      expect(couldEnd(state).includes('visa waiver'), state).toBe(physicianSites(state) > 0);
      expect(couldEnd(state).includes('bonus'), state).toBe(bonusSites(state) > 0);
      if (physicianSites(state) < sites && physicianSites(state) > 0) expect(couldEnd(state), state).toMatch(new RegExp(`^At ${physicianSites(state)} of the sites, `));
    }
  });
  it('carry the score of the area and of the health center that the two files give', () => {
    const above = new Set<string>();
    const aboveCenters = new Set<string>();
    let without = 0;
    for (const r of lines) {
      const area = score.get(`${r['county']}, ${r['state']}|${r['discipline']}`)!;
      expect(Number(r['area_score']), r['site']).toBe(area);
      const center = own.get(r['organization_id']!)!;
      const k = r['discipline']!.toLowerCase();
      if (center[`own_${k}`] !== 'Designated') without++;
      else if (area > Number(center[`own_${k}_score`])) { above.add(r['site']!); aboveCenters.add(r['organization_id']!); }
    }
    expect([inside().withoutOwn, inside().above, inside().aboveCenters]).toEqual([without, above.size, aboveCenters.size]);
    expect(inside().aboveElsewhere).toBeLessThanOrEqual(above.size);
  });
  it('are apart from the sites the files cannot place, and the rest are in counties no marked area names', () => {
    const named = new Set([...areasProposed.values()].flatMap((r) => r['counties']!.split(';').map((p) => p.trim())));
    const free = [...sitesOf].filter(([p]) => !named.has(p)).reduce((t, [, n]) => t + n, 0);
    const left = Object.values(sitesIndex().sites_in_states_not_matched).reduce((t, n) => t + n, 0);
    const noCounty = sitesIndex().sites_not_matched_to_a_county - left;
    expect(inside().sites + cannotTell() + noCounty + free).toBe(sitesIndex().sites);
    expect(byState().reduce((t, s) => t + s.unknown, 0)).toBe(cannotTell());
  });
  it('add up by state to every marked designation', () => {
    expect(byState().reduce((t, s) => t + s.all, 0)).toBe(proposedDesignations());
    for (const s of states) for (const r of s.proposed.filter((x) => x['file'] === 'hpsa')) expect(byState().some((b) => b.state === r['state']), r['key']).toBe(true);
  });
  it('are listed for their state once, under their health center and county', () => {
    for (const { state } of byState()) {
      const rows = centersInside(state);
      expect(rows.reduce((t, r) => t + r.sites.length, 0), state).toBe(inside(state).sites);
      expect(new Set(rows.flatMap((r) => (r.above.length > 0 ? [r.center.id] : []))).size, state).toBe(inside(state).aboveCenters);
    }
  });
  it('leave out a state only where HRSA gives no county for some of its areas, and none of its marked areas is whole counties', () => {
    for (const st of sitesIndex().states_not_matched) {
      const areas = [...areasProposed.values()].filter((r) => r['state'] === st);
      expect(withoutCounty(st)).toEqual({ all: areas.length, none: areas.filter((r) => ['', 'Not Determined'].includes(r['counties']!.trim())).length });
      expect(withoutCounty(st).none).toBeGreaterThan(0);
      expect(movingAreas().filter((a) => a.move === 'proposed' && a.state === st && a.wholeCounties)).toEqual([]);
    }
  });
  it('compare scores only where both exist', () => {
    const one = markedSites()[0]!;
    expect(aboveOwn({ ...one, areaScore: 15, ownScore: 14 })).toBe(true);
    expect(aboveOwn({ ...one, areaScore: 15, ownScore: 15 })).toBe(false);
    expect(aboveOwn({ ...one, areaScore: 15, ownScore: null })).toBe(false);
  });
});

describe('the files and the words', () => {
  it('hold a row for each row of the page', () => {
    const lines = (name: string): Row[] => parseCsv(changeFile(name));
    expect(CHANGE_FILES.map((f) => f.name)).toEqual(['counties.csv', 'areas.csv', 'sites.csv', 'centers.csv', 'own-withdrawn.csv']);
    expect(lines('sites.csv')).toHaveLength(markedSites().length);
    expect(lines('counties.csv')).toHaveLength(countyChanges().length);
    expect(lines('counties.csv').filter((r) => r['health_center_sites'] !== '0')).toHaveLength(withSites().length);
    expect(lines('counties.csv').map((r) => [r['designated_geographic_pc'], r['designated_geographic_mh']].join())).toEqual(
      lines('counties.csv').map((r) => inFile('counties.csv').find((c) => c['county'] === r['county'] && c['state'] === r['state'])!).map((c) => [c['geographic_pc'], c['geographic_mh']].join()),
    );
    expect(lines('areas.csv')).toHaveLength(movingAreas().length);
    expect(lines('centers.csv')).toHaveLength(centers().length);
    // A site's name may hold an @ ("Health Center @ Middle School"), so an email address is told by its ending.
    for (const f of CHANGE_FILES) expect(changeFile(f.name), f.name).not.toMatch(/[\w.%+-]+@[\w-]+\.[a-z]{2,}|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b|https?:/i);
  });
  it('say a list of kinds of care in words', () => {
    expect(careWords({ PC: 2, DH: 0, MH: 1 })).toBe('Primary care 2, mental health 1');
    expect(careWords({ PC: 0, DH: 0, MH: 0 })).toBe('None');
    expect(careList(['DH', 'MH'])).toBe('Dental health, mental health');
    expect(careList([])).toBe('None');
  });
  it('type no figure: every number of the page comes from the files, a law or a notice', () => {
    const words = changesPage.slice(changesPage.lastIndexOf('---\n')).replace(/\{[^{}]*\}/g, '').replace(/href="[^"]*"/g, '');
    expect(words.match(/\b\d{3,}\b/g)?.filter((n) => !['330', '365', '2018', '2021', '2023', '2024', '2025', '2026', '2027', '254', '42725'].includes(n)) ?? []).toEqual([]);
    for (const text of [changesPage, library]) expect(text).not.toMatch(/\b(?:highest|lowest|worst|best)\b|—|\btop\s/i);
    // The mark is a status in HRSA's file. The page never calls it a proposal or a decision of HRSA's.
    expect(changesPage).not.toMatch(/HRSA (?:proposes|has proposed|will withdraw)|every proposal/i);
  });
});

describe('the check on the counted files', () => {
  const read = (over: Record<string, (text: string) => string> = {}) => (name: string): string => (over[name] ?? ((t: string) => t))(readFileSync(join(root, 'area-sites', name), 'utf8'));
  const areas = (name: string): string => readFileSync(join(root, 'areas', name), 'utf8');
  it('passes the files as they are, and stops on another day, a missing area or a phone number', () => {
    expect(tableProblems(read(), areas)).toEqual([]);
    expect(tableProblems(read({ 'index.json': (t) => t.replace(/"snapshot_day": "[^"]*"/, '"snapshot_day": "2020-01-01"') }), areas)).not.toEqual([]);
    expect(tableProblems(read({ 'areas.csv': (t) => t.split('\n').filter((_, i) => i !== 1).join('\n') }), areas)).not.toEqual([]);
    expect(tableProblems(read({ 'centers.csv': (t) => t.replace('HEALTHCARE', '401-555-0100') }), areas)).not.toEqual([]);
    expect(tableProblems(read({ 'sites.csv': (t) => t.split('\n').filter((_, i) => i !== 1).join('\n') }), areas)).not.toEqual([]);
  });
});
