/** "Your plan or your doctor changed in the middle of treatment": every word and source of both pages. */
import { ADVANTAGE, GOVERNMENT_JOB, INSURED, LABOR, MEDICAID, MEDICAID_PLAN, MEDICAID_STATE, MEDICARE, ORIGINAL, OTHER, SELF_FUNDED, SHIP, STATE_INSURANCE, appeal, cfr, ma, mco, otherSheet, state, usc } from './patient-sources';
import type { Call, Choice, Rule, Section, Sheet, Staff, Step, Who } from './patient-types';

const NOT_COVERED = 'military, veterans’ or federal employee coverage, short-term plans, the Children’s Health Insurance Program, or one plan for both Medicare and Medicaid.';

/** The continuing care law for insurers and job plans, and the same law for job plans in the labor title. */
const care = (at: string): Rule => usc(42, '300gg-113', at);
const careJob: Rule = usc(29, '1185g', '(a), (b)');
const healthcareGov = (at: string): Rule => cfr(45, 156, '230', at);

const LEFT = 'left';
const CHANGE = 'changing';

const askNow: Step = { do: 'Ask the plan for “continuity of care” now', say: 'That means keeping your doctor for a while. Call the number on your card. Your doctor’s office may be able to help.' };
const askDoctor: Step = { do: 'Ask your doctor to keep seeing you', say: 'Do this too. We found no rule that says they must.' };
const beforeSwitch: Step = { do: 'Haven’t switched yet?', say: 'Ask your doctor’s office if it takes the new plan.' };
const ifNo = (sheet: string, rules: readonly Rule[]): Step => ({ do: 'If the plan says no', say: 'Appeal. Read the date on the letter first.', rules, link: appeal(sheet) });

const letterFor = (happened: 'my doctor left your network' | 'I joined your plan'): string =>
  `I am ____, member number ____. Dr. ____ is treating me for ____. On ____, ${happened}. My next visit is ____. I am asking for continuity of care. Please send me your decision, the last day covered and my cost in writing. If you say no, send the reason and how to appeal.`;
const LEFT_LETTER = letterFor('my doctor left your network');
const JOINED_LETTER = letterFor('I joined your plan');

const sheet = (what: typeof LEFT | typeof CHANGE, c: Choice, rest: Omit<Sheet, 'id' | 'picks' | 'which' | 'staffWhich'>): Sheet => ({
  id: `${c.id}-${what}`,
  picks: [what, c.id],
  which: `${c.name}. ${what === LEFT ? 'Your doctor is leaving.' : 'Your plan is changing.'}`,
  staffWhich: `${c.staffName ?? c.name}. ${what === LEFT ? 'Their doctor is leaving.' : 'Their plan is changing.'}`,
  ...rest,
});

const SAY_NOW = '“Let’s ask your plan for continuity of care today.”';
const SAY_LAST = '“Ask them to put the last covered day in writing.”';
const DONT_WIN = 'Don’t promise the plan will say yes.';

const privateWho: Who[] = [
  { ask: 'Telling the plan', can: 'The plan has to give the patient a way to say they need care to continue.', rules: [care('(a)(2)(B)')] },
  { ask: 'What the departing provider must accept', can: 'The plan’s payment as payment in full, plus the patient’s usual share.', rules: [usc(42, '300gg-138')] },
];
const attest: Who = { ask: 'HealthCare.gov plans', can: 'A treating provider can attest that stopping would worsen the condition or affect the outcome. A refusal can be appealed inside and outside the plan.', rules: [healthcareGov('(d)(2)')] };

