// The comparison. Every row of the file ends in exactly one place, and every figure says how many claims
// stand behind it.
import { MONEY_PARTS, money, readDate, readNumber, readUnit } from './amounts';
import type { Choice, Role } from './columns';
import { readCode, zerosLost, type CodeHow, type CodeWhy } from './ndc';
import { PRICE_PARTS, listOn, priceAt, type PriceList, type PriceUnit, type Run } from './prices';
import type { Sheet } from './table';

/** A group of fewer claims than this gets no average: one odd claim would decide it. */
export const FEW = 5;

/** Two pharmacies or payers stand apart on a drug when one paid at least this much more for a unit than the other. */
export const APART = 0.05;

/** The rule that finds a quantity counted in packages. Medicaid prices an inhaler by the gram; some files count it as 1. */
const PACKAGE = { atMost: 10, aside: 15, times: 2 };

/** Four pens of 0.5 ML are 2 milliliters, not 4. True when the payment is nearer to the price of that many pens. */
function smallPens(name: string, paid: number, value: number): boolean {
  const size = Number(/\/(0?\.\d+) ?ML\b/.exec(name)?.[1] ?? 1);
  return size > 0 && size < 1 && paid < (value * (1 + size)) / 2;
}

export interface Options {
  /** Whether the fee is still in the paid amount ('in') or was taken out before ('out'). Read only when a fee column is chosen. */
  fee: 'in' | 'out';
  /** Compare claims whose quantity looks like a count of packages with the public price all the same. */
  packages: boolean;
}

/** Added-up figures. Money is in ten-thousandths of a dollar, and whole except what the public price comes to. */
export interface Sums {
  claims: number;
  paid: number;
  /** Of these, the claims with a public price, what was paid on them, and what the public price comes to. */
  priced: number;
  pricedPaid: number;
  publicValue: number;
  /** The claims with a fee written, their fees, and what is left of what was paid on them. */
  withFee: number;
  fees: number;
  afterFee: number;
}

export interface Line extends Sums {
  name: string;
}

/**
 * True when a pharmacy or a payer is named in the tables. One with fewer claims is added up with the others
 * and never named: a person's name typed into the column stands on a few claims.
 */
export const isNamed = (line: Line): boolean => line.name !== '' && line.claims >= FEW;

/** A column of pharmacies or payers with too many different values, so no table is made of it. */
export interface Mixed {
  values: number;
  rows: number;
}

export interface DrugLine extends Sums {
  /** The name on the public list, or the code alone when the list does not have it. Never the file's own text. */
  name: string;
  /** The drug codes that stand behind the name, as 11 digits; the first few of them. */
  codes: string[];
  codeCount: number;
  unit: PriceUnit | null;
  /** The claims with a quantity that can be used, their units and what was paid on them. */
  unitClaims: number;
  units: number;
  unitPaid: number;
  /** The units behind `publicValue`. */
  pricedUnits: number;
}

/** One side of a pair: a pharmacy or a payer, and what it paid for one unit of the drug. */
export interface Side {
  name: string;
  claims: number;
  units: number;
  perUnit: number;
}
export interface Pair {
  drug: string;
  unit: PriceUnit | null;
  less: Side;
  more: Side;
  /** The units of the side that paid less, times the difference for a unit. */
  gap: number;
}

export type RowEnd = 'counted' | 'paired' | 'negative' | 'marked' | 'rejected' | 'noPaid' | 'badPaid' | 'total' | 'other';
export type PriceEnd = 'priced' | 'noCode' | 'badCode' | 'rounded' | 'twoReadings' | 'notListed' | 'notThatWeek' | 'noQuantity' | 'otherUnit' | 'packages' | 'noDate' | 'before';

export interface Counted {
  rows: number;
  /** What the paid column adds to over those rows. */
  paid: number;
}

