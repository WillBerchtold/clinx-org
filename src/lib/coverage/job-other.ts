/**
 * State and local government job plans, federal and postal employee plans, church plans and older "grandfathered" plans,
 * short-term plans, health care sharing ministries, and Medicare with a Medigap policy: every word and source of their
 * sheets, for the five patient sections and their staff pages. Each statement of law names its source.
 */
import { CARD, LABOR, MEDICAID, MEDICARE, SHIP, STATE_INSURANCE, appeal, cfr, job, page, usc } from '../patient-sources';
import type { Call, Clock, Fact, Rule, Sheet, Step, Who } from '../patient-types';
import type { Family } from './index';
import { kindName } from './kinds';

/* ---------- Sources ---------- */
const govinfoRule = (title: 5 | 26, part: number, section: string, at = ''): Rule =>
  page(`${title} CFR ${part}.${section}${at}`, `https://www.govinfo.gov/link/cfr/${title}/${part}?sectionnum=${section}&year=mostrecent&link-type=pdf`);
const govinfoLaw = (title: 5 | 26, section: string, at = ''): Rule =>
  page(`${title} U.S.C. ${section}${at}`, `https://www.govinfo.gov/link/uscode/${title}/${section}?link-type=html`);

/** Claim and appeal rules for plans of state and local governments, and the same rules in the tax title for church plans. */
const outside = (at: string): Rule => cfr(45, 147, '136', at);
const churchAppeal = (at: string): Rule => govinfoRule(26, 54, '9815-2719', at);
const older = (at: string): Rule => page(`45 CFR 147.140${at}`, 'https://www.ecfr.gov/current/title-45/section-147.140');
const notLaborPlan = (at: string): Rule => usc(29, '1003', at);
const care = (at: string): Rule => usc(42, '300gg-113', at);
const optOutLaw = usc(42, '300gg-21', '(a)(2)');
const optOut = page('CMS, opt-out bulletin', 'https://www.cms.gov/files/document/hipaa-opt-out-bulletin.pdf');
const oversight = [usc(42, '300gg-22', '(a), (b)(1)(B)'), page('CMS, government job plans', 'https://www.cms.gov/marketplace/private-health-insurance/self-funded-non-federal-governmental-plans')];
const federalReview = page('CMS, outside review', 'https://www.cms.gov/CCIIO/Programs-and-Initiatives/Consumer-Support-and-Information/csg-ext-appeals-facts');
const surprise = page('CMS, who the No Surprises Act protects', 'https://www.cms.gov/files/document/nsa-who-has-protections.pdf');
const summary = cfr(45, 147, '200', '(a)(1)(ii)(F)');

const claims = (section: '105' | '107', at: string): Rule => govinfoRule(5, 890, section, at);
const fehbLaw = (section: '8902' | '8907', at: string): Rule => govinfoLaw(5, section, at);
const brochures = 'https://www.opm.gov/healthcare-insurance/healthcare/plan-information/plans/pdf/2027/brochures';
const blue = (section: string): Rule => page(`Blue Cross Blue Shield federal brochure, 2027, ${section}`, `${brochures}/71-005.pdf`);
const postal = (section: string): Rule => page(`MHBP postal brochure, 2027, ${section}`, `${brochures}/71-023.pdf`);
const opmLetter = (year: number, number: string): Rule => page(`OPM Carrier Letter ${number}`, `https://www.opm.gov/healthcare-insurance/carriers/fehb/${year}/${number}.pdf`);
const opmComplaint = page('OPM, how to complain about a plan', 'https://www.opm.gov/frequently-asked-questions/insure-faq/life/i-received-poor-service-from-a-health-plan-is-there-somewhere-i-can-file-a-complaint');

const notInsurance = usc(42, '300gg-91', '(b)(5)');
const ministry = govinfoLaw(26, '5000A', '(d)(2)(B)');
const estimate = (at: string): Rule => cfr(45, 149, '610', at);
const dispute = cfr(45, 149, '620');
const marketplace = page('CMS, special enrollment periods', 'https://www.cms.gov/marketplace/technical-assistance-resources/special-enrollment-periods-fact-sheet.pdf');

const enrollWindow = page('HealthCare.gov, when you can enroll', 'https://www.healthcare.gov/coverage-outside-open-enrollment/special-enrollment-period/');
const medigap = (at = ''): Rule => usc(42, '1395ss', at);
const guide = page('Medicare, Choosing a Medigap Policy', 'https://www.medicare.gov/publications/02110-choosing-a-medigap-policy.pdf');
const medicareAppeal = (section: string, at: string): Rule => cfr(42, 405, section, at);
const anyDoctor = usc(42, '1395a', '(a)');
const form1696 = page('Form CMS-1696', 'https://www.cms.gov/medicare/cms-forms/cms-forms/cms-forms-items/cms012207');

/* ---------- Who can help ---------- */
const NO_SURPRISES: Call = { who: 'No Surprises Help Desk', tel: '1-800-985-3059', say: 'Surprise bills and price estimates' };
const MARKETPLACE: Call = { who: 'HealthCare.gov', tel: '1-800-318-2596', say: 'Other coverage' };
const CMS_JOB: Call = { who: 'Self-funded government plan', href: 'mailto:NonFed@cms.hhs.gov', say: 'Email NonFed@cms.hhs.gov' };
const FEDERAL_REVIEW: Call = { who: 'Federal outside review', tel: '1-888-866-6205', say: 'If your letter names it' };
const INSURED_PLAN: Call = { ...STATE_INSURANCE, who: 'Insured plan', say: 'Your state insurance department' };
const OPM_EMAIL: Call = { who: 'OPM, for complaints that aren’t about a claim', href: 'mailto:FEHB@opm.gov', say: 'Email FEHB@opm.gov' };
const OPM_BLUE: Call = { who: 'OPM, for urgent Blue Cross Blue Shield Service Benefit Plan reviews', tel: '1-202-606-0727', say: '8 a.m. to 5 p.m. Eastern' };
const OPM_POSTAL: Call = { who: 'OPM, for urgent postal plan reviews', tel: '1-202-936-0002', say: '8 a.m. to 5 p.m. Eastern' };
const OPM_OTHER: Call = { who: 'OPM, for other federal plans', say: 'The number is in your plan’s brochure' };

/* ---------- Shaping a sheet ---------- */
type Rest = Omit<Sheet, 'id' | 'picks' | 'which' | 'staffWhich'>;
type When = 'before' | 'after' | 'ending';
type Change = 'left' | 'changing';
const WHEN: Record<When, readonly [string, string]> = {
  before: ['Care you still need.', 'Care they still need.'],
  after: ['Care you already had.', 'Care they already had.'],
  ending: ['Care you’re getting now.', 'Care they’re getting now.'],
};
const CHANGED: Record<Change, readonly [string, string]> = {
  left: ['Your doctor is leaving.', 'Their doctor is leaving.'],
  changing: ['Your plan is changing.', 'Their plan is changing.'],
};
const no = (kind: string, when: When, rest: Rest): Sheet => ({ id: `${kind}-${when}`, picks: [when, kind], which: `${kindName(kind)}. ${WHEN[when][0]}`, staffWhich: `${kindName(kind)}. ${WHEN[when][1]}`, ...rest });
const change = (kind: string, what: Change, rest: Rest): Sheet => ({ id: `${kind}-${what}`, picks: [what, kind], which: `${kindName(kind)}. ${CHANGED[what][0]}`, staffWhich: `${kindName(kind)}. ${CHANGED[what][1]}`, ...rest });
const one = (kind: string, rest: Rest): Sheet => ({ id: kind, picks: [kind], which: `${kindName(kind)}.`, staffWhich: `${kindName(kind)}.`, ...rest });

/* ---------- Words to send ---------- */
const refusalLetter = (to: string, ask: string, when: When, more: readonly string[] = []): string => [
  `To: [${to}]`,
  '',
  'My name is ________. My member number is ________.',
  when === 'after' ? `On ________ you said no to paying for ________, which I got on ________ (date of care). I am asking for ${ask}.` : `On ________ you said no to ________. I am asking for ${ask}.`,
  when === 'after' ? 'This care was needed because ________.' : 'I need this care because ________.',
  ...(when === 'after' ? [] : ['[Keep this line only if it’s true: Waiting could seriously harm my health. Please decide quickly.]']),
  ...(when === 'ending' ? ['Please keep covering my care while you decide.'] : []),
  ...more,
  'Please send me the reason in writing, my file and the criteria you used.',
  '',
  'You can reach me at ________.',
  '',
  'Signature and date: ________',
].join('\n');
const outsideLetter = 'I am ____, member number ____. I need ____ by ____. These offices in your network can’t see me in time: ____. Please [name an office that has agreed to see me / approve ____, which has agreed]. Confirm the price and my in-network cost in writing. [This is urgent.] If you say no, send the reason and how to appeal.';
const continueLetter = (happened: string, ask: string): string => `I am ____, member number ____. Dr. ____ is treating me for ____. On ____, ${happened}. My next visit is ____. I am asking for ${ask}. Please send me your decision, the last day covered and my cost in writing. If you say no, send the reason and how to appeal.`;
const LEFT = 'my doctor left your network';
const JOINED = 'I joined your plan';
const rulesLetter = (document: string, extra: string): string => `My name is [name]. My member number is [number]. Please send me in writing:
1. ${document}
2. Your current list of items and services that need approval first.
3. ${extra}

If you can’t send something, please tell me why. If there is a charge, tell me before you copy anything. My address is [address].

[Signature and date]`;
const CRITERIA = 'The criteria you use to decide on [item or service].';

/* ---------- Steps and lines several kinds share ---------- */
const checkClaim: Step = { do: 'Ask the clinic to check the claim', say: 'A wrong code or a missing paper may be the whole problem. The clinic can fix that and send it again. Your deadline keeps running, so don’t let it pass while you wait.' };
const askWho: Step = { do: 'Ask your plan who can see you', say: 'Call the number on your card. Ask who in the network can see you, in person or by video, and when. Write down the date, the answer and who you spoke to.' };
const askOffice: Step = { do: 'Find an outside office that will say yes', say: 'Ask: “Would you see me if my plan approves? Will you accept its payment, or agree on a price?”' };
const askDoctorStay: Step = { do: 'Ask your doctor to keep seeing you', say: 'Do this too. The plan can agree to pay, but your doctor also has to agree. Ask what you would owe.' };
const askSupplier: Step = { do: 'Ask the supplier (the company providing it)', say: 'What is missing, and who must send it? Do you take my plan? What will I pay?' };
const askDoctorOrder: Step = { do: 'Ask your doctor’s office', say: 'Did you send the signed order and visit note? Do I need another visit? What can I safely use while I wait?' };
const askPlanItem: Step = { do: 'Ask your plan, at the number on your card', say: 'Do you have the request? What date did it arrive? What is missing? If waiting could seriously harm me, can it be faster? Which suppliers can I use?' };
const newSupplier: Step = { do: 'Supplier not delivering?', say: 'Ask the plan for another supplier in its network. If there isn’t one, ask it in writing to cover an outside supplier at your in-network cost.' };
const STUCK: Fact = { say: 'The order or visit note may be incomplete. Your plan may need to approve the item first. The supplier may not work with your plan.' };

const SAY_CHECK = '“Before you appeal, let us check that we sent the claim correctly.”';
const SAY_WHO = '“Let’s find out who has to act: the supplier, our office or your plan.”';
const SAY_WAIT = '“What can you use safely while you wait? Let’s decide that today.”';
const SAY_LAST = '“Ask them to put the last covered day in writing.”';
const SAY_ASK = '“Let’s ask your plan who can see you, and when. I’ll write it down.”';
const SAY_WRITE = '“Let’s ask your plan for this in writing, not by phone.”';
const DONT_WIN = 'Don’t say the plan will pay. Say what happens next and when.';
const DONT_FAST = 'Don’t offer a fast appeal. It’s only for care the patient hasn’t had yet.';
const DONT_DATE = 'Don’t promise a delivery date. A plan’s approval doesn’t make a supplier say yes.';
const DONT_BOOK = 'Don’t book outside the network without saying they could owe the whole bill.';

const surpriseBill = (rules: readonly Rule[]): Step => ({ do: 'Is it a surprise bill?', say: 'The law protects you from surprise bills for emergency care, air ambulances, and out-of-network doctors at an in-network hospital. Tell your plan it’s a surprise bill. The No Surprises Help Desk can help: 1-800-985-3059.', rules });
const wrongDirectory: Fact = { say: 'If the plan’s directory wrongly said a doctor was in network, covered care should cost only your in-network share.', rules: [usc(42, '300gg-115', '(b)'), surprise] };

