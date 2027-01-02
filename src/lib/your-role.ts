/**
 * "What is your role?": the site's state answers, arranged by the work they touch. A role holds a few
 * moments of the job; a moment holds questions; an answer has a short line, what the rule says, and the
 * rule's own words with their citation.
 *
 * Nothing here is a new reading: each answer is drawn from the tables the state pages use, or from
 * the checked state answers in src/data/your-role/. A question a state's documents leave open is listed once,
 * with whom to ask. A role is offered in a state where the site holds real answers for it: the state's law, a federal
 * rule that binds there, or HRSA's figures for its health centers.
 */
import words from '../data/your-role/plain-words.json';
import { getBills, billsPath, billHref, inPageOrder, isFinished, type Bill } from './bills';
import { calendarPath, eventsOf, getCalendar } from './calendar';
import { BUILD_DAY } from './freshness';
import { AGENCIES, methodKind, shortOf, statePages, statePath, type Answer } from './hc-medicaid';
import { rateLine } from './hc-medicare';
import { formatDay, usDays } from './us-days';
import { WORK_RULE_PATH, isBroad, standing, stateSentence, statusOf } from './hc-work-rule';
import { places } from './law-pairs';
import { getLaws, lawName, lawsOf, lawsPath, type Law } from './laws';
import { PUBLIC_FORM_LABEL, LAWS_COMPARED_PATH, lawsCompared } from './laws-compared';
import { REPORTING_LAWS_PATH, nextDay, reportingLaws } from './reporting-laws';
import { STATES } from './state-map';
import { ABBR, CLINICAL } from './your-role-clinical';
import { FEDERAL_RULES as FED, LONGER, laterOf, ruleRow, under18 } from './your-role-rules';
import { VIDEO_ENDS, federalBuprenorphine, federalVideo } from './your-role-federal';
import { firstLoss, fundItems, leftOut, mustShow, reportDue, reportLeaving, reportNew, shortage, sliding, slidingInsured, slidingProof, whichMonths } from './your-role-work';
import { whenBroken } from './when-broken';

export const ROLE_HOME = '/your-role/';

/** Words of a law or a document, exactly as it prints them. */
export interface Passage { words: string; cite: string; href: string; dated?: string }
/** One answer inside a question: some states answer from two laws or two documents. */
export interface Part { name?: string; href?: string; /** A federal rule beside the state's, by name. */ federal?: string; say: string[]; passages: Passage[]; read?: { href: string; label: string } }
export interface Item {
  id: string;
  ask: string;
  short: string;
  /** What to do with it at work: ClinX's words, never a rule. */
  work?: string;
  /** The answer in a sentence or two, where it has been written; the table's own words then stand one step in. */
  plain?: readonly string[];
  /** A rule that has run out: what it said stays, marked with the day it ended. */
  expired?: { ends: string; since: string; rule: string };
  /** Federal law, the same in every state. */
  federal?: true;
  parts: Part[];
  more?: { href: string; label: string };
  /** The set of laws it comes from, for what changes later. */
  set?: string;
  /** There is more to the rule: its line sends the reader to the office that decides, and stays. */
  office?: true;
}
export interface Moment { id: string; name: string; items: Item[]; /** What changes after 1 January 2027. */ later?: string[]; /** What the moment ends on. */ end?: string[]; link?: { href: string; label: string; say: string } }
export interface DateLine { day: string; /** The thing is due before this day, not on it. */ before?: true; say: string; href: string }
export interface RolePage {
  role: Role;
  code: string;
  name: string;
  /** The name inside a sentence. */
  the: string;
  moments: Moment[];
  count: number;
  /** Questions the state's documents do not answer. */
  silent: string[];
  dates: DateLine[];
}
export interface Role {
  slug: string;
  group: 'desk' | 'money' | 'care' | 'whole';
  /** The job in a word or two, for a small space. */
  job: string;
  /** Finishes "I …" and stands before "in Ohio". */
  phrase: string;
  /** The job, for a list. */
  name: string;
  hint: string;
  also: readonly { href: string; label: string; say: string }[];
}

