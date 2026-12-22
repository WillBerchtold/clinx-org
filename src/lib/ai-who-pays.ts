/**
 * The records behind "Who pays when AI goes wrong?" (src/pages/ai/who-pays/). Each fact on the page
 * is written once here, with an ID, the document it comes from, the place in that document and the day it was
 * read, so it can be read again when the document changes. A fact known only from a report is not listed.
 */
import { MAKERS, type Compared, type Maker, type Piece } from './ai-samples';

/** The day every document below was read. */
export const READ = '2026-12-17';

/** The documents. `made` is the date a document gives itself, when it gives one. */
export const SOURCES = {
  'abridge-site': { name: 'Abridge website', short: 'abridge.com', href: 'https://www.abridge.com/' },
  'abridge-baa': { name: 'Abridge Business Associate Agreement', short: 'BAA', href: 'https://www.abridge.com/terms/business-associate-agreement' },
  'heidi-clinic': { name: 'Heidi Clinic agreement, standard terms', short: 'Clinic agreement', href: 'https://www.heidihealth.com/en-us/legal/clinic-agreement-standard-t-c', made: '8 July 2024' },
  'nabla-msa': { name: 'Nabla Master Subscription Agreement', short: 'Master agreement', href: 'https://nabla.com/master-subscription-agreement' },
  'suki-tsa': { name: 'Suki Technology Services Agreement', short: 'Services agreement', href: 'https://app.suki.ai/technology-services-agreement', made: '1 December 2022' },
  'abridge-terms': { name: 'Abridge Clinician Terms', short: 'Terms', href: MAKERS.Abridge, made: '25 November 2025' },
  'freed-site': { name: 'Freed website', short: 'getfreed.ai', href: 'https://www.getfreed.ai/' },
  'freed-terms': { name: 'Freed Platform Terms of Use', short: 'Terms', href: MAKERS.Freed, made: '12 November 2026' },
  'heidi-site': { name: 'Heidi website', short: 'heidihealth.com', href: 'https://www.heidihealth.com/en-us' },
  'heidi-terms': { name: 'Heidi Scribe Terms of Use', short: 'Terms', href: MAKERS.Heidi, made: '29 September 2026' },
  'heidi-baa': { name: 'Heidi Business Associate Agreement', short: 'BAA', href: 'https://www.heidihealth.com/en-us/legal/business-associate-agreement', made: '29 September 2026' },
  'nabla-site': { name: 'Nabla website', short: 'nabla.com', href: 'https://www.nabla.com/' },
  'nabla-terms': { name: 'Nabla Terms of Service', short: 'Terms', href: MAKERS.Nabla, made: '22 June 2026' },
  'suki-site': { name: 'Suki website, Solutions', short: 'suki.ai/solutions', href: 'https://www.suki.ai/solutions/' },
  'suki-clinicians': { name: 'Suki website, Clinicians', short: 'suki.ai/clinicians', href: 'https://www.suki.ai/clinicians/' },
  'suki-terms': { name: 'Suki Terms of Service', short: 'Terms', href: MAKERS.Suki },
  sutter: { name: 'Washington v. Sutter Health, order', short: 'Order', href: 'https://www.govinfo.gov/content/pkg/USCOURTS-cand-4_26-cv-03012/pdf/USCOURTS-cand-4_26-cv-03012-1.pdf', made: '4 September 2026' },
  'sutter-complaint': { name: 'Washington v. Sutter Health, first complaint (copy on a law firm’s site)', short: 'Complaint', href: 'https://www.alstonprivacy.com/wp-content/uploads/2026/04/US_DIS_CAND_4_26cv3012_d13525803e781_COMPLAINT_Class_against_All_Defendants_Filing_fee_-1.pdf', made: '8 April 2026' },
  'sutter-docket': { name: 'Washington v. Sutter Health, docket', short: 'Docket', href: 'https://www.courtlistener.com/docket/73160401/washington-v-sutter-health/' },
  ahn: { name: 'H.R. v. Allegheny Health Network, complaint (copy on ClassAction.org)', short: 'Complaint', href: 'https://www.classaction.org/media/2546000-2546214-hr-v-allegheny-health-network-et-al-complaint.pdf', made: '3 November 2026' },
  otter: { name: 'In re Otter.AI Privacy Litigation, order', short: 'Order', href: 'https://www.govinfo.gov/content/pkg/USCOURTS-cand-5_25-cv-06911/pdf/USCOURTS-cand-5_25-cv-06911-1.pdf', made: '13 August 2026' },
  lokken: { name: 'Estate of Lokken v. UnitedHealth Group, opinion', short: 'Opinion', href: 'https://www.govinfo.gov/content/pkg/USCOURTS-mnd-0_23-cv-03514/pdf/USCOURTS-mnd-0_23-cv-03514-1.pdf', made: '13 February 2025' },
  sampson: { name: 'Sampson v. HeartWise Health Systems, Supreme Court of Alabama (copy on Justia)', short: 'Opinion', href: 'https://law.justia.com/cases/alabama/supreme-court/2023/sc-2022-0847.html', made: '26 May 2023' },
  fca: { name: '31 U.S.C. 3729, False claims', short: '31 U.S.C. 3729', href: 'https://www.govinfo.gov/content/pkg/USCODE-2024-title31/html/USCODE-2024-title31-subtitleIII-chap37-subchapIII-sec3729.htm', made: '2024 edition' },
  'fca-rest': { name: '31 U.S.C. 3729 to 3733, the whole False Claims Act', short: '31 U.S.C. 3729 to 3733', href: 'https://www.govinfo.gov/content/pkg/USCODE-2024-title31/html/USCODE-2024-title31-subtitleIII-chap37-subchapIII.htm', made: '2024 edition' },
  statute: { name: '42 U.S.C. 233', short: '42 U.S.C. 233(a)', href: 'https://www.govinfo.gov/content/pkg/USCODE-2024-title42/html/USCODE-2024-title42-chap6A-subchapI-partA-sec233.htm', made: '2024 edition' },
  ford: { name: 'Ford v. Sandhills Medical Foundation, Fourth Circuit', short: 'Ford', href: 'https://www.ca4.uscourts.gov/opinions/222268.P.pdf', made: '29 March 2024' },
  hale: { name: 'Hale v. ARcare, Eighth Circuit', short: 'Hale', href: 'https://ecf.ca8.uscourts.gov/opndir/26/02/241726P.pdf', made: '13 February 2026' },
  friedenberg: { name: 'Friedenberg v. Lane County, Ninth Circuit', short: 'Friedenberg', href: 'https://cdn.ca9.uscourts.gov/datastore/opinions/2023/05/19/21-35078.pdf', made: '19 May 2023' },
  maui: { name: 'In re Community Clinic of Maui Data Breach Litigation, District of Hawaii', short: 'Maui', href: 'https://www.govinfo.gov/content/pkg/USCOURTS-hid-1_25-cv-00031/pdf/USCOURTS-hid-1_25-cv-00031-0.pdf', made: '7 July 2025' },
  hoy: { name: 'Hoy v. Anchorage Neighborhood Health Center, District of Alaska', short: 'Hoy', href: 'https://www.govinfo.gov/content/pkg/USCOURTS-akd-3_25-cv-00298/pdf/USCOURTS-akd-3_25-cv-00298-0.pdf', made: '16 September 2026' },
  ramirez: { name: 'Ramirez v. Imperial Beach Community Clinic, Southern District of California', short: 'Ramirez', href: 'https://www.govinfo.gov/content/pkg/USCOURTS-casd-3_26-cv-01326/pdf/USCOURTS-casd-3_26-cv-01326-0.pdf', made: '12 May 2026' },
  sba: { name: 'Small Business Administration, Get business insurance', short: 'Small Business Administration', href: 'https://www.sba.gov/counseling/launch-your-business/#business-insurance' },
  ftc: { name: 'Federal Trade Commission, Cyber insurance', short: 'Federal Trade Commission', href: 'https://www.ftc.gov/business-guidance/small-businesses/cybersecurity/cyber-insurance' },
} as const satisfies Record<string, { name: string; short: string; href: string; made?: string }>;
export type SourceKey = keyof typeof SOURCES;
/** The court's own papers among the sources: opinions, orders, complaints and dockets. */
export const COURT_PAPERS = (Object.values(SOURCES) as readonly { short: string }[]).filter((s) => ['Order', 'Complaint', 'Docket', 'Opinion', 'Ford', 'Hale', 'Friedenberg', 'Maui', 'Hoy', 'Ramirez'].includes(s.short)).length;

