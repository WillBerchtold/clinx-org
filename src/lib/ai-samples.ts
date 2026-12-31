/**
 * The records behind the sample pages of "AI in Healthcare" (src/pages/ai/): what five contracts say,
 * the state laws read so far, and the dates. Each is written once here and drawn by the pages.
 */

/** The five public contracts, by maker, each with the address of its terms. */
export const MAKERS = {
  Nabla: 'https://www.nabla.com/docs/terms',
  Abridge: 'https://www.abridge.com/terms/clinician',
  Freed: 'https://help.getfreed.ai/en/articles/9879697-platform-terms-of-use',
  Heidi: 'https://www.heidihealth.com/en-us/legal/heidi-scribe-terms-of-use',
  Suki: 'https://www.suki.ai/terms-of-service/',
} as const;
export type Maker = keyof typeof MAKERS;

/**
 * The contracts the labels set side by side: the five above and four more. Sunoh.ai's is eClinicalWorks'
 * addendum for its AI products. athenaAmbient's are the copies of athenahealth's services
 * agreement in two county board packets; the first is the address here, and an answer shows both where they differ.
 */
export const COMPARED = {
  ...MAKERS,
  'Sunoh.ai': 'https://legal.eclinicalworks.com/oda-terms/',
  athenaAmbient: 'https://www.gunnisoncounty.org/ArchiveCenter/ViewFile/Item/9567',
  'NextGen Ambient Assist': 'https://www.nextgen.com/-/media/Files/legal/2026/GeneralTermsSchedule_Aug-2026.pdf',
  'Greenway Clinical Assist': 'https://legalcontracts.greenwayhealth.com/Greenway%20Clincial%20Assist%20Attachment.pdf',
} as const;
export type Compared = keyof typeof COMPARED;

/** What one contract says to a question: whether it says so, its own words, and where they stand. */
export interface Answer {
  yes: boolean;
  /** The contract's words. Left out when its terms say nothing on the question. */
  words?: string;
  at?: string;
  /** A second copy of the contract that says something else, with where it stands. */
  also?: { words: string; at: string };
}
/**
 * The same questions put to nine public contracts. Only questions that each text answers in the same kind
 * of words are here: the limits in dollars and months rest on different bases, so they are never set side
 * by side. Words in capital letters in the original are in ordinary letters.
 */
