/** Abridge's label. The quotations are Abridge's words. Section 13 is in capital letters in the original. */
import type { Label } from './types';
import { NOTIFIED } from '../ai-section';

const TERMS = 'https://www.abridge.com/terms/clinician';

export const ABRIDGE: Label = {
  slug: 'abridge',
  name: 'Abridge',
  kind: 'AI note-taker',
  maker: 'Abridge AI Inc.',
  terms: 'Clinician terms of 25 November 2025',
  read: '17 December 2026',
  description: 'What Abridge’s public terms ask of the clinicians who use it, what they promise back, and what a trial found.',
  href: TERMS,
  source: 'Abridge Clinician Terms of Use',
  head: {
    lead: { figure: '$1,000, or 12 months’ fees if more', href: '#s13', say: 'Its clinician terms limit its liability to $1,000 or the amount paid or payable to Abridge in the past 12 months, whichever is more.' },
    beside: { title: 'Your duty to defend Abridge is uncapped', href: '#s12', say: 'The limit protects Abridge only. No limit in the terms applies to the clinician’s duty to defend it against claims over a breach of the terms.' },
    found: [
      { figure: '22 minutes less', say: 'on notes per 8-hour day, in a randomized trial of 66 practitioners. Likely range: 10 to 33 minutes. Not one of its main outcomes. Abridge did not fund it.', href: '#wisconsin' },
    ],
  },
  record: {
    read: [
      { doc: 'Clinician Terms of Use', on: '2026-12-17' },
      { doc: 'Business associate agreement', on: '2026-12-17' },
      { doc: 'Privacy policy', on: '2026-12-17' },
    ],
    notified: NOTIFIED,
    rechecked: '2026-12-17',
    log: [{ on: '2026-12-31', say: 'Added: the tool is not on FDA’s list of medical devices that use AI, dated 9 December 2026.' }, { on: '2026-12-22', say: 'Read again. The 22 minutes on notes were not one of the trial’s main outcomes. The 38% of notes counts notes from before each practitioner had the AI; after that, it was about two in three. For the OHSU trial, the study’s PubMed record lists a National Institutes of Health grant. Added: the BAA’s protections continue for data Abridge keeps, and other studies name Abridge.' }],
  },
  party: 'The clinician',
  why: 'These are its public terms for clinicians and its public BAA. A hospital’s own contract may differ.',
  user: [
    { say: 'Get your patients’ consent for Abridge to process their data', at: 'Section 2(a)', href: '#s2a' },
    { say: 'Give Abridge a lasting license to use what you upload “for any purpose” its privacy policy and the law allow', at: 'Section 6(b)', href: '#data-b' },
    { say: 'Defend Abridge against claims over your breach of these terms', at: 'Section 12', href: '#s12' },
  ],
  makes: [
    { say: 'Report security incidents, breaches included, within 10 business days, and send a written breach report within 30 days, under its privacy agreement (BAA)', at: 'BAA 2.4', href: '#baa-2-4' },
    { say: 'Make the product work largely as its user guide describes; the same section then says “as is”', at: 'Section 11(b)', href: '#s11b' },
    { say: 'If you win in arbitration, pay the award, its last offer or $1,000, whichever is more', at: 'Section 15(e)', href: '#s15e' },
  ],
  ask: { say: 'Which of these terms does our hospital’s or clinic’s own contract change?', at: 'Section 2(c)', href: '#s2c' },
  contract: {
    groups: [
      {
        title: 'The clinician',
        rows: [
          {
            id: 's2c', title: 'Stays bound after a hospital takes over a personal account', at: 'Section 2(c)',
            words: ['If You already have an account with Us which was created independently', { cut: ' (including by way of our “self-serve” onboarding)', gap: ' …' }, ' and then are invited to join by a third party such as a hospital', { cut: ' with which you are affiliated and who has a written agreement with Us, You will have access to the information stored independently previously by way of one Platform account, but', gap: ' …' }, ' the third party, once there is a master agreement in place, ', { mark: 'will control Your account' }, ' with respect to activity under that master agreement', { cut: ' and on behalf of that entity including that such third party will have the ability to suspend and/or terminate Your account connected to such third party’s master agreement', gap: ' …' }, ', provided however, ', { mark: 'notwithstanding any master agreement' }, ', Your account and use of the Platform ', { mark: 'will remain subject to all of these Terms' }, '.'],
            note: 'This applies to a clinician whose own account came first. A clinician who leaves the hospital can go back to a personal account, the same section says.',
          },
          {
            id: 's2a', title: 'Gets patients’ consent', at: 'Section 2(a)',
            words: ['You and not Abridge shall be ', { mark: 'solely responsible to obtain Your patient’s consent' }, ' to allow Abridge to collect, store, and process Patient Data'],
            note: 'This sentence does not say “where required”. Section 2(c) speaks of “any necessary consent or authorization needed to record or transcribe”. Whether consent is needed for every patient is a legal question.',
          },
          {
            id: 's12', title: 'Defends Abridge against claims over breaking the terms', at: 'Section 12',
            words: ['You will ', { mark: 'defend Us and our affiliates' }, { cut: ' and our respective employees, partners, officers, directors, agents, successors and assigns (collectively, the “Indemnified Party(ies)”)', gap: ' …' }, ' from and against any and all third party claims, actions, suits, proceedings, and demands arising from or related to ', { mark: 'Your violation of the these Terms' }, { cut: ' (including the or the AUP) (“Claim(s)”), and will indemnify the Indemnified Parties for all reasonable attorneys’ fees incurred and damages and other costs finally awarded against any Indemnified Party in connection with or as a result of, and for amounts paid by an Indemnified Party under a settlement You approve in connection with, a Claim', gap: ' …' }, '.'],
            note: 'The duty reaches a breach of the terms or their use policy, which include getting patient consent and following all laws. No limit in the terms applies to it. Abridge gives notice of a claim and lets the clinician run the defense; it may hire its own lawyers at its own cost, and the clinician may not settle without its written consent, which Abridge may not unreasonably withhold. “the these” is the terms’ own wording.',
          },
          {
            id: 's2e', title: 'Publishes no test results or comparisons without consent', at: 'Section 2(e)(xxiv)',
            words: ['Without Abridge’s prior written consent, ', { mark: 'publish' }, ', disclose to any third party, or otherwise disseminate any ', { mark: 'benchmarking or other test results' }, { cut: ' or similar data or reports, or other information, opinions, or results generated in connection with Your use of the Platform', gap: ' …' }, ', including any ', { mark: 'comparisons of the Platform with alternative services or technology' }],
            note: 'This is on the use policy’s list of things a clinician agrees not to do. Breaking it brings the duty to defend Abridge in section 12.',
          },
          {
            id: 's15', title: 'Takes disputes to arbitration', at: 'Section 15(a)',
            words: ['You and Abridge agree that ', { mark: 'every dispute arising in connection with these Terms will be resolved by binding arbitration' }, ', unless You are located in a jurisdiction that prohibits the exclusive use of arbitration for dispute resolution.'],
            note: 'A clinician may opt out within 30 days of first accepting the terms. Section 15(c) keeps four routes open to either side: small claims court, an action through a government agency, a court order to stop something, and a court suit over intellectual property infringement. Section 15 also rules out class actions, and a clinician must bring any claim within one year.',
          },
        ],
      },
      {
        title: 'Abridge',
        rows: [
          {
            id: 's13', title: 'Limits its liability', at: 'Section 13', caps: true,
            words: ['In no event will our or our licensors or suppliers’ ', { mark: 'aggregate liability' }, ' arising out of or related to these Terms or use of the Abridge Services or Platform by you', { cut: ' (whether in contract or tort or under any other theory of liability (including negligence))', gap: ' …' }, ' exceed the greater of ', { mark: '$1,000' }, ' or the ', { mark: 'amount paid or payable to Abridge under any agreement, SOW, or order form' }, ' in the previous twelve (12) months.'],
            note: 'This limits Abridge’s liability only. The terms do not say whose payments count: the clinician’s, or a health system’s.',
          },
          {
            title: 'Rules out some losses altogether', at: 'Section 13', caps: true,
            words: ['In no event will we or our licensors or suppliers have any liability to you or any third party for any ', { mark: 'lost profits or revenues' }, ' or for any ', { mark: 'indirect, special, incidental, consequential, cover or punitive damages' }, { cut: ' however caused, whether in contract, tort or under any other theory of liability, and whether or not we have been advised of the possibility of such damages.', gap: ' …' }],
            note: 'These limits do not apply “to the extent prohibited by applicable law”.',
          },
          {
            id: 's11b', title: 'Promises professional work that matches its documents', at: 'Section 11(b)',
            words: ['Abridge represents and warrants that it will provide the Platform ', { mark: 'in a professional manner consistent with applicable industry standards' }, ', and that the Platform will ', { mark: 'substantially conform in all material respects to user documentation' }],
            note: 'Section 11(d) then says the services are provided “as is”, “without warranty or condition of any kind”, and disclaims “all other warranties”, including of “accuracy”. How the two fit is a legal question.',
          },
          {
            id: 's8c', title: 'Keeps confidential information confidential, both ways', at: 'Section 8(c)',
            words: ['The Receiving Party will: (i) ', { mark: 'not use' }, ' the Disclosing Party’s Confidential Information except for the exercise of its rights or performance of its obligations hereunder; (ii) ', { mark: 'not disclose' }, ' such Confidential Information to any third party', { cut: ', other than its employees and consultants who have a “need to know” for the Receiving Party to exercise its rights or perform its obligations hereunder;', gap: ' …' }, ' and (iii) use at least ', { mark: 'reasonable measures to protect' }, ' the confidentiality of such Confidential Information.'],
            note: 'The duty binds both sides.',
          },
          {
            id: 's9', title: 'Changes the terms on publication', at: 'Section 9',
            words: ['All modifications will be ', { mark: 'effective upon publication' }, '.', { cut: ' Disputes arising under these Terms will be resolved in accordance with the version of these Terms that was in effect at the time the dispute arose.', gap: ' …' }, ' Your ', { mark: 'sole and exclusive remedy' }, ' if You do not agree with any modification to these Terms is ', { mark: 'to terminate this Agreement' }, ' in accordance with the terms herein.'],
            note: 'For a change that materially alters a clinician’s rights, Abridge will use “commercially reasonable efforts” to notify by email or text. A clinician may reject a later change to the arbitration clause within 30 days, in section 16; the account then ends and the old clause stays.',
          },
          {
            id: 's15e', title: 'Pays the award, its last offer or $1,000 to a clinician who wins in arbitration', at: 'Section 15(e)',
            words: ['If the dispute is finally resolved through arbitration in Your favor, ', { mark: 'Abridge will pay you the highest of the following:' }, ' (i) the amount awarded by the arbitrator, if any; (ii) the last written settlement amount offered by Abridge in settlement of the dispute prior to the arbitrator’s award; or (iii) ', { mark: '$1,000' }, '.'],
            note: 'Whichever of the three is more is what Abridge pays.',
          },
          {
            id: 's15f', title: 'Repays the filing fee unless the claim is over $10,000', at: 'Section 15(f)',
            words: ['If You commence arbitration in accordance with these Terms, ', { mark: 'Abridge will reimburse You for Your payment of the filing fee' }, ', unless Your claim is for more than $10,000', { cut: ', in which case the payment of any fees will be decided by the AAA Rules', gap: ' …' }, '.'],
            note: 'If the arbitrator finds a claim, or the relief it seeks, frivolous or brought for an improper purpose, the AAA’s rules decide all fees, and the clinician repays what Abridge paid that was the clinician’s to pay. For a claim of $10,000 or less, the clinician may choose a hearing by documents, by telephone, or in person in their own county.',
          },
        ],
      },
      {
        title: 'Abridge’s BAA',
        rows: [
          {
            id: 'baa-2-4', title: 'Reports incidents and breaches of patient data', at: 'BAA 2.4',
            words: ['Business Associate shall notify Covered Entity of any Use or Disclosure by Business Associate or its Subcontractors of PHI not specifically permitted by this BAA and ', { mark: 'each Security Incident, including Breaches of Unsecured PHI, within ten (10) business days of becoming aware' }, '.'],
            note: 'Abridge is the business associate. The same section sets the written report of a breach at “no later than thirty (30) calendar days after discovery of the Breach”.',
          },
          {
            id: 'baa-4-3', title: 'Returns or destroys patient data when the agreement ends', at: 'BAA 4.3',
            words: ['Upon termination of the Underlying Agreement for any reason, Business Associate shall ', { mark: 'return or destroy all Protected Health Information not necessary' }, ' for Business Associate to continue its proper management and administration or to carry out its legal responsibilities.'],
            note: 'Section 4.4 then says that, “except in certain limited circumstances”, returning or destroying the data “will not be feasible”, and Abridge “will need to retain” it under the terms and privacy policy of its app for patients. For data it keeps, section 4.3 extends the BAA’s protections and limits its use to the reasons it cannot be returned.',
          },
          {
            id: 'baa-5-9', title: 'Sends disputes under the BAA to courts in Pennsylvania', at: 'BAA 5.9',
            words: ['The parties hereby agree and consent that the ', { mark: 'exclusive venue and jurisdiction for any and all disputes arising under or related to this BAA' }, ' shall be in the ', { mark: 'federal or state courts in Allegheny, Pennsylvania' }],
            note: 'This conflicts with section 15(a) of the clinician terms, which sends every dispute in connection with those terms to binding arbitration. The BAA says in 5.4 that it prevails over its “Underlying Agreement”, which it defines as any service agreement between the parties; neither document says whether the clinician terms are one. The documents do not say which disputes go where.',
          },
        ],
      },
    ],
    note: ['Sources: rows marked Section quote the ', { a: 'Abridge Clinician Terms of Use', href: TERMS }, ', and rows marked BAA quote ', { a: 'Abridge’s business associate agreement', href: 'https://www.abridge.com/terms/business-associate-agreement' }, ', which shows no date. The clinician terms are dated 25 November 2025, with Abridge AI Inc., under Pennsylvania law. Section 13 is in capital letters in the original. These are the terms for clinicians; a separate set covers Abridge’s patient app. Abridge may list a clinician among its customers, but not so as to imply an endorsement without consent, in section 18(g).'],
  },
  trials: {
    point: 'We describe two randomized trials. Other studies name Abridge, some with its staff among the authors, and at least three registered randomized trials had no published results that we could find on 17 December 2026.',
    studies: [
      {
        id: 'wisconsin', name: 'Wisconsin and Illinois', about: '66 practitioners, randomized',
        cite: { label: 'NEJM AI, December 2025', href: 'https://doi.org/10.1056/aioa2500945' },
        says: [
          { lead: 'What it found.', text: 'It had two main outcomes. Work exhaustion fell 0.44 points on a five-point scale, with a likely range of 0.25 to 0.62. Professional fulfillment did not rise significantly. Time on notes was a secondary outcome.' },
          { lead: 'Keep in mind.', text: 'The AI was used for 38% of the trial’s 71,487 notes. That count includes notes from before each practitioner had it. After that, it was used for about two in three notes, by our arithmetic. The paper gives an average of 71% across practitioners.' },
        ],
        quiet: 'Paid for by UW Health and an NIH grant; the software company gave no funding, and the health system bought the licenses. The paper thanks “the Abridge team for their technical support and review of the manuscript”.',
      },
      {
        id: 'ohsu', name: 'OHSU', about: '100 providers, Abridge against Nabla',
        cite: { label: 'JAMIA, November 2026', href: 'https://doi.org/10.1093/jamia/ocag192' },
        says: [
          { lead: 'For both.', text: 'In simulated visits, the summary says “both systems achieved 76% note element accuracy with minimal risk for harm”. The test used 14 or 15 made-up recordings; the supplement gives both numbers. Neither defines “note element accuracy”.' },
          { lead: 'In the clinics.', text: 'Of 100 clinicians randomized, 83 were analyzed. Across 16,479 visits, they used an AI scribe in about a third. Notes were copied and pasted into the record system, as the tools were tested “without additional integration”. Total time in the health record fell about 5 minutes a day, for the two tools together. The trial compared the tools with each other and had no group without AI, so that drop is not a randomized result.' },
          { lead: 'Between them.', text: 'Abridge had higher usability scores, 78.5 against 73, and providers preferred it 3 to 1. Nabla had higher speech-recognition error rates.' },
        ],
        quiet: 'We read the summary and the supplement, not the full paper. The summary does not name a funder; the study’s PubMed record lists a National Institutes of Health grant (R01 LM014255).',
      },
    ],
  },
  data: {
    point: 'The clinician terms leave patient health information to a separate BAA, which is public. They give Abridge a license to what clinicians upload.',
    sides: [
      {
        id: 'data-a', title: 'Patient health information',
        rows: [
          { dt: 'What Abridge may do with it', dd: 'The clinician terms leave this to the BAA, which they say “shall govern”. The BAA lets Abridge de-identify patient data, and does not mention training.', at: 'Section 7; BAA 2.2.4' },
          { dt: 'What protects it', dd: 'The BAA, which shows no date.' },
          { dt: 'When the contract ends', dd: 'The BAA says Abridge returns or destroys it, except what it still needs (4.3). It then says that, “except in certain limited circumstances”, this “will not be feasible”, and Abridge will keep it under the terms of its app for patients (4.4). The BAA’s protections continue for what it keeps (4.3).', at: 'BAA 4.3, 4.4' },
        ],
      },
      {
        id: 'data-b', title: 'What clinicians upload',
        rows: [
          { dt: 'What Abridge may do with it', dd: 'Use it “for any purpose in accordance with the Privacy Policy and any applicable laws”, under a license it may pass on.', at: 'Section 6(b)' },
          { dt: 'What protects it', dd: 'The privacy policy, which says it does not cover customer data, and the law. How the two fit is not stated.' },
          { dt: 'When the contract ends', dd: 'The license is “perpetual, irrevocable”. The clinician keeps the copyright.', at: 'Section 6' },
        ],
      },
    ],
    note: ['The terms do not say whether patient visits count as what clinicians upload, or whether Abridge trains models on patient data. The BAA does not mention training. Abridge’s privacy policy of 27 August 2026 does not apply to patient data: it says customer data is governed “exclusively” by its agreements with customers, including BAAs. Source: ', { a: 'Abridge Clinician Terms of Use', href: TERMS }, ', sections 6 and 7, and the BAA.'],
  },
  missing: {
    looked: ['Which disputes go to the Pennsylvania courts the BAA names, and which to arbitration', 'In these terms, any promise by Abridge to defend clinicians against outside claims', 'Whose payments count toward the limit'],
    ask: ['The study or count behind any figure in its advertising'],
  },
};
