/**
 * The clock each kind of plan runs on, for the desk that waits on it. Every word comes from the site's sheets for clinic
 * staff (src/lib/patient-*.ts); here they are only set side by side, so a deadline can be compared and opened.
 */
import { CARE } from './patient-care';
import { DOCTOR } from './patient-doctor';
import { EQUIPMENT } from './patient-equipment';
import { INSURER } from './patient-insurer';
import { PLAN_RULES } from './patient-rules';
import type { Rule, Section, Sheet } from './patient-types';

export interface PlanRow { id: string; name: string; sheet: Sheet; /** The answer to the question over the chart, and the line that explains it. */ figure: string; say: string; rules: readonly Rule[]; /** How long in days, where the figure is a plain count. */ days: number | null; main: boolean; href: string }
export interface Situation { id: string; tab: string; ask: string; rows: PlanRow[]; most: number; staffPage: string; hard: Section['hard'] }

/** The kinds of plan most clinic patients have. The others are one step in. */
const MAIN = ['medicaid-plan', 'medicaid-state', 'chip', 'medicare', 'medicare-advantage', 'private', 'self-funded'];
/**
 * A plan's steps open on the time that matters most there, and that is not always what the chart asks. Where it is
 * another thing (how long an approval lasts, when a warning is due, when to buy a policy), the chart's own answer stands
 * here, put together from the same steps. `facts` names the lines whose rules it rests on.
 */
const READS: Record<string, Record<string, { figure: string; say: string; facts?: readonly number[]; own?: false }>> = {
  waiting: {
    tricare: { figure: 'Ask for a date', say: 'In the West, TriWest says a routine approval takes 2 to 5 business days once it has all the papers. Elsewhere, ask the contractor. An approval usually lasts 30 days. After the date on the letter, the patient needs a new one.', facts: [1] },
    champva: { figure: 'No approval needed', say: 'Equipment isn’t on CHAMPVA’s list of care that needs approval first. A doctor’s order is what CHAMPVA needs to pay for it.' },
  },
  rules: {
    medigap: { figure: 'Ask for a date', say: 'What’s covered is in Medicare’s rules, which are public. The share Medigap pays is in the patient’s own policy: ask the company for a copy.', own: false },
    va: { figure: 'Public online', say: 'VA’s rules are public. A copy of the patient’s own records is another request: VA has 30 days after they ask, and can take 30 more if it says why in writing. Starting July 19, 2027, it’s 15 days.' },
  },
  leaving: {
    'medicaid-plan': { figure: 'No set days', say: 'Federal rules set no number of days to stay after the doctor leaves; the state may. The plan usually owes 30 days’ written notice before a regular provider leaves, or 15 days after the termination notice if that’s later.' },
    chip: { figure: 'Ask the plan', say: 'Ask if the child can finish treatment with this doctor, and for how long. The plan should give families 30 days’ warning if the child sees the doctor regularly or for primary care, or 15 days from the termination notice if that’s later.' },
    'medicare-advantage': { figure: 'No set days', say: 'Federal rules set no number of days with a doctor who leaves. The notice must say how to ask to finish treatment. The plan owes 30 days of warning, or 45 for primary care and behavioral health.', facts: [0] },
    tricare: { figure: 'Ask before they leave', say: 'With Prime, if this doctor gave the procedure or service in the last 6 months, send a referral back to the same doctor for follow-up, with “continuity of care” as the reason. For some conditions it can last up to a year. The region decides, so send it before the doctor’s last day.' },
  },
  switching: {
    medigap: { figure: 'Ask each doctor', say: 'The patient can stay with any doctor who takes Medicare. A new Medigap policy may hold back its share for a health problem they already have. With a guaranteed right after losing coverage, it can’t. They have 63 days at most, after many kinds of coverage end, to use that right.' },
    'tricare-life': { figure: 'Starts with Medicare A and B', say: 'It begins the first day the patient has both. A doctor who took TRICARE before may not take Medicare. If the doctor does take Medicare, the patient can stay, and needs no referral.' },
  },
  unpaid: {
    sharing: { figure: 'In its guidelines', say: 'The deadline to question the ministry’s no is in its guidelines. Separately, if the bill is $400 or more above the good faith estimate, the patient can dispute it within 120 days of getting it.' },
    va: { figure: 'Depends on the bill', say: 'A VA copay bill: 30 days to dispute it without late charges. A letter that VA won’t pay a claim: 1 year from the decision to ask for a review. A bill from an outside provider works differently.', facts: [1] },
    ihs: { figure: '30 days', say: 'to appeal, from the day the patient gets the denial letter. After outside emergency care, someone must tell the Purchased/Referred Care (PRC) office within 72 hours of its start. For an elder or a person with a disability, 30 days.' },
  },
};
const daysIn = (figure: string): number | null => { const m = /^(\d+) (days|months|business days)$/.exec(figure); return m ? Number(m[1]) * (m[2] === 'months' ? 30 : m[2] === 'business days' ? 1.4 : 1) : null; };
const STAFF: Record<string, string> = { [INSURER.slug]: 'insurer-says-no', [DOCTOR.slug]: 'no-doctor-in-time', [EQUIPMENT.slug]: 'equipment-stuck', [CARE.slug]: 'care-interrupted', [PLAN_RULES.slug]: 'plan-rules' };

