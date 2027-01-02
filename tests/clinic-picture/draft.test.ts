import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { START_YEAR, buildNeedDraft, draftFileName, gapsOf } from '../../src/scripts/clinic-picture/draft';
import { above, add, isHere, shareOf, together } from '../../src/scripts/clinic-picture/draft/area';
import { pngSize } from '../../src/scripts/clinic-picture/draft/docx';
import { plainName, plainTown, shortName } from '../../src/scripts/clinic-picture/draft/names';
import { siteFigures } from '../../src/scripts/clinic-picture/draft/site';
import type { Center, Count, DraftInput, Estimate, SiteFigures } from '../../src/scripts/clinic-picture/draft/types';
import { counties, holdsOf, isCount, ourDays, shareWords, steady } from '../../src/scripts/clinic-picture/draft/words';
import { SITE, center, coreOf, people, png, readDocx, wellFormed, zip, type Read } from './draft-fixtures';

const draft = (c: Partial<Center> = {}, more: Partial<DraftInput> = {}): Promise<Read> => readDocx(buildNeedDraft({ center: center(c), site: SITE, ...more }));
const siteWith = (more: Partial<SiteFigures>): { site: SiteFigures } => ({ site: { ...SITE, ...more } });
/** The paragraph that has these words. */
const saying = (r: Read, words: string): string => r.paragraphs.find((p) => p.text.includes(words))?.text ?? '';
/** The text under a heading, up to the next one. */
function under(r: Read, heading: string): string {
  const at = r.paragraphs.findIndex((p) => p.text === heading);
  const end = r.paragraphs.findIndex((p, i) => i > at && p.style.startsWith('Heading'));
  return at < 0 ? 'NO SUCH HEADING' : r.paragraphs.slice(at + 1, end < 0 ? undefined : end).map((p) => p.text).join('\n');
}
/** The table of patients by ZIP code. */
const byZip = (r: Read): string[][] => r.tables.find((t) => t[0]![0] === 'ZIP code')!;
const NOTES = 'Notes for you. Do not paste.';
/** The part for pasting and the part that is not, as text without the tables. */
function halves(r: Read): { need: Read['paragraphs']; notes: Read['paragraphs'] } {
  const at = r.paragraphs.findIndex((p) => p.text === NOTES);
  return { need: r.paragraphs.slice(0, at), notes: r.paragraphs.slice(at) };
}
const MAP = { png: png(1300, 860), alt: 'A "map" of <Milltown> & its ZIP codes' };
const figures = (n: number): string => n.toLocaleString('en-US');

