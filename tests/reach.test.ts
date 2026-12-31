import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import history from '../src/data/registry/history.json';
import owners from '../src/data/registry/insurer.json';
import { parseCsv } from '../src/lib/csv';
import {
  CSV_COLUMNS, KINDS, REACH, SAYS, allSites, byKind, definitions, fiftyStates, inWords, lawReadings, mostlyInside, nation, placeLaws, reachCsv, reachStates,
} from '../src/lib/reach';

// The figures of /registry/reach/ counted a second way: from the pairs of states (the site's state, the pharmacy's
// state, how many), which the page does not read, with a list of neighbors kept here and not shared with the script;
// from the monthly history the site already had, which another program made; and from the laws table as text.
const { all, insurer, rest } = nation();
const states = reachStates();
const add = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0);
const pairs = (keep: (from: string, to: string) => boolean): number => add(REACH.pairs.filter(([a, b]) => keep(a, b)).map(([, , n]) => n));

// Each state with the neighbors that come after it in the alphabet of codes; Four Corners and lake borders are left out.
const NEIGHBORS = new Set(
  `AL:FL GA MS TN|AR:LA MO MS OK TN TX|AZ:CA NM NV UT|CA:NV OR|CO:KS NE NM OK UT WY|CT:MA NY RI|DC:MD VA|DE:MD NJ PA|FL:GA|GA:NC SC TN|
IA:IL MN MO NE SD WI|ID:MT NV OR UT WA WY|IL:IN KY MO WI|IN:KY MI OH|KS:MO NE OK|KY:MO OH TN VA WV|LA:MS TX|MA:NH NY RI VT|MD:PA VA WV|
ME:NH|MI:OH WI|MN:ND SD WI|MO:NE OK TN|MS:TN|MT:ND SD WY|NC:SC TN VA|ND:SD|NE:SD WY|NH:VT|NJ:NY PA|NM:OK TX|NV:OR UT|NY:PA VT|OH:PA WV|
OK:TX|OR:WA|PA:WV|SD:WY|TN:VA|UT:WY|VA:WV`.replace(/\n/g, '').split('|').flatMap((row) => {
    const [a, list] = row.split(':') as [string, string];
    return list.split(' ').flatMap((b) => [`${a} ${b}`, `${b} ${a}`]);
  }),
);