/** One fact: what it is about, the document, the place in it, and its words where the page quotes them. */
export interface Fact {
  id: string;
  about: string;
  source: SourceKey;
  /** The section or page: "Section 3.10", "page 23". */
  at: string;
  /** The page of a PDF, so the link opens there. */
  page?: number;
  read: string;
  words?: readonly Piece[];
  /** The document prints these words in capital letters; the page sets them in ordinary ones. */
  caps?: boolean;
}
type Draft = Omit<Fact, 'read'>;
const all = <K extends string>(facts: Record<K, Omit<Draft, 'id'>>): Record<K, Fact> =>
  Object.fromEntries(Object.entries<Omit<Draft, 'id'>>(facts).map(([id, f]) => [id, { id, ...f, read: READ }])) as Record<K, Fact>;

export const FACTS = all({
  // Websites and published terms
  S20: { about: 'Suki: the limit in its services agreement of 2022, which covers Suki only', source: 'suki-tsa', at: 'Section 12', caps: true },
  N20: { about: 'Nabla: the limit in its master subscription agreement, for both sides, and three times that for BAA claims', source: 'nabla-msa', at: 'Section 14', caps: true },
  H20: { about: 'Heidi: the limit in its clinic agreement, which covers Heidi only', source: 'heidi-clinic', at: 'Section 14.2' },
  A20: { about: 'Abridge: no promise to cover a clinic; incidents, breaches included, reported within 10 business days, with a written breach report within 30 days', source: 'abridge-baa', at: 'Section 2.4' },
  S1: { about: 'Suki’s website on checking notes', source: 'suki-site', at: 'Solutions page', words: ['pairing a powerful tech stack with ', { mark: 'a dedicated Clinical Operations team to verify that every note meets the highest standards' }, ' of precision, consistency, and usability.'] },
  S2: { about: 'Suki: who answers for accuracy', source: 'suki-terms', at: 'Section 2.6(c)', words: [{ mark: 'Customer is solely responsible for the accuracy and verification' }, ' of any transcripts and reports generated by Customer’s use of the Suki Platform, including Post-Processed Data.'] },
  S3: { about: 'Suki’s website on orders', source: 'suki-clinicians', at: 'Clinicians page', words: ['for you to review and approve'] },
  S4: { about: 'Suki: final review by the customer', source: 'suki-terms', at: 'Section 5.4', caps: true, words: ['Customer is responsible for final review'] },
  S5: { about: 'Suki: promise that the product works as documented', source: 'suki-terms', at: 'Section 5.2', words: ['will operate as described in the Documentation in all material respects'] },
  S6: { about: 'Suki: limit on liability', source: 'suki-terms', at: 'Section 7', caps: true, words: ['the amounts paid by Customer under the applicable SOW during the twelve (12) months preceding the incident or claim'] },
  S7: { about: 'Suki: what a statement of work is', source: 'suki-terms', at: 'Section 1.1' },
  S8: { about: 'Suki: defense against infringement claims', source: 'suki-terms', at: 'Section 6.1' },
  S9: { about: 'Suki: consent', source: 'suki-terms', at: 'Section 2.6(d)' },
  S10: { about: 'Suki: claims the customer covers', source: 'suki-terms', at: 'Section 6.2' },
  S11: { about: 'Suki: signed order forms', source: 'suki-terms', at: 'Opening paragraph' },

  N1: { about: 'Nabla’s website on coding', source: 'nabla-site', at: 'Home page', words: ['Capture the clinical conversation and ', { mark: 'support compliant coding' }, '.'] },
  N2: { about: 'Nabla: no promise on codes', source: 'nabla-terms', at: 'Section 3.10', words: [{ mark: 'Nabla makes no representation or warranty' }, ' that any coding output is accurate, complete, ', { mark: 'compliant' }, ', or reimbursable.'] },
  N3: { about: 'Nabla’s website on who decides', source: 'nabla-site', at: 'Home page', words: ['every final decision in the clinician’s hands'] },
  N4: { about: 'Nabla’s website on its certifications', source: 'nabla-site', at: 'Home page', words: ['SOC 2 TYPE 2'] },
  N5: { about: 'Nabla: security report on request', source: 'nabla-terms', at: 'BAA, section 8', words: ['a copy of its most recent independent SOC 2 certification report'] },
  N6: { about: 'Nabla: limit on liability', source: 'nabla-terms', at: 'Section 11', caps: true },
  N7: { about: 'Nabla: defense against infringement claims, and claims the clinic covers', source: 'nabla-terms', at: 'Section 12' },
  N8: { about: 'Nabla: who reviews the output', source: 'nabla-terms', at: 'Section 3.10', words: ['solely responsible for reviewing, validating'] },
  N9: { about: 'Nabla: consent', source: 'nabla-terms', at: 'Section 8' },
  N10: { about: 'Nabla: two agreements on one page', source: 'nabla-terms', at: 'Both headings' },
  N11: { about: 'Nabla’s website on who uses it', source: 'nabla-site', at: 'Home page' },

  H1: { about: 'Heidi’s website on errors', source: 'heidi-site', at: 'Home page', words: ['Across 385 simulated visits, Heidi’s unedited notes were ', { mark: '60% less likely than clinician-written notes to contain a serious documentation error' }, '.'] },
  H2: { about: 'Heidi: who reviews the output', source: 'heidi-terms', at: 'Section 7.1', words: [{ mark: 'You must review and verify every output' }, ' before relying on it or using it in patient care.'] },
  H3: { about: 'Heidi’s website on HIPAA', source: 'heidi-site', at: 'Home page', words: ['HIPAA Compliant'] },
  H4: { about: 'Heidi: notice of a breach, and paying for notices', source: 'heidi-baa', at: 'Sections 4.1, 4.3 and 10', words: ['within 72 hours'] },
  H5: { about: 'Heidi: limit on liability', source: 'heidi-terms', at: 'Section 12.3' },
  H6: { about: 'Heidi: consent', source: 'heidi-terms', at: 'Section 5.2', words: ['obtaining patient consent to recording where required'] },
  H7: { about: 'Heidi: claims the user covers', source: 'heidi-terms', at: 'Section 13' },
  H8: { about: 'Heidi: a clinic’s own agreement comes first', source: 'heidi-terms', at: 'Opening section' },
  H9: { about: 'Heidi’s website on its free plan', source: 'heidi-site', at: 'Home page' },

  A1: { about: 'Abridge’s website on finished notes', source: 'abridge-site', at: 'Home page', words: ['Finalized notes, coding specificity, orders, and patient summaries—', { mark: 'ready for review, billing, and follow-up' }, '.'] },
  A2: { about: 'Abridge: no promise of accuracy', source: 'abridge-terms', at: 'Section 11(d)', caps: true, words: ['Abridge hereby ', { mark: 'disclaims all other warranties' }, { cut: ' in connection with these Terms, the Abridge Services, whether implied, statutory or otherwise,', gap: ' …' }, ' including without limitation ', { mark: 'any warranties of' }, { cut: ' merchantability, satisfactory quality,', gap: ' …' }, ' ', { mark: 'accuracy' }] },
  A3: { about: 'Abridge: what it does promise', source: 'abridge-terms', at: 'Section 11(b)', words: ['in a professional manner consistent with applicable industry standards'] },
  A4: { about: 'Abridge: the clinician’s own judgment and review', source: 'abridge-terms', at: 'Section 11(d)', caps: true, words: ['your professional judgment'] },
  A5: { about: 'Abridge: limit on liability', source: 'abridge-terms', at: 'Section 13', caps: true },
  A6: { about: 'Abridge: consent', source: 'abridge-terms', at: 'Section 2(a)', words: ['You and not Abridge'] },
  A7: { about: 'Abridge: claims the clinician covers', source: 'abridge-terms', at: 'Section 12' },
  A8: { about: 'Abridge: whose terms these are', source: 'abridge-terms', at: 'Opening section and section 2(c)' },
  A9: { about: 'Abridge’s website on who it is for', source: 'abridge-site', at: 'Home page' },

  F1: { about: 'Freed’s website on recordings', source: 'freed-site', at: 'Home page', words: ['Our technology is HIPAA-compliant, uses industry best practices, and ', { mark: 'doesn’t store patient recordings' }, '.'] },
  F2: { about: 'Freed: the two settings for recordings', source: 'freed-terms', at: 'Section 8', words: ['With respect to your Patient Recordings, ', { mark: 'you have the option' }, ' in the Platform settings to choose to (i) ', { mark: 'delete the Patient Recordings immediately' }, ' once they are processed by the Platform; or (ii) ', { mark: 'store the Patient Recordings' }, ' in the Platform', { cut: ' in accordance with the same retention setting you select for the rest of Your Data.', gap: ' …' }] },
  F3: { about: 'Freed: notice of a breach', source: 'freed-terms', at: 'Schedule A, section 2(k)', words: ['within ten (10) days of Discovery'] },
  F4: { about: 'Freed: limit on liability', source: 'freed-terms', at: 'Section 14', caps: true },
  F5: { about: 'Freed: the need to review', source: 'freed-terms', at: 'Section 14', caps: true, words: ['does not replace the need to review'] },
  F6: { about: 'Freed: consent', source: 'freed-terms', at: 'Section 16', words: ['written consents to record patient visit sessions'] },
  F7: { about: 'Freed: claims the customer covers', source: 'freed-terms', at: 'Section 17' },
  F8: { about: 'Freed: a signed agreement comes first', source: 'freed-terms', at: 'Section 10' },
  F9: { about: 'Freed’s website on its price', source: 'freed-site', at: 'Home page' },

  // Courts
  K1: { about: 'Sutter Health: what is alleged', source: 'sutter-complaint', at: 'pages 1 and 2', page: 1 },
  K2: { about: 'Sutter Health: who is sued now, and the motion to dismiss', source: 'sutter', at: 'pages 1 and 2', page: 1 },
  K3: { about: 'Allegheny Health Network: what is alleged, and that the maker is not sued', source: 'ahn', at: 'paragraphs 2, 22, 42 and 135', words: ['upon information and belief'] },
  K4: { about: 'Otter.ai: what is alleged', source: 'otter', at: 'pages 1 and 2', page: 1 },
  K5: { about: 'Otter.ai: what the judge decided', source: 'otter', at: 'page 23', page: 23 },
  K6: { about: 'UnitedHealth: who is sued and what is alleged', source: 'lokken', at: 'pages 1, 2 and 4', page: 1 },
  K7: { about: 'UnitedHealth: what the judge decided', source: 'lokken', at: 'pages 19 to 24', page: 24 },
  K8: { about: 'Sutter Health: a deadline to file the claims against the Memorial defendants as a separate case', source: 'sutter-docket', at: 'entries 28, 32 and 33' },
  K9: { about: 'Sutter Health: the motions to dismiss with the judge', source: 'sutter-docket', at: 'entries 35, 36 and 45' },
  K12: { about: 'Heart-screening software: the fraud and negligence claims against its maker', source: 'sampson', at: 'pages 3 and 54' },

  // Claims for federal money
  B1: { about: 'Who is liable for a false claim, and what “knowingly” means', source: 'fca', at: 'subsections (a)(1)(A) and (b)(1)', words: ['reckless disregard of the truth or falsity of the information'] },
  B2: { about: 'No mention of software', source: 'fca-rest', at: 'sections 3729, 3730, 3731, 3732 and 3733, each read in full' },

  // The federal cover for health centers
  C1: { about: 'What the federal cover reaches', source: 'statute', at: '42 U.S.C. 233(a), and (g) for health centers', words: ['personal injury, including death, resulting from the performance of medical, surgical, dental, or related functions'] },
  C2: { about: 'An earlier disclosure directed by a clinician', source: 'ford', at: 'page 16', page: 16, words: ['at the direction of a medical professional in relation to the patient’s treatment'] },
  C3: { about: 'A broad reading of the cover', source: 'friedenberg', at: 'page 24', page: 24, words: ['not tied to whether the tort transpired in caring for the patient'] },
  C4: { about: 'Clinicians’ confidences and data security told apart', source: 'maui', at: 'page 30', page: 30, words: ['medical professionals’ maintenance of confidentiality in their practice'] },
  C5: { about: 'What “personal injury” is read to mean', source: 'hale', at: 'page 8', page: 8, words: ['substandard performance in the provision of health care'] },
  C6: { about: 'No cover for claims over a hack of patient data', source: 'ford', at: 'pages 15 to 20', page: 15 },
  C7: { about: 'No cover for claims over data security', source: 'hale', at: 'page 10', page: 10, words: ['claims concerning ARcare’s data security practices'] },
  C8: { about: 'The United States argued against the cover', source: 'hale', at: 'page 3', page: 3, words: ['opposed the motion to substitute'] },
  C10: { about: 'The cover applied to claims over hacked records', source: 'hoy', at: 'page 39', page: 39, words: ['derived from ANHC providing medical care to Plaintiffs'] },
  C11: { about: 'Emotional distress as personal injury, and the United States’ objection', source: 'hoy', at: 'pages 1 and 23', page: 23 },
  C12: { about: 'Claims over a hack sent back to state court, following Ford', source: 'ramirez', at: 'page 6', page: 6 },
  C9: { about: 'Separate insurance for other conduct', source: 'maui', at: 'page 31', page: 31, words: ['separate insurance'] },

  // Private insurance, as two federal agencies describe it
  I1: { about: 'What professional liability insurance is for', source: 'sba', at: 'Professional liability insurance', words: ['malpractice, errors, and negligence'] },
  I2: { about: 'What cyber insurance may cover', source: 'ftc', at: 'What should your cyber insurance policy cover?', words: ['Data breaches'] },
});
export type FactId = keyof typeof FACTS;

