/**
 * "If an insurer says no": every word and every source of the patient page and of the page for clinic staff.
 * A reader picks a kind of coverage and what was refused, and gets one sheet. Both pages draw from this file,
 * so a deadline is written once. Each statement of law names its rule; advice of our own names none.
 */

export type When = 'before' | 'after' | 'ending';
export type CoverId = 'private' | 'medicare-advantage' | 'medicare' | 'medicare-drugs' | 'medicaid-plan' | 'medicaid-state' | 'other';

export interface Rule { label: string; href: string }
export interface Step { do: string; say: string; rules?: readonly Rule[] }
export interface Call { who: string; tel?: string; href?: string; say?: string }
export interface Clock { figure: string; say: string; /** The same line for clinic staff, where the patient's says "you". */ staff: string; rules?: readonly Rule[] }
export interface Sheet { clock: Clock; steps: readonly Step[]; staff: Staff }
/** The staff page's half of a sheet: what to say, who may ask, and what not to promise. */
export interface Staff { say: readonly string[]; who: readonly { ask: string; can: string; rules?: readonly Rule[] }[]; dont: readonly string[] }
export interface Cover { id: CoverId; name: string; hint: string; ask: string; to: string; calls: readonly Call[]; sheets: Record<When, Sheet> }

export const WHENS: readonly { id: When; name: string; hint: string }[] = [
  { id: 'before', name: 'Care I still need', hint: 'A visit, test, drug, surgery or equipment' },
  { id: 'after', name: 'Care I already had', hint: 'There’s a bill, or the claim was denied' },
  { id: 'ending', name: 'Care I’m getting now', hint: 'It’s being cut back or stopped' },
];

/** A federal rule, opened as printed by the Government Publishing Office. */
const cfr = (title: 29 | 42 | 45, part: number, section: string, at = ''): Rule => ({
  label: `${title} CFR ${part}.${section}${at}`,
  href: `https://www.govinfo.gov/link/cfr/${title}/${part}?sectionnum=${section}&year=mostrecent&link-type=pdf`,
});
const job = (at: string): Rule => cfr(29, 2560, '503-1', at);
const outside = (at: string): Rule => cfr(45, 147, '136', at);
const page = (label: string, href: string): Rule => ({ label, href });
const ma = (section: string, at = ''): Rule => cfr(42, 422, section, at);
const drug = (section: string, at = ''): Rule => cfr(42, 423, section, at);
const om = (section: string, at = ''): Rule => cfr(42, 405, section, at);
const mco = (section: string, at = ''): Rule => cfr(42, 438, section, at);
const state = (section: string, at = ''): Rule => cfr(42, 431, section, at);

/** Medicare's own instructions on notices and fast appeals, by section. */
const manual = (section: string): Rule => ({ label: `Medicare Claims Processing Manual, ch. 30, § ${section}`, href: 'https://www.cms.gov/regulations-and-guidance/guidance/manuals/downloads/clm104c30.pdf' });
/** The United States Code, as printed by the Government Publishing Office. */
const usc = (section: string, at = ''): Rule => ({ label: `42 U.S.C. ${section}${at}`, href: `https://www.govinfo.gov/link/uscode/42/${section}?link-type=html` });

const MEDICARE: Call = { who: 'Medicare', tel: '1-800-633-4227' };
const SHIP: Call = { who: 'Free Medicare counseling (SHIP)', href: 'https://www.shiphelp.org/', say: 'A counselor in your state' };
const MEDICAID: Call = { who: 'Your state Medicaid agency', href: 'https://www.medicaid.gov/about-us/where-can-people-get-help-medicaid-chip', say: 'Find the number' };

const checkClaim: Step = { do: 'Ask the clinic to check the claim', say: 'A wrong code or a missing paper may be the whole problem. The clinic can fix that and send it again. Your deadline keeps running, so don’t let it pass while you wait.' };
const read = (rules: readonly Rule[]): Step => ({ do: 'Read the letter', say: 'It must give the reason. Look for the date, the deadline and where to send your appeal.', rules });
const why = 'Say why you need the care. Add a letter from your doctor if you can. Keep a copy.';
const whyPaid = 'Say why the care was needed. Add your doctor’s notes if you can. Keep a copy.';

const DONT_FAST = 'Don’t offer a fast appeal. It’s only for care the patient hasn’t had yet.';
const DONT_WIN = 'Don’t say the plan will pay. Say what happens next and when.';

/* ---------- Private ---------- */
const privateFile: Step = { do: 'Ask for your file', say: 'Ask for everything the plan used to decide, including its criteria. Copies are free.', rules: [job('(h)(2)(iii)'), outside('(b)')] };
const privateOutside: Step = { do: 'Still no? Ask for an outside review', say: 'If the reason was medical, or it’s a surprise out-of-network bill, someone independent can look again. You usually have 4 months from the final no. In Kentucky, New Jersey and South Carolina, ask within 60 days, or within 15 for an urgent review in South Carolina. Some plans there allow no more time. Some older plans only offer this for surprise bills. Some job plans make you appeal twice first.', rules: [outside('(d)(1)(i), (d)(2)(i), (a)(1)(ii)'), job('(c)(2)')] };
const privateRead = read([job('(g)(1)')]);
const privateClock: Clock = { figure: '180 days', say: 'to appeal, from the day you get the letter.', staff: 'to appeal, from the day the patient gets the letter.', rules: [job('(h)(3)(i)'), outside('(b)')] };
const privateStaffAny = { ask: 'Appeal that can wait', can: 'The patient, or someone they authorize. The plan may have its own form for that.', rules: [job('(b)(4)')] };
const privateStaffFast = { ask: 'Fast appeal', can: 'The patient, or a health care professional who knows their condition. By phone is fine.', rules: [job('(b)(4), (h)(3)(vi)')] };
const privateUrgent = { ask: 'Calling it urgent', can: 'A physician who knows the patient’s condition. The plan must then treat it as urgent.', rules: [job('(m)(1)(iii)')] };

