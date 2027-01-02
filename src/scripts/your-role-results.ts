// What a role page says for a health center, or for the state when none is picked. Plain figures in, plain words out: the page and the browser both use it, so they cannot differ.
export interface Center {
  k: string; n: string; c: string;
  /** Patients in the latest year and in the first. */
  p: number; p0: number | null;
  /** Shares of patients in tenths of a percent, not rounded: Medicaid, none, adults with Medicare, private. */
  m: number | null; u: number | null; r: number | null; v: number | null;
  /** Adults with Medicaid. */
  a: number | null;
  /** Cents collected for each dollar charged: private insurance, Medicaid. */
  cv: number | null; cm: number | null;
  /** Spent on drugs in the year. */
  d: number | null;
  /** Visits to nurse practitioners, all medical visits, full-time nurse practitioners. */
  nv: number | null; mv: number | null; nf: number | null;
  /** HRSA's shortage scores: primary care, mental health, dental. */
  s: number | null; sm: number | null; sd: number | null;
  /** Visits to physician assistants, and full-time physician assistants, nurses and other medical staff. */
  pv: number | null; pf: number | null; rf: number | null; hf: number | null;
  /** Full-time physicians, and visits to them. */
  df: number | null; dv: number | null;
  /** Full-time mental health staff, and the patients they saw. */
  bf: number | null; bp: number | null;
  /** Base federal grant for each patient, in cents. */
  g: number | null;
}
export interface StateFigures { n: number; p: number; /** Patients in the latest year and the first, at the centers that reported both. */ then: [number, number] | null; m: number | null; u: number | null; r: number | null; /** Adults alone, to set beside one center’s. */ ra: number | null; v: number | null; a: number; /** True where a center has no figure for adults with Medicaid, so the sum is a floor. */ least?: true; cv: number | null; cm: number | null; dp: number | null; np: number | null; nw: number | null; g: number | null; s: number | null; sm: number | null; sd: number | null; pa: number | null; pw: number | null; rn: number | null; hp: number | null; bh: number | null; bs: number | null; md: number | null; dw: number | null }
export interface Rules { name: string; the: string; /** The poverty guideline for one person and for a family of four. */ line: number[]; year: number; first: number; work: string; percent: number | null; /** What a change of service is measured against. */ of: 'rate' | 'cost' | null; delivery: 'yes' | 'part' | 'no'; payment: 'yes' | 'part' | 'no'; far: { all: number; out: number } | null; bills: string[] }
export interface Result { big: string; say: string }
export interface Bar { name: string; here: number | null; state: number | null }