export const QUESTIONS: readonly { side: 'clinic' | 'maker'; title: string; short: string; say: string; answers: Readonly<Record<Compared, Answer>> }[] = [
  {
    side: 'clinic', title: 'Gets patients’ consent', short: 'Get any patient consent needed',
    say: 'Nabla and Heidi ask for it only if the law does. Abridge’s sentence has no such words. Freed’s names written consents to record visits. NextGen’s names the consents the law requires. Greenway’s leaves all required patient consents and notices to the clinic and its providers.',
    answers: {
      Nabla: { yes: true, at: 'Section 8', words: 'If required by applicable data protection legislation or other law or regulation, you … will ensure that any required third parties have given their consent to such disclosure and processing.' },
      Abridge: { yes: true, at: 'Section 2(a)', words: 'You and not Abridge shall be solely responsible to obtain Your patient’s consent to allow Abridge to collect, store, and process Patient Data in any form for Abridge to provide the Abridge Services to You.' },
      Freed: { yes: true, at: 'Section 16', words: '… obtained all necessary and appropriate consents, permissions, and authorizations in accordance with all applicable laws and regulations with respect to Your Data provided hereunder, including but not limited to, consents from patients, their parents and/or legal guardians, including written consents to record patient visit sessions …' },
      Heidi: { yes: true, at: 'Section 5.2', words: 'You are responsible for holding all authorisations and consents required in your jurisdiction to disclose patient information (including Health Information) to Heidi so that we can provide the Platform, and for complying with your professional and legal obligations, including obtaining patient consent to recording where required.' },
      Suki: { yes: true, at: 'Section 2.6(d)', words: 'Customer and its Authorized Users are solely responsible for (i) providing any notices or obtaining any permissions, consents, and rights necessary for Suki to process any Customer Data generated from such features and (ii) complying with any applicable laws and regulations relating to the recording of conversations …' },
      'Sunoh.ai': { yes: true, at: 'Terms Specific to Sunoh.ai and healow Genie', words: 'Customer understands it is solely responsible for obtaining patient/user consent to record the conversation in each encounter …' },
      athenaAmbient: { yes: true, at: 'Service description 4.2', words: '… solely responsible for obtaining and providing all necessary and appropriate disclosures, authorizations and consents (patient, parental or otherwise) and acknowledgments prior to starting an athenaAmbient recording.' },
      'NextGen Ambient Assist': { yes: true, at: 'General terms 4.3', words: '… providing any notices and obtaining any consents required by applicable Law for Client’s collection, use, and disclosure of Client Data in connection with the Platform Services.' },
      'Greenway Clinical Assist': { yes: true, at: 'Clinical Assist Attachment 8.1', words: '… solely responsible for obtaining all required patient consents and notices …' },
    },
  },
  {
    side: 'clinic', title: 'Covers the maker for some outside claims', short: 'Cover the maker for some claims',
    say: 'How far this reaches differs. Nabla’s reaches any claim over use of the service, and the master subscription agreement that Nabla posts reaches claims over the customer’s data. Heidi’s terms of use leave out what Heidi’s own negligence caused; its clinic agreement of 2024, for patient claims, leaves out only unlawful or willful misconduct. Suki’s lists the clinic’s data and use outside the terms; whether it reaches more than infringement is a legal question. Suki’s services agreement adds claims that the customer improperly disclosed patient data. NextGen’s reaches third-party claims over Client Data, which includes patient information. Greenway’s reaches any claim related to Clinical Assist, such as one that output was wrong, regardless of its merit, except to the extent caused by Greenway’s breach, violation of law, gross negligence, willful misconduct or failure to comply with the BAA.',
    answers: {
      Nabla: { yes: true, at: 'Section 12', words: 'You agree to defend, indemnify and hold harmless the Company … arising out of or relating to your violation of this Agreement or your use of the Services or your use of any information obtained through the Services.' },
      Abridge: { yes: true, at: 'Section 12', words: 'You will defend Us and our affiliates … from and against any and all third party claims, actions, suits, proceedings, and demands arising from or related to Your violation of the these Terms …' },
      Freed: { yes: true, at: 'Section 17', words: 'You will indemnify, defend, and hold Freed … arising from your or your Authorized User’s (i) breach of this Agreement … (ii) misuse of the Platform, the Output, and/or the Content; (iii) negligence, gross negligence, willful misconduct, fraud, misrepresentation or violation of law; or (iv) violation of any third-party right …' },
      Heidi: { yes: true, at: 'Section 13', words: 'You will indemnify and hold harmless Heidi … from and against third-party claims … arising from: (a) any claim by a patient relating to your acts or omissions; (b) your breach of law or professional obligations in connection with the Platform; or (c) your use of the Platform in violation of these Terms … except, in each case, to the extent caused by Heidi’s negligence, unlawful conduct or wilful misconduct.' },
      Suki: { yes: true, at: 'Section 6.2', words: 'Customer will defend Suki against any Claim made or brought against Suki by a third party arising out of the Excluded Claims …' },
      'Sunoh.ai': { yes: true, at: 'Indemnification', words: 'Customer shall indemnify and hold eClinicalWorks and its affiliates harmless from any and all liabilities, damages, losses, or expenses (including reasonable attorneys fees) incurred by or imposed upon eClinicalWorks in connection with any claims, suits, actions, demands or judgments resulting from or arising out of the use of AI Products …' },
      athenaAmbient: { yes: false, at: 'Both county copies' },
      'NextGen Ambient Assist': { yes: true, at: 'General terms 16.4', words: 'Client will defend Company and its Affiliates, and their respective officers, directors, employees, and agents, from and against any third-party claim … arising out of or relating to: (a) Client Data; …' },
      'Greenway Clinical Assist': { yes: true, at: 'Clinical Assist Attachment 13', words: 'Client shall defend, indemnify, and hold harmless Greenway and its affiliates, and their respective officers, directors, employees, agents, licensors, suppliers, subcontractors, insurers, and Third-Party Partners …' },
    },
  },
  {
    side: 'maker', title: 'Defends the clinic against patent and copyright claims over its product', short: 'Defend clinics on patents and copyright',
    say: 'Not stated in the terms of Abridge, Freed and Heidi, or in either athenahealth county copy. eClinicalWorks’ addendum takes its AI products out of the license agreement’s indemnification. Not addressed in Greenway’s Clinical Assist Attachment, AI attachment or Master Agreement. The Nabla license that Greenway’s clinics agree to follow has Nabla defend users against claims that its software infringes U.S. patents, copyrights or trade secrets, with exceptions.',
    answers: {
      Nabla: { yes: true, at: 'Section 12', words: 'Company agrees to defend you and your affiliates, against any third party claim … to the extent such claim arises from infringement by the Services of such party’s copyrights, trademarks, trade secrets or patents issued as of the Effective Date.' },
      Abridge: { yes: false },
      Freed: { yes: false },
      Heidi: { yes: false },
      Suki: { yes: true, at: 'Section 6.1', words: 'Suki will defend Customer against any claim, demand, suit, or proceeding … made or brought against Customer by a third party alleging that the use of the Suki Platform as permitted hereunder infringes or misappropriates a United States patent, copyright or trade secret …' },
      'Sunoh.ai': { yes: false, at: 'Disclaimer', words: 'The use of AI Products is not subject to any warranties or indemnification provided by eClinicalWorks …' },
      athenaAmbient: { yes: false, at: 'Both county copies' },
      'NextGen Ambient Assist': { yes: true, at: 'General terms 16.1', words: 'Company will defend Client against any third-party claim alleging that the Platform Services … infringe or misappropriate a valid U.S. patent, copyright, trademark, or trade secret …' },
      'Greenway Clinical Assist': { yes: false, at: 'Clinical Assist Attachment, AI attachment and Master Agreement' },
    },
  },
  {
    side: 'maker', title: 'Promises the product works as its documents describe', short: 'Promise it works as described',
    say: 'Nabla, Freed and Heidi provide theirs “as is”. Abridge’s also says “as is” after its promise. Suki’s only remedy is an effort to fix errors. Nabla’s master subscription agreement does promise that the service will work largely as documented; its only remedy is a fix, or ending the agreement. Suki’s services agreement provides its technology “as is”. One of athenahealth’s two county copies, Johnston’s, adds the promise. NextGen’s only remedy is a reasonable effort to fix it, then, after 90 days, ending that service with a refund of prepaid, unused fees. Greenway’s Subscription Services Attachment promises it for the first 90 days. It leaves out third-party products, services bought under an earlier agreement and modules added after the first purchase, so a clinic that adds Clinical Assist later may not have it. Its only remedy is a fix, or ending the service with a refund of prepaid fees.',
    answers: {
      Nabla: { yes: false, at: 'Section 11', words: 'The Services are provided “as is” and without warranty of any kind.' },
      Abridge: { yes: true, at: 'Section 11(b)', words: 'Abridge represents and warrants that it will provide the Platform in a professional manner consistent with applicable industry standards, and that the Platform will substantially conform in all material respects to user documentation provided by Abridge for the Platform.' },
      Freed: { yes: false, at: 'Section 14', words: 'Freed does not warrant, guarantee or make any representation to you or any Authorized User regarding the use or performance of the Platform …' },
      Heidi: { yes: false, at: 'Section 12.1', words: 'Except as expressly stated in these Terms and to the maximum extent permitted by law, the Platform and its outputs are provided “as is”, and we disclaim all implied warranties …' },
      Suki: { yes: true, at: 'Section 5.2', words: 'Suki represents and warrants that the Suki Platform and Suki Technology, when used by Customer as permitted by Suki and in accordance with the instructions in the Documentation, will operate as described in the Documentation in all material respects.' },
      'Sunoh.ai': { yes: false, at: 'Disclaimer', words: 'AI Products are provided “as is” and eClinicalWorks makes no other express or implied warranties, conditions or representations to Customer regarding the use of AI Products …' },
      athenaAmbient: { yes: false, at: 'Both county copies, 8(d)', words: 'Athena does not warrant that Athena Property will be error-free …', also: { at: 'Johnston 8(a) adds', words: 'Athena will provide the athenaOne Services in substantial conformance with the Service Descriptions' } },
      'NextGen Ambient Assist': { yes: true, at: 'General terms 13.3', words: '… the Platform Services will perform in all material respects in accordance with the applicable User Materials.' },
      'Greenway Clinical Assist': { yes: true, at: 'Subscription Services Attachment 4.1, which Clinical Assist Attachment 12 points to', words: '… for the Subscription Services Warranty Period, the hosted Greenway Software will operate in all material respects in conformity with the functional specifications described in the Documentation.' },
    },
  },
  {
    side: 'maker', title: 'Accepts a limit on damages that protects both sides', short: 'Limit damages for both sides',
    say: 'The limits in the terms of Nabla, Abridge and Freed protect the maker only. A second posted document changes this for three makers: Nabla’s master subscription agreement limits both sides, and Heidi’s clinic agreement and Suki’s services agreement of 2022 limit the maker only. athenahealth’s two county copies differ: Gunnison’s limits both sides, Johnston’s athenahealth only. NextGen’s general terms limit both sides. Greenway’s attachment limits Greenway only.',
    answers: {
      Nabla: { yes: false, at: 'Section 11', words: 'Company’s liability shall in no event exceed the greater of …' },
      Abridge: { yes: false, at: 'Section 13', words: 'In no event will our or our licensors or suppliers’ aggregate liability arising out of or related to these Terms or use of the Abridge Services or Platform by you … exceed the greater of …' },
      Freed: { yes: false, at: 'Section 14', words: 'Any direct damages that you and your Authorized Users may suffer as a result of your use of the Platform, the Content, the Output, or any related services shall be limited to the greater of …' },
      Heidi: { yes: true, at: 'Section 12.3', words: 'each party’s total aggregate liability arising out of or in connection with these Terms is limited to …' },
      Suki: { yes: true, at: 'Section 7', words: 'Except for a party’s indemnification obligations under Section 6 or a breach of confidentiality or the License Restrictions, under no legal theory … will either party be liable to the other …' },
      'Sunoh.ai': { yes: false, at: 'Limitation of Liability', words: '… no liability for any damages or losses arising from the use of AI Products, including any errors, defects, or other issues.' },
      athenaAmbient: { yes: false, at: 'Johnston 8(g)', words: 'Athena’s cumulative, aggregate liability … will not exceed the total amount paid by Client to Athena in the 12 months before such claim arose …', also: { at: 'Gunnison 8(g) limits both sides', words: 'each Party’s cumulative, aggregate liability … will not exceed the total amount paid (or, with respect to Client’s liability to Athena, the total amount paid and due and payable) by Client to Athena in the 12 months before such claim arose.' } },
      'NextGen Ambient Assist': { yes: true, at: 'General terms 15.2', words: 'Each Party’s maximum aggregate liability for all claims arising out of or relating to this Master Agreement or the Platform Services … shall not exceed an amount equal to the aggregate of fees paid or owed by Client within the twelve (12) months immediately preceding the event giving rise to the claim.' },
      'Greenway Clinical Assist': { yes: false, at: 'Clinical Assist Attachment 14.3', words: 'Greenway’s total, cumulative, and aggregate liability arising out of or relating to Greenway Clinical Assist … shall not exceed the lesser of: (A) the fees paid by Client to Greenway for Greenway Clinical Assist during the three (3) months immediately preceding Greenway’s receipt of written notice of a formal claim from Client; or (B) twenty-five thousand dollars (US $25,000).' },
    },
  },
];

