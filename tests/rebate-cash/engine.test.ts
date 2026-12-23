import { describe, expect, it } from 'vitest';
import { MOST_DAYS, SMALL, answer, dollars, read, readAmount, readCells, readDays, readShare, refusedBy, waitingOn, type Boxes } from '../../src/scripts/rebate-cash/engine';
import { FIRST, HEAD, asText, exact, reportOf, usd } from '../../src/scripts/rebate-cash/words';
import { COINS, book, lumps, type Case } from './ledger';

const EMPTY: Boxes = { way: 'drugs', totalNow: '', totalFull: '', drugs: [], first: 'buy', send: '', claim: '', order: '', pay: '', terms: '', refused: '', late: '', lateDays: '' };
const boxesOf = (c: Case): Boxes => ({
  ...EMPTY,
  drugs: c.drugs.map(([packages, now, full], i) => ({ id: i + 1, name: '', packages, now, full })),
  // The boxes of the way not chosen are filled with a wrong number, so an answer that reads one of them is caught.
  ...(c.order === undefined ? { first: 'buy' as const, send: String(c.send), claim: '333', order: '334' } : { first: 'dispense' as const, send: '335', claim: String(c.send), order: String(c.order) }),
  pay: String(c.pay),
  terms: String(c.terms),
  refused: c.refused,
  late: c.late,
  lateDays: String(c.lateDays),
});
const planOf = (boxes: Boxes) => {
  const got = read(boxes);
  if (!got.plan) throw new Error(JSON.stringify([got.wrong, got.needed]));
  return got.plan;
};
/** The tool's money and the book's coins as one kind of number: a dollar is SMALL in one and COINS in the other. */
const same = (tool: bigint, coins: bigint, what: string) => expect(tool * COINS, what).toBe(coins * SMALL);

/** Works a case out both ways and compares every figure the page shows, exactly and not after rounding. */
function both(c: Case): void {
  const plan = planOf(boxesOf(c));
  const a = answer(plan);
  const name = JSON.stringify(c);
  const bill = (c.order ?? 0) + c.terms;
  const far = Math.max(bill, c.send + c.pay + c.lateDays) + 7;
  const last = Math.max(far + 35, a.months.at(-1)!.to, 360 + bill);
  const kept = book(c, last);
  same(a.peak, kept.peak, `busiest point ${name}`);
  expect(a.levelDay, `day it levels off ${name}`).toBe(kept.peakDay);
  // It stays there: the last day of the book is as high as the busiest one.
  expect(kept.waiting.at(-1), `stays level ${name}`).toBe(kept.peak);
  for (const m of a.months) {
    same(m.waiting, kept.waiting[m.to]!, `month ${m.month} ${name}`);
    same(m.refused, kept.lost[m.to]!, `refused, month ${m.month} ${name}`);
  }
  same(a.week, book({ ...c, pay: c.pay + 7 }, last).peak - kept.peak, `one more week ${name}`);
  same(a.refusedMonth, kept.lost[bill + 30]!, `refused in a month ${name}`);
  same(a.refusedYear, kept.lost[bill + 360]!, `refused in twelve months ${name}`);
  for (const day of [1, 2, 9, 31, far]) {
    same(waitingOn(plan, day), kept.waiting[day]!, `day ${day} ${name}`);
    same(refusedBy(plan, day), kept.lost[day]!, `refused by day ${day} ${name}`);
  }
}

const PLAIN: Case = { drugs: [['100', '100', '500'], ['50', '200', '1200']], send: 20, pay: 10, terms: 15, refused: '2', late: '10', lateDays: 30 };

