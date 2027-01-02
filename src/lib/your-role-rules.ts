/**
 * The rules of the work around the visit: claims, debts, records, reports, licenses, pharmacists, dental teams, community
 * roles and patients under 18. One answer to a question, with the law's own words, from src/data/your-role/rules-*.json.
 * A question with no settled answer is not in the table, so it is not asked on that state's page.
 */
import clinic from '../data/your-role/rules-clinic.json';
import federal from '../data/your-role/rules-federal.json';
import jobs from '../data/your-role/rules-jobs.json';
import minors from '../data/your-role/rules-minors.json';
import money from '../data/your-role/rules-money.json';
import patients from '../data/your-role/rules-patients.json';
import type { Item, Part } from './your-role';
import { rowOf, sentences, whole } from './your-role-clinical';

interface Law { words: string; cite: string; href: string }
export interface Rule { say: string; laws: Law[]; /** The rule has more to it than the answer holds: an office decides. */ part?: true; /** Federal rules that stand beside it. */ federal?: string[]; /** How to reach the office that takes a complaint. */ contact?: { tel: { n: string; who?: string }[]; href?: string } }
type Table = { states: Record<string, Record<string, Rule | undefined>>; later: Record<string, Record<string, string | undefined>> };
const TABLES = { B: money, C: clinic, D: jobs, E: jobs, A: minors, P: patients } as unknown as Record<string, Table>;
/** A sentence that reads as an order to the reader, said again with who must act. */
const REWORDED: Record<string, readonly [from: string, to: string]> = {
  'B2.step_therapy TX': ['Grant when documented: contraindicated, harmful or ineffective; previously stopped; against patient’s interest; or stable on current drug.', 'The plan must grant an exception when it is documented that the required drug is contraindicated, harmful or ineffective, was previously stopped, or is against the patient’s interest, or that the patient is stable on their current drug.'],
};
export const ruleOf = (code: string, key: string): Rule | undefined => {
  const a = TABLES[key[0]!]!.states[code]?.[key], again = REWORDED[`${key} ${code}`];
  return a && again ? { ...a, say: a.say.replace(again[0], again[1]) } : a;
};
/** What changes in a set of rules after 1 January 2027. */
export const laterOf = (code: string, set: string): string | undefined => TABLES[set[0]!]!.later[code]?.[set];

/** Who decides, where there is more to a rule. */
const OFFICE: Record<string, string> = {
  B1: 'the state insurance department', B2: 'the state insurance department', B3: 'the state insurance department', B4: 'the state insurance department', B5: 'your clinic’s lawyer', B6: 'the state insurance department', B7: 'the state Medicaid agency',
  C1: 'the state health department', C2: 'the state medical board', C3: 'your clinic’s lawyer', C4: 'the state health department', C5: 'the state health department', C6: 'the state labor department',
  D1: 'the board of pharmacy', D2: 'the board of pharmacy', D3: 'the state insurance department', E1: 'the dental board', E2: 'the state health department', A7: 'your clinic’s lawyer',
  P1: 'the state insurance department', P2: 'the state insurance department', P3: 'the state insurance department',
};
/** California splits the work: one office has health plans such as HMOs, the other has insurers (its own P3 answers say so). */
const TWO_OFFICES: Record<string, string> = { CA: 'the Department of Managed Health Care (for a health plan, such as an HMO) or the Department of Insurance (for an insurer)' };
export const moreToIt = (set: string, code = ''): string => `There is more to this rule. Ask ${(OFFICE[set] === 'the state insurance department' && TWO_OFFICES[code]) || OFFICE[set]!} before you rely on it.`;
const LICENSE = 'Ask the state health department whether your clinic needs a license before you open or move.';

