/** The question a job asks of every state at once, for the map on the first page. */
import { getBills, isFinished } from './bills';
import { statusOf } from './hc-work-rule';
import numbers from '../data/your-role/pictures.json';
import { aloneOf, chwOf, copiesOf, hygieneOf, itemOf, shotsOf } from './your-role-pictures';
import { methodKind, notOurs, rolePage } from './your-role';
import { answerOf, needOf, PLACED, tasksOf, teamOf } from './your-role-clinical';
import { stateOf } from './your-role-numbers';
import { shortageOf } from './your-role-work';
import { noneShare } from './your-role-zips';

export type Tone = 0 | 1 | 2 | 3;
export interface JobMap { q: string; key: [Tone, string][]; at: (code: string) => { tone: Tone; say: string } }
/** Three steps of a figure, the darkest last. */
const steps = (q: string, cuts: [number, number], label: (n: number) => string, read: (code: string) => number | null, say: (n: number) => string): JobMap => ({
  q, key: [[3, `${label(cuts[1])} or more`], [2, `${label(cuts[0])} to ${label(cuts[1])}`], [1, `Under ${label(cuts[0])}`]],
  at: (c) => { const n = read(c); return n === null ? { tone: 0, say: 'See your rules' } : { tone: n >= cuts[1] ? 3 : n >= cuts[0] ? 2 : 1, say: say(n) }; },
});
const percent = (n: number): string => `${n}%`;
const plain = (n: number): string => n.toLocaleString('en-US');
const share = (id: 'm' | 'u' | 'v') => (code: string): number | null => { const v = stateOf(code)[id]; return v === null ? null : Math.round(v / 10); };
const fromItem = (role: string, id: string, q: string, key: [Tone, string][], tone: (code: string, short: string) => Tone): JobMap => ({ q, key, at: (c) => { const short = itemOf(role, c, id)?.short ?? ''; return { tone: tone(c, short), say: short || 'See your rules' }; } });
const alone = (role: string, q: string): JobMap => ({
  q, key: [[3, 'No'], [2, 'For a time, or for some drugs'], [1, 'Yes, with no end set by hours'], [0, 'See your rules']],
  at: (c) => {
    const n = needOf(role, c), a = aloneOf(role, c);
    if (!n) return { tone: 0, say: 'See your rules' };
    if (n.need === 'no') return { tone: 3, say: role === 'nurse-practitioner' ? (numbers.dayOne as Record<string, string>)[c]?.replace(/^is when you can/, 'No, you can') ?? `No, you can ${n.about} on your own` : 'No written agreement in most settings' };
    if (n.need === 'some drugs') return { tone: 2, say: 'Only for controlled drugs' };
    return n.need === 'yes' ? { tone: PLACED[`${role}-agreement`]?.[c] ? 2 : 1, say: a?.bar ?? 'Yes, for as long as you practice' } : { tone: 2, say: a?.first ? `For a time: ${a.first} ${a.how}` : 'For a time' };
  },
});
const openBills = (code: string): number => { const data = getBills(); return data.bills.filter((b) => b.place === code && !isFinished(data, b)).length; };

