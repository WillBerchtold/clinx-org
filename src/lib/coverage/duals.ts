/**
 * What to do with Medicare and Medicaid in one plan, with a card for each, or through PACE:
 * every sheet for the five patient sections, and the source of each rule, number and deadline.
 */
import { CARD, MEDICAID, MEDICARE, SHIP, appeal, cfr, ma, mco, page, state, usc } from '../patient-sources';
import type { Call, Fact, Rule, Sheet, Step, Who } from '../patient-types';
import type { Family } from './index';
import { kindName } from './kinds';

const ONE = 'dual-one';
const TWO = 'dual-two';
const PACE = 'pace';
type Kind = typeof ONE | typeof TWO | typeof PACE;
type Rest = Omit<Sheet, 'id' | 'picks' | 'which' | 'staffWhich'>;

const pace = (section: string, at = ''): Rule => cfr(42, 460, section, at);
const stateDecides: Rule = cfr(42, 440, '230', '(e)(1)');
const notOnList: Rule = cfr(42, 440, '70', '(b)(3)(v)');
const qmbLaw: Rule = usc(42, '1396a', '(n)(3)(B)');
const handbook = page('Medicare & You 2027', 'https://www.medicare.gov/publications/10050-medicare-and-you.pdf');
const oneCard = page('42 CFR 422.2267(e)(30)(viii)', 'https://www.ecfr.gov/current/title-42/section-422.2267');
const oneAssessment: Rule = ma('101', '(f)(1)(v)');
const joinMonthly: Rule = cfr(42, 423, '38', '(c)(35)');
const leaveMonthly: Rule = cfr(42, 423, '38', '(c)(4)');
const reviewer: readonly Rule[] = [ma('622', '(b)(1)'), ma('626', '(a)(1)')];
const waits: Rule = ma('112', '(a)(6)(i)');
const outside: Rule = ma('112', '(a)(1)(iii)');
const ninety: Rule = ma('112', '(b)(8)(i)(B)');
const rides: Rule = state('53', '(a)');

const to = (section: string, sheet: string, label: string): { href: string; label: string } => ({ href: `/patients/${section}/#${sheet}`, label });

const WHEN = {
  before: ['Care you still need.', 'Care they still need.'],
  after: ['Care you already had.', 'Care they already had.'],
  ending: ['Care you’re getting now.', 'Care they’re getting now.'],
  left: ['Your doctor is leaving.', 'Their doctor is leaving.'],
  changing: ['Your plan is changing.', 'Their plan is changing.'],
} as const;
/** A sheet in a section that asks two questions. */
const two = (first: keyof typeof WHEN, kind: Kind, rest: Rest): Sheet => ({
  id: `${kind}-${first}`, picks: [first, kind],
  which: `${kindName(kind)}. ${WHEN[first][0]}`, staffWhich: `${kindName(kind)}. ${WHEN[first][1]}`, ...rest,
});
/** A sheet in a section that asks only about coverage. */
const one = (kind: Kind, rest: Rest): Sheet => ({ id: kind, picks: [kind], which: `${kindName(kind)}.`, staffWhich: `${kindName(kind)}.`, ...rest });

const PACE_TEAM: Call = { who: 'Your PACE team', say: 'The number on your PACE card or papers' };
const PLAN_CALLS: readonly Call[] = [CARD, SHIP, MEDICARE, MEDICAID];
const BOTH_CALLS: readonly Call[] = [SHIP, MEDICARE, MEDICAID];
const PACE_CALLS: readonly Call[] = [PACE_TEAM, MEDICARE, MEDICAID];

const DONT_WIN = 'Don’t say the answer will be yes. Say what happens next and when.';
const DONT_BILL = 'Don’t bill a patient in the QMB program for Medicare deductibles, coinsurance or copays.';
const DONT_DATE = 'Don’t promise a delivery date. An approval doesn’t make a supplier say yes.';

/* ---------- Words used for more than one kind ---------- */
const qmb: Fact = { say: 'In the Qualified Medicare Beneficiary (QMB) program? No Medicare provider may bill you for deductibles, coinsurance or copays on care Medicare covers.', rules: [qmbLaw, handbook] };
const qmbStaff: Who = { ask: 'Billing a QMB', can: 'Not allowed for Medicare cost shares, even if your clinic doesn’t take Medicaid. Refund what the patient paid.', rules: [qmbLaw, handbook] };
const ride: Step = { do: 'Need a ride?', say: 'Ask your Medicaid office. Medicaid must make sure you can get to and from your care.', rules: [rides] };

/* ---------- One plan for both ---------- */
const checkOne: Fact = { say: 'This is for a plan with one appeal for both. A single card doesn’t prove it. Ask your plan, “Do I have one appeal for both Medicare and Medicaid?” If not, go back and pick “Medicare and Medicaid, separately.”', rules: [ma('561'), ma('629', '(a)')] };
const drugApart: Step = { do: 'Is it a drug from the pharmacy?', say: 'Medicare’s drug coverage has its own appeal, even inside one plan. Start by asking the plan for a written decision on the drug.', link: appeal('medicare-drugs-before', 'How to appeal a drug') };
const oneStillNo: Step = {
  do: 'Still no? There are two ways forward',
  say: 'For care Medicare covers, the plan must send your case to an independent reviewer. You don’t have to ask. For care Medicaid covers, you ask the state for a hearing. You get at least 90 days from the plan’s second no. The letter gives your state’s number.',
  rules: [ma('634', '(b)'), mco('408', '(f)(2)')],
};
const oneFile: Step = { do: 'Get your file and a doctor’s letter', say: 'Ask for everything the plan used to decide. It’s free. The plan must also help you with forms. Ask your doctor to write why you need this care.', rules: [ma('633', '(c)'), ma('629', '(e)')] };
const oneProvider: Who = { ask: 'Appeal before the care', can: 'The patient, their representative, or a provider treating them, once the patient has been told.', rules: [ma('629', '(l)(1), (l)(3)')] };
const oneFast: Who = { ask: 'Fast appeal', can: 'The patient or their provider, by phone or in writing. If the provider says waiting could seriously harm the patient, the plan must go fast.', rules: [ma('633', '(e)(1), (e)(3)')] };
const oneHearing: Who = { ask: 'State hearing', can: 'The patient. A provider can ask if state law allows it and the patient agrees in writing.', rules: [ma('634', '(b)(2)')] };
const oneLate: Fact = { say: 'If the plan misses its deadline, that counts as a no, and you can go to the next step.', rules: [ma('634', '(a)')] };
const DONT_FIRST = 'Don’t send this to Original Medicare or the state first. It starts with the plan.';
const oneNo: Step = { do: 'If the plan says no', say: 'Appeal. One appeal covers both Medicare and Medicaid.', rules: [ma('629', '(a), (b)')], link: appeal('dual-one-before') };

/* ---------- A card for each ---------- */
const helper: Fact = { say: 'Is your Medicare plan a “D-SNP,” a plan for people with both? Then it must help you with Medicaid too: asking for care, filing an appeal and getting papers. It doesn’t have to speak for you.', rules: [ma('562', '(a)(5)(i), (a)(5)(v)')] };
const helperStaff: Who = { ask: 'Help from a D-SNP', can: 'It must offer help with Medicaid requests and appeals once it knows of the need, whichever kind of Medicaid the patient has.', rules: [ma('562', '(a)(5)(i), (a)(5)(ii)')] };
const askMedicaidToo: Fact = { say: 'Medicare said no? Ask Medicaid to cover the care too, and get its answer in writing. That is a separate decision, with its own appeal.', rules: [mco('402', '(c)'), state('220', '(a)')] };
const medicareStaff: Who = { ask: 'Appeal to a Medicare health plan', can: 'The patient, their representative, or the physician treating them once the patient has been told.', rules: [ma('578')] };
const medicaidStaff: Who = { ask: 'Appeal to a Medicaid health plan', can: 'The patient. Your clinic can too, if state law allows it and the patient agrees in writing.', rules: [mco('402', '(c)(1)(ii)')] };
const twoNo: Step = { do: 'If either one says no', say: 'Appeal to the one that said no. Then ask the other whether it will cover the care.', link: appeal('dual-two-before') };
const TWO_SAY = '“You have two kinds of coverage, so there may be two appeals. Let’s put both dates on the calendar.”';
const DONT_ONE = 'Don’t assume an appeal to Medicare or its plan also covers Medicaid.';