/* ---------- Medicare Advantage ---------- */
const maClock: Clock = { figure: '60 days', say: 'to appeal, from the day you get the letter. The plan must have it by then, so don’t mail it on the last day.', staff: 'to appeal, from the day the patient gets the letter. The plan must have it by then.', rules: [ma('582', '(b)')] };
const maRead = read([ma('568', '(e)(2)')]);
const maOutside: Step = { do: 'Still no? Your case goes further by itself', say: 'The plan must send it to an independent reviewer. You don’t have to ask.', rules: [ma('590', '(a)(2)')] };
const maFile: Step = { do: 'Ask for your file', say: 'Ask what the plan used to decide, including its criteria. It can charge a reasonable amount for copies and mailing, and must tell you the cost when you ask.', rules: [page('CMS, Medicare plan appeals guidance, 50.5.2', 'https://www.cms.gov/medicare/appeals-and-grievances/mmcag/downloads/parts-c-and-d-enrollee-grievances-organization-coverage-determinations-and-appeals-guidance.pdf')] };

/* ---------- Medicare care that is ending ---------- */
const stopClock = (rules: readonly Rule[]): Clock => ({ figure: 'Call today', say: 'Your deadline may be today or noon tomorrow. Find your kind of care below.', staff: 'The deadline may be today or noon tomorrow. It depends on the kind of care: see “Avoid” below.', rules });
const risk = (rules: readonly Rule[]): Step => ({ do: 'Know the risk', say: 'In the hospital, if you asked in time and lose, you may owe from noon the day after the reviewer tells you. Elsewhere, you may owe from the end date on the notice, even if you asked in time.', rules });
const dontWait = (kinds: string): string => `Don’t let it wait for a call back. In the hospital, the cut-off is the day they’re due to go home. For ${kinds}, it’s noon the day after the notice.`;
const DONT_FREE = 'Don’t say the days in between are free. If the patient loses, they may owe for some of them.';
const hospital = (not: string, rules: readonly Rule[]): Step => ({ do: 'In the hospital', say: `Call the reviewer named on the hospital’s notice, not ${not}, no later than the day you’re due to go home. Do it before you leave. No notice? Call Medicare.`, rules });

/* ---------- Original Medicare ---------- */
const omNext: Step = { do: 'Still no? Ask for a second review', say: 'It’s called a “reconsideration,” and someone new looks at your case. Ask in writing. They must have it within 180 days after you get the answer.', rules: [om('962', '(a)'), om('964', '(b)')] };
const omFile: Step = { do: 'Send your appeal in writing', say: `Ask for a “redetermination.” The notice says where to send it. ${whyPaid} Past the deadline? Send it anyway and say why it’s late.`, rules: [om('944', '(a), (b)'), om('942', '(b)')] };

/* ---------- Medicare drugs ---------- */
const drugClock: Clock = { figure: '60 days', say: 'to appeal, from the day you get the plan’s written decision. The plan must have it by then.', staff: 'to appeal, from the day the patient gets the plan’s written decision. The plan must have it by then.', rules: [drug('582', '(b)')] };
const drugWritten: Step = { do: 'Get the plan’s decision', say: 'A no at the pharmacy counter isn’t the plan’s decision yet. Call and ask for a “coverage determination.” It takes up to 72 hours, or 24 if waiting could seriously harm you. Your prescriber can ask for you. For some drugs the clock starts only when the plan gets your prescriber’s statement, so ask for it today.', rules: [drug('562', '(a)(3)'), drug('568', '(b)'), drug('570', '(a), (b)'), drug('572', '(a)')] };
const drugPaid: Step = { do: 'Get the plan’s decision', say: 'A no at the pharmacy counter isn’t the plan’s decision yet. Write to your drug plan, send your receipt and ask for a “coverage determination.” It has 14 days to answer. That answer is what you appeal.', rules: [drug('562', '(a)(3)'), drug('568', '(a)(2), (c)')] };
const drugSupply: Step = { do: 'Running out?', say: 'New to the plan in the last 90 days, or did its drug list change? Ask for a “transition fill.” It’s usually a month’s supply.', rules: [{ label: '42 CFR 423.120(b)(3)', href: 'https://www.govinfo.gov/content/pkg/CFR-2025-title42-vol3/pdf/CFR-2025-title42-vol3-sec423-120.pdf' }] };
const drugOutside: Step = { do: 'Still no? Ask for an outside review', say: 'You or your prescriber must ask in writing. The reviewer must have it within 60 days after you get the plan’s second no.', rules: [drug('600', '(a)')] };
const drugOutsideFast: Step = { ...drugOutside, say: `${drugOutside.say} If it’s urgent, ask for a fast one.`, rules: [drug('600', '(a), (d)')] };
const drugFast: Step = { do: 'Still no, and can’t safely wait? Ask for a fast appeal', say: 'Call the plan. It has 72 hours to decide. If your prescriber says waiting could seriously harm you, it must go fast.', rules: [drug('584', '(b), (c)(2)'), drug('590', '(d)(1)')] };
const drugSend: Step = { do: 'Send your appeal in writing', say: `Ask for a “redetermination.” Your prescriber can do it for you. ${why} Past the deadline? Send it anyway and say why it’s late.`, rules: [drug('580'), drug('582', '(a), (c)')] };
const drugStaff = [
  { ask: 'The plan’s first decision', can: 'The patient or their prescriber, by phone or in writing. If the prescriber says waiting could seriously harm the patient, the plan has 24 hours. For some drugs that starts only when the prescriber’s statement arrives, so send it now.', rules: [drug('570', '(a), (b), (c)(3)(ii)'), drug('572', '(a)')] },
  { ask: 'Appeal', can: 'The patient, or their prescriber once the patient has been told. In writing, unless the plan takes it by phone.', rules: [drug('580'), drug('582', '(a)')] },
  { ask: 'Fast appeal', can: 'The patient or their prescriber, by phone or in writing. If the prescriber says waiting could seriously harm the patient, the plan must go fast.', rules: [drug('584', '(b), (c)(2)(ii)')] },
];
const drugBefore: Sheet = {
  clock: drugClock,
  steps: [drugWritten, drugFast, drugSend, drugOutsideFast],
  staff: {
    say: ['“The pharmacy’s no isn’t the plan’s decision. Let’s ask the plan for one now.”', '“Your prescriber can ask for you. If it’s urgent, we’ll send their statement today.”'],
    who: drugStaff,
    dont: [DONT_WIN, 'Don’t say the next review is automatic. The patient or prescriber has to ask.'],
  },
};

