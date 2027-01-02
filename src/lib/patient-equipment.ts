/** "Your doctor ordered medical equipment and it is stuck": every word and source of both pages. */
import { moreSheets } from './coverage';
import { everyKind } from './coverage/kinds';
import { ADVANTAGE, LABOR, MEDICAID, MEDICAID_PLAN, MEDICAID_STATE, MEDICARE, ORIGINAL, OTHER, STATE_INSURANCE, appeal, cfr, insurer, job, ma, mco, unsureSheet, page, state, usc } from './patient-sources';
import type { Call, Choice, Rule, Section, Sheet, Step, Who } from './patient-types';

const PRIVATE: Choice = { id: 'private', name: 'Private insurance', hint: 'From a job, the marketplace or an insurer' };

const dmepos = (at: string): Rule => cfr(42, 410, '38', at);
const approval = (at: string): Rule => cfr(42, 414, '234', at);
const walkers = page('Medicare.gov, walkers', 'https://www.medicare.gov/coverage/walkers');
const notices = page('Medicare.gov, your protections', 'https://www.medicare.gov/basics/your-medicare-rights/your-protections');
const cmsApproval = page('CMS, prior authorization for equipment', 'https://www.cms.gov/data-research/monitoring-programs/medicare-fee-service-compliance-programs/prior-authorization-and-pre-claim-review-initiatives/prior-authorization-process-certain-durable-medical-equipment-prosthetics-orthotics-and-supplies');
const ombudsman = page('Medicare.gov, the Medicare Ombudsman', 'https://www.medicare.gov/basics/your-medicare-rights/get-help-with-your-rights-protections');
const wheelchairs = page('Medicare.gov, wheelchairs and scooters', 'https://www.medicare.gov/coverage/wheelchairs-scooters');

const askSupplier: Step = { do: 'Ask the supplier (the company providing it)', say: 'What is missing, and who must send it? Do you take my plan? What will I pay?' };
const askDoctor: Step = { do: 'Ask your doctor’s office', say: 'Did you send the signed order and visit note? Do I need another visit? What can I safely use while I wait?' };
const askPlan: Step = { do: 'Ask your plan, at the number on your card', say: 'Does this need approval, and has the request arrived? When will you decide? If waiting could seriously harm me, can it be faster? What will I owe, and which suppliers can I use?' };
const answerNo = (sheet: string): Step => ({ do: 'If the answer is no', say: 'Appeal. Read the date on the letter first.', link: appeal(sheet) });

const why = (lines: readonly { say: string; rules?: readonly Rule[] }[]): NonNullable<Sheet['facts']> => ({ title: 'Why it may be stuck', lines });
const ORDER = { say: 'The order or visit note may be incomplete. Your plan may need to approve the item first. The supplier may not work with your plan.' };
const VISIT_MEDICARE = { say: 'For some items, Medicare needs a visit in the six months before the order.', rules: [dmepos('(d)(2)')] };
const VISIT_MEDICAID = { say: 'For some items, Medicaid needs a visit no more than six months before you start using it.', rules: [cfr(42, 440, '70', '(f)(2), (g)(1)')] };

const SAY_WHO = '“Let’s find out who has to act: the supplier, our office or your plan.”';
const SAY_WAIT = '“What can you use safely while you wait? Let’s decide that today.”';
const DONT_DATE = 'Don’t promise a delivery date. A plan’s approval doesn’t make a supplier say yes.';

const sheet = (c: Choice, rest: Omit<Sheet, 'id' | 'picks' | 'which' | 'staffWhich'>): Sheet => ({ id: c.id, picks: [c.id], which: `${c.name}.`, staffWhich: `${c.name}.`, ...rest });

const complain = (...calls: Call[]): readonly Call[] => calls;