/* ---------- PACE ---------- */
/** Staff pass the request on first; the team's own days start when it has it. */
const PACE_TIME = 'Staff must bring it to your team within 3 days. The team then has 3 days to decide, and can add 5.';
const paceAsk = (what: string): Step => ({ do: 'Ask any PACE staff who care for you', say: `${what} You can say it or write it. ${PACE_TIME}`, rules: [pace('121', '(d), (e)(1), (i)')] });
const paceFast: Step = { do: 'Can’t safely wait? Ask for a fast appeal', say: 'Say that waiting could seriously harm your health. PACE then has 72 hours to answer, and can add 14 days.', rules: [pace('122', '(f)')] };
const paceOutside: Step = { do: 'Still no? Go outside PACE', say: 'With Medicare, an independent reviewer can look. Write within 60 days of the date of PACE’s decision. With Medicaid, you can have a state hearing. Your state sets the last day, never more than 90 days, so ask PACE for it today. Have both? Pick one. PACE must help you choose and send your case on.', rules: [pace('124'), state('221', '(d)')] };
const paceNo: Step = { do: 'If the answer is no, or late', say: 'Appeal to PACE. It can’t leave you without an answer: a late one must be handled as an appeal.', rules: [pace('121', '(l)'), pace('122')], link: appeal('pace-before') };
const paceRequest: Who = { ask: 'Asking for care', can: 'The patient, their representative or their caregiver, by voice or in writing. Your clinic can send a note to back it up.', rules: [pace('121', '(c), (d)')] };
const paceAppeal: Who = { ask: 'Appeal', can: 'The patient or their representative, by voice or in writing.', rules: [pace('122', '(c)(2)')] };
const PACE_SAY = '“Your PACE team decides this, so let’s call them together now.”';
const DONT_PACE = 'Don’t send the patient to Medicare or the state first. It starts with PACE.';
const emergency: Fact = { say: 'You never need approval first for emergency care.', rules: [pace('100', '(d)')] };