interface Row { id: string; ask: string; work: string; /** Answers that belong inside this one, each under its own name. */ with?: readonly (readonly [name: string, key: string])[]; /** Where the state has no answer to this question, the answer that stands in its place, under its own question. */ alone?: readonly [ask: string, key: string] }
const ROWS: Record<string, Row> = {
  'B1.pay': { id: 'pay-days', ask: 'How long does a private insurer have to pay?', work: 'Keep proof of what you sent and the day it arrived.', with: [['Which payers', 'B1.covered']] },
  'B1.late': { id: 'pay-late', ask: 'What does it owe you when it pays late?', work: 'Set the day it paid against the day it was due.' },
  'B2.decide': { id: 'decide', ask: 'How fast must an insurer answer a request?', work: 'Write down the day and hour it got the request. The clock starts there.' },
  'B2.step_therapy': { id: 'step-therapy', ask: 'Can a patient skip “try this drug first”?', work: 'Send what was tried, for how long, and what happened. That is what the exception turns on.' },
  'B2.who_may_deny': { id: 'who-denies', ask: 'Who at the plan may say no?', work: 'Ask for the name, license and specialty of whoever denied it.' },
  'B2.approval_lasts': { id: 'approval-lasts', ask: 'How long is a yes good for?', work: 'Put the last day of each approval on the calendar, two weeks early.' },
  'B3.back': { id: 'take-back', ask: 'How far back can an insurer take money back?', work: 'Check the day the claim was paid before you answer the letter.', with: [['Which payers', 'B3.covered']] },
  'B3.notice': { id: 'take-back-notice', ask: 'What must it tell you first, and can you object?', work: 'Open these letters the day they come, and write that day on them.' },
  'B4.barred': { id: 'no-bill', ask: 'Which bills may you not send a patient?', work: 'Hold the patient’s balance until you know which plan pays and where the care was given.', with: [['Who must follow it', 'B4.who'], ['Which plans', 'B4.covered']] },
  'B5.help': { id: 'help-first', ask: 'Who must be offered help with a bill?', work: 'Offer your sliding fee before any bill goes out.' },
  'B5.interest': { id: 'debt-interest', ask: 'How much interest can you charge on a medical bill?', work: 'Check your payment plan papers, and your billing company’s, against this.' },
  'B5.credit': { id: 'debt-credit', ask: 'Can a medical debt go on a credit report?', work: 'Ask your collection agency, in writing, what it reports.' },
  'B5.collect': { id: 'debt-collect', ask: 'What may not be done to collect a debt?', work: 'Read this before an account goes to an agency or a court.' },
  'B6.time': { id: 'credential-time', ask: 'How long can a plan take to approve a new clinician?', work: 'Send a complete file and keep the receipt. An incomplete one may not start the clock.', with: [['Which plans and clinicians', 'B6.covered']], alone: ['What does the state say about approving a new clinician?', 'B6.covered'] },
  'B6.waiting': { id: 'credential-wait', ask: 'Can you be paid for visits while you wait?', work: 'Ask the plan in writing which day payment will start, before the first visit.' },
  'B7.file_by': { id: 'file-by', ask: 'How long do you have to file a Medicaid claim?', work: 'Run a report each month of visits with no claim sent.' },
  'B7.telehealth': { id: 'medicaid-video', ask: 'How do you bill Medicaid for a video or phone visit?', work: 'Try one claim of each kind before you send a batch.' },
  'B7.same_day': { id: 'same-day', ask: 'When does Medicaid pay for two visits in one day?', work: 'Ask Medicaid which claims to send before you bill a second visit.' },
  'B7.supervised': { id: 'supervised-claims', ask: 'Can Medicaid be billed for someone who works under supervision?', work: 'Put the supervisor’s name in the chart on the day of the visit.' },
  'C1.license': { id: 'clinic-license', ask: 'Does the clinic itself need a state license?', work: 'Keep the license, its last day and the address it covers on one page.' },
  'C1.health_centers': { id: 'license-health-centers', ask: 'Is it different for a health center?', work: 'Keep your federal award letter with the license papers.' },
  'C1.other_approvals': { id: 'other-approvals', ask: 'What else may need a state approval?', work: 'Ask this before you sign a lease or order equipment.' },
  'C2.copy_time': { id: 'copies', ask: 'How soon must a patient get copies of their records?', work: 'Stamp the day the request came in.' },
  'C2.price': { id: 'copy-price', ask: 'What can you charge for copies?', work: 'Post one price list, and check it against this.' },
  'C2.keep_adults': { id: 'keep-adults', ask: 'How long must you keep an adult’s records?', work: 'Match your shredding schedule to the longest rule that reaches you.' },
  'C2.keep_children': { id: 'keep-children', ask: 'How long must you keep a child’s records?', work: 'Set the date by the child’s birthday, not by the last visit alone.' },
  'C3.tell_people': { id: 'breach-people', ask: 'What does the state’s breach law ask you to tell people?', work: 'Write down the day you found out. Every deadline runs from it.' },
  'C3.tell_state': { id: 'breach-state', ask: 'Which state offices must hear about it?', work: 'Count the people by state. The number decides who must be told.' },
  'C3.hipaa_excuse': { id: 'breach-hipaa', ask: 'Does following HIPAA cover the state law too?', work: 'Keep proof of each federal notice you sent.' },
  'C3.stricter': { id: 'stricter', ask: 'Which records does the state guard more closely than HIPAA?', work: 'Check for these before any chart leaves the building.' },
  'C4.child': { id: 'report-child', ask: 'You suspect a child is being hurt. What must you do?', work: 'Don’t assume that telling a supervisor counts.' },
  'C4.older_adult': { id: 'report-adult', ask: 'You suspect an older or dependent adult is being hurt. What must you do?', work: 'Keep the phone number where every shift can see it.' },
  'C4.disease': { id: 'report-disease', ask: 'Who must report a disease, and how fast?', work: 'Print the state’s list. Ask whether the lab’s report also counts as yours.' },
  'C4.injury': { id: 'report-injury', ask: 'Which injuries must you report?', work: 'Treat the patient first. Then write down whom you called, and when.' },
  'C5.must_offer': { id: 'interpreter', ask: 'What does the state add on interpreters?', work: 'Ask for the patient’s language when you book the visit.' },
  'C5.who_may': { id: 'interpreter-who', ask: 'Who may interpret?', work: 'Keep proof of training for staff who interpret.' },
  'C5.medicaid_pays': { id: 'interpreter-pay', ask: 'Does Medicaid pay for the interpreter?', work: 'Ask Medicaid, or each Medicaid plan if the state has them, how to get an interpreter, and post the number.' },
  'C6.violence': { id: 'violence', ask: 'Must you have a plan to prevent violence at work?', work: 'Write up each threat, even one where no one was hurt.' },
  'C6.sick_leave': { id: 'sick-leave', ask: 'Must staff get paid sick leave?', work: 'Check who your leave policy covers, part-time and per diem staff included.' },
  'C6.breaks': { id: 'breaks', ask: 'What breaks must staff get?', work: 'Build any required breaks into the schedule, not around it.' },
  'C6.noncompete': { id: 'noncompete', ask: 'Can a contract stop a clinician from working nearby?', work: 'Read the contract they are leaving, and the one you hand them.' },
  'D1.vaccines': { id: 'pharmacist-vaccines', ask: 'Which vaccines can a pharmacist give, and to whom?', work: 'Check the patient’s age before you draw it up.' },
  'D1.tests': { id: 'pharmacist-tests', ask: 'Can a pharmacist run a test, and treat on it?', work: 'Keep the lab certificate and the training records together.' },
  'D1.prescribe': { id: 'pharmacist-prescribes', ask: 'What can a pharmacist prescribe or start?', work: 'Put the protocol you work under where any inspector can find it.' },
  'D2.who_may': { id: 'hand-out', ask: 'Who may hand a patient drugs at the clinic?', work: 'Name who does it, and who checks it, on every shift.' },
  'D2.clinic_license': { id: 'drug-license', ask: 'Does the clinic need a drug license?', work: 'Settle this before the first drug order arrives.' },
  'D2.label': { id: 'drug-label', ask: 'What must the label say?', work: 'Hold a label from your printer against this list.' },
  'D3.payment': { id: 'pharmacy-pay', ask: 'What must a plan pay a pharmacy?', work: 'Pull five paid claims and set them beside what the drugs cost you.' },
  'D3.audits': { id: 'pharmacy-audits', ask: 'What limits an audit of a pharmacy?', work: 'Write down the day the notice came, and who signed it.' },
  'D3.choice': { id: 'pharmacy-choice', ask: 'Can a plan steer patients to another pharmacy?', work: 'Save the letter the patient was sent.' },
  'E1.hygienist': { id: 'hygienist', ask: 'Can a hygienist work with no dentist there?', work: 'Write down the dentist’s name and the last exam for each patient.' },
  'E1.therapist': { id: 'therapist', ask: 'Can a dental therapist work here?', work: 'Ask the dental board which license the person needs.' },
  'E1.health_centers': { id: 'dental-centers', ask: 'Is it different at a health center or a school?', work: 'Read this before you plan a school day or a mobile van.' },
  'E2.chw_certificate': { id: 'chw-certificate', ask: 'Do you need a certificate to be a community health worker?', work: 'Ask your employer who pays for the course.' },
  'E2.chw_medicaid': { id: 'chw-medicaid', ask: 'Does Medicaid pay for the work?', work: 'Ask billing which code it uses, and write your notes to match.' },
  'E2.peers': { id: 'peers', ask: 'What does a peer support worker need, and does Medicaid pay?', work: 'Keep the certificate and the supervisor’s name on file.' },
  'E2.doulas': { id: 'doulas', ask: 'What does a doula need, and does Medicaid pay?', work: 'Ask Medicaid what it needs from a doula before the first claim.' },
  'E2.midwives': { id: 'midwives', ask: 'What does a midwife need, and does Medicaid pay?', work: 'Ask which kind of midwife a rule means. Their licenses differ.' },
  'A7.general': { id: 'minor-general', ask: 'At what age can a patient agree to care alone?', work: 'When you book the visit, ask who will bring them and who can sign.' },
  'A7.sti_hiv': { id: 'minor-sti', ask: 'Can they agree to STI or HIV care alone?', work: 'Ask how to reach the patient safely before they leave.' },
  'A7.contraception': { id: 'minor-birth-control', ask: 'Can they agree to birth control alone?', work: 'Settle how the bill will show before the visit, not after.' },
  'A7.pregnancy': { id: 'minor-pregnancy', ask: 'Can they agree to pregnancy care alone?', work: 'Write down who agreed to the care, and under which rule.' },
  'A7.mental_health': { id: 'minor-mental-health', ask: 'Can they agree to mental health care alone?', work: 'Count the visits where the law sets a number.' },
  'A7.substance_use': { id: 'minor-substance-use', ask: 'Can they agree to drug or alcohol treatment alone?', work: 'Check whether your program falls under the federal rule for drug and alcohol treatment records (42 CFR Part 2).' },
  'A7.vaccines': { id: 'minor-vaccines', ask: 'Can they agree to a vaccine alone?', work: 'Keep the signed form with the vaccine record.' },
  'A7.parent_access': { id: 'minor-parents', ask: 'What may a parent be told, or see?', work: 'Check what the patient portal shows a parent.' },
  'A7.abortion': { id: 'minor-abortion', ask: 'What is the rule on abortion?', work: 'Courts can change the law overnight. Check with your clinic’s lawyer before you act.' },
};
export const RULE_IDS = new Set(Object.values(ROWS).map((r) => r.id));
export const keyOfRow = (id: string): string | undefined => Object.keys(ROWS).find((k) => ROWS[k]!.id === id);

