import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import { COST_FROM, WITHHELD_WORDS, costYears } from '../src/lib/hc-cost-tables';
import { LABELS } from '../src/lib/ai-labels';
import { namedMaker, notLookedAt, ownTakers } from '../src/lib/ai-systems';
import { FAMILIES, LEADING, LINES, OTHER, SYSTEM_FILES, TYPED, answersOf, comparedYears, familyLabel, headline, latestCenters, lineOf, misfits, movesOf, ofFamily, ofLine, otherNames, share, shortName, systemCenters, systemFile, systemStates, systemYears, titlesOf } from '../src/lib/hc-systems';
import { nationalPatients } from '../src/lib/hc-national';
import listPage from '../src/components/hc/RecordsListPage.astro?raw';
import systemsList from '../src/pages/health-centers/record-systems/centers/index.astro?raw';
import opener from '../src/scripts/open-while-finding.ts?raw';

// These tests read every report of every health center; a hosted runner needs more than the default five seconds.
vi.setConfig({ testTimeout: 60_000 });

// The second count. It shares no code with the loaders: it reads every health center's file itself, finds the cells
// by HRSA's line numbers without regard to case, and groups names with its own short list of words.
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'health-centers', 'records', 'centers');
type Row = { key: string; year: number; pick: string; product: string; group: string; epic: '' | 'direct' | 'ochin'; switched: boolean; more: boolean; patients: number; cost: 'whole' | 'part' | 'open' };
const again: Row[] = [];
const WORDS: [string, RegExp][] = [['Epic', /epic/i], ['Allscripts or Veradigm', /allscripts|veradigm/i], ['Amazing Charts', /amazing/i], ['Aprima', /aprima/i], ['Athenahealth', /athena/i], ['Cerner or Oracle Health', /cerner|millennium|oracle/i], ['CompuGroup Medical', /compugroup/i], ['eClinicalWorks', /eclinicalworks/i], ['e-MDs', /e-mds/i], ['GE Healthcare', /ge healthcare/i], ['Greenway Health', /greenway/i], ['Henry Schein (MicroMD)', /micromd/i], ['Indian Health Service', /indian health/i], ['Meditab', /meditab/i], ['Netsmart', /netsmart/i], ['NextGen', /nextgen/i]];
for (const name of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const doc = JSON.parse(readFileSync(join(dir, name), 'utf8')) as { key: string; years: Record<string, { tables: Record<string, { status: string }>; values: Record<string, string> }> };
  for (const [year, report] of Object.entries(doc.years)) {
    const cells = new Map(Object.entries(report.values).map(([id, v]) => [id.toUpperCase(), v]));
    const pick = cells.get('TEHR_L1A1_CA')!;
    const product = cells.get('TEHR_L1A2_CA')!;
    const said = pick.startsWith('Other') ? product : pick;
    const hits = WORDS.filter(([, w]) => w.test(said)).map(([n]) => n);
    if (hits.length > 1) throw new Error(`${doc.key} ${year}: ${said} is ${hits.join(' and ')}`);
    const group = pick === '-' ? 'No record system' : (hits[0] ?? 'Other, as named');
    const cost = [...cells].filter(([id]) => id.startsWith('T8A_')).map(([, v]) => v);
    const marked = cost.filter((v) => v === '---').length;
    again.push({
      key: doc.key, year: Number(year), pick, product, group,
      epic: group !== 'Epic' ? '' : /ochin epic/i.test(pick) ? 'ochin' : 'direct',
      switched: cells.get('TEHR_L1B_CA') === 'Yes', more: cells.get('TEHR_L1C_CA') === 'Yes', patients: Number(cells.get('T3B_L8_CD')),
      cost: report.tables['Table8A']!.status === 'row_withheld_unnamed' || (cost.length > 0 && marked === cost.length) ? 'whole' : marked > 0 ? 'part' : 'open',
    });
  }
}
const years = [...new Set(again.map((r) => r.year))].sort((a, b) => a - b);
const [first, last] = [years[0]!, years[years.length - 1]!];
const patients = (rows: readonly Row[]): number => rows.reduce((t, r) => t + r.patients, 0);
const tally = (rows: readonly Row[]) => ({ centers: rows.length, patients: patients(rows) });
const of = (year: number): Map<string, Row> => new Map(again.filter((r) => r.year === year).map((r) => [r.key, r]));