/** The address a fact's link opens: the document, at the page where a PDF has one. */
export const factHref = (f: Fact): string => `${SOURCES[f.source].href}${f.page ? `#page=${f.page}` : ''}`;

/** A quotation's words as shown, with each cut replaced by its gap. For words set inside a sentence of ours. */
export const said = (id: FactId): string => {
  const words = FACTS[id].words;
  if (!words) throw new Error(`${id} has no words to quote`);
  return `“${words.map((p) => (typeof p === 'string' ? p : 'mark' in p ? p.mark : p.gap ?? ' … ')).join('')}”`;
};

/** The kinds of AI trouble a clinic meets: who answers today, as far as the documents read go, and what stays open. */
/** `link` is the document a reader may want beside the sentence: the words that carry it, and the fact it opens. */
export const WAYS: readonly { wrong: string; today: string; link?: { words: string; fact: FactId }; open: string; facts: readonly FactId[] }[] = [
  {
    wrong: 'A wrong note',
    today: 'Six of the nine contracts we read say the clinic or its clinician must check what the AI writes.',
    open: 'How a court would split the cost when a signed note the AI drafted was wrong. None of the court documents we read decides it.',
    facts: ['H2', 'N8', 'S2'],
  },
  {
    wrong: 'A visit recorded without consent',
    today: 'Health systems are being sued. In the two complaints we read, the note-taker’s maker is not.',
    open: 'Whether the patients will win.',
    facts: ['K1', 'K3'],
  },
  {
    wrong: 'A wrong suggestion about diagnosis or treatment',
    today: 'We have read no case about AI advice on diagnosis or treatment. The nearest is about heart-screening software, which the court never called AI. Alabama’s Supreme Court let a fraud claim go forward against its maker, over what it said about its program, and upheld judgment for the maker on negligence.',
    link: { words: 'Alabama’s Supreme Court', fact: 'K12' },
    open: 'How a court would treat advice from AI.',
    facts: ['K12'],
  },
  {
    wrong: 'A wrong billing code',
    today: 'Under the False Claims Act, anyone who knowingly submits a false claim for federal money, or causes one to be submitted, is liable to the United States, and “knowingly” includes “reckless disregard” of whether the information is true. The Act does not mention software.',
    link: { words: 'False Claims Act', fact: 'B1' },
    open: 'Whether it matters that AI picked the code.',
    facts: ['B1', 'B2'],
  },
  {
    wrong: 'An insurer’s denial',
    today: 'The insurer is sued. Medicare Advantage members, and the estates of some who died, say UnitedHealth used an AI program to deny coverage. A judge let claims go ahead that it broke the insurance contract and its duty of good faith.',
    open: 'Whether that is true. The ruling we read does not decide it.',
    facts: ['K6', 'K7'],
  },
];

