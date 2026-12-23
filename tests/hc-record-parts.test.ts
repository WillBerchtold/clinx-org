import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import entitiesCsv from '../src/data/dataset/entities.csv?raw';
import filingsCsv from '../src/data/dataset/filings.csv?raw';
import ohioCsv from '../src/data/ohio-health-centers/grants.csv?raw';
import riCsv from '../src/data/rhode-island-health-centers/grants.csv?raw';
import headerCsv from '../src/data/health-centers/records/health-centers.csv?raw';
import linesCsv from '../src/data/health-centers/records/lines.csv?raw';
import fundingJson from '../src/data/health-centers/funding/opportunities.json?raw';
import centerPage from '../src/components/hc/RecordsCenterPage.astro?raw';
import statePage from '../src/components/hc/RecordsStatePage.astro?raw';
import filingPage from '../src/pages/scorecard/[state]/[slug].astro?raw';
import { parseCsv } from '../src/lib/csv';
import { amountOf, centerAnchor, grantStates } from '../src/lib/hc-grants';
import { getFunding } from '../src/lib/hc-funding';
import { costReportsOf } from '../src/lib/hc-medicare';
import { hasPeersPage } from '../src/lib/hc-peers';
import { grantStrip, moreOf, stateTotals, whyItEnds } from '../src/lib/hc-record-parts';
import { centerPath } from '../src/lib/hc-records';
import { systemCenters } from '../src/lib/hc-systems';
import { daysToApply, postedRows } from '../src/lib/kit-funding';
import { reportFor, workbookOf } from '../src/lib/ohio-grants';
import { riFilingOf, riListDay, riReportFor } from '../src/lib/ri-grants';

// These tests read every report of every health center.
vi.setConfig({ testTimeout: 60_000 });

/**
 * The parts that tie a record page to the rest of the site. Each figure is counted a second time here, from the kept
 * files themselves and with none of the site's functions: the grants by HRSA's line numbers, the withheld cost tables
 * by their cells, the Ohio and Rhode Island pairs by the grant number, the days by the calendar.
 */
const dir = 'src/data/health-centers/records/centers';
const headers = parseCsv(headerCsv);
const reports = new Map<string, { base: string; capital: string; covid: string; all: string; cost: string[]; unnamed: boolean }>();
for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const doc = JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')) as { key: string; years: Record<string, { tables: Record<string, { status: string }>; values: Record<string, string> }> };
  for (const [year, { values, tables }] of Object.entries(doc.years)) {
    const cells = new Map(Object.entries(values).map(([id, v]) => [id.toLowerCase(), v]));
    const of = (id: string): string => cells.get(id)!;
    reports.set(`${doc.key}/${year}`, { base: of('t9e_l1g_ca'), capital: of('t9e_l1k_ca'), covid: of('t9e_l1q_ca'), all: of('t9e_l1_ca'), cost: [...cells].filter(([id]) => id.startsWith('t8a_')).map(([, v]) => v), unnamed: tables['Table8A']!.status === 'row_withheld_unnamed' });
  }
}
const yearsOf = (key: string): string[] => headers.filter((h) => h['health_center'] === key).map((h) => h['year']!).sort();
const keys = [...new Set(headers.map((h) => h['health_center']!))];
const written = (raw: string): string => (raw === '-' ? 'No entry' : `$${String(Number(raw)).replace(/\B(?=(\d{3})+$)/g, ',')}`);
const amount = (raw: string): number => (raw === '-' ? 0 : Number(raw));