const insurer: readonly Sheet[] = [
  two('before', ONE, {
    clock: {
      figure: '60 days',
      say: 'to appeal, from the day you get the letter. The plan must have it by then. One appeal covers both Medicare and Medicaid.',
      staff: 'to appeal, from the day the patient gets the letter. The plan must have it by then. One appeal covers both Medicare and Medicaid.',
      rules: [ma('633', '(d)(1)'), ma('629', '(a), (b)')],
    },
    facts: { title: 'Good to know', lines: [checkOne, oneLate] },
    steps: [
      { do: 'Call the plan and say you’re appealing', say: 'Say, “I want to appeal, for both Medicare and Medicaid.” The call counts, so write down the date and who you spoke to. The plan has 30 days to answer, and can add 14. For a drug a clinic or doctor gives you, it has 7 days, or 72 hours if fast, and can’t add any.', rules: [ma('633', '(d)(2), (f)(1), (f)(3)'), ma('590', '(c), (e)(2)')] },
      { do: 'Can’t safely wait? Ask for a fast appeal', say: 'The plan then has 72 hours, and can add 14 days. If your doctor says waiting could seriously harm you, it must go fast.', rules: [ma('633', '(e)(3), (f)(2), (f)(3)')] },
      oneFile,
      oneStillNo,
      drugApart,
    ],
    calls: PLAN_CALLS,
    letter: 'I am ____, member number ____. On ____ you said no to ____. I am appealing, for both Medicare and Medicaid. I need this care because ____. [Waiting could seriously harm my health. Please decide within 72 hours.] Please send me my case file and the rules you used.',
    staff: {
      say: ['“One appeal covers both your Medicare and your Medicaid. Let’s call the plan now.”', '“If waiting isn’t safe, your doctor here can ask for a fast answer.”'],
      who: [oneFast, oneProvider, oneHearing],
      dont: [DONT_WIN, DONT_FIRST, 'Don’t count from the postmark. The plan must have the appeal by day 60.'],
    },
  }),
  two('after', ONE, {
    clock: {
      figure: '60 days',
      say: 'to appeal, from the day you get the letter. The plan must have it by then. Don’t pay the bill while you check it.',
      staff: 'to appeal, from the day the patient gets the letter. The plan must have it by then.',
      rules: [ma('633', '(d)(1)')],
    },
    facts: { title: 'What you may not owe', lines: [checkOne, qmb, { say: 'Already paid a bill like that? You have a right to a refund. Tell the plan too, and ask it to stop the charges.', rules: [handbook] }] },
    steps: [
      { do: 'Tell the billing office you have both', say: 'Say, “My plan covers both Medicare and Medicaid. Please bill the plan, not me.” Show your card.' },
      { do: 'Ask the clinic to check the claim', say: 'A wrong code or a missing paper may be the whole problem. The clinic can fix it and send it again. Your deadline keeps running.' },
      { do: 'Appeal to the plan', say: 'Call or write. Say why the care was needed, and ask for your file, which is free. The plan has 30 days to answer, and can add 14.', rules: [ma('633', '(c), (d)(2), (f)(1), (f)(3)')] },
      oneStillNo,
    ],
    calls: PLAN_CALLS,
    letter: 'I am ____, member number ____. On ____ you said no to paying for ____, which I got on ____. I am appealing, for both Medicare and Medicaid. This care was needed because ____. Please send me my case file and the rules you used.',
    staff: {
      say: ['“Before you appeal, let us check that we sent the claim correctly.”', '“Please don’t pay yet. Let’s find out if you owe anything.”'],
      who: [
        { ask: 'Appeal', can: 'The patient or their representative. A provider who gave the care can appeal too, after formally giving up any payment from the patient for it.', rules: [ma('629', '(l)(1), (l)(4)(i)')] },
        qmbStaff,
      ],
      dont: [DONT_BILL, 'Don’t ask for a fast appeal over a payment. A clinic can’t.'],
    },
  }),
  two('ending', ONE, {
    clock: {
      figure: 'Call today',
      say: 'You have 10 days from the day the plan sent the letter to appeal and ask to keep your care, or until the cut starts if that’s later. In a hospital or nursing facility, or with home health, it can be today or noon tomorrow.',
      staff: 'The patient has 10 days from the day the plan sent the letter to appeal and ask to keep the care, or until the cut starts if that’s later. For a hospital, nursing facility or home health, it can be today or noon tomorrow.',
      rules: [ma('632', '(a)'), ...reviewer],
    },
    facts: {
      title: 'When your care must keep going',
      lines: [
        checkOne,
        { say: 'Can’t find out today? Do both. Ask your plan to keep the care, before the cut starts. And call the reviewer named on any hospital, nursing facility or home health notice.', rules: [ma('632', '(a)'), mco('420', '(a)'), ...reviewer] },
        { say: 'All four must be true: the plan approved the care before, your provider ordered it, the approval hasn’t run out, and you asked in time.', rules: [ma('632', '(b)')] },
        { say: 'In most cases the plan must send its letter at least 10 days before the cut.', rules: [ma('631', '(d)(2)(i)(A)')] },
      ],
    },
    steps: [
      { do: 'Call the plan and ask for two things', say: 'Say, “I am appealing, and I want to keep my care while you decide.” Can’t safely wait for an answer? Ask for a fast appeal too. The plan then has 72 hours, and can add 14 days.', rules: [ma('632', '(b)'), ma('633', '(d)(2), (f)(2), (f)(3)')] },
      { do: 'Leaving a hospital or nursing facility, or losing home health?', say: 'Also call the reviewer named on that notice. In a hospital, call no later than the day you’re due to go home, before you leave. For the others, call by noon the day after you get the notice.', rules: reviewer, link: appeal('medicare-advantage-ending', 'More on these deadlines') },
      { do: 'Missed the 10 days? Still appeal', say: 'You have 60 days from the day you get the letter. Your care may stop meanwhile.', rules: [ma('633', '(d)(1)')] },
      { do: 'Still no? Act within 10 days', say: 'Care Medicaid covers: ask for a state hearing and to keep your care, within 10 days of the day the plan sent its answer. After that you can still ask for a hearing, for at least 90 days, but the care may stop. Care Medicare covers: your case goes to an outside reviewer by itself, but the plan can stop the care meanwhile.', rules: [ma('632', '(c)(2), (c)(3)(i)'), ma('634', '(b)'), mco('408', '(f)(2)')] },
      { do: 'Know the risk', say: 'If you lose the plan appeal, you don’t owe for care kept going only because you asked in time. If you keep it going through a state hearing and lose, your state may let the plan charge you for that later time.', rules: [ma('632', '(d)')] },
    ],
    calls: PLAN_CALLS,
    letter: 'I am ____, member number ____. Your letter dated ____ says you will cut or stop ____ on ____. I am appealing, for both Medicare and Medicaid. Please keep my care going while you decide. I need it because ____. [Waiting could seriously harm my health. Please decide within 72 hours.] Please send me my case file.',
    staff: {
      say: ['“Let’s call now, while you’re here. Ask to appeal and to keep your care, in the same call.”'],
      who: [
        { ask: 'Keeping the care going', can: 'Have the patient ask, in the same call as the appeal. Both must be in on time.', rules: [ma('632', '(b)(1), (b)(5)')] },
        oneFast, oneHearing,
      ],
      dont: ['Don’t let the 10 days pass while you gather records. Send them later.', 'Don’t promise care past the end of the plan’s approval.'],
    },
  }),

  two('before', TWO, {
    clock: {
      figure: '60 days or less',
      say: 'to appeal most letters. Look at who sent yours, then find it below. Medicare and Medicaid each have their own deadline. If both said no, appeal both.',
      staff: 'to appeal most letters. Start with who sent the letter. Medicare and Medicaid each have their own deadline. If both said no, the patient appeals both.',
      rules: [ma('582', '(b)'), mco('402', '(c)(2)(ii)'), state('221', '(d)')],
    },
    facts: { title: 'Because you have both', lines: [askMedicaidToo, helper] },
    steps: [
      { do: 'Letter from your Medicare health plan', say: 'Appeal to that plan. It must have your appeal within 60 days of the day you get the letter.', rules: [ma('582', '(b)')], link: appeal('medicare-advantage-before') },
      { do: 'Original Medicare said no', say: 'This is Medicare without a health plan. You can’t appeal a no given before the care, but the supplier or hospital can fix the request and try again.', rules: [cfr(42, 405, '926', '(t)')], link: appeal('medicare-before', 'What to do') },
      { do: 'Letter from your Medicaid health plan', say: 'Appeal to that plan, by phone or in writing. You have 60 days from the date printed on the letter.', rules: [mco('402', '(c)(2)(ii), (c)(3)(ii)')], link: appeal('medicaid-plan-before') },
      { do: 'Letter from the state Medicaid office', say: 'Ask for a hearing. The deadline is on the letter. Your state sets it, and it can’t be more than 90 days from the day the letter was mailed.', rules: [state('221', '(d)')], link: appeal('medicaid-state-before', 'How to ask for a hearing') },
      { do: 'A drug refused at the pharmacy', say: 'Medicare’s drug coverage has its own appeal, even if one Medicare plan covers your drugs and your doctors. Start by asking the drug plan for a written decision.', link: appeal('medicare-drugs-before', 'How to appeal a drug') },
    ],
    calls: BOTH_CALLS,
    letter: 'To my Medicaid plan or state Medicaid office:\nI am ____, Medicaid number ____. I also have Medicare. On ____, Medicare or my Medicare plan said no to ____. A copy is attached. I need this care because ____. Please decide if Medicaid will cover it. [Waiting could seriously harm my health. Please decide quickly.] Send me your answer in writing. If you say no, tell me why and how to appeal.',
    staff: {
      say: ['“Let’s see who sent this letter. That tells us where your appeal goes.”', TWO_SAY],
      who: [medicareStaff, medicaidStaff, { ask: 'State hearing', can: 'The patient, or a representative they authorize.', rules: [state('221', '(a)')] }, helperStaff],
      dont: [DONT_ONE, DONT_WIN],
    },
  }),
  two('after', TWO, {
    clock: {
      figure: 'Don’t pay yet',
      say: 'You may owe nothing. In the Qualified Medicare Beneficiary (QMB) program, no Medicare provider may bill you for deductibles, coinsurance or copays. If a claim was denied, the deadline to appeal is on that letter. It can be 60 days or less.',
      staff: 'The patient may owe nothing. A QMB may not be billed for Medicare deductibles, coinsurance or copays. If a claim was denied, the deadline is on that letter. It can be 60 days or less.',
      rules: [qmbLaw, handbook, ma('582', '(b)'), mco('402', '(c)(2)(ii)'), state('221', '(d)')],
    },
    facts: {
      title: 'What you may not owe',
      lines: [
        { say: 'Not sure you have QMB? Call your Medicaid office and ask, “Am I in the QMB program?”' },
        { say: 'Already paid a bill QMB protects you from? You have a right to a refund. In a Medicare health plan, tell the plan too.', rules: [handbook] },
        { say: 'With other Medicaid: where the state pays your Medicare share, your Medicare plan can’t charge you more than Medicaid would.', rules: [ma('504', '(g)(1)(iii)')] },
        { say: 'A provider who takes your Medicaid must accept its payment as payment in full, plus any copay your state sets.', rules: [cfr(42, 447, '15')] },
      ],
    },
    steps: [
      { do: 'Tell the billing office you have both', say: 'Show your Medicare card and your Medicaid or QMB card. Ask them to bill Medicare or its plan first, then Medicaid. They won’t stop billing you? Call 1-800-MEDICARE.', rules: [handbook] },
      { do: 'Your Medicare health plan denied the claim', say: 'Appeal to that plan. It must have your appeal within 60 days of the day you get the letter.', rules: [ma('582', '(b)')], link: appeal('medicare-advantage-after') },
      { do: 'Original Medicare denied the claim', say: 'Appeal in writing within 120 days of the day you get the notice.', rules: [cfr(42, 405, '942', '(a)')], link: appeal('medicare-after') },
      { do: 'Your Medicaid health plan denied the claim', say: 'Appeal to that plan within 60 days of the date printed on the letter.', rules: [mco('402', '(c)(2)(ii)')], link: appeal('medicaid-plan-after') },
      { do: 'The state Medicaid office denied the claim', say: 'Ask for a hearing by the date on the letter. A state can’t give more than 90 days, and may give less.', rules: [state('221', '(d)')], link: appeal('medicaid-state-after', 'How to ask for a hearing') },
    ],
    calls: [MEDICARE, MEDICAID, SHIP],
    letter: 'To the billing office:\nI am ____. I have both Medicare and Medicaid. You billed me $____ for care on ____. Please bill Medicare or my Medicare plan first, then Medicaid, not me. [I am in the QMB program. You may not bill me for Medicare deductibles, coinsurance or copays. Please cancel this bill and refund the $____ I paid.] Please confirm in writing.',
    staff: {
      say: ['“Please don’t pay this yet. Let me check whether you’re in the QMB program.”', '“Can I see both cards? We’ll check that we billed them in the right order.”'],
      who: [qmbStaff, medicaidStaff, helperStaff],
      dont: [DONT_BILL, DONT_ONE],
    },
  }),
  two('ending', TWO, {
    clock: {
      figure: 'Call today',
      say: 'If Medicare or its plan is ending your care, the deadline can be today or noon tomorrow. If Medicaid is cutting it, ask before the cut starts and your care can often keep going.',
      staff: 'If Medicare or its plan is ending the care, the deadline can be today or noon tomorrow. If Medicaid is cutting it, a request before the cut starts can often keep the care going.',
      rules: [...reviewer, mco('420', '(a), (b)'), state('230', '(a)')],
    },
    facts: {
      title: 'Because you have both',
      lines: [{ say: 'Medicare’s part is ending? Ask Medicaid the same day if it will cover the care from there. Get its answer in writing.' }, helper],
    },
    steps: [
      { do: 'Your Medicare health plan is ending it', say: 'In a hospital, call the reviewer named on your notice before you leave, no later than the day you’re due to go home. For a nursing facility or home health, call by noon the day after you get the notice. Any other care? Ask the plan today for a fast appeal. It has 72 hours to answer, and can add 14 days.', rules: [...reviewer, ma('584'), ma('590', '(e)(1), (f)')], link: appeal('medicare-advantage-ending', 'What to do') },
      { do: 'Original Medicare is ending it', say: 'Call the reviewer named on your notice. In a hospital, call no later than the day you’re due to go home, before you leave. For a nursing facility or home health, call by noon the day after you get the notice.', rules: [cfr(42, 405, '1202', '(b)(1)'), cfr(42, 405, '1206', '(b)(1)')], link: appeal('medicare-ending', 'What to do') },
      { do: 'Your Medicaid health plan is cutting it', say: 'Appeal and ask to keep your care, within 10 days of the day the plan sent the letter, or before the cut starts if that’s later. You or someone you name must ask to keep it. Your clinic can’t. Still no? You have 10 days from the day that answer was sent to ask the state for a hearing and to keep your care.', rules: [mco('420', '(a), (b), (c)(2)'), mco('402', '(c)(1)(ii)')], link: appeal('medicaid-plan-ending', 'What to do') },
      { do: 'The state Medicaid office is cutting it', say: 'Ask for a hearing before the date the cut starts. In most cases your care must then go on until the decision. The state usually has to warn you at least 10 days ahead.', rules: [state('230', '(a)'), state('211')], link: appeal('medicaid-state-ending', 'What to do') },
      { do: 'Know the risk', say: 'If Medicaid keeps your care going and you lose, you may be asked to pay for the care you got while you waited.', rules: [mco('420', '(d)'), state('230', '(b)')] },
    ],
    calls: [MEDICARE, MEDICAID, SHIP],
    letter: 'To my Medicaid plan or state Medicaid office:\nI am ____, Medicaid number ____. Your letter dated ____ says you will cut or stop ____ on ____. I am asking for [an appeal / a state fair hearing]. Please keep my care going until there is a decision. I need it because ____. [Waiting could seriously harm my health. Please decide quickly.]',
    staff: {
      say: ['“Let’s see whose notice this is. Some of these deadlines are noon tomorrow.”', '“For Medicaid, you have to ask to keep your care. Let’s call together.”'],
      who: [
        { ask: 'Keeping care from a Medicaid plan', can: 'The patient, or someone acting for them who isn’t their provider. The clinic can’t ask.', rules: [mco('402', '(c)(1)(ii)')] },
        { ask: 'The reviewer on a Medicare notice', can: 'The patient or their representative calls. Sit with them.', rules: reviewer },
        medicaidStaff, helperStaff,
      ],
      dont: [DONT_ONE, 'Don’t leave out that they may owe for Medicaid care in between if they lose.'],
    },
  }),

  two('before', PACE, {
    clock: {
      figure: 'Appeal now',
      say: 'Tell your PACE team as soon as you get the no. PACE has 30 days to answer, or 72 hours if waiting could seriously harm you.',
      staff: 'The patient tells the PACE team as soon as they get the no. PACE has 30 days to answer, or 72 hours if waiting could seriously harm them.',
      rules: [pace('122', '(c)(6), (f)')],
    },
    facts: {
      title: 'What PACE owes you',
      lines: [
        { say: 'Before it says no, someone from the team must see you in person to check what you need.', rules: [pace('121', '(h)(1)')] },
        { say: 'A no must come both out loud and in writing, with the reason and how to appeal.', rules: [pace('121', '(j)(2)')] },
      ],
    },
    steps: [
      { ...paceAsk('Haven’t made a clear request yet? Do that first. Say, “I am asking for ____.”'), do: 'Make sure you’ve asked' },
      { do: 'Say, “I want to appeal”', say: 'Say it or write it. Someone who had no part in the first decision must look again. Bring a letter from your doctor, and say why you need the care.', rules: [pace('122', '(c)(2), (c)(4), (d)')] },
      paceFast,
      paceOutside,
    ],
    calls: PACE_CALLS,
    letter: 'I am ____. On ____ PACE said no to ____. I am appealing. I need this care because ____. [Waiting could seriously harm my health. Please decide within 72 hours.] Please send me your decision in writing. If it’s still no, help me choose the next step.',
    staff: { say: [PACE_SAY, '“We’ll send them a note about why you need this.”'], who: [paceRequest, paceAppeal], dont: [DONT_WIN, DONT_PACE] },
  }),
  two('after', PACE, {
    clock: {
      figure: 'Don’t pay yet',
      say: 'You never owe a deductible or copay for care your PACE team approved. Give the bill to PACE today.',
      staff: 'The patient never owes a deductible or copay for care the PACE team approved. Send the bill to PACE.',
      rules: [handbook],
    },
    facts: { title: 'Good to know', lines: [emergency, { say: 'If PACE won’t pay for care you had, you can appeal that too.', rules: [pace('122')] }, { say: 'Got a bill for emergency care that PACE didn’t pay? You don’t owe it. Send the bill to PACE.', rules: [pace('100', '(a)')] }] },
    steps: [
      { do: 'Give PACE the bill', say: 'Ask, “Did you approve this care? Will you pay it?” Ask for the answer in writing.' },
      { do: 'Tell the billing office', say: 'Say, “I’m in PACE. Please send this bill to PACE, not to me.”' },
      { do: 'PACE won’t pay? Appeal', say: 'Say it or write it. Tell them why you needed the care, and if it was an emergency. PACE has 30 days to answer.', rules: [pace('122', '(c)(2), (c)(6)')] },
      paceOutside,
    ],
    calls: PACE_CALLS,
    letter: 'I am ____. I got ____ on ____, and was billed $____. I am asking PACE to pay this bill. [You already said no. I am appealing.] I needed this care because ____. [It was an emergency.] Please answer in writing.',
    staff: { say: ['“This bill should go to PACE. Let’s send it to them.”'], who: [paceAppeal], dont: ['Don’t bill the patient a deductible or copay for care PACE approved.', DONT_PACE] },
  }),
  two('ending', PACE, {
    clock: {
      figure: 'Ask today',
      say: 'to keep your care while you appeal. If you have Medicaid and you ask, PACE must keep the care going until the final decision.',
      staff: 'to keep the care during the appeal. If the patient has Medicaid and asks, PACE must keep it going until the final decision.',
      rules: [pace('122', '(e)(1)')],
    },
    steps: [
      { do: 'Ask PACE not to cut it', say: 'Tell any staff who care for you, “I want to keep this care.” ' + PACE_TIME, rules: [pace('121', '(b)(1)(iii), (d), (e)(1), (i)')] },
      { do: 'Told no? Appeal, and ask to keep the care', say: 'Say, “I’m appealing.” With Medicaid, also say, “Keep my care going until there’s a final decision.” PACE has 30 days to answer the appeal.', rules: [pace('122', '(c)(6), (e)(1)')] },
      { do: 'Know the risk', say: 'If you lose, you may owe for the care you kept while you waited.', rules: [pace('122', '(e)(1)(ii)')] },
      paceFast,
      paceOutside,
    ],
    calls: PACE_CALLS,
    letter: 'I am ____. PACE plans to cut or stop ____ on ____. I want to keep this care. [You said no. I am appealing.] [I have Medicaid. Please keep my care going until there is a final decision. I understand I may owe for it if I lose.] I need it because ____.',
    staff: {
      say: [PACE_SAY, '“You may owe for this care if the appeal fails. Do you still want to keep it going?”'],
      who: [{ ask: 'Keeping the care going', can: 'A patient with Medicaid asks for it, knowing they may owe the cost if they lose.', rules: [pace('122', '(e)(1)')] }, paceAppeal],
      dont: ['Don’t leave out that they may owe the cost if they lose.', DONT_PACE],
    },
  }),
];

