// The public price list, read back from the text scripts/nadac-prices.mjs packs it into. The form of that
// text is described there.

export type PriceUnit = 'EA' | 'ML' | 'GM';

/** Drugs with one name, one unit and one run of prices. */
interface Run {
  name: string;
  unit: PriceUnit;
  /** The places in `days` where the price changes, first to last, and the price from there on. Null: not on the list. */
  at: number[];
  price: (number | null)[];
}

export interface PriceList {
  /** The date of each weekly list, as a day number, first to last. */
  days: number[];
  runs: Map<string, Run>;
}

/** A price is held as a whole number of hundred-thousandths of a dollar, as exact as Medicaid gives it. */
export const PRICE_PARTS = 100000;

const UNITS: Record<string, PriceUnit> = { E: 'EA', M: 'ML', G: 'GM' };

/** Days since 1 January 1970. */
export const dayNumber = (year: number, month: number, day: number): number => Date.UTC(year, month - 1, day) / 86400000;

export function readPrices(text: string): PriceList {
  const lines = text.split('\n');
  const days = (lines[0] ?? '').split(' ').map((iso) => dayNumber(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), Number(iso.slice(8, 10))));
  const runs = new Map<string, Run>();
  let name = '';
  for (let i = 1; i < lines.length; i++) {
    const [own = '', unit = '', changes = '', codes = ''] = lines[i]!.split('|');
    if (own) name = own;
    const run: Run = { name, unit: UNITS[unit]!, at: [], price: [] };
    let at = 0;
    let price = 0;
    for (const change of changes.split(' ')) {
      const comma = change.indexOf(',');
      at += parseInt(comma === -1 ? change : change.slice(0, comma), 36);
      if (comma !== -1) price += parseInt(change.slice(comma + 1), 36);
      run.at.push(at);
      run.price.push(comma === -1 ? null : price);
    }
    let code = 0;
    for (const step of codes.split(' ')) {
      code += parseInt(step, 36);
      runs.set(String(code).padStart(11, '0'), run);
    }
  }
  return { days, runs };
}

/** Which weekly list was in force on a day: the last one dated that day or before. -1 before the first list. */
export function listOn(list: PriceList, day: number): number {
  let low = 0;
  let high = list.days.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (list.days[middle]! <= day) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

/** The price of a drug on one weekly list, or null when the drug is not on it. */
export function priceAt(run: Run, at: number): number | null {
  let found: number | null = null;
  for (let i = 0; i < run.at.length && run.at[i]! <= at; i++) found = run.price[i]!;
  return found;
}

export type { Run };
