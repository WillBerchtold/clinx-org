/** TRICARE, TRICARE For Life, VA health care and CHAMPVA: the sheets for all five sections, with the source of each rule. */
import { MEDICARE, SHIP, appeal, cfr, page, usc } from '../patient-sources';
import type { Call, Rule, Sheet, Step, Who } from '../patient-types';
import type { Family } from './index';
import { kindName } from './kinds';

const LEFT = 'left';
const CHANGE = 'changing';
type What = 'before' | 'after' | 'ending';
type Kind = 'tricare' | 'tricare-life' | 'va' | 'champva';
type Rest = Omit<Sheet, 'id' | 'picks' | 'which' | 'staffWhich'>;

/* ---------- Sources ---------- */
/** Federal rules on defense (title 32) and veterans (title 38), opened as printed by the Government Publishing Office. */
const military = (title: 32 | 38, part: number, section: string, at = ''): Rule => ({
  label: `${title} CFR ${part}.${section}${at}`,
  href: `https://www.govinfo.gov/link/cfr/${title}/${part}?sectionnum=${section}&year=mostrecent&link-type=pdf`,
});
const law = (title: 10 | 38, section: string, at = ''): Rule => ({
  label: `${title} U.S.C. ${section}${at}`,
  href: `https://www.govinfo.gov/link/uscode/${title}/${section}?link-type=html`,
});
const tri = (section: string, at = ''): Rule => military(32, 199, section, at);
const vet = (section: string, at = ''): Rule => military(38, 17, section, at);
const records: readonly Rule[] = [
  cfr(45, 164, '524', '(b)(2)'),
  cfr(45, 160, '103'),
  page('91 FR 74848, new 45 CFR 164.524(b)(2)', 'https://www.federalregister.gov/d/2026-23429'),
];

const triAppeals = page('TRICARE: appeals', 'https://tricare.mil/appeals');
const triFast: readonly Rule[] = [
  page('TRICARE East: appeals', 'https://tricare.mil/About/Regions/East-Region/Claims/AppealsGrievances'),
  page('TRICARE West: authorization appeals', 'https://tricare.mil/About/Regions/West-Region/Referrals-and-Pre-authorizations/Authorization-Appeals'),
];
const triHospital = page('TRICARE: your rights as a hospital patient', 'https://tricare.mil/-/media/Files/TRICARE/Misc/Important_Message_From_TRICARE.pdf');
const triReferrals = page('TRICARE: referrals', 'https://tricare.mil/referrals');
const triUrgent = page('TRICARE: urgent care', 'https://tricare.mil/urgentcare');
const triAccess = page('TRICARE: access to care', 'https://tricare.mil/GettingCare/TRICARE-Access-to-Care-Standards');
const triNetwork = page('TRICARE: network providers', 'https://tricare.mil/networkproviders');
const triManual = 'https://manuals.dha.mil/View-Publication';
const triSameDoctor: readonly Rule[] = [
  page('TRICARE Operations Manual, ch. 7, sec. 5, para. 4.2.6 and 4.5.2.4', `${triManual}/TOT5/Revision/72/FileName/C7S5`),
  page('TRICARE definitions: continuity of care', `${triManual}/AD25/Revision/3/FileName/C2S1`),
];
const triMoveReferral = page('TRICARE Operations Manual, ch. 7, sec. 5, para. 4.9', `${triManual}/TOT5/Revision/72/FileName/C7S5`);
const triTransfer = page('Defense Health Agency: referrals when you move', 'https://dha.mil/News/2025/08/26/16/22/Unlock-Your-Health-by-Understanding-the-TRICARE-Prime-Referral-Process');
const triMoving = page('TRICARE: moving', 'https://tricare.mil/LifeEvents/Moving');
const triEquipment = page('TRICARE: medical equipment', 'https://tricare.mil/CoveredServices/IsItCovered/DurableMedicalEquipment');
const triService = page('TRICARE: customer service', 'https://tricare.mil/customerservice');
const triDental = page('TRICARE: dental appeals', 'https://tricare.mil/FAQs/Dental/GEN_Appeals_Dental');
const triFamily = page('TRICARE: US Family Health Plan', 'https://tricare.mil/Plans/HealthPlans/USFHP');
const triPharmacy = page('TRICARE pharmacy handbook, p. 23', 'https://tricare.mil/-/media/Files/TRICARE/Publications/Handbooks/Pharmacy_HB.pdf');
const life = (pages: string): Rule => page(`TRICARE For Life handbook, ${pages}`, 'https://tricare.mil/-/media/Files/TRICARE/Publications/Handbooks/TFL_HB.pdf');
const reviewTimes = (at: string): readonly Rule[] => [tri('15', '(h)'), { label: `42 CFR 473.32${at}`, href: 'https://www.govinfo.gov/link/cfr/42/473?sectionnum=32&year=mostrecent&link-type=pdf' }];

const clinical = (at?: string): Rule => page(`VHA Directive 1041${at ? `, ${at}` : ''}`, 'https://www.va.gov/vhapublications/ViewPublication.asp?pub_ID=9041');
const vaClinical = page('VA: clinical appeals', 'https://www.va.gov/decision-reviews/clinical-appeals/');
const vaReferral = page('VA: community care referrals', 'https://www.va.gov/resources/how-to-get-community-care-referrals-and-schedule-appointments/');
const vaOutside = page('VA: who can get community care', 'https://www.va.gov/resources/eligibility-for-community-care-outside-va/');
const vaEmergency = page('VA: emergency care', 'https://www.va.gov/COMMUNITYCARE/programs/veterans/Emergency_Care.asp');
const vaCopay = page('VA: dispute a copay', 'https://www.va.gov/health-care/pay-copay-bill/dispute-charges/');
const vaDebt = page('VA: manage a debt', 'https://www.va.gov/manage-va-debt/');
const vaSupplies = page('VA: order medical supplies', 'https://www.va.gov/health-care/order-hearing-aid-batteries-and-accessories/');
const vaRequest = page('VA Form 10-10172', 'https://www.va.gov/find-forms/about-form-10-10172/');
const vaRecords = page('VA Form 10-5345a', 'https://www.va.gov/find-forms/about-form-10-5345a/');
const vaBoard = military(38, 20, '104', '(b)');
const yearToReview = law(38, '5104C', '(a)(1)');

const guide = (at?: string): Rule => page(`CHAMPVA Guidebook${at ? `, ${at}` : ''}`, 'https://www.va.gov/files/2026-03/CHAMPVA-Guidebook_3-2026.pdf');

/* ---------- Phone numbers ---------- */
const EAST: Call = { who: 'TRICARE East: Humana Military', tel: '1-800-444-5445' };
const WEST: Call = { who: 'TRICARE West: TriWest', tel: '1-888-874-9378' };
const OTHER_TRICARE: Call = { who: 'US Family Health Plan, overseas or dental', href: 'https://tricare.mil/PatientResources/ContactUs/CallUs', say: 'Find your number' };
const DRUGS: Call = { who: 'TRICARE drugs: Express Scripts', tel: '1-877-363-1303' };
const NURSE: Call = { who: 'TRICARE nurse line', tel: '1-800-874-2273', say: 'Option 1' };
const TRICARE_CALLS: readonly Call[] = [EAST, WEST, OTHER_TRICARE];
const WPS: Call = { who: 'TRICARE For Life: WPS', tel: '1-866-773-0404' };
const ADVOCATE: Call = { who: 'Your VA patient advocate', href: 'https://www.va.gov/find-locations', say: 'Find your VA facility' };
const VA_HEALTH: Call = { who: 'VA health benefits', tel: '1-877-222-8387' };
const CHAMPVA: Call = { who: 'CHAMPVA', tel: '1-800-733-8387' };
const VSO: Call = { who: 'Free help from a veterans service organization', href: 'https://www.va.gov/ogc/apps/accreditation/index.asp', say: 'Find one' };
const CRISIS: Call = { who: 'In a crisis, or thinking about suicide', href: 'tel:988', say: 'Call 988. Veterans and service members: then press 1.' };

/* ---------- Building a sheet ---------- */
const WHAT: Record<What, readonly [string, string]> = {
  before: ['Care you still need.', 'Care they still need.'],
  after: ['Care you already had.', 'Care they already had.'],
  ending: ['Care you’re getting now.', 'Care they’re getting now.'],
};
const refused = (what: What, kind: Kind, rest: Rest): Sheet => ({ id: `${kind}-${what}`, picks: [what, kind], which: `${kindName(kind)}. ${WHAT[what][0]}`, staffWhich: `${kindName(kind)}. ${WHAT[what][1]}`, ...rest });
const moved = (what: typeof LEFT | typeof CHANGE, kind: Kind, rest: Rest): Sheet => ({
  id: `${kind}-${what}`, picks: [what, kind],
  which: `${kindName(kind)}. ${what === LEFT ? 'Your doctor is leaving.' : 'Your plan is changing.'}`,
  staffWhich: `${kindName(kind)}. ${what === LEFT ? 'Their doctor is leaving.' : 'Their plan is changing.'}`,
  ...rest,
});
const one = (kind: Kind, rest: Rest): Sheet => ({ id: kind, picks: [kind], which: `${kindName(kind)}.`, staffWhich: `${kindName(kind)}.`, ...rest });

const DONT_WIN = 'Don’t promise the answer will change. Say what happens next, and when.';
const DONT_KEEP = 'Don’t promise the care stays covered during the appeal.';

const letterTo = (to: string, id: string, asks: string, why: string, fast?: string): string => [
  `To: ____ (${to})`, '',
  `My name is ____. My date of birth is ____. My ${id} is ____.`,
  asks, why,
  ...(fast ? [`[Keep this line only if it’s true: ${fast}]`] : []),
  'I have attached a copy of your decision and ____. [I will send more papers by ____.]',
  'Please send me your answer, and the reasons, in writing.', '',
  'You can reach me at ____.', '', 'Signature and date: ____',
].join('\n');

