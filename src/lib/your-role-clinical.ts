/**
 * What a state's law says of the people who give care, of controlled drugs and of telehealth. One answer to a question,
 * from src/data/your-role/state-answers.json, with the law's own words and its citation. A question with no settled
 * answer is not in the table, so it is not asked on that state's page.
 */
import data from '../data/your-role/state-answers.json';
import behavioral from '../data/your-role/behavioral.json';
import numbers from '../data/your-role/pictures.json';
import type { Item, Part } from './your-role';

export interface Said { code: string; say: string; words?: string; at?: string; href?: string; from?: { cite: string; href: string }[]; /** Every section an answer rests on, where it takes many. */ laws?: { words: string; cite: string; href: string }[]; /** The licenses it names. */ who?: string[]; /** How long a hold runs, in full. */ long?: string }
type Table = Record<string, Record<string, Said | undefined>>;
const STATES = data.states as unknown as Table, MIND = behavioral.states as unknown as Table;
export const asOf = data.asOf;
/** Where a state's whole answer says something other than its short code: the group it belongs in, by question. */
export const PLACED: Record<string, Record<string, string>> = {
  'physician-assistant-agreement': { NC: 'For a time, or for some drugs' },
  'first-opioid': { NH: 'Another kind of limit' },
  'state-drug-registration': { WV: 'For some prescribers' },
  'in-person-exam': { LA: 'For controlled drugs only', MT: 'Not required', NE: 'Not required', WI: 'Not required' },
  'phone-visits': { DC: 'Yes, with conditions', MA: 'Yes, with conditions', IA: 'No, with exceptions', UT: 'No, with exceptions', VA: 'No, with exceptions' },
  'out-of-state-clinicians': { ID: 'Only by exception', PA: 'Only by exception' },
  'private-plans-cover-telehealth': { NV: 'Yes' },
  'same-pay-for-telehealth': { FL: 'No', NJ: 'Yes, with limits' },
};
export const answerOf = (code: string, item: string): Said | undefined => (item.startsWith('bh_') ? MIND : STATES)[code]?.[item];

/** Words about how a law was read. They belong to the work, not to the page. */
export const EMPTY = /\bsaved\b|read in full|were read\b|texts read|first reading|library\/|\.csv|\.txt/i;
export const ABBR = /(?:\b(?:Stat|Ann|Admin|Gen|Code|Ch|Sec|Reg|Dr|No|St|Occ|Ins|Gov|Rev|Tex|Minn|Wis|Ark|Cal|Colo|Conn|Del|Fla|Ga|Ill|Ind|Kan|Ky|La|Mass|Md|Mich|Miss|Mont|Neb|Nev|Okla|Or|Pa|Tenn|Va|Vt|Wash|Wyo|Comp|subd|approx|vs?|e\.g|i\.e|c)|\b[A-Z])\.$/;
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const piece of text.split(/(?<=[.?!][”’)]?) (?=[A-Z“0-9])/)) { const last = out.at(-1); if (last && ABBR.test(last)) out[out.length - 1] = `${last} ${piece}`; else out.push(piece); }
  return out;
}
/** The line on the outside: the first sentence, or the first two where the first only says yes or no. */
export function headline(say: string, least = 28): string {
  const all = sentences(say);
  let line = all.shift() ?? '';
  while (line.length < least && all.length > 0) line += ` ${all.shift()}`;
  return line;
}

/** What the answer rests on, where that is less than a law: a board's advice, an agency's guidance. It belongs beside a yes or a no. */
const SOFT = /\b(?:informal|nonbinding)\b|\bguidance, not\b|(?:advice|letter|ruling), not (?:a )?law\b/;
export function weighed(say: string): string {
  const line = headline(say), soft = sentences(say).find((s) => SOFT.test(s) && !s.startsWith('Separately'));
  return soft && !line.includes(soft) ? `${line} ${soft}` : line;
}
/** The first line with the "But" or "Yet" that follows it: without it, a no says more than the law does. */
export const whole = (say: string): string => {
  const line = headline(say), rest = sentences(say.slice(line.length).trim()), next = rest[0] && /^(?:But|Yet) /.test(rest[0]) ? rest[0] : '';
  // Where the state asks nothing and Medicaid does, the two stand together.
  const medicaid = rest.find((s) => s !== next && /^(?:Medicaid is different|The exception is Medicaid)\b/.test(s));
  return [line, next, medicaid].filter(Boolean).join(' ');
};

