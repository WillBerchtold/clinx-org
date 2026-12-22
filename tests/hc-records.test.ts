import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import {
  MARKS,
  NOT_ASKED,
  buildYearView,
  centerKeys,
  centerPath,
  distinctSites,
  fundingTypes,
  columnParts,
  shortColumn,
  coverageRows,
  NEXT_STATES,
  listWords,
  headerRows,
  lastYearOf,
  linesOf,
  listByState,
  listRows,
  nameSentence,
  placesWords,
  rawFile,
  statePath,
  listByName,
  yearsMissing,
  plainText,
  recordsSource,
  refreshDay,
  formatDay,
  showValue,
  slugOf,
  yearsOf,
} from '../src/lib/hc-records';
import { MAP_PLACES } from '../src/lib/state-map';
import { problems, shapeProblems, parseCsv as nodeParseCsv } from '../scripts/hc/records.mjs';
import centerPage from '../src/components/hc/RecordsCenterPage.astro?raw';
import listPage from '../src/components/hc/RecordsListPage.astro?raw';
import statePage from '../src/components/hc/RecordsStatePage.astro?raw';
import tableComponent from '../src/components/hc/RecordsTable.astro?raw';
import medicarePart from '../src/components/hc/MedicareCostReports.astro?raw';
import lib from '../src/lib/hc-records.ts?raw';
import mapLib from '../src/lib/hc-records-map.ts?raw';
import kitLib from '../src/lib/kit-records.ts?raw';
import openForAddress from '../src/scripts/open-for-address.ts?raw';
import openWhileFinding from '../src/scripts/open-while-finding.ts?raw';
import { glancePart, recordsFindings, recordsParts, sitesPoint } from '../src/lib/kit-records';
import type { Cell } from '../src/lib/kit';
import routeList from '../src/pages/health-centers/records/index.astro?raw';
import routeLatest from '../src/pages/health-centers/records/[key]/index.astro?raw';
import routeEarlier from '../src/pages/health-centers/records/[key]/[year]/index.astro?raw';
import dataCenter from '../src/pages/data/health-centers/records/centers/[key].json.ts?raw';
import dataCenters from '../src/pages/data/health-centers/records/health-centers.csv.ts?raw';
import dataLines from '../src/pages/data/health-centers/records/lines.csv.ts?raw';
import { costYears } from '../src/lib/hc-cost-tables';

// These tests read every published cell of every health center; a hosted runner needs more than the default five seconds.
vi.setConfig({ testTimeout: 60_000 });

/**
 * Health center records: one page for each health center and year, built from HRSA's Uniform Data System
 * workbooks. What these tests hold fixed: the counts on the pages are the counts in the copied files, a
 * published value is printed as published, a mark is shown in words, every address is unique, and the
 * pages' own words keep the site's rules. No page ranks or compares health centers.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const copy = (name: string): string => readFileSync(join(root, 'src', 'data', 'health-centers', 'records', name), 'utf8');
const source = recordsSource();
const keys = centerKeys();
const latest = source.latest_year;
const ownFiles: Record<string, string> = {
  'RecordsCenterPage.astro': centerPage,
  'RecordsListPage.astro': listPage,
  'RecordsStatePage.astro': statePage,
  'RecordsTable.astro': tableComponent,
  'MedicareCostReports.astro': medicarePart,
  'hc-records.ts': lib,
  'hc-records-map.ts': mapLib,
  'kit-records.ts': kitLib,
  'open-for-address.ts': openForAddress,
  'open-while-finding.ts': openWhileFinding,
  'records/index.astro': routeList,
  'records/[key]/index.astro': routeLatest,
  'records/[key]/[year]/index.astro': routeEarlier,
  'centers/[key].json.ts': dataCenter,
  'health-centers.csv.ts': dataCenters,
  'lines.csv.ts': dataLines,
};

/**
 * One look at every page of every health center and year. A page is built, checked and let go, so the tests never
 * hold more than one page at a time: there are 6,821 pages and 9.9 million cells. What is kept of a page is small
 * (its address, its tables' names and states), and anything that is wrong is kept as a sentence in `faults`, which
 * the tests below expect to be empty.
 */