/* ---------- TRICARE Prime and Select ---------- */
const TRICARE_ID = 'Department of Defense benefits number';
const triLetter = (what: What): string => letterTo(
  'the address on your letter', TRICARE_ID,
  what === 'after' ? 'I am appealing your decision of ____ not to pay for ____, which I had on ____.' : 'I am appealing your decision of ____ to refuse ____.',
  what === 'after' ? 'This care should be paid because ____.' : 'I need this care because ____.',
  what === 'after' ? undefined : 'Waiting could seriously harm my health. Please do an expedited review.',
);
/** Where the appeal goes when the coverage is another kind of TRICARE. */
const otherTricare: NonNullable<Sheet['facts']> = {
  title: 'Another kind of TRICARE, or a drug?',
  lines: [
    { say: 'Drugs: send a signed appeal to Express Scripts within 90 days of the decision. Running out? Call it today, and ask your prescriber to send what’s missing.', rules: [triPharmacy, triAppeals] },
    { say: 'Reserve Select and Retired Reserve: appeal the way Select does. Young Adult: follow the one you bought, Prime or Select.', rules: [tri('24', '(a)(4)'), tri('25', '(a)(4)'), tri('26')] },
    { say: 'US Family Health Plan: appeal to your plan. Your denial notice gives the deadline, so call today.', rules: [triFamily] },
    { say: 'Overseas: appeal to TRICARE Overseas Program Appeals, P.O. Box 7992, Madison, WI 53707-7889.', rules: [triAppeals] },
    { say: 'Dental: appeal to United Concordia, usually within 90 days of the date on your letter.', rules: [triDental] },
  ],
};
const triSecond: Step = { do: 'Still no? Ask someone new to look', say: 'Was the reason medical? Write to the TRICARE Quality Monitoring Contractor within 90 days. For any other reason, with $50 or more at stake, ask the Defense Health Agency for a “formal review” within 60 days. Count from the date on the decision.', rules: [triAppeals, tri('10', '(c)')] };
const triHearing: Step = { do: 'Last step: a hearing', say: 'If $300 or more is still at stake, ask the Defense Health Agency for a hearing within 60 days of that second decision.', rules: [tri('10', '(d)'), triAppeals] };
const triWho: readonly Who[] = [
  { ask: 'Appeal', can: 'The patient, or a parent or guardian for a child.', rules: [tri('10', '(a)(2)')] },
  { ask: 'Your clinic', can: 'As the patient’s representative, once the patient appoints you in writing. The form is on the regional contractor’s website.', rules: [tri('10', '(a)(2)(ii)')] },
  { ask: 'Your clinic, in its own name', can: 'Only a provider outside the network that accepted TRICARE’s payment on the claim (a “participating” provider).', rules: [tri('10', '(a)(2)(i)(E)'), life('p. 39')] },
];
const triBring = '“Let’s sign the form that lets us appeal for you, and attach the letter.”';
const triNo: Step = { do: 'If the answer is no', say: 'Ask for it in writing. Then appeal.', rules: [tri('15', '(b)(4)(ii)(B)')], link: appeal('tricare-before') };
const pointOfService: Rule = tri('17', '(l)(1)(iii)');

const tricareBefore = refused('before', 'tricare', {
  clock: {
    figure: '3 days if it’s urgent',
    say: 'to ask for a fast appeal, from the day you get the letter. If it can wait, you have 90 days from the date on the letter.',
    staff: 'to ask for a fast appeal, from the day the patient gets the letter. If it can wait, 90 days from the date on the letter.',
    rules: [...triFast, tri('10', '(b)(1)')],
  },
  facts: otherTricare,
  steps: [
    { do: 'Read the letter', say: 'It must give the reason and say how to appeal. Look for the date and the address.', rules: [tri('10', '(a)(1)(i)')] },
    { do: 'Can’t safely wait? Ask for an “expedited” appeal', say: 'Do it within 3 days. Call your region’s number to ask how to send it today. Don’t wait for more papers: say they’re coming. If you’re trying to get into a hospital, the answer is due in 3 working days.', rules: [...triFast, ...reviewTimes('(a)(1)')] },
    { do: 'If it can wait, write', say: 'Say why you need the care. Add the denial and a letter from your doctor. Have it postmarked within 90 days. An answer can take 30 working days if the reason was medical, and usually up to 60 days if it wasn’t.', rules: [triAppeals, ...reviewTimes('(a)(3)'), tri('10', '(b)(3)')] },
    triSecond,
    triHearing,
  ],
  calls: [...TRICARE_CALLS, DRUGS],
  letter: triLetter('before'),
  staff: {
    say: ['“When did you get this letter? If waiting isn’t safe, we have 3 days from then.”', triBring],
    who: [...triWho, { ask: 'A refused drug', can: 'The patient or an appointed representative appeals. The prescriber can send the prior authorization or medical necessity form right away.', rules: [triPharmacy] }],
    dont: ['Don’t hold a fast appeal while you wait for records. Send it and say more is coming.', DONT_WIN],
  },
});

const tricareAfter = refused('after', 'tricare', {
  clock: {
    figure: '90 days',
    say: 'to appeal, from the date on your explanation of benefits (EOB). The postmark counts.',
    staff: 'to appeal, from the date on the patient’s explanation of benefits (EOB). The postmark counts.',
    rules: [tri('10', '(b)(1)'), triAppeals],
  },
  facts: otherTricare,
  steps: [
    { do: 'Check what you have', say: 'An EOB isn’t a bill. It shows what TRICARE paid and why. If TRICARE paid less only because your provider skipped a required approval, the provider can’t bill you for that part.', rules: [life('p. 33'), tri('15', '(b)(4)(iii)(D)')] },
    { do: 'Ask the clinic to check the claim', say: 'A wrong code or a missing paper may be the whole problem. Claims have to be filed within 1 year of the care. Your 90 days to appeal keep running meanwhile.', rules: [tri('7', '(d)'), tri('10', '(b)(1)')] },
    { do: 'Send your appeal', say: 'Write to the address on your EOB or letter. Say why the care should be paid, and add a copy of the EOB. You can’t appeal the price TRICARE allows, or whether you’re eligible.', rules: [triAppeals, tri('10', '(a)(6)')] },
    triSecond,
    triHearing,
  ],
  calls: [...TRICARE_CALLS, DRUGS, { who: 'Bill in collections? Debt Collection Assistance Officer', href: 'https://tricare.mil/customerservice', say: 'Find one near you' }],
  letter: triLetter('after'),
  staff: {
    say: ['“This is an EOB, not a bill. Let’s see what it says you owe, and why.”', '“Let us check the claim first. We’ll watch your 90 days while we do.”'],
    who: triWho,
    dont: ['Don’t offer a fast appeal for care the patient already had.', 'Don’t bill the patient for a cut TRICARE made because an approval was missed.'],
  },
});

const tricareEnding = refused('ending', 'tricare', {
  clock: {
    figure: 'By noon, next work day',
    say: 'if you’re in the hospital: ask for a review by then, counting from the day you get the notice. For other care, ask for a fast appeal within 3 days.',
    staff: 'if the patient is in the hospital: they must ask for a review by then, counting from the day they get the notice. For other care, 3 days for a fast appeal.',
    rules: [triHospital, ...triFast],
  },
  steps: [
    { do: 'In the hospital: ask for the notice', say: 'It’s called a “notice of noncoverage.” Without it, the hospital can’t charge you for the care. If it says your doctor agrees, call your region by noon of the next work day after you get it. Then you can’t be made to pay before the answer. If that’s no, you can be billed from noon the day after you get it.', rules: [triHospital] },
    { do: 'Does the notice say the reviewer already agreed?', say: 'Write to your region right away and ask it to look again. That can take 3 working days, and the hospital can start billing you from the third day after the notice.', rules: [triHospital] },
    { do: 'Missed the hospital deadline?', say: 'You can still ask for a review during your stay, or after you go home. But the hospital may bill you from the third day after you got the notice.', rules: [triHospital] },
    { do: 'Any other care', say: 'Ask for an “expedited” appeal within 3 days of getting the letter. Missed that? You have 90 days from the date on it for a regular appeal. Don’t count on TRICARE paying in the meantime. Ask for the last covered day in writing, and ask your provider to request more visits now.', rules: triFast },
    { do: 'Still no?', say: 'You can ask for another review, and then a hearing.', rules: [triAppeals], link: appeal('tricare-before', 'See the next steps') },
  ],
  calls: [...TRICARE_CALLS, CRISIS],
  letter: triLetter('ending'),
  staff: {
    say: ['“Please ask the hospital for the notice of noncoverage. I’ll help you make the call.”', '“If stopping this care could put you in danger, please tell me now.”'],
    who: [{ ask: 'Hospital review', can: 'The patient, by phone or in writing, to the regional contractor named on the notice.', rules: [triHospital] }, ...triWho],
    dont: [DONT_KEEP, 'Don’t let a hospital patient wait for a call back. The cut-off is noon.'],
  },
});

const tricareDoctor = one('tricare', {
  clock: {
    figure: '24 hours to 4 weeks',
    say: 'is the longest Prime should make you wait: 24 hours for urgent care, 1 week for routine care, 4 weeks for a specialist or a checkup. Select sets no limit.',
    staff: 'is the longest Prime should make a patient wait: 24 hours for urgent care, 1 week for routine care, 4 weeks for a specialist or a checkup. Select sets no limit.',
    rules: [tri('17', '(p)(5)'), triAccess],
  },
  facts: {
    title: 'Which TRICARE do you have?',
    lines: [
      { say: 'Prime: if the network can’t meet those limits, TRICARE must approve an outside provider, with no extra fee. The drive should be 30 minutes at most for primary care and an hour for a specialist, unless no one is closer.', rules: [tri('17', '(p)(5)')] },
      { say: 'Active duty: the drive limits don’t apply. You need a referral for any care your primary care manager doesn’t give, or you pay for it yourself.', rules: [triAccess, triReferrals] },
      { say: 'Select, Reserve Select and Retired Reserve: book with any TRICARE-authorized provider. Only applied behavior analysis (ABA) needs a referral.', rules: [triReferrals, tri('24', '(a)(4)'), tri('25', '(a)(4)')] },
      { say: 'Young Adult: follow the one you bought, Prime or Select.', rules: [tri('26')] },
      { say: 'US Family Health Plan is a Prime plan. Call your plan, not your region.', rules: [triFamily] },
      { say: 'Prime Overseas: call International SOS before you see a civilian provider.', rules: [triUrgent] },
    ],
  },
  steps: [
    { do: 'Call and write it down', say: 'Ask the network office for its first opening. Note the date you called, the date it offered and who you spoke to. Then ask your region’s contractor for someone sooner.' },
    { do: 'Prime: ask for an outside provider', say: 'Say: “I wasn’t offered an appointment within the Prime access standards. Please approve a non-network provider.”', rules: [tri('17', '(p)(5)')] },
    { do: 'Prime: get the approval before you go', say: 'Without a referral you may pay “point-of-service” costs: the first $300 ($600 for a family), then half the bill. If the specialist is more than 100 miles from your primary care manager, ask about help with travel costs.', rules: [pointOfService, tri('17', '(n)(5)')] },
    { do: 'Select: widen the search', say: 'Say: “I need a TRICARE-authorized provider who can see me by ____. Who has openings?” Network providers cost you less. Some care needs approval first even in Select, such as home health, hospice and transplants.', rules: [triNetwork, triReferrals] },
    { do: 'Need urgent care?', say: 'Most people can go to a TRICARE-authorized urgent care center with no referral. On active duty with Prime, call the nurse line first, or go to a military hospital or clinic.', rules: [triUrgent] },
  ],
  calls: [...TRICARE_CALLS, NURSE],
  letter: `I am ____, and my ${TRICARE_ID} is ____. I have TRICARE Prime. I need ____. I asked for an appointment on ____. These network offices offered me these dates: ____. That is longer than the Prime access standards allow. Please approve ____, a non-network provider, with no point-of-service fees. Send me the approval, or your reasons, in writing.`,
  staff: {
    say: ['“Do you have Prime or Select? It changes what we can ask for.”', '“Let’s list each office you called and the date it offered.”'],
    who: [
      { ask: 'Outside care under Prime', can: 'The patient asks the regional contractor. Send the date requested, the dates offered and the offices called.', rules: [tri('17', '(p)(5)')] },
      { ask: 'A refusal', can: 'Ask for it in writing. If the letter gives appeal rights, the patient can appeal, or your clinic if the patient appoints it in writing. TRICARE West takes no appeals about which provider is chosen: send the contractor a written complaint (a “grievance”).', rules: [tri('10', '(a)(2)'), ...triFast] },
    ],
    dont: ['Don’t book a Prime patient outside the network before the approval arrives.', 'Don’t quote Prime’s limits to a patient who has Select.'],
  },
});