describe('the arithmetic, worked out twice', () => {
  it('gives the answer a person gets by hand', () => {
    const a = answer(planOf(boxesOf(PLAIN)));
    // 100 x 400 + 50 x 1,000 = 90,000 a month, 3,000 a day.
    expect(usd(a.gap)).toBe('$90,000');
    // 88% for 15 days is 39,600; 10% for 45 days is 13,500.
    expect(usd(a.peak)).toBe('$53,100');
    expect(a.levelDay).toBe(60);
    // 98% for 7 more days.
    expect(usd(a.week)).toBe('$20,580');
    expect([usd(a.refusedMonth), usd(a.refusedYear)]).toEqual(['$1,800', '$21,600']);
    // Day 30: 15 days of purchases are paid for, and none has come back. 3,000 x 98% x 15.
    expect(a.months.map((m) => usd(m.waiting))).toEqual(['$44,100', '$53,100', '$53,100']);
    expect(a.months.map((m) => usd(m.refused))).toEqual(['$900', '$2,700', '$4,500']);
  });

  const odd: [string, Partial<Case>][] = [
    ['the plain case', {}],
    ['no wait at all', { send: 0, pay: 0, terms: 0, late: '0', lateDays: 0 }],
    ['no days, but some claims late', { send: 0, pay: 0, terms: 0 }],
    ['the wholesaler paid on the day of purchase', { terms: 0 }],
    ['the rebate before the wholesaler’s bill', { terms: 45, late: '0', lateDays: 0 }],
    ['the rebate on the day of the bill', { terms: 30, late: '0' }],
    ['the bill falls inside the extra week', { terms: 33, late: '0' }],
    ['only the late claims wait', { terms: 40 }],
    ['every claim refused', { refused: '100', late: '0' }],
    ['every claim late', { refused: '0', late: '100' }],
    ['every claim refused or late', { refused: '40', late: '60' }],
    ['a share with decimals', { refused: '2.5', late: '33.3333' }],
    ['very large numbers', { drugs: [['999999999999', '0', '999999999999'], ['999999999999.9999', '0.0001', '999999999999.9999']] }],
    ['very small numbers', { drugs: [['0.0001', '0', '0.0001']] }],
    ['parts of a package and cents', { drugs: [['12.5', '3.07', '1045.3333'], ['0.25', '0.01', '10.99']] }],
    ['no packages', { drugs: [['0', '10', '20']] }],
    ['the two prices the same', { drugs: [['10', '20', '20']] }],
    ['a price of nothing now', { drugs: [['10', '0', '20']] }],
    ['a wait of a year in every box', { send: MOST_DAYS, pay: MOST_DAYS, terms: MOST_DAYS, lateDays: MOST_DAYS }],
    ['restocked, the bill paid before the rebate', { send: 2, order: 7, terms: 1 }],
    ['restocked, only the late claims wait', { send: 2, order: 7, terms: 15 }],
    ['restocked, the order the same day as the dispense', { send: 2, order: 0, terms: 0 }],
    ['restocked, a slow batch of claims', { send: 30, order: 7, terms: 1 }],
    ['restocked, every claim refused', { send: 2, order: 7, terms: 1, refused: '100', late: '0' }],
    ['restocked, a year in every box', { send: MOST_DAYS, pay: MOST_DAYS, order: MOST_DAYS, terms: MOST_DAYS, lateDays: MOST_DAYS }],
  ];
  it.each(odd)('agrees with the day-by-day book: %s', (_, change) => both({ ...PLAIN, ...change }));

  /** A small generator with a fixed start, so a failure can be run again. */
  const draw = (start: number) => {
    let seed = start;
    return (n: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * n);
    };
  };
  const drawn = (next: (n: number) => number): Case => {
    const refused = next(4) === 0 ? 0 : next(101);
    const drugs = Array.from({ length: 1 + next(4) }, () => {
      const now = next(5000);
      return [`${next(400)}.${next(10)}`, `${now}.${String(next(100)).padStart(2, '0')}`, `${now + 1 + next(9000)}`] as const;
    });
    return { drugs, send: next(60), pay: next(60), terms: next(3) === 0 ? 0 : next(75), refused: String(refused), late: String(next(101 - refused)), lateDays: next(90) };
  };
  it('agrees with the book on five hundred cases drawn at random', () => {
    const next = draw(20261222);
    for (let i = 0; i < 500; i++) both(drawn(next));
  });
  it('agrees with the book on three hundred more where the pharmacy dispenses first', () => {
    const next = draw(340);
    let nothing = 0;
    for (let i = 0; i < 300; i++) {
      const c = { ...drawn(next), order: next(4) === 0 ? 0 : next(45) };
      both(c);
      if (answer(planOf(boxesOf(c))).peak === 0n) nothing++;
    }
    // Both kinds are among them: money out, and a rebate that comes before the bill.
    expect(nothing).toBeGreaterThan(20);
    expect(nothing).toBeLessThan(200);
  });

  // $90,000 a month between the prices, claims sent 2 days after the dispense and paid in 10: worked out by a
  // separate simulation of restocking, for orders 3, 7, 14 and 30 days after the dispense and three payment terms.
  const restocked: [number, number, string][] = [
    [3, 1, '$24,000'], [3, 15, '$0'], [3, 30, '$0'],
    [7, 1, '$12,000'], [7, 15, '$0'], [7, 30, '$0'],
    [14, 1, '$0'], [14, 15, '$0'], [14, 30, '$0'],
    [30, 1, '$0'], [30, 15, '$0'], [30, 30, '$0'],
  ];
  it.each(restocked)('an order %i days after the dispense, paid %i days later, needs %s', (order, terms, needs) => {
    const c: Case = { ...PLAIN, send: 2, order, terms, refused: '0', late: '0', lateDays: 0 };
    both(c);
    expect(usd(answer(planOf(boxesOf(c))).peak)).toBe(needs);
  });
  it.each([[1, '$96,000'], [15, '$54,000'], [30, '$9,000']])('claims sent in a batch 30 days after the dispense, an order after 7, paid in %i: %s', (terms, needs) => {
    const c: Case = { ...PLAIN, send: 30, order: 7, terms, refused: '0', late: '0', lateDays: 0 };
    both(c);
    expect(usd(answer(planOf(boxesOf(c))).peak)).toBe(needs);
  });

  it('is never short by more than one order when the buying comes in lumps', () => {
    // The line under the answer promises this: a month's difference for a monthly order, a week's for a weekly one.
    const next = draw(7);
    let short = 0;
    for (let i = 0; i < 200; i++) {
      const c: Case = { ...PLAIN, send: next(45), pay: next(20), terms: next(45), refused: '0', late: '0', lateDays: 0 };
      const a = answer(planOf(boxesOf(c)));
      const said = reportOf(planOf(boxesOf(c)), a).uneven!;
      expect(said).toContain('once a month, up to $90,000 more');
      expect(said).toContain('once a week, up to $21,000 more');
      for (const [every, more] of [[30, 90_000n], [7, 21_000n]] as const) {
        const most = lumps(c, every, 400);
        expect(most * SMALL <= (a.peak + more * SMALL) * COINS, `${every} days ${JSON.stringify(c)}`).toBe(true);
        if (most * SMALL > a.peak * COINS) short++;
      }
    }
    expect(short).toBeGreaterThan(100);
  });

  it('never goes down before it levels off', () => {
    const plan = planOf(boxesOf(PLAIN));
    for (let day = 1; day < 90; day++) expect(waitingOn(plan, day + 1) >= waitingOn(plan, day)).toBe(true);
  });

  it('gives the same answer from one total as from the drugs behind it', () => {
    const drugs = answer(planOf(boxesOf(PLAIN)));
    const total = answer(planOf({ ...boxesOf(PLAIN), way: 'total', totalNow: '$20,000', totalFull: '110,000.00' }));
    expect(total).toEqual(drugs);
  });
});