/* ---------- Medicaid through a plan ---------- */
const mcoClock: Clock = { figure: '60 days', say: 'to appeal, from the date printed on the letter.', staff: 'to appeal, from the date printed on the letter.', rules: [mco('402', '(c)(2)(ii)')] };
const mcoRead = read([mco('404', '(b)(2)')]);
const mcoFile: Step = { do: 'Ask for your file', say: 'Ask for everything the plan used to decide, including its criteria. Copies are free.', rules: [mco('404', '(b)(2)')] };
const mcoHearing: Step = { do: 'Still no? Ask the state for a hearing', say: 'You get at least 90 days from the plan’s second no. The letter gives your state’s number. If the plan misses its own deadline, you can go straight to the state.', rules: [mco('408', '(f)')] };
const emergencyDrug: Step = { do: 'Is it a drug you can’t wait for?', say: 'If it needs approval first, ask the pharmacist for a 72-hour emergency supply. Most drugs qualify. The approval request itself must be answered within 24 hours.', rules: [usc('1396r-8', '(d)(5)')] };
const bill: Step = { do: 'Got a bill? Don’t pay it yet', say: 'Tell the billing office you have Medicaid. For covered care you usually owe a copay at most.', rules: [cfr(42, 447, '15')] };
const mcoSend = (reason: string): Step => ({ do: 'Send your appeal', say: `You can call or write. The clinic can do it for you if your state allows it and you agree in writing. ${reason}`, rules: [mco('402', '(c)(1)(ii), (c)(3)(ii)')] });
const mcoStaffAppeal = { ask: 'Appeal', can: 'The patient. Your clinic can too, if state law allows it and the patient agrees in writing.', rules: [mco('402', '(c)(1)(ii)')] };
const mcoStaffFast = { ask: 'Fast appeal', can: 'The same people. If the provider says waiting could seriously harm the patient, the plan has to go fast.', rules: [mco('410', '(a)')] };

/* ---------- Medicaid run by the state ---------- */
const stClock: Clock = { figure: '90 days or less', say: 'to ask for a hearing, from the day the letter was mailed. Each state sets its own deadline. If it isn’t on your letter, call the agency today.', staff: 'to ask for a hearing, from the day the letter was mailed. Each state sets its own deadline. If it isn’t on the letter, call the agency.', rules: [state('221', '(d)')] };
const stRead = read([state('210', '(b)')]);
const stFile: Step = { do: 'See your case file first', say: 'You have a right to look at it before the hearing. A copy of your health records can cost no more than a fair, cost-based fee.', rules: [state('242', '(a)'), cfr(45, 164, '524', '(c)(4)')] };
const stSpeak: Step = { do: 'Bring someone', say: 'A relative, a friend or a lawyer can speak for you.', rules: [state('206', '(b)(3)')] };
const stStaff = { ask: 'Hearing', can: 'The patient, or a representative they authorize. A relative, friend or lawyer can speak for them.', rules: [state('221', '(a)'), state('206', '(b)(3)')] };

/* ---------- Anything else ---------- */
const otherSheet: Sheet = {
  clock: { figure: 'On the letter', say: 'Your deadline is there. Go by that date while you find out what coverage you have.', staff: 'The deadline is there. Go by that date while you find out what coverage they have.' },
  steps: [
    { do: 'Not sure what you have?', say: 'Call the number on your insurance card and ask, “What kind of plan do I have?” Then come back and pick it.' },
    { do: 'Ask three things', say: 'What’s my deadline? Where do I send my appeal? Can I get a fast decision?' },
    { do: 'Follow the letter', say: 'It says where to send your appeal and by what date. Send it on time, even if you’re still finding out what plan you have.' },
  ],
  staff: {
    say: ['“Let’s call the number on your card together and ask what kind of plan this is.”'],
    who: [{ ask: 'Any appeal', can: 'Ask the plan who may file and which form it wants. Once you know the coverage, pick it above for the exact rule.' }],
    dont: ['Don’t guess a deadline. Use the one on the letter.'],
  },
};