/** An answer as a row: its first sentence, the rest of it, then the law's own words. */
export function rowOf(a: Said | undefined, head: { id: string; ask: string; work?: string }, line?: string): Item | null {
  if (!a) return null;
  const short = line ?? whole(a.say), rest = a.say.startsWith(short) ? a.say.slice(short.length).trim() : sentences(a.say).some((s) => short.includes(s)) ? sentences(a.say).filter((s) => !short.includes(s)).join(' ') : a.say.replace(short, '').replace(/ {2,}/g, ' ').trim();
  const part: Part = { say: rest ? sentences(rest).reduce<string[]>((lines, s) => { const last = lines.at(-1); if (last && last.length + s.length < 170) lines[lines.length - 1] = `${last} ${s}`; else lines.push(s); return lines; }, []) : [], passages: a.laws ?? (a.at ? [{ words: a.words ?? '', cite: a.at, href: a.href ?? '' }] : (a.from ?? []).map((f) => ({ words: '', ...f }))) };
  // An answer drawn from the whole of a law, with no one line to quote, names the law itself.
  if (part.say.length === 0 && part.passages.length === 0) part.say = [a.say];
  return { ...head, short, parts: [part] };
}

const item = (code: string, key: string, head: { id: string; ask: string; work?: string }, line?: string): Item | null => rowOf(answerOf(code, key), head, line);

export type Care = 'nurse-practitioner' | 'physician-assistant';
const isCare = (job: string): job is Care => job === 'nurse-practitioner' || job === 'physician-assistant';
const keyOf = (job: Care): 'np' | 'pa' => (job === 'nurse-practitioner' ? 'np' : 'pa');
export interface Need { need: 'yes' | 'no' | 'for a time' | 'some drugs'; about: 'practice' | 'prescribe'; say: string }
/** Whether a clinician needs an agreement, to practice or, where only that asks for one, to prescribe. */
export function needOf(job: string, code: string): Need | null {
  if (!isCare(job)) return null;
  const k = keyOf(job), practice = answerOf(code, `${k}_practice`), prescribe = answerOf(code, `${k}_prescribe`);
  const from = practice && !(practice.code === 'no' && prescribe && prescribe.code !== 'no') ? practice : prescribe;
  if (!from) return null;
  return { need: from === prescribe && practice && from.code === 'yes' ? 'some drugs' : (from.code as 'yes' | 'no' | 'for a time'), about: from === practice ? 'practice' : 'prescribe', say: whole(from.say) };
}
export function settled(job: string, code: string): boolean {
  if (isCare(job)) return needOf(job, code) !== null;
  if (job === 'medical-assistant') return /^(?:yes|no$|not said$)/.test(answerOf(code, 'ma_injections')?.code ?? '');
  return job === 'nurse' ? Boolean(answerOf(code, 'rn')) : true;
}

