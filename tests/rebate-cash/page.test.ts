// The figures the Rebate Cash page states about the federal pilot, and its worked example, counted a second way.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLOCKS, PILOT_STATUS, SELECTED_DRUGS } from '../../src/lib/pilot';

const page = readFileSync('src/pages/tools/rebate-cash/index.astro', 'utf8');
const claims = JSON.parse(readFileSync('reviews/claims-tables/tools-rebate-cash.json', 'utf8')).claims as { text: string }[];
const says = (words: string): boolean => claims.some((c) => c.text.includes(words));

describe('where the pilot stands', () => {
  // Written out again by hand from the two associations' pages, not read from the site's table.
  const makers = 'AbbVie, Amgen, Astellas, AstraZeneca, Boehringer Ingelheim, Bristol Myers Squibb, GSK, Merck, Pfizer, Teva'.split(', ');
  const without = ['Entresto', 'Novo', 'Stelara', 'Xarelto', 'Calquence', 'Ozempic', 'Xifaxan'];

  it('names ten makers and 18 of the 25 drugs, and the seven others have no plan', () => {
    expect(PILOT_STATUS.plans.map((p) => p.maker)).toEqual(makers);
    const listed = SELECTED_DRUGS.flatMap((g) => g.drugs.map((d) => d.name as string));
    const planned = PILOT_STATUS.plans.flatMap((p) => p.drugs as readonly string[]);
    expect(listed).toHaveLength(25);
    expect(new Set(planned).size).toBe(18);
    expect(planned.filter((name) => !listed.includes(name))).toEqual([]);
    const rest = listed.filter((name) => !planned.includes(name));
    expect(rest).toHaveLength(7);
    for (const name of without) expect(rest.some((r) => r.includes(name)), name).toBe(true);
    expect(says('Ten drug makers')).toBe(true);
    expect(says('18 of the 25')).toBe(true);
  });

  it('keeps its days in order, none after the day it was checked', () => {
    const { approved, checked, court } = PILOT_STATUS;
    const inOrder = [approved, court.refused, court.asked, court.answered, court.replied, checked];
    expect([...inOrder].sort()).toEqual(inOrder);
  });
});

describe('the page beside the notice', () => {
  it('fills in the maker’s days as the rebate pilot page quotes them from the notice', () => {
    const pilot = JSON.parse(readFileSync('reviews/claims-tables/rebate-pilot.json', 'utf8')).claims as { text: string }[];
    expect(pilot.some((c) => c.text.includes(`${CLOCKS.pay} calendar days`))).toBe(true);
    expect(pilot.some((c) => c.text.includes(`${CLOCKS.claim} calendar days`))).toBe(true);
  });

  it('works out its example as the steps say', () => {
    const [, now, full, terms, back] = /const hand = \{ now: ([\d_]+), full: ([\d_]+), terms: (\d+), back: (\d+) \}/.exec(page)!.map((n) => Number(n.replaceAll('_', '')));
    const out = ((full! - now!) * (back! - terms!)) / 30;
    expect(out).toBe(45_000);
    expect(says(`× ${back! - terms!} ÷ 30 is $${out.toLocaleString('en-US')}.`)).toBe(true);
  });

  it('holds no price that is not labeled made up', () => {
    // The one place with amounts is the example, whose block says so. The others say when the answer is $0.
    expect(page).toContain('With round, made-up numbers:');
    expect(page.match(/\$\d/g)).toEqual(['$0', '$0']);
  });
});
