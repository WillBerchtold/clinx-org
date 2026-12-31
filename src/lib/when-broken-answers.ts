/**
 * What an AI assistant is told about a broken 340B law: one small file, /data/340b-when-broken.json, read by the
 * server for assistants (worker/mcp).
 *
 * It is made from the same source as the pages (when-broken.ts) and says the same: a silence is "does not say" and never
 * a "no", every law carries where the courts stand in the pages' words, and it says what a law gives, never what a
 * clinic must do. The numbers of code sections are left out of the sentences: the pages have them, and an answer is
 * read out.
 */
import { NO_RULING, NO_ENFORCER, aboutOf, brokenPlaces, canDo, looksInto, noComplaint, shortName } from './kit-when-broken';
import { getLaws, lawsPath, type Law, type SueAnswer } from './laws';
import { BROKEN_PART, BROKEN_PATH, COURTS_READ_ON, FACTS_READ_ON, brokenId, brokenIn, type Broken } from './when-broken';

export const BROKEN_ANSWERS = '/data/340b-when-broken.json';

/** One law, with each answer as a sentence that stands on its own. */
export interface BrokenAnswer {
  law_id: string;
  state: string;
  /** The law as a person asks for it: "HB 712 (2025)". */
  law: string;
  /** What else the table of laws calls it: the act or chapter number, the place in the code, the short title, a second bill. */
  other_names: string[];
  about: string;
  page: string;
  /** yes, no, not settled or not said. */
  clinic_may_sue: SueAnswer;
  pharmacy_may_sue: SueAnswer;
  sue: string;
  /** What a suit may ask for, or what is not settled. Empty where there is nothing to add. */
  sue_more: string;
  /** The offices the law names, each with a sentence on what it can do. */
  agencies: { name: string; says: string }[];
  /** Said where the law names no office, or does not say who enforces it. Empty elsewhere. */
  no_enforcer: string;
  amounts: string[];
  /** Where a complaint goes, and what that office says of who may use it. */
  complaint: string;
  complaint_note: string;
  complaint_page: string | null;
  /** Where the courts stand: the page's first line, and all it says. Null where no ruling was found. */
  court: { lead: string; says: string } | null;
}

const either = 'the clinic or the pharmacy';
/** The pages' answers to "may it go to court", as sentences that name who is meant. */
const BOTH: Record<SueAnswer, string> = {
  yes: `The law lets ${either} go to court.`,
  no: 'The law gives neither the clinic nor the pharmacy a right to sue.',
  'not settled': `Whether ${either} may go to court is not settled.`,
  'not said': `The law does not say whether ${either} may go to court.`,
};
const ONE: Record<SueAnswer, (who: string) => string> = {
  yes: (who) => `The law lets the ${who} go to court.`,
  no: (who) => `The law gives the ${who} no right to sue.`,
  'not settled': (who) => `Whether the ${who} may go to court is not settled.`,
  'not said': (who) => `The law does not say whether the ${who} may go to court.`,
};
const sueOf = (clinic: SueAnswer, pharmacy: SueAnswer): string => (clinic === pharmacy ? BOTH[clinic] : `${ONE[clinic]('clinic')} ${ONE[pharmacy]('pharmacy')}`);

/** The page says "This law names none" beside the words "A state agency". */
const NAMES_NONE = 'This law names no state agency.';