const doctor: readonly Sheet[] = [
  one(ONE, {
    clock: {
      figure: '7 business days',
      say: 'at most for a primary care or mental health visit you need soon. Routine visits: 30 business days. Urgent: right away. Your plan must hold its doctors to these waits.',
      staff: 'at most for a primary care or mental health visit needed soon. Routine: 30 business days. Urgent: right away. The plan must hold its network to these waits.',
      rules: [waits],
    },
    facts: {
      title: 'What your plan owes you',
      lines: [
        checkOne,
        { say: 'If its network can’t give you covered care you need, the plan must cover it outside, at your in-network cost. An outside office can still say no.', rules: [outside, mco('206', '(b)(4), (b)(5)')] },
        { say: 'If the plan must approve the care first, it has 7 days to answer. For other requests, 14 days. Urgent: 72 hours. It can add 14 days to any of these.', rules: [ma('631', '(d)(2)')] },
      ],
    },
    steps: [
      { do: 'Call the plan', say: 'Say, “I can’t get an appointment until ____. Find me someone sooner, or approve a doctor outside your network.” Write down the date and the answer.' },
      { do: 'Find an outside office that will say yes', say: 'Ask, “Would you see me if my plan approves?” Get the plan’s yes in writing before you go.' },
      oneNo,
      { do: 'Complain about the wait', say: 'You can do this at any time, by phone or in writing. The plan has 30 days to answer, or 24 hours if it refused to decide fast.', rules: [ma('630', '(b), (c), (d), (e)')] },
      ride,
    ],
    calls: PLAN_CALLS,
    letter: 'I am ____, member number ____. I need ____ by ____. These network offices can’t see me in time: ____. Please find one that can, or approve ____ outside your network at my in-network cost. [This is urgent.] Send me your answer in writing. If you say no, send the reason and how to appeal.',
    staff: {
      say: ['“Let’s ask your plan who can see you, and when. I’ll write down the dates.”', '“If nobody can, we’ll ask the plan to cover someone outside.”'],
      who: [{ ask: 'Asking for an outside doctor', can: 'The patient, or a provider for them, by phone or in writing. If the provider says waiting could seriously harm the patient, the plan must go fast.', rules: [ma('631', '(b), (c)')] }],
      dont: ['Don’t say an outside office has to see them.', 'Don’t quote the 7 and 30 business days for other specialists. They cover primary care and mental health.'],
    },
  }),
  one(TWO, {
    clock: {
      figure: 'Two places to ask',
      say: 'Start with Medicare for doctor visits. Then ask Medicaid about care Medicare doesn’t cover, and about a ride.',
      staff: 'Start with Medicare for doctor visits. Then ask Medicaid about care Medicare doesn’t cover, and about a ride.',
    },
    facts: {
      title: 'Because you have both',
      lines: [
        { ...qmb, say: `${qmb.say} That’s true even if the office doesn’t take Medicaid.` },
        helper,
      ],
    },
    steps: [
      { do: 'In a Medicare health plan? Call it', say: 'It must hold its doctors to these waits for primary care and mental health: 7 business days if you need care soon, 30 if it’s routine, right away if it’s urgent. If its network can’t meet your need, ask it to cover an outside doctor.', rules: [waits, outside], link: to('no-doctor-in-time', 'medicare-advantage', 'How to ask') },
      { do: 'In Original Medicare? Call more offices', say: 'There’s no network. You can see anyone who takes Medicare and agrees to see you. Ask, “Do you take Medicare? Do you take my Medicaid too?”', rules: [usc(42, '1395a', '(a)')], link: to('no-doctor-in-time', 'medicare', 'More to try') },
      { do: 'Does Medicaid cover the care? Call Medicaid', say: 'If a Medicaid health plan’s network can’t give you the care, the plan must cover it outside, at no extra cost to you.', rules: [mco('206', '(b)(4), (b)(5)')], link: to('no-doctor-in-time', 'medicaid-plan', 'How to ask') },
      ride,
      twoNo,
    ],
    calls: BOTH_CALLS,
    letter: 'I am ____, member number ____. I have both Medicare and Medicaid. I need ____ by ____. These offices can’t see me in time: ____. Please find one that can, or approve ____ outside your network at my in-network cost. [This is urgent.] Send me your answer in writing. If you say no, send the reason and how to appeal.',
    staff: {
      say: ['“Do you have a Medicare health plan, or just the Medicare card? That tells us who to call.”', '“Do you need a ride? Medicaid can help with that.”'],
      who: [
        { ask: 'Outside care, Medicare plan', can: 'If the network can’t meet the need, ask for it at in-network cost.', rules: [outside] },
        { ask: 'Outside care, Medicaid plan', can: 'The plan must cover it for as long as its network can’t.', rules: [mco('206', '(b)(4)')] },
        helperStaff, qmbStaff,
      ],
      dont: ['Don’t say an outside office has to see them.', DONT_BILL],
    },
  }),
  one(PACE, {
    clock: {
      figure: '7 days',
      say: 'at most for PACE to schedule or arrange care your team has approved. The visit can be later, but no later than your health needs. Medicine: arranged within 24 hours of the order. A routine visit can take longer to schedule if the delay is out of PACE’s hands.',
      staff: 'at most for PACE to schedule or arrange care the team has approved. Medicine: arranged within 24 hours of the order. A routine visit can take longer if the delay is out of PACE’s hands.',
      rules: [pace('98', '(c)')],
    },
    facts: {
      title: 'What PACE owes you',
      lines: [
        { say: 'It’s responsible for care that meets your needs, day and night, every day of the year.', rules: [pace('98', '(a)')] },
        emergency,
        { say: 'Need urgent care away from home? Call PACE. If it doesn’t answer you within 1 hour, it must cover that care.', rules: [pace('100', '(e)(2)')] },
      ],
    },
    steps: [
      paceAsk('Say what care you need, and by when.'),
      { do: 'Already approved? Ask for the date', say: 'Ask, “When was this approved? What day is it scheduled for?” PACE has 7 days from the approval to schedule it. If that day is too late for your health, say so and ask for a sooner one.', rules: [pace('98', '(c)(2)')] },
      { do: 'Ask about a doctor outside PACE', say: 'If no one at PACE can see you in time, ask the team to approve someone else. Get the yes before you go.' },
      paceNo,
    ],
    calls: PACE_CALLS,
    letter: 'I am ____. I need ____ by ____. [You approved it on ____, and I still have no date.] Please arrange it now, or approve someone outside PACE. If you say no, send me the reason in writing and how to appeal.',
    staff: { say: [PACE_SAY, '“Let’s ask what day your team approved it.”'], who: [paceRequest], dont: ['Don’t book outside care before PACE says yes, except in an emergency.'] },
  }),
];

