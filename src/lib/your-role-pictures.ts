/**
 * The picture each role page opens on. Every picture is drawn from answers that stand on the same page in words;
 * the few numbers that had to be set down for drawing are in src/data/your-role/pictures.json.
 */
import type { Late } from '../scripts/your-role-results';
import numbers from '../data/your-role/pictures.json';
import { STEPS, billHref, didNotPass, getBills, inPageOrder, isFinished, stepOf, type Bill } from './bills';
import { BUILD_DAY } from './freshness';
import { dayOnly, formatDay } from './us-days';
import { statusOf } from './hc-work-rule';
import { rateLine } from './hc-medicare';
import { nameOf, roleOf, rolePage, rolePath, rolesIn, theOf, type Item } from './your-role';
import { answerOf, compactsOf, needOf, tasksOf, teamOf } from './your-role-clinical';
import { fundsAhead, lineFor, shortageOf } from './your-role-work';
import { noneShare } from './your-role-zips';

export interface Pay { from: string; /** The first day the law covers, where it is new. */ since?: string; /** The claim's age when interest starts, where that is later than the day payment is due. */ interest?: number; days: number; then?: number; /** What makes it longer. */ longer?: string; late?: string; per?: string; /** The rate goes up as the claim gets older. */ rises?: true; /** What a late insurer owes, where that is no one rate. */ note?: string; gap?: { visit: number; paid: number; say: string } }
export const itemOf = (role: string, code: string, id: string): Item | undefined => rolePage(role, code)?.moments.flatMap((m) => m.items).find((i) => i.id === id);
export const payOf = (code: string): Pay | undefined => (numbers.pay as unknown as Record<string, Pay>)[code];

export const VISITS = ['medical', 'behavioral', 'dental'] as const;
/** Which visits the state pays for on one day for one patient, where its answer says so plainly. */
export function dayOf(code: string): readonly string[] | null {
  const hit = Object.entries(numbers.day).find(([, codes]) => codes.includes(code));
  return hit ? hit[0].split('+') : null;
}
/** Who makes up the difference when a Medicaid plan pays less than the center's rate. */
export function gapOf(code: string): { full: boolean; item: Item } | null {
  const item = itemOf('billing', code, 'managed-care');
  return !item || numbers.noGap.includes(code) ? null : { full: numbers.planPaysAll.includes(code), item };
}

const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** The calendar year the page looks at: the next one from December on. */
export const YEAR = Number(BUILD_DAY.slice(0, 4)) + (BUILD_DAY.slice(5, 7) === '12' ? 1 : 0);
export const alongYear = (day: string): number => (Date.parse(day) - Date.parse(`${YEAR}-01-01`)) / (Date.parse(`${YEAR + 1}-01-01`) - Date.parse(`${YEAR}-01-01`)) * 100;
export interface Span { from: number; to: number; tone: 'wait' | 'on' | 'off'; say: string }
export function ruleSpans(code: string): Span[] {
  const s = statusOf(code);
  if (s.group === 'not_required' || s.group === 'outside') return [{ from: 0, to: 100, tone: 'off', say: 'Does not apply here' }];
  if (s.group === 'no_pause') return [{ from: 0, to: 100, tone: 'on', say: s.start! < `${YEAR}-01-01` ? `In force since ${formatDay(s.start!)}` : `In force from ${formatDay(s.start!)}` }];
  const who = s.group === 'waiver' ? 'Waiver members only' : '';
  if (!s.pause_end) return [{ from: 0, to: 100, tone: 'on', say: who }];
  const end = alongYear(s.pause_end) + 100 / 365, begins = s.start && s.start > `${YEAR}-01-01` ? alongYear(s.start) : 0;
  return [...(begins > 0 ? [{ from: 0, to: begins, tone: 'wait' as const, say: 'Put off' }] : []), { from: begins, to: end, tone: 'wait', say: s.group === 'delay' ? 'Put off' : 'Paused' }, { from: end, to: 100, tone: 'on', say: who || (s.group === 'delay' ? 'It can start' : 'The pause is over') }];
}
export interface Mark { day: string; at: number; say: string; before?: true }
export function rateMarks(code: string): Mark[] {
  const short = itemOf('finance', code, 'yearly-update')?.short ?? '';
  const found = /(January|April|July|October) 1\b/.exec(short);
  const day = (numbers.rateDay as Record<string, string>)[code] ?? (found ? `${String(MONTH.indexOf(found[1]!) + 1).padStart(2, '0')}-01` : '');
  const medicare = rateLine().find((r) => r.year === YEAR);
  const marks = medicare ? [{ day: `${YEAR}-01-01`, at: 0, say: `Medicare’s base rate becomes $${medicare.rate}` }] : [];
  if (day === '01-01' && marks[0]) marks[0].say += '. Medicaid’s rate moves too';
  // South Dakota moves its two rates on two days.
  if (code === 'SD') { if (marks[0]) marks[0].say = marks[0].say.replace('Medicaid’s rate moves too', 'Medicaid’s set rate moves too'); marks.push({ day: `${YEAR}-07-01`, at: alongYear(`${YEAR}-07-01`), say: 'Medicaid’s alternative rate moves' }); }
  if (day && !(day === '01-01' && marks[0])) marks.push({ day: `${YEAR}-${day}`, at: alongYear(`${YEAR}-${day}`), say: 'Medicaid’s rate moves' });
  return marks;
}
export const reportMarks = (code: string): Mark[] => (rolePage('yearly-report', code)?.dates ?? []).filter((d) => d.href === '#reporting' && d.day.startsWith(String(YEAR))).map((d) => ({ day: d.day, at: alongYear(d.day), say: d.say.replace(/^340B report due to /, 'Due to '), ...(d.before ? { before: true as const } : {}) }));

