// Amounts, quantities and dates, read from the text of a cell.
import { dayNumber } from './prices';

/** Money is added up in whole ten-thousandths of a dollar, so a long column adds to the same figure in any order. */
export const MONEY_PARTS = 10000;

const NUMBER = /^(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?$/;

/**
 * A number as people and systems write one: 1,234.50, $12, -3, (3.00) and 3.00- for less than nothing,
 * and Excel's accounting form, with the dollar sign outside: $(3.00), and $ - for zero. Null for anything else. An empty cell is the caller's to tell apart: an empty cell is not a zero.
 */
export function readNumber(raw: string): number | null {
  let text = raw.trim().replace(/^\$\s*(?=\()/, '');
  if (/^\$\s*-$/.test(text)) return 0;
  let sign = 1;
  if (/^\(.*\)$/.test(text)) {
    sign = -1;
    text = text.slice(1, -1).trim();
  }
  const lead = /^([-+\u2212]?)\s*\$?\s*([-+\u2212]?)/.exec(text)!;
  text = text.slice(lead[0].length);
  for (const mark of [lead[1], lead[2]]) if (mark === '-' || mark === '\u2212') sign = -sign;
  if (/\d-$/.test(text)) {
    sign = -sign;
    text = text.slice(0, -1);
  }
  text = text.replace(/\s*USD$/i, '').trim();
  // A workbook can store a very small or very large number with a power of ten.
  if (/^\d(?:\.\d+)?E[-+]?\d+$/i.test(text)) return sign * Number(text);
  if (!NUMBER.test(text) || !/\d/.test(text)) return null;
  const value = Number(text.replaceAll(',', ''));
  return value === 0 ? 0 : sign * value;
}

export const money = (value: number): number => Math.round(value * MONEY_PARTS);

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function real(year: number, month: number, day: number): number | null {
  if (year < 100) year += 2000;
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const at = dayNumber(year, month, day);
  return new Date(at * 86400000).getUTCDate() === day ? at : null;
}

/**
 * A date as a day number. `stored` is true for a cell a workbook keeps as a date, which is a count of
 * days; `from1904` for the workbooks that count from 1904. Five digits from 40000 to 59999 are that count
 * too, left as a number when the file was saved (July 2009 to April 2064). In a text the month comes first,
 * the American way. A time after the date is left off.
 */
export function readDate(raw: string, stored: boolean, from1904: boolean): number | null {
  const text = raw.trim();
  if ((stored && /^\d+(?:\.\d+)?$/.test(text)) || /^[45]\d{4}(?:\.\d+)?$/.test(text)) {
    const day = Math.floor(Number(text)) + (from1904 ? 1462 : 0) - 25569;
    return day > -25569 && day < 60000 ? day : null;
  }
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(text);
  if (m) return real(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:[T ].*)?$/.exec(text);
  if (m) return real(Number(m[3]), Number(m[1]), Number(m[2]));
  m = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  if (m) return real(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[- ]([a-z]{3})[a-z]*\.?,?[- ](\d{4}|\d{2})$/i.exec(text);
  if (m) return real(Number(m[3]), MONTHS.indexOf(m[2]!.toLowerCase()) + 1, Number(m[1]));
  m = /^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/i.exec(text);
  if (m) return real(Number(m[3]), MONTHS.indexOf(m[1]!.toLowerCase()) + 1, Number(m[2]));
  return null;
}

/** The unit a file names, in the three units the public list uses. Null when the word is not one of them. */
export function readUnit(raw: string): 'EA' | 'ML' | 'GM' | null {
  const word = raw.trim().toLowerCase().replace(/[^a-z]/g, '');
  if (/^(?:ea|each|tab|tabs|tablet|tablets|cap|caps|capsule|capsules|un|unit|units|ct|count)$/.test(word)) return 'EA';
  if (/^(?:ml|mls|milliliter|milliliters|millilitre|millilitres|cc)$/.test(word)) return 'ML';
  if (/^(?:gm|gms|g|gr|gram|grams)$/.test(word)) return 'GM';
  return null;
}
