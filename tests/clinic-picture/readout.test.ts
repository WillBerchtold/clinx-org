/** The sentences beside the map: plain more and fewer, never the map's own steps; and what a "Not listed" leaves out. */
import { describe, expect, it } from 'vitest';
import type { Held } from '../../src/lib/zip-lookup';
import { changeFigure, changeLine, coreChange, othersLine, readoutOf, yearsWithout, type LiveZip } from '../../src/lib/clinic-picture-shared';

const SINCE = 1;
const said = (rows: Held[][]): string => { const c = coreChange(rows, SINCE); return `${changeFigure(c)} ${changeLine(c, 2022)}`; };
describe('the third fact', () => {
  it('counts a small rise as more and a small fall as fewer', () => {
    expect(said([[0, 1000, 0, 0, 1001], [0, 1000, 0, 0, 999], [0, 1000, 0, 0, 2000]])).toBe('2 of 3 had more patients than in 2022; 1 had fewer');
  });
  it('says the same number, and a year without a printed count, apart', () => {
    expect(said([[0, 50, 0, 0, 50], [0, 'h', 0, 0, 900], [0, null, 0, 0, 900], [0, 40, 0, 0, 'b']])).toBe('0 of 4 had more patients than in 2022; 1 had the same number, 3 cannot be compared');
  });
  it('has nothing to compare where no ZIP code has both counts, or without a ZIP code', () => {
    expect(said([[null, null, null, null, 900], [null, 'h', null, null, 40]])).toBe('0 ZIP codes to compare with 2022');
    expect(said([])).toBe('0 ZIP codes to compare with 2022');
    expect(othersLine(0, 0, 2025)).toBe('other health centers reported patients from a chosen ZIP code in 2025');
  });
});

describe('a year with no report', () => {
  it('is said as that, not as a ZIP code left out', () => {
    const rows: Held[][] = [[null, null, 30, 40, 50], [null, null, null, 'h', 20]], none = yearsWithout(rows);
    expect([...none]).toEqual([0, 1]);
    const r = readoutOf({ z: '00001', t: 'Elm', p: rows[1]!, o: [] } as unknown as LiveZip, [], 4, SINCE, none);
    expect(r.bars.map((b) => b.text)).toEqual(['No report', 'No report', 'Not listed', 'Withheld', '20']);
    expect(r.change).toBe('No comparison with 2022: no report for it');
  });
});

describe('the other health centers of a ZIP area', () => {
  const NAMES = ['Alder', 'Birch', 'Cedar', 'Dogwood'];
  const zip = (o: LiveZip['o']): LiveZip => ({ z: '45001', p: [null, null, null, 500, 600], k: null, o, t: 'Milltown' }) as unknown as LiveZip;
  const say = (o: LiveZip['o'], year = 4): string => readoutOf(zip(o), NAMES, year, SINCE).othersSay;
  it('says how many of them are named', () => {
    const now: Held[] = [null, null, null, null, 30];
    expect(say([[0, now], [1, now]])).toBe('2 other health centers reported patients from it in 2025.');
    expect(say([[0, now], [1, now], [2, [null, null, null, null, 'h']]])).toBe('2 of the 3 other health centers that reported patients from it in 2025.');
    expect(say([])).toBe('No other health center is listed for it in 2025.');
  });
  it('names the largest that stopped, never by a withheld count', () => {
    expect(say([[0, [900, 950, 1000, null, null]], [1, [40, null, null, null, null]]])).toBe('No other health center is listed for it in 2025. Alder did until 2023.');
    expect(say([[2, ['h', 'h', null, null, null]]])).toBe('No other health center is listed for it in 2025.');
    expect(say([[0, [900, 950, 1000, null, null]]], 2)).toBe('1 other health center reported patients from it in 2023.');
  });
});