/* ---------- The job plan claim rules, which government plans, church plans and older private job plans share ---------- */
const fastAsk: Who = { ask: 'Fast appeal', can: 'The patient, or a health care professional who knows their condition. By phone is fine.', rules: [job('(b)(4), (h)(3)(vi)')] };
const slowAsk: Who = { ask: 'Appeal that can wait', can: 'The patient, or someone they authorize. The plan may have its own form for that.', rules: [job('(b)(4)')] };
const fastStep = (rules: readonly Rule[]): Step => ({ do: 'Can’t safely wait? Ask for a fast appeal', say: 'Call the plan. It has 72 hours to decide. A doctor or nurse who knows your condition can ask for you.', rules });
const moreCare: Step = { do: 'Need more than was approved?', say: 'If it’s urgent, ask at least 24 hours before the approved treatment runs out. The plan then has 24 hours to answer.', rules: [job('(f)(2)(ii)(B)')] };
const fifteen = (extra: readonly Rule[]): Clock => ({
  figure: '15 days',
  say: 'for the plan to answer, if the item needs approval first. It can take 30 if it tells you why. Missing papers can stop the clock. Urgent: 72 hours.',
  staff: 'for the plan to answer, if the item needs approval first. It can take 30 if it says why. Missing papers can stop the clock. Urgent: 72 hours.',
  rules: [job('(f)(2)(i), (f)(2)(iii)(A), (f)(4)'), ...extra],
});
const reasons: Fact = { say: 'The reasons: a pregnancy, a hospital stay, scheduled surgery you need, a terminal illness, or a serious, complex condition.', rules: [care('(b)(1)')] };
const sameTerms: Fact = { say: 'You pay what you paid before, on the same terms.', rules: [care('(a)(2)')] };
const ninety = (rules: readonly Rule[]): Clock => ({
  figure: '90 days',
  say: 'at most, at your usual cost, if this doctor is treating you for one of the reasons below. The days start when the plan gives you notice, not when you ask.',
  staff: 'at most, on the same terms as before, for the reasons in the law. The days start with the plan’s notice, not with the patient’s request.',
  rules,
});
const askContinuity: Step = { do: 'Ask the plan for “continuity of care” now', say: 'That means keeping your doctor for a while. Call the number on your card. Say which reason fits you. Your doctor’s office may be able to help.' };
const DONT_COUNT = 'Don’t count 90 days from the request. They start with the plan’s notice.';
const DONT_SWITCH = 'Don’t promise 90 days to a patient who switched on their own.';
const beforeSwitch: Step = { do: 'Haven’t switched yet?', say: 'Ask your doctor’s office if it takes the new plan. Ask the new plan what it does for people in the middle of treatment.' };
const tellNew: Step = { do: 'Tell the new plan about your treatment', say: 'Call the number on your card. Name the doctor, the treatment, your medicines and your next visit. Ask which ones need a new approval.' };
const ownSwitch = (rules: readonly Rule[]): Clock => ({
  figure: 'Ask before you switch',
  say: 'If you change plans yourself, federal law gives you no set time with your old doctor. The new plan decides, so ask it first.',
  staff: 'If the patient changes plans themselves, federal law gives no set time with the old doctor. The new plan decides.',
  rules,
});
const employerSwitch: Fact = { say: 'Did your employer change insurers? You may be able to keep your doctor for up to 90 days. Ask both plans.', rules: [care('(a)(1)(C)')] };

/* ========== State, city or school job plan ========== */
const G = 'government';
const insuredOrNot: Fact = { say: 'Ask HR if the plan is insured or self-funded (your employer pays the claims). Insured: your state insurance department can help. Self-funded: the federal agency CMS oversees it.', rules: oversight };
const govOlder: Fact = { say: 'Do the plan’s papers say it is “grandfathered”? Some of this doesn’t apply. Go back and pick the choice with that word.', rules: [older('(a)(2)(i), (c)(1)')] };
const govFacts: NonNullable<Sheet['facts']> = { title: 'Find out first', lines: [insuredOrNot, govOlder] };
const govClock: Clock = { figure: '180 days', say: 'to appeal, from the day you get the letter.', staff: 'to appeal, from the day the patient gets the letter.', rules: [job('(h)(3)(i)'), outside('(b)(2)(i)')] };
const govSend = (days: string, half: string, reason: string): Step => ({ do: 'Send your appeal', say: `${reason} Ask for your file too. It’s free. The plan has ${days} days to answer, or ${half} for each round if it makes you appeal twice. Keep a copy.`, rules: [job('(h)(2)(iii), (i)(2)'), outside('(b)(2)(i)')] });
const govOutside: Step = { do: 'Still no? Ask for an outside review', say: 'Someone independent can look again if the reason was medical, it’s a surprise bill, or coverage was canceled back to a past date. Ask within 4 months of the final no. In Kentucky, New Jersey and South Carolina, ask within 60 days, or within 15 for an urgent review in South Carolina. Some plans there allow no more time. Urgent? Ask now, along with your fast appeal: it takes up to 72 hours. Use the address on your letter, or call 1-888-866-6205 if it names the federal review.', rules: [outside('(d)(1)(i), (d)(2)(i), (d)(3)'), federalReview] };
const govReviewWho: Who = { ask: 'Outside review', can: 'The patient, or someone the patient authorizes. The letter says where to send it. The review run by the federal health department takes up to 45 days, or 72 hours if it’s urgent.', rules: [federalReview] };
const DONT_LABOR = 'Don’t send them to the U.S. Labor Department. Its job plan law doesn’t cover government plans.';
const govCalls: readonly Call[] = [FEDERAL_REVIEW, CMS_JOB, INSURED_PLAN];

const governmentNo: readonly Sheet[] = [
  no(G, 'before', {
    clock: govClock,
    facts: govFacts,
    steps: [
      { do: 'Read the letter', say: 'It must give the reason. Look for the date, the deadline and where to send your appeal.', rules: [job('(g)(1)')] },
      fastStep([job('(h)(3)(vi), (i)(2)(i), (b)(4)')]),
      govSend('30', '15', 'Say why you need the care. Add a letter from your doctor if you can.'),
      govOutside,
    ],
    calls: govCalls,
    letter: refusalLetter('Plan name', 'an appeal', 'before'),
    staff: {
      say: ['“You can appeal this. Let’s find the date on the letter.”', '“Do you know if your employer’s plan is insured or self-funded? HR can tell us, and it decides who can help.”'],
      who: [fastAsk, slowAsk, govReviewWho],
      dont: [DONT_WIN, DONT_LABOR],
    },
  }),
  no(G, 'after', {
    clock: govClock,
    facts: govFacts,
    steps: [checkClaim, surpriseBill([surprise]), govSend('60', '30', 'Say why the care was needed. Add your doctor’s notes if you can.'), govOutside],
    calls: [NO_SURPRISES, ...govCalls],
    letter: refusalLetter('Plan name', 'an appeal', 'after'),
    staff: {
      say: [SAY_CHECK, '“You have 180 days from the day you got the letter. Let’s count how many are left.”'],
      who: [slowAsk, govReviewWho],
      dont: [DONT_FAST, DONT_LABOR],
    },
  }),
  no(G, 'ending', {
    clock: {
      figure: 'Today',
      say: 'is the day to call. If the plan approved this treatment, it must warn you early enough to appeal, and keep covering what it approved while you do.',
      staff: 'is the day to call. If the plan approved this treatment, it must warn the patient early enough to appeal, and keep covering what it approved meanwhile.',
      rules: [job('(f)(2)(ii)(A)'), outside('(b)(2)(iii)')],
    },
    facts: govFacts,
    steps: [
      { do: 'Appeal by phone now', say: 'Say: “I’m appealing. Please keep covering my care until you decide.” If waiting could seriously harm you, ask for a fast appeal. The plan then has 72 hours. Get the last covered day in writing.', rules: [job('(h)(3)(vi), (i)(2)(i)'), outside('(b)(2)(iii)')] },
      moreCare,
      { do: 'Already stopped, or not urgent?', say: 'You can still appeal within 180 days of getting the letter. Ask for your file. It’s free.', rules: [job('(h)(2)(iii), (h)(3)(i)')] },
      govOutside,
    ],
    calls: govCalls,
    letter: refusalLetter('Plan name', 'an appeal', 'ending'),
    staff: {
      say: ['“Let’s call the plan now, while you’re here.”', SAY_LAST],
      who: [fastAsk, slowAsk, govReviewWho],
      dont: ['Don’t promise coverage past what the plan already approved.', DONT_LABOR],
    },
  }),
];

const governmentDoctor = one(G, {
  clock: {
    figure: 'No federal limit',
    say: 'on how long you can be made to wait. An insured plan has to follow any rule your state has, so ask your state insurance department. With a self-funded plan, ask the plan for an exception.',
    staff: 'on waits or distance in these plans. An insured plan has to follow any rule the state has. With a self-funded plan, ask the plan for an exception.',
    rules: oversight,
  },
  facts: {
    title: 'What helps',
    lines: [
      { say: 'Limits on mental health and addiction care can’t be stricter than limits on medical care. A few plans under older union contracts are still exempt.', rules: [optOut] },
      wrongDirectory,
      insuredOrNot,
    ],
  },
  steps: [
    askWho, askOffice,
    { do: 'Ask your plan in writing', say: 'Ask for a “network exception”: outside care at your in-network price. If waiting could seriously harm you and the plan has to approve the care, it must answer an urgent request within 72 hours.', rules: [job('(f)(2)(i)'), outside('(b)(2)(i)')] },
    { do: 'Told no?', say: 'Appeal. If the plan is insured, complain to your state insurance department too. Get any yes, and the price, in writing before you go.', link: appeal('government-before') },
  ],
  calls: [CARD, INSURED_PLAN, CMS_JOB],
  letter: outsideLetter,
  staff: {
    say: [SAY_ASK, '“HR can tell us if your plan is insured. If it is, the state may have a rule on waits.”'],
    who: [{ ask: 'If it’s urgent', can: 'A health care professional who knows the patient’s condition can ask for them.', rules: [job('(b)(4)')] }, { ask: 'A network exception', can: 'The patient, or someone they authorize. The plan may have its own form.', rules: [job('(b)(4)')] }],
    dont: ['Don’t promise the plan will approve an outside doctor.', DONT_BOOK],
  },
});

const governmentCare: readonly Sheet[] = [
  change(G, 'left', {
    clock: ninety([care('(a)(2)(C)'), surprise]),
    facts: { title: 'What you’re owed', lines: [reasons, sameTerms, { say: 'It doesn’t apply if the plan dropped the doctor for fraud or poor quality.', rules: [care('(b)(3)')] }] },
    steps: [askContinuity, askDoctorStay, { do: 'If the plan says no', say: 'Appeal. Say which of the reasons fits you, and add a letter from your doctor.', link: appeal('government-ending') }],
    calls: [CARD, CMS_JOB, INSURED_PLAN],
    letter: continueLetter(LEFT, 'continuity of care'),
    staff: {
      say: ['“Let’s ask your plan for continuity of care today.”', SAY_LAST],
      who: [
        { ask: 'Telling the plan', can: 'The patient. The plan has to give them a way to say they need care to continue.', rules: [care('(a)(2)(B)')] },
        { ask: 'What the departing provider must accept', can: 'The plan’s payment as payment in full, plus the patient’s usual share.', rules: [usc(42, '300gg-138')] },
      ],
      dont: ['Don’t promise the plan will say yes.', DONT_COUNT],
    },
  }),
  change(G, 'changing', {
    clock: ownSwitch([care('(a)(1)')]),
    facts: { title: 'If your employer made the change', lines: [employerSwitch] },
    steps: [beforeSwitch, tellNew, askDoctorStay, { do: 'Told no?', say: 'Appeal, and send a letter from your doctor on what a break in treatment could do.', link: appeal('government-before') }],
    calls: [CARD, { who: 'Your HR or benefits office', say: 'Ask what changed, and when' }],
    letter: continueLetter(JOINED, 'time to finish treatment with my doctor'),
    staff: {
      say: ['“Did your employer change the plan, or did you?”', '“Before you switch, let’s check whether this office takes the new plan.”'],
      who: [{ ask: 'Employer changed insurers', can: 'The 90 days may apply. Ask both plans which one covers the care.', rules: [care('(a)(1)(C)')] }],
      dont: [DONT_SWITCH],
    },
  }),
];

const governmentEquipment = one(G, {
  clock: fifteen([outside('(b)(2)(i)')]),
  facts: { title: 'Why it may be stuck', lines: [STUCK] },
  steps: [askSupplier, askDoctorOrder, askPlanItem, newSupplier, { do: 'If the answer is no', say: 'Appeal. Read the date on the letter first.', link: appeal('government-before') }],
  calls: [CARD, INSURED_PLAN, CMS_JOB],
  staff: {
    say: [SAY_WHO, SAY_WAIT],
    who: [{ ask: 'Fast request', can: 'A health care professional who knows the patient’s condition can ask on their behalf.', rules: [job('(b)(4)')] }],
    dont: [DONT_DATE, DONT_LABOR],
  },
});

