import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { COLUMNS, problems, tableProblems, tables } from '../scripts/hc/site-hours.mjs';
import { BANDS, KINDS, SITE_FILES, doorOf, from40, growth, hoursOf, kindOf, moved, oneAtSchools, over40, over45, sameForAll, siteCenters, siteFile, siteStates, sitesHeadline, stateGrowth, today, yearSites, type Tally } from '../src/lib/hc-sites';
import { everyYear } from '../src/lib/hc-care';
import reportPage from '../src/pages/health-centers/sites/index.astro?raw';
import listPage from '../src/pages/health-centers/sites/centers/index.astro?raw';
import library from '../src/lib/hc-sites.ts?raw';

// These tests read the site lists of every health center; a hosted runner needs more than the default five seconds.
vi.setConfig({ testTimeout: 60_000 });

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const data = join(root, 'src', 'data', 'health-centers');

// ---- A second count, with its own reading of the files and its own arithmetic. Nothing of src/lib is used here. ----

/** One site: center, kind, hours in hundredths (or -1), state, funded or not. */
interface One {
  center: string;
  kind: string;
  hundredths: number;
  state: string;
  alike: boolean;
  seasonal: boolean;
}
const listed: One[] = readFileSync(join(data, 'site-hours', 'sites.csv'), 'utf8')
  .trimEnd()
  .split('\n')
  .slice(1)
  .flatMap((line) => {
    const [center, alike, state, place, school, hours, n] = line.split(',') as [string, string, string, string, string, string, string];
    const kind = place === 'Mobile' ? 'van' : school === 'yes' ? 'school' : place === 'Permanent' ? 'clinic' : 'seasonal';
    const one = { center, kind, hundredths: hours === '' ? -1 : Number(hours.replace('.', '')), state, alike: alike === 'yes', seasonal: place === 'Seasonal' };
    return Array.from({ length: Number(n) }, () => one);
  });