const FED = federal as unknown as { insurance: { id: string; plans: string; say: string; laws: Law[] }[]; minors: { id: string; say: string; laws: Law[] }[]; records: { question: string; when: string; say: string; cite: string; href: string }[]; rules: { id: string; say: string; laws: Law[] }[] };
const TOLD: Record<string, string> = { 'title-x': 'Family planning clinics', 'title-x-texas': 'Family planning clinics', 'title-x-fifth': 'Family planning clinics', 'part-2': 'Drug and alcohol programs', otp: 'Methadone clinics', 'hipaa-parent': 'HIPAA' };
const beside = (id: string): Part => { const f = FED.minors.find((x) => x.id === id)!; return { name: TOLD[id]!, federal: id, say: [f.say], passages: f.laws }; };

/** Answers whose first sentence does not answer the question alone: the sentences that do, by their place. */
const LEAD: Record<string, readonly number[]> = {
  'B1.pay TX': [1], 'B2.step_therapy FL': [0, 1], 'B2.who_may_deny IA': [0, 1], 'B3.back MI': [0, 1], 'B4.barred CA': [0, 1], 'B4.barred KY': [0, 1], 'B4.barred NC': [0, 1], 'B4.barred TX': [0, 1], 'B4.barred VT': [0, 2], 'B5.collect AK': [1], 'B5.collect AL': [2], 'B5.collect CT': [1], 'B5.collect TX': [1], 'B5.collect DC': [3], 'B5.collect FL': [1], 'B5.collect ID': [1], 'B5.collect MT': [1], 'B5.collect SD': [1], 'B5.credit DC': [0, 1], 'B5.help DC': [0, 1], 'B5.collect KY': [1], 'B5.interest KS': [0, 1], 'B5.interest KY': [1], 'B5.interest LA': [1],
  'B6.time DC': [0, 1], 'B6.time IN': [1, 2], 'B6.time MI': [0, 1], 'B6.waiting NV': [0, 1], 'B6.waiting WA': [0, 1], 'B7.same_day GA': [0, 1], 'B7.supervised CT': [1], 'C1.license GA': [0, 1], 'C1.license WI': [0, 1], 'C1.health_centers WI': [0, 1], 'C2.price AK': [0, 1], 'C5.must_offer NH': [2], 'C3.tell_people MA': [1], 'C3.tell_people ME': [1, 2], 'C6.noncompete HI': [0, 1], 'D1.vaccines MA': [0, 1], 'D1.vaccines MS': [0, 1], 'D1.vaccines TX': [0, 1], 'D1.vaccines WV': [0, 1],
  'D2.who_may NC': [0, 1], 'D2.who_may NH': [0, 1], 'D3.payment IL': [0, 1], 'E1.hygienist IA': [0, 1], 'E1.hygienist ME': [0, 2], 'E1.therapist HI': [0, 1], 'E2.chw_certificate TX': [1], 'E2.midwives ID': [0, 1],
};
const TIMED = /\b(?:immediate(?:ly)?|at once|hours?|days?|weeks?)\b/i;
/** The line an answer opens on. */
export function leadOf(code: string, key: string): string {
  const { say } = ruleOf(code, key)!, at = LEAD[`${key} ${code}`], all = sentences(say);
  // The row about children opens on the line about children, not on the adult rule it starts from.
  const young = key === 'C2.keep_children' ? all.find((s) => /\b(?:child|children|minors?|age|birthday|18|19|21|majority)\b/i.test(s)) : undefined;
  if (at) return at.map((i) => all[i]).filter(Boolean).join(' ');
  const first = young ?? whole(say);
  // Who must report a disease is half the answer: the first sentence that gives a time comes up beside it.
  const when = key === 'C4.disease' && !TIMED.test(first) ? all.find((s) => TIMED.test(s)) : undefined;
  return when ? `${first} ${when}` : first;
}