const stop = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`);
/** A line without the places in the code that stand in brackets: "(HRS 481N-4)", "(45.027, subd. 5a)", "(C.R.S. 10-3-1108(1))". */
export const withoutSections = (text: string): string => text.replace(/\s*\((?=[^()]*(?:\([^()]*\)[^()]*)*\d)(?:[^()]|\([^()]*\))*\)/g, '').replace(/\s+([;,.])/g, '$1').trim();
const CRIME = 'A crime.';

/** The names a person may know a law by, beside the number the pages use. All of them are cells of the table of laws. */
const otherNames = (law: Law): string[] => [law.act, law.citation, law.title, ...law.bill.split(';').map((bill) => bill.trim())].filter((name) => name && !shortName(law).startsWith(name));

export function brokenAnswer(b: Broken, about: string): BrokenAnswer {
  const w = b.law.whoCanAct;
  const asks = looksInto(b);
  const settled = w.clinic !== 'not settled' && w.pharmacy !== 'not settled';
  const more = w.clinic === 'yes' || w.pharmacy === 'yes' ? w.sueFor : !settled || b.beside ? b.open : '';
  const says = withoutSections(more);
  return {
    law_id: b.law.lawId,
    state: b.law.state,
    law: shortName(b.law),
    other_names: otherNames(b.law),
    about,
    page: `${lawsPath(b.law.state)}#${brokenId(b.law.lawId)}`,
    clinic_may_sue: w.clinic,
    pharmacy_may_sue: w.pharmacy,
    sue: sueOf(w.clinic, w.pharmacy),
    sue_more: says ? stop(w.clinic === 'yes' || w.pharmacy === 'yes' ? `What it gives: ${says.charAt(0).toLowerCase()}${says.slice(1)}` : says) : '',
    agencies: w.agencies.map((a, i) => {
      const can = withoutSections(canDo(a.can));
      return { name: a.name, says: stop(can ? `${/^(?:District|State's) attorney$/.test(a.name) ? `A ${a.name.charAt(0).toLowerCase()}${a.name.slice(1)}` : `The ${a.name}`} ${can}` : `${a.name}: ${a.can}`) + (b.agencyBy[i] ? ` ${b.agencyBy[i]}` : '') };
    }),
    no_enforcer: w.agencies.length === 0 ? NAMES_NONE : b.part ? NO_ENFORCER : '',
    amounts: b.penalties.map((p) => {
      const crime = p.by.startsWith(CRIME), by = crime ? p.by.slice(CRIME.length).trim() : p.by;
      return `${stop(p.what)}${by ? ` ${stop(by)}` : ''}`;
    }),
    complaint: w.complaint ? `A complaint goes to: ${stop(w.complaint.to)}` : asks ? `The ${asks} may look into a complaint. Ask that office where to send it.` : `A complaint: ${noComplaint(b).charAt(0).toLowerCase()}${noComplaint(b).slice(1)}`,
    complaint_note: w.complaint?.note ? stop(w.complaint.note) : '',
    complaint_page: w.complaint?.url ?? null,
    court: b.standing ? { lead: b.standing.lead, says: `${b.standing.lead} ${b.standing.say}` } : null,
  };
}

/** The whole file: the 50 states and the District of Columbia, each with its laws in the order its page has them. */
export function brokenAnswers() {
  const data = getLaws();
  const places = brokenPlaces(data);
  return {
    about: 'Who can act when a state’s 340B law is broken: what each law says of going to court, of an agency and of a complaint, and where the courts stand.',
    laws_read_on: FACTS_READ_ON,
    court_rulings_looked_for_on: COURTS_READ_ON,
    // Said of a law whose `court` is null, and of a law that does not say who may act.
    no_ruling: { lead: `${NO_RULING}.`, says: `${NO_RULING}: we searched on ${COURTS_READ_ON} and found no court ruling on the law. A case may be open.` },
    not_said: 'Where a law does not say, someone may still be able to act.',
    page: BROKEN_PATH,
    federal: {
      say: 'The federal dispute process is open to a clinic here: a clinic in the 340B program can bring a drug maker’s overcharge to a panel at HRSA.',
      page: `${BROKEN_PATH}#federal`,
    },
    states: places.map((p) => ({ state: p.code, name: p.name, page: p.laws.length > 0 ? `${lawsPath(p.code)}#${BROKEN_PART}` : `${BROKEN_PATH}#federal` })),
    laws: places.flatMap((p) => brokenIn(p.code, data)).map((b) => brokenAnswer(b, aboutOf(b, data.kinds))),
  };
}