/** The jobs of a clinic, in the groups a clinic is run in. */
export const GROUPS = [['desk', 'Getting patients in'], ['money', 'Money'], ['care', 'Giving care'], ['whole', 'Running the place']] as const;
export const ROLES: readonly Role[] = [
  { slug: 'front-desk', group: 'desk', phrase: 'work the front desk', job: 'Front desk', name: 'Front desk', hint: 'What to charge, who gets a discount, and what to tell patients',
    also: [{ href: '/tools/sliding-fee/', label: 'Sliding fee scale', say: 'Turn pay stubs into a discount class' }, { href: '/for-clinics/', label: 'Patients stuck with a plan', say: 'What to say, and a sheet to print' }, { href: '/health-centers/work-rule/', label: 'The work rule by state', say: 'Who must show what, and when' }] },
  { slug: 'enrollment', group: 'desk', phrase: 'help people get covered', job: 'Enrollment', name: 'Enrollment and outreach to the uninsured', hint: 'Whether people must show work to keep Medicaid, from when, and with what',
    also: [{ href: '/health-centers/work-rule/', label: 'The work rule by state', say: 'Who must show what, and when' }, { href: '/tools/sliding-fee/', label: 'Sliding fee scale', say: 'Turn pay stubs into a discount class' }, { href: '/patients/care-interrupted/', label: 'When a plan changes mid-treatment', say: 'A sheet for the patient' }] },
  { slug: 'referrals', group: 'desk', phrase: 'work in referrals', job: 'Referrals', name: 'Referrals', hint: 'How long each plan can take, and what to do when no one can see the patient',
    also: [{ href: '/for-clinics/no-doctor-in-time/', label: 'No doctor in time', say: 'What to say, and who can ask' }, { href: '/tools/fax-desk/', label: 'Fax Desk', say: 'Sort faxes in your browser' }, { href: '/health-centers/shortage-areas/', label: 'Shortage areas', say: 'Where clinicians are short' }] },
  { slug: 'prior-auth', group: 'desk', phrase: 'work in prior auth', job: 'Prior auth', name: 'Prior authorization', hint: 'Deadlines by kind of plan, who may appeal, and words to send',
    also: [{ href: '/for-clinics/insurer-says-no/', label: 'When a plan says no', say: 'What to say, and who can ask' }, { href: '/for-clinics/equipment-stuck/', label: 'Equipment is stuck', say: 'What to do while it waits' }, { href: '/for-clinics/plan-rules/', label: 'Get the plan’s rules', say: 'What they must send you' }] },
  { slug: 'outreach', group: 'desk', phrase: 'do outreach', job: 'Outreach', name: 'Outreach and community health', hint: 'Where people without insurance live, and what to tell them',
    also: [{ href: '/health-centers/zip-codes/', label: 'ZIP codes', say: 'Which centers see people from a ZIP code' }, { href: '/health-centers/picture/', label: 'Clinic picture', say: 'A map of who you serve' }, { href: '/health-centers/work-rule/', label: 'The work rule by state', say: 'Who must show what, and when' }] },
  { slug: 'billing', group: 'money', phrase: 'work in billing', job: 'Billing', name: 'Billing and revenue cycle', hint: 'Same-day visits, unpaid claims, and what a late payer owes you',
    also: [{ href: '/health-centers/cost-per-visit/', label: 'Cost per visit', say: 'What a visit costs centers like yours' }, { href: '/health-centers/medicare-medicaid/', label: 'Medicare’s rate by year', say: 'The base rate since 2020' }, { href: '/tools/pharmacy-payments/', label: 'Pharmacy Payments', say: 'Check payments in your browser' }] },
  { slug: 'finance', group: 'money', phrase: 'work in finance', job: 'Finance', name: 'Finance', hint: 'Which rate you are paid, what moves it, and when',
    also: [{ href: '/health-centers/cost-per-visit/', label: 'Cost per visit', say: 'What a visit costs centers like yours' }, { href: '/health-centers/medicare-medicaid/', label: 'Medicare’s rate by year', say: 'The base rate since 2020' }, { href: '/health-centers/federal-grants/', label: 'Federal grants', say: 'What each center drew, by year' }] },
  { slug: 'pharmacy', group: 'money', phrase: 'work in 340B', job: '340B', name: 'Pharmacy and 340B', hint: 'Contract pharmacies, payers, reports and who can act',
    also: [{ href: '/laws/when-broken/', label: 'When a law is broken', say: 'Letters that quote the law' }, { href: '/tools/rebate-cash/', label: 'Rebate Cash', say: 'What waiting for rebates ties up' }, { href: '/registry/', label: 'Contract pharmacies', say: 'Who they are and who owns them' }] },
  { slug: 'grants', group: 'money', phrase: 'work in grants and philanthropy', job: 'Grants', name: 'Grants and philanthropy', hint: 'Federal money by due date, and your center’s need in figures',
    also: [{ href: '/health-centers/funding/', label: 'Funding dates', say: 'Every notice, and a calendar file' }, { href: '/health-centers/federal-grants/', label: 'Federal grants', say: 'What each center drew, by year' }, { href: '/health-centers/picture/', label: 'Clinic picture', say: 'A map of who you serve' }] },
  { slug: 'doctor', group: 'care', phrase: 'am a doctor', job: 'Doctor', name: 'Doctor', hint: 'Who needs an agreement with you, opioid limits, and what to check before you prescribe',
    also: [{ href: '/for-clinics/insurer-says-no/', label: 'When a plan says no', say: 'What to say, and who can ask' }, { href: '/health-centers/shortage-areas/', label: 'Shortage areas', say: 'Where clinicians are short' }, { href: '/tools/schedule-designer/', label: 'Schedule Designer', say: 'Lay out a provider’s week' }] },
  { slug: 'nurse-practitioner', group: 'care', phrase: 'am a nurse practitioner', job: 'Nurse practitioner', name: 'Nurse practitioner', hint: 'Agreements, hours and what you may prescribe',
    also: [{ href: '/health-centers/shortage-areas/', label: 'Shortage areas', say: 'Where clinicians are short' }, { href: '/for-clinics/no-doctor-in-time/', label: 'A patient can’t be seen in time', say: 'Network exceptions' }, { href: '/tools/schedule-designer/', label: 'Schedule Designer', say: 'Lay out a provider’s week' }] },
  { slug: 'physician-assistant', group: 'care', phrase: 'am a physician assistant', job: 'Physician assistant', name: 'Physician assistant', hint: 'Agreements, who can supervise and what you may prescribe',
    also: [{ href: '/health-centers/shortage-areas/', label: 'Shortage areas', say: 'Where clinicians are short' }, { href: '/for-clinics/no-doctor-in-time/', label: 'A patient can’t be seen in time', say: 'Network exceptions' }, { href: '/tools/schedule-designer/', label: 'Schedule Designer', say: 'Lay out a provider’s week' }] },
  { slug: 'nurse', group: 'care', phrase: 'am a nurse', job: 'Nurse', name: 'Nurse', hint: 'What an RN and an LPN may do, and what can be handed down',
    also: [{ href: '/for-clinics/care-interrupted/', label: 'Care is interrupted', say: 'When a doctor leaves or a plan changes' }, { href: '/tools/schedule-designer/', label: 'Schedule Designer', say: 'Lay out a provider’s week' }, { href: '/for-clinics/', label: 'Patients stuck with a plan', say: 'What to say, and a sheet to print' }] },
  { slug: 'medical-assistant', group: 'care', phrase: 'am a medical assistant', job: 'Medical assistant', name: 'Medical assistant', hint: 'Injections, vaccines, and who has to be there',
    also: [{ href: '/tools/schedule-designer/', label: 'Schedule Designer', say: 'Lay out a provider’s week' }, { href: '/for-clinics/', label: 'Patients stuck with a plan', say: 'What to say, and a sheet to print' }, { href: '/tools/fax-desk/', label: 'Fax Desk', say: 'Sort faxes in your browser' }] },
  { slug: 'behavioral-health', group: 'care', phrase: 'work in behavioral health', job: 'Behavioral health', name: 'Behavioral health', hint: 'Who can work alone, emergency holds, threats, and what stays private',
    also: [{ href: '/health-centers/shortage-areas/', label: 'Shortage areas', say: 'Where clinicians are short' }, { href: '/for-clinics/care-interrupted/', label: 'Care is interrupted', say: 'When a clinician leaves or a plan changes' }, { href: '/tools/schedule-designer/', label: 'Schedule Designer', say: 'Lay out a provider’s week' }] },
  { slug: 'pharmacist', group: 'care', phrase: 'am a pharmacist', job: 'Pharmacist', name: 'Pharmacist', hint: 'Vaccines, tests, what you may start, and what plans owe a pharmacy',
    also: [{ href: '/tools/pharmacy-payments/', label: 'Pharmacy Payments', say: 'Check payments in your browser' }, { href: '/registry/', label: 'Contract pharmacies', say: 'Who they are and who owns them' }, { href: '/laws/when-broken/', label: 'When a 340B law is broken', say: 'Letters that quote the law' }] },
  { slug: 'dental', group: 'care', phrase: 'work on the dental team', job: 'Dental team', name: 'Dental team', hint: 'When a hygienist may work with no dentist there, and who else may treat',
    also: [{ href: '/health-centers/shortage-areas/', label: 'Shortage areas', say: 'Where dentists are short' }, { href: '/tools/schedule-designer/', label: 'Schedule Designer', say: 'Lay out a provider’s week' }, { href: '/health-centers/records/', label: 'Your center’s record', say: 'Patients, services and money' }] },
  { slug: 'community-health-worker', group: 'care', phrase: 'am a community health worker', job: 'Community health worker', name: 'Community health worker', hint: 'Certificates, and what Medicaid pays for',
    also: [{ href: '/health-centers/work-rule/', label: 'The work rule by state', say: 'Who must show what, and when' }, { href: '/health-centers/zip-codes/', label: 'ZIP codes', say: 'Which centers see people from a ZIP code' }, { href: '/for-clinics/', label: 'Patients stuck with a plan', say: 'What to say, and a sheet to print' }] },
  { slug: 'telehealth', group: 'care', phrase: 'work in telehealth', job: 'Telehealth', name: 'Telehealth', hint: 'Consent, phone visits, other states’ licenses, and who pays',
    also: [{ href: '/tools/schedule-designer/', label: 'Schedule Designer', say: 'Lay out a provider’s week' }, { href: '/health-centers/shortage-areas/', label: 'Shortage areas', say: 'Where clinicians are short' }, { href: '/health-centers/medicare-medicaid/', label: 'State Medicaid pages', say: 'How each state pays health centers' }] },
  { slug: 'manager', group: 'whole', phrase: 'manage a clinic site', job: 'Site manager', name: 'Clinic site manager', hint: 'What each person on your team may do, and what to settle before you add a service',
    also: [{ href: '/tools/schedule-designer/', label: 'Schedule Designer', say: 'Lay out a provider’s week' }, { href: '/tools/sliding-fee/', label: 'Sliding fee scale', say: 'Turn pay stubs into a discount class' }, { href: '/for-clinics/', label: 'Patients stuck with a plan', say: 'What to say, and a sheet to print' }] },
  { slug: 'medical-records', group: 'whole', phrase: 'work in medical records', job: 'Medical records', name: 'Medical records and privacy', hint: 'Copies, prices, how long to keep a chart, and what to do when one gets out',
    also: [{ href: '/for-clinics/plan-rules/', label: 'Get the plan’s rules', say: 'What they must send you' }, { href: '/tools/fax-desk/', label: 'Fax Desk', say: 'Sort faxes in your browser' }, { href: '/tools/file-check/', label: 'File Check', say: 'Check a file in your browser' }] },
  { slug: 'hiring', group: 'whole', phrase: 'hire clinicians', job: 'Hiring', name: 'Hiring and recruiting', hint: 'What a new clinician needs before day one, and where clinicians are short',
    also: [{ href: '/health-centers/shortage-areas/', label: 'Shortage areas', say: 'Where clinicians are short' }, { href: '/health-centers/records/', label: 'Your center’s record', say: 'Patients, services and money' }, { href: '/tools/schedule-designer/', label: 'Schedule Designer', say: 'Lay out a provider’s week' }] },
  { slug: 'yearly-report', group: 'whole', phrase: 'work on data and reports', job: 'Data and reports', name: 'Data, quality and reporting', hint: 'What left the HRSA report, what is new, and what the state wants',
    also: [{ href: '/health-centers/report-changes/', label: 'Report changes', say: 'Line by line, since 2021' }, { href: '/health-centers/records/', label: 'Your center’s record', say: 'Patients, services and money' }, { href: '/tools/file-check/', label: 'File Check', say: 'Check a file in your browser' }] },
  { slug: 'leadership', group: 'whole', phrase: 'lead the whole health center', job: 'Leadership', name: 'Leadership and policy', hint: '340B bills and state laws, and what your board should hear',
    also: [{ href: '/laws/delivery-and-payment/', label: 'States side by side', say: 'Who has which 340B rule' }, { href: '/health-centers/records/', label: 'Your center’s record', say: 'Patients, services and money' }, { href: '/calendar/', label: 'The calendar', say: 'Hearings, sessions and deadlines' }] },
];
export const roleOf = (slug: string): Role => ROLES.find((r) => r.slug === slug)!;
export const rolePath = (role: string, code?: string): string => `${ROLE_HOME}${role}/${code ? `${code.toLowerCase()}/` : ''}`;
export const nameOf = (code: string): string => STATES.find((s) => s.code === code)!.name;
/** A heading's words inside a sentence: only the first letter changes, so HRSA and Medicaid stay as they are. */
export const lowerFirst = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
export const theOf = (code: string): string => (code === 'DC' ? 'the District of Columbia' : nameOf(code));