interface YearOne {
  year: number;
  center: string;
  kind: string;
  hundredths: number;
  state: string;
  door: string;
}
/** The yearly lists, each row once: the rows of one center and year that agree in all but the row number are one site. */
const yearly: YearOne[] = readdirSync(join(data, 'records', 'centers')).flatMap((file) => {
  const doc = JSON.parse(readFileSync(join(data, 'records', 'centers', file), 'utf8')) as { key: string; years: Record<string, { sites: { columns: string[]; rows: string[][] } }> };
  return Object.entries(doc.years).flatMap(([year, { sites }]) => {
    const seen = new Set<string>();
    return sites.rows.flatMap((row) => {
      const s = Object.fromEntries(sites.columns.map((c, i) => [c, row[i]!])) as Record<string, string>;
      const alike = row.slice(1).join('\u0001');
      if (seen.has(alike)) return [];
      seen.add(alike);
      const kind = s['location_type'] === 'Mobile Van' ? 'van' : s['location_setting'] === 'School' ? 'school' : s['location_type'] === 'Permanent' ? 'clinic' : 'seasonal';
      const hours = s['weekly_hours_as_published']!;
      const street = s['street']!.toLowerCase().replace(/(,|#|\b(suite|ste|unit|floor|fl|bldg|building|room|rm)\b).*$/, '').replace(/[^a-z0-9]/g, '');
      return [{ year: Number(year), center: doc.key, kind, hundredths: /^\d/.test(hours) ? Math.round(Number(hours) * 100) : -1, state: s['state']!, door: `${doc.key} ${street} ${s['zip']!.slice(0, 5)}` }];
    });
  });
});
const how = <T>(of: readonly T[], test: (t: T) => boolean): number => of.filter(test).length;
const hour = (a: number, b: number) => (s: { hundredths: number }) => s.hundredths >= a * 100 && s.hundredths < b * 100;
/** The seven groups of hours, in the order of the page, from the second count. */
const groups = (of: readonly { hundredths: number }[]): number[] => [how(of, hour(0.01, 20)), how(of, hour(20, 40)), how(of, (s) => s.hundredths === 4000), how(of, (s) => s.hundredths > 4000 && s.hundredths <= 4500), how(of, (s) => s.hundredths > 4500 && s.hundredths < 6000), how(of, (s) => s.hundredths >= 6000), how(of, (s) => s.hundredths < 0)];
const bandsOf = (t: Tally): number[] => [...BANDS.map((b) => t.bands[b.id]), t.bands.none];

describe('the list of today', () => {
  it('matches a second count: every kind, every group of hours, every state', () => {
    const t = today();
    expect(t.all.sites).toBe(listed.length);
    expect(bandsOf(t.all)).toEqual(groups(listed));
    expect(listed.every((s) => s.hundredths === -1 || (s.hundredths > 0 && s.hundredths <= 16800))).toBe(true);
    for (const k of KINDS) {
      const own = listed.filter((s) => s.kind === k);
      expect(t.kinds[k].sites, k).toBe(own.length);
      expect(bandsOf(t.kinds[k]), k).toEqual(groups(own));
    }
    for (const s of siteStates()) {
      const own = listed.filter((x) => x.state === s.code);
      expect(bandsOf(s.all), s.code).toEqual(groups(own));
      expect(over40(s.kinds.clinic), s.code).toBe(how(own, (x) => x.kind === 'clinic' && x.hundredths > 4000));
      expect(from40(s.kinds.clinic), s.code).toBe(how(own, (x) => x.kind === 'clinic' && x.hundredths >= 4000));
      expect(over45(s.kinds.clinic), s.code).toBe(how(own, (x) => x.kind === 'clinic' && x.hundredths > 4500));
    }
    expect(siteStates().reduce((n, s) => n + s.all.sites, 0)).toBe(listed.length);
  });

  it('matches it on the figures of the sentences', () => {
    const t = today();
    const longer = new Set(listed.filter((s) => s.hundredths > 4000).map((s) => s.center));
    expect(t.centers).toBe(new Set(listed.map((s) => s.center)).size);
    expect(t.centersOver40).toBe(longer.size);
    expect(t.centersOver45).toBe(new Set(listed.filter((s) => s.hundredths > 4500).map((s) => s.center)).size);
    expect(t.upTo40.sites).toBe(how(listed, (s) => s.hundredths > 0 && s.hundredths <= 4000));
    expect(t.upTo40.besideLonger).toBe(how(listed, (s) => s.hundredths > 0 && s.hundredths <= 4000 && longer.has(s.center)));
    expect(t.schoolSeasonal).toBe(how(listed, (s) => s.kind === 'school' && s.seasonal));
    expect(t.lookAlike.sites).toBe(how(listed, (s) => s.alike));
    expect(over40(t.lookAlike)).toBe(how(listed, (s) => s.alike && s.hundredths > 4000));
    expect(over40(t.funded)).toBe(how(listed, (s) => !s.alike && s.hundredths > 4000));
    expect(t.always).toEqual({ sites: how(listed, (s) => s.hundredths === 16800), centers: new Set(listed.filter((s) => s.hundredths === 16800).map((s) => s.center)).size });
    const by = Map.groupBy(listed, (s) => s.center);
    const large = [...by.values()].filter((own) => own.length >= 5);
    const same = large.filter((own) => own.every((s) => s.hundredths === own[0]!.hundredths));
    expect(sameForAll()).toEqual({ centers: same.length, of: large.length, sites: same.reduce((n, own) => n + own.length, 0) });
    // One health center lists more of the long school sites than any other.
    const long = Map.groupBy(listed.filter((s) => s.kind === 'school' && s.hundredths > 4000), (s) => s.center);
    const [most, own] = [...long].sort((a, b) => b[1].length - a[1].length)[0]!;
    expect(t.oneAtSchools.over40).toBe(own.length);
    expect(bandsOf(t.oneAtSchools.others)).toEqual(groups(listed.filter((s) => s.kind === 'school' && s.center !== most)));
    // Health centers with a clinic and none over 40 hours, and those of them with every clinic at exactly 40.
    const clinics = [...Map.groupBy(listed.filter((s) => s.kind === 'clinic'), (s) => s.center).values()].filter((of) => of.every((s) => s.hundredths <= 4000));
    expect(t.noClinicOver40).toEqual({ centers: clinics.length, allAt40: how(clinics, (of) => of.every((s) => s.hundredths === 4000)) });
    // 40 is the entry given by the most sites, as the page says.
    const entries = [...Map.groupBy(listed, (s) => s.hundredths)].sort((a, b) => b[1].length - a[1].length);
    expect(entries[0]![0]).toBe(4000);
  });

  it('counts each health center as a second count does, A to Z', () => {
    const all = siteCenters();
    const by = Map.groupBy(listed, (s) => s.center);
    expect(all.length).toBe(by.size);
    for (const c of all) {
      const own = by.get(c.id)!;
      expect([c.all.sites, c.kinds.clinic.sites, over40(c.kinds.clinic), c.kinds.school.sites, c.kinds.van.sites, c.longest ?? -0.01], c.id).toEqual([own.length, how(own, (s) => s.kind === 'clinic'), how(own, (s) => s.kind === 'clinic' && s.hundredths > 4000), how(own, (s) => s.kind === 'school'), how(own, (s) => s.kind === 'van'), Math.max(...own.map((s) => s.hundredths)) / 100]);
      expect(c.type, c.id).toBe(own.every((s) => s.alike) ? 'look-alike' : own.some((s) => s.alike) ? 'both' : 'funded');
    }
    const names = all.map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true })));
  });

  it('gives the figures written out for the list of 17 December 2026', () => {
    if (JSON.parse(readFileSync(join(data, 'site-hours', 'index.json'), 'utf8')).snapshot_day !== '2026-12-17') return;
    const t = today();
    expect([t.all.sites, t.centers, over40(t.all), t.all.bands.at40]).toEqual([18434, 1530, 6909, 6271]);
    expect([t.kinds.clinic.sites, over40(t.kinds.clinic), over45(t.kinds.clinic)]).toEqual([12060, 6286, 4030]);
    expect([t.kinds.school.sites, over40(t.kinds.school), t.kinds.school.bands.under20, t.schoolSeasonal]).toEqual([4835, 558, 1492, 2501]);
    expect([t.kinds.van.sites, t.kinds.seasonal.sites, t.centersOver40]).toEqual([1438, 101, 1369]);
    expect(sitesHeadline()).toBe('52% of health center clinics list more than 40 hours a week, and 35% list exactly 40');
    expect([t.oneAtSchools.over40, over40(t.oneAtSchools.others), t.oneAtSchools.others.sites]).toEqual([183, 375, 4647]);
    expect(t.noClinicOver40).toEqual({ centers: 162, allAt40: 106 });
    const california = siteStates().find((s) => s.code === 'CA')!.kinds.clinic;
    expect([california.sites, over40(california), california.bands.at40, from40(california)]).toEqual([2267, 761, 1205, 1966]);
    expect([t.kinds.clinic.bands.at40, from40(t.kinds.clinic)]).toEqual([4191, 10477]);
  });
});

