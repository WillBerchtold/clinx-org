/**
 * The arithmetic of Rebate Cash: how much of a clinic's own money is out when a drug is bought at full
 * price and the 340B discount comes back later as a rebate.
 *
 * In plain words: every day the clinic buys the same amount. Each day's purchase puts the difference
 * between the full price and the price paid now out of the clinic's account, from the day the
 * wholesaler's bill is paid to the day the rebate arrives. The cash out on any day is the sum of the
 * purchases still waiting. It grows until the first rebates arrive and then stays level, because each day
 * one day's purchase goes out and one day's rebate comes in.
 *
 * A clinic buys in one of two ways. It buys first and dispenses later, and the days are counted from the
 * purchase. Or a pharmacy dispenses first from its own stock and the clinic restocks it later, and the days
 * are counted from the dispense: the claim can then be paid before the restocking order is.
 *
 * Every number is kept exactly, as a whole number of small units (BigInt), and rounded once, when it is
 * shown. Nothing here touches the page. tests/rebate-cash/ works the same answers out a second way, by
 * keeping a ledger day by day.
 */

/** A typed number is kept to four decimals: this many units to one. */
export const UNIT = 10_000n;
/** A month is counted as this many days. */
export const MONTH = 30;
export const WEEK = 7;
/** The most one box takes, and the longest wait in days. */
export const MOST = 999_999_999_999n;
export const MOST_DAYS = 365;
export const MOST_DRUGS = 60;

// ---------- Reading what was typed ----------

export type Read = { kind: 'blank' } | { kind: 'bad'; say: string } | { kind: 'ok'; value: bigint };

const BLANK: Read = { kind: 'blank' };
const bad = (say: string): Read => ({ kind: 'bad', say });

