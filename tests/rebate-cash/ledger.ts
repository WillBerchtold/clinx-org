// The second calculation behind tests/rebate-cash/engine.test.ts. It shares no code with the tool.
//
// The tool uses a formula: the gap of a day times the days it waits. This keeps a book instead. Each day the
// clinic buys one day's worth. For every purchase and every share of its claims it writes two entries: money
// out on the day the wholesaler is paid, money in on the day the rebate arrives. Then it adds the book up,
// day by day, and looks for the largest balance.
//
// Dollars are kept as whole counts of a very small coin, so that a thirtieth of a month and a hundredth of a
// percent come out even: one dollar is COINS coins.

/** One dollar in coins: 30 days, 100 percent in ten-thousandths, and eight decimals of price times count. */
export const COINS = 30n * 1_000_000n * 100_000_000n;

/** "12.5" as a count of 10^-places, from its digits and not through a floating number. */
function digits(text: string, places: number): bigint {
  const [whole = '0', part = ''] = text.split('.');
  return BigInt(whole + part.padEnd(places, '0'));
}

export interface Case {
  /** Packages, price now, full price; plain digits with an optional point. */
  drugs: readonly (readonly [string, string, string])[];
  send: number;
  pay: number;
  terms: number;
  /** Set where a pharmacy dispenses first: days from the dispense to the restocking order. `send` then runs from the dispense, and `terms` from that order. */
  order?: number;
  refused: string;
  late: string;
  lateDays: number;
}

export interface Book {
  /** The balance at the end of each day, the first purchase or dispense being day 1. Index 0 is the day before. */
  waiting: bigint[];
  lost: bigint[];
  peak: bigint;
  /** The first day the largest balance is reached; 0 when nothing waits. */
  peakDay: number;
}

export function book(c: Case, lastDay: number): Book {
  // A day's purchase, for one percent-ten-thousandth of the claims, in coins.
  let monthGap = 0n; // 10^-8 dollars a month
  for (const [count, now, full] of c.drugs) monthGap += digits(count, 4) * digits(full, 4) - digits(count, 4) * digits(now, 4);
  const all = 1_000_000n;
  const refused = digits(c.refused, 4);
  const late = digits(c.late, 4);
  const claims = [
    { share: all - refused - late, back: c.send + c.pay },
    { share: late, back: c.send + c.pay + c.lateDays },
  ];
  const out = new Array<bigint>(lastDay + 2).fill(0n);
  const lostOn = new Array<bigint>(lastDay + 2).fill(0n);
  const write = (book: bigint[], day: number, coins: bigint): void => {
    if (day <= lastDay) book[day] = book[day]! + coins;
  };
  // What starts the days is the purchase, or the dispense from a pharmacy's own stock, which is restocked by a later order.
  for (let bought = 1; bought <= lastDay; bought++) {
    const orderPlaced = c.order === undefined ? bought : bought + c.order;
    const billPaid = orderPlaced + c.terms;
    for (const claim of claims) {
      const rebateIn = bought + claim.back;
      // A rebate in hand before the bill is due never makes the clinic wait.
      if (rebateIn <= billPaid) continue;
      write(out, billPaid, monthGap * claim.share);
      write(out, rebateIn, -monthGap * claim.share);
    }
    write(lostOn, billPaid, monthGap * refused);
  }
  const waiting = [0n];
  const lost = [0n];
  let peak = 0n;
  let peakDay = 0;
  for (let day = 1; day <= lastDay; day++) {
    waiting.push(waiting[day - 1]! + out[day]!);
    lost.push(lost[day - 1]! + lostOn[day]!);
    if (waiting[day]! > peak) {
      peak = waiting[day]!;
      peakDay = day;
    }
  }
  return { waiting, lost, peak, peakDay };
}

/**
 * The largest balance of a clinic that buys the same drugs in lumps: one order every `every` days, for that many
 * days of use, with its whole bill paid at once. In coins, for one claim of every kind: all are paid on time.
 */
export function lumps(c: Case, every: number, lastDay: number): bigint {
  let monthGap = 0n;
  for (const [count, now, full] of c.drugs) monthGap += digits(count, 4) * (digits(full, 4) - digits(now, 4));
  const orderGap = monthGap * 1_000_000n * BigInt(every);
  let most = 0n;
  for (let day = 1; day <= lastDay; day++) {
    let out = 0n;
    for (let ordered = 1; ordered <= day; ordered += every) if (ordered + c.terms <= day && ordered + c.send + c.pay > day) out += orderGap;
    if (out > most) most = out;
  }
  return most;
}