/** The title of a job's own map page. */
export const mapTitle = (job: string): string => `${job}: pick your state`;
export const MAPS: Record<string, JobMap> = {
  'front-desk': steps('How many health center patients have no insurance?', [10, 20], percent, share('u'), (n) => `${n}% of patients have no insurance`),
  enrollment: fromItem('enrollment', 'work-rule', 'When must patients start showing work to keep Medicaid?', [[3, 'No pause'], [1, 'Paused or put off'], [0, 'Not required, or waiver members only']], (c) => ({ no_pause: 3, pause: 1, delay: 1 } as Record<string, Tone>)[statusOf(c).group] ?? 0),
  referrals: steps('How many places are short of mental health care?', [100, 200], plain, (c) => shortageOf(c)[1]!.n, (n) => `${plain(n)} places or groups short of mental health care`),
  'prior-auth': steps('What share of health center patients have Medicaid?', [40, 55], percent, share('m'), (n) => `${n}% of patients have Medicaid`),
  outreach: steps('How many people have no insurance?', [7, 10], percent, noneShare, (n) => `${n}% of people had no insurance, 2020 to 2024`),
  billing: fromItem('billing', 'method', 'Is there a second way for Medicaid to pay you?', [[3, 'Yes, besides the set rate per visit'], [1, 'Only for tribal centers'], [2, 'Pays cost, settled each year'], [0, 'None stated']], (c) => ({ alternative: 3, tribal: 1, cost: 2 } as Record<string, Tone>)[methodKind(c)] ?? 0),
  finance: steps('What does a dollar charged to Medicaid bring in?', [80, 110], (n) => (n < 100 ? `${n}¢` : `$${(n / 100).toFixed(2)}`), (c) => stateOf(c).cm, (n) => `${n < 100 ? `${Math.round(n)}¢` : `$${(n / 100).toFixed(2)}`} for each dollar charged, at the middle center`),
  pharmacy: fromItem('pharmacy', 'delivery', 'Does state law protect your contract pharmacy?', [[3, 'Yes'], [2, 'Yes, but blocked in court for some'], [0, 'No state law']], (_, s) => (s.startsWith('Yes, but') ? 2 : s.startsWith('Yes') ? 3 : 0)),
  grants: steps('How much base federal grant for each patient?', [175, 250], (n) => `$${n}`, (c) => { const g = stateOf(c).g; return g === null ? null : Math.round(g / 100); }, (n) => `$${plain(n)} a patient, at the middle center`),
  'nurse-practitioner': alone('nurse-practitioner', 'Do you need an agreement?'),
  'physician-assistant': alone('physician-assistant', 'Do you need an agreement?'),
  nurse: steps('How many nurses for every 1,000 patients?', [0.5, 0.8], (n) => String(n), (c) => { const n = stateOf(c).rn; return n === null ? null : Math.round(n * 10) / 10; }, (n) => `${n.toFixed(1)} full-time nurses for every 1,000 patients, at the middle center`),
  'medical-assistant': { q: 'Can a medical assistant give an injection?', key: [[3, 'Yes, with conditions'], [1, 'No, or vaccines only'], [2, 'The rules do not name it'], [0, 'See your rules']], at: (c) => { const t = tasksOf(c)?.injections; return t === 'yes' ? { tone: 3, say: 'Yes, with conditions' } : t === 'no' ? { tone: 1, say: tasksOf(c)?.vaccines === 'yes' ? 'No, other than vaccines' : 'No' } : t ? { tone: 2, say: 'The rules do not name it' } : { tone: 0, say: 'See your rules' }; } },
  doctor: { q: 'How many days can an opioid prescription for acute pain run?', key: [[3, '3 to 5 days'], [2, '7 days'], [1, 'Longer, or another kind of limit'], [0, 'No day limit found, or see your rules']], at: (c) => { const k = answerOf(c, 'first_opioid')?.code, n = Number(/^(\d+) days/.exec(k ?? '')?.[1] ?? 0); return !k ? { tone: 0, say: 'See your rules' } : k === 'none found' ? { tone: 0, say: 'No day limit found in the law' } : c === 'NH' ? { tone: 1, say: '7 days in emergency, urgent care and walk-in clinics' } : n > 0 && n < 7 ? { tone: 3, say: `${n} days, with exceptions` } : n === 7 ? { tone: 2, say: '7 days, with exceptions' } : { tone: 1, say: n ? `${n} days, with exceptions` : 'Another kind of limit' }; } },
  'behavioral-health': steps('How many mental health staff for every 1,000 patients?', [0.4, 0.8], (n) => String(n), (c) => { const n = stateOf(c).bh; return n === null ? null : Math.round(n * 10) / 10; }, (n) => `${n.toFixed(1)} full-time mental health staff for every 1,000 patients, at the middle center`),
  telehealth: { q: 'Must private plans pay the same as in person?', key: [[3, 'Yes'], [2, 'Yes, with limits'], [1, 'No'], [0, 'See your rules']], at: (c) => { const say = PLACED['same-pay-for-telehealth']![c] ?? answerOf(c, 'private_same_pay')?.code, tone = ({ yes: 3, 'yes, with limits': 2, no: 1 } as Record<string, Tone>)[say?.toLowerCase() ?? '']; return tone ? { tone, say: say![0]!.toUpperCase() + say!.slice(1) } : { tone: 0, say: 'See your rules' }; } },
  manager: steps('How many medical assistants and other staff for every 1,000 patients?', [0.8, 1.2], (n) => String(n), (c) => { const n = stateOf(c).hp; return n === null ? null : Math.round(n * 10) / 10; }, (n) => `${n.toFixed(1)} for every 1,000 patients, at the middle center`),
  hiring: steps('How many places are short of primary care?', [100, 200], plain, (c) => shortageOf(c)[0]!.n, (n) => `${plain(n)} places or groups short of primary care`),
  'medical-records': { q: 'How soon must a patient’s copies go out?', key: [[3, 'Under 30 days'], [2, '30 days'], [1, '45 days'], [0, 'No state number of days']], at: (c) => { const n = copiesOf(c); return { tone: !n ? 0 : n.days < 30 ? 3 : n.days === 30 ? 2 : 1, say: itemOf('medical-records', c, 'copies')!.short }; } },
  pharmacist: { q: 'From what age can a pharmacist give most vaccines?', key: [[3, 'From age 3'], [2, 'Starting at age 5 to 17'], [1, 'Adults first'], [0, 'Another kind of rule']], at: (c) => ({ tone: ({ 3: 3, '5 to 8': 2, '11 to 17': 2, adults: 1, other: 0 } as Record<string, Tone>)[shotsOf(c)]!, say: itemOf('pharmacist', c, 'pharmacist-vaccines')!.short }) },
  dental: { q: 'Can a hygienist work with no dentist there?', key: [[3, 'Yes, with conditions'], [2, 'For short stretches, or in some places'], [1, 'No'], [0, 'See your rules']], at: (c) => ({ tone: ({ yes: 3, limited: 2, no: 1, other: 0 } as Record<string, Tone>)[hygieneOf(c)]!, say: itemOf('dental', c, 'hygienist')!.short }) },
  'community-health-worker': { q: 'Does Medicaid pay for your work?', key: [[3, 'Yes, with conditions'], [2, 'In part, or not yet'], [1, 'No'], [0, 'See your rules']], at: (c) => { const w = chwOf(c); return { tone: w === 'yes' ? 3 : w === 'part' ? 2 : w === 'no' ? 1 : 0, say: itemOf('community-health-worker', c, 'chw-medicaid')?.short ?? 'See your rules' }; } },
  'yearly-report': { q: 'Does the state want a 340B report too?', key: [[3, 'Yes'], [2, 'Only some organizations'], [0, 'Only HRSA’s report']], at: (c) => { const i = itemOf('yearly-report', c, 'reporting'); return i ? { tone: notOurs(c) ? 0 : /^No, unless|, if you /.test(i.short) ? 2 : 3, say: i.short } : { tone: 0, say: 'Only HRSA’s report, due February 15' }; } },
  leadership: { q: 'How many bills that name 340B are still in play?', key: [[3, '10 or more'], [2, '4 to 9'], [1, '1 to 3'], [0, 'None']], at: (c) => { const n = openBills(c); return { tone: n >= 10 ? 3 : n >= 4 ? 2 : n >= 1 ? 1 : 0, say: itemOf('leadership', c, 'bills')?.short ?? 'No bills that name 340B' }; } },
};
export const offered = (role: string, code: string): boolean => rolePage(role, code) !== null;
export { teamOf };