const otherEnding: Sheet = {
  clock: { figure: 'Call today', say: 'Some deadlines to keep care going are as short as noon tomorrow. Yours should be on the letter.', staff: 'Some deadlines to keep care going are as short as noon tomorrow. The patient’s should be on the letter.', rules: [om('1202', '(b)(1)'), ma('626', '(a)(1)')] },
  steps: [
    otherSheet.steps[0]!,
    { do: 'Ask four things', say: 'What’s my deadline? Where do I send my appeal? Can I get a fast decision? Can my care continue while I appeal?' },
    otherSheet.steps[2]!,
  ],
  staff: { ...otherSheet.staff, say: [...otherSheet.staff.say, '“Let’s ask them if your care can continue while you appeal.”'] },
};

export const COVERS: readonly Cover[] = [
  {
    id: 'private', name: 'Private insurance', hint: 'From a job, the marketplace or an insurer', ask: 'an appeal', to: 'Plan name',
    calls: [
      { who: 'Plan from a private job', tel: '1-866-444-3272', say: 'U.S. Labor Department' },
      { who: 'Plan you bought, or an insured job plan', href: 'https://content.naic.org/state-insurance-departments', say: 'Your state insurance department' },
      { who: 'Government job', say: 'Ask HR who oversees the plan' },
    ],
    sheets: {
      before: {
        clock: privateClock,
        steps: [
          privateRead,
          { do: 'Can’t safely wait? Ask for a fast appeal', say: 'Call the plan. It has 72 hours to decide. A doctor or nurse who knows your condition can ask for you.', rules: [job('(h)(3)(vi), (i)(2)(i), (b)(4)')] },
          privateFile,
          { do: 'Send your appeal', say: why },
          { ...privateOutside, say: `${privateOutside.say} If it’s urgent, ask for both at once.`, rules: [outside('(d)(1)(i), (d)(2)(i), (d)(3)(i), (a)(1)(ii)'), job('(c)(2)')] },
        ],
        staff: {
          say: ['“You can appeal this. Let’s find the date on the letter.”', '“If waiting isn’t safe, one of our clinicians may be able to ask for a fast answer today.”'],
          who: [privateStaffFast, privateUrgent, privateStaffAny],
          dont: [DONT_WIN, 'Don’t promise an outside review. It’s for medical reasons and surprise bills, and some older plans are exempt from the first.'],
        },
      },
      after: {
        clock: privateClock,
        steps: [privateRead, checkClaim, privateFile, { do: 'Send your appeal', say: whyPaid }, privateOutside],
        staff: {
          say: ['“Before you appeal, let us check that we sent the claim correctly.”', '“You have 180 days from the day you got the letter. Let’s count how many are left.”'],
          who: [privateStaffAny],
          dont: [DONT_FAST, 'Don’t say the bill is on hold unless billing has agreed to hold it.'],
        },
      },
      ending: {
        clock: { figure: 'Today', say: 'is the day to call. If the plan approved this treatment, it must warn you early enough to appeal before it cuts it short.', staff: 'is the day to call. If the plan approved this treatment, it must warn the patient early enough to appeal before it cuts it short.', rules: [job('(f)(2)(ii)(A)')] },
        steps: [
          { do: 'Ask for a fast appeal', say: 'Call the plan. It has 72 hours to decide if waiting could seriously harm you. A doctor or nurse who knows your condition can ask for you.', rules: [job('(h)(3)(vi), (i)(2)(i), (b)(4)')] },
          { do: 'Ask the plan to keep covering it', say: 'If the plan already approved this treatment, it must keep covering what it approved while you appeal. Some older plans are exempt. Get the last covered day in writing.', rules: [outside('(b)(2)(iii), (b)(3)(iii), (a)(1)(ii)'), usc('300gg-19', '(a)(1)(C)')] },
          { do: 'Already stopped, or not urgent?', say: 'You can still appeal within 180 days of getting the letter.', rules: [job('(h)(3)(i)')] },
          { do: 'Need more than was approved?', say: 'If it’s urgent, ask at least 24 hours before the approved treatment runs out. The plan then has 24 hours to answer.', rules: [job('(f)(2)(ii)(B)')] },
          privateFile,
          { ...privateOutside, say: `${privateOutside.say} If it’s urgent, ask for both at once.`, rules: [outside('(d)(1)(i), (d)(2)(i), (d)(3)(i), (a)(1)(ii)'), job('(c)(2)')] },
        ],
        staff: {
          say: ['“Let’s call the plan now, while you’re here.”', '“We’ll ask them to put the last covered day in writing.”'],
          who: [privateStaffFast, privateUrgent, privateStaffAny],
          dont: ['Don’t promise coverage past what the plan already approved.', DONT_WIN],
        },
      },
    },
  },
  {
    id: 'medicare-advantage', name: 'Medicare Advantage', hint: 'Medicare through a private plan', ask: 'a reconsideration (an appeal)', to: 'Plan name',
    calls: [MEDICARE, SHIP],
    sheets: {
      before: {
        clock: maClock,
        steps: [
          maRead,
          { do: 'Can’t safely wait? Ask for a fast appeal', say: 'Call the plan. It has 72 hours to decide, and can add 14 days. If a doctor says waiting could seriously harm you, it must go fast.', rules: [ma('584', '(b), (c)(2)(ii)'), ma('590', '(e), (f)')] },
          maFile,
          { do: 'Send your appeal in writing', say: `Ask for a “reconsideration.” The doctor treating you can do it for you. ${why} Past the deadline? Send it anyway and say why it’s late.`, rules: [ma('578'), ma('582', '(a), (c)')] },
          maOutside,
        ],
        staff: {
          say: ['“You can appeal this, and your doctor here can ask for you.”', '“If they say no again, an outside reviewer looks at it automatically.”'],
          who: [
            { ask: 'Fast appeal', can: 'The patient or any physician, by phone or in writing. If the physician says waiting could seriously harm the patient, the plan must go fast.', rules: [ma('584', '(a), (b), (c)(2)(ii)')] },
            { ask: 'Appeal that can wait', can: 'The patient, or the physician treating them once the patient has been told. In writing, unless the plan takes it by phone.', rules: [ma('578'), ma('582', '(a)')] },
          ],
          dont: [DONT_WIN, 'Don’t count from the postmark. The plan must have the appeal by day 60.'],
        },
      },
      after: {
        clock: maClock,
        steps: [maRead, { do: 'Got a bill from a provider in your plan?', say: 'Don’t pay it yet. If nobody told you beforehand that the plan had to approve the care, you may owe only your usual share.', rules: [ma('105', '(a)')] }, checkClaim, maFile, { do: 'Send your appeal in writing', say: `Ask for a “reconsideration.” ${whyPaid} Past the deadline? Send it anyway and say why it’s late.`, rules: [ma('582', '(a), (c)')] }, { ...maOutside, rules: [ma('590', '(b)(2)')] }],
        staff: {
          say: ['“Before you appeal, let us check that we sent the claim correctly.”', '“The plan has to have your appeal within 60 days of when you got the letter.”'],
          who: [{ ask: 'Appeal', can: 'The patient, in writing. Ask the plan what it needs before anyone files for them.', rules: [ma('578'), ma('574'), ma('582', '(a)')] }],
          dont: [DONT_FAST, 'Don’t count from the postmark. The plan must have the appeal by day 60.'],
        },
      },
      ending: {
        clock: stopClock([ma('622', '(b)(1)'), ma('626', '(a)(1)')]),
        steps: [
          hospital('the hospital or your plan', [ma('622', '(b)(1)')]),
          { do: 'Home health, nursing facility or a comprehensive outpatient rehab facility (CORF)', say: 'Call the reviewer named on the notice, not your plan. Ask for a “fast-track appeal” by noon the day after you got it, or later if the notice says so.', rules: [ma('624', '(a)'), ma('626', '(a)(1)')] },
          { do: 'Hospice ending?', say: 'Go back and pick “Original Medicare.”', rules: [ma('320', '(c)')] },
          { do: 'Any other care, or care cut back but not stopped', say: 'You have more time. Go back and pick “Care I still need,” and ask for a fast appeal.', rules: [ma('624', '(a)'), ma('582', '(b)')] },
          risk([ma('622', '(f)'), ma('626', '(b)')]),
          { do: 'Missed the deadline? Ask anyway', say: 'You may owe for the care you get while you wait. In the hospital, ask your plan for a fast appeal instead.', rules: [ma('626', '(a)(2)'), ma('622', '(b)(5)')] },
          { do: 'Still no? Ask the reviewer to look again', say: 'You have 60 days. If you’re in the hospital, ask before you leave.', rules: [ma('626', '(g)(1)'), ma('622', '(g)(1)')] },
        ],
        staff: {
          say: ['“This deadline is very short. Let’s make the call together now.”', '“Let’s see who the notice says to call. It’s often an outside reviewer, not your plan.”'],
          who: [{ ask: 'Hospital review or fast-track appeal', can: 'The patient or their representative, by phone or in writing. Sit with them while they call.', rules: [ma('622', '(b)(1)'), ma('626', '(a)(1)'), ma('561')] }],
          dont: [dontWait('home health, a nursing facility or a CORF'), DONT_FREE],
        },
      },
    },
  },
  {
    id: 'medicare', name: 'Original Medicare', hint: 'Medicare run by the government, not a private plan', ask: 'a redetermination (an appeal)', to: 'Medicare contractor named on the notice',
    calls: [MEDICARE, SHIP],
    sheets: {
      before: {
        clock: { figure: 'No appeal yet', say: 'You can’t appeal when Medicare refuses equipment, or some hospital outpatient care, in advance. The supplier or hospital can fix the request and try again.', staff: 'Medicare doesn’t take an appeal when it refuses equipment, or some hospital outpatient care, in advance.', rules: [om('926', '(t)'), cfr(42, 414, '234', '(e)(4)'), cfr(42, 419, '82', '(e)(1)')] },
        steps: [
          { do: 'Ask what was missing', say: 'The supplier or hospital can fix the request and send it again.', rules: [cfr(42, 414, '234', '(e)(4)'), cfr(42, 419, '82', '(e)(1)')] },
          { do: 'Can’t safely wait? Ask for a fast review', say: 'The supplier or hospital has to request it, and show the danger to your health.', rules: [cfr(42, 414, '234', '(e)(5)'), cfr(42, 419, '82', '(c)(2)')] },
          { do: 'Asked to sign a notice that Medicare may not pay?', say: 'If you still want the item, pick the choice that sends Medicare a claim. Without a claim, you can’t appeal. If Medicare says no, you usually pay. If you have Medicaid too, you can’t be billed until both have decided, and Medicaid may pay.', rules: [om('904', '(a)(2)'), cfr(42, 411, '404'), manual('50.17')] },
          { do: 'Claim denied? Then you can appeal', say: 'Your written request must arrive within 120 days after you get the notice.', rules: [om('942', '(a)')] },
        ],
        staff: {
          say: ['“Medicare doesn’t take appeals at this stage, but the supplier or hospital can fix the request and send it again. We can help with the records.”', '“Before you sign anything, let’s go over what you could owe. Do you have Medicaid too?”'],
          who: [
            { ask: 'Sending the request again', can: 'The supplier for equipment, or the hospital for its outpatient care, before the patient gets it.', rules: [cfr(42, 414, '234', '(e)(4)'), cfr(42, 419, '82', '(e)(1)')] },
            { ask: 'Appeal', can: 'Nobody yet. It starts after a claim is denied.', rules: [om('926', '(t)')] },
          ],
          dont: ['Don’t tell the patient to appeal the advance refusal. Medicare won’t take it.'],
        },
      },
      after: {
        clock: { figure: '120 days', say: 'to appeal, from the day you get the notice. Medicare’s contractor must have it by then.', staff: 'to appeal, from the day the patient gets the notice. Medicare’s contractor must have it by then.', rules: [om('942', '(a)')] },
        steps: [{ do: 'Read the notice', say: 'Look for the reason, the deadline and where to send your appeal.' }, { do: 'Have Medicaid too? Don’t pay the bill yet', say: 'Tell the billing office you have both. If you’re a Qualified Medicare Beneficiary (QMB), you can’t be billed for Medicare deductibles, coinsurance or copays.', rules: [usc('1396a', '(n)(3)(B)')] }, checkClaim, omFile, omNext],
        staff: {
          say: ['“Let us check the claim first. We may be able to fix it or appeal it ourselves.”', '“If you’d like us to speak for you, there’s a form we both sign.”'],
          who: [
            { ask: 'Appeal in the clinic’s own name', can: 'A provider that filed the claim, or a supplier that accepted assignment.', rules: [om('906', '(a)')] },
            { ask: 'Appeal for the patient', can: 'Someone the patient appoints on a signed form. A clinic can’t charge for this.', rules: [om('910', '(c), (f)(3), (g)(2)')] },
          ],
          dont: [DONT_FAST, 'Don’t charge the patient for representing them.', 'Don’t sign before checking with billing. For some denials, the clinic must also give up billing the patient.'],
        },
      },
      ending: {
        clock: stopClock([om('1206', '(b)(1)'), om('1202', '(b)(1)')]),
        steps: [
          hospital('the hospital', [om('1206', '(b)(1)')]),
          { do: 'Home health, nursing facility, hospice or a comprehensive outpatient rehab facility (CORF)', say: 'Call the reviewer named on the notice and ask for a fast appeal by noon the day after you got it, or later if the notice says so. For home health or a CORF, a doctor must also certify that stopping could put your health at significant risk. Call first; don’t wait for the doctor.', rules: [om('1200', '(a)'), om('1202', '(a), (b)(1)'), manual('260.4.1')] },
          { do: 'Any other care, or care cut back but not stopped', say: 'This fast appeal doesn’t cover it. Ask Medicare what you can do.', rules: [om('1200', '(a)')] },
          { do: 'Switched from inpatient to observation?', say: 'You may be able to appeal that too. Call the reviewer before leaving. Already left? You can still ask.', rules: [om('1210', '(a)(3)'), om('1211', '(b)')] },
          { ...risk([om('1206', '(f)(2)'), om('1202', '(c), (g)')]), say: `${risk([]).say} If you asked in time, you can’t be billed for it until the review is done.` },
          { do: 'Missed the deadline? Ask anyway', say: 'You may owe for the care you get while you wait. If you’ve left the hospital, ask within 30 days. For other care, ask within 60 days of the end date on the notice.', rules: [om('1202', '(b)(4)'), om('1206', '(b)(5), (b)(6)'), manual('260.4.3')] },
          { do: 'Still no? Ask again by noon the next day', say: 'The clock starts when they tell you, even by phone. Ask them how. If you miss it, you can still use the slower appeal.', rules: [om('1204', '(b)(1), (b)(4)')] },
        ],
        staff: {
          say: ['“This deadline is very short. Let’s make the call together now.”', '“For home health, we’ll ask your doctor for a statement today. We won’t wait for it to call.”'],
          who: [
            { ask: 'Fast appeal', can: 'The patient or their representative, by phone or in writing.', rules: [om('1206', '(b)(1)'), om('1202', '(b)')] },
            { ask: 'Doctor’s statement, for home health or a CORF', can: 'A physician certifies that stopping may put the patient’s health at significant risk.', rules: [om('1202', '(a)(1)')] },
          ],
          dont: [dontWait('home health, a nursing facility, a CORF or hospice'), DONT_FREE],
        },
      },
    },
  },
  {
    id: 'medicare-drugs', name: 'Medicare drug coverage', hint: 'A drug refused by your drug plan or Medicare Advantage plan', ask: 'a redetermination (an appeal)', to: 'Drug plan name',
    calls: [MEDICARE, SHIP],
    sheets: {
      before: drugBefore,
      after: {
        clock: drugClock,
        steps: [drugPaid, { do: 'Send your appeal in writing', say: 'Ask for a “redetermination.” Say why you needed the drug and add your receipt. Keep a copy. Past the deadline? Send it anyway and say why it’s late.', rules: [drug('580'), drug('582', '(a), (c)')] }, drugOutside],
        staff: {
          say: ['“Did you pay for it yourself? Keep the receipt. The plan needs to give you a decision in writing.”'],
          who: [drugStaff[1]!],
          dont: [DONT_FAST, 'Don’t say the next review is automatic. The patient or prescriber has to ask.'],
        },
      },
      ending: { ...drugBefore, steps: [drugSupply, ...drugBefore.steps] },
    },
  },
  {
    id: 'medicaid-plan', name: 'Medicaid through a health plan', hint: 'Your card has a plan’s name on it', ask: 'an appeal', to: 'Plan name',
    calls: [MEDICAID],
    sheets: {
      before: {
        clock: mcoClock,
        steps: [
          mcoRead,
          { do: 'Can’t safely wait? Ask for a fast appeal', say: 'Call the plan. It has 72 hours to decide, and can add 14 days.', rules: [mco('410', '(a)'), mco('408', '(b)(3), (c)(1)')] },
          { ...emergencyDrug, rules: [usc('1396r-8', '(d)(5)'), mco('3', '(s)(6)')] },
          mcoFile, mcoSend(why), { ...mcoHearing, say: `${mcoHearing.say} If it’s urgent, ask for a fast hearing.`, rules: [mco('408', '(f)'), state('224', '(a)')] },
        ],
        staff: {
          say: ['“You can appeal this, by phone if that’s easier.”', '“If you’d like us to do it, we’ll check our state’s rule and have you sign.”'],
          who: [mcoStaffAppeal, mcoStaffFast],
          dont: [DONT_WIN, 'Don’t file for the patient without their written consent.'],
        },
      },
      after: {
        clock: mcoClock,
        steps: [mcoRead, { ...bill, rules: [cfr(42, 447, '15'), mco('106', '(b)(2)')] }, { ...checkClaim, say: `${checkClaim.say} A no based only on a badly filled-in claim isn’t something you appeal.`, rules: [mco('400', '(b)')] }, mcoFile, mcoSend(whyPaid), mcoHearing],
        staff: {
          say: ['“Let us check the claim first. If the mistake is ours, we’ll fix it.”'],
          who: [mcoStaffAppeal],
          dont: [DONT_FAST, 'Don’t send the patient to appeal a claim that was only filled in wrong. The clinic fixes that.'],
        },
      },
      ending: {
        clock: { figure: '10 days', say: 'to ask the plan to keep your care going, from the day it sent the letter. If the cut starts later than that, you have until it starts.', staff: 'for the patient to ask the plan to keep the care going, from the day it sent the letter. If the cut starts later than that, they have until it starts.', rules: [mco('420', '(a)')] },
        steps: [
          { do: 'Ask for two things: an appeal, and to keep your care', say: 'You have to ask to keep your care yourself. The clinic isn’t allowed to ask for you. This works only for care the plan already approved, until that approval runs out.', rules: [mco('420', '(b)'), mco('402', '(c)(1)(ii)')] },
          { do: 'Know the risk', say: 'If you lose, the plan may ask you to pay for the care you got while you waited.', rules: [mco('420', '(d)')] },
          { do: 'Can’t safely wait? Ask for a fast appeal', say: 'It has 72 hours to decide, and can add 14 days.', rules: [mco('410', '(a)'), mco('408', '(b)(3), (c)(1)')] },
          { do: 'Missed the 10 days? You can still appeal', say: 'You have 60 days from the date on the letter. Your care may stop meanwhile.', rules: [mco('402', '(c)(2)(ii)')] },
          { do: 'Still no? Ask again within 10 days of the day the plan sent its answer', say: 'Ask the state for a hearing, and ask again to keep your care. Without both, it can stop. If you miss the 10 days, you still have at least 90 to ask for the hearing.', rules: [mco('420', '(c)(2)'), mco('408', '(f)(2)')] },
        ],
        staff: {
          say: ['“There are two things to ask for, and one of them only you can ask for. Let’s call together.”', '“If the appeal fails, you may owe for the care in between. Do you still want to ask?”'],
          who: [
            { ask: 'Keeping the care going', can: 'Only the patient, or someone acting for them who isn’t their provider. The clinic can’t ask.', rules: [mco('402', '(c)(1)(ii)')] },
            mcoStaffAppeal, mcoStaffFast,
          ],
          dont: ['Don’t say you’ve taken care of it. Your appeal doesn’t keep the care going.', 'Don’t leave out that they may owe the cost if they lose.', 'Don’t promise care past the end date of the plan’s approval.'],
        },
      },
    },
  },
  {
    id: 'medicaid-state', name: 'Medicaid run by the state', hint: 'No health plan’s name on your card', ask: 'a state fair hearing', to: 'State Medicaid agency',
    calls: [MEDICAID],
    sheets: {
      before: {
        clock: stClock,
        steps: [stRead, { do: 'Ask for a hearing', say: 'It’s called a “fair hearing.” The letter says how to ask.', rules: [state('206', '(b)')] }, { do: 'Can’t safely wait? Ask for a fast hearing', say: 'It’s called an “expedited fair hearing.” Say how waiting could harm you.', rules: [state('224', '(a)')] }, emergencyDrug, stFile, stSpeak],
        staff: {
          say: ['“You can ask the state for a hearing. Let’s find the deadline on this letter, or call and ask.”', '“You can bring someone to speak for you.”'],
          who: [stStaff],
          dont: ['Don’t quote 90 days. That’s the most a state may allow, and yours may allow less.'],
        },
      },
      after: {
        clock: stClock,
        steps: [stRead, bill, checkClaim, { do: 'Ask for a hearing', say: 'It’s called a “fair hearing.” The letter says how to ask.', rules: [state('206', '(b)')] }, stFile, stSpeak],
        staff: {
          say: ['“Let us check the claim first. If the mistake is ours, we’ll fix it.”'],
          who: [stStaff],
          dont: ['Don’t quote 90 days. That’s the most a state may allow, and yours may allow less.'],
        },
      },
      ending: {
        clock: { figure: 'Before it stops', say: 'Ask for a hearing before the date the cut starts. In most cases the state must then keep your care going until it decides.', staff: 'The patient asks for a hearing before the date the cut starts. In most cases the state must then keep the care going until it decides.', rules: [state('230', '(a)')] },
        steps: [
          { do: 'Ask for a hearing now', say: 'Say you want your care to continue until the decision.', rules: [state('230', '(a)')] },
          { do: 'Already stopped? Ask now anyway', say: 'Ask within 10 days of the cut and the state may restart your care. If it didn’t warn you ahead of time, it usually must, if you ask within 10 days of getting the letter. After that you can still ask for a hearing, until your state’s deadline.', rules: [state('231', '(a), (c)'), state('221', '(d)')] },
          { do: 'Know the risk', say: 'If you lose, the state may ask you to pay for the care you got while you waited.', rules: [state('230', '(b)')] },
          { do: 'Can’t safely wait? Ask for a fast hearing', say: 'It’s called an “expedited fair hearing.” Say how waiting could harm you.', rules: [state('224', '(a)')] },
          stFile, stSpeak,
        ],
        staff: {
          say: ['“Look for the date the cut starts. We want your request in before then.”', '“If the hearing goes against you, you may owe for the care in between.”'],
          who: [stStaff],
          dont: ['Don’t leave out that they may owe the cost if they lose.'],
        },
      },
    },
  },
  {
    id: 'other', name: 'I’m not sure', hint: 'We’ll help you find out', ask: 'an appeal', to: 'Plan name',
    calls: [{ who: 'The number on your insurance card' }, { ...SHIP, say: 'If you have Medicare' }],
    sheets: { before: otherSheet, after: otherSheet, ending: otherEnding },
  },
];

