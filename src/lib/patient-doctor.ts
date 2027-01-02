/** "No doctor in your plan can see you soon enough": every word and source of the patient page and the staff page. */
import { moreSheets } from './coverage';
import { everyKind } from './coverage/kinds';
import { ADVANTAGE, GOVERNMENT_JOB, INSURED, LABOR, MEDICAID, MEDICAID_PLAN, MEDICAID_STATE, MEDICARE, ORIGINAL, OTHER, SELF_FUNDED, SHIP, STATE_INSURANCE, appeal, cfr, insurer, job, ma, mco, page, unsureSheet, state, usc } from './patient-sources';
import type { Call, Choice, Fact, Rule, Section, Sheet, Step, Who } from './patient-types';

const qhp: Rule = cfr(45, 156, '230', '(a)(1)(ii)');
const waitGuide: Rule = page('CMS, appointment wait times', 'https://www.cms.gov/files/document/awt-sss-tech-guide-qhp-ffe-508.pdf');
const ombudsman: Rule = page('Medicare.gov, the Medicare Ombudsman', 'https://www.medicare.gov/basics/your-medicare-rights/get-help-with-your-rights-protections');
/** Free preventive care outside the network: the rule for an insurer's policy, and the one for a job plan. */
const preventiveInsurer: Rule = cfr(45, 147, '130', '(a)(3)(ii)');
const preventive: Rule = cfr(29, 2590, '715-2713', '(a)(3)');

const askPlan: Step = { do: 'Ask your plan who can see you', say: 'Call the number on your card. Ask who in the network can see you, in person or by video, and when. Write down the date, the answer and who you spoke to.' };
const askOffice: Step = { do: 'Find an outside office that will say yes', say: 'Ask: “Would you see me if my plan approves? Will you accept its payment, or agree on a price?”' };
const askWriting = (rules: readonly Rule[]): Step => ({ do: 'Ask your plan in writing', say: 'Ask for a “network exception” (outside care at your in-network price) and a one-time price agreement with that office. If waiting could seriously harm you, ask for a fast decision. Your doctor’s office may be able to help.', rules });
const getYes: Step = { do: 'Get the yes and the price in writing', say: 'If care can wait, have both on paper before you go. Otherwise you could owe the whole bill.' };
const nobody = (sheet: string, more: string, rules: readonly Rule[]): Step => ({
  do: 'Nobody will take you?',
  say: `Ask the plan in writing to find someone. If it says no or answers late, appeal. ${more}Complaining can press the plan, but it can’t make a doctor see you. Sometimes there’s no good answer.`,
  rules,
  link: appeal(sheet),
});

const letter = 'I am ____, member number ____. I need ____ by ____. These network offices can’t see me in time: ____. Please [name an office that has agreed to see me and take your payment / approve ____, which has agreed]. Confirm the price and my in-network cost in writing. [This is urgent.] If you say no, send the reason and how to appeal.';

const askStaff: Who = { ask: 'A network exception', can: 'The patient, or someone they authorize. The plan may check that they did.', rules: [job('(b)(4)')] };
const askStaffFast: Who = { ask: 'If it’s urgent', can: 'A health care professional who knows the patient’s condition can ask for them.', rules: [job('(b)(4)')] };
const DONT_PROMISE = 'Don’t promise the plan will approve an outside doctor.';
const DONT_OFFICE = 'Don’t say an outside office has to see them.';
const DONT_BOOK = 'Don’t book outside the network without saying they could owe the whole bill.';
const SAY_ASK = '“Let’s ask your plan who can see you, and when. I’ll write it down.”';
const SAY_HELP = '“We can call an outside office with you and ask if they’ll take your plan.”';

const exceptions = (free: readonly Rule[]): readonly Fact[] => [
  { say: 'One exception: if your plan or its directory wrongly said a doctor was in network, covered care costs only your in-network share.', rules: [usc(42, '300gg-115', '(b)'), usc(29, '1185i', '(b)')] },
  { say: 'Another: if no network doctor can give a preventive service that should be free, it must be free outside the network. Some older plans are exempt.', rules: free },
];