const tricareLeft = moved(LEFT, 'tricare', {
  clock: {
    figure: '6 months',
    say: 'Have Prime? If this doctor gave you a procedure or service in the last 6 months, ask for a referral that keeps you there for the follow-up. It’s called “continuity of care.” For some conditions it can last up to a year. Your region decides and can say no, so ask before the doctor’s last day.',
    staff: 'With Prime, if this doctor gave the procedure or service in the last 6 months, send a referral back to the same doctor for follow-up, with “continuity of care” as the reason. For some conditions it can last up to a year. The region decides, so send it before the doctor’s last day.',
    rules: triSameDoctor,
  },
  facts: {
    title: 'Can you stay with this doctor?',
    lines: [
      { say: 'Select: yes, if the doctor stays TRICARE-authorized. You’ll pay more outside the network.', rules: [triNetwork] },
      { say: 'Prime: only with an approval. Without one you may pay the first $300 ($600 for a family), then half the bill. On active duty, you pay the whole bill.', rules: [pointOfService, triReferrals] },
    ],
  },
  steps: [
    { do: 'Ask the office two things', say: '“What is the last day you’ll take my TRICARE? Will you still be TRICARE-authorized after that?”' },
    { do: 'Prime: ask to stay for follow-up', say: 'Tell your primary care manager: “I’m in the middle of treatment with Dr. ____, who last saw me on ____. Please send a referral to the same doctor for continuity of care.” Then call your region. Ask for the answer, the end date and your cost in writing.', rules: triSameDoctor },
    { do: 'Prime: line up the next doctor too', say: 'Ask your primary care manager for a new referral. Is that the doctor who is leaving? Then choose a new one first.', rules: [triReferrals, triNetwork] },
    { do: 'Cover the gap', say: 'Refill your medicines, and ask for your records to go to the new office before the last visit.' },
    triNo,
  ],
  calls: [...TRICARE_CALLS, CRISIS],
  staff: {
    say: ['“Do you have Prime? When did this doctor last treat you? If it’s within 6 months, let’s ask for continuity of care today.”', '“How many days of medicine do you have left?”'],
    who: [{ ask: 'Continuity of care', can: 'For a Prime patient, the referral names the doctor, the last visit, the treatment under way and why a change would harm it. The region wants the reason in writing when the doctor is outside the network.', rules: triSameDoctor }, { ask: 'The handover', can: 'Send the records and the treatment plan to the new provider. For Prime, the primary care manager asks for the new referral.', rules: [triReferrals] }],
    dont: ['Don’t promise a yes. Continuity of care is a reason the region can approve, not a guarantee.', 'Don’t promise the patient can stay at network cost.'],
  },
});

const tricareChange = moved(CHANGE, 'tricare', {
  clock: {
    figure: 'Referrals move too',
    say: 'With Prime, an approved referral stays good when you move to another Prime area in the United States. The new region can’t make you get another one. Don’t drop your plan before you go. It covers you on the way.',
    staff: 'With Prime, an approved referral stays good when the patient moves to another Prime area in the United States. The new region can’t require another one. They shouldn’t drop the plan before they go. It covers them on the way.',
    rules: [triMoveReferral, triMoving],
  },
  facts: {
    title: 'What changes',
    lines: [
      { say: 'Going to Prime: you’ll need referrals for specialists.', rules: [triReferrals] },
      { say: 'Going to Select, Reserve Select or Retired Reserve: you can book with any TRICARE-authorized provider without one, except for applied behavior analysis (ABA).', rules: [triReferrals, tri('24', '(a)(4)'), tri('25', '(a)(4)')] },
      { say: 'Losing TRICARE: you have 60 days to buy the Continued Health Care Benefit Program, if you qualify. Some people leaving the service get 180 more days of coverage first.', rules: [page('TRICARE: continued coverage', 'https://tricare.mil/chcbp'), page('TRICARE: leaving the service', 'https://tricare.mil/TAMP')] },
    ],
  },
  steps: [
    { do: 'Tell the new contractor about your treatment', say: 'Say: “I’m in the middle of treatment for ____. My next visit is ____. What do you need so there’s no gap?” New to US Family Health Plan? Call that plan.' },
    { do: 'Ask your doctor’s office', say: '“Do you take TRICARE? Are you in its network?”' },
    { do: 'Moving? Ask for a handoff', say: 'Before you go, call your current region and ask it to send your approved referrals to the new one. Then ask the new region to find you a doctor there and set up the visit. It has to help, even before you move. Update your address in DEERS after the move. You have 90 days from that change to switch plans.', rules: [triMoveReferral, triTransfer, triMoving] },
    { do: 'Cover the gap', say: 'Fill your prescriptions and get copies of your records before the change.' },
    triNo,
  ],
  calls: [...TRICARE_CALLS, CRISIS],
  staff: {
    say: ['“Are you moving, switching plans, or losing TRICARE? Each has its own next step.”'],
    who: [
      { ask: 'Approved referrals', can: 'The patient or the new region asks the current regional contractor to send them on, by phone or in writing. The new region then finds a provider and helps arrange the visit.', rules: [triMoveReferral] },
      { ask: 'Case management', can: 'The care team or the contractor arranges the handoff.', rules: [triMoving] },
    ],
    dont: ['Don’t tell a patient who is moving to disenroll first.', 'Don’t let a patient move without asking the current contractor to transfer active referrals.'],
  },
});

const tricareEquipment = one('tricare', {
  clock: {
    figure: '30 days',
    say: 'is how long an approval usually lasts. Get the item before the date on your letter, or you’ll need a new approval.',
    staff: 'is how long an approval usually lasts. After the date on the letter, the patient needs a new approval.',
    rules: [tri('15', '(b)(4)(ii)(C)')],
  },
  facts: {
    title: 'Why it may be stuck',
    lines: [
      { say: 'A doctor has to prescribe it, and TRICARE’s contractor decides whether to rent it or buy it.', rules: [triEquipment] },
      { say: 'In the West, TriWest says a routine approval takes 2 to 5 business days once it has all the papers.', rules: [page('TriWest: referrals and authorizations', 'https://tricare.triwest.com/en/provider/tricare-provider-handbook/tricare-referrals-and-authorizations/')] },
    ],
  },
  steps: [
    { do: 'Ask the supplier', say: '“What is missing, and who has to send it? Are you TRICARE-authorized? What will I pay?”' },
    { do: 'Ask your doctor’s office', say: '“Did you send the prescription, and the reason I need it? What can I safely use while I wait?”' },
    { do: 'Call your region’s contractor', say: '“Does this need approval? Has the request arrived? Is anything missing? What date will you decide?” If waiting isn’t safe, say so and ask for an urgent decision.' },
    { do: 'Does something you own need fixing?', say: 'TRICARE covers repairs to equipment you own. It covers a new one if yours can’t be fixed, was damaged by accident, or no longer fits your condition.', rules: [triEquipment] },
    triNo,
  ],
  calls: TRICARE_CALLS,
  staff: {
    say: ['“Let’s find out who has to act: the supplier, our office or TRICARE.”', '“What can you use safely while you wait?”'],
    who: [{ ask: 'The approval request', can: 'The provider sends the prescription and the medical need together. TRICARE must answer in writing.', rules: [triEquipment, tri('15', '(b)(4)(ii)(B)')] }],
    dont: ['Don’t promise a delivery date.', 'Don’t let an approval run out. Tell the supplier the end date.'],
  },
});

const tricareRules = one('tricare', {
  clock: {
    figure: 'Public online',
    say: 'TRICARE’s coverage rules are federal regulations that anyone can read. Look up your item first, then ask for the rest in writing.',
    staff: 'TRICARE’s coverage rules are federal regulations that anyone can read. Look up the item first, then help the patient ask for the rest in writing.',
    rules: [tri('17')],
  },
  facts: {
    title: 'What TRICARE owes you',
    lines: [
      { say: 'An answer in writing to every request for approval. A yes must say what is approved and for how many days.', rules: [tri('15', '(b)(4)(ii)(B), (C)')] },
      { say: 'If it’s a no, the reason and how to appeal.', rules: [tri('10', '(a)(1)(i)')] },
      { say: 'Action on claims: 95 of every 100 complete claims within 30 days, and all of them within 100 days.', rules: [law(10, '1095c', '(a)(1)')] },
      { say: 'Copies of your records within 30 days of asking. Starting July 19, 2027, it’s 15 days. It can take 30 more if it tells you why in writing.', rules: records },
    ],
  },
  steps: [
    { do: 'Look up your item', say: 'TRICARE lists what it covers and the limits.', link: { href: 'https://tricare.mil/CoveredServices/IsItCovered', label: 'Is it covered?' } },
    { do: 'Send the words below', say: 'Send them to your region’s contractor, or to your US Family Health Plan or overseas contractor. Keep a copy.' },
    { do: 'Ask a person to help', say: 'A Beneficiary Counseling and Assistance Coordinator can explain a rule. A Debt Collection Assistance Officer helps if a bill went to collections.', rules: [triService], link: { href: 'https://tricare.mil/customerservice', label: 'Find one near you' } },
    { do: 'Already told no?', say: 'Don’t wait for the papers. Your time to appeal is running.', link: appeal('tricare-before') },
  ],
  calls: [...TRICARE_CALLS, DRUGS],
  letter: `My name is ____. My ${TRICARE_ID} is ____. Please send me in writing:
1. Whether ____ needs approval first, and who must ask for it.
2. The TRICARE rule or policy you use to decide on it.
3. A copy of my records about it, including any request and decision.

My address is ____.

Signature and date: ____`,
  staff: {
    say: ['“TRICARE’s rules are public. Let’s look up your item together.”'],
    who: [{ ask: 'Records', can: 'The patient, or their personal representative.', rules: records }],
    dont: ['Don’t let a records request hold up an appeal. The deadline doesn’t wait for it.'],
  },
});

/* ---------- TRICARE For Life ---------- */
const lifeFirst: readonly Rule[] = [life('pp. 32, 38'), tri('10', '(a)(1)(ii)(B)')];
const lifeWho: readonly Who[] = [
  { ask: 'Appeal to WPS', can: 'The patient, or a provider outside the network that accepted TRICARE’s payment on the claim. Anyone else needs a signed appointment of representative form, with exceptions for a parent of a child and for attorneys.', rules: [life('p. 39')] },
  { ask: 'Appeal to Medicare', can: 'Medicare’s own rules on who may ask apply. See Original Medicare.', rules: [life('p. 38')] },
];
const lifeLetter = (asks: string, why: string, fast?: string): string => letterTo('WPS/TRICARE For Life, Attn: Appeals, P.O. Box 7490, Madison, WI 53707-7490', TRICARE_ID, asks, why, fast);
const LIFE_CALLS: readonly Call[] = [WPS, MEDICARE, SHIP];
const DONT_WPS = 'Don’t send a Medicare denial to WPS. TRICARE won’t review it.';

