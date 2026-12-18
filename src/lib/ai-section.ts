/** The pieces of "AI in Healthcare" by name, so that a link to one reads the same on every page. */
export const FRONT = '/ai/';

export interface SectionPiece {
  title: string;
  say: string;
  href: string;
}
/** The day the first makers were told of the pages about them. One line to change if the day moves. A maker told on another day carries its own. */
export const NOTIFIED = '2026-12-18';

/** How the makers were chosen. */
export const CHOSEN =
  'Our rule is to cover every note-taker with at least 4% of U.S. ambient-scribe revenue in Menlo Ventures’ latest per-company estimate (2025, published October 2025), and the note-taker built into each records system used by at least 2% of the 1,356 federally funded health centers that reported to HRSA for 2025. We have labeled seven so far, and list the other five beside the labels. Menlo Ventures is an investor in Heidi, which this rule does not select. We kept Heidi’s label.';

/** A page a sentence names, with its address. */
export type Named = string | { t: string; href: string };
export interface OtherMaker {
  id: string;
  name: string;
  /** The figure that puts it on the list. */
  why: string;
  status: 'Being read' | 'Partly posted' | 'Not on the pages we saved' | 'Behind a sign-in';
  /** What the named pages showed on the day they were saved. Never that a document does not exist. Left out while the maker's pages are being read. */
  say?: readonly Named[];
  /** The day the maker was told. Nothing is shown until it is set. */
  notified?: string;
  /** A concrete claim on the maker's own page (about patient data, for example) that we found in no contract on the pages we saved. Not for slogans. */
  claim?: { where: string; href: string; words: string };
}
/** The five note-takers the rule adds that have no label yet. They are not labels: what their makers post, and no more. */
export const OTHERS: readonly OtherMaker[] = [
  { id: 'dragon-copilot', name: 'Microsoft Dragon Copilot', why: '33% of 2025 U.S. ambient-scribe revenue in Menlo Ventures’ estimate', status: 'Partly posted', say: ['On 17 December 2026, Microsoft’s ', { t: 'Product Terms entry for Dragon Copilot', href: 'https://www.microsoft.com/licensing/terms/en-US/productoffering/DragonCopilot/MCA' }, ' (Microsoft Customer Agreement, present-day terms) required the clinic to have the provider of record, or another licensed professional authorized to file to the patient’s record, review all output for accuracy and completeness before use, and to give notices and obtain consents before submitting data, keeping evidence such as signed authorization-to-record forms; its service-specific terms set no liability limit of their own and say nothing on Microsoft’s use of the clinic’s data, but bar the clinic from using the services or their data to create, train or improve a competing product; they refer to Microsoft’s universal license terms for online services, which we did not save. Nuance’s sub-processor list (last modified 10 March 2025, saved 17 December 2026) names, for Dragon Ambient eXperience Copilot, two outside firms doing “Document summarization of conversations and annotation services for DAX Research”, with processing in the United States and India among other places; it does not use the name Dragon Copilot. Microsoft’s ', { t: 'Products and Services Data Protection Addendum', href: 'https://www.microsoft.com/licensing/docs/documents/download/MicrosoftProductandServicesDPA(WW)(English)(November_2026)(CR).docx' }, ' (1 November 2026) does not name Dragon Copilot, and Microsoft’s HIPAA business associate agreement opened only behind a Microsoft sign-in or free-trial prompt.'] },
  { id: 'ambience', notified: NOTIFIED, name: 'Ambience', why: '13% of 2025 U.S. ambient-scribe revenue in Menlo Ventures’ estimate', status: 'Partly posted', say: ['On 17 December 2026, the “Terms of Service” link on Ambience’s ', { t: 'home page', href: 'https://www.ambiencehealthcare.com/' }, ' and ', { t: 'privacy page', href: 'https://www.ambiencehealthcare.com/privacy' }, ' led to ', { t: 'end-user terms dated 26 February 2023', href: 'https://cdn.prod.website-files.com/65be6ed75db0972f744bb6b1/65c1a3f7d8cbb7b2397bd541_63fd4608cf1aa8041a98d378_terms.pdf' }, ', which give way to the user’s employer’s own agreement with Ambience; one of the two addresses those terms name for their current version, ', { t: 'ambiencehealthcare.com/terms-of-use', href: 'https://www.ambiencehealthcare.com/terms-of-use' }, ', showed a “Page not found” page, and the other was not saved.'] },
  { id: 'epic', notified: NOTIFIED, name: 'Epic AI Charting', why: 'Epic is the records system of 321 of 1,356 health centers', status: 'Not on the pages we saved', say: ['On 17 December 2026, Epic’s ', { t: 'home page', href: 'https://www.epic.com/' }, ', its Legal Resources page (', { t: 'epic.com/legal-disclosures', href: 'https://www.epic.com/legal-disclosures/' }, ') and three of the five ', { t: 'privacy policies', href: 'https://www.epic.com/privacypolicies/' }, ' it links to did not include terms that a clinic signs for Epic’s AI charting tools.'] },
  { id: 'nextgen', notified: NOTIFIED, name: 'NextGen Ambient Assist', why: 'NextGen is the records system of 209 of 1,356 health centers', status: 'Not on the pages we saved', say: ['On 17 December 2026, NextGen’s ', { t: 'Ambient Assist product page', href: 'https://www.nextgen.com/solutions/provider-experience/ambient-assist-clinical-ai' }, ', ', { t: 'home page', href: 'https://www.nextgen.com/' }, ', ', { t: 'Legal Notices', href: 'https://www.nextgen.com/legal-notice' }, ' and ', { t: 'privacy policy', href: 'https://www.nextgen.com/privacy-policy' }, ' did not include the license agreement a practice signs for Ambient Assist; the Legal Notices say that agreement prevails over the website terms. A reseller, DAS Health, posts a ', { t: 'NextGen end user license agreement', href: 'https://dashealth.com/wp-content/uploads/2023/06/NextGen-EULA.pdf' }, ' (no date printed, saved 17 December 2026) that limits the liability of NextGen and the reseller to the software license fees paid in the prior twelve calendar months (section 20). It is a reseller’s license that does not name Ambient Assist.'], claim: { where: 'product page', href: 'https://www.nextgen.com/solutions/provider-experience/ambient-assist-clinical-ai', words: 'temporary transcripts used only to generate the structured note' } },
  { id: 'greenway', name: 'Greenway Clinical Assist', why: 'Greenway is the records system of 40 of 1,356 health centers', status: 'Partly posted', say: ['On 17 December 2026, Greenway’s ', { t: 'legal documentation page', href: 'https://legalcontracts.greenwayhealth.com/' }, ' listed a “Greenway Clinical Assist Attachment” and an “Artificial Intelligence Attachment”; we saved neither. Its posted Master Agreement (footer “2026v1”) says it “establishes the general terms and conditions applicable to all software, services and products that Client orders from Greenway”, and limits Greenway’s liability to the lesser of the fees paid in the 12 months before a claim for the software or service that gave rise to it, or $100,000 (section 5.2); the words “Clinical Assist” are not in it. The same day, the address of its business associate agreement, legalcontracts.greenwayhealth.com/BAA.pdf, returned a page reading “404 - File or directory not found.”'] },
];

export const PIECES = {
  front: { title: 'AI in Healthcare', say: 'What we know today, the rules by state and what comes next.', href: FRONT },
  pays: { title: 'Who pays when AI goes wrong?', say: 'What contracts, court papers and insurance rules say.', href: `${FRONT}who-pays/` },
  policy: { title: 'Your first AI policy', say: 'Ten decisions for a clinic, with sample wording for staff.', href: `${FRONT}policy/` },
  labels: { title: 'Tool labels', say: 'Seven AI note-takers’ public terms and trials, each in the same form.', href: `${FRONT}#labels` },
  texas: { title: 'Note-taking in Texas', say: 'Whether the law says to tell the patient.', href: `${FRONT}note-taking/texas/` },
} as const satisfies Record<string, SectionPiece>;
export type PieceKey = keyof typeof PIECES;
