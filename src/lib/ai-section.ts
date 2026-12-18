/** The pieces of "AI in Healthcare" by name, so that a link to one reads the same on every page. */
export const FRONT = '/ai/';

export interface SectionPiece {
  title: string;
  say: string;
  href: string;
}
/** The day each maker was told of the pages about it. One line to change if the day moves. */
export const NOTIFIED = '2026-12-18';

/** How the makers were chosen. */
export const CHOSEN =
  'Our rule is to label every note-taker with at least 4% of U.S. ambient-scribe revenue in Menlo Ventures’ latest per-company estimate (2025, published October 2025), and the note-taker built into each records system used by at least 2% of the 1,356 federally funded health centers that reported to HRSA for 2025. Menlo Ventures is an investor in Heidi, which this rule does not select. We kept Heidi’s label.';

/** A page a sentence names, with its address. */
export type Named = string | { t: string; href: string };
export interface OtherMaker {
  id: string;
  name: string;
  /** The figure that puts it on the list. */
  why: string;
  status: 'Partly posted' | 'Not on the pages we saved' | 'Behind a sign-in';
  /** What the named pages showed on the day they were saved. Never that a document does not exist. */
  say: readonly Named[];
  /** A line from the maker's own page that we found in no contract on the pages we saved. */
  claim?: { where: string; href: string; words: string };
}
/** The seven note-takers the rule adds. They are not labels: what their makers post, and no more. */
export const OTHERS: readonly OtherMaker[] = [
  { id: 'dragon-copilot', name: 'Microsoft Dragon Copilot', why: '33% of ambient-scribe revenue in the Menlo Ventures estimate', status: 'Behind a sign-in', say: ['On 17 December 2026, Microsoft’s ', { t: 'Dragon Copilot product page', href: 'https://www.microsoft.com/en-us/health-solutions/clinical-workflow/dragon-copilot' }, ' did not set out contract terms; Microsoft’s ', { t: 'Products and Services Data Protection Addendum', href: 'https://www.microsoft.com/licensing/docs/documents/download/MicrosoftProductandServicesDPA(WW)(English)(November_2026)(CR).docx' }, ' (1 November 2026) does not name Dragon Copilot; and Microsoft’s HIPAA business associate agreement, which the addendum says lists the services it covers, opened only behind a Microsoft sign-in or free-trial prompt.'], claim: { where: 'product page', href: 'https://www.microsoft.com/en-us/health-solutions/clinical-workflow/dragon-copilot', words: 'Go beyond note-taking with accurate coding suggestions' } },
  { id: 'ambience', name: 'Ambience', why: '13% of ambient-scribe revenue in the Menlo Ventures estimate', status: 'Partly posted', say: ['On 17 December 2026, the “Terms of Service” link on Ambience’s ', { t: 'home page', href: 'https://www.ambiencehealthcare.com/' }, ' and ', { t: 'privacy page', href: 'https://www.ambiencehealthcare.com/privacy' }, ' led to ', { t: 'end-user terms dated 26 February 2023', href: 'https://cdn.prod.website-files.com/65be6ed75db0972f744bb6b1/65c1a3f7d8cbb7b2397bd541_63fd4608cf1aa8041a98d378_terms.pdf' }, ', which give way to each health system’s own agreement with Ambience; the address those terms name for their current version, ', { t: 'ambiencehealthcare.com/terms-of-use', href: 'https://www.ambiencehealthcare.com/terms-of-use' }, ', showed a “Page not found” page.'], claim: { where: 'home page', href: 'https://www.ambiencehealthcare.com/', words: 'documents with the depth and accuracy modern medicine demands' } },
  { id: 'epic', name: 'Epic AI Charting', why: 'Epic is the records system of 321 of 1,356 health centers', status: 'Not on the pages we saved', say: ['On 17 December 2026, Epic’s ', { t: 'home page', href: 'https://www.epic.com/' }, ', its Legal Resources page (', { t: 'epic.com/legal-disclosures', href: 'https://www.epic.com/legal-disclosures/' }, ') and the ', { t: 'privacy policies', href: 'https://www.epic.com/privacypolicies/' }, ' it links to did not include terms that a clinic signs for Epic’s AI charting tools.'] },
  { id: 'sunoh', name: 'Sunoh', why: 'eClinicalWorks is the records system of 438 of 1,356 health centers', status: 'Partly posted', say: ['On 17 December 2026, the “Terms and Conditions” linked from Sunoh’s ', { t: 'home page', href: 'https://sunoh.ai/' }, ' were healow, LLC’s general ', { t: 'Terms of Use', href: 'https://request.sunoh.ai/privacy/terms' }, ' for all healow services (updated 1 June 2026), which say a provider’s own service agreement and business associate agreement control where they conflict; no such provider agreement was posted on the pages we saved.'], claim: { where: 'home page', href: 'https://sunoh.ai/', words: 'patient data is not used to train Sunoh' } },
  { id: 'athenaambient', name: 'athenaAmbient', why: 'athenahealth is the records system of 239 of 1,356 health centers', status: 'Partly posted', say: ['On 17 December 2026, athenahealth posted its ', { t: 'athenaOne service description', href: 'https://www.athenahealth.com/sites/default/files/media_docs/athenaOne-Service-Description.pdf' }, ' (published 9 December 2026), which covers athenaAmbient and says it binds clients that sign an athenahealth services agreement; that services agreement was not on the athenahealth pages we saved.'] },
  { id: 'nextgen', name: 'NextGen Ambient Assist', why: 'NextGen is the records system of 209 of 1,356 health centers', status: 'Not on the pages we saved', say: ['On 17 December 2026, NextGen’s ', { t: 'Ambient Assist product page', href: 'https://www.nextgen.com/solutions/provider-experience/ambient-assist-clinical-ai' }, ', ', { t: 'home page', href: 'https://www.nextgen.com/' }, ', ', { t: 'Legal Notices', href: 'https://www.nextgen.com/legal-notice' }, ' and ', { t: 'privacy policy', href: 'https://www.nextgen.com/privacy-policy' }, ' did not include the license agreement a practice signs for Ambient Assist; the Legal Notices say that agreement prevails over the website terms.'], claim: { where: 'product page', href: 'https://www.nextgen.com/solutions/provider-experience/ambient-assist-clinical-ai', words: 'temporary transcripts used only to generate the structured note' } },
  { id: 'greenway', name: 'Greenway Clinical Assist', why: 'Greenway is the records system of 40 of 1,356 health centers', status: 'Not on the pages we saved', say: ['On 17 December 2026, Greenway’s ', { t: 'Clinical Assist product page', href: 'https://www.greenwayhealth.com/solutions/clinical-assist' }, ', ', { t: 'home page', href: 'https://www.greenwayhealth.com/' }, ', ', { t: 'Terms of Use', href: 'https://www.greenwayhealth.com/terms' }, ' and ', { t: 'privacy notices', href: 'https://www.greenwayhealth.com/privacy' }, ' did not include the software or services agreement a practice signs for Clinical Assist; Greenway’s Terms of Use say they apply only to its websites.'], claim: { where: 'product page', href: 'https://www.greenwayhealth.com/solutions/clinical-assist', words: 'Built on HIPAA-compliant architecture with strict security protocols' } },
];

export const PIECES = {
  front: { title: 'AI in Healthcare', say: 'What we know today, the rules by state and what comes next.', href: FRONT },
  pays: { title: 'Who pays when AI goes wrong?', say: 'What contracts, court papers and insurance rules say.', href: `${FRONT}who-pays/` },
  policy: { title: 'Your first AI policy', say: 'Ten decisions for a clinic, with sample wording for staff.', href: `${FRONT}policy/` },
  labels: { title: 'Tool labels', say: 'Five AI note-takers’ public terms and trials, each in the same form.', href: `${FRONT}#labels` },
  texas: { title: 'Note-taking in Texas', say: 'Whether the law says to tell the patient.', href: `${FRONT}note-taking/texas/` },
} as const satisfies Record<string, SectionPiece>;
export type PieceKey = keyof typeof PIECES;