/**
 * The states with at least one law drawn on the grid, read on an official page. Oregon's SB 1546 was read
 * too; it covers AI companion apps and leaves out clinic phone and chat bots, so it is listed, not drawn.
 */
export const READ = ['CA', 'CO', 'IA', 'IN', 'MD', 'RI', 'TN', 'TX', 'UT', 'WA'] as const;
export type ReadState = (typeof READ)[number];

/** A use of AI, what the laws read so far ask about it, and the states they are from. */
export interface Use {
  name: string;
  say: string;
  law: readonly ReadState[];
  /** A state whose law may reach this use, in our reading; no one has tested it. */
  open?: readonly ReadState[];
  /** A state whose law here has passed but is not yet in force, with the day it takes force. */
  soon?: Readonly<Partial<Record<ReadState, string>>>;
}
export const USES: readonly Use[] = [
  { name: 'Taking notes', say: 'Telling patients, checking the note, and written consent before AI records therapy.', law: ['CO', 'RI'], open: ['TX', 'UT'] },
  { name: 'Messages to patients', say: 'A notice that AI wrote the message, and how to reach a person.', law: ['CA', 'UT'], open: ['TX'] },
  { name: 'Phones and chat', say: 'Saying it is AI, and not passing it off as a therapist.', law: ['CA', 'CO', 'RI', 'TN', 'UT'], open: ['TX'], soon: { IA: '2027-07-01' } },
  { name: 'Diagnosis and treatment', say: 'Telling patients, reviewing the records, and no therapy decisions by AI alone.', law: ['CO', 'RI', 'TX'] },
  { name: 'Billing', say: 'A person’s review before AI submits a claim.', law: ['IN'] },
  { name: 'Insurer decisions', say: 'Limits on AI in denials, or a duty to say it was used.', law: ['CA', 'IN', 'MD', 'TX', 'WA'], soon: { CO: '2027-01-01', UT: '2027-01-01' } },
];

