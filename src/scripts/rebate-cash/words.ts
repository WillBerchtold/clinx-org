/**
 * The words around the numbers of Rebate Cash: the sentences to pass on, the sum a person can do by
 * hand, and the plain text the Copy button takes. The page, the copy and the print are made from the same
 * report, so they cannot say different things.
 */
import { MONTH, SMALL, UNIT, WEEK, billOf, cashOf, dollars, type Answer, type Boxes, type DrugLine, type Money, type Plan } from './engine';

/** Whole dollars with commas. Money that is there and rounds to nothing says so. */
export function usd(m: Money): string {
  const whole = dollars(m);
  return whole === 0n && m > 0n ? 'less than $1' : `$${whole.toLocaleString('en-US')}`;
}

/** The same with cents when it has them, for the lines a person works out by hand. */
export function exact(m: Money): string {
  const cents = (200n * m + SMALL) / (2n * SMALL);
  if (cents % 100n === 0n && (m === 0n || cents > 0n)) return `$${(cents / 100n).toLocaleString('en-US')}`;
  return cents === 0n ? 'less than 1 cent' : `$${(cents / 100n).toLocaleString('en-US')}.${(cents % 100n).toString().padStart(2, '0')}`;
}

/** A price as typed: with cents when it has them. The value is in UNITs. */
export function price(value: bigint): string {
  return `$${amount(value, 2)}`;
}

/** A count or a percentage as typed, with the decimals it has. The value is in UNITs. */
export function amount(value: bigint, least = 0): string {
  const part = (value % UNIT).toString().padStart(4, '0').replace(/0+$/, '');
  const whole = (value / UNIT).toLocaleString('en-US');
  return part === '' ? whole : `${whole}.${part.padEnd(least, '0')}`;
}

export const days = (n: number): string => `${n} ${n === 1 ? 'day' : 'days'}`;
const share = (value: bigint): string => `${amount(value)}%`;

export interface SumStep {
  title: string;
  lines: readonly string[];
}

export interface Report {
  /** Drug by drug, the sum shows the clinic's price for each drug, so the result carries a warning. */
  keep: string | null;
  /** What the big figure is. */
  label: string;
  figure: string;
  /** The line under it: when, and for how long. */
  under: string;
  /** What the drugs cost in a month, now and at full price. Said where the inputs are not listed. */
  costs: string;
  /** Two to four sentences to read out or paste. */
  director: string;
  /** How much more can be out when the buying comes in lumps. Null when nothing is on its way back. */
  uneven: string | null;
  stats: readonly { label: string; value: string; note: string }[];
  /** The numbers the answer rests on. */
  inputs: readonly { label: string; value: string }[];
  sum: readonly SumStep[];
  months: { heads: readonly string[]; rows: readonly { cells: readonly string[]; level: boolean; waiting: Money }[]; note: string };
}

/** The head of the copy and of the printed sheet, so that both say what they are away from the page. */
export const HEAD = 'Cash tied up while a 340B rebate is on its way';
export const workedOut = (on: string, address: string): string => `Worked out on ${on} at ${address}`;
/** The two ways of buying, in the words of the choice on the page. */
export const FIRST: Record<Boxes['first'], string> = { buy: 'We buy first', dispense: 'The pharmacy dispenses first' };
/** Said in the copy and on paper. */
export const LEFT_OUT =
  'This is a planning estimate, not advice. It leaves out interest on a loan, dispensing fees, returned drugs, the cost of sending claims, and changes in price. It also leaves out any discount you have below the 340B ceiling price, which the rebate does not pay back.';
const KEEP = 'This shows your 340B price for each drug. Keep it inside your clinic.';
export const RESTS_ON = 'The numbers came from the clinic. ClinX holds no 340B prices.';

const PART_NAME = { 'on-time': 'Paid on time', late: 'Paid late' } as const;