/**
 * If someone outside brings a claim: which published terms promise to cover the clinic for it. `silent` names
 * the makers whose documents hold no clause on covering the clinic at all; they stand on neither side.
 */
const SILENT: readonly Compared[] = ['Abridge', 'athenaAmbient', 'Freed', 'Greenway Clinical Assist', 'Heidi'];
export const CLAIMS: readonly { title: string; by: readonly Compared[]; silent: readonly Compared[]; note?: string; facts: readonly FactId[] }[] = [
  { title: 'A patient sues over a wrong note', by: [], silent: SILENT, facts: [] },
  { title: 'A patient sues because a visit was recorded without consent', by: [], silent: SILENT, facts: [] },
  { title: 'A claim that the product itself copies someone’s patent, copyright or trade secret', by: ['Nabla', 'NextGen Ambient Assist', 'Suki'], silent: SILENT, note: 'Greenway’s own documents do not; the Nabla license that its clinics agree to follow does, in section 8.', facts: ['N7', 'S8'] },
];

/** Where the few words that introduce each maker come from: its own website. */
export const INTRO: readonly FactId[] = ['A9', 'F9', 'H9', 'N11', 'S3'];

/** The other direction: claims against the maker that its terms have the clinic or the clinician cover. */
export const BACK: readonly FactId[] = ['A7', 'F7', 'H7', 'N7', 'S10'];