describe('where the contract pharmacies are', () => {
  it('splits every arrangement the way the pairs of states do', () => {
    expect(all.n).toBe(232040);
    expect(pairs(() => true)).toBe(all.n);
    expect(pairs((a, b) => a === b)).toBe(all.inside);
    expect(pairs((a, b) => NEIGHBORS.has(`${a} ${b}`))).toBe(all.next);
    expect(pairs((a, b) => a !== b && !NEIGHBORS.has(`${a} ${b}`))).toBe(all.far);
    expect([all.zip, all.elsewhere, all.next, all.far]).toEqual([68638, 71820, 16299, 75283]);
    for (const s of states) {
      expect([s.code, pairs((a) => a === s.code), pairs((a, b) => a === s.code && b === s.code)]).toEqual([s.code, s.all.n, s.all.inside]);
      expect([s.code, pairs((a, b) => a === s.code && NEIGHBORS.has(`${a} ${b}`))]).toEqual([s.code, s.all.next]);
      if (!s.borders) expect([s.code, s.all.next]).toEqual([s.code, 0]);
    }
  });

  it('agrees with the monthly history on 1 January of each year, to within one in 2,000', () => {
    const near = (a: number, b: number): void => expect(Math.abs(a - b) / b).toBeLessThan(0.0005);
    expect(REACH.years.map((y) => y.day)).toEqual(['2017', '2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026'].map((y) => `${y}-01-01`));
    for (const y of REACH.years) {
      const k = owners.months.indexOf(y.day.slice(0, 7));
      near(add(y.all), owners.arrangements[k]!);
      near(y.all[1] + y.all[2], owners.out_of_state[k]!);
      // The monthly file's rule also takes in a pharmacy that only stands on Diplomat Drive: it has 35 listings in all.
      const more = owners.insurer[k]! - add(y.insurer);
      expect(more).toBeGreaterThanOrEqual(0);
      expect(more).toBeLessThanOrEqual(35);
      near(add(y.all), history.national.arrangements[history.months.indexOf(y.day.slice(0, 7))]!);
    }
    const days = REACH.years.map((y) => y.half);
    expect([Math.min(...days), Math.max(...days)]).toEqual([19, 26]);
  });

  it('leaves insurer-owned pharmacies out by the rule with Genoa apart: 27.6%', () => {
    expect(insurer.n).toBe(64085);
    expect((insurer.n / all.n) * 100).toBeCloseTo(27.62, 2);
    expect(rest.n + insurer.n).toBe(all.n);
    expect((rest.inside / rest.n) * 100).toBeCloseTo(80.8, 1);
    expect(REACH.large.some((p) => /genoa/i.test(p.name))).toBe(false);
  });

  it('finds 27 pharmacies with half of what crosses a state line, and not with 26', () => {
    const across = pairs((a, b) => a !== b);
    const out = REACH.large.map((p) => p.out);
    expect(across).toBe(91582);
    expect(out).toHaveLength(27);
    expect(add(out) * 2).toBeGreaterThanOrEqual(across);
    expect(add(out.slice(0, 26)) * 2).toBeLessThan(across);
    expect(out).toEqual([...out].sort((a, b) => b - a));
    // By the words of the registered names, not by the company column.
    expect(REACH.large.filter((p) => /wal-?mart/i.test(p.name))).toHaveLength(4);
    expect(REACH.large.filter((p) => p.company !== 'Walmart')).toHaveLength(23);
    // No pharmacy can have more from other states than its own state receives.
    for (const p of REACH.large) expect(pairs((a, b) => b === p.state && a !== b)).toBeGreaterThanOrEqual(p.out);
    expect(new Set(REACH.large.map((p) => p.id)).size).toBe(27);
    // What the page gives for its reading that most of them ship by mail.
    for (const p of REACH.large) {
      expect(p.places, p.name).toBeGreaterThanOrEqual(49);
      expect(p.out / (p.out + p.in), p.name).toBeGreaterThan(0.8);
    }
  });

  it('says how the count dates: what begins next quarter, and that nearly all begin on the first day of one', () => {
    expect(REACH.next).toEqual({ day: '2027-01-01', begin: 12617, ended: 428 });
    expect(REACH.starts.first_of_quarter / REACH.starts.all).toBeGreaterThan(0.95);
  });

  it('finds a pharmacy in the state for 11,618 of 12,436 sites', () => {
    const s = allSites();
    expect([s.n, s.inside, s.onlyOut, s.near]).toEqual([12436, 11618, 818, 9500]);
    expect(s.onlyInside + s.both + s.onlyOut).toBe(s.n);
    // By kind of site it is the same total, and a kind's arrangements add up to every arrangement.
    expect(add(KINDS.map((_, k) => byKind(k).all.n))).toBe(all.n);
    expect(add(states.map((x) => x.sites.n))).toBe(s.n);
  });

  it('finds most arrangements inside 49 of the 50 states without insurer-owned pharmacies, and 32 with them', () => {
    expect(fiftyStates()).toHaveLength(50);
    expect(fiftyStates().filter((s) => !mostlyInside(s.rest)).map((s) => s.code)).toEqual(['AK']);
    const most = [...new Set(REACH.pairs.map(([a]) => a))].filter((st) => !['DC', 'PR', 'VI', 'MP'].includes(st)).filter((st) => pairs((a, b) => a === st && b === st) * 2 > pairs((a) => a === st));
    expect(most).toHaveLength(32);
    // One state prints as 50% and is not among the 32; the page names it.
    const half = fiftyStates().filter((s) => Math.round((s.all.inside / s.all.n) * 100) === 50);
    expect(half.map((s) => [s.name, mostlyInside(s.all)])).toEqual([['Iowa', true], ['North Dakota', true], ['Oklahoma', false]]);
  });
});