const once = <T>(make: () => T): (() => T) => { let held: T | undefined; return () => (held ??= make()); };
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** A long answer, sentence by sentence, so it can be read down the page. The words are the table's own. */
export const inPoints = (text: string): string[] => (text.length < 240 ? [text] : text.replace(/^Both[.] /, '').split(/(?<=[a-z)\d%’”]{2}[.])\s+(?=[A-Z])/).reduce<string[]>((out, piece) => { const last = out.at(-1); if (last !== undefined && (ABBR.test(last) || /^Code\b/.test(piece))) out[out.length - 1] = `${last} ${piece}`; else out.push(piece); return out; }, []));

// ---------------------------------------------------------------------------------------------
// Medicaid: the seven questions

/** Rules for some centers or some services come after the ones for most. */
const SPECIAL = /tribal|\b638\b|vaccin|immuniz|\bdental\b|\bdentist|\bnew (?:center|provider|clinic|FQHC|facilit)|newly (?:qualif|enroll|designat)|out-of-state/i;
const inOrder = (list: readonly Answer[]): Answer[] => [...list.filter((a) => !SPECIAL.test(a.answer.slice(0, 70))), ...list.filter((a) => SPECIAL.test(a.answer.slice(0, 70)))];
const heading = (words: string): boolean => words.length < 90 && !/[.;:]$/.test(words.trim());

const MEDICAID: Record<string, { ask: string; work: string }> = {
  billable_visit: { ask: 'What counts as a Medicaid visit, and how many fit in a day?', work: 'Check this before a second claim goes out for the same patient on the same day.' },
  managed_care: { ask: 'What if a Medicaid plan pays less than your rate?', work: 'Keep each plan’s payment beside your full rate. The gap between them is what this rule is about.' },
  method: { ask: 'Which rate does Medicaid pay you?', work: 'Find out which of these your center is on. The other answers follow from it.' },
  yearly_update: { ask: 'What moves the Medicaid rate each year?', work: 'Load the new rate before the first claim of the new rate year.' },
  published_rates: { ask: 'Where is your rate posted?', work: 'Match the posted rate with the one in your billing system.' },
  scope_change: { ask: 'You add, drop or change a service. What does it take to move the rate?', work: 'Settle who files the request, and when, before the service opens.' },
  base_rate: { ask: 'What is a center’s base rate built on?', work: 'Before you budget a new site, ask the agency which rate it will start on.' },
};
/** A document and the place in it. A place that opens on the document's own name does not say it twice. */
const placeOf = (title: string, page: string): string => {
  const [name, rest] = [page.split(', ').slice(0, 2).join(', '), page.split(', ').slice(2).join(', ')];
  if (rest && /^Provider manual /.test(name) && title.toLowerCase().endsWith(name.toLowerCase())) return `${title}, ${rest}`;
  return /Manual, FQHC$/.test(title) && page.startsWith('Manual, ') ? `${title} manual, ${page.slice(8)}` : `${title}, ${page}`;
};
function medicaid(code: string, field: string): Item | null {
  const state = statePages().find((s) => s.code === code);
  const q = state?.questions.find((x) => x.field === field);
  const short = shortOf(code, field);
  if (!q || q.status !== 'found' || !short) return null;
  const SHOWN = 2;
  const key = `${code}:${field}`;
  const plain = (words.plain as Record<string, string[]>)[key];
  return {
    id: field.replace(/_/g, '-'),
    ...MEDICAID[field]!,
    short: (words.short as Record<string, string>)[key] ?? short,
    ...(plain ? { plain } : {}),
    parts: inOrder(q.answers).slice(0, SHOWN).map((a) => {
      const quote = a.quotes.find((x) => !heading(x.text)) ?? a.quotes[0];
      return { say: [a.answer], passages: quote ? [{ words: quote.text, cite: placeOf(quote.from?.title ?? a.document, quote.page), href: quote.from?.url ?? a.url, dated: quote.from?.dated ?? a.dated }] : [] };
    }),
    more: { href: `${statePath(code)}#${field}`, label: q.answers.length > SHOWN ? `All ${q.answers.length} passages on this` : 'On the state’s Medicaid page' },
  };
}

// ---------------------------------------------------------------------------------------------
// The work rule and Medicare

function ruleNow(s: ReturnType<typeof statusOf>): string {
  if (s.group === 'no_pause' && s.start) return `No pause: it ${s.start <= BUILD_DAY ? 'began' : 'begins'} ${formatDay(s.start)}`;
  if (s.group === 'waiver' && s.pause_end) return `Paused to ${formatDay(s.pause_end)}; it reaches only waiver members`;
  return standing(s);
}
function workRule(code: string): Item {
  const s = statusOf(code);
  return {
    id: 'work-rule',
    ask: 'Where does Medicaid’s work rule stand here?',
    short: ruleNow(s),
    work: 'Give the front desk one answer for patients who ask.',
    parts: [{ say: [stateSentence(s), ...(s.note ? [s.note] : [])], passages: s.quote ? [{ words: s.quote.words, cite: s.quote.label, href: s.quote.url, ...(s.quote.day ? { dated: formatDay(s.quote.day) } : {}) }] : [] }],
    more: { href: `${WORK_RULE_PATH}${code.toLowerCase()}/`, label: 'The state’s work rule page' },
  };
}
const medicareNow = once(() => rateLine().at(-1)!);
function medicare(): Item {
  const now = medicareNow();
  return {
    id: 'medicare',
    ask: 'What does Medicare pay for a visit?',
    short: `$${now.rate} in ${now.year}, times your area’s factor`,
    work: 'Load it before the first claim for a visit in the new year.',
    parts: [{ say: [`This is the national base rate, ${now.change}% above the year before. An area factor moves it up or down for each place.`], passages: [{ words: now.quote, cite: now.document.split(';')[0]!, href: now.url, dated: formatDay(now.date) }] }],
    more: { href: '/health-centers/medicare-medicaid/', label: 'The rate year by year' },
  };
}