describe('reading what was typed', () => {
  const amount = (t: string) => {
    const got = readAmount(t);
    return got.kind === 'ok' ? Number(got.value) / 10_000 : got.kind;
  };
  it('takes dollar signs, commas, spaces and decimals', () => {
    expect(['1500', '1,500', '$1,500.00', ' $ 1 500 ', '1,234,567.89', '.5', '5.', '0', '007', '12.50000'].map(amount)).toEqual([1500, 1500, 1500, 1500, 1234567.89, 0.5, 5, 0, 7, 12.5]);
  });
  it('tells a blank box from a zero', () => {
    expect(['', '   ', '\t'].map(amount)).toEqual(['blank', 'blank', 'blank']);
    expect(amount('0')).toBe(0);
  });
  it('asks about anything it could read two ways, or not at all', () => {
    for (const t of ['12,5', '1,50', '1,2345', '12 50', '-4', '−4', '(4)', '10k', '1e5', 'abc', '$', '.', '1.2.3', '1.23456', '1000000000000', 'NaN', 'Infinity', '٣']) expect(amount(t), t).toBe('bad');
  });
  it('takes whole days up to a year', () => {
    expect(readDays('14 days')).toEqual({ kind: 'ok', value: 14n });
    expect(readDays('0')).toEqual({ kind: 'ok', value: 0n });
    expect(readDays('365').kind).toBe('ok');
    for (const t of ['366', '2.5', '-1', 'two weeks']) expect(readDays(t).kind, t).toBe('bad');
    // Words are asked for as a number of days, not as a misplaced comma.
    expect(readDays('two weeks')).toEqual({ kind: 'bad', say: 'Type a number of days, such as 14.' });
    expect(readDays('-1')).toEqual({ kind: 'bad', say: 'Type 0 or more.' });
    expect(readAmount('about 500')).toEqual({ kind: 'bad', say: 'Type a number, such as 1,500 or 12.50.' });
  });
  it('takes a share of 0 to 100 percent', () => {
    expect(readShare('2.5%')).toEqual({ kind: 'ok', value: 25_000n });
    expect(readShare('100').kind).toBe('ok');
    for (const t of ['100.1', '-1', 'half']) expect(readShare(t).kind, t).toBe('bad');
  });
  it('reads cells copied from a spreadsheet, and leaves out a row of headings', () => {
    expect(readCells('Drug A\t100\t"$1,000.00"\t2000\r\nDrug B\t5\t1\t2\r\n')).toEqual([['Drug A', '100', '$1,000.00', '2000'], ['Drug B', '5', '1', '2']]);
    expect(readCells('Name\tPackages\tNow\tFull\nDrug A\t1\t2\t3')).toEqual([['Drug A', '1', '2', '3']]);
    expect(readCells('Drug A')).toEqual([['Drug A']]);
  });
});

