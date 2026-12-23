// What the page and the printed sheet say about an answer.
import { describe, expect, it } from 'vitest';
import { GUIDELINE_YEARS } from '../../src/lib/poverty-guidelines';
import type { Clinic } from '../../src/scripts/sliding-fee/clinic';
import { chooseYear, readFamily, type Family, type Often, type Place, type YearTable } from '../../src/scripts/sliding-fee/engine';
import { behindSay, emptySay, guidelineLine, payNote, percentText, reportOf, usd, yearDoubt, yearSay, type Around } from '../../src/scripts/sliding-fee/words';

/** Every sum below is for the 2026 guidelines, also when a later year is held. */
const Y2026 = GUIDELINE_YEARS.find((y) => y.year === 2026)!;

const clinic = (limits: readonly number[]): Clinic => ({
  clinic: '',
  place: 'states',
  classes: limits.map((n, i) => ({ name: `Class ${i + 1}`, upTo: BigInt(n) * 10n, pays: '' })),
  above: { name: 'Full fee', pays: '' },
  family: '',
  income: '',
  sheet: '',
  guidelines: {},
  saved: '2026-12-23',
});
const familyIn = (place: Place, people: number, ...incomes: [string, Often][]): Family => readFamily({ people: String(people), place, incomes: incomes.map(([amount, often], id) => ({ id, amount, often, label: '' })) }).family!;
const family = (people: number, ...incomes: [string, Often][]): Family => familyIn('states', people, ...incomes);
const USUAL = [100, 125, 150, 200];
const boxes = (f: Family, own: Clinic | null, around?: Around): string[] => reportOf(f, Y2026, own, around).doubts.map((d) => d.title);
const PAYS = 'Every two weeks, or twice a month?';

describe('dollars and percents', () => {
  it('shows cents only when there are any', () => {
    expect([usd(0n), usd(5n), usd(124_000n), usd(124_050n)]).toEqual(['$0', '$0.05', '$1,240', '$1,240.50']);
  });

  it('never rounds an income onto a limit it is not on', () => {
    const line = 1_000_000n;
    expect(percentText(1_250_000n, line, [1250n])).toBe('125%');
    expect(percentText(1_250_001n, line, [1250n])).toBe('Just over 125%');
    expect(percentText(1_249_999n, line, [1250n])).toBe('Just under 125%');
    expect(percentText(1_000_001n, line, [])).toBe('Just over 100%');
    expect(percentText(1_999_999n, line, [])).toBe('Just under 200%');
    expect(percentText(1_300_001n, line, [1250n])).toBe('130.0%');
  });

  it('writes out a guideline past the printed table', () => {
    // 55,720 for eight and 5,680 for each one more, from the notice.
    expect(guidelineLine(Y2026, 'states', 10)).toBe('$55,720 for 8 people + 2 × $5,680 = $67,080');
    expect(guidelineLine(Y2026, 'states', 8)).toBe('$55,720');
  });
});

describe('the note under a pay', () => {
  it('shows what the other reading gives, both ways', () => {
    expect(payNote(100_000n, 'two-weeks')).toBe('Paid on two set dates a month, such as the 1st and the 15th? Then it is twice a month: 24 × $1,000 = $24,000.');
    expect(payNote(100_000n, 'twice-month')).toBe('Paid on the same weekday, two weeks apart? Then it is every two weeks: 26 × $1,000 = $26,000.');
    for (const often of ['week', 'month'] as const) expect(payNote(100_000n, often)).toBeNull();
  });

  it('asks about an hourly rate under $100, in place of the other note', () => {
    for (const often of ['week', 'two-weeks', 'twice-month'] as const) {
      for (const amount of [1n, 1_850n, 9_999n]) expect(payNote(amount, often)).toBe('Is this an hourly rate? Type the rate times the hours in the pay period.');
      expect(payNote(10_000n, often) ?? '').not.toContain('hourly');
    }
    expect(payNote(1_850n, 'month')).toBeNull();
    for (const often of ['week', 'two-weeks', 'twice-month', 'month', 'year'] as const) expect(payNote(0n, often)).toBeNull();
  });

  it('says that Yearly is a whole year', () => {
    expect(payNote(930_000n, 'year')).toBe('This should cover a whole year. A year-to-date total does not.');
    expect(payNote(5_000n, 'year')).toBe('This should cover a whole year. A year-to-date total does not.');
  });

  it('counts the lines left empty', () => {
    expect([emptySay(0), emptySay(1), emptySay(3)]).toEqual([null, 'One income line is empty and is not counted.', '3 income lines are empty and are not counted.']);
  });
});