/** One answer as a row. Where there is more to the rule, the reader is sent to the office that decides. */
export function ruleRow(code: string, key: string): Item | null {
  const own = ruleOf(code, key), row = ROWS[key]!, a = own ?? (row.alone && ruleOf(code, row.alone[1]));
  if (!a) return null;
  const at = own ? key : row.alone![1], ask = own ? row.ask : row.alone![0];
  const inside = (own ? row.with ?? [] : []).flatMap(([name, k]) => { const x = ruleOf(code, k); return x ? [{ name, x }] : []; });
  // A passage the row already prints is named again by its citation, not quoted again.
  const quoted = new Set<string>();
  const once = (laws: readonly Law[]): Law[] => laws.map((l) => { const again = quoted.has(l.words); quoted.add(l.words); return again ? { ...l, words: '' } : l; });
  const set = key.split('.')[0]!, more = Boolean(a.part) || inside.some(({ x }) => x.part);
  const i = rowOf({ code: '', say: a.say, laws: once(a.laws) }, { id: row.id, ask, work: more ? (key === 'C1.license' ? LICENSE : moreToIt(set, code)) : row.work }, leadOf(code, at))!;
  i.parts.push(...inside.map(({ name, x }): Part => ({ name, say: [x.say], passages: once(x.laws) })), ...(a.federal ?? []).map(beside));
  return { ...i, set, ...(more ? { office: true as const } : {}) };
}