/**
 * Whose terms these are, and what comes ahead of them. `limited` marks terms that may not be the ones a
 * clinic is under; the page says so beside the maker's quotations as well as in the table.
 */
export const SCOPE: Readonly<Record<Maker, { say: string; limited: boolean; fact: FactId }>> = {
  Abridge: { say: 'These are the terms a clinician accepts. A hospital’s or clinic’s own contract may differ.', limited: true, fact: 'A8' },
  Freed: { say: 'If a clinic has signed its own agreement with Freed, that one comes first.', limited: true, fact: 'F8' },
  Heidi: { say: 'If a clinic has its own agreement with Heidi, that one governs.', limited: true, fact: 'H8' },
  Nabla: { say: 'Nabla’s page also holds an older agreement with its French company, and does not say which applies to whom.', limited: true, fact: 'N10' },
  Suki: { say: 'Any signed order form is part of these terms, and may add to them. We have not seen one.', limited: true, fact: 'S11' },
};

/** A website line beside the clause on the same work. `together` is how both can be true. */
export interface Pair {
  maker: Maker;
  title: string;
  site: FactId;
  clause: FactId;
  together: string;
  /** Where the terms back the website. */
  backs: string;
  facts: readonly FactId[];
}
export const PAIRS: readonly Pair[] = [
  {
    maker: 'Suki', title: 'Who answers for the note’s accuracy?', site: 'S1', clause: 'S2',
    together: 'The website describes a team at Suki that works on quality. The terms settle who is responsible for what comes out.',
    backs: `The website says Suki prepares orders ${said('S3')}, and section 5.4 asks for that review. Section 5.2 promises a product that works as documented.`,
    facts: ['S3', 'S4', 'S5'],
  },
  {
    maker: 'Nabla', title: 'Are the billing codes compliant?', site: 'N1', clause: 'N2',
    together: `The website says “support”, and leaves ${said('N3')}. The terms agree, and do not vouch for the codes.`,
    backs: `The website lists a SOC 2 Type 2 security audit. Section 8 of Nabla’s BAA lets a clinic ask for the latest report.`,
    facts: ['N3', 'N4', 'N5'],
  },
  {
    maker: 'Abridge', title: 'Is the note ready to bill from?', site: 'A1', clause: 'A2',
    together: 'The website puts review first. The terms say Abridge does not promise accuracy.',
    backs: `Section 11(b) promises a service run ${said('A3')}, and a platform that substantially conforms to Abridge’s user documentation.`,
    facts: ['A3'],
  },
  {
    maker: 'Heidi', title: 'How far can the note be trusted?', site: 'H1', clause: 'H2',
    together: 'The figure comes from simulated visits. The terms ask for a check of every output.',
    backs: `The website says ${said('H3')}. Heidi’s BAA promises notice of a breach ${said('H4')} of finding it.`,
    facts: ['H3', 'H4'],
  },
  {
    maker: 'Freed', title: 'Are recordings kept?', site: 'F1', clause: 'F2',
    together: 'The website line fits the first setting. The terms do not say which one is on when a clinic starts.',
    backs: `The website says HIPAA-compliant. The terms include a BAA that promises notice of a breach ${said('F3')}.`,
    facts: ['F3'],
  },
];

