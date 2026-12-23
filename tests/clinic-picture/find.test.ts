/** The box that finds a health center: by name, by town, by ZIP code, and what it says when nothing is found. */
import { describe, expect, it } from 'vitest';
import { findNames, findZips } from '../../src/lib/clinic-picture';
import { cutDoc } from '../../src/lib/clinic-picture-cut';
import { NOW, PICTURE_YEARS } from '../../src/lib/clinic-picture-shared';
import { findByName, findByZip } from '../../src/scripts/clinic-picture/find';

const names = findNames(), zips = findZips(), year = PICTURE_YEARS[NOW]!;
describe('finding a health center', () => {
  it('finds by name, by town and by both, whatever the case, accents and commas', () => {
    expect(findByName(names, 'providence community').rows[0]![0]).toBe('010580');
    expect(findByName(names, 'hardin, mt').rows.map((r) => r[0])).toContain('08E00468');
    expect(findByName(names, 'LANAI').rows[0]![0]).toBe('0931570');
    expect(findByName(names, 'lowell').rows[0]![1]).toMatch(/^Lowell/);
  });
  it('finds everyone who reported patients from a ZIP code, the most printed patients first, withheld counts last', () => {
    const found = findByZip(names, zips, '10025', year);
    expect(found.rows.length).toBeGreaterThan(3);
    expect(found.say).toBe(`${found.rows.length} health centers reported patients from it in ${year}`);
    const counts = found.rows.map(([key]) => cutDoc(key).zips.find((z) => z.zip === '10025')!.patients[NOW]!);
    const printed = counts.filter((c): c is number => typeof c === 'number');
    expect(printed).toEqual([...printed].sort((a, b) => b - a));
    expect(counts.slice(0, printed.length)).toEqual(printed);
  });
  it('says when nothing is found, and waits for all five digits', () => {
    expect(findByName(names, 'zzz')).toEqual({ rows: [], say: 'No health center with a picture matches “zzz”.' });
    expect(findByZip(names, zips, '00000', year)).toEqual({ rows: [], say: `No health center with a picture reported patients from 00000 in ${year}.` });
    expect(findByZip(names, zips, '100', year).rows).toEqual([]);
  });
});