function drugSum(d: DrugLine): string {
  // One line of a drug: packages times the difference in price. Its value is exact, in dollars times SMALL.
  const gap = d.packages * (d.full - d.now) * (SMALL / (UNIT * UNIT));
  return `${d.name}: ${amount(d.packages)} packages × (${price(d.full)} − ${price(d.now)}) = ${exact(gap)}`;
}

export function reportOf(plan: Plan, a: Answer): Report {
  const back = plan.send + plan.pay;
  const waits = a.peak > 0n;
  const loses = a.refusedMonth > 0n;
  const allRefused = a.parts.length === 0;
  const late = plan.late > 0n && plan.lateDays > 0;
  const restocks = plan.first === 'dispense';
  const bill = billOf(plan);

  // ---------- The answer in a sentence ----------
  let under: string;
  let director: string;
  if (a.gap === 0n) {
    under = 'The two costs are the same, so there is no discount to wait for.';
    director = 'At these numbers the full price and the price we pay now are the same, so no extra cash is tied up.';
  } else if (allRefused) {
    under = 'Every claim is refused, so no money is on its way back.';
    director = `If every claim is refused, nothing comes back. We would pay ${usd(a.refusedMonth)} more a month than now, ${usd(a.refusedYear)} over twelve months.`;
  } else if (!waits) {
    under = 'Every rebate arrives by the day the wholesaler is paid.';
    director = 'At these numbers every rebate arrives by the day the wholesaler is paid, so no extra cash is tied up.';
  } else {
    under = `Reached on day ${a.levelDay}, counted from the ${restocks ? 'first dispense' : 'first purchase at full price'}. It stays out for as long as you buy at this rate.`;
    director = `We need about ${usd(a.peak)} in cash on hand, on top of what we pay for these drugs now. It builds up over the first ${days(a.levelDay)} and stays out for as long as we buy this way. The money comes back as rebates, and new purchases take its place.`;
  }
  if (!allRefused && a.gap > 0n) {
    if (loses) director += ` Refused claims would cost another ${usd(a.refusedMonth)} a month that does not come back, ${usd(a.refusedYear)} over twelve months.`;
    if (a.week > 0n) director += ` If every rebate came one week later, we would need ${usd(a.week)} more.`;
  }
  if (restocks) director = `These are drugs our pharmacy dispenses first and we restock later. ${director}`;
  // The sum spreads the buying over the month. One order or one bill for many days puts its whole difference out at once.
  const lump = (m: Money): string => (dollars(m) > 0n ? usd(m) : exact(m));
  const uneven =
    dollars(a.gap) === 0n || allRefused
      ? null
      : `This spreads your buying evenly. If you order or pay once a month, up to ${usd(a.gap)} more can be out at once. If once a week, up to ${lump(cashOf(plan, 100n * UNIT, WEEK))} more.`;

  // ---------- The sum, step by step ----------
  const gapLines = [...plan.drugs.map(drugSum), `${exact(a.full)} a month at full price − ${exact(a.now)} a month now = ${exact(a.gap)} a month`];
  const waitLines = [
    `${FIRST[plan.first]}, so the days are counted from the ${restocks ? 'dispense' : 'purchase'}.`,
    `${days(plan.send)} to send the claim + ${days(plan.pay)} to be paid = ${days(back)}.`,
  ];
  if (late) waitLines.push(`A late claim takes ${days(plan.lateDays)} more: ${days(back + plan.lateDays)}.`);
  if (plan.taken.includes('terms')) waitLines.push(`The box for the wholesaler’s bill is blank, so the bill is counted as paid on the day of ${restocks ? 'the restocking order' : 'purchase'}.`);
  if (restocks) waitLines.push(`${days(plan.order)} to the restocking order + ${days(plan.terms)} until the wholesaler is paid = ${days(bill)}.`);
  if (bill > 0) {
    for (const p of a.parts) {
      const who = a.parts.length > 1 || late ? `${PART_NAME[p.id]}: ` : '';
      waitLines.push(p.own > 0 ? `${who}${days(p.back)} − ${days(bill)} until the wholesaler is paid = ${days(p.own)} of your own money.` : `${who}the rebate comes by the day the wholesaler is paid, so 0 days of your own money.`);
    }
  }
  const cashLines = a.parts.map((p) => {
    const some = p.share === 100n * UNIT ? '' : ` × ${share(p.share)}`;
    return `${a.parts.length > 1 ? `${PART_NAME[p.id]}: ` : ''}${exact(a.gap)} a month${some} × ${days(p.own)} ÷ ${MONTH} = ${usd(cashOf(plan, p.share, p.own))}`;
  });
  if (cashLines.length === 0) cashLines.push('Every claim is refused, so nothing is waiting to come back.');
  if (a.parts.length > 1) cashLines.push(`Together: ${usd(a.peak)}`);
  const sum: SumStep[] = [
    { title: 'The difference in a month', lines: gapLines },
    { title: 'The days it is out', lines: waitLines },
    { title: 'The cash out at the busiest point', lines: cashLines },
  ];
  // One more week. Where every share waits all seven days, they are one line.
  const even = a.weekParts.every((p) => p.more === a.weekParts[0]!.more);
  const weekRows = even && a.weekParts.length > 0 ? [{ name: '', share: a.weekParts.reduce((s, p) => s + p.share, 0n), more: a.weekParts[0]!.more }] : a.weekParts.map((p) => ({ name: `${PART_NAME[p.id]}: `, share: p.share, more: p.more }));
  if (weekRows.length > 0 && a.gap > 0n) {
    const lines = weekRows.map((p) => `${p.name}${exact(a.gap)} a month${p.share === 100n * UNIT ? '' : ` × ${share(p.share)}`} × ${days(p.more)} ÷ ${MONTH} = ${usd(cashOf(plan, p.share, p.more))}`);
    if (weekRows.some((p) => p.more < WEEK)) lines.push(`Part of the ${WEEK} days falls before the wholesaler is paid, so fewer than ${WEEK} count.`);
    if (weekRows.length > 1) lines.push(`Together: ${usd(a.week)}`);
    sum.push({ title: 'One more week of waiting', lines });
  }
  if (loses) sum.push({ title: 'Refused for good', lines: [`${exact(a.gap)} a month × ${share(plan.refused)} = ${exact(a.refusedMonth)} a month`, `${exact(a.refusedMonth)} × 12 = ${usd(a.refusedYear)} over twelve months`] });

  // ---------- Month by month ----------
  const months: Report['months'] = {
    heads: ['Month', 'Waiting for rebates', ...(loses ? ['Refused so far', 'Both together'] : [])],
    rows: a.months.map((m) => ({
      cells: [`${m.month}`, usd(m.waiting), ...(loses ? [usd(m.refused), usd(m.waiting + m.refused)] : [])],
      level: waits && a.levelDay > m.from - 1 && a.levelDay <= m.to,
      waiting: m.waiting,
    })),
    note: `Each figure is for the last day of the month, with a month counted as ${MONTH} days from the ${restocks ? 'first dispense' : 'first purchase at full price'}.`,
  };

  const blank = (box: Plan['taken'][number], said: string): string | null => (plan.taken.includes(box) ? said : null);
  const terms = blank('terms', 'left blank, counted as 0 days') ?? days(plan.terms);
  return {
    keep: plan.drugs.length > 0 ? KEEP : null,
    label: 'Cash to have on hand while you wait',
    figure: usd(a.peak),
    under,
    costs: `These drugs cost us ${usd(a.now)} a month now and ${usd(a.full)} a month at full price.`,
    director,
    uneven,
    stats: [
      { label: 'One more week of waiting', value: dollars(a.week) > 0n ? `+${usd(a.week)}` : usd(a.week), note: 'if every rebate comes a week later' },
      { label: 'Refused, not coming back', value: usd(a.refusedMonth), note: loses ? `a month, ${usd(a.refusedYear)} over twelve months` : plan.taken.includes('refused') ? 'you left the box for refused claims blank' : 'a month' },
      { label: 'Wholesaler’s bill for a month', value: usd(a.full), note: `${usd(a.now)} now. Check your credit limit.` },
    ],
    inputs: [
      { label: 'How the drugs are bought', value: FIRST[plan.first] },
      { label: 'Cost in a month now', value: usd(a.now) },
      { label: 'Cost in a month at full price', value: usd(a.full) },
      { label: restocks ? 'Dispensing to sending the claim' : 'Buying to sending the claim', value: days(plan.send) },
      { label: 'Sending the claim to money in the bank', value: days(plan.pay) },
      ...(restocks ? [{ label: 'Dispensing to the restocking order', value: days(plan.order) }] : []),
      { label: restocks ? 'That order to paying the wholesaler' : 'Buying to paying the wholesaler', value: terms },
      { label: 'Refused for good', value: blank('refused', 'left blank, counted as 0%') ?? share(plan.refused) },
      { label: 'Paid late', value: blank('late', 'left blank, counted as 0%') ?? (late ? `${share(plan.late)}, by ${days(plan.lateDays)}` : share(plan.late)) },
    ],
    sum,
    months,
  };
}

