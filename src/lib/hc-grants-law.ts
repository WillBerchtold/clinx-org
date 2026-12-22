/**
 * Where the law stands on the Community Health Center Fund, in sentences, from one small dated
 * file (src/data/health-centers/grants/law.json).
 *
 * In plain words: every sentence names its day, so it stays true whenever it is read. Two more sentences
 * are added when they are needed: when the law's end date has passed, and when the check is more than
 * CHECK_GOOD_FOR days old. The day the page is built decides, so the site has to be rebuilt for them to
 * appear. Nothing here fails because of the calendar.
 */
import file from '../data/health-centers/grants/law.json';
import { BUILD_DAY, daysBetween } from './freshness';
import { formatDay } from './hc-records';

/** A check older than this many days is said to be old. */
export const CHECK_GOOD_FOR = 7;

export interface LawFile {
  checked: string;
  /** What the two sources were given for one fiscal year, in the law that set both. */
  sources: { fiscal_year: number; name: string; fund: number; yearly: number; url: string };
  law: { name: string; bill: string; signed: string; from: string; through: string; dollars: number; section: string; text_url: string; signed_url: string };
  /** A longer extension that Congress is working on, or null when there is none. */
  pending: { bill: string; through: string; house: string | null; senate: string | null; section: string; text_url: string; status_url: string } | null;
}

export interface LawNow {
  /** The last day the law in force pays for: "31 March 2027". */
  through: string;
  checked: string;
  /** The two sources and what each was given in one fiscal year. */
  sources: string;
  /** What the law in force does. True whenever it is read. */
  law: string;
  /** Where the longer extension stood on the day of the check, or an empty text. */
  pending: string;
  /** Set when the law's end date has passed on the day the page is built. */
  passed: string;
  /** Set when the check is more than CHECK_GOOD_FOR days old on the day the page is built. */
  old: string;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function lawFile(): LawFile {
  return file;
}

/** What the page says on a given day. `today` is the day the site is built unless a test gives another. */
export function lawNow(doc: LawFile = lawFile(), today: string = BUILD_DAY): LawNow {
  const { law, pending, checked } = doc;
  for (const day of [checked, law.signed, law.from, law.through, ...(pending ? [pending.through, ...[pending.house, pending.senate].filter((d) => d !== null)] : [])]) {
    if (!DAY.test(day)) throw new Error(`grants/law.json: not a day: ${day}`);
  }
  if (pending && pending.through <= law.through) throw new Error('grants/law.json: the pending extension ends no later than the law in force');
  if (law.signed > checked || (pending?.house ?? '') > checked || (pending?.senate ?? '') > checked) throw new Error('grants/law.json: a step is later than the day it was checked');
  const through = formatDay(law.through);
  const on = formatDay(checked);
  const usd = (n: number): string => `$${n.toLocaleString('en-US')}`;
  const steps = !pending
    ? ''
    : pending.house && pending.senate
      ? `the House had passed it on ${formatDay(pending.house)} and the Senate on ${formatDay(pending.senate)}. The bill’s record showed no signature`
      : pending.house
        ? `the House had passed it on ${formatDay(pending.house)} and the Senate had not`
        : pending.senate
          ? `the Senate had passed it on ${formatDay(pending.senate)} and the House had not`
          : 'neither the House nor the Senate had passed it';
  const age = daysBetween(checked, today);
  return {
    through,
    checked: on,
    sources: `For fiscal year ${doc.sources.fiscal_year}, ${doc.sources.name} gave the fund ${usd(doc.sources.fund)}, and gave HRSA’s primary health care programs, these grants among them, ${usd(doc.sources.yearly)} in the yearly budget.`,
    law: `${law.name}, signed ${formatDay(law.signed)}, gives the fund ${usd(law.dollars)} for ${formatDay(law.from)} to ${through}.`,
    pending: pending ? `A longer extension, ${pending.bill}, would run the fund through ${formatDay(pending.through)}. When ClinX checked on ${on}, ${steps}.` : '',
    passed: today > law.through ? `${through} has passed. ClinX has not read a later law, so this page cannot say whether the fund still has money.` : '',
    old: age > CHECK_GOOD_FOR ? `ClinX last checked ${age} days before this page was built. The law may have changed since then, so open the official records linked here.` : '',
  };
}