describe('the yearly counts', () => {
  it('match a second count of every report, system by system', () => {
    expect(systemYears().map((y) => y.year)).toEqual(years);
    for (const y of systemYears()) {
      const rows = again.filter((r) => r.year === y.year);
      expect(y.all).toEqual(tally(rows));
      for (const f of FAMILIES) expect(ofFamily(y, f), `${familyLabel(f)} ${y.year}`).toEqual(tally(rows.filter((r) => r.group === familyLabel(f))));
      expect(ofLine(y, 'epicdirect')).toEqual(tally(rows.filter((r) => r.epic === 'direct')));
      expect(ofLine(y, 'epicochin')).toEqual(tally(rows.filter((r) => r.epic === 'ochin')));
      expect(ofLine(y, 'nextgenosis')).toEqual(tally(rows.filter((r) => r.pick.startsWith('OSIS'))));
    }
  });
  it('put every report on one line, so the lines and the families both add up to all of them', () => {
    for (const y of systemYears()) {
      for (const k of ['centers', 'patients'] as const) {
        expect(FAMILIES.reduce((t, f) => t + ofFamily(y, f)[k], 0)).toBe(y.all[k]);
        expect(LINES.reduce((t, l) => t + ofLine(y, l.id)[k], 0)).toBe(y.all[k]);
      }
    }
  });
  it('count the same health centers and patients as the national page of the section', () => {
    expect(systemYears().map((y) => [y.year, y.all.centers, y.all.patients])).toEqual(nationalPatients().map((t) => [t.year, t.centers, t.patients]));
  });
  it('match a second count of the other two answers', () => {
    for (const y of years) {
      const rows = again.filter((r) => r.year === y);
      expect(answersOf(y)).toEqual({ all: rows.length, more: rows.filter((r) => r.more).length, switched: rows.filter((r) => r.switched).length, none: rows.filter((r) => r.pick === '-').length });
    }
  });
});

describe('the note-taker each maker sells', () => {
  const rows = again.filter((r) => r.year === last);
  const group = (name: string) => rows.filter((r) => r.group === name);

  it('stands beside the health centers and patients of a second count, most named first', () => {
    const takers = ownTakers();
    for (const t of takers) expect(t.named, t.name).toEqual(tally(group(t.name)));
    expect(takers.map((t) => t.named.centers)).toEqual(takers.map((t) => t.named.centers).sort((a, b) => b - a));
    const outside = rows.filter((r) => r.pick !== '-' && r.group !== 'Other, as named' && !takers.some((t) => t.name === r.group));
    expect(notLookedAt()).toBe(outside.length);
  });
  it('has a label, or says what was read of the maker’s own page and contract', () => {
    for (const t of ownTakers()) expect(Boolean(t.label), t.name).toBe(!t.contract);
  });
  it('words three limits so they can be read side by side, each from the sentence on its label', () => {
    const own: Record<string, [string, string][]> = {
      athenaambient: [['12 months of fees', '12 months of fees'], ['one copy doubles it for some confidentiality and patient-data breaches', 'doubled for a confidentiality breach']],
      nextgen: [['12 months’ fees', '12 months’ fees'], ['2 times that or $1,000,000, whichever is more', 'the greater of 2 times 12 months of fees, or $1,000,000']],
      greenway: [['3 months of Clinical Assist fees or $25,000, whichever is less', 'the lesser of the Clinical Assist fees paid in the 3 months before'], ['$25,000', 'or $25,000']],
    };
    for (const t of ownTakers()) {
      expect(Boolean(t.limit), t.name).toBe(Boolean(t.label && own[t.label.slug]));
      if (!t.limit || !t.label) continue;
      const lead = `${t.label.head.lead.figure} ${t.label.head.lead.say}`;
      for (const [mine, theirs] of own[t.label.slug]!) {
        expect(t.limit).toContain(mine);
        expect(lead).toContain(theirs);
      }
    }
  });
  it('puts the count on the four labels whose maker sells a record system, and on no other', () => {
    const makers: Record<string, string> = { sunoh: 'eClinicalWorks', athenaambient: 'Athenahealth', nextgen: 'NextGen', greenway: 'Greenway Health' };
    for (const l of LABELS) {
      const name = makers[l.slug];
      expect(namedMaker(l.slug), l.slug).toEqual(name ? { centers: group(name).length, year: last } : null);
      if (name) expect(l.maker.toLowerCase()).toContain(name.toLowerCase());
      expect(l.record.log.some((e) => e.on === '2026-12-22' && e.say.startsWith('Added how many health centers named ')), l.slug).toBe(Boolean(name));
    }
  });
});