describe('the yearly lists', () => {
  it('match a second count: kinds, hours, schools and vans', () => {
    for (const y of yearSites()) {
      const own = yearly.filter((s) => s.year === y.year);
      // The site keeps a few rows apart that this count takes as one: rows HRSA prints alike in one year and names apart in another.
      const apart = y.all.sites - own.length;
      expect(apart, String(y.year)).toBeGreaterThanOrEqual(0);
      expect(apart, String(y.year)).toBeLessThanOrEqual(5);
      for (const k of KINDS) expect(Math.abs(y.kinds[k].sites - how(own, (s) => s.kind === k)), `${y.year} ${k}`).toBeLessThanOrEqual(apart);
      expect(Math.abs(over40(y.all) - how(own, (s) => s.hundredths > 4000)), String(y.year)).toBeLessThanOrEqual(apart);
      expect(y.centers).toBe(new Set(own.map((s) => s.center)).size);
      expect(y.withSchool).toBe(new Set(own.filter((s) => s.kind === 'school').map((s) => s.center)).size);
      expect(y.withVan).toBe(new Set(own.filter((s) => s.kind === 'van').map((s) => s.center)).size);
      expect(y.schoolDoors).toBe(new Set(own.filter((s) => s.kind === 'school').map((s) => s.door)).size);
      expect([...y.states.values()].reduce((n, s) => n + s.all, 0)).toBe(y.all.sites);
    }
  });

  it('hold the figures of the sentences, written out for 2021 and 2025', () => {
    const g = growth();
    if (g.to.year !== 2025) return;
    expect([g.from.year, g.from.all.sites, g.to.all.sites, g.all]).toEqual([2021, 14271, 16662, 2391]);
    expect(g.kinds).toEqual({ clinic: 959, school: 1149, van: 461, seasonal: -178 });
    expect([g.up, g.down, g.same, g.onlyFirst, g.onlyLast, g.tenSchools]).toEqual([710, 277, 361, 22, 4, 440]);
    expect(g.up + g.down + g.same + g.onlyFirst).toBe(g.from.centers);
    expect(g.up + g.down + g.same + g.onlyLast).toBe(g.to.centers);
    expect([g.moreSchools, g.fewerSchools]).toEqual([327, 151]);
    expect([g.from.schoolDoors, g.to.schoolDoors]).toEqual([3210, 4359]);
    expect(stateGrowth().reduce((n, s) => n + s.to.all - s.from.all, 0)).toBe(g.all);
  });
});