const NAMED = { np: /nurse practitioner|\bNPs?\b|\bA?PRNs?\b|\bARNPs?\b|advanced practice|\bCRNPs?\b|\bnurses\b|\bnurse or\b/i, pa: /physician (?:assistant|associate)|\bPAs?\b/i, md: /physicians?(?! assistant| associate)|doctors?\b|\bMDs?\b/i };
const ANYONE = /\b(?:prescribers?|anyone|everyone|every clinician|clinicians|each practitioner|every practitioner|any practitioner|a practitioner|(?<!nurse )practitioners who|licensees)\b/i;
/** A line that opens on someone else's job, or whose first half names only theirs, is not the doctor's. */
const OTHERS_FIRST = /^(?:An? |For )?(?:NPs?|PAs?|ARNPs?|APRNs?|nurse practitioners?|physician assistants?|dentists?)\b/i, OTHERS = /nurse|dentist|\bNPs?\b|\bPAs?\b|\bARNPs?\b|\bAPRNs?\b|physician (?:assistant|associate)/i;
/** Whether a line on prescribing speaks to this job: one that names other jobs only does not. */
export const speaksTo = (who: 'np' | 'pa' | 'md', line: string): boolean => who === 'md' ? !OTHERS_FIRST.test(line) && (NAMED.md.test(line) || ANYONE.test(line) || !OTHERS.test(line.split(';')[0]!)) : NAMED[who].test(line) || ANYONE.test(line) || !/physician|doctor|nurse|^dentist|\bNPs?\b|\bPAs?\b|\bAPRNs?\b/i.test(line);
/** The license that works in many states is for RNs and LPNs: a line on "nurses" and that license is not a nurse practitioner's. */
const RN_ONLY = /^(?!.*(?:nurse practitioner|\bNPs?\b|\bAPRNs?\b)).*\bnurses\b.*\b(?:multistate|home license)/i;
const rx = (key: string, head: { id: string; ask: string; work: string }) => (who: 'np' | 'pa' | 'md'): Make => (code) => {
  const a = answerOf(code, key);
  if (!a) return null;
  const first = headline(a.say);
  // A line that opens on a rule for everyone, and names a doctor only in its exceptions, is still this job's.
  const opening = first.split(/[,;.]/)[0]!, open = who !== 'md' && opening.split(' ').length > 2 && !NAMED.md.test(opening) && !(OTHERS.test(first) && !NAMED[who].test(first));
  if (open || speaksTo(who, first)) return item(code, key, head);
  const line = sentences(a.say).find((s) => (NAMED[who].test(s) || /every prescriber/i.test(s)) && !(who === 'np' && RN_ONLY.test(s)) && (who !== 'md' || speaksTo('md', s)));
  return line ? item(code, key, head, line) : null;
};
type Make = (code: string) => Item | null;
const EXAM = { id: 'exam', ask: 'Do you have to see the patient in person before you prescribe?', work: 'Write in the chart how the exam was done: in person or by video.' }, ELSEWHERE = { id: 'out-of-state', ask: 'What if the clinician is licensed in another state?', work: 'Ask where the patient is at the start of every visit. That state’s rules apply.' };
const RX = {
  exam: rx('exam', EXAM), elsewhere: rx('out_of_state', ELSEWHERE),
  days: rx('first_opioid', { id: 'first-opioid', ask: 'How many days can a first opioid prescription run?', work: 'If you go past a limit, the reason belongs in the chart that day.' }),
  check: rx('database', { id: 'database', ask: 'When do you have to check the state’s drug database?', work: 'Ask who on your team may look it up for you, and write the check in the chart.' }),
  class: rx('training', { id: 'training', ask: 'What training on controlled drugs do you need?', work: 'Keep any course certificate with your license papers.' }),
  card: rx('state_registration', { id: 'registration', ask: 'Do you need a state registration, besides the DEA’s?', work: 'Start your DEA registration early, and any state one. Your first controlled prescription waits on them.' }),
  bup: rx('buprenorphine', { id: 'buprenorphine', ask: 'What does the state ask when you prescribe buprenorphine?', work: 'Read this before your first patient, not after the first refill.' }),
};
const make = (key: string, head: { id: string; ask: string; work?: string }): Make => (code) => item(code, key, head);
const agreement = (job: Care): Make => (code) => { const n = needOf(job, code), k = keyOf(job); return n && item(code, `${k}_${n.about}`, { id: 'agreement', ask: n.about === 'practice' ? 'Do you need an agreement to practice?' : 'Do you need an agreement to prescribe?', work: 'Before your first patient, check whether you need an agreement, and keep any you need on file.' }); };
/** The other half of the question: practice where the agreement is about prescribing, and prescribing where it is about practice. */
const other = (job: Care): Make => (code) => { const n = needOf(job, code), k = keyOf(job); return n && (n.about === 'practice' ? item(code, `${k}_prescribe`, { id: 'prescribe', ask: 'And to prescribe?' }) : item(code, `${k}_practice`, { id: 'practice', ask: 'And to see patients?' })); };