const reason = (who: string, rules: readonly Rule[]): Who => ({ ask: 'The reason for a denial', can: `${who} must give your clinic a specific reason, except for drugs.`, rules });
const medicareOrder: Who = { ask: 'A Medicare order', can: 'Patient’s name or Medicare number, a general description, quantity if it applies, date, the practitioner’s name or NPI, and their signature. A physician, physician assistant, nurse practitioner or clinical nurse specialist can be the treating practitioner.', rules: [dmepos('(c), (d)(1)(i)')] };
const medicareVisit: Who = { ask: 'The visit and the chart', can: 'For listed items, a visit, in person or by video, within 6 months before the order, written in the chart with what was found. The order must reach the supplier before delivery. For other items, before the claim.', rules: [dmepos('(d)(1)(ii), (d)(2), (d)(3)')] };
const medicareReplace: Who = { ask: 'Replacements, from January 4, 2027', can: 'A same-code replacement won’t need a new visit.', rules: [{ label: '91 FR 72167', href: 'https://www.govinfo.gov/bulkdata/FR/2026/11/FR-2026-11-09.xml' }, { label: '91 FR 85227', href: 'https://www.govinfo.gov/link/fr/91/85227' }] };

const sheets: readonly Sheet[] = [
  sheet(PRIVATE, {
    clock: {
      figure: '15 days',
      say: 'usually, if approval is required, from when it’s asked for. It can take 30 if it explains the delay. Missing papers can stop the clock. Urgent: 72 hours.',
      staff: 'usually, if approval is required, from when it’s asked for. It can take 30 if it explains the delay. Missing papers can stop the clock. Urgent: 72 hours.',
      rules: [job('(f)(2)(i), (f)(2)(iii)(A), (f)(4)'), insurer],
    },
    facts: why([ORDER]),
    steps: [
      askSupplier, askDoctor, askPlan,
      { do: 'No supplier will take it?', say: 'Ask the plan to cover an outside one at your in-network cost. For free preventive items, like breast pumps, it must if no network supplier can. Some older “grandfathered” plans are exempt. For others your state may require it: call your state insurance department, or 1-866-444-3272 if your employer pays the claims.', rules: [cfr(45, 147, '130', '(a)(3)(ii)'), cfr(29, 2590, '715-2713', '(a)(3)(ii)'), cfr(45, 156, '230', '(a)(1)(ii)')] },
      answerNo('private-before'),
    ],
    calls: complain(LABOR, { ...STATE_INSURANCE, who: 'Insurance policy' }, { who: 'Government job', say: 'Ask the plan who oversees it' }),
    staff: {
      say: [SAY_WHO, SAY_WAIT],
      who: [
        { ask: 'Fast request', can: 'A health care professional who knows the patient’s condition can ask on their behalf.', rules: [job('(b)(4)')] },
        reason('HealthCare.gov plans', [cfr(45, 156, '223', '(a)')]),
      ],
      dont: [DONT_DATE, 'Don’t say the plan must cover any supplier the patient finds.'],
    },
  }),
  sheet(ADVANTAGE, {
    clock: {
      figure: '7 days',
      say: 'at most, if the item needs approval, once the request arrives. Urgent: 72 hours. Either can grow by 14 days.',
      staff: 'at most, if the item needs approval, once the request arrives. Urgent: 72 hours. Either can grow by 14 days.',
      rules: [ma('568', '(b)(1)(ii), (b)(2)'), ma('572', '(a)(1), (b)(1)')],
    },
    facts: why([ORDER]),
    steps: [
      askSupplier, askDoctor, askPlan,
      { do: 'No supplier will take it?', say: 'If your plan uses a network, it must arrange covered care you need outside it, at your in-network cost. Ask in writing. If it refuses, appeal. It still can’t force a supplier to say yes.', rules: [ma('112', '(a)(1)(iii)')] },
      answerNo('medicare-advantage-before'),
    ],
    calls: complain({ who: 'Your plan', say: 'The number on your card' }, MEDICARE),
    staff: {
      say: [SAY_WHO, SAY_WAIT],
      who: [
        { ask: 'Fast decision', can: 'The patient or a physician. If a physician says waiting could seriously harm the patient, the plan must go fast.', rules: [ma('570', '(a), (c)(2)(ii)')] },
        { ask: 'The plan’s own criteria', can: 'Where the plan wrote its own coverage criteria, it must make them public.', rules: [ma('101', '(b)(6)(ii)')] },
        reason('The plan', [ma('122', '(a)')]),
      ],
      dont: [DONT_DATE],
    },
  }),
  sheet(ORIGINAL, {
    clock: {
      figure: '7 days',
      say: 'after it gets the request, for items needing approval. Only some do. Urgent, if Medicare agrees: 2 business days.',
      staff: 'after it gets the request, for items needing approval. Only some do. Urgent, if Medicare agrees: 2 business days.',
      rules: [cmsApproval, approval('(c), (e)(5)')],
    },
    facts: why([
      { say: 'The order or visit note may be incomplete. Some items need Medicare’s approval first.', rules: [dmepos('(d)(1)'), approval('(c)')] },
      { say: 'Medicare only pays suppliers enrolled in Medicare.', rules: [walkers] },
      VISIT_MEDICARE,
      { say: 'Already renting? The supplier usually can’t just stop. Most rentals must go on for up to 13 months, and oxygen for longer.', rules: [cfr(42, 414, '229', '(g)(1)'), cfr(42, 414, '226', '(h), (i)')] },
    ]),
    steps: [
      { do: 'Ask the supplier', say: 'What is missing, and who must send it? Has the request for Medicare’s approval been sent? Do you accept Medicare’s price (“assignment”), every month if I rent?', rules: [wheelchairs, cfr(42, 414, '229', '(g)(3)')] },
      askDoctor,
      { do: 'Before you sign a notice', say: 'It may say Medicare might not pay. Still want the item? Pick the choice that sends Medicare a claim. Without one, you can’t appeal. If Medicare refuses, you pay.', rules: [notices] },
      { do: 'No notice?', say: 'If you’re asked to pay for something Medicare refused, call 1-800-MEDICARE before paying. You may not owe it.', rules: [usc(42, '1395m', '(j)(4)'), usc(42, '1395pp')] },
      { do: 'Approval refused?', say: 'You can’t appeal that yet. The supplier can fix the request and send it again. You can appeal after a claim is denied.', rules: [cfr(42, 405, '926', '(t)'), approval('(e)(4)')], link: appeal('medicare-before', 'What to do') },
      { do: 'No supplier will take it?', say: 'Medicare doesn’t have to find you one. Use its supplier finder and try farther away. Still stuck? Call 1-800-MEDICARE and ask them to send your complaint to the Medicare Ombudsman.', rules: [ombudsman], link: { href: 'https://www.medicare.gov/medical-equipment-suppliers/', label: 'Open the finder' } },
    ],
    calls: [MEDICARE],
    staff: {
      say: ['“Medicare doesn’t take appeals at this stage, but the supplier can fix the request and send it again. We can help with the records.”', SAY_WAIT],
      who: [
        medicareOrder,
        medicareVisit,
        medicareReplace,
        { ask: 'Approval request', can: 'Includes the order, the relevant medical record and supplier papers, sent before the item is furnished. It can be sent again after a refusal.', rules: [approval('(d), (e)(4)')] },
      ],
      dont: [DONT_DATE, 'Don’t tell the patient to appeal a refused approval. Medicare won’t take it.'],
    },
  }),
  sheet(MEDICAID_PLAN, {
    clock: {
      figure: '7 days',
      say: 'from the request; up to 14 more. Urgent: 72 hours, up to 14 more. Your state may set less.',
      staff: 'from the request; up to 14 more. Urgent: 72 hours, up to 14 more. The state may set less.',
      rules: [mco('210', '(d)(1), (d)(2)')],
    },
    facts: why([ORDER]),
    steps: [
      askSupplier, askDoctor, askPlan,
      { do: 'No supplier will take it?', say: 'The plan must cover it outside its network, in time, at no extra cost to you. If it doesn’t, you can usually appeal. It still can’t force a supplier to say yes.', rules: [mco('206', '(b)(4), (b)(5)'), mco('400', '(b)(4)')] },
      answerNo('medicaid-plan-before'),
    ],
    calls: [MEDICAID],
    staff: {
      say: [SAY_WHO, SAY_WAIT],
      who: [
        { ask: 'Fast decision', can: 'When a provider indicates that waiting could seriously jeopardize life or health, the plan must go fast.', rules: [mco('210', '(d)(2)')] },
        { ask: 'Appeal', can: 'The patient. Your clinic can too, if state law allows it and the patient agrees in writing.', rules: [mco('402', '(c)(1)(ii)')] },
      ],
      dont: [DONT_DATE],
    },
  }),
  sheet(MEDICAID_STATE, {
    clock: {
      figure: '7 days',
      say: 'from the request, plus up to 14 more. Urgent: 72 hours. Your state may set less.',
      staff: 'from the request, plus up to 14 more. Urgent: 72 hours. The state may set less.',
      rules: [cfr(42, 440, '230', '(e)(1)')],
    },
    facts: why([
      { say: 'The order or visit note may be incomplete. The item may need approval first. The supplier may not take Medicaid.' },
      VISIT_MEDICAID,
    ]),
    steps: [
      askSupplier, askDoctor,
      { do: 'Ask your Medicaid agency', say: 'Does this need approval, and has the request arrived? What will I owe? For covered items, you owe only the share your state sets, if the supplier takes Medicaid.', rules: [cfr(42, 447, '15')] },
      { do: 'No supplier will take it?', say: 'Often there’s no good answer: only a supplier who agrees can serve you. Tell the state agency. It must have a way to hear about access problems. Ask it for help with rides.', rules: [state('51', '(b)(1)'), cfr(42, 447, '203', '(c)(4)'), state('53', '(a)')] },
      answerNo('medicaid-state-before'),
    ],
    calls: [MEDICAID],
    staff: {
      say: [SAY_WHO, SAY_WAIT],
      who: [
        { ask: 'Items not on the state’s list', can: 'The state can’t rule out equipment absolutely. It must have a way to ask for items not on its list, and a denial must tell the patient of the right to a hearing.', rules: [cfr(42, 440, '70', '(b)(3)(v)')] },
        { ask: 'The visit', can: 'No more than 6 months before services start, where Medicare would require one. Video may count, as the state allows.', rules: [cfr(42, 440, '70', '(f)(2), (f)(6), (g)(1)')] },
      ],
      dont: [DONT_DATE, 'Don’t say an item is never covered just because it isn’t on the state’s list.'],
    },
  }),
  unsureSheet('other', ['other'], { which: 'Not sure what you have.', staffWhich: 'Not sure what they have.' }, 'Ask whether the item needs approval, when it will decide, what you’ll owe and which suppliers you can use.'),
];

