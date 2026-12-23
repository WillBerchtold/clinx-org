import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MOST_PEOPLE, PLACES, TIMES, chooseYear, classAt, guideline, mixedUp, mostAt, nearLimit, percentTenths, quotient, readAmount, readFamily, readLimit, readPeople, within, yearly, type Family, type IncomeBoxes, type Often, type YearTable } from '../../src/scripts/sliding-fee/engine';
import { percentText, usd } from '../../src/scripts/sliding-fee/words';

const table = JSON.parse(readFileSync('src/data/poverty-guidelines/2026.json', 'utf8')) as YearTable;
const cents = (typed: string): bigint => {
  const read = readAmount(typed);
  if (read.kind !== 'ok') throw new Error(`${typed} was not read`);
  return read.value;
};
let row = 0;
const income = (amount: string, often: Often | '', label = ''): IncomeBoxes => ({ id: ++row, label, amount, often });
const family = (people: string, ...incomes: IncomeBoxes[]): Family => {
  const reading = readFamily({ people, place: 'states', incomes });
  if (!reading.family) throw new Error(JSON.stringify([reading.wrong, reading.needed]));
  return reading.family;
};

describe('an amount', () => {
  it('is read to the cent, however it is typed', () => {
    for (const typed of ['1,240.50', '1240.5', '$1,240.50', ' $ 1240.50 ', '1 240.50']) expect(cents(typed), typed).toBe(124_050n);
    expect(cents('0')).toBe(0n);
    expect(cents('.5')).toBe(50n);
    expect(cents('12.')).toBe(1200n);
    // 0.1 and 0.2 have no exact form in ordinary computer numbers. Cents do.
    expect(cents('0.10') + cents('0.20')).toBe(cents('0.30'));
    expect(cents('1.15')).toBe(115n);
  });
  it('is refused when it is below zero, too large, or not a number, and says what to do', () => {
    for (const typed of ['-5', '−5', '(200)', '-0.01']) expect(readAmount(typed), typed).toEqual({ kind: 'bad', say: 'Type 0 or more. How a loss counts is for your clinic’s own policy.' });
    for (const typed of ['1,24', '1,2400', '1.240,50', '1,240,5', '12 34', '1.2.3']) expect(readAmount(typed), typed).toEqual({ kind: 'bad', say: 'Check the comma or the point. Type 1,240.50 or 1240.50.' });
    for (const typed of ['abc', '1e5', '12k', '$', '.', '1240 a week', '0x10', '٣']) expect(readAmount(typed).kind, typed).not.toBe('ok');
    expect(readAmount('12.345')).toEqual({ kind: 'bad', say: 'Type dollars and cents, such as 1,240.50.' });
    expect(cents('99,999,999.99')).toBe(9_999_999_999n);
    expect(readAmount('100,000,000').kind).toBe('bad');
    expect(readAmount('9'.repeat(400)).kind).toBe('bad');
    expect(readAmount('').kind).toBe('blank');
    expect(readAmount('  ').kind).toBe('blank');
  });
});

describe('a family size and a limit', () => {
  it('is a whole number from 1', () => {
    expect(readPeople(' 5 ')).toEqual({ kind: 'ok', value: 5 });
    for (const typed of ['0', '-1', '2.5', 'five', '5 people', '1e2']) expect(readPeople(typed).kind, typed).toBe('bad');
    expect(readPeople(String(MOST_PEOPLE)).kind).toBe('ok');
    expect(readPeople(String(MOST_PEOPLE + 1)).kind).toBe('bad');
    expect(readPeople('9'.repeat(30)).kind).toBe('bad');
    expect(readPeople('').kind).toBe('blank');
  });
  it('is a percent with one decimal at most', () => {
    expect(readLimit('125')).toEqual({ kind: 'ok', value: 1250n });
    expect(readLimit('133.5 %')).toEqual({ kind: 'ok', value: 1335n });
    for (const typed of ['0', '-100', '125.55', '1001', 'full', '1,000']) expect(readLimit(typed).kind, typed).toBe('bad');
  });
});

describe('the guideline', () => {
  it('is the printed figure up to 8 people, and the notice’s own step past them', () => {
    expect(guideline(table, 'states', 1)).toBe(1_596_000n);
    expect(guideline(table, 'states', 5)).toBe(3_868_000n);
    expect(guideline(table, 'states', 8)).toBe(5_572_000n);
    expect(guideline(table, 'states', 9)).toBe(6_140_000n);
    expect(guideline(table, 'states', 12)).toBe((55_720n + 4n * 5_680n) * 100n);
    expect(guideline(table, 'alaska', 9)).toBe(7_675_000n);
    expect(guideline(table, 'hawaii', 10)).toBe((64_070n + 2n * 6_530n) * 100n);
  });
  it('rises by the same step at every size, as the notice says it does', () => {
    for (const place of PLACES) {
      for (let people = 2; people <= 20; people++) expect(guideline(table, place, people) - guideline(table, place, people - 1), `${place} ${people}`).toBe(BigInt(table.places[place].more) * 100n);
    }
  });
});

