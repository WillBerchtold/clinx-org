import { describe, expect, it } from 'vitest';
import { plain, searchWords } from '../src/scripts/filter-words';

const finds = (typed: string, text: string): boolean => searchWords(typed).every((w) => plain(text).includes(w));

describe('the search of a list', () => {
  it('finds a strength with or without its space', () => {
    expect(finds('100mg', 'KEYTRUDA 100 MG/4 ML VIAL')).toBe(true);
    expect(finds('100 mg', 'KEYTRUDA 100MG VIAL')).toBe(true);
    expect(finds('keytruda 100mg', 'KEYTRUDA 100 MG/4 ML VIAL')).toBe(true);
    expect(finds('2.4mg', 'WEGOVY 2.4 MG PEN')).toBe(true);
    expect(finds('100mg', 'KEYTRUDA 50 MG VIAL')).toBe(false);
  });

  it('finds a code or an ID with or without its dashes', () => {
    expect(finds('0006302602', '0006-3026-02')).toBe(true);
    expect(finds('0006-3026-02', '00063026-02')).toBe(true);
    expect(finds('cah361302', 'CAH361302-00')).toBe(true);
    expect(finds('rx only', 'Rx–only')).toBe(true);
  });

  it('asks for every word typed, in any order, and for nothing when only a dash or a space is typed', () => {
    expect(finds('hospital dayton', 'Dayton Children\'s Hospital')).toBe(true);
    expect(finds('hospital toledo', 'Dayton Children\'s Hospital')).toBe(false);
    expect(searchWords(' - ')).toEqual([]);
  });
});