const lifeBefore = refused('before', 'tricare-life', {
  clock: {
    figure: 'Who said no?',
    say: 'Medicare or TRICARE? Medicare’s no is appealed to Medicare. For TRICARE’s own no, you have 3 days if it’s urgent, or 90 days if it can wait.',
    staff: 'Medicare or TRICARE? Medicare’s no is appealed to Medicare. For TRICARE’s own no: 3 days if it’s urgent, 90 days if it can wait.',
    rules: [life('pp. 38–39')],
  },
  steps: [
    { do: 'Look at whose name is on the letter', say: 'Medicare pays first for most care. TRICARE goes first when Medicare doesn’t cover the service, or when you’ve used up your Medicare benefit. Not sure? Call WPS and ask, “Who is the first payer for this?”', rules: [life('p. 14')] },
    { do: 'Medicare said no', say: 'Use the Medicare steps. If Medicare then pays, TRICARE looks again. Did Medicare say no because your days ran out, or because it never covers this? TRICARE may pay first, so call WPS too. Is your Medicare through a private plan? Go back and pick “Medicare Advantage.”', rules: lifeFirst, link: appeal('medicare-before', 'Medicare’s steps') },
    { do: 'TRICARE said no, and you can’t safely wait', say: 'Ask WPS for an “expedited” review within 3 days of getting the letter. Call to ask how to send it today.', rules: [life('p. 39')] },
    { do: 'TRICARE said no, and it can wait', say: 'Write to WPS within 90 days. Sign it, and add a copy of the denial and a letter from your doctor. Still no? There are two more levels, and each has its own deadline.', rules: [life('pp. 38–40'), triAppeals, tri('10', '(c), (d)')], link: appeal('tricare-before', 'See the next levels') },
    { do: 'Was it a drug?', say: 'TRICARE’s drug plan has its own appeal. Send a signed letter to Express Scripts within 90 days of the decision.', rules: [triPharmacy] },
  ],
  calls: [...LIFE_CALLS, DRUGS],
  letter: lifeLetter('I am appealing your decision of ____ to refuse ____. TRICARE is the first payer because ____.', 'I need this care because ____.', 'Waiting could seriously harm my health. Please do an expedited review.'),
  staff: { say: ['“Let’s see whose name is on this letter: Medicare’s or TRICARE’s.”'], who: lifeWho, dont: [DONT_WPS, DONT_WIN] },
});

const lifeAfter = refused('after', 'tricare-life', {
  clock: {
    figure: '90 days',
    say: 'to appeal to TRICARE, from the date on its explanation of benefits (EOB). If Medicare is the one that said no, use Medicare’s deadline instead.',
    staff: 'to appeal to TRICARE, from the date on its explanation of benefits (EOB). If Medicare is the one that said no, use Medicare’s deadline instead.',
    rules: [life('pp. 33, 38')],
  },
  steps: [
    { do: 'Put your two papers side by side', say: 'Medicare sends a Medicare Summary Notice. TRICARE sends an EOB. Neither one is a bill. Find out which of them refused to pay.', rules: [life('pp. 33, 38')] },
    { do: 'Medicare refused', say: 'Appeal to Medicare. If it then pays something, TRICARE will look at its share.', rules: lifeFirst, link: appeal('medicare-after', 'Medicare’s steps') },
    { do: 'Only TRICARE refused', say: 'Write to WPS within 90 days. Say why the care should be paid, sign it, and add a copy of the EOB. You can’t appeal the price TRICARE allows, or whether you’re eligible. Still no? There are two more levels, and each has its own deadline.', rules: [life('pp. 38–40'), triAppeals, tri('10', '(c), (d)')], link: appeal('tricare-after', 'See the next levels') },
    { do: 'Did the doctor opt out of Medicare?', say: 'Then Medicare pays nothing. TRICARE usually pays up to 20% of its allowed amount, and you may owe the rest. Before you pay, call WPS and check the claim.', rules: [life('pp. 14, 17')] },
    { do: 'Bill in collections?', say: 'A TRICARE Debt Collection Assistance Officer can look into TRICARE’s part and write to the collection agency.', rules: [life('p. 33')], link: { href: 'https://tricare.mil/customerservice', label: 'Find one near you' } },
  ],
  calls: LIFE_CALLS,
  letter: lifeLetter('I am appealing your decision of ____ not to pay for ____, which I had on ____.', 'TRICARE should pay because ____.'),
  staff: {
    say: ['“Bring both papers: the one from Medicare and the one from TRICARE.”', '“Let us check that the claim went to Medicare first.”'],
    who: lifeWho,
    dont: [DONT_WPS, 'Don’t offer a fast appeal for care the patient already had.'],
  },
});

const lifeEnding = refused('ending', 'tricare-life', {
  clock: {
    figure: 'Call today',
    say: 'When Medicare is paying, your deadline may be as short as noon tomorrow. Find the notice you were given, and call the reviewer it names.',
    staff: 'When Medicare is paying, the deadline may be as short as noon tomorrow. Find the notice, and help the patient call the reviewer it names.',
    rules: [cfr(42, 405, '1202', '(b)(1)')],
  },
  steps: [
    { do: 'Is Medicare paying for this care?', say: 'It usually is. Use Medicare’s fast appeal right now.', rules: [life('pp. 14, 38')], link: appeal('medicare-ending', 'Medicare’s steps') },
    { do: 'In a nursing facility, near day 100?', say: 'Medicare stops at 100 days. TRICARE can go on paying for skilled nursing you still need, but it must approve it from day 101. Ask the facility to call WPS before then.', rules: [life('p. 23')] },
    { do: 'In a hospital that TRICARE pays for first?', say: 'Ask for the “notice of noncoverage.” If it says your doctor agrees, ask for a review by noon of the next work day. Then you can’t be made to pay before the answer. If it says the reviewer already agreed, write right away and ask it to look again. The hospital can bill you from the third day after the notice, even while you wait.', rules: [triHospital] },
    { do: 'Other care that TRICARE pays for first', say: 'If TRICARE refuses to approve more, ask WPS for an “expedited” review within 3 days of getting the letter. Missed that? You have 90 days from the date on it to appeal. Don’t count on TRICARE paying while you wait.', rules: [life('p. 39')] },
  ],
  calls: [MEDICARE, WPS, CRISIS],
  letter: lifeLetter('I am appealing your decision of ____ to stop or cut back ____. TRICARE is the first payer because ____.', 'I still need this care because ____.', 'Waiting could seriously harm my health. Please do an expedited review.'),
  staff: {
    say: ['“This can be a very short deadline. Let’s find the notice and make the call now.”', '“What day of your stay is this? TRICARE has to approve day 101.”'],
    who: [{ ask: 'Approval from day 101', can: 'The facility asks WPS, before Medicare’s 100 days run out.', rules: [life('p. 23')] }, ...lifeWho],
    dont: [DONT_KEEP, 'Don’t start with WPS if Medicare is paying. Its deadline comes first.'],
  },
});

const lifeDoctor = one('tricare-life', {
  clock: {
    figure: 'No referral needed',
    say: 'when Medicare pays first. You can go straight to any doctor who takes Medicare. TRICARE’s limits on waiting don’t apply to TRICARE For Life.',
    staff: 'when Medicare pays first. The patient can go straight to any doctor who takes Medicare. TRICARE’s limits on waiting don’t apply to TRICARE For Life.',
    rules: [life('p. 16'), triAccess],
  },
  facts: {
    title: 'Who to look for',
    lines: [
      { say: 'Doctors who take Medicare cost you least.', rules: [life('p. 17')] },
      { say: 'A doctor who has opted out of Medicare can cost far more. Medicare pays nothing, and TRICARE usually pays up to 20% of its allowed amount.', rules: [life('p. 17')] },
      { say: 'VA care for something not tied to your service can leave you with most of the bill. Call WPS before you go.', rules: [life('p. 17')] },
    ],
  },
  steps: [
    { do: 'Call more offices', say: 'Ask: “Do you take Medicare? Are you taking new patients? When can you see me?” Try offices farther away too.' },
    { do: 'Call Medicare for names', say: 'Or use its online finder.', link: { href: 'https://www.medicare.gov/care-compare/', label: 'Medicare’s finder' } },
    { do: 'Ask your doctor for help', say: 'Ask if a video visit or another kind of doctor would work, and what to do if you get worse.' },
    { do: 'Few doctors where you live?', say: 'If only an opted-out doctor can see you, ask WPS first. Where care is hard to find, TRICARE may agree to pay as if it came first.', rules: [life('p. 17')] },
  ],
  calls: [MEDICARE, WPS, SHIP],
  staff: {
    say: ['“You don’t need a referral. Let’s call offices that take Medicare.”'],
    who: [{ ask: 'Paying an opted-out doctor', can: 'Where access is limited, WPS may agree to pay first. Ask before the visit.', rules: [life('p. 17')] }],
    dont: ['Don’t quote TRICARE Prime’s waiting limits. They don’t apply here.', 'Don’t send the patient to an opted-out doctor without saying what it could cost.'],
  },
});

const lifeLeft = moved(LEFT, 'tricare-life', {
  clock: {
    figure: 'No network',
    say: 'for your doctor to leave. What matters is whether the doctor still takes Medicare, so ask that first.',
    staff: 'for a doctor to leave. What matters is whether the doctor still takes Medicare.',
    rules: [usc(42, '1395a', '(a)')],
  },
  steps: [
    { do: 'Ask the office one question', say: '“Are you leaving Medicare, or opting out of it?” If a doctor opts out, Medicare pays nothing and you could owe most of the bill.', rules: [life('p. 17')] },
    { do: 'Find the next doctor', say: 'You need no referral when Medicare pays first. Ask: “Do you take Medicare? When can you see me?”', rules: [life('p. 16')] },
    { do: 'Move your care before the last visit', say: 'Ask for your records to be sent, and for refills that last until your first new visit.' },
    { do: 'Leaving a nursing facility near day 100?', say: 'TRICARE must approve skilled nursing from day 101. Have the new facility call WPS before you move.', rules: [life('p. 23')] },
  ],
  calls: [MEDICARE, WPS, CRISIS],
  staff: {
    say: ['“Let’s book your next doctor before your last visit here or there.”'],
    who: [{ ask: 'The handover', can: 'No referral is needed when Medicare pays first. Send the records and the medicine list.', rules: [life('p. 16')] }],
    dont: ['Don’t say Medicare or TRICARE will make the doctor stay.'],
  },
});

const lifeChange = moved(CHANGE, 'tricare-life', {
  clock: {
    figure: 'Medicare A and B',
    say: 'are what start TRICARE For Life. It begins the first day you have both. Most retired families who get Part A lose TRICARE if they don’t have Part B.',
    staff: 'are what start TRICARE For Life. It begins the first day the patient has both. Most retired families who get Part A lose TRICARE if they don’t have Part B.',
    rules: [life('p. 8')],
  },
  steps: [
    { do: 'Sign up for Part B on time', say: 'Do it as soon as you can get Medicare. That avoids a gap, and a late fee.', rules: [life('pp. 8–9')] },
    { do: 'Check your DEERS record', say: 'That is the military’s list of who is covered. A mistake there can cause trouble with your claims.', rules: [life('p. 2')] },
    { do: 'Ask your doctors if they take Medicare', say: 'You had TRICARE before? A doctor who took it may not take Medicare. If they do, you can stay, and you need no referral.', rules: [life('p. 16')] },
    { do: 'Treatment under way?', say: 'Tell each office your coverage is changing: Medicare first, TRICARE For Life second. Ask WPS if anything TRICARE pays for alone needs a new approval.', rules: [life('pp. 14, 16')] },
    { do: 'Told no?', say: 'Start with who said it, Medicare or TRICARE.', link: appeal('tricare-life-before') },
  ],
  calls: [WPS, MEDICARE, SHIP, CRISIS],
  staff: {
    say: ['“Do you have both Part A and Part B? Let’s check the start dates.”', '“From now on we bill Medicare first, then TRICARE For Life.”'],
    who: [{ ask: 'Enrolling in Part B', can: 'The patient, through Social Security. A Medicare counselor can help for free.', rules: [life('p. 8')] }],
    dont: ['Don’t tell a retiree they can skip Part B because they have TRICARE.'],
  },
});