// ---------------------------------------------------------------------------------------------
// Federal rules, the same in every state

export const fedRule = (id: string): { say: string; laws: Law[] } => FED.rules.find((x) => x.id === id)!;
const plain = (say: string): string => say.replace(/^Federal rule, every state: (\w)/, (_, c: string) => c.toUpperCase());
const plans = (head: { id: string; ask: string; short: string; work: string }, ids: readonly string[]): Item => ({ ...head, federal: true, parts: ids.map((id) => { const f = FED.insurance.find((x) => x.id === id)!; return { name: f.plans, say: [f.say], passages: f.laws }; }) });
const rule = (id: string, head: { id: string; ask: string; work: string }): Item => { const f = FED.rules.find((x) => x.id === id)!; return rowOf({ code: '', say: plain(f.say), laws: f.laws }, head, plain(f.say).split(/(?<=[.]) /)[0])! && { ...rowOf({ code: '', say: plain(f.say), laws: f.laws }, head, plain(f.say).split(/(?<=[.]) /)[0])!, federal: true }; };
const copies = FED.records.filter((r) => r.question === 'copy_time'), prices = FED.records.filter((r) => r.question === 'price');
const spans = (rows: typeof copies): Part[] => rows.map((r) => ({ name: `${r.when.charAt(0).toUpperCase()}${r.when.slice(1)}`, say: [r.say], passages: [{ words: '', cite: r.cite, href: r.href }] }));
export const FEDERAL_RULES = {
  pay: () => plans({ id: 'federal-pay', ask: 'How long do Medicaid and Medicare have to pay?', short: 'Most clean claims within 30 days: 90 percent of them for Medicaid, 95 percent for Medicare.', work: 'Keep these apart from private claims on your aging report. The state’s interest rule may not reach them.' }, ['medicaid-state-pay', 'medicaid-plan-pay', 'medicare-pay', 'ma-pay-out', 'ma-pay-in']),
  decide: () => plans({ id: 'federal-decide', ask: 'How fast must Medicaid, Medicare Advantage and job plans answer?', short: 'Medicaid plans and Medicare Advantage: 7 calendar days, or 72 hours if urgent. Job plans: 15 days, or 72 hours if urgent.', work: 'If the patient can’t wait, have the clinician write “urgent” and say why.' }, ['medicaid-plan-decide', 'ma-decide', 'ma-reason', 'job-decide']),
  deny: () => plans({ id: 'federal-deny', ask: 'Who may say no at a Medicaid or Medicare Advantage plan?', short: 'Someone with the right expertise. Medicare Advantage must have a physician or other health professional review it first.', work: 'Ask the plan to name that person’s field in writing.' }, ['medicaid-plan-deny', 'ma-deny']),
  lasts: () => plans({ id: 'federal-lasts', ask: 'Can a plan take back an approval?', short: 'Medicare Advantage: not for medical need, unless it has good cause or finds fraud. Job plans: only with enough warning to appeal first.', work: 'Keep the approval number and date. If care is cut or denied after an approval, put both in the first line of the appeal.' }, ['ma-lasts', 'job-ongoing']),
  interpreter: () => rule('interpreter', { id: 'federal-interpreter', ask: 'Must you offer an interpreter?', work: 'Never ask a family member to do it because it is quicker.' }),
  breachPeople: () => rule('breach-people', { id: 'federal-breach-people', ask: 'Records got out. Whom must you tell, and by when?', work: 'Call your privacy officer the same day.' }),
  breachState: () => rule('breach-hhs', { id: 'federal-breach-hhs', ask: 'When must the federal health department hear of it?', work: 'Keep a log of the small ones. They are due together, once a year.' }),
  copies: (): Item => ({ id: 'federal-copies', federal: true, ask: 'How soon does federal law want copies out?', short: '30 days now. From July 19, 2027, 15 calendar days.', work: 'Where the state gives less time, the state’s time is yours.', parts: spans(copies) }),
  price: (): Item => ({ id: 'federal-price', federal: true, ask: 'What does federal law let you charge a patient?', short: 'A reasonable fee based on your cost, now and after July 19, 2027.', work: 'Check your price list against both dates.', parts: spans(prices) }),
} satisfies Record<string, () => Item>;

/** Where the state allows more time than federal law, the federal line comes first. */
export const LONGER = ['DE'];

// ---------------------------------------------------------------------------------------------
// Patients under 18

const ABORTION = ['IL', 'NC', 'ND', 'NJ', 'PA'];
/** What every "under 18" moment ends on. */
export const under18 = (code: string): string[] => [
  'If the law doesn’t name the care or the patient’s age, ask your clinic’s lawyer before you treat without a parent.',
  ...(ABORTION.includes(code) ? [] : ['Abortion: courts can change the law overnight. Check with your clinic’s lawyer before you act.']),
];
