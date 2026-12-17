/**
 * The records behind "Who pays when AI goes wrong?" (src/pages/preview/ai/who-pays/). Each fact on the page
 * is written once here, with an ID, the document it comes from, the place in that document and the day it was
 * read, so it can be read again when the document changes. A fact known only from a report is not listed.
 */
import { MAKERS, type Maker, type Piece } from './ai-samples';

/** The day every document below was read. */
export const READ = '2026-12-17';

/** The documents. `made` is the date a document gives itself, when it gives one. */
export const SOURCES = {
  'abridge-site': { name: 'Abridge website', short: 'abridge.com', href: 'https://www.abridge.com/' },
  'abridge-terms': { name: 'Abridge Clinician Terms', short: 'Terms', href: MAKERS.Abridge, made: '25 November 2025' },
  'freed-site': { name: 'Freed website', short: 'getfreed.ai', href: 'https://www.getfreed.ai/' },
  'freed-terms': { name: 'Freed Platform Terms of Use', short: 'Terms', href: MAKERS.Freed, made: '12 November 2026' },
  'heidi-site': { name: 'Heidi website', short: 'heidihealth.com', href: 'https://www.heidihealth.com/en-us' },
  'heidi-terms': { name: 'Heidi Scribe Terms of Use', short: 'Terms', href: MAKERS.Heidi, made: '29 September 2026' },
  'heidi-baa': { name: 'Heidi Business Associate Agreement', short: 'Privacy agreement', href: 'https://www.heidihealth.com/en-us/legal/business-associate-agreement', made: '29 September 2026' },
  'nabla-site': { name: 'Nabla website', short: 'nabla.com', href: 'https://www.nabla.com/' },
  'nabla-terms': { name: 'Nabla Terms of Service', short: 'Terms', href: MAKERS.Nabla, made: '22 June 2026' },
  'suki-site': { name: 'Suki website, Solutions', short: 'suki.ai/solutions', href: 'https://www.suki.ai/solutions/' },
  'suki-clinicians': { name: 'Suki website, Clinicians', short: 'suki.ai/clinicians', href: 'https://www.suki.ai/clinicians/' },
  'suki-terms': { name: 'Suki Terms of Service', short: 'Terms', href: MAKERS.Suki },
  sutter: { name: 'Washington v. Sutter Health, order', short: 'Order', href: 'https://www.govinfo.gov/content/pkg/USCOURTS-cand-4_26-cv-03012/pdf/USCOURTS-cand-4_26-cv-03012-1.pdf', made: '4 September 2026' },
  'sutter-complaint': { name: 'Washington v. Sutter Health, first complaint (copy on a law firm’s site)', short: 'Complaint', href: 'https://www.alstonprivacy.com/wp-content/uploads/2026/04/US_DIS_CAND_4_26cv3012_d13525803e781_COMPLAINT_Class_against_All_Defendants_Filing_fee_-1.pdf', made: '8 April 2026' },
  'sutter-docket': { name: 'Washington v. Sutter Health, docket', short: 'Docket', href: 'https://www.courtlistener.com/docket/73160401/washington-v-sutter-health/' },
  sharp: { name: 'Saucedo v. Sharp HealthCare, register of actions (search the court’s site for 25CU063632C)', short: 'Docket', href: 'https://roa.sdcourt.ca.gov/' },
  dayton: { name: 'Doe v. Dayton Children’s Hospital, docket', short: 'Docket', href: 'https://www.courtlistener.com/docket/75151896/doe-v-dayton-childrens-hospital/' },
  ahn: { name: 'H.R. v. Allegheny Health Network, complaint (copy on ClassAction.org)', short: 'Complaint', href: 'https://www.classaction.org/media/2546000-2546214-hr-v-allegheny-health-network-et-al-complaint.pdf', made: '3 November 2026' },
  otter: { name: 'In re Otter.AI Privacy Litigation, order', short: 'Order', href: 'https://www.govinfo.gov/content/pkg/USCOURTS-cand-5_25-cv-06911/pdf/USCOURTS-cand-5_25-cv-06911-1.pdf', made: '13 August 2026' },
  lokken: { name: 'Estate of Lokken v. UnitedHealth Group, opinion', short: 'Opinion', href: 'https://www.govinfo.gov/content/pkg/USCOURTS-mnd-0_23-cv-03514/pdf/USCOURTS-mnd-0_23-cv-03514-1.pdf', made: '13 February 2025' },
  statute: { name: '42 U.S.C. 233', short: '42 U.S.C. 233(a)', href: 'https://www.govinfo.gov/content/pkg/USCODE-2024-title42/html/USCODE-2024-title42-chap6A-subchapI-partA-sec233.htm', made: '2024 edition' },
  ford: { name: 'Ford v. Sandhills Medical Foundation, Fourth Circuit', short: 'Ford', href: 'https://www.ca4.uscourts.gov/opinions/222268.P.pdf', made: '29 March 2024' },
  hale: { name: 'Hale v. ARcare, Eighth Circuit', short: 'Hale', href: 'https://ecf.ca8.uscourts.gov/opndir/26/02/241726P.pdf', made: '13 February 2026' },
  friedenberg: { name: 'Friedenberg v. Lane County, Ninth Circuit', short: 'Friedenberg', href: 'https://cdn.ca9.uscourts.gov/datastore/opinions/2023/05/19/21-35078.pdf', made: '19 May 2023' },
  maui: { name: 'In re Community Clinic of Maui Data Breach Litigation, District of Hawaii', short: 'Maui', href: 'https://www.govinfo.gov/content/pkg/USCOURTS-hid-1_25-cv-00031/pdf/USCOURTS-hid-1_25-cv-00031-0.pdf', made: '7 July 2025' },
  hoy: { name: 'Hoy v. Anchorage Neighborhood Health Center, District of Alaska', short: 'Hoy', href: 'https://www.govinfo.gov/content/pkg/USCOURTS-akd-3_25-cv-00298/pdf/USCOURTS-akd-3_25-cv-00298-0.pdf', made: '16 September 2026' },
  ramirez: { name: 'Ramirez v. Imperial Beach Community Clinic, Southern District of California', short: 'Ramirez', href: 'https://www.govinfo.gov/content/pkg/USCOURTS-casd-3_26-cv-01326/pdf/USCOURTS-casd-3_26-cv-01326-0.pdf', made: '12 May 2026' },
  sba: { name: 'Small Business Administration, Get business insurance', short: 'Small Business Administration', href: 'https://www.sba.gov/business-guide/launch-your-business/get-business-insurance' },
  ftc: { name: 'Federal Trade Commission, Cyber insurance', short: 'Federal Trade Commission', href: 'https://www.ftc.gov/business-guidance/small-businesses/cybersecurity/cyber-insurance' },
} as const satisfies Record<string, { name: string; short: string; href: string; made?: string }>;
export type SourceKey = keyof typeof SOURCES;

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

  N1: { about: 'Nabla’s website on coding', source: 'nabla-site', at: 'Home page', words: ['Capture the clinical conversation and ', { mark: 'support compliant coding' }, '.'] },
  N2: { about: 'Nabla: no promise on codes', source: 'nabla-terms', at: 'Section 3.10', words: [{ mark: 'Nabla makes no representation or warranty' }, ' that any coding output is accurate, complete, ', { mark: 'compliant' }, ', or reimbursable.'] },
  N3: { about: 'Nabla’s website on who decides', source: 'nabla-site', at: 'Home page', words: ['every final decision in the clinician’s hands'] },
  N4: { about: 'Nabla’s website on its certifications', source: 'nabla-site', at: 'Home page', words: ['SOC 2 TYPE 2'] },
  N5: { about: 'Nabla: security report on request', source: 'nabla-terms', at: 'Privacy agreement, section 8', words: ['a copy of its most recent independent SOC 2 certification report'] },
  N6: { about: 'Nabla: limit on liability', source: 'nabla-terms', at: 'Section 11', caps: true },
  N7: { about: 'Nabla: defense against infringement claims, and claims the clinic covers', source: 'nabla-terms', at: 'Section 12' },
  N8: { about: 'Nabla: who reviews the output', source: 'nabla-terms', at: 'Section 3.10', words: ['solely responsible for reviewing, validating'] },
  N9: { about: 'Nabla: consent', source: 'nabla-terms', at: 'Section 8' },

  H1: { about: 'Heidi’s website on errors', source: 'heidi-site', at: 'Home page', words: ['Across 385 simulated visits, Heidi’s unedited notes were ', { mark: '60% less likely than clinician-written notes to contain a serious documentation error' }, '.'] },
  H2: { about: 'Heidi: who reviews the output', source: 'heidi-terms', at: 'Section 7.1', words: [{ mark: 'You must review and verify every output' }, ' before relying on it or using it in patient care.'] },
  H3: { about: 'Heidi’s website on HIPAA', source: 'heidi-site', at: 'Home page', words: ['HIPAA Compliant'] },
  H4: { about: 'Heidi: notice of a breach, and paying for notices', source: 'heidi-baa', at: 'Section 4', words: ['within 72 hours'] },
  H5: { about: 'Heidi: limit on liability', source: 'heidi-terms', at: 'Section 12.3' },
  H6: { about: 'Heidi: consent', source: 'heidi-terms', at: 'Section 5.2', words: ['obtaining patient consent to recording where required'] },
  H7: { about: 'Heidi: claims the user covers', source: 'heidi-terms', at: 'Section 13' },

  A1: { about: 'Abridge’s website on finished notes', source: 'abridge-site', at: 'Home page', words: ['Finalized notes, coding specificity, orders, and patient summaries—', { mark: 'ready for review, billing, and follow-up' }, '.'] },
  A2: { about: 'Abridge: no promise of accuracy', source: 'abridge-terms', at: 'Section 11(d)', caps: true, words: ['Abridge hereby ', { mark: 'disclaims all other warranties' }, { cut: ' in connection with these Terms, the Abridge Services, whether implied, statutory or otherwise,', gap: ' …' }, ' including without limitation ', { mark: 'any warranties of' }, { cut: ' merchantability, satisfactory quality,', gap: ' …' }, ' ', { mark: 'accuracy' }] },
  A3: { about: 'Abridge: what it does promise', source: 'abridge-terms', at: 'Section 11(b)', words: ['in a professional manner consistent with applicable industry standards'] },
  A4: { about: 'Abridge: the clinician’s own judgment and review', source: 'abridge-terms', at: 'Section 11(d)', caps: true, words: ['your professional judgment'] },
  A5: { about: 'Abridge: limit on liability', source: 'abridge-terms', at: 'Section 13', caps: true },
  A6: { about: 'Abridge: consent', source: 'abridge-terms', at: 'Section 2(a)', words: ['You and not Abridge'] },
  A7: { about: 'Abridge: claims the clinician covers', source: 'abridge-terms', at: 'Section 12' },

  F1: { about: 'Freed’s website on recordings', source: 'freed-site', at: 'Home page', words: ['Our technology is HIPAA-compliant, uses industry best practices, and ', { mark: 'doesn’t store patient recordings' }, '.'] },
  F2: { about: 'Freed: the two settings for recordings', source: 'freed-terms', at: 'Section 8', words: ['With respect to your Patient Recordings, ', { mark: 'you have the option' }, ' in the Platform settings to choose to (i) ', { mark: 'delete the Patient Recordings immediately' }, ' once they are processed by the Platform; or (ii) ', { mark: 'store the Patient Recordings' }, ' in the Platform', { cut: ' in accordance with the same retention setting you select for the rest of Your Data.', gap: ' …' }] },
  F3: { about: 'Freed: notice of a breach', source: 'freed-terms', at: 'Schedule A, section 2(k)', words: ['within ten (10) days of Discovery'] },
  F4: { about: 'Freed: limit on liability', source: 'freed-terms', at: 'Section 14', caps: true },
  F5: { about: 'Freed: the need to review', source: 'freed-terms', at: 'Section 14', caps: true, words: ['does not replace the need to review'] },
  F6: { about: 'Freed: consent', source: 'freed-terms', at: 'Section 16', words: ['written consents to record patient visit sessions'] },
  F7: { about: 'Freed: claims the customer covers', source: 'freed-terms', at: 'Section 17' },

  // Courts
  K1: { about: 'Sutter Health: what is alleged', source: 'sutter-complaint', at: 'page 1', page: 1 },
  K2: { about: 'Sutter Health: who is sued now, and the motion to dismiss', source: 'sutter', at: 'pages 1 and 2', page: 1 },
  K3: { about: 'Allegheny Health Network: what is alleged, and that the maker is not sued', source: 'ahn', at: 'paragraphs 2, 42 and 135' },
  K4: { about: 'Otter.ai: what is alleged', source: 'otter', at: 'pages 1 and 2', page: 1 },
  K5: { about: 'Otter.ai: what the judge decided', source: 'otter', at: 'page 23', page: 23 },
  K6: { about: 'UnitedHealth: who is sued and what is alleged', source: 'lokken', at: 'pages 1 and 2', page: 1 },
  K7: { about: 'UnitedHealth: what the judge decided', source: 'lokken', at: 'page 24', page: 24 },
  K8: { about: 'Sutter Health: the claims against the Memorial defendants split off', source: 'sutter-docket', at: 'entries 28, 32 and 33' },
  K9: { about: 'Sutter Health: the motions to dismiss with the judge', source: 'sutter-docket', at: 'entries 35, 36 and 45' },
  K10: { about: 'Sharp HealthCare: court, number, filing date, defendants and status', source: 'sharp', at: 'case details, parties and register' },
  K11: { about: 'Dayton Children’s Hospital: court, number, filing date, defendants and status', source: 'dayton', at: 'entries 1, 3 and 5' },

  // The federal cover for health centers
  C1: { about: 'What the federal cover reaches', source: 'statute', at: '42 U.S.C. 233(a)', words: ['personal injury, including death, resulting from the performance of medical, surgical, dental, or related functions'] },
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
  I2: { about: 'What cyber insurance may cover', source: 'ftc', at: 'First-party and third-party coverage', words: ['Data breaches'] },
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