const governmentRules = one(G, {
  clock: {
    figure: '7 business days',
    say: 'for the short “Summary of Benefits and Coverage,” after you ask. Ask for the full plan document at the same time.',
    staff: 'for the short “Summary of Benefits and Coverage,” after the patient asks. Ask for the full plan document at the same time.',
    rules: [summary],
  },
  facts: {
    title: 'What they must share',
    lines: [
      { say: 'After a no: the reason in writing, and free copies of everything in your claim file.', rules: [job('(g)(1), (h)(2)(iii)'), outside('(b)(2)(i)')] },
      { say: 'A self-funded plan can skip three federal rules: hospital stays after a birth, breast reconstruction after a mastectomy, and coverage for students on medical leave.', rules: [optOut, optOutLaw] },
      { say: 'If yours skips any, it must tell you when you join and every year.', rules: [optOutLaw] },
    ],
  },
  steps: [
    { do: 'Ask HR two things', say: '“Who runs our health plan?” and “Is it insured or self-funded?” The first is who gets your letter. The second is who can make the plan follow the rules.' },
    { do: 'Send the words below', say: 'Use mail or your plan’s secure website. Keep a copy.' },
    { do: 'Search what arrives', say: 'Look for the name of your item and the words “prior authorization.”' },
    { do: 'No answer?', say: 'Insured plan: complain to your state insurance department. Self-funded: email CMS at NonFed@cms.hhs.gov. Leave your medical details out of the email.', rules: oversight },
  ],
  calls: [{ who: 'Your HR or benefits office', say: 'Who runs the plan' }, INSURED_PLAN, CMS_JOB],
  letter: rulesLetter('The full document that sets my coverage for [year], with any changes, and the Summary of Benefits and Coverage.', `${CRITERIA}\n4. Any federal rule this plan has opted out of.`),
  staff: {
    say: [SAY_WRITE, '“Ask HR who runs the plan. That’s who gets the letter.”'],
    who: [{ ask: 'The summary', can: 'Anyone covered by the plan can ask for it.', rules: [summary] }, { ask: 'The claim file', can: 'The patient or someone they authorize, free, after a denial.', rules: [job('(b)(4), (h)(2)(iii)')] }],
    dont: ['Don’t quote the 30-day rule for private job plans. It doesn’t reach government plans.', DONT_LABOR],
  },
});

/* ========== Federal or postal employee plan ========== */
const F = 'federal';
const fedClock: Clock = {
  figure: '6 months',
  say: 'to ask your plan in writing to look again, from the date on its decision.',
  staff: 'for the patient to ask the plan in writing to look again, from the date on its decision.',
  rules: [claims('105', '(b)(1)'), blue('section 8')],
};
const fedOrder: Fact = { say: 'You go to your plan first, then to the U.S. Office of Personnel Management (OPM). OPM can make the plan pay.', rules: [claims('105', '(a)(1)'), fehbLaw('8902', '(j)')] };
const fedDrugs: Fact = { say: 'Do your drugs come through a Medicare drug plan that is part of your federal plan? Then use Medicare’s steps, not OPM’s. You have 60 days from the day you get the drug plan’s written no. Go back and pick “Medicare drug coverage.”', rules: [postal('section 8(a)'), cfr(42, 423, '582', '(b)')] };
const fedFacts: NonNullable<Sheet['facts']> = { title: 'How it works', lines: [fedOrder, fedDrugs] };
const fedWrite = (reason: string): Step => ({ do: 'Write to your plan', say: `Say why the no is wrong, using your brochure’s own words. Section 5 lists what’s covered. ${reason} Copies of your file are free. The plan has 30 days to answer or ask for more.`, rules: [claims('105', '(b)(2), (c)(1)'), blue('section 8')] });
const fedOpm: Step = { do: 'Still no? Write to OPM', say: 'OPM must have your letter within 90 days of the date on the plan’s second no. If the plan never answered, it’s 120 days from the day you first wrote. If it asked for papers and never decided, it’s 120 days from the day it asked. Section 8 of your brochure has the address. OPM has 90 days to answer. Some brochures say 60.', rules: [claims('105', '(d)(3), (e)(1), (e)(4)'), blue('section 8'), postal('section 8')] };
const fedCourt: Step = { do: 'If OPM says no', say: 'The only step left is to sue OPM in federal court. You have until December 31 of the third year after the year you got the care, or the year it was refused in advance. Talk to a lawyer well before then.', rules: [claims('107', ''), blue('section 8')] };
const fedAskPlan: Who = { ask: 'Asking the plan to look again', can: 'The patient, or a representative the patient names.', rules: [blue('section 7'), claims('105', '(a)(2)')] };
const fedAskOpm: Who = { ask: 'Asking OPM', can: 'The patient. Your clinic can too, if it sends the patient’s specific written consent with the request.', rules: [claims('105', '(a)(2)'), blue('section 8'), postal('section 8')] };
const fedAskFast: Who = { ask: 'Urgent review', can: 'A health care professional who knows the patient’s condition can act for them without signed consent.', rules: [blue('sections 7 and 8'), postal('section 8')] };
const DONT_STATE = 'Don’t send them to the state insurance department. State insurance law doesn’t control these benefits.';
const DONT_REVIEWER = 'Don’t promise an outside medical review. After the plan, OPM is the only reviewer.';
const fedLetter = (when: When): string => refusalLetter('Plan name', 'a reconsideration', when, ['Your brochure covers this in section ____. It says: ________.']);

const federalNo: readonly Sheet[] = [
  no(F, 'before', {
    clock: { ...fedClock, say: `${fedClock.say} Urgent? Call today. You should have an answer in 72 hours.`, staff: `${fedClock.staff} Urgent: call today, for an answer in 72 hours.`, rules: [...fedClock.rules!, blue('section 3')] },
    facts: fedFacts,
    steps: [
      { do: 'Can’t safely wait? Call your plan', say: 'Say: “This is urgent. I want a fast review, and I want OPM to review it at the same time.” The plan should decide in 72 hours. You can also call OPM yourself.', rules: [blue('section 3'), postal('section 3')] },
      fedWrite('Add your doctor’s letter and records.'),
      { do: 'Asked for more papers?', say: 'You or your doctor have 60 days to send them. If they don’t arrive, the plan decides without them.', rules: [claims('105', '(b)(2)(iii), (c)(2)')] },
      fedOpm, fedCourt,
    ],
    calls: [CARD, OPM_BLUE, OPM_POSTAL, OPM_OTHER],
    letter: fedLetter('before'),
    staff: {
      say: ['“You have 6 months to write to your plan. If it says no again, the next stop is OPM, and it needs your letter within 90 days.”', '“If you sign a consent, we can write to OPM for you.”'],
      who: [fedAskFast, fedAskPlan, fedAskOpm],
      dont: [DONT_STATE, DONT_REVIEWER, 'Don’t write to OPM before the plan has had its turn, unless the case is urgent or the plan broke its own claim steps.'],
    },
  }),
  no(F, 'after', {
    clock: fedClock,
    facts: fedFacts,
    steps: [checkClaim, surpriseBill([fehbLaw('8902', '(p)'), opmLetter(2022, '2022-12')]), fedWrite('Add your doctor’s notes and the bill.'), fedOpm, fedCourt],
    calls: [CARD, NO_SURPRISES],
    letter: fedLetter('after'),
    staff: {
      say: [SAY_CHECK, '“Bring your plan’s brochure. The appeal has to use its words.”'],
      who: [fedAskPlan, fedAskOpm],
      dont: [DONT_FAST, DONT_STATE, DONT_REVIEWER],
    },
  }),
  no(F, 'ending', {
    clock: {
      figure: 'Today',
      say: 'is the day to call. If your plan approved this care, it must give you time to appeal, and an answer, before it cuts the care short.',
      staff: 'is the day to call. If the plan approved this care, it must give the patient time to appeal, and an answer, before it cuts the care short.',
      rules: [blue('section 3'), postal('section 3')],
    },
    facts: { title: 'How it works', lines: [{ say: 'This doesn’t cover a benefit that changed for everyone in the plan, or enrollment that ended.', rules: [blue('section 3')] }, ...fedFacts.lines] },
    steps: [
      { do: 'Appeal by phone now', say: 'Say: “I’m appealing the cut to my approved care.” If waiting could seriously harm you, say it’s urgent, and that you want OPM to review it at the same time. An urgent answer takes up to 72 hours. Get the last covered day in writing.', rules: [blue('section 3'), postal('section 3')] },
      { do: 'Get your doctor to write today', say: 'Ask for a letter that says why the care has to go on and what could happen if it stops.' },
      { do: 'Need more than was approved?', say: 'If it’s urgent, ask at least 24 hours before the approval ends. The plan then has 24 hours to answer.', rules: [blue('section 3')] },
      { do: 'Already stopped?', say: 'You still have 6 months from the plan’s decision to ask it in writing to look again.', rules: [claims('105', '(b)(1)')] },
      fedOpm,
    ],
    calls: [CARD, OPM_BLUE, OPM_POSTAL, OPM_OTHER],
    letter: fedLetter('ending'),
    staff: {
      say: ['“Let’s call the plan now, while you’re here.”', '“We’ll send a letter today saying why the care has to go on.”'],
      who: [fedAskFast, fedAskPlan, fedAskOpm],
      dont: ['Don’t promise care past the end of the plan’s approval.', DONT_STATE],
    },
  }),
];

const federalDoctor = one(F, {
  clock: {
    figure: 'No set limit',
    say: 'on the wait for medical care. Federal law leaves that to your plan. Mental health and addiction care have a stronger rule, below.',
    staff: 'on the wait for medical care. Behavioral health has a stronger rule: the plan must have an adequate network.',
    rules: [opmLetter(2023, '2023-15'), opmLetter(2025, '2025-01')],
  },
  facts: {
    title: 'What your plan owes you',
    lines: [
      { say: 'Mental health and addiction care: your plan must have enough providers.', rules: [opmLetter(2023, '2023-15')] },
      { say: 'If you need an outside mental health or addiction provider to get specialized care in time, the plan must cover it at in-network rates.', rules: [opmLetter(2025, '2025-01')] },
    ],
  },
  steps: [
    askWho, askOffice,
    { do: 'Ask to go outside the network', say: 'Say: “Nobody in the network can see me in time. Please approve this provider at the in-network rate.” Ask this for medical care too. There the plan can choose. Get the yes in writing before the visit.', rules: [opmLetter(2025, '2025-01')] },
    { do: 'Told no?', say: 'Ask the plan to look again, then go to OPM.', link: appeal('federal-before') },
    { do: 'Getting nowhere with the plan?', say: 'Email a complaint to OPM at FEHB@opm.gov. Say who you called and when. Leave out private medical details.', rules: [opmComplaint] },
  ],
  calls: [CARD, OPM_EMAIL],
  letter: outsideLetter,
  staff: {
    say: [SAY_ASK, '“For mental health care, your plan has to have enough providers. Let’s tell it that it doesn’t.”'],
    who: [
      { ask: 'If it’s urgent', can: 'A health care professional who knows the patient’s condition can act for them.', rules: [blue('section 7')] },
      { ask: 'Behavioral health outside the network', can: 'Name OPM Carrier Letter 2025-01. List the calls made, the first openings, and why the timing matters.', rules: [opmLetter(2025, '2025-01')] },
    ],
    dont: ['Don’t promise in-network rates for medical care. Ask the plan.', DONT_BOOK, DONT_STATE],
  },
});