describe('the two ways of buying', () => {
  const typed: Boxes = { ...boxesOf(PLAIN), claim: '', order: '' };
  it('keeps the numbers of one way out of the other', () => {
    // Switching leaves the boxes of the other way blank, and the answer waits for them.
    expect(read({ ...typed, first: 'dispense' }).needed.map((n) => n.box)).toEqual(['claim', 'order']);
    expect(read({ ...typed, first: 'dispense', send: '', claim: '2', order: '7' }).plan).toMatchObject({ first: 'dispense', send: 2, order: 7, pay: 10, terms: 15 });
    expect(read({ ...typed, claim: '2', order: '7' }).plan).toMatchObject({ first: 'buy', send: 20, order: 0, pay: 10, terms: 15 });
    // A wrong number out of sight is not asked about.
    expect(read({ ...typed, claim: 'soon', order: '-3' }).wrong).toEqual([]);
    expect(read({ ...typed, first: 'dispense', send: 'soon', claim: '2', order: '7' }).wrong).toEqual([]);
  });
  it('takes a blank bill as paid on the day of the order', () => {
    const boxes: Boxes = { ...typed, first: 'dispense', claim: '2', order: '7', terms: '', refused: '', late: '', lateDays: '' };
    const plan = planOf(boxes);
    expect(plan.taken).toContain('terms');
    const said = reportOf(plan, answer(plan));
    // 12 days to the rebate, 7 to the order: 5 days of 3,000.
    expect(said.figure).toBe('$15,000');
    expect(said.sum[1]!.lines).toContain('The box for the wholesaler’s bill is blank, so the bill is counted as paid on the day of the restocking order.');
  });
  it('adds up: a clinic that does both can work out each alone', () => {
    // Half the drugs one way and half the other, against one book of all the days.
    const half: Case['drugs'] = [['100', '100', '500'], ['5', '200', '1200']];
    const a: Case = { ...PLAIN, drugs: half, refused: '0', late: '0', lateDays: 0 };
    const b: Case = { ...a, send: 2, order: 7, terms: 1 };
    const [x, y] = [book(a, 200), book(b, 200)];
    const most = x.waiting.map((w, i) => w + y.waiting[i]!).reduce((m, w) => (w > m ? w : m), 0n);
    same(answer(planOf(boxesOf(a))).peak + answer(planOf(boxesOf(b))).peak, most, 'the two together');
  });
});