/** If someone outside brings a claim: which published terms promise to cover the clinic for it. */
export const CLAIMS: readonly { title: string; by: readonly Maker[]; facts: readonly FactId[] }[] = [
  { title: 'A patient sues over a wrong note', by: [], facts: [] },
  { title: 'A patient sues over a recording made without consent', by: [], facts: [] },
  { title: 'A claim that the product itself copies someone’s patent, copyright or trade secret', by: ['Nabla', 'Suki'], facts: ['N7', 'S8'] },
];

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
    maker: 'Suki', title: 'Who verifies the note?', site: 'S1', clause: 'S2',
    together: 'The website describes a team at Suki that works on quality. The terms settle who is responsible for what comes out.',
    backs: `The website says Suki prepares orders ${said('S3')}. Section 5.4 asks for that same final review. Section 5.2 promises that the product works as its documents describe, and that Suki will try to fix errors reported in writing.`,
    facts: ['S3', 'S4', 'S5'],
  },
  {
    maker: 'Nabla', title: 'Are the billing codes compliant?', site: 'N1', clause: 'N2',
    together: `The website says “support”, and leaves ${said('N3')}. The terms agree on who decides, and add that Nabla does not vouch for the codes.`,
    backs: `The website lists a SOC 2 Type 2 security audit. Section 8 of Nabla’s privacy agreement lets a clinic ask for the latest report.`,
    facts: ['N3', 'N4', 'N5'],
  },
  {
    maker: 'Abridge', title: 'Is the note ready to bill from?', site: 'A1', clause: 'A2',
    together: 'The website puts review first. The terms say Abridge does not promise accuracy.',
    backs: `Section 11(b) promises a service run ${said('A3')}, and a product that does in all material respects what its user documents say.`,
    facts: ['A3'],
  },
  {
    maker: 'Heidi', title: 'How far can the note be trusted?', site: 'H1', clause: 'H2',
    together: 'The figure comes from simulated visits. The terms ask for a check of every output.',
    backs: `The website says ${said('H3')}. Heidi’s privacy agreement promises notice of a breach ${said('H4')} of finding it.`,
    facts: ['H3', 'H4'],
  },
  {
    maker: 'Freed', title: 'Are recordings kept?', site: 'F1', clause: 'F2',
    together: 'The website line fits the first setting. The terms do not say which one is on when a clinic starts.',
    backs: `The website says HIPAA-compliant. The terms include a privacy agreement that promises notice of a breach ${said('F3')}.`,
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
    covers: { say: 'None found.', at: 'We have not seen its privacy agreement.' },
    checks: { say: `The clinician relies on ${said('A4')} and their own review. No clause we found tells them to check each note.`, at: 'Section 11(d)' },
    consent: { say: `The clinician: ${said('A6')}.`, at: 'Section 2(a)' },
    facts: ['A4', 'A5', 'A6', 'A7'],
  },
  {
    maker: 'Freed', terms: 'freed-terms',
    limit: { say: '$100, or the fees paid in the three months before, whichever is more. This is for direct damages in warranty, contract and common-law injury claims. The same section says Freed has no liability for harm from using the output.', at: 'Section 14. Limits Freed only.' },
    covers: { say: 'None found.', at: 'Terms and privacy agreement read.' },
    checks: { say: `The tool ${said('F5')} the output. The clause names no one.`, at: 'Section 14' },
    consent: { say: `The clinic, including ${said('F6')}.`, at: 'Section 16' },
    facts: ['F4', 'F5', 'F6', 'F7'],
  },
  {
    maker: 'Heidi', terms: 'heidi-terms',
    limit: { say: 'On a paid plan, the fees paid in the 12 months before the first event. On a free plan or trial, $100. Fraud and wilful misconduct are outside the limit.', at: 'Section 12.3. Limits both sides.' },
    covers: { say: 'None found. If its own violation of the privacy agreement causes a breach, Heidi repays the reasonable cost of required notices, within that agreement’s limit.', at: 'Privacy agreement, section 4' },
    checks: { say: 'The user must check every output.', at: 'Section 7.1' },
    consent: { say: 'The user, where consent is required.', at: 'Section 5.2' },
    facts: ['H2', 'H4', 'H5', 'H6', 'H7'],
  },
  {
    maker: 'Nabla', terms: 'nabla-terms',
    limit: { say: '$500, or the fees paid in the six months before for the service at issue, whichever is more.', at: 'Section 11. Limits Nabla only.' },
    covers: { say: 'Claims that the service infringes a copyright, trademark, trade secret or issued patent.', at: 'Section 12' },
    checks: { say: `The user is ${said('N8')} and judging any output before use.`, at: 'Section 3.10' },
    consent: { say: 'The user, where the law requires it.', at: 'Section 8' },
    facts: ['N6', 'N7', 'N8', 'N9'],
  },
  {
    maker: 'Suki', terms: 'suki-terms',
    limit: { say: 'For direct damages, what the customer paid under the “applicable SOW” in the 12 months before. A SOW is a statement of work for professional services. The terms do not say whether subscription fees count. The cover in the next column is outside the limit.', at: 'Sections 1.1 and 7. Limits both sides.' },
    covers: { say: 'Claims that the platform infringes a U.S. patent, copyright or trade secret.', at: 'Section 6.1. We have not seen its privacy agreement.' },
    checks: { say: 'The customer, who is responsible for accuracy and verification.', at: 'Sections 2.6(c) and 5.4' },
    consent: { say: 'The customer and its users.', at: 'Section 2.6(d)' },
    facts: ['S2', 'S4', 'S6', 'S7', 'S8', 'S9', 'S10'],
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
  /** Left out when only the docket has been read: a docket does not say what a complaint alleges. */
  alleged?: string;
  stands: string;
  facts: readonly FactId[];
}
export const SUITS: readonly Suit[] = [
  {
    id: 'sutter', name: 'Washington v. Sutter Health', court: 'Federal court, Northern California, 4:26-cv-03012', href: SOURCES['sutter-docket'].href,
    sued: 'Sutter Health', also: 'The first complaint also named Memorial Health Services and MemorialCare Medical Foundation. In August 2026 the judge had those claims split off into a case of their own. We have not found it.',
    alleged: 'Patient visits were recorded with an AI scribe made by Abridge, without valid consent. Abridge is not a defendant.',
    stands: 'Filed April 2026. Sutter asked the judge to dismiss the case. The judge has had the request since 6 October 2026, with no ruling on the docket we read.',
    facts: ['K1', 'K2', 'K8', 'K9'],
  },
  {
    id: 'ahn', name: 'H.R. v. Allegheny Health Network', court: 'State court, Allegheny County, Pennsylvania', href: SOURCES.ahn.href,
    sued: 'Allegheny Health Network and Highmark Health',
    alleged: 'Visits were recorded with Abridge’s tool without consent, and the recordings were used to train the maker’s models. Abridge is not a defendant.',
    stands: 'The complaint is dated 3 November 2026. We found no later filing.',
    facts: ['K3'],
  },
  {
    id: 'sharp', name: 'Saucedo v. Sharp HealthCare', court: 'San Diego Superior Court, 25CU063632C', href: SOURCES.sharp.href,
    sued: 'Sharp HealthCare and three Sharp medical groups',
    stands: 'Filed 26 November 2025. Pending. An amended complaint was filed on 6 November 2026.',
    facts: ['K10'],
  },
  {
    id: 'dayton', name: 'Doe v. Dayton Children’s Hospital', court: 'Federal court, Southern Ohio, 3:26-cv-00422', href: SOURCES.dayton.href,
    sued: 'Dayton Children’s Hospital, and defendants not yet named',
    stands: 'Filed 20 November 2026. On 14 December the hospital’s time to respond was extended.',
    facts: ['K11'],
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
    sued: 'UnitedHealth companies and naviHealth',
    alleged: 'The insurer used an AI program in place of physicians when it decided on coverage. This is not a note-taker.',
    stands: 'On 13 February 2025 the judge let the contract claims go ahead and dismissed others.',
    facts: ['K6', 'K7'],
  },
];
/**
 * Suits not shown, because neither the docket nor a court paper has been read. To show one: read its docket,
 * add its facts to FACTS, and move it to SUITS. Nothing here is drawn on a page.
 */