describe('the grants on a record page', () => {
  it('are every year the health center reported, earliest first, as its reports have them', () => {
    expect(keys).toHaveLength(1377);
    for (const key of keys) {
      const years = yearsOf(key);
      const strip = grantStrip(key, Number(years.at(-1)));
      expect(strip.map((y) => String(y.year)), key).toEqual(years);
      expect(strip.map((y) => [amountOf(y, 'base'), amountOf(y, 'covid')]), key).toEqual(years.map((y) => [written(reports.get(`${key}/${y}`)!.base), written(reports.get(`${key}/${y}`)!.covid)]));
    }
  });
  it('are on the page of the latest report only, and an earlier one links to them', () => {
    for (const key of keys) {
      for (const year of yearsOf(key)) {
        const last = year === yearsOf(key).at(-1);
        expect(grantStrip(key, Number(year)).length > 0).toBe(last);
        expect(moreOf(key, Number(year)).some((r) => r.label === 'Federal grants')).toBe(!last);
      }
    }
  });
  it('say why they stop where the later files do not list the health center, and only there', () => {
    const files = ['2021', '2022', '2023', '2024', '2025'];
    const ended = keys.filter((k) => whyItEnds(k) !== '');
    expect(ended).toHaveLength(21);
    for (const key of keys) {
      const last = yearsOf(key).at(-1)!;
      const later = files.filter((y) => y > last);
      if (later.length === 0) {
        expect(whyItEnds(key), key).toBe('');
        continue;
      }
      expect(whyItEnds(key).match(/\b20\d\d\b/g), key).toEqual([...later, last]);
    }
  });
  it('leave out line 1k and line 5, and the COVID-19 line changes its parts between years', () => {
    const titles = parseCsv(linesCsv).filter((l) => l['sheet'] === 'Table9E');
    const title = (year: string, id: string): string => titles.find((l) => l['year'] === year && l['uiid']!.toLowerCase() === id)!['line_title']!;
    expect(['2021', '2022', '2023', '2024', '2025'].map((y) => title(y, 't9e_l1q_ca').match(/\(.*\)/)![0])).toEqual(['(Sum of Lines 1l through 1p)', '(Sum of Lines 1l through 1p)', '(Sum of Lines 1l through 1p2)', '(Sum of Lines 1l through 1p2)', '(Sum of Lines 1o + 1p2)']);
    expect(title('2021', 't9e_l1o_ca')).not.toBe(title('2022', 't9e_l1o_ca'));
    expect(title('2024', 't9e_l2_ca')).toContain('Ryan White Part C');
    expect(title('2024', 't9e_l3b_ca')).toBe('Provider Relief Fund');
    expect(title('2024', 't9e_l5_ca')).toBe('Total Other Federal Grants (Sum of Lines 2 through 3b)');
    expect(centerPage).toContain('are on line 5 and are not in this table');
    expect(statePage).toContain('are on another line and are not in this total');
  });
  it('work out no change and compare nothing', () => {
    const part = centerPage.slice(centerPage.indexOf('id="grants-table"'), centerPage.indexOf('id="report"'));
    expect(part).not.toMatch(/change|percent|%|rank|sort|bar[:=]|↑|↓/i);
    expect(centerPage).toContain("show HRSA's years one at a time and calculate no change.");
  });
});

describe('more on this health center', () => {
  it('leads to the pages it has: its peers and the lists of the latest year only where it reported for it', () => {
    for (const key of keys) {
      const labels = moreOf(key, Number(yearsOf(key).at(-1))).map((r) => r.label);
      const latest = yearsOf(key).includes('2025');
      expect(hasPeersPage(key)).toBe(latest);
      expect(labels.includes('Peers')).toBe(latest);
      expect(labels.filter((l) => l === 'Care by year' || l === 'Record systems')).toHaveLength(2);
      expect(new Set(labels).size).toBe(labels.length);
      // Eight only where the site holds a 340B form and Medicare cost reports too, in Rhode Island.
      expect(labels.length, key).toBeLessThanOrEqual(8);
    }
  });
  it('promises a row in the record systems list and no name, since six health centers named no system', () => {
    const latest = systemCenters().flatMap((c) => c.years.filter((y) => y.year === 2025).map((y) => ({ key: c.key, line: y.line.id })));
    expect(new Set(latest.map((c) => c.key))).toEqual(new Set(keys.filter((k) => yearsOf(k).includes('2025'))));
    expect(latest.filter((c) => c.line === 'none').map((c) => c.key).sort()).toEqual(['011450', '0438110', '0925390', '093570', '11E01249', '11E01386']);
    expect(moreOf('011450', 2025).find((r) => r.label === 'Record systems')!.value).toBe('Find its row in the record systems list for 2025');
  });
  it('names the Medicare cost reports for exactly the health centers that have one on the page', () => {
    const withLink = keys.filter((k) => moreOf(k, Number(yearsOf(k).at(-1))).some((r) => r.href === '#medicare'));
    const stateOf = new Map(headers.map((h) => [h['health_center']!, h['state']!]));
    expect(withLink.sort()).toEqual(keys.filter((k) => ['MA', 'RI'].includes(stateOf.get(k)!) && costReportsOf(k).length > 0).sort());
    expect(withLink.length).toBeGreaterThan(20);
  });
});