describe('the first and the latest year at the same health centers', () => {
  const [a, b] = [of(first), of(last)];
  const both = [...b.values()].filter((r) => a.has(r.key));
  const named = both.filter((r) => r.pick !== '-' && a.get(r.key)!.pick !== '-');
  const saidSo = new Set(again.filter((r) => r.year > first && r.switched).map((r) => r.key));
  const moved = named.filter((r) => r.group !== a.get(r.key)!.group);

  it('are the ones compared', () => expect(comparedYears()).toEqual({ from: first, to: last }));
  it('match the second count, moves included', () => {
    const { pair } = headline();
    expect([pair.reported, pair.named, pair.moved, pair.stayed]).toEqual([both.length, named.length, moved.length, named.length - moved.length]);
    expect(pair.movedSaid).toBe(moved.filter((r) => saidSo.has(r.key)).length);
    expect(pair.stayedSaid).toBe(named.filter((r) => !moved.includes(r) && saidSo.has(r.key)).length);
    expect(ofFamily(pair.from, 'epic')).toEqual(tally(both.map((r) => a.get(r.key)!).filter((r) => r.group === 'Epic')));
    expect(ofFamily(pair.to, 'epic')).toEqual(tally(both.filter((r) => r.group === 'Epic')));
    const count = new Map<string, number>();
    for (const r of moved) count.set(`${a.get(r.key)!.group} > ${r.group}`, (count.get(`${a.get(r.key)!.group} > ${r.group}`) ?? 0) + 1);
    expect(Object.fromEntries(pair.moves.map((m) => [`${familyLabel(m.from)} > ${familyLabel(m.to)}`, m.centers]))).toEqual(Object.fromEntries(count));
    const toEpic = moved.filter((r) => r.group === 'Epic');
    expect(pair.toEpic).toEqual({ all: toEpic.length, direct: toEpic.filter((r) => r.epic === 'direct').length, ochin: toEpic.filter((r) => r.epic === 'ochin').length, said: toEpic.filter((r) => saidSo.has(r.key)).length });
    const fromEpic = moved.filter((r) => a.get(r.key)!.group === 'Epic');
    expect(pair.fromEpic).toEqual({ all: fromEpic.length, said: 0, typedEpic: fromEpic.filter((r) => /epic/i.test(r.product)).length });
    expect(fromEpic.filter((r) => saidSo.has(r.key))).toEqual([]);
    const lines = named.filter((r) => r.group === 'Epic' && a.get(r.key)!.group === 'Epic' && r.epic !== a.get(r.key)!.epic);
    expect(pair.epicLines).toEqual({ toDirect: lines.filter((r) => r.epic === 'direct').length, toOchin: lines.filter((r) => r.epic === 'ochin').length });
  });
  it('give the changes to and from each company the page names', () => {
    const { pair } = headline();
    for (const f of LEADING) {
      const name = familyLabel(f);
      expect(movesOf(pair, f), name).toEqual({ to: moved.filter((r) => r.group === name).length, from: moved.filter((r) => a.get(r.key)!.group === name).length });
    }
  });
  it('say what the health centers counted under the same name, but switched, had named in the report before', () => {
    const { pair } = headline();
    const stayedSaid = named.filter((r) => !moved.includes(r) && saidSo.has(r.key));
    let otherLine = 0;
    for (const { key } of stayedSaid) {
      const mine = again.filter((r) => r.key === key).sort((x, y) => x.year - y.year);
      const before = mine.flatMap((r, i) => (r.switched && r.year > first && i > 0 ? [[mine[i - 1]!, r] as const] : []));
      expect(before.length, key).toBeGreaterThan(0);
      for (const [was, is] of before) expect(was.group, key).toBe(is.group);
      if (before.some(([was, is]) => was.pick !== is.pick && was.pick !== OTHER && is.pick !== OTHER)) otherLine += 1;
    }
    expect(pair.stayedSaidOtherLine).toBe(otherLine);
  });
  it('stay a comparison of the same questions: the company and the product kept their titles', () => {
    for (const name of ['company', 'product', 'patients'] as const) expect(titlesOf(name), name).toHaveLength(1);
    // The question on using more than one system did not keep its words after the first year, and the page says so.
    expect(titlesOf('more')[0]!.years).toEqual([first]);
    for (const t of titlesOf('more').slice(1)) expect(t.title).toMatch(/^Do you use more than one EHR, data collection, and\/or data analytics system across your organization\?/);
  });
});