describe('the one health center that moves the share at schools', () => {
  it('is found by a second count, with its sites and the share without it', () => {
    const { from, to } = growth();
    const schools = (year: number) => yearly.filter((s) => s.year === year && s.kind === 'school');
    const long = (year: number, center: string): number => how(schools(year), (s) => s.center === center && s.hundredths > 4000);
    const rises = [...new Set(schools(to.year).map((s) => s.center))].map((c) => ({ c, n: long(to.year, c) - long(from.year, c) })).sort((a, b) => b.n - a.n);
    const { c } = rises[0]!;
    const one = oneAtSchools();
    for (const [year, read] of [[from.year, one.from], [to.year, one.to]] as const) {
      expect(read.sites, String(year)).toBe(how(schools(year), (s) => s.center === c && s.hundredths === read.hours * 100));
      expect(over40(read.others), String(year)).toBe(how(schools(year), (s) => s.center !== c && s.hundredths > 4000));
      expect(read.others.sites, String(year)).toBe(how(schools(year), (s) => s.center !== c));
    }
    if (from.year !== 2021 || to.year !== 2025) return;
    expect([one.from.sites, one.from.hours, one.to.sites, one.to.hours]).toEqual([115, 40, 181, 42.5]);
    expect([over40(one.from.others), one.from.others.sites, over40(one.to.others), one.to.others.sites]).toEqual([254, 3116, 336, 4194]);
  });
  it('is not named on the page, and the care page’s larger number is the vans at schools', () => {
    expect(reportPage).not.toMatch(/\b0\d{5,6}\b|\d{2}E\d{5}/);
    const { to } = growth();
    const care = everyYear().find((y) => y.year === to.year)!.schools.sites;
    if (to.year === 2025) expect([care, to.kinds.school.sites]).toEqual([4494, 4380]);
    expect(care).toBeGreaterThan(to.kinds.school.sites);
  });
});

describe('the rule', () => {
  it('sorts a site by HRSA’s words, and stops at a word it does not know', () => {
    expect([kindOf('Mobile', false), kindOf('Mobile Van', true), kindOf('Seasonal', true), kindOf('Permanent', true), kindOf('Seasonal', false), kindOf('Permanent', false)]).toEqual(['van', 'van', 'school', 'school', 'seasonal', 'clinic']);
    expect(() => kindOf('Virtual', false)).toThrow('Virtual');
  });
  it('takes a blank, a dash, 0 and more than a week as no hours, and nothing else', () => {
    expect(['', '-', '0.00', '168.01', '400.00'].map(hoursOf)).toEqual([null, null, null, null, null]);
    expect(['0.25', '40.00', '168.00'].map(hoursOf)).toEqual([0.25, 40, 168]);
    expect(() => hoursOf('by appointment')).toThrow('by appointment');
    for (let h = 1; h <= 16800; h++) expect(BANDS.filter((b) => b.holds(h / 100)).length).toBe(1);
  });
  it('reads two spellings of one door as one, and shows a change with its sign', () => {
    expect(doorOf('12 Main St., Suite 4', '02860-1234')).toBe(doorOf('12 MAIN ST', '02860'));
    expect([moved(1149), moved(-178), moved(0)]).toEqual(['+1,149', '−178', '0']);
  });
});