describe('the file', () => {
  it('has well-formed parts, each named in the content types, and every link inside it leads somewhere', async () => {
    const r = await draft({}, { map: MAP });
    for (const [name, xml] of Object.entries(r.parts)) if (!name.endsWith('.png')) expect(() => wellFormed(xml), name).not.toThrow();
    for (const [, part] of r.parts['[Content_Types].xml']!.matchAll(/PartName="\/([^"]+)"/g)) expect(r.parts, part).toHaveProperty([part!]);
    const rels = r.parts['word/_rels/document.xml.rels']!;
    for (const [, id] of r.parts['word/document.xml']!.matchAll(/r:(?:id|embed)="(\w+)"/g)) {
      const target = new RegExp(`Id="${id}"[^>]*Target="([^"]+)"`).exec(rels)?.[1];
      expect(r.parts, id).toHaveProperty([`word/${target}`]);
    }
    expect(r.parts['word/document.xml']).toContain('descr="A &quot;map&quot; of &lt;Milltown&gt; &amp; its ZIP codes"');
  });
  it('is letter paper with one-inch margins, page numbers, US English, a font Word has and footnotes of 10 points', async () => {
    const r = await draft();
    expect(r.parts['word/document.xml']).toContain('<w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"');
    expect(r.parts['word/footer1.xml']).toContain('PAGE');
    expect(r.parts['word/styles.xml']).toContain('w:val="en-US"');
    expect(r.parts['word/styles.xml']).toContain('w:ascii="Times New Roman"');
    expect(/w:styleId="FootnoteText".*?<\/w:style>/s.exec(r.parts['word/styles.xml']!)![0]).toContain('<w:sz w:val="20"/>');
  });
  it('repeats each table’s header row, fills the width of the page, and never leaves a row or two alone', async () => {
    const many = Array.from({ length: 40 }, (_, i) => zip(String(45101 + i), ['withheld', 200 + i]));
    const xml = (await draft({ zips: many, core: coreOf(many.map((z) => z.zip)) })).parts['word/document.xml']!;
    const tables = [...xml.match(/<w:tbl>.*?<\/w:tbl>/gs)!, ...(await draft()).parts['word/document.xml']!.match(/<w:tbl>.*?<\/w:tbl>/gs)!];
    expect(tables.length).toBeGreaterThanOrEqual(4);
    for (const t of tables) {
      expect(t.match(/<w:tblHeader\/>/g)).toHaveLength(1);
      expect([...t.matchAll(/<w:gridCol w:w="(\d+)"/g)].reduce((sum, m) => sum + Number(m[1]), 0)).toBe(9360);
      const rows = t.split('<w:tr>').slice(1).map((row) => row.includes('<w:keepNext/>'));
      expect([...rows.slice(0, -1).slice(0, 3), ...rows.slice(-3, -1)]).not.toContain(false);
    }
  });
  it('numbers the footnotes in order, uses each once, and points each table’s name at the table', async () => {
    const r = await draft({}, { map: MAP });
    expect(r.paragraphs.flatMap((p) => p.notes)).toEqual(r.notes.map((_, i) => i + 1));
    const xml = r.parts['word/document.xml']!;
    const links = [...xml.matchAll(/REF (\w+) \\h "><w:r><w:t[^>]*>([^<]+)/g)];
    expect(links.length).toBeGreaterThanOrEqual(2);
    for (const [, name, shown] of links) {
      const at = xml.indexOf(`w:name="${name}"`);
      expect(at).toBeGreaterThan(0);
      expect(xml.slice(at, at + 400).replace(/<[^>]+>/g, '')).toContain(shown!.split(' ')[1]);
    }
  });
  it('is the same bytes for the same input', () => {
    const make = (more: Partial<DraftInput> = {}): Uint8Array => buildNeedDraft({ center: center(), site: SITE, ...more });
    expect(make()).toEqual(make());
    expect(make({ startYear: START_YEAR, map: null, zips: null })).toEqual(make());
  });
  it('has no map unless there is one, and then at 1a, fitted to the page', async () => {
    const none = await draft();
    expect(none.parts['word/document.xml']).not.toContain('<w:drawing>');
    expect(none.all).not.toMatch(/Figure \d|This map|The map in/);
    const r = await draft({}, { map: MAP });
    expect(under(r, 'a. Boundaries')).toContain('Figure 1. Our patients in 2025, by ZIP code');
    expect(under(r, 'The notice')).toContain('The map in this draft does not replace it, and it counts toward the page limit.');
    const size = async (w: number, h: number): Promise<number[]> => /<wp:extent cx="(\d+)" cy="(\d+)"/.exec((await draft({}, { map: { png: png(w, h), alt: 'Map' } })).parts['word/document.xml']!)!.slice(1).map((n) => Number(n) / 914400);
    expect(await size(2000, 500)).toEqual([6.5, 1.625]);
    expect((await size(1000, 1000)).map((n) => n.toFixed(2))).toEqual(['3.90', '3.90']);
    expect(() => pngSize(new Uint8Array(40))).toThrow('not a PNG');
  });
  it('leaves out characters a Word file cannot hold', async () => {
    expect(saying(await draft({ name: 'Mill\u0000town \ud800Center <A & B>' }), 'This draft is for')).toContain('Milltown Center <A & B>, Milltown, Ohio.');
  });
});

describe('the two halves', () => {
  const KINDS: Partial<Center>[] = [{}, { core: null, people: null, people_core: null, people_places: null }, { report_years: [2025] }];
  it('are the text to paste, then the notes on a page of their own', async () => {
    const r = await draft();
    expect(r.paragraphs[0]).toMatchObject({ style: 'Heading1', text: 'Need' });
    expect(r.paragraphs.filter((p) => p.style === 'Heading1')).toHaveLength(2);
    const before = r.parts['word/document.xml']!.split('Notes for you.')[0]!;
    expect(before.slice(before.lastIndexOf('<w:p>'))).toContain('<w:pageBreakBefore/>');
    const { need } = halves(r);
    // Nothing in the first half speaks to the clinic outside a gap, names the site or gives a web address.
    expect(need.filter((p) => p.style !== 'Gap').map((p) => p.text).join('\n')).not.toMatch(/\byour?\b|ClinX|https?:|draft/i);
    // And nothing in the second speaks as the clinic.
    expect(halves(r).notes.map((p) => p.text).join('\n')).not.toMatch(/\b(?:our|we)\b/i);
    expect(r.notes.join('\n')).not.toMatch(/\byour?\b|ClinX|https?:|draft/i);
  });
  it('have the gaps in the first only, each highlighted, and as many as the notes say', async () => {
    for (const c of KINDS)
      for (const more of [{}, { map: MAP }, { zips: ['45004'] }, { site: null }] as Partial<DraftInput>[]) {
        const r = await draft(c, more);
        const { need, notes } = halves(r);
        const gaps = need.filter((p) => p.style === 'Gap');
        for (const g of gaps) expect(g.text).toMatch(/^\[Your clinic: [^[\]]+\]$/);
        expect(r.all.split('[')).toHaveLength(gaps.length + 1);
        expect(r.parts['word/document.xml']!.match(/<w:highlight w:val="yellow"\/>/g)).toHaveLength(gaps.length);
        expect(notes[1]!.text).toContain(`It has ${gaps.length} gaps for your clinic, each highlighted and in square brackets.`);
        expect(gapsOf({ center: center(c), site: SITE, ...more })).toHaveLength(gaps.length);
      }
  });
  it('follow HRSA’s five items in order, with something under every heading', async () => {
    const { need } = halves(await draft());
    const r = await draft();
    expect(need.filter((p) => p.style === 'Heading2').map((p) => p.text.slice(0, 2))).toEqual(['1.', '2.', '3.', '4.', '5.']);
    expect(need.filter((p) => p.style === 'Heading3').map((p) => p.text[0]).join('')).toBe('abcdefabcabcdabc');
    for (const h of need.filter((p) => p.style === 'Heading3')) expect(under(r, h.text), h.text).toContain('[Your clinic: ');
  });
});

describe('the list of ZIP codes', () => {
  const all = center().zips.map((z) => z.zip);
  it('is the core when there is none, when it is empty, and when it is the core in any order', () => {
    const make = (zips?: string[] | null): Uint8Array => buildNeedDraft({ center: center(), site: SITE, zips });
    for (const same of [undefined, null, [], ['45003', '45001', '45002'], [' 45001', '45002', '45003 ', '45001']]) expect(make(same as string[])).toEqual(make());
  });
  it('of one gives every figure for that one and calls it our service area', async () => {
    const r = await draft({}, { zips: ['45004'] });
    expect(under(r, 'a. Boundaries')).toMatch(/^Our service area is one ZIP code, 45004\. It lies in Milltown, in Alder County\.\n/);
    expect(saying(r, 'uneven')).toBe('');
    // Its people are no worse off than the state's, so the text points to the table and the notes say so.
    expect(under(r, '2. Health care needs')).toMatch(/^Table 1 gives the income, insurance and language of the people who live in our service area\.\n/);
    expect(r.tables[0]!.slice(0, 3)).toEqual([['Measure', 'Service area', 'Ohio', 'United States'], ['People', '10,000 (±400)', '11,800,000', '334,922,499'], ['Below the federal poverty line', '5.1% (±1.0)', '13.2% (±0.2)', '12.5% (±0.1)']]);
    expect(r.tables[1]).toEqual([['ZIP code', 'Town with most of the land', '2021', '2022', '2023', '2024', '2025'], ['45004', 'Milltown', '95', '90', '80', '70', '60']]);
    expect(r.all).toContain('Compared with 2022, our patient count in 2025 is lower in 45004 (90 to 60). From 2024 to 2025 it fell in 45004 (70 to 60).');
    expect(r.all).toContain('In 2025, HRSA prints no count of patients in the ZIP code of our service area for any other health center.');
    expect(under(r, 'Figures that do not help you')).toContain('In your service area, the share living below twice the federal poverty line is 15.3%, beside 29.0% in Ohio and 28.2% in the United States; ');
    expect(r.all).not.toMatch(/45001|45002|45003|45005/);
  });
  it('of all gives the figures for all, and only the ZIP codes with a printed count a row', async () => {
    const r = await draft({}, { zips: all });
    expect(under(r, 'a. Boundaries')).toMatch(/^Our service area is five ZIP codes: 45001, 45002, 45003, 45004 and 45005\. /);
    const people5 = together(center(), center().zips)!;
    expect(r.tables[0]![1]![1]).toBe(`${figures(people5.total[0]!)} (±${figures(people5.total[1]!)})`);
    expect(people5.total[0]).toBe(62000);
    expect(r.tables[1]!.slice(1).map((row) => row[0])).toEqual(all.slice(0, 4));
    expect(r.all).toContain('HRSA prints no count in any of these years for 45005.');
    expect(r.all).toContain('In 2025, one other health center in Ohio had a printed count of patients in at least one of the five ZIP codes of our service area.');
    expect(r.all).toContain('is higher in one of the four ZIP codes with a printed count in both years, the same in one and lower in two: 45002 (800 to 700) and 45004 (90 to 60).');
  });
  it('of the clinic’s own has no word of the core and no share of patients', async () => {
    for (const zips of [['45004'], ['45001'], ['45001', '45005'], all]) {
      const r = await draft({}, { zips });
      expect(r.all).not.toMatch(/\bcore\b|of every (?:four|five|ten)|of the patients it prints/i);
      expect(r.all).toContain('our service area');
    }
    const core = await draft();
    expect(core.all).not.toMatch(/the ZIP codes? of our service area|people in our service area/);
  });
  it('may have ZIP codes the file does not know: the notes name them, and no figure has them', async () => {
    const r = await draft({}, { zips: ['45001', '99998', '99999'] });
    expect(under(r, 'a. Boundaries')).toContain('Our service area is one ZIP code, 45001.');
    expect(under(r, 'The ZIP codes')).toContain('You also picked 99998 and 99999. They are in none of your ZIP code reports from 2021 to 2025, so ClinX holds no figures for them, and they are not in any figure here.');
    expect(halves(r).need.map((p) => p.text).join()).not.toContain('9999');
    const only = await draft({}, { zips: ['99999'] });
    expect(under(only, 'a. Boundaries')).toMatch(/^\[Your clinic/);
    expect(under(only, 'The ZIP codes')).toMatch(/^You also picked 99999\. It is in none/);
    expect(only.all).not.toMatch(/undefined|NaN|null| no ZIP codes/);
  });
  it('changes the languages with the place, or names none where the file has them for the core only', async () => {
    const said = 'About 6,000 people speak Spanish, and about 2,500 of them speak English less than very well.';
    expect((await draft()).all).toContain(said);
    expect((await draft({}, { zips: ['45001'] })).all).not.toContain('speak Spanish');
    const c = center();
    const own = Object.fromEntries(Object.entries(c.people!).map(([z, p]) => [z, { ...p, languages: [['Spanish', [z === '45001' ? 4000 : 2100, 300], [z === '45001' ? 1500 : 1200, 200]], ['Other and unspecified languages', [9000, 10], [5000, 10]]] as const }]));
    expect((await draft({ people: own }, { zips: ['45001'] })).all).toContain('About 4,000 people speak Spanish, and about 1,500 of them');
    expect((await draft({ people: own }, { zips: ['45001', '45002'] })).all).toContain('About 6,100 people speak Spanish, and about 2,700 of them');
  });
});

describe('the Census figures of several ZIP areas', () => {
  it('are added, with the margins the Bureau’s way', () => {
    expect(add([[100, 30], [200, 40]])).toEqual([300, 50]);
    // Of the parts that are zero only one margin counts, the largest.
    expect(add([[100, 30], [0, 40], [0, 12]])).toEqual([100, 50]);
    expect(add([[7, 3]])).toEqual([7, 3]);
    expect(add([[7, 3], [null, null]])).toEqual([null, null]);
    expect(add([[7, 3], [8, null]])).toEqual([15, null]);
    expect(shareOf([250, 50], [1000, 100])).toEqual([25, 4.3]);
    // Where the root would be of a negative number, the Bureau adds instead.
    expect(shareOf([900, 10], [1000, 100])).toEqual([90, 9.1]);
    expect(shareOf([5, 1], [0, 1])).toEqual([null, null]);
  });
  it('count each ZIP area once and leave out a ZIP code without one', () => {
    const c = center();
    const [a, b] = c.zips;
    expect(together(c, [a!, a!])!.total).toEqual(c.people!['45001']!.total);
    expect(together(c, [a!, { ...b!, zcta: null }])!.zctas).toEqual(['45001']);
    expect(together(c, [{ ...b!, zcta: null }])).toBeNull();
  });
  it('are above others only by more than both margins', () => {
    expect(above([20, 3], [15, 3])).toBe(true);
    expect(above([20, 3], [15, 4])).toBe(false);
    expect(above([20, null], [19.9, null])).toBe(true);
    for (const missing of [undefined, [null, null] as Estimate]) expect(above([20, 1], missing) || above(missing, [1, 1])).toBe(false);
  });
});

describe('counts HRSA does not print', () => {
  // Numbers no other figure of the fixture has, so that finding one means it leaked.
  const zips = [
    zip('45001', ['withheld', 'withheld', 1009, 1011, 1013]), zip('45002', [1709, 1709, 1709, 1709, 'withheld']), zip('45003', [2111, 2113, 2129, 2131, 2203]),
    zip('45004', ['withheld', 'withheld']), zip('45005', [17, 'withheld']), zip('45006', ['no entry', 1601]), zip('45007', ['not listed', 1511]),
  ].map((z) => ({ ...z, others: [{ center: 0, patients: [3301, 3307, 3313, 3319, 3331] as Count[] }, { center: 1, patients: ['withheld', 'withheld', 'withheld', 'withheld', 'withheld'] as Count[] }] }));
  const c = { zips, core: coreOf(['45003', '45006', '45007', '45001'], 6328, 6427) };
  const codes = zips.map((z) => z.zip);
  /** Every way to pick from seven ZIP codes. */
  const lists = Array.from({ length: 2 ** codes.length - 1 }, (_, i) => codes.filter((__, bit) => (i + 1) & (1 << bit)));
  it('are the word Withheld and nothing else, and are never compared', async () => {
    const r = await draft(c);
    expect(r.tables[1]).toContainEqual(['45001', 'Milltown', 'Withheld', 'Withheld', '1,009', '1,011', '1,013']);
    expect(r.tables[1]).toContainEqual(['45006', 'Milltown', 'No entry', 'No entry', 'No entry', 'No entry', '1,601']);
    expect(saying(r, 'Withheld: ')).toBe('Withheld: HRSA does not print a count from 1 to 15. Not listed: our report for the year does not name the ZIP code. No entry: the count is blank in HRSA’s file.');
    expect(under(r, 'd. Changes since our last application')).toMatch(/^Compared with 2022, our patient count in 2025 is higher in 45003 \(2,113 to 2,203\), the only core ZIP code with a printed count in both years\. From 2024 to 2025 it rose in each of the two core ZIP codes with a printed count in both years\. /);
  });
  it('cannot be worked out from any list: no sum, no total, no share, no word of a count that went out of print', async () => {
    const printed = (list: readonly string[], y: number): number[] => zips.filter((z) => list.includes(z.zip)).flatMap((z) => (isCount(z.patients[y]) ? [z.patients[y]] : []));
    const cells = new Set(zips.flatMap((z) => z.patients.filter(isCount)));
    for (const list of lists) {
      const r = await draft(c, { zips: list });
      const body = r.all;
      for (let y = 0; y < 5; y++) {
        const some = printed(list, y);
        const sum = some.reduce((a, b) => a + b, 0);
        if (some.length > 1 && !cells.has(sum)) expect(body, `${list} ${y}`).not.toContain(figures(sum));
      }
      for (const n of [6328, 6427, 3301, 3331]) expect(body).not.toContain(figures(n));
      expect(body).not.toMatch(/\btotal of\b|\baltogether\b|\bin all,|fewer than 16|at most 15|1 to 15 patients/i);
      expect(body).not.toMatch(/(?:more|fewer) ZIP codes|ZIP codes (?:rose|fell|grew)|number of (?:our )?ZIP codes/i);
      // 45002 went from 1,709 to a withheld count: only its own row of the table may show that.
      expect(r.paragraphs.map((p) => p.text).join('\n')).not.toContain('1,709');
    }
  });
  it('of the core give a share in coarse words only', async () => {
    const live = under(await draft({ core: coreOf(['45001', '45002', '45003'], 2200, 2860) }), 'a. Boundaries').split('\n')[0]!;
    expect(live).toContain('Of the patients it prints, about three of every four live in three ZIP codes: 45001, 45002 and 45003.');
    expect(live).not.toContain('%');
  });
  it('of another health center are never shown, printed or not, and it is no center to ask for a letter for them alone', async () => {
    const r = await draft(c);
    expect(r.all).not.toMatch(/3,3\d\d|Hill Neighborhood/);
    expect(r.tables.at(-1)).toEqual([['Health center', 'City and state', 'ZIP codes with a printed count'], ['River Health Services, Inc.', 'Dayton, Ohio', 'All four']]);
  });
  it('do not come with the number of people seen near public housing, nor a special population close to all patients', async () => {
    expect(saying(await draft(), 'We receive funds')).toBe('We receive funds to serve people experiencing homelessness, and in 2025 we served 137 of them. We also receive funds to serve residents of public housing.');
  });
});

describe('1. Service area', () => {
  it('names the places once, and heads the table with the town only where every row has one', async () => {
    const r = await draft();
    expect(under(r, 'a. Boundaries')).toContain('We call these our core ZIP codes. They lie in Milltown and Fairview, in Alder County.');
    expect(r.tables[1]![0]).toEqual(['ZIP code', 'Town with most of the land', '2021', '2022', '2023', '2024', '2025']);
    expect(r.notes.join('\n')).toContain('The core is the fewest ZIP codes that together have at least 75% of the patients HRSA prints for our ZIP codes.');
  });
  it('uses the county where a ZIP code has no town, and names the states where there are two', async () => {
    const r = await draft({ zips: [zip('59034', [10, 700], { place: null, county: 'Big Horn County', county_state: 'MT' }), zip('82435', [10, 400], { place: 'Powell', county: 'Park County', county_state: 'WY' })], core: coreOf(['59034', '82435']) });
    expect(under(r, 'a. Boundaries')).toContain('They lie in Big Horn County in Montana, and Park County in Wyoming.');
    expect(byZip(r).map((row) => row[1])).toEqual(['County', 'Big Horn County, MT', 'Park County, WY']);
  });
  it('speaks of the boroughs of New York City and of New York State', async () => {
    const ny = [zip('10025', [900, 1000], { place: 'New York', county: 'New York County', county_state: 'NY' }), zip('10452', [800, 700], { place: 'New York', county: 'Bronx County', county_state: 'NY' })];
    const r = await draft({ state: 'NY', zips: ny, core: coreOf(['10025', '10452']) });
    expect(under(r, 'a. Boundaries')).toContain('They lie in Manhattan and the Bronx.');
    expect(byZip(r).map((row) => row[1])).toEqual(['Borough', 'Manhattan', 'Bronx']);
    expect((await draft({ state: 'NY' })).tables[0]![0]).toEqual(['Measure', 'Core ZIP codes', 'New York State', 'United States']);
    expect(saying(r, 'no insurance')).toContain('in New York State the share was 9%');
  });
  it('sorts a long list by county, counts a very long one, and counts the counties where they are many', async () => {
    const far = Array.from({ length: 12 }, (_, i) => zip(String(45101 + i), [100, 200 - i], i > 9 ? { county: 'Birch County' } : {}));
    const r = await draft({ zips: far, core: coreOf(far.map((z) => z.zip), 95) });
    expect(under(r, 'a. Boundaries')).toMatch(/live in 12 ZIP codes\. We call these our core ZIP codes\. Of these, 10 are in Alder County \(45101, [\d, ]+\) and two in Birch County \(45111, 45112\)\./);
    const wide = Array.from({ length: 60 }, (_, i) => zip(String(45101 + i), [100, 200 - i], { place: null, county: `County${i % 12} County`, county_state: i % 12 > 9 ? 'KY' : 'OH' }));
    expect(under(await draft({ zips: wide }, { zips: wide.map((z) => z.zip) }), 'a. Boundaries')).toMatch(/^Our service area is 60 ZIP codes\. They lie in 10 counties in Ohio and two in Kentucky\.\n/);
  });
  it('reads right with one core ZIP code of several, and with one ZIP code in all', async () => {
    expect(under(await draft({ core: coreOf(['45001'], 85) }), 'a. Boundaries')).toContain('Of the patients it prints, more than four of every five live in one ZIP code, 45001. We call it our core ZIP code. It lies in Milltown, in Alder County.');
    expect(under(await draft({ zips: [zip('45001', [900, 1000])], core: coreOf(['45001'], 100) }), 'a. Boundaries')).toContain('HRSA prints our 2025 patients by ZIP code. It lists one ZIP code, 45001. We call it our core ZIP code.');
  });
  it('names where the sites are, and which ZIP codes have none', async () => {
    const site = (name: string, z: string, hours = '40', role = 'Service Delivery Site'): NonNullable<Center['sites']>[number] => ({ name, role, hours_a_week: hours, city: 'Milltown', zip: z });
    const sites = [site('MAIN STREET CENTER', '45001', '76'), site('HILL CLINIC', '45009', '80'), site('OFFICE', '45002', '99', 'Administrative')];
    expect(under(await draft({ sites }), 'c. Access for residents')).toBe('We have sites in 45001 and 45009. Main Street Center is open 76 hours a week.\n[Your clinic: how the boundaries make services accessible to residents, with travel times and transit. Say how people in 45002 and 45003 reach you; HRSA’s list shows no site of yours there]');
    expect(under(await draft({ sites }, { zips: ['45001'] }), 'c. Access for residents')).toContain('We have at least one site in the ZIP code of our service area. Main Street Center');
    expect(under(await draft(), 'c. Access for residents')).toBe('[Your clinic: how the boundaries make services accessible to residents, with your sites, hours, travel times and transit]');
  });
  it('has no core sentence, no table and no comparison where there is no core', async () => {
    const r = await draft({ core: null, people_core: null, people: null });
    expect(under(r, 'a. Boundaries')).toMatch(/^\[Your clinic/);
    expect(halves(r).need.map((p) => p.text).join('\n')).not.toMatch(/core ZIP|Census|other health center|Compared with/);
    expect(r.tables).toEqual([]);
    expect(under(r, 'The ZIP codes')).toMatch(/^HRSA prints no count of your patients by ZIP code for 2025, so the draft has no figures about an area\./);
  });
  it('leaves urban or rural to the clinic, with what HRSA’s file says', async () => {
    expect(under(await draft(), 'f. Urban or rural')).toMatch(/^\[Your clinic: HRSA’s 2025 file lists you as urban\. If Form 1A and the SAAT agree, write /);
    expect(under(await draft({ setting: '' }), 'f. Urban or rural')).toMatch(/^\[Your clinic: if Form 1A/);
  });
});

describe('2. Health care needs', () => {
  it('opens with the need, beside the state and the country, named once', async () => {
    expect(under(await draft(), '2. Health care needs').split('\n')[0]).toBe(
      'About 16,400 people in our core ZIP codes live below twice the federal poverty line. That is 40.6% of residents, compared with 29.0% in Ohio and 28.2% in the United States. The share below the poverty line itself is 19.6%, compared with 13.2% and 12.5%. About 3,480 people have no health insurance: 11.7%, compared with 6.5% and 8.4%. The share living below twice the federal poverty line is 50.0% in 45001. Table 1 has the rest.',
    );
  });
  it('compares only where the area is worse off by more than the margins, and tells the clinic what it left out', async () => {
    const c = { people: { ...center().people, '45001': people({ total: [20000, 700], income_known: [19000, 700], below_100: [4750, 400], below_200: [9500, 600], uninsured: [700, 200] }), '45002': people({ uninsured: [600, 150] }), '45003': people({ uninsured: [500, 100] }) } };
    const r = await draft(c);
    expect(under(r, '2. Health care needs')).not.toContain('no health insurance');
    expect(under(r, 'Figures that do not help you')).toMatch(/^In your core ZIP codes, the share with no health insurance is 6\.1%, beside 6\.5% in Ohio and 8\.4% in the United States\. The area is not clearly worse off in this, so the text does not say so\./);
    expect(r.tables[0]!.find((row) => row[0] === 'No health insurance')![1]).toMatch(/^6\.1% /);
  });
  it('names the ZIP codes that are worse off where the place as a whole is not', async () => {
    const c = { people: { '45001': people({ below_100: [700, 90], below_200: [2000, 200], uninsured: [300, 60] }), '45002': people({ below_100: [700, 90], below_200: [2000, 200], uninsured: [300, 60] }), '45003': people({ total: [900, 90], income_known: [900, 90], below_100: [330, 60], below_200: [500, 70], insurance_known: [900, 90], uninsured: [40, 15], aged_5_up: [800, 80], other_language: [20, 9], english_less_than_very_well: [5, 4] }) } };
    const r = await draft(c);
    expect(under(r, '2. Health care needs').split('\n')[0]).toBe('Need is uneven across our three core ZIP codes. In 45003, in Alder County, 36.7% of residents live below the federal poverty line, compared with 13.2% in Ohio. Table 1 has the rest.');
  });
  it('leaves out a share whose margin is half its size or more, in the text and in the table', async () => {
    const wide = people({ below_100: [800, 400], uninsured: [0, 14], english_less_than_very_well: [null, null] });
    const r = await draft({ zips: [zip('45001', [900, 1000])], core: coreOf(['45001']), people: { '45001': wide } });
    expect(r.tables[0]!.find((row) => row[0] === 'Below the federal poverty line')![1]).toBe('Not shown');
    expect(r.tables[0]!.find((row) => row[0] === 'English spoken less than very well')![1]).toBe('Not shown');
    expect(r.all).toContain('Not shown: the margin is half the figure or more.');
    expect(r.all).not.toMatch(/\b8\.2%|\b0\.0%/);
    expect((await draft()).all).not.toContain('Not shown');
  });
  it('says which ZIP codes the Census Bureau has no area for', async () => {
    const zips = [zip('45001', [900, 1000]), zip('45002', [800, 700], { zcta: null, place: null, county: null, county_state: null })];
    const r = await draft({ zips, core: coreOf(['45001', '45002']) });
    expect(r.all).toContain('The Census Bureau has no ZIP area for 45002, so it is not in these figures.');
    expect(r.tables[1]![2]![1]).toBe('No Census ZIP area');
  });
  it('asks the clinic for the people where there are no Census figures at all (Palau)', async () => {
    const r = await draft({ state: 'PW', city: 'PALAU', zips: [zip('96940', [5000, 5200], { zcta: null, place: null, county: null, county_state: null })], core: coreOf(['96940'], 100), people: null, people_core: null, people_places: null }, { site: null });
    expect(under(r, '2. Health care needs')).toMatch(/^\[Your clinic: income, insurance and language/);
    expect(under(r, 'a. Boundaries')).toMatch(/^HRSA prints our 2025 patients by ZIP code\. It lists one ZIP code, 96940\. We call it our core ZIP code\.\n/);
    expect(saying(r, 'This draft is for')).toContain('Inc., Palau. It has');
    expect(r.all).not.toMatch(/undefined|null|NaN|Census Bureau, American/);
    expect(r.all).not.toMatch(/ \.|\.\.|,,|  /);
  });
  it('sets our patients beside similar health centers only where they are clearly above, and says the rest in the notes', async () => {
    const r = await draft();
    expect(r.all).toContain('Of our patients whose income is known, 60.1% had income at or below the federal poverty guideline in 2025.');
    expect(under(r, 'a. Primary and preventive care')).toContain('In 2025, 26.2% of our patients had a diagnosis of high blood pressure and 5.9% of diabetes. The share with high blood pressure is above the middle half of similar health centers (11.8% to 17.3%).');
    expect(under(r, 'a. Primary and preventive care')).not.toMatch(/below/);
    expect(under(r, 'Figures that do not help you')).toContain('Your share of patients with diabetes (5.9%) is below the middle half of similar health centers (6.9% to 10.7%).');
    expect(r.notes.join('\n')).toContain('HRSA, UDS 2025, Table 6A, lines 9 and 11, column b.');
    const low = { ...SITE.alike!, rows: SITE.alike!.rows.map((x) => (x.id === 'poverty' ? { ...x, own: '37.1%' } : { ...x, own: x.id === 'diabetes' ? '12.9%' : x.own })) };
    const other = await draft({}, siteWith({ alike: low }));
    expect(halves(other).need.map((p) => p.text).join('\n')).not.toContain('37.1%');
    expect(under(other, 'Figures that do not help you')).toContain('The text does not give your patients’ income. Of those whose income is known, 37.1% had income at or below');
    expect(other.all).toContain('The shares with high blood pressure and diabetes are above the middle half of similar health centers (11.8% to 17.3% and 6.9% to 10.7%, in that order).');
    expect((await draft({}, { site: null })).all).not.toMatch(/similar health centers|Medicaid covered|shortage|work rule/i);
  });
  it('gives insurance with the state, without it, and with one of the two shares', async () => {
    const of = (insurance: Partial<NonNullable<typeof SITE.insurance>>): Promise<Read> => draft({}, siteWith({ insurance: { ...SITE.insurance!, ...insurance } }));
    const said = async (insurance: Parameters<typeof of>[0]): Promise<string> => under(await of(insurance), 'b. Patient support services').split('\n')[0]!;
    expect(await said({})).toBe('In 2025, 10.5% of our patients had no insurance. Across the reports of HRSA-funded health centers in Ohio the share was 9%, and nationwide 17.2%. Medicaid covered 62.0% of our patients, compared with 50% and 47.5%.');
    expect(await said({ uninsured: { own: '10.5%', country: '17.2%' }, medicaid: undefined })).toBe('In 2025, 10.5% of our patients had no insurance. Across the reports of all HRSA-funded health centers the share was 17.2%.');
    expect(await said({ uninsured: { own: '10.5%', country: '17.2%' } })).toBe('In 2025, 10.5% of our patients had no insurance. Across the reports of all HRSA-funded health centers the share was 17.2%. Medicaid covered 62.0% of our patients. Across the reports of HRSA-funded health centers in Ohio the share was 50%, and nationwide 47.5%.');
    expect(await said({ uninsured: undefined })).toMatch(/^In 2025, Medicaid covered 62\.0% of our patients\. Across/);
    expect(await said({ uninsured: undefined, medicaid: undefined })).toMatch(/^In 2025, 24\.2% of our patients had limited English/);
    expect((await draft()).notes).toContain('HRSA, UDS 2025, Table 4, lines 7 and 8. State and national shares are from all HRSA-funded health centers’ reports taken together. A person seen at two health centers is in both reports. The state’s share is a whole percent, since HRSA withholds small counts.');
    expect((await of({ uninsured: { own: '10.5%', country: '17.2%' }, medicaid: undefined })).notes).toContain('HRSA, UDS 2025, Table 4, line 7. The national share is from all HRSA-funded health centers’ reports taken together. A person seen at two health centers is in both reports.');
  });
  it('speaks of language only where it is a need', async () => {
    const few = { people: Object.fromEntries(Object.keys(center().people!).map((z) => [z, people({ other_language: [300, 60], english_less_than_very_well: [320, 40] })])) };
    // 3.4% beside a state's 2.6% is above it, and no need.
    expect((await draft(few, siteWith({ own: { ...SITE.own!, english: '4.6%' } }))).all).not.toContain('limited English');
    const ours = under(await draft(few), 'b. Patient support services');
    expect(ours).toContain('In 2025, 24.2% of our patients had limited English proficiency.\n');
    const most = await draft(few, siteWith({ own: { ...SITE.own!, english: '56.4%' } }));
    expect(most.all).toContain('More than half of our patients (56.4%) had limited English proficiency in 2025.');
  });
});

describe('3. Changes in the local health care landscape', () => {
  const heading = '3. Changes in the local health care landscape';
  it('counts the health centers that reported all of our ZIP codes in both years, or else those with a printed count in one', async () => {
    expect(under(await draft(), heading)).toMatch(/^In both 2022 and 2025, one other health center in Ohio reported patients in all three of our core ZIP codes\.\n/);
    expect(under(await draft({}, { zips: ['45001', '45002'] }), heading)).toMatch(/reported patients in both ZIP codes of our service area\.\n/);
    expect(under(await draft({ report_years: [2025] }), heading)).toMatch(/^In 2025, one other health center in Ohio reported patients in all three/);
    const zips = [zip('45001', [900, 1000], { others: [{ center: 0, patients: ['not listed', 'not listed', 'not listed', 'not listed', 70] }] })];
    expect(under(await draft({ zips, core: coreOf(['45001']) }), heading)).toMatch(/^In 2025, one other health center in Ohio had a printed count of patients in our core ZIP code\.\n/);
  });
  it('names a health center that is no longer in HRSA’s reports, without its counts and without a reason', async () => {
    const zips = center().zips.map((z) => ({ ...z, others: [{ center: 1, patients: [210, 220, 230, 'not listed', 'not listed'] as Count[] }] }));
    const r = await draft({ zips }, siteWith({ gone: { '2': 2023 } }));
    expect(under(r, heading)).toMatch(/^Hill Neighborhood Health Center, of Covington, Kentucky, listed patients in three of our three core ZIP codes \(45001, 45002 and 45003\) in its 2023 report\. It is not in HRSA’s 2024 or 2025 reports\. We now report patients in all three of those ZIP codes\.\n\[Your clinic: what happened/);
    expect(r.all).not.toMatch(/\b2[123]0\b|closed its|shut/);
    // A ZIP code it had left before its last report is not counted.
    const fewer = zips.map((z, i) => (i ? z : { ...z, others: [{ center: 1, patients: [210, 220, 'not listed', 'not listed', 'not listed'] as Count[] }] }));
    expect((await draft({ zips: fewer }, siteWith({ gone: { '2': 2023 } }))).all).toContain('listed patients in two of our three core ZIP codes (45002 and 45003) in its 2023 report.');
    const small = zips.map((z) => ({ ...z, others: [{ center: 1, patients: [20, 'withheld', 30, 'not listed', 'not listed'] as Count[] }] }));
    expect((await draft({ zips: small }, siteWith({ gone: { '2': 2023 } }))).all).not.toContain('Hill Neighborhood');
  });
  it('gives the table of centers to ask for letters in the notes, 15 at most', async () => {
    const near = (n: number): Partial<Center> => ({
      centers: Array.from({ length: n }, (_, i) => ({ key: String(i), name: i ? `CENTER ${String.fromCharCode(65 + i)}O` : 'BUTTE HEALTHCARE CENTER, INC. DBA SOUTHWEST HEALTH CENTER', city: 'Dayton', state: 'OH' })),
      zips: [zip('45001', [900, 1000], { others: Array.from({ length: n }, (_, i) => ({ center: i, patients: [50, 50, 50, 50, 60] })) }), zip('45002', [800, 700], { others: n ? [{ center: 0, patients: [50, 50, 50, 50, 60] }] : [] })],
      core: coreOf(['45001', '45002']),
    });
    const r = await draft(near(20));
    expect(under(r, 'Health centers to ask for letters of support')).toContain('There are 20; the 15 with the most ZIP codes are here.');
    expect(r.tables.at(-1)).toHaveLength(16);
    expect(r.tables.at(-1)!.slice(1, 3)).toEqual([['Southwest Health Center', 'Dayton, Ohio', 'Both'], ['Center Bo', 'Dayton, Ohio', '45001']]);
    expect(under(r, 'Health centers to ask for letters of support')).toContain('Southwest Health Center is Butte Healthcare Center, Inc. in HRSA’s file.');
    expect((await draft(near(0))).all).not.toContain('letters of support');
  });
  it('keeps shortage areas in the notes, and only those of our own places', async () => {
    const r = await draft();
    expect(halves(r).need.map((p) => p.text).join('\n')).not.toMatch(/shortage/i);
    expect(under(r, 'Shortage areas').split('\n').slice(1)).toEqual([
      'Withdrawn: low-income residents of Milltown, for primary care (July 1, 2026).',
      'New: Alder County, for dental health (July 1, 2026).',
      'Marked Proposed For Withdrawal, with the day HRSA last updated the row: Alder, for dental health (September 22, 2026).',
      'A new one is in the same county and for the same kind of care as one marked for withdrawal: Alder County for dental health.',
      'The full list, with every change: https://example.org/areas.',
    ]);
    const many = Array.from({ length: 11 }, (_, i) => ({ ...SITE.areas!.changes[0]!, name: `Milltown - Part ${i}` }));
    expect(under(await draft({}, siteWith({ areas: { ...SITE.areas!, changes: many } })), 'Shortage areas')).toMatch(/Part 6, for primary care \(July 1, 2026\); and three more\./);
    expect((await draft({}, siteWith({ areas: { ...SITE.areas!, changes: [SITE.areas!.changes[3]!] } }))).all).not.toContain('Shortage areas');
  });
  it('tells a town from others whose names hold it', () => {
    const la = [zip('90011', [1, 1], { place: 'Los Angeles', county: 'Los Angeles County', county_state: 'CA' })];
    const here = (name: string, more = {}): boolean => isHere({ name, counties: ['Los Angeles County, CA'], ...more }, la, null);
    for (const name of ['Los Angeles', 'City of Los Angeles', 'MSSA 78.2/Los Angeles - Central', 'Los Angeles County North', 'Northeast Los Angeles', 'NE Los Angeles']) expect(here(name), name).toBe(true);
    for (const name of ['MSSA 77.2 - Lake Los Angeles', 'East Los Angeles', 'Los Angeles Heights', 'Compton']) expect(here(name), name).toBe(false);
    expect(here('Compton', { wide: true })).toBe(true);
    expect(isHere({ name: 'Los Angeles', counties: [] }, la, null)).toBe(false);
    // A part of the county by its name alone, where the ZIP code has no town.
    const wy = [zip('82801', [1, 1], { place: null, county: 'Sheridan County', county_state: 'WY' })];
    for (const name of ['Eastern Sheridan', 'West Sheridan County', 'Sheridan']) expect(isHere({ name, counties: ['Sheridan County, WY'] }, wy, null), name).toBe(true);
    expect(isHere({ name: 'Ranchester', counties: ['Sheridan County, WY'] }, wy, null)).toBe(false);
  });
});

describe('Medicaid’s work rule', () => {
  const rule = (state: string): NonNullable<SiteFigures['workRule']> => siteFigures(center({ state, zips: [], centers: [] })).workRule!;
  it('goes into the text in the site’s words, with who says so, and a gap after it', async () => {
    const r = await draft();
    expect(under(r, '3. Changes in the local health care landscape')).toContain('The rule stands so. In 2025, Medicaid was the main insurance of 1,234 of our adult patients.\n[Your clinic: how many of your adult patients the rule could reach');
    expect(r.notes).toContain('Public Law 119-21; A state agency.');
    expect(under(r, 'Medicaid’s work rule')).toContain('The state asked for more time.');
  });
  it('is said only for a state it reaches', () => {
    for (const state of ['OH', 'RI', 'MT', 'NY', 'GA']) expect(rule(state).text, state).toMatch(/^Under a 2025 law, many adults must show work, school or service to have Medicaid\. /);
    for (const state of ['FL', 'TX', 'WY', 'PR', 'PW']) {
      expect(rule(state).text, state).toBe('');
      expect(rule(state).more, state).toMatch(/did not apply|does not apply/);
    }
  });
  it('never says that no one loses Medicaid, but for the time and the reason the site gives', () => {
    for (const state of ['AK', 'AZ', 'CA', 'CO', 'GA', 'HI', 'MA', 'MT', 'NE', 'NY', 'OH', 'RI', 'WA', 'WI']) {
      const { text, by, urls } = rule(state);
      for (const [sentence] of text.matchAll(/[^.]*\bno one\b[^.]*\./g)) expect(sentence, state).toMatch(/^ (?:While the pause lasts, no one there is turned down or loses Medicaid over the rule|Under it, no one there is turned down or loses Medicaid over the rule through that day|Before it starts, no one there is turned down or loses Medicaid over the rule)\.$/);
      expect(text, state).not.toMatch(/\bClinX\b|\basked (?:CMS|for)\b/);
      if (text) expect(by, state).toMatch(/^Public Law 119-21, .+; .+/);
      expect(urls[0], state).toMatch(/^https:\/\/clinx\.org\/health-centers\/work-rule\/[a-z]{2}\/$/);
    }
    expect(rule('NY').text).toContain('New York State was');
    expect(rule('WA').text).toContain('Washington State was');
  });
});

describe('4d. Changes since our last application', () => {
  const said = async (zips: Center['zips'], core: string[], more: Partial<DraftInput> = {}): Promise<string> => under(await draft({ zips, core: coreOf(core) }, more), 'd. Changes since our last application').split('\n')[0]!;
  it('compares with 2022 and with the year before, names every decline, and has all five years in the table', async () => {
    expect(START_YEAR).toBe(2022);
    expect(under(await draft(), 'd. Changes since our last application').split('\n')[0]).toBe(
      'Compared with 2022, our patient count in 2025 is higher in one of our three core ZIP codes, the same in one and lower in one: 45002 (800 to 700). From 2024 to 2025 it rose in one, stayed the same in one and fell in one: 45002 (720 to 700). Table 2 has every year.',
    );
    expect((await draft()).tables[1]![1]).toEqual(['45001', 'Milltown', '880', '900', '950', '980', '1,000']);
  });
  it('never hides a decline, whatever the list', async () => {
    const zips = [zip('45001', [100, 110, 120, 130, 125]), zip('45002', [100, 90, 80, 85, 88]), zip('45003', [50, 60, 70, 70, 71])];
    expect(await said(zips, ['45001', '45002', '45003'])).toBe('Compared with 2022, our patient count in 2025 is higher in two of our three core ZIP codes and lower in one: 45002 (90 to 88). From 2024 to 2025 it rose in two and fell in one: 45001 (130 to 125). Table 2 has every year.');
    expect(await said(zips, ['45001', '45002', '45003'], { zips: ['45001'] })).toBe('Compared with 2022, our patient count in 2025 is higher in 45001 (110 to 125). From 2024 to 2025 it fell in 45001 (130 to 125). Table 2 has every year.');
    const r = await draft({ zips, core: coreOf(['45001', '45002', '45003']) });
    expect(r.all).toContain('[Your clinic: why patients fell from 2024 to 2025 in these ZIP codes and what you are doing about it. Give your trend from 2022 to 2025 in percent');
  });
  it('reads right where every ZIP code went the same way, and with many that fell', async () => {
    expect(await said([zip('45001', [1, 100]), zip('45002', [1, 99])], ['45001', '45002'])).toMatch(/^Compared with 2022, our patient count in 2025 is higher in each of our two core ZIP codes\. From 2024 to 2025 it rose in each\. /);
    expect(await said([zip('45001', [90, 90]), zip('45002', [80, 80])], ['45001', '45002'])).toMatch(/is the same in each of our two core ZIP codes\. From 2024 to 2025 it stayed the same in each\. /);
    const many = Array.from({ length: 9 }, (_, i) => zip(String(45101 + i), [200, 140 - i]));
    expect(await said(many, many.map((z) => z.zip))).toMatch(/lower in each of our nine core ZIP codes, among them 45109 \(200 to 132\), 45108 \(200 to 133\) and 45107 \(200 to 134\)\./);
  });
  it('compares only what is printed in both years', async () => {
    expect(await said([zip('45001', ['withheld', 100]), zip('45002', [50, 99]), zip('45003', [60, 98])], ['45001', '45002', '45003'])).toMatch(/higher in each of the two core ZIP codes with a printed count in both years\./);
    expect(await said([zip('45001', ['withheld', 100]), zip('45002', [50, 'withheld'])], ['45001', '45002'])).toMatch(/^Table 2\. /);
  });
  it('never gives a reason', async () => {
    expect((await draft()).all).not.toMatch(/because|as a result|driven by/i);
  });
  it('has no comparison with one report or with the latest year, and starts at the first report there is', async () => {
    for (const [c, startYear] of [[{ report_years: [2025] }, 2022], [{}, 2025]] as [Partial<Center>, number][]) {
      const r = await draft(c, { startYear });
      expect(under(r, 'd. Changes since our last application')).not.toContain('Compared with');
      expect(under(r, 'd. Changes since our last application')).toContain('[Your clinic: the changes in your service area');
      expect(r.all).not.toContain('It compares');
    }
    // The table starts at the first report too; a year without one after that says so.
    const one = await draft({ report_years: [2025] });
    expect(one.tables[1]!.slice(0, 2)).toEqual([['ZIP code', 'Town with most of the land', '2025'], ['45001', 'Milltown', '1,000']]);
    expect(one.all).toContain('Table 2. Our patients by core ZIP code, 2025');
    const gone = await draft({ report_years: [2022, 2024, 2025] });
    expect(gone.tables[1]![1]).toEqual(['45001', 'Milltown', '900', 'No report', '980', '1,000']);
    expect(gone.all).toContain('No report: HRSA’s file has no report from us for the year.');
    expect((await draft({ report_years: [2024, 2025] })).all).toContain('Compared with 2024, our patient count in 2025');
    expect((await draft({}, { startYear: 2023 })).all).toContain('Compared with 2023, our patient count in 2025');
  });
  it('sets a long table of numbers in two blocks, and one with words in one', async () => {
    const many = (first: Count): Partial<Center> => {
      const zips = Array.from({ length: 21 }, (_, i) => zip(String(45101 + i), [i ? 100 : first, 200 - i]));
      return { zips, core: coreOf(zips.map((z) => z.zip)) };
    };
    const two = byZip(await draft(many(100)));
    expect(two).toHaveLength(12);
    expect(two[0]).toEqual(['ZIP code', '2021', '2022', '2023', '2024', '2025', 'ZIP code', '2021', '2022', '2023', '2024', '2025']);
    expect(two[1]).toEqual(['45101', '100', '100', '100', '100', '200', '45112', '100', '100', '100', '100', '189']);
    expect(two[11]!.slice(6)).toEqual(['', '', '', '', '', '']);
    expect(byZip(await draft(many('withheld')))).toHaveLength(22);
  });
});

describe('the sources', () => {
  it('are the ones the draft uses, each with its address and the day it was copied', async () => {
    const sources = async (more: Partial<DraftInput>, c: Partial<Center> = {}): Promise<string[]> => (await draft(c, more)).paragraphs.filter((p) => p.style === 'Bibliography').map((p) => p.text);
    const title = (s: string): string => s.split('. ')[0]!;
    const NOTICE = 'Notice of Funding Opportunity HRSA-27-006, Service Area Competition, fiscal year 2027';
    const all = await sources({ map: { ...MAP, sources: [{ id: 'roads', title: 'Roads', by: 'A bureau', year: '2024', url: 'https://example.org/roads', copied: '2026-12-01' }] } });
    expect(all.map(title)).toEqual([NOTICE, 'Reports', 'Survey tables', 'Relationship files', 'Boundary file', 'Roads', 'Insurance of health center patients, by state and year', 'Similar health centers']);
    for (const s of all) expect(s).toMatch(/https:\/\/\S+\. Copied [A-Z][a-z]+ \d+, 2026\.$/);
    expect((await sources({ site: null }, { core: null, people_core: null })).map(title)).toEqual([NOTICE, 'Reports']);
  });
});

/** What no draft may say, whatever the health center and whatever the list. */
function holdsTheRules(r: Read): void {
  expect(r.all).not.toMatch(/undefined|null|NaN|\[object/);
  expect(r.all).not.toMatch(/[–—]/);
  expect(r.all).not.toMatch(/\b(?:severe|alarming|dire|staggering|crisis|critical|highest|lowest|greatest|worst|significant(?:ly)?|must|need to|all two)\b/i);
  expect(r.all).not.toMatch(/ ,| \.(?!\w)|\.\.|,,|  |\(\)/);
  // Every paragraph for pasting with a figure in it has a footnote; gaps and the words under a table have none.
  for (const p of halves(r).need.filter((x) => x.style === 'Normal' && /\d/.test(x.text)))
    if (!/^Table \d gives/.test(p.text) && !/^Our service area is one ZIP code, \d{5}\.$/.test(p.text)) expect(p.notes.length, p.text).toBeGreaterThan(0);
  for (const p of halves(r).notes) expect(p.notes, p.text).toEqual([]);
}
it('no draft of the made-up health centers breaks the rules', async () => {
  for (const c of [{}, { core: null }, { people_core: null, people: null }, { report_years: [2025] }, { people_places: null }] as Partial<Center>[])
    for (const site of [SITE, null]) for (const zips of [null, ['45001'], ['45004', '45005'], ['45005'], ['1'], center().zips.map((z) => z.zip)]) holdsTheRules(await draft(c, { site, zips }));
});

describe('names and small words', () => {
  it('sets HRSA’s names in ordinary letters', () => {
    const names: Record<string, string> = {
      'THE PROVIDENCE COMMUNITY HLTH CENTERS, INC.': 'The Providence Community Health Centers, Inc.',
      'WHEELER CLINIC, INC. THE': 'The Wheeler Clinic, Inc.',
      'BUTTE-SILVER BOW PRIMARY HEALTHCARE CENTER, INC. DBA SOUTHWEST MONTANA COMMUNITY HEALTH CENTER': 'Butte-Silver Bow Primary Healthcare Center, Inc. doing business as Southwest Montana Community Health Center',
      'THE INSTITUTE FOR FAMILY HEALTH': 'The Institute for Family Health',
      'JWCH INSTITUTE, INC.': 'JWCH Institute, Inc.',
      'HOUSING WORKS HEALTH SERVICES III, INC.': 'Housing Works Health Services III, Inc.',
      'THE N. A. T. I. V. E. PROJECT': 'The N. A. T. I. V. E. Project',
      'Bighorn Valley Health Center': 'Bighorn Valley Health Center',
    };
    for (const [from, to] of Object.entries(names)) expect(plainName(from)).toBe(to);
    expect(plainTown('NORTH QUINCY')).toBe('North Quincy');
    expect(shortName('NEW ENGLAND HOSPITAL DBA DIMOCK CHC')).toEqual({ name: 'Dimock CHC', legal: 'New England Hospital' });
    expect(shortName('Bighorn Valley Health Center')).toEqual({ name: 'Bighorn Valley Health Center' });
    expect(draftFileName('THE PROVIDENCE COMMUNITY HLTH CENTERS, INC.')).toBe('need-draft-providence-community-health-centers.docx');
    expect(draftFileName("LANA'I SALUD Y RÍO, INC.")).toBe('need-draft-lanai-salud-y-rio.docx');
  });
  it('writes days the American way', () => {
    expect(ourDays('On 21 December 2026 the state was. It ends on 30 June 2027, or 1 July.')).toBe('On December 21, 2026, the state was. It ends on June 30, 2027, or July 1.');
  });
  it('keeps parishes and boroughs, and says a share in coarse words', () => {
    expect(counties([{ county: 'Orleans Parish', state: 'LA' }, { county: 'Jefferson Parish', state: 'LA' }])).toBe('Orleans Parish and Jefferson Parish');
    expect([0.75, 0.8, 0.801, 0.901, 1].map((n) => shareWords(holdsOf(n)))).toEqual(['about three of every four', 'about three of every four', 'more than four of every five', 'more than nine of every ten', 'all']);
    expect([[10, 5], [10, 4.9], [10, null], [null, null], [0, 0]].map((e) => steady(e as [number | null, number | null]))).toEqual([false, true, true, false, false]);
  });
});

// The files of real health centers are made outside the repository. Where the folder is named, each is put through the same rules.
declare const process: { env: Record<string, string | undefined> };
const from = process.env['PICTURE_DATA'] ?? '';
describe.skipIf(!from || !existsSync(from))('real health centers', () => {
  const files = from && existsSync(from) ? readdirSync(from).filter((f) => /^[0-9A-Z]{6,}\.json$/i.test(f)) : [];
  it.each(files)('%s', async (file) => {
    const made0 = JSON.parse(readFileSync(`${from}/${file}`, 'utf8')) as Omit<Center, 'core'> & { core: { share_asked: number; zips: string[]; patients_in_core: number; patients_in_printed_rows: number } };
    const sums = [made0.core.patients_in_core, made0.core.patients_in_printed_rows] as const;
    const real: Center = { ...made0, core: { share_asked: made0.core.share_asked, zips: made0.core.zips, holds: holdsOf(sums[0] / sums[1]) } };
    const site = siteFigures(real);
    const codes = real.zips.map((z) => z.zip);
    // The core put together in the browser is the core the file was made with, to the last digit.
    const made = real.people_core as (Record<string, Estimate> & { shares: Record<string, Estimate>; zctas: string[] }) | null;
    const ours = together(real, real.zips.filter((z) => real.core!.zips.includes(z.zip)));
    expect(ours === null).toBe(!made?.zctas.length);
    if (ours && made) {
      for (const id of Object.keys(ours).filter((k) => k !== 'shares' && k !== 'languages' && k !== 'zctas')) expect([id, ours[id as 'total']]).toEqual([id, made[id]]);
      for (const [id, share] of Object.entries(ours.shares)) expect([id, share]).toEqual([id, made['shares']![id]]);
    }
    for (const zips of [null, codes.slice(0, 1), codes.slice(-1), codes, [...codes.slice(0, 3), '99999']])
      for (const startYear of zips ? [START_YEAR] : real.years) {
        const r = await readDocx(buildNeedDraft({ center: real, site, startYear, zips }));
        holdsTheRules(r);
        for (const xml of ['word/document.xml', 'word/footnotes.xml']) wellFormed(r.parts[xml]!);
        const cells = new Set(real.zips.flatMap((z) => z.patients.filter(isCount)));
        for (const n of sums) if (n > 999 && !cells.has(n)) expect(r.all).not.toContain(figures(n));
      }
  });
});