/** What each maker's published terms say it will owe. The limits rest on different bases and are never ranked. */
export interface Owed {
  maker: Maker;
  terms: SourceKey;
  limit: { say: string; at: string };
  covers: { say: string; at: string };
  checks: { say: string; at: string };
  consent: { say: string; at: string };
  facts: readonly FactId[];
}
export const OWED: readonly Owed[] = [
  {
    maker: 'Abridge', terms: 'abridge-terms',
    limit: { say: '$1,000, or what was paid or is payable to Abridge for the previous 12 months, whichever is more.', at: 'Section 13. Limits Abridge only.' },
    covers: { say: 'None in its clinician terms or BAA.', at: 'Both read in full.' },
    checks: { say: `It is the clinician’s responsibility to advise and diagnose based on ${said('A4')} and their own review. No clause in the terms tells them to check each note.`, at: 'Section 11(d)' },
    consent: { say: `The clinician: ${said('A6')}.`, at: 'Section 2(a)' },
    facts: ['A4', 'A5', 'A6', 'A7', 'A20'],
  },
  {
    maker: 'Freed', terms: 'freed-terms',
    limit: { say: '$100, or the fees paid in the three months before, whichever is more. This is for direct damages in warranty, contract and common-law tort claims. The same section says Freed has no liability for harm from using the output.', at: 'Section 14. Limits Freed only.' },
    covers: { say: 'None in its terms or BAA.', at: 'Both read in full.' },
    checks: { say: `The tool ${said('F5')} the output. The clause names no one.`, at: 'Section 14' },
    consent: { say: `The clinic, including ${said('F6')}.`, at: 'Section 16' },
    facts: ['F4', 'F5', 'F6', 'F7'],
  },
  {
    maker: 'Heidi', terms: 'heidi-terms',
    limit: { say: 'On a paid plan, the fees paid in the 12 months before the first event. On a free plan or trial, $100. Fraud and willful misconduct are outside the limit. Its clinic agreement of 8 July 2024 limits Heidi only, to its fees for that 12-month period.', at: 'Terms of use, section 12.3: limits both sides. Clinic agreement, section 14.2: limits Heidi only.' },
    covers: { say: 'None in its terms of use or clinic agreement. If its own violation of the BAA causes a breach, Heidi repays the reasonable, documented cost of required notices, within the limits in its terms.', at: 'BAA, sections 4.3 and 10' },
    checks: { say: 'The user must check every output.', at: 'Section 7.1' },
    consent: { say: 'The user, where consent is required.', at: 'Section 5.2' },
    facts: ['H2', 'H4', 'H5', 'H6', 'H7', 'H20'],
  },
  {
    maker: 'Nabla', terms: 'nabla-terms',
    limit: { say: '$500, or the fees paid in the six months before for the service at issue, whichever is more. Its master subscription agreement limits both sides to 12 months of fees, and BAA claims against Nabla to three times that.', at: 'Terms of service, section 11: limits Nabla only. Master agreement, section 14: limits both sides.' },
    covers: { say: 'Claims that the service infringes a copyright, trademark, trade secret or issued patent. Its master subscription agreement covers U.S. patents, copyrights and trade secrets only.', at: 'Terms of service, section 12. Master agreement, section 13.' },
    checks: { say: `The user is ${said('N8')} and judging any output before use.`, at: 'Section 3.10' },
    consent: { say: 'The user, for sharing patients’ information with Nabla, where the law requires it.', at: 'Section 8' },
    facts: ['N6', 'N7', 'N8', 'N9', 'N20'],
  },
  {
    maker: 'Suki', terms: 'suki-terms',
    limit: { say: 'For direct damages, what the customer paid in the 12 months before under the “applicable SOW”, a statement of work for professional services. The terms do not say whether subscription fees count. The claims it covers are outside the limit. Its services agreement of 1 December 2022 limits Suki only: the fees paid under it, or $100 if that is more.', at: 'Terms of service, sections 1.1 and 7: limits both sides. Services agreement, section 12: limits Suki only.' },
    covers: { say: 'Claims that the platform infringes a U.S. patent, copyright or trade secret.', at: 'Section 6.1.' },
    checks: { say: 'The customer, who is responsible for accuracy and verification.', at: 'Sections 2.6(c) and 5.4' },
    consent: { say: 'The customer and its users.', at: 'Section 2.6(d)' },
    facts: ['S2', 'S4', 'S6', 'S7', 'S8', 'S9', 'S10', 'S20'],
  },
];