const privateSheet = (c: Choice, lines: readonly Fact[], calls: readonly Call[]): Sheet => ({
  id: c.id,
  picks: [c.id],
  which: `${c.name}.`,
  staffWhich: `${c.staffName ?? c.name}.`,
  clock: {
    figure: '15 days',
    say: 'for your plan to answer, if it has to approve the care first and you follow its steps. It can take 30 if it tells you why. Urgent: 72 hours. Missing information can add time. Only asking if a doctor is in network? It must answer in writing within 1 business day of your call.',
    staff: 'for the plan to answer a request it must approve first. It can take 30 if it says why. Urgent: 72 hours. Missing information can add time.',
    rules: [job('(f)(2)(i), (f)(2)(iii)(A), (f)(4)'), insurer, usc(42, '300gg-115', '(a)(3)'), usc(29, '1185i', '(a)(3)')],
  },
  facts: { title: 'What your plan owes you', lines },
  steps: [askPlan, askOffice, askWriting([job('(f)(2)(i), (b)(4)')]), getYes, nobody('private-before', 'You can also complain to the plan, then to the agency under “Who can help.” ', [job('(f)(2)')])],
  calls,
  letter,
  staff: { say: [SAY_ASK, SAY_HELP], who: [askStaffFast, askStaff], dont: [DONT_PROMISE, DONT_OFFICE, DONT_BOOK] },
});

