/** Heidi's label. The quotations are Heidi's words, in its own spelling. */
import type { Label } from './types';

const TERMS = 'https://www.heidihealth.com/en-us/legal/heidi-scribe-terms-of-use';

export const HEIDI: Label = {
  slug: 'heidi',
  name: 'Heidi',
  kind: 'AI note-taker',
  maker: 'Heidi Health Corp.',
  terms: 'Terms of 29 September 2026',
  read: '17 December 2026',
  description: 'A sample page for review: what Heidi’s public terms ask of a clinic, what they promise back, and what we have not yet checked.',
  href: TERMS,
  source: 'Heidi Terms of Use',
  head: {
    lead: { figure: 'Both sides', href: '#s12-3', say: 'Its terms limit each side’s liability: on a paid plan, to the fees paid in the 12 months before; on a free plan or trial, to $100.' },
    beside: { title: 'Outside the limit', href: '#s12-3', say: 'Your payments and your duty to cover Heidi, either side’s willful misconduct or fraud, and what the law does not let be limited.' },
    found: [
      { figure: 'Trials not yet checked', say: 'We have not looked for one yet. Two trials we read did not name their products in their summaries.', href: '#trials' },
    ],
  },
  party: 'Your clinic',
  user: [
    { say: 'Review and verify every output before using it', at: 'Section 7.1', href: '#s7-1' },
    { say: 'Hold the consents the law requires, including to record', at: 'Section 5.2', href: '#s5-2' },
    { say: 'Cover Heidi for patient claims, unless Heidi’s negligence caused them', at: 'Section 13', href: '#s13' },
  ],
  makes: [
    { say: 'Not train on content from paid individual plans', at: 'Section 4.1', href: '#s4-1' },
    { say: 'Refund prepaid fees if you leave over a harmful change', at: 'Section 14.2', href: '#s14-2' },
    { say: 'Pay most arbitration fees on claims up to $10,000', at: 'Section 16.3', href: '#s16-fees' },
  ],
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
            id: 's13', title: 'Covers Heidi for some claims, but not for Heidi’s own negligence', at: 'Section 13',
            words: ['You will ', { mark: 'indemnify and hold harmless Heidi' }, ' and its related bodies corporate from and against third-party claims, liabilities and expenses (including reasonable legal fees) arising from: (a) ', { mark: 'any claim by a patient relating to your acts or omissions' }, '; (b) your breach of law or professional obligations in connection with the Platform; or (c) your use of the Platform in violation of these Terms, ', { mark: 'except' }, ', in each case, to the extent caused by ', { mark: 'Heidi’s negligence, unlawful conduct or wilful misconduct' }, '.'],
            note: 'The limit in section 12.3 does not apply to this duty.',
          },
          {
            id: 's16-3', title: 'Takes disputes to arbitration', at: 'Section 16.3',
            words: ['If we cannot resolve the Dispute informally, it will be resolved by ', { mark: 'final and binding arbitration on an individual basis' }, { cut: ', administered by National Arbitration and Mediation (NAM) under its Comprehensive Dispute Resolution Rules and Procedures and, where applicable, its Supplemental Rules for Mass Arbitration Filings; if NAM is unavailable, the parties will select the American Arbitration Association under its Consumer Arbitration Rules', gap: ' …' }, '.'],
            note: 'A user may opt out within 30 days. The arbitration section does not apply to an organization with its own negotiated agreement.',
          },
        ],
      },
      {
        title: 'Heidi',
        rows: [
          {
            id: 's12-3', title: 'Limits each side’s liability', at: 'Section 12.3',
            words: ['To the maximum extent permitted by law, ', { mark: 'each party’s' }, ' total aggregate liability arising out of or in connection with these Terms is limited to: (a) ', { mark: 'if you are on a paid plan, the fees you paid' }, ' for the Platform in the 12 months before the first event giving rise to liability; or (b) ', { mark: 'if you are on a free plan or trial, US$100' }, '. These limits do not apply to ', { mark: 'your payment obligations, either party’s wilful misconduct or fraud, your indemnity obligations' }, ', or liability that cannot lawfully be limited.'],
            note: 'The limit binds both sides. Its exceptions are not even: your duty to cover Heidi sits outside it, and Heidi makes no such promise to you in these terms.',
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
          },
          {
            id: 's4-3', title: 'Trains on de-identified content from free plans', at: 'Section 4.3',
            words: ['If you use the Platform on a free plan, you agree that we may ', { mark: 'create De-identified Information from your Content' }, ' — first removing information that identifies you, your organisation or any patient — and use it to ', { mark: 'develop, train, test and improve our models' }, ', products and services, including for research, quality assurance and safety testing.'],
          },
          {
            id: 's14-2', title: 'Refunds prepaid fees if a user leaves over a harmful change', at: 'Section 14.2',
            words: ['If a change materially and adversely affects your use of the Platform or your rights under these Terms, you may terminate these Terms and your account before the change takes effect, and if you are on a paid plan we will provide a ', { mark: 'pro-rata refund of prepaid fees' }, ' for the remainder of your subscription period.'],
            note: 'Section 14.1 promises at least 30 days’ notice of material changes, “where practicable”.',
          },
          {
            id: 's16-fees', title: 'Pays most arbitration fees on small claims', at: 'Section 16.3',
            words: ['If your claim is for ', { mark: 'US$10,000 or less' }, ', Heidi will ', { mark: 'pay all administration and arbitrator fees' }, ' beyond the equivalent of your local small-claims filing fee, unless the arbitrator finds the claim frivolous.'],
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
    note: ['Source: ', { a: 'Heidi Terms of Use', href: TERMS }, ', U.S. page, with Heidi Health Corp. for U.S. users, under Delaware law. The date, 29 September 2026, is the page’s byline; the terms carry no date of their own.'],
  },
  trials: {
    studies: [
      {
        id: 'heidi-trials', name: 'Not yet checked', about: 'No trial of Heidi read so far',
        says: [{ text: 'We have not yet looked for a trial of Heidi. Two trials we read did not name their products in their summaries, so we cannot say whether either one tested it.' }],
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
    note: ['The terms also say Heidi does not use “Health Information” to train its models. That term and “De-identified Information” are defined in Heidi’s privacy policy, which we have not checked. The terms do not say how they treat paid plans other than individual ones. Source: ', { a: 'Heidi Terms of Use', href: TERMS }, ', sections 4, 5 and 11.'],
  },
  missing: {
    looked: ['In these terms, any promise by Heidi to defend you against outside claims', 'In these terms, a time limit for reporting a breach of patient data', 'What large health systems negotiate in private'],
    notYet: ['Heidi’s HIPAA addendum and data processing terms', 'Its privacy policy, which defines “Health Information”', 'Its usage policy and product terms', 'Any trial of Heidi', 'FDA status', 'Whether Heidi disputes anything here'],
  },
};
