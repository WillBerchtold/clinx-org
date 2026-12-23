/**
 * The words around the numbers of Sliding Fee. The answer beside the boxes and the printed sheet are made
 * from the same report, so they cannot say different things. Nothing here says that a family qualifies: it
 * says which class of the clinic's own schedule holds the income that was typed.
 */
import { FEDERAL_ENDS, limitText, type Clinic } from './clinic';
import { MIXED_UP, PLACE_NAME, TIMES, classAt, guideline, mixedUp, mostAt, nearLimit, percentTenths, quotient, yearly, type Family, type MixUp, type Often, type Place, type YearChoice, type YearTable } from './engine';

/** Dollars, with cents when there are any: "$1,240" and "$1,240.50". */
export function usd(cents: bigint): string {
  const part = cents % 100n;
  return `$${(cents / 100n).toLocaleString('en-US')}${part === 0n ? '' : `.${part.toString().padStart(2, '0')}`}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "2026-03-01" as "1 March 2026", the way the site writes a day. */
export const day = (iso: string): string => `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

/** How often, as the choice reads. The first letters differ, so one key picks each. */
export const OFTEN_CHOICE: Record<Often, string> = { week: 'Weekly', 'two-weeks': 'Every two weeks', 'twice-month': 'Twice a month', month: 'Monthly', year: 'Yearly' };
const OFTEN_IN_LINE: Record<Often, string> = { week: 'weekly', 'two-weeks': 'every two weeks', 'twice-month': 'twice a month', month: 'monthly', year: 'yearly' };

/** "26 × $1,240 = $32,240 a year": one income's sum. */
export const incomeSum = (amount: bigint, often: Often): string => (often === 'year' ? `${usd(amount)} a year` : `${TIMES[often]} × ${usd(amount)} = ${usd(yearly(amount, often))} a year`);

/** Under this a pay for one or two weeks, or half a month, may be the rate for an hour. In cents. */
const HOURLY_UNDER = 10_000n;

/** The slip to look for in one pay, for the line under it. Null for a pay with none. */
export function payNote(amount: bigint, often: Often): string | null {
  if (amount === 0n || often === 'month') return null;
  if (often === 'year') return 'This should cover a whole year. A year-to-date total does not.';
  if (amount < HOURLY_UNDER) return 'Is this an hourly rate? Type the rate times the hours in the pay period.';
  const other = MIXED_UP[often];
  if (other === undefined) return null;
  const how = often === 'two-weeks' ? 'Paid on two set dates a month, such as the 1st and the 15th?' : 'Paid on the same weekday, two weeks apart?';
  return `${how} Then it is ${OFTEN_IN_LINE[other]}: ${TIMES[other]} × ${usd(amount)} = ${usd(yearly(amount, other))}.`;
}

const inFamily = (people: number): string => (people === 1 ? '1 person' : `${people} people`);
const placeIn = (place: Place): string => (place === 'states' ? `the ${PLACE_NAME.states}` : PLACE_NAME[place]);

/** The guideline and, past the printed table, how it was reached. */
export function guidelineLine(table: YearTable, place: Place, people: number): string {
  const { figures, more } = table.places[place];
  const line = usd(guideline(table, place, people));
  const extra = people - figures.length;
  if (extra <= 0) return line;
  return `${usd(BigInt(figures.at(-1)!) * 100n)} for ${figures.length} people + ${extra} × ${usd(BigInt(more) * 100n)} = ${line}`;
}

/** The percent as it is read out. An income a dollar past a limit, or past 100% or 200%, is not shown as being on it. */
export function percentText(total: bigint, line: bigint, limits: readonly bigint[]): string {
  const tenths = percentTenths(total, line);
  const exact = total * 1000n === tenths * line;
  const text = `${(tenths / 10n).toLocaleString('en-US')}${exact && tenths % 10n === 0n ? '' : `.${tenths % 10n}`}%`;
  if (exact || ![...limits, ...FEDERAL_ENDS].includes(tenths)) return text;
  return `${total * 1000n > tenths * line ? 'Just over' : 'Just under'} ${limitText(tenths)}%`;
}

export interface Rung {
  name: string;
  /** "Up to 125%" */
  limit: string;
  /** The yearly income it takes in, for this family. */
  range: string;
  pays: string;
  here: boolean;
}
/** Something to check before the answer is used: an amber box above the schedule. */
export interface Doubt {
  title: string;
  say: string;
  /** Settled the other way, it gives another class. */
  turns: boolean;
}
export interface Report {
  percent: string;
  /** What the percent is of. */
  under: string;
  year: number;
  /** The class of the clinic's schedule, or null without one. */
  found: { name: string; pays: string } | null;
  ladder: readonly Rung[] | null;
  /** What to check, the ones that would change the class first. */
  doubts: readonly Doubt[];
  /** The sum, line by line, for a person to redo by hand. */
  incomes: readonly { label: string; sum: string }[];
  total: string;
  guideline: { label: string; sum: string };
  divide: string;
}

export const ROUNDING = 'The percent is rounded to one decimal for reading. The class is found from the exact amounts, before any rounding.';
const listed = (names: readonly string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}`);

/**
 * One box for the two ways of pay that get mixed up. For each of them it names the pays that change the class
 * by themselves; when none does and all of them together do, it names them all.
 */
function mixedDoubt(family: Family, at: number, classOf: (total: bigint) => number, nameAt: (i: number) => string): Doubt | null {
  const { alone, together } = mixedUp(family);
  const turning = (all: readonly MixUp[]): { mix: MixUp; then: number }[] => all.map((mix) => ({ mix, then: classOf(mix.total) })).filter((m) => m.then !== at);
  const line = (names: readonly string[], { often, as }: MixUp, then: number, which: string): string => `${listed(names)} ${names.length === 1 ? 'is' : 'are'} counted as paid ${OFTEN_IN_LINE[often]}. If ${which} paid ${OFTEN_IN_LINE[as]}, the class is ${nameAt(then)}, not ${nameAt(at)}.`;
  const single = turning(alone);
  const lines = [...new Set([...alone, ...together].map((m) => m.often))].flatMap((often) => {
    const own = single.filter((m) => m.mix.often === often);
    if (own.length === 0) return turning(together).filter((m) => m.mix.often === often).map(({ mix, then }) => line(mix.incomes.map((i) => i.label), mix, then, 'all of them are'));
    // Two pays that lead to the same class share a sentence.
    return [...new Set(own.map((m) => m.then))].map((then) => {
      const names = own.filter((m) => m.then === then).flatMap((m) => m.mix.incomes.map((i) => i.label));
      return line(names, own[0]!.mix, then, names.length === 1 ? 'it is' : 'one of them is');
    });
  });
  return lines.length === 0 ? null : { title: 'Every two weeks, or twice a month?', say: `${lines.join(' ')} Check the dates on the pay stubs.`, turns: true };
}

export const DECIDES = 'This sheet shows a sum. The clinic decides the discount under its own policy.';

export interface Around {
  /** The invented clinic is open: it has no file to differ from. */
  example?: boolean;
  /** What is in doubt about the year, from yearDoubt(). */
  year?: string | null;
  /** The newest table held, when an older one is in use. */
  newer?: YearTable | undefined;
}

export function reportOf(family: Family, table: YearTable, clinic: Clinic | null, around: Around = {}): Report {
  const { total, people, place } = family;
  const line = guideline(table, place, people);
  const limits = clinic?.classes.map((k) => k.upTo) ?? [];
  const classes = clinic ? [...clinic.classes, clinic.above] : [];
  const at = classAt(total, line, limits);
  const nameAt = (i: number): string => classes[i]!.name;

  const percent = percentText(total, line, limits);
  const { digits, cut } = quotient(total, line);
  const ratio = `${(digits / 10_000n).toLocaleString('en-US')}.${(digits % 10_000n).toString().padStart(4, '0')}${cut ? '…' : ''}`;

  const near = clinic ? nearLimit(total, line, limits) : null;
  let nearSay: Doubt | null = null;
  if (near) {
    const limit = `${limitText(limits[near.at]!)}%`;
    const next = nameAt(near.at + 1);
    nearSay =
      near.side === 'on'
        ? { title: 'Right on a limit', say: `${limit} is where ${nameAt(near.at)} ends, and one cent more a year is ${next}.`, turns: false }
        : { title: 'Close to a limit', say: `The income is ${near.gap === 0n ? 'less than a cent' : usd(near.gap)} a year ${near.side} ${limit}, where ${nameAt(near.at)} ends and ${next} begins. Check the pay stubs once more.`, turns: false };
  }

  let placeSay: Doubt | null = null;
  if (clinic && !around.example && clinic.place !== place) {
    const there = classAt(total, guideline(table, clinic.place, people), limits);
    placeSay = { title: 'Check the place', say: `Your clinic’s file says ${placeIn(clinic.place)}.${there === at ? '' : ` With those guidelines the class is ${nameAt(there)}, not ${nameAt(at)}.`}`, turns: there !== at };
  }
  const yearSays: Doubt | null = around.year ? { title: 'Check the year', say: around.year, turns: clinic !== null && around.newer !== undefined && classAt(total, guideline(around.newer, place, people), limits) !== at } : null;
  const mixed = clinic ? mixedDoubt(family, at, (other) => classAt(other, line, limits), nameAt) : null;
  // The sort keeps this order among those that change the class, and among those that may not.
  const doubts = [placeSay, mixed, yearSays, nearSay].filter((d) => d !== null).sort((a, b) => Number(b.turns) - Number(a.turns));

  return {
    percent,
    under: `${usd(total)} a year for ${inFamily(people)}. The ${table.year} guideline for ${placeIn(place)} is ${usd(line)}.`,
    year: table.year,
    found: clinic ? { name: nameAt(at), pays: classes[at]!.pays } : null,
    ladder: clinic
      ? classes.map((k, i) => {
          const from = i === 0 ? null : mostAt(line, limits[i - 1]!);
          const limit = limits[i];
          return {
            name: k.name,
            limit: limit === undefined ? `Over ${limitText(limits.at(-1)!)}%` : `Up to ${limitText(limit)}%`,
            range: limit === undefined ? `Over ${usd(from!)}` : `Up to ${usd(mostAt(line, limit))}`,
            pays: k.pays,
            here: i === at,
          };
        })
      : null,
    doubts,
    incomes: family.incomes.map((i) => ({ label: `${i.label}${i.often === 'year' ? '' : `, ${OFTEN_IN_LINE[i.often]}`}`, sum: incomeSum(i.amount, i.often) })),
    total: `${usd(total)} a year`,
    guideline: { label: `${table.year} guideline, ${inFamily(people)}, ${PLACE_NAME[place]}`, sum: guidelineLine(table, place, people) },
    divide: `${usd(total)} ÷ ${usd(line)} = ${ratio}, or ${percent.replace(/^J/, 'j')}`,
  };
}

/** Rows left empty, said under the answer so that none is dropped in silence. */
export const emptySay = (empty: number): string | null => (empty === 0 ? null : empty === 1 ? 'One income line is empty and is not counted.' : `${empty} income lines are empty and are not counted.`);

/**
 * Said when the calendar is past the newest year this page holds. The 2026 table came out on 15 January, so in
 * January the year before is often still the newest there is. A box on every family then would teach people to
 * skip the boxes: it is a plain line until the end of January, and a box from 1 February.
 */
export function behindSay(today: string, held: readonly number[]): { say: string; plain: boolean } | null {
  const [now, newest] = [Number(today.slice(0, 4)), Math.max(...held)];
  if (now <= newest) return null;
  return { say: `It is ${now}, and this page still holds the ${newest} guidelines. New ones may be out.`, plain: now === newest + 1 && today.slice(5, 7) === '01' };
}

/**
 * Why the guidelines in use may be old ones: the file has no day for a newer year this page holds, or the
 * page itself is behind. Shown above the schedule and printed on the sheet in the same words.
 */
export function yearDoubt(choice: YearChoice, clinic: Clinic | null, today: string, held: readonly number[]): string | null {
  if (choice.kind === 'too-early') return null;
  const lines: string[] = [];
  if (clinic && choice.waiting?.from === null) lines.push(`The ${choice.waiting.year} guidelines are out. Your file has no start day for them, so this page keeps to ${choice.year}. Add the day under “Change the schedule”.`);
  const behind = behindSay(today, held);
  if (behind && !behind.plain) lines.push(behind.say);
  return lines.length === 0 ? null : lines.join(' ');
}

/** Which year is used and why, for the line under the answer. */
export function yearSay(choice: YearChoice, table: YearTable, clinic: Clinic | null): readonly string[] {
  if (choice.kind === 'too-early') {
    return [`Your file says your clinic starts using the ${choice.year} guidelines on ${day(choice.from)}. This page does not hold the ones before them, so it gives no answer until then.`];
  }
  const lines = [`Uses the ${table.year} federal poverty guidelines, ${table.citation}, published ${day(table.published)}.`];
  if (clinic && choice.since !== null) lines.push(`Your clinic has used them since ${day(choice.since)}.`);
  if (clinic && choice.since === null) lines.push('Your file does not say from which day your clinic uses them.');
  if (clinic && choice.waiting && choice.waiting.from !== null) lines.push(`Your clinic starts using the ${choice.waiting.year} guidelines on ${day(choice.waiting.from)}.`);
  return lines;
}