const lifeEquipment = one('tricare-life', {
  clock: {
    figure: 'Medicare goes first',
    say: 'for most equipment. Its supplier and approval rules decide whether you get the item. TRICARE then looks at what’s left.',
    staff: 'for most equipment. Its supplier and approval rules decide. TRICARE then looks at what’s left.',
    rules: [life('p. 14')],
  },
  steps: [
    { do: 'Use the Medicare steps', say: 'They tell you what the supplier needs, and what to do before you sign a notice.', link: { href: '/patients/equipment-stuck/#medicare', label: 'Medicare’s equipment steps' } },
    { do: 'Pick a supplier that takes Medicare', say: 'Ask: “Do you take Medicare and TRICARE For Life? What will I pay?”' },
    { do: 'Medicare doesn’t cover the item?', say: 'Call WPS. Ask: “Does TRICARE cover it as the first payer? Do I need your approval before I get it?” A doctor must prescribe it, and you must use a TRICARE-authorized supplier.', rules: [life('pp. 14, 17'), triEquipment] },
    { do: 'If TRICARE says no', say: 'Appeal to WPS within 90 days, or within 3 days if you can’t safely wait.', rules: [life('p. 39')], link: appeal('tricare-life-before') },
  ],
  calls: [MEDICARE, WPS],
  staff: {
    say: ['“Medicare decides first on this. Let’s make sure its papers are complete.”'],
    who: [{ ask: 'The order', can: 'Follow Medicare’s rules on the order and the visit. Send WPS the prescription only for items TRICARE pays for first.', rules: [life('p. 14'), triEquipment] }],
    dont: ['Don’t promise that TRICARE will pay for what Medicare calls not medically necessary. It won’t.'],
  },
});

const lifeRules = one('tricare-life', {
  clock: {
    figure: 'Two rule books',
    say: 'cover you: Medicare’s for most care, and TRICARE’s for what Medicare doesn’t cover. Both are public and free.',
    staff: 'cover the patient: Medicare’s for most care, and TRICARE’s for what Medicare doesn’t cover. Both are public and free.',
    rules: [life('p. 14')],
  },
  facts: {
    title: 'What TRICARE For Life owes you',
    lines: [
      { say: 'An explanation of benefits that shows what TRICARE did with each claim. You have 90 days from its date to appeal.', rules: [life('p. 33')] },
      { say: 'A written reason when it refuses care or cuts a payment.', rules: [life('p. 38')] },
      { say: 'An answer to a written complaint (a “grievance”) about service or quality, generally within 60 days.', rules: [life('p. 40')] },
      { say: 'Copies of your records within 30 days of asking. Starting July 19, 2027, it’s 15 days. It can take 30 more if it tells you why in writing.', rules: records },
    ],
  },
  steps: [
    { do: 'Look up Medicare’s rule first', say: 'It decides most of your care.', link: { href: '/patients/plan-rules/#medicare', label: 'How to look it up' } },
    { do: 'Then look up TRICARE’s', say: 'Do this for anything Medicare doesn’t cover.', link: { href: 'https://tricare.mil/CoveredServices/IsItCovered', label: 'Is it covered?' } },
    { do: 'Get the handbook', say: 'The TRICARE For Life handbook says who pays first, and when you need approval.', link: { href: 'https://tricare.mil/-/media/Files/TRICARE/Publications/Handbooks/TFL_HB.pdf', label: 'Open the handbook' } },
    { do: 'Send WPS the words below', say: 'Mail them to WPS/TRICARE For Life, P.O. Box 7889, Madison, WI 53707. Keep a copy.', rules: [life('p. 3')] },
  ],
  calls: [WPS, MEDICARE],
  letter: `My name is ____. My ${TRICARE_ID} is ____. Please tell me in writing:
1. Is Medicare or TRICARE the first payer for ____?
2. Does TRICARE need to approve it first? Who must ask?
3. Which TRICARE rule or policy do you use to decide?

My address is ____.

Signature and date: ____`,
  staff: {
    say: ['“Let’s look up Medicare’s rule for this first, then TRICARE’s.”'],
    who: [{ ask: 'A complaint to WPS', can: 'The patient or a provider, in writing.', rules: [life('p. 40')] }],
    dont: ['Don’t treat a complaint as an appeal. An appeal has its own 90 days.'],
  },
});

/* ---------- VA health care ---------- */
const vaDays: readonly Rule[] = [clinical('4.b')];
const vaWho: readonly Who[] = [
  { ask: 'Clinical appeal', can: 'The patient, or the person legally allowed to make health decisions for a patient who can’t. If the patient can’t write it, the patient advocate helps put it in writing.', rules: [clinical('3.a, 3.g')] },
  { ask: 'Your clinic or a veterans service officer', can: 'Can help write it and add records, but doesn’t file it in place of the patient.', rules: [clinical('3.g')] },
];
const vaLetter = (asks: string): string => `To: Patient Advocate, ____ VA Medical Center

My name is ____. My date of birth is ____.
This is a clinical appeal. ${asks}
I disagree because ____.
[Keep this line only if it’s true: This is urgent. If I wait, ____ could happen.]
I have attached ____.
Please send me a written decision, and tell me how to appeal to the VISN if I still disagree.

You can reach me at ____.

Signature and date: ____`;
const vaVisn: Step = { do: 'Still no? Appeal once more', say: 'Write to the patient advocate for your VISN, the VA’s regional office. The address is in your decision letter. The answer is due in the same time, or up to 60 business days if an outside reviewer looks at it.', rules: [clinical('4.b, 6'), vaClinical] };
const DONT_BOARD = 'Don’t send a treatment decision to the Board of Veterans’ Appeals. It doesn’t decide those.';
const VA_CALLS: readonly Call[] = [ADVOCATE, VA_HEALTH];

const vaBefore = refused('before', 'va', {
  clock: {
    figure: 'Send it now',
    say: 'A clinical appeal has no cut-off date. But after 60 days, VA first sends it back to the team that said no.',
    staff: 'A clinical appeal has no cut-off date. But after 60 days, VA first sends it back to the team that said no.',
    rules: [clinical('5.c(2)(f)')],
  },
  facts: {
    title: 'VA has different doors. Pick the right one.',
    lines: [
      { say: 'VA said no to a treatment, or to care outside VA: file a clinical appeal. Use the steps below.', rules: [clinical('3.d'), law(38, '1703', '(f)')] },
      { say: 'VA won’t pay a claim, or sent you a copay bill: those go elsewhere. Go back and pick “Care I already had.”', rules: [yearToReview, vaCopay] },
    ],
  },
  steps: [
    { do: 'Ask your care team why', say: 'Say: “What was decided, who decided it, and why? Can we settle it now?” Write down the date and the answer.' },
    { do: 'Write a clinical appeal', say: 'Give it to the patient advocate at your VA facility. Say what you need and why. If a delay could hurt you, say how: VA must consider your safety and speed up as needed. Can’t write it? The advocate will help.', rules: [clinical('3.a, 5.c')] },
    { do: 'Count the days', say: 'If VA said you don’t qualify for care outside VA, an answer is due in 3 business days. For any other treatment decision, it’s 45 business days.', rules: vaDays },
    vaVisn,
    { do: 'Getting worse while you wait?', say: 'Tell your care team today. In an emergency, go to the nearest emergency room, VA or not, and have someone tell VA within 72 hours.', rules: [vet('4020', '(c)'), vaEmergency] },
  ],
  calls: [...VA_CALLS, { who: 'Report emergency care to VA', tel: '1-844-724-7842' }, CRISIS],
  letter: vaLetter('On ____, ____ refused ____.'),
  staff: {
    say: ['“This is a treatment decision, so it goes to the patient advocate, not to a claims office.”', '“Let’s write down what could happen if you wait.”'],
    who: vaWho,
    dont: [DONT_BOARD, 'Don’t promise an answer in 72 hours. VA speeds up as needed, but it sets no fixed time for urgent appeals.'],
  },
});

const vaAfter = refused('after', 'va', {
  clock: {
    figure: '30 days',
    say: 'to dispute a VA copay bill without late charges. A denied claim, or a bill from an outside provider, works differently. See below.',
    staff: 'to dispute a VA copay bill without late charges, from the day the patient gets it. A denied claim, or a bill from an outside provider, works differently.',
    rules: [vaCopay],
  },
  facts: {
    title: 'Three papers, three deadlines',
    lines: [
      { say: 'A copay bill from VA: 30 days to dispute it without late charges. You have 1 year to ask VA to forgive it.', rules: [vaCopay, vaDebt] },
      { say: 'A letter that VA won’t pay a claim: 1 year from the decision to ask for a review.', rules: [yearToReview] },
      { say: 'Emergency care VA didn’t approve, or wasn’t told about within 72 hours: file a claim. You usually have 90 days after you leave the hospital, or 2 years if a service-connected condition was treated.', rules: [vaEmergency, vet('1004', '(d)'), vet('126')] },
    ],
  },
  steps: [
    { do: 'See who sent it', say: 'Is it from VA, or from the hospital or doctor who treated you?' },
    { do: 'A VA copay you don’t think you owe', say: 'Call, or write to the business office at your VA medical center and put “Billing dispute” on the envelope. If VA has it within 90 days of the first bill, it won’t start collecting until it decides.', rules: [vaCopay] },
    { do: 'A bill from an outside provider', say: 'If VA approved the care, don’t ignore the bill or a collection notice. Call VA’s community care billing line before you pay. Have the bill and your authorization letter ready.', rules: [page('VA: 2026 federal benefits, phone numbers', 'https://department.va.gov/wp-content/uploads/2026/09/2026-Federal-Benefits-for-Veterans-Dependents-and-Survivors_web.pdf')] },
    { do: 'A denied claim', say: 'Pick one within 1 year: a “higher-level review” of the same papers (VA Form 20-0996), a “supplemental claim” with new proof (20-0995), or the Board of Veterans’ Appeals (10182).', rules: [yearToReview] },
    { do: 'Can’t afford the copay?', say: 'Ask VA for a waiver, which means it forgives the debt. You have 1 year from the first bill.', rules: [vaDebt] },
  ],
  calls: [{ who: 'VA copay bills', tel: '1-866-400-1238' }, { who: 'Bills for community care', tel: '1-877-881-7618' }, VSO],
  letter: `To: Business Office, ____ VA Medical Center
Billing dispute

My name is ____. My account number is ____.
I dispute the copay charge of $____ dated ____ for ____.
It is wrong because ____.
I have attached a copy of the bill and ____.
Please stop collection until you decide, and send me your answer in writing.

You can reach me at ____.

Signature and date: ____`,
  staff: {
    say: ['“Is this from VA, or from the hospital that treated you? That decides who we call.”', '“Do you have the letter where VA approved this care?”'],
    who: [
      { ask: 'Copay dispute or waiver', can: 'The patient, in writing or by phone for a dispute.', rules: [vaCopay, vaDebt] },
      { ask: 'Telling VA about an emergency', can: 'The patient, someone acting for them, or the provider, within 72 hours of the start of care. VA prefers the provider.', rules: [vet('4020', '(c)'), vaEmergency] },
      { ask: 'Claim for emergency care VA didn’t approve', can: 'The provider, the veteran who paid, or whoever paid for them.', rules: [vet('1004', '(a)')] },
    ],
    dont: ['Don’t send a bill to the patient advocate as a clinical appeal. Those are for treatment decisions.', 'Don’t say late notice of an emergency means no payment. VA still looks at the claim.'],
  },
});

