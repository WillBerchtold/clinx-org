/**
 * The short text a Clinic Picture gives an AI assistant, made for every health center in one pass: short, whole,
 * and with no number in it that the page does not print as one of its three facts.
 */
import { describe, expect, it } from 'vitest';
import { coreShare, pictureFacts, plainName } from '../../src/lib/clinic-picture';
import { cutDoc, pictureKeys } from '../../src/lib/clinic-picture-cut';
import { MOST_NAMED, NOW, PICTURE_ASK, PICTURE_YEARS, coreChange, picturePath, pictureText, type ShownFacts } from '../../src/lib/clinic-picture-shared';

const year = PICTURE_YEARS[NOW]!;
const numbers = (text: string): string[] => text.match(/\d[\d,]*/g) ?? [];

describe('the text for every health center', () => {
  it('is under 170 words, names its year, its source and its page, and adds no figure to the three facts', () => {
    const wrong: string[] = [];
    let most = 0;
    for (const key of pictureKeys()) {
      const doc = cutDoc(key), [core, others, change] = pictureFacts(doc), name = plainName(doc.name), address = `https://clinx.org${picturePath(key)}`;
      const f: ShownFacts = { core: core!.figure, coreSay: core!.text, others: others!.figure, othersSay: others!.text, change: change!.figure, changeSay: change!.text };
      const text = pictureText(name, year, address, false, [...doc.core].sort(), f);
      most = Math.max(most, text.split(/\s+/).length);
      const body = text.slice(text.indexOf('\n- '), text.indexOf('\nSource: '));
      // What may stand in the three lines: how many ZIP codes, how many other centers, the ZIP codes, the years,
      // and how many of the ZIP codes had more, fewer, as many, or cannot be compared.
      const c = coreChange(doc.zips.filter((z) => doc.core.includes(z.zip)).map((z) => z.patients), doc.years.findIndex((y) => body.includes(`than in ${y}`)));
      const may = new Set([doc.core.length, Number(f.others.replace(/\D/g, '') || 0), ...PICTURE_YEARS, ...Object.values(c).filter((v): v is number => typeof v === 'number')].map(String));
      for (const n of numbers(body)) if (!may.has(n.replaceAll(',', '')) && !(doc.core.length <= MOST_NAMED && doc.core.includes(n.replace(/,$/, '')))) wrong.push(`${key}: ${n} in ${body.trim()}`);
      // The share is said in words, as on the page, and never as a percent.
      if (/%|percent/.test(text)) wrong.push(`${key}: a percent`);
      if (doc.core.length > 0 && !body.includes(coreShare(doc))) wrong.push(`${key}: not the page’s words for the share`);
      if (/ZIP codes (?:rose|fell|grew|shrank)|(?:more|fewer) ZIP codes/.test(text)) wrong.push(`${key}: speaks of more or fewer ZIP codes`);
      if (/undefined|null|NaN|\.\.|  |—|–/.test(text.replace(name, 'X'))) wrong.push(`${key}: ${text}`);
      if (!text.startsWith(`Where patients of ${name} live, ${year}\n`) || !text.includes(`on ClinX: ${address}\n`) || !text.endsWith(`\n${PICTURE_ASK}`)) wrong.push(`${key}: a part is missing`);
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    expect(most).toBeLessThanOrEqual(170);
  }, 240_000);
});

describe('the text for a service area of the reader’s own', () => {
  const f = (core: string): ShownFacts => ({ core, coreSay: 'ZIP codes in your service area', others: '4', othersSay: `other health centers reported patients from at least one of them in ${year}`, change: '2 of 3', changeSay: 'had more patients than in 2022; 1 had fewer' });

  it('counts and names it, and gives no share', () => {
    const text = pictureText('A Health Center', year, 'https://clinx.org/x/', true, ['02860', '02861', '02863'], f('3'));
    expect(text).toContain('- Our service area: 3 ZIP codes (02860, 02861, 02863).\n');
    expect(text).not.toContain('share');
    expect(text).toContain('- 2 of 3 ZIP codes had more patients than in 2022; 1 had fewer.');
  });

  it('names no ZIP code once there are more than ten', () => {
    const zips = Array.from({ length: 11 }, (_, i) => String(10001 + i));
    expect(pictureText('A Health Center', year, 'https://clinx.org/x/', true, zips, f('11'))).not.toContain('10001');
  });
});