const partner = (job: Care): Make => (code) => item(code, `${keyOf(job)}_terms`, { id: 'partner', ask: /^(?:yes|for a time|some drugs)$/.test(needOf(job, code)?.need ?? '') ? 'With whom, on what terms, and what ends it?' : 'Who can you work with or under, and on what terms?', work: 'If you work with or under a doctor, ask what happens to your schedule if that doctor leaves.' });

export const CLINICAL: Record<string, Make> = {
  'np-agreement': agreement('nurse-practitioner'), 'pa-agreement': agreement('physician-assistant'), 'np-other': other('nurse-practitioner'), 'pa-other': other('physician-assistant'),
  'np-partner': partner('nurse-practitioner'),
  'pa-partner': partner('physician-assistant'),
  'np-drugs': make('np_drugs', { id: 'controlled', ask: 'What can you prescribe?', work: 'Your clinic’s own policy may be narrower than the law.' }),
  'pa-drugs': make('pa_drugs', { id: 'controlled', ask: 'What can you prescribe?', work: 'Your clinic’s own policy may be narrower than the law.' }),
  'pa-many': make('pa_number', { id: 'many', ask: 'How many physician assistants can one doctor work with?', work: 'Count everyone the doctor has an agreement with, at every site.' }),
  'np-check': RX.check('np'), 'pa-check': RX.check('pa'), 'np-days': RX.days('np'), 'pa-days': RX.days('pa'), 'np-class': RX.class('np'), 'pa-class': RX.class('pa'), 'np-card': RX.card('np'), 'pa-card': RX.card('pa'), 'np-bup': RX.bup('np'), 'pa-bup': RX.bup('pa'),
  'md-check': RX.check('md'), 'md-days': RX.days('md'), 'md-class': RX.class('md'), 'md-card': RX.card('md'), 'md-bup': RX.bup('md'),
  rn: make('rn', { id: 'rn', ask: 'What can an RN do, and what needs an order?', work: 'Check your standing orders against this before flu season.' }),
  lpn: make('lpn', { id: 'lpn', ask: 'What can an LPN do, and under whom?', work: 'Know who is directing the LPN on every shift.' }),
  delegation: make('delegation', { id: 'delegation', ask: 'What can a nurse hand to someone without a license?', work: 'Write down who was trained, for which task, and who watched.' }),
  'ma-shots': make('ma_injections', { id: 'injections', ask: 'Can a medical assistant give an injection?', work: 'Match your job description to this.' }),
  'ma-vaccines': make('ma_vaccines', { id: 'vaccines', ask: 'Can a medical assistant give a vaccine?', work: 'Settle this before flu season, in writing.' }),
  'ma-presence': make('ma_presence', { id: 'presence', ask: 'Who assigns the work, and who has to be there?', work: 'Plan for the day that person is out.' }),
  exam: make('exam', EXAM), 'np-exam': RX.exam('np'), 'pa-exam': RX.exam('pa'),
  consent: make('consent', { id: 'consent', ask: 'Does the patient have to agree to a video or phone visit?', work: 'Put the question in the script for the reminder call.' }),
  audio: make('audio_only', { id: 'audio-only', ask: 'Does a phone call with no video count?', work: 'Write down why there was no video.' }),
  'out-of-state': make('out_of_state', ELSEWHERE), 'np-elsewhere': RX.elsewhere('np'), 'pa-elsewhere': RX.elsewhere('pa'),
  compacts: make('compacts', { id: 'compacts', ask: 'Which licenses work across the state line?', work: 'Joined is not enough. Check that the compact is in use before you count on it.' }),
  'tele-medicaid': make('medicaid', { id: 'telehealth-medicaid', ask: 'What does Medicaid pay for by video or phone?', work: 'Check the code, the modifier and the place of service before the first claim.' }),
  'tele-private': make('private_coverage', { id: 'telehealth-private', ask: 'Do private plans have to cover it?', work: 'Ask whether the state regulates the patient’s plan. A self-funded job plan often follows federal rules instead.' }),
  'tele-same': make('private_same_pay', { id: 'telehealth-pay', ask: 'Do private plans have to pay the same as in person?', work: 'Set a few paid video claims beside the same visits in person.' }),
};

