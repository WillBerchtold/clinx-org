/** One question asked of every state: the states in groups by their answer, each with its own line and a way to its page. */
import { rulesPath } from './patient-state-rules';
import { STATES } from './state-map';
import { rolePage, rolePath, nameOf } from './your-role';
import { answerOf, compactsOf, needOf, PLACED, sentences, weighed, type Compacts, whole } from './your-role-clinical';
import numbers from '../data/your-role/pictures.json';
import { copiesOf, payOf, shotsOf } from './your-role-pictures';
import { leadOf, ruleOf } from './your-role-rules';

export const QUESTIONS_PATH = '/your-role/questions/';
/** 3 is what the law gives, 1 the closest hold, 0 silence; 4 is an answer of another kind. */
export type Tone = 0 | 1 | 2 | 3 | 4;
type Sort = readonly [label: string, tone: Tone, test: (code: string) => boolean];
interface Ask { slug: string; ask: string; item: string; row: string; roles: readonly string[]; about: string; groups: readonly Sort[] }
const is = (...codes: string[]) => (code: string): boolean => codes.includes(code);
const starts = (lead: string) => (code: string): boolean => code.startsWith(lead);
const days = (min: number, max: number) => (code: string): boolean => { const n = /^(\d+) days/.exec(code); return n !== null && Number(n[1]) >= min && Number(n[1]) <= max; };
const upTo = (min: number, max: number) => (code: string): boolean => { const n = /^(\d+)/.exec(code); return n !== null && Number(n[1]) >= min && Number(n[1]) <= max; };
/** An insurer’s days to pay, only where the state’s own are set down: a state with none is in no group by number. */
const within = (code: string, min: number, max: number): boolean => { const n = payOf(code)?.days; return n !== undefined && n >= min && n <= max; };
const UNSAID = 'The law does not say';
const NEED: readonly Sort[] = [['No', 3, is('no')], ['For a time, or for some drugs', 2, is('for a time', 'some drugs')], ['Yes', 1, is('yes')]];
const CARE = ['nurse-practitioner', 'physician-assistant'], RX = [...CARE, 'doctor'];

