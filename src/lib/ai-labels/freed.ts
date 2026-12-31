/** Freed's label. The quotations are Freed's words. Section 14 and parts of Schedule B are in capital letters in the original. */
import type { Label } from './types';
import { NOTIFIED } from '../ai-section';

const TERMS = 'https://help.getfreed.ai/en/articles/9879697-platform-terms-of-use';

export const FREED: Label = {
  slug: 'freed',
  name: 'Freed',
  kind: 'AI note-taker',
  maker: 'Freed Inc.',
  terms: 'Platform terms of use of 12 November 2026',
  read: '17 December 2026',
  description: 'What Freed’s public terms ask of a clinic, what they promise back, and what we found on trials.',
  href: TERMS,
  source: 'Freed Platform Terms of Use',
  head: {
    lead: { figure: '$100, or 3 months’ fees if more', href: '#s14-limit', say: 'Its terms limit direct damages to $100 or the fees you paid in the three months before a claim, whichever is more. The limit protects Freed only.' },
    beside: { title: 'No liability', href: '#s14-none', say: 'The same section also says Freed “will have no liability for any harm or damage” from use of the service. How the two fit is a legal question.' },
    found: [
      { figure: 'No trial found', say: 'Our searches of PubMed, PubMed Central and ClinicalTrials.gov on 17 December 2026 returned no randomized trial of Freed, and no study of its note-taker with practicing clinicians.', href: '#trials' },
    ],
  },
  record: {
    read: [
      { doc: 'Platform Terms of Use, with its schedules', on: '2026-12-17' },
      { doc: 'Privacy policy', on: '2026-12-17' },
    ],
    notified: NOTIFIED,
    rechecked: '2026-12-17',
    log: [{ on: '2026-12-31', say: 'Added: the tool is not on FDA’s list of medical devices that use AI, dated 9 December 2026. Section 19 gives no number of days for deleting backups.' }, { on: '2026-12-22', say: 'Read again. No study of Freed’s note-taker with practicing clinicians was found. There is one of its phone product. “Without prior notice” is said of the terms, not of the fees. Added: what the BAA says on returning or destroying patient data.' }],
  },
  party: 'Your clinic',
  user: [
    { say: 'Get all necessary consents from patients, including written consent to record visits', at: 'Section 16', href: '#s16' },
    { say: 'Let Freed train its AI on your data if you consent in settings, and on de-identified data without that consent', at: 'Section 7', href: '#data-a' },
    { say: 'Cover Freed for outside claims that arise from your breach, misuse, negligence or violation of law or of someone’s rights', at: 'Section 17', href: '#s17' },
  ],
  makes: [
    { say: 'Report a breach of patient data within 10 days', at: 'Schedule A, 2(k)', href: '#a2k' },
    { say: 'Delete recordings once processed, if you choose', at: 'Section 8', href: '#s8' },
    { say: 'Help export your data when you leave, if you ask in writing within 30 days', at: 'Section 19', href: '#s19' },
  ],
  ask: { say: 'Are recordings deleted by default, or do we have to choose that setting?', at: 'Section 8', href: '#s8' },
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
            id: 's17', title: 'Covers Freed for outside claims that arise from the clinic’s breach, misuse, negligence or violation of law or of someone’s rights', at: 'Section 17',
            words: ['You will ', { mark: 'indemnify, defend, and hold Freed' }, { cut: ', its affiliates, and our and their respective shareholders, members, officers, directors, employees, agents, and representatives (collectively, “Freed Indemnitees”)', gap: ' …' }, ' harmless from and against any and all damages, liabilities, losses, costs, and expenses', { cut: ', including reasonable attorney’s fees (collectively, “Losses”) incurred by any Freed Indemnitee', gap: ' …' }, ' in connection with a ', { mark: 'third-party claim' }, ', action, or proceeding', { cut: ' (each, a “Claim”)', gap: ' …' }, ' arising from your or your Authorized User’s (i) breach of this Agreement', { cut: ', including but not limited to, any breach of your representations and warranties', gap: ' …' }, '; (ii) misuse of the Platform, the Output, and/or the Content; (iii) ', { mark: 'negligence' }, ', gross negligence, willful misconduct, fraud, misrepresentation or violation of law; or (iv) violation of any third-party right', { cut: ', including without limitation any copyright, trademark, property, or privacy right', gap: ' …' }, '; provided, however, that the foregoing obligations shall be subject to our: (i) ', { mark: 'promptly notifying you' }, ' of the Claim; (ii) providing you, at your expense, with reasonable cooperation in the defense of the Claim; and (iii) providing you with ', { mark: 'sole control over the defense' }, ' and negotiations for a settlement or compromise.'],
            note: 'The terms set no limit on this duty.',
          },
          {
            id: 's16-part2', title: 'Keeps substance-use program records out of Freed', at: 'Section 16',
            words: ['you and your Authorized Users ', { mark: 'shall not provide, submit or otherwise process any Part 2 Data' }, ' through the Platform.'],
            note: 'The terms define “Part 2 Data” as records of patients in a substance-use program that a federal agency conducts, regulates or assists, under 42 CFR Part 2. Section 14 repeats the ban, and Freed disclaims any liability if such records are processed.',
          },
          {
            title: 'Pays for the whole term, with no refunds', at: 'Section 9',
            words: ['You ', { mark: 'may not terminate your Subscription for convenience' }, ' before the end of the then-current Subscription term. ', { mark: 'Freed does not refund any pre-paid portion' }, ' of the Subscription fee.'],
            note: 'Section 10 adds that seats cannot be reduced during a term.',
          },
          {
            title: 'Takes disputes to arbitration', at: 'Section 20',
            words: ['All disputes will be resolved ', { mark: 'before a neutral arbitrator' }, ' selected jointly by the parties, whose decision will be final, except for a limited right of appeal under the FAA.'],
            note: 'Each side pays JAMS fees under JAMS rules. Section 21 rules out class actions. An arbitration held in person takes place in the county where the clinic resides. Either side may use its local small claims court instead, where that court’s rules allow.',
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
            note: 'This limits what you can recover from Freed. Nothing in the terms limits the clinic’s liability. The limit is stated for warranty, contract and common-law tort claims; claims under a statute are not mentioned.',
          },
          {
            id: 's14-none', title: 'Says it has no liability for harm from use', at: 'Section 14', caps: true,
            words: ['Freed will have ', { mark: 'no liability for any harm or damage' }, ' arising out of or in connection with ', { mark: 'any use of the Platform' }, ', and/or the Output.'],
            note: 'This sentence and the limit above sit in the same section. How they fit is a legal question. The terms do not answer it.',
          },
          {
            id: 's3', title: 'Says it has no warranty, support or other obligations during a free trial', at: 'Section 3',
            words: ['Notwithstanding anything to the contrary set forth in this Agreement, during any trial period, we will have ', { mark: 'no warranty, indemnity, support or other obligations' }, '; we will have ', { mark: 'no liability for any harm or damage' }, ' arising out of or in connection with the Platform', { cut: '; and your and your Authorized Users’ use of the Platform is at your own risk.', gap: ' …' }],
          },
          {
            title: 'Has no liability for its browser extension', at: 'Schedule B', caps: true,
            words: ['Notwithstanding anything to the contrary set forth in the Agreement, Freed will ', { mark: 'not have any liability arising out of or related to use of the Browser Extension' }, { cut: ', whether an action is in contract or tort, regardless of the theory of liability, and even if Freed has been advised of the possibility of such damages or if a remedy otherwise fails of its essential purpose.', gap: ' …' }],
            note: 'The schedule adds that this does not apply “to the extent prohibited by law”. It also says changes to the extension will not “materially decrease” its overall functionality.',
          },
          {
            id: 'a2k', title: 'Reports a breach of patient data', at: 'Schedule A, 2(k)',
            words: ['During the Term of this BAA, Business Associate shall ', { mark: 'notify Covered Entity within ten (10) days' }, ' of Discovery of any Breach of Unsecured PHI.'],
            note: 'Freed is the business associate. The clinic is the covered entity. The terms do not say whether these are calendar or business days. The privacy agreement (BAA) also requires a written privacy and security program, and reports of any use or disclosure it does not allow, in 2(c) and 2(d).',
          },
          {
            id: 's7', title: 'Leaves the clinic the owner of its data and notes', at: 'Section 7',
            words: [{ mark: 'You own all right, title, and interest in and to Your Data and Output' }, { cut: ', including all modifications, improvements, adaptations, enhancements, or translations made thereto, and all intellectual property rights therein', gap: ' …' }, '.'],
            note: 'The same section gives Freed a license to use your data, and says de-identified and aggregate data are Freed’s property.',
          },
          {
            id: 's8', title: 'Lets the clinic choose how long recordings and most data are kept', at: 'Section 8',
            words: ['With respect to your Patient Recordings, you have the option in the Platform settings to choose to (i) ', { mark: 'delete the Patient Recordings immediately' }, ' once they are processed by the Platform', { cut: '; or (ii) store the Patient Recordings in the Platform in accordance with the same retention setting you select for the rest of Your Data', gap: ' …' }, '.'],
            note: 'For the rest of your data, the clinic chooses 30 days or the length of the contract. With 30 days, backups are kept seven days more. Data the browser extension reads is kept as long as Freed has “a legitimate business need”. Notes marked as Learned Output stay until deleted.',
          },
          {
            title: 'Changes the terms at any time without notice, and the fees at its discretion', at: 'Opening',
            words: ['We reserve the right, at our sole discretion, to modify, discontinue, or terminate the Platform, or to ', { mark: 'modify the Agreement, at any time and without prior notice' }, '.', { cut: ' If we modify the Agreement, we will post the modification on the Platform. By continuing to access or use the Platform after we have posted a modification on the Platform, you are indicating that you agree to be bound by the modified Agreement.', gap: ' …' }, ' If the modified Agreement is not acceptable to you, ', { mark: 'your only recourse is to cease using the Platform' }, '.'],
            note: 'Section 9 adds: “We may add new fees and charges, or amend fees and charges, at any time using our sole discretion.”',
          },
          {
            id: 's19', title: 'Helps export your data when you leave', at: 'Section 19',
            words: ['Within thirty (30) days of the termination of this Agreement, ', { mark: 'upon your written request' }, ', we will ', { mark: 'reasonably assist you with an export' }, ' of Your Data that is in our possession or control in a format mutually agreeable to the parties.'],
          },
        ],
      },
    ],
    note: ['Source: ', { a: 'Freed Platform Terms of Use', href: TERMS }, ' (Scribe and AI Chat), 12 November 2026, with Freed Inc., under California law, with Schedule A (the BAA) and Schedule B (the browser extension). Section 14 and parts of Schedule B are in capital letters in the original. Section 10 ranks a signed agreement with Freed, then an order form, ahead of these terms where they conflict.'],
  },
  trials: {
    studies: [
      {
        id: 'freed-trials', name: 'No trial found', about: 'Searched on 17 December 2026',
        says: [{ text: 'Our searches of PubMed, PubMed Central and ClinicalTrials.gov on 17 December 2026 returned no randomized trial that names Freed.' }],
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
          { dt: 'What protects it', dd: 'The BAA, which the terms say controls on patient data.', at: 'Section 7; Schedule A' },
          { dt: 'When the contract ends', dd: 'Export help on written request within 30 days, then deletion. Backups follow Freed’s data retention policies, and section 19 gives no number of days for them. The BAA has Freed return patient data at the clinic’s expense, or destroy it; where both sides agree that neither is feasible, Freed keeps it under the BAA’s protections.', at: 'Section 19; Schedule A, 4(e)' },
        ],
      },
      {
        id: 'data-b', title: 'Once the identity is removed',
        rows: [
          { dt: 'What Freed may do with it', dd: 'Disclose it “to third parties at its discretion”, and link it with your customer ID to “customize and train” the service “based on your specific styles and requirements”.', at: 'Section 7; Schedule A, 2(a)' },
          { dt: 'What protects it', dd: 'It “is not subject to the terms of this BAA”.', at: 'Schedule A, 2(a)' },
          { dt: 'When the contract ends', dd: 'The terms say it is and will remain Freed’s property.', at: 'Section 7' },
        ],
      },
    ],
    note: ['Freed’s privacy policy of 19 October 2026 lists “To improve or train our AI models to better serve your needs” among its uses, and states no consent condition there. The terms also let Freed “sell” aggregate data, which they say “does not identify you or any individual”. A voice ID is made only with opt-in consent. Source: ', { a: 'Freed Platform Terms of Use', href: TERMS }, ', sections 7, 8 and 19, and Schedule A.'],
  },
  missing: {
    looked: ['In these terms, any promise by Freed to defend you against outside claims', 'Whether the 10 days for a breach notice are calendar or business days', 'What large health systems negotiate in private'],
    ask: ['Its data retention policies, which set how long backups are kept', 'The study or count behind any figure in its advertising'],
  },
};