describe('the yearly income', () => {
  it('counts the pay days of a year', () => {
    expect(TIMES).toEqual({ week: 52n, 'two-weeks': 26n, 'twice-month': 24n, month: 12n, year: 1n });
    const paid = cents('1,000.01');
    expect(yearly(paid, 'week')).toBe(5_200_052n);
    expect(yearly(paid, 'two-weeks')).toBe(2_600_026n);
    expect(yearly(paid, 'twice-month')).toBe(2_400_024n);
    expect(yearly(paid, 'month')).toBe(1_200_012n);
    expect(yearly(paid, 'year')).toBe(100_001n);
  });
  it('adds up several earners', () => {
    const f = family('5', income('1,240', 'two-weeks', 'First job'), income('820', 'twice-month', 'Second job'), income('300', 'month', 'Child support'));
    expect(f.incomes.map((i) => i.year)).toEqual([3_224_000n, 1_968_000n, 360_000n]);
    expect(f.total).toBe(5_552_000n);
    // 55,520 over 38,680 is 1.43536...
    expect(percentTenths(f.total, guideline(table, 'states', 5))).toBe(1435n);
    expect(quotient(f.total, guideline(table, 'states', 5))).toEqual({ digits: 14_353n, cut: true });
  });
  it('says what the total is with a pay read the other way round, one at a time and all of a kind together', () => {
    const f = family('5', income('1,240', 'two-weeks', 'First job'), income('820', 'twice-month', 'Second job'), income('300', 'month'), income('100', 'two-weeks', 'Weekend job'), income('0', 'two-weeks'));
    const { alone, together } = mixedUp(f);
    const total = 5_552_000n + 260_000n;
    expect(alone.map((m) => [m.incomes.map((i) => i.label), m.as, m.total])).toEqual([
      [['First job'], 'twice-month', total - 248_000n],
      [['Weekend job'], 'twice-month', total - 20_000n],
      [['Second job'], 'two-weeks', total + 164_000n],
    ]);
    // One pay of a kind is no "all": it is already read by itself. A pay of 0 is the same either way.
    expect(together.map((m) => [m.incomes.map((i) => i.label), m.as, m.total])).toEqual([[['First job', 'Weekend job'], 'twice-month', total - 268_000n]]);
  });
});

describe('the boxes', () => {
  it('leave out an empty row, and take a typed 0 for no income', () => {
    const one = readFamily({ people: '2', place: 'states', incomes: [income('500', 'month'), income('', ''), income('0', '')] });
    expect([one.family!.incomes.length, one.empty]).toEqual([2, 1]);
    const none = family('3', income('0', ''));
    expect(none.total).toBe(0n);
    expect(percentText(none.total, guideline(table, 'states', 3), [])).toBe('0%');
  });
  it('never take a blank for a zero', () => {
    const blank = readFamily({ people: '3', place: 'states', incomes: [income('', '')] });
    expect(blank.family).toBeNull();
    expect(blank.needed.map((n) => n.say)).toEqual(['The family’s income, or 0 if there is none']);
    const half = readFamily({ people: '', place: 'states', incomes: [income('', 'month', 'Pension'), income('200', '')] });
    expect(half.family).toBeNull();
    expect(half.needed.map((n) => n.say)).toEqual(['How many people are in the family', 'Pension: the amount', 'Income 2: how often it is paid']);
  });
  it('give no answer while one of them is wrong', () => {
    const reading = readFamily({ people: '3', place: 'states', incomes: [income('500', 'month'), income('-20', 'month')] });
    expect(reading.family).toBeNull();
    expect(reading.wrong).toHaveLength(1);
  });
  it('hold very large families and incomes exactly', () => {
    const f = family('99', ...Array.from({ length: 10 }, () => income('99,999,999.99', 'week')));
    expect(f.total).toBe(9_999_999_999n * 520n);
    expect(guideline(table, 'states', 99)).toBe((55_720n + 91n * 5_680n) * 100n);
    expect(usd(f.total)).toBe('$51,999,999,994.80');
  });
});