export interface Link { on: 'yes' | 'part' | 'no'; short: string; law: string; say: string }
/** One of the two links a contract pharmacy hangs on, and whether state law protects it. */
/** The payment law as the sum on the page needs it: the days it allows, the day interest starts, and the rate. */
export function lateOf(pay: Pay): Late & { says: string; note: string } {
  const per = /day/.test(pay.per ?? '') ? 'day' : /month/.test(pay.per ?? '') ? 'month' : 'year';
  return { days: pay.days, starts: pay.interest ?? pay.days, rate: pay.late && !pay.rises ? Number.parseFloat(pay.late) : null, per, says: `${pay.late ?? ''} ${pay.per ?? ''}`, note: pay.rises ? `Interest starts at ${pay.late} ${pay.per} and goes up.` : pay.note ? `${pay.note}.` : 'The law sets no interest.', ...(pay.since ? { from: pay.since } : {}) };
}

export function linkOf(code: string, id: 'delivery' | 'payment'): Link {
  const i = itemOf('pharmacy', code, id);
  if (!i?.short.startsWith('Yes')) return { on: 'no', short: i?.short ?? 'No, the state has no law on this', law: '', say: '' };
  // The law may do several things; the picture says the one this link is about.
  const about = id === 'delivery' ? /drug maker|manufacturer|deliver|ship|contract pharmac/i : /\bpay|paid|reimburs|\bfees?\b|network/i;
  const lines = i.parts.flatMap((p) => p.say.flatMap((s) => s.split(/(?<=(?:[a-z)]{2}|340B)[.]) (?=[A-Z])/)).map((s) => ({ s, law: p.name ?? '' })));
  const line = lines.find((l) => about.test(l.s) && !(id === 'delivery' && /^(?:Insurers|An insurer|A pharmacy benefit|A payer|A health)/.test(l.s)));
  return { on: i.short.startsWith('Yes, but') ? 'part' : 'yes', short: i.short, law: line?.law ?? i.parts[0]!.name ?? '', say: line?.s ?? '' };
}

export interface Column { step: string; bills: { name: string; href: string; title: string }[] }
export function stagesOf(code: string): { columns: Column[]; open: number; laws: number; failed: number } | null {
  const data = getBills();
  const all = data.bills.filter((b) => b.place === code);
  const law = (b: Bill): boolean => stepOf(b) === 5;
  const shown = inPageOrder(all.filter((b) => law(b) || !isFinished(data, b)));
  if (shown.length === 0) return null;
  const columns = STEPS.map((step, i) => ({ step, bills: shown.filter((b) => Math.max(1, stepOf(b)) === i + 1).map((b) => ({ name: b.bill, href: billHref(b), title: b.title })) }));
  return { columns, open: shown.filter((b) => !law(b)).length, laws: shown.filter(law).length, failed: all.filter((b) => didNotPass(b) || (isFinished(data, b) && !law(b))).length };
}

