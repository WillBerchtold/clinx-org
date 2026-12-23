// The figures and quotations the Sliding Fee page states, counted or read a second way.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NEWEST } from '../../src/lib/poverty-guidelines';
import { FEDERAL_ENDS } from '../../src/scripts/sliding-fee/clinic';
import { EXAMPLE_CLINIC, EXAMPLE_FAMILY } from '../../src/scripts/sliding-fee/example';

const page = readFileSync('src/pages/tools/sliding-fee/index.astro', 'utf8');
const claims = JSON.parse(readFileSync('reviews/claims-tables/tools-sliding-fee.json', 'utf8')).claims as { text: string }[];
const says = (words: string): boolean => claims.some((c) => c.text.includes(words));
const flat = (text: string): string => text.replace(/\s+/g, ' ');
const notice = flat(readFileSync(`src/data/poverty-guidelines/${NEWEST.year}-notice.txt`, 'utf8'));

describe('the example by hand', () => {
  it('comes to the sums in the claims table, from numbers typed here again', () => {
    expect(EXAMPLE_FAMILY.people).toBe('5');
    expect(EXAMPLE_FAMILY.incomes.map((i) => Number(i.amount.replaceAll(',', '')))).toEqual([1240, 820, 300]);
    const year = 26 * 1240 + 24 * 820 + 12 * 300;
    expect(year).toBe(55_520);
    // Ordinary division here, against the page's whole numbers. The figure follows the newest year held.
    const line = NEWEST.places.states.figures[4]!;
    const dollars = `$${line.toLocaleString('en-US')}`;
    expect(says(`The ${NEWEST.year} guideline for 5 people is ${dollars}`)).toBe(true);
    expect(says(`$55,520 ÷ ${dollars} = ${(Math.floor((year / line) * 10_000) / 10_000).toFixed(4)}…, or ${((year / line) * 100).toFixed(1)}%`)).toBe(true);
    expect(26 * 1240 - 24 * 1240).toBe(2_480);
    expect(says('it moves the year by $2,480')).toBe(true);
  });

  it('has an invented schedule that says so in each class', () => {
    for (const k of [...EXAMPLE_CLINIC.classes, EXAMPLE_CLINIC.above]) expect(k.pays).toMatch(/invented$/);
    expect(EXAMPLE_CLINIC.clinic).toMatch(/invented/i);
  });
});

describe('a year with one more payday', () => {
  it('happens, for pays two weeks apart and for weekly ones', () => {
    /** The most paydays any one year from 2020 to 2040 holds, over every day the pays could have started on. */
    const most = (apart: number): number => {
      let found = 0;
      for (let start = 1; start <= apart; start++) {
        const count = new Map<number, number>();
        for (let d = new Date(Date.UTC(2020, 0, start)); d.getUTCFullYear() <= 2040; d.setUTCDate(d.getUTCDate() + apart)) count.set(d.getUTCFullYear(), (count.get(d.getUTCFullYear()) ?? 0) + 1);
        found = Math.max(found, ...count.values());
      }
      return found;
    };
    expect(most(14)).toBe(27);
    expect(most(7)).toBe(53);
    expect(says('27 paydays two weeks apart, or 53 weekly ones')).toBe(true);
  });
});

describe('what the page says about the notice', () => {
  it('names no health center, as the page says', () => {
    expect(/health center|clinic|330|254b/i.test(notice)).toBe(false);
    expect(says('The notice names none for health centers.')).toBe(true);
  });

  it('asks for an update at least once a year', () => {
    expect(notice).toMatch(/at least annually/);
  });
});

describe('the limits that the note on a schedule compares with', () => {
  it('are the two of the rule quoted on the page: the guidelines, and twice them', () => {
    const quote = claims.find((c) => c.text.startsWith('Provided, '))!.text;
    expect(quote).toContain('a full discount to individuals and families with annual incomes at or below those set forth in the poverty guidelines');
    expect(quote).toContain('no discount to individuals and families with annual incomes greater than twice those set forth in such Guidelines');
    expect(FEDERAL_ENDS).toEqual([1000n, 2n * 1000n]);
  });
});

describe('what the page says about HRSA’s manual', () => {
  it('has a row for each line, with the printed page and the page of the PDF five apart', () => {
    const rows = (JSON.parse(readFileSync('reviews/claims-tables/tools-sliding-fee.json', 'utf8')).claims as { text: string; source: string }[]).filter((c) => c.source.includes('hc-compliance-manual.pdf'));
    const lines = [...page.slice(page.indexOf('const ASKS'), page.indexOf('];', page.indexOf('const ASKS'))).matchAll(/say: '([^']+)'/g)].map((m) => m[1]!);
    expect(lines).toHaveLength(7);
    for (const line of lines) {
      const row = rows.find((c) => c.text === line);
      expect(row, line).toBeDefined();
      const printed = [...line.matchAll(/\(page (\d+)\)/g)].map((m) => Number(m[1]));
      expect(printed.length, line).toBeGreaterThan(0);
      const [pdf, inPrint] = /PDF pages? ([^(]+)\(printed ([^)]+)\)/.exec(row!.source)!.slice(1).map((list) => [...list!.matchAll(/\d+/g)].map(Number)) as [number[], number[]];
      expect(pdf, line).toEqual(inPrint.map((n) => n + 5));
      for (const n of printed) expect(inPrint, line).toContain(n);
    }
    for (const row of rows) expect(row.source).toContain('technical revision of 20 November 2025');
  });

  it('no longer says that it was not read', () => {
    expect(page).not.toMatch(/could not read it|not covered on this page/);
  });
});

describe('the page', () => {
  it('writes no guideline figure by hand', () => {
    for (const place of Object.values(NEWEST.places)) for (const figure of [...place.figures, place.more]) {
      expect(page.includes(String(figure)), String(figure)).toBe(false);
      expect(page.includes(figure.toLocaleString('en-US')), String(figure)).toBe(false);
    }
  });

  it('quotes the rule and the law as the claims table holds them', () => {
    const quote = /words=\{\['(Provided, [^']+)'\]\}/.exec(page)![1]!;
    expect(claims.some((c) => c.text === quote)).toBe(true);
    for (const words of ['adjusted on the basis of the patient’s ability to pay', 'no patient will be denied health care services due to an individual’s inability to pay for such services', 'eligibility for services including criteria for partial payment schedules']) {
      expect(page).toContain(words);
      expect(says(words)).toBe(true);
    }
  });
});