export interface Comparison {
  total: Sums;
  /** The first and last fill date among the claims, as day numbers. */
  period: { first: number; last: number } | null;
  pharmacies: Line[];
  payers: Line[];
  /** Set when the column holds mostly different values. Its names then stand nowhere in this comparison. */
  mixed: { pharmacy: Mixed | null; payer: Mixed | null };
  /** Drugs with at least FEW claims, by claims; the rest are only counted. */
  drugs: DrugLine[];
  fewDrugs: { drugs: number; claims: number; paid: number };
  /** Drugs paid less than the public price in all, the largest shortfall first. */
  under: DrugLine[];
  apart: { pharmacy: Pair[]; payer: Pair[] };
  /** Where every row under the headings went. */
  rows: Record<RowEnd, Counted>;
  /** For the claims that were counted: whether a public price could be set beside them, and if not why. */
  price: Record<PriceEnd, Counted>;
  /** How the drug codes of those claims were read. */
  codes: Record<CodeHow, number>;
  zerosLost: boolean;
  /** Claims filled a week or more after the newest list held. They are compared with that list. */
  afterLast: number;
  /** Claims whose whole payment is zero. They are counted. */
  zeroPaid: number;
  /** Fees written as amounts below zero, read as fees all the same. */
  feesNegative: boolean;
  /** Claims with no fee written, when a fee column is chosen; and with no patient's part written, when that is. */
  noFee: number;
  noPatientPart: number;
  /**
   * The words of the status column, how many rows have each, how each was read, and whether the page knows
   * the word. Words the page does not repeat are together under an empty one, for each way of reading.
   */
  status: StatusWord[];
}

export interface StatusWord {
  word: string;
  rows: number;
  read: 'counted' | 'marked' | 'rejected';
  known: boolean;
}

/** A column that cannot be what it was chosen as. The text is for the person. */
export class ColumnProblem extends Error {
  constructor(
    readonly role: Role,
    message: string,
  ) {
    super(message);
  }
}

const sums = (): Sums => ({ claims: 0, paid: 0, priced: 0, pricedPaid: 0, publicValue: 0, withFee: 0, fees: 0, afterFee: 0 });

/** Gives each different text a number, the same for texts that differ only in case or spaces. */
class Names {
  readonly list: string[] = [];
  private readonly at = new Map<string, number>();
  private readonly exact = new Map<string, number>();
  of(text: string): number {
    const known = this.exact.get(text);
    if (known !== undefined) return known;
    const shown = text.replace(/\s+/g, ' ').trim();
    const key = shown.toLowerCase();
    let at = this.at.get(key);
    if (at === undefined) {
      at = this.list.push(shown) - 1;
      this.at.set(key, at);
    }
    this.exact.set(text, at);
    return at;
  }
}

/**
 * A column of pharmacies, payers or statuses holds the same few values over and over. One with a new value
 * on every second or third row is something else, and may be a column of people. More than five values, and
 * more than one for every three rows, is too many: the average value then stands on fewer than three rows.
 * Below ten rows the question does not arise, because a name needs five claims to be shown.
 */
const tooMixed = (values: number, rows: number): boolean => rows >= 10 && values > Math.max(5, rows / 3);

const readStatus = (word: string): 'counted' | 'marked' | 'rejected' =>
  /\b(?:revers\w*|void\w*|cancel\w*|b2|rev|rvsl|rvrs)\b/i.test(word) ? 'marked' : /\b(?:reject\w*|den(?:ied|ial)|declined)\b/i.test(word) ? 'rejected' : 'counted';
/** Words that say a claim was paid. Any other word is counted as a claim too, and the page says which. */
const PAID_WORD = /^(?:paid|pd|p|approved|accepted|captured|completed?)$/i;

/** The status words as the page shows them. A status of its own on a few rows may be a note with a name in it, so it is counted and not repeated. */
function statusShown(words: Map<string, number>): StatusWord[] {
  const out: StatusWord[] = [];
  for (const [word, rows] of [...words].sort((a, b) => b[1] - a[1])) {
    const read = readStatus(word);
    const known = read !== 'counted' || PAID_WORD.test(word);
    const repeat = rows >= FEW || word.length <= 2 || (known && /^[a-z]+$/i.test(word));
    const same = repeat ? undefined : out.find((one) => one.word === '' && one.read === read);
    if (same) same.rows += rows;
    else out.push({ word: repeat ? word : '', rows, read, known });
  }
  return out;
}

const NONE = -1;

/** The newest price of a drug on any list held. */
const anyPrice = (run: Run): number => run.price.findLast((price) => price !== null) ?? 0;