/** A duty set by a court has its limits in the next sentence, so the two stand together. */
/** A duty to warn as its statute puts it, with the court decision that widens it: the two are read together. */
export const warned = (a: { code: string; say: string }): string => {
  if (a.code.includes('court')) return sentences(a.say).slice(0, 2).join(' ');
  // The other way round: a court's ruling first, and the statute that now limits it.
  const line = headline(a.say), court = sentences(a.say).find((s) => /\b(?:Supreme Court|appeals courts|appellate ruling)\b|^Courts recognize|^Statute now limits/.test(s) && !line.includes(s));
  return court && !line.includes(court) ? `${line} ${court}` : line;
};
const duty: Make = (code) => { const a = answerOf(code, 'bh_warn'); return a ? item(code, 'bh_warn', { id: 'threat', ask: 'A patient threatens someone. What must you do?', work: 'Write down what was said, whom you called and when.' }, warned(a)) : null; };
/** A hold's row ends on its clock in full, so the length never stands without its conditions. */
const crisis = (code: string, head: { id: string; ask: string; work: string }): Item | null => { const a = answerOf(code, 'bh_hold'), i = a ? item(code, 'bh_hold', head, headline(a.say, 45)) : null; if (i) i.parts[0]!.say.push(`The clock: ${a!.long!}`); return i; };
Object.assign(CLINICAL, {
  'bh-own': make('bh_own', { id: 'own-license', ask: 'Who can diagnose and treat on their own license?', work: 'Check this before you put a new clinician on the schedule alone.' }),
  'bh-super': make('bh_super', { id: 'supervised', ask: 'Who has to work under supervision?', work: 'Put the supervisor’s name and the hours on the calendar before the first visit.' }),
  'bh-hold': (code) => crisis(code, { id: 'hold', ask: 'How does an emergency hold start, and how long can it last?', work: 'Know who on site can start one, and where the person would go.' }),
  'bh-warn': duty,
  'bh-privacy': (code) => { const a = answerOf(code, 'bh_privacy'); return a ? item(code, 'bh_privacy', { id: 'records', ask: 'What does state law add to the privacy of these records?', work: 'Read this before a note goes to anyone outside the care team.' }, headline(a.say, 45)) : null; },
  'bh-next': make('bh_next', { id: 'changes', ask: 'What changes from January 1, 2027?' }),
} satisfies Record<string, Make>);
export interface Sign { who: string; at: string; big: string; say: string; tone: 'yes' | 'no' | 'unsaid' }
/** What a doctor signs for: whether each of the two needs an agreement, and how many of one a doctor may take on. */
export function signsOf(code: string): Sign[] {
  const out: Sign[] = [], many = answerOf(code, 'pa_number');
  for (const [job, who, at] of [['nurse-practitioner', 'A nurse practitioner', 'np-agreement'], ['physician-assistant', 'A physician assistant', 'pa-agreement']] as const) {
    const n = needOf(job, code);
    if (!n) continue;
    const hit = ((job === 'nurse-practitioner' ? numbers.alone : numbers.alonePa) as Record<string, { first: string; how: string } | undefined>)[code];
    const what = n.about === 'prescribe' || n.need === 'some drugs' ? 'to prescribe' : 'to see patients';
    out.push({ who, at, big: n.need === 'yes' ? (numbers.always as unknown as Record<string, Record<string, string[] | undefined>>)[job]?.[code]?.length === 3 ? 'Yes, with limits' : 'Yes' : n.need === 'no' ? 'No' : n.need === 'some drugs' ? 'For some drugs' : 'For a time', say: n.need === 'some drugs' ? 'and not for the rest' : n.need === 'no' ? job === 'physician-assistant' ? 'written agreement, in most settings' : 'agreement needed' : n.need === 'for a time' && hit ? `${hit.first} ${hit.how}` : what, tone: n.need === 'yes' ? 'yes' : n.need === 'no' ? 'no' : 'unsaid' });
  }
  const cap = (numbers.paCap as Record<string, string[] | undefined>)[code];
  if (many && cap) out.push({ who: 'Physician assistants at one time', at: 'many', big: cap[0]!, say: cap[1]!, tone: /^\d/.test(cap[0]!) ? 'yes' : 'unsaid' });
  else if (many) { const n = /^(\d+)/.exec(many.code)?.[1]; out.push({ who: 'Physician assistants at one time', at: 'many', big: n ?? (many.code === 'not found' ? 'No number set' : 'No overall limit'), say: n ? `${many.code.includes('full-time') ? 'full-time, ' : ''}for one doctor, at most` : many.code === 'not found' ? 'the law doesn’t say how many' : 'by law', tone: n ? 'yes' : 'unsaid' }); }
  return out;
}

