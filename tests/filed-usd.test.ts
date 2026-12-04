import { describe, expect, it } from 'vitest';
import { filedUsd } from '../src/lib/filed-usd';

describe('filedUsd: a dollar figure as its source filed it', () => {
  it('adds the sign and the commas, and no decimals', () => {
    expect(filedUsd('28553467')).toBe('$28,553,467');
    expect(filedUsd('$46,157,189')).toBe('$46,157,189');
    expect(filedUsd('0')).toBe('$0');
  });
  it('keeps the decimals a figure was filed with', () => {
    expect(filedUsd('181432809.78')).toBe('$181,432,809.78');
    expect(filedUsd('1234.5')).toBe('$1,234.5');
  });
  it('rounds to two decimals, half up, only a figure filed with more', () => {
    expect(filedUsd('9764.98509282327')).toBe('$9,764.99');
    expect(filedUsd('12.344')).toBe('$12.34');
    expect(filedUsd('0.995')).toBe('$1.00');
    expect(filedUsd('-1234.5678')).toBe('-$1,234.57');
  });
  it('returns anything that is not a plain figure as filed', () => {
    expect(filedUsd('$812.9M')).toBe('$812.9M');
    expect(filedUsd('Not reported')).toBe('Not reported');
  });
});