const privateLeft = (c: Choice, who: readonly Who[], calls: readonly Call[], sheetRules: readonly Rule[], more: readonly { say: string; rules: readonly Rule[] }[]): Sheet =>
  sheet(LEFT, c, {
    clock: {
      figure: '90 days',
      say: 'at most, at your usual cost, if this doctor is treating you for one of the reasons below. The days start when the plan gives you notice, not when you ask.',
      staff: 'at most, on the same terms as before, for the reasons in the law. The days start with the plan’s notice, not with the patient’s request.',
      rules: sheetRules,
    },
    facts: {
      title: 'The reasons',
      lines: [
        { say: 'A pregnancy, a hospital stay, scheduled surgery you need, a terminal illness, or a serious, complex condition.', rules: [care('(b)(1), (b)(2)')] },
        { say: 'It doesn’t apply if the plan dropped the doctor for fraud or poor quality.', rules: [care('(b)(3)')] },
        { say: 'The doctor must accept the plan’s payment for that care, plus your usual share.', rules: [usc(42, '300gg-138')] },
        ...more,
      ],
    },
    steps: [askNow, askDoctor, ifNo(`private-ending`, sheetRules)],
    calls,
    letter: LEFT_LETTER,
    staff: { say: [SAY_NOW, SAY_LAST], who, dont: [DONT_WIN, 'Don’t count 90 days from the request. They start with the plan’s notice.'] },
  });

const privateChange = (c: Choice, clock: Sheet['clock'], lines: readonly { say: string; rules?: readonly Rule[] }[], calls: readonly Call[]): Sheet =>
  sheet(CHANGE, c, {
    clock,
    facts: { title: 'If your employer made the change', lines },
    steps: [beforeSwitch, askNow, askDoctor],
    calls,
    letter: JOINED_LETTER,
    staff: {
      say: ['“Before you switch, let’s check whether this office takes the new plan.”', '“Did your employer change the plan, or did you?”'],
      who: [{ ask: 'Employer changed insurers', can: 'The 90 days may apply. Ask both plans which one covers the care.', rules: [care('(a)(1)(C)')] }],
      dont: ['Don’t promise 90 days to a patient who switched on their own.'],
    },
  });

const maStaffSwitch: Staff = {
  say: ['“Your new plan has to keep a treatment that’s already under way for at least 90 days. Let’s tell it about yours.”'],
  who: [
    { ask: 'Treatment under way', can: 'At least a 90-day transition, even with an out-of-network provider, with no new prior authorization. Coordinated care plans, which include HMOs and PPOs.', rules: [ma('112', '(b)(8)(i)(B)')] },
    { ask: 'What counts', can: 'The patient is actively seeing the provider and following the course of treatment.', rules: [ma('112', '(b)(8)(ii)(B)')] },
  ],
  dont: ['Don’t say what it will cost. The rule doesn’t state the patient’s share.'],
};

