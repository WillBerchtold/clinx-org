import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENGINES, makeEngine } from '../scripts/make-mcp-engines.mjs';
import { CLOCKS } from '../src/lib/pilot';
import { tablesForScript } from '../src/lib/poverty-guidelines';
import { answer as workOut, dollars, read as readBoxes, type Boxes } from '../src/scripts/rebate-cash/engine';
import { boxesFrom, cleanName } from '../src/scripts/rebate-cash/link';
import { reportOf } from '../src/scripts/rebate-cash/words';
import { OFTEN_CHOICE, percentText, usd as money } from '../src/scripts/sliding-fee/words';
import { PLACES, guideline, readFamily, within, type Often } from '../src/scripts/sliding-fee/engine';
import { PAY_DAYS, PAY_DAYS_FROM, povertyLevel, rebateCash } from '../worker/mcp/clinic-tools.js';

// The server at clinx.org/mcp and two pages work the same sums out. One arithmetic is behind both: the server's files
// are made from the pages' own, and a few thousand made-up cases go through both here.
interface Told { answer: string; figures: Record<string, number | string | boolean>; page: string; note?: string }
const pages = { poverty: async () => ({ value: tablesForScript() }) };
const rebate = (args: Record<string, unknown>): Told => rebateCash.run({}, args) as Told;
const poverty = async (args: Record<string, unknown>): Promise<Told> => (await povertyLevel.run({ pages, today: '2026-12-23' }, args)) as Told;

/** The same made-up numbers on every run (mulberry32), so a case that fails can be run again. */
function dice(seed: number) {
  let a = seed;
  const next = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const whole = (low: number, high: number): number => low + Math.floor(next() * (high - low + 1));
  return { whole, maybe: (chance: number): boolean => next() < chance, cents: (most: number): string => { const c = whole(0, most * 100); return c % 100 === 0 ? String(c / 100) : (c / 100).toFixed(2); }, of: <T>(list: readonly T[]): T => list[whole(0, list.length - 1)]! };
}

describe('the server\'s copy of the pages\' arithmetic', () => {
  it('is what the script makes from the pages\' files today', () => {
    expect(Object.keys(ENGINES)).toHaveLength(6);
    for (const name of Object.keys(ENGINES)) expect(readFileSync(`worker/mcp/${name}`, 'utf8') === makeEngine(name), `worker/mcp/${name}: run scripts/make-mcp-engines.mjs, commit there, then scripts/sync-mcp.mjs`).toBe(true);
  });

  it('starts from the page\'s own number of days, and says where it comes from in the page\'s words', () => {
    expect(PAY_DAYS).toBe(CLOCKS.pay);
    expect(readFileSync('src/pages/tools/rebate-cash/index.astro', 'utf8')).toContain(`{CLOCKS.pay} is filled in: ${PAY_DAYS_FROM}`);
  });
});

describe('rebate_cash against the page', () => {
  it('gives the page\'s figures, sentences and boxes for 3,000 made-up clinics', () => {
    const { whole, maybe, cents, of } = dice(340);
    let days = 0, lost = 0, lumps = 0;
    for (let n = 0; n < 3000; n++) {
      const args: Record<string, unknown> = {};
      const boxes = { way: 'drugs', totalNow: '', totalFull: '', drugs: [], first: 'buy', send: '', claim: '', order: '', pay: String(CLOCKS.pay), terms: '', refused: '', late: '', lateDays: '' } as { -readonly [K in keyof Boxes]: Boxes[K] };
      if (maybe(0.7)) {
        boxes.drugs = Array.from({ length: whole(1, 10) }, (_, i) => { const now = whole(0, 90_000); return { id: i + 1, name: maybe(0.8) ? `Drug ${whole(1, 99)}` : '', packages: String(whole(1, 400)), now: (now / 100).toFixed(2), full: ((now + whole(0, 400_000)) / 100).toFixed(2) }; });
        args['drugs'] = boxes.drugs.map((d) => [d.name, d.packages, d.now, d.full].join(' | ')).join('; ');
      } else {
        const now = whole(0, 5_000_000);
        boxes.way = 'total';
        boxes.totalNow = String(now);
        boxes.totalFull = String(now + whole(0, 9_000_000));
        args['cost_now'] = maybe(0.5) ? now : boxes.totalNow;
        args['cost_full_price'] = maybe(0.5) ? Number(boxes.totalFull) : `$${Number(boxes.totalFull).toLocaleString('en-US')}`;
      }
      const toClaim = String(whole(0, 120));
      args['days_to_send_claim'] = maybe(0.5) ? Number(toClaim) : toClaim;
      if (maybe(0.3)) {
        boxes.first = 'dispense';
        boxes.claim = toClaim;
        boxes.order = String(whole(0, 60));
        args['pharmacy_dispenses_first'] = of([true, 'true', 'yes']);
        args['days_to_restock'] = Number(boxes.order);
      } else boxes.send = toClaim;
      if (maybe(0.7)) args['days_to_be_paid'] = Number((boxes.pay = String(whole(0, 200))));
      if (maybe(0.6)) args['days_to_pay_wholesaler'] = Number((boxes.terms = String(whole(0, 90))));
      if (maybe(0.5)) args['percent_refused'] = Number((boxes.refused = cents(40)));
      if (maybe(0.5)) {
        args['percent_late'] = Number((boxes.late = cents(50)));
        args['days_late'] = Number((boxes.lateDays = String(whole(1, 90))));
      }
      const { plan } = readBoxes(boxes);
      const what = JSON.stringify(args);
      expect(plan, what).not.toBeNull();
      const a = workOut(plan!), report = reportOf(plan!, a), told = rebate(args);
      if (told.answer.includes('Days to be paid were not given')) days++;
      if (a.refusedMonth > 0n) lost++;
      expect(told.answer.startsWith(`${report.label}: ${report.figure}. ${report.under}`), what).toBe(true);
      // The page's caution on buying in lumps goes with the figure, whenever the page prints it.
      if (report.uneven !== null) { lumps++; expect(told.answer, what).toContain(report.uneven); }
      expect(told.answer.includes('were not given'), what).toBe(args['days_to_be_paid'] === undefined);
      expect(told.answer.includes('does not come back'), what).toBe(a.refusedMonth > 0n);
      expect(told.figures, what).toEqual({
        cash_on_hand: Number(dollars(a.peak)), reached_on_day: a.levelDay, one_more_week: Number(dollars(a.week)), month_now: Number(dollars(a.now)), month_full_price: Number(dollars(a.full)),
        ...(a.refusedMonth > 0n ? { refused_a_month: Number(dollars(a.refusedMonth)) } : {}), days_to_send_claim: plan!.send, days_to_be_paid: plan!.pay,
      });
      // The link opens the page with the same boxes, so the page's own answer is the same one.
      const opened = boxesFrom(told.page.slice(told.page.indexOf('#')));
      expect(opened, what).not.toBeNull();
      const again = readBoxes({ ...opened!, pay: opened!.pay || String(CLOCKS.pay), drugs: opened!.drugs.map((d, i) => ({ ...d, id: i + 1 })) } as Boxes).plan;
      expect(again, `${what} ${told.page}`).toEqual({ ...plan!, drugs: plan!.drugs.map((d) => ({ ...d, name: cleanName(d.name) })) });
    }
    expect(days).toBeGreaterThan(500);
    expect(lost).toBeGreaterThan(500);
    expect(lumps).toBeGreaterThan(2000);
  });

  it('says which box to mend', () => {
    expect(() => rebate({ drugs: 'Drug A | 100 | 500 | 100', days_to_send_claim: 5 })).toThrow(/^Check drugs \(drug 1, full price\): the full price is below/);
    expect(() => rebate({ cost_now: 100, cost_full_price: 200 })).toThrow(/days_to_send_claim/);
    expect(() => rebate({ cost_now: 100, cost_full_price: 200, days_to_send_claim: 900 })).toThrow(/^Check days_to_send_claim/);
  });
});