describe('the copy of the counts', () => {
  const head = 'key,bhcmis_organization_id,health_center_type,site_role,site_status,location_setting,location_type,hours_per_week,state';
  const line = (over: Record<string, string> = {}): string => {
    const row: Record<string, string> = { key: 'K1', bhcmis_organization_id: '010030', health_center_type: 'Federally Qualified Health Center (FQHC)', site_role: 'Service Site', site_status: 'Active', location_setting: 'Freestanding', location_type: 'Permanent', hours_per_week: '40.00', state: 'MA', ...over };
    return head.split(',').map((c) => row[c]).join(',');
  };
  const make = (...rows: string[]) => tables({ sites: [head, ...rows].join('\n') + '\n', day: '2026-12-17' });

  it('adds up sites that agree and keeps the rest apart', () => {
    const text = make(line(), line({ key: 'K2' }), line({ key: 'K3', hours_per_week: '' }), line({ key: 'K4', location_setting: 'Co-located with School' }))['sites.csv'];
    expect(text.trimEnd().split('\n')).toEqual([COLUMNS.join(','), '010030,no,MA,Permanent,no,,1', '010030,no,MA,Permanent,no,40.00,2', '010030,no,MA,Permanent,yes,40.00,1']);
  });
  it('stops at a word it does not know, a second role or status, and hours that are not a number', () => {
    for (const over of [{ location_type: 'Virtual' }, { location_setting: 'Library' }, { site_role: 'Administrative' }, { site_status: 'Terminated' }, { health_center_type: 'Rural Health Clinic' }, { hours_per_week: 'daily' }]) expect(() => make(line(over)), JSON.stringify(over)).toThrow('K1');
  });
  it('is of the day of the area-sites tables, and agrees with them on every health center', () => {
    expect(problems({ siteRoot: root })).toEqual([]);
    const read = (part: string) => (name: string) => readFileSync(join(data, part, name), 'utf8');
    const ours = read('site-hours');
    const later = (name: string): string => (name === 'index.json' ? ours(name).replace(/\d{4}-\d{2}-\d{2}/, '2030-01-01') : ours(name));
    expect(tableProblems(later, read('area-sites'))[0]).toContain('2030-01-01');
    const short = (name: string): string => (name === 'sites.csv' ? ours(name).split('\n').toSpliced(1, 1).join('\n') : ours(name));
    expect(tableProblems(short, read('area-sites')).length).toBeGreaterThan(0);
    const named = (name: string): string => (name === 'sites.csv' ? ours(name).replace('\n', '\n010030,no,MA,Permanent,no,40.00,1,401-555-0100\n') : ours(name));
    expect(tableProblems(named, read('area-sites'))[0]).toContain('not in the form');
  });
  it('holds seven columns and none of a name, an address, a telephone number or an NPI', () => {
    const text = readFileSync(join(data, 'site-hours', 'sites.csv'), 'utf8');
    expect(text.split('\n')[0]).toBe('organization_id,look_alike,state,location_type,at_school,hours_per_week,sites');
    // Every row has exactly this form, so there is no room for anything else.
    const form = /^[0-9A-Z]{6,8},(?:yes|no),[A-Z]{2},(?:Permanent|Seasonal|Mobile),(?:yes|no),(?:\d{1,3}\.\d\d)?,\d+$/;
    expect(text.trimEnd().split('\n').slice(1).filter((r) => !form.test(r))).toEqual([]);
  });
});

describe('the files and the pages', () => {
  const rowsOf = (name: string): string[] => siteFile(name).trimEnd().split('\n');
  it('hold a row for each health center, for each kind in each state, and for each year', () => {
    expect(rowsOf('centers.csv').length).toBe(1 + siteCenters().length);
    expect(rowsOf('states.csv').length).toBe(1 + (1 + siteStates().length) * 5);
    const national = rowsOf('years.csv').filter((r) => /^\d{4},US,all,/.test(r)).map((r) => Number(r.split(',')[3]));
    expect(national).toEqual(yearSites().map((y) => y.all.sites));
    for (const f of SITE_FILES) {
      const [head, ...rest] = rowsOf(f.name);
      expect(head, f.name).not.toMatch(/npi|street|address|phone|senat|representative|congress|site_name/i);
      // A telephone number or an NPI: ten digits, with or without marks. (An organization number has letters or fewer digits.)
      expect(rest.filter((r) => /\(\d{3}\)|\b\d{3}-\d{3}-\d{4}\b|\b\d{10}\b/.test(r)), f.name).toEqual([]);
      for (const r of rest) expect(r.replace(/"(?:[^"]|"")*"/g, 'x').split(',').length, `${f.name}: ${r}`).toBe(head!.split(',').length);
    }
  });
  it('never call the hours evening or weekend care, never tell a patient when to go, and say where today’s hours are', () => {
    for (const [name, text] of Object.entries({ reportPage, listPage })) {
      const words = text.replace(/\/\*[\s\S]*?\*\//g, '').replaceAll('so nothing here counts evenings or weekends', '');
      expect(words, name).not.toMatch(/evening|weekend|after hours|night/i);
      expect(words, name).not.toMatch(/\byou can (?:go|visit|walk)|\bgo to a\b|\bclosed\b/i);
      expect(words, name).toContain('own website has today’s hours');
      expect(words, name).not.toContain('—');
    }
    expect(library).not.toContain('total_weekly_hours');
  });
});