export function compare(sheet: Sheet, choice: Choice, options: Options, list: PriceList): Comparison {
  const column = (role: Role): string[] | null => (choice[role] === undefined ? null : (sheet.cells.get(choice[role]!) ?? null));
  const c = { pharmacy: column('pharmacy'), payer: column('payer'), code: column('code'), quantity: column('quantity'), unit: column('unit'), paid: column('paid'), part: column('patientPart'), fee: column('fee'), date: column('date'), status: column('status') };
  if (!c.paid) throw new ColumnProblem('paid', 'Choose the column that holds what was paid.');
  if (!c.pharmacy && !c.payer && !c.code) throw new ColumnProblem('pharmacy', 'Choose at least one of pharmacy, payer and drug code, so there is something to compare.');
  const used = Object.values(c).filter((cells) => cells !== null);

  const first = sheet.headingRow + 1;
  const size = sheet.lastRow + 1;
  const pharmacies = new Names();
  const payers = new Names();
  const ends = new Array<RowEnd>(size);
  const pharmacy = new Int32Array(size).fill(NONE);
  const payer = new Int32Array(size).fill(NONE);
  const paidCell = new Float64Array(size);
  const quantity = new Float64Array(size).fill(NaN);
  const day = new Float64Array(size).fill(NaN);
  const rows = Object.fromEntries((['counted', 'paired', 'negative', 'marked', 'rejected', 'noPaid', 'badPaid', 'total', 'other'] as RowEnd[]).map((end) => [end, { rows: 0, paid: 0 }])) as Record<RowEnd, Counted>;

  // Some files write a fee as an amount below zero. Most of the column says which way this one does.
  let feeSide = 0;
  if (c.fee) for (let row = first; row < size; row++) feeSide += Math.sign(readNumber(c.fee[row]!) ?? 0);
  const feesNegative = feeSide < 0;
  const feeOf = (row: number): number | null => {
    const read = c.fee ? readNumber(c.fee[row]!) : null;
    return read === null ? null : money(feesNegative ? -read : read);
  };
  /** The whole payment: the paid column, with the patient's part and a fee already taken out put back when those are chosen. */
  const whole = (row: number): number => paidCell[row]! + (c.part ? money(readNumber(c.part[row]!) ?? 0) : 0) + (options.fee === 'out' ? (feeOf(row) ?? 0) : 0);

  // ---- First pass: what each row is ----
  const dateStored = choice.date === undefined ? undefined : sheet.dates.get(choice.date);
  const paidHeading = sheet.columns.find((one) => one.column === choice.paid)?.heading;
  const statusWords = new Map<string, number>();
  const dayOf = new Map<string, number | null>();
  let pharmacyFilled = 0;
  let payerFilled = 0;
  for (let row = first; row < size; row++) {
    if (used.every((cells) => cells![row]!.trim() === '')) {
      // Nothing in any chosen column: an empty row, a footnote, or a line of the report's own.
      ends[row] = 'other';
      continue;
    }
    const paidText = c.paid[row]!.trim();
    if (paidText !== '' && paidText === paidHeading) {
      ends[row] = 'other'; // the headings again, at the top of a printed page
      continue;
    }
    const amount = paidText === '' ? null : readNumber(paidText);
    if (amount !== null) paidCell[row] = money(amount);
    // The word "total" can stand in any column, the one for the code or the date among them.
    const named = sheet.totals.has(row);
    const noCode = !c.code || c.code[row]!.trim() === '' || (named && !/\d{4}/.test(c.code[row]!));
    const noDate = !c.date || c.date[row]!.trim() === '' || (named && readDate(c.date[row]!, dateStored?.[row] === 1, sheet.from1904) === null);
    const nothingBeside = used.every((cells) => cells === c.paid || cells === c.part || cells === c.fee || cells === c.quantity || cells![row]!.trim() === '');
    if ((named && noCode && noDate) || nothingBeside || (c.code && c.date && noCode && noDate)) {
      ends[row] = 'total';
      continue;
    }
    if (amount === null) {
      ends[row] = paidText === '' ? 'noPaid' : 'badPaid';
      continue;
    }
    if (c.pharmacy && c.pharmacy[row]!.trim() !== '') {
      pharmacy[row] = pharmacies.of(c.pharmacy[row]!);
      pharmacyFilled++;
    }
    if (c.payer && c.payer[row]!.trim() !== '') {
      payer[row] = payers.of(c.payer[row]!);
      payerFilled++;
    }
    if (c.quantity) {
      const read = readNumber(c.quantity[row]!);
      if (read !== null) quantity[row] = read;
    }
    if (c.date) {
      const stored = dateStored?.[row] === 1;
      const key = stored ? `=${c.date[row]!}` : c.date[row]!;
      let read = dayOf.get(key);
      if (read === undefined) dayOf.set(key, (read = readDate(c.date[row]!, stored, sheet.from1904)));
      if (read !== null) day[row] = read;
    }
    // The whole payment says whether money went back. The paid column alone can be below zero on a claim
    // that was paid: a fee larger than the payment does that, and so does a plan that takes back a copay.
    // A quantity below zero says it too, whatever sign the payment has.
    const all = whole(row);
    let end: RowEnd = all < 0 || quantity[row]! < 0 ? 'negative' : 'counted';
    if (c.status) {
      const word = c.status[row]!.replace(/\s+/g, ' ').trim();
      if (word !== '') {
        statusWords.set(word, (statusWords.get(word) ?? 0) + 1);
        const read = readStatus(word);
        if (read === 'rejected' || (read === 'marked' && end === 'counted')) end = read;
      }
    }
    ends[row] = end;
  }
  const mixed = {
    pharmacy: tooMixed(pharmacies.list.length, pharmacyFilled) ? { values: pharmacies.list.length, rows: pharmacyFilled } : null,
    payer: tooMixed(payers.list.length, payerFilled) ? { values: payers.list.length, rows: payerFilled } : null,
  };
  const statusRows = [...statusWords.values()].reduce((sum, count) => sum + count, 0);
  if (statusWords.size > 40 || tooMixed(statusWords.size, statusRows)) throw new ColumnProblem('status', `The column chosen for the claim status has ${statusWords.size} different values on ${statusRows} rows. A status column has a few. Choose another column, or none.`);
  if (c.date) {
    const days = [...day].filter((d) => !Number.isNaN(d)).sort((a, b) => a - b);
    if (days.length >= 40 && days[days.length >> 1]! < days.at(-1)! - 5 * 365) {
      throw new ColumnProblem('date', 'Most dates in the column chosen for the fill date are more than five years older than its newest one. A column of birth dates looks like that, so it is not used. Choose another column.');
    }
  }

  // ---- Reversals: each is matched to a claim of the same pharmacy, payer, drug, quantity and amount. A claim the
  // file itself marks as reversed goes first, so that the same claim billed again and paid stays. ----
  const keyOf = (row: number): string => [pharmacy[row], payer[row], c.code ? c.code[row]!.trim() : '', Math.abs(quantity[row]!), Math.abs(paidCell[row]!)].join('|');
  const taken = new Map<string, number[]>();
  for (let row = first; row < size; row++) if (ends[row] === 'negative') taken.set(keyOf(row), []);
  if (taken.size) {
    for (let row = first; row < size; row++) if (ends[row] === 'counted' || ends[row] === 'marked') taken.get(keyOf(row))?.push(row);
    for (let row = first; row < size; row++) {
      if (ends[row] !== 'negative') continue;
      const alike = taken.get(keyOf(row))!;
      if (alike.length === 0) continue;
      const marked = alike.filter((at) => ends[at] === 'marked');
      const claims = marked.length ? marked : alike;
      // Of claims that are alike in all of that, the last one filled on or before the day of the reversal.
      let pick = -1;
      for (let i = 0; i < claims.length; i++) {
        const at = day[claims[i]!]!;
        if (!Number.isNaN(day[row]!) && !Number.isNaN(at) && at > day[row]!) continue;
        if (pick === -1 || !(at < day[claims[pick]!]!)) pick = i;
      }
      if (pick === -1) pick = claims.length - 1;
      ends[claims[pick]!] = 'paired';
      ends[row] = 'paired';
      alike.splice(alike.indexOf(claims[pick]!), 1);
    }
  }

  // ---- Second pass: the claims that count ----
  const known = (code: string): boolean => list.runs.has(code);
  const lost = c.code ? zerosLost(new Set(c.code)) : false;
  const readCodes = new Map<string, ReturnType<typeof readCode>>();
  const price = Object.fromEntries((['priced', 'noCode', 'badCode', 'rounded', 'twoReadings', 'notListed', 'notThatWeek', 'noQuantity', 'otherUnit', 'packages', 'noDate', 'before'] as PriceEnd[]).map((end) => [end, { rows: 0, paid: 0 }])) as Record<PriceEnd, Counted>;
  const codes: Record<CodeHow, number> = { whole: 0, dashes: 0, zeros: 0, ten: 0 };
  const total = sums();
  const byPharmacy = pharmacies.list.map(sums);
  const byPayer = payers.list.map(sums);
  const noPharmacy = sums();
  const noPayer = sums();

  interface Drug extends DrugLine {
    all: Set<string>;
    pharmacy: Map<number, { claims: number; units: number; paid: number }>;
    payer: Map<number, { claims: number; units: number; paid: number }>;
  }
  const drugs = new Map<string, Drug>();

  let zeroPaid = 0;
  let noFee = 0;
  let noPatientPart = 0;
  let afterLast = 0;
  let firstDay = Infinity;
  let lastDay = -Infinity;
  const newest = list.days.length - 1;

  for (let row = first; row < size; row++) {
    const end = ends[row]!;
    rows[end].rows++;
    rows[end].paid += paidCell[row]!;
    if (end !== 'counted') continue;

    const paid = whole(row);
    const fee = feeOf(row);
    if (paid === 0) zeroPaid++;
    if (c.part && readNumber(c.part[row]!) === null) noPatientPart++;
    if (c.fee && fee === null) noFee++;
    if (!Number.isNaN(day[row]!)) {
      firstDay = Math.min(firstDay, day[row]!);
      lastDay = Math.max(lastDay, day[row]!);
    }

    // The drug: the code as 11 digits, and its place on the public list.
    let code = '';
    let run: Run | undefined;
    let priceEnd: PriceEnd = 'priced';
    if (!c.code) priceEnd = 'noCode';
    else {
      const raw = c.code[row]!;
      let read = readCodes.get(raw);
      if (!read) readCodes.set(raw, (read = readCode(raw, known, lost)));
      if ('why' in read) priceEnd = ({ blank: 'noCode', rounded: 'rounded', 'not-a-code': 'badCode', 'two-readings': 'twoReadings', 'no-reading': 'notListed' } satisfies Record<CodeWhy, PriceEnd>)[read.why];
      else {
        code = read.code;
        codes[read.how]++;
        run = list.runs.get(code);
        if (!run) priceEnd = 'notListed';
      }
    }

    // The public price in force on the day it was filled.
    const units = quantity[row]!;
    let publicValue = 0;
    let unitsFit = units > 0;
    if (run && priceEnd === 'priced') {
      const at = !c.date ? newest : Number.isNaN(day[row]!) ? NONE : listOn(list, day[row]!);
      const perUnit = at === NONE ? null : priceAt(run, at);
      const named = c.unit ? readUnit(c.unit[row]!) : null;
      // Not rounded: 200,000 claims rounded one by one would move the total by cents.
      const valueAt = (each: number): number => (each * units * MONEY_PARTS) / PRICE_PARTS;
      if (!(units > 0)) priceEnd = 'noQuantity';
      else if (named !== null && named !== run.unit) {
        priceEnd = 'otherUnit';
        unitsFit = false;
      } else if (
        !options.packages &&
        named === null &&
        run.unit !== 'EA' &&
        Number.isInteger(units) &&
        ((units <= PACKAGE.atMost && paid - PACKAGE.aside * MONEY_PARTS >= PACKAGE.times * valueAt(perUnit ?? anyPrice(run))) || smallPens(run.name, paid, valueAt(perUnit ?? anyPrice(run))))
      ) {
        priceEnd = 'packages';
        unitsFit = false;
      } else if (at === NONE) priceEnd = Number.isNaN(day[row]!) ? 'noDate' : 'before';
      else if (perUnit === null) priceEnd = 'notThatWeek';
      else {
        publicValue = valueAt(perUnit);
        if (c.date && day[row]! > list.days[newest]! + 6) afterLast++;
      }
    }
    price[priceEnd].rows++;
    price[priceEnd].paid += paid;

    const add = (to: Sums): void => {
      to.claims++;
      to.paid += paid;
      if (priceEnd === 'priced') {
        to.priced++;
        to.pricedPaid += paid;
        to.publicValue += publicValue;
      }
      if (fee !== null) {
        to.withFee++;
        to.fees += fee;
        to.afterFee += paid - fee;
      }
    };
    add(total);
    if (c.pharmacy) add(pharmacy[row] === NONE ? noPharmacy : byPharmacy[pharmacy[row]!]!);
    if (c.payer) add(payer[row] === NONE ? noPayer : byPayer[payer[row]!]!);

    if (code === '') continue;
    const key = run ? `${run.name}|${run.unit}` : code;
    let drug = drugs.get(key);
    if (!drug) {
      drugs.set(key, (drug = { ...sums(), name: run?.name ?? dashed(code), codes: [], codeCount: 0, unit: run?.unit ?? null, unitClaims: 0, units: 0, unitPaid: 0, pricedUnits: 0, all: new Set(), pharmacy: new Map(), payer: new Map() }));
    }
    add(drug);
    drug.all.add(code);
    if (priceEnd === 'priced') drug.pricedUnits += units;
    if (unitsFit) {
      drug.unitClaims++;
      drug.units += units;
      drug.unitPaid += paid;
      for (const [groups, at] of [
        [drug.pharmacy, pharmacy[row]!],
        [drug.payer, payer[row]!],
      ] as const) {
        if (at === NONE) continue;
        const group = groups.get(at);
        if (group) {
          group.claims++;
          group.units += units;
          group.paid += paid;
        } else groups.set(at, { claims: 1, units, paid });
      }
    }
  }

  // ---- The tables ----
  const byClaims = (a: Sums & { name: string }, b: Sums & { name: string }): number => b.claims - a.claims || b.paid - a.paid || (a.name < b.name ? -1 : 1);
  const lines = (names: string[], own: Sums[], none: Sums): Line[] => {
    const out = own.map((line, i) => ({ name: names[i]!, ...line })).filter((line) => line.claims > 0);
    out.sort(byClaims);
    if (none.claims) out.push({ name: '', ...none });
    return out;
  };

  const pairs = (which: 'pharmacy' | 'payer', names: string[]): Pair[] => {
    if (mixed[which]) return [];
    const out: Pair[] = [];
    for (const drug of drugs.values()) {
      const sides = [...drug[which]].filter(([, group]) => group.claims >= FEW).map(([at, group]): Side => ({ name: names[at]!, claims: group.claims, units: group.units, perUnit: group.paid / MONEY_PARTS / group.units }));
      if (sides.length < 2) continue;
      sides.sort((a, b) => a.perUnit - b.perUnit || (a.name < b.name ? -1 : 1));
      const less = sides[0]!;
      const more = sides.at(-1)!;
      const gap = money((more.perUnit - less.perUnit) * less.units);
      if (less.perUnit >= 0 && gap > 0 && more.perUnit >= less.perUnit * (1 + APART)) out.push({ drug: drug.name, unit: drug.unit, less, more, gap });
    }
    return out.sort((a, b) => b.gap - a.gap || (a.drug < b.drug ? -1 : 1));
  };

  const drugLines: DrugLine[] = [];
  const fewDrugs = { drugs: 0, claims: 0, paid: 0 };
  for (const drug of drugs.values()) {
    if (drug.claims < FEW) {
      fewDrugs.drugs++;
      fewDrugs.claims += drug.claims;
      fewDrugs.paid += drug.paid;
      continue;
    }
    const { all, pharmacy: _pharmacy, payer: _payer, ...line } = drug;
    drugLines.push({ ...line, codes: [...all].sort().slice(0, 3), codeCount: all.size });
  }
  drugLines.sort(byClaims);

  return {
    total,
    period: lastDay >= firstDay ? { first: firstDay, last: lastDay } : null,
    pharmacies: mixed.pharmacy ? [] : lines(pharmacies.list, byPharmacy, noPharmacy),
    payers: mixed.payer ? [] : lines(payers.list, byPayer, noPayer),
    mixed,
    drugs: drugLines,
    fewDrugs,
    under: drugLines.filter((drug) => drug.priced >= FEW && drug.pricedPaid < drug.publicValue).sort((a, b) => a.pricedPaid - a.publicValue - (b.pricedPaid - b.publicValue)),
    apart: { pharmacy: pairs('pharmacy', pharmacies.list), payer: pairs('payer', payers.list) },
    rows,
    price,
    codes,
    zerosLost: lost && codes.zeros > 0,
    afterLast,
    zeroPaid,
    feesNegative,
    noFee: c.fee ? noFee : 0,
    noPatientPart,
    status: statusShown(statusWords),
  };
}

/** The names that will stand in the tables for a choice of columns: what the person looks over before comparing. */
export interface Named {
  names: { name: string; claims: number }[];
  /** How many more have too few claims to be named. */
  few: number;
  mixed: Mixed | null;
}
export type NamedIn = Record<'pharmacy' | 'payer', Named | null>;

/** Read from the comparison itself, so the list can never differ from the tables. */
export function namesIn(result: Comparison, choice: Choice): NamedIn {
  const of = (which: 'pharmacy' | 'payer', lines: Line[]): Named | null =>
    choice[which] === undefined
      ? null
      : { names: lines.filter(isNamed).map(({ name, claims }) => ({ name, claims })), few: lines.filter((line) => line.name !== '' && !isNamed(line)).length, mixed: result.mixed[which] };
  return { pharmacy: of('pharmacy', result.pharmacies), payer: of('payer', result.payers) };
}

/** 00093505698 as a person writes it: 00093-5056-98. */
export const dashed = (code: string): string => `${code.slice(0, 5)}-${code.slice(5, 9)}-${code.slice(9)}`;
