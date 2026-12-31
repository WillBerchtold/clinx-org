/** Heidi's label. The quotations are Heidi's words, in its own spelling. */
import type { Label } from './types';
import { NOTIFIED } from '../ai-section';

const TERMS = 'https://www.heidihealth.com/en-us/legal/heidi-scribe-terms-of-use';
const BAA = 'https://www.heidihealth.com/en-us/legal/business-associate-agreement';
const PRIVACY = 'https://www.heidihealth.com/en-us/legal/privacy-policy';

export const HEIDI: Label = {
  slug: 'heidi',
  name: 'Heidi',
  kind: 'AI note-taker',
  maker: 'Heidi Health Corp.',
  terms: 'Terms of use of 29 September 2026',
  read: '17 December 2026',
  description: 'What Heidi’s public terms ask of a clinic, what they promise back, and what one study found.',
  href: TERMS,
  source: 'Heidi Terms of Use',
  head: {
    lead: { figure: '12 months of fees', href: '#s12-3', say: 'Its terms of use limit each side’s liability to the fees paid in the 12 months before, or $100 on a free plan or trial. Its clinic agreement of 8 July 2024 limits Heidi’s liability only.' },
    beside: { title: 'Your duty to cover Heidi is uncapped', href: '#s12-3', say: 'Also outside the limit: your payments, either side’s willful misconduct or fraud, and what the law does not let be limited.' },
    found: [
      { figure: '1.2 minutes less', say: 'time working in the note after clinicians enrolled, in a study of 902 in Boston, 297 of whom did not use it. The abstract does not say whether that is for each note. It was not a randomized trial, and one author works at Heidi.', href: '#boston' },
    ],
  },
  tie: 'Menlo Ventures, whose estimate we use to choose which note-takers to cover, is an investor in Heidi, as its portfolio page showed on 17 December 2026.',
  record: {
    read: [
      { doc: 'Terms of Use', on: '2026-12-17' },
      { doc: 'Business associate agreement', on: '2026-12-17' },
      { doc: 'Clinic agreement, standard terms', on: '2026-12-17' },
      { doc: 'Privacy policy', on: '2026-12-17' },
      { doc: 'Data processing agreement, section 14 (page dated 29 September 2026)', on: '2026-12-31' },
    ],
    notified: NOTIFIED,
    rechecked: '2026-12-17',
    log: [{ on: '2026-12-31', say: 'Added: how long a clinic has to ask for its data, and when Heidi deletes it, from the data processing agreement. Added: the tool is not on FDA’s list of medical devices that use AI, dated 9 December 2026.' }, { on: '2026-12-22', say: 'Read again. The study’s abstract does not say that the 1.2 minutes are for each note, and it does state the main funding source: “None”. The clinic agreement does speak of reporting a security breach, “promptly”, with no number of days. Added: 297 of the 902 clinicians did not use Heidi, Heidi goes on protecting data that cannot feasibly be returned, and other studies exist.' }],
  },
  party: 'Your clinic',
  user: [
    { say: 'Hold the consents your jurisdiction requires, including to record where required', at: 'Section 5.2', href: '#s5-2' },
    { say: 'On a free plan, let Heidi train its models on de-identified content', at: 'Section 4.3', href: '#s4-3' },
    { say: 'Cover Heidi for patient claims and your breaches, except to the extent Heidi’s negligence or misconduct caused them', at: 'Section 13', href: '#s13' },
  ],
  makes: [
    { say: 'Report a breach of patient data within 72 hours', at: 'Privacy agreement (BAA) 4.1', href: '#baa-4-1' },
    { say: 'Not sell patient information or use it to train AI, under its BAA', at: 'BAA 2.6', href: '#baa-2-6' },
    { say: 'Return and destroy patient data when the agreement ends', at: 'BAA 9.3', href: '#baa-9-3' },
  ],
  ask: { say: 'Which of these documents governs us: the terms of use, or the clinic agreement?', at: 'Opening; Clinic agreement 3.1', href: '#ca-14-2' },
  contract: {
    groups: [
      {
        title: 'Your clinic',
        rows: [
          {
            id: 's7-1', title: 'Checks what the AI writes', at: 'Section 7.1',
            words: ['The Platform uses artificial intelligence, and outputs are probabilistic: they ', { mark: 'may at times be inaccurate, incomplete or contextually inappropriate' }, '. ', { mark: 'You must review and verify every output' }, ' before relying on it or using it in patient care.'],
          },
          {
            id: 's5-2', title: 'Gets any consent required', at: 'Section 5.2',
            words: ['holding all authorisations and ', { mark: 'consents required in your jurisdiction' }, ' to disclose patient information', { cut: ' (including Health Information) to Heidi so that we can provide the Platform', gap: ' …' }, ', and for complying with your professional and legal obligations, including ', { mark: 'obtaining patient consent to recording where required' }, '.'],
          },
          {
            id: 's13', title: 'Covers Heidi for patient claims and the clinic’s own breaches, except to the extent Heidi’s negligence or misconduct caused them', at: 'Section 13',
            words: ['You will ', { mark: 'indemnify and hold harmless Heidi' }, ' and its related bodies corporate from and against third-party claims, liabilities and expenses (including reasonable legal fees) arising from: (a) ', { mark: 'any claim by a patient relating to your acts or omissions' }, '; (b) your breach of law or professional obligations in connection with the Platform; or (c) your use of the Platform in violation of these Terms, ', { mark: 'except' }, ', in each case, to the extent caused by ', { mark: 'Heidi’s negligence, unlawful conduct or wilful misconduct' }, '.'],
            note: 'The limit in section 12.3 does not apply to this duty. The duty runs one way: Heidi’s terms, product terms and BAA hold no promise to defend a clinic against a claim that the product infringes someone’s patent or copyright.',
          },
          {
            id: 's16-3', title: 'Takes disputes to arbitration', at: 'Section 16.3',
            words: ['If we cannot resolve the Dispute informally, it will be resolved by ', { mark: 'final and binding arbitration on an individual basis' }, { cut: ', administered by National Arbitration and Mediation (NAM) under its Comprehensive Dispute Resolution Rules and Procedures and, where applicable, its Supplemental Rules for Mass Arbitration Filings; if NAM is unavailable, the parties will select the American Arbitration Association under its Consumer Arbitration Rules', gap: ' …' }, '.'],
            note: 'A user may opt out within 30 days. The arbitration section does not apply to an organization with its own negotiated agreement. Time limits for claims pause during the 60 days of informal resolution that come first, in section 16.2. Either side may use small claims court instead (16.5(a)).',
          },
        ],
      },
      {
        title: 'Heidi',
        rows: [
          {
            id: 's12-3', title: 'Limits each side’s liability', at: 'Section 12.3',
            words: ['To the maximum extent permitted by law, ', { mark: 'each party’s' }, ' total aggregate liability arising out of or in connection with these Terms is limited to: (a) ', { mark: 'if you are on a paid plan, the fees you paid' }, ' for the Platform in the 12 months before the first event giving rise to liability; or (b) ', { mark: 'if you are on a free plan or trial, US$100' }, '. These limits do not apply to ', { mark: 'your payment obligations, either party’s wilful misconduct or fraud, your indemnity obligations' }, ', or liability that cannot lawfully be limited.'],
            note: 'The limit binds both sides. Its exceptions are not even: your duty to cover Heidi sits outside it, and Heidi makes no such promise to you in these terms. Liability under the BAA is subject to this same limit, in its section 10.',
          },
          {
            id: 'baa-4-1', title: 'Reports a breach of patient data', at: 'BAA 4.1',
            words: ['Business Associate will notify Covered Entity in writing without unreasonable delay, and ', { mark: 'in any event within 72 hours, after discovery' }, ' of (a) a ', { mark: 'Breach of Unsecured PHI' }, ', or (b) any ', { mark: 'successful Security Incident' }, ' affecting Covered Entity’s Electronic PHI.'],
            note: 'Heidi is the business associate and the clinic the covered entity. Other uses or disclosures the agreement does not allow are reported within 10 business days. If its own violation of the BAA causes a breach, Heidi repays the reasonable, documented cost of the required notices, within the limit in its terms (4.3).',
          },
          {
            id: 'baa-2-6', title: 'Does not sell patient information or use it to train AI', at: 'BAA 2.6',
            words: ['Business Associate ', { mark: 'will not sell PHI' }, ', will not use or disclose PHI for marketing purposes, will not use PHI to select, target or measure advertising, and ', { mark: 'will not use PHI as an input to train, fine-tune or otherwise improve any artificial intelligence model' }, { cut: ' (this restriction does not limit the use of PHI to provide, operate, secure, support, test and evaluate the Services for Covered Entity)', gap: ' …' }, '.'],
            note: 'PHI is patient information the HIPAA rules protect. Heidi may still use it to provide, secure, support, test and evaluate the service. The BAA applies where the clinic is covered by HIPAA and its data holds PHI.',
          },
          {
            id: 'baa-9-3', title: 'Returns and destroys patient data when the agreement ends', at: 'BAA 9.3',
            words: ['On expiry or termination of the Agreement, Business Associate will, in accordance with the timelines and procedures of the DPA (Section 14): ', { mark: 'return PHI to Covered Entity' }, ' (including through export functionality) and ', { mark: 'destroy PHI' }, ', including PHI held by subcontractors, retaining no copies — except that PHI in backup and archival systems will be ', { mark: 'destroyed within 90 days' }, ', and will remain isolated, protected and subject to this BAA in the interim.'],
            note: 'On written request, Heidi certifies the destruction in writing. The DPA is Heidi’s data processing agreement. Under it, ask for a copy of your data within 30 days after the contract ends. Heidi deletes it within 30 days of a request to delete, and backups within 90 days. Where return or destruction is not feasible, Heidi tells the clinic and keeps protecting the data (9.4).',
          },
          {
            title: 'Rules out some losses, for both sides', at: 'Section 12.2',
            words: ['To the maximum extent permitted by law, ', { mark: 'neither party' }, ' is liable for ', { mark: 'indirect, incidental, special, consequential, exemplary or punitive damages' }, ', or loss of revenue, data or business opportunity, arising out of or in connection with these Terms.'],
          },
          {
            title: 'Gives no warranty beyond what the terms state', at: 'Section 12.1',
            words: ['Except as expressly stated in these Terms and to the maximum extent permitted by law, the Platform and its outputs are provided ', { mark: '“as is”' }, ', and we disclaim all implied warranties, including merchantability, fitness for a particular purpose and non-infringement.'],
          },
          {
            id: 's4-1', title: 'Does not train on paid individual plans', at: 'Section 4.1',
            words: ['Paid individual plans do not include sponsored content, and ', { mark: 'we do not use Content from paid individual plans' }, ', or De-identified Information derived from that Content, ', { mark: 'to train our models' }, '.'],
            note: 'The terms are silent on group plans. Heidi’s privacy policy adds that no data from an organization customer is used to train any AI model; it leaves de-identified data to the organization’s own agreement. It also says that content from free plans is used for training only once de-identified, as section 4.3 says.',
          },
          {
            id: 's4-3', title: 'Trains on de-identified content from free plans', at: 'Section 4.3',
            words: ['If you use the Platform on a free plan, you agree that we may ', { mark: 'create De-identified Information from your Content' }, ' — first removing information that identifies you, your organisation or any patient — and use it to ', { mark: 'develop, train, test and improve our models' }, ', products and services, including for research, quality assurance and safety testing.'],
            note: 'Heidi will not attempt to re-identify it, and requires the same of anyone it shares it with.',
          },
          {
            id: 's14-2', title: 'Refunds prepaid fees if a user leaves over a harmful change', at: 'Section 14.2',
            words: ['If a change materially and adversely affects your use of the Platform or your rights under these Terms, you may terminate these Terms and your account before the change takes effect, and if you are on a paid plan we will provide a ', { mark: 'pro-rata refund of prepaid fees' }, ' for the remainder of your subscription period.'],
            note: 'Section 14.1 promises at least 30 days’ notice of material changes, “where practicable”. If Heidi withdraws the platform or a plan from the market, it gives reasonable notice and refunds prepaid fees pro rata, in section 11.2(b).',
          },
          {
            title: 'Turns a trial into a paid plan only with your agreement', at: 'Section 3.5',
            words: ['Free trials ', { mark: 'convert to a paid subscription' }, ' at the end of the trial ', { mark: 'only if' }, ' we clearly disclosed the subscription, price and conversion date at sign-up and ', { mark: 'you expressly agreed to that conversion' }, '; otherwise the trial simply ends.'],
          },
          {
            title: 'May change credit rates during a subscription, without notice', at: 'Section 3.4',
            words: ['Those rates ', { mark: 'may be updated during a subscription period' }, ' as section 1.6 of the Product Terms permits, ', { mark: 'without a separate amendment, further acceptance or a minimum notice period' }, ', except as required by applicable law.'],
            note: 'These are the rates at which features use up credits. The subscription price itself changes only on at least 30 days’ notice, from the next renewal, and credit rates agreed as fixed hold for their period.',
          },
          {
            id: 's16-fees', title: 'Pays most arbitration fees on small claims', at: 'Section 16.3',
            words: ['If your claim is for ', { mark: 'US$10,000 or less' }, ', Heidi will ', { mark: 'pay all administration and arbitrator fees' }, ' beyond the equivalent of your local small-claims filing fee, unless the arbitrator finds the claim frivolous.'],
          },
        ],
      },
      {
        title: 'The clinic agreement of 8 July 2024',
        rows: [
          {
            id: 'ca-14-2', title: 'Limits Heidi’s liability only', at: 'Clinic agreement 14.2',
            words: ['To the extent permitted by law, the ', { mark: 'aggregate liability of the Heidi' }, ' for loss sustained by you in connection with these Terms (whether under statute, in contract or in tort, including for negligence, or otherwise) during any consecutive twelve month period from the commencement of these Terms and from any anniversary of the commencement date (as the case may be) ', { mark: 'is limited to the fees which Heidi is entitled to' }, ' in relation to your use of Heidi and the related services during that period.'],
            note: 'Under the terms of use the limit binds both sides. Here it covers Heidi only. “the Heidi” is the agreement’s own wording. Section 14.1 adds: “We will not be liable for any direct and indirect loss” that may be suffered “due to your use of Heidi”.',
          },
          {
            id: 'ca-13', title: 'Has the clinic cover and release Heidi; for patient claims, no exception for Heidi’s negligence', at: 'Clinic agreement 13',
            words: ['You must at all times ', { mark: 'indemnify and hold harmless and release Heidi' }, ' and our related bodies corporate from and against any loss, liability, demand, claim, action or expense', { cut: ' (however arising and whether present or future, fixed or unascertained, actual or contingent) incurred or suffered by any of Heidi or its related bodies corporate', gap: ' …' }, ' relating to or arising from: any claim made by a patient in relation to any act or omission of you, ', { mark: 'except to the extent the loss is attributable to the unlawful, or wilful misconduct of Heidi' }, ' or its related bodies corporate'],
            note: 'The terms of use leave out what Heidi’s negligence caused. For patient claims and the clinic’s use of Heidi, this agreement leaves out only Heidi’s unlawful or willful misconduct; for infringement claims, it leaves out what Heidi’s own acts caused. Its section 3.1 says it and the order form “shall exclusively govern” the clinic’s use of Heidi. It refers to “contract details above” that are not on the page. It sets no number of days for reporting a breach: section 8 says each side must “promptly notify” the other of a security breach of confidential information, and the BAA it refers to is not on the page. Its dispute clause, 15.2, is unfinished: it ends “by e.g., arbitration?”.',
          },
        ],
      },
      {
        title: 'Who the terms bind',
        rows: [
          {
            title: 'A clinic’s own agreement comes first', at: 'Opening',
            words: ['If you use the Platform under an agreement between Heidi and an organisation (such as a clinic, hospital or health service), ', { mark: 'that agreement governs' }, ' your organisation’s and your use of the Platform. These Terms do not supplement or replace that agreement unless expressly adopted through its required agreement mechanism.'],
          },
        ],
      },
    ],
    note: ['Sources: rows marked Section or Opening quote the ', { a: 'Heidi Terms of Use', href: TERMS }, ', U.S. page, with Heidi Health Corp. for U.S. users, under Delaware law. The date, 29 September 2026, is the page’s byline; the terms carry no date of their own. The rows marked BAA quote Heidi’s ', { a: 'business associate agreement', href: BAA }, ', with the same byline. The rows marked Clinic agreement quote Heidi’s ', { a: 'Clinic agreement, standard terms', href: 'https://www.heidihealth.com/en-us/legal/clinic-agreement-standard-t-c' }, ', with a byline of 8 July 2024. Neither document says which clinics are on which.'],
  },
  trials: {
    point: 'Our searches of PubMed, PubMed Central and ClinicalTrials.gov on 17 December 2026 returned no randomized trial that names Heidi. We also found smaller studies, most of them in simulated or scripted settings, and three preprints by Heidi’s own staff. We do not describe them here.',
    studies: [
      {
        id: 'boston', name: 'Boston', about: '902 clinicians in Boston',
        cite: { label: 'Annals of Internal Medicine, November 2026', href: 'https://doi.org/10.7326/ANNALS-25-05294' },
        says: [
          { lead: 'What it found.', text: 'Time working in the note fell by 1.2 minutes, with a likely range of 0.68 to 1.74. We cannot tell from the abstract if that is for each note. The 902 include 297 who enrolled and did not use it; the 1.2 minutes covers everyone who enrolled. Heavy users saw a drop of 2.50 minutes, 2.20 more than clinicians who enrolled and did not use it.' },
          { lead: 'Keep in mind.', text: 'Notes got longer. The study found no difference in closing notes the same day or after hours, or in billed work. It was not randomized.' },
        ],
        quiet: 'The abstract gives the main funding source as “None”. One of the 12 authors works at Heidi Health. We read the abstract only.',
      },
    ],
  },
  data: {
    point: 'The terms treat content in two ways. The line between them is whether a user is on a free plan or a paid individual plan.',
    sides: [
      {
        id: 'data-a', title: 'Paid individual plans',
        rows: [
          { dt: 'Training', dd: 'Heidi does not train its models on the content, or on de-identified information made from it.', at: 'Section 4.1' },
          { dt: 'Sponsored content', dd: 'None.', at: 'Section 4.1' },
          { dt: 'When you leave', dd: 'Delete content at any time, and ask for an export within 30 days of the end.', at: 'Sections 5.4, 11.3' },
        ],
      },
      {
        id: 'data-b', title: 'Free plans',
        rows: [
          { dt: 'Training', dd: 'Heidi may make de-identified information from the content and train its models on it.', at: 'Section 4.3' },
          { dt: 'Sponsored content', dd: 'It may appear in the United States. Sponsors get only aggregate, de-identified reporting.', at: 'Section 4.2' },
          { dt: 'When you leave', dd: 'The same choices. De-identified information already made stays in use.', at: 'Section 11.3' },
        ],
      },
    ],
    note: ['The terms also say Heidi does not use “Health Information” to train its models. That term and “De-identified Information” are defined in Heidi’s ', { a: 'privacy policy', href: PRIVACY }, ' of 10 December 2026. It says an organization’s visit records are kept as the organization sets: deleted after 1 to 90 days where auto-deletion is on, otherwise until deleted. An individual’s are kept as the user sets, or until deleted. Audio is deleted once processed, unless a feature that saves recordings is on. When the BAA ends, copies in backups are destroyed within 90 days. On any plan, content flagged by Heidi’s safety systems may be reviewed by its team, in section 4.4. The terms do not say how they treat paid plans other than individual ones. Source: ', { a: 'Heidi Terms of Use', href: TERMS }, ', sections 4, 5 and 11.'],
  },
  missing: {
    looked: ['Which clinics are on the clinic agreement of 2024, and whether it is still offered', 'In these terms, any promise by Heidi to defend you against outside claims', 'What large health systems negotiate in private'],
    ask: ['Its usage policy', 'Written certification that your data was destroyed, once the contract ends'],
  },
};