describe('a 340B report and a report to HRSA', () => {
  const grantOf = parseCsv(ohioCsv).filter((r) => r['grant_number'] !== '');
  const pairs = grantOf.flatMap((r) => headers.filter((h) => h['year'] === '2025' && h['grant_number'] === r['grant_number']).map((h) => [r['filing_id']!, h['health_center']!] as const));
  const said = (key: string) => moreOf(key, 2025).filter((r) => r.label === '340B report');

  it('link to each other where they share one grant number, and nowhere else', () => {
    // 41 report from Ohio, and one from West Virginia.
    expect(pairs).toHaveLength(42);
    expect(pairs.filter(([, key]) => headers.find((h) => h['health_center'] === key)!['state'] !== 'OH')).toEqual([['oh-2025-chc0823800', '0321030']]);
    for (const [filing, key] of pairs) {
      expect(reportFor(filing)?.key, filing).toBe(key);
      expect(workbookOf(key)?.filing.filingId, key).toBe(filing);
      expect(said(key)).toEqual([{ label: '340B report', value: 'See the workbook it filed with Ohio for 2025, matched by grant number', href: workbookOf(key)!.path }]);
    }
    expect(keys.filter((k) => workbookOf(k)).sort()).toEqual(pairs.map(([, key]) => key).sort());
    for (const r of parseCsv(ohioCsv)) if (!pairs.some(([f]) => f === r['filing_id'])) expect(reportFor(r['filing_id']!), r['filing_id']).toBeUndefined();
  });
  it('lead to a page that exists', () => {
    for (const [, key] of pairs) expect(centerPath(key, 2025)).toBe(`/health-centers/records/${key.toLowerCase()}/`);
  });

  // A second way, without HRSA's 340B list. After CH, a 340B ID has HRSA's own number for the health center. After CHC, this one has the digits of its grant number.
  const filed = parseCsv(entitiesCsv).filter((e) => e['state'] === 'RI' && e['entity_type'] === 'health_center').map((e) => ({ id: e['entity_id']!.replace(/^ri-/, 'ri-2025-'), path: `/scorecard/ri/${e['entity_id']!.replace(/^ri-/, '')}/`, first: e['opais_ids_as_filed']!.split(',')[0]!.trim() }));
  const keyOf = (first: string): string | undefined =>
    headers.find((h) => h['year'] === '2025' && h['state'] === 'RI' && (/^CH\d/.test(first) ? h['health_center'] === first.slice(2) : h['grant_number'] === `H80CS${first.slice(3, 8)}`))?.['health_center'];

  it('are matched for every health center filing in Rhode Island, both ways', () => {
    expect(filed).toHaveLength(7);
    expect(parseCsv(riCsv).map((r) => r['filing_id']).sort()).toEqual(filed.map((f) => f.id).sort());
    for (const f of filed) {
      const key = keyOf(f.first)!;
      expect(riReportFor(f.id)?.key, f.id).toBe(key);
      expect(riFilingOf(key)?.entity.path, key).toBe(f.path);
      expect(said(key)).toEqual([{ label: '340B report', value: 'See the form it filed with Rhode Island for 2025, matched by grant number', href: f.path }]);
    }
    expect(keys.filter((k) => riFilingOf(k))).toHaveLength(7);
    expect(riListDay).toBe('11 November 2026');
  });
  it('are not linked for a filer that is no health center, or a health center with no filing', () => {
    const others = parseCsv(filingsCsv).filter((f) => !filed.some((h) => h.id === f['filing_id']));
    expect(others.filter((f) => f['state'] === 'RI')).toHaveLength(7);
    for (const f of others) expect(riReportFor(f['filing_id']!), f['filing_id']).toBeUndefined();
    // Tri-County Community Action Agency reports to HRSA, and ClinX shows no 340B filing of it.
    expect(riFilingOf('01E00040')).toBeUndefined();
    expect(said('01E00040')).toEqual([]);
    expect(filingPage).toContain('const report = riReportFor(filing.filingId);');
    expect(filingPage).toContain("...(report ? [{ label: 'Health center record'");
  });
});