const treatmentLetter = (happened: string, ask: string): string =>
  `I am ____, member number ____. Dr. ____ is treating me for ____. On ____, ${happened}. My next visit is ____. ${ask} Please send me your decision, the last day covered and my cost in writing. If you say no, send the reason and how to appeal.`;
const LEFT_LETTER = treatmentLetter('my doctor left your network', 'I am asking to finish my treatment with this doctor.');

const care: readonly Sheet[] = [
  two('left', ONE, {
    clock: {
      figure: 'Ask now',
      say: 'Call your plan today and ask to finish treatment with this doctor. The plan must warn you in writing before a doctor leaves its network.',
      staff: 'Call the plan today and ask that the patient finish treatment with this doctor. The plan must warn patients in writing before a doctor leaves its network.',
      rules: [ma('111', '(e)')],
    },
    facts: {
      title: 'What you can ask for',
      lines: [
        checkOne,
        { say: 'If the network can’t give you covered care you need, the plan must cover it outside, at your in-network cost.', rules: [outside, mco('206', '(b)(4), (b)(5)')] },
        { say: 'With full Medicaid, you can join a plan that runs both, once a month, but only one that matches your Medicaid plan. A free counselor can tell you which one does.', rules: [joinMonthly] },
      ],
    },
    steps: [
      { do: 'Read the notice, then call the plan', say: 'Say, “I’m in the middle of treatment. I want to finish it with my doctor.” Give the treatment and the date of your next visit.' },
      { do: 'Ask your doctor to keep seeing you', say: 'Ask if they’ll see you while the plan decides, and what you’d pay. Ask which other plans they’re in.' },
      { do: 'No one else can do it?', say: 'Ask the plan to cover this doctor, or another one, outside its network.', rules: [outside], link: to('no-doctor-in-time', 'dual-one', 'How to ask') },
      oneNo,
    ],
    calls: PLAN_CALLS,
    letter: LEFT_LETTER,
    staff: {
      say: ['“Let’s tell your plan today that you’re in the middle of treatment.”'],
      who: [
        { ask: 'Outside care', can: 'If the network can’t meet the need, ask for it at in-network cost.', rules: [outside] },
        { ask: 'Changing plans', can: 'A patient with full Medicaid can usually join another integrated D-SNP once a month, to line up with their Medicaid plan.', rules: [joinMonthly] },
      ],
      dont: ['Don’t promise a number of days with the doctor who is leaving.', DONT_WIN],
    },
  }),
  two('left', TWO, {
    clock: {
      figure: 'Ask which one',
      say: 'Is your doctor leaving your Medicare plan, your Medicaid, or both? If it’s only one, you may be able to stay.',
      staff: 'Is the doctor leaving the Medicare plan, Medicaid, or both? If it’s only one, the patient may be able to stay.',
    },
    facts: {
      title: 'Because you have both',
      lines: [
        { say: 'Your doctor takes Medicare but not Medicaid? You can often still go. In the QMB program, they can’t bill you for Medicare deductibles, coinsurance or copays. Not in QMB? Ask the office what you’ll owe before you go.', rules: [qmbLaw, handbook] },
        { say: 'A Medicare health plan must warn you in writing before a doctor leaves. A Medicaid health plan must try to, usually 30 days ahead.', rules: [ma('111', '(e)'), mco('10', '(f)(1)')] },
      ],
    },
    steps: [
      { do: 'Leaving your Medicare health plan', say: 'Call that plan and ask to finish your treatment. If its network can’t meet your need, ask it to cover this doctor outside, at your in-network cost.', rules: [outside], link: to('care-interrupted', 'medicare-advantage-left', 'What to do') },
      { do: 'Leaving your Medicaid health plan', say: 'Call that plan and ask to finish your treatment. If no one in its network can give you the care, it must cover it outside.', rules: [mco('206', '(b)(4)')], link: to('care-interrupted', 'medicaid-plan-left', 'What to do') },
      { do: 'In Original Medicare?', say: 'There’s no network to leave. Ask the office if it still takes Medicare. If it doesn’t, ask who else could treat you.', rules: [usc(42, '1395a', '(a)')], link: to('care-interrupted', 'medicare-left', 'What to do') },
      { do: 'Think about changing plans', say: 'If you get Extra Help with drug costs, you can usually leave a Medicare health plan for Original Medicare and a drug plan, once a month. Ask a free counselor first.', rules: [leaveMonthly] },
      twoNo,
    ],
    calls: BOTH_CALLS,
    letter: LEFT_LETTER,
    staff: {
      say: ['“Which one is your doctor leaving: Medicare, Medicaid, or both? Let’s call the office and ask.”'],
      who: [
        { ask: 'Outside care', can: 'Both a Medicare and a Medicaid health plan must cover it when the network can’t give covered care the patient needs.', rules: [outside, mco('206', '(b)(4)')] },
        qmbStaff, helperStaff,
      ],
      dont: ['Don’t promise a number of days with the doctor who is leaving.', 'Don’t tell a QMB they must find an office that takes Medicaid.'],
    },
  }),
  two('left', PACE, {
    clock: {
      figure: 'Care must go on',
      say: 'If your doctor leaves, PACE must still give you the care you need. Ask your team who takes over, and when.',
      staff: 'If a doctor leaves, PACE must still give the patient the care they need. Ask the team who takes over, and when.',
      rules: [pace('98', '(a)')],
    },
    steps: [
      { do: 'Ask who takes over', say: 'Ask your PACE team, “Who is my new doctor? When is my first visit?” Ask that your next treatment and refills don’t slip.' },
      paceAsk('Want to finish treatment with the doctor you have? Ask the team to approve it.'),
      paceNo,
      { do: 'Thinking of leaving PACE?', say: 'You can leave at any time, for any reason. It takes effect on the first of the next month. Line up new coverage and doctors first. A free counselor or 1-800-MEDICARE can help.', rules: [pace('162')] },
    ],
    calls: [PACE_TEAM, SHIP, MEDICARE, MEDICAID],
    letter: 'I am ____. Dr. ____ is treating me for ____ and is leaving PACE on ____. My next visit is ____. Please approve ____ so I can finish my treatment, or tell me who takes over and when. If you say no, send me the reason in writing and how to appeal.',
    staff: { say: ['“Let’s ask your PACE team who takes over, before your next visit is due.”'], who: [paceRequest], dont: ['Don’t tell the patient to leave PACE before new coverage is ready.'] },
  }),
  two('changing', ONE, {
    clock: {
      figure: '90 days',
      say: 'at least, after you join, for treatment Medicare covers that’s already under way. No new approval, even if your doctor is outside the network. Drugs from the pharmacy and care only Medicaid covers aren’t part of this.',
      staff: 'at least, after joining, for Medicare-covered treatment already under way. No new approval, even with a doctor outside the network. Part D drugs and Medicaid-only care aren’t part of this.',
      rules: [ninety],
    },
    facts: {
      title: 'Before you count on it',
      lines: [
        checkOne,
        { say: 'It counts if you’re seeing the doctor now and following the treatment.', rules: [ma('112', '(b)(8)(ii)(B)')] },
        { say: 'For care Medicaid covers, you can keep your provider for a time if stopping could seriously harm you. Your state sets how long.', rules: [mco('62', '(b)')] },
        { say: 'Some companies take new members into their Medicare plan only if you’re in their Medicaid plan too. Ask before you switch.', rules: [ma('514', '(h)(1)(ii)')] },
      ],
    },
    steps: [
      { do: 'Haven’t switched yet?', say: 'Ask your doctor’s office if it takes the new plan. Ask the plan if it runs both your Medicare and your Medicaid.' },
      { do: 'Tell the new plan about your treatment', say: 'Say, “I’m in the middle of treatment.” Name the doctor, the treatment and your next visit. Ask what you’ll pay.' },
      { do: 'Check your medicines', say: 'Ask if the new plan covers each one, before you run out.', link: appeal('medicare-drugs-ending', 'If a drug is refused') },
      { ...oneNo, do: 'Asked for a new approval, or told no?', say: 'Appeal, and say the treatment was already under way when you joined.', rules: [ninety] },
    ],
    calls: PLAN_CALLS,
    letter: treatmentLetter('I joined your plan', 'This treatment was already under way when I joined. Please cover it for at least 90 days with no new approval.'),
    staff: {
      say: ['“Your new plan must keep medical treatment going for at least 90 days. Let’s tell it about yours.”'],
      who: [{ ask: 'Treatment under way', can: 'Send the new plan the treatment plan and the next dates on day one. It can’t ask for a new approval for at least 90 days.', rules: [ninety] }],
      dont: ['Don’t say what it will cost. Ask the plan.', 'Don’t count on the 90 days for Part D drugs.'],
    },
  }),
  two('changing', TWO, {
    clock: {
      figure: '90 days',
      say: 'at least, if you’re joining a Medicare health plan: treatment Medicare covers that’s already under way goes on with no new approval, even outside the network. Drugs from the pharmacy aren’t part of this. Care Medicaid covers has its own rule.',
      staff: 'at least, if the patient is joining a Medicare health plan: Medicare-covered treatment under way goes on with no new approval, even out of network. Not Part D drugs. Medicaid care has its own rule.',
      rules: [ninety],
    },
    facts: {
      title: 'Because you have both',
      lines: [
        { say: 'Changing one doesn’t have to change the other. Ask, “Does this switch change my Medicaid?”' },
        helper,
      ],
    },
    steps: [
      { do: 'Haven’t switched yet?', say: 'Ask your doctor’s office if it takes the new Medicare plan and your Medicaid. A free counselor can compare plans with you.' },
      { do: 'New Medicare health plan', say: 'Call it. Say, “I’m in the middle of treatment.” Name the doctor, the treatment and your next visit.', rules: [ninety], link: to('care-interrupted', 'medicare-advantage-changing', 'What to do') },
      { do: 'New Medicaid health plan', say: 'If stopping could seriously harm you, you can keep your provider for a time. Your state sets how long. Ask your doctor to write what a break in care could do.', rules: [mco('62', '(b)')], link: to('care-interrupted', 'medicaid-plan-changing', 'What to do') },
      { do: 'Moving to Original Medicare?', say: 'You can see anyone who takes Medicare and agrees to see you. Make sure you have a drug plan too, so your medicines don’t stop.', rules: [usc(42, '1395a', '(a)')] },
      twoNo,
    ],
    calls: BOTH_CALLS,
    letter: treatmentLetter('I joined your plan', 'This treatment was already under way when I joined. Please let me finish it with this doctor.'),
    staff: {
      say: ['“Which one is changing: your Medicare, your Medicaid, or both?”', '“Let’s tell the new plan what treatment you’re in the middle of.”'],
      who: [
        { ask: 'New Medicare health plan', can: 'At least 90 days for treatment under way, even out of network, with no new approval.', rules: [ninety] },
        { ask: 'New Medicaid health plan', can: 'Someone who would suffer serious harm, or risk a hospital or institution stay, without continued care.', rules: [mco('62', '(b)')] },
        helperStaff,
      ],
      dont: ['Don’t promise 90 days from Medicaid. The state sets that time.', 'Don’t count on the 90 days for Part D drugs.'],
    },
  }),
  two('changing', PACE, {
    clock: {
      figure: 'Ask before you join',
      say: 'Will PACE keep your doctors, medicines and equipment? Once you join, your care goes through your PACE team.',
      staff: 'Will PACE keep the patient’s doctors, medicines and equipment? Once they join, care goes through the PACE team.',
    },
    facts: {
      title: 'If you join',
      lines: [
        { say: 'Tell the team what care you want to keep. While it makes your first care plan, it must talk over what you asked for, and write down why if it says no.', rules: [pace('121', '(b)(2)')] },
        { say: 'You can leave PACE at any time, for any reason. It takes effect on the first of the next month.', rules: [pace('162')] },
      ],
    },
    steps: [
      { do: 'Make a list', say: 'Write down your doctors, medicines, equipment and next visits. Ask PACE about each one: “Can I keep this?”' },
      { do: 'Ask your doctors', say: 'Ask, “Do you work with this PACE program?” If not, ask who would take over, and have your records sent.' },
      { do: 'Get the answers in writing', say: 'Do this before you sign. Ask when your PACE care starts, so there’s no gap in medicines or visits.' },
      { do: 'Joined, and told no?', say: 'Ask for the care again. If it’s still no, appeal.', rules: [pace('121', '(b)(1), (j)(2)')], link: appeal('pace-before') },
      { do: 'Leaving PACE instead?', say: 'Go back and pick your new coverage. Have it ready before you leave.' },
    ],
    calls: [SHIP, PACE_TEAM, MEDICARE, MEDICAID],
    letter: 'I am ____, and I am joining PACE on ____. Dr. ____ is treating me for ____. My next visit is ____. I want to keep: ____. Please tell me in writing what I can keep, and who will take over the rest.',
    staff: {
      say: ['“Before you sign, let’s list what you want to keep and ask PACE about each one.”'],
      who: [{ ask: 'Handover', can: 'Send the PACE team your notes, the medicine list and the next visit dates before the start date.' }, paceRequest],
      dont: ['Don’t promise they can keep you as their doctor. Ask PACE.'],
    },
  }),
];

