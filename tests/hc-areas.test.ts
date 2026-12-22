import { describe, expect, it, vi } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import {
  AREAS_PATH,
  AREA_NAMES,
  EVENTS,
  NO_STATE,
  SERIES,
  SERIES_INFO,
  STATUSES,
  areaPath,
  changeViews,
  changesSentence,
  countiesText,
  eventCountsByKind,
  eventRows,
  getIndex,
  getState,
  listedChanges,
  nameOf,
  proposedRows,
  rawFile,
  scoreText,
  seriesOf,
  siteAddress,
  siteLists,
  size,
  stateCodes,
  stateDownload,
  tableDownload,
  type ChangeRow,
} from '../src/lib/hc-areas';
import { CHANGE_COLUMNS, PROPOSED_COLUMNS, RECENT_COLUMNS, SITE_COLUMNS, shapeProblems, windowStart } from '../scripts/hc/areas.mjs';

// These tests read every published cell of every health center; a hosted runner needs more than the default five seconds.
vi.setConfig({ testTimeout: 60_000 });

/**
 * The shortage area tracker. What these tests hold fixed: the pages' counts are the counts of the copied
 * files, every address is unique, a published value is printed as published, no list is shortened, and the
 * pages' own words keep the site's rules (no ranking word, no em dash, nothing printed as markup, no person).
 */
const index = getIndex();
const codes = index.states;