export const ASKS: readonly Ask[] = [
  { slug: 'nurse-practitioner-agreement', ask: 'Does a nurse practitioner need an agreement to practice?', item: 'np', row: 'agreement', roles: ['nurse-practitioner'], about: 'Giving care', groups: NEED },
  { slug: 'physician-assistant-agreement', ask: 'Does a physician assistant need an agreement to practice?', item: 'pa', row: 'agreement', roles: ['physician-assistant'], about: 'Giving care', groups: NEED },
  { slug: 'physician-assistants-per-doctor', ask: 'How many physician assistants can one doctor work with?', item: 'pa_number', row: 'many', roles: ['physician-assistant'], about: 'Giving care', groups: [['No general limit', 3, (c) => /^no (?:overall )?limit/.test(c)], ['7 or more', 2, upTo(7, 99)], ['3 to 6', 1, upTo(1, 6)], ['The law names no number', 0, is('not found')]] },
  { slug: 'medical-assistant-injections', ask: 'Can a medical assistant give an injection?', item: 'ma_injections', row: 'injections', roles: ['medical-assistant'], about: 'Giving care', groups: [['Yes, with conditions', 3, starts('yes')], ['No', 1, is('no')], ['The rules do not name it', 2, is('not said')]] },
  { slug: 'medical-assistant-vaccines', ask: 'Can a medical assistant give a vaccine?', item: 'ma_vaccines', row: 'vaccines', roles: ['medical-assistant'], about: 'Giving care', groups: [['Yes, with conditions', 3, (c) => c.startsWith('yes') && !c.includes('not said for vaccines')], ['No', 1, is('no')], ['The rules do not name it', 2, (c) => c.includes('not said')]] },
  { slug: 'first-opioid', ask: 'How many days can a first opioid prescription run?', item: 'first_opioid', row: 'first-opioid', roles: RX, about: 'Prescribing', groups: [['3 to 5 days', 1, days(1, 6)], ['7 days', 2, days(7, 7)], ['10 or 14 days', 3, days(8, 99)], ['Another kind of limit', 4, is('minors only', 'no set number')], ['No day limit found in the law', 0, is('none found')]] },
  { slug: 'drug-database', ask: 'Does the law make prescribers check the drug database?', item: 'database', row: 'database', roles: RX, about: 'Prescribing', groups: [['Yes', 3, is('yes')], ['No general duty', 1, is('no')], [UNSAID, 0, is('not said')]] },
  { slug: 'controlled-drug-training', ask: 'Must prescribers train on controlled drugs?', item: 'training', row: 'training', roles: RX, about: 'Prescribing', groups: [['Yes', 3, is('AK', 'AL', 'AR', 'AZ', 'CA', 'CT', 'DE', 'FL', 'GA', 'IA', 'IL', 'KY', 'LA', 'MA', 'MD', 'ME', 'MI', 'NC', 'NE', 'NH', 'NJ', 'NM', 'NV', 'NY', 'OK', 'OR', 'PA', 'RI', 'TN', 'TX', 'UT', 'VT', 'WA', 'WI', 'WV', 'WY')], ['For some prescribers', 2, is('CO', 'KS', 'MO', 'MS', 'OH', 'SC')], ['No such course found in the law', 1, is('HI', 'ID', 'IN', 'MN', 'MT', 'ND', 'SD', 'VA')], [UNSAID, 0, is('DC')]] },
  { slug: 'state-drug-registration', ask: 'Do prescribers need a state drug registration, besides the DEA’s?', item: 'state_registration', row: 'registration', roles: RX, about: 'Prescribing', groups: [['Yes', 3, is('yes')], ['For some prescribers', 2, () => false], ['No', 1, is('no')]] },
  { slug: 'emergency-hold', ask: 'How long can an emergency mental health hold last?', item: 'bh_hold', row: 'hold', roles: ['behavioral-health'], about: 'Behavioral health', groups: [['Under 72 hours', 1, is('24 hours', '30 hours', '48 hours')], ['72 hours, or 3 days', 2, is('72 hours', '3 days')], ['4 to 15 days', 3, is('96 hours', '120 hours', '5 days', '7 days', '10 days', '15 days')], ['In steps, or until a court acts', 4, is('steps')]] },
  { slug: 'in-person-exam', ask: 'Must a patient be seen in person before a telehealth prescription?', item: 'exam', row: 'exam', roles: ['telehealth'], about: 'Telehealth', groups: [['Not required', 3, is('never required')], ['For controlled drugs only', 2, is('controlled substances only')], ['Yes, with telehealth exceptions', 1, starts('required')], [UNSAID, 0, is('not said')]] },
  { slug: 'telehealth-consent', ask: 'Must a patient agree to a telehealth visit first?', item: 'consent', row: 'consent', roles: ['telehealth'], about: 'Telehealth', groups: [['Yes, for all', 3, is('yes, for all')], ['Yes, for some', 2, is('yes, some')], [UNSAID, 0, is('not said')]] },
  { slug: 'phone-visits', ask: 'Does a phone call with no video count as telehealth?', item: 'audio_only', row: 'audio-only', roles: ['telehealth'], about: 'Telehealth', groups: [['Yes', 3, is('yes')], ['Yes, with conditions', 2, is('yes, with conditions')], ['No, with exceptions', 1, () => false], [UNSAID, 0, is('not said')]] },
  { slug: 'out-of-state-clinicians', ask: 'Can a clinician licensed elsewhere treat a patient here?', item: 'out_of_state', row: 'out-of-state', roles: ['telehealth'], about: 'Telehealth', groups: [['With a registration or special license', 3, starts('registration')], ['Only by exception', 1, is('exceptions only')], [UNSAID, 0, is('not said')]] },
  { slug: 'license-compacts', ask: 'Which licenses work across the state line?', item: 'compacts', row: 'compacts', roles: ['telehealth'], about: 'Telehealth', groups: [['4 kinds in use', 3, is('4')], ['3 kinds in use', 2, is('3')], ['1 or 2 kinds in use', 1, is('1', '2')], ['None in use', 0, is('0')]] },
  { slug: 'private-plans-cover-telehealth', ask: 'Do private plans have to cover telehealth?', item: 'private_coverage', row: 'telehealth-private', roles: ['telehealth'], about: 'Getting paid', groups: [['Yes', 3, is('yes')], ['Yes, with limits', 2, is('yes, with limits')], ['No such law found', 1, is('none found')], [UNSAID, 0, is('not said')]] },
  { slug: 'same-pay-for-telehealth', ask: 'Must private plans pay the same as in person?', item: 'private_same_pay', row: 'telehealth-pay', roles: ['telehealth'], about: 'Getting paid', groups: [['Yes', 3, is('yes')], ['Yes, with limits', 2, is('yes, with limits')], ['No', 1, is('no')], ['No such law found', 0, is('none found')], [UNSAID, 0, is('not said')]] },
  { slug: 'insurer-days-to-pay', ask: 'How many days does a private insurer have to pay?', item: 'B1.pay', row: 'pay-days', roles: ['billing', 'finance', 'front-desk'], about: 'Getting paid', groups: [['Under 30 days, or counted in working days', 3, (c) => numbers.payOther['working days'].includes(c) || within(c, 1, 29)], ['30 days', 2, (c) => within(c, 30, 30)], ['40 to 60 days', 1, (c) => numbers.payOther.longer.includes(c) || within(c, 31, 99)], ['Another kind of rule', 4, (c) => numbers.payOther['another kind'].includes(c)]] },
  { slug: 'copies-of-records', ask: 'How soon must a patient get copies of their records?', item: 'C2.copy_time', row: 'copies', roles: ['medical-records', 'front-desk'], about: 'Records and reports', groups: [['Under 30 days', 3, (c) => copiesOf(c) !== null && copiesOf(c)!.days < 30], ['30 days', 2, (c) => copiesOf(c)?.days === 30], ['45 days', 1, (c) => copiesOf(c) !== null && copiesOf(c)!.days > 30], ['No single number of days', 0, (c) => copiesOf(c) === null]] },
  { slug: 'reporting-child-abuse', ask: 'How fast must you report that a child may be hurt?', item: 'C4.child', row: 'report-child', roles: ['doctor', 'nurse', 'nurse-practitioner', 'physician-assistant', 'behavioral-health', 'medical-assistant'], about: 'Records and reports', groups: [['With a limit in hours', 3, is('AK', 'CT', 'CO', 'GA', 'IA', 'ID', 'ME', 'MN', 'NV', 'RI', 'TX', 'VA', 'VT', 'WV', 'WA')], ['Right away', 2, is('AL', 'AR', 'AZ', 'CA', 'DC', 'DE', 'FL', 'HI', 'IL', 'IN', 'KY', 'LA', 'MA', 'MD', 'MI', 'MO', 'MS', 'ND', 'NH', 'NJ', 'NM', 'NY', 'OH', 'OK', 'OR', 'PA', 'SD', 'TN', 'UT', 'WI', 'WY')], ['Promptly', 1, is('KS', 'MT')], ['You must report; the law names no hours', 0, is('NC', 'NE', 'SC')]] },
  { slug: 'pharmacist-vaccines', ask: 'From what age can a pharmacist give most vaccines?', item: 'D1.vaccines', row: 'pharmacist-vaccines', roles: ['pharmacist'], about: 'Giving care', groups: [['From age 3', 3, (c) => shotsOf(c) === '3'], ['Starting at age 5 to 8', 2, (c) => shotsOf(c) === '5 to 8'], ['Starting at age 11 to 17', 2, (c) => shotsOf(c) === '11 to 17'], ['Adults first, with other rules for the young', 1, (c) => shotsOf(c) === 'adults'], ['Another kind of rule', 4, (c) => shotsOf(c) === 'other']] },
  { slug: 'outside-review', ask: 'How long does a patient have to ask for an outside review?', item: 'P1.external', row: 'outside-review', roles: [], about: 'For patients', groups: [['About 6 months, longer, or no limit', 3, is('AK', 'CA', 'ME', 'MN', 'MO', 'NH', 'OH', 'OR', 'TN', 'UT', 'WA')], ['About 4 months', 2, is('AL', 'AR', 'AZ', 'CO', 'CT', 'DC', 'DE', 'FL', 'HI', 'IA', 'ID', 'IL', 'IN', 'KS', 'LA', 'MA', 'MD', 'MI', 'MS', 'MT', 'NC', 'ND', 'NE', 'NM', 'NV', 'NY', 'OK', 'PA', 'RI', 'SD', 'VA', 'VT', 'WI', 'WV', 'WY')], ['60 days', 1, is('KY', 'NJ', 'SC')], ['Ask how long you have', 4, is('GA', 'TX')]] },
];
/** The page that asks a row's question of every state, for a row that has one. */
export const everyState = (role: string, row: string): string | undefined => { const q = ASKS.find((a) => a.row === row && (a.roles as readonly string[]).includes(role)); return q && `${QUESTIONS_PATH}${q.slug}/`; };