const askSupplier: Step = { do: 'Ask the supplier (the company providing it)', say: 'Ask, “What is missing, and who must send it? When did you send the request, and to whom?”' };
const askOrder: Step = { do: 'Ask your doctor’s office', say: 'Ask, “Did you send the signed order and visit note? Do I need another visit? What can I safely use while I wait?”' };
const SAY_WAIT = '“What can you use safely while you wait? Let’s decide that today.”';

const equipment: readonly Sheet[] = [
  one(ONE, {
    clock: {
      figure: '7 days',
      say: 'for your plan to decide, if the item needs approval, once it has the request. For other requests, 14 days. Urgent: 72 hours. It can add 14 days to any of these.',
      staff: 'for the plan to decide, if the item needs approval, once it has the request. For other requests, 14 days. Urgent: 72 hours. It can add 14 days to any of these.',
      rules: [ma('631', '(d)(2)')],
    },
    facts: {
      title: 'Good to know',
      lines: [
        checkOne,
        { say: 'Your plan covers both Medicare and Medicaid items. Medicaid can cover some equipment that Medicare won’t, so ask it to check both.', rules: [notOnList] },
        { say: 'No answer in time counts as a no. You can appeal it.', rules: [ma('634', '(a)')] },
      ],
    },
    steps: [
      askSupplier, askOrder,
      { do: 'Call the plan', say: 'Say, “I need ____. When did you get the request, and when will you decide? Please check both Medicare and Medicaid.” If waiting could seriously harm you, ask for a fast decision.', rules: [ma('631', '(b), (c)')] },
      { do: 'No supplier will take it?', say: 'Ask the plan to find one. If its network can’t, it must cover one outside, at your in-network cost. It can’t force a supplier to say yes. For slow service or repairs, file a complaint with the plan.', rules: [outside, ma('630', '(b)')] },
      oneNo,
    ],
    calls: PLAN_CALLS,
    letter: 'I am ____, member number ____. My doctor ordered ____ on ____. Please decide if it is covered under Medicare or Medicaid, and name a supplier who can bring it. [Waiting could seriously harm my health. Please decide within 72 hours.] Send me your answer in writing. If you say no, send the reason and how to appeal.',
    staff: {
      say: ['“One plan decides this for both Medicare and Medicaid. Let’s ask it to check both.”', SAY_WAIT],
      who: [
        { ask: 'The request, and a fast one', can: 'The patient, or a provider for them, by phone or in writing. If the provider says waiting could seriously harm the patient, the plan must go fast.', rules: [ma('631', '(b), (c)')] },
        { ask: 'Not covered by Medicare', can: 'Ask the plan to decide under Medicaid too. An item can’t be ruled out just because it isn’t on the state’s list.', rules: [notOnList] },
      ],
      dont: [DONT_DATE, 'Don’t stop at a no under Medicare’s rules. Medicaid’s can be wider.'],
    },
  }),
  one(TWO, {
    clock: {
      figure: 'Medicare first',
      say: 'then Medicaid. If the item needs approval, a Medicare health plan or Medicaid has 7 days to decide once it has the request. Urgent: 72 hours. Either can add 14 days.',
      staff: 'then Medicaid. If the item needs approval, a Medicare health plan or Medicaid has 7 days to decide once it has the request. Urgent: 72 hours. Either can add 14 days.',
      rules: [ma('568', '(b)(1), (b)(2)'), ma('572', '(a)(1), (b)(1)'), mco('210', '(d)'), stateDecides],
    },
    facts: {
      title: 'Because you have both',
      lines: [
        { say: 'Medicaid can cover equipment that Medicare doesn’t. You can ask for an item that isn’t on your state’s list.', rules: [notOnList] },
        qmb, helper,
      ],
    },
    steps: [
      { do: 'Ask the supplier who it asked', say: 'Ask, “Did you send this to Medicare, my Medicare plan or Medicaid? What is missing? Do you take both of my cards?” If it takes only one, look for a supplier that takes both.' },
      askOrder,
      { do: 'Ask whoever has the request', say: 'With a Medicare health plan, call the number on that card. With Original Medicare, the supplier deals with Medicare. Ask when the answer is due.', link: to('equipment-stuck', 'medicare', 'More on Original Medicare') },
      { do: 'Medicare said no? Go to Medicaid', say: 'Have the supplier or your doctor send Medicaid the order, the visit note and Medicare’s no. Ask for the answer in writing. If it’s no, the letter must say how to challenge it.', rules: [notOnList, mco('404', '(b)')] },
      twoNo,
    ],
    calls: [MEDICARE, MEDICAID, SHIP],
    letter: 'To my Medicaid plan or state Medicaid office:\nI am ____, Medicaid number ____. My doctor ordered ____ on ____. Medicare or my Medicare plan said no on ____. The order and the no are attached. Please decide if Medicaid will cover it, even if it is not on your list. [Waiting could seriously harm my health. Please decide within 72 hours.] If you say no, send me the reason and how to appeal.',
    staff: {
      say: ['“Medicare looks at this first. If it says no, we’ll ask Medicaid.”', SAY_WAIT],
      who: [
        { ask: 'Items not on the state’s list', can: 'The state must have a way to ask for them. A denial must tell the patient of the right to a hearing.', rules: [notOnList] },
        { ask: 'Fast decision from a Medicaid plan', can: 'If a provider indicates that waiting could seriously harm the patient, the plan must go fast.', rules: [mco('210', '(d)(2)')] },
        helperStaff,
      ],
      dont: [DONT_DATE, 'Don’t stop at Medicare’s no. Send the request to Medicaid with that no attached.'],
    },
  }),
  one(PACE, {
    clock: {
      figure: '3 days',
      say: 'for your PACE team to decide, once it has your request. It can add 5. After a yes, PACE has 7 days to arrange the item.',
      staff: 'for the PACE team to decide, once it has the request. It can add 5. After a yes, PACE has 7 days to arrange the item.',
      rules: [pace('121', '(i)'), pace('98', '(c)(2)')],
    },
    facts: { title: 'Good to know', lines: [{ say: 'You owe no deductible or copay for anything your PACE team approves.', rules: [handbook] }] },
    steps: [
      { do: 'Ask any PACE staff who care for you', say: 'Say, “I need ____. Please treat this as a request.” Staff must bring it to your team within 3 days. Ask what day the answer is due.', rules: [pace('121', '(d), (e)(1), (i)')] },
      { do: 'Have the order sent to PACE', say: 'Did a doctor outside PACE order it? Ask that office to send PACE the order and the visit note.' },
      { do: 'Approved, but it hasn’t come?', say: 'Ask, “What day was it approved? Who is bringing it, and when?” Ask what you can safely use until then.', rules: [pace('98', '(c)(2)')] },
      paceNo,
    ],
    calls: PACE_CALLS,
    letter: 'I am ____. I need ____ because ____. [You approved it on ____, and it still hasn’t come.] Please tell me the day you will decide, or the day it will arrive. If you say no, send me the reason in writing and how to appeal.',
    staff: { say: [PACE_SAY, SAY_WAIT], who: [paceRequest], dont: ['Don’t send the order to a Medicare supplier. PACE arranges it.', DONT_DATE] },
  }),
];