const vaEnding = refused('ending', 'va', {
  clock: {
    figure: 'Today',
    say: 'is the day to file a clinical appeal and ask for something to cover the gap. Filing doesn’t by itself keep the care going.',
    staff: 'is the day to file a clinical appeal and ask for something to cover the gap. Filing doesn’t by itself keep the care going.',
    rules: [clinical('4.b, 5.c')],
  },
  steps: [
    { do: 'Is it mental health care?', say: 'If you’re in crisis or thinking about suicide, call 988 and press 1, at any hour. Don’t wait for an appeal.' },
    { do: 'Ask for a bridge', say: 'Tell your care team: “I can’t safely go without this. What will cover me until it’s settled?” Ask for refills, a few more visits or a new referral.' },
    { do: 'File a clinical appeal', say: 'Give it to the patient advocate at your VA facility today. Say what could happen if the care stops. VA must consider your safety and speed up as needed. A dispute over whether you qualify for care outside VA is due an answer in 3 business days, and others in 45.', rules: [clinical('4.b, 5.c')] },
    { do: 'Did your outside approval just run out?', say: 'That may need a new referral, not an appeal. You or your provider can ask for it.', rules: [vaReferral], link: { href: '/patients/care-interrupted/#va-left', label: 'How to renew it' } },
    vaVisn,
  ],
  calls: [CRISIS, ...VA_CALLS],
  letter: vaLetter('On ____, ____ told me that ____ will stop or be cut back on ____. Please keep it going, or give me ____, until you decide.'),
  staff: {
    say: ['“Let’s find out who decided this, and call the patient advocate now.”', '“If this care stopped tomorrow, what would happen? I want to put that in the appeal.”'],
    who: [...vaWho, { ask: 'More care outside VA', can: 'The community provider sends VA a Request for Service, Form 10-10172.', rules: [vaRequest] }],
    dont: [DONT_KEEP, DONT_BOARD],
  },
});

const vaDoctor = one('va', {
  clock: {
    figure: '20 or 28 days',
    say: 'VA has 20 days to see you for primary or mental health care, and 28 for a specialist. If it can’t, you can ask VA to send you to a provider outside VA.',
    staff: 'VA has 20 days to see a patient for primary or mental health care, and 28 for a specialist. If it can’t, the patient can ask VA to send them to a provider outside VA.',
    rules: [vet('4040', '(a)')],
  },
  facts: {
    title: 'Other ways to get care outside VA (“community care”)',
    lines: [
      { say: 'The average drive is over 30 minutes for primary or mental health care, or over 60 for a specialist.', rules: [vet('4040', '(a)')] },
      { say: 'VA doesn’t offer the care, or your state has no full-service VA medical facility.', rules: [vet('4010', '(a)(1), (a)(2)')] },
      { say: 'You and your VA clinician agree it’s in your best medical interest.', rules: [vet('4010', '(a)(5)')] },
      { say: 'If you agree to a later date with VA, the 20 or 28 days no longer count.', rules: [vet('4040', '(a)')] },
    ],
  },
  steps: [
    { do: 'Ask VA for its first date', say: 'Say: “What’s the first opening, and how long is the drive? If that’s past the access standard, please send a community care referral.” Write down the date you asked.', rules: [vet('4040', '(a)')] },
    { do: 'Name the provider you want', say: 'You can ask for a certain one, or let VA choose. Call the office first and ask: “Do you take VA community care? When can you see me?”', rules: [vet('4020', '(b)')] },
    { do: 'Wait for the approval', say: 'The referral can take up to 14 days. Go once VA has approved the care, or you could owe the bill. If the outside office is too slow, ask VA for another one.', rules: [vaReferral, vaOutside] },
    { do: 'Can’t wait? Try urgent care', say: 'You need no approval if you’re enrolled and have had VA care in the past 24 months. Use a site in VA’s network, and say you’re using your VA benefit.', rules: [law(38, '1725A', '(b)'), vet('4600')] },
    { do: 'VA says you can’t go outside?', say: 'File a clinical appeal. The answer is due in 3 business days.', rules: vaDays, link: appeal('va-before') },
  ],
  calls: [VA_HEALTH, ADVOCATE, CRISIS],
  letter: 'I am ____, born ____. On ____ I asked VA for ____. The first date I was offered is ____, and the drive is ____ minutes. That does not meet VA’s access standards. Please send a community care referral. I would like to see ____. If you say no, please give me the reason in writing.',
  staff: {
    say: ['“What date did you ask, and what date did VA offer?”', '“You can go outside VA, but wait for the approval first.”'],
    who: [
      { ask: 'Community care', can: 'The veteran chooses it, and may name the provider. VA has to authorize it.', rules: [vet('4020', '(a), (b)')] },
      { ask: 'If you are the outside clinic', can: 'Get VA’s authorization before the visit. To give more care, send Form 10-10172, Request for Service.', rules: [vaOutside, vaRequest] },
    ],
    dont: ['Don’t say the outside office must meet the 20 or 28 days. They only decide when a veteran may go outside VA.', 'Don’t treat a patient at VA’s expense without the authorization, except in an emergency or for urgent care.'],
  },
});

const vaLeft = moved(LEFT, 'va', {
  clock: {
    figure: 'Before it runs out',
    say: 'ask for your next referral. Your authorization letter shows how long you can get care outside VA. One referral covers 1 year at most.',
    staff: 'help the patient ask for the next referral. The authorization letter shows how long care outside VA is approved. One referral covers 1 year at most.',
    rules: [vaReferral, vet('4005')],
  },
  facts: {
    title: 'What you can count on',
    lines: [
      { say: 'When VA sends you outside, it must see that your care is coordinated and keeps going until that course of treatment is done.', rules: [law(38, '1703', '(e)(3)(B)')] },
      { say: 'Keeping your care steady is a reason you and your VA clinician can choose care outside VA.', rules: [vet('4010', '(a)(5)(v)')] },
    ],
  },
  steps: [
    { do: 'Your VA doctor is leaving', say: 'Ask your care team: “Who takes over, and when is my first visit?” If the first date is too far off, you may be able to go outside VA.', rules: [vet('4040', '(a)')], link: { href: '/patients/no-doctor-in-time/#va', label: 'When you can go outside' } },
    { do: 'Your outside doctor is leaving', say: 'Tell your VA team right away. Name another provider you want, or ask VA to choose one.', rules: [vet('4020', '(b)')] },
    { do: 'Your approval is ending', say: 'Say: “My approval ends on ____. Please renew it so I don’t have a gap.” Ask your outside provider to send VA a Request for Service early.', rules: [vaReferral, vaRequest] },
    { do: 'Cover the gap', say: 'Ask for refills, and have your records sent to the new office before your last visit.' },
    { do: 'If VA says no', say: 'File a clinical appeal.', rules: [clinical('5.c')], link: appeal('va-before') },
  ],
  calls: [ADVOCATE, VA_HEALTH, CRISIS],
  staff: {
    say: ['“Let’s read your authorization letter for the end date and the number of visits.”', '“How many days of medicine do you have left?”'],
    who: [{ ask: 'More care outside VA', can: 'The patient, or the community provider with Form 10-10172, before the approval ends.', rules: [vaReferral, vaRequest] }],
    dont: ['Don’t keep seeing the patient at VA’s expense past the authorization.', 'Don’t promise the same provider. VA has to approve it.'],
  },
});

const vaChange = moved(CHANGE, 'va', {
  clock: {
    figure: 'Approval comes first',
    say: 'VA pays a doctor outside VA only if it approves the care before you go, except for emergency and urgent care. Ask before your next visit.',
    staff: 'VA pays a doctor outside VA only if it approves the care first, except for emergency and urgent care. Ask before the patient’s next visit.',
    rules: [vaOutside],
  },
  steps: [
    { do: 'Tell VA about your treatment', say: 'On your first call, say: “I’m in the middle of treatment for ____. My next visit is ____. How do we avoid a gap?”' },
    { do: 'Want to keep your doctor?', say: 'Ask the office: “Do you take VA community care?” Then ask your VA clinician to agree that staying is in your best medical interest. Keeping your care steady is one of the reasons the rule allows.', rules: [vet('4010', '(a)(5)'), vet('4020', '(b)')] },
    { do: 'Keep your other coverage for now', say: 'Don’t drop it until your first VA visit is done and your medicines are set.' },
    { do: 'Moving from one VA to another?', say: 'Give VA your new address, and ask your team to hand off your care before you go. Ask about any outside care that is already approved.' },
    { do: 'If VA says no', say: 'File a clinical appeal. A refusal of care outside VA is due an answer in 3 business days.', rules: vaDays, link: appeal('va-before') },
  ],
  calls: [VA_HEALTH, ADVOCATE, CRISIS],
  letter: 'I am ____, born ____. I am new to this VA facility. Dr. ____ is treating me for ____, and my next visit is ____. Stopping now could ____. Please approve community care with Dr. ____ so my treatment isn’t broken off. If you say no, please give me the reason in writing.',
  staff: {
    say: ['“Before you switch, let’s find out if VA will approve this office.”', '“We’ll send VA your records and treatment plan.”'],
    who: [{ ask: 'Staying with an outside provider', can: 'The veteran and their VA clinician decide together. VA then authorizes it.', rules: [vet('4010', '(a)(5)'), vet('4020', '(a)')] }],
    dont: ['Don’t say VA will pay for visits already booked. It has to approve them.'],
  },
});

const vaEquipment = one('va', {
  clock: {
    figure: 'VA approval first',
    say: 'VA must approve an item before it pays an outside supplier. So find out who has your order today.',
    staff: 'VA must approve an item before it pays an outside supplier. So find out who has the order today.',
    rules: [vet('3240', '(b)')],
  },
  facts: {
    title: 'How it works',
    lines: [
      { say: 'A VA provider, or an outside one VA sent you to, prescribes the item after talking with you. VA then supplies it or pays a supplier it has authorized.', rules: [vet('3240', '(a)')] },
      { say: 'VA covers repairs, and a replacement when you need one.', rules: [vet('3230', '(a)')] },
    ],
  },
  steps: [
    { do: 'Call Prosthetics at your VA facility', say: 'The full name is Prosthetic and Sensory Aids Service. Say: “My equipment order is waiting. What’s missing, and who is handling it?”', link: { href: 'https://www.va.gov/find-locations', label: 'Find your facility' } },
    { do: 'Ask the supplier', say: '“Do you have VA’s approval? When did you get it? When will you deliver?” Don’t pay for it yourself and expect VA to pay you back.', rules: [vet('3240', '(b)')] },
    { do: 'Need a repair?', say: 'Ask Prosthetics how to get it fixed near you. VA repairs equipment you need for your care even if VA wasn’t the one that prescribed it. It may replace the item instead.', rules: [vet('3230', '(a)(1)(xii)')] },
    { do: 'Hearing aid or CPAP supplies?', say: 'Reorder 30 days before you run out. They usually arrive in 7 to 10 days.', rules: [vaSupplies], link: { href: 'https://www.va.gov/health-care/order-hearing-aid-batteries-and-accessories/', label: 'Order supplies' } },
    { do: 'Told you don’t need it?', say: 'That’s a treatment decision. File a clinical appeal.', rules: [clinical('3.d')], link: appeal('va-before') },
  ],
  calls: VA_CALLS,
  staff: {
    say: ['“Let’s call Prosthetics together and ask where the order is.”', '“What can you use safely while you wait?”'],
    who: [{ ask: 'Outside clinics', can: 'If VA sent the patient to you, you can prescribe the item. VA must approve it before a supplier provides it, except in emergency or urgent care.', rules: [vet('3240', '(a), (b)')] }],
    dont: ['Don’t order for VA to pay without its approval.', 'Don’t promise a delivery date.'],
  },
});

