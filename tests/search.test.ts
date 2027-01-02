import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildSearchIndex, searchIndexModule, assertLocal } from '../src/lib/search-index';
import { fold, inPageTarget, LEADS, LOOSE, nearest, placeCodes, prepare, realWords, search, SEARCH_GROUPS, SEARCH_SCHEMA, type SearchIndex } from '../src/lib/search-match';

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

describe('plain questions', () => {
  /** The addresses of the first group, in order: what a reader sees first. */
  const first = (q: string) => find(q)[0]?.hits.map((h) => h.item.row[2]) ?? [];

  it('leads with the patient page for a denied claim, and the page on AI next', () => {
    for (const q of ['denied', 'denial', 'denials', 'my insurance claim was denied']) expect([q, first(q).slice(0, 2)]).toEqual([q, ['/patients/what-happened/claim-denied/', '/ai/']]);
  });

  it('leads with the page on AI for a denied claim when the search names AI', () => {
    for (const q of ['AI denied my claim', 'AI denial', 'AI denied my insurance claim', 'denied by AI']) expect([q, first(q)[0]]).toEqual([q, '/ai/']);
    expect(first('how do I appeal a denial')).toContain('/ai/');
  });

  it('leads with the Scorecard for what hospitals make', () => {
    for (const q of ['how much do hospitals make from 340B', 'hospital profit', 'hospital net revenue']) expect([q, first(q)[0]]).toEqual([q, '/scorecard/']);
  });

  it('leads with a state named in the question, and its report', () => {
    const top = find('how much did Minnesota hospitals net from 340B')[0]!.hits[0]!;
    expect(top.item.row[1]).toBe('Minnesota');
    expect(top.item.row[8]!.map((l) => l[1])).toContain('/scorecard/mn/');
    expect(find('does Oklahoma protect our contract pharmacies')[0]!.hits[0]!.item.row[1]).toBe('Oklahoma');
  });

  it('leads with the law pages for contract pharmacy', () => {
    for (const q of ['contract pharmacy', 'contract pharmacies', 'contract pharmacy laws in my state']) expect([q, first(q).slice(0, 3)]).toEqual([q, ['/laws/contract-pharmacy/', '/laws/delivery-and-payment/', '/laws/when-broken/']]);
  });

  it('puts rows with more of the words first, and all of them below a full match', () => {
    for (const q of ['how much did Minnesota hospitals net from 340B', 'hospital profit', 'when is our state report due']) {
      for (const g of find(q)) expect(g.hits.map((h) => h.tier)).toEqual(g.hits.map((h) => h.tier).sort((a, b) => a - b));
    }
    const bills = find('hospital profit').find((g) => g.group === group('Bills'))!.hits.map((h) => h.tier);
    expect(bills[0]).toBeLessThan(LOOSE);
    expect(bills.at(-1)).toBeGreaterThanOrEqual(LOOSE);
  });

  it('names pages that the index has, and no page twice for one search', () => {
    const all = new Set(index.rows.map((r) => r[2]));
    const asks = LEADS.flatMap((l) => l.asks);
    for (const { opens } of LEADS) for (const href of opens) expect([href, all.has(href)]).toEqual([href, true]);
    expect(new Set(asks.map((a) => realWords(a).sort().join(' '))).size).toBe(asks.length);
    for (const { asks: some, opens } of LEADS) for (const ask of some) expect([ask, find(ask)[0]!.hits[0]!.item.row[2]]).toEqual([ask, opens[0]]);
  });

  it('adds nothing to a name, a bill number, a section or an ID', () => {
    for (const q of ['RI', 'Rhode Island', '011990', 'CAH361326-00', 'HB5634', 'HB 5634', '5-19.3-1', 'Blackstone', 'defending affordable', 'Rebate pilot', 'Sliding Fee', ...index.rows.filter((_, i) => i % 11 === 0).map((r) => r[1])]) {
      for (const g of find(q)) for (const h of g.hits) expect([q, h.tier >= 0 && h.tier < LOOSE]).toEqual([q, true]);
    }
    // A bill that is not there does not bring every other bill.
    expect(find('HB 99999')).toEqual([]);
  });

  it('offers the nearest places and pages when nothing matches', () => {
    expect(find('Minesota')).toEqual([]);
    expect(nearest(items, 'Minesota')[0]!.row[1]).toBe('Minnesota');
    expect(nearest(items, 'zzqxvj')).toEqual([]);
  });

  it('works on what is typed in the page alone', () => {
    const [match, script] = ['src/lib/search-match.ts', 'src/scripts/search.ts'].map((file) => readFileSync(file, 'utf8')) as [string, string];
    expect(match).not.toMatch(/^import /m);
    for (const way of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource', 'localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'pushState', 'replaceState']) expect([way, match.includes(way) || script.includes(way)]).toEqual([way, false]);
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
