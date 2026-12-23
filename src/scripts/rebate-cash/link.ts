/**
 * The link that fills the boxes of Rebate Cash.
 *
 * In plain words: everything the boxes hold can be written after the # of the page's address, as
 * "#v1&way=total&total-now=20000&...". A browser does not send that part to a server. The answer an AI
 * assistant gives ends in such a link, so a person can open the page with the same numbers in the boxes and
 * check them. linkTo writes it and boxesFrom reads it.
 *
 * What a link says is not trusted: every value is held to the shape of its box before it is handed on, a
 * drug's name is cut down to letters, digits and a few marks, and a value that does not fit leaves its box
 * alone. The names of the keys are the names of the page's boxes.
 */
import { MOST_DAYS, MOST_DRUGS, UNIT, readAmount, readDays, readShare, type Boxes, type Read } from './engine';

/** What a link starts with, after the #. Another number here would be another way of writing it. */
export const VERSION = 'v1';
/** The longest part after the # that is read. */
export const MOST_LINK = 8_000;
export const MOST_NAME = 40;

export interface LinkDrug {
  name: string;
  packages: string;
  now: string;
  full: string;
}
/** The boxes a link fills, each as the text to put in it. '' is a blank box. */
export interface LinkBoxes extends Omit<Boxes, 'drugs' | 'pay'> {
  drugs: readonly LinkDrug[];
  /** null when the link does not say: the page then keeps the number it has filled in itself. */
  pay: string | null;
}
export interface Filled extends LinkBoxes {
  /** The keys of values that did not fit their box, each once. */
  skipped: readonly string[];
}

const AMOUNT = /^\d{1,12}(?:\.\d{1,4})?$/;
const isAmount = (text: string): boolean => AMOUNT.test(text);
const isDays = (text: string): boolean => /^\d{1,3}$/.test(text) && Number(text) <= MOST_DAYS;
const isShare = (text: string): boolean => /^\d{1,3}(?:\.\d{1,4})?$/.test(text) && Number(text) <= 100;

/** A drug's name with only the characters a link may carry: accents off, the rest dropped, 40 characters at most. */
export function cleanName(typed: string): string {
  return typed
    .normalize('NFD')
    .replace(/\s+/g, ' ')
    .replace(/[^A-Za-z0-9 .,\-/()]/g, '')
    .replace(/ {2,}/g, ' ')
    .trim()
    .slice(0, MOST_NAME)
    .trim();
}

/** The boxes a link fills, or null when the part after the # is not such a link. It never throws. */
export function boxesFrom(hash: string): Filled | null {
  const text = hash.replace(/^#/, '');
  if (!text.startsWith(`${VERSION}&`) || text.length > MOST_LINK) return null;
  const params = new URLSearchParams(text.slice(VERSION.length + 1));
  const skipped = new Set<string>();
  const take = (key: string, fits: (text: string) => boolean): string => {
    const value = params.get(key) ?? '';
    if (value === '' || fits(value)) return value;
    skipped.add(key);
    return '';
  };
  const oneOf = <T extends string>(key: string, choices: readonly T[], otherwise: T): T => {
    const value = take(key, (t) => (choices as readonly string[]).includes(t));
    return value === '' ? otherwise : (value as T);
  };

  const rows = params.getAll('drug');
  if (rows.length > MOST_DRUGS) skipped.add('drug');
  const drugs = rows.slice(0, MOST_DRUGS).map((row): LinkDrug => {
    const [packages = '', now = '', full = '', ...name] = row.split('_');
    const cell = (value: string): string => {
      if (value === '' || isAmount(value)) return value;
      skipped.add('drug');
      return '';
    };
    return { name: cleanName(name.join(' ')), packages: cell(packages), now: cell(now), full: cell(full) };
  });

  return {
    way: oneOf('way', ['total', 'drugs'], drugs.length > 0 ? 'drugs' : 'total'),
    totalNow: take('total-now', isAmount),
    totalFull: take('total-full', isAmount),
    drugs: drugs.filter((d) => d.name !== '' || d.packages !== '' || d.now !== '' || d.full !== ''),
    first: oneOf('first', ['buy', 'dispense'], 'buy'),
    send: take('send', isDays),
    claim: take('claim', isDays),
    order: take('order', isDays),
    pay: take('pay', isDays) || null,
    terms: take('terms', isDays),
    refused: take('refused', isShare),
    late: take('late', isShare),
    lateDays: take('late-days', isDays),
    skipped: [...skipped],
  };
}

/** A number as a link writes it: no commas, and only the decimals it has. The value is in UNITs. */
function plain(value: bigint): string {
  const part = (value % UNIT).toString().padStart(4, '0').replace(/0+$/, '');
  return part === '' ? `${value / UNIT}` : `${value / UNIT}.${part}`;
}
const amountText = (typed: string, how: (t: string) => Read = readAmount): string => {
  const got = how(typed);
  return got.kind === 'ok' ? plain(got.value) : '';
};
const daysText = (typed: string): string => {
  const got = readDays(typed);
  return got.kind === 'ok' ? `${got.value}` : '';
};

/**
 * The part of the address that fills the boxes, from the # on. The values may be as a person types them:
 * "$1,200" is written 1200. Only the boxes of the ways chosen are written, and a box that is blank or holds
 * something the page cannot use is left out. Names are left out when they would make the link too long.
 */
export function linkTo(boxes: LinkBoxes): string {
  const write = (names: boolean): string => {
    const params = new URLSearchParams();
    const put = (key: string, value: string): void => {
      if (value !== '') params.append(key, value);
    };
    put('way', boxes.way);
    if (boxes.way === 'total') {
      put('total-now', amountText(boxes.totalNow));
      put('total-full', amountText(boxes.totalFull));
    } else {
      for (const d of boxes.drugs.slice(0, MOST_DRUGS)) {
        const cells = [d.packages, d.now, d.full].map((typed) => amountText(typed)).join('_');
        const name = names ? cleanName(d.name) : '';
        if (cells !== '__' || name !== '') put('drug', name === '' ? cells : `${cells}_${name}`);
      }
    }
    put('first', boxes.first);
    if (boxes.first === 'buy') put('send', daysText(boxes.send));
    else put('claim', daysText(boxes.claim));
    put('pay', daysText(boxes.pay ?? ''));
    if (boxes.first === 'dispense') put('order', daysText(boxes.order));
    put('terms', daysText(boxes.terms));
    put('refused', amountText(boxes.refused, readShare));
    put('late', amountText(boxes.late, readShare));
    put('late-days', daysText(boxes.lateDays));
    return `#${VERSION}&${params}`;
  };
  const link = write(true);
  return link.length - 1 > MOST_LINK ? write(false) : link;
}