export interface Line { code: string; name: string; say: string; href: string; compacts?: Compacts }
export interface Part { label: string; tone: Tone; lines: Line[] }
export interface Compared { slug: string; ask: string; about: string; parts: Part[]; count: number }
function read(q: Ask, code: string): { code: string; say: string } | null {
  if (q.item === 'np' || q.item === 'pa') { const n = needOf(q.roles[0]!, code); if (!n) return null; const all = sentences(answerOf(code, `${q.item}_${n.about}`)!.say), turn = all.findIndex((s) => /\bopens by\b/.test(s)); /* A change with a day set belongs beside today's answer. */ return { code: n.need, say: turn > 0 ? [n.say, ...all.slice(turn - 1, turn + 1)].join(' ') : n.say }; }
  // A rule of the work is sorted by its state: the groups were read from the answers themselves. Ages and deadlines hang on conditions, so those two are given whole.
  if (q.item.includes('.')) { const a = ruleOf(code, q.item); return a ? { code, say: ['D1.vaccines', 'P1.external'].includes(q.item) ? a.say : leadOf(code, q.item) } : null; }
  const a = answerOf(code, q.item);
  if (!a) return null;
  // Who must train is told in the sentences, so the states are sorted by what their answers say of physicians, physician assistants and nurse practitioners.
  if (q.item === 'training') return { code, say: whole(a.say) };
  // A number with its exemptions, and a yes with its limits, are given whole.
  if (q.item === 'pa_number' || (q.item === 'private_coverage' && a.code === 'yes, with limits')) return { code: a.code, say: a.say };
  return q.item === 'compacts' ? { code: String(compactsOf(code)!.now.length), say: a.say } : { code: a.code, say: a.long ?? (q.item.startsWith('ma_') ? weighed(a.say) : whole(a.say)) };
}
export function compare(slug: string): Compared {
  const q = ASKS.find((a) => a.slug === slug)!;
  const lines = STATES.map((s) => s.code).sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'en')).flatMap((code) => {
    const a = read(q, code);
    if (!a) return [];
    const put = PLACED[slug]?.[code], at = q.groups.findIndex(([label, , test]) => (put ? label === put : test(a.code)));
    if (at < 0) throw new Error(`${slug} ${code}: no group for "${a.code}"`);
    if (q.about === 'For patients') return [{ at, line: { code, name: nameOf(code), say: a.say, href: `${rulesPath(code)}#appeal` } }];
    const role = q.roles.find((r) => rolePage(r, code)?.moments.some((m) => m.items.some((i) => i.id === q.row)));
    // An answer that speaks to no job here, such as one for physicians and dentists only, has no row to lead to.
    if (!role) return [];
    return [{ at, line: { code, name: nameOf(code), say: a.say, href: `${rolePath(role, code)}#${q.row}`, ...(q.item === 'compacts' ? { compacts: compactsOf(code)! } : {}) } }];
  });
  return { slug, ask: q.ask, about: q.about, count: lines.length, parts: q.groups.map(([label, tone], i) => ({ label, tone, lines: lines.filter((l) => l.at === i).map((l) => l.line) })).filter((p) => p.lines.length > 0) };
}
export const ABOUT = [...new Set(ASKS.map((a) => a.about))];