describe('what the contract pharmacy laws say about place', () => {
  const table = parseCsv(readFileSync('src/data/dataset/state-laws.csv', 'utf8')) as Record<string, string>[];
  const tagged = table.filter((l) => /\bcontract-pharmacy\b/.test(l['kinds'] ?? ''));

  it('has a reading for each law the table tags, and one law for each of 22 states', () => {
    expect(lawReadings().map((l) => l.id).sort()).toEqual(tagged.map((l) => l['law_id']).sort());
    expect(placeLaws().map((l) => l.state).sort()).toEqual([...new Set(tagged.map((l) => l['state']))].sort());
    expect(placeLaws()).toHaveLength(22);
  });

  it('lets the act that rewrote Utah’s law stand for the state, and Vermont’s first act, whose words on place the second left alone', () => {
    const later = lawReadings().filter((l) => l.replaced_by || l.adds_to).map((l) => [l.id, l.replaced_by ?? l.adds_to]);
    expect(later).toEqual([['ut-2025-sb69', 'ut-2026-hb356'], ['vt-2026-h611', 'vt-2025-h266']]);
    expect(placeLaws().filter((l) => ['UT', 'VT'].includes(l.state)).map((l) => l.id)).toEqual(['ut-2026-hb356', 'vt-2025-h266']);
  });

  it('was read from the texts the dataset holds now; if this fails, read the law again before changing the hash', () => {
    for (const l of lawReadings()) {
      const line = tagged.find((t) => t['law_id'] === l.id)!;
      expect([l.id, l.text, l.more]).toEqual([l.id, line['source_sha256'], line['more_sha256']]);
    }
  });

  it('lists each law once, though some do more than one of the four', () => {
    const groups = SAYS.map((says) => placeLaws().filter((l) => l.says === says).map((l) => l.state));
    expect(groups.map((g) => g.length)).toEqual([3, 5, 6, 8]);
    expect(groups.flat().sort()).toEqual([...new Set(tagged.map((l) => l['state']))].sort());
    expect(new Set(groups.flat()).size).toBe(22);
  });

  it('counts ten of the 22 that keep their definition of a pharmacy elsewhere, nine of them read, and Illinois’s own act settles the tenth', () => {
    const codes = (laws: readonly { state: string }[]): string => laws.map((l) => l.state).sort().join(' ');
    const d = definitions();
    expect(d.all).toHaveLength(10);
    expect([codes(d.all), codes(d.outside), codes(d.silent), codes(d.unread)]).toEqual(['AR CO HI IL LA MO MS RI WA WV', 'LA WV', 'AR CO HI MO MS RI WA', 'IL']);
    expect(d.unread.map((l) => l.says)).toEqual(['outside']);
    for (const l of d.outside) {
      expect(l.definition?.words, l.id).toMatch(/^any place outside of this state .* to residents of this state$/);
      expect(l.note, l.id).toContain(`also covers places outside the state that serve its residents (${l.definedAt})`);
    }
  });

  it('links the second official text for the two laws whose words stand in it', () => {
    expect(placeLaws().filter((l) => l.quotedAt).map((l) => [l.state, l.quotedAt === l.law.moreUrl])).toEqual([['ME', true], ['SD', true]]);
  });

  it('gives Oregon’s readings and picks none, and the laws table gives the act’s own words', () => {
    const summary = tagged.find((l) => l['law_id'] === 'or-2025-hb2385')!['summary'];
    expect(summary).toContain("a pharmacy 'that has contracted with a covered entity to receive and dispense 340B drugs on behalf of the covered entity in this state'");
    expect(placeLaws().find((l) => l.state === 'OR')!.note).toMatch(/we do not pick one\.$/);
  });

  it('sorts each law by words the row itself quotes', () => {
    const of = (says: string): string => placeLaws().filter((l) => l.says === says).map((l) => l.state).sort().join(' ');
    expect(SAYS.map(of)).toEqual(['HI IL SD', 'AR LA OK OR VT', 'CO NE TN UT WA WV', 'MD ME MN MO MS ND NM RI']);
    for (const l of placeLaws()) {
      if (l.says === 'outside') expect(l.words, l.id).toMatch(/outside|other than/i);
      if (l.says === 'any') expect(l.words, l.id).toMatch(/\b(any|location)\b/i);
      if (l.says === 'silent') expect(l.words, l.id).not.toMatch(/outside|out-of-state|nonresident|in this state|in the state/i);
    }
  });
});

describe('the file', () => {
  it('has a row for each place, and its columns add up', () => {
    const rows = parseCsv(reachCsv()) as Record<string, string>[];
    expect(rows).toHaveLength(54);
    expect(Object.keys(rows[0]!)).toEqual(CSV_COLUMNS.map((c) => c.key));
    const total = (key: string): number => add(rows.map((r) => Number(r[key])));
    expect(total('arrangements')).toBe(all.n);
    expect(total('same_zip_area') + total('elsewhere_in_state') + total('state_next_door') + total('farther')).toBe(all.n);
    expect(total('sites_one_in_state') + total('sites_none_in_state')).toBe(total('sites'));
    expect(rows.filter((r) => r['law_id'])).toHaveLength(22);
    expect(rows.every((r) => (r['law_id'] === '') === (r['law_words'] === ''))).toBe(true);
  });

  it('writes a city in capitals as words', () => {
    expect([inWords('MOUNT PROSPECT'), inWords('WILKES BARRE'), inWords('Plainfield')]).toEqual(['Mount Prospect', 'Wilkes Barre', 'Plainfield']);
  });
});