describe('a state in the latest year', () => {
  const latest = headers.filter((h) => h['year'] === '2025');
  const states = [...new Set(headers.map((h) => h['state']!))];

  it('adds up the grants of every health center with a report, and counts the cost tables whose every cell is withheld', () => {
    let drew = 0;
    let withheld = 0;
    for (const code of states) {
      const here = latest.filter((h) => h['state'] === code).map((h) => reports.get(`${h['health_center']}/2025`)!);
      const totals = stateTotals(code);
      if (here.length < 2) {
        expect(totals, code).toBeUndefined();
        continue;
      }
      const hidden = here.filter((r) => r.unnamed || (r.cost.length > 0 && r.cost.every((v) => v === '---')));
      expect([totals!.year, totals!.centers, totals!.drew, totals!.withheld], code).toEqual([2025, here.length, here.reduce((t, r) => t + amount(r.base) + amount(r.capital) + amount(r.covid), 0), hidden.length]);
      expect(totals!.drew, code).toBe(here.reduce((t, r) => t + amount(r.all), 0));
      drew += totals!.centers;
      withheld += totals!.withheld;
    }
    expect(states.filter((s) => !stateTotals(s)).sort()).toEqual(['AS', 'GU', 'MH', 'MP', 'PW']);
    expect(drew).toBe(latest.length - 5);
    expect(withheld).toBeGreaterThan(0);
  });
  it('gives away no withheld value: no grant cell is withheld, and no cost is on the page', () => {
    for (const [where, r] of reports) for (const v of [r.base, r.capital, r.covid, r.all]) expect(v, where).toMatch(/^(?:-|\d+|\d(?:\.\d+)?e\+\d{2})$/);
    expect(statePage).not.toMatch(/reportedValue|Table8A|t8a_/i);
  });
  it('says how many the grants page counts, where that is another number', () => {
    for (const s of grantStates()) {
      const totals = stateTotals(s.code);
      if (totals) expect(totals.comparedCenters).toBeLessThanOrEqual(totals.centers);
    }
  });
});

describe('the days to apply', () => {
  const file = JSON.parse(fundingJson) as { id: string; status: string; dates: Record<string, { date: string }> }[];
  /** The days counted one by one on the calendar. */
  const walk = (from: string, to: string): number => {
    const day = new Date(`${from}T12:00:00Z`);
    let n = 0;
    while (day.toISOString().slice(0, 10) < to) {
      day.setUTCDate(day.getUTCDate() + 1);
      n += 1;
    }
    return n;
  };
  it('run from the day a notice was posted to its due date, and a forecast has none', () => {
    const data = getFunding();
    for (const o of data.opportunities) {
      const raw = file.find((f) => f.id === o.id)!;
      const [posted, due] = [raw.dates['notice_posted']?.date, raw.dates['application_due']?.date];
      expect(daysToApply(o), o.id).toBe(raw.status === 'posted' && posted && due && posted <= due ? walk(posted, due) : undefined);
    }
    const posted = data.opportunities.filter((o) => o.status === 'posted');
    expect(posted.some((o) => daysToApply(o) !== undefined)).toBe(true);
    for (const [i, row] of postedRows(posted, data.day).entries()) {
      const days = daysToApply(posted[i]!);
      expect((row['due'] as { sub?: string }).sub).toBe(days === undefined ? undefined : `${days} ${days === 1 ? 'day' : 'days'} after posting`);
    }
  });
});

describe('the anchors', () => {
  it('of the grants pages are the ones the record pages link to', () => {
    for (const key of keys.slice(0, 50)) expect(moreOf(key, Number(yearsOf(key)[0])).find((r) => r.label === 'Federal grants')?.href ?? `#${centerAnchor(key)}`).toMatch(new RegExp(`#${centerAnchor(key)}$`));
  });
});
