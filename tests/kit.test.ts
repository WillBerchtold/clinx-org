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
  const aside =
    '<aside class="k-side"><nav class="k-side-group" aria-label="States"><ul><li><a href="/x/#a">Maine</a></li></ul></nav>' +
    '<nav class="k-side-group" aria-label="On this page" data-k-parts><ul><li><a href="#a">The law</a></li><li><a href="#b" aria-current="page">Filing</a></li></ul></nav></aside>';

  it('takes the list the side panel carries', () => {
    expect(pageParts(aside, main)).toEqual([
      { id: 'a', label: 'The law' },
      { id: 'b', label: 'Filing' },
    ]);
  });

  it('reads the headings of the sections when the panel lists no parts', () => {
    const parts = [
      { id: 'a', label: 'What the law says' },
      { id: 'b', label: 'Who files &amp; when' },
    ];
    expect(pageParts('', main)).toEqual(parts);
    expect(pageParts(aside.replace(' data-k-parts', ''), main)).toEqual(parts);
  });

  it('finds none on a page with neither', () => {
    expect(pageParts('', '<p>One paragraph.</p>')).toEqual([]);
  });
});