const sheets: readonly Sheet[] = [
  privateLeft(INSURED, [...privateWho, attest], [STATE_INSURANCE, LABOR, GOVERNMENT_JOB], [care('(a)(2)(C)')], [
    { say: 'Where the federal government runs the marketplace, its plans must also allow up to 90 days if your doctor states that stopping would make you worse.', rules: [healthcareGov('(d)(2)')] },
  ]),
  privateLeft(SELF_FUNDED, privateWho, [LABOR, GOVERNMENT_JOB], [careJob, care('(a)(2)(C)')], []),
  sheet(LEFT, ADVANTAGE, {
    clock: {
      figure: '30 days',
      say: 'of warning your plan should give before your doctor leaves. 45 for primary care and mental health.',
      staff: 'of warning the plan owes before a provider leaves. 45 for primary care and behavioral health.',
      rules: [ma('111', '(e)')],
    },
    facts: {
      title: 'What happens next',
      lines: [
        { say: 'The notice must say how to ask to continue treatment. We found no set number of days you can stay.', rules: [ma('2267', '(e)(12)')] },
        { say: 'If the network can’t meet your need, most plans must cover outside care at in-network cost.', rules: [ma('112', '(a)(1)(iii)')] },
        { say: 'From January 1 to March 31, you can change plans once. At other times, ask Medicare.', rules: [ma('62', '(a)(3)')] },
      ],
    },
    steps: [{ do: 'Read the notice', say: 'It should name other doctors and say how to ask to continue your treatment.', rules: [ma('2267', '(e)(12)')] }, askNow, askDoctor, ifNo('medicare-advantage-before', [ma('566', '(b)(3)')])],
    calls: [MEDICARE, SHIP],
    letter: LEFT_LETTER,
    staff: {
      say: [SAY_NOW, '“Bring the notice. It says how to ask to continue your treatment.”'],
      who: [
        { ask: 'The warning', can: 'Goes to patients seen on a regular basis. For a doctor removed for cause, the plan only has to try to meet the dates.', rules: [ma('111', '(e)')] },
        { ask: 'Outside care', can: 'If the network can’t meet the need, ask for it at in-network cost.', rules: [ma('112', '(a)(1)(iii)')] },
      ],
      dont: [DONT_WIN, 'Don’t promise a number of days. We found none set.'],
    },
  }),
  sheet(LEFT, ORIGINAL, {
    clock: { figure: 'No network', say: 'for your doctor to leave. If your doctor stops taking Medicare, we found no right to stay.', staff: 'for a doctor to leave. If a doctor stops taking Medicare, we found no right to stay.', rules: [usc(42, '1395a', '(a)')] },
    steps: [
      { do: 'Ask your doctor what happens next', say: 'Ask what you would pay to keep seeing them, and who else could treat you.' },
      { do: 'Line up the next doctor', say: 'Ask that your records be sent, and that your medicines don’t run out in between.' },
      { do: 'Ask for free advice', say: 'A Medicare counselor in your state can help.' },
    ],
    calls: [MEDICARE, SHIP],
    staff: {
      say: ['“Let’s find your next doctor before your last visit here or there.”'],
      who: [{ ask: 'A right to stay', can: 'We found none. Help with the handover: records, referrals and refills.', rules: [usc(42, '1395a', '(a)')] }],
      dont: ['Don’t tell the patient Medicare will make the doctor stay.'],
    },
  }),
  sheet(LEFT, MEDICAID_PLAN, {
    clock: { figure: 'No set days', say: 'We found no set number of days to keep your doctor.', staff: 'We found no set number of days to keep a departing provider.' },
    facts: {
      title: 'What you can ask for',
      lines: [
        { say: 'If the network can’t provide the care, the plan must cover it outside.', rules: [mco('206', '(b)(4)')] },
        { say: 'You can also ask the state to let you change plans, for a good reason such as no provider with experience in your care.', rules: [mco('56', '(c)(1), (d)(2)(v)')] },
      ],
    },
    steps: [
      askNow,
      { do: 'No one else can do it?', say: 'Ask the plan to cover your doctor, or another, outside the network.', rules: [mco('206', '(b)(4)')], link: { href: '/patients/no-doctor-in-time/#medicaid-plan', label: 'How to ask' } },
      { do: 'Ask the state about changing plans', say: 'If the state says no, you can ask for a hearing.', rules: [mco('56', '(f)(2)')] },
      ifNo('medicaid-plan-before', [mco('402', '(c)')]),
    ],
    calls: [MEDICAID],
    letter: LEFT_LETTER,
    staff: {
      say: [SAY_NOW, '“If another plan has your doctor, we can ask the state about switching.”'],
      who: [
        { ask: 'Changing plans for cause', can: 'The patient asks, at any time. Lack of access to providers experienced with their care needs is one cause.', rules: [mco('56', '(c)(1), (d)(2)(v)')] },
        { ask: 'Outside care', can: 'The plan must cover it for as long as its network can’t.', rules: [mco('206', '(b)(4)')] },
      ],
      dont: [DONT_WIN, 'Don’t promise a number of days. We found none set.'],
    },
  }),
  sheet(LEFT, MEDICAID_STATE, {
    clock: { figure: 'No network', say: 'for your doctor to leave. If your doctor stops taking Medicaid, we found no right to stay.', staff: 'for a doctor to leave. If a doctor stops taking Medicaid, we found no right to stay.', rules: [state('51', '(b)(1)')] },
    steps: [
      { do: 'Ask your doctor what happens next', say: 'Ask who else could treat you, and that your records be sent.' },
      { do: 'Find a doctor who takes your Medicaid', say: 'Ask them: “Are you taking new patients? When can you see me?”' },
      { do: 'Call your Medicaid agency', say: 'Ask what help it has, and ask about rides.' },
    ],
    calls: [MEDICAID],
    staff: {
      say: ['“Let’s find someone who takes your Medicaid before your medicines run out.”'],
      who: [{ ask: 'A right to stay', can: 'We found none. Help with the handover and the next appointment.', rules: [state('51', '(b)(1)')] }],
      dont: ['Don’t tell the patient the state will make the doctor stay.'],
    },
  }),
  otherSheet('other-left', [LEFT, 'other'], { which: 'Something else, or not sure. Your doctor is leaving.', staffWhich: 'Something else, or not sure. Their doctor is leaving.' }, 'Ask whether you can keep your doctor for a while, for how long, and what you’ll pay.', NOT_COVERED),
  privateChange(INSURED, {
    figure: 'None found',
    say: 'We found no federal right to keep your doctor if you switch private insurance yourself. Your state may have one.',
    staff: 'We found no federal right for a patient who switches private insurance themselves. A state may have one.',
    rules: [care('(a)(1)')],
  }, [{ say: 'If your employer changed insurers, the 90 days may apply. Ask both plans.', rules: [care('(a)(1)(C)')] }], [STATE_INSURANCE, LABOR, GOVERNMENT_JOB]),
  privateChange(SELF_FUNDED, {
    figure: 'None found',
    say: 'If you switched plans yourself, we found no federal right to keep your doctor.',
    staff: 'We found no federal right for a patient who switched plans themselves.',
    rules: [care('(a)(1)')],
  }, [{ say: 'If your employer changed plans, ask both plans.', rules: [care('(a)(1)(C)')] }], [LABOR, GOVERNMENT_JOB]),
  sheet(CHANGE, ADVANTAGE, {
    clock: {
      figure: '90 days',
      say: 'at least, for treatment already under way, with no new approval, even with a doctor outside the network. This covers HMOs, PPOs and most other plans.',
      staff: 'at least, for treatment already under way, with no new prior authorization, even out of network.',
      rules: [ma('112', '(b)(8)(i)(B)')],
    },
    facts: {
      title: 'Before you count on it',
      lines: [
        { say: 'It counts if you’re seeing the doctor now and following the treatment.', rules: [ma('112', '(b)(8)(ii)(B)')] },
        { say: 'The rule doesn’t state your cost, so ask.', rules: [ma('112', '(b)(8)(i)(B)')] },
        { say: 'This covers you if you’re new to Medicare too.', rules: [ma('112', '(b)(8)(i)(B)')] },
      ],
    },
    steps: [
      { do: 'Tell the new plan about your treatment', say: 'Call the number on your card. Name the doctor, the treatment and your next visit.' },
      askDoctor,
      { do: 'Asked for a new approval, or told no?', say: 'Appeal, and say the treatment was already under way.', rules: [ma('112', '(b)(8)(i)(B)'), ma('566', '(b)(3)')], link: appeal('medicare-advantage-before') },
    ],
    calls: [MEDICARE, SHIP],
    letter: JOINED_LETTER,
    staff: maStaffSwitch,
  }),
  sheet(CHANGE, ORIGINAL, {
    clock: { figure: 'No network', say: 'in Original Medicare. You can see anyone who takes Medicare and agrees to see you.', staff: 'in Original Medicare. The patient can see anyone who takes Medicare and agrees to see them.', rules: [usc(42, '1395a', '(a)')] },
    steps: [
      { do: 'Moving to Original Medicare?', say: 'Ask your doctor’s office if it takes Medicare.' },
      { do: 'Joining Medicare Advantage?', say: 'Go back and pick “Medicare Advantage.” It has a rule that may keep your treatment going.', rules: [ma('112', '(b)(8)(i)(B)')] },
    ],
    calls: [MEDICARE, SHIP],
    staff: {
      say: ['“Are you moving to Original Medicare, or to a Medicare Advantage plan?”'],
      who: [{ ask: 'Keeping a doctor', can: 'No network, so any provider who takes Medicare and agrees to see them.', rules: [usc(42, '1395a', '(a)')] }],
      dont: ['Don’t say every doctor takes Medicare. Ask the office.'],
    },
  }),
  sheet(CHANGE, MEDICAID_PLAN, {
    clock: {
      figure: 'For a time',
      say: 'you can keep your doctor, if stopping could seriously harm you or put you in a hospital. Your state sets how long.',
      staff: 'the patient can keep a provider, if going without would cause serious detriment to their health or risk a hospital or institution stay. The state sets how long.',
      rules: [mco('62', '(b)')],
    },
    facts: { title: 'Where to read your state’s rule', lines: [{ say: 'This is for moving from state-run Medicaid to a plan, or from one plan to another. Your state must make its rule public.', rules: [mco('62', '(b), (b)(3)')] }] },
    steps: [
      { do: 'Ask the new plan for “continuity of care” now', say: 'Say what could happen if your treatment stopped.', rules: [mco('62', '(b)')] },
      { do: 'Get your doctor to say it too', say: 'Ask them to write what a break in treatment could do.' },
      askDoctor,
      ifNo('medicaid-plan-before', [mco('402', '(c)')]),
    ],
    calls: [MEDICAID],
    letter: JOINED_LETTER,
    staff: {
      say: [SAY_NOW, '“We’ll write what a break in your treatment could do.”'],
      who: [
        { ask: 'Who qualifies', can: 'Someone who, without continued services, would suffer serious detriment to their health or be at risk of hospitalization or institutionalization.', rules: [mco('62', '(b)')] },
        { ask: 'The state’s policy', can: 'Public, with instructions on how to get continued services.', rules: [mco('62', '(b)(3)')] },
      ],
      dont: ['Don’t quote a number of days without your state’s policy in front of you.'],
    },
  }),
  sheet(CHANGE, MEDICAID_STATE, {
    clock: { figure: 'Ask first', say: 'Which way are you moving? It changes what you can ask for.', staff: 'Which way the patient is moving changes what they can ask for.' },
    steps: [
      { do: 'Moving into a Medicaid health plan?', say: 'Go back and pick “Medicaid through a health plan.”', rules: [mco('62', '(b)')] },
      { do: 'Moving to state-run Medicaid?', say: 'Ask your doctor’s office if it takes your state’s Medicaid.' },
      { do: 'Call your Medicaid agency', say: 'Ask what happens to treatment you’re in the middle of.' },
    ],
    calls: [MEDICAID],
    staff: {
      say: ['“Are you moving into a Medicaid health plan, or out of one?”'],
      who: [{ ask: 'Into a health plan', can: 'The state’s transition of care policy applies.', rules: [mco('62', '(b)')] }],
      dont: ['Don’t promise the same doctor after a move to state-run Medicaid.'],
    },
  }),
  otherSheet('other-changing', [CHANGE, 'other'], { which: 'Something else, or not sure. Your plan is changing.', staffWhich: 'Something else, or not sure. Their plan is changing.' }, 'Ask whether you can keep your doctor for a while, for how long, and what you’ll pay.', NOT_COVERED),
];

