import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GUIDELINES_DIR, guidelineProblems, yearProblems } from '../../scripts/poverty-guidelines.mjs';

interface YearFile {
  year: number;
  citation: string;
  effective: string;
  published: string;
  places: Record<string, { figures: number[]; more: number }>;
  quotes: Record<string, string>;
}
const read = (name: string): string => readFileSync(`${GUIDELINES_DIR}/${name}`, 'utf8');
const years = readdirSync(GUIDELINES_DIR).filter((name) => /^\d{4}\.json$/.test(name));

describe('the poverty guidelines', () => {
  it('are held to their saved notices', () => {
    expect(guidelineProblems()).toEqual([]);
  });

  it.each(years)('%s agrees with its notice, counted a second way', (name) => {
    const file = JSON.parse(read(name)) as YearFile;
    // Not by the checker's own reading: every dollar figure of the notice in the order it is printed.
    // The three tables are the only place where a figure follows a row of dots, or the words "add".
    const notice = read(`${file.year}-notice.txt`);
    const printed = [...notice.matchAll(/\.{5,}\s*\$?([\d,]+)|add\s+\$([\d,]+)\s+for\s+each/g)].map((m) => Number((m[1] ?? m[2])!.replaceAll(',', '')));
    expect(printed).toEqual(['states', 'alaska', 'hawaii'].flatMap((place) => [...file.places[place]!.figures, file.places[place]!.more]));
    expect(printed).toHaveLength(27);
  });

  it('fail on one wrong figure, date or word', () => {
    const file = JSON.parse(read('2026.json')) as YearFile;
    const notice = read('2026-notice.txt');
    const wrong = (change: (year: YearFile) => void): string[] => {
      const year = structuredClone(file);
      change(year);
      return yearProblems(year, notice);
    };
    expect(wrong(() => undefined)).toEqual([]);
    for (const place of ['states', 'alaska', 'hawaii']) {
      for (let i = 0; i < 8; i++) expect(wrong((y) => (y.places[place]!.figures[i]! += 10)).join(), `${place} ${i + 1}`).toContain(`${place}, ${i + 1} in the family`);
      expect(wrong((y) => (y.places[place]!.more -= 1)).join()).toContain(`${place}, each person more`);
      expect(wrong((y) => y.places[place]!.figures.pop()).length).toBeGreaterThan(0);
    }
    // Two tables put in each other's place.
    expect(wrong((y) => ([y.places.alaska, y.places.hawaii] = [y.places.hawaii!, y.places.alaska!])).length).toBeGreaterThan(8);
    // Last year's table under this year's name, or this year's under the next.
    expect(wrong((y) => (y.year = 2027)).length).toBeGreaterThan(0);
    expect(wrong((y) => (y.effective = '2026-01-14')).join()).toContain('effective date');
    expect(wrong((y) => (y.published = '2026-01-16')).join()).toContain('day of publication');
    expect(wrong((y) => (y.citation = '91 FR 1897')).join()).toContain('page of the citation');
    expect(wrong((y) => (y.quotes.territories = y.quotes.territories!.replace('not defined', 'defined'))).join()).toContain('territories');
    expect(yearProblems(file, 'another document').length).toBeGreaterThan(5);
  });
});
