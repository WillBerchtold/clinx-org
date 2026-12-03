import { describe, expect, it } from 'vitest';
import { facetAttributes } from '../src/lib/kit';

describe('facetAttributes', () => {
  it('writes one data attribute for each facet', () => {
    expect(facetAttributes({ type: 'tool', status: 'live' })).toEqual({ 'data-k-f-type': 'tool', 'data-k-f-status': 'live' });
  });

  it('writes nothing for an item with no facets', () => {
    expect(facetAttributes(undefined)).toEqual({});
  });

  it('refuses a key that would not survive as an attribute name', () => {
    expect(() => facetAttributes({ 'Page type': 'tool' })).toThrow(/lower-case/);
  });
});