const chronic = 'you’re being treated for a chronic or disabling condition';
const federalCare: readonly Sheet[] = [
  change(F, 'left', {
    clock: {
      figure: '90 days',
      say: `at most to keep seeing your specialist, if the plan ended the contract without cause and ${chronic}.`,
      staff: 'at most with a specialist, if the plan ended the contract without cause and the patient is being treated for a chronic or disabling condition.',
      rules: [blue('section 3')],
    },
    facts: {
      title: 'Good to know',
      lines: [
        { say: 'Pregnant? You can stay with your specialist until the end of your care after the birth, whichever trimester you’re in. Does your brochure say only the second or third? Tell your plan about OPM Carrier Letter 2022-12.', rules: [opmLetter(2022, '2022-12'), blue('section 3')] },
        { say: 'Your brochure calls this “transitional care.” Look in Section 3.', rules: [blue('section 3')] },
      ],
    },
    steps: [
      { do: 'Ask your plan for “transitional care”', say: 'Call the number on your card. Ask for the last day covered, in writing.' },
      { do: 'Get a letter from your doctor', say: 'It should give your diagnosis, when treatment began and the visits still to come.' },
      askDoctorStay,
      { do: 'If the plan says no', say: 'Ask it to look again, then go to OPM.', link: appeal('federal-ending') },
    ],
    calls: [CARD, OPM_EMAIL],
    letter: continueLetter(LEFT, 'transitional care'),
    staff: {
      say: ['“Let’s ask your plan for transitional care today.”', SAY_LAST],
      who: [{ ask: 'Transitional care', can: 'The patient asks the plan. Send a letter with the diagnosis, the treatment dates and the visits planned.', rules: [blue('section 3')] }],
      dont: ['Don’t promise 90 days if the plan dropped the doctor for cause, or the patient chose a new plan.', DONT_STATE],
    },
  }),
  change(F, 'changing', {
    clock: {
      figure: 'Call first',
      say: 'before your next visit. If you chose to change plans, the new plan decides whether you can keep your specialist for a while.',
      staff: 'before the next visit. If the patient chose to change plans, the new plan decides whether they can keep a specialist for a while.',
      rules: [blue('section 3')],
    },
    facts: {
      title: 'What you can count on',
      lines: [
        { say: 'Your new plan can’t make you wait to be covered for a health problem you already had.', rules: [page('5 CFR 890.201(b)', 'https://www.ecfr.gov/current/title-5/section-890.201')] },
        { say: `Did your old plan leave the federal program? You may keep your specialist for up to 90 days if ${chronic}. Ask the new plan.`, rules: [blue('section 3')] },
        { say: 'In the hospital the day you change federal plans? If the change was your choice, the old plan pays until you go home, your benefits run out, or the 92nd day in the new plan, whichever comes first.', rules: [blue('section 3')] },
        { say: 'Did your enrollment end, and you didn’t cancel it? You get 31 more days of coverage at no extra premium. Ask about Temporary Continuation of Coverage.', rules: [blue('“When you lose benefits”')] },
      ],
    },
    steps: [
      { do: 'Haven’t switched yet?', say: 'Ask your doctor’s office if it takes the new plan. Read Section 3 of the new brochure for what needs approval.' },
      tellNew, askDoctorStay,
      { do: 'Told no?', say: 'Ask the new plan to look again, then go to OPM.', link: appeal('federal-before') },
    ],
    calls: [CARD, { who: 'Your personnel or retirement office', say: 'Questions about your enrollment' }],
    letter: continueLetter(JOINED, 'transitional care'),
    staff: {
      say: ['“Did you choose the new plan, or did your old one leave the program?”', '“Let’s call the new plan before your next visit.”'],
      who: [{ ask: 'Old plan left the program', can: 'The patient asks the new plan for up to 90 days with a specialist treating a chronic or disabling condition.', rules: [blue('section 3')] }],
      dont: [DONT_SWITCH, 'Don’t assume the old plan’s approvals carry over. Ask.'],
    },
  }),
];

const federalEquipment = one(F, {
  clock: {
    figure: '15 days',
    say: 'for your plan to answer, if the item needs approval first. It can take 15 more if it tells you why. Urgent: 72 hours.',
    staff: 'for the plan to answer, if the item needs approval first. It can take 15 more if it says why. Urgent: 72 hours.',
    rules: [blue('section 3')],
  },
  facts: { title: 'Why it may be stuck', lines: [STUCK] },
  steps: [
    askSupplier, askDoctorOrder, askPlanItem, newSupplier,
    { do: 'The answer is no, or late?', say: 'Ask the plan in writing to look again. If the plan doesn’t follow its own claim steps, you may be able to go straight to OPM. Ask the plan, or read Section 8 of your brochure.', rules: [blue('section 8')], link: appeal('federal-before') },
  ],
  calls: [CARD, OPM_EMAIL],
  staff: {
    say: [SAY_WHO, SAY_WAIT],
    who: [
      { ask: 'Urgent request', can: 'A health care professional who knows the patient’s condition can act for them without signed consent.', rules: [blue('section 7')] },
      { ask: 'More information', can: 'If the plan says something is missing, there are up to 60 days to send it. Send it now: the wait is the patient’s.', rules: [blue('section 3')] },
    ],
    dont: [DONT_DATE, DONT_STATE],
  },
});

const federalRules = one(F, {
  clock: {
    figure: 'The brochure',
    say: 'is the official list of what’s covered, what needs approval and how to appeal. Your plan must give you one. Use the one for this year.',
    staff: 'is the patient’s official list of what’s covered, what needs approval and how to appeal. The plan must give them one. Use this year’s.',
    rules: [fehbLaw('8907', '(b)')],
  },
  facts: {
    title: 'What they must share',
    lines: [
      { say: 'The plan’s approval rules for drugs, where anyone can read them.', rules: [opmLetter(2025, '2025-07')] },
      { say: 'After a no: the detailed reason in writing, and how to go to OPM.', rules: [claims('105', '(d)')] },
      { say: 'Free copies of the papers about your claim.', rules: [blue('section 8')] },
      { say: 'Your state insurance department can’t order this plan to pay. OPM can.', rules: [fehbLaw('8902', '(j), (m)(1)')] },
    ],
  },
  steps: [
    { do: 'Get this year’s brochure', say: 'It’s on your plan’s website, or call the number on your card and ask for a paper copy.' },
    { do: 'Read three sections', say: 'Section 3 says what needs approval. Section 5 lists what’s covered. Section 8 says how to appeal.', rules: [blue('sections 3, 5 and 8')] },
    { do: 'Send the words below', say: 'Ask for the rules on your item. The brochure won’t have every detail. Keep a copy.' },
    { do: 'No answer?', say: 'Email a complaint to OPM at FEHB@opm.gov.', rules: [opmComplaint] },
  ],
  calls: [CARD, OPM_EMAIL],
  letter: rulesLetter('Your brochure for [year].', CRITERIA),
  staff: {
    say: ['“Let’s look up your item in Section 5 of your plan’s brochure.”', SAY_WRITE],
    who: [{ ask: 'The brochure', can: 'Every person enrolled must get one.', rules: [fehbLaw('8907', '(b)')] }, { ask: 'The claim file', can: 'The patient, free, after a denial. They can name someone to ask for them.', rules: [blue('sections 7 and 8')] }],
    dont: ['Don’t use last year’s brochure. Benefits can change every year.', DONT_STATE],
  },
});

/* ========== Church plan, or an older "grandfathered" plan ========== */
const C = 'church';
const churchKind: Fact = { say: 'Church plan, not grandfathered: you can appeal, and then get an outside review. The Labor Department usually can’t help, because its job plan law leaves out most church plans.', rules: [notLaborPlan('(b)(2)'), churchAppeal('(b), (d)')] };
const olderKind: Fact = { say: 'Grandfathered plan from a private job: you can appeal. Federal law gives an outside review only for a surprise bill. If the plan is insured, your state may give you more, so call your state insurance department.', rules: [job('(h)'), older('(c)(1)'), outside('(a)(1)(ii)'), usc(42, '300gg-23', '(a)(1)')] };
const paperKind: Fact = { say: 'Any other grandfathered plan (a church’s, a government’s, or one you bought yourself): the plan’s papers and your state’s law set your appeal. A surprise bill also gets an outside review under federal law.', rules: [older('(c)(1)'), notLaborPlan('(b)'), outside('(a)(1)(ii)')] };
const churchFacts: NonNullable<Sheet['facts']> = { title: 'Which one is yours?', lines: [churchKind, olderKind, paperKind] };
const churchClock: Clock = {
  figure: '180 days',
  say: 'to appeal, from the day you get the letter, in a church plan that isn’t grandfathered or an older plan from a private job. Others set their own time, so read the letter today.',
  staff: 'to appeal, from the day the patient gets the letter, in a church plan that isn’t grandfathered or a grandfathered private job plan. Others set their own time: read the letter.',
  rules: [churchAppeal('(b)(2)(i)'), job('(h)(3)(i)')],
};
const askKind: Step = { do: 'Call the plan and ask three things', say: '“Is this plan grandfathered? Is it insured or self-funded? What is my deadline?” If it’s grandfathered, its papers must say so.', rules: [older('(a)(2)(i)')] };
const churchSend = (reason: string): Step => ({ do: 'Send your appeal', say: `${reason} Ask for your file and the criteria used. Send it to the address on your letter, and keep a copy.` });
const churchFast: Step = { ...fastStep([job('(h)(3)(vi), (i)(2)(i), (b)(4)'), churchAppeal('(b)(2)(i)')]), say: 'Call the plan. A church plan that isn’t grandfathered, or an older plan from a private job, has 72 hours to decide. Ask any other plan to match that. A doctor or nurse who knows your condition can ask for you.' };
const churchOutside: Step = { do: 'Still no? Ask about an outside review', say: 'Not grandfathered: ask within 4 months of the final no, if the reason was medical, it’s a surprise bill, or coverage was canceled back to a past date. In Kentucky, New Jersey and South Carolina, ask within 60 days, or within 15 for an urgent review in South Carolina. Some plans there allow no more time. Urgent? Ask now, along with your fast appeal. Grandfathered: federal law gives this only for surprise bills, but state law may add more if the plan is insured.', rules: [churchAppeal('(d)'), outside('(a)(1)(ii)'), usc(42, '300gg-23', '(a)(1)')] };
const churchStaffKind: Who = { ask: 'Who oversees it', can: 'Insured: the state insurance department. Grandfathered plan from a private job: the U.S. Labor Department. Self-funded church plan: use the plan’s appeal and the outside review.', rules: [notLaborPlan('(b)(2)'), churchAppeal('(d)')] };
const DONT_LABOR_CHURCH = 'Don’t send a church plan’s member to the Labor Department unless the plan says it chose to follow that law.';
const churchCalls: readonly Call[] = [CARD, INSURED_PLAN, { ...LABOR, who: 'Older plan from a private job' }];

const churchNo: readonly Sheet[] = [
  no(C, 'before', {
    clock: churchClock,
    facts: churchFacts,
    steps: [askKind, churchFast, churchSend('Say why you need the care. Add a letter from your doctor if you can.'), churchOutside],
    calls: churchCalls,
    letter: refusalLetter('Plan name', 'an appeal', 'before'),
    staff: {
      say: ['“Let’s call and ask if the plan is grandfathered. That decides what comes after the appeal.”', '“If waiting isn’t safe, one of our clinicians may be able to ask for a fast answer today.”'],
      who: [fastAsk, slowAsk, churchStaffKind],
      dont: ['Don’t promise an outside review until you know if the plan is grandfathered.', DONT_LABOR_CHURCH],
    },
  }),
  no(C, 'after', {
    clock: churchClock,
    facts: churchFacts,
    steps: [askKind, checkClaim, surpriseBill([surprise]), churchSend('Say why the care was needed. Add your doctor’s notes if you can.'), churchOutside],
    calls: [NO_SURPRISES, ...churchCalls],
    letter: refusalLetter('Plan name', 'an appeal', 'after'),
    staff: {
      say: [SAY_CHECK, '“Let’s ask the plan if it’s grandfathered, and what your deadline is.”'],
      who: [slowAsk, churchStaffKind],
      dont: [DONT_FAST, DONT_LABOR_CHURCH],
    },
  }),
  no(C, 'ending', {
    clock: {
      figure: 'Today',
      say: 'is the day to call. A church plan that isn’t grandfathered must keep covering care it approved while you appeal. Ask any other plan to do the same.',
      staff: 'is the day to call. A church plan that isn’t grandfathered must keep covering care it approved during the appeal. Ask any other plan to do the same.',
      rules: [churchAppeal('(b)(2)(iii)')],
    },
    facts: { title: 'Which one is yours?', lines: [churchKind, { say: 'Grandfathered plan from a private job: if it approved this treatment, it must warn you early enough to appeal before it cuts it short.', rules: [job('(f)(2)(ii)(A)')] }, paperKind] },
    steps: [
      { do: 'Appeal by phone now', say: 'Say: “I’m appealing. Please keep covering my care until you decide. Is this plan grandfathered?” Get the last covered day in writing.', rules: [churchAppeal('(b)(2)(iii)')] },
      churchFast,
      { ...moreCare, say: 'If it’s urgent, ask at least 24 hours before the approved treatment runs out. Plans that follow the job plan rules then have 24 hours to answer.' },
      { do: 'Already stopped?', say: 'You can still appeal. In a church plan that isn’t grandfathered, or an older plan from a private job, you have 180 days from the day you got the letter. In any other, the date is in the plan’s papers.', rules: [churchAppeal('(b)(2)(i)'), job('(h)(3)(i)')] },
      churchOutside,
    ],
    calls: churchCalls,
    letter: refusalLetter('Plan name', 'an appeal', 'ending'),
    staff: {
      say: ['“Let’s call the plan now, while you’re here.”', SAY_LAST],
      who: [fastAsk, slowAsk, churchStaffKind],
      dont: ['Don’t promise the care will continue until you know if the plan is grandfathered.', 'Don’t promise coverage past what the plan already approved.'],
    },
  }),
];

