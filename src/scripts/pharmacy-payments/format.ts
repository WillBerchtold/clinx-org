// How the page writes money, counts, dates and differences.
import { MONEY_PARTS } from './engine/amounts';
import type { PriceUnit } from './engine/prices';

export const num = (n: number): string => n.toLocaleString('en-US');
export const plural = (n: number, one: string, many = `${one}s`): string => `${num(n)} ${n === 1 ? one : many}`;

/** Dollars and cents. An amount below zero is written with a minus sign. */
export function usd(parts: number): string {
  return (Math.round(parts / (MONEY_PARTS / 100)) / 100 || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

/** What one unit costs, in dollars: to the cent from a dollar up, to a hundredth of a cent under it. */
export function each(dollars: number): string {
  const digits = Math.abs(dollars) >= 1 ? 2 : 4;
  return dollars.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export const UNIT_WORDS: Record<PriceUnit, string> = { EA: 'each', ML: 'a milliliter', GM: 'a gram' };

/** What was paid beside the public price for the same units, in words, so no sign has to be read. */
export function against(paid: number, value: number): string {
  if (value <= 0) return '';
  const share = paid / value;
  if (share >= 2) return `${share.toFixed(1)} times`;
  const percent = Math.abs(share - 1) * 100;
  if (percent < 0.05) return 'The same';
  return `${percent.toFixed(1)}% ${share > 1 ? 'more' : 'less'}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function dayWords(day: number, year = true): string {
  const at = new Date(day * 86400000);
  return `${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]}${year ? ` ${at.getUTCFullYear()}` : ''}`;
}

/** "26 November to 23 December 2026", with a year said twice only when the two differ. */
export function periodWords(first: number, last: number): string {
  if (first === last) return dayWords(first);
  const same = new Date(first * 86400000).getUTCFullYear() === new Date(last * 86400000).getUTCFullYear();
  return `${dayWords(first, !same)} to ${dayWords(last)}`;
}

export function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const seconds = (ms: number): string => (ms < 950 ? 'under a second' : `${(ms / 1000).toFixed(1)} seconds`);
