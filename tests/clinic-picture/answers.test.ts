import { describe, expect, it } from 'vitest';
import { pictureDoc, pictureFacts, pictureKeys, sayWhere } from '../../src/lib/clinic-picture';
import { FIRST_ZIPS, pictureAnswer, pictureAnswers, type PictureAnswer } from '../../src/lib/clinic-picture-answers';
import { withoutPicture } from '../../src/lib/clinic-picture-cut';
import { NOW, PICTURE_YEARS } from '../../src/lib/clinic-picture-shared';
import { recordsIndex } from '../../src/lib/hc-assistant';

// What an assistant is told about a health center's picture, held to its page: /data/health-centers/pictures.json.
const file = pictureAnswers();
const text = JSON.stringify(file);

describe('the pictures, for assistants', () => {
  it('has every health center with a page, and every one without, once', () => {
    expect(file.centers.map((c) => c.key)).toEqual([...pictureKeys()]);
    expect(file.without.map((c) => c.key)).toEqual(withoutPicture().map((c) => c.key));
    const grants = new Map(recordsIndex().health_centers.map((c) => [c.key, c.grant_number]));
    for (const c of [...file.centers, ...file.without]) expect(c.grant_number, c.key).toBe(grants.get(c.key));
    expect(new Set([...file.centers, ...file.without].map((c) => c.key)).size).toBe(grants.size);
    expect(file.year).toBe(2025);
  });

  it('says what the page says, for every health center', () => {
    for (const c of file.centers) {
      const doc = pictureDoc(c.key), facts = new Map(pictureFacts(doc).map((f) => [f.id, f]));
      expect(c.say[0], c.key).toBe(sayWhere(doc));
      expect([String(c.zip_codes), String(c.others)], c.key).toEqual([facts.get('core')!.figure, facts.get('others')!.figure]);
      expect(c.say[1], c.key).toBe(c.others === 0 ? c.say[1] : `${facts.get('others')!.figure} ${facts.get('others')!.text}.`);
      // The change in the page's own words; "1 of 1 had more" is told as a sentence about that one ZIP code.
      const change = facts.get('change')!;
      if (c.zip_codes > 1 && change.figure !== '0') expect(c.say[2], c.key).toBe(`Of those ZIP codes, ${change.figure} ${change.text}.`);
    }
  });

  it('gives only counts HRSA prints, the largest first, each the count in the table', () => {
    for (const c of file.centers) {
      const rows = new Map(pictureDoc(c.key).zips.map((z) => [z.zip, z.patients[NOW]]));
      expect(c.first.length, c.key).toBe(Math.min(FIRST_ZIPS, c.zip_codes));
      for (const [zip, , patients] of c.first) {
        expect(patients, `${c.key} ${zip}`).toBe(rows.get(zip));
        expect(patients, `${c.key} ${zip}`).toBeGreaterThan(15);
      }
      expect(c.first.map((z) => z[2]), c.key).toEqual(c.first.map((z) => z[2]).sort((a, b) => b - a));
    }
  });

  it('gives no total, no exact share and nothing a withheld count could be worked out from', () => {
    expect(text).not.toMatch(/patients_in_|withheld|1 to 15|1-15/i);
    expect(file.centers.flatMap((c) => c.say).join(' ')).not.toMatch(/total|altogether|in all/i);
    expect(Object.keys(file.centers[0]!)).toEqual(['key', 'grant_number', 'name', 'city', 'state', 'zip_codes', 'first', 'others', 'say'] satisfies (keyof PictureAnswer)[]);
    for (const c of file.centers) {
      const said = c.say.join(' ');
      expect(said, c.key).not.toMatch(/%|percent|per cent/);
      // The only numbers in the sentences are ZIP codes, years, and counts of ZIP codes and health centers: no count of patients.
      const largest = Math.max(...(said.replace(/\b\d{5}\b/g, '').replace(/\b20(?:21|22|23|24|25)\b/g, '').match(/\d[\d,]*/g) ?? ['0']).map((n) => Number(n.replace(/,/g, ''))));
      expect(largest, `${c.key}: ${said}`).toBeLessThanOrEqual(Math.max(c.zip_codes, c.others));
      // Never that the number of ZIP codes itself went up or down.
      expect(said, c.key).not.toMatch(/(?:more|fewer) ZIP codes than/i);
      expect(said, c.key).not.toMatch(/undefined|NaN|\s{2}/);
    }
  });

  it('finds health centers by ZIP code as the page\'s own box does', () => {
    const at = file.zip_codes['02909']!.split(' ').map((i) => file.centers[Number(i)]!);
    expect(at.length).toBeGreaterThan(1);
    for (const c of at) expect(pictureDoc(c.key).zips.map((z) => z.zip)).toContain('02909');
  });

  it('reads as it should for one health center', () => {
    const c = pictureAnswer('010580', 'x');
    expect(c.say[0]).toMatch(/^About three of every four patients live in six ZIP codes: /);
    expect(c.say.join(' ')).toContain(String(PICTURE_YEARS[NOW]));
  });
});