const vaRules = one('va', {
  clock: {
    figure: '30 days',
    say: 'for VA to give you your records after you ask. Starting July 19, 2027, it’s 15 days. It can take 30 more if it tells you why in writing. VA’s rules themselves are public.',
    staff: 'for VA to give the patient their records after they ask. Starting July 19, 2027, it’s 15 days. It can take 30 more if it says why in writing. VA’s rules themselves are public.',
    rules: records,
  },
  facts: {
    title: 'What VA owes you',
    lines: [
      { say: 'A written answer to a clinical appeal: 3 business days about care outside VA, 45 for the rest.', rules: vaDays },
      { say: 'Word if the regional appeal will take longer.', rules: vaDays },
      { say: 'A letter for care outside VA that says what is approved, with whom and for how long.', rules: [vaReferral] },
    ],
  },
  steps: [
    { do: 'Read the rule that fits', say: 'Care outside VA: 38 CFR 17.4010 and 17.4040. Equipment: 17.3230. Appeals of treatment decisions: VHA Directive 1041.', rules: [vet('4010'), vet('4040'), vet('3230'), clinical()] },
    { do: 'Ask for your records', say: 'Use VA Form 10-5345a. Ask for the notes about the decision.', rules: [vaRecords], link: { href: 'https://www.va.gov/find-forms/about-form-10-5345a/', label: 'Get the form' } },
    { do: 'Send the words below', say: 'Give them to the patient advocate at your VA facility. Keep a copy.' },
    { do: 'Already told no?', say: 'Appeal now. You can add the papers later.', link: appeal('va-before') },
  ],
  calls: VA_CALLS,
  letter: `My name is ____. My date of birth is ____. Please tell me in writing:
1. What was decided about ____, who decided it, and why.
2. The VA rule or directive that was used.
3. Whether I can get this care outside VA, and why or why not.

My address is ____.

Signature and date: ____`,
  staff: {
    say: ['“Let’s ask for the decision and the reason in writing.”'],
    who: [{ ask: 'Records', can: 'The patient, with Form 10-5345a.', rules: [vaRecords] }],
    dont: ['Don’t have the patient wait for records before they appeal.'],
  },
});

/* ---------- CHAMPVA ---------- */
const CHAMPVA_ID = 'CHAMPVA member number';
const champAppealTo = 'VHA Office of Integrated Veteran Care, CHAMPVA Appeals, P.O. Box 600, Spring City, PA 19475';
const champLetter = (asks: string, why: string, fast?: string): string => letterTo(champAppealTo, CHAMPVA_ID, asks, why, fast);
const champApproval: Rule = guide('p. 11');
const NEEDS_APPROVAL = 'Only some care needs approval first: planned inpatient mental health or addiction care, residential treatment, partial hospital and intensive outpatient programs, dental care, organ transplants, and applied behavior analysis (ABA).';
const champWho: readonly Who[] = [
  { ask: 'Appeal', can: 'The patient, in writing. An accredited attorney, claims agent or veterans service organization can represent them.', rules: [guide('pp. 62–63')] },
  { ask: 'Approval request', can: 'Your clinic sends it, with the medical records: 833-930-0816 or VHAHAC.preauthorizationFM@va.gov.', rules: [champApproval] },
];
const champOther: Step = { do: 'Do you have other insurance?', say: 'It decides first. If it refused because the care wasn’t medically necessary, or its rules weren’t followed, CHAMPVA will refuse too. So appeal with that insurer now.', rules: [guide('p. 12')] };
const DONT_OLD = 'Don’t follow the “reconsideration, then review” steps in 38 CFR 17.277. They’re only for old claims.';

const champBefore = refused('before', 'champva', {
  clock: {
    figure: '1 year',
    say: 'to appeal a refused approval, from the date of VA’s notice. Send it before the care if you can. Already had the care? Send in the claim. If CHAMPVA refuses it, you have 1 year from that decision to ask for a review.',
    staff: 'to appeal a refused approval, from the date of VA’s notice. Send it before the care if you can. After the care, file the claim: a refused claim can be reviewed for 1 year from that decision.',
    rules: [guide('pp. 59–63')],
  },
  facts: { title: 'Does it need approval at all?', lines: [{ say: `${NEEDS_APPROVAL} For most other care you can just go.`, rules: [champApproval] }] },
  steps: [
    { do: 'Call CHAMPVA', say: 'Ask: “Why was this refused? What was missing?” If only a paper was missing, your provider can send the request again.', rules: [champApproval] },
    champOther,
    { do: 'Write your appeal', say: 'Say why the decision is wrong. Add a copy of the denial and new records from your doctor.', rules: [guide('pp. 59–63')] },
    { do: 'Can’t safely wait?', say: 'Mail it today, then call and say it’s urgent. Ask when you’ll have an answer. Ask your doctor what care you can get in the meantime that needs no approval.' },
    { do: 'Can’t do it alone?', say: 'Veterans service organizations help for free.', rules: [guide('p. 63')], link: { href: 'https://www.va.gov/ogc/apps/accreditation/index.asp', label: 'Find one' } },
  ],
  calls: [CHAMPVA, VSO],
  letter: champLetter('I disagree with your decision of ____ to refuse approval for ____.', 'The decision is wrong because ____.', 'This is urgent. If I wait, ____ could happen.'),
  staff: {
    say: ['“Let’s check whether this care needs approval at all. Most care doesn’t.”', '“We’ll write why you need it, and you’ll sign the appeal.”'],
    who: champWho,
    dont: ['Don’t promise a fast answer. Call and ask for a date.', DONT_OLD],
  },
});

const champAfter = refused('after', 'champva', {
  clock: {
    figure: '1 year',
    say: 'from the decision to ask for a review. If no claim was filed yet, it’s due within 1 year of the care, or of the day you left the hospital.',
    staff: 'from the decision to ask for a review. If no claim was filed yet, it’s due within 1 year of the care, or of the hospital discharge.',
    rules: [yearToReview, guide('p. 61'), vet('276', '(a)')],
  },
  facts: {
    title: 'What you should owe',
    lines: [{ say: 'If your provider accepted CHAMPVA’s “assignment,” you owe only your deductible and your share. They can’t bill you for the rest.', rules: [guide('p. 45')] }],
  },
  steps: [
    { do: 'Read the explanation of benefits (EOB)', say: 'It shows what CHAMPVA allowed and what you may owe. If it asks for a missing paper, send that first. That isn’t a denial you can appeal yet.', rules: [guide('pp. 59, 61')] },
    { do: 'Was other insurance billed first?', say: 'Medicare and other insurance pay before CHAMPVA. Send CHAMPVA the EOB from the other insurer.', rules: [guide('p. 58')] },
    { do: 'Choose one kind of review', say: 'Same papers, new reviewer: “higher-level review,” VA Form 20-0996. New proof: “supplemental claim,” Form 20-0995. Or the Board of Veterans’ Appeals, Form 10182. You can use only one at a time.', rules: [guide('pp. 61–63')] },
    { do: 'Send it', say: 'The first two go to CHAMPVA Appeals, P.O. Box 600, Spring City, PA 19475. The Board’s address is on its form. If the reason was medical, don’t use the Board. It doesn’t decide those.', rules: [guide('pp. 61–62'), vaBoard] },
    { do: 'Get free help', say: 'A veterans service organization can help you choose and fill in the form.', rules: [guide('p. 63')] },
  ],
  calls: [CHAMPVA, VSO],
  letter: champLetter('I am asking for a review of your decision of ____ on my claim for ____, which I had on ____. The form is attached.', 'The claim should be paid because ____.'),
  staff: {
    say: ['“Do we have the EOB from your other insurance? CHAMPVA needs it.”', '“You can only use one kind of review at a time, so let’s pick the right one.”'],
    who: [champWho[0]!, { ask: 'Filing the claim', can: 'Usually the provider, within 1 year of the service or discharge.', rules: [vet('276', '(a)'), guide('p. 59')] }],
    dont: ['Don’t bill the patient more than their deductible and share if you accepted assignment.', DONT_OLD],
  },
});

const champEnding = refused('ending', 'champva', {
  clock: {
    figure: 'Call today',
    say: 'and ask for the last day CHAMPVA will cover. Don’t count on it paying while you appeal. You have 1 year to appeal a refused approval.',
    staff: 'and ask for the last day CHAMPVA will cover. It may not pay during an appeal. The patient has 1 year to appeal a refused approval.',
    rules: [guide('pp. 59–63')],
  },
  steps: [
    { do: 'Find out what CHAMPVA needs', say: 'For care that goes on a long time, it may ask for records or a treatment plan. That may be all that’s missing.', rules: [guide('p. 11')] },
    { do: 'Ask your provider to send it now', say: 'If the care needs approval, ask them to request more days before the approved ones end, with the treatment plan.', rules: [champApproval] },
    { do: 'Refused? Appeal right away', say: 'Write to CHAMPVA Appeals, P.O. Box 600, Spring City, PA 19475. Add the denial and new records. Send it before the care if you can. Already had the care? Send in the claim, and if CHAMPVA refuses it, ask for a review.', rules: [guide('pp. 59–63')] },
    { do: 'Know the price before you go on', say: 'Ask your provider: “What would I owe for each visit if CHAMPVA doesn’t pay? Is there a safe way to space them out?”' },
    { do: 'Is it mental health or addiction care?', say: 'Ask your provider for a safety plan before the last visit. In a crisis, call 988 at any hour.' },
  ],
  calls: [CHAMPVA, CRISIS, VSO],
  letter: champLetter('I disagree with your decision of ____ to stop approving ____.', 'I still need this care because ____.', 'This is urgent. If the care stops, ____ could happen.'),
  staff: {
    say: ['“Let’s send the treatment plan today. That may be what they’re waiting for.”', '“If this stopped tomorrow, would you be safe?”'],
    who: champWho,
    dont: [DONT_KEEP, 'Don’t wait for the last approved day to ask for more.'],
  },
});