export interface Bench { own: string[]; under: string[]; hold: { big: string; say: string; /** What the limit counts from, where that is not the start of the hold. */ head?: string } | null }
/** Who works alone and who works under someone, and the clock on an emergency hold. */
export function benchOf(code: string): Bench | null {
  const own = answerOf(code, 'bh_own')?.who ?? [], under = answerOf(code, 'bh_super')?.who ?? [], h = answerOf(code, 'bh_hold');
  if (own.length + under.length === 0 && !h) return null;
  return { own, under, hold: h ? { big: h.code === 'steps' ? '' : /^up to /i.test(h.long!) ? `Up to ${h.code}` : h.code, ...(code === 'TN' ? { head: 'First time limit once a court orders a hold' } : {}), say: h.code === 'steps' ? h.long! : h.long!.replace(/^(?:up to )?\d+ (?:hours|days)[,;]?\s*/i, '') } : null };
}

export type Given = 'yes' | 'no' | 'unsaid';
export interface Tasks { injections?: Given; vaccines?: Given; who: string; say: string }
/** The two questions a clinic asks most of a medical assistant's job. Where the law names neither, that is the answer. */
export function tasksOf(code: string): Tasks | null {
  const shots = answerOf(code, 'ma_injections'), jabs = answerOf(code, 'ma_vaccines'), who = answerOf(code, 'ma_presence');
  const read = (x: Said | undefined, about: string): Given | undefined => (!x ? undefined : x.code.includes(`not said for ${about}`) ? 'unsaid' : x.code.startsWith('yes') ? 'yes' : x.code === 'no' ? 'no' : 'unsaid');
  const injections = read(shots, 'injections'), vaccines = read(jabs, 'vaccines');
  if (!injections && !vaccines && !who) return null;
  return { ...(injections ? { injections } : {}), ...(vaccines ? { vaccines } : {}), who: who ? headline(who.say) : '', say: weighed((shots ?? jabs ?? who)!.say) };
}
export interface Mate { job: string; who: string; say: string }
/** The care team at one clinic, each with the line the law draws for them. */
export function teamOf(code: string): Mate[] {
  const line = (key: string): string => { const a = answerOf(code, key); return a ? headline(a.say) : ''; };
  return [
    { job: 'nurse-practitioner', who: 'Nurse practitioner', say: needOf('nurse-practitioner', code)?.say ?? '' },
    { job: 'physician-assistant', who: 'Physician assistant', say: needOf('physician-assistant', code)?.say ?? '' },
    { job: 'nurse', who: 'RN', say: line('rn') },
    { job: 'nurse', who: 'LPN', say: line('lpn') },
    { job: 'medical-assistant', who: 'Medical assistant', say: tasksOf(code)?.say ?? '' },
  ].filter((m) => m.say !== '');
}

export interface Compacts { now: string[]; soon: string[]; not: string[]; /** What else the answer says, such as the day a compact takes effect. */ more: string }
/** Which kinds of license cross the state line: in use, joined and waiting, not joined. */
export function compactsOf(code: string): Compacts | null {
  const a = answerOf(code, 'compacts');
  if (!a) return null;
  const list = (lead: string): string[] => { const m = new RegExp(`${lead}: ([^.]+)\\.`).exec(a.say); return m ? m[1]!.replace(/registered and practical nurses/, 'nurses').split(/, | and /).map((x) => (x === 'nurses' ? 'Nurses (RN and LPN)' : x.charAt(0).toUpperCase() + x.slice(1))) : []; };
  return { now: list('In use now'), soon: list('Joined, but not in use yet'), not: list('Not joined'), more: sentences(a.say).filter((s) => !/^(?:In use now|Joined, but not in use yet|Not joined):/.test(s)).join(' ') };
}