describe('the class', () => {
  const limits = [1000n, 1250n, 1335n, 2000n];
  it('takes in its own limit to the cent, for every size and place', () => {
    for (const place of PLACES) {
      for (let people = 1; people <= 12; people++) {
        const line = guideline(table, place, people);
        limits.forEach((limit, i) => {
          const most = mostAt(line, limit);
          const where = `${place}, ${people}, ${limit}`;
          expect(classAt(most, line, limits), where).toBe(i);
          expect(classAt(most + 1n, line, limits), where).toBe(i + 1);
          expect(classAt(most - 1n, line, limits), where).toBe(i);
          expect(within(most, line, limit) && !within(most + 1n, line, limit), where).toBe(true);
        });
      }
    }
  });
  it('is not chosen by the rounded percent', () => {
    const line = guideline(table, 'states', 5);
    const over = mostAt(line, 1250n) + 1n;
    expect(over).toBe(4_835_001n);
    expect(percentTenths(over, line)).toBe(1250n);
    expect(classAt(over, line, limits)).toBe(2);
    expect(percentText(over, line, limits)).toBe('Just over 125%');
    expect(percentText(over - 1n, line, limits)).toBe('125%');
    expect(percentText(over - 2n, line, limits)).toBe('Just under 125%');
  });
  it('keeps the federal rule’s two ends apart from their neighbors with no schedule open', () => {
    const line = guideline(table, 'states', 1);
    expect(percentText(line, line, [])).toBe('100%');
    expect(percentText(line + 1n, line, [])).toBe('Just over 100%');
    expect(percentText(2n * line - 1n, line, [])).toBe('Just under 200%');
    expect(percentText(2n * line, line, [])).toBe('200%');
    // Away from any limit a rounded percent keeps its decimal, so it does not look exact.
    expect(percentText((line * 143n) / 100n + 5n, line, [])).toBe('143.0%');
  });
  it('agrees with an ordinary division, away from the limits', () => {
    // A second way: floating point is close enough when the income is not beside a limit.
    for (let people = 1; people <= 14; people++) {
      for (let dollars = 0; dollars < 200_000; dollars += 3_701) {
        const line = guideline(table, 'hawaii', people);
        const percent = (dollars * 10_000) / Number(line);
        if ([100, 125, 133.5, 200].some((limit) => Math.abs(percent - limit) < 0.001)) continue;
        const at = [100, 125, 133.5, 200].findIndex((limit) => percent <= limit);
        expect(classAt(BigInt(dollars) * 100n, line, limits), `${people}, ${dollars}`).toBe(at < 0 ? 4 : at);
      }
    }
  });
});

describe('close to a limit', () => {
  const line = guideline(table, 'states', 5);
  const limits = [1000n, 2000n];
  it('says on which side and by how much', () => {
    expect(nearLimit(line, line, limits)).toEqual({ at: 0, side: 'on', gap: 0n });
    expect(nearLimit(line - 1n, line, limits)).toEqual({ at: 0, side: 'under', gap: 1n });
    expect(nearLimit(line + 1n, line, limits)).toEqual({ at: 0, side: 'over', gap: 1n });
  });
  it('starts two points away, on both sides', () => {
    const point = line / 100n;
    expect(nearLimit(line + 2n * point, line, limits)?.side).toBe('over');
    expect(nearLimit(line + 2n * point + 1n, line, limits)).toBeNull();
    expect(nearLimit(2n * line - 2n * point, line, limits)?.at).toBe(1);
    expect(nearLimit(2n * line - 2n * point - 1n, line, limits)).toBeNull();
  });
  it('picks the nearer of two limits that stand close together', () => {
    expect(nearLimit((line * 1012n) / 1000n, line, [1000n, 1015n])?.at).toBe(1);
  });
});

describe('which year', () => {
  it('is the newest held, with no day in the file', () => {
    expect(chooseYear([2026], {}, '2026-12-23')).toEqual({ kind: 'use', year: 2026, since: null, waiting: null });
    expect(chooseYear([2026, 2027], {}, '2027-02-01')).toEqual({ kind: 'use', year: 2027, since: null, waiting: null });
  });
  it('changes over on the clinic’s own day, not on the day the notice comes out', () => {
    const days = { 2026: '2026-03-01', 2027: '2027-03-01' };
    expect(chooseYear([2026, 2027], days, '2027-02-28')).toEqual({ kind: 'use', year: 2026, since: '2026-03-01', waiting: { year: 2027, from: '2027-03-01' } });
    expect(chooseYear([2026, 2027], days, '2027-03-01')).toEqual({ kind: 'use', year: 2027, since: '2027-03-01', waiting: null });
  });
  it('keeps to the year the clinic named until it names the next', () => {
    expect(chooseYear([2027, 2026], { 2026: '2026-03-01' }, '2027-06-01')).toEqual({ kind: 'use', year: 2026, since: '2026-03-01', waiting: { year: 2027, from: null } });
    expect(chooseYear([2026, 2027], { 2027: '2027-03-01' }, '2027-02-01')).toEqual({ kind: 'use', year: 2026, since: null, waiting: { year: 2027, from: '2027-03-01' } });
  });
  it('gives none before the first day of the only year it holds', () => {
    expect(chooseYear([2026], { 2026: '2027-01-01' }, '2026-12-23')).toEqual({ kind: 'too-early', year: 2026, from: '2027-01-01' });
  });
});