const churchDoctor = one(C, {
  clock: {
    figure: 'No federal limit',
    say: 'on how long you can be made to wait. If the plan is insured, your state may have a rule. If not, ask the plan to make an exception.',
    staff: 'on waits or distance in these plans. If the plan is insured, the state may have a rule. If not, ask the plan for an exception.',
    rules: [older('(c)(1)'), notLaborPlan('(b)(2)')],
  },
  facts: { title: 'What helps', lines: [{ ...wrongDirectory, rules: [surprise] }, { say: 'The law protects you from surprise bills for emergency care, even outside the network.', rules: [surprise] }] },
  steps: [
    askWho, askOffice,
    { do: 'Ask your plan in writing', say: 'Ask for a “network exception”: outside care at your in-network price. Say what could happen if you wait. Your doctor’s office may be able to help.' },
    { do: 'Told no?', say: 'Appeal. If the plan is insured, call your state insurance department too. Get any yes, and the price, in writing before you go.', link: appeal('church-before') },
  ],
  calls: churchCalls,
  letter: outsideLetter,
  staff: {
    say: [SAY_ASK, '“We can call an outside office with you and ask if they’ll take your plan.”'],
    who: [{ ask: 'If it’s urgent', can: 'A health care professional who knows the patient’s condition can ask for them.', rules: [job('(b)(4)'), churchAppeal('(b)(2)(i)')] }, { ask: 'A network exception', can: 'The patient, or someone they authorize. The plan may have its own form.', rules: [job('(b)(4)')] }],
    dont: ['Don’t promise the plan will approve an outside doctor.', DONT_BOOK],
  },
});

const churchCare: readonly Sheet[] = [
  change(C, 'left', {
    clock: ninety([surprise, care('(a)(2)(C)')]),
    facts: { title: 'What you’re owed', lines: [reasons, sameTerms, { say: 'It doesn’t apply if the plan dropped the doctor for fraud or poor quality.', rules: [care('(b)(3)')] }] },
    steps: [askContinuity, askDoctorStay, { do: 'If the plan says no', say: 'Appeal. Say which of the reasons fits you, and add a letter from your doctor.', link: appeal('church-ending') }],
    calls: churchCalls,
    letter: continueLetter(LEFT, 'continuity of care'),
    staff: {
      say: ['“Let’s ask your plan for continuity of care today.”', SAY_LAST],
      who: [
        { ask: 'Telling the plan', can: 'The patient. The plan has to give them a way to say they need care to continue.', rules: [care('(a)(2)(B)'), surprise] },
        { ask: 'What the departing provider must accept', can: 'The plan’s payment as payment in full, plus the patient’s usual share.', rules: [usc(42, '300gg-138')] },
      ],
      dont: ['Don’t promise the plan will say yes.', DONT_COUNT],
    },
  }),
  change(C, 'changing', {
    clock: ownSwitch([care('(a)(1)')]),
    facts: { title: 'Before you give up an older plan', lines: [employerSwitch, { say: 'A grandfathered plan is free of many newer rules on appeals and free preventive care. A newer plan may give you more. Compare both before you choose.', rules: [older('(c)(1)')] }] },
    steps: [beforeSwitch, tellNew, askDoctorStay, { do: 'Told no?', say: 'Appeal, and send a letter from your doctor on what a break in treatment could do.', link: appeal('church-before') }],
    calls: [CARD, { who: 'Your employer’s benefits office', say: 'Ask what changed, and when' }],
    letter: continueLetter(JOINED, 'time to finish treatment with my doctor'),
    staff: {
      say: ['“Did your employer change the plan, or did you?”', '“Before you switch, let’s check whether this office takes the new plan.”'],
      who: [{ ask: 'Employer changed insurers', can: 'The 90 days may apply. Ask both plans which one covers the care.', rules: [care('(a)(1)(C)')] }],
      dont: [DONT_SWITCH],
    },
  }),
];

const churchEquipment = one(C, {
  clock: {
    ...fifteen([churchAppeal('(b)(2)(i)')]),
    say: 'for the plan to answer a request for approval, in a church plan that isn’t grandfathered or an older plan from a private job. It can take 30 if it says why. Urgent: 72 hours. Another plan? Ask for its date.',
    staff: 'for the plan to answer a request for approval, in a church plan that isn’t grandfathered or a grandfathered private job plan. It can take 30 if it says why. Urgent: 72 hours. Others set their own time.',
  },
  facts: { title: 'Why it may be stuck', lines: [STUCK] },
  steps: [askSupplier, askDoctorOrder, askPlanItem, newSupplier, { do: 'If the answer is no', say: 'Appeal. Read the date on the letter first.', link: appeal('church-before') }],
  calls: churchCalls,
  staff: {
    say: [SAY_WHO, SAY_WAIT],
    who: [{ ask: 'Fast request', can: 'A health care professional who knows the patient’s condition can ask on their behalf.', rules: [job('(b)(4)'), churchAppeal('(b)(2)(i)')] }],
    dont: [DONT_DATE, DONT_LABOR_CHURCH],
  },
});

const churchRules = one(C, {
  clock: {
    figure: '7 business days',
    say: 'for the short “Summary of Benefits and Coverage,” after you ask. Older “grandfathered” plans owe it too. Ask for the full plan document at the same time.',
    staff: 'for the short “Summary of Benefits and Coverage,” after the patient asks. Grandfathered plans owe it too. Ask for the full plan document at the same time.',
    rules: [govinfoRule(26, 54, '9815-2715', '(a)(1)(ii)(F)'), older('(d)')],
  },
  facts: {
    title: 'What to know about these plans',
    lines: [
      { say: 'A grandfathered plan has to say so in its papers.', rules: [older('(a)(2)(i)')] },
      { say: 'Even a grandfathered plan can’t put a lifetime dollar limit on essential benefits, cancel you except for fraud or lies, or drop your child before 26 if it covers children.', rules: [older('(d)')] },
      { say: 'It can leave out newer rules, like free preventive care and outside review of most refusals.', rules: [older('(c)(1)')] },
    ],
  },
  steps: [
    { do: 'Ask who runs the plan', say: 'Your employer’s benefits office or the church’s benefits board can tell you. Ask if the plan is insured or self-funded.' },
    { do: 'Send the words below', say: 'Use mail or your plan’s secure website. Keep a copy.' },
    { do: 'Search what arrives', say: 'Look for “grandfathered,” the name of your item, and the words “prior authorization.”' },
  ],
  calls: churchCalls,
  letter: rulesLetter('The full document that sets my coverage for [year], with any changes, and the Summary of Benefits and Coverage.', `${CRITERIA}\n4. Whether this plan is grandfathered, and whether it is a church plan.`),
  staff: {
    say: [SAY_WRITE, '“One word matters here: grandfathered. Let’s look for it in your plan’s papers.”'],
    who: [{ ask: 'The summary', can: 'Anyone covered by the plan can ask for it.', rules: [govinfoRule(26, 54, '9815-2715', '(a)(1)(ii)(F)')] }, churchStaffKind],
    dont: ['Don’t say a plan is grandfathered because it’s old. Its papers have to say so.', DONT_LABOR_CHURCH],
  },
});

/* ========== Short-term plans and sharing ministries: few federal rights, so what helps is elsewhere ========== */
const S = 'short-term';
const M = 'sharing';
const estimateStep: Step = { do: 'Get the price in writing first', say: 'Say you’re paying yourself and ask for a “good faith estimate.” The office must give it within 3 business days after you ask. Keep it: you’ll need it if the bill is much higher.', rules: [estimate('(b)(1)(vi)')] };
const lowerPrice: Step = { do: 'Ask for a lower price', say: 'Ask the billing office: “Do you have financial help or a discount? Can I pay over time?”' };
const lowerBill: Step = { ...lowerPrice, say: `${lowerPrice.say} Ask it to hold the bill while you appeal.` };
const otherCoverage: Step = { do: 'Look for other coverage', say: 'Call HealthCare.gov at 1-800-318-2596 and ask when you can join a plan. Ask your state Medicaid agency if you qualify for Medicaid.' };
const bigBill = (rules: readonly Rule[]): Step => ({ do: 'Compare the bill with your estimate', say: 'Did you get a good faith estimate before the care? If one provider or facility bills $400 or more above its part of the estimate, you can dispute that bill within 120 days of first getting it. There’s a small fee. Until it’s settled, they can’t send it to collections. Call 1-800-985-3059.', rules: [dispute, ...rules] });
const estimateWho = (rules: readonly Rule[]): Who => ({ ask: 'Good faith estimate', can: 'Your clinic owes one. Visit booked 3 or more business days ahead: within 1 business day. Booked 10 or more ahead, or the patient asks: within 3.', rules: [estimate('(b)(1)(vi)'), ...rules] });
const lossDoor: Fact = { say: 'When a short-term plan ends, that alone doesn’t let you join a Marketplace plan. You wait for Open Enrollment, unless something else opens the door.', rules: [marketplace] };

const shortComplain: Step = { do: 'Tell your state insurance department', say: 'Say: “My short-term plan won’t pay for ____. What state rules apply, and can you help?” Your state may give you rights that federal law doesn’t.', link: { href: 'https://content.naic.org/state-insurance-departments', label: 'Find yours' } };
const shortAppeal = (reason: string): Step => ({ do: 'Appeal in writing by the policy’s date', say: `Look under “appeals” or “grievances” in your policy. ${reason} Ask for the exact words in the policy that the company is using. Keep a copy.` });
const shortCalls: readonly Call[] = [STATE_INSURANCE, MARKETPLACE, MEDICAID];
const shortBar: Fact = { say: 'A short-term plan can refuse care for a health problem you already had, and leave out whole kinds of care. Check whether that’s the reason.', rules: [notInsurance] };
const shortWho: Who = { ask: 'Appeal', can: 'The policy says who may appeal and how. Ask the company which form it wants.', rules: [notInsurance] };
const DONT_RIGHTS = 'Don’t say they have the appeal rights of a regular health plan. Federal law gives them none here.';

const ministryAppeal = (reason: string): Step => ({ do: 'Use the ministry’s own appeal', say: `Its member guidelines say how, and by when. ${reason} Ask which guideline it used to say no. Send it in writing and keep a copy.` });
const ministryComplain: Step = { do: 'Think you were misled?', say: 'If you were told this was insurance, or that a bill would be paid, complain to your state insurance department. Ask if your state has rules for sharing ministries.', link: { href: 'https://content.naic.org/state-insurance-departments', label: 'Find yours' } };
const ministryBar: Fact = { say: 'This isn’t insurance. Members share costs, and federal law doesn’t make the ministry pay your bill.', rules: [ministry, surprise] };
const ministryWho: Who = { ask: 'Appeal', can: 'The ministry’s guidelines say who may ask and how. Call and ask what it wants from your clinic.', rules: [ministry] };
const DONT_INSURED = 'Don’t call it insurance, or list the patient as insured. They pay for their own care and ask the ministry to share the cost.';
const ministryCalls: readonly Call[] = [{ who: 'The ministry', say: 'The number on your member card' }, MARKETPLACE, MEDICAID, STATE_INSURANCE];

