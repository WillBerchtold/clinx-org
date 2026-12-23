import { describe, expect, it } from 'vitest';
import layout from '../src/layouts/Base.astro?raw';
import { FOOT_LISTS, NAV, OTHER_PRODUCTS, foot, type NavGroup } from '../src/lib/nav';
import type { NavLink } from '../src/lib/site';

/**
 * The foot of every page (src/lib/nav.ts, foot; drawn by src/layouts/Base.astro). It names the sections and
 * never their pages, so it is the same size on every page and stays that size as pages are added.
 */
const pages = new Set(
  Object.keys(import.meta.glob('../src/pages/**/*.astro')).map((path) =>
    path
      .replace('../src/pages', '')
      .replace(/index\.astro$/, '')
      .replace(/\.astro$/, '/'),
  ),
);
const footer = layout.slice(layout.indexOf('<footer'), layout.indexOf('</footer>'));
const all = (f = foot()): readonly NavLink[] => [...f.sections, ...f.work, ...f.maker, ...f.terms];

describe('The footer', () => {
  it('does not grow when a page is added to the menu', () => {
    const extra: NavLink = { href: '/a-new-page/', label: 'A new page', note: 'A page that was added' };
    const grown = NAV.map((item): NavLink | NavGroup => {
      if (!('items' in item)) return item;
      const parts = item.parts?.map((part) => ({ ...part, items: [...part.items, extra] }));
      return { ...item, items: [...item.items, extra, extra, extra], ...(parts ? { parts } : {}) };
    });
    expect(foot(grown)).toEqual(foot());
  });

  it('holds 15 links, and three more that the layout writes: home, the other product and the way back to the top', () => {
    const f = foot();
    expect([f.sections.length, f.work.length, f.maker.length, f.terms.length]).toEqual([3, 4, 5, 2]);
    expect(OTHER_PRODUCTS).toHaveLength(1);
    expect(footer.match(/<a /g)).toHaveLength(4 + 3);
    for (const list of ['sections', 'work', 'maker', 'terms']) expect(footer.match(new RegExp(`footer\\.${list}\\.map\\(`, 'g')), list).toHaveLength(1);
    // No page of a section is drawn: the layout reads the menu for its top only.
    expect(footer).not.toMatch(/\bNAV\b|\.items\b|\.parts\b/);
  });

  it('names every section of the menu once, with a line that stays on two lines', () => {
    const groups = NAV.filter((item): item is NavGroup => 'items' in item);
    const { sections } = foot();
    expect(sections.map((s) => s.label)).toEqual(groups.map((g) => g.label));
    for (const [i, s] of sections.entries()) {
      expect(s.note.length, s.label).toBeLessThanOrEqual(64);
      expect(s.note, s.label).not.toMatch(/[.—–]|\d/);
      // A section with a front page leads to it.
      if (groups[i]!.home !== undefined) expect(s.href).toBe(groups[i]!.home);
    }
    // 340B has no front page: it leads to the Scorecard, the first page of its list.
    expect(sections.find((s) => s.label === '340B')!.href).toBe(groups.find((g) => g.label === '340B')!.items[0]!.href);
  });

  it('takes the names and addresses of the plain links from the menu, and leaves none out', () => {
    const plain = NAV.filter((item): item is NavLink => 'href' in item);
    const f = foot();
    expect([...f.work, ...f.maker].filter((link) => plain.some((p) => p.href === link.href))).toEqual(plain);
    expect(f.maker.map((l) => l.label)).toEqual(['About', 'Contact', 'For reporters', 'Corrections', 'Support ClinX']);
  });

  it('leads only to pages that exist, each once', () => {
    const hrefs = [...all(), ...OTHER_PRODUCTS].map((l) => l.href);
    for (const href of hrefs) expect(pages.has(href), `${href} is not a page`).toBe(true);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it('keeps the words every page ends with', () => {
    expect(footer).toContain('Open healthcare data and tools, built by Will Berchtold in New England.');
    expect(footer).toContain('Dataset version {data.version}');
    expect(footer.replace(/<[^>]+>/g, '')).toContain('Code: MIT. Data: CC BY 4.0. No cookies, no trackers, no sign-in.');
    expect(footer).toMatch(/<a class="foot-top" href="#top">\s*<svg[^>]*aria-hidden="true"[\s\S]*?<\/svg>\s*Back to top\s*<\/a>/);
  });

  it('names its lists as the layout does', () => {
    expect([...footer.matchAll(/<nav[^>]* aria-label="([^"]+)"/g)].map((m) => m[1])).toEqual([...FOOT_LISTS]);
  });
});