export const EQUIPMENT: Section = {
  slug: 'equipment-stuck',
  title: 'Your doctor ordered medical equipment and it is stuck',
  staffTitle: 'When a patient’s medical equipment is stuck',
  description: 'What to do when medical equipment your doctor ordered is stuck: what to ask the supplier, your doctor and your plan, and how long a decision may take.',
  staffDescription: 'For clinic staff: how to unstick a medical equipment order, what the order and visit note need, and a sheet to print for the patient.',
  lead: 'Often someone can fix it. Pick your coverage to see who to ask and what to say.',
  staffLead: 'Who has to act, what the order needs, and a sheet to hand over. Start with the patient’s coverage and the supplier’s name.',
  urgent: { strong: 'Trouble breathing, or any other emergency?', rest: 'Call 911.' },
  questions: [{ legend: 'What’s your coverage?', staffLegend: 'What’s their coverage?', choices: everyKind([PRIVATE, ADVANTAGE, ORIGINAL, MEDICAID_PLAN, MEDICAID_STATE, OTHER]) }],
  sheets: [...sheets, ...moreSheets('equipment-stuck')],
  leave: ['Name the one thing that is missing, and who will send it.', 'Agree when you’ll check again.', 'Make sure they have something safe to use meanwhile.', 'Give them a name and number to call here.'],
  hard: [],
};