/** How long a clinician works under an agreement: "none", a length, or "" for as long as they practice. */
export interface Alone { first: string; how: string; about: 'practice' | 'prescribe'; drugs: boolean; /** What must stand beside the first figure, where the figure alone would say more than the law does. */ tile?: string; /** An agreement that the law itself qualifies: the picture’s title and its bar, and the word its tile opens on. */ title?: string; bar?: string; big?: string }
/** The agreements that never end, and what the law says of whom they are for or what stands in for one. */
export const qualified = (role: string, code: string): { tile: string; title: string; bar: string; big?: string } | null => { const q = (numbers.always as unknown as Record<string, Record<string, [string, string, string, string?] | undefined> | undefined>)[role]?.[code]; return q ? { tile: q[0], title: q[1], bar: q[2], ...(q[3] ? { big: q[3] } : {}) } : null; };
export function aloneOf(role: string, code: string): Alone | null {
  const n = needOf(role, code);
  if (!n) return null;
  const { need, about } = n;
  if (need !== 'for a time') return { first: need === 'no' ? 'none' : '', how: '', about, drugs: need === 'some drugs', ...(need === 'yes' ? qualified(role, code) ?? {} : {}) };
  const hit = ((role === 'nurse-practitioner' ? numbers.alone : numbers.alonePa) as Record<string, { first: string; how: string; tile?: string } | undefined>)[code];
  return hit ? { first: hit.first, how: hit.how, about, drugs: false, ...(hit.tile ? { tile: hit.tile } : {}) } : null;
}
/** The stretch before a clinician may work alone, as a number the page can count with: only where that one stretch is all it takes. */
export function stretchOf(role: string, code: string): { count: number; unit: 'months' | 'hours' } | null {
  const hit = ((role === 'nurse-practitioner' ? numbers.alone : role === 'physician-assistant' ? numbers.alonePa : {}) as Record<string, { first: string; one?: boolean } | undefined>)[code];
  const at = hit?.one ? /^([\d,]+) (months|hours)$/.exec(hit.first) : null;
  return at ? { count: Number(at[1]!.replace(',', '')), unit: at[2] as 'months' | 'hours' } : null;
}