describe('the four findings', () => {
  it('are the four systems most health centers named in the latest year, in that order', () => {
    const by = new Map<string, number>();
    for (const r of of(last).values()) if (!['Other, as named', 'No record system'].includes(r.group)) by.set(r.group, (by.get(r.group) ?? 0) + 1);
    expect(LEADING.map(familyLabel)).toEqual([...by].sort(([, x], [, y]) => y - x).slice(0, 4).map(([g]) => g));
  });
});

describe('the rule that groups names', () => {
  it('counts a typed name with a company only when a health center that picked the company typed the same word', () => {
    for (const t of TYPED) {
      const pick = LINES.find((l) => l.id === t.line)!.pick;
      const reports = again.filter((r) => r.pick === pick && t.name.test(r.product));
      expect(reports.length, String(t.name)).toBeGreaterThan(0);
    }
  });
  it('lets the company picked decide, and leaves every other name as it is', () => {
    expect(lineOf('GE Healthcare (e.g. Centricity)', 'Athena Practice', 'x').id).toBe('ge');
    expect(lineOf(OTHER, 'Athena Practice', 'x').id).toBe('athena');
    expect(lineOf(OTHER, 'Professional EHR', 'x').id).toBe('other');
    expect(lineOf(OTHER, 'MEDENT', 'x').id).toBe('other');
  });
  it('counts the typed products that do not fit the company picked, and the one state where they decide', () => {
    const rows = [...of(last).values()];
    const ge = rows.filter((r) => r.pick.startsWith('GE Healthcare') && /athena/i.test(r.product));
    const nextgen = rows.filter((r) => (r.pick.startsWith('NextGen') || r.pick.startsWith('OSIS')) && /epic/i.test(r.product));
    const epic = rows.filter((r) => r.pick !== OTHER && r.group === 'Epic' && /vista/i.test(r.product));
    expect(Object.fromEntries(misfits().map((m) => [m.id, m.centers]))).toEqual({ ge: ge.length, nextgen: nextgen.length, epic: epic.length });
    const decided = misfits().flatMap((m) => m.decides);
    expect(decided.map((d) => d.state)).toEqual(['Ohio']);
    const ohio = latestCenters().filter((c) => c.center.row.state === 'OH').map((c) => of(last).get(c.center.key)!.group);
    expect(decided[0]!.ahead).toBe(ohio.filter((g) => g === 'NextGen').length - ohio.filter((g) => g === 'eClinicalWorks').length);
  });
  it('stops the build at an answer that is not on the list, and at a name that holds two companies', () => {
    expect(() => lineOf('A New Company', 'x', 'x')).toThrow(/not an answer on the list/);
    expect(() => lineOf(OTHER, 'NextGen and athenaOne', 'x')).toThrow(/more than one company/);
  });
  it('has one line for each answer on HRSA\'s list, and every line is used in some year', () => {
    expect(new Set(again.map((r) => r.pick))).toEqual(new Set(LINES.map((l) => l.pick)));
  });
  it('lists every spelling typed after Other once, with the reports that hold it', () => {
    const names = otherNames();
    expect(new Set(names.map((n) => n.name)).size).toBe(names.length);
    expect(names.reduce((t, n) => t + n.years.reduce((x, y) => x + y, 0), 0)).toBe(again.filter((r) => r.pick === OTHER).length);
  });
});

describe('the states', () => {
  it('name the system most health centers of the state named, ties included, and never Other', () => {
    const rows = [...of(last).values()];
    const states = systemStates();
    expect(states.reduce((t, s) => t + s.centers, 0)).toBe(rows.length);
    for (const s of states) {
      const here = latestCenters().filter((c) => c.center.row.state === s.code).map((c) => of(last).get(c.center.key)!);
      expect(here.length, s.code).toBe(s.centers);
      const by = new Map<string, number>();
      for (const r of here) if (!['Other, as named', 'No record system'].includes(r.group)) by.set(r.group, (by.get(r.group) ?? 0) + 1);
      const most = Math.max(0, ...by.values());
      expect(s.named, s.code).toBe(most);
      expect(s.most.map(familyLabel).sort(), s.code).toEqual([...by].filter(([, n]) => n === most).map(([g]) => g).sort());
    }
  });
});