const shortNo: readonly Sheet[] = [
  no(S, 'before', {
    clock: {
      figure: 'In your policy',
      say: 'Your deadline is there. Find it today. Federal law gives you no appeal and no outside review with this plan. Your policy and your state may.',
      staff: 'The deadline is there. Federal law gives no appeal and no outside review with this plan. The policy and the state may.',
      rules: [notInsurance],
    },
    facts: { title: 'Why it may say no', lines: [shortBar] },
    steps: [shortAppeal('Add a letter from your doctor.'), shortComplain, estimateStep, lowerPrice, otherCoverage],
    calls: shortCalls,
    letter: refusalLetter('Plan name', 'an appeal under my policy', 'before'),
    staff: {
      say: ['“This plan follows its own policy. Let’s find the page on appeals.”', '“While you appeal, let’s get you a price in writing and see what discount you qualify for.”'],
      who: [shortWho, estimateWho([surprise])],
      dont: [DONT_RIGHTS, 'Don’t schedule on the plan’s word alone. Check benefits first, and tell the patient what they could owe.'],
    },
  }),
  no(S, 'after', {
    clock: {
      figure: 'In your policy',
      say: 'Your deadline to appeal is there. Find it today. Federal law gives you no appeal with this plan, but it can help with a bill that’s far above your estimate.',
      staff: 'The deadline to appeal is there. Federal law gives no appeal with this plan, but it does let the patient dispute a bill far above their estimate.',
      rules: [notInsurance, surprise],
    },
    facts: { title: 'Good to know', lines: [shortBar, { say: 'The law on surprise bills doesn’t protect you with this plan. For price estimates, though, you count as uninsured, and that gives you a way to dispute a bill.', rules: [surprise] }] },
    steps: [checkClaim, bigBill([surprise]), shortAppeal('Add your doctor’s notes and the bill.'), lowerBill, shortComplain],
    calls: [NO_SURPRISES, STATE_INSURANCE],
    letter: refusalLetter('Plan name', 'an appeal under my policy', 'after'),
    staff: {
      say: [SAY_CHECK, '“Did anyone give you a price estimate before the visit? Let’s compare it with the bill.”'],
      who: [shortWho, { ask: 'Disputing the bill', can: 'The patient, if the bill is $400 or more above the good faith estimate, within 120 days of getting it.', rules: [dispute] }],
      dont: [DONT_RIGHTS, 'Don’t say the surprise bill law protects them. It doesn’t with this plan.'],
    },
  }),
  no(S, 'ending', {
    clock: {
      figure: 'Call today',
      say: 'Ask the company for the last day it will pay, in writing. No federal rule keeps your care going while you appeal.',
      staff: 'Ask the company for the last day it will pay, in writing. No federal rule keeps the care going during an appeal.',
      rules: [notInsurance],
    },
    facts: { title: 'Is the plan itself ending?', lines: [lossDoor] },
    steps: [
      { do: 'Ask why it’s stopping', say: 'Did the plan reach a dollar limit, end, or decide the care isn’t covered? Ask which page of the policy says so.' },
      shortAppeal('Add a letter from your doctor on what could happen if care stops.'),
      { do: 'Talk to your doctor before the last day', say: 'Ask what can’t safely stop, what could be done another way, and what it costs if you pay yourself. Ask for a good faith estimate and financial help.' },
      shortComplain, otherCoverage,
    ],
    calls: shortCalls,
    letter: refusalLetter('Plan name', 'an appeal under my policy', 'ending'),
    staff: {
      say: ['“Let’s call the company now and get the last covered day in writing.”', '“Let’s plan what happens to your treatment after that day.”'],
      who: [shortWho, estimateWho([surprise])],
      dont: ['Don’t say care will continue during an appeal. No federal rule requires it.', DONT_RIGHTS],
    },
  }),
];

const sharingNo: readonly Sheet[] = [
  no(M, 'before', {
    clock: {
      figure: 'In the guidelines',
      say: 'Any deadline is there. Find it today. Federal law gives you no appeal and no outside review here.',
      staff: 'Any deadline is there. Federal law gives no appeal and no outside review here.',
      rules: [ministry, surprise],
    },
    facts: { title: 'What this is', lines: [ministryBar] },
    steps: [ministryAppeal('Add a letter from your doctor.'), estimateStep, lowerPrice, otherCoverage, ministryComplain],
    calls: ministryCalls,
    letter: refusalLetter('Ministry name', 'a review under your guidelines', 'before'),
    staff: {
      say: ['“The ministry has its own rules for asking again. Let’s find them in your guidelines.”', '“We can give you a price in writing today, and see what discount you qualify for.”'],
      who: [ministryWho, estimateWho([estimate('(a)(2)(xiii)')])],
      dont: [DONT_INSURED, 'Don’t say the ministry has to share this bill. Nothing in federal law makes it.'],
    },
  }),
  no(M, 'after', {
    clock: {
      figure: '$400 over?',
      say: 'If your bill is $400 or more above the good faith estimate you were given, you can dispute it within 120 days of getting it. For the ministry’s no, the deadline is in its guidelines.',
      staff: 'If the bill is $400 or more above the good faith estimate, the patient can dispute it within 120 days of getting it. For the ministry’s no, the deadline is in its guidelines.',
      rules: [dispute, estimate('(a)(2)(xiii)')],
    },
    facts: { title: 'What this is', lines: [ministryBar] },
    steps: [
      { do: 'Talk to the billing office now', say: 'The bill is in your name, whatever the ministry does. Say: “I’m paying this myself. Do you have financial help, a discount or a payment plan?” Ask it to check the bill for mistakes.' },
      bigBill([estimate('(a)(2)(xiii)')]), ministryAppeal('Add the bill and your doctor’s notes.'), ministryComplain,
    ],
    calls: [NO_SURPRISES, ...ministryCalls],
    letter: refusalLetter('Ministry name', 'a review under your guidelines', 'after'),
    staff: {
      say: ['“The ministry may share this bill or not. Let’s see what help we can give you ourselves.”', '“Did you get an estimate from us before the visit? Let’s compare it.”'],
      who: [ministryWho, { ask: 'Disputing the bill', can: 'The patient, if the bill is $400 or more above the good faith estimate, within 120 days of getting it.', rules: [dispute] }],
      dont: [DONT_INSURED, 'Don’t wait for the ministry before you screen them for your discount.'],
    },
  }),
  no(M, 'ending', {
    clock: {
      figure: 'Call today',
      say: 'Ask the ministry what it will share, and up to what date, in writing. No federal rule keeps the money coming while you ask it to look again.',
      staff: 'Ask the ministry what it will share, and up to what date, in writing. No federal rule keeps payments going while it looks again.',
      rules: [ministry],
    },
    facts: { title: 'What this is', lines: [ministryBar] },
    steps: [
      { do: 'Ask why it’s stopping', say: 'Is there a dollar limit, a time limit, or a kind of care it won’t share? Ask which guideline says so.' },
      ministryAppeal('Add a letter from your doctor on what could happen if care stops.'),
      { do: 'Talk to your doctor before the last day', say: 'Ask what can’t safely stop, and what it costs if you pay yourself. Ask for a good faith estimate and financial help.' },
      otherCoverage,
    ],
    calls: ministryCalls,
    letter: refusalLetter('Ministry name', 'a review under your guidelines', 'ending'),
    staff: {
      say: ['“Let’s ask the ministry for its last date in writing.”', '“Let’s plan your treatment so nothing important stops.”'],
      who: [ministryWho, estimateWho([estimate('(a)(2)(xiii)')])],
      dont: [DONT_INSURED, 'Don’t say sharing will continue while the ministry looks again.'],
    },
  }),
];

const shortDoctor = one(S, {
  clock: {
    figure: 'No federal limit',
    say: 'on the wait, and no federal rule that this plan must find you a doctor. You can see any office that will take you, but check what the plan pays first.',
    staff: 'on the wait, and no federal rule that this plan must find a doctor. The patient can see any office that will take them. Check what the plan pays first.',
    rules: [notInsurance],
  },
  steps: [
    { do: 'Ask the company what it pays', say: 'Ask: “Do you have a network? What do you pay outside it? Is this visit covered at all?” Ask for the page of the policy that says so.' },
    { do: 'Call offices and ask for the cash price', say: 'Ask: “When can you see me? What does it cost if I pay myself?”' },
    estimateStep, shortComplain, otherCoverage,
  ],
  calls: shortCalls,
  staff: {
    say: ['“Let’s find out what your plan pays before we book.”', '“Here’s our price, and here’s our discount if you qualify.”'],
    who: [estimateWho([surprise]), { ask: 'A network exception', can: 'Only if the policy offers one. Ask the company.', rules: [notInsurance] }],
    dont: ['Don’t say the plan has to cover an outside doctor.', DONT_BOOK],
  },
});

const sharingDoctor = one(M, {
  clock: {
    figure: 'No network rule',
    say: 'applies here. No federal rule makes the ministry find you a doctor. You can go to any office that will see you, and you pay it yourself.',
    staff: 'applies here. No federal rule makes the ministry find a doctor. The patient can go to any office that will see them, and pays for it.',
    rules: [ministry, surprise],
  },
  steps: [
    { do: 'Call offices as someone paying yourself', say: 'Ask: “When can you see me? What does it cost if I pay myself?”' },
    { do: 'Ask the ministry what it shares', say: 'Ask: “Will you share the cost of this visit? Do I need your yes first? Which offices do you work with?” Get the answer in writing.' },
    estimateStep, otherCoverage,
  ],
  calls: ministryCalls,
  staff: {
    say: ['“You’re free to see anyone. Let’s look for the first opening, and the price.”', '“Ask the ministry in writing if it will share this visit.”'],
    who: [estimateWho([estimate('(a)(2)(xiii)')]), { ask: 'The ministry’s yes', can: 'The member asks. Its guidelines say what it needs from your clinic.', rules: [ministry] }],
    dont: [DONT_INSURED, 'Don’t say the ministry will share the cost until it says so in writing.'],
  },
});

const handover: Step = { do: 'Line up the next doctor', say: 'Ask that your records be sent, and that your medicines don’t run out in between.' };
const payYourself: Step = { do: 'Ask your doctor what it costs to stay', say: 'Say you may pay yourself. Ask for a good faith estimate, financial help, and whether visits can be spread out safely.' };

const shortCare: readonly Sheet[] = [
  change(S, 'left', {
    clock: {
      figure: 'No set days',
      say: 'to keep your doctor. No federal rule makes a short-term plan keep paying after a doctor leaves. The company can still agree, so ask.',
      staff: 'to keep a doctor. No federal rule makes a short-term plan keep paying after a doctor leaves. The company can still agree.',
      rules: [notInsurance, surprise],
    },
    steps: [{ do: 'Ask the company to keep covering this doctor', say: 'Say what the treatment is and when it ends. Ask for the answer in writing. Ask what it pays for a doctor outside its network.' }, payYourself, handover, shortComplain],
    calls: shortCalls,
    letter: continueLetter(LEFT, 'coverage with my doctor until treatment ends'),
    staff: {
      say: ['“The plan doesn’t have to agree, but let’s ask it in writing.”', '“If you stay with us, here’s what it would cost.”'],
      who: [{ ask: 'Keeping the doctor', can: 'The patient asks the company. Send a letter with the diagnosis and the visits planned.', rules: [notInsurance] }, estimateWho([surprise])],
      dont: ['Don’t offer the 90 days that regular plans owe. They don’t apply here.'],
    },
  }),
  change(S, 'changing', {
    clock: {
      figure: 'Read it before you buy',
      say: 'A short-term plan can refuse to cover a health problem you already have, so treatment under way may not be paid for.',
      staff: 'A short-term plan can refuse to cover a health problem the patient already has, so treatment under way may not be paid for.',
      rules: [notInsurance],
    },
    facts: {
      title: 'Before you leave other coverage',
      lines: [
        lossDoor,
        { say: 'Lost other health coverage in the last 60 days, or Medicaid or CHIP in the last 90? You may be able to join a Marketplace plan now instead. It usually doesn’t count if you dropped the coverage yourself or stopped paying. Call 1-800-318-2596 before that time runs out.', rules: [marketplace, enrollWindow] },
      ],
    },
    steps: [
      { do: 'Haven’t switched yet?', say: 'Ask the company: “Will you cover my treatment for ____? My medicines? This doctor?” Get the answers in writing before you pay.' },
      { do: 'Check a Marketplace plan and Medicaid first', say: 'Call HealthCare.gov at 1-800-318-2596. Ask what you’d pay after any help with the cost. Ask your state Medicaid agency if you qualify.' },
      { do: 'Already switched?', say: 'Tell your doctor’s office today. Refill what you can, ask for the price if you pay yourself, and ask for a good faith estimate.' },
      { do: 'Told the treatment isn’t covered?', say: 'Appeal under the policy and call your state insurance department.', link: appeal('short-term-before') },
    ],
    calls: [MARKETPLACE, MEDICAID, STATE_INSURANCE],
    staff: {
      say: ['“Before you switch, let’s ask if the new plan covers what we’re treating you for.”', '“Did you lose other coverage lately? You may have a short time to join a Marketplace plan.”'],
      who: [{ ask: 'Joining a Marketplace plan', can: 'A patient who lost qualifying coverage in the last 60 days (Medicaid or CHIP: 90) may be able to join. Losing a short-term plan doesn’t count.', rules: [marketplace, enrollWindow] }],
      dont: ['Don’t say treatment under way will be covered. Ask the company in writing.', 'Don’t tell them to drop the old plan before the new one answers.'],
    },
  }),
];