const champDoctor = one('champva', {
  clock: {
    figure: 'No network',
    say: 'You can use almost any licensed provider who accepts CHAMPVA. It sets no limit on waits, but it will help you find someone.',
    staff: 'The patient can use almost any licensed provider who accepts CHAMPVA. It sets no limit on waits, but it will help find someone.',
    rules: [guide('p. 45')],
  },
  steps: [
    { do: 'Try Medicare and TRICARE offices', say: 'Most of them accept CHAMPVA too. Ask: “Do you accept CHAMPVA assignment? When can you see me?”', rules: [guide('p. 45')], link: { href: 'https://www.medicare.gov/care-compare/', label: 'Medicare’s finder' } },
    { do: 'Never heard of CHAMPVA?', say: 'Ask the office to call 1-800-733-8387. CHAMPVA will explain how it pays.', rules: [guide('p. 45')] },
    { do: 'Ask CHAMPVA to look', say: 'Call and say: “I can’t find a provider. Please help me find one.”', rules: [guide('p. 45')] },
    { do: 'No Medicare? Ask your local VA', say: 'More than half of VA medical centers treat CHAMPVA patients, at no cost to you. Ask for the “CHAMPVA In-house Treatment Initiative.”', rules: [guide('pp. 45–46')] },
    { do: 'The office won’t accept CHAMPVA?', say: 'You can still go, but you pay the whole bill first. CHAMPVA pays back only 75% of the amount it allows.', rules: [guide('p. 46')] },
  ],
  calls: [CHAMPVA, { who: 'Your local VA medical center', href: 'https://www.va.gov/find-locations', say: 'Find it' }],
  staff: {
    say: ['“CHAMPVA has no network, so we can call any office that takes Medicare or TRICARE.”'],
    who: [
      { ask: 'Accepting CHAMPVA', can: 'Any provider working within their license can. Accepting assignment means taking its allowed amount as full payment.', rules: [guide('p. 45')] },
      { ask: 'Hospitals', can: 'A hospital that takes Medicare must accept CHAMPVA for inpatient care.', rules: [guide('p. 45')] },
    ],
    dont: ['Don’t send a patient who has Medicare to the VA’s in-house program. They can’t use it.'],
  },
});

const champLeft = moved(LEFT, 'champva', {
  clock: {
    figure: 'No network',
    say: 'for your doctor to leave. If yours stops accepting CHAMPVA, you can choose another without asking anyone.',
    staff: 'for a doctor to leave. If one stops accepting CHAMPVA, the patient can choose another without asking anyone.',
    rules: [guide('p. 45')],
  },
  steps: [
    { do: 'Ask if you can stay', say: 'A doctor who stops accepting CHAMPVA can still see you. You’d pay the whole bill first, and CHAMPVA pays back only 75% of the amount it allows.', rules: [guide('p. 46')] },
    { do: 'Find the next doctor', say: 'Ask: “Do you accept CHAMPVA assignment?” Most offices that take Medicare or TRICARE do.', rules: [guide('p. 45')] },
    { do: 'Is this care that needs approval?', say: 'That includes intensive mental health and addiction programs, and applied behavior analysis (ABA). Have the new provider call 833-930-0816 before you start.', rules: [champApproval] },
    { do: 'Cover the gap', say: 'Get refills and have your records sent before the last visit.' },
  ],
  calls: [CHAMPVA, CRISIS],
  staff: {
    say: ['“You don’t need permission to change doctors. Let’s find one who accepts CHAMPVA.”'],
    who: [{ ask: 'A new approval', can: 'The new provider asks for it, for the few kinds of care that need one.', rules: [champApproval] }],
    dont: ['Don’t say the old approval moves with the patient. Have the new office ask.'],
  },
});

const champChange = moved(CHANGE, 'champva', {
  clock: {
    figure: 'Keep Part B',
    say: 'if you get Medicare. For most people CHAMPVA ends without it. If you drop Part B, your CHAMPVA ends the same day.',
    staff: 'if the patient gets Medicare. For most people CHAMPVA ends without it. If they drop Part B, CHAMPVA ends the same day.',
    rules: [guide('pp. 8–9'), vet('271')],
  },
  facts: {
    title: 'Other changes that matter',
    lines: [
      { say: 'New to CHAMPVA, with a start date in the past? You have 180 days after your first card is issued to send claims for that time.', rules: [guide('p. 59'), vet('276', '(a)(3)')] },
      { say: 'Divorce from the veteran ends a spouse’s CHAMPVA at midnight that day.', rules: [guide('p. 6')] },
      { say: 'For most children, coverage ends at 18 unless you send proof of school, and at 23 either way.', rules: [guide('p. 6')] },
      { say: 'If you become eligible for TRICARE, CHAMPVA ends. Tell CHAMPVA right away.', rules: [guide('p. 10')] },
    ],
  },
  steps: [
    { do: 'Ask your doctor’s office', say: '“Do you accept CHAMPVA assignment?” There’s no network, so if they say yes, you can stay.', rules: [guide('p. 45')] },
    { do: 'In the middle of treatment?', say: 'Call CHAMPVA. Ask: “Does this care need your approval? What do you need so it doesn’t stop?”', rules: [champApproval] },
    { do: 'Getting Medicare?', say: 'Enroll in Part B. Send CHAMPVA a copy of your Medicare card with VA Form 10-7959c.', rules: [guide('p. 9')], link: { href: 'https://www.va.gov/find-forms/about-form-10-7959c/', label: 'Get the form' } },
    { do: 'Do you get your care at a VA hospital?', say: 'Once you have Medicare, you can’t use the VA through CHAMPVA. Line up a new doctor before Medicare starts.', rules: [guide('p. 9')] },
  ],
  calls: [CHAMPVA, SHIP, CRISIS],
  staff: {
    say: ['“Is Medicare starting? Then let’s make sure Part B is starting too.”', '“From now on, we bill Medicare first and CHAMPVA second.”'],
    who: [{ ask: 'Updating CHAMPVA', can: 'The patient sends the Medicare card and Form 10-7959c.', rules: [guide('p. 9')] }],
    dont: ['Don’t tell a patient they can drop Part B because they have CHAMPVA.'],
  },
});

const champEquipment = one('champva', {
  clock: {
    figure: 'A doctor’s order',
    say: 'is what CHAMPVA needs to pay for equipment. Equipment isn’t on its list of care that needs approval first.',
    staff: 'is what CHAMPVA needs to pay for equipment. Equipment isn’t on its list of care that needs approval first.',
    rules: [guide('pp. 11, 19')],
  },
  facts: {
    title: 'What it pays',
    lines: [
      { say: 'When CHAMPVA pays first, you owe the yearly deductible ($50, or $100 for a family) and then 25%. When other insurance pays first, you usually owe nothing.', rules: [guide('p. 19')] },
      { say: 'Oxygen and lifts need a “certificate of medical necessity” from your doctor. A motorized wheelchair needs that, or an order with your diagnosis.', rules: [guide('pp. 19–20')] },
      { say: 'It won’t pay for changes to your home or car, most hearing aids, or service contracts.', rules: [guide('p. 21')] },
    ],
  },
  steps: [
    { do: 'Ask the supplier', say: '“What paper is missing? Do you accept CHAMPVA assignment? What will I pay?”' },
    { do: 'Ask your doctor’s office', say: '“Did you send the order, with my diagnosis and why I need it?”', rules: [guide('p. 19')] },
    { do: 'Medicare or other insurance?', say: 'It has to be billed first. If it says the item isn’t medically necessary, CHAMPVA won’t pay either, so appeal with that insurer.', rules: [guide('pp. 12, 21')] },
    { do: 'Paid for it yourself?', say: 'Send CHAMPVA a claim within 1 year, with VA Form 10-7959a and the itemized bill.', rules: [guide('pp. 46, 59')] },
    { do: 'Claim refused?', say: 'You have 1 year to ask for a review.', rules: [yearToReview], link: appeal('champva-after') },
  ],
  calls: [CHAMPVA],
  staff: {
    say: ['“CHAMPVA doesn’t list equipment as needing approval, so let’s see which paper is missing.”', '“What can you use safely while you wait?”'],
    who: [{ ask: 'The order', can: 'A physician. For oxygen, include the flow rate, how often, how long and how it’s delivered.', rules: [guide('p. 19')] }],
    dont: ['Don’t promise that CHAMPVA will pay. Call to check the limits on the item.'],
  },
});

const champRules = one('champva', {
  clock: {
    figure: 'Free online',
    say: 'The CHAMPVA Guidebook lists what’s covered, what isn’t and what you pay. Start there, then ask for your own records.',
    staff: 'The CHAMPVA Guidebook lists what’s covered, what isn’t and what the patient pays. Start there.',
    rules: [guide()],
  },
  facts: {
    title: 'What CHAMPVA owes you',
    lines: [
      { say: 'An explanation of benefits (EOB) for each claim, unless you got the care through VA itself.', rules: [guide('pp. 59–60')] },
      { say: 'A limit on your costs: $3,000 a year for covered care.', rules: [guide('p. 19')] },
      { say: 'Help gathering records for your claim, if you ask in writing.', rules: [guide('p. 61')] },
      { say: 'Copies of your records within 30 days of asking. Starting July 19, 2027, it’s 15 days. It can take 30 more if it tells you why in writing.', rules: records },
    ],
  },
  steps: [
    { do: 'Look up your item in the Guidebook', say: 'Check the part on what is not covered, too.', link: { href: 'https://www.va.gov/files/2026-03/CHAMPVA-Guidebook_3-2026.pdf', label: 'Open the Guidebook' } },
    { do: 'Send the words below', say: 'Mail them to VHA Office of Integrated Veteran Care, CHAMPVA Beneficiary Claims, P.O. Box 500, Spring City, PA 19475. Keep a copy.', rules: [guide('p. 4')] },
    { do: 'Waiting on a claim?', say: 'VA says to expect about 90 days. Call if it’s been longer.', rules: [page('VA: how to file a CHAMPVA claim', 'https://www.va.gov/resources/how-to-file-a-champva-claim/')] },
    { do: 'Already told no?', say: 'You can appeal. Don’t wait for the papers.', link: appeal('champva-before') },
  ],
  calls: [CHAMPVA],
  letter: `My name is ____. My ${CHAMPVA_ID} is ____. Please tell me in writing:
1. Does CHAMPVA cover ____? What are the limits?
2. Does it need approval first?
3. What papers must my provider send?

Please also send a copy of my records about this. My address is ____.

Signature and date: ____`,
  staff: {
    say: ['“Let’s look this up in the CHAMPVA Guidebook together.”'],
    who: [{ ask: 'Records', can: 'The patient, with VA Form 10-5345a. To send them to someone else, Form 10-5345.', rules: [vaRecords] }],
    dont: ['Don’t treat the Guidebook as a promise to pay. Some items have limits, so call.'],
  },
});

export const MILITARY: Family = {
  'insurer-says-no': [
    tricareBefore, tricareAfter, tricareEnding,
    lifeBefore, lifeAfter, lifeEnding,
    vaBefore, vaAfter, vaEnding,
    champBefore, champAfter, champEnding,
  ],
  'no-doctor-in-time': [tricareDoctor, lifeDoctor, vaDoctor, champDoctor],
  'care-interrupted': [tricareLeft, tricareChange, lifeLeft, lifeChange, vaLeft, vaChange, champLeft, champChange],
  'equipment-stuck': [tricareEquipment, lifeEquipment, vaEquipment, champEquipment],
  'plan-rules': [tricareRules, lifeRules, vaRules, champRules],
};