describe('the two pays that are mixed up', () => {

  it('says so when the other reading would change the class, and not when it would not', () => {
    // One person: 15,960. 26 x 640 = 16,640 is over 100%; 24 x 640 = 15,360 is under it.
    const one = family(1, ['640', 'two-weeks']);
    expect(reportOf(one, Y2026, clinic([100, 200])).doubts).toEqual([{ title: PAYS, say: 'Income 1 is counted as paid every two weeks. If it is paid twice a month, the class is Class 1, not Class 2. Check the dates on the pay stubs.', turns: true }]);
    expect(reportOf(one, Y2026, clinic([200])).doubts).toEqual([]);
    expect(reportOf(one, Y2026, null).doubts).toEqual([]);
  });

  it('asks when only all of them together would change the class', () => {
    // Four people: 33,000. 2 x 26,000 = 52,000 is 157.6%, and 50,000 is 151.5%; twice a month 48,000 is 145.5%.
    const report = reportOf(family(4, ['1,000', 'two-weeks'], ['1,000', 'two-weeks']), Y2026, clinic(USUAL));
    expect([report.percent, report.found!.name]).toEqual(['157.6%', 'Class 4']);
    expect(report.doubts.map((d) => d.say)).toEqual(['Income 1 and Income 2 are counted as paid every two weeks. If all of them are paid twice a month, the class is Class 3, not Class 4. Check the dates on the pay stubs.']);
  });

  it('puts two pays that lead to one class in one sentence, and all of it in one box', () => {
    // Four people: 33,000 is 100%. 26 x 640 x 2 = 33,280 is over it, and with either one twice a month it is 32,000.
    const both = reportOf(family(4, ['640', 'two-weeks'], ['640', 'two-weeks']), Y2026, clinic(USUAL)).doubts.filter((d) => d.title === PAYS);
    expect(both.map((d) => d.say)).toEqual(['Income 1 and Income 2 are counted as paid every two weeks. If one of them is paid twice a month, the class is Class 1, not Class 2. Check the dates on the pay stubs.']);
    // 26 x 700 + 24 x 620 = 33,080: the first pay the other way is under 100%. The second only moves it up, to 34,320.
    const mixed = reportOf(family(4, ['700', 'two-weeks'], ['620', 'twice-month']), Y2026, clinic([100, 102, 200])).doubts.filter((d) => d.title === PAYS);
    expect(mixed.map((d) => d.say)).toEqual(['Income 1 is counted as paid every two weeks. If it is paid twice a month, the class is Class 1, not Class 2. Income 2 is counted as paid twice a month. If it is paid every two weeks, the class is Class 3, not Class 2. Check the dates on the pay stubs.']);
  });

  it('never gives a wrong class without a question, for one to four pays mistyped the same way', () => {
    let seed = 20261223;
    const upTo = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
    const times = { 'two-weeks': 26, 'twice-month': 24 } as const;
    const wrong = [0, 0, 0, 0];
    for (let i = 0; i < 20_000; i++) {
      const pays = 1 + (i % 4);
      const people = 1 + upTo(9);
      const [typed, meant] = upTo(2) === 0 ? (['two-weeks', 'twice-month'] as const) : (['twice-month', 'two-weeks'] as const);
      // In whole dollars, so ordinary numbers are exact and the check does not lean on the tool's own sums.
      const amounts = Array.from({ length: pays }, () => 100 + upTo(Math.round((2.4 * (15_960 + 5_680 * (people - 1))) / 25 / pays)));
      const line = Y2026.places.states.figures[people - 1] ?? 55_720 + 5_680 * (people - 8);
      const classOf = (often: 'two-weeks' | 'twice-month'): number => {
        const total = amounts.reduce((sum, a) => sum + a * times[often], 0);
        const at = USUAL.findIndex((limit) => total * 100 <= limit * line);
        return at === -1 ? USUAL.length : at;
      };
      const report = reportOf(family(people, ...amounts.map((a): [string, Often] => [String(a), typed])), Y2026, clinic(USUAL));
      expect(report.found!.name).toBe([...USUAL.map((_, k) => `Class ${k + 1}`), 'Full fee'][classOf(typed)]);
      const asks = report.doubts.filter((d) => d.title === PAYS).length;
      expect(asks).toBeLessThan(2);
      if (classOf(typed) === classOf(meant)) continue;
      wrong[pays - 1]!++;
      expect(asks, `${people} people, ${amounts.join(' + ')} typed as ${typed}`).toBe(1);
    }
    // The households above do hold the slip, many times for each number of pays.
    for (const n of wrong) expect(n).toBeGreaterThan(300);
  });

  it('nor for any mix of the two pays with any of them mistyped', () => {
    let seed = 48;
    const upTo = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
    const other = { 'two-weeks': 'twice-month', 'twice-month': 'two-weeks' } as const;
    let wrong = 0;
    for (let i = 0; i < 8_000; i++) {
      const people = 1 + upTo(8);
      const typed = Array.from({ length: 1 + upTo(4) }, () => ({ amount: String(150 + upTo(900)), often: upTo(2) === 0 ? ('two-weeks' as const) : ('twice-month' as const), slip: upTo(2) === 0 }));
      const answer = reportOf(family(people, ...typed.map((p): [string, Often] => [p.amount, p.often])), Y2026, clinic(USUAL));
      const truth = reportOf(family(people, ...typed.map((p): [string, Often] => [p.amount, p.slip ? other[p.often] : p.often])), Y2026, clinic(USUAL));
      if (answer.found!.name === truth.found!.name) continue;
      wrong++;
      expect(boxes(family(people, ...typed.map((p): [string, Often] => [p.amount, p.often])), clinic(USUAL)).filter((t) => t === PAYS)).toHaveLength(1);
    }
    expect(wrong).toBeGreaterThan(300);
  });
});