const groupIn = (sets: Record<string, string[]>, code: string): string | null => Object.entries(sets).find(([, codes]) => codes.includes(code))?.[0] ?? null;
/** How long a doctor or clinic has to send a patient's copies, where the state names one number. */
export function copiesOf(code: string): { days: number; say: string } | null {
  const c = (numbers.copies as Record<string, { days: number; work?: true } | undefined>)[code];
  return c ? { days: c.work ? (c.days / 5) * 7 : c.days, say: `${c.days} ${c.work ? 'working days' : 'days'}` } : null;
}
export const shotsOf = (code: string): string => groupIn(numbers.shots, code)!;
/** The age most vaccines start at, where the state’s rule names one. */
export const shotAgeOf = (code: string): number | undefined => (numbers.shotAge as Record<string, number>)[code];
export const hygieneOf = (code: string): string => groupIn(numbers.hygienist, code)!;
export const chwOf = (code: string): string | null => groupIn(numbers.chw, code);
export interface Line { who: string; say: string; href: string }
const LINES: Record<string, readonly (readonly [who: string, id: string])[]> = {
  pharmacist: [['Vaccines', 'pharmacist-vaccines'], ['Tests', 'pharmacist-tests'], ['Medicines', 'pharmacist-prescribes']],
  dental: [['Hygienist', 'hygienist'], ['Therapist', 'therapist'], ['Elsewhere', 'dental-centers']],
  'community-health-worker': [['You', 'chw-certificate'], ['Your pay', 'chw-medicaid'], ['Peer support', 'peers'], ['Doulas', 'doulas'], ['Midwives', 'midwives']],
};
/** The first line of each answer a job turns on. */
export const linesOf = (role: string, code: string): Line[] => (LINES[role] ?? []).flatMap(([who, id]) => { const i = itemOf(role, code, id); return i ? [{ who, say: i.short, href: `#${id}` }] : []; });
export interface Figure { slug: string; job: string; big: string; say: string; href: string }
export const jobName = (slug: string): string => roleOf(slug).job;
const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;
/** One figure for each job a state has a page for. */
export function figuresOf(code: string): Figure[] {
  const s = statusOf(code);
  const alone = (role: string): [string, string] => { const a = aloneOf(role, code), first = a?.first ?? ''; return !a ? ['What you may do', 'with whom, and which drugs you can prescribe.'] : a.drugs ? ['Controlled drugs', 'need a doctor’s written authorization. Other drugs do not.'] : first === 'none' ? (role === 'nurse-practitioner' ? ['Day one', (numbers.dayOne as Record<string, string>)[code] ?? `is when you can ${a.about} on your own.`] : ['None needed', 'in most settings: no written agreement.']) : first ? [first, a.tile ?? `under an agreement before you can ${a.about === 'prescribe' ? 'prescribe' : 'work'} with no agreement.`] : a.tile ? [a.big ?? 'You work', a.tile] : ['Always', 'under an agreement with a doctor, or supervised.']; };
  const make: Record<string, () => [string, string]> = {
    billing: () => {
      const pay = payOf(code), day = dayOf(code);
      if (pay?.late) return [pay.late, `${pay.per}${pay.rises ? ', and rising,' : ''} is what a private insurer owes you when it pays late.`];
      if (day) return [plural(day.length, 'visit'), `a day for one patient under Medicaid: ${day.length === 1 ? 'one in all for medical, behavioral and dental' : new Intl.ListFormat('en').format(day)}.`];
      const moves = rateMarks(code).find((m) => m.say.includes('Medicaid'));
      if (code === 'SD') return ['January 1', 'is when Medicaid’s set rate for a visit moves. The alternative rate moves on July 1, from 2027.'];
      if (moves) return [dayOnly(moves.day), 'is when Medicaid’s rate for a visit moves each year.'];
      const medicare = rateLine().find((r) => r.year === YEAR) ?? rateLine().at(-1)!;
      return [`$${medicare.rate}`, `is Medicare’s base rate for a health center visit in ${medicare.year}, before your area’s factor.`];
    },
    enrollment: () => (s.group === 'not_required' ? ['No rule', 'on work for Medicaid patients here.']
      : s.group === 'no_pause' ? [dayOnly(s.start!), `${s.start!.slice(0, 4)}: the day Medicaid’s work rule ${s.start! <= BUILD_DAY ? 'began' : 'begins'}.`]
      : s.no_sooner ? [dayOnly(s.no_sooner), `${s.no_sooner.slice(0, 4)}: the earliest day Medicaid’s work rule can start here.`]
      : s.pause_end ? [dayOnly(s.pause_end), `${s.pause_end.slice(0, 4)}: Medicaid’s work rule is ${s.group === 'delay' ? 'put off' : 'paused'} until then${s.group === 'waiver' ? ', and reaches only waiver members' : ''}.`]
      : ['Some', 'patients: Medicaid’s work rule reaches only waiver members.']),
    pharmacy: () => {
      const on = (['delivery', 'payment'] as const).filter((id) => linkOf(code, id).on !== 'no');
      const held = linkOf(code, 'delivery').on === 'part' ? ' A court has blocked the delivery law for some drug makers.' : code === 'ND' ? ' A court ruled against the delivery law, and its order is reported to be on hold.' : '';
      if (code === 'KY') return ['Payment', 'for 340B drugs is protected in Medicaid managed care only. No state law protects delivery to contract pharmacies.'];
      return on.length === 2 ? ['Both', `340B delivery to contract pharmacies and 340B payment have a state law, with limits.${held}`]
        : on.length === 0 ? ['No law', 'here on 340B delivery to contract pharmacies or on 340B payment.']
        : on[0] === 'delivery' ? ['Delivery', `of 340B drugs to contract pharmacies is protected by state law, with limits. 340B payment is not.${held}`]
        : ['Payment', 'for 340B drugs is protected by state law, with limits. Delivery to contract pharmacies is not.'];
    },
    leadership: () => {
      const b = stagesOf(code);
      return b && b.open > 0 ? [plural(b.open, 'bill'), `that ${b.open === 1 ? 'names' : 'name'} 340B still in play.`] : b ? [plural(b.laws, 'bill'), `that ${b.laws === 1 ? 'names' : 'name'} 340B became law. None is in play now.`] : ['No bills', 'that name 340B in play now.'];
    },
    'nurse-practitioner': () => alone('nurse-practitioner'),
    'physician-assistant': () => alone('physician-assistant'),
    'front-desk': () => [`$${(lineFor(code, 1) * 2).toLocaleString('en-US')}`, 'a year for one person is where the sliding fee discount ends.'],
    referrals: () => [shortageOf(code)[1]!.n.toLocaleString('en-US'), 'places or groups short of mental health care.'],
    'prior-auth': () => ['7 days', 'is the most a Medicaid plan has to decide on equipment that needs approval, before any extra days.'],
    outreach: () => [`${noneShare(code)}%`, 'of people here had no insurance, 2020 to 2024.'],
    finance: () => { const moves = rateMarks(code).find((m) => m.say.includes('Medicaid')); const medicare = rateLine().find((r) => r.year === YEAR) ?? rateLine().at(-1)!; return code === 'SD' ? ['January 1', 'is when Medicaid’s set rate for a visit moves. The alternative rate moves on July 1, from 2027.'] : moves ? [dayOnly(moves.day), 'is when Medicaid’s rate for a visit moves.'] : [`$${medicare.rate}`, `is Medicare’s base rate for a health center visit in ${medicare.year}, before your area’s factor.`]; },
    grants: () => { const f = fundsAhead(); return [dayOnly(f[0]!.day), `is the next due date. ${f.length} federal grants are ahead.`]; },
    nurse: () => ['RN and LPN', 'what each may do here, and what can be handed down.'],
    'medical-assistant': () => { const t = tasksOf(code)!, id = t.injections === 'yes' || t.injections === 'no' ? 'injections' : t.vaccines === 'yes' || t.vaccines === 'no' ? 'vaccines' : null; return id && t[id] === 'no' && code === 'HI' ? ['No', `to ${id}, by the board’s informal opinions.`] : id ? [t[id] === 'yes' ? 'Yes' : 'No', `to ${id}${t[id] === 'yes' ? ', with conditions' : id === 'injections' && t.vaccines === 'yes' ? ' other than vaccines' : ''}.`] : ['Your tasks', 'who assigns them, and who has to be there.']; },
    doctor: () => { const h = answerOf(code, 'first_opioid')?.code ?? '', n = /^\d+ days/.exec(h)?.[0]; return n ? [n, (numbers.opioid as Record<string, string>)[code] ?? `is the limit on an adult’s ${numbers.opioidFirst.includes(code) ? 'first ' : ''}opioid prescription for acute pain, with exceptions.`] : ['Your team', 'who needs an agreement with you, and on what terms.']; },
    'behavioral-health': () => { const h = answerOf(code, 'bh_hold')?.code; return h && h !== 'steps' ? [h, (numbers.hold as Record<string, string>)[code] ?? 'is the first time limit on an emergency hold. Read what can extend it.'] : ['Your license', 'what it lets you do alone, and who needs a supervisor.']; },
    telehealth: () => { const n = compactsOf(code)?.now.length ?? 0; return n === 0 ? ['No compact', 'in use here yet for out-of-state licenses.'] : [plural(n, 'kind'), `of clinician can use an interstate compact here now.`]; },
    manager: () => [`${teamOf(code).length} roles`, 'on your team, each with the line the law draws.'],
    hiring: () => [shortageOf(code)[0]!.n.toLocaleString('en-US'), 'places or groups short of primary care.'],
    'medical-records': () => { const c = copiesOf(code); return c ? [c.say, (numbers.copiesTile as Record<string, string>)[code] ?? 'is how long a doctor’s office usually has to send a patient’s copies.'] : ['30 days', 'is how soon federal law wants copies sent. From July 19, 2027, 15 days.']; },
    pharmacist: () => { const a = shotsOf(code); return a === 'other' ? ['Your scope', 'which vaccines, tests and drugs you may start.'] : a === 'adults' ? ['Adults', 'first: most vaccines a pharmacist gives start there.'] : [`Age ${shotAgeOf(code)}`, 'is where most vaccines a pharmacist gives start.']; },
    dental: () => { const h = hygieneOf(code); return h === 'yes' ? ['Yes', 'to cleanings with no dentist in the room, with conditions.'] : h === 'limited' ? ['Sometimes', 'a hygienist may work with no dentist there.'] : h === 'no' ? ['No', 'hygienist may work here with no dentist there.'] : ['Your team', 'who may treat, and under whom.']; },
    'community-health-worker': () => { const w = chwOf(code); return w === 'yes' ? ['Yes', 'Medicaid pays for the work, with conditions.'] : w === 'part' ? ['In part', 'Medicaid’s rules name the work. Read how far they go.'] : ['Your role', 'and the peers, doulas and midwives beside you.']; },
    'yearly-report': () => ['February 15', 'is when the HRSA report is due.'],
  };
  return rolesIn(code).map((r) => { const [big, say] = make[r.slug]!(); return { slug: r.slug, job: jobName(r.slug), big, say, href: rolePath(r.slug, code) }; });
}
export { nameOf, theOf };