export const CARE: Section = {
  slug: 'care-interrupted',
  title: 'Your plan or your doctor changed in the middle of treatment',
  staffTitle: 'When a patient’s plan or doctor changes mid-treatment',
  description: 'What to do when your doctor leaves your health plan or your plan changes during treatment: whether you can keep your doctor, and what to ask.',
  staffDescription: 'For clinic staff: what to say when a patient’s plan or doctor changes during treatment, what can continue, and a sheet to print.',
  lead: 'You may be able to keep your doctor for a while. Answer two questions to see what to do.',
  staffLead: 'What to say, what may continue, and a sheet to hand over. Start with what changed and the treatment under way.',
  notCovered: NOT_COVERED,
  urgent: { strong: 'Emergency? Call 911.', rest: 'Don’t wait for your plan.' },
  questions: [
    {
      legend: 'What changed?', staffLegend: 'What changed?',
      choices: [
        { id: LEFT, name: 'My doctor is leaving', staffName: 'Their doctor is leaving', hint: 'Leaving your plan’s network, or no longer taking your coverage', staffHint: 'Leaving the network, or no longer taking the coverage' },
        { id: CHANGE, name: 'My plan is changing', staffName: 'Their plan is changing', hint: 'You’re new to a plan, or about to switch', staffHint: 'New to a plan, or about to switch' },
      ],
    },
    { legend: 'What’s your coverage? Switching? Pick the new one.', staffLegend: 'What’s their coverage? Switching? Pick the new one.', choices: [INSURED, SELF_FUNDED, ADVANTAGE, ORIGINAL, MEDICAID_PLAN, MEDICAID_STATE, OTHER] },
  ],
  sheets,
  leave: ['Write down the treatment, the next visit and the doctor’s name.', 'Agree who sends the request, and when you’ll check on it.', 'Check medicines and approvals that could lapse.', 'Give them a name and number to call here.'],
  hard: [],
};