// ---------------------------------------------------------------------------------------------
// 340B: laws, reports, bills, sessions

const pairs = once(() => new Map(places().map((p) => [p.code, p])));
const lawPart = (law: Law, link = true): Part => ({
  name: lawName(law),
  ...(link ? { href: `${lawsPath(law.state)}#${law.lawId}` } : {}),
  say: [law.summary, law.limits].filter(Boolean),
  passages: law.quote ? [{ words: law.quote, cite: law.citation || law.bill || law.act, href: law.sourceUrl }] : [],
});
const NO_LAW = 'No, the state has no law on this';
function rule(code: string, which: 'delivery' | 'payment'): Item {
  const held = pairs().get(code)![which];
  const live = held && !held.over ? held : null;
  const delivery = which === 'delivery';
  return {
    id: which,
    ask: delivery ? 'Does state law protect your contract pharmacy?' : 'Does state law protect what payers pay for 340B?',
    short: live
      ? delivery
        ? live.court ? 'Yes, but a court has blocked it for some drug makers' : 'Yes, it limits what drug makers may do'
        : 'Yes, it limits what payers may do'
      : NO_LAW,
    ...(live ? { work: delivery ? 'When an order is refused, save the date, the drug and the reason given. A complaint starts with those.' : 'Set the 340B payment beside what the same payer pays for the same drug outside 340B.' } : {}),
    parts: live ? live.laws.map((l) => lawPart(l.law)) : [{ say: [`${cap(theOf(code))} has no law on ${delivery ? 'delivery to contract pharmacies' : 'what payers may do to 340B providers'}.`], passages: [] }],
    more: { href: '/laws/delivery-and-payment/', label: 'Compare the states' },
  };
}
const reports = once(() => reportingLaws());
const reportsOf = (code: string) => reports().filter((l) => l.state === code);
/** Health centers may start after everyone else, and that is the date this reader needs. */
const laterStart = (who: string): string => { const year = /health centers start in (\d{4})/.exec(who)?.[1]; return year ? `; health centers start in ${year}` : ''; };
/** Where in a law a passage stands. A place that names its own code is a whole citation already. */
const placeIn = (law: Law, at: string): string => (/^(?:§|section|sec\.|subd|subsection|paragraph|Item)/i.test(at) ? `${law.citation || law.bill}, ${at}` : at);
/** The page of the very section cited, on the two sites whose addresses end in the section's number. */
export function sectionUrl(url: string, cite: string): string {
  const ohio = /^https:\/\/codes\.ohio\.gov\/ohio-revised-code\/section-[\d.]+$/.test(url) && /R\.C\. (\d+\.\d+)/.exec(cite)?.[1];
  if (ohio) return `https://codes.ohio.gov/ohio-revised-code/section-${ohio}`;
  const welfare = /lawCode=WIC&sectionNum=[\d.]+$/.test(url) && /\b(14124\.\d+)/.exec(cite)?.[1];
  return welfare ? url.replace(/sectionNum=.*$/, `sectionNum=${welfare}.`) : url;
}
/** Who files is most of the answer in these states, so it comes first. Every other state's law reaches every 340B covered entity, or names health centers. */
const REPORT_ANSWER: Record<string, string> = {
  CA: 'No, unless your organization meets the law’s test for a price manipulator',
  CO: 'No. Hospitals file, with their community benefit report; health centers do not',
  IN: 'No. Hospitals report before April 1; health centers do not',
  ME: 'No. Hospitals report every year; health centers do not',
  VA: 'Yes, every quarter, if you dispense 340B drugs to Medicaid patients',
  VT: 'No. Hospitals report by January 31; health centers do not',
};
/** True where the law asks for no report from a health center. */
export const notOurs = (code: string): boolean => REPORT_ANSWER[code]?.startsWith('No.') ?? false;
function reporting(code: string): Item | null {
  const laws = reportsOf(code);
  if (laws.length === 0) return null;
  const first = laws[0]!, own = REPORT_ANSWER[code];
  return {
    id: 'reporting',
    ask: 'Do you file a 340B report with the state?',
    short: own ?? `Yes, each year, to ${lowerThe(first.to)}${laterStart(first.who)}`,
    work: notOurs(code) ? 'If a hospital runs your clinic, ask who there files it.' : 'Read who has to file before you put the date on your calendar.',
    parts: laws.map((l) => ({
      name: lawName(l.law),
      say: [...(l.due.kind === 'yearly' && nextDay(l.due) ? [`Next date in the law: ${l.due.before ? 'before ' : ''}${formatDay(nextDay(l.due))}.`] : []), `Who files: ${l.who.replace(/\.?$/, '.')}`, ...(l.due.say ? [l.due.say] : [])],
      passages: [{ words: l.due.words, cite: placeIn(l.law, l.due.at), href: sectionUrl(l.law.sourceUrl, l.due.at) }],
    })),
    more: { href: REPORTING_LAWS_PATH, label: 'Every state’s reporting law' },
  };
}
/** Who receives a report, in a few words: the rest of the entry is said in the answer. */
const lowerThe = (s: string): string => s.split(/[.]|, (?:by|which|according)\b/)[0]!.replace(/^The /, 'the ').replace(/^An? /, (m) => m.toLowerCase());
function late(code: string): Item | null {
  const laws = reportsOf(code);
  if (laws.length === 0 || notOurs(code)) return null;
  return {
    id: 'late',
    ask: 'What if that report is late?',
    short: /something else/.test(laws[0]!.late.short) ? 'The law names no penalty for that' : laws[0]!.late.short,
    parts: laws.map((l) => ({ name: lawName(l.law), say: [l.late.say], passages: [{ words: l.late.words, cite: placeIn(l.law, l.late.at), href: l.late.href ?? sectionUrl(l.law.sourceUrl, l.late.at) }] })),
  };
}
const broken = once(() => whenBroken());
function whoActs(code: string): Item | null {
  const laws = broken().filter((b) => b.law.state === code && b.letter !== null);
  if (laws.length === 0) return null;
  const sue = laws.filter((b) => b.law.whoCanAct.clinic === 'yes').length;
  const named = [...new Set(laws.flatMap((b) => b.law.whoCanAct.agencies.map((a) => a.name)))];
  // Two laws can name one office, each with another beside it: "Attorney General or a district attorney". The office is named once.
  const heads = new Map<string, string[]>();
  for (const name of named) { const [head, ...others] = name.split(' or '); heads.set(head!, [...(heads.get(head!) ?? []), ...others]); }
  const offices = [...heads].map(([head, others]) => { const rest = [...new Set(others)].sort((a, b) => Number(a.startsWith('another')) - Number(b.startsWith('another'))); return rest.length === 0 ? head : `${[head, ...rest.slice(0, -1)].join('; ')} or ${rest.at(-1)}`; }).map((name, n) => (n === 0 ? name : `the ${name.replace(/^The /, '')}`)).join(', ').replace(/, (?=[^,]*$)/, heads.size > 2 && [...heads.values()].some((x) => x.length > 1) ? ', and ' : ' and ').replaceAll('; ', ', ');
  return {
    id: 'who-acts',
    ask: 'Someone breaks one of these laws. Who can act?',
    short: sue === laws.length ? 'Your clinic can sue' : sue > 0 ? `Your clinic can sue under ${sue} of ${laws.length} laws` : offices ? `The ${offices.replace(/^The /, '')}` : 'The law names no one',
    work: 'Start with a letter that quotes the law.',
    parts: laws.map((b) => {
      const quote = b.sue[0] ?? b.penalties[0];
      return { name: lawName(b.law), say: [b.law.enforcement], passages: quote ? [{ words: quote.quote, cite: quote.section, href: sectionUrl(b.law.sourceUrl, quote.section) }] : [] };
    }),
    more: { href: `${lawsPath(code)}#when-broken`, label: 'Letters and complaint offices' },
  };
}
function medicaidLaws(code: string): Item | null {
  // A law already shown for delivery or for payers is not shown a second time.
  const shown = new Set([pairs().get(code)!.delivery, pairs().get(code)!.payment].flatMap((h) => (h && !h.over ? h.laws.map((x) => x.law.lawId) : [])));
  const laws = lawsOf(getLaws(), code).filter((l) => l.kinds.includes('medicaid') && !shown.has(l.lawId));
  return laws.length === 0 ? null : { id: 'medicaid-drugs', ask: 'Which law covers 340B drugs in Medicaid?', short: laws.map(lawName).join('; '), work: 'Check that your Medicaid claims for 340B drugs follow it.', parts: laws.map((l) => lawPart(l)) };
}
function onTheBooks(code: string): Item | null {
  const laws = lawsOf(getLaws(), code);
  if (laws.length === 0) return null;
  const newest = laws.map((l) => l.sessionYear).sort().at(-1)!;
  return { id: 'laws', ask: 'Which 340B laws does the state have?', short: laws.length === 1 ? `One, from ${newest}` : `${cap(WORDS[laws.length] ?? String(laws.length))}, the newest from ${newest}`, parts: [...laws].reverse().map((l) => lawPart(l)), more: { href: lawsPath(code), label: 'The state’s laws page' } };
}
const WORDS: Record<number, string> = { 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six' };
function madePublic(code: string): Item | null {
  const row = lawsCompared().find((r) => r.state === code);
  return row ? { id: 'public', ask: 'What does the state make public about 340B?', short: PUBLIC_FORM_LABEL[row.form], work: 'Read your own report the way a reporter will.', parts: [{ say: [row.what, row.public], passages: [] }], more: { href: LAWS_COMPARED_PATH, label: 'Reporting laws compared' } } : null;
}
const BILLS_SHOWN = 4;
/** What became of the bills that are no longer moving: ", 2 of them now law", ", 1 now law and 8 that did not pass". */
function doneWords(data: ReturnType<typeof getBills>, all: readonly Bill[]): string {
  const over = all.filter((b) => isFinished(data, b)), law = over.filter((b) => b.stage === 'Became law').length, not = over.length - law;
  if (over.length === 0 || over.length === all.length) return '';
  return not === 0 ? `, ${law} of them now law` : law === 0 ? `, ${not} of which did not pass` : `, ${law} now law and ${not} that did not pass`;
}
const billsOf = (code: string): Bill[] => getBills().bills.filter((b) => b.place === code);
function bills(code: string): Item | null {
  const all = billsOf(code);
  if (all.length === 0) return null;
  const data = getBills();
  const open = inPageOrder(all.filter((b) => !isFinished(data, b)));
  const shown = open.length > 0 ? open : inPageOrder(all.filter((b) => isFinished(data, b)));
  return {
    id: 'bills',
    ask: 'What is moving in the legislature?',
    short: open.length > 0 ? `${count(open.length, 'bill')} that ${open.length === 1 ? 'names' : 'name'} 340B still in play` : `Nothing in play now; ${count(all.length, 'earlier bill')} that ${all.length === 1 ? 'names' : 'name'} 340B`,
    parts: shown.slice(0, BILLS_SHOWN).map((b) => ({
      name: b.bill,
      href: billHref(b),
      say: [b.summary || b.title, ...(b.stage ? [`${b.stage}${b.stageDate ? `, ${formatDay(b.stageDate)}` : ''}.`] : [])],
      passages: [],
      ...(b.textUrl || b.billUrl ? { read: { href: b.textUrl || b.billUrl, label: 'Read the bill' } } : {}),
    })),
    more: { href: billsPath(code), label: all.length > BILLS_SHOWN ? `All ${all.length} bills${doneWords(data, all)}` : 'The state’s bills page' },
  };
}
function sessionDays(code: string): { starts?: string; ends?: string; link: string } | null {
  const coming = eventsOf(getCalendar(), code).filter((e) => e.day > BUILD_DAY && (e.kind === 'session starts' || e.kind === 'session ends')).sort((a, b) => a.day.localeCompare(b.day));
  if (coming.length === 0) return null;
  const first = coming[0]!;
  if (first.kind === 'session ends') return { ends: first.day, link: first.link };
  const end = coming.find((e) => e.kind === 'session ends' && e.day > first.day);
  return { starts: first.day, ...(end ? { ends: end.day } : {}), link: first.link };
}
function session(code: string): Item | null {
  const days = sessionDays(code);
  if (!days) return null;
  const { starts, ends } = days;
  return {
    id: 'session',
    ask: 'When does the legislature meet?',
    short: starts ? (ends ? `${formatDay(starts)} to ${formatDay(ends)}` : `From ${formatDay(starts)}`) : `The last day of this session is ${formatDay(ends!)}`,
    work: 'Plan visits and testimony inside these days.',
    parts: [{ say: [...(starts && ends && Date.parse(ends) - Date.parse(starts) > 400 * 864e5 ? ['This is a two-year session. Lawmakers do not meet on every day of it.'] : []), `These are the days the state’s calendar held on ${formatDay(BUILD_DAY)}. A legislature can end early or be called back.`], passages: [] }],
    more: { href: calendarPath(code), label: 'The state’s calendar' },
  };
}

// ---------------------------------------------------------------------------------------------
// The pages

type Make = (code: string) => Item | null;
const m = (field: string): Make => (code) => medicaid(code, field);
const q = (key: string): Make => (code) => ruleRow(code, key);
/** A federal rule and the state's, in the order the reader needs them. */
const pair = (fed: () => Item, key: string): Make[] => [(x) => (LONGER.includes(x) ? fed() : ruleRow(x, key)), (x) => (LONGER.includes(x) ? ruleRow(x, key) : fed())];
const COPIES = [...pair(FED.copies, 'C2.copy_time'), q('C2.price'), () => FED.price()];
const REPORTS = [q('C4.child'), q('C4.older_adult'), q('C4.disease'), q('C4.injury')];
const MINORS = ['general', 'sti_hiv', 'contraception', 'pregnancy', 'mental_health', 'substance_use', 'vaccines', 'parent_access', 'abortion'].map((k) => q(`A7.${k}`));
const YOUNG = { id: 'young', name: 'When the patient is under 18', end: under18 } as const;
const HAND = [q('D2.who_may'), q('D2.clinic_license'), q('D2.label')];
const c = (key: string): Make => (code) => CLINICAL[key]!(code);
const STUCK = (href: string, label: string, say: string): { href: string; label: string; say: string } => ({ href, label, say });
/** What each role asks, in the order the work happens. */
const PLAN: Record<string, readonly { id: string; name: string; make: readonly Make[]; link?: Moment['link']; end?: (code: string) => string[] }[]> = {
  'front-desk': [
    { id: 'pay', name: 'When you ask for payment', make: [sliding, () => slidingInsured(), () => slidingProof()] },
    { id: 'keep', name: 'When a patient asks about Medicaid', make: [workRule, mustShow] },
    { id: 'bill', name: 'When they can’t pay a bill', make: [q('B4.barred'), q('B5.help'), q('B5.credit')] },
    { id: 'language', name: 'When they speak another language', make: [() => FED.interpreter(), q('C5.must_offer'), q('C5.who_may')] },
    { ...YOUNG, make: [q('A7.general'), q('A7.parent_access')] },
    { id: 'charts', name: 'When they want their records', make: COPIES },
    { id: 'upset', name: 'When a plan lets them down', make: [], link: STUCK('/for-clinics/', 'A sheet to print and hand over', 'For a denial, a long wait, stuck equipment or a doctor who left') },
    { id: 'video', name: 'When the visit is by video or phone', make: [c('consent')] },
  ],
  enrollment: [
    { id: 'rule', name: 'The rule in your state', make: [workRule, firstLoss, whichMonths] },
    { id: 'help', name: 'When you sit down with someone', make: [mustShow, leftOut] },
    { id: 'uncovered', name: 'When they can’t get covered', make: [sliding, () => slidingInsured()] },
  ],
  referrals: [
    { id: 'short', name: 'Before you send it', make: [shortage] },
    { id: 'cost', name: 'When cost is the problem', make: [() => slidingInsured()] },
  ],
  'prior-auth': [
    { id: 'ask', name: 'When you send the request', make: [q('B2.decide'), () => FED.decide(), q('B2.step_therapy')] },
    { id: 'no', name: 'When they say no', make: [q('B2.who_may_deny'), () => FED.deny()] },
    { id: 'yes', name: 'When they say yes', make: [q('B2.approval_lasts'), () => FED.lasts()] },
    { id: 'change', name: 'When coverage may change', make: [workRule, firstLoss] },
    { id: 'late', name: 'When a private insurer drags its feet', make: [q('B1.pay')] },
  ],
  outreach: [
    { id: 'tell', name: 'What to tell people', make: [sliding, () => slidingInsured()] },
    { id: 'keep', name: 'Who may lose Medicaid', make: [workRule, mustShow, leftOut] },
  ],
  billing: [
    { id: 'claim', name: 'On the claim', make: [m('billable_visit'), m('method'), q('B7.same_day'), q('B7.file_by'), q('B7.supervised')] },
    { id: 'paid', name: 'When a payer pays', make: [m('managed_care'), q('B1.pay'), q('B1.late'), () => FED.pay()] },
    { id: 'back', name: 'When an insurer wants money back', make: [q('B3.back'), q('B3.notice')] },
    { id: 'patient', name: 'Before you bill the patient', make: [q('B4.barred'), q('B5.help'), q('B5.interest'), q('B5.credit'), q('B5.collect')] },
    { id: 'join', name: 'When a new clinician joins', make: [q('B6.time'), q('B6.waiting')] },
    { id: 'rate', name: 'When the rate moves', make: [m('yearly_update'), m('published_rates'), () => medicare()] },
    { id: 'video', name: 'For a video or phone visit', make: [c('tele-medicaid'), q('B7.telehealth'), c('tele-same')] },
  ],
  finance: [
    { id: 'which', name: 'What you are paid', make: [m('method'), m('published_rates'), () => medicare()] },
    { id: 'change', name: 'Before you change something', make: [m('scope_change'), m('base_rate')] },
    { id: 'back', name: 'When an insurer wants money back', make: [q('B3.back'), q('B3.notice')] },
    { id: 'year', name: 'Every year', make: [m('yearly_update'), workRule] },
  ],
  pharmacy: [
    { id: 'order', name: 'When you order', make: [(x) => rule(x, 'delivery')] },
    { id: 'claim', name: 'When you bill', make: [(x) => rule(x, 'payment'), medicaidLaws] },
    { id: 'report', name: 'When you report', make: [reporting, late] },
    { id: 'plan', name: 'When a plan pays, audits or steers', make: [q('D3.payment'), q('D3.audits'), q('D3.choice')] },
    { id: 'wrong', name: 'When something goes wrong', make: [whoActs] },
    { id: 'next', name: 'What may change', make: [bills] },
  ],
  grants: [
    { id: 'any', name: 'Any community', make: fundItems(false) },
    { id: 'rural', name: 'Rural places', make: fundItems(true) },
    { id: 'case', name: 'For your case', make: [shortage] },
  ],
  doctor: [
    { id: 'team', name: 'When you work with others', make: [(x) => renamed(c('np-agreement')(x), 'np-agreement', 'Does a nurse practitioner need an agreement with you?'), (x) => renamed(c('np-partner')(x), 'np-terms', 'On what terms, and what ends it?'), (x) => renamed(c('pa-agreement')(x), 'pa-agreement', 'Does a physician assistant need an agreement with you?'), (x) => renamed(c('pa-partner')(x), 'pa-terms', 'On what terms, for a physician assistant?'), c('pa-many'), c('ma-shots')] },
    { id: 'pad', name: 'Before you prescribe', make: [c('md-card'), c('md-days'), c('md-check'), c('md-class'), c('md-bup')] },
    { id: 'video', name: 'By video or phone', make: [c('exam'), () => federalVideo, () => federalBuprenorphine, c('out-of-state')] },
    { id: 'plan', name: 'When a plan must approve it', make: [q('B2.decide'), q('B2.step_therapy'), q('B2.who_may_deny')] },
    { id: 'hand', name: 'When you hand out drugs', make: HAND },
    { id: 'must', name: 'What you must report', make: REPORTS },
    { ...YOUNG, make: MINORS },
  ],
  'nurse-practitioner': [
    { id: 'start', name: 'Before you see patients', make: [c('np-agreement'), c('np-other'), c('np-partner')] },
    { id: 'pad', name: 'Before you prescribe', make: [c('np-drugs'), c('np-card'), c('np-days'), c('np-check'), c('np-class'), c('np-bup')] },
    { id: 'video', name: 'By video or phone', make: [c('np-exam'), () => federalVideo, () => federalBuprenorphine, c('np-elsewhere')] },
    { id: 'must', name: 'What you must report', make: REPORTS },
    { ...YOUNG, make: MINORS },
  ],
  'physician-assistant': [
    { id: 'start', name: 'Before you see patients', make: [c('pa-agreement'), c('pa-other'), c('pa-partner'), c('pa-many')] },
    { id: 'pad', name: 'Before you prescribe', make: [c('pa-drugs'), c('pa-card'), c('pa-days'), c('pa-check'), c('pa-class'), c('pa-bup')] },
    { id: 'video', name: 'By video or phone', make: [c('pa-exam'), () => federalVideo, () => federalBuprenorphine, c('pa-elsewhere')] },
    { id: 'must', name: 'What you must report', make: REPORTS },
    { ...YOUNG, make: MINORS },
  ],
  nurse: [
    { id: 'license', name: 'On your own license', make: [c('rn'), c('lpn')] },
    { id: 'hand', name: 'When you hand something down', make: [c('delegation'), c('ma-shots'), c('ma-vaccines')] },
    { id: 'line', name: 'In another state', make: [c('compacts')] },
    { id: 'must', name: 'What you must report', make: REPORTS },
    { ...YOUNG, make: MINORS },
  ],
  'medical-assistant': [
    { id: 'do', name: 'What you may give', make: [c('ma-shots'), c('ma-vaccines')] },
    { id: 'who', name: 'Who is in charge of it', make: [c('ma-presence')] },
    { id: 'from', name: 'When a nurse hands you a task', make: [c('delegation')] },
    { id: 'must', name: 'What you must report', make: [q('C4.child'), q('C4.older_adult')] },
  ],
  'behavioral-health': [
    { id: 'license', name: 'On whose license', make: [c('bh-own'), c('bh-super')] },
    { id: 'crisis', name: 'In a crisis', make: [c('bh-hold'), c('bh-warn')] },
    { id: 'private', name: 'What stays private', make: [c('bh-privacy')] },
    { id: 'video', name: 'By video or phone', make: [c('consent'), c('compacts')] },
    { ...YOUNG, make: [q('A7.mental_health'), q('A7.substance_use'), q('A7.general'), q('A7.parent_access')] },
    { id: 'must', name: 'What you must report', make: REPORTS },
    { id: 'paid', name: 'When you bill Medicaid', make: [q('B7.supervised'), q('B7.same_day'), q('B7.telehealth'), q('E2.peers')] },
    { id: 'next', name: 'What is changing', make: [c('bh-next')] },
  ],
  telehealth: [
    { id: 'before', name: 'Before the visit', make: [c('consent'), c('audio')] },
    { id: 'line', name: 'Across the state line', make: [c('compacts'), c('out-of-state')] },
    { id: 'pad', name: 'Before a prescription', make: [c('exam'), () => federalVideo, () => federalBuprenorphine] },
    { id: 'paid', name: 'Getting paid', make: [c('tele-medicaid'), q('B7.telehealth'), c('tele-private'), c('tele-same')] },
  ],
  manager: [
    { id: 'team', name: 'Who may do what', make: [c('ma-shots'), c('ma-vaccines'), c('ma-presence'), c('delegation'), c('lpn')] },
    { id: 'change', name: 'Before you add a service', make: [m('scope_change'), m('billable_visit')] },
    { id: 'open', name: 'Before you open, move or build', make: [q('C1.license'), q('C1.health_centers'), q('C1.other_approvals')] },
    { id: 'drugs', name: 'Before you keep drugs on site', make: HAND },
    { id: 'staff', name: 'What you owe your staff', make: [q('C6.sick_leave'), q('C6.breaks'), q('C6.violence')] },
    { id: 'language', name: 'When a patient speaks another language', make: [() => FED.interpreter(), q('C5.must_offer'), q('C5.who_may'), q('C5.medicaid_pays')] },
    { id: 'desk', name: 'At the front desk', make: [sliding, workRule] },
  ],
  hiring: [
    { id: 'need', name: 'Where clinicians are short', make: [shortage] },
    { id: 'offer', name: 'Before you make an offer', make: [(x) => renamed(c('np-agreement')(x), 'np-agreement', 'Will a nurse practitioner need an agreement?'), (x) => renamed(c('pa-agreement')(x), 'pa-agreement', 'Will a physician assistant need an agreement?'), c('pa-many'), (x) => renamed(c('bh-own')(x), 'bh-own', 'Which behavioral health clinicians can work on their own license?'), (x) => renamed(c('bh-super')(x), 'bh-super', 'Which behavioral health clinicians need a supervisor?')] },
    { id: 'first', name: 'Before their first prescription', make: [(x) => renamed(c('np-drugs')(x), 'np-drugs', 'What can a nurse practitioner prescribe?'), (x) => renamed(c('pa-drugs')(x), 'pa-drugs', 'What can a physician assistant prescribe?'), c('np-card'), c('np-class')] },
    { id: 'license', name: 'If they come from another state', make: [c('compacts'), c('out-of-state')] },
    { id: 'join', name: 'Before a plan pays for their visits', make: [q('B6.time'), q('B6.waiting')] },
    { id: 'contract', name: 'In the contract', make: [q('C6.noncompete')] },
  ],
  'yearly-report': [
    { id: 'hrsa', name: 'For HRSA', make: [() => reportDue(), () => reportLeaving(), () => reportNew()] },
    { id: 'state', name: 'For the state', make: [reporting, late, madePublic] },
  ],
  leadership: [
    { id: 'now', name: 'In play now', make: [bills, session] },
    { id: 'books', name: 'On the books', make: [onTheBooks, madePublic] },
    { id: 'money', name: 'Behind the budget', make: [m('method'), workRule] },
    { id: 'open', name: 'The clinic’s own license', make: [q('C1.license'), q('C1.health_centers')] },
    { id: 'breach', name: 'If records get out', make: [() => FED.breachPeople(), q('C3.tell_people'), () => FED.breachState(), q('C3.tell_state')] },
  ],
  'medical-records': [
    { id: 'charts', name: 'When someone asks for copies', make: COPIES },
    { id: 'shelf', name: 'How long you keep them', make: [q('C2.keep_adults'), q('C2.keep_children')] },
    { id: 'guard', name: 'Before you send one out', make: [q('C3.stricter')] },
    { id: 'breach', name: 'If records get out', make: [() => FED.breachPeople(), q('C3.tell_people'), () => FED.breachState(), q('C3.tell_state'), q('C3.hipaa_excuse')] },
    { ...YOUNG, make: [q('A7.parent_access')] },
  ],
  pharmacist: [
    { id: 'self', name: 'What you may do yourself', make: [q('D1.vaccines'), q('D1.tests'), q('D1.prescribe')] },
    { id: 'clinic', name: 'When the clinic hands out drugs', make: HAND },
    { id: 'plan', name: 'When a plan pays, audits or steers', make: [q('D3.payment'), q('D3.audits'), q('D3.choice')] },
  ],
  dental: [
    { id: 'chair', name: 'Who may do what', make: [q('E1.hygienist'), q('E1.therapist')] },
    { id: 'site', name: 'Outside a dental office', make: [q('E1.health_centers')] },
  ],
  'community-health-worker': [
    { id: 'you', name: 'Your own work', make: [q('E2.chw_certificate'), q('E2.chw_medicaid')] },
    { id: 'with', name: 'The people you work beside', make: [q('E2.peers'), q('E2.doulas'), q('E2.midwives')] },
  ],
};
/** The same answer, asked by whoever hires. */
const renamed = (i: Item | null, id: string, ask: string): Item | null => { if (!i) return null; const { work: _, ...rest } = i; return { ...rest, id, ask }; };
/** What an answer means for one job, where the usual line speaks to another. */
const FOR: Record<string, Record<string, string>> = {
  'work-rule': { enrollment: 'Tell people where the rule stands before they ask.', 'prior-auth': 'Check coverage again on the day of service, not only when the request goes in.', outreach: 'Say this first at an event. It is what people have heard about.', finance: 'Use this answer when you plan for patients who may lose Medicaid.', manager: 'Give the front desk one answer for patients who ask.', leadership: 'Tell your board where the rule stands.' },
  shortage: { referrals: 'Expect a wait where the count is high, and ask the plan in writing for someone who can see the patient.', grants: 'Look up the designation for your sites and quote its number and score in the application.' },
  sliding: { outreach: 'Say “by income, with or without insurance”. Many people think it is only for the uninsured.', enrollment: 'Offer this the same day someone is turned down for coverage.' },
  'first-loss': { 'prior-auth': 'From this date, a yes from the plan is no promise that the patient is still covered.' },
  consent: { 'front-desk': 'Ask when you book the visit, and write down the answer.' },
  injections: { doctor: 'You answer for the task you hand over. Know who was trained, and how.' },
  registration: { hiring: 'Put the DEA registration, and any state one, on the start-date checklist.' },
  'scope-change': { manager: 'Tell finance before the service opens. A late request can cost you the new rate.' },
};
/** Where the work rule does not apply, a budget has nothing to do about it. */
const idle = (i: Item): Item => { const { work: _, ...rest } = i; return rest; };
/** The same for the work rule, where it reaches adults in the state. */
const REACHED: Record<string, string> = { enrollment: 'Tell people this before they ask: it settles which papers they need, and when.', finance: 'Budget for some Medicaid patients to become uninsured once the rule can end coverage.', leadership: 'Ask for a count of the adults it could reach before your next board meeting.' };
/** The question a job's page opens on: without its answer the page is not made. */
const NEEDS: Record<string, string> = { nurse: 'rn' };
/** Which Medicaid questions a role asks: the ones with no answer are listed at the end of its page. */
const ASKED: Record<string, readonly string[]> = {
  billing: ['billable_visit', 'method', 'managed_care', 'yearly_update', 'published_rates'],
  finance: ['method', 'scope_change', 'base_rate', 'yearly_update', 'published_rates'],
  leadership: ['method'],
};
const HAS_RULE = ['front-desk', 'enrollment', 'prior-auth', 'outreach', 'finance', 'manager', 'leadership'];

function dates(role: string, code: string): DateLine[] {
  const lines: DateLine[] = [];
  const now = medicareNow();
  if ((role === 'billing' || role === 'finance') && `${now.year}-01-01` >= BUILD_DAY) lines.push({ day: `${now.year}-01-01`, say: `Medicare’s base rate becomes $${now.rate}`, href: '#medicare' });
  const s = statusOf(code);
  if ((role === 'billing' || HAS_RULE.includes(role)) && s.pause_end && s.pause_end >= BUILD_DAY) lines.push({ day: s.pause_end, say: s.group === 'delay' ? 'Last day before Medicaid’s work rule can start' : 'Medicaid’s work rule: the pause ends', href: role === 'billing' ? `${WORK_RULE_PATH}${code.toLowerCase()}/` : '#work-rule' });
  if (role === 'pharmacy' || role === 'yearly-report' || role === 'leadership') {
    for (const law of notOurs(code) ? [] : reportsOf(code)) {
      const day = law.due.kind === 'yearly' ? nextDay(law.due) : '';
      if (day) lines.push({ day, ...(law.due.kind === 'yearly' && law.due.before ? { before: true as const } : {}), say: `340B report due to ${lowerThe(law.to)}${laterStart(law.who)}`, href: role === 'leadership' ? REPORTING_LAWS_PATH : '#reporting' });
    }
  }
  if (role === 'telehealth' && VIDEO_ENDS >= BUILD_DAY) lines.push({ day: '2027-06-15', say: 'DEA expects its telehealth registration to be open by this day', href: '#federal-video' }, { day: VIDEO_ENDS, say: 'The rule that allows controlled drugs by video, with no in-person exam first, ends', href: '#federal-video' });
  if (role === 'pharmacy' || role === 'leadership') {
    const days = sessionDays(code);
    const to = role === 'leadership' ? '#session' : calendarPath(code);
    if (days?.starts) lines.push({ day: days.starts, say: 'The legislature opens', href: to });
    if (days?.ends) lines.push({ day: days.ends, say: 'The session is due to end', href: to });
  }
  return lines.sort((a, b) => a.day.localeCompare(b.day)).slice(0, 4);
}

/** A link names its document: a section number alone could belong to any law, contract or manual. */
export function namedCite(code: string, cite: string, href = ''): string {
  const bare = /^(?:§|ss?\. ?\d|c\. ?\d|[Ss]ec(?:tions?|s?\.) |Ch\. ?\d|C\.\d|[HWB]&[SIP] |Ch\.C\. )/.test(cite) || (['NE', 'UT', 'WI', 'HI', 'NH'].includes(code) && /^\d[\dA-Za-z.,-]*(?=[(;,:]|$)/.test(cite));
  // How each state's own rule books number a rule: Arizona and Utah R4-19-508, Michigan R 338.2411, New Hampshire He-P 301.02, Wisconsin N 6.02, Iowa 481—880.7, Tennessee 0450-01-.10.
  const rule = /^(?:R\d+-\d|R \d{3}\.|He-[A-Z] \d|N \d|\d{3}—\d|0\d{3}-\d|rr?\. ?\d)/.test(cite) || (code === 'DE' && /^\d{4} s\./.test(cite));
  if (rule) return `${nameOf(code)} rule ${cite.replace(/^rr?\. ?/, '')}`;
  if (!bare) return cite;
  if (/contract/i.test(href)) return `Medicaid contract, ${cite}`;
  if (/manual|medicaid-documents|lamedicaid/i.test(href)) return `Medicaid manual, ${cite}`;
  if (code === 'PA' && /^Sections? 2\d{3}/.test(cite)) return `Insurance Company Law of 1921, ${lowerFirst(cite)}`;
  return `${code === 'DC' ? 'D.C.' : nameOf(code)} ${/codeofarrules/.test(href) ? 'rules' : 'law'}, ${cite}`;
}
/** An answer with its dates written as the new pages write them. The law's own words are left alone. */
const inUsDays = (code: string) => (i: Item): Item => ({ ...i, ask: usDays(i.ask), short: usDays(i.short), ...(i.plain ? { plain: i.plain.map(usDays) } : {}), parts: i.parts.map((p) => ({ ...p, ...(p.name ? { name: usDays(p.name) } : {}), say: p.say.map(usDays), passages: p.passages.map((q) => ({ ...q, cite: usDays(namedCite(code, q.cite, q.href)), ...(q.dated ? { dated: usDays(q.dated) } : {}) })) })) });
const built = new Map<string, RolePage | null>();
/** A role's page for a state, or null where it would open on nothing of the state's own. */
export function rolePage(slug: string, code: string): RolePage | null {
  const key = `${slug}:${code}`;
  if (built.has(key)) return built.get(key)!;
  const noted = new Set<string>(), told = new Set<string>();
  const moments: Moment[] = PLAN[slug]!.map((x) => ({ id: x.id, name: x.name, ...(x.link ? { link: x.link } : {}), items: x.make.map((make) => make(code)).filter((i): i is Item => i !== null).map((i) => (slug === 'finance' && i.id === 'work-rule' && ['not_required', 'outside'].includes(statusOf(code).group) ? idle(i) : FOR[i.id]?.[slug] && !i.office ? { ...i, work: (i.id === 'work-rule' && isBroad(statusOf(code).group) ? REACHED[slug] : undefined) ?? FOR[i.id]![slug]! } : i)).map((i) => ({ ...i, parts: i.parts.filter((p) => !p.federal || (!told.has(p.federal) && told.add(p.federal))) })), ...(x.end ? { end: x.end(code) } : {}) })).map((x) => {
    // What changes later is said once for a set of laws, under the first rows that come from it.
    const later = [...new Set(x.items.flatMap((i) => i.set ?? []))].flatMap((s) => { const say = noted.has(s) ? undefined : laterOf(code, s); noted.add(s); return say ? [say] : []; });
    return { ...x, items: x.items.map(inUsDays(code)), ...(later.length > 0 ? { later } : {}) };
  }).filter((x) => x.items.length > 0 || x.link);
  const own = moments.flatMap((x) => x.items).filter((i) => i.id !== 'medicare' && !i.federal && i.short !== NO_LAW);
  const page = own.length === 0 || (NEEDS[slug] && !own.some((i) => i.id === NEEDS[slug])) ? null : {
    role: roleOf(slug), code, name: nameOf(code), the: theOf(code), moments,
    count: moments.reduce((n, x) => n + x.items.length, 0),
    silent: (ASKED[slug] ?? []).filter((f) => medicaid(code, f) === null).map((f) => MEDICAID[f]!.ask),
    dates: dates(slug, code),
  };
  built.set(key, page);
  return page;
}
export const statesOf = (slug: string): string[] => STATES.map((s) => s.code).filter((code) => rolePage(slug, code) !== null).sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'en'));
export const rolesIn = (code: string): Role[] => ROLES.filter((r) => rolePage(r.slug, code) !== null);
export { AGENCIES, methodKind };