interface SeenPage {
  key: string;
  year: number;
  path: string;
  clinxWithheld: number;
  tables: { name: string; status: string; onlyMark: string | null }[];
}
const seen: SeenPage[] = [];
const faults = { tables: [] as string[], sites: [] as string[], values: [] as string[], totals: [] as string[], drawn: [] as string[] };
/** The reports whose list of sites has rows that agree in every column: HRSA's rows, the sites shown, and the rows kept apart. */
const repeats: Record<string, { rows: number; shown: number; alike: number }> = {};
const otherStatus: string[] = [];
const tally = { incomeBars: 0, checked: 0, marks: 0, withheld: 0, held: 0 };
/** Published names that hold a long dash of their own (HRSA prints some site names with one). */
const publishedDashes = new Set<string>();
const fault = (list: string[], text: string): void => {
  if (list.length < 20) list.push(text);
};
const textOf = (c: Cell | undefined): string => (c === undefined ? '' : typeof c === 'string' ? c : c.text);
const PLAIN_NUMBER = /^-?(0|[1-9]\d*)(\.\d+)?$/;
const lineFacts = new Map<number, { count: number; tables: string[] }>();
for (const year of source.years) {
  const lines = linesOf(year);
  lineFacts.set(year, { count: lines.length, tables: [...new Set(lines.map((l) => l.table))].sort() });
}
for (const key of keys) {
  const file = JSON.parse(rawFile(`centers/${key}.json`));
  for (const year of yearsOf(key)) {
    const v = buildYearView(key, year);
    const at = `${key} ${year}`;
    const doc = file.years[String(year)];
    seen.push({ key, year, path: v.path, clinxWithheld: v.clinxWithheld, tables: v.tables.map((t) => ({ name: t.name, status: t.status, onlyMark: t.onlyMark ?? null })) });

    // Tables: one for each table of the year's dictionary, with every line of it.
    const facts = lineFacts.get(year)!;
    if ([...new Set(v.tables.map((t) => t.name))].sort().join('|') !== facts.tables.join('|')) fault(faults.tables, `${at}: the tables are not those of the dictionary`);
    let cells = 0;
    for (const t of v.tables) for (const b of t.blocks) for (const r of b.rows) for (const c of r.cells) if (c !== null) cells += 1;
    if (cells !== facts.count) fault(faults.tables, `${at}: ${cells} cells for ${facts.count} lines`);
    if (v.tables.reduce((n, t) => n + t.cellCount, 0) > facts.count) fault(faults.tables, `${at}: the tables count more cells than the dictionary has lines`);

    // Sites and ZIP code rows.
    if (v.siteRows !== v.header.sites) fault(faults.sites, `${at}: ${v.siteRows} rows of sites, the file says ${v.header.sites}`);
    if (v.siteRows !== doc.sites.rows.length) fault(faults.sites, `${at}: ${v.siteRows} rows of sites, the file holds ${doc.sites.rows.length}`);
    // Every row of HRSA's list is a site on the page, or told beside the site it repeats. A row that differs in one column is never dropped.
    if (v.sites.reduce((n, s) => n + s.rows, 0) !== v.siteRows) fault(faults.sites, `${at}: the sites shown do not stand for every row`);
    const different = new Set((doc.sites.rows as string[][]).map((r) => r.slice(1).join('|'))).size;
    const alike = v.sitesAlike.reduce((n, a) => n + a.rows, 0);
    if (v.sites.length !== different + alike - v.sitesAlike.length) fault(faults.sites, `${at}: ${v.sites.length} sites shown for ${different} rows that differ`);
    if (different !== v.siteRows) repeats[at] = { rows: v.siteRows, shown: v.sites.length, alike };
    for (const s of v.sites) {
      if (/&(#\d+|[a-z]+);/.test(`${s.name} ${s.address}`)) fault(faults.sites, `${at}: a character code in "${s.name}", "${s.address}"`);
      if (/(^|, |[A-Z]{2} )-(,|$)/.test(s.address)) fault(faults.sites, `${at}: a mark in the address "${s.address}"`);
      if (s.status !== 'Active') otherStatus.push(`${at}: ${s.name}, ${s.status}`);
    }
    if (v.zips.length !== doc.zip_codes.rows.length) fault(faults.sites, `${at}: ${v.zips.length} ZIP code rows, the file holds ${doc.zip_codes.rows.length}`);
    for (const row of [v.header, ...v.sites]) {
      for (const text of Object.values(row as unknown as Record<string, unknown>)) if (typeof text === 'string' && text.includes('—')) publishedDashes.add(text);
    }

    // Values: every cell as published.
    tally.held += Object.keys(doc.values).length;
    for (const t of v.tables) {
      for (const b of t.blocks) {
        for (const r of b.rows) {
          for (const c of r.cells) {
            if (!c || c.kind === 'unnamed' || c.kind === 'absent') continue;
            const published = doc.values[c.uiid];
            if (c.kind === 'value') {
              // Only a plain number gets separators and a sign; any other text is as published.
              const undrawn = typeof published === 'string' && PLAIN_NUMBER.test(published) ? c.text.replace(/[$,]/g, '') : c.text;
              if (c.raw !== published || undrawn !== published) fault(faults.values, `${at} ${c.uiid}: the page has "${c.text}", the file has "${published}"`);
              tally.checked += 1;
            } else if (c.kind === 'mark') {
              if ((published !== '-' && published !== '--' && published !== '---') || c.text !== '') fault(faults.values, `${at} ${c.uiid}: a mark on the page, "${published}" in the file`);
              tally.marks += 1;
            } else if (c.kind === 'clinx') {
              if (published !== null) fault(faults.values, `${at} ${c.uiid}: withheld on the page, "${published}" in the file`);
              tally.withheld += 1;
            } else if (c.kind === 'typed' && published !== undefined) fault(faults.values, `${at} ${c.uiid}: typed text on the page, "${published}" in the file`);
          }
        }
      }
    }

    // The page's tables: every cell of the report is drawn once, in a table that fits the page, with HRSA's title in its heading or its key.
    const ids = new Set<string>();
    for (const t of v.tables) {
      const parts = recordsParts(t);
      const cellsOf = t.blocks.flatMap((b) => b.rows.flatMap((r) => r.cells)).filter((c) => c !== null);
      const drawn = parts.flatMap((p) => p.uiids);
      if (drawn.length !== cellsOf.length || [...drawn].sort().join('|') !== cellsOf.map((c) => c.uiid).sort().join('|')) fault(faults.drawn, `${at} ${t.name}: ${drawn.length} cells drawn of ${cellsOf.length}`);
      for (const p of parts) {
        if (ids.has(p.id)) fault(faults.drawn, `${at}: two tables with the id ${p.id}`);
        ids.add(p.id);
        if (p.columns.length > 6) fault(faults.drawn, `${at} ${p.id}: ${p.columns.length} columns`);
        if (p.rows.length === 0) fault(faults.drawn, `${at} ${p.id}: no line`);
        for (const c of p.columns.slice(1)) {
          if (!p.rows.some((r) => textOf(r[c.key]) !== '')) fault(faults.drawn, `${at} ${p.id}: nothing under "${c.label}"`);
          // A heading never wraps, so a title too long for its column needs a short form (SHORT_COLUMNS).
          if (p.columns.length > 2 && c.label.length > (p.width === 'narrow' ? 14 : 19)) fault(faults.drawn, `${at} ${p.id}: the heading "${c.label}" is too long for its column`);
          // HRSA's title of the column is its heading, or stands in the key.
          if (c.label !== 'Answer' && !/^Column \([a-z]\)$/.test(c.label) && !t.blocks.some((b) => b.columns.some((x) => (p.note ? p.note.includes(x.title) && shortColumn(t.name, x.title) === c.label : x.title === (c.full ?? c.label))))) fault(faults.drawn, `${at} ${p.id}: "${c.full ?? c.label}" is not a title of HRSA's`);
        }
      }
      // Every value stands in a table as the report has it, and every address beside its line.
      const texts = new Map<string, number>();
      for (const p of parts) for (const r of p.rows) for (const c of p.columns.slice(1)) texts.set(textOf(r[c.key]), (texts.get(textOf(r[c.key])) ?? 0) + 1);
      const addresses = new Set(parts.flatMap((p) => p.rows.flatMap((r) => (r['line'] as { sub: string }).sub.split(/[^A-Za-z0-9_]+/))));
      for (const c of cellsOf) {
        if (c.kind === 'value') {
          const left = texts.get(c.text) ?? 0;
          if (left === 0) fault(faults.drawn, `${at} ${c.uiid}: "${c.text}" is not in a table`);
          texts.set(c.text, left - 1);
        }
        if (c.ref !== '' && !c.ref.split(' ').every((part) => addresses.has(part))) fault(faults.drawn, `${at} ${c.uiid}: ${c.ref} is not beside a line`);
      }
    }
    const findings = recordsFindings(v);
    if (findings.length < 2 || findings.length > 5) fault(faults.drawn, `${at}: ${findings.length} figures at the head`);

    // The cells that hold a total sit under their own column.
    for (const g of v.glance) {
      // The page says that a full bar is the TOTAL line, and that only the table of one column has bars.
      const { bars, columns, rows } = glancePart(g);
      if (bars && g.columns.length !== 1) fault(faults.totals, `${at} ${g.id}: bars in ${g.columns.length} columns`);
      if (bars && g.id === 'glance-income') {
        const values = rows.map((r) => (r[columns[1]!.key] as { value: number }).value);
        if (!textOf(rows.at(-1)!['line']).startsWith('TOTAL') || values.at(-1) !== Math.max(...values)) fault(faults.totals, `${at}: the last line of the income table is "${textOf(rows.at(-1)!['line'])}", ${values.at(-1)}`);
        tally.incomeBars += 1;
      }
      for (const r of g.rows) {
        if (r.cells.length !== g.columns.length) fault(faults.totals, `${at} ${g.id}: ${r.cells.length} cells for ${g.columns.length} columns`);
        r.cells.forEach((c, i) => {
          if (c && c.columnTitle !== g.columns[i]!.title) fault(faults.totals, `${at} ${g.id}: "${c.columnTitle}" under "${g.columns[i]!.title}"`);
        });
      }
    }
  }
}

describe('the copied tables', () => {
  it('are what the pages expect, and match their record', () => {
    expect(problems({ siteRoot: root })).toEqual([]);
  });

  // Every state and territory code in HRSA's files, A to Z: the 50 states, the District of Columbia and eight territories.
  const PLACES = 'AK AL AR AS AZ CA CO CT DC DE FL FM GA GU HI IA ID IL IN KS KY LA MA MD ME MH MI MN MO MP MS MT NC ND NE NH NJ NM NV NY OH OK OR PA PR PW RI SC SD TN TX UT VA VI VT WA WI WV WY'.split(' ');

  it('hold 1,377 health centers in 59 states and territories for 2021 to 2025', () => {
    expect(PLACES).toHaveLength(59);
    expect(keys).toHaveLength(1377);
    expect(source.years).toEqual([2021, 2022, 2023, 2024, 2025]);
    expect(source.states).toEqual(PLACES);
    // One row for each health center and year HRSA's file lists it: 1,373, 1,370, 1,363, 1,359 and 1,356.
    expect(headerRows()).toHaveLength(6821);
    expect(source.years.map((y) => headerRows().filter((h) => h.year === y).length)).toEqual([1373, 1370, 1363, 1359, 1356]);
    expect(new Set(headerRows().map((h) => h.state))).toEqual(new Set(PLACES));
  });

  it('give a health center a report only for the years HRSA lists it: 25 are not in all five files', () => {
    const partial = keys.filter((k) => yearsOf(k).length < source.years.length);
    expect(partial).toHaveLength(25);
    for (const k of keys) {
      const years = yearsOf(k);
      // No gap: the years a health center is listed are next to one another.
      expect(years[years.length - 1]! - years[0]!).toBe(years.length - 1);
      expect(lastYearOf(k)).toBe(years[years.length - 1]);
      expect([...yearsOf(k), ...yearsMissing(k)].sort()).toEqual(source.years);
      expect(Object.keys(JSON.parse(rawFile(`centers/${k}.json`)).years).map(Number).sort()).toEqual(years);
    }
  });

  it('count the health centers HRSA lists in every state and territory, and agree with the list where the records cover a state', () => {
    const rows = coverageRows();
    expect(rows).toHaveLength(59 * 5);
    const latestRows = rows.filter((c) => c.year === latest);
    expect(latestRows.reduce((n, c) => n + c.healthCenters, 0)).toBe(1356);
    expect(latestRows.filter((c) => c.covered).map((c) => c.state)).toEqual(PLACES);
    for (const c of rows.filter((x) => x.covered)) expect(headerRows().filter((h) => h.state === c.state && h.year === c.year), `${c.state} ${c.year}`).toHaveLength(c.healthCenters);
    // Every code in the file has a tile on the map.
    for (const c of latestRows) expect(MAP_PLACES.some((p) => p.code === c.state), c.state).toBe(true);
  });

  it('name the states coming next: each is in HRSA\'s file and none has its reports here yet', () => {
    const latestRows = coverageRows().filter((c) => c.year === latest);
    for (const code of NEXT_STATES) {
      const row = latestRows.find((c) => c.state === code);
      expect(row, code).toBeDefined();
      expect(row!.covered, `${code} has its reports here, so it is no longer coming next`).toBe(false);
    }
    expect(listWords(['Florida'])).toBe('Florida');
    expect(listWords(['Florida', 'Georgia'])).toBe('Florida and Georgia');
    expect(listWords(['Florida', 'Georgia', 'Virginia'])).toBe('Florida, Georgia and Virginia');
  });

  it('say where each workbook came from, with a SHA-256 and a day', () => {
    for (const year of source.years) {
      const w = source.workbooks[String(year)]!;
      expect(w.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(w.url).toBe(`https://data.hrsa.gov/DataDownload/StaticDocuments/H80-${year}.xlsx`);
      expect(w.retrieved_utc).toMatch(/^2026-11-16T/);
      expect(w.reads).toBe('two_reads');
    }
  });

  it('never carry something shaped like an email address or a telephone number', () => {
    const email = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/;
    const phone = /(?<![0-9])\(?[0-9]{3}\)?[-. ][0-9]{3}[-. ][0-9]{4}(?![0-9])/;
    const names = ['health-centers.csv', 'lines.csv', 'notes.csv', 'coverage.csv', 'SOURCE.json', ...keys.map((k) => `centers/${k}.json`)];
    for (const name of names) {
      const text = copy(name);
      expect(email.test(text), name).toBe(false);
      expect(phone.test(text), name).toBe(false);
    }
  });

  it('leave out the files that are not shown', () => {
    const folder = join(root, 'src', 'data', 'health-centers', 'records');
    const have = readdirSync(folder);
    for (const name of ['differences.csv', 'sum_rules.csv', 'values.csv', 'line_comparison.csv', 'index.json']) expect(have).not.toContain(name);
  });

  it('are refused by the checks when a file is changed', () => {
    const files: Record<string, string> = { 'health-centers.csv': copy('health-centers.csv'), 'lines.csv': copy('lines.csv'), 'notes.csv': copy('notes.csv'), 'coverage.csv': copy('coverage.csv') };
    for (const k of keys) files[`centers/${k}.json`] = copy(`centers/${k}.json`);
    expect(shapeProblems({ ...files })).toEqual([]);
    expect(shapeProblems({ ...files, 'lines.csv': files['lines.csv']!.replace('year,uiid', 'year,id') }).length).toBeGreaterThan(0);
    const withEmail = { ...files, 'notes.csv': `${files['notes.csv']}\n2021,x,y,z,a@b.org,e` };
    expect(shapeProblems(withEmail).some((p) => /email/.test(p))).toBe(true);
    const missing = { ...files };
    delete missing['centers/010030.json'];
    expect(shapeProblems(missing).some((p) => /010030/.test(p))).toBe(true);
    // A count that differs from the list, and a state the pages cover marked as not covered.
    const miscounted = { ...files, 'coverage.csv': files['coverage.csv']!.replace('2025,RI,8,yes', '2025,RI,9,yes') };
    expect(shapeProblems(miscounted).some((p) => /2025\/RI counts 9/.test(p))).toBe(true);
    const underclaimed = { ...files, 'coverage.csv': files['coverage.csv']!.replace('2025,AK,27,yes', '2025,AK,27,no') };
    expect(shapeProblems(underclaimed).some((p) => /2025\/AK/.test(p))).toBe(true);
  }, 300_000);

  it('read the same with the sync script and the site', () => {
    expect(nodeParseCsv(copy('lines.csv')).records).toHaveLength(parseCsv(copy('lines.csv')).length);
  });
});

describe('the addresses', () => {
  const paths = seen.map((v) => v.path);

  it('are one for each health center and year, each unique, lower case and ending with a slash', () => {
    expect(seen).toHaveLength(6821);
    expect(new Set(paths).size).toBe(paths.length);
    for (const p of paths) expect(p).toMatch(/^\/health-centers\/records\/[0-9a-z]+\/(20(2[1-4])\/)?$/);
    for (const k of keys) {
      // The short address is the latest report HRSA's files hold for the health center.
      expect(centerPath(k, lastYearOf(k))).toBe(`/health-centers/records/${slugOf(k)}/`);
      for (const y of yearsOf(k).filter((x) => x !== lastYearOf(k))) expect(centerPath(k, y)).toBe(`/health-centers/records/${slugOf(k)}/${y}/`);
    }
  });

  it('give the latest year no year in the address, and every other year its own', () => {
    expect(paths.filter((p) => !/\/20\d\d\/$/.test(p))).toHaveLength(1377);
    expect(paths.filter((p) => /\/2025\/$/.test(p))).toHaveLength(0);
  });
});

describe('the list', () => {
  const list = listRows();

  it('has the 1,377 health centers, by state A to Z and by name A to Z within a state', () => {
    expect(list).toHaveLength(1377);
    const order = (a: (typeof list)[number], b: (typeof list)[number]) => a.stateName.localeCompare(b.stateName, 'en') || a.name.localeCompare(b.name, 'en') || a.key.localeCompare(b.key, 'en');
    expect([...list].sort(order).map((r) => r.key)).toEqual(list.map((r) => r.key));
    for (const r of list) {
      // The name and city are those of the latest file that lists the health center.
      const h = headerRows().find((x) => x.key === r.key && x.year === lastYearOf(r.key))!;
      expect(r.name).toBe(h.name);
      expect(r.city).toBe(h.city);
      expect(r.lastYear).toBe(h.year);
      expect(r.years).toEqual(yearsOf(r.key));
      expect(r.path).toBe(centerPath(r.key, r.lastYear));
    }
  });

  it('groups the list by state, one group for each place, with every health center in one group', () => {
    const groups = listByState();
    expect(groups.map((g) => g.name)).toEqual([...groups.map((g) => g.name)].sort((a, b) => a.localeCompare(b, 'en')));
    expect(groups).toHaveLength(59);
    expect(groups.reduce((n, g) => n + g.rows.length, 0)).toBe(list.length);
    for (const g of groups) {
      expect(g.rows.every((r) => r.state === g.code)).toBe(true);
      expect(g.rows).toHaveLength(new Set(headerRows().filter((h) => h.state === g.code).map((h) => h.key)).size);
      expect(statePath(g.code)).toBe(`/health-centers/records/${g.code.toLowerCase()}/`);
    }
    expect(placesWords(groups.map((g) => g.code))).toBe('59 states and territories');
    expect(placesWords(['CT', 'DC', 'DE', 'MA', 'MD', 'ME', 'NH', 'NJ', 'NY', 'PA', 'RI', 'VT'])).toBe('eleven states and the District of Columbia');
    expect(placesWords(['MA', 'RI'])).toBe('two states');
  });
});

describe('a page: counts', () => {
  it('has a table for each table of the dictionary of its year, with every line of it', () => {
    expect(faults.tables).toEqual([]);
  });

  it('stands for every row of the file\'s list of sites, and lists as many ZIP code rows as the file holds', () => {
    expect(faults.sites).toEqual([]);
  });

  it('shows a site once where HRSA prints it twice, and keeps separate sites that HRSA prints alike', () => {
    // HRSA's own rows, the sites shown, and the rows kept apart. The lists of 2021 to 2023 name both sites of 09E01144.
    expect(repeats).toEqual({
      '056620 2022': { rows: 11, shown: 10, alike: 0 },
      '056620 2023': { rows: 11, shown: 10, alike: 0 },
      '056620 2024': { rows: 10, shown: 9, alike: 0 },
      '056620 2025': { rows: 10, shown: 9, alike: 0 },
      '076290 2023': { rows: 22, shown: 21, alike: 0 },
      '076290 2024': { rows: 23, shown: 22, alike: 0 },
      '076290 2025': { rows: 24, shown: 23, alike: 0 },
      '083930 2021': { rows: 10, shown: 5, alike: 0 },
      '083930 2022': { rows: 10, shown: 5, alike: 0 },
      '083930 2023': { rows: 14, shown: 7, alike: 0 },
      '083930 2024': { rows: 22, shown: 11, alike: 0 },
      '083930 2025': { rows: 22, shown: 11, alike: 0 },
      '09E01144 2024': { rows: 16, shown: 16, alike: 2 },
      '09E01144 2025': { rows: 21, shown: 21, alike: 2 },
    });
    const says = (key: string, year: number): string => recordsFindings(buildYearView(key, year)).find((f) => f.source.href === '#sites')!.say;
    expect(says('083930', 2025)).toBe('Sites HRSA lists for the health center in 2025. Its list prints 11 of them twice.');
    expect(says('056620', 2025)).toBe('Sites HRSA lists for the health center in 2025. Its list prints one of them twice.');
    expect(says('010030', 2025)).toBe('Sites HRSA lists for the health center in 2025.');
    expect(sitesPoint(buildYearView('083930', 2025))).toBe("The 11 sites on HRSA's list for 2025, in the file's order, as of 12/31/2025 11:59 PM EST. HRSA's list has 22 rows: 11 sites are printed twice, and each is shown here once. HRSA marks each of them Active.");
    expect(sitesPoint(buildYearView('056620', 2025))).toContain("HRSA's list has 10 rows: one site is printed twice, and it is shown here once.");
    expect(sitesPoint(buildYearView('09E01144', 2025))).toContain("Two rows are alike, at 4137 Verdugo Rd, Los Angeles, CA 90065-3820. HRSA's lists for 2021, 2022 and 2023 name two such sites there, so each row is shown.");
  });

  it('takes two rows for one site only when they agree in every column', () => {
    const columns = ['sheet_row', 'site_name', 'location_type', 'street', 'city', 'state', 'weekly_hours_as_published'];
    const row = (n: number, name: string, type = 'Permanent', hours = '40.00'): string[] => [String(n), name, type, '1 Main St', 'Helena', 'MT', hours];
    const shown = (...rows: string[][]): number[] => distinctSites(2025, { 2025: { columns, rows } }).rows.map((r) => r.times);
    expect(shown(row(2, 'Clinic'), row(3, 'Clinic'))).toEqual([2]);
    // One address, one name: a mobile unit, or other hours, is a site of its own.
    expect(shown(row(2, 'Clinic'), row(3, 'Clinic', 'Mobile Van'))).toEqual([1, 1]);
    expect(shown(row(2, 'Clinic'), row(3, 'Clinic', 'Permanent', '8.00'))).toEqual([1, 1]);
    // Another year's list names two sites there: both rows stay. A new name for one site does not make it two.
    const now = { columns, rows: [row(2, 'Clinic'), row(3, 'Clinic')] };
    const both = distinctSites(2025, { 2024: { columns, rows: [row(2, 'Clinic East'), row(3, 'Clinic West')] }, 2025: now });
    expect(both.rows.map((r) => r.times)).toEqual([1, 1]);
    expect(both.alike.map((a) => a.years)).toEqual([[2024]]);
    expect(distinctSites(2025, { 2024: { columns, rows: [row(2, 'Clinic East')] }, 2025: now }).rows.map((r) => r.times)).toEqual([2]);
    expect(distinctSites(2025, { 2024: { columns, rows: [row(2, 'Clinic East'), row(3, 'Clinic East')] }, 2025: now }).rows.map((r) => r.times)).toEqual([2]);
  });

  it('gives the status HRSA marks on the sites: two in all are Terminated', () => {
    expect(otherStatus).toHaveLength(2);
    expect(otherStatus.map((s) => s.slice(0, 13)).sort()).toEqual(['04E00480 2025', '04E01082 2023']);
    expect(otherStatus.every((s) => s.endsWith(', Terminated'))).toBe(true);
    expect(sitesPoint(buildYearView('04E00480', 2025))).toMatch(/ HRSA marks one of them Terminated\.$/);
    expect(sitesPoint(buildYearView('010030', 2025))).toMatch(/ HRSA marks each of them Active\.$/);
  });

  it('prints the characters of a site\'s name and street, not HRSA\'s codes for them', () => {
    expect(plainText('Women&#39;s Care of the Bluegrass')).toBe("Women's Care of the Bluegrass");
    expect(plainText('101 Winston Way  STE C &amp; D')).toBe('101 Winston Way  STE C & D');
    expect(plainText('Calle Jos&#233; &quot;A&quot;')).toBe('Calle José "A"');
    expect(plainText('A &unknown; B & C')).toBe('A &unknown; B & C');
    const site = buildYearView('0452070', 2025).sites.find((s) => s.address.startsWith('1106 N Dixie Hwy'));
    expect(site?.address).toMatch(/, KY$/);
  });

  it('says for 2021 and 2022 how many cells the file has, and for 2021 how its line numbers read', () => {
    const cells = (year: number, table?: string): number => linesOf(year).filter((l) => table === undefined || l.table === table).length;
    expect([2021, 2022, 2023, 2024, 2025].map((y) => cells(y))).toEqual([1050, 1050, 2024, 2025, 2034]);
    // "Most of the difference is in Tables 3B and 7."
    for (const year of [2021, 2022]) {
      const more = cells(2025, 'Table 3B') - cells(year, 'Table 3B') + cells(2025, 'Table 7') - cells(year, 'Table 7');
      expect(more / (cells(2025) - cells(year))).toBeGreaterThan(0.5);
    }
    // "Line 809 is line 8, and Line 2614 is line 26": the same title in the same table a year later.
    for (const [table, line, later] of [['Table 3B', 'L809', 'L8'], ['Table 4', 'L2614', 'L26']] as const) {
      const title = (year: number, code: string): string | undefined => linesOf(year).find((l) => l.table === table && l.line === code)?.lineTitle;
      expect(title(2021, line)).toBeDefined();
      expect(title(2021, line)).toBe(title(2022, later));
    }
  });

  it('withholds by ClinX the 833 cells the data says it withheld, and no others', () => {
    const total = seen.reduce((n, v) => n + v.clinxWithheld, 0);
    expect(total).toBe(833);
    expect(seen.filter((v) => v.clinxWithheld > 0).every((v) => v.year === 2021 || v.year === 2022)).toBe(true);
  });

  it('says an unnamed row in one sentence for each table of a year that has them', () => {
    const v2021 = seen.filter((v) => v.year === 2021);
    // HRSA's 2021 file has a named row for 94 of the 1,373 health centers and none for the other 1,279 (table_status.csv).
    for (const name of ['Table 5', 'Table 8A', 'Table 9D']) expect(v2021.filter((v) => v.tables.find((t) => t.name === name)!.status === 'unnamed'), name).toHaveLength(1279);
    const v2025 = seen.filter((v) => v.year === 2025);
    expect(v2025.every((v) => v.tables.every((t) => t.status === 'present'))).toBe(true);
    // A table where every cell is one mark is one sentence, not a grid of marks.
    const confidential = v2025.flatMap((v) => v.tables.filter((t) => t.onlyMark === 'withheld_confidential'));
    expect(confidential.length).toBeGreaterThan(30);
    for (const t of confidential) expect(['Table 5', 'Table 8A', 'Table 9D']).toContain(t.name);
  });
});

describe('a page: published values', () => {
  it('prints every value as published: only separators and a dollar sign are drawn', () => {
    expect(faults.values).toEqual([]);
    // Every cell of the files is on a page: a value, a mark or a cell ClinX withheld (9,931,615 cells in all, 3,585,928 of them marks).
    expect(tally.checked + tally.marks + tally.withheld).toBe(tally.held);
    expect(tally.held).toBe(9931615);
    expect(tally.marks).toBe(2397824 + 940280 + 247824);
    expect(tally.withheld).toBe(833);
  });

  it('matches the values of the engine file for a sample of cells', () => {
    // Example row of the engine: 2021,010030,T3a_L10_Ca,3,165,165,,two_reads
    const v = buildYearView('010030', 2021);
    const cell = v.tables.find((t) => t.name === 'Table 3A')!.blocks[0]!.rows.flatMap((r) => r.cells).find((c) => c?.uiid === 'T3a_L10_Ca')!;
    expect(cell.text).toBe('165');
    expect(cell.ref).toBe('U3');
    const total = buildYearView('010030', 2025).glance.find((g) => g.id === 'glance-patients')!.rows[0]!.cells[0]!;
    expect(total.text.replace(/,/g, '')).toBe(JSON.parse(rawFile('centers/010030.json')).years['2025'].values['T3b_L8_Cd']);
  });

  it('shows the cells that hold a total as the file holds them, and never a sum of its own', () => {
    expect(faults.totals).toEqual([]);
    expect(tally.incomeBars).toBe(6470);
    expect(buildYearView('010030', 2025).glance.map((g) => g.id)).toEqual(['glance-patients', 'glance-income', 'glance-insurance', 'glance-visits']);
    // A bar stands beside a published figure only: a mark or a withheld cell carries no value to draw.
    for (const year of [2021, 2025]) {
      for (const g of buildYearView('011820', year).glance) {
        const { columns, rows } = glancePart(g);
        g.rows.forEach((r, n) => r.cells.forEach((c, at) => {
          const cell = rows[n]![`c${at}`];
          const value = typeof cell === 'object' && 'value' in cell ? cell.value : undefined;
          expect(value).toBe(c?.kind === 'value' ? Number(c.raw) : undefined);
        }));
        const figures = g.columns.length === 1 && g.rows.every((r) => r.cells.every((c) => c?.kind === 'value'));
        for (const c of columns.slice(1)) expect(c.bar !== undefined).toBe(figures);
      }
    }
  });

  it('opens with two to five figures, each a cell of the report or a count of its rows', () => {
    const v = buildYearView('010030', 2025);
    const [patients] = recordsFindings(v);
    expect(patients!.figure).toBe(v.glance.find((g) => g.id === 'glance-patients')!.rows[0]!.cells[0]!.text);
    expect(patients!.say).toBe('Total patients the health center reported for 2025.');
    expect(patients!.source.href).toBe('#table-3b');
    // Clinic and virtual visits are two columns of one line, and neither is all visits.
    const shown = buildYearView('045800', 2023);
    expect(recordsFindings(shown).slice(1, 3).map((f) => f.say)).toEqual(['Clinic Visits in 2023, from the Grand Total line of Table 5.', 'Virtual Visits in 2023, from the Grand Total line of Table 5.']);
    expect(shown.glance.find((g) => g.id === 'glance-visits')!.rows[0]!.title).toMatch(/^Grand Total/);
  });

  it('draws separators and the dollar sign, and leaves everything else as published', () => {
    expect(showValue('20407', 'other').text).toBe('20,407');
    expect(showValue('1234567', 'patients').text).toBe('1,234,567');
    expect(showValue('1234567', 'dollars').text).toBe('$1,234,567');
    expect(showValue('-1234', 'dollars').text).toBe('-$1,234');
    expect(showValue('1234.50', 'dollars').text).toBe('$1,234.50');
    expect(showValue('12.34', 'fte').text).toBe('12.34');
    expect(showValue('007', 'patients').text).toBe('007');
    expect(showValue('0', 'patients').text).toBe('0');
    expect(showValue('Yes', 'text').text).toBe('Yes');
    expect(showValue('1234', 'text').text).toBe('1234');
    expect(showValue('16004600', 'other', 'ONC-certified Health IT Product List Number HIT Column B').text).toBe('16004600');
    expect(showValue('1e+05', 'dollars')).toEqual({ text: '1e+05', exponent: true });
  });

  it('marks every number published with an exponent', () => {
    const notes = parseCsv(copy('notes.csv'));
    expect(notes.length).toBeGreaterThan(0);
    let marked = 0;
    for (const n of notes) {
      const v = buildYearView(n['health_center']!, Number(n['year']));
      const cell = v.tables.flatMap((t) => t.blocks.flatMap((b) => b.rows.flatMap((r) => r.cells))).find((c) => c?.uiid === n['uiid']);
      expect(cell?.text).toBe(n['value_as_published']);
      expect(cell?.exponent).toBe(true);
      marked += 1;
    }
    expect(marked).toBe(notes.length);
  });
});

describe('marks', () => {
  it('are HRSA\'s three, with the cover sheet\'s words', () => {
    expect(MARKS.map((m) => m.mark)).toEqual(['-', '--', '---']);
    expect(MARKS.map((m) => m.cover)).toEqual([
      'no data entry by health center',
      'suppressed patient counts between 1-15 to protect patient privacy',
      'suppressed health center confidential data',
    ]);
  });

  it('are shown in words by the page and never as a bare dash', () => {
    expect(kitLib).toContain('cellWords(c)');
    expect(tableComponent).not.toMatch(/>\s*-\s*</);
    expect(centerPage).toContain('MARKS.map');
  });
});

describe('the head of a page', () => {
  it('says in one sentence where a name differs between years', () => {
    const renamed = keys.filter((k) => nameSentence(k) !== '');
    expect(renamed).toHaveLength(74);
    for (const k of renamed) {
      const sentence = nameSentence(k);
      let rest = sentence;
      for (const h of headerRows().filter((x) => x.key === k)) {
        expect(sentence).toContain(h.name);
        rest = rest.replaceAll(h.name, '');
      }
      // One sentence. A name can hold a full stop of its own (ST. ..., INC.), so the names are taken out first.
      expect(rest.split('. ').length).toBe(1);
    }
    expect(nameSentence('010030')).toBe('');
  });

  it('names the funding types HRSA marks TRUE, with its flag', () => {
    for (const h of headerRows()) {
      const types = fundingTypes(h);
      expect(types).toHaveLength(Object.values(h.flags).filter((f) => f === 'TRUE').length);
      for (const t of types) expect(t.words).not.toBe('');
    }
    expect(fundingTypes(headerRows().find((h) => h.key === '010030' && h.year === 2025)!)).toEqual([{ flag: 'CHC', words: 'Community Health Center' }]);
  });

  it('writes days the way the site does', () => {
    expect(formatDay('2026-11-16')).toBe('16 November 2026');
    expect(refreshDay('05/07/2026 12:00 AM EST')).toBe('7 May 2026');
  });
});

describe('the pages\' own words', () => {
  const banned = /\b(best|highest|lowest|worst|simply|just|seamless|seamlessly|powerful|unlock|dive)\b|\btop[ \t]/i;
  const dash = /—/;

  it('hold no banned word and no em dash', () => {
    for (const [name, text] of Object.entries(ownFiles)) {
      expect(dash.test(text), `${name} has an em dash`).toBe(false);
      // The words of the page are in the markup and the strings; code and comments are read too, which is stricter.
      const hit = banned.exec(text);
      expect(hit, `${name}: ${hit?.[0]}`).toBeNull();
    }
  });

  it('print nothing as markup', () => {
    for (const [name, text] of Object.entries(ownFiles)) {
      expect(/set:html|innerHTML|is:inline|dangerouslySetInnerHTML|outerHTML|insertAdjacentHTML/.test(text), name).toBe(false);
    }
  });

  it('bring no stylesheet, style or color of their own', () => {
    for (const [name, text] of Object.entries(ownFiles)) {
      expect(/#[0-9a-fA-F]{6}\b|\brgba?\(|\bhsla?\(/.test(text), name).toBe(false);
      expect(/<style|\bstyle=|styles\//.test(text), name).toBe(false);
    }
  });

  it('give no advice and no comparison', () => {
    for (const [name, text] of Object.entries({ centerPage, listPage, statePage, tableComponent, medicarePart, kitLib, mapLib })) {
      expect(/\byou\b|\byour\b|\bshould\b|\bmust\b|\bcompare[sd]? with\b|\brank(ed|ing|s)?\b/i.test(text.replace(/(No health center|Nothing) is ranked( or compared with another)?/g, '')), name).toBe(false);
    }
  });
});

describe('the built pages', () => {
  const dist = join(root, 'dist', 'health-centers', 'records');
  const built = existsSync(dist);
  const pages = (): string[] => {
    const out: string[] = [];
    const walk = (dir: string) => {
      for (const n of readdirSync(dir)) {
        const p = join(dir, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (n === 'index.html') out.push(p);
      }
    };
    walk(dist);
    return out;
  };

  it.runIf(built)('are 6,881, none over 1.5 MB, with no email or telephone shape and no em dash of the site\'s own', () => {
    const all = pages();
    // A site name HRSA prints with a long dash is shown as published; the page's own words never hold one.
    const escaped = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    const asPublished = [...publishedDashes].flatMap((name) => [name, escaped(name)]).sort((a, b) => b.length - a.length);
    expect(asPublished.length).toBeGreaterThan(0);
    // 6,821 reports, the front page and a page for each of the 59 states and territories.
    expect(all).toHaveLength(6821 + 1 + 59);
    const email = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/;
    const phone = /(?<![0-9])\(?[0-9]{3}\)?[-. ][0-9]{3}[-. ][0-9]{4}(?![0-9])/;
    for (const p of all) {
      const html = readFileSync(p, 'utf8');
      expect(html.length, p).toBeLessThan(1_500_000);
      const text = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]*>/g, ' ');
      expect(email.test(text), p).toBe(false);
      expect(phone.test(text), p).toBe(false);
      let own = html;
      if (dash.test(own)) for (const name of asPublished) own = own.replaceAll(name, '');
      expect(dash.test(own), p).toBe(false);
      expect(/<script\b(?![^>]*\bsrc=)[^>]*>(?!\s*<\/script>)/.test(html.replace(/<script[^>]*type="application\/ld\+json"[\s\S]*?<\/script>/g, '')), p).toBe(false);
    }
  }, 600_000);

  it.runIf(built)('print the counts the data holds', () => {
    const html = readFileSync(join(dist, '010030', 'index.html'), 'utf8');
    const v = buildYearView('010030', 2025);
    expect(html).toContain(`The ${v.sites.length} sites on HRSA`);
    expect(html).toContain(`file lists ${v.zips.length} ZIP code rows`);
    expect(html).toContain('<h1>HOLYOKE HEALTH CENTER, INC.</h1>');
    // The front page lists every health center once by name, and leads to a page for each state and territory.
    const list = readFileSync(join(dist, 'index.html'), 'utf8');
    const rowsOf = (html: string, id: string): string[] => /<tbody[^>]*>([\s\S]*?)<\/tbody>/.exec(html.slice(html.indexOf(`id="${id}-rows"`) - 40))?.[1]!.match(/<tr\b[\s\S]*?<\/tr>/g) ?? [];
    expect(rowsOf(list, 'names')).toHaveLength(1377);
    for (const r of listByName()) expect(list, r.key).toContain(`href="${r.path}"`);
    // The choice on cost tables finds the ones HRSA withholds in the latest year, and no other.
    const cost = costYears().at(-1)!;
    const withheld = rowsOf(list, 'names').filter((r) => r.includes('data-k-f-cost="withheld"'));
    expect(withheld).toHaveLength(cost.withheld.size);
    for (const r of withheld) expect(cost.withheld.has(/\/health-centers\/records\/([^/"]+)\//.exec(r)![1]!.toUpperCase()), r.slice(0, 200)).toBe(true);
    expect(rowsOf(list, 'names').filter((r) => r.includes('data-k-f-cost="published"'))).toHaveLength(cost.all - cost.withheld.size);
    expect(listByName().map((r) => r.key).sort()).toEqual(listRows().map((r) => r.key).sort());
    for (const g of listByState()) {
      expect(list).toContain(`href="${statePath(g.code)}"`);
      // A state's page lists each of its health centers once, and no other.
      const page = readFileSync(join(dist, g.code.toLowerCase(), 'index.html'), 'utf8');
      expect(rowsOf(page, 'centers'), g.code).toHaveLength(g.rows.length);
      for (const r of g.rows) expect(page, `${g.code} ${r.key}`).toContain(`href="${r.path}"`);
      expect(page).toContain(`<h1>${g.name} health centers</h1>`);
    }
  });

  const dash = /—/;
});

describe('the tables of a page', () => {
  it('draw every cell of the report once, in tables that fit the page', () => {
    expect(faults.drawn).toEqual([]);
  });

  it('read the code at the end of a column title', () => {
    expect(columnParts('Yes, Cuban (a3)')).toEqual({ words: 'Yes, Cuban', code: 'a3' });
    expect(columnParts('Total (d) (Sum Columns a+b+c)')).toEqual({ words: 'Total', code: 'd' });
    expect(columnParts('Others')).toEqual({ words: 'Others', code: '' });
  });

  it('shorten only the headings they have a short form for, and keep HRSA\'s title in the key', () => {
    expect(shortColumn('Table 3B', 'Yes, Puerto Rican (a2)')).toBe('Puerto Rican');
    expect(shortColumn('Table 5', 'FTEs (a)')).toBe('FTEs');
    const columns = recordsParts(buildYearView('010030', 2025).tables.find((t) => t.name === 'Table 3B')!).flatMap((p) => p.columns);
    expect(columns.find((c) => c.label === 'Puerto Rican')?.full).toBe('Yes, Puerto Rican (a2)');
    // Where HRSA's table has no cell for a line and a column, the cell says so, and does not say that nothing was asked.
    expect(NOT_ASKED).toBe('No such cell');
    const staff = recordsParts(buildYearView('045800', 2023).tables.find((t) => t.name === 'Table 5')!)[0]!;
    expect(staff.rows[0]![staff.columns.find((c) => c.label === 'Patients')!.key]).toEqual({ text: '', sub: NOT_ASKED });
    // Titles that share most of their words are told in one sentence under the table, and not in a key.
    const told = recordsParts(buildYearView('010030', 2025).tables.find((t) => t.name === 'Table 3B')!).filter((p) => p.note);
    expect(told.map((p) => p.columns.map((c) => c.label))).toEqual([['Line', 'Another origin', 'Hispanic, combined', 'Total Hispanic']]);
    expect(told[0]!.columns.some((c) => c.full)).toBe(false);
    expect(told[0]!.note).toContain('Yes, Another Hispanic, Latino/a, or Spanish Origin (a4)');
  });
});
