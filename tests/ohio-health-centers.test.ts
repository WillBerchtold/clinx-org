import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import grantsCsv from '../src/data/ohio-health-centers/grants.csv?raw';
import headerCsv from '../src/data/health-centers/records/health-centers.csv?raw';
import { parseCsv } from '../src/lib/csv';
import { dollars, filers } from '../src/lib/ohio-accounting';
import { BANDS, COMPARED, GRANT_COLUMNS, HEALTH_CENTERS_CSV, LARGEST_NAME, healthCentersCsv, largest, listedElsewhere, moreThanGrants, ohioGrants, totals } from '../src/lib/ohio-grants';
import { num, recount } from './ohio-recount';

/**
 * Ohio's health centers, 340B beside the federal grants. The headline counts and sums are made a second time here:
 * the 340B amounts from the dataset's own file (tests/ohio-recount.ts) and the grants from the kept rows of HRSA's
 * workbook, joined again on the grant number, with ordinary numbers and none of the site's functions.
 */
const COSTS = ['contract_pharmacies', 'third_party_administrators', 'consultants', 'software_it', 'other_external', 'staffing', 'internal_it', 'other_internal'];
const list = parseCsv(grantsCsv);
const ohio = parseCsv(headerCsv).filter((r) => r['year'] === '2025' && r['state'] === 'OH');
const grantLines = (key: string): { all: number; program: number } => {
  const { values } = (JSON.parse(readFileSync(`src/data/health-centers/records/centers/${key}.json`, 'utf8')) as { years: Record<string, { values: Record<string, string> }> }).years['2025']!;
  return { all: Number(values['T9e_L1_Ca']), program: Number(values['T9e_L1g_Ca']) };
};
const again = list.flatMap((r) => {
  const id = r['filing_id']!;
  const reports = ohio.filter((h) => h['grant_number'] === r['grant_number']);
  if (reports.length !== 1) return [];
  const { left: amount, ways } = recount(id);
  return [{ id, grant: r['grant_number']!, left: amount, own: ways['in-house'].left, after: amount - COSTS.reduce((a, l) => a + (num(`${id}|costs|${l}`) ?? 0), 0), ...grantLines(reports[0]!['health_center']!) }];
});
const add = (values: readonly number[]): number => values.reduce((a, v) => a + v, 0);
const middle = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(half)]! : (sorted[half - 1]! + sorted[half]!) / 2;
};
const SIGNATURE = 'oh-2025-chc30718';
const { centers, notJoined, noWorkbook } = ohioGrants();
const more = again.filter((r) => r.left > r.all);
const notMore = again.filter((r) => r.left <= r.all);

