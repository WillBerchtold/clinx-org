/**
 * The arithmetic of Sliding Fee: a family's yearly income as a percent of the federal poverty guideline,
 * and which of the clinic's own discount classes that is.
 *
 * Every amount is a whole number of cents and every limit a whole number of tenths of a percent, held as
 * BigInt, so nothing is ever rounded on the way. A class is found by multiplying both sides out and
 * comparing whole numbers; the percent shown is rounded only once, at the end, for reading.
 */

export type Place = 'states' | 'alaska' | 'hawaii';
export const PLACES = ['states', 'alaska', 'hawaii'] as const;
export const PLACE_NAME: Record<Place, string> = { states: '48 states and DC', alaska: 'Alaska', hawaii: 'Hawaii' };

/** One year's guidelines, as src/data/poverty-guidelines/<year>.json holds them. Whole dollars a year. */
export interface YearTable {
  year: number;
  citation: string;
  published: string;
  places: Record<Place, { figures: readonly number[]; more: number }>;
}

export type Often = 'week' | 'two-weeks' | 'twice-month' | 'month' | 'year';
/** How many times a year each is paid. Every two weeks and twice a month are the two that get mixed up. */
export const TIMES: Record<Often, bigint> = { week: 52n, 'two-weeks': 26n, 'twice-month': 24n, month: 12n, year: 1n };
export const isOften = (value: string): value is Often => Object.hasOwn(TIMES, value);
/** The one each of the two is mistaken for. */
export const MIXED_UP: Partial<Record<Often, Often>> = { 'two-weeks': 'twice-month', 'twice-month': 'two-weeks' };

export const MOST_INCOMES = 10;
export const MOST_PEOPLE = 99;
/** One amount stays under $100 million, far past any pay stub. */
const MOST_CENTS = 10_000_000_000n;
/** A percent is near a limit when it is this close, in tenths of a percent. */
export const NEAR = 20n;

export type Read<T> = { kind: 'ok'; value: T } | { kind: 'blank' } | { kind: 'bad'; say: string };
const bad = (say: string): { kind: 'bad'; say: string } => ({ kind: 'bad', say });