describe('what is still needed, and what is wrong', () => {
  it('names every blank box it needs, and none it can do without', () => {
    expect(read({ ...EMPTY, way: 'total' }).needed.map((n) => n.box)).toEqual(['total-now', 'total-full', 'send', 'pay']);
    const row = (id: number, name = '', packages = '', now = '', full = '') => ({ id, name, packages, now, full });
    expect(read({ ...EMPTY, drugs: [row(1), row(2)] }).needed.map((n) => n.box)).toEqual(['drug-1-packages', 'drug-1-now', 'drug-1-full', 'send', 'pay']);
    // A row that was begun has to be finished; an empty one is left out.
    expect(read({ ...EMPTY, drugs: [row(1), row(2, 'Drug B', '4')], send: '1', pay: '1' }).needed.map((n) => n.box)).toEqual(['drug-2-now', 'drug-2-full']);
    expect(read({ ...EMPTY, drugs: [row(1), row(2, '', '4', '1', '2')], send: '1', pay: '1' }).plan?.drugs.map((d) => d.name)).toEqual(['Drug 2']);
  });
  it('asks for the extra days only when some claims are late', () => {
    const boxes = { ...boxesOf(PLAIN), lateDays: '' };
    expect(read(boxes).needed.map((n) => n.box)).toEqual(['late-days']);
    expect(read({ ...boxes, late: '0' }).plan).not.toBeNull();
    expect(read({ ...boxes, late: '' }).plan?.taken).toEqual(['late']);
  });
  it('refuses a full price below the price now, and shares over 100%', () => {
    expect(read({ ...boxesOf(PLAIN), way: 'total', totalNow: '5', totalFull: '4' }).wrong.map((w) => w.box)).toEqual(['total-full']);
    expect(read({ ...boxesOf(PLAIN), drugs: [{ id: 7, name: '', packages: '1', now: '5', full: '4' }] }).wrong.map((w) => w.box)).toEqual(['drug-7-full']);
    expect(read({ ...boxesOf(PLAIN), refused: '60', late: '40.1' }).wrong.map((w) => w.box)).toEqual(['late']);
    expect(read({ ...boxesOf(PLAIN), refused: '60', late: '40.1' }).plan).toBeNull();
  });
  it('gives no answer while one box is wrong', () => {
    expect(read({ ...boxesOf(PLAIN), send: 'soon' }).plan).toBeNull();
  });
});

