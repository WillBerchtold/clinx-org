/** Freed's label. The quotations are Freed's words. Section 14 and parts of Schedule B are in capital letters in the original. */
import type { Label } from './types';

const TERMS = 'https://help.getfreed.ai/en/articles/9879697-platform-terms-of-use';

export const FREED: Label = {
  slug: 'freed',
  name: 'Freed',
  kind: 'AI note-taker',
  maker: 'Freed Inc.',
  terms: 'Terms of 12 November 2026',
  read: '17 December 2026',
  description: 'A sample page for review: what Freed’s public terms ask of a clinic, what they promise back, and what we have not yet checked.',
  href: TERMS,
  source: 'Freed Platform Terms of Use',
  head: {
    lead: { figure: '$100', href: '#s14-limit', say: 'Its terms limit direct damages to $100 or the fees you paid in the three months before a claim, whichever is more.' },
    beside: { title: 'No liability', href: '#s14-none', say: 'The same section also says Freed “will have no liability for any harm or damage” from use of the service. How the two fit is a legal question.' },
    found: [
      { figure: 'Trials not yet checked', say: 'We have not looked for one yet. Two trials we read did not name their products in their summaries.', href: '#trials' },
    ],
  },
  party: 'Your clinic',
  user: [
    { say: 'Hold the consents the law requires, and show Freed copies on request', at: 'Section 16', href: '#s16' },
    { say: 'Cover Freed for claims, including over your own negligence', at: 'Section 17', href: '#s17' },
    { say: 'Answer alone for medical decisions based on its output', at: 'Section 14', href: '#s14-decide' },
  ],
  makes: [
    { say: 'Report a breach of patient data within 10 days', at: 'Schedule A, 2(k)', href: '#a2k' },
    { say: 'Leave you the owner of your data and its notes', at: 'Section 7', href: '#s7' },
    { say: 'Delete recordings once processed, if you choose', at: 'Section 8', href: '#s8' },
  ],
  contract: {
    groups: [
      {
        title: 'Your clinic',
        rows: [
          {
            id: 's16', title: 'Promises it holds the consents needed', at: 'Section 16',
            words: [{ cut: 'You represent and warrant that: (i) you have all rights and permissions necessary to provide us with or grant us access to and use of Your Data, (ii) ', gap: '… ' }, { mark: 'obtained all necessary and appropriate consents' }, ', permissions, and authorizations ', { mark: 'in accordance with all applicable laws and regulations' }, ' with respect to Your Data provided hereunder, including but not limited to, consents from patients, their parents and/or legal guardians, including ', { mark: 'written consents to record patient visit sessions' }, { cut: ' and authorization for the use, exchange and disclosure of any applicable PHI (collectively, “Consents”); (iii) you will maintain records of such Consents for the time period required by applicable laws and regulations; and (iv) you and your Authorized Users shall not provide, submit or otherwise process any Part 2 Data through the Platform. ' }, 'Upon our request, you shall ', { mark: 'provide copies of such Consents' }, ' to us.'],
            note: 'Whether written consent to record is needed for every visit, or only where a law requires it, is a legal question. The sentence can be read both ways.',
          },
          {
            id: 's17', title: 'Covers Freed for claims, including over the clinic’s own negligence', at: 'Section 17',
            words: ['You will ', { mark: 'indemnify, defend, and hold Freed' }, { cut: ', its affiliates, and our and their respective shareholders, members, officers, directors, employees, agents, and representatives (collectively, “Freed Indemnitees”)', gap: ' …' }, ' harmless from and against any and all damages, liabilities, losses, costs, and expenses', { cut: ', including reasonable attorney’s fees (collectively, “Losses”) incurred by any Freed Indemnitee in connection with a third-party claim, action, or proceeding (each, a “Claim”)', gap: ' …' }, ' arising from your or your Authorized User’s (i) breach of this Agreement', { cut: ', including but not limited to, any breach of your representations and warranties', gap: ' …' }, '; (ii) misuse of the Platform, the Output, and/or the Content; (iii) ', { mark: 'negligence' }, ', gross negligence, willful misconduct, fraud, misrepresentation or violation of law; or (iv) violation of any third-party right', { cut: ', including without limitation any copyright, trademark, property, or privacy right', gap: ' …' }, '; provided, however, that the foregoing obligations shall be subject to our: (i) ', { mark: 'promptly notifying you' }, ' of the Claim; (ii) providing you, at your expense, with reasonable cooperation in the defense of the Claim; and (iii) providing you with ', { mark: 'sole control over the defense' }, ' and negotiations for a settlement or compromise.'],
            note: 'The terms set no limit on this duty.',
          },
          {
            id: 's14-decide', title: 'Answers alone for decisions based on the output', at: 'Section 14', caps: true,
            words: ['You and your Authorized Users are ', { mark: 'solely responsible and liable for any medical conclusions or treatment decisions' }, ' you make based upon any Output provided and/or made available through the Platform.'],
            note: 'Section 14 also says the output “does not replace the need to review” it. That sentence does not say who must review.',
          },
        ],
      },
      {
        title: 'Freed',
        rows: [
          {
            id: 's14-limit', title: 'Limits the direct damages you can recover', at: 'Section 14', caps: true,
            words: ['In connection with any ', { mark: 'warranty, contract, or common law tort claims' }, ':', { cut: ' (I) we shall not be liable for any incidental or consequential damages, lost profits, or damages resulting from lost data or business interruption resulting from the use or inability to access and use the Platform, the Content, the Output, or any related services, even if we have been advised of the possibility of such damages; and (II)', gap: ' …' }, ' any direct damages that you and your Authorized Users may suffer as a result of your use of the Platform, the Content, the Output, or any related services shall be limited to the greater of ', { mark: 'one hundred dollars ($100)' }, ' or the total fees paid by you to us ', { mark: 'in the three (3) months' }, ' immediately preceding the date on which the claim arises.'],
            note: 'This limits what you can recover from Freed. We found nothing that limits the clinic’s liability. The limit is stated for warranty, contract and common-law tort claims; claims under a statute are not mentioned.',
          },
          {
            id: 's14-none', title: 'Says it has no liability for harm from use', at: 'Section 14', caps: true,
            words: ['Freed will have ', { mark: 'no liability for any harm or damage' }, ' arising out of or in connection with ', { mark: 'any use of the Platform' }, ', and/or the Output.'],
            note: 'This sentence and the limit above sit in the same section. How they fit is a legal question. The terms do not answer it.',
          },
          {
            id: 's3', title: 'Owes nothing during a trial', at: 'Section 3',
            words: ['Notwithstanding anything to the contrary set forth in this Agreement, during any trial period, we will have ', { mark: 'no warranty, indemnity, support or other obligations' }, '; we will have ', { mark: 'no liability for any harm or damage' }, ' arising out of or in connection with the Platform', { cut: '; and your and your Authorized Users’ use of the Platform is at your own risk.', gap: ' …' }],
          },
          {
            title: 'Has no liability for its browser extension', at: 'Schedule B', caps: true,
            words: ['Notwithstanding anything to the contrary set forth in the Agreement, Freed will ', { mark: 'not have any liability arising out of or related to use of the Browser Extension' }, { cut: ', whether an action is in contract or tort, regardless of the theory of liability, and even if Freed has been advised of the possibility of such damages or if a remedy otherwise fails of its essential purpose.', gap: ' …' }],
            note: 'The schedule adds that this does not apply “to the extent prohibited by law”.',
          },
          {
            id: 'a2k', title: 'Reports a breach of patient data', at: 'Schedule A, 2(k)',
            words: ['During the Term of this BAA, Business Associate shall ', { mark: 'notify Covered Entity within ten (10) days' }, ' of Discovery of any Breach of Unsecured PHI.'],
            note: 'Freed is the business associate. The clinic is the covered entity. The terms do not say whether these are calendar or business days.',
          },
          {
            id: 's7', title: 'Leaves the clinic the owner of its data and notes', at: 'Section 7',
            words: [{ mark: 'You own all right, title, and interest in and to Your Data and Output' }, { cut: ', including all modifications, improvements, adaptations, enhancements, or translations made thereto, and all intellectual property rights therein', gap: ' …' }, '.'],
            note: 'The same section gives Freed a license to use your data, and says de-identified and aggregate data are Freed’s property.',
          },
          {
            id: 's8', title: 'Lets the clinic choose how long data is kept', at: 'Section 8',
            words: ['With respect to your Patient Recordings, you have the option in the Platform settings to choose to (i) ', { mark: 'delete the Patient Recordings immediately' }, ' once they are processed by the Platform', { cut: '; or (ii) store the Patient Recordings in the Platform in accordance with the same retention setting you select for the rest of Your Data', gap: ' …' }, '.'],
            note: 'For the rest of your data, the clinic chooses 30 days or the length of the contract. With 30 days, backups are kept seven days more.',
          },
          {
            title: 'Helps export your data when you leave', at: 'Section 19',
            words: ['Within thirty (30) days of the termination of this Agreement, ', { mark: 'upon your written request' }, ', we will ', { mark: 'reasonably assist you with an export' }, ' of Your Data that is in our possession or control in a format mutually agreeable to the parties.'],
          },
        ],
      },
    ],
    note: ['Source: ', { a: 'Freed Platform Terms of Use', href: TERMS }, ' (Scribe and AI Chat), 12 November 2026, with Freed Inc., under California law, with Schedule A (the HIPAA addendum) and Schedule B (the browser extension). Section 14 and parts of Schedule B are in capital letters in the original. Section 10 ranks a signed agreement with Freed, then an order form, ahead of these terms where they conflict.'],
  },
  trials: {
    studies: [
      {
        id: 'freed-trials', name: 'Not yet checked', about: 'No trial of Freed read so far',
        says: [{ text: 'We have not yet looked for a trial of Freed. Two trials we read did not name their products in their summaries, so we cannot say whether either one tested it.' }],
      },
    ],
  },
  data: {
    point: 'The terms treat data in two ways. The line between them is whether it still identifies a patient.',
    sides: [
      {
        id: 'data-a', title: 'While it identifies a patient',
        rows: [
          { dt: 'What Freed may do with it', dd: 'Provide the service, use it for its internal business purposes, and train its models “with your consent provided via Platform settings”.', at: 'Section 7' },
          { dt: 'What protects it', dd: 'The HIPAA addendum, which the terms say controls on patient data.', at: 'Section 7; Schedule A' },
          { dt: 'When the contract ends', dd: 'Export help on written request within 30 days, then deletion. Backups follow data retention policies we have not checked.', at: 'Section 19' },
        ],
      },
      {
        id: 'data-b', title: 'Once the identity is removed',
        rows: [
          { dt: 'What Freed may do with it', dd: 'Disclose it “to third parties at its discretion”, and link it with your customer ID to “customize and train” the service.', at: 'Section 7; Schedule A, 2(a)' },
          { dt: 'What protects it', dd: 'It “is not subject to the terms of this BAA”, the HIPAA addendum.', at: 'Schedule A, 2(a)' },
          { dt: 'When the contract ends', dd: 'The terms say it is and will remain Freed’s property.', at: 'Section 7' },
        ],
      },
    ],
    note: ['The terms also let Freed “sell” aggregate data, which they say “does not identify you or any individual”. A voice ID is made only with opt-in consent. Source: ', { a: 'Freed Platform Terms of Use', href: TERMS }, ', sections 7, 8 and 19, and Schedule A.'],
  },
  missing: {
    looked: ['In these terms, any promise by Freed to defend you against outside claims', 'Whether the 10 days for a breach notice are calendar or business days', 'What large health systems negotiate in private'],
    notYet: ['Freed’s privacy policy, which defines words the terms use', 'Its data retention policies', 'Any trial of Freed', 'FDA status', 'What Freed claims in its advertising', 'Whether Freed disputes anything here'],
  },
};