/** Dollars and cents as typed, in cents: "1,240.50", "$1240.5" and "1 240.50" are the same amount. */
export function readAmount(typed: string): Read<bigint> {
  const text = typed.trim().replace(/^\$\s*/, '');
  if (text === '') return { kind: 'blank' };
  if (/^[-−–(]/.test(text)) return bad('Type 0 or more. How a loss counts is for your clinic’s own policy.');
  const plain = /^\d{1,3}(?:([, ])\d{3})(?:\1\d{3})*(?:\.\d*)?$/.test(text) ? text.replace(/[, ]/g, '') : text;
  const parts = /^(\d*)(?:\.(\d*))?$/.exec(plain);
  if (!parts || !/\d/.test(plain)) return bad(/^[\d., ]+$/.test(text) ? 'Check the comma or the point. Type 1,240.50 or 1240.50.' : 'Type a number, such as 1,240 or 1,240.50.');
  const cents = parts[2] ?? '';
  if (cents.length > 2) return bad('Type dollars and cents, such as 1,240.50.');
  const value = BigInt(parts[1] || '0') * 100n + BigInt(cents.padEnd(2, '0'));
  return value < MOST_CENTS ? { kind: 'ok', value } : bad('Type an amount under $100,000,000.');
}

export function readPeople(typed: string): Read<number> {
  const text = typed.trim();
  if (text === '') return { kind: 'blank' };
  if (!/^\d+$/.test(text) || Number(text) === 0) return bad('Type a whole number, 1 or more.');
  return Number(text) <= MOST_PEOPLE ? { kind: 'ok', value: Number(text) } : bad(`Type ${MOST_PEOPLE} or fewer.`);
}

/** A limit in percent of the guideline, in tenths: "125" and "125%" are 1250. */
export function readLimit(typed: string): Read<bigint> {
  const text = typed.trim().replace(/\s*%$/, '');
  if (text === '') return { kind: 'blank' };
  const parts = /^(\d{1,4})(?:\.(\d))?$/.exec(text);
  const value = parts ? BigInt(parts[1]!) * 10n + BigInt(parts[2] ?? '0') : 0n;
  return value > 0n && value <= 10_000n ? { kind: 'ok', value } : bad('Type a percent from 1 to 1000, with one decimal at most.');
}

/** The guideline for a family, in cents. Past 8 people the notice adds one amount for each person more. */
export function guideline(table: YearTable, place: Place, people: number): bigint {
  const { figures, more } = table.places[place];
  const printed = figures[Math.min(people, figures.length) - 1];
  if (printed === undefined) throw new Error(`no guideline for a family of ${people}`);
  return BigInt(printed + Math.max(0, people - figures.length) * more) * 100n;
}

export const yearly = (cents: bigint, often: Often): bigint => cents * TIMES[often];

/** The percent in tenths, half a tenth rounded up. For reading only: no class is chosen by it. */
export const percentTenths = (total: bigint, line: bigint): bigint => (2000n * total + line) / (2n * line);
/** The total over the guideline to four decimals, cut and not rounded, and whether anything was cut. */
export function quotient(total: bigint, line: bigint): { digits: bigint; cut: boolean } {
  return { digits: (10_000n * total) / line, cut: (10_000n * total) % line !== 0n };
}

/** At or below a limit of so many tenths of a percent. Both sides are multiplied out, so this is exact. */
export const within = (total: bigint, line: bigint, limit: bigint): boolean => total * 1000n <= limit * line;
/** The largest yearly income, in cents, that is still at or below a limit. */
export const mostAt = (line: bigint, limit: bigint): bigint => (limit * line) / 1000n;

/** Which class an income falls in: the first whose limit it does not pass. One past the last means above them all. */
export function classAt(total: bigint, line: bigint, limits: readonly bigint[]): number {
  const at = limits.findIndex((limit) => within(total, line, limit));
  return at < 0 ? limits.length : at;
}

export interface Near {
  /** Which limit, by its place in the list. */
  at: number;
  side: 'on' | 'under' | 'over';
  /** Yearly dollars between the income and the limit, in cents. */
  gap: bigint;
}
/** The nearest limit, when the income is within two points of it on either side. */
export function nearLimit(total: bigint, line: bigint, limits: readonly bigint[]): Near | null {
  let found: { at: number; far: bigint } | null = null;
  limits.forEach((limit, at) => {
    const apart = total * 1000n - limit * line;
    const far = apart < 0n ? -apart : apart;
    if (far <= NEAR * line && (found === null || far < found.far)) found = { at, far };
  });
  const near = found as { at: number; far: bigint } | null;
  if (!near) return null;
  const most = mostAt(line, limits[near.at]!);
  if (near.far === 0n) return { at: near.at, side: 'on', gap: 0n };
  return total <= most ? { at: near.at, side: 'under', gap: most - total } : { at: near.at, side: 'over', gap: total - most };
}

// ---------- The family, as typed ----------

export interface IncomeBoxes {
  id: number;
  label: string;
  amount: string;
  often: string;
}
export interface Income {
  id: number;
  label: string;
  amount: bigint;
  often: Often;
  /** The amount times the pay days of a year. */
  year: bigint;
}
export interface Family {
  people: number;
  place: Place;
  incomes: readonly Income[];
  total: bigint;
}
export interface Note {
  box: string;
  say: string;
}
export interface Reading {
  family: Family | null;
  /** Boxes that hold something the page cannot use, with what to do. */
  wrong: readonly Note[];
  /** What the answer still waits for. */
  needed: readonly Note[];
  /** Rows with nothing in them, which are not counted. */
  empty: number;
}

export const incomeBox = (id: number, cell: 'label' | 'amount' | 'often'): string => `sf-${cell}-${id}`;
export const incomeName = (label: string, i: number): string => label.trim() || `Income ${i + 1}`;

/**
 * Reads the boxes. A row with nothing in it is left out. A family with no income at all is a 0 that
 * somebody typed: a blank is not a zero.
 */
export function readFamily(boxes: { people: string; place: Place; incomes: readonly IncomeBoxes[] }): Reading {
  const wrong: Note[] = [];
  const needed: Note[] = [];
  const people = readPeople(boxes.people);
  if (people.kind === 'bad') wrong.push({ box: 'sf-people', say: people.say });
  if (people.kind === 'blank') needed.push({ box: 'sf-people', say: 'How many people are in the family' });
  const incomes: Income[] = [];
  let open = false;
  let empty = 0;
  boxes.incomes.forEach((row, i) => {
    const name = incomeName(row.label, i);
    const amount = readAmount(row.amount);
    if (amount.kind === 'bad') wrong.push({ box: incomeBox(row.id, 'amount'), say: amount.say });
    if (amount.kind === 'blank' && (row.label.trim() !== '' || row.often !== '')) {
      open = true;
      needed.push({ box: incomeBox(row.id, 'amount'), say: `${name}: the amount` });
    } else if (amount.kind === 'blank') empty++;
    if (amount.kind !== 'ok') return;
    // Nothing is nothing however often it is paid.
    const often = isOften(row.often) ? row.often : amount.value === 0n ? 'year' : null;
    if (often === null) needed.push({ box: incomeBox(row.id, 'often'), say: `${name}: how often it is paid` });
    else incomes.push({ id: row.id, label: name, amount: amount.value, often, year: yearly(amount.value, often) });
  });
  if (incomes.length === 0 && !open && wrong.every((w) => w.box === 'sf-people') && needed.every((n) => n.box === 'sf-people')) {
    needed.push({ box: incomeBox(boxes.incomes[0]?.id ?? 1, 'amount'), say: 'The family’s income, or 0 if there is none' });
  }
  const family = people.kind === 'ok' && wrong.length === 0 && needed.length === 0 ? { people: people.value, place: boxes.place, incomes, total: incomes.reduce((sum, i) => sum + i.year, 0n) } : null;
  return { family, wrong, needed, empty };
}

/** Pays read the other way round, 24 times a year for 26 or 26 for 24, and what the family's income then is. */
export interface MixUp {
  incomes: readonly Income[];
  often: Often;
  as: Often;
  total: bigint;
}
/**
 * Every pay read the other way round by itself, and all pays of one kind read the other way round together.
 * That is enough for any number of them: the more pays of one kind are changed the further the income moves,
 * all one way, so when some of them would change the class, all of them do; and pays changed in both
 * directions move it less than the pays of one direction alone.
 */
export function mixedUp(family: Family): { alone: readonly MixUp[]; together: readonly MixUp[] } {
  const swap = (incomes: readonly Income[], often: Often, as: Often): MixUp => ({ incomes, often, as, total: incomes.reduce((sum, i) => sum - i.year + yearly(i.amount, as), family.total) });
  const paid = family.incomes.filter((i) => i.amount > 0n);
  const kinds = (Object.entries(MIXED_UP) as [Often, Often][]).map(([often, as]) => ({ often, as, of: paid.filter((i) => i.often === often) }));
  return {
    alone: kinds.flatMap(({ often, as, of }) => of.map((income) => swap([income], often, as))),
    together: kinds.filter(({ of }) => of.length > 1).map(({ often, as, of }) => swap(of, often, as)),
  };
}

// ---------- Which year's guidelines ----------

export type YearChoice = { kind: 'use'; year: number; since: string | null; waiting: { year: number; from: string | null } | null } | { kind: 'too-early'; year: number; from: string };

/**
 * The year a clinic is on. The clinic's file says from which day it uses each year's guidelines, and that
 * decides. Without a day the newest year held is used, unless the file has a day for an older one: then the
 * clinic has not said it changed over, and the page does not change over for it.
 * Days are "2026-03-01", so they compare as text.
 */
export function chooseYear(held: readonly number[], days: Readonly<Record<string, string>>, today: string): YearChoice {
  const years = [...held].sort((a, b) => b - a);
  const newest = years[0];
  if (newest === undefined) throw new Error('no year of guidelines is held');
  let waiting: { year: number; from: string | null } | null = null;
  for (const year of years) {
    const from = days[String(year)];
    if (from !== undefined && from <= today) return { kind: 'use', year, since: from, waiting };
    waiting ??= { year, from: from ?? null };
  }
  // No year held has begun. A year without a day, older than one that is still to come, is the year in use now.
  const begun = years.find((year) => days[String(year)] === undefined);
  if (begun === undefined) return { kind: 'too-early', year: years.at(-1)!, from: days[String(years.at(-1)!)]! };
  return { kind: 'use', year: begun, since: null, waiting: begun === newest ? null : { year: newest, from: days[String(newest)] ?? null } };
}