describe('the words around the number', () => {
  const words = (change: Partial<Case> = {}) => {
    const plan = planOf(boxesOf({ ...PLAIN, ...change }));
    return reportOf(plan, answer(plan));
  };
  it('rounds to the dollar, half up, and never shows money as nothing', () => {
    expect(dollars(SMALL / 2n)).toBe(1n);
    expect(dollars(SMALL / 2n - 1n)).toBe(0n);
    expect(usd(1n)).toBe('less than $1');
    expect(usd(0n)).toBe('$0');
    expect(exact((SMALL * 3n) / 2n)).toBe('$1.50');
    expect(exact(2000n * SMALL)).toBe('$2,000');
    expect(exact(1n)).toBe('less than 1 cent');
  });
  it('writes a sum a person can follow', () => {
    expect(words().sum.flatMap((s) => s.lines)).toEqual([
      'Drug 1: 100 packages × ($500 − $100) = $40,000',
      'Drug 2: 50 packages × ($1,200 − $200) = $50,000',
      '$110,000 a month at full price − $20,000 a month now = $90,000 a month',
      'We buy first, so the days are counted from the purchase.',
      '20 days to send the claim + 10 days to be paid = 30 days.',
      'A late claim takes 30 days more: 60 days.',
      'Paid on time: 30 days − 15 days until the wholesaler is paid = 15 days of your own money.',
      'Paid late: 60 days − 15 days until the wholesaler is paid = 45 days of your own money.',
      'Paid on time: $90,000 a month × 88% × 15 days ÷ 30 = $39,600',
      'Paid late: $90,000 a month × 10% × 45 days ÷ 30 = $13,500',
      'Together: $53,100',
      '$90,000 a month × 98% × 7 days ÷ 30 = $20,580',
      '$90,000 a month × 2% = $1,800 a month',
      '$1,800 × 12 = $21,600 over twelve months',
    ]);
  });
  it('writes the same sum for a restocked drug, and names the way in every place', () => {
    const said = words({ send: 2, order: 7, terms: 1, refused: '0', late: '0', lateDays: 0 });
    expect(said.figure).toBe('$12,000');
    expect(said.sum[1]!.lines).toEqual([
      'The pharmacy dispenses first, so the days are counted from the dispense.',
      '2 days to send the claim + 10 days to be paid = 12 days.',
      '7 days to the restocking order + 1 day until the wholesaler is paid = 8 days.',
      '12 days − 8 days until the wholesaler is paid = 4 days of your own money.',
    ]);
    expect(said.under).toContain('Reached on day 12, counted from the first dispense.');
    expect(said.months.note).toContain('from the first dispense');
    expect(said.inputs.slice(0, 1).concat(said.inputs.slice(3, 7))).toEqual([
      { label: 'How the drugs are bought', value: FIRST.dispense },
      { label: 'Dispensing to sending the claim', value: '2 days' },
      { label: 'Sending the claim to money in the bank', value: '10 days' },
      { label: 'Dispensing to the restocking order', value: '7 days' },
      { label: 'That order to paying the wholesaler', value: '1 day' },
    ]);
    expect(said.director.startsWith('These are drugs our pharmacy dispenses first and we restock later. We need about $12,000')).toBe(true);
    const all = (r: typeof said): string => JSON.stringify(r, (_, v: unknown) => (typeof v === 'bigint' ? `${v}` : v));
    expect(all(said)).not.toMatch(/We buy first|purchase at full price/);
    expect(all(words())).not.toMatch(/dispenses|restock/);
  });
  it('every line of the sum with an equals sign is true', () => {
    // Works the printed line out again from its own words, as a person with a calculator would.
    const value = (t: string): number => Number(t.replace(/[$,]/g, ''));
    let lines = 0;
    for (const change of [{}, { terms: 0 }, { terms: 33 }, { terms: 40 }, { send: 2, order: 7, terms: 1 }, { send: 9, order: 3, terms: 0 }, { refused: '7.25', late: '12.5', lateDays: 41 }, { drugs: [['12.5', '3.07', '1045.33'], ['3', '0.01', '10.99']] as Case['drugs'] }]) {
      for (const line of words(change).sum.flatMap((s) => s.lines)) {
        const m = /(?:^|: )([^:=]+?)(?: a month)? = \$?([\d,.]+)/.exec(line);
        if (!m) continue;
        const sum = m[1]!
          .replace(/ (?:a month(?: at full price| now)?|packages|days? to send the claim|days? to be paid|days? until the wholesaler is paid|days? to the restocking order|days?)(?= |$)/g, '')
          .replace(/([\d.]+)%/g, (_, p: string) => `${Number(p) / 100}`)
          .replace(/\$?([\d,]+(?:\.\d+)?)/g, (n) => String(value(n)))
          .replaceAll('×', '*')
          .replaceAll('÷', '/')
          .replaceAll('−', '-');
        expect(sum, line).toMatch(/^[\d.\s*/()+-]+$/);
        const cents = /\.\d\d$/.test(m[2]!);
        expect(Math.abs(Number(new Function(`return ${sum}`)()) - value(m[2]!)), line).toBeLessThanOrEqual(cents ? 0.0051 : 0.51);
        lines++;
      }
    }
    expect(lines).toBeGreaterThan(40);
  });
  it('says so when nothing is tied up, and why', () => {
    expect(words({ terms: 45, late: '0' }).figure).toBe('$0');
    expect(words({ terms: 45, late: '0' }).director).toContain('every rebate arrives by the day the wholesaler is paid');
    expect(words({ drugs: [['10', '20', '20']] }).under).toContain('no discount to wait for');
  });
  it('does not call refused money a wait', () => {
    const all = words({ refused: '100', late: '0' });
    expect(all.figure).toBe('$0');
    expect(all.director).toBe('If every claim is refused, nothing comes back. We would pay $90,000 more a month than now, $1,080,000 over twelve months.');
  });
  it('says what it took for a blank box', () => {
    const plan = planOf({ ...boxesOf(PLAIN), terms: '', refused: '', late: '', lateDays: '' });
    const said = reportOf(plan, answer(plan));
    expect(said.inputs.filter((i) => i.value.startsWith('left blank')).length).toBe(3);
    expect(said.figure).toBe('$90,000');
  });
  it('says how much more a clinic that buys in lumps needs, unless nothing is on its way back', () => {
    const line = 'This spreads your buying evenly. If you order or pay once a month, up to $90,000 more can be out at once. If once a week, up to $21,000 more.';
    expect(words().uneven).toBe(line);
    // A clinic told $0 needs the line more than any other.
    expect(words({ terms: 45, late: '0' })).toMatchObject({ figure: '$0', uneven: line });
    expect(words({ refused: '100', late: '0' }).uneven).toBeNull();
    expect(words({ drugs: [['10', '20', '20']] }).uneven).toBeNull();
    expect(words({ drugs: [['1', '0', '2']] }).uneven).toContain('up to $2 more can be out at once. If once a week, up to $0.47 more.');
  });
  it('heads the copy with what it is, the day and the address', () => {
    const lines = asText(words(), '22 December 2026', 'clinx.org/tools/rebate-cash/', null).split('\n');
    expect(lines.slice(0, 5)).toEqual([HEAD, 'Worked out on 22 December 2026 at clinx.org/tools/rebate-cash/', 'This shows your 340B price for each drug. Keep it inside your clinic.', '', 'Cash to have on hand while you wait: $53,100']);
    expect(lines.filter((l) => l.includes('Worked out'))).toHaveLength(1);
    // One total shows no drug's price, so it carries no such line.
    const plan = planOf({ ...boxesOf(PLAIN), way: 'total', totalNow: '20000', totalFull: '110000' });
    const total = asText(reportOf(plan, answer(plan)), 'x', 'y', null);
    expect(total).not.toContain('Keep it inside');
    expect(total).toContain('How the drugs are bought: We buy first');
    expect(total).toContain('which the rebate does not pay back');
    expect(total.indexOf('This spreads your buying')).toBeGreaterThan(total.indexOf('We need about'));
  });
  it('puts the same figures in the copy, with a warning while the numbers are made up', () => {
    const said = words();
    const text = asText(said, '22 December 2026', 'clinx.org/tools/rebate-cash/', 'Made-up numbers');
    expect(text.startsWith('MADE-UP NUMBERS\n')).toBe(true);
    for (const step of said.sum) for (const line of step.lines) expect(text).toContain(line);
    for (const row of said.months.rows) for (const cell of row.cells) expect(text).toContain(cell);
    expect(asText(said, 'x', 'y', null)).not.toContain('MADE-UP');
  });
});