const sheets: readonly Sheet[] = [
  privateSheet(INSURED, [
    { say: 'HealthCare.gov plans must meet these waits at least 9 times in 10: 10 business days for mental health or addiction care, 15 for a routine primary care visit, 30 for a specialist. A state that reviews networks itself sets its own test, so ask your state insurance department.', rules: [cfr(45, 156, '230', '(a)(2)(i)(B)'), cfr(45, 155, '1050', '(d)'), waitGuide] },
    { say: 'Waiting longer? Ask the plan to cover an outside doctor. Federal law doesn’t force it to for a long wait, but your state may: call your state insurance department.', rules: [qhp] },
    ...exceptions([preventiveInsurer, preventive]),
  ], [STATE_INSURANCE, LABOR, GOVERNMENT_JOB]),
  privateSheet(SELF_FUNDED, [
    { say: 'Federal law sets no wait or distance limit for this kind of plan. Ask HR for its rules on outside care. A private job plan’s summary has to describe them.', rules: [cfr(29, 2520, '102-3', '(j)(3)')] },
    { say: 'It can’t run its mental health or addiction network by stricter rules than its medical one. Think it does? Call the U.S. Labor Department.', rules: [cfr(29, 2590, '712', '(c)(4)(ii)')] },
    ...exceptions([preventive]),
  ], [LABOR, GOVERNMENT_JOB]),
  {
    id: 'medicare-advantage', picks: ['medicare-advantage'], which: 'Medicare Advantage.', staffWhich: 'Medicare Advantage.',
    clock: {
      figure: '7 days',
      say: 'for your plan to answer, if the care needs approval first. For other requests, 14 days. Urgent: 72 hours. It can add 14 days to any of these.',
      staff: 'for the plan to answer, if the care needs approval first. For other requests, 14 days. Urgent: 72 hours. It can add 14 days to any of these.',
      rules: [ma('568', '(b)(1), (b)(2)'), ma('572', '(a)(1), (b)(1)')],
    },
    facts: {
      title: 'What your plan owes you',
      lines: [
        { say: 'HMOs, PPOs and most other plans must arrange and cover outside care, at your in-network cost, if the network can’t meet your medical need.', rules: [ma('112', '(a)(1)(iii)')] },
        { say: 'Its network must also put many kinds of specialists within set travel limits of most people in your county. None close enough to you? Ask it to cover one outside, and call 1-800-MEDICARE.', rules: [ma('116')] },
        { say: 'An office that sees you generally can’t collect more than under Original Medicare, but it can say no to seeing you.', rules: [ma('214', '(a)')] },
        { say: 'Plans generally can’t pay a doctor who has opted out of Medicare.', rules: [ma('220')] },
      ],
    },
    steps: [askPlan, askOffice, askWriting([ma('568', '(a)'), ma('570', '(a), (b)')]), getYes, nobody('medicare-advantage-before', 'You can also complain to the plan, then call 1-800-MEDICARE. ', [ma('566', '(b)(3), (b)(5)')])],
    calls: [MEDICARE, SHIP],
    letter,
    staff: {
      say: [SAY_ASK, SAY_HELP],
      who: [
        { ask: 'Asking the plan to cover it', can: 'The patient, their representative, or a provider who furnishes or means to furnish the care.', rules: [ma('566', '(c)(1)')] },
        { ask: 'Fast decision', can: 'The patient or a physician, by phone or in writing. If a physician says waiting could seriously harm the patient, the plan must go fast.', rules: [ma('570', '(a), (b), (c)(2)(ii)')] },
        { ask: 'No answer in time', can: 'It counts as a no, and can be appealed.', rules: [ma('568', '(f)')] },
        { ask: 'Waits the plan’s network must meet', can: 'Primary care and behavioral health: urgent at once; 7 business days if care is needed, 30 routine. Specialists have no wait limit, but the network must meet travel time and distance limits for them.', rules: [ma('112', '(a)(6)(i)'), ma('116')] },
      ],
      dont: [DONT_PROMISE, DONT_OFFICE, DONT_BOOK],
    },
  },
  {
    id: 'medicare', picks: ['medicare'], which: 'Original Medicare.', staffWhich: 'Original Medicare.',
    clock: {
      figure: 'No network',
      say: 'and no plan to ask. You can see anyone who takes Medicare and agrees to see you.',
      staff: 'and no plan to ask. The patient can see anyone who takes Medicare and agrees to see them.',
      rules: [usc(42, '1395a', '(a)')],
    },
    facts: { title: 'What you’re owed', lines: [{ say: 'Medicare sets no limit on waits, and it doesn’t have to find you a doctor. It does have to hear your complaint.', rules: [usc(42, '1395a', '(a)'), ombudsman] }] },
    steps: [
      { do: 'Call more offices', say: 'Ask: “Do you take Medicare? Are you taking new patients? When can you see me?” Try offices farther away too.' },
      { do: 'Ask your doctor for help', say: 'Ask if a video visit or another kind of doctor would work, and what to do if you get worse.' },
      { do: 'Ask for free advice', say: 'A Medicare counselor in your state can help you look.' },
      { do: 'Still stuck?', say: 'Call 1-800-MEDICARE and ask them to send your complaint to the Medicare Ombudsman.', rules: [ombudsman] },
    ],
    calls: [MEDICARE, SHIP],
    staff: {
      say: ['“Medicare has no network, so there’s no exception to ask for. Let’s call more offices.”', '“If you get worse while you wait, here’s what to do.”'],
      who: [{ ask: 'A network exception', can: 'There’s none to ask for. Help with calls and a referral instead.', rules: [usc(42, '1395a', '(a)')] }],
      dont: ['Don’t send the patient to appeal a long wait. A wait isn’t a Medicare decision that can be appealed.'],
    },
  },
  {
    id: 'medicaid-plan', picks: ['medicaid-plan'], which: 'Medicaid through a health plan.', staffWhich: 'Medicaid through a health plan.',
    clock: {
      figure: '7 days',
      say: 'at most for your plan to answer, after it gets your request. Urgent: 72 hours. It can add 14 days to either.',
      staff: 'at most for the plan to answer, after it gets the request. Urgent: 72 hours. It can add 14 days to either.',
      rules: [mco('210', '(d)(1), (d)(2)')],
    },
    facts: {
      title: 'What your plan owes you',
      lines: [
        { say: 'If the network can’t provide covered care you need, the plan must cover it outside, on time, at no extra cost to you. An outside office can still say no.', rules: [mco('206', '(b)(4), (b)(5)')] },
        { say: 'If care is later than your state allows, you can appeal that too.', rules: [mco('400', '(b)(4)')] },
        { say: 'Ask about rides to care that is farther away.', rules: [state('53', '(a)')] },
      ],
    },
    steps: [askPlan, askOffice, askWriting([mco('210', '(d)(2)')]), getYes, nobody('medicaid-plan-before', 'You can also complain to the plan, then to your state Medicaid agency. ', [mco('400', '(b)')])],
    calls: [MEDICAID],
    letter,
    staff: {
      say: [SAY_ASK, '“If the network can’t get you in, the plan has to cover care outside it. We can ask.”'],
      who: [
        { ask: 'Asking for the care', can: 'The provider or the patient.', rules: [mco('210', '(c), (d)')] },
        { ask: 'Appeal', can: 'The patient. Your clinic can too, if state law allows it and the patient agrees in writing.', rules: [mco('402', '(c)(1)(ii)')] },
        { ask: 'No answer in time', can: 'It counts as a no, and can be appealed.', rules: [mco('404', '(c)(5)')] },
      ],
      dont: [DONT_PROMISE, DONT_OFFICE],
    },
  },
  {
    id: 'medicaid-state', picks: ['medicaid-state'], which: 'Medicaid run by the state.', staffWhich: 'Medicaid run by the state.',
    clock: {
      figure: '7 days',
      say: 'for the state to answer, if the care needs approval first. It can add 14. Urgent: 72 hours.',
      staff: 'for the state to answer, if the care needs approval first. It can add 14. Urgent: 72 hours.',
      rules: [cfr(42, 440, '230', '(e)(1)')],
    },
    facts: {
      title: 'What you’re owed',
      lines: [
        { say: 'Usually there’s no network. You can see anyone who takes your state’s Medicaid and agrees to see you. Some states limit this.', rules: [state('51', '(b)(1), (c)')] },
        { say: 'Federal law says Medicaid care must come with reasonable promptness. If your agency doesn’t act on your request, you can ask for a hearing.', rules: [usc(42, '1396a', '(a)(8)'), state('220', '(a)(1)')] },
        { say: 'Under 21? Ask for help making appointments.', rules: [cfr(42, 441, '62', '(b)')] },
        { say: 'Ask about rides at any age.', rules: [state('53', '(a)')] },
      ],
    },
    steps: [
      { do: 'Call more offices', say: 'Ask: “Do you take my state’s Medicaid? Are you taking new patients? When can you see me?”' },
      { do: 'Call your Medicaid agency', say: 'Tell it in writing that you can’t get an appointment, and ask for help and a ride to an office farther away. If it doesn’t act, ask for a fair hearing.', rules: [state('220', '(a)(1)'), state('53', '(a)')] },
      { do: 'Does the care need approval?', say: 'Ask your doctor to send the request. If the answer is no, you can ask for a hearing.', rules: [state('220', '(a)')], link: appeal('medicaid-state-before', 'How to ask for a hearing') },
    ],
    calls: [MEDICAID],
    staff: {
      say: ['“Let’s call offices and the Medicaid agency together.”', '“Do you need a ride? We can ask about one.”'],
      who: [
        { ask: 'Help getting there', can: 'The state Medicaid agency has to see to necessary rides.', rules: [state('53', '(a)')] },
        { ask: 'Patient under 21', can: 'Ask the agency for help with scheduling as well as rides.', rules: [cfr(42, 441, '62')] },
        { ask: 'Care in another state', can: 'The state pays if it finds, on medical advice, that the care is more readily available there. Ask before the visit.', rules: [state('52', '(b)(3)')] },
      ],
      dont: [DONT_OFFICE, 'Don’t promise the state will book the visit. Do tell the patient about the promptness rule and the hearing.'],
    },
  },
  unsureSheet('other', ['other'], { which: 'Not sure what you have.', staffWhich: 'Not sure what they have.' }, 'Ask who can see you and when, whether it will cover a doctor outside its network, and how to ask.'),
];