describe('the place', () => {
  const alaska: Clinic = { ...clinic(USUAL), place: 'alaska' };
  it('is asked about when it is not the one in the clinic’s file', () => {
    // Nine people: 76,750 in Alaska and 61,400 in the 48 states. 26 x 3,100 = 80,600.
    const pay: [string, Often] = ['3,100', 'two-weeks'];
    expect(boxes(familyIn('alaska', 9, pay), alaska)).toEqual([PAYS]);
    const report = reportOf(familyIn('states', 9, pay), Y2026, alaska);
    expect(report.percent).toBe('131.3%');
    expect(report.doubts[0]).toEqual({ title: 'Check the place', say: 'Your clinic’s file says Alaska. With those guidelines the class is Class 2, not Class 3.', turns: true });
    expect(reportOf(familyIn('states', 9, ['100', 'year']), Y2026, alaska).doubts).toEqual([{ title: 'Check the place', say: 'Your clinic’s file says Alaska.', turns: false }]);
    expect(reportOf(familyIn('hawaii', 1, ['100', 'year']), Y2026, clinic(USUAL)).doubts.map((d) => d.say)).toEqual(['Your clinic’s file says the 48 states and DC.']);
  });
  it('is not asked about without a file, or beside the invented clinic', () => {
    expect(boxes(familyIn('alaska', 9, ['100', 'year']), null)).toEqual([]);
    expect(boxes(familyIn('alaska', 9, ['100', 'year']), clinic(USUAL), { example: true })).toEqual([]);
  });
});

describe('the boxes above the schedule', () => {
  it('are none for an ordinary family', () => {
    expect(boxes(family(4, ['1,450', 'two-weeks']), clinic(USUAL))).toEqual([]);
    expect(boxes(family(3, ['2,400', 'month'], ['50', 'week']), clinic(USUAL))).toEqual([]);
  });
  it('stand with the ones that change the class first', () => {
    // Nine people in the 48 states: 61,400. A yearly 61,500 is just over 100%, and in Alaska it is under it.
    const both = reportOf(familyIn('states', 9, ['61,500', 'year']), Y2026, { ...clinic(USUAL), place: 'alaska' }, { year: 'Old.' });
    expect(both.doubts.map((d) => [d.title, d.turns])).toEqual([['Check the place', true], ['Check the year', false], ['Close to a limit', false]]);
    // The same place gives the same class here, so the pay goes before it.
    const pay = reportOf(familyIn('hawaii', 1, ['770', 'two-weeks']), Y2026, clinic([100, 108, 200]));
    expect(pay.doubts.map((d) => [d.title, d.turns])).toEqual([[PAYS, true], ['Check the place', false], ['Close to a limit', false]]);
  });
  it('put an old year first only when the newer guideline gives another class', () => {
    const next: YearTable = { ...Y2026, year: 2027, places: { ...Y2026.places, states: { ...Y2026.places.states, figures: Y2026.places.states.figures.map((n) => n + 1_000) } } };
    const at = (income: string): unknown[] => reportOf(family(1, [income, 'year']), Y2026, clinic(USUAL), { year: 'Old.', newer: next }).doubts.map((d) => [d.title, d.turns]);
    expect(at('16,100')).toEqual([['Check the year', true], ['Close to a limit', false]]);
    expect(at('30,000')).toEqual([['Check the year', false]]);
  });
});

