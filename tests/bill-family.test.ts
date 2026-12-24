import { describe, expect, it } from 'vitest';
import { LINK_COLUMNS, chainOf, travellingPassage, getFamily, linksCsv, parentLink, parseFamily } from '../src/lib/bill-family';
import { familyMap, familyTreeSvg, markPassage, monthsBetween } from '../src/lib/bill-family-pictures';
import { clean } from '../scripts/saved-text.mjs';
import { layFamily } from '../src/lib/family-layout';
import { getBills } from '../src/lib/bills';

const raw = (): string => {
  const modules = import.meta.glob('../src/data/bill-family/340b-bill-family.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  return Object.values(modules)[0]!;
};

describe('bill family tree', () => {
  const data = getFamily();

  it('stops on a file it does not understand', () => {
    const d = JSON.parse(raw());
    d.links[0].kind = 'cousin';
    expect(() => parseFamily(JSON.stringify(d))).toThrow(/unknown link kind/);
    const e = JSON.parse(raw());
    e.members[0].parent = 'nobody';
    expect(() => parseFamily(JSON.stringify(e))).toThrow(/not a member/);
  });

  it('never gives a text a share above one: a passage one text repeats is counted once in it', () => {
    for (const l of data.links) {
      expect(l.shareA).toBeLessThanOrEqual(1);
      expect(l.shareB).toBeLessThanOrEqual(1);
    }
  });

  it('shows only the texts\' own words: no word-processor document properties in a passage', () => {
    for (const l of data.links) {
      expect(l.longestPassage).not.toMatch(/X-NONE|EN-US|\d{4}-\d\d-\d\dT\d\d:\d\d/);
    }
  });

  it('leaves a page\'s menus, footers and margin numbers out, and not one word of the text', () => {
    // A sentence that runs over the foot of a page is whole again.
    const ms = 'a pharmacy H. B. No. 728 *HR43/R1147* ~ OFFICIAL ~ 24/HR43/R1147 PAGE 2 (RKM\\KW) that is under contract';
    expect(clean(ms, 'MS')).toBe('a pharmacy that is under contract');
    const il = 'Illinois General Assembly Synopsis As Introduced Creates the Act. AN ACT concerning regulation. No person shall SB2385 - 2 - LRB104 09642 BAB 19708 b deny a covered entity. Footer Disclaimer This site';
    expect(clean(il, 'IL')).toBe('AN ACT concerning regulation. No person shall deny a covered entity.');
    expect(clean('SECTION 1. A manufacturer 1 2 3 4 5 6 7 8 9 10 11 12 shall not deny 340B pricing.', 'OK')).toBe('SECTION 1. A manufacturer shall not deny 340B pricing.');
    // The header Arkansas prints on every page, the note New York prints at the foot of its first, and a site's menu.
    expect(clean('pharmacies to participate in networks; and 04-15-2021 11:26:49 ANS395 As Engrossed: H4/15/21 HB1881 (E) Charging more', 'AR')).toBe('pharmacies to participate in networks; and (E) Charging more');
    expect(clean('STATE OF NEW YORK such limi- EXPLANATION--Matter in italics (underscored) is new; matter in brackets [ ] is old law to be omitted. LBD03887-02-5 A. 6222 2 tations', 'NY')).toBe('STATE OF NEW YORK such limi- tations');
    expect(clean('West Virginia Code | §60A-8-6a Menu CHAPTER 1. THE STATE. ARTICLE 8. WHOLESALE DRUG DISTRIBUTION. §60A-8-6a. Distribution of drugs. (a) Definitions. Previous§60A-8-6. Other. Search in Chapter 1', 'WV')).toBe('§60A-8-6a. Distribution of drugs. (a) Definitions.');
    // A summary the legislature prints with a bill is not the bill.
    expect(clean('THE SENATE S.B. NO. 1280 This Act shall take effect upon its approval. Report Title: Consumer Protection Description: Prohibits limits.', 'HI')).toBe('THE SENATE S.B. NO. 1280 This Act shall take effect upon its approval.');
    // Numbers that belong to a sentence stay.
    // The summary a legislature prints with a bill, by its own heading; the same heading in another state takes nothing with it.
    expect(clean('a 340B drug to a pharmacy. EXPLANATION The inclusion of this explanation does not constitute agreement with the explanation’s substance. This bill relates to drugs.', 'IA')).toBe('a 340B drug to a pharmacy.');
    expect(clean('(Presession filed.) SUMMARY The following summary is not prepared by the sponsors of the measure. Tells makers. A BILL FOR AN ACT Relating to drugs', 'OR')).toBe('(Presession filed.) A BILL FOR AN ACT Relating to drugs');
    expect(clean('shall take effect upon passage. EXPLANATION BY THE LEGISLATIVE COUNCIL OF AN ACT RELATING TO BUSINESSES This act would prohibit limits.', 'RI')).toBe('shall take effect upon passage.');
    expect(clean('a pharmacy. SUMMARY This bill prohibits limits.', 'OH')).toBe('a pharmacy. SUMMARY This bill prohibits limits.');
    expect(clean('under 42 U.S.C. 256b, 30 days after the notice', 'LA')).toBe('under 42 U.S.C. 256b, 30 days after the notice');
  });

  it('counts the words Louisiana and Mississippi share across a page of Mississippi\'s act', () => {
    const link = data.links.find((l) => l.a === 'la-2023-hb548' && l.b === 'ms-2024-hb728');
    expect(link?.longestWords).toBe(107);
    for (const l of data.links) expect(l.longestPassage).not.toMatch(/~ OFFICIAL ~|CODING: Words|LRB\d{3} \d{5}|\bReq\. No\. \d+ Page|\bLBD\d+|ANS395|Report Title|Search in Chapter/);
  });

  it('draws only links the rules allow: enough shared words and one long run, or the same bill listed twice', () => {
    expect(data.links.length).toBeGreaterThan(0);
    for (const l of data.links) {
      if (l.sameNumber) continue;
      expect(l.sharedWords).toBeGreaterThanOrEqual(data.rules.minShared);
      expect(l.longestWords).toBeGreaterThanOrEqual(data.rules.minLongest);
      expect(l.longestPassage.length).toBeGreaterThan(0);
    }
  });

  it('gives every text a parent that came earlier, with a link that shows the words', () => {
    for (const m of data.members.values()) {
      if (!m.parent) continue;
      const p = data.members.get(m.parent)!;
      expect(p.order <= m.order).toBe(true);
      expect(parentLink(data, m.id)).toBeDefined();
    }
  });

  it('dates a bill that died after a passing vote by that vote, not by its death', () => {
    const bills = new Map(getBills().bills.map((b) => [b.billId, b]));
    const died = [...data.members.values()].filter((m) => m.orderBasis === 'furthest-step' && bills.get(m.id)?.stage === 'Did not pass');
    expect(died.length).toBeGreaterThan(0);
    // Kansas SB 284 passed the Senate on 20 March 2025 and died in a House committee on 10 April 2026.
    expect(data.members.get('ks-20252026-sb284')).toMatchObject({ order: '2025-03-20', parent: 'ma-194th-h1107' });
  });

  it('puts each compared text in one family or alone, and each family has one root', () => {
    const seen = new Set<string>();
    for (const f of data.families) {
      expect(data.members.get(f.root)!.parent).toBe('');
      for (const id of f.members) {
        expect(seen.has(id)).toBe(false);
        seen.add(id);
        expect(chainOf(data, id).at(-1)).toBe(f.root);
      }
    }
    for (const id of data.alone) expect(seen.has(id)).toBe(false);
  });

  it('draws every text in both trees, with one line to each from its parent', () => {
    const f = data.families[0]!;
    for (const layout of ['tidy', 'indent'] as const) {
      const svg = familyTreeSvg(data, f, { id: 't', title: 'T', desc: 'D', layout, fold: true });
      expect(svg.match(/<a class="ft-n/g)?.length).toBe(f.members.length);
      expect(svg.match(/class="ft-e /g)?.length).toBe(f.members.length - 1);
      expect(svg).not.toMatch(/style=/);
    }
  });

  it('lays a folded branch out without the texts under it', () => {
    const f = data.families[0]!;
    const rows = f.members.map((id) => ({ id, parent: data.members.get(id)!.parent, order: data.members.get(id)!.order }));
    const all = layFamily(rows, 'tidy');
    const folded = layFamily(rows, 'tidy', new Set([f.root]));
    expect(all.nodes.length).toBe(f.members.length);
    expect(folded.nodes.map((n) => n.id)).toEqual([f.root]);
    // The tidy tree never puts two texts on the same spot.
    const spots = new Set(all.nodes.map((n) => `${n.x},${n.y}`));
    expect(spots.size).toBe(all.nodes.length);
  });

  it('puts the family on the map: a tile for each state, an arc for each link across a state line', () => {
    const f = data.families[0]!;
    const m = familyMap(data, f, { id: 'm', title: 'T', desc: 'D' });
    expect(Object.keys(m.cards).sort()).toEqual([...f.states].sort());
    const across = f.members.filter((id) => {
      const t = data.members.get(id)!;
      return t.parent && data.members.get(t.parent)!.state !== t.state;
    });
    expect(m.arcs).toBe(across.length);
    expect(m.svg.match(/class="fm-arc"/g)?.length).toBe(across.length);
    expect(m.months[0]! <= m.months.at(-1)!).toBe(true);
    expect(monthsBetween('2024-11', '2025-02')).toEqual(['2024-11', '2024-12', '2025-01', '2025-02']);
  });

  it('marks the shared words inside a passage, and nothing when they are not there', () => {
    expect(markPassage('a covered entity may not be required to', 'Covered entity')).toEqual(['a', 'covered entity', 'may not be required to']);
    expect(markPassage('nothing here', 'covered entity')).toEqual(['nothing here', '', '']);
  });

  it('finds the passage the most links share, and every link it names holds it', () => {
    const p = travellingPassage(data, data.families[0]!);
    expect(p.words.split(' ').length).toBeGreaterThanOrEqual(12);
    expect(p.links.length).toBeGreaterThan(2);
    const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ');
    for (const l of p.links) expect(norm(l.longestPassage)).toContain(norm(p.words));
  });

  it('writes the links download with its header and one row per link', () => {
    const csv = linksCsv(raw());
    const lines = csv.trimEnd().split('\n');
    expect(lines[0]).toBe(LINK_COLUMNS.join(','));
    expect(lines.length - 1).toBeGreaterThanOrEqual(data.links.length);
  });
});
