/**
 * Where the law stands on the Community Health Center Fund, in sentences, from one small dated
 * file (src/data/health-centers/grants/law.json).
 *
 * In plain words: every sentence names its day or says what a law's text says, so it is true whenever it is
 * read, without a rebuild. The last one tells a later reader to open the official records first. Two more
 * sentences are extras, added when the page is built after the law's end date or more than CHECK_GOOD_FOR days
 * after the check. Nothing here fails because of the calendar.
 */
import file from '../data/health-centers/grants/law.json';
import { BUILD_DAY, daysBetween } from './freshness';
import { formatDay } from './hc-records';

/** A check older than this many days is said to be old. */
export const CHECK_GOOD_FOR = 7;

export interface LawFile {
  checked: string;
  /** What the two sources were given for one fiscal year, in the law that set both, and what it gave from the fund after that year. */
  sources: { fiscal_year: number; name: string; fund: number; yearly: number; next: { dollars: number; from: string; through: string }; section: string; url: string };
  law: { name: string; bill: string; signed: string; from: string; through: string; dollars: number; section: string; text_url: string; signed_url: string };
  /** The short-term yearly budget, and the last day the law above gives it. */
  budget: { name: string; fiscal_year: number; through: string; section: string; url: string };
  /** A longer extension that Congress is working on, or null when there is none: what it gives for the fiscal year and which
   *  amounts already in law it takes the place of, and what it gives after that year. */
  pending: { bill: string; through: string; year: { fiscal_year: number; dollars: number; replaces: { from: string; through: string } }; next: { dollars: number; from: string; through: string }; house: string | null; senate: string | null; section: string; text_url: string; status_url: string } | null;
}

export interface LawNow {
  /** The last day the law in force pays for: "31 March 2027". */
  through: string;
  checked: string;
  /** The two sources and what each was given in one fiscal year. */
  sources: string;
  /** What the law in force does. True whenever it is read. */
  law: string;
  /** The yearly budget's own end date, in the same law. */
  budget: string;
  /** Where the longer extension stood on the day of the check, and what it does if it has become law since. Or an empty text. */
  pending: string;
  /** What a later reader should do. Always shown, so it needs no rebuild. */
  later: string;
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
  const { law, pending, checked, budget, sources } = doc;
  for (const day of [checked, law.signed, law.from, law.through, budget.through, sources.next.from, sources.next.through, ...(pending ? [pending.through, pending.year.replaces.from, pending.year.replaces.through, pending.next.from, pending.next.through, ...[pending.house, pending.senate].filter((d) => d !== null)] : [])]) {
    if (!DAY.test(day)) throw new Error(`grants/law.json: not a day: ${day}`);
  }
  if (pending && pending.through <= law.through) throw new Error('grants/law.json: the pending extension ends no later than the law in force');
  // The amounts it takes the place of are the ones on the page: from the first day after the year's money to the law's last day.
  if (pending && (pending.year.replaces.from !== sources.next.from || pending.year.replaces.through !== law.through || pending.next.through !== pending.through)) throw new Error('grants/law.json: the pending extension replaces other amounts than the page gives');
  if (law.signed > checked || (pending?.house ?? '') > checked || (pending?.senate ?? '') > checked) throw new Error('grants/law.json: a step is later than the day it was checked');
  const through = formatDay(law.through);
  const on = formatDay(checked);
  const usd = (n: number): string => `$${n.toLocaleString('en-US')}`;
  const steps = !pending
    ? ''
    : pending.house && pending.senate
      ? `had passed the House (${formatDay(pending.house)}) and the Senate (${formatDay(pending.senate)}). Its record on govinfo showed no signature`
      : pending.house
        ? `had passed the House (${formatDay(pending.house)}) and not the Senate`
        : pending.senate
          ? `had passed the Senate (${formatDay(pending.senate)}) and not the House`
          : 'had passed neither the House nor the Senate';
  const age = daysBetween(checked, today);
  return {
    through,
    checked: on,
    sources: `For fiscal year ${sources.fiscal_year} (October ${sources.fiscal_year - 1} to September ${sources.fiscal_year}), ${sources.name} gave health centers ${usd(sources.fund)} from the fund, and gave HRSA’s primary health care programs, these grants among them, ${usd(sources.yearly)} in the yearly budget. It also gave health centers ${usd(sources.next.dollars)} from the fund for ${formatDay(sources.next.from)} to ${formatDay(sources.next.through)}.`,
    law: `${law.name}, signed ${formatDay(law.signed)}, gave health centers ${usd(law.dollars)} from the fund for ${formatDay(law.from)} to ${through}.`,
    budget: `It also extended the short-term yearly budget for fiscal year ${budget.fiscal_year}, ${budget.name}, to ${formatDay(budget.through)}, unless Congress passes a full budget first.`,
    pending: pending ? `On ${on}, a longer extension, ${pending.bill}, ${steps}. If it has become law since then, it gives health centers ${usd(pending.year.dollars)} from the fund for fiscal year ${pending.year.fiscal_year}, in place of the amounts here for ${formatDay(pending.year.replaces.from)} to ${formatDay(pending.year.replaces.through)}, and ${usd(pending.next.dollars)} for ${formatDay(pending.next.from)} to ${formatDay(pending.next.through)}.` : '',
    later: `ClinX read these laws on ${on}. If you are reading this more than a week later, or after ${through}, open the official records linked here first.`,
    passed: today > law.through ? `${through} has passed, and this page cannot say whether the fund has money after that day. A later law may have given it more: open the official records linked here.` : '',
    old: age > CHECK_GOOD_FOR ? `ClinX last checked ${age} days before this page was built. The law may have changed since then, so open the official records linked here.` : '',
  };
}