export const HELD_SUITS: readonly { id: string; defendant: string; needs: string }[] = [
  { id: 'geisinger', defendant: 'Geisinger', needs: 'The docket, for its court, number, filing date and parties.' },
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
      { mark: 'open', say: 'Open', more: 'We found no ruling. See both sides below.' },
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
      { say: `In September 2026 a judge in Alaska applied the cover to claims over hacked records, as claims ${said('C10')}. ANHC is the health center.`, facts: ['C10'] },
      { say: `The Alaska judge relied on an appeals court that had read the cover broadly, as ${said('C3')}. That earlier case was not about data.`, facts: ['C3'] },
      { say: `A clinician starts the recording, during care. The appeals court in Ford set its hacking case apart from one where a patient’s information was disclosed ${said('C2')}.`, facts: ['C2'] },
      { say: `A judge in Hawaii, who refused the cover for a hack, told ${said('C4')} apart from the work of data security staff. A recording made in the visit looks closer to the first. That last step is our reading.`, facts: ['C4'] },
    ],
  },
  {
    title: 'Why it may not',
    reasons: [
      { say: 'Two appeals courts read “related functions” narrowly, and refused the cover for claims over hacked patient data. Ford was the first.', facts: ['C6', 'C7'] },
      { say: 'Judges in Hawaii and San Diego followed Ford and refused it too.', facts: ['C4', 'C12'] },
      { say: `The law covers “personal injury”. The appeals court in Hale tied those words to ${said('C5')}. A privacy claim may not fit. The Alaska judge counted emotional distress as personal injury.`, facts: ['C5', 'C11'] },
      { say: `The United States has argued against the cover. In Hale it ${said('C8')}, which would have put it in the health center’s place. It argued the same in Alaska and lost.`, facts: ['C8', 'C11'] },
    ],
  },
];

/** What would prove the finding wrong, and what turned up. */
export const TESTS: readonly { looked: string; found: string; say: string }[] = [
  { looked: 'Published terms that take on the cost of a wrong note', found: 'None found', say: 'Not in the five we read. Other makers may differ.' },
  { looked: 'A note-taker’s maker sued directly', found: 'Found', say: 'Otter.ai, over online meetings. We found no such suit over exam-room notes.' },
  { looked: 'A maker paying or defending a clinic in one of these suits', found: 'None found', say: 'It could happen in private, where we would not see it.' },
  { looked: 'A decided U.S. malpractice case in which AI caused the harm', found: 'None found', say: 'So who pays for a wrong note has yet to be tested in the rulings we could find.' },
  { looked: 'A ruling on the federal cover and an AI recording', found: 'None found', say: 'The rulings on hacked records point both ways.' },
];
export const UNSEEN: readonly string[] = [
  'Contracts that clinics and health systems negotiated. Most are private, and some may put more on the maker.',
  'Any clinic’s own insurance policy, or what it says about AI.',
  'The privacy agreements of Abridge and Suki.',
  'The Sharp and Dayton complaints, and other court files. We left out suits we know only from news reports.',
];