/**
 * The same four questions for the four note-takers labeled after the first five. Each answer rests on a
 * quotation on the maker's label; `scope` is the limit that label states on its face.
 */
export const OWED_MORE: readonly { maker: Compared; scope: string; limit: { say: string; at: string }; covers: { say: string; at: string }; checks: { say: string; at: string }; consent: { say: string; at: string } }[] = [
  {
    maker: 'athenaAmbient', scope: 'Two public county copies of athenahealth’s agreement. Neither names athenaAmbient.',
    limit: { say: 'The total paid in the 12 months before the claim arose. The two copies differ: Gunnison’s limits both sides; Johnston’s limits athenahealth only, and doubles for some confidentiality and patient-data breaches.', at: 'Section 8(g), both copies' },
    covers: { say: 'Not addressed in either county copy.', at: 'Both copies' },
    checks: { say: 'Not addressed for athenaAmbient’s notes. The service description says they can be reviewed and edited; it does not say that is required.', at: 'Service description 4.2' },
    consent: { say: 'The client, before starting an athenaAmbient recording.', at: 'Service description 4.2' },
  },
  {
    maker: 'Greenway Clinical Assist', scope: 'Greenway’s Clinical Assist Attachment, AI attachment and Master Agreement. Term, renewal and warranties sit in an unsaved attachment.',
    limit: { say: 'The lesser of the Clinical Assist fees paid in the 3 months before Greenway receives written notice of a formal claim, or $25,000, less anything Greenway has already credited, refunded or paid the clinic for claims about Clinical Assist.', at: 'Clinical Assist Attachment 14.3. Limits Greenway only.' },
    covers: { say: 'Not addressed in the Clinical Assist Attachment, the AI attachment or the Master Agreement. The Nabla license that Greenway’s clinics agree to follow has Nabla defend users against claims that its software infringes U.S. patents, copyrights or trade secrets, with exceptions.', at: 'As saved on 18 December 2026; Nabla license, section 8' },
    checks: { say: 'The client: no output is final until an authorized provider or other qualified user has reviewed and approved it.', at: 'Clinical Assist Attachment 8.1' },
    consent: { say: 'The client and its providers.', at: 'Clinical Assist Attachment 8.1' },
  },
  {
    maker: 'NextGen Ambient Assist', scope: 'NextGen’s general terms; they never name Ambient Assist.',
    limit: { say: 'The fees paid or owed in the 12 months before the event giving rise to the claim. For privacy and security claims, the greater of two times 12 months of fees, or $1,000,000. Either party’s fraud or willful misconduct, and some breaches by the clinic, are outside these limits.', at: 'General terms 15.2. Limits both sides.' },
    covers: { say: 'Claims that the services infringe a U.S. patent, copyright, trademark or trade secret.', at: 'General terms 16.1' },
    checks: { say: 'The client, whose policies must require clinical or professional review of AI output before use in patient care.', at: 'General terms 10.3' },
    consent: { say: 'The client, for the notices and consents the law requires.', at: 'General terms 4.3' },
  },
  {
    maker: 'Sunoh.ai', scope: 'eClinicalWorks’ addendum for its AI products. The license agreement a clinic signs with eClinicalWorks is not on the pages we read.',
    limit: { say: 'No liability for damages or losses from the use of its AI products. The sentence names no amount.', at: 'Addendum for AI Products, Limitation of Liability. Binds eClinicalWorks only.' },
    covers: { say: 'None. The addendum takes the AI products out of the license agreement’s indemnification.', at: 'Addendum for AI Products, Disclaimer' },
    checks: { say: 'The customer, who is responsible for reviewing what the AI products suggest and confirming its accuracy.', at: 'Addendum for AI Products, Professional Medical Judgement' },
    consent: { say: 'The customer, for consent to record in each encounter.', at: 'Terms Specific to Sunoh.ai and healow Genie' },
  },
];

/** The suits read in court papers. What a complaint says happened is alleged, not found. */
export interface Suit {
  id: string;
  name: string;
  court: string;
  href: string;
  sued: string;
  also?: string;
  /** From the complaint or a ruling. A docket does not say what a complaint alleges, so a suit known only by its docket is held. */
  alleged: string;
  stands: string;
  facts: readonly FactId[];
}
export const SUITS: readonly Suit[] = [
  {
    id: 'sutter', name: 'Washington v. Sutter Health', court: 'Federal court, Northern California, 4:26-cv-03012', href: SOURCES['sutter-docket'].href,
    sued: 'Sutter Health', also: 'The first complaint also named Memorial Health Services and MemorialCare Medical Foundation. In August 2026, on a stipulation, the judge set a deadline to file the claims against them as a separate case. We have not found that case.',
    alleged: 'Patient visits were recorded with an AI scribe made by Abridge, without valid consent. Abridge is not a defendant.',
    stands: 'Filed April 2026. Sutter asked the judge to dismiss the case. The judge has had the request since 6 October 2026, with no ruling on the docket we read.',
    facts: ['K1', 'K2', 'K8', 'K9'],
  },
  {
    id: 'ahn', name: 'H.R. v. Allegheny Health Network', court: 'State court, Allegheny County, Pennsylvania', href: SOURCES.ahn.href,
    sued: 'Allegheny Health Network and Highmark Health',
    alleged: `Visits were recorded with Abridge’s tool without consent. It also alleges, ${said('K3')}, that Abridge used the recordings to train its own models. Abridge is not a party and has not answered this in court.`,
    stands: 'The complaint is dated 3 November 2026. It is the only filing in the case we have read.',
    facts: ['K3'],
  },
  {
    id: 'otter', name: 'In re Otter.AI Privacy Litigation', court: 'Federal court, Northern California, 5:25-cv-06911', href: SOURCES.otter.href,
    sued: 'Otter.ai, the maker',
    alleged: 'Its note-taker recorded online meetings without the consent of everyone in them.',
    stands: 'On 13 August 2026 the judge let wiretap and other privacy claims go ahead, and dismissed some others, which may be filed again.',
    facts: ['K4', 'K5'],
  },
  {
    id: 'lokken', name: 'Estate of Lokken v. UnitedHealth Group', court: 'Federal court, Minnesota, 0:23-cv-03514', href: SOURCES.lokken.href,
    sued: 'UnitedHealth Group, UnitedHealthcare and naviHealth',
    alleged: 'The insurer used an AI program in place of physicians when it decided on coverage. This is not a note-taker.',
    stands: 'On 13 February 2025 the judge let the breach-of-contract and good-faith claims go ahead and dismissed the others as preempted by Medicare law.',
    facts: ['K6', 'K7'],
  },
];
/**
 * Suits not shown, because no paper that says what they allege has been read. To show one: read that paper and
 * the docket, add the facts to FACTS, and move it to SUITS. Nothing here is drawn on a page.
 */