/** The words a patient can send, one letter for each sheet. Blank lines are for them to fill in. */
export function letter(cover: Cover, when: When): string {
  const lines = [
    `To: [${cover.to}]`,
    '',
    `My name is ________. My ${cover.id === 'medicare' ? 'Medicare' : 'member'} number is ________.`,
    when === 'after'
      ? `On ________ you said no to paying for ________, which I got on ________ (date of care). I am asking for ${cover.ask}.`
      : `On ________ you said no to ________. I am asking for ${cover.ask}.`,
    when === 'after' ? 'This care was needed because ________.' : 'I need this care because ________.',
  ];
  if (cover.id === 'medicare-drugs') lines.splice(4, 0, '[If you only have the pharmacy’s no, write “a coverage determination” instead of “a redetermination (an appeal).”]');
  if (when !== 'after' && !(cover.id === 'medicare' && when === 'before')) lines.push('[Keep this line only if it’s true: Waiting could seriously harm my health. Please decide quickly.]');
  if (when === 'ending' && (cover.id === 'medicaid-plan' || cover.id === 'medicaid-state')) lines.push('Please keep my care going while you decide.');
  lines.push('Please send me the reason in writing, my file and the criteria you used.', 'Please also tell me whether software helped make this decision.', '', 'You can reach me at ________.', '', 'Signature and date: ________');
  return lines.join('\n');
}