const count = (n: number): string => Math.round(n).toLocaleString('en-US');
const whole = (tenths: number): string => `${Math.round(tenths / 10)}%`;
export /** A share of visits. One that is small and not zero does not read as none. */
const part100 = (x: number): string => (x > 0 && Math.round(x * 100) === 0 ? 'Under 1%' : `${Math.round(x * 100)}%`);
export const money = (n: number): string => (n >= 1e6 ? `$${(n / 1e6).toFixed(1).replace(/\.0$/, '')} million` : `$${count(n)}`);
export const exact = (n: number): string => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** Cents collected on a dollar; past a dollar, in dollars. */
const perDollar = (cents: number): string => (Math.round(cents) < 100 ? `${Math.round(cents)}¢` : `$${(cents / 100).toFixed(2)}`);
/** A round count for a share of patients: the share itself is rounded. */
const about = (tenths: number, patients: number): string => { const n = (tenths * patients) / 1000; const step = n >= 1000 ? 100 : n >= 100 ? 10 : 5; return count(Math.max(step, Math.round(n / step) * step)); };
/** The change in tenths of a percent, rounded half up as the grants pages round it. */
const moved = (now: number, then: number): string => { const by = Math.floor((Math.abs(now - then) * 2000 + then) / (then * 2)); return by === 0 ? 'about the same as' : `${now > then ? 'up' : 'down'} ${count(Math.floor(by / 10))}.${by % 10}% from`; };
const list = (names: readonly string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

export function resultsOf(role: string, c: Center | null, s: StateFigures, r: Rules): Result[] {
  const out: (Result | null)[] = [];
  if (role === 'billing') {
    const m = c ? c.m : s.m, cm = c ? c.cm : s.cm, cv = c ? c.cv : s.cv;
    out.push(m === null ? null : { big: whole(m), say: c ? `of your patients have Medicaid${s.m === null ? '.' : `. Across ${r.the} it is ${whole(s.m)}.`}` : 'of health center patients here have Medicaid.' });
    out.push(cv === null ? null : { big: perDollar(cv), say: c ? `collected for each dollar charged to private insurers.${s.cv === null ? '' : ` The middle center in ${r.the} gets ${perDollar(s.cv)}.`}` : 'collected for each dollar charged to private insurers, at the middle center.' });
    out.push(cm === null ? null : { big: perDollar(cm), say: c ? `collected for each dollar charged to Medicaid.${cm > 100 ? ' A set rate for a visit can be more than the charge.' : ''}${s.cm === null ? '' : ` The middle center in ${r.the} gets ${perDollar(s.cm)}.`}` : 'collected for each dollar charged to Medicaid, at the middle center.' });
  }
  const patients = (): Result => (c ? (c.p0 === null ? { big: count(c.p), say: `patients in ${r.year}.` } : { big: count(c.p), say: `patients in ${r.year}, ${moved(c.p, c.p0)} ${r.first}.` }) : { big: count(s.p), say: `patients in ${r.year}${s.then === null ? '.' : `, ${moved(...s.then)} ${r.first} at the centers that reported both years.`}` });
  const uninsured = (say: string): Result | null => { const u = c ? c.u : s.u; return u ? { big: `About ${about(u, c ? c.p : s.p)}`, say: `patients (${whole(u)}) have no insurance. ${say}` } : null; };
  const share = (id: 'm' | 'u' | 'r' | 'v', say: string): Result | null => { const x = c ? c[id] : s[id], all = id === 'r' ? s.ra : s[id]; return !x ? null : { big: whole(x), say: `${c ? 'of your patients' : 'of health center patients here'} ${id === 'r' ? (c ? 'are adults with Medicare.' : 'have Medicare.') : say}${c && all !== null ? ` Across ${r.the} it is ${whole(all)}.` : ''}` }; };
  const work = (): Result | null => { const a = c ? c.a : s.a; return a ? { big: c || !s.least ? count(a) : `At least ${count(a)}`, say: `adults ${c ? 'at your center' : 'at health centers here'} have Medicaid. ${r.work}` } : null; };
  const score = (id: 's' | 'sm' | 'sd', field: string, most: number): Result | null => { const x = c ? c[id] : s[id]; return x === null ? null : { big: `${Math.round(x)} of ${most}`, say: c ? `is your center’s federal shortage score for ${field}.${s[id] === null ? '' : ` The middle center in ${r.the} has ${Math.round(s[id]!)}.`}` : `is the middle center’s federal shortage score for ${field}. Higher means a greater need.` }; };
  const base = (): Result | null => { const g = c ? c.g : s.g; return g ? { big: `$${count(g / 100)}`, say: c ? `of base federal grant for each patient.${s.g ? ` The middle center in ${r.the} drew $${count(s.g / 100)}.` : ''}` : 'of base federal grant for each patient, at the middle center.' } : null; };
  const staff = (n: number | null | undefined, id: 'rn' | 'hp' | 'bh', who: string): Result | null => { const each = c ? (n === null || n === undefined ? null : (n / c.p) * 1000) : s[id]; return each === null || each < 0.05 ? null : { big: each.toFixed(1), say: `full-time ${who} for every 1,000 patients${c ? `.${s[id] === null ? '' : ` The middle center in ${r.the} has ${s[id]!.toFixed(1)}.`}` : ', at the middle center.'}` }; };
  const visitsOf = (part: number | null, all: number | null, who: string): Result | null => (part === null ? null : { big: part100(part), say: `of medical visits ${c ? 'at your center' : 'at the health centers here whose visit counts HRSA publishes'} are with a ${who}.${c && all !== null ? ` Across ${r.the} it is ${part100(all)}.` : ''}` });
  if (role === 'front-desk') out.push(uninsured('Your sliding fee decides what they pay.'), share('v', 'have private insurance, and may still get help with a copay.'), patients());
  if (role === 'enrollment') out.push(work(), uninsured('Some may qualify for Medicaid or a marketplace plan.'), patients());
  if (role === 'referrals') out.push(score('sm', 'mental health', 25), score('sd', 'dental care', 26), share('m', 'have Medicaid. Start with the Medicaid rows above.'));
  if (role === 'prior-auth') out.push(share('m', 'have Medicaid.'), share('v', 'have private insurance.'), share('r', 'are adults with Medicare.'));
  if (role === 'outreach') out.push(uninsured(`One person earning up to $${count(r.line[0]! * 2)} a year can get a discount.`), work(), patients());
  if (role === 'finance') {
    const cm = c ? c.cm : s.cm;
    out.push(share('m', 'have Medicaid.'), cm === null ? null : { big: perDollar(cm), say: c ? `collected for each dollar charged to Medicaid.${s.cm === null ? '' : ` The middle center in ${r.the} gets ${perDollar(s.cm)}.`}` : 'collected for each dollar charged to Medicaid, at the middle center.' }, base());
  }
  if (role === 'grants') out.push(base(), uninsured('That is the need most funders ask about first.'), score('s', 'primary care', 25));
  if (role === 'physician-assistant') {
    out.push(visitsOf(c ? (c.pv !== null && c.mv ? c.pv / c.mv : null) : s.pa, s.pa, 'physician assistant'));
    const each = c ? (c.pv !== null && c.pf !== null && c.pf >= 0.5 ? c.pv / c.pf : null) : s.pw;
    out.push(each === null ? null : { big: count(each), say: `visits a year for each full-time physician assistant${c ? `.${s.pw === null ? '' : ` The middle center in ${r.the} has ${count(s.pw)}.`}` : ', at the middle center among those that publish these counts.'}` }, score('s', 'primary care', 25));
  }
  if (role === 'nurse') out.push(staff(c?.rf, 'rn', 'nurses'), staff(c?.hf, 'hp', 'medical assistants and other medical staff'), patients());
  if (role === 'medical-assistant') out.push(staff(c?.hf, 'hp', 'medical assistants and other medical staff'), staff(c?.rf, 'rn', 'nurses'), patients());
  if (role === 'doctor') {
    const each = c ? (c.dv !== null && c.df !== null && c.df >= 0.5 ? c.dv / c.df : null) : s.dw;
    out.push(visitsOf(c ? (c.dv !== null && c.mv ? c.dv / c.mv : null) : s.md, s.md, 'physician'), each === null ? null : { big: count(each), say: `visits a year for each full-time physician${c ? `.${s.dw === null ? '' : ` The middle center in ${r.the} has ${count(s.dw)}.`}` : ', at the middle center among those that publish these counts.'}` }, score('s', 'primary care', 25));
  }
  if (role === 'behavioral-health') {
    const seen = c ? (c.bp === null ? null : (c.bp / c.p) * 1000) : s.bs;
    out.push(!seen || seen < 5 ? null : { big: whole(seen), say: c ? `of your patients got mental health care at your center.${s.bs === null ? '' : ` At the middle center in ${r.the} it is ${whole(s.bs)}.`}` : 'of patients at the middle center got mental health care there.' }, staff(c?.bf, 'bh', 'mental health staff'), score('sm', 'mental health', 25));
  }
  if (role === 'telehealth') out.push(share('m', 'have Medicaid. Start with what Medicaid pays for.'), share('v', 'have private insurance.'), patients());
  if (role === 'manager') out.push(patients(), staff(c?.hf, 'hp', 'medical assistants and other medical staff'), uninsured(`${c ? 'Your' : 'A'} sliding fee decides what they pay.`));
  if (role === 'hiring') out.push(visitsOf(c ? (c.nv !== null && c.mv ? c.nv / c.mv : null) : s.np, s.np, 'nurse practitioner'), visitsOf(c ? (c.pv !== null && c.mv ? c.pv / c.mv : null) : s.pa, s.pa, 'physician assistant'), staff(c?.rf, 'rn', 'nurses'));
  if (role === 'yearly-report') out.push(patients(), share('m', 'have Medicaid.'), share('u', 'have no insurance.'));
  if (role === 'medical-records') out.push(patients(), share('m', 'have Medicaid, which can have its own rule on how long to keep a claim’s records.'), share('r', 'are adults with Medicare.'));
  if (role === 'pharmacist') { const d = c ? (c.d ? c.d / c.p : null) : s.dp; out.push(d === null ? null : { big: exact(d), say: c ? `spent on drugs for each patient in ${r.year}.` : 'spent on drugs for each patient, at the middle center.' }, uninsured('They pay for a prescription themselves.'), patients()); }
  if (role === 'dental') out.push(score('sd', 'dental care', 26), share('m', 'have Medicaid.'), uninsured('Your sliding fee decides what they pay.'));
  if (role === 'community-health-worker') out.push(share('m', 'have Medicaid.'), uninsured('Some may qualify for Medicaid or a marketplace plan.'), patients());
  if (role === 'pharmacy') {
    const gap = r.delivery === 'no' ? `No law in ${r.the} stops a drug maker from refusing your contract pharmacy.` : r.delivery === 'part' ? `${r.name}’s law on shipments is blocked in court for some drug makers.` : `${r.name}’s law protects the shipments to your contract pharmacy.`;
    if (c) out.push(c.d ? { big: money(c.d), say: `spent on drugs in ${r.year}, or ${exact(c.d / c.p)} a patient. ${gap}` } : null);
    else out.push(s.dp === null ? null : { big: exact(s.dp), say: `spent on drugs for each patient, at the middle center. ${gap}` });
    const u = c ? c.u : s.u;
    out.push(u ? { big: `About ${about(u, c ? c.p : s.p)}`, say: `${c ? 'of your patients' : 'patients at health centers here'} have no insurance to pay for a prescription.` } : null);
    out.push(r.far ? { big: `${Math.round((r.far.out / r.far.all) * 100)}%`, say: `of the ${count(r.far.all)} contract pharmacy arrangements held by health centers in ${r.the} are with a pharmacy in another state.` } : null);
  }
  if (role === 'leadership') {
    out.push(c ? { big: count(c.p), say: `patients in ${r.year}${c.p0 === null ? '.' : `, ${moved(c.p, c.p0)} ${r.first}.`}` } : { big: count(s.p), say: `patients in ${r.year} at the ${s.n === 1 ? 'one health center' : `${s.n} health centers`} with a HRSA grant that reported.` });
    const m = c ? c.m : s.m;
    out.push(m === null ? null : { big: whole(m), say: `have Medicaid. ${r.work}` });
    const g = c ? c.g : s.g;
    out.push(g ? { big: `$${count(g / 100)}`, say: c ? `of base federal grant for each patient.${s.g ? ` The middle center in ${r.the} drew $${count(s.g / 100)}.` : ''}` : 'of base federal grant for each patient, at the middle center.' } : null);
  }
  if (role === 'nurse-practitioner') {
    const part = c ? (c.nv !== null && c.mv ? c.nv / c.mv : null) : s.np;
    out.push(part === null ? null : { big: part100(part), say: `of medical visits ${c ? 'at your center' : 'at the health centers here whose visit counts HRSA publishes'} are with a nurse practitioner.${c && s.np !== null ? ` Across ${r.the} it is ${part100(s.np)}.` : ''}` });
    const each = c ? (c.nv !== null && c.nf !== null && c.nf >= 0.5 ? c.nv / c.nf : null) : s.nw;
    out.push(each === null ? null : { big: count(each), say: `visits a year for each full-time nurse practitioner${c ? `.${s.nw === null ? '' : ` The middle center in ${r.the} has ${count(s.nw)}.`}` : ', at the middle center among those that publish these counts.'}` });
    if (c) out.push(c.s === null ? null : { big: `${c.s} of 25`, say: 'is your center’s score for primary care in HRSA’s shortage area data. A higher score means a greater need.' });
  }
  const said = out.filter((x): x is Result => x !== null);
  // Where HRSA withholds the rest, the count of patients still stands.
  if (said.length === 0) said.push({ big: count(c ? c.p : s.p), say: c ? `patients in ${r.year}${c.p0 === null ? '' : `, ${moved(c.p, c.p0)} ${r.first}`}. HRSA withholds the rest of its figures for this job.` : `patients at health centers here in ${r.year}.` });
  return said;
}

export const barsOf = (c: Center | null, s: StateFigures): Bar[] => ([['Medicaid', 'm'], ['No insurance', 'u'], ['Private insurance', 'v'], [c ? 'Adults with Medicare' : 'Medicare', 'r']] as const).map(([name, id]) => ({ name, here: c ? c[id] : s[id], state: c ? (id === 'r' ? s.ra : s[id]) : null }));

/** A paragraph for a board or a lawmaker, from the same figures. */
export function briefOf(c: Center | null, s: StateFigures, r: Rules): string {
  const m = c ? c.m : s.m, u = c ? c.u : s.u;
  const who = c ? `${c.n} cared for ${count(c.p)} people in ${r.year}${c.p0 === null ? '' : `, ${moved(c.p, c.p0)} ${r.first}`}.` : `The ${s.n === 1 ? 'one health center' : `${s.n} health centers`} with a HRSA grant in ${r.the} that reported cared for ${count(s.p)} people in ${r.year}.`;
  const cover = m !== null && u !== null ? ` ${whole(m)} have Medicaid and ${whole(u)} have no insurance.` : m !== null ? ` ${whole(m)} have Medicaid.` : u !== null ? ` ${whole(u)} have no insurance.` : '';
  const bills = r.bills.length === 0 ? '' : ` Lawmakers have ${r.bills.length === 1 ? 'a bill that names' : `${r.bills.length} bills that name`} 340B in play: ${r.bills.length > 6 ? `${r.bills.slice(0, 5).join(', ')} and ${r.bills.length - 5} more` : list(r.bills)}.`;
  return `${who}${cover}${bills}`;
}

/** The need in one paragraph, for an application or a donor. */
export function caseOf(c: Center | null, s: StateFigures, r: Rules): string {
  const u = c ? c.u : s.u, m = c ? c.m : s.m, score = c ? c.s : s.s;
  const who = c ? `In ${r.year}, ${c.n} cared for ${count(c.p)} people${c.p0 === null ? '' : `, ${moved(c.p, c.p0)} ${r.first}`}.` : `In ${r.year}, the ${s.n === 1 ? 'one health center' : `${s.n} health centers`} with a HRSA grant in ${r.the} that reported cared for ${count(s.p)} people.`;
  const need = u ? ` About ${about(u, c ? c.p : s.p)} of them (${whole(u)}) had no insurance${m ? `, and ${whole(m)} had Medicaid` : ''}${c && s.u ? `. Across ${r.the}, ${whole(s.u)} of health center patients had no insurance` : ''}.` : m ? ` ${whole(m)} had Medicaid.` : '';
  const short = score === null ? '' : c ? ` The federal government scores its shortage of primary care at ${score} out of 25.` : ` The middle center’s federal shortage score for primary care is ${Math.round(score)} out of 25.`;
  return `${who}${need}${short}`;
}

// ---------- What the reader types ----------

/** An amount as typed: "$1,240.50" is 1240.5. Null where it is no amount. */
export function amountOf(typed: string): number | null {
  const text = typed.trim().replace(/^\$\s*/, '').replace(/,(?=\d{3}(?:\D|$))/g, '');
  return /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(text) && Number(text) < 1e8 ? Number(text) : null;
}
export interface Late { days: number; starts: number; rate: number | null; per: 'day' | 'month' | 'year'; from?: string }
export type Owed = { kind: 'early'; left: number } | { kind: 'late'; days: number; owes: number | null } | { kind: 'before' };
/** What an insurer owes on a claim by a day: simple interest on the days past the one the law counts from. */
export function owedOn(amount: number | null, got: number, today: number, law: Late): Owed {
  if (law.from && got < Date.parse(law.from)) return { kind: 'before' };
  const age = Math.floor((today - got) / 864e5);
  if (age <= law.days) return { kind: 'early', left: law.days - age };
  const run = Math.max(0, age - law.starts);
  const perDay = law.rate === null ? null : law.per === 'day' ? law.rate / 100 : law.per === 'month' ? (law.rate * 12) / 36500 : law.rate / 36500;
  return { kind: 'late', days: age - law.days, owes: perDay === null || amount === null ? null : amount * perDay * run };
}
/** What a contract pharmacy leaves the clinic in a year. */
export const worthOf = (paid: number, cost: number, fills: number): number => (paid - cost) * fills * 12;
/** The first day a stretch of months, or of hours at so many a week, is over. */
export function aloneFrom(start: number, count: number, unit: string, perWeek: number): number {
  if (unit === 'hours') return start + Math.ceil((count / perWeek) * 7) * 864e5;
  const d = new Date(start), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + count);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
}
export const gapOn = (rate: number, paid: number, visits: number): number => Math.max(0, rate - paid) * visits;
