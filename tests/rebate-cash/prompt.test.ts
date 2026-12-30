/** The short text Rebate Cash gives an AI assistant: finished figures, the totals only, and one request to change. */
import { describe, expect, it } from 'vitest';
import { answer, read } from '../../src/scripts/rebate-cash/engine';
import { boxesFrom } from '../../src/scripts/rebate-cash/link';
import { asEmail, asPromptWithCaution as asPrompt, caution } from '../../src/scripts/rebate-cash/pass-on';
import { PROMPT_ASK, PROMPT_SOURCE, asText, reportOf } from '../../src/scripts/rebate-cash/words';

/** The report for a filled link, as the page would show it. */
function reportFor(link: string) {
  const { skipped, drugs, pay, ...rest } = boxesFrom(link)!;
  expect(skipped).toEqual([]);
  const reading = read({ ...rest, pay: pay ?? '10', drugs: drugs.map((d, i) => ({ id: i + 1, ...d })) });
  expect(reading.plan, link).not.toBeNull();
  return reportOf(reading.plan!, answer(reading.plan!));
}
const TOTAL = '#v1&way=total&total-now=20000&total-full=110000&first=buy&send=20&pay=10';
const HARDEST = '#v1&way=total&total-now=999999999&total-full=9999999999.99&first=dispense&claim=300&pay=300&order=2&terms=5&refused=12.5&late=10.25&late-days=45';
const CASES: readonly (readonly [string, string])[] = [
  ['one total, buying first', TOTAL],
  ['every box filled', `${TOTAL}&terms=15&refused=2&late=10&late-days=30`],
  ['the pharmacy first', '#v1&way=total&total-now=20000&total-full=110000&first=dispense&claim=2&pay=10&order=7&terms=15'],
  ['the longest words and the largest numbers', HARDEST],
  ['no discount', '#v1&way=total&total-now=500&total-full=500&first=buy&send=1&pay=10'],
  ['every claim refused', `${TOTAL}&refused=100`],
  ['nothing to wait for', `${TOTAL}&terms=60`],
];

describe('the text for an AI assistant', () => {
  it.each(CASES)('is short and whole: %s', (_, link) => {
    const report = reportFor(link), text = asPrompt(report, '23 December 2026', 'Made-up numbers');
    expect(text.split(/\s+/).length).toBeLessThanOrEqual(185);
    expect(text).toContain(report.director);
    expect(text).toContain(`Source: ClinX Rebate Cash, ${PROMPT_SOURCE}\n`);
    expect(text).toContain('23 December 2026');
    expect(text.endsWith(`\n${PROMPT_ASK}`)).toBe(true);
    expect(text).not.toMatch(/undefined|null|NaN|\u2014|\u2013|  /);
    // Every amount in it stands in the page's own long copy or in the monthly costs the person typed.
    const long = `${asText(report, 'x', 'y', null)} ${report.costs}`;
    for (const amount of text.match(/\$[\d,]+/g) ?? []) expect(long, amount).toContain(amount);
  });

  it('says the sum as worked out by hand', () => {
    // $110,000 less $20,000 is $90,000 a month, or $3,000 a day; 30 days of it is $90,000 and seven more days $21,000.
    const text = asPrompt(reportFor(TOTAL), '23 December 2026', null);
    expect(text).toContain('These drugs cost us $20,000 a month now and $110,000 a month at full price. We need about $90,000 in cash on hand');
    expect(text).toContain('If every rebate came one week later, we would need $21,000 more.');
    expect(text).not.toMatch(/made-up/i);
  });

  it('carries the caution on ordering and paying once a month, as the email does', () => {
    const report = reportFor(TOTAL), said = 'This spreads our buying evenly. If we order or pay once a month, up to $90,000 more can be out at once. If once a week, up to $21,000 more.';
    expect(caution(report)).toBe(said);
    expect(asEmail(report)).toBe(`${report.director} ${said}`);
    expect(asPrompt(report, '23 December 2026', null)).toContain(asEmail(report));
    // It says what the screen says, amounts and all, and nothing where the screen says nothing.
    for (const [, link] of CASES) {
      const { uneven, ...rest } = reportFor(link);
      const amounts = (text: string) => text.match(/\$[\d,.]*\d/g) ?? [];
      expect(amounts(caution({ ...rest, uneven })), link).toEqual(amounts(uneven ?? ''));
      expect(caution({ ...rest, uneven })).not.toMatch(/\byour?\b/);
    }
    const none = reportFor('#v1&way=total&total-now=500&total-full=500&first=buy&send=1&pay=10');
    expect(asEmail(none)).toBe(none.director);
  });

  it('holds no drug’s name, and no price for one drug', () => {
    const report = reportFor('#v1&way=drugs&drug=100_101_507_Examplin&drug=50_203_1209_Samplex&first=buy&send=20&pay=10');
    const text = asPrompt(report, '23 December 2026', null);
    for (const word of ['Examplin', 'Samplex', '101', '507', '203', '1,209', '1209']) expect(text, word).not.toContain(word);
    // 100 × $101 + 50 × $203 is $20,250; 100 × $507 + 50 × $1,209 is $111,150.
    expect(text).toContain('$20,250 a month now and $111,150 a month at full price');
  });
});
