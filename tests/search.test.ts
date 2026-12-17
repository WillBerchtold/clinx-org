import { describe, expect, it } from 'vitest';
import { buildSearchIndex, searchIndexModule, assertLocal } from '../src/lib/search-index';
import { fold, inPageTarget, placeCodes, prepare, search, SEARCH_GROUPS, SEARCH_SCHEMA, type SearchIndex } from '../src/lib/search-match';

// The index as the browser gets it: the module's text, read back.
const text = searchIndexModule();
const index = JSON.parse(text.replace(/^export default /, '').replace(/;\n$/, '')) as SearchIndex;
const items = prepare(index.rows);
const places = placeCodes(items);
const find = (q: string) => search(items, q, places);
const group = (name: (typeof SEARCH_GROUPS)[number]) => SEARCH_GROUPS.indexOf(name);
const hrefs = (q: string, name: (typeof SEARCH_GROUPS)[number]) => find(q).find((g) => g.group === group(name))?.hits.map((h) => h.item.row[2]) ?? [];

describe('the search index', () => {
  it('is a module of one versioned value', () => {
    expect(text.startsWith('export default {')).toBe(true);
    expect(index.v).toBe(SEARCH_SCHEMA);
    expect(index).toEqual(JSON.parse(JSON.stringify(buildSearchIndex())));
  });

  it('holds every group it promises', () => {
    const count = (name: (typeof SEARCH_GROUPS)[number]) => index.rows.filter((r) => r[0] === group(name)).length;
    expect(count('Health centers')).toBe(1377);
    for (const name of SEARCH_GROUPS) expect([name, count(name) > 0]).toEqual([name, true]);
  });

  it('points only at paths on this site', () => {
    for (const r of index.rows) {
      for (const href of [r[2], ...(r[8] ?? []).map((l) => l[1])].filter(Boolean)) {
        expect(href.startsWith('/')).toBe(true);
        expect(href.startsWith('//')).toBe(false);
      }
    }
    expect(() => assertLocal('https://example.org/', 'x')).toThrow();
    expect(() => assertLocal('//example.org/', 'x')).toThrow();
    expect(() => assertLocal('javascript:alert(1)', 'x')).toThrow();
    expect(() => assertLocal('/laws/ri/#ri-2025-s114', 'x')).not.toThrow();
  });

  it('cannot be read as markup or end a script', () => {
    const LS = String.fromCharCode(0x2028);
    const odd = searchIndexModule({ v: SEARCH_SCHEMA, rows: [[0, `</script><b>x</b>${LS}y`, '/a/']] });
    expect(odd).not.toMatch(/[<>]/);
    expect(odd.includes(LS)).toBe(false);
    const back = JSON.parse(odd.replace(/^export default /, '').replace(/;\n$/, '')) as SearchIndex;
    expect(back.rows[0]![1]).toBe(`</script><b>x</b>${LS}y`);
  });

  it('carries no figure and no web address', () => {
    expect(text).not.toMatch(/https?:\/\//);
    expect(text).not.toMatch(/\$\s?\d/);
  });
});

describe('the query fixtures', () => {
  it('RI: the state first, with its pages', () => {
    const groups = find('RI');
    expect(groups[0]!.group).toBe(group('States'));
    const top = groups[0]!.hits[0]!;
    expect(top.item.row[1]).toBe('Rhode Island');
    expect(top.tier).toBe(0);
    expect(top.item.row[8]!.map((l) => l[1])).toContain('/scorecard/ri/');
    expect(top.item.row[8]!.map((l) => l[1])).toContain('/laws/ri/');
  });

  it('Rhode Island: the state first', () => {
    const groups = find('Rhode Island');
    expect(groups[0]!.group).toBe(group('States'));
    expect(groups[0]!.hits[0]!.item.row[1]).toBe('Rhode Island');
  });

  it('011990: the health center by its ID', () => {
    const groups = find('011990');
    expect(groups[0]!.group).toBe(group('Health centers'));
    expect(groups[0]!.hits[0]!.item.row[2]).toBe('/health-centers/records/011990/');
    expect(groups[0]!.hits[0]!.tier).toBe(0);
  });

  it('Blackstone: the center record and the filing, told apart', () => {
    expect(hrefs('Blackstone', 'Health centers')).toContain('/health-centers/records/011990/');
    expect(hrefs('Blackstone', '340B filers')).toContain('/scorecard/ri/blackstone-valley/');
    expect(hrefs('blackstone valley', 'Health centers')[0]).toBe('/health-centers/records/011990/');
  });

  it('CAH361326-00: the Ohio workbook by its 340B ID, typed any way', () => {
    for (const q of ['CAH361326-00', 'cah36132600', 'CAH 361326 00']) {
      const groups = find(q);
      expect(groups[0]!.group).toBe(group('340B filers'));
      expect(groups[0]!.hits[0]!.item.row[2]).toMatch(/^\/scorecard\/oh\/[a-z0-9-]+\/$/);
      expect(groups[0]!.hits[0]!.item.row[1]).toMatch(/ADAMS COUNTY/);
    }
  });

  it('HB5634: the Rhode Island bill, with or without the space', () => {
    for (const q of ['HB5634', 'HB 5634', 'h.b. 5634']) {
      const groups = find(q);
      expect(groups[0]!.group).toBe(group('Bills'));
      expect(groups[0]!.hits[0]!.item.row[2]).toBe('/bills/ri/#ri-2025-hb5634');
    }
  });

  it('"defending affordable": the bills and the law by their title', () => {
    expect(hrefs('defending affordable', 'State laws')).toContain('/laws/ri/#ri-2025-s114');
    expect(hrefs('defending affordable', 'Bills').length).toBeGreaterThan(0);
  });

  it('5-19.3-1: the law by its section number', () => {
    const groups = find('5-19.3-1');
    expect(groups[0]!.group).toBe(group('State laws'));
    expect(groups[0]!.hits[0]!.item.row[2]).toBe('/laws/ri/#ri-2025-s114');
  });

  it('no hit: nothing, and an empty box shows nothing', () => {
    expect(find('zzqxvj')).toEqual([]);
    expect(find('   ')).toEqual([]);
  });

  it('IN is Indiana, not every "clinic"', () => {
    for (const g of find('in')) for (const h of g.hits) expect(h.item.place === 'in' || h.item.hay.includes(' in ')).toBe(true);
    expect(find('in')[0]!.hits[0]!.item.row[1]).toBe('Indiana');
  });

  it('shows each address once and orders groups by their best match', () => {
    for (const q of ['health', 'ri', 'medicaid', 'hospital']) {
      const seen = new Set<string>();
      for (const g of find(q)) for (const h of g.hits) {
        if (h.item.row[2] === '') continue;
        expect(seen.has(h.item.row[2])).toBe(false);
        seen.add(h.item.row[2]);
      }
      const tiers = find(q).map((g) => g.hits[0]!.tier);
      expect([...tiers].sort((a, b) => a - b)).toEqual(tiers);
    }
  });

  it('folds accents, case and marks', () => {
    expect(fold('São  Tomé—Clínica, Inc.')).toBe('sao tome clinica inc');
  });
});

describe('a result that leads to a spot on the page already open', () => {
  const here = { origin: 'https://clinx.org', pathname: '/scorecard/mn/', search: '' };
  const plain = { button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
  const link = (href: string, over: Partial<{ target: string; download: boolean }> = {}) => ({ href, target: '', download: false, ...over });

  it('gives the spot for a plain click on this page with a fragment', () => {
    expect(inPageTarget(link('https://clinx.org/scorecard/mn/#entity-cambridge'), here, plain)).toBe('entity-cambridge');
    expect(inPageTarget(link('/scorecard/mn/#a%20b'), here, plain)).toBe('a b');
  });

  it('leaves other pages, other sites and a bare address to the browser', () => {
    expect(inPageTarget(link('https://clinx.org/scorecard/ri/#x'), here, plain)).toBeNull();
    expect(inPageTarget(link('https://example.org/scorecard/mn/#x'), here, plain)).toBeNull();
    expect(inPageTarget(link('https://clinx.org/scorecard/mn/?y=1#x'), here, plain)).toBeNull();
    expect(inPageTarget(link('https://clinx.org/scorecard/mn/'), here, plain)).toBeNull();
    expect(inPageTarget(link('https://clinx.org/scorecard/mn/#'), here, plain)).toBeNull();
  });

  it('leaves a click for a new tab or window, another button or a download alone', () => {
    const to = 'https://clinx.org/scorecard/mn/#x';
    for (const key of ['ctrlKey', 'metaKey', 'shiftKey', 'altKey'] as const) expect(inPageTarget(link(to), here, { ...plain, [key]: true })).toBeNull();
    expect(inPageTarget(link(to), here, { ...plain, button: 1 })).toBeNull();
    expect(inPageTarget(link(to, { target: '_blank' }), here, plain)).toBeNull();
    expect(inPageTarget(link(to, { download: true }), here, plain)).toBeNull();
    expect(inPageTarget(link(to, { target: '_self' }), here, plain)).toBe('x');
  });
});