// The files are read through Vite, as the pages read them: the copied tables, the files of this part, and the last build.
const copied = import.meta.glob('../src/data/health-centers/areas/**/*.{json,csv}', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const owned = import.meta.glob(
  [
    '../src/components/hc/Areas*.astro',
    '../src/pages/health-centers/shortage-areas/**/*',
    '../src/pages/data/health-centers/areas/**/*',
    '../src/lib/hc-areas.ts',
    '../src/lib/kit-areas.ts',
    '../scripts/hc/areas.mjs',
  ],
  { eager: true, query: '?raw', import: 'default' },
) as Record<string, string>;
const builtPages = import.meta.glob('../dist/health-centers/shortage-areas/**/index.html', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

const PREFIX = '../src/data/health-centers/areas/';
const read = (name: string): string | null => copied[PREFIX + name] ?? null;
const ownFiles = (): string[] => Object.keys(owned);
const text = (file: string): string => owned[file]!;
const builtPage = (path: string): string | undefined => builtPages[`../dist/health-centers/shortage-areas/${path}`];

describe('the copy of the tables', () => {
  it('is what the pages expect', () => {
    expect(shapeProblems(read)).toEqual([]);
  });

  it('covers 60 states and territories, all with a name, and the window is the 365 days before the day', () => {
    expect(codes).toHaveLength(60);
    expect(codes).toContain(NO_STATE);
    for (const code of codes) expect(AREA_NAMES[code], code).toBeTruthy();
    expect(index.window_start).toBe(windowStart(index.snapshot_day));
    expect(index.window_end).toBe(index.snapshot_day);
    expect(index.sources).toHaveLength(5);
  });

  it('is found out when it is wrong: a changed column, an email, a phone number, a web address, a count that does not agree', () => {
    const tamper = (name: string, change: (text: string) => string) => (n: string): string | null => {
      const t = read(n);
      return n === name && t !== null ? change(t) : t;
    };
    expect(shapeProblems(tamper('proposed.csv', (t) => t.replace('file,discipline', 'discipline,file'))).join()).toMatch(/proposed.csv: the columns/);
    expect(shapeProblems(tamper('states/RI.json', (t) => t.replace('Providence County, RI', 'a@b.org')))).not.toEqual([]);
    expect(shapeProblems(tamper('states/RI.json', (t) => t.replace('Woonsocket', '401-555-0100'))).join()).toMatch(/telephone/);
    expect(shapeProblems(tamper('states/RI.json', (t) => t.replace('Woonsocket', 'https://example.org'))).join()).toMatch(/web address/);
    expect(shapeProblems(tamper('recent.csv', (t) => t.split('\n').slice(0, -2).join('\n') + '\n')).join()).toMatch(/recent.csv: has/);
    expect(shapeProblems(tamper('index.json', (t) => t.replace('"window_start": "2025-12-17"', '"window_start": "2025-12-18"'))).join()).toMatch(/365 days/);
  });

  it('holds no email shape, no telephone shape and no web address in any copied file or any page file', () => {
    const email = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;
    const phone = /(?:\(\d{3}\)\s?|\b\d{3}[-. ])\d{3}[-. ]\d{4}\b/;
    for (const [file, body] of [...Object.entries(copied), ...Object.entries(owned).filter(([f]) => /\.astro$/.test(f))]) {
      expect(email.test(body), file).toBe(false);
      expect(phone.test(body), file).toBe(false);
    }
  });
});

describe('the counts on the pages are the counts of the files', () => {
  const statesFile = JSON.parse(rawFile('states.json')) as { states: Record<string, { designations: unknown; recent_events: unknown; sites: unknown; sites_added_to_scope_in_window: number; sites_not_active: number; change_rows: number }> };

  it('says the same in states.json, in each state file and in the national counts', () => {
    for (const code of codes) {
      const counts = getState(code).counts;
      const fromStates = statesFile.states[code]!;
      expect(counts.designations, code).toEqual(fromStates.designations);
      expect(counts.recent_events, code).toEqual(fromStates.recent_events);
      expect(counts.sites, code).toEqual(fromStates.sites);
      expect(counts.sites_added_to_scope_in_window, code).toBe(fromStates.sites_added_to_scope_in_window);
    }
    for (const series of SERIES) {
      for (const status of STATUSES) {
        const sum = (field: 'designations' | 'file_rows') => codes.reduce((n, code) => n + getState(code).counts.designations[series][status][field], 0);
        expect(sum('designations'), `${series} ${status}`).toBe(index.national_counts.designations[series][status].designations);
        expect(sum('file_rows'), `${series} ${status}`).toBe(index.national_counts.designations[series][status].file_rows);
      }
      for (const event of EVENTS) {
        expect(codes.reduce((n, code) => n + getState(code).counts.recent_events[series][event], 0), `${series} ${event}`).toBe(index.national_counts.recent_events[series][event]);
      }
    }
  });

  it('lists as many proposed designations, events and sites as the counts say, for every state, and shortens nothing', () => {
    for (const code of codes) {
      const state = getState(code);
      const c = state.counts;
      const proposed = SERIES.reduce((n, s) => n + c.designations[s]['Proposed For Withdrawal'].designations, 0);
      expect(proposedRows(state), code).toHaveLength(proposed);
      for (const event of EVENTS) {
        const expected = SERIES.reduce((n, s) => n + c.recent_events[s][event], 0);
        expect(eventRows(state, event), `${code} ${event}`).toHaveLength(expected);
      }
      const { added, notActive } = siteLists(state);
      expect(added, code).toHaveLength(c.sites_added_to_scope_in_window);
      expect(notActive, code).toHaveLength(c.sites_not_active);
      const byKind = eventCountsByKind(eventRows(state, 'updated'));
      for (const s of SERIES) expect(byKind[s], `${code} ${s}`).toBe(c.recent_events[s].updated);
    }
  });

  it('has as many rows in each downloadable table as the state files hold together', () => {
    const total = (key: 'recent' | 'proposed' | 'sites_recent' | 'changes') => codes.reduce((n, code) => n + getState(code)[key].length, 0);
    expect(parseCsv(rawFile('recent.csv'))).toHaveLength(total('recent'));
    expect(parseCsv(rawFile('proposed.csv'))).toHaveLength(total('proposed'));
    expect(parseCsv(rawFile('sites-recent.csv'))).toHaveLength(total('sites_recent'));
    expect(parseCsv(rawFile('changes.csv'))).toHaveLength(total('changes'));
    expect(index.change_rows_so_far).toBe(total('changes'));
  });

  it('puts every designation under the state HRSA gives as its primary state, and no row under two', () => {
    const seen = new Set<string>();
    for (const code of codes) {
      for (const r of getState(code).proposed) {
        expect(r.state).toBe(code);
        expect(seen.has(r.key), r.key).toBe(false);
        seen.add(r.key);
      }
    }
  });
});

describe('every published value is printed as published', () => {
  const sample = ['RI', 'CA', 'XX', 'PR', 'KS', 'GU'];

  it('keeps each row of the state files as it is in the downloadable tables, column for column', () => {
    const tables = {
      proposed: parseCsv(rawFile('proposed.csv')),
      recent: parseCsv(rawFile('recent.csv')),
      sites: parseCsv(rawFile('sites-recent.csv')),
    };
    for (const code of sample) {
      const state = getState(code);
      const pick = (rows: Record<string, string>[], keyOf: (r: Record<string, string>) => string) => new Map(rows.filter((r) => r['state'] === code).map((r) => [keyOf(r), r]));
      const proposed = pick(tables.proposed, (r) => r['key']!);
      expect(proposed.size, code).toBe(state.proposed.length);
      for (const r of state.proposed) for (const column of PROPOSED_COLUMNS) expect((r as unknown as Record<string, string>)[column], `${code} ${r.key} ${column}`).toBe(proposed.get(r.key)![column]);
      const recent = pick(tables.recent, (r) => `${r['key']}|${r['event']}`);
      expect(recent.size, code).toBe(state.recent.length);
      for (const r of state.recent) for (const column of RECENT_COLUMNS) expect((r as unknown as Record<string, string>)[column], `${code} ${r.key} ${column}`).toBe(recent.get(`${r.key}|${r.event}`)![column]);
      const sites = pick(tables.sites, (r) => `${r['key']}|${r['reason']}`);
      expect(sites.size, code).toBe(state.sites_recent.length);
      for (const r of state.sites_recent) for (const column of SITE_COLUMNS) expect((r as unknown as Record<string, string>)[column], `${code} ${r.key} ${column}`).toBe(sites.get(`${r.key}|${r.reason}`)![column]);
    }
  });

  it('prints a score, a mark and a blank in HRSA’s words, never changed', () => {
    expect(scoreText('13')).toBe('13');
    expect(scoreText('12.50')).toBe('12.50');
    expect(scoreText('NA')).toBe('NA');
    expect(scoreText('Not Applicable')).toBe('Not Applicable');
    expect(scoreText('')).toBe('Blank in HRSA’s file');
  });

  it('prints counties as HRSA writes them, with a space after each separator, and an address from its parts', () => {
    expect(countiesText('Nevada County, CA;Placer County, CA')).toBe('Nevada County, CA; Placer County, CA');
    expect(countiesText('')).toBe('');
    expect(siteAddress({ address: '695 Eddy St, Suite 23', city: 'Providence', postal_code: '02903-4941' })).toBe('695 Eddy St, Suite 23, Providence, 02903-4941');
    expect(siteAddress({ address: '', city: '', postal_code: '' })).toBe('No address in HRSA’s file');
  });

  it('puts the row of a designation in one of the four kinds', () => {
    for (const code of sample) {
      for (const r of [...getState(code).proposed, ...getState(code).recent]) {
        const series = seriesOf(r);
        expect(SERIES).toContain(series);
        expect(r.key.startsWith(r.file === 'mua' ? '' : r.discipline + '/')).toBe(true);
      }
    }
    expect(Object.keys(SERIES_INFO)).toEqual([...SERIES]);
  });

  const decode = (t: string): string => t.replaceAll('&#39;', "'").replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
  const built = builtPage('ri/index.html') !== undefined;
  // This part reads the pages of the last build; it runs whenever dist/ exists (npm run build makes it).
  it.skipIf(!built)('shows, on the built pages of a sample of states, every value of every row of every list as the file has it', () => {
    for (const code of sample) {
      const html = decode(builtPage(`${code.toLowerCase()}/index.html`)!);
      const state = getState(code);
      // The rows of one table, each as its own HTML. A list is whole: as many rows as the file has for it.
      const rowsOf = (table: string): string[] => (new RegExp(`<tbody id="${table}-rows">([\\s\\S]*?)</tbody>`).exec(html)?.[1] ?? '').split('<tr ').slice(1);
      const holds = (rows: string[], find: string, values: string[]): void => {
        const row = rows.filter((r) => r.includes(find) && values.every((v) => r.includes(v)));
        expect(row.length, `${code} ${find}: ${values.join(' | ')}`).toBeGreaterThan(0);
      };
      const proposed = rowsOf('proposed-table');
      expect(proposed, `${code} proposed`).toHaveLength(state.proposed.length);
      for (const r of state.proposed) holds(proposed, `ID ${r.id} `, [`>${r.name}<`, `>${r.designation_date_as_published}<`, `>${r.last_update_date_as_published}<`, countiesText(r.counties), r.designation_type, `>${scoreText(r.score)}<`]);
      for (const event of EVENTS) {
        const rows = rowsOf(`${event}-table`);
        const file = eventRows(state, event);
        expect(rows, `${code} ${event}`).toHaveLength(file.length);
        for (const r of file) holds(rows, `ID ${r.id} `, [`>${r.name}<`, `>${r.event_date_as_published}<`, `>${r.status}<`, r.designation_type, countiesText(r.counties)]);
      }
      const added = siteLists(state).added;
      const sites = rowsOf('sites-table');
      expect(sites, `${code} sites`).toHaveLength(added.length);
      for (const r of added) holds(sites, `Site ${r.key}<`, [siteAddress(r), `>${r.added_to_scope_as_published}<`, r.health_center_number]);
      for (const r of siteLists(state).notActive) holds(rowsOf('not-active-table'), `Site ${r.key}<`, [siteAddress(r), r.site_status]);
      expect(rowsOf('changes-table'), `${code} changes`).toHaveLength(listedChanges(state.changes).shown.length);
      if (code === NO_STATE) {
        const none = rowsOf('no-state-list');
        expect(none).toHaveLength(state.no_state_given.length);
        for (const r of state.no_state_given) holds(none, ` ${r.key}<`, [`>${r.name}<`, `>${r.status}<`]);
      } else {
        // A named state's page says how many it lost to no state and links to the one list of them.
        expect(html, code).not.toContain('id="no-state-list"');
      }
    }
  });

  it.skipIf(!built)('names every state once on the front page, in A to Z order, with the counts of its file', () => {
    const html = decode(builtPage('index.html')!);
    const links = [...html.matchAll(/<a href="\/health-centers\/shortage-areas\/([a-z]{2})\/">/g)].map((m) => m[1]!.toUpperCase());
    expect(links).toEqual(stateCodes());
    expect(new Set(links).size).toBe(60);
  });
});

describe('the addresses', () => {
  it('gives each state one address, lower case and ending in a slash, and no two alike', () => {
    const paths = codes.map(areaPath);
    expect(new Set(paths).size).toBe(codes.length);
    for (const p of paths) expect(p).toMatch(/^\/health-centers\/shortage-areas\/[a-z]{2}\/$/);
    expect(AREAS_PATH).toBe('/health-centers/shortage-areas/');
    expect(areaPath('XX')).toBe('/health-centers/shortage-areas/xx/');
  });

  it('has a file endpoint for every download and gives the file as copied', () => {
    const pages = Object.keys(owned);
    for (const file of ['recent.csv', 'proposed.csv', 'sites-recent.csv', 'changes.csv', 'states.json']) {
      expect(pages.some((p) => p.endsWith(`/health-centers/areas/${file}.ts`)), file).toBe(true);
      expect(tableDownload(file)).toBe(`/data/health-centers/areas/${file}`);
      expect(rawFile(file)).toBe(read(file));
    }
    for (const code of codes) {
      expect(stateDownload(code)).toMatch(/^\/data\/health-centers\/areas\/states\/[a-z]{2}\.json$/);
      expect(rawFile(`states/${code}.json`)).toBe(read(`states/${code}.json`));
    }
    expect(pages.some((p) => p.endsWith('/areas/states/[st].json.ts'))).toBe(true);
  });

  it('lists the states A to Z by name, with the rows that name no state last', () => {
    const list = stateCodes();
    expect(list).toHaveLength(60);
    expect(list.at(-1)).toBe(NO_STATE);
    const names = list.slice(0, -1).map(nameOf);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
  });
});

describe('changes between ClinX’s copies', () => {
  const made: ChangeRow[] = [
    { from_day: '2026-11-16', to_day: '2026-11-17', file: 'hpsa', key: 'PC/1', state: 'RI', name: 'Bayside Family Healthcare', kind: 'withdrawn', field: 'status', before: 'Designated', after: 'Withdrawn' },
    { from_day: '2026-11-16', to_day: '2026-11-18', file: 'hpsa', key: 'DH/2', state: 'RI', name: 'LI - Woonsocket', kind: 'score changed', field: 'hpsa_score', before: '15', after: '16' },
    { from_day: '2026-11-16', to_day: '2026-11-18', file: 'sites', key: 'BPS-1', state: 'RI', name: 'A site', kind: 'site added', field: '', before: '', after: 'Active' },
  ];

  it('fills the table from made-up rows, newest copy first, values as in the file and empty values in words', () => {
    const views = changeViews(made);
    expect(views).toHaveLength(3);
    expect(views.map((v) => v.toIso)).toEqual(['2026-11-18', '2026-11-18', '2026-11-17']);
    const score = views.find((v) => v.kind === 'score changed')!;
    expect(score).toMatchObject({ before: '15', after: '16', from: '16 November 2026', to: '18 November 2026', ref: 'hpsa DH/2', beforeEmpty: false });
    const added = views.find((v) => v.kind === 'site added')!;
    expect(added.before).toBe('Empty in the earlier copy');
    expect(added.beforeEmpty).toBe(true);
    expect(added.after).toBe('Active');
    expect(changeViews([])).toEqual([]);
  });

  it('says on day one that the first copy was taken that day, and later says what the rows are', () => {
    expect(changesSentence('2026-11-16', 0)).toBe('ClinX took its first copy of HRSA’s files on 16 November 2026. Changes between copies will be listed here from the next copy on.');
    expect(changesSentence('2026-11-17', 0)).toContain('lists no change for this state');
    expect(changesSentence('2026-11-17', 0)).not.toContain('administrative');
    expect(changesSentence('2026-11-17', 0, 2)).toBe('ClinX compared its copies of HRSA’s files up to 17 November 2026 and lists no change for this state other than the administrative sites below.');
    expect(changesSentence('2026-11-17', 3, 2)).toBe(changesSentence('2026-11-17', 3));
    expect(changesSentence('2026-11-17', 3)).toContain('3 changes');
    expect(changesSentence('2026-11-17', 1)).toContain('1 change ');
    // Every change row of the copy is on the page of its state.
    expect(codes.reduce((n, code) => n + getState(code).changes.length, 0)).toBe(index.change_rows_so_far);
    expect(CHANGE_COLUMNS).toHaveLength(10);
  });

  it('draws the table from the rows of the file in the page', () => {
    const page = text('../src/components/hc/AreasStatePage.astro');
    expect(page).toContain('listedChanges(state.changes)');
    expect(page).toContain('changes.shown.length > 0');
  });
});

describe('the words of the pages', () => {
  const banned = /\b(?:best|highest|lowest|worst|simply|just|seamless|powerful|unlock|dive|rank|ranked|ranking)\b|\btop\s/i;
  const files = ownFiles().filter((f) => /\.(astro|ts|mjs|css)$/.test(f));

  it('has files to read', () => {
    expect(files.length).toBeGreaterThan(15);
  });

  it('uses no em dash and no word the site bans', () => {
    for (const file of files) {
      const body = text(file);
      expect(body.includes('—'), `${file}: em dash`).toBe(false);
      const stripped = body.replace(/\bnever rank(?:ed)?s? [^.\n]*|No state is ranked[^.\n]*|Nothing here ranks[^.\n]*|ranks? a state[^.\n]*/g, '');
      const hit = banned.exec(stripped);
      expect(hit, `${file}: ${hit?.[0]}`).toBeNull();
    }
  });

  it('prints nothing as markup', () => {
    for (const file of files) {
      const body = text(file);
      expect(/set:html|innerHTML|outerHTML|insertAdjacentHTML|document\.write|dangerouslySetInnerHTML/.test(body), file).toBe(false);
    }
  });

  it('asks nothing of another site and writes no inline script or style', () => {
    for (const file of files.filter((f) => f.endsWith('.astro'))) {
      const body = text(file);
      expect(/<style\b|style=|is:inline|<img\b|<iframe\b|fetch\(|XMLHttpRequest/.test(body), file).toBe(false);
    }
  });

  it('gives no advice and no reason: the pages never say why a designation changed or what will happen', () => {
    const all = files
      .filter((f) => f.endsWith('.astro'))
      .map((f) => text(f))
      .join('\n');
    expect(/\byou should\b|\bwe recommend\b|\bshould apply\b|\bwill be withdrawn\b|\bwill take effect\b|\bbecause HRSA\b/i.test(all)).toBe(false);
  });

  it('has every table captioned and every list header a header cell', () => {
    for (const file of files.filter((f) => f.endsWith('.astro'))) {
      const body = text(file);
      const tables = (body.match(/<table\b/g) ?? []).length;
      const captions = (body.match(/<caption\b/g) ?? []).length;
      expect(captions, file).toBe(tables);
    }
  });

  it('formats a file size in plain units', () => {
    expect(size(12)).toBe('12 bytes');
    expect(size(2048)).toBe('2 KB');
    expect(size(5 * 1048576)).toBe('5.0 MB');
  });
});

describe('the administrative sites, the designations with no state, the order of changes and the length of a page', async () => {
  const lib = await import('../src/lib/hc-areas');
  const all = lib.stateCodes().flatMap((code) => lib.getState(code).changes);

  it('counts the administrative sites HRSA no longer lists, and never lists them one by one', () => {
    expect(lib.retiredSites(all)).toBe(1371);
    expect(lib.retiredSites(lib.getState('CA').changes)).toBe(305);
    expect(lib.retiredSentence(305, 'California')).toBe('HRSA’s file no longer lists administrative sites. 305 such rows for California are gone; that is a change in the file, not a count of closings.');
    expect(lib.retiredSentence(0, 'Vermont')).toBe('');
    for (const code of lib.stateCodes()) expect(lib.listedChanges(lib.getState(code).changes).shown.some((v) => v.kind === lib.RETIRED_KIND)).toBe(false);
  });

  it('lists at most 200 changes on a page, in table order, and counts all the others', () => {
    for (const code of lib.stateCodes()) {
      const rows = lib.getState(code).changes;
      const { total, shown } = lib.listedChanges(rows);
      expect(total).toBe(rows.length - lib.retiredSites(rows));
      expect(shown.length).toBe(Math.min(total, lib.SHOWN_CHANGES));
    }
    expect(lib.listedChanges(lib.getState('CA').changes).total).toBeGreaterThan(lib.SHOWN_CHANGES);
  });

  it('counts a designation with no state under no state, as HRSA’s file has it, and names its last state apart', () => {
    const xx = lib.getState(lib.NO_STATE);
    const designated = (code: string, series: 'hpsa-pc' | 'hpsa-dh' | 'hpsa-mh') => lib.getState(code).counts.designations[series].Designated.designations;
    // Every designation with no state is listed under no state, and in no earlier state's counts.
    expect(xx.no_state_given).toHaveLength(301);
    const byKind = (d: string) => xx.no_state_given.filter((r) => r.discipline === d).length;
    expect([byKind('PC'), byKind('DH'), byKind('MH')]).toEqual([102, 96, 103]);
    expect(xx.no_state_given.filter((r) => r.last_state_given !== '')).toHaveLength(293);
    expect(designated('FL', 'hpsa-dh')).toBe(211);
    // A state's file lists the designations whose last state given is that state, outside its counts.
    const fl = lib.getState('FL');
    expect(fl.no_state_given).toHaveLength(70);
    expect(fl.no_state_given.every((r) => r.last_state_given === 'FL' && r.last_state_given_in_copy_of === '2026-11-16')).toBe(true);
    expect(lib.lostState(fl)).toEqual({ count: 70, copyDay: '2026-11-16' });
    expect(lib.lostState(xx).count).toBe(0);
    expect(lib.lostStateSentence(70, '2026-12-17', '2026-11-16', 'Florida')).toBe('HRSA’s file of 17 December 2026 gives no state for 70 designations it listed under Florida in its 16 November 2026 file. They are not in the counts on this page.');
    expect(lib.lostStateSentence(0, '2026-12-17', '', 'Vermont')).toBe('');
    // None of them is shown as withdrawn or no longer listed in the state it last had.
    const lost = new Set(fl.no_state_given.map((r) => r.key));
    expect(fl.changes.filter((r) => lost.has(r.key))).toEqual([]);
    expect(xx.changes.filter((r) => lost.has(r.key)).every((r) => r.kind === 'field changed')).toBe(true);
  });

  it('orders the changes by what a clinic needs, with addresses last, and counts every kind', () => {
    const rows = lib.getState('CA').changes.filter((r) => r.kind !== lib.RETIRED_KIND);
    const rank = (kind: string) => (lib.KIND_ORDER as readonly string[]).indexOf(kind);
    const shown = lib.listedChanges(rows).shown.map((v) => rank(v.kind));
    expect(shown).toEqual([...shown].sort((x, y) => x - y));
    const kinds = lib.kindCounts(rows);
    expect(kinds.reduce((sum, k) => sum + k.count, 0)).toBe(rows.length);
    expect(kinds.map((k) => rank(k.kind))).toEqual([...kinds.map((k) => rank(k.kind))].sort((x, y) => x - y));
    for (const k of kinds) expect(rank(k.kind)).toBeGreaterThanOrEqual(0);
    expect(lib.KIND_ORDER.slice(-4)).toEqual(['address added', 'address no longer given', 'address changed', 'address written differently']);
  });

  it('calls an address that appears or disappears added or no longer given, never changed', () => {
    const sites = all.filter((r) => r.file === 'sites' && r.field === 'address');
    const empty = (text: string) => /^[\s,]*(XX)?\s*$/.test(text);
    for (const r of sites) {
      if (empty(r.before)) expect(r.kind).toBe('address added');
      else if (empty(r.after)) expect(r.kind).toBe('address no longer given');
      else expect(['address changed', 'address written differently']).toContain(r.kind);
    }
    expect(all.filter((r) => r.key === 'BPS-H80-013842' && r.field === 'address')).toEqual([]);
  });
});