function situation(id: string, tab: string, ask: string, section: Section, first?: string): Situation {
  const plans = section.questions.at(-1)!.choices;
  const rows = plans.flatMap((c): PlanRow[] => {
    const sheet = section.sheets.find((s) => (first ? [s.picks[0]].flat().includes(first) && [s.picks[1]].flat().includes(c.id) : [s.picks[0]].flat().includes(c.id)));
    if (!sheet) return [];
    const read = READS[id]?.[c.id], figure = read?.figure ?? sheet.clock.figure;
    const rules = [...(read?.own === false ? [] : (sheet.clock.rules ?? [])), ...(read?.facts ?? []).flatMap((n) => sheet.facts?.lines[n]?.rules ?? [])];
    return [{ id: c.id, name: c.staffName ?? c.name, sheet, figure, say: read?.say ?? sheet.clock.staff, rules, days: daysIn(figure), main: MAIN.includes(c.id), href: `/patients/${section.slug}/#${sheet.id}` }];
  });
  rows.sort((a, b) => Number(b.main) - Number(a.main) || (a.main ? MAIN.indexOf(a.id) - MAIN.indexOf(b.id) : 0));
  return { id, tab, ask, rows, most: Math.max(...rows.map((r) => r.days ?? 0)), staffPage: `/for-clinics/${STAFF[section.slug]}/`, hard: section.hard };
}

const MADE: Record<string, () => Situation[]> = {
  'prior-auth': () => [
    situation('refused', 'They said no', 'How long to appeal a no?', INSURER, 'before'),
    situation('waiting', 'Equipment is waiting', 'How long can the plan take?', EQUIPMENT),
    situation('ending', 'They are ending care', 'How fast must you move?', INSURER, 'ending'),
    situation('rules', 'You need the plan’s rules', 'How soon must they send them?', PLAN_RULES),
  ],
  referrals: () => [
    situation('no-one', 'No one can see them in time', 'How long can the plan take to help?', DOCTOR),
    situation('leaving', 'Their doctor is leaving', 'How long can they stay?', CARE, 'left'),
    situation('switching', 'They are changing plans', 'How long is care under way safe?', CARE, 'changing'),
  ],
  billing: () => [situation('unpaid', 'After the care', 'How long to appeal an unpaid claim?', INSURER, 'after')],
};
const held = new Map<string, Situation[]>();
export function plansOf(role: string): Situation[] {
  if (!held.has(role)) held.set(role, MADE[role]?.() ?? []);
  return held.get(role)!;
}