describe('the list of health centers', () => {
  it('has every health center of the latest year once, A to Z, with its first year beside it', () => {
    const list = latestCenters();
    expect(new Set(list.map((c) => c.center.key)).size).toBe(again.filter((r) => r.year === last).length);
    expect(list.filter((c) => !c.then).length).toBe([...of(last).keys()].filter((k) => !of(first).has(k)).length);
    for (let i = 1; i < list.length; i += 1) expect(list[i - 1]!.center.row.name.localeCompare(list[i]!.center.row.name, 'en', { sensitivity: 'base', numeric: true })).toBeLessThanOrEqual(0);
  });
  it('can be narrowed to one line of a company, or to its two lines together', () => {
    expect(systemsList).toContain('twoLines.has(now.line.family) ? facetValues(now.line.id, together(now.line.family)) : now.line.id');
    expect(systemsList).toContain('twoLines.has(f) ? [...lines, { value: together(f), label: `${familyLabel(f)}, together` }] : lines');
    const two = FAMILIES.filter((f) => LINES.filter((l) => l.family === f && latestCenters().some((c) => c.now.line.id === l.id)).length > 1);
    expect(two).toEqual(['epic', 'nextgen']);
    expect(systemsList).toContain("new Set<FamilyId>(['epic', 'nextgen'])");
  });
  it('prints a name left as Other as the health center typed it', () => {
    const y = systemCenters().flatMap((c) => c.years).find((r) => r.line.id === 'other')!;
    expect(shortName(y)).toBe(`Other: ${y.product}`);
  });
});

describe('the downloads', () => {
  it('hold every report and the counts the pages show', () => {
    expect(SYSTEM_FILES.map((f) => f.name)).toEqual(['centers.csv', 'years.csv', 'states.csv', 'moves.csv', 'names.csv']);
    const rows = parseCsv(systemFile('centers.csv'));
    expect(rows.length).toBe(again.length);
    const epic = rows.filter((r) => r['year'] === String(last) && r['counted_in'] === 'Epic');
    expect(epic.length).toBe(again.filter((r) => r.year === last && r.group === 'Epic').length);
    expect(parseCsv(systemFile('years.csv')).length).toBe(years.length * LINES.length);
    expect(parseCsv(systemFile('moves.csv')).reduce((t, r) => t + Number(r['health_centers']), 0)).toBe(headline().pair.moved);
    const states = parseCsv(systemFile('states.csv'));
    for (const y of years) expect(states.filter((r) => r['year'] === String(y)).reduce((t, r) => t + Number(r['health_centers']), 0)).toBe(again.filter((r) => r.year === y).length);
  });
  it('write a share to one decimal, rounded half up', () => {
    expect(share(1, 3)).toBe('33.3%');
    expect(share(1, 2000)).toBe('0.1%');
    expect(share(5, 5)).toBe('100.0%');
    expect(() => share(1, 0)).toThrow();
  });
});

describe('the cost tables HRSA withholds', () => {
  it('match a second count, and no table is withheld in part', () => {
    expect(again.filter((r) => r.cost === 'part')).toEqual([]);
    for (const c of costYears()) {
      const rows = again.filter((r) => r.year === c.year);
      expect(c.all).toBe(rows.length);
      expect([...c.withheld].sort()).toEqual(rows.filter((r) => r.cost === 'whole').map((r) => r.key).sort());
    }
  });
  it('are counted from the first year the files can be compared: before it nearly every table is withheld', () => {
    for (const c of costYears()) expect(c.withheld.size / c.all > 0.9, String(c.year)).toBe(c.year < COST_FROM);
  });
  it('are given in HRSA\'s words and by a choice beside the name box, which opens the list', () => {
    expect(WITHHELD_WORDS).toBe('suppressed health center confidential data');
    expect(listPage).toContain("options: [{ value: 'withheld', label: 'Withheld' }, { value: 'published', label: 'Published' }]");
    expect(listPage).toContain("costNow.withheld.has(r.key) ? 'withheld' : 'published'");
    expect(listPage).toContain('facets={costFacets}');
    expect(opener).toContain('data-k-by');
  });
});

