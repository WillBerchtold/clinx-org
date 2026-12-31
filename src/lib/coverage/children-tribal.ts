/** CHIP (children's coverage) and the Indian Health Service: the sheet a reader sees in each of the five sections, with the rule behind each line. */
import { MEDICAID, appeal, cfr, mco, page } from '../patient-sources';
import type { Call, Fact, Rule, Staff, Step, Who } from '../patient-types';
import type { Family } from './index';
import { kindName } from './kinds';

const chip = (section: string, at = ''): Rule => cfr(42, 457, section, at);
const prc = (section: string, at = ''): Rule => cfr(42, 136, section, at);
const law = (section: string, at = ''): Rule => page(`25 U.S.C. ${section}${at}`, `https://www.govinfo.gov/link/uscode/25/${section}?link-type=html`);

/* CHIP. The reader is a parent. */

const CHIP = kindName('chip');
const KIDS: Call = { who: 'InsureKidsNow', tel: '1-877-543-7669', say: 'Reaches your state’s CHIP program' };
const CHIP_AGENCY: Call = { ...MEDICAID, who: 'Your state’s CHIP or Medicaid agency' };
const CHIP_PLAN: Call = { who: 'Your child’s health plan', say: 'The number on the card, if it names a plan' };
const CHIP_CALLS: readonly Call[] = [CHIP_PLAN, KIDS, CHIP_AGENCY];

/** CHIP that is run as Medicaid has Medicaid's rules, so the reader is sent to that sheet of the same section. */
const which = (href: string): Step => ({
  do: 'Find out which CHIP your child has',
  say: 'Ask your state’s CHIP office: “Is this Medicaid, or separate CHIP? Is my child in a health plan?” If it’s Medicaid, use a Medicaid sheet: “through a health plan” if the card names one, “run by the state” if not. This sheet is for separate CHIP.',
  rules: [chip('70', '(a), (c)')],
  link: { href, label: 'Medicaid through a health plan' },
});

const appealRules: readonly Rule[] = [mco('402', '(c)(2)(ii)'), chip('1260', '(b)(1)')];
const planTime: readonly Rule[] = [mco('408', '(b)(2), (b)(3), (c)(1)'), chip('1260', '(e)(1)')];
const outsideTime: readonly Rule[] = [chip('1260', '(b)(2), (e)(3)'), chip('1160', '(b)')];

const chipClock = {
  figure: '60 days',
  say: 'to appeal to your child’s health plan, from the date on its letter. No health plan? Your state sets the date to ask for a review. Look for it on the letter, or call and ask.',
  staff: 'for the family to appeal to the child’s health plan, from the date on its letter. With no health plan, the state sets the date to ask for a review.',
  rules: [...appealRules, chip('1180')],
};
const chipOutside: Step = {
  do: 'Still no, or no answer on time? Go outside the plan',
  say: 'Ask the state for an “external review.” Someone other than the plan decides. Your state sets the last day to ask. It’s on the plan’s answer. The plan’s appeal and this review must both be decided within 90 days of when you first asked. Some states use their insurance review instead, with its own dates.',
  rules: [...outsideTime, chip('1150', '(b)'), chip('1120', '(a)(2)')],
};
const chipFile: Step = {
  do: 'Ask for your child’s file',
  say: 'You can see the records used to decide, and add your own. A health plan must give you copies free.',
  rules: [chip('1140', '(d)(2), (d)(3)'), mco('404', '(b)(2)')],
};
const chipLetter = (what: string, extra = ''): string => `To: [health plan, or the state office named on your letter]

I am the parent or guardian of ____, member number ____. On ____ you said no to ${what}. I am appealing for my child [no health plan: asking for a review].

My child needs this because ____.
${extra}Please send me the reason in writing, my child’s file and the rules you used. Please tell me how to ask for an outside review if you still say no.

You can reach me at ____.

Signature and date: ____`;
const FAST_LINE = '[Keep this line only if it’s true: Waiting could seriously harm my child’s health. Please decide within 72 hours.]\n';

const chipWho: Who = { ask: 'Appeal or outside review', can: 'The parent, for the child. A provider or another representative can, if state law allows it and the family agrees in writing.', rules: [chip('1260', '(b)(2), (b)(3)')] };
const chipFastWho: Who = { ask: 'Fast outside review', can: 'It takes the child’s physician or the health plan to say that waiting could seriously jeopardize life, health or function. Then it’s 72 hours for each level.', rules: [chip('1160', '(b)(2)')] };
const chipReason: Who = { ask: 'The reason', can: 'Where the state itself decides, it must give your clinic a specific reason for refusing a request made in advance, except for drugs.', rules: [chip('732', '(a)')] };
const SAY_WHICH = '“Let’s call and ask if this is Medicaid or separate CHIP. The next step depends on it.”';
const DONT_HEARING = 'Don’t send a separate CHIP family to a Medicaid fair hearing. Their next step is the state’s outside review.';
const DONT_WIN = 'Don’t promise the plan or the state will say yes.';
const DONT_WITHOUT = 'Don’t file for the family without their written consent.';

const approvalTime: readonly Rule[] = [chip('495', '(d)(2)'), mco('210', '(d)'), chip('1230', '(d)')];
const outOfNetwork: readonly Rule[] = [mco('206', '(b)(4), (b)(5)'), chip('1230', '(a)')];
const transition: readonly Rule[] = [mco('62', '(b)'), chip('1216')];
const doctorNotice: readonly Rule[] = [mco('10', '(f)(1)'), chip('1207')];
const chipNo = (say = 'Appeal. Read the date on the letter first, and ask for a fast answer if waiting could seriously harm your child.'): Step => ({ do: 'If the answer is no', say, link: appeal('chip-before') });