export const HELD_SUITS: readonly { id: string; defendant: string; needs: string }[] = [
  { id: 'geisinger', defendant: 'Geisinger', needs: 'The docket, for its court, number, filing date and parties.' },
  { id: 'sharp', defendant: 'Sharp HealthCare', needs: 'The complaint or amended complaint, for what it alleges.' },
  { id: 'dayton', defendant: 'Dayton Children’s Hospital', needs: 'The complaint, for what it alleges.' },
];

/** Which insurance to ask first. `start` marks our suggestion, `open` a question with no settled answer. */
export interface Ask {
  mark: 'start' | 'open' | 'none';
  say: string;
  more?: string;
  fact?: FactId;
}
export const COVERS = ['Malpractice', 'Cyber', 'Federal cover, for health centers that have it'] as const;
export const INSURANCE: readonly { claim: string; asks: readonly [Ask, Ask, Ask] }[] = [
  {
    claim: 'A wrong note harms a patient',
    asks: [
      { mark: 'start', say: 'Ask here first', more: `This insurance is for ${said('I1')}.`, fact: 'I1' },
      { mark: 'none', say: 'Not where we would start' },
      { mark: 'start', say: 'Ask here first', more: 'It is for injury from medical, dental and related care.', fact: 'C1' },
    ],
  },
  {
    claim: 'A visit is recorded without consent',
    asks: [
      { mark: 'open', say: 'Open', more: 'Ask, and get the answer in writing.' },
      { mark: 'open', say: 'Open', more: 'Ask about recordings as well as hacks.' },
      { mark: 'open', say: 'Open', more: 'No ruling we read decides it. See both sides below.' },
    ],
  },
  {
    claim: 'Patient data is stolen',
    asks: [
      { mark: 'none', say: 'Not where we would start' },
      { mark: 'start', say: 'Ask here first', more: `${said('I2')} are on the list of things a policy should cover.`, fact: 'I2' },
      { mark: 'open', say: 'Courts disagree', more: 'Two appeals courts said no. In September 2026 a judge in Alaska said yes.' },
    ],
  },
];

/** The federal cover and an AI recording: the reasons on both sides. */
export const CENTERS: readonly { title: string; reasons: readonly { say: string; facts: readonly FactId[] }[] }[] = [
  {
    title: 'Why it may reach a recording',
    reasons: [
      { say: `In September 2026 a judge in Alaska applied the cover to claims over hacked records, as claims ${said('C10')}. ANHC is the health center. The judge relied on an earlier appeals case, not about data, that read the cover as ${said('C3')}.`, facts: ['C10', 'C3'] },
      { say: `A clinician starts the recording, during care. Even courts that refused the cover for a hack set apart a disclosure ${said('C2')}, and ${said('C4')}. That a recording is closer to these is our reading.`, facts: ['C2', 'C4'] },
    ],
  },
  {
    title: 'Why it may not',
    reasons: [
      { say: 'Two appeals courts read the law’s words “related functions” narrowly, and refused the cover for claims over hacked patient data. Judges in Hawaii and San Diego followed the first, Ford. The United States argued against the cover in Hale, and in Alaska, where it lost.', facts: ['C6', 'C7', 'C4', 'C12', 'C8', 'C11'] },
      { say: `The appeals court in Hale tied the law’s “personal injury” to ${said('C5')}. A privacy claim may not fit. The Alaska judge counted emotional distress as personal injury.`, facts: ['C5', 'C11'] },
    ],
  },
];

/** What would prove the finding wrong, and what turned up. */
export const TESTS: readonly { looked: string; found: string; say: string }[] = [
  { looked: 'Published terms that take on the cost of a wrong note', found: 'None found', say: 'Not in the nine makers’ public documents we read. Other makers may differ.' },
  { looked: 'A note-taker’s maker sued directly', found: 'Found', say: 'Otter.ai, over online meetings. None over exam-room notes among the suits we read.' },
  { looked: 'A maker paying or defending a clinic in one of these suits', found: 'None found', say: 'Not in the court records we read. It could happen in private, where we would not see it.' },
  { looked: 'A decided U.S. malpractice case in which AI caused the harm', found: 'None found', say: 'None among the rulings we read. So we cannot say how one would come out.' },
];
export const UNSEEN: readonly string[] = [
  'Contracts that clinics and health systems negotiated. Most are private, and some may put more on the maker.',
  'The BAA that Heidi’s clinic agreement says is attached. Suki’s BAA, saved on 17 December 2026, is read on its label, not in this investigation.',
  'Which clinics are on which document, where a maker posts two.',
  'Some court files. We left out suits when we have not read what they allege.',
];