const sharingCare: readonly Sheet[] = [
  change(M, 'left', {
    clock: {
      figure: 'Free to stay',
      say: 'with any doctor who will still see you, because a ministry isn’t insurance and you pay the bill yourself. What may change is the price, and what the ministry shares.',
      staff: 'with any doctor who will still see the patient, because a ministry isn’t insurance and they pay the bill themselves. What may change is the price, and what the ministry shares.',
      rules: [ministry, surprise],
    },
    steps: [payYourself, { do: 'Ask the ministry if it will still share', say: 'Ask what it shares for this doctor from now on, and up to what date. Get it in writing.' }, handover],
    calls: ministryCalls,
    letter: 'I am ____, member number ____. Dr. ____ is treating me for ____. My next visit is ____. Please tell me in writing whether you will share the cost of these visits, up to what amount and until what date. If not, tell me which guideline says so and how to ask for a review.',
    staff: {
      say: ['“You can keep coming here. Let’s talk about the price.”', '“Let’s get the ministry’s answer in writing.”'],
      who: [{ ask: 'Staying', can: 'The patient and the clinic decide. The ministry decides only what it shares.', rules: [ministry] }, estimateWho([estimate('(a)(2)(xiii)')])],
      dont: ['Don’t offer the 90 days that health plans owe. They don’t apply here.', DONT_INSURED],
    },
  }),
  change(M, 'changing', {
    clock: {
      figure: 'Ask before you join',
      say: 'No federal rule makes a ministry share the cost of treatment you’ve already started. Get its answer in writing first.',
      staff: 'No federal rule makes a ministry share the cost of treatment already started. The patient needs its answer in writing first.',
      rules: [ministry, surprise],
    },
    steps: [
      { do: 'Haven’t joined yet?', say: 'Ask: “Will you share the cost of my treatment for ____? Is there a wait for a problem I already have? Is there a dollar limit?” Read those pages of the guidelines yourself.' },
      { do: 'Compare it with real insurance', say: 'Call HealthCare.gov at 1-800-318-2596. If you lost other coverage in the last 60 days, or Medicaid or CHIP in the last 90, and didn’t drop it yourself, you may be able to join a plan now. Ask your state Medicaid agency if you qualify.', rules: [marketplace, enrollWindow] },
      { do: 'Already joined?', say: 'Tell your doctor’s office you’ll be paying yourself. Ask for a good faith estimate and financial help before the next visit.' },
      handover,
    ],
    calls: [MARKETPLACE, MEDICAID, { who: 'The ministry', say: 'Ask for its member guidelines' }],
    staff: {
      say: ['“Before you join, let’s ask if the ministry shares the cost of what we’re treating you for.”', '“If you’ve joined, we’ll give you a price in writing for the next visits.”'],
      who: [{ ask: 'Joining a Marketplace plan instead', can: 'A patient who lost qualifying coverage in the last 60 days (Medicaid or CHIP: 90) may be able to join.', rules: [marketplace, enrollWindow] }, estimateWho([estimate('(a)(2)(xiii)')])],
      dont: ['Don’t say treatment under way will be shared.', DONT_INSURED],
    },
  }),
];

const shortEquipment = one(S, {
  clock: {
    figure: 'Ask for a date',
    say: 'No federal rule makes a short-term plan answer by a set day. Ask when it will decide, and what it will pay, in writing.',
    staff: 'No federal rule makes a short-term plan answer by a set day. Ask when it will decide, and what it will pay, in writing.',
    rules: [notInsurance],
  },
  facts: { title: 'Why it may be stuck', lines: [{ say: 'The order may be incomplete, the policy may leave out equipment, or the plan may say you had the health problem before you joined.' }] },
  steps: [
    askSupplier, askDoctorOrder,
    { do: 'Ask the company two things', say: '“Is this item covered under my policy? How much will you pay?” Ask for the page that says so.' },
    { ...estimateStep, say: 'Ask the supplier for the cash price, to buy and to rent. Ask for a “good faith estimate” if you’re paying yourself. It’s due within 3 business days after you ask.' },
    { do: 'If the answer is no', say: 'Appeal under the policy, and call your state insurance department.', link: appeal('short-term-before') },
  ],
  calls: shortCalls,
  staff: {
    say: [SAY_WHO, SAY_WAIT],
    who: [{ ask: 'A faster answer', can: 'Only what the policy offers. Call the company and send the clinical reason.', rules: [notInsurance] }],
    dont: [DONT_DATE, DONT_RIGHTS],
  },
});

const sharingEquipment = one(M, {
  clock: {
    figure: 'You’re the buyer',
    say: 'You order and pay for the item, then ask the ministry to share the cost. No federal rule sets a time for its answer.',
    staff: 'The patient orders and pays for the item, then asks the ministry to share the cost. No federal rule sets a time for its answer.',
    rules: [ministry, surprise],
  },
  steps: [
    { do: 'Ask the ministry before you buy', say: 'Ask: “Will you share the cost of this item? How much? What papers do you need?” Get the answer in writing.' },
    { ...askSupplier, say: 'What is missing, and who must send it? What is the cash price, to buy and to rent? Can I pay over time?' },
    { ...estimateStep, say: 'Ask the supplier for a “good faith estimate.” It’s due within 3 business days after you ask. Compare two or three suppliers.' },
    askDoctorOrder,
    { do: 'If the ministry says no', say: 'Use its own appeal, and ask the supplier and your clinic about lower-cost choices.', link: appeal('sharing-before') },
  ],
  calls: ministryCalls,
  staff: {
    say: ['“Let’s get a cash price from more than one supplier.”', SAY_WAIT],
    who: [{ ask: 'What the ministry needs', can: 'The member asks. Send the order and visit note if the guidelines call for them.', rules: [ministry] }],
    dont: [DONT_INSURED, 'Don’t promise a delivery date, or that the ministry will share the cost.'],
  },
});

const shortRules = one(S, {
  clock: {
    figure: 'The full policy',
    say: 'is what you can hold the company to. Ask for all of it, not the ad or the summary. Most federal health insurance rules don’t apply to it.',
    staff: 'is what the patient can hold the company to. Ask for all of it, not the ad or the summary. Most federal health insurance rules don’t apply to it.',
    rules: [notInsurance],
  },
  facts: {
    title: 'What to look for',
    lines: [
      { say: 'Health problems you already had, and how far back the company looks.' },
      { say: 'Kinds of care it leaves out, and dollar limits.' },
      { say: 'The end date, how to appeal and by when.' },
    ],
  },
  steps: [
    { do: 'Send the words below', say: 'Use mail or the company’s secure website. Keep a copy.' },
    { do: 'Read the exclusions first', say: 'That’s the list of what it won’t pay for. Mark anything you use now.' },
    { do: 'It won’t send the policy, or it’s not what you were sold?', say: 'Call your state insurance department. Save the ad, the emails and the name of the person who sold it.', link: { href: 'https://content.naic.org/state-insurance-departments', label: 'Find yours' } },
    otherCoverage,
  ],
  calls: [{ who: 'The company', say: 'The number on your card' }, STATE_INSURANCE, MARKETPLACE],
  letter: rulesLetter('The full policy for [dates], with every rider and exclusion.', 'How to appeal, and the deadline.'),
  staff: {
    say: ['“Let’s ask for the whole policy. The summary leaves things out.”'],
    who: [{ ask: 'The policy', can: 'The patient asks the company. Your clinic can call to check benefits before a visit.', rules: [notInsurance] }],
    dont: ['Don’t assume it covers free preventive care, drugs or maternity care. Check the policy.', DONT_RIGHTS],
  },
});

const sharingRules = one(M, {
  clock: {
    figure: 'The guidelines',
    say: 'are the ministry’s rules on what members share. They aren’t an insurance policy, and federal insurance rules don’t apply. Ask for the full, current copy.',
    staff: 'are the ministry’s rules on what members share. They aren’t an insurance policy, and federal insurance rules don’t apply. Ask for the full, current copy.',
    rules: [ministry, surprise],
  },
  facts: {
    title: 'What to look for',
    lines: [
      { say: 'Health problems you already had, and how long before they’re shared.' },
      { say: 'What is never shared, and dollar limits.' },
      { say: 'What you pay before sharing starts, and how to ask for a review.' },
    ],
  },
  steps: [
    { do: 'Send the words below', say: 'Use mail or the ministry’s website. Keep a copy, with the date.' },
    { do: 'Ask about your own care', say: 'Name your condition, medicines and doctor. Ask what would be shared, in writing. A phone answer won’t help you later.' },
    ministryComplain, otherCoverage,
  ],
  calls: ministryCalls,
  letter: `My name is [name]. My member number is [number]. Please send me in writing:
1. Your full member guidelines for [year], with any changes.
2. What you share, and do not share, for [condition, item or service].
3. Any dollar limit or waiting time that applies to me.
4. How to ask for a review if you say no, and the deadline.

My address is [address].

[Signature and date]`,
  staff: {
    say: ['“Let’s ask the ministry for its guidelines, and what they say about your treatment.”'],
    who: [{ ask: 'The guidelines', can: 'The member asks the ministry.', rules: [ministry] }],
    dont: [DONT_INSURED, 'Don’t read the guidelines as a promise to pay.'],
  },
});

/* ========== Original Medicare and a Medigap policy ========== */
const MG = 'medigap';
const follows: Fact = { say: 'Medigap pays part of what you owe after Original Medicare pays. It follows what Medicare decides.', rules: [medigap('(c)(3)'), guide] };
const waiting: Fact = { say: 'A new policy can sometimes hold back its share for a health problem you already had, for up to 6 months. It can’t if you bought it with a guaranteed right, or had 6 months of other coverage with no break longer than 63 days. Medicare still pays its part.', rules: [guide] };
const select: Fact = { say: 'A Medicare SELECT policy has its own network. Outside it, except in an emergency, you may owe some or all of what the policy would have paid.', rules: [guide] };
const medigapPhone: Call = { who: 'Your Medigap company', say: 'The number on your Medigap card' };
const askMedigap: Step = { do: 'Get the company’s no in writing', say: 'Ask which words in your policy it’s using, and how to appeal and by when. The policy and your state’s law set those steps.' };
const medigapComplain: Step = { do: 'Company still says no?', say: 'Complain to your state insurance department. A free Medicare counselor (SHIP) can help you write it.', link: { href: 'https://content.naic.org/state-insurance-departments', label: 'Find yours' } };
const medigapCalls: readonly Call[] = [MEDICARE, SHIP, medigapPhone, STATE_INSURANCE];
const medigapAct: Who = { ask: 'Dealing with the Medigap company', can: 'The patient, or someone they authorize on the company’s own form.' };
const medicareAct: Who = { ask: 'Appealing to Medicare for the patient', can: 'Someone the patient names on form CMS-1696.', rules: [form1696, medicareAppeal('910', '(c)')] };

