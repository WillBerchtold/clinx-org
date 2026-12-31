// What the accessibility review of the site found and could come back: the rules read off a built page
// (scripts/standard/access-rules.mjs), each held to an example, and the few rules only a source shows.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { accessProblems } from '../scripts/standard/access-rules.mjs';
import { getFamily } from '../src/lib/bill-family';
import { familyTreeSvg } from '../src/lib/bill-family-pictures';
import { FOLD_TAP } from '../src/lib/family-layout';
import { FOOT_LISTS, NAV, currentIn, pagesOf } from '../src/lib/nav';

const source = (path: string): string => readFileSync(`src/${path}`, 'utf8');
const page = (main: string): string[] => accessProblems(`<!doctype html><html><head><title>A</title></head><body>${main}</body></html>`);

describe('the rules read off every built page', () => {
  it('passes a page with one id each, named regions and headings in order', () => {
    expect(
      page(`<nav aria-label="Main"><a href="/" aria-current="page">Home</a></nav><nav aria-label="Main"><a href="/" aria-current="page">Home</a></nav>
        <h1 id="a">Title</h1><section aria-labelledby="b"><h2 id="b">One</h2><h3>Part</h3></section><section aria-labelledby="c"><h2 id="c">Two</h2></section>
        <a href="/x" aria-label="Rhode Island: 3 bills">Rhode Island</a><button aria-label="Close"><svg><title>x</title></svg></button>`),
    ).toEqual([]);
  });
  it('finds an id used twice', () => {
    expect(page('<div id="filers"></div><table id="filers"></table>')).toEqual(['the same id is used twice: filers']);
  });
  it('finds two regions of one name, by label or by heading', () => {
    expect(page('<nav aria-label="Bills"></nav><nav aria-label="Bills"></nav>')).toEqual(['two nav regions share the name "Bills"']);
    expect(page('<section aria-labelledby="a"><h2 id="a">Not settled</h2></section><section aria-labelledby="b"><h2 id="b">Not <i>settled</i></h2></section>')).toEqual(['two section regions share the name "Not settled"']);
    expect(page('<nav aria-label="Bills"></nav><aside aria-label="Bills"></aside>')).toEqual([]);
  });
  it('finds two current pages in one list', () => {
    expect(page('<nav aria-label="Main"><a href="/a/" aria-current="page">A</a><a href="/a/b/" aria-current="page">B</a></nav>')).toEqual(['the list "Main" marks two links as the current page']);
  });
  it('finds a heading level that is skipped, and a heading that is no longer one', () => {
    expect(page('<h1>A</h1><h3>B</h3>')).toEqual(['a heading goes from level 1 to level 3']);
    expect(page('<h1>A</h1><h2 role="rowheader">B</h2>')).toEqual(['a heading carries the role "rowheader", so it is no longer read as a heading']);
  });
  it('finds a control whose name leaves out the words it shows', () => {
    expect(page('<a href="/x" aria-label="On to decision 2: What never goes in?"><span>Chatbots</span></a>')).toHaveLength(1);
    expect(page('<svg><a href="/x" aria-label="Louisiana Act 358"><text>LA Act 358</text></a></svg>')).toHaveLength(1);
    expect(page('<a href="/x" aria-label="Chatbots, on to decision 2"><span>Chatbots</span><span aria-hidden="true">2</span></a>')).toEqual([]);
  });
});