/** The laws behind the grid, each with the official page it was read on. California's SB 1120 was read in its insurance department's guidance. */
export const LAWS: readonly { state: string; law: string; about: string; from: string; href: string }[] = [
  { state: 'California', law: 'AB 3030', about: 'Messages, phones and chat', from: '1 January 2025', href: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=HSC&sectionNum=1339.75' },
  { state: 'California', law: 'SB 1120, read in the state’s guidance', about: 'Insurer decisions', from: '1 January 2025', href: 'https://www.insurance.ca.gov/0250-insurers/0500-legal-info/0200-regulations/HealthGuidance/upload/SB-1120-1-Guidance-Use-of-Artificial-Intelligence-Algorithms-and-Other-Software-Tools-in-Utilization-Management.pdf' },
  { state: 'Colorado', law: 'HB26-1139', about: 'Insurer decisions', from: '1 January 2027 (not yet in force)', href: 'https://leg.colorado.gov/bills/HB26-1139' },
  { state: 'Colorado', law: 'HB26-1195', about: 'Notes and treatment, in therapy; AI passed off as therapy', from: '12 August 2026', href: 'https://leg.colorado.gov/bills/HB26-1195' },
  { state: 'Indiana', law: 'HEA 1271', about: 'Billing by providers; insurer decisions. Medicaid is left out', from: '1 July 2026', href: 'https://iga.in.gov/legislative/2026/bills/house/1271/details' },
  { state: 'Iowa', law: 'SF 2417', about: 'Chat services open to the public; a clinic’s own bot may be left out', from: '1 July 2027 (not yet in force)', href: 'https://www.legis.iowa.gov/docs/publications/LGE/91/attachments/SF2417.html' },
  { state: 'Maryland', law: 'HB 820', about: 'Insurer decisions', from: '1 October 2025', href: 'https://mgaleg.maryland.gov/mgawebsite/Legislation/Details/hb0820?ys=2025RS' },
  { state: 'Oregon', law: 'SB 1546', about: 'AI companion apps only; not drawn, as clinic phone and chat bots are left out', from: '1 January 2027 (not yet in force)', href: 'https://olis.oregonlegislature.gov/liz/2026R1/Measures/Overview/SB1546' },
  { state: 'Rhode Island', law: 'H 7538A', about: 'Notes', from: '22 June 2026', href: 'https://webserver.rilegislature.gov/Statutes/TITLE23/23-108/23-108-3.htm' },
  { state: 'Rhode Island', law: 'H 7349A', about: 'Treatment, in therapy; written consent only for companion-type AI in recorded sessions; therapy offered through AI', from: '22 June 2026', href: 'https://webserver.rilegislature.gov/Statutes/TITLE40.1/40.1-5.5/40.1-5.5-3.htm' },
  { state: 'Tennessee', law: 'SB 1580', about: 'Chat', from: '1 July 2026', href: 'https://wapp.capitol.tn.gov/apps/BillInfo/Default.aspx?BillNumber=SB1580&GA=114' },
  { state: 'Texas', law: 'SB 1188', about: 'Diagnosis and treatment', from: '1 September 2025', href: 'https://capitol.texas.gov/tlodocs/89R/billtext/html/SB01188F.htm' },
  { state: 'Texas', law: 'SB 815', about: 'Insurer decisions', from: '1 September 2025, for plans issued or renewed from 1 January 2026', href: 'https://capitol.texas.gov/tlodocs/89R/billtext/html/SB00815F.htm' },
  { state: 'Texas', law: 'HB 149', about: 'Care in general; may reach notes, messages, phones and chat; untested', from: '1 January 2026', href: 'https://capitol.texas.gov/tlodocs/89R/billtext/html/HB00149F.htm' },
  { state: 'Utah', law: 'HB 452', about: 'Chat', from: '7 May 2025', href: 'https://le.utah.gov/Session/2025/bills/enrolled/HB0452.xml' },
  { state: 'Utah', law: 'SB 226', about: 'Messages, phones and chat, by licensed professions. May reach notes; untested: the law is about AI that simulates conversation, and whether a tool that only listens fits is not settled', from: '7 May 2025', href: 'https://le.utah.gov/Session/2025/bills/enrolled/SB0226.xml' },
  { state: 'Utah', law: 'SB 319', about: 'Insurer decisions', from: '1 January 2027 (not yet in force)', href: 'https://le.utah.gov/Session/2026/bills/enrolled/SB0319.xml' },
  { state: 'Washington', law: 'SB 5395', about: 'Insurer decisions', from: '11 June 2026', href: 'https://app.leg.wa.gov/billsummary?BillNumber=5395&Year=2025' },
];

/** The day the pages were read: what is in force on it has changed, what comes after it is next. */
export const READ_ON = '2026-12-17';
export interface Change {
  date: string;
  title: string;
  say: string;
  src: string;
  href: string;
}
export const CHANGES: readonly Change[] = [
  { date: '2026-06-22', title: 'Rhode Island patients must be told when AI writes up a visit', say: 'Providers who use it must notify the patient and review the note for accuracy.', src: 'Gen. Laws 23-108-3', href: 'https://webserver.rilegislature.gov/Statutes/TITLE23/23-108/23-108-3.htm' },
  { date: '2026-08-12', title: 'Colorado requires written consent before AI records therapy', say: 'It covers recording and transcribing by anyone allowed to practice psychotherapy in Colorado.', src: 'HB26-1195', href: 'https://leg.colorado.gov/bills/HB26-1195' },
  { date: '2026-09-29', title: 'Federal agencies switch from “AI” to “Super Intelligence”', say: 'An order calls for the new words in most agency documents, so a search of new federal pages needs both terms.', src: 'Executive Order 14434', href: 'https://www.federalregister.gov/d/2026-20321' },
  { date: '2026-12-28', title: 'Health record software can drop its AI “model cards”', say: 'Certified health record software no longer has to give users plain-language facts about its predictive tools, or manage their risks. The decision-support standard stays, as does users’ ability to switch these tools on, and a clinic’s duty under 45 CFR 92.210. Makers may still publish model cards.', src: '91 FR 67916', href: 'https://www.federalregister.gov/d/2026-21943' },
  { date: '2027-01-01', title: 'In Colorado, AI alone can’t deny care', say: 'A denial for medical necessity may not rest solely on an AI system’s output without review by a licensed clinician. Insurers must also tell the state how they use AI in these reviews.', src: 'HB26-1139', href: 'https://leg.colorado.gov/bills/HB26-1139' },
  { date: '2027-01-01', title: 'Washington’s yearly insurer report carries this date', say: 'It was posted in December 2026, with the new AI figures: for plan year 2025, insurers reported 0 prior authorization denials aided by AI. RCW 48.43.0161 does not say these figures must be published.', src: 'Washington’s 2026 report', href: 'https://www.insurance.wa.gov/sites/default/files/2026-12/2026-prior-authorization-report.pdf' },
  { date: '2027-03-31', title: 'Insurers post a new year of prior authorization figures', say: 'Medicare Advantage, Medicaid, CHIP and federal Marketplace plans post them. The required figures do not say where AI was used.', src: '89 FR 8758', href: 'https://www.federalregister.gov/d/2024-00895' },
];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "22 June 2026" from "2026-06-22". */
export const dayOf = (iso: string): string => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return `${d} ${MONTHS[m - 1]} ${y}`;
};

/** A piece of a quotation: plain words, words the page marks, or words it leaves out until a reader asks for them. */
export type Piece = string | { mark: string } | { cut: string; gap?: string };
/** How many words a quotation leaves out. */
export const wordsCut = (words: readonly Piece[]): number =>
  words.reduce((n, p) => n + (typeof p !== 'string' && 'cut' in p ? (p.cut.match(/[\p{L}\p{N}][\p{L}\p{N}’'.-]*/gu) ?? []).length : 0), 0);