describe('the joining', () => {
  it('uses each grant number once, and only an exact one', () => {
    expect(list).toHaveLength(51);
    expect(new Set(list.map((r) => r['filing_id'])).size).toBe(51);
    const grants = list.map((r) => r['grant_number']!).filter((g) => g !== '');
    expect(new Set(grants).size).toBe(grants.length);
    for (const g of grants) expect(g).toMatch(/^[A-Z0-9]{10}$/);
  });

  it('joins 41 workbooks and gives a reason for each of the other 10', () => {
    expect([centers.length, again.length]).toEqual([41, 41]);
    expect(centers.map((c) => `${c.filer.id} ${c.grant}`).sort()).toEqual(again.map((r) => `${r.id} ${r.grant}`).sort());
    expect(notJoined.map((n) => `${n.id}: ${n.why}`).sort()).toEqual([
      'CH05166: not in list', 'CH053086: not in list', 'CHC08238-00: another state',
      ...['369', '396', '415', '438', '452', '467', '470'].map((n) => `FQHCLA${n}: look-alike`),
    ].sort());
    const joined = new Set(again.map((r) => r.grant));
    expect(noWorkbook).toHaveLength(10);
    expect(noWorkbook.map((h) => h.grant).sort()).toEqual(ohio.map((h) => h['grant_number']!).filter((g) => !joined.has(g)).sort());
  });

  it('keeps the centers in name order', () => {
    const names = centers.map((c) => c.filer.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
  });

  it("says whose ID it is when HRSA's list places it in another state", () => {
    expect(listedElsewhere('oh-2025-chc0823800')).toEqual({ name: 'CHANGE, INC', city: 'Weirton', state: 'WV' });
    expect(listedElsewhere('oh-2025-ch05166')).toBeUndefined();
    // The dataset says the same in its own column, and its page follows that column.
    const outside = filers().filter((f) => f.view.entities[0]!.entity.hrsaMatch === "in HRSA's list, outside Ohio");
    expect(outside.map((f) => [f.id, f.name])).toEqual([['oh-2025-chc0823800', 'CHANGE, INC (Family Medical Care Community Health Center - Hancock County)']]);
    expect(filers().filter((f) => f.view.entities[0]!.entity.hrsaMatch === "not in HRSA's list").map((f) => f.id).sort()).toEqual(['oh-2025-ch05166', 'oh-2025-ch053086', 'oh-2025-fp44857']);
  });
});

describe('the headline figures', () => {
  it('counts the centers with more than their grants, twice', () => {
    expect([moreThanGrants(centers).length, more.length]).toEqual([20, 20]);
    expect([centers.filter((c) => c.after > c.grants).length, again.filter((r) => r.after > r.all).length]).toEqual([16, 16]);
    // The largest center is in the group with more, so without it the count is 19 of 40.
    expect(more.some((r) => r.id === SIGNATURE)).toBe(true);
    expect(COMPARED.map((k) => centers.filter((c) => c.compared === k.id).length)).toEqual([16, 4, 21]);
  });

  it('adds the amounts, twice, with and without the largest center', () => {
    const all = totals(centers);
    expect([all.left, all.costs, all.grants].map(dollars)).toEqual(['$278,364,712.63', '$99,956,342.49', '$138,671,495']);
    expect(add(again.map((r) => r.left))).toBeCloseTo(278364712.63, 1);
    expect(add(again.map((r) => r.left - r.after))).toBeCloseTo(99956342.49, 1);
    expect(add(again.map((r) => r.all))).toBe(138671495);
    const rest = again.filter((r) => r.id !== SIGNATURE);
    expect(largest().filer.id).toBe(SIGNATURE);
    expect(largest().filer.name.toUpperCase()).toContain(LARGEST_NAME.toUpperCase());
    expect(Math.max(...again.map((r) => r.left))).toBe(again.find((r) => r.id === SIGNATURE)!.left);
    expect([add(rest.map((r) => r.left)) / 1e6, add(rest.map((r) => r.all)) / 1e6].map((v) => v.toFixed(1))).toEqual(['242.4', '136.3']);
  });

  it('puts every center in one band, counted twice', () => {
    const steps: ((a: number, g: number) => boolean)[] = [(a) => a <= 0, (a, g) => a > 0 && a / g < 0.5, (a, g) => a / g >= 0.5 && a <= g, (a, g) => a > g && a / g < 2, (a, g) => a / g >= 2];
    expect(BANDS.map((b) => centers.filter((c) => b.holds(c.left, c.grants)).length)).toEqual([3, 14, 4, 2, 18]);
    expect(steps.map((s) => again.filter((r) => s(r.left, r.all)).length)).toEqual([3, 14, 4, 2, 18]);
    expect(BANDS.map((b) => centers.filter((c) => b.holds(c.after, c.grants)).length)).toEqual([8, 14, 3, 5, 11]);
    expect(steps.map((s) => again.filter((r) => s(r.after, r.all)).length)).toEqual([8, 14, 3, 5, 11]);
  });

  it('gives the middle center and the own pharmacy share of each group from the saved cells', () => {
    expect([more, notMore].map((g) => middle(g.map((r) => r.left)).toFixed(2))).toEqual(['11742455.25', '742096.48']);
    expect([more, notMore].map((g) => middle(g.map((r) => r.all)))).toEqual([3171580.5, 2638654]);
    const own = (g: typeof again): string => ((100 * add(g.map((r) => r.own))) / add(g.map((r) => r.left))).toFixed(1);
    expect([more, more.filter((r) => r.id !== SIGNATURE), notMore].map(own)).toEqual(['75.2', '71.6', '53.1']);
  });

  it('gives the program grant alone, as Methods prints it', () => {
    expect(add(again.map((r) => r.program))).toBe(133157273);
    expect([again.filter((r) => r.left > r.program).length, again.filter((r) => r.after > r.program).length]).toEqual([20, 17]);
  });
});

describe('what a center’s row says', () => {
  it("says that Pike County's amount leaves out a sheet's drug cost", () => {
    const pike = centers.find((c) => c.id === 'CH052900')!;
    expect(dollars(pike.left)).toBe('-$2,128,124.51');
    expect(pike.note).toContain('$6,345,098.30');
  });

  it('says which drug table is not counted, and only where one side is missing', () => {
    const says = [...centers, ...notJoined].filter((c) => c.note.includes('Not counted:')).map((c) => [c.filer.id, c.note.replace(/ The .*$/, '')]);
    const mine = list.flatMap((r) => { const { id, ways } = recount(r['filing_id']!); return Object.values(ways).filter((w) => !w.counts && (w.cost !== 0 || w.paid !== 0)).map((w) => `${id} ${(w.cost || w.paid).toFixed(2)}`); });
    expect(says.map(([id, note]) => `${id} ${Number(/\$([\d,.]*\d)/.exec(note!)![1]!.replace(/,/g, '')).toFixed(2)}`).sort()).toEqual(mine.sort());
    expect(centers.filter((c) => c.note.includes('Not counted:'))).toHaveLength(4);
    expect(notJoined.filter((c) => c.note !== '')).toHaveLength(1);
  });

  it('knows the one center that gives no program costs', () => {
    expect(centers.filter((c) => c.costLines === 0).map((c) => c.id)).toEqual(['CHC33658-00']);
  });
});

describe('the download', () => {
  it('has a row for each health center workbook and a described column for each field', () => {
    const file = parseCsv(healthCentersCsv());
    expect(HEALTH_CENTERS_CSV).toBe('/data/ohio-340b-health-center-grants-2025.csv');
    expect(file).toHaveLength(51);
    expect(Object.keys(file[0]!)).toEqual(GRANT_COLUMNS.map((c) => c.key));
    expect(file.filter((r) => r['joined'] === 'yes')).toHaveLength(41);
    expect(file.filter((r) => r['joined'] === 'no').every((r) => r['note'] !== '' && r['health_center_grants'] === '')).toBe(true);
    expect(add(file.filter((r) => r['joined'] === 'yes').map((r) => Number(r['payments_less_drug_cost'])))).toBeCloseTo(278364712.63, 1);
  });
});

describe('the interest ClinX declares', () => {
  it('is quoted on each page in the words of the About page', () => {
    const plain = (path: string): string => readFileSync(`src/pages/${path}`, 'utf8').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
    const about = plain('about/index.astro');
    for (const page of ['scorecard/oh/accounting/index.astro', 'scorecard/oh/health-centers/index.astro', 'scorecard/oh/money/index.astro']) {
      const quote = /its About page: “(Will works at [^”]+)”/.exec(plain(page));
      expect(quote, page).not.toBeNull();
      expect(about).toContain(quote![1]);
    }
  });
});
