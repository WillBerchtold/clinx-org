/** Abridge's label. The quotations are Abridge's words. Section 13 is in capital letters in the original. */
import type { Label } from './types';

const TERMS = 'https://www.abridge.com/terms/clinician';

export const ABRIDGE: Label = {
  slug: 'abridge',
  name: 'Abridge',
  kind: 'AI note-taker',
  maker: 'Abridge AI Inc.',
  terms: 'Clinician terms of 25 November 2025',
  read: '17 December 2026',
  description: 'A sample page for review: what Abridge’s public terms ask of the clinicians who use it, what they promise back, and what a trial found.',
  href: TERMS,
  source: 'Abridge Clinician Terms of Use',
  head: {
    lead: { figure: '$1,000', href: '#s13', say: 'Its terms limit its liability to $1,000 or the amount paid or payable to Abridge in the past 12 months, whichever is more.' },
    beside: { title: 'Binds the clinician', href: '#s2c', say: 'These terms bind each clinician who uses Abridge, and stay in force “notwithstanding any master agreement” a hospital signs with it.' },
    found: [
      { figure: 'Preferred 3 to 1', say: 'by providers over Nabla, in an OHSU trial that gave clinicians both tools.', href: '#ohsu' },
    ],
  },
  party: 'The clinician',
  user: [
    { say: 'Get your patients’ consent for Abridge to process their data', at: 'Section 2(a)', href: '#s2a' },
    { say: 'Defend Abridge against claims over your breach of these terms', at: 'Section 12', href: '#s12' },
    { say: 'Take disputes to arbitration, unless you opt out within 30 days', at: 'Section 15', href: '#s15' },
  ],
  makes: [
    { say: 'Work in a professional manner, as its documents describe', at: 'Section 11(b)', href: '#s11b' },
    { say: 'Tell you of a claim and let you run the defense', at: 'Section 12', href: '#s12-notice' },
    { say: 'Pay at least $1,000 if you win in arbitration', at: 'Section 15(e)', href: '#s15e' },
  ],
  contract: {
    groups: [
      {
        title: 'The clinician',
        rows: [
          {
            id: 's2c', title: 'Stays bound under a hospital’s agreement', at: 'Section 2(c)',
            words: [{ cut: 'If You already have an account with Us which was created independently (including by way of our “self-serve” onboarding) and then are invited to join by a third party such as a hospital with which you are affiliated and who has a written agreement with Us, You will have access to the information stored independently previously by way of one Platform account, but ', gap: '… ' }, 'the third party, once there is a master agreement in place, ', { mark: 'will control Your account' }, ' with respect to activity under that master agreement', { cut: ' and on behalf of that entity including that such third party will have the ability to suspend and/or terminate Your account connected to such third party’s master agreement', gap: ' …' }, ', provided however, ', { mark: 'notwithstanding any master agreement' }, ', Your account and use of the Platform ', { mark: 'will remain subject to all of these Terms' }, '.'],
            note: 'A clinician who leaves the hospital can go back to a personal account, the same section says.',
          },
          {
            id: 's2a', title: 'Gets patients’ consent', at: 'Section 2(a)',
            words: ['You and not Abridge shall be ', { mark: 'solely responsible to obtain Your patient’s consent' }, ' to allow Abridge to collect, store, and process Patient Data'],
            note: 'This sentence does not say “where required”. Section 2(c) speaks of “any necessary consent or authorization needed to record or transcribe”. Whether consent is needed for every patient is a legal question.',
          },
          {
            id: 's12', title: 'Defends Abridge against claims over a breach of the terms', at: 'Section 12',
            words: ['You will ', { mark: 'defend Us and our affiliates' }, { cut: ' and our respective employees, partners, officers, directors, agents, successors and assigns (collectively, the “Indemnified Party(ies)”)', gap: ' …' }, ' from and against any and all third party claims, actions, suits, proceedings, and demands arising from or related to ', { mark: 'Your violation of the these Terms' }, { cut: ' (including the or the AUP) (“Claim(s)”), and will indemnify the Indemnified Parties for all reasonable attorneys’ fees incurred and damages and other costs finally awarded against any Indemnified Party in connection with or as a result of, and for amounts paid by an Indemnified Party under a settlement You approve in connection with, a Claim', gap: ' …' }, '.'],
            note: 'The duty reaches a breach of the terms or their use policy, not every use. “the these” is the terms’ own wording.',
          },
          {
            id: 's15', title: 'Takes disputes to arbitration', at: 'Section 15(a)',
            words: ['You and Abridge agree that ', { mark: 'every dispute arising in connection with these Terms will be resolved by binding arbitration' }, ', unless You are located in a jurisdiction that prohibits the exclusive use of arbitration for dispute resolution.'],
            note: 'A clinician may opt out within 30 days of first accepting the terms. Section 15 also rules out class actions, and a clinician must bring any claim within one year.',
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
            note: 'Section 11(d) then says the services are provided “as is”, “without warranty or condition of any kind”. How the two fit is a legal question.',
          },
          {
            id: 's12-notice', title: 'Lets the clinician run the defense', at: 'Section 12',
            words: ['We agree to ', { mark: 'provide You with notice of any Claim' }, ' and allow You the right to ', { mark: 'assume the exclusive defense and control' }, ', and cooperate with any reasonable requests in assisting Your defense and settlement of such Claim.'],
          },
          {
            id: 's15e', title: 'Pays at least $1,000 if the clinician wins in arbitration', at: 'Section 15(e)',
            words: ['(i) the amount awarded by the arbitrator, if any; (ii) the last written settlement amount offered by Abridge in settlement of the dispute prior to the arbitrator’s award; or (iii) ', { mark: '$1,000' }, '.'],
            note: 'If an arbitration is decided in the clinician’s favor, Abridge pays whichever of these three is more. It also repays the filing fee for claims up to $10,000, in section 15(f).',
          },
        ],
      },
    ],
    note: ['Source: ', { a: 'Abridge Clinician Terms of Use', href: TERMS }, ', 25 November 2025, with Abridge AI Inc., under Pennsylvania law. Section 13 is in capital letters in the original. These are the terms for clinicians; a separate set covers Abridge’s patient app.'],
  },
  trials: {
    studies: [
      {
        id: 'ohsu', name: 'OHSU', about: '100 providers, Abridge against Nabla',
        cite: { label: 'JAMIA, November 2026', href: 'https://doi.org/10.1093/jamia/ocag192' },
        says: [
          { lead: 'For both.', text: 'In simulated visits, the summary says “both systems achieved 76% note element accuracy with minimal risk for harm”. The test used 14 or 15 made-up recordings; the supplement gives both numbers. Neither defines “note element accuracy”.' },
          { lead: 'In the clinics.', text: 'Of 100 clinicians randomized, 83 were analyzed. Across 16,479 visits, they used an AI scribe in about a third. Notes were copied and pasted into the record system, as the tools were tested “without additional integration”. Total time in the health record fell about 5 minutes a day, for the two tools together. The trial compared the tools with each other and had no group without AI, so that drop is not a randomized result.' },
          { lead: 'Between them.', text: 'Abridge had higher usability scores, 78.5 against 73, and providers preferred it 3 to 1. Nabla had higher speech-recognition error rates.' },
        ],
        quiet: 'We read the summary and the supplement, not the full paper. The summary does not say who funded the trial.',
      },
    ],
  },
  data: {
    point: 'The terms leave patient health information to a separate HIPAA addendum, which we have not checked. They give Abridge a license to what clinicians upload.',
    sides: [
      {
        id: 'data-a', title: 'Patient health information',
        rows: [
          { dt: 'What Abridge may do with it', dd: 'The terms leave this to the HIPAA addendum, which they say “shall govern”.', at: 'Section 7' },
          { dt: 'What protects it', dd: 'That addendum. It is not on the page, and we have not checked it.' },
          { dt: 'When the contract ends', dd: 'Not stated in these terms.' },
        ],
      },
      {
        id: 'data-b', title: 'What clinicians upload',
        rows: [
          { dt: 'What Abridge may do with it', dd: 'Use it “for any purpose in accordance with the Privacy Policy and any applicable laws”, under a license it may pass on.', at: 'Section 6(b)' },
          { dt: 'What protects it', dd: 'The privacy policy, which we have not checked, and the law.' },
          { dt: 'When the contract ends', dd: 'The license is “perpetual, irrevocable”. The clinician keeps the copyright.', at: 'Section 6' },
        ],
      },
    ],
    note: ['The terms do not say whether patient visits count as what clinicians upload, or whether Abridge trains models on patient data. Source: ', { a: 'Abridge Clinician Terms of Use', href: TERMS }, ', sections 6 and 7.'],
  },
  missing: {
    looked: ['In these terms, any promise by Abridge to defend clinicians against outside claims', 'Whose payments count toward the limit', 'Who funded the OHSU trial: its summary does not say'],
    notYet: ['Abridge’s HIPAA addendum, which governs patient data', 'Its privacy policy', 'FDA status', 'What Abridge claims in its advertising', 'Whether Abridge disputes anything here'],
  },
};