const rulesSheets: readonly Sheet[] = [
  one(ONE, {
    clock: {
      figure: 'One plan to ask',
      say: 'It runs both your Medicare and your Medicaid, so one letter can ask for the rules of both.',
      staff: 'It runs both the patient’s Medicare and Medicaid, so one letter can ask for the rules of both.',
      rules: [ma('561')],
    },
    facts: {
      title: 'What your plan owes you',
      lines: [
        { say: 'Its list of what needs approval, posted online each year, except for drugs.', rules: [ma('122', '(c)(1)'), mco('210', '(f)(1)')] },
        { say: 'After a no, your case file, free, if you or someone acting for you asks.', rules: [ma('633', '(c)')] },
        { say: 'Help with forms and with each step of an appeal or complaint.', rules: [ma('629', '(e)')] },
        { say: 'From 2027, one card for both and one health assessment for both.', rules: [oneCard, oneAssessment] },
      ],
    },
    steps: [
      { do: 'Check that it’s one plan for both', say: 'Call and ask, “Do you run both my Medicare and my Medicaid? Do I have one appeal for both?” Trust that answer over the number of cards you have.' },
      { do: 'Send the words below', say: 'Use mail or the plan’s secure website. Keep a copy.' },
      { do: 'Search what arrives', say: 'Look for the name of your item and the words “prior authorization.” Check the Medicare part and the Medicaid part.' },
      oneNo,
    ],
    calls: PLAN_CALLS,
    letter: 'I am ____, member number ____. Please send me in writing:\n1. My member handbook for ____ (year), for both Medicare and Medicaid.\n2. Your current list of items and services that need approval first.\n3. The rules you use to decide on ____, under Medicare and under Medicaid.\n\nIf you can’t send something, please tell me why. My address is ____.\n\n[Signature and date]',
    staff: {
      say: ['“Let’s ask your plan for this in writing, for both Medicare and Medicaid.”'],
      who: [
        { ask: 'Which appeal applies', can: 'Ask the plan, “Is this an applicable integrated plan?” If yes, one joined process replaces the separate ones.', rules: [ma('561'), ma('629', '(a)')] },
        { ask: 'Better state rules', can: 'A state can set shorter times or stronger notices for these plans. Go by the plan’s notice when it’s better for the patient.', rules: [ma('629', '(c)')] },
      ],
      dont: ['Don’t judge by the cards. A patient may still be carrying old ones.', 'Don’t rely on a posted list without checking its date.'],
    },
  }),
  one(TWO, {
    clock: {
      figure: 'Two sets of rules',
      say: 'Ask for both: one from Medicare or your Medicare plan, one from Medicaid.',
      staff: 'Ask for both: one from Medicare or the Medicare plan, one from Medicaid.',
    },
    facts: {
      title: 'Because you have both',
      lines: [
        helper,
        { say: 'Medicare health plans and Medicaid must each post a list of what needs approval, except for drugs.', rules: [ma('122', '(c)(1)'), mco('210', '(f)(1)'), cfr(42, 440, '230', '(e)(3)(i)')] },
        { say: 'After a Medicaid health plan says no, you can have copies of your records and the rules it used, free.', rules: [mco('404', '(b)(2)')] },
      ],
    },
    steps: [
      { do: 'First, find out what you have', say: 'Ask your Medicaid office, “Am I in the QMB program? Am I in a Medicaid health plan, and which one?” If you have a Medicare plan, ask it, “Are you a D-SNP?”' },
      { do: 'In a Medicare health plan?', say: 'Send it the words below.', link: to('plan-rules', 'medicare-advantage', 'What it must share') },
      { do: 'In Original Medicare?', say: 'Its rules are public. Look up your item on Medicare.gov, or call 1-800-MEDICARE.', link: to('plan-rules', 'medicare', 'Where to look') },
      { do: 'In a Medicaid health plan?', say: 'Send that plan the words below too.', link: to('plan-rules', 'medicaid-plan', 'What it must share') },
      { do: 'Medicaid run by the state?', say: 'Send the words below to the state Medicaid office. Ask for the state’s written policy on your item.', link: to('plan-rules', 'medicaid-state', 'What it must share') },
    ],
    calls: BOTH_CALLS,
    letter: 'I am ____, member number ____. I have both Medicare and Medicaid. Please send me in writing:\n1. The handbook or document that sets my coverage for ____ (year).\n2. Your current list of items and services that need approval first.\n3. The rules you use to decide on ____.\n4. How you work with my other coverage when both cover the same care.\n\nIf you can’t send something, please tell me why. My address is ____.\n\n[Signature and date]',
    staff: {
      say: ['“You have two sets of rules. Let’s ask for both in writing.”', '“Let’s call Medicaid and ask if you’re in the QMB program.”'],
      who: [helperStaff, { ask: 'What a Medicaid plan’s denial must offer', can: 'Copies of the records and criteria used, free, on request.', rules: [mco('404', '(b)(2)')] }],
      dont: ['Don’t use one program’s rules to say what the other covers.', 'Don’t rely on a posted list without checking its date.'],
    },
  }),
  one(PACE, {
    clock: {
      figure: 'Every year',
      say: 'PACE must give you its appeal steps in writing: when you join, at least once a year, and each time it says no. Don’t have them? Ask today.',
      staff: 'PACE must give the patient its appeal steps in writing: at enrollment, at least once a year, and with each no.',
      rules: [pace('122', '(b)')],
    },
    facts: {
      title: 'Rules worth knowing',
      lines: [
        { say: 'You owe no deductible or copay for any drug, service or care your team approves.', rules: [handbook] },
        { say: 'Once your team has a request, it has 3 days to decide, and can add 5. PACE has 30 days to answer an appeal, or 72 hours if it’s urgent.', rules: [pace('121', '(i)'), pace('122', '(c)(6), (f)')] },
        { say: 'You can leave at any time. It takes effect on the first of the next month.', rules: [pace('162')] },
      ],
    },
    steps: [
      { do: 'Ask your PACE team for the papers', say: 'Use the words below. Ask for your care plan as well as the appeal steps.' },
      { do: 'Want a certain service?', say: 'PACE decides by what you need, not only by a list. Ask for the service, and you’ll get a decision.', rules: [pace('121', '(b), (g), (i)')] },
      { do: 'Told no?', say: 'It must give you the reason in writing. Then you can appeal.', rules: [pace('121', '(j)(2)')], link: appeal('pace-before') },
    ],
    calls: PACE_CALLS,
    letter: 'I am ____. Please send me in writing:\n1. My current care plan.\n2. Your steps for asking for a service and for appealing a no.\n3. Your decision on ____, with the reason if it is no.\n\nMy address is ____.\n\n[Signature and date]',
    staff: {
      say: ['“Your PACE team has to give you its appeal steps in writing. Let’s ask for them.”'],
      who: [{ ask: 'What a denial must say', can: 'The specific reason, the results of the in-person check, and how to appeal, fast or standard.', rules: [pace('121', '(j)(2)')] }, paceRequest],
      dont: ['Don’t use Medicare or Medicaid coverage lists to tell the patient what PACE will cover.'],
    },
  }),
];

export const DUALS: Family = {
  'insurer-says-no': insurer,
  'no-doctor-in-time': doctor,
  'care-interrupted': care,
  'equipment-stuck': equipment,
  'plan-rules': rulesSheets,
};