/** A number of zero or more, with or without a dollar sign and commas. The value is in UNITs. */
export function readAmount(typed: string): Read {
  // A space between digits is read as a comma would be: "1 500" is 1,500, and "12 50" is asked about.
  const text = typed.trim().replace(/^\$\s*/, '').replace(/\s+/g, ',');
  if (text === '') return typed.includes('$') ? bad('Type a number after the dollar sign.') : BLANK;
  if (/^[-\u2212(]/.test(text)) return bad('Type 0 or more.');
  if (/[^\d,.]/.test(text)) return bad('Type a number, such as 1,500 or 12.50.');
  // 1,500 is read. 12,5 and 1,50 are not: the comma could stand for a decimal point.
  if (text.includes(',') && !/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(text)) return bad('Check the comma or space. Type 1,500 or 1500, and 12.50 for cents.');
  const parts = /^(\d*)(?:\.(\d*))?$/.exec(text.replaceAll(',', ''));
  if (!parts || (parts[1] === '' && !parts[2])) return bad('Type a number, such as 1,500 or 12.50.');
  const whole = BigInt(parts[1] || '0');
  const decimals = (parts[2] ?? '').replace(/0+$/, '');
  if (decimals.length > 4) return bad('Use four decimals at most.');
  if (whole > MOST) return bad(`Type ${MOST.toLocaleString('en-US')} or less.`);
  return { kind: 'ok', value: whole * UNIT + BigInt(decimals.padEnd(4, '0')) };
}

/** Whole days, 0 to 365. The value is in days. */
export function readDays(typed: string): Read {
  const text = typed.replace(/\s*days?\s*$/i, '');
  if (/[^\d,.\s]/.test(text) && !/^\s*[-\u2212]\s*\d/.test(text)) return bad('Type a number of days, such as 14.');
  const read = readAmount(text);
  if (read.kind !== 'ok') return read;
  if (read.value % UNIT !== 0n) return bad('Type whole days.');
  const days = read.value / UNIT;
  return days > BigInt(MOST_DAYS) ? bad(`Type ${MOST_DAYS} days or fewer.`) : { kind: 'ok', value: days };
}

/** A share of 0 to 100 percent. The value is in UNITs of one percent. */
export function readShare(typed: string): Read {
  const read = readAmount(typed.replace(/\s*%\s*$/, ''));
  if (read.kind !== 'ok') return read;
  return read.value > 100n * UNIT ? bad('Type 0 to 100.') : read;
}

/** The rows of cells in a piece copied from a spreadsheet. */
export function readCells(text: string): string[][] {
  const rows = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n').map((line) => line.split('\t').map((cell) => cell.trim().replace(/^"(.*)"$/, '$1')));
  // A row of headings above the figures is left out: not one of its cells reads as a number.
  if (rows.length > 1 && rows[0]!.some((cell) => cell !== '') && rows[0]!.every((cell) => readAmount(cell).kind !== 'ok') && rows[1]!.some((cell) => readAmount(cell).kind === 'ok')) rows.shift();
  return rows;
}

// ---------- The boxes ----------

export interface DrugBoxes {
  /** Tells one row from another while rows are added and removed. */
  id: number;
  name: string;
  packages: string;
  now: string;
  full: string;
}

/** Every box of the page, as typed. */
export interface Boxes {
  way: 'total' | 'drugs';
  totalNow: string;
  totalFull: string;
  drugs: readonly DrugBoxes[];
  /** What comes first: the purchase, or the dispense from a pharmacy's stock that is restocked later. */
  first: 'buy' | 'dispense';
  /** From buying to sending the claim. Read only when the purchase comes first. */
  send: string;
  /** From dispensing to sending the claim, and to the restocking order. Read only when the dispense comes first. */
  claim: string;
  order: string;
  /** These two mean the same in both ways: the claim to the money, and the purchase or order to the wholesaler's bill. */
  pay: string;
  terms: string;
  refused: string;
  late: string;
  lateDays: string;
}

/** A box, by name: "send", or "drug-3-now" for a box of the third row made. */
export type BoxName = string;
export const drugBox = (id: number, box: 'name' | 'packages' | 'now' | 'full'): BoxName => `drug-${id}-${box}`;

export interface Trouble {
  box: BoxName;
  say: string;
}

export interface DrugLine {
  name: string;
  /** All three in UNITs. */
  packages: bigint;
  now: bigint;
  full: bigint;
}

/** What the boxes say, once they say enough. Dollars a month are in UNITs of a UNIT, since a price is multiplied by a count. */
export interface Plan {
  now: bigint;
  full: bigint;
  drugs: readonly DrugLine[];
  first: Boxes['first'];
  /** Days from the start to sending the claim. The start is the purchase, or the dispense where that comes first. */
  send: number;
  pay: number;
  /** Days from the dispense to the restocking order. 0 where the clinic buys first. */
  order: number;
  /** Days from the purchase, or that order, until the wholesaler's bill is paid. Left blank it is 0: paid the same day. */
  terms: number;
  refused: bigint;
  late: bigint;
  lateDays: number;
  /** The optional boxes that were left blank, so the answer can say what was taken for them. */
  taken: readonly ('terms' | 'refused' | 'late')[];
}

export interface Reading {
  plan: Plan | null;
  /** Boxes that hold something the page cannot use. */
  wrong: Trouble[];
  /** Boxes that still need something. */
  needed: Trouble[];
}

export function read(boxes: Boxes): Reading {
  const wrong: Trouble[] = [];
  const needed: Trouble[] = [];
  /** The value of a box, or null with the reason noted. */
  const take = (box: BoxName, typed: string, how: (t: string) => Read, need: string | null): bigint | null => {
    const got = how(typed);
    if (got.kind === 'ok') return got.value;
    if (got.kind === 'bad') wrong.push({ box, say: got.say });
    else if (need !== null) needed.push({ box, say: need });
    return null;
  };

  let now: bigint | null = null;
  let full: bigint | null = null;
  const drugs: DrugLine[] = [];
  const over = 'The full price is below the price you pay now. Check the two boxes.';
  if (boxes.way === 'total') {
    const a = take('total-now', boxes.totalNow, readAmount, 'What these drugs cost in a month at the 340B price');
    const b = take('total-full', boxes.totalFull, readAmount, 'What the same packages cost at full price');
    if (a !== null && b !== null) {
      if (a > b) wrong.push({ box: 'total-full', say: over });
      now = a * UNIT;
      full = b * UNIT;
    }
  } else {
    // A row with nothing in it is left out. A row with something in it needs its three numbers.
    const begun = boxes.drugs.filter((d) => [d.name, d.packages, d.now, d.full].some((t) => t.trim() !== ''));
    now = 0n;
    full = 0n;
    const rows = begun.length > 0 ? begun : boxes.drugs.slice(0, 1);
    for (const d of rows) {
      const name = d.name.trim() || `Drug ${boxes.drugs.indexOf(d) + 1}`;
      const packages = take(drugBox(d.id, 'packages'), d.packages, readAmount, `${name}: packages a month`);
      const a = take(drugBox(d.id, 'now'), d.now, readAmount, `${name}: the price you pay now`);
      const b = take(drugBox(d.id, 'full'), d.full, readAmount, `${name}: the full price`);
      if (a !== null && b !== null && a > b) wrong.push({ box: drugBox(d.id, 'full'), say: over });
      if (packages === null || a === null || b === null) continue;
      drugs.push({ name, packages, now: a, full: b });
      now += packages * a;
      full += packages * b;
    }
  }

  // Each way of buying has its own boxes, and only those of the way chosen are read.
  const restocks = boxes.first === 'dispense';
  const send = restocks ? take('claim', boxes.claim, readDays, 'Days from dispensing to sending the claim') : take('send', boxes.send, readDays, 'Days from buying to sending the claim');
  const pay = take('pay', boxes.pay, readDays, 'Days from sending the claim to money in the bank');
  const order = restocks ? take('order', boxes.order, readDays, 'Days from dispensing to your restocking order') : 0n;
  const terms = take('terms', boxes.terms, readDays, null);
  const refused = take('refused', boxes.refused, readShare, null);
  const late = take('late', boxes.late, readShare, null);
  const lateDays = late !== null && late > 0n ? take('late-days', boxes.lateDays, readDays, 'How many more days a late claim takes') : 0n;
  if ((refused ?? 0n) + (late ?? 0n) > 100n * UNIT) wrong.push({ box: 'late', say: 'Refused and late together are more than 100%.' });

  if (wrong.length > 0 || needed.length > 0 || now === null || full === null || send === null || pay === null || order === null) return { plan: null, wrong, needed };
  return {
    plan: {
      now,
      full,
      drugs,
      first: boxes.first,
      send: Number(send),
      pay: Number(pay),
      order: Number(order),
      terms: Number(terms ?? 0n),
      refused: refused ?? 0n,
      late: late ?? 0n,
      lateDays: Number(lateDays ?? 0n),
      taken: [...(terms === null ? (['terms'] as const) : []), ...(refused === null ? (['refused'] as const) : []), ...(late === null ? (['late'] as const) : [])],
    },
    wrong,
    needed,
  };
}

// ---------- The arithmetic ----------

/**
 * An amount of money, kept exactly: dollars times SMALL. SMALL holds every division the page makes: the
 * four decimals of a price and of a count, the four decimals of a percentage, and the days of a month.
 */
export type Money = bigint;
const WHOLE = 100n * UNIT;
export const SMALL = UNIT * UNIT * WHOLE * BigInt(MONTH);

/** Dollars, to the nearest whole one; half a dollar goes up. */
export const dollars = (m: Money): bigint => (2n * m + SMALL) / (2n * SMALL);

const fromMonthly = (perMonth: bigint): Money => perMonth * WHOLE * BigInt(MONTH);
export const gapOf = (plan: Plan): bigint => plan.full - plan.now;
/** The day the wholesaler's bill is paid, counted from the start: the purchase, or the dispense where that comes first. */
export const billOf = (plan: Plan): number => plan.order + plan.terms;

/** One share of the claims, and how many days its money is the clinic's own. */
export interface Part {
  id: 'on-time' | 'late';
  /** In UNITs of one percent. */
  share: bigint;
  /** Days from the start to the rebate. */
  back: number;
  /** Of those, the days after the wholesaler's bill is paid. A rebate that comes before the bill leaves none. */
  own: number;
}

export function partsOf(plan: Plan, moreDays = 0): Part[] {
  const part = (id: Part['id'], share: bigint, back: number): Part => ({ id, share, back, own: Math.max(0, back - billOf(plan)) });
  const back = plan.send + plan.pay + moreDays;
  return [part('on-time', WHOLE - plan.refused - plan.late, back), part('late', plan.late, back + plan.lateDays)].filter((p) => p.share > 0n);
}

/** The gap of `days` days of buying, for a share of the claims. */
export const cashOf = (plan: Plan, share: bigint, days: number): Money => gapOf(plan) * share * BigInt(days);

/** Cash out and waiting for a rebate at the end of a day, counted from the first purchase at full price, or the first dispense. */
export const waitingOn = (plan: Plan, day: number): Money => partsOf(plan).reduce((sum, p) => sum + cashOf(plan, p.share, Math.min(Math.max(0, day - billOf(plan)), p.own)), 0n);

/** Refused money, paid out by the end of a day and not coming back. */
export const refusedBy = (plan: Plan, day: number): Money => cashOf(plan, plan.refused, Math.max(0, day - billOf(plan)));

const levelOf = (plan: Plan, moreDays = 0): Money => partsOf(plan, moreDays).reduce((sum, p) => sum + cashOf(plan, p.share, p.own), 0n);

export interface MonthRow {
  month: number;
  from: number;
  to: number;
  waiting: Money;
  refused: Money;
}

export interface Answer {
  gap: Money;
  now: Money;
  full: Money;
  parts: readonly Part[];
  /** The cash out at the busiest point, which is also where it stays. */
  peak: Money;
  /** The day the busiest point is reached. 0 when no money of the clinic's own waits. */
  levelDay: number;
  /** What the busiest point grows by if every rebate comes a week later. */
  week: Money;
  weekParts: readonly { id: Part['id']; share: bigint; more: number }[];
  refusedMonth: Money;
  refusedYear: Money;
  months: readonly MonthRow[];
}

export function answer(plan: Plan): Answer {
  const parts = partsOf(plan);
  const gap = gapOf(plan);
  const waits = gap > 0n ? parts.filter((p) => p.own > 0) : [];
  const levelDay = waits.reduce((day, p) => Math.max(day, p.back), 0);
  const later = partsOf(plan, WEEK);
  // The month it levels off in, and one more, so the reader sees that it stays.
  const last = Math.max(1, Math.ceil(levelDay / MONTH)) + 1;
  const months = Array.from({ length: last }, (_, i): MonthRow => {
    const to = (i + 1) * MONTH;
    return { month: i + 1, from: i * MONTH + 1, to, waiting: waitingOn(plan, to), refused: refusedBy(plan, to) };
  });
  const refusedMonth = cashOf(plan, plan.refused, MONTH);
  return {
    gap: fromMonthly(gap),
    now: fromMonthly(plan.now),
    full: fromMonthly(plan.full),
    parts,
    peak: levelOf(plan),
    levelDay,
    week: levelOf(plan, WEEK) - levelOf(plan),
    weekParts: parts.map((p, i) => ({ id: p.id, share: p.share, more: later[i]!.own - p.own })),
    refusedMonth,
    refusedYear: refusedMonth * 12n,
    months,
  };
}