describe('poverty_level against the page', () => {
  it('gives the page\'s yearly income, guideline and percent for 3,000 made-up families', async () => {
    const { whole, maybe, cents, of } = dice(138);
    const table = tablesForScript()[0]!;
    const said: Record<Often, string> = { week: 'weekly', 'two-weeks': 'every two weeks', 'twice-month': 'twice a month', month: 'monthly', year: 'yearly' };
    // The page's own names of the five, in small letters, are the words the server asks for.
    expect(Object.values(said)).toEqual(Object.values(OFTEN_CHOICE).map((name) => name.toLowerCase()));
    const seen = new Set<number>();
    for (let n = 0; n < 3000; n++) {
      const people = whole(1, 14), place = of(PLACES);
      const line = guideline(table, place, people);
      const incomes = Array.from({ length: maybe(0.6) ? 1 : whole(2, 10) }, (_, id) => ({ id: id + 1, label: '', amount: cents(4000), often: of(Object.keys(said) as Often[]) }));
      // One in six sits on a limit or a cent beside it.
      if (n % 6 === 0) incomes.splice(0, incomes.length, { id: 1, label: '', amount: (Number((line * of([1000n, 1380n, 2000n])) / 1000n) / 100 + of([-0.01, 0, 0.01])).toFixed(2), often: 'year' });
      const { family } = readFamily({ people: String(people), place, incomes });
      const args = incomes.length === 1 ? { people, place, income: Number(incomes[0]!.amount), paid: said[incomes[0]!.often] } : { people: String(people), place, incomes: incomes.map((i) => `${i.amount} ${said[i.often]}`).join('; ') };
      const what = JSON.stringify(args);
      const told = await poverty(args);
      const limits = [1000n, 1380n, 2000n], under = limits.map((limit) => within(family!.total, line, limit));
      seen.add(under.filter(Boolean).length);
      const percent = percentText(family!.total, line, limits);
      expect(told.figures, what).toEqual({
        yearly_income: Number(family!.total) / 100, percent_of_guideline: percent.charAt(0).toLowerCase() + percent.slice(1), guideline: Number(line) / 100, guideline_year: table.year,
        at_or_under_100: under[0], at_or_under_138: under[1], at_or_under_200: under[2],
      });
      expect(told.answer.startsWith(`${money(family!.total)} a year for a family of ${people}.`), what).toBe(true);
      expect(told.answer, what).toContain(`The ${table.year} federal poverty guideline for `);
      const [, over = ''] = /It is (?:over ([\d, and]+) percent)?/.exec(told.answer)!;
      expect(over.match(/\d+/g) ?? [], what).toEqual(['100', '138', '200'].filter((_, i) => !under[i]));
      // It never says what a clinic charges.
      expect(told.answer + JSON.stringify(told.figures), what).not.toMatch(/discount|fee|charge|class/i);
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
  });
});