/** Said under every sum: the lines are rounded one at a time, so two of them can miss their total by a dollar. */
export const ROUNDING = 'Each line is worked out exactly and rounded once, at its end, so a total can differ from its lines by $1.';

/** The whole report as plain text, for an email or a file. `on` is the reader's own day. `madeUp` heads it with a warning. */
export function asText(report: Report, on: string, address: string, madeUp: string | null): string {
  const widths = report.months.heads.map((h, i) => Math.max(h.length, ...report.months.rows.map((r) => r.cells[i]!.length)));
  const line = (cells: readonly string[]): string => cells.map((c, i) => (i === 0 ? c.padEnd(widths[i]!) : c.padStart(widths[i]!))).join('   ').trimEnd();
  return [
    ...(madeUp === null ? [] : [madeUp.toUpperCase(), '']),
    HEAD,
    workedOut(on, address),
    ...(report.keep === null ? [] : [report.keep]),
    '',
    `${report.label}: ${report.figure}`,
    report.under,
    '',
    report.director,
    ...(report.uneven === null ? [] : ['', report.uneven]),
    '',
    'WHAT WENT IN',
    ...report.inputs.map((i) => `${i.label}: ${i.value}`),
    '',
    'THE SUM',
    ...report.sum.flatMap((s, i) => [`${i + 1}. ${s.title}`, ...s.lines.map((l) => `   ${l}`)]),
    ROUNDING,
    '',
    'MONTH BY MONTH',
    line(report.months.heads),
    ...report.months.rows.map((r) => line(r.cells)),
    report.months.note,
    '',
    `${RESTS_ON} ${LEFT_OUT}`,
    '',
  ].join('\n');
}

/** Where the short text says it came from. */
export const PROMPT_SOURCE = 'clinx.org/tools/rebate-cash/';
/** The last line of the short text: what to write. The person can change it before they send it. */
export const PROMPT_ASK = 'Using only these figures, write a short email to our director.';

/**
 * The finished figures as a short text for an AI assistant, which then has nothing to look up or work out.
 * It holds the totals only: never a drug's name, and never a price for one drug.
 */
export function asPrompt(report: Report, on: string, madeUp: string | null): string {
  return [
    ...(madeUp === null ? [] : [`${madeUp}.`, '']),
    HEAD,
    '',
    `${report.costs} ${report.director}`,
    '',
    `This is an estimate from our clinic’s own numbers, worked out on ${on}.${report.uneven === null ? '' : ' It spreads our buying evenly over the month.'}`,
    `Source: ClinX Rebate Cash, ${PROMPT_SOURCE}`,
    '',
    PROMPT_ASK,
  ].join('\n');
}