/* The Indian Health Service, and Purchased/Referred Care: outside care that IHS or a Tribe pays for. */

const IHS = kindName('ihs');
const PRC_OFFICE: Call = { who: 'The Purchased/Referred Care office', say: 'Call your IHS or tribal clinic and ask for it' };
const HEALTHCARE: Call = { who: 'HealthCare.gov', tel: '1-800-318-2596', say: 'Apply for Medicaid, CHIP or a plan' };
const IHS_CALLS: readonly Call[] = [PRC_OFFICE, HEALTHCARE, MEDICAID];

const emergency: readonly Rule[] = [prc('24', '(c)'), law('1646')];
const firstYes: readonly Rule[] = [prc('24', '(a), (b)')];
const lastPayer: readonly Rule[] = [prc('61', '(b), (c)'), law('1623', '(b)')];

const TRIBAL: Fact = { say: 'A Tribe may run your clinic or its outside care program, with its own steps. Ask: “What are your deadlines, and where do I appeal?” At an urban Indian clinic, ask which office handles outside care for you.' };
const OTHER_RIGHTS: Fact = { say: 'IHS isn’t insurance. If you also have Medicaid, Medicare or private insurance, you have all the rights that come with it. Pick that coverage at the top of this page too.' };
const ihsFacts = (...lines: readonly Fact[]) => ({ title: 'Good to know', lines: [...lines, OTHER_RIGHTS, TRIBAL] });

const ihsAsk: Step = {
  do: 'Say why, in writing',
  say: 'Have new facts, like a doctor’s note? Ask the Service Unit Director to look again (a “reconsideration”). Nothing new? Appeal to the Area Director. The denial letter must give the reason, so answer it.',
  rules: [prc('25', '(a)')],
};
const ihsNext: Step = {
  do: 'Still no? You can go higher',
  say: 'After a second no from the Service Unit, you have 30 days to appeal to the Area Director. After a no there, 30 days to appeal to the Director of IHS, whose answer is final. Each time, count from the day you get the letter.',
  rules: [prc('25', '(b), (c)')],
};
const ihsOther: Step = {
  do: 'Use or apply for other coverage',
  say: 'IHS pays last. It won’t pay the part that Medicaid, Medicare, private insurance or a state program pays, or would pay if you applied. It can still pay the rest. Apply now if you may qualify, and keep proof that you did.',
  rules: lastPayer,
};
const ihsNo: Step = { do: 'If the answer is no', say: 'Ask for it in writing, with the reason. You have 30 days from the day you get the letter to ask again or appeal.', rules: [prc('25', '(a)')], link: appeal('ihs-before') };
const ihsLetter = (what: string): string => `To: [Service Unit Director, if I am sending new facts / Area Director, if I am not]

My name is ____. My date of birth is ____. My chart number is ____.
I got your letter on ____. It denied ${what}.

[I am asking you to reconsider. New information is attached: ____ / I am appealing.]
My reasons are ____.
[I applied for ____ on ____. The answer was ____.]

Please send me your decision in writing. You can reach me at ____.

Signature and date: ____`;

const ihsAppealWho: Who = { ask: 'Another look, or an appeal', can: 'The patient, in writing, with the reasons. Your clinic can help write it and supply new medical facts.', rules: [prc('25', '(a)')] };
const ihsTellWho: Who = { ask: 'Telling the PRC office', can: 'The patient, someone acting for them, or the provider. Send what shows the medical need and who the patient is.', rules: [prc('24', '(b), (c)')] };
const ihsOrder: Who = { ask: 'Purchase order', can: 'The PRC office issues it to the provider. Without one, PRC makes no payment.', rules: [prc('24', '(a)')] };
const SAY_PRC = '“Let’s call the Purchased/Referred Care office together before you go.”';
const DONT_REFERRAL = 'Don’t treat a referral as a promise to pay. Ask for the purchase order.';
const DONT_TRIBE = 'Don’t assume a Tribe’s program uses the IHS steps. Ask it.';

const staff = (say: readonly string[], who: readonly Who[], dont: readonly string[]): Staff => ({ say, who, dont });