export const DOCTOR: Section = {
  slug: 'no-doctor-in-time',
  title: 'No doctor in your plan can see you soon enough',
  staffTitle: 'When no doctor in the plan can see a patient in time',
  description: 'What to do when your health plan has no doctor who can see you soon enough: how long the plan has to answer, what to ask and who to call.',
  staffDescription: 'For clinic staff: what to say when no network doctor can see a patient in time, who may ask for an exception, and a sheet to print.',
  lead: 'Your plan may agree to pay a doctor outside its network (the doctors it has contracts with). Pick your coverage to see what to do.',
  staffLead: 'What to say, who may ask, and a sheet to hand over. Start with the plan and the care the patient needs.',
  urgent: { strong: 'Emergency? Call 911 or go to the nearest emergency room.', rest: 'Don’t wait for your plan. Getting worse? Call your doctor today.' },
  warning: 'Outside an emergency room, an office usually doesn’t have to see you or take your plan’s payment. Find a willing office first.',
  questions: [{ legend: 'What’s your coverage?', staffLegend: 'What’s their coverage?', choices: everyKind([INSURED, SELF_FUNDED, ADVANTAGE, ORIGINAL, MEDICAID_PLAN, MEDICAID_STATE, OTHER]) }],
  sheets: [...sheets, ...moreSheets('no-doctor-in-time')],
  leave: ['Write down each office called, the date, and its first opening.', 'Agree who sends the request, and when you’ll check on it.', 'Tell them what to do if they get worse.', 'Give them a name and number to call here.'],
  hard: [],
};