describe('the report', () => {
  it('has no class and no schedule without a clinic’s file', () => {
    const report = reportOf(family(1, ['1,000', 'month']), Y2026, null);
    expect([report.found, report.ladder, report.doubts]).toEqual([null, null, []]);
  });

  it('marks one class, and says how far the nearest limit is', () => {
    // 15,960 is 100%. A yearly 15,960.01 is one cent past it.
    const over = reportOf(family(1, ['15,960.01', 'year']), Y2026, clinic([100, 200]));
    expect(over.found!.name).toBe('Class 2');
    expect(over.ladder!.map((r) => r.here)).toEqual([false, true, false]);
    expect(over.doubts).toEqual([{ title: 'Close to a limit', say: 'The income is $0.01 a year over 100%, where Class 1 ends and Class 2 begins. Check the pay stubs once more.', turns: false }]);
    expect(over.divide).toBe('$15,960.01 ÷ $15,960 = 1.0000…, or just over 100%');
    const on = reportOf(family(1, ['15,960', 'year']), Y2026, clinic([100, 200]));
    expect([on.found!.name, ...on.doubts.map((d) => d.say)]).toEqual(['Class 1', '100% is where Class 1 ends, and one cent more a year is Class 2.']);
    expect(boxes(family(1, ['20,000', 'year']), clinic([100, 200]))).toEqual([]);
  });
});

describe('the year in use, in words', () => {
  const next = { ...Y2026, year: 2027, published: '2027-01-14', citation: '92 FR 1' };
  const say = (guidelines: Record<string, string>, today: string, tables = [next, Y2026]): string => {
    const own = { ...clinic([100]), guidelines };
    const held = tables.map((t) => t.year);
    const choice = chooseYear(held, guidelines, today);
    return yearSay(choice, tables.find((t) => t.year === choice.year)!, own).join(' ');
  };
  const doubt = (guidelines: Record<string, string> | null, today: string, held: readonly number[]): string | null => yearDoubt(chooseYear(held, guidelines ?? {}, today), guidelines && { ...clinic([100]), guidelines }, today, held);
  const BEHIND = 'It is 2027, and this page still holds the 2026 guidelines. New ones may be out.';

  it('keeps to the old year until the clinic’s own day, then moves', () => {
    const days = { 2026: '2026-03-01', 2027: '2027-03-01' };
    expect(say(days, '2027-02-28')).toContain('Uses the 2026 federal poverty guidelines');
    expect(say(days, '2027-02-28')).toContain('Your clinic starts using the 2027 guidelines on 1 March 2027.');
    expect(say(days, '2027-03-01')).toContain('Uses the 2027 federal poverty guidelines');
  });

  it('asks for the day when a new year is out and the file has none', () => {
    const ask = 'The 2027 guidelines are out. Your file has no start day for them, so this page keeps to 2026. Add the day under “Change the schedule”.';
    expect(doubt({ 2026: '2026-03-01' }, '2027-02-02', [2027, 2026])).toBe(ask);
    // Not once the file has a day for them, gone by or still to come, and not without a file.
    expect(doubt({ 2026: '2026-03-01', 2027: '2027-02-01' }, '2027-02-02', [2027, 2026])).toBeNull();
    expect(doubt({ 2026: '2026-03-01', 2027: '2027-04-01' }, '2027-02-02', [2027, 2026])).toBeNull();
    expect(doubt(null, '2027-02-02', [2027, 2026])).toBeNull();
    // A year later still, with both true, it says both.
    expect(doubt({ 2026: '2026-03-01' }, '2028-02-01', [2027, 2026])).toBe(`${ask} It is 2028, and this page still holds the 2027 guidelines. New ones may be out.`);
  });

  it('says when the page itself is behind the calendar: a plain line in January, a box from 1 February', () => {
    expect(behindSay('2026-12-31', [2026])).toBeNull();
    expect(behindSay('2027-01-01', [2026])).toEqual({ say: BEHIND, plain: true });
    expect(behindSay('2027-01-31', [2026])).toEqual({ say: BEHIND, plain: true });
    expect(behindSay('2027-02-01', [2026])).toEqual({ say: BEHIND, plain: false });
    expect(behindSay('2027-01-20', [2027, 2026])).toBeNull();
    // Two years behind is no matter of days.
    expect(behindSay('2028-01-02', [2026])!.plain).toBe(false);
    for (const guidelines of [null, {}, { 2026: '2026-03-01' }]) {
      expect(doubt(guidelines, '2026-12-31', [2026])).toBeNull();
      expect(doubt(guidelines, '2027-01-31', [2026])).toBeNull();
      expect(doubt(guidelines, '2027-02-01', [2026])).toBe(BEHIND);
    }
  });
});
