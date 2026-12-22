import { formatUsd, sumCents, type Cents } from './money';

/**
 * Pure helpers for the drug pages: reading a claims cell, adding, and the five largest amounts. The page script
 * (src/scripts/rows-sum.ts) and the tests use the same functions.
 *
 * The small-number rule: a claim count of 1 to 5 is never held here. A row whose count is left out has no number
 * at all, and every such row has the same sort value.
 */

/** What a row's claims cell is. `count`: a number (0 or 6 and more). `fewer_than_6` and `beside_small`: no number. */
export type ClaimsStatus = 'count' | 'fewer_than_6' | 'beside_small';

/**
 * Sort value of every row whose count is left out. It sits between 0 and 6 and is not a whole number, so it
 * is never read as a count of 1 to 5 and is the same for every such row.
 */
export const LEFT_OUT_SORT = '0.5';

/** Words for a count that is left out. */
export const CLAIMS_WORDS: Record<Exclude<ClaimsStatus, 'count'>, string> = {
  fewer_than_6: 'fewer than 6',
  beside_small: 'not shown',
};

/** The value a row sorts by in the claims order. A left-out count gets LEFT_OUT_SORT, whatever it was. */
export function claimsSortValue(status: ClaimsStatus, claims: number | null): string {
  if (status !== 'count') return LEFT_OUT_SORT;
  if (claims === null || !Number.isInteger(claims) || claims < 0 || (claims >= 1 && claims <= 5)) throw new RangeError(`A shown claim count must be 0 or 6 or more, not ${claims}`);
  return String(claims);
}

// ---------------------------------------------------------------------------
// Adding amounts. Whole cents, as integers: no floating-point amount of money anywhere.

/** Amounts as the filer printed them: whole dollars (no decimal point anywhere) or cents. */
export type AmountScale = 0 | 2;

export function amountScale(amountsAsFiled: readonly string[]): AmountScale {
  return amountsAsFiled.every((a) => !a.includes('.')) ? 0 : 2;
}

/** Whole cents as dollars, at the scale the filer printed: `$1,234.50`, or `$1,234` for a filer of whole dollars. */
export function formatAtScale(cents: Cents, scale: AmountScale): string {
  const text = formatUsd(cents);
  return scale === 0 && cents % 100 === 0 ? text.replace(/\.00$/, '') : text;
}

/** The sum of whole-cent amounts, exact. */
export function addCents(values: readonly Cents[]): Cents {
  return sumCents(values);
}

/** The `count` rows with the largest amounts, largest first. Equal amounts keep the order they were filed in. */
export function largestBy<T extends { amountCents: Cents }>(rows: readonly T[], count: number): T[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => b.row.amountCents - a.row.amountCents || a.index - b.index)
    .slice(0, count)
    .map((x) => x.row);
}