describe('the menu', () => {
  const links = NAV.flatMap((item) => ('items' in item ? [...pagesOf(item)] : [item]));
  it('marks one link on every page it names, and one section on a page under it', () => {
    for (const { href } of links) expect(links.filter((l) => currentIn(href)(l)).map((l) => l.href)).toEqual([href]);
    expect(links.filter((l) => currentIn('/scorecard/reporting-laws/')(l))).toHaveLength(1);
    expect(links.map(currentIn('/scorecard/zz/')).filter(Boolean)).toEqual(['true']);
    expect(links.map(currentIn('/')).filter(Boolean)).toEqual([]);
  });
  it('gives the side panel no name a list at the foot has', () => {
    expect(new Set(FOOT_LISTS).size).toBe(FOOT_LISTS.length);
    expect(source('components/kit/KSideNav.astro')).toContain('FOOT_LISTS');
  });
  it('closes every menu when the keyboard moves on', () => {
    expect(source('scripts/nav-menu.ts')).toMatch(/for \(const menu of menus\) \{\s*menu\.addEventListener\('focusout'/);
  });
});

describe('the family tree', () => {
  const data = getFamily();
  const svgs = (['tidy', 'indent'] as const).map((layout) => familyTreeSvg(data, data.families[0]!, { id: 't', title: 'T', desc: 'D', layout, fold: true }));
  it('names each text by the words it shows first', () => {
    for (const svg of svgs) expect(accessProblems(`<body>${svg}</body>`)).toEqual([]);
  });
  it('gives the button that folds a branch 24 px or more, in the smallest scale the drawing takes', () => {
    // On a wide window the drawing is shown at 0.81 of its size.
    expect(FOLD_TAP * 0.81).toBeGreaterThanOrEqual(24);
    for (const svg of svgs) expect(svg.match(/class="ft-tap"/g)?.length).toBe(svg.match(/class="ft-fold/g)?.length);
  });
  it('opens a card on a press and never because the keyboard reached a link', () => {
    const script = source('scripts/bill-family.ts');
    expect(script).not.toMatch(/addEventListener\('focus'/);
    expect(script).toContain("e.key === 'Escape'");
  });
});

describe('the scripts and the styles', () => {
  it('takes no focus on the headings of a table drawn as lines, however wide the window is', () => {
    const table = source('scripts/kit-table.ts');
    expect(table).toContain("setAttribute('tabindex', '-1')");
    expect(table).not.toMatch(/matchMedia|innerWidth/);
  });
  it('moves the focus on when "Choose another file" hides itself', () => {
    for (const tool of ['scripts/file-check/main.ts', 'scripts/cleaner-copy/main.ts']) {
      expect(source(tool)).toMatch(/forgetFile\(\);\s*byId\('cc-file'\)\.focus\(\);/);
      expect(source(tool)).toContain("byId('cc-other').addEventListener('click', chooseAnother)");
    }
  });
  it('lets the mark on a head stop, and nothing on every page move without end', () => {
    for (const name of ['styles/layout.css', 'styles/kit.css']) expect(source(name), name).not.toMatch(/animation[^;]*\binfinite\b/);
  });
  it('lets the keyboard into the registry tables that scroll', () => {
    const page = source('pages/registry/index.astro');
    for (const box of ['rx-mail', 'rx-pairs']) {
      expect(page).toMatch(new RegExp(`<div class="${box}" role="region" aria-labelledby="${box}-cap" tabindex="0">`));
      expect(page).toMatch(new RegExp(`<caption[^>]* id="${box}-cap">`));
    }
  });
  it('keeps what is chosen in sight in high contrast', () => {
    const css = source('styles/layout.css');
    const block = css.slice(css.indexOf('@media (forced-colors: active)'));
    for (const mark of ['[aria-current]', "[aria-pressed='true']", 'Highlight', '.k-map-key', '.rx-key']) expect(block).toContain(mark);
  });
  it('lets the bars and the pinned figures rest in a very short window', () => {
    const rests = (part: string) => new RegExp(`@media \\(max-height: 30rem\\) \\{\\s*${part} \\{\\s*position: static;`);
    expect(source('styles/kit-tool.css')).toMatch(rests('\\.k-tool-foot'));
    expect(source('styles/kit.css')).toMatch(rests('\\.k-story\\.is-on \\.k-story-pin'));
    expect(source('styles/registry.css')).toMatch(rests('\\.rx-story-pin'));
  });
});