export const CHILDREN_AND_TRIBAL: Family = {
  'insurer-says-no': [
    {
      id: 'chip-before', picks: ['before', 'chip'],
      which: `${CHIP}. Care your child still needs.`, staffWhich: `${CHIP}. Care the child still needs.`,
      clock: chipClock,
      steps: [
        which('/patients/insurer-says-no/#medicaid-plan-before'),
        { do: 'Card names a health plan? Appeal to it', say: 'Call or write. It has 30 days to answer. If waiting could seriously harm your child, ask for a fast appeal: 72 hours. It can add 14 days to either. Ask your child’s doctor to back you up.', rules: [mco('402', '(c)(3)(ii)'), ...planTime] },
        { do: 'No health plan? Ask the state', say: 'Ask for the review named on your letter. It must be done within 90 days, or 72 hours if your child’s doctor says waiting could seriously harm them.', rules: [chip('1130', '(b)'), chip('1160', '(b)')] },
        chipOutside, chipFile,
      ],
      calls: CHIP_CALLS,
      letter: chipLetter('____', FAST_LINE),
      staff: staff([SAY_WHICH, '“You can appeal for your child. We can write down why they need this.”'], [chipWho, chipFastWho, chipReason], [DONT_HEARING, DONT_WITHOUT, DONT_WIN]),
    },
    {
      id: 'chip-after', picks: ['after', 'chip'],
      which: `${CHIP}. Care your child already had.`, staffWhich: `${CHIP}. Care the child already had.`,
      clock: chipClock,
      steps: [
        which('/patients/insurer-says-no/#medicaid-plan-after'),
        { do: 'Before you pay, call the clinic that billed you', say: 'Ask: “Did you bill my child’s CHIP? Was the claim filled in right? Can you send it again?” Compare the bill with your CHIP approval letter, which lists any copays you owe.', rules: [chip('340', '(e)(1)(i)(C)')] },
        { do: 'Claim was right, and still no? Appeal', say: 'With a health plan, appeal to it by phone or in writing. It has 30 days to answer and can add 14. With no health plan, ask the state for the review named on your letter.', rules: [mco('402', '(c)(3)(ii)'), ...planTime, chip('1130', '(b)')] },
        chipOutside, chipFile,
      ],
      calls: [{ who: 'The clinic or hospital that billed you', say: 'The number on the bill' }, ...CHIP_CALLS],
      letter: chipLetter('paying for ____, which my child got on ____'),
      staff: staff(
        ['“Let us check the claim first. If the mistake is ours, we’ll fix it.”', SAY_WHICH],
        [chipWho, { ask: 'What the family owes', can: 'The CHIP approval notice states any premiums, enrollment fees and cost sharing. Check the bill against it.', rules: [chip('340', '(e)(1)(i)(C)')] }],
        ['Don’t send a family to appeal a claim that was only filled in wrong. The clinic fixes that.', DONT_HEARING],
      ),
    },
    {
      id: 'chip-ending', picks: ['ending', 'chip'],
      which: `${CHIP}. Care your child is getting now.`, staffWhich: `${CHIP}. Care the child is getting now.`,
      clock: {
        figure: 'Ask today',
        say: 'Appeal, and ask for the care to go on until there’s a decision. Ask the plan and the state if they allow that. CHIP’s federal rules don’t promise it when one service is cut.',
        staff: 'The family appeals and asks for the care to go on. Ask the plan and the state if they allow that. CHIP’s federal rules don’t promise it when one service is cut.',
        rules: [chip('1170'), chip('1260', '(c)(1)')],
      },
      steps: [
        { do: 'Call the number on the letter', say: 'Say: “I’m appealing for my child. Will you keep this care going while you decide? Please tell me in writing.” Write down the date and who you spoke to.' },
        which('/patients/insurer-says-no/#medicaid-plan-ending'),
        { do: 'Ask for a fast answer', say: 'Ask your child’s doctor to say how stopping could seriously harm them. A health plan then has 72 hours, and can add 14 days. With no plan, ask the state for a fast review: 72 hours. A regular plan appeal can be filed up to 60 days from the date on the letter.', rules: [...planTime, chip('1160', '(b)(2)'), ...appealRules] },
        { do: 'Plan still says no? Go outside it', say: 'Ask the state for a fast “external review” the same day. Someone other than the plan decides, within 72 hours if the doctor says it’s urgent.', rules: [...outsideTime, chip('1150', '(b)')] },
        { do: 'Being dropped from CHIP altogether?', say: 'That’s different. Ask for a review and to stay covered until it’s decided. Do it before the coverage ends, and no later than the date on the letter. The state must give you the chance to keep coverage during the review, even if you’re behind on premiums.', rules: [chip('1130', '(a)(3)'), chip('1170', '(a)')] },
      ],
      calls: CHIP_CALLS,
      letter: chipLetter('____, which my child is getting now', `Please keep this care going while you decide. If you won’t, tell me why in writing.\n${FAST_LINE}`),
      staff: staff(
        ['“Let’s call now and ask two things: a fast appeal, and whether the care can go on.”', '“We’ll write what could happen if it stopped.”'],
        [chipWho, chipFastWho, { ask: 'Loss of CHIP itself', can: 'The family can ask for a review and for enrollment and benefits to continue while it’s pending.', rules: [chip('1170', '(a)')] }],
        ['Don’t promise the care will continue during the appeal.', 'Don’t quote Medicaid’s 10-day rule for keeping care. It isn’t a separate CHIP rule.', DONT_HEARING],
      ),
    },
    {
      id: 'ihs-before', picks: ['before', 'ihs'],
      which: `${IHS}. Care you still need.`, staffWhich: `${IHS}. Care they still need.`,
      clock: {
        figure: '30 days',
        say: 'from the day you get the denial letter to ask for another look or appeal. This is for care outside IHS, which it pays for through Purchased/Referred Care (PRC).',
        staff: 'from the day the patient gets the denial letter to ask for another look or appeal. This is for outside care paid through Purchased/Referred Care (PRC).',
        rules: [prc('25', '(a)')],
      },
      facts: ihsFacts(),
      steps: [
        { do: 'No letter yet? Get the yes before you go', say: 'Call the PRC office before the visit. Ask: “Is this approved? Has a purchase order been sent to the doctor?” Without that order, PRC won’t pay. If it says no, ask for a letter with the reason.', rules: [...firstYes, prc('25', '(a)')] },
        ihsAsk, ihsNext, ihsOther,
      ],
      calls: IHS_CALLS,
      letter: ihsLetter('____'),
      staff: staff([SAY_PRC, '“Do you have new medical facts to send? That decides who your letter goes to.”'], [ihsAppealWho, ihsTellWho, ihsOrder], [DONT_REFERRAL, DONT_TRIBE]),
    },
    {
      id: 'ihs-after', picks: ['after', 'ihs'],
      which: `${IHS}. Care you already had.`, staffWhich: `${IHS}. Care they already had.`,
      clock: {
        figure: '72 hours',
        say: 'from the start of emergency care outside IHS to tell the Purchased/Referred Care (PRC) office. If you’re an elder or have a disability, 30 days. Already denied? You have 30 days from the day you get the letter to appeal.',
        staff: 'from the start of outside emergency care to tell the Purchased/Referred Care (PRC) office. For an elder or a person with a disability, 30 days. After a denial, 30 days from getting the letter to appeal.',
        rules: [...emergency, prc('25', '(a)')],
      },
      facts: ihsFacts(),
      steps: [
        { do: 'Call the PRC office now', say: 'Say: “I’m reporting emergency care on [date] at [hospital].” Give the reason. A relative or the hospital can call for you. Write down who took the call. Past 72 hours? Call anyway and say why. The office can allow more time for a good reason.', rules: [prc('24', '(c)')] },
        { do: 'Got a bill for care IHS approved?', say: 'You owe nothing for it. Send the biller or debt collector a copy of the approval, and tell the PRC office.', rules: [law('1621u', '(a)')] },
        { do: 'Have the hospital bill other coverage first', say: 'IHS pays last. Give the hospital your Medicaid, Medicare or insurance card. No coverage? Apply for what you may qualify for, because PRC can refuse to pay if you don’t.', rules: lastPayer },
        { do: 'Denied? Answer in writing', say: 'You have 30 days from the day you get the letter. With new facts, ask the Service Unit Director to look again. Without any, appeal to the Area Director.', rules: [prc('25', '(a)')] },
        ihsNext,
      ],
      calls: [PRC_OFFICE, { who: 'The hospital’s billing office', say: 'Ask it to call PRC and to hold the bill' }, HEALTHCARE, MEDICAID],
      letter: ihsLetter('payment for care I got on ____ at ____'),
      staff: staff(
        ['“Were you treated in an emergency? Let’s call the PRC office right now.”', '“If IHS approved this care, you don’t owe for it. We’ll sort it out with them.”'],
        [
          ihsTellWho,
          { ask: 'An answer on your claim', can: 'Once you notify it of a claim, IHS has 5 working days to send a purchase order or a denial. If it doesn’t, it must accept the claim as valid.', rules: [law('1621s', '(a), (b)')] },
          { ask: 'Care that wasn’t an emergency', can: 'Notice was due before the care. The PRC office may accept it within 72 hours after the start, for good cause.', rules: [prc('24', '(b)(1), (b)(2)')] },
          ihsAppealWho,
        ],
        ['Don’t bill the patient for care IHS authorized.', 'Don’t leave the call to the patient. Your clinic can make it.', DONT_TRIBE],
      ),
    },
    {
      id: 'ihs-ending', picks: ['ending', 'ihs'],
      which: `${IHS}. Care you’re getting now.`, staffWhich: `${IHS}. Care they’re getting now.`,
      clock: {
        figure: '30 days',
        say: 'from the day you get a denial letter to appeal. But call the Purchased/Referred Care (PRC) office today: outside visits need its approval first.',
        staff: 'from the day the patient gets a denial letter to appeal. Call the Purchased/Referred Care (PRC) office today: outside visits need its approval first.',
        rules: [prc('25', '(a)'), ...firstYes],
      },
      facts: ihsFacts(),
      steps: [
        { do: 'Ask what is ending, and why', say: 'Ask the PRC office: “Did my approval run out, or was more care denied? What do you need to approve more? Will you pay while you decide?” Ask for the answers in writing.' },
        { do: 'Get more visits approved before you go', say: 'Ask your doctor to send the PRC office a new request that says what would happen if care stopped. Check that a purchase order was sent. Without one, PRC won’t pay.', rules: firstYes },
        { do: 'Is it Medicaid or a plan that’s cutting the care?', say: 'Follow that coverage’s steps first. With a Medicaid health plan, you may have only 10 days to ask it to keep the care going. With Medicare, call the reviewer on a hospital notice before you leave, or on a nursing facility or home health notice by noon the next day.', rules: [mco('420', '(a)'), cfr(42, 405, '1206', '(b)(1)'), cfr(42, 422, '626', '(a)(1)')], link: appeal('medicaid-plan-ending', 'Medicaid: keep care going') },
        ihsAsk, ihsNext,
      ],
      calls: IHS_CALLS,
      letter: ihsLetter('more of this care: ____. I am in the middle of treatment'),
      staff: staff(
        ['“Let’s find out who is stopping this: PRC, Medicaid or your insurance. Each has its own deadline.”', '“We’ll send what they need to approve more visits.”'],
        [ihsTellWho, ihsOrder, ihsAppealWho],
        ['Don’t promise PRC will pay during an appeal. Get its answer in writing.', DONT_REFERRAL, DONT_TRIBE],
      ),
    },
  ],
  'no-doctor-in-time': [
    {
      id: 'chip', picks: ['chip'], which: `${CHIP}.`, staffWhich: `${CHIP}.`,
      clock: {
        figure: '7 days',
        say: 'for an answer, if the visit needs approval first. Urgent: 72 hours. Either can take up to 14 more. A state law on approvals may set other times.',
        staff: 'for an answer, if the visit needs approval first. Urgent: 72 hours. Either can take up to 14 more. A state law on approvals may set other times.',
        rules: approvalTime,
      },
      facts: {
        title: 'What a CHIP health plan owes your child',
        lines: [
          { say: 'If its network can’t give covered care your child needs, it must cover that care outside, on time, at no extra cost to you.', rules: outOfNetwork },
          { say: 'You can get a second opinion free.', rules: [mco('206', '(b)(3)'), chip('1230', '(a)')] },
          { say: 'In any separate CHIP, a child with a serious or long-lasting condition must have a way to see specialists who know it.', rules: [chip('495', '(c)')] },
        ],
      },
      steps: [
        which('/patients/no-doctor-in-time/#medicaid-plan'),
        { do: 'Call the health plan', say: 'Say: “My child needs a ____. The first date I can get is ____. Please find someone sooner, or approve someone outside your network.” Write down the date and who you spoke to.', rules: outOfNetwork },
        { do: 'Look for an office that will say yes', say: 'Ask: “Would you see my child if the plan approves? Will you take its payment?” Get the plan’s approval in writing before you go.' },
        { do: 'No health plan? Call the state', say: 'Ask the CHIP office which specialists take your child’s coverage, and what it does when none can see them soon.' },
        chipNo('Appeal. A delay counts too: you can ask for a review when care is late, not only when it’s refused.'),
      ],
      calls: CHIP_CALLS,
      letter: 'I am the parent or guardian of ____, member number ____. My child needs ____ by ____. These network offices can’t see them in time: ____. Please approve ____, which has agreed to see my child, at no extra cost to us. [This is urgent. My child’s doctor says waiting could seriously harm them.] If you say no, send the reason and how to appeal.',
      staff: staff(
        ['“Let’s call the plan and ask for a sooner date or an outside doctor.”', SAY_WHICH],
        [
          { ask: 'Outside care', can: 'A CHIP health plan must cover it for as long as its own network can’t provide it.', rules: outOfNetwork },
          { ask: 'Review of a delay', can: 'The state’s outside review covers delays and failure to approve or furnish care in time. With a health plan, appeal to it first.', rules: [chip('1130', '(b)'), chip('1260', '(b)(2)')] },
          chipWho,
        ],
        ['Don’t say an outside office has to see the child.', 'Don’t book outside the network before the plan approves.'],
      ),
    },
    {
      id: 'ihs', picks: ['ihs'], which: `${IHS}.`, staffWhich: `${IHS}.`,
      clock: {
        figure: 'Ask for a referral',
        say: 'If your clinic can’t give you the care, Purchased/Referred Care (PRC) may pay for it elsewhere. When money is short, it goes first to those with the greatest medical need.',
        staff: 'If IHS can’t provide the care, Purchased/Referred Care (PRC) may pay for it elsewhere. When money is short, care is ranked by medical need.',
        rules: [prc('23', '(a), (e)')],
      },
      facts: ihsFacts(
        { say: 'PRC depends on where you live. You must live in its service area. All of Alaska, Nevada and Oklahoma are service areas. In many other places it’s a reservation and the counties around it. Off a reservation, you also need to belong to the local Tribe or have close ties to it.', rules: [prc('22', '(a)'), prc('23', '(a)')] },
      ),
      steps: [
        { do: 'Ask your clinic for the first opening', say: 'Ask: “Is there an earlier visit, a video visit, or another IHS or tribal clinic? If not, will you refer me outside?”' },
        { do: 'Call the PRC office before you go anywhere', say: 'Ask: “Is my referral approved? What priority did it get? Has a purchase order gone out?” A referral alone doesn’t mean PRC will pay.', rules: firstYes },
        { do: 'Ranked too low? Send more facts', say: 'Ask your doctor to tell the PRC office what has changed, how bad it is, and what waiting could do.', rules: [prc('23', '(e)')] },
        { do: 'Use other coverage in the meantime', say: 'With Medicaid, Medicare or insurance, you can also look for a doctor who takes it. Pick it at the top of this page. If you have none, apply. PRC expects you to use what you can get.', rules: lastPayer },
        ihsNo,
      ],
      calls: IHS_CALLS,
      letter: 'My name is ____ and my chart number is ____. I need ____. The first visit my clinic can give me is ____. Please approve Purchased/Referred Care with ____. Waiting could ____. Please tell me what priority my request has. If you say no, send me the reason in writing and how to appeal.',
      staff: staff(
        [SAY_PRC, '“Has anything gotten worse since the referral? We’ll send that to them.”'],
        [ihsTellWho, { ask: 'Priority', can: 'Set by relative medical need when funds don’t cover all the care needed. Send records that show the need.', rules: [prc('23', '(e)')] }, ihsOrder],
        [DONT_REFERRAL, 'Don’t promise a date or a priority.', DONT_TRIBE],
      ),
    },
  ],
  'care-interrupted': [
    {
      id: 'chip-left', picks: ['left', 'chip'],
      which: `${CHIP}. Your child’s doctor is leaving.`, staffWhich: `${CHIP}. The child’s doctor is leaving.`,
      clock: {
        figure: '30 days’ warning',
        say: 'is what a CHIP health plan should give you, if your child sees this doctor regularly or for primary care. If the plan learns late, it has 15 days to write to you.',
        staff: 'is what a CHIP health plan should give families whose child sees the doctor regularly or for primary care, or 15 days from the termination notice if that’s later.',
        rules: doctorNotice,
      },
      steps: [
        { do: 'Ask the plan to let your child finish treatment', say: 'Call the number on the card. Say: “My child is in the middle of treatment with Dr. ____. Can we stay until it’s done? For how long, and what will we pay?” Ask for the answer in writing.' },
        { do: 'No one else in the plan can do it?', say: 'Then the plan must cover the care outside its network, for as long as it has no one, at no extra cost to you. Ask it to approve your child’s own doctor.', rules: outOfNetwork, link: { href: '/patients/no-doctor-in-time/#chip', label: 'How to ask' } },
        { do: 'Get ready for the change', say: 'Ask the old office to send the records and refill medicines. Book the new doctor now. If you have no health plan, ask the state’s CHIP office who takes your child’s coverage.' },
        which('/patients/care-interrupted/#medicaid-plan-left'),
        chipNo(),
      ],
      calls: CHIP_CALLS,
      letter: 'I am the parent or guardian of ____, member number ____. Dr. ____ is treating my child for ____ and is leaving your network on ____. The next visit is ____. Please let my child finish treatment with this doctor. Send me your decision, the last day covered and our cost in writing. If you say no, send the reason and how to appeal.',
      staff: staff(
        ['“Let’s ask the plan today if your child can finish treatment with this doctor.”', '“We’ll send the records and make sure the medicines don’t run out.”'],
        [{ ask: 'Outside care', can: 'The plan must cover it while its network can’t provide the care.', rules: outOfNetwork }, chipWho],
        ['Don’t promise a set number of days with the old doctor.', DONT_WIN],
      ),
    },
    {
      id: 'chip-changing', picks: ['changing', 'chip'],
      which: `${CHIP}. Your child’s plan is changing.`, staffWhich: `${CHIP}. The child’s plan is changing.`,
      clock: {
        figure: 'For a time',
        say: 'your child can keep their doctor after moving to a new CHIP health plan, if stopping care risks serious harm or a hospital stay. Your state sets how long.',
        staff: 'the child can keep a provider after moving to a new CHIP health plan, if stopping care risks serious harm or a hospital stay. The state sets how long.',
        rules: transition,
      },
      facts: { title: 'Where to read your state’s rule', lines: [{ say: 'This is for moving from one CHIP health plan to another, or from state-run coverage into a plan. The state must make its policy public and say how to use it.', rules: transition }] },
      steps: [
        { do: 'Tell the new plan before the first visit', say: 'Call and ask for “transition of care.” Name the doctor, the treatment, the medicines and the next visit. Coming from other insurance? Ask anyway.', rules: transition },
        { do: 'Ask your child’s doctor for a note', say: 'It should say what a break in treatment could do. Ask too if the office will keep seeing your child, and whether it takes the new plan.' },
        which('/patients/care-interrupted/#medicaid-plan-changing'),
        { do: 'New CHIP has no health plan?', say: 'Ask the state’s CHIP office if your child’s doctor takes it, and whether care already booked needs a new approval.' },
        chipNo(),
      ],
      calls: CHIP_CALLS,
      letter: 'I am the parent or guardian of ____, member number ____. My child joined your plan on ____. Dr. ____ is treating them for ____, and the next visit is ____. If treatment stops, ____ could happen. I am asking for transition of care with this doctor. Please send me your decision and the last day covered in writing. If you say no, send the reason and how to appeal.',
      staff: staff(
        ['“Let’s call the new plan before the next visit and ask for transition of care.”', '“We’ll write what a break in treatment could do.”'],
        [
          { ask: 'Who qualifies', can: 'A child who, without continued services, would suffer serious detriment to their health or be at risk of hospitalization or institutionalization.', rules: transition },
          { ask: 'Records', can: 'The child’s new providers must be able to get copies of the medical records, as privacy law allows.', rules: [mco('62', '(b)(1)(iv)'), chip('1216')] },
          chipWho,
        ],
        ['Don’t quote a number of days without the state’s policy in front of you.', DONT_WIN],
      ),
    },
    {
      id: 'ihs-left', picks: ['left', 'ihs'],
      which: `${IHS}. Your doctor is leaving.`, staffWhich: `${IHS}. Their doctor is leaving.`,
      clock: {
        figure: 'Get approval first',
        say: 'If Purchased/Referred Care (PRC) pays for your outside care, get its approval for the new doctor before the first visit.',
        staff: 'If Purchased/Referred Care (PRC) pays for outside care, get its approval for the new doctor before the first visit.',
        rules: firstYes,
      },
      facts: ihsFacts(),
      steps: [
        { do: 'Ask who is taking over your care', say: 'Ask your clinic: “Who will see me now, and when? Who will refill my medicines until then?” Ask for a copy of your records.' },
        { do: 'Your clinic has no one?', say: 'Ask for a referral outside. PRC may pay when IHS can’t reasonably provide care you need.', rules: [prc('23', '(a)')] },
        { do: 'Check the purchase order', say: 'It’s made out to the doctor who gives the care. Ask the PRC office for one in the new doctor’s name. Without it, PRC won’t pay.', rules: [prc('24', '(a)')] },
        ihsNo,
      ],
      calls: [{ who: 'Your IHS, tribal or urban Indian clinic', say: 'Ask who is taking over your care' }, ...IHS_CALLS],
      staff: staff(
        ['“Let’s set your next visit before your doctor’s last day.”', '“If the new doctor is outside, we’ll call PRC first.”'],
        [ihsTellWho, ihsOrder],
        ['Don’t reuse the old doctor’s approval for a new one.', DONT_TRIBE],
      ),
    },
    {
      id: 'ihs-changing', picks: ['changing', 'ihs'],
      which: `${IHS}. Your coverage is changing, or you’re moving.`, staffWhich: `${IHS}. Their coverage is changing, or they’re moving.`,
      clock: {
        figure: '180 days',
        say: 'is the longest you can still use Purchased/Referred Care (PRC) after you move out of its service area. PRC is how IHS pays for outside care. Call the office before you move.',
        staff: 'is the longest a patient can still use Purchased/Referred Care (PRC) after moving out of its service area. Call the office before the move.',
        rules: [prc('23', '(c)')],
      },
      facts: ihsFacts(
        { say: 'Away at school full time? You stay eligible the whole time, and up to 180 days after you finish.', rules: [prc('23', '(b)(1)')] },
        { say: 'Traveling, or away for seasonal work? You stay eligible while you’re gone.', rules: [prc('23', '(b)(2)')] },
        { say: 'A child who was eligible and is placed in foster care outside the area by a court stays eligible while in foster care.', rules: [prc('23', '(d)')] },
      ),
      steps: [
        { do: 'Lost your insurance? Apply for new coverage now', say: 'IHS care doesn’t replace insurance, and PRC pays last. See if you can get Medicaid, Medicare, CHIP or a marketplace plan.', rules: lastPayer },
        { do: 'In treatment with an outside doctor?', say: 'Call the PRC office before your next visit. Ask it to approve the care and send that doctor a purchase order. Without one, PRC won’t pay.', rules: firstYes },
        { do: 'Moving?', say: 'Ask your PRC office: “What is my last day here? Which office covers my new address?” Off a reservation, you also need ties to a local Tribe there.', rules: [prc('23', '(a), (c)')] },
        { do: 'Got new insurance too?', say: 'Tell your clinic and the PRC office, because the new coverage pays first. Then pick that coverage at the top of this page to see if you can keep your doctor.', rules: lastPayer },
        ihsNo,
      ],
      calls: IHS_CALLS,
      letter: 'My name is ____ and my chart number is ____. Dr. ____ is treating me for ____, and my next visit is ____. [My insurance ended on ____. / I am moving to ____ on ____.] Please approve this care and send the doctor a purchase order. Please tell me in writing the last day I am eligible here. If you say no, send the reason and how to appeal.',
      staff: staff(
        ['“Are you moving, away at school, or did your insurance end? Each has its own answer.”', '“Let’s apply for other coverage today, so PRC can’t refuse for that.”'],
        [
          { ask: 'Away from home', can: 'Full-time students keep PRC during study and up to 180 days after. Travelers and seasonal workers keep it while away.', rules: [prc('23', '(b)')] },
          { ask: 'Moved away', can: 'Eligible for no more than 180 days after leaving the area.', rules: [prc('23', '(c)')] },
          ihsTellWho,
        ],
        ['Don’t tell a patient to drop other coverage because they can use IHS.', DONT_REFERRAL, DONT_TRIBE],
      ),
    },
  ],
  'equipment-stuck': [
    {
      id: 'chip', picks: ['chip'], which: `${CHIP}.`, staffWhich: `${CHIP}.`,
      clock: {
        figure: '7 days',
        say: 'to answer, from the day the plan or state gets the request. Urgent: 72 hours. Either can take up to 14 more. A state law on approvals may set other times.',
        staff: 'to answer, from the day the plan or state gets the request. Urgent: 72 hours. Either can take up to 14 more. A state law on approvals may set other times.',
        rules: approvalTime,
      },
      steps: [
        { do: 'Ask the supplier (the company providing it)', say: '“What is missing, and who must send it? Do you take my child’s CHIP? What will we pay?”' },
        { do: 'Ask your child’s doctor’s office', say: '“Did you send the signed order and the visit notes? What can my child safely use while we wait?”' },
        { do: 'Call the plan, or the state if there’s no plan', say: 'Ask: “What day did you get the request? When will you decide?” If waiting could seriously harm your child, ask for a fast decision. If no supplier will take it, ask them to find one. A health plan must cover it outside its network if it has none.', rules: [...approvalTime, ...outOfNetwork] },
        which('/patients/equipment-stuck/#medicaid-plan'),
        chipNo('Appeal, and do the same if the answer is late. Read the date on any letter first.'),
      ],
      calls: [{ who: 'The equipment supplier', say: 'The number on your order or paperwork' }, ...CHIP_CALLS],
      staff: staff(
        ['“Let’s find out who is waiting on whom: us, the supplier or the plan.”', '“If your child gets worse while you wait, call us right away.”'],
        [
          { ask: 'Fast decision', can: 'Say in the request why waiting could seriously harm the child. The limit is then 72 hours.', rules: approvalTime },
          chipReason, chipWho,
        ],
        ['Don’t promise a delivery date.', 'Don’t say a supplier has to take the order.'],
      ),
    },
    {
      id: 'ihs', picks: ['ihs'], which: `${IHS}.`, staffWhich: `${IHS}.`,
      clock: {
        figure: 'Purchase order first',
        say: 'If the item comes from an outside supplier, Purchased/Referred Care (PRC) pays only after it approves and sends the supplier an order.',
        staff: 'If the item comes from an outside supplier, Purchased/Referred Care (PRC) pays only after it approves and issues the supplier a purchase order.',
        rules: [prc('24', '(a)')],
      },
      facts: ihsFacts(),
      steps: [
        { do: 'Ask your clinic if it has the item', say: 'Ask: “Can I get this here, or borrow one while I wait? If not, did you send the order to the PRC office?”' },
        { do: 'Call the PRC office', say: 'Ask: “Did you get the request? Is it approved? Has the purchase order gone to the supplier? What is missing?” If you buy it yourself first, PRC may not pay you back.', rules: firstYes },
        { do: 'Use other coverage first', say: 'PRC pays last. If you have Medicaid, Medicare or insurance, the supplier should bill it first. Pick that coverage at the top of this page for its steps and deadlines.', rules: lastPayer },
        { do: 'Still waiting because money is short?', say: 'Ask what priority you have. Ask your doctor to write what happens without the item, like falls or a hospital stay.', rules: [prc('23', '(e)')] },
        ihsNo,
      ],
      calls: [PRC_OFFICE, { who: 'The equipment supplier', say: 'Ask if it has a purchase order' }, HEALTHCARE, MEDICAID],
      staff: staff(
        ['“Let’s ask PRC if the supplier has its purchase order yet.”', '“What are you using now? Is it safe?”'],
        [ihsTellWho, ihsOrder, { ask: 'Other coverage', can: 'PRC won’t pay to the extent the patient has, or could get, Medicare, Medicaid, a state program or private insurance. Send the order there first.', rules: lastPayer }],
        ['Don’t tell the patient to buy it and ask PRC for the money later.', 'Don’t promise a delivery date.', DONT_TRIBE],
      ),
    },
  ],
  'plan-rules': [
    {
      id: 'chip', picks: ['chip'], which: `${CHIP}.`, staffWhich: `${CHIP}.`,
      clock: {
        figure: '5 business days',
        say: 'for a free paper copy of the member handbook, after you ask your child’s CHIP health plan. No health plan? Ask the state’s CHIP office for its rules.',
        staff: 'for a free paper copy of the member handbook, after the family asks the child’s CHIP health plan. With no health plan, ask the state’s CHIP office.',
        rules: [mco('10', '(c)(6)(v), (g)(1)'), chip('1207')],
      },
      facts: {
        title: 'What you can get',
        lines: [
          { say: 'The list of care that needs approval first. A health plan must post its list online. A state that runs CHIP itself must post one every year.', rules: [mco('210', '(f)(1)'), chip('1230', '(d)'), chip('732', '(c)(1)')] },
          { say: 'What you pay. The CHIP approval letter states any premiums, fees and copays.', rules: [chip('340', '(e)(1)(i)(C)')] },
          { say: 'After a no: the reason, how to ask for a review and how long it takes. A health plan must also give you free copies of the records and rules it used.', rules: [chip('1180'), mco('404', '(b)(2)'), chip('1260', '(c)(1)')] },
        ],
      },
      steps: [
        which('/patients/plan-rules/#medicaid-plan'),
        { do: 'Send the words below', say: 'Send them to the health plan on the card, or to the state’s CHIP office if there’s no plan. Use mail or the secure website, and keep a copy.' },
        { do: 'Search what arrives', say: 'Look for the name of your child’s care and the words “prior authorization.” Check the date: a posted list can be a year old.' },
        chipNo('A rule isn’t the last word. If your child’s care was refused, you can appeal.'),
      ],
      calls: CHIP_CALLS,
      letter: `I am the parent or guardian of [child’s name], member number [number]. Please send me in writing:
1. The member handbook for [year], with any changes.
2. Your current list of care that needs approval first.
3. The rules you use to decide on [care or item].
4. How to appeal, and how to ask for the state’s outside review.

If you can’t send something, please tell me why. My address is [address].

[Signature and date]`,
      staff: staff(
        ['“Ask for the handbook, the approval list and the rules for this care. We’ll help you write it.”', SAY_WHICH],
        [
          { ask: 'What a denial must offer', can: 'From a CHIP health plan: copies of the documents and criteria used, free, on request.', rules: [mco('404', '(b)(2)'), chip('1260', '(c)(1)')] },
          chipReason,
        ],
        ['Don’t hand over an old list without its date.', 'Don’t give a family the Medicaid handbook unless their CHIP is Medicaid.'],
      ),
    },
    {
      id: 'ihs', picks: ['ihs'], which: `${IHS}.`, staffWhich: `${IHS}.`,
      clock: {
        figure: 'The reason, in writing',
        say: 'If Purchased/Referred Care (PRC) says no to outside care, it must write to you, say why, and tell you how to appeal within 30 days.',
        staff: 'If Purchased/Referred Care (PRC) denies outside care, it must write to the patient, say why, and explain how to appeal within 30 days.',
        rules: [prc('25', '(a)')],
      },
      facts: {
        title: 'The main rules for outside care',
        lines: [
          { say: 'Not an emergency: get approval before you go.', rules: firstYes },
          { say: 'Emergency: tell the PRC office within 72 hours. Elders and people with disabilities have 30 days.', rules: emergency },
          { say: 'Other coverage pays first. PRC won’t pay the part that coverage you could get would have paid. So apply, and still call the PRC office on time.', rules: lastPayer },
          { say: 'When money is short, medical need decides who goes first.', rules: [prc('23', '(e)')] },
          OTHER_RIGHTS,
        ],
      },
      steps: [
        { do: 'Ask who runs your clinic’s outside care', say: 'It may be IHS or a Tribe, and a Tribe may have its own steps. At an urban Indian clinic, ask which office handles outside care for you. Ask: “Whose rules do you follow?”' },
        { do: 'Send that office the words below', say: 'Hand them in or mail them, and keep a copy. Write down the date and who took it.' },
        { do: 'Read what you get for three things', say: 'Look for the area you must live in, the deadline to report an emergency, and where to send an appeal. Keep the page by your phone.', rules: [prc('23', '(a)'), prc('24', '(c)')] },
        { do: 'Been refused?', say: 'Don’t wait for the rules to arrive. The 30 days to appeal start the day you get the denial letter.', rules: [prc('25', '(a)')], link: appeal('ihs-before') },
      ],
      calls: [PRC_OFFICE, { who: 'Your clinic’s front desk', say: 'Ask if IHS or a Tribe runs outside care' }],
      letter: `My name is [name]. My chart number is [number]. Please send me in writing:
1. Your rules for Purchased/Referred Care, and who runs the program.
2. The area I must live in to use it.
3. Your current medical priorities, and where [care or item] falls.
4. Your deadlines for reporting an emergency and for appeals, and where to send them.

If you can’t send something, please tell me why. My address is [address].

[Signature and date]`,
      staff: staff(
        ['“Let’s ask for the outside care rules now, before you need them.”', '“Do you know who to call after an emergency? Let’s save the number in your phone.”'],
        [
          { ask: 'What a denial must say', can: 'The reason, and that the patient has 30 days from getting it to ask for another look or to appeal.', rules: [prc('25', '(a)')] },
          ihsTellWho,
        ],
        [DONT_TRIBE, 'Don’t describe IHS as insurance. The patient may still need coverage.'],
      ),
    },
  ],
};
