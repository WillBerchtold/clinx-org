/**
 * "I can't get to the clinic": what a state's law lets a visit by video or phone do, in a patient's words.
 * Each line stands for one kind of answer in src/data/your-role/state-answers.json. Where a state's law
 * does not say, the card says to ask. Where its answer is held back, there is no card.
 */
import { answerOf } from './your-role-clinical';
import { STATES } from './state-map';

export interface Verdict { big: 'Yes' | 'Often' | 'Sometimes' | 'Ask first'; say: string; states: string[] }
export interface Way { id: string; name: string; verdicts: Verdict[] }
const CODES = STATES.map((s) => s.code);
const where = (item: string, test: (code: string, state: string) => boolean): string[] => CODES.filter((c) => { const a = answerOf(c, item); return a !== undefined && test(a.code, c); });

/** The answer for these says plans or Medicaid must pay for a phone visit, though the practice law is silent. */
const PHONE_YES = ['MA'];
/** Allowed, but the state's insurance rules (Iowa) or Medicaid (Louisiana, Mississippi) do not count a plain phone call. */
const PHONE_ASK = ['IA', 'LA', 'MS'];
/** Ordinary medicine needs no visit first here; only controlled drugs do. */
const DRUGS_ONLY = ['LA'];
/** Indiana's older medical board rule still asks for an exam before any prescription. */
const EXAM_FIRST = ['IN'];
export const WAYS: readonly Way[] = [
  { id: 'video', name: 'A video visit', verdicts: [
    { big: 'Yes', say: 'You can have a visit by video. Ask the clinic if it offers one for what you need.', states: where('medicaid', () => true) },
  ] },
  { id: 'phone', name: 'A phone call, no video', verdicts: [
    { big: 'Yes', say: 'A phone call can count as a visit. Ask when you book.', states: where('audio_only', (c, s) => c === 'yes' || PHONE_YES.includes(s)) },
    { big: 'Sometimes', say: 'It can depend on the care, if you’re a new patient, or if you can’t use video. Ask if a call counts, and if you can get medicine that way.', states: where('audio_only', (c, s) => c === 'yes, with conditions' && !PHONE_ASK.includes(s)) },
    { big: 'Ask first', say: 'A phone call may not count as a visit, or your insurance may not pay for it. Ask before you book, or ask for video.', states: where('audio_only', (c, s) => (c === 'not said' && !PHONE_YES.includes(s)) || PHONE_ASK.includes(s)) },
  ] },
  { id: 'medicine', name: 'Medicine without going in first', verdicts: [
    { big: 'Yes', say: 'For most medicines, state law doesn’t make you go in first. Some, like medicine for strong pain, ADHD or anxiety, have their own rules.', states: where('exam', (c) => c === 'never required') },
    { big: 'Often', say: 'For most medicines, you may not have to go in first. For some, like medicine for strong pain, ADHD, anxiety or weight loss, you may. Ask before you run out.', states: where('exam', (c, s) => (c === 'controlled substances only' && !EXAM_FIRST.includes(s)) || DRUGS_ONLY.includes(s)) },
    { big: 'Sometimes', say: 'You may need an exam first. In some cases, a video visit is enough.', states: where('exam', (c, s) => (c.startsWith('required') && !DRUGS_ONLY.includes(s)) || EXAM_FIRST.includes(s)) },
    { big: 'Ask first', say: 'Ask the clinic if you can get your medicine without going in. Ask before you run out.', states: where('exam', (c) => c === 'not said') },
  ] },
];
/** States whose law asks less of a plan than to pay for a video visit it would pay for in person. */
const LESS = ['HI', 'LA', 'NE', 'UT', 'WY'];
export const PLANS_PAY: readonly string[] = where('private_coverage', (c, s) => c.startsWith('yes') && !LESS.includes(s));
export const stateClass = (states: readonly string[]): string => states.map((s) => `st-${s.toLowerCase()}`).join(' ');
