import { describe, expect, it } from 'vitest';
import { facetAttributes, facetValues, pageParts } from '../src/lib/kit';
import filterScript from '../src/scripts/kit-filter.ts?raw';

describe('facetAttributes', () => {
  it('writes one data attribute for each facet', () => {
    expect(facetAttributes({ type: 'tool', status: 'live' })).toEqual({ 'data-k-f-type': 'tool', 'data-k-f-status': 'live' });
  });

  it('files an item under two choices of one facet, and the filter reads both', () => {
    expect(facetAttributes({ system: facetValues('line', 'group') })).toEqual({ 'data-k-f-system': 'line|group' });
    expect(() => facetValues('a|b', 'c')).toThrow(/bar/);
    expect(filterScript).toContain(".split('|').includes(value)");
  });

  it('writes nothing for an item with no facets', () => {
    expect(facetAttributes(undefined)).toEqual({});
  });

  it('refuses a key that would not survive as an attribute name', () => {
    expect(() => facetAttributes({ 'Page type': 'tool' })).toThrow(/lower-case/);
  });
});

describe('pageParts', () => {
  const main =
    '<section class="k-section" aria-labelledby="a-h" id="a" data-k-part="section"><div class="k-section-head"><p class="k-label">Law</p><h2 id="a-h">What the law says</h2></div><h3>Not a part</h3></section>' +
    '<section class="k-section" aria-labelledby="b-h" id="b" data-k-part="section"><div class="k-section-head"><h2 id="b-h">Who files &amp; when</h2></div></section>' +
    '<section class="pg-step" id="other" data-k-part="section"><h2>Not drawn by KSection</h2></section>';
  const row = '<details class="k-fold" id="c" data-k-part="section"><summary><h2 id="c-h">A row that opens</h2></summary></details>';

  it('reads the headings of the sections that are not rows', () => {
    expect(pageParts(main + row)).toEqual([
      { id: 'a', label: 'What the law says' },
      { id: 'b', label: 'Who files &amp; when' },
    ]);
  });

  it('finds none on a page without sections', () => {
    expect(pageParts('<p>One paragraph.</p>')).toEqual([]);
  });
});