/** A letter only makes sense where there is something to write to and something to appeal. */
export const hasLetter = (cover: Cover, when: When): boolean =>
  !(cover.id === 'other') && !(cover.id === 'medicare' && when !== 'after') && !(cover.id === 'medicare-advantage' && when === 'ending');

/** Since 1 January 2026 these payers must tell the clinic, and not only the patient, why they refused a request made in advance. */
export const TOLD_CLINIC: Readonly<Partial<Record<CoverId, readonly Rule[]>>> = {
  'medicare-advantage': [ma('122', '(a)')],
  'medicaid-plan': [mco('242', '(b)(8)')],
  'medicaid-state': [state('80', '(a)')],
  private: [cfr(45, 156, '223', '(a)')],
};

/** What a patient asks at the desk, and words that are true for every kind of coverage. */
export const HARD: readonly { q: string; a: string }[] = [
  { q: '“Why did they say no?”', a: '“The letter has to give a reason. Let’s read it together. If it isn’t clear, you can ask them for your file.”' },
  { q: '“Will I have to pay for this?”', a: '“You might. Let me find out the price and whether you qualify for a discount.” If they have Medicaid: “Don’t pay yet. For covered care you usually owe a copay at most. Let me check with billing.”' },
  { q: '“Did a computer decide this?”', a: '“Federal rules don’t make them say so, so ask in your appeal. A private plan must give you, free, any guideline it relied on. A Medicare Advantage plan can use software, but it has to decide from your own medical facts.”' },
  { q: '“Can’t you just fix it?”', a: '“If the mistake is ours, yes, and we’ll check that first. If it’s the plan’s decision, we can help you with the next step.”' },
  { q: '“What if they say no again?”', a: '“There’s usually at least one more place to ask, with its own deadline. It can still be a no. If it is, we’ll talk with your doctor about what else could work.”' },
];