const medigapNo: readonly Sheet[] = [
  no(MG, 'before', {
    clock: {
      figure: 'Medicare goes first',
      say: 'Medigap pays its share only after Medicare does. So a no to care you still need usually comes from Medicare.',
      staff: 'Medigap pays its share only after Medicare does. So a no to care the patient still needs usually comes from Medicare.',
      rules: [medigap('(c)(3)'), guide],
    },
    facts: { title: 'When the Medigap company can say no', lines: [waiting, select] },
    steps: [
      { do: 'See who sent the letter', say: 'Medicare, the supplier or hospital, or your Medigap company? That decides what you do next.' },
      { do: 'Medicare said no?', say: 'Follow the Original Medicare steps. The supplier or hospital may be able to fix the request and send it again.', link: appeal('medicare-before', 'Open the Original Medicare steps') },
      { do: 'Medicare drug plan said no?', say: 'Go back and pick “Medicare drug coverage.” Your drug plan has its own appeal.' },
      { ...askMedigap, do: 'The Medigap company said no?' }, medigapComplain,
    ],
    calls: medigapCalls,
    staff: {
      say: ['“Let’s see who said no. If it’s Medicare, the Medigap company can’t change that.”', '“If Medicare pays, your Medigap policy pays its share after.”'],
      who: [medicareAct, medigapAct],
      dont: ['Don’t send a Medicare refusal to the Medigap company to appeal. It follows Medicare.'],
    },
  }),
  no(MG, 'after', {
    clock: {
      figure: '120 days',
      say: 'to appeal if Medicare said no, from the day you get its notice. If only the Medigap company said no, your policy sets the time.',
      staff: 'to appeal if Medicare said no, from the day the patient gets its notice. If only the Medigap company said no, the policy sets the time.',
      rules: [medicareAppeal('942', '(a)')],
    },
    facts: { title: 'How it works', lines: [follows, waiting] },
    steps: [
      { do: 'Read your Medicare Summary Notice', say: 'Find this visit. Did Medicare pay, or say no?' },
      { do: 'Medicare said no?', say: 'Appeal to Medicare. If it changes its mind, send the new notice to your Medigap company.', link: appeal('medicare-after', 'How to appeal to Medicare') },
      { do: 'Medicare paid, but Medigap didn’t?', say: 'Call the company: “Did you get this claim from Medicare? What did you decide, and why?” If it never got the claim, send it the Medicare notice and the bill.', rules: [medigap('(c)(3)'), guide] },
      askMedigap, medigapComplain,
    ],
    calls: medigapCalls,
    letter: `To: [Medigap company]

My name is ________. My policy number is ________.
Medicare paid its part of this claim: ________ (service), on ________ (date of care). You have not paid your part. A copy of my Medicare Summary Notice is enclosed.
Please pay your share, or tell me in writing why not, which words in my policy you are using, and how and by when to appeal.

You can reach me at ________.

Signature and date: ________`,
    staff: {
      say: ['“Let’s look at the Medicare notice first. Did Medicare pay?”', '“If Medicare paid, we’ll check that the claim went on to your Medigap company.”'],
      who: [
        { ask: 'Claims passed on by Medicare', can: 'For a participating provider, the Medigap company must take Medicare’s notice as the claim and pay the provider directly.', rules: [medigap('(c)(3)'), page('NAIC Model 651, section 13', 'https://content.naic.org/sites/default/files/model-law-651.pdf')] },
        medicareAct, medigapAct,
      ],
      dont: ['Don’t bill the patient for the Medigap share before you check that the claim went across.', 'Don’t send a Medicare refusal to the Medigap company to appeal.'],
    },
  }),
  no(MG, 'ending', {
    clock: {
      figure: 'Call today',
      say: 'Your deadline may be today or noon tomorrow. Stopping care is Medicare’s side, not your Medigap company’s. Follow the Original Medicare steps now.',
      staff: 'The deadline may be today or noon tomorrow. Stopping care is Medicare’s side, not the Medigap company’s. Now follow the steps for Original Medicare.',
      rules: [medicareAppeal('1206', '(b)(1)'), medicareAppeal('1202', '(b)(1)')],
    },
    steps: [
      { do: 'Find the notice', say: 'The hospital, nursing facility, home health agency or hospice should give you one. It names the reviewer to call. No notice? Call Medicare at 1-800-633-4227.' },
      { do: 'Call the reviewer, not the Medigap company', say: 'Say: “I want a fast appeal.” The Original Medicare steps give the deadline for each kind of care.', link: appeal('medicare-ending', 'Open the Original Medicare steps') },
      { do: 'Afterward, tell your Medigap company', say: 'If Medicare keeps paying, Medigap should keep paying its share. If it doesn’t, ask for the reason in writing.', rules: [follows.rules![0]!, guide] },
    ],
    calls: [MEDICARE, SHIP, medigapPhone],
    staff: {
      say: ['“This deadline is very short. Let’s make the call together now.”', '“Your Medigap company can’t stop this. The reviewer on the notice can.”'],
      who: [{ ask: 'Fast appeal', can: 'The patient or their representative, by phone or in writing.', rules: [medicareAppeal('1206', '(b)(1)'), medicareAppeal('1202', '(b)')] }],
      dont: ['Don’t let it wait for a call back. In the hospital, the cut-off is the day they’re due to go home. For other care, it’s noon the day after the notice.', 'Don’t call the Medigap company first.'],
    },
  }),
];

const medigapDoctor = one(MG, {
  clock: {
    figure: 'No network',
    say: 'with Original Medicare and most Medigap policies. You can see any doctor in the country who takes Medicare and agrees to see you.',
    staff: 'with Original Medicare and most Medigap policies. The patient can see any doctor in the country who takes Medicare and agrees to see them.',
    rules: [anyDoctor, guide],
  },
  facts: { title: 'The one exception', lines: [select, { say: 'Medicare still pays its share with a SELECT policy, whichever doctor you choose.', rules: [guide] }] },
  steps: [
    { do: 'Call more offices', say: 'Ask: “Do you take Medicare? Are you taking new patients? When can you see me?” Try offices farther away too. Your coverage goes with you.' },
    { do: 'Have a SELECT policy?', say: 'Look for the word “SELECT” on it. If it’s there, ask the company who in its network can see you soon, and what you’d owe outside it.' },
    { do: 'Ask your doctor for help', say: 'Ask if a video visit or another kind of doctor would work, and what to do if you get worse.' },
    { do: 'Ask for free advice', say: 'A Medicare counselor in your state can help you look.' },
  ],
  calls: [MEDICARE, SHIP],
  staff: {
    say: ['“You can see anyone who takes Medicare. Let’s call more offices.”', '“If you get worse while you wait, here’s what to do.”'],
    who: [{ ask: 'A network exception', can: 'None is needed, except with a Medicare SELECT policy. Then the patient asks the company.', rules: [anyDoctor, guide] }],
    dont: ['Don’t say every doctor takes Medicare. Ask the office.'],
  },
});

const medigapCare: readonly Sheet[] = [
  change(MG, 'left', {
    clock: {
      figure: 'Your policy stays',
      say: 'when you change doctors. Most Medigap policies have no network. If your doctor stops taking Medicare, though, Medigap won’t pay for those visits either.',
      staff: 'when the patient changes doctors. Most Medigap policies have no network. If a doctor stops taking Medicare, Medigap won’t pay for those visits either.',
      rules: [guide, medigap('(c)(3)')],
    },
    steps: [
      { do: 'Ask what is changing', say: 'Is your doctor moving, retiring, no longer taking Medicare, or leaving a Medicare SELECT network? Ask what you’d pay to keep seeing them.' },
      { ...handover, say: `Any doctor who takes Medicare will do. ${handover.say}` },
      { do: 'Have a SELECT policy?', say: 'Ask the company for another doctor in its network, and what you’d owe if you stay with yours. Medicare still pays its share.', rules: [guide] },
      { do: 'Ask for free advice', say: 'A Medicare counselor in your state can help.' },
    ],
    calls: [MEDICARE, SHIP, medigapPhone],
    staff: {
      say: ['“Your Medigap policy goes with you to the next doctor.”', '“Let’s find your next doctor before your last visit here.”'],
      who: [{ ask: 'Moving to a new doctor', can: 'The patient picks any provider who takes Medicare. Help with records, referrals and refills.', rules: [anyDoctor] }],
      dont: ['Don’t tell the patient Medicare will make the doctor stay.', 'Don’t suggest dropping the policy. It can be hard to buy another.'],
    },
  }),
  change(MG, 'changing', {
    clock: {
      figure: '63 days',
      say: 'at most, after many kinds of coverage end, to buy certain Medigap policies with no health questions. Apply before the old coverage ends if you can.',
      staff: 'at most, after many kinds of coverage end, to buy certain Medigap policies with no health questions. The patient can often apply before the old coverage ends.',
      rules: [medigap('(s)(3)'), guide],
    },
    facts: {
      title: 'When you have a right to buy',
      lines: [
        { say: 'In the 6 months that start when you’re 65 or older and have Part B. This comes once.', rules: [medigap('(s)(2)'), guide] },
        { say: 'When your Medicare Advantage plan leaves Medicare or your area, its network has a significant change and you go to Original Medicare, you move out of its area, a job or retiree plan that pays after Medicare ends, or your Medigap company goes bankrupt.', rules: [medigap('(s)(3)'), guide] },
        { say: 'When you tried Medicare Advantage for the first time and leave within the first year, in many cases.', rules: [guide] },
        { say: 'Under 65? Your state decides. Ask your Medicare counselor (SHIP).', rules: [guide] },
      ],
    },
    steps: [
      { do: 'Don’t drop anything yet', say: 'Get the new policy’s yes in writing first. Outside these times, a company may turn you down or charge more because of your health, unless your state says it can’t.', rules: [guide] },
      { do: 'Keep every letter and envelope', say: 'You may have to show when and why your old coverage ended.', rules: [guide] },
      { do: 'Call your Medicare counselor', say: 'Ask: “Do I have a guaranteed right to buy a Medigap policy? Until what date?” The help is free.' },
      { do: 'Ask about care under way', say: 'Ask your doctors if they take Medicare. Ask the company if it will hold back payment for a health problem you already have. With a guaranteed right after losing coverage, it can’t.', rules: [guide] },
      { do: 'Turned down?', say: 'If you think you had the right to buy, call your state insurance department.', rules: [guide], link: { href: 'https://content.naic.org/state-insurance-departments', label: 'Find yours' } },
    ],
    calls: [SHIP, MEDICARE, STATE_INSURANCE],
    staff: {
      say: ['“Keep the letter that says your coverage is ending, and the envelope. You may need both.”', '“Let’s call a Medicare counselor before you cancel anything.”'],
      who: [{ ask: 'Buying a policy', can: 'The patient applies to the company, with proof of when the old coverage ended.', rules: [guide] }],
      dont: ['Don’t tell a patient they can switch Medigap policies at any time. Their health may count against them.', 'Don’t advise on which policy to buy. Send them to SHIP.'],
    },
  }),
];

const medigapEquipment = one(MG, {
  clock: {
    figure: 'Medicare decides',
    say: 'whether equipment is covered. Medigap pays its share after that. So the holdup is usually with the supplier, the order or Medicare.',
    staff: 'whether equipment is covered. Medigap pays its share after that. Look at the supplier, the order and Medicare first.',
    rules: [medigap('(c)(3)'), guide],
  },
  steps: [
    { do: 'Follow the Original Medicare steps', say: 'They say what Medicare needs, how long approval takes and what to ask the supplier.', link: { href: '/patients/equipment-stuck/#medicare', label: 'Open the Original Medicare steps' } },
    { do: 'Ask the supplier two things', say: '“Are you enrolled in Medicare, and do you accept its price (‘assignment’)? Will the claim go on to my Medigap company?”' },
    askDoctorOrder,
    { do: 'Medicare paid, but Medigap didn’t?', say: 'Call the company, then ask for its reason in writing.', link: appeal('medigap-after', 'What to do') },
  ],
  calls: [MEDICARE, medigapPhone, SHIP],
  staff: {
    say: ['“Your Medigap company isn’t the holdup. Let’s check the order and the supplier.”', SAY_WAIT],
    who: [{ ask: 'Approval', can: 'The supplier asks Medicare, for the items that need it. Nobody asks the Medigap company.', rules: [cfr(42, 414, '234', '(c), (d)')] }],
    dont: [DONT_DATE, 'Don’t ask the Medigap company to approve equipment. It follows Medicare.'],
  },
});

const medigapRules = one(MG, {
  clock: {
    figure: '30 days',
    say: 'to look over a new Medigap policy. Send it back in that time and you get your money back. Keep your old policy until you decide.',
    staff: 'for the patient to look over a new Medigap policy and send it back for a refund. They should keep the old one until they decide.',
    rules: [guide, page('NAIC Model 651, right to return', 'https://content.naic.org/sites/default/files/model-law-651.pdf')],
  },
  facts: {
    title: 'Two sets of rules',
    lines: [
      { say: 'What’s covered: Medicare’s rules, which are public.', rules: [guide] },
      { say: 'What share Medigap pays, and when: your policy.' },
      waiting, select,
    ],
  },
  steps: [
    { do: 'Look up the care on Medicare.gov', say: 'If Medicare covers it, your policy pays the share it promises.', link: { href: 'https://www.medicare.gov/coverage', label: 'Medicare.gov coverage' } },
    { do: 'Ask the company for your full policy', say: 'Send the words below. Look for your plan’s letter (like G), the word “SELECT,” and any wait for health problems you already had.' },
    { do: 'Got a new policy?', say: 'For the month you have both, you pay for both. Cancel the old one only when you’re sure.', rules: [guide] },
    { do: 'Something doesn’t match what you were told?', say: 'Call your Medicare counselor, then your state insurance department.' },
  ],
  calls: [medigapPhone, SHIP, STATE_INSURANCE],
  letter: `My name is [name]. My policy number is [number]. Please send me in writing:
1. A full copy of my Medigap policy, with any changes.
2. Any waiting period for health problems I already had, and the date it ends.
3. Whether this is a Medicare SELECT policy and, if so, its network.
4. How to appeal if you don’t pay, and the deadline.

My address is [address].

[Signature and date]`,
  staff: {
    say: ['“Medicare’s rules say what’s covered. Your policy says what share it pays.”'],
    who: [{ ask: 'The policy', can: 'The patient asks the company, or someone they authorize on its form.' }],
    dont: ['Don’t look for an approval list from the Medigap company. Medicare’s rules decide.'],
  },
});

export const JOB_AND_OTHER: Family = {
  'insurer-says-no': [...governmentNo, ...federalNo, ...churchNo, ...shortNo, ...sharingNo, ...medigapNo],
  'no-doctor-in-time': [governmentDoctor, federalDoctor, churchDoctor, shortDoctor, sharingDoctor, medigapDoctor],
  'care-interrupted': [...governmentCare, ...federalCare, ...churchCare, ...shortCare, ...sharingCare, ...medigapCare],
  'equipment-stuck': [governmentEquipment, federalEquipment, churchEquipment, shortEquipment, sharingEquipment, medigapEquipment],
  'plan-rules': [governmentRules, federalRules, churchRules, shortRules, sharingRules, medigapRules],
};
