/**
 * Greenway Clinical Assist's label. The quotations are from Greenway's Clinical Assist Attachment, its
 * Artificial Intelligence Services Attachment, its business associate agreement and its Master Agreement
 * (footers "2026 v1" and "2026v1"). The Clinical Assist Attachment names the product. Term, renewal and
 * warranties are handed to a Subscription Services Attachment, read on 31 December 2026. The limitation of
 * liability is in capital letters in the original.
 */
import type { Label } from './types';

const SITE = 'https://legalcontracts.greenwayhealth.com/';
const GCA = `${SITE}Greenway%20Clincial%20Assist%20Attachment.pdf`;
const AI = `${SITE}Artificial%20Intelligence%20Attachment.pdf`;
const BAA = `${SITE}Business_Associate_Agreement.pdf`;
const MASTER = `${SITE}Master_Agreement.pdf`;
const SUBSCRIPTION = `${SITE}Subscription_Services_Attachment.pdf`;

export const GREENWAY: Label = {
  slug: 'greenway',
  name: 'Greenway Clinical Assist',
  title: 'Greenway Clinical Assist: what Greenway’s posted attachments say',
  kind: 'AI note-taker',
  maker: 'Greenway Health, LLC',
  terms: 'Clinical Assist Attachment, 2026 v1',
  read: '18 December 2026',
  description: 'What Greenway’s public Clinical Assist Attachment, AI attachment and privacy agreement (BAA) ask of a clinic and promise back. Term, renewal and warranties sit in its Subscription Services Attachment.',
  href: GCA,
  source: 'Greenway Clinical Assist Attachment',
  why: 'The Clinical Assist Attachment names the product and has its own cap. Term, renewal, warranties, support and acceptable use are handed to Greenway’s Subscription Services Attachment.',
  head: {
    lead: { figure: 'Lesser of 3 months’ fees or $25,000', href: '#cap', say: 'Greenway’s total liability arising out of or relating to Clinical Assist: the lesser of the Clinical Assist fees paid in the 3 months before Greenway receives written notice of a formal claim, or $25,000, less anything Greenway has already credited, refunded or paid the clinic for claims about Clinical Assist. It limits Greenway only. Section 14.4 says section 14 limits no liability that the law does not let Greenway limit. It also leaves Greenway’s duties under the BAA as they are, except where the attachment names the BAA.' },
    beside: { title: 'Your clinic defends Greenway and Nabla', href: '#defends', say: 'Your clinic defends Greenway and its partners, Nabla among them, against any claim related to Clinical Assist, including over its use, clinical and billing decisions, missing consents, and any claim that output was wrong, “regardless of the merit of such claim”. The exception is what Greenway’s breach of the agreement, violation of law, gross negligence, willful misconduct or failure to comply with the BAA caused. As far as the law allows, Greenway owes nothing for losses based on the clinic’s use of or reliance on output.' },
    found: [
      { figure: 'No study found', say: 'We found no trial or published study of Greenway Clinical Assist.', href: '#trials' },
    ],
  },
  record: {
    read: [
      { doc: 'Greenway Clinical Assist Attachment (footer “2026 v1”)', on: '2026-12-18' },
      { doc: 'Artificial Intelligence Services Attachment (footer “2026 v1”)', on: '2026-12-18' },
      { doc: 'Business Associate Agreement (footer “2026 v1”)', on: '2026-12-18' },
      { doc: 'Master Agreement (footer “2026v1”)', on: '2026-12-18' },
      { doc: 'Subscription Services Attachment (footer “2026 v1”)', on: '2026-12-31' },
      { doc: 'Support Services Attachment', on: '2026-12-31' },
      { doc: 'Nabla End User License Agreement, on Greenway’s legal site (no date printed)', on: '2026-12-18' },
    ],
    notified: '2026-12-23',
    rechecked: '2026-12-18',
    log: [
      { on: '2026-12-31', say: 'Read two more attachments, on subscriptions and support. Added: how the service renews, how to stop it, the 90-day warranty, and data at the end. Added: the tool is not on FDA’s list of medical devices that use AI, dated 9 December 2026. PubMed and ClinicalTrials.gov were searched again.' },
      { on: '2026-12-22', say: 'Read again. The clinic’s duty to defend is not limited to claims that output was wrong. It covers claims related to Clinical Assist, except what Greenway’s own breach or misconduct caused. The right to object to a change stands in the Master Agreement too, where silence counts as acceptance. Greenway’s 2026 attachment names Nabla among its partners. Added: Nabla’s license defends users against some infringement claims, Greenway goes on protecting patient data it keeps, and the last words of AI Attachment 4.4.' },
      { on: '2026-12-22', say: 'Read section 14 of the attachment again. The summary now also says which credits lower the limit, and that the limits apply only where the law allows them.' },
      { on: '2026-12-22', say: 'Added how many health centers named Greenway for their record system in their 2025 report to HRSA.' },
    ],
  },
  party: 'Your clinic',
  by: 'Greenway',
  user: [
    { say: 'Obtain all required patient consents and notices, including under laws on recording', at: '8.1 and 9', href: '#consent' },
    { say: 'Review, edit and approve all output before it is used; none is final until a provider or another qualified user approves it', at: '8.1', href: '#review' },
    { say: 'Let Greenway use service data, including clinical data, to develop and train its own products and models', at: 'AI Attachment 3.2, 2.2', href: '#training' },
  ],
  makes: [
    { say: 'Notify the clinic of a breach of unsecured patient information without unreasonable delay, and in any event within 60 calendar days of discovery', at: 'BAA 3.1(e)', href: '#breach' },
    { say: 'Not let any outside AI provider train its own models on the clinic’s patient information', at: 'AI Attachment 5.2', href: '#outside' },
    { say: 'Give 30 days’ written notice before fee changes under the attachment', at: '5.3', href: '#fees' },
  ],
  ask: { say: 'What is our first term, and by what date must we write to stop it from renewing? Does “Service Data” that Greenway may use to train its models include our visit recordings and transcripts?', at: 'Opening, 12, 15.1; AI Attachment 2.2, 3.2', href: '#scope' },
  contract: {
    groups: [
      {
        title: 'Your clinic',
        rows: [
          {
            id: 'consent', title: 'Gets patients’ consent and gives the notices', at: '8.1',
            words: ['Client and its providers are ', { mark: 'solely responsible for obtaining all required patient consents and notices' }],
            note: 'Section 9: “Client and its users and providers must comply with all applicable laws and regulations governing the use of Greenway Clinical Assist, including laws relating to patient consent, recording, privacy, security, documentation, billing, reimbursement, clinical practice, and data protection.” It adds: “These consents vary from jurisdiction to jurisdiction but are often required by law.”',
          },
          {
            id: 'review', title: 'Reviews and approves output before it is final', at: '8.1',
            words: [{ mark: 'No GCA Output should be treated as final or complete' }, ' unless and until ', { mark: 'reviewed and approved by an authorized provider' }, ' or other qualified Client user.'],
            note: 'The AI attachment, 6.2: “Client remains responsible for reviewing, validating, editing, and approving all AI Outputs before use or reliance”.',
          },
          {
            title: 'Accepts that output may be wrong even where it looks right', at: '8.1',
            words: ['GCA Output is assistive only and ', { mark: 'may be incomplete, inaccurate, misleading, noncompliant, or otherwise unsuitable' }, ' for Client’s intended use, ', { mark: 'even where such output appears accurate, complete, or authoritative' }, '.'],
          },
          {
            title: 'Relies on the product at its own risk', at: '8.2',
            words: ['Reliance on any information provided by Greenway Clinical Assist, Greenway, or any Third-Party Partner is ', { mark: 'solely at Client’s and the applicable provider’s own risk' }, '.'],
          },
          {
            id: 'defends', title: 'Defends Greenway and its partners against claims related to Clinical Assist', at: '13',
            words: [{ mark: 'arising from or related to Greenway Clinical Assist' }, ', including without limitation: (a) Client’s or its users’ or providers’ ', { mark: 'use of, reliance on' }, ', modification of, acceptance of, or failure to review any GCA Output; (b) ', { mark: 'clinical, coding, billing, reimbursement, documentation, submission, or patient-care decisions' }, '; (c) Client’s ', { mark: 'failure to obtain required patient consents' }, ', notices, authorizations, or permissions; (d) Client’s or its users’ or providers’ violation of law or breach of the Agreement; or (e) any claim that Greenway Clinical Assist ', { mark: 'output was inaccurate, incomplete, misleading, noncompliant, or unsuitable' }, ' for Client’s intended use, ', { mark: 'regardless of the merit of such claim' }],
            note: 'The section opens: “Client shall defend, indemnify, and hold harmless Greenway and its affiliates, and their respective officers, directors, employees, agents, licensors, suppliers, subcontractors, insurers, and Third-Party Partners”. Section 7 names a partner: “including Nabla Technologies, Inc.”',
          },
          {
            title: 'Is not bound to defend what Greenway itself caused', at: '13',
            words: [{ mark: 'except to the extent caused by Greenway’s breach of the Agreement' }, ', violation of applicable law, gross negligence, willful misconduct, or failure to comply with the Business Associate Agreement.'],
          },
          {
            id: 'training', title: 'Lets Greenway use service data to train its products and models', at: 'AI Attachment 3.2',
            words: ['Greenway may analyze Service Data and generate, retain, and use Learnings to ', { mark: 'develop, train, test, validate, improve, operate, support, and provide its products, services, workflows, analytics, automation capabilities, predictive models, and AI Functionality' }, '.'],
            note: 'Service Data “means information processed through or generated by use of the Services, including clinical, financial, administrative, operational, workflow, performance, user-interaction, reimbursement, documentation, support, and other service-related information.” (2.2) The authority is granted “subject to applicable law and the Business Associate Agreement, where applicable” (3.1).',
          },
          {
            title: 'Agrees that data may flow before a provider signs up', at: '1.4',
            words: ['Client acknowledges and agrees that ', { mark: 'such data flows may be enabled before any particular Provider completes registration' }, ' for, activates, accesses, or uses the Greenway Clinical Assist Services'],
            note: 'The section adds that such processing stays subject to the agreement and the BAA.',
          },
          {
            title: 'Pays for a trial that is not canceled', at: '1.3',
            words: ['Unless otherwise stated in the applicable Ordering Document, if Client does not cancel before the trial ends in the manner specified by Greenway or in accordance with proper notice under the Master Agreement, the Greenway Clinical Assist Services ', { mark: 'will continue as a paid subscription for each Provider who registered for or was enabled to use' }, ' the Greenway Clinical Assist Services during the trial'],
          },
          {
            title: 'May not reduce its licenses during the term', at: '15.1',
            words: ['Unless expressly stated otherwise in the applicable Ordering Document, Customer ', { mark: 'may not reduce the number of subscribed Providers, licenses, seats, assets, or other contracted units' }, ' during the then-current subscription term'],
          },
          {
            title: 'May not use the AI to build or benchmark a competing product', at: 'AI Attachment 4.5',
            words: ['Client shall not use AI Functionality, AI Outputs, Learnings, workflows, methodologies, or derivative information generated through the Services to ', { mark: 'develop, train, benchmark, validate, improve, or support any competing' }, ' revenue cycle management, artificial intelligence, machine learning, recommendation, automation, analytics, clinical support, patient engagement, or healthcare technology product or service.'],
          },
          {
            title: 'Follows Nabla’s license', at: '7',
            words: ['Client and its users and providers ', { mark: 'agree to comply with the Nabla end-user license agreement or terms of use' }, ' made available at legalcontracts.greenwayhealth.com'],
            note: 'The Nabla End User License Agreement saved from that site prints no date. It says: “This EULA shall apply only to the Software made available to you or your company by an authorized reseller of the Software.” In it, Nabla defends users against claims that its software infringes a U.S. patent, copyright or trade secret, with exceptions (section 8). It limits Nabla’s liability to the fees paid in the three months before the first event giving rise to liability (section 9), under Delaware law.',
          },
        ],
      },
      {
        title: 'Greenway',
        rows: [
          {
            id: 'cap', title: 'Limits its liability to the lesser of 3 months of fees or $25,000', at: '14.3', caps: true,
            words: [{ mark: 'Greenway’s total, cumulative, and aggregate liability' }, ' arising out of or relating to Greenway Clinical Assist, whether arising under contract, tort, negligence, strict liability, statute, indemnity, or any other legal theory, shall not exceed ', { mark: 'the lesser of: (A) the fees paid by Client to Greenway for Greenway Clinical Assist during the three (3) months' }, ' immediately preceding Greenway’s receipt of written notice of a formal claim from Client; or ', { mark: '(B) twenty-five thousand dollars (US $25,000)' }, '.'],
            note: 'The amount is reduced by any credits, refunds or payments Greenway already made for claims about Clinical Assist. The cap names Greenway only. The Master Agreement’s general cap is the lesser of 12 months of fees for the software or service, or $100,000 (5.2). For Clinical Assist the lower figure is the one the attachment states.',
          },
          {
            id: 'output-claims', title: 'As far as the law allows, owes nothing for losses from use of or reliance on output', at: '14.2', caps: true,
            words: ['To the maximum extent permitted by applicable law, ', { mark: 'Greenway will not be obligated to compensate Client for any damages, losses, claims, or liabilities of any kind' }, ' to the extent based on or arising from Client’s or its users’ or providers’ ', { mark: 'use of, reliance on, modification of, acceptance of, failure to review' }, ', submission of, communication of, or other action or omission relating to any GCA Output'],
          },
          {
            title: 'Does not guarantee that output is accurate', at: '8.3',
            words: ['Greenway ', { mark: 'does not guarantee the accuracy, completeness, clinical appropriateness' }, ', coding appropriateness, reimbursement eligibility, or compliance of any GCA Output.'],
          },
          {
            id: 'warrant', title: 'Promises that it works as documented for 90 days', at: '12',
            words: ['The warranties, remedies, exclusions, third-party product terms, and disclaimers applicable to the Greenway Clinical Assist Services ', { mark: 'are governed by the Subscription Services Attachment and the Master Agreement' }, '.'],
            note: 'The Subscription Services Attachment promises that hosted Greenway software will work largely as its documents describe for 90 days from first access (4.1). If it does not, the only remedy is a fix or a plan for one within 30 days of written notice, or else ending the service with a refund of prepaid fees (4.2). The promise leaves out services bought under an earlier agreement and modules added after the first purchase (4.1). Third-party products come “AS IS, AS AVAILABLE” (4.4).',
          },
          {
            id: 'fees', title: 'Gives 30 days’ notice of fee changes', at: '5.3',
            words: ['Greenway will provide ', { mark: 'no less than thirty (30) days’ prior written notice' }, ' before implementing any fee changes under this Section.'],
            note: 'The same section: “Greenway also reserves the right to adjust and increase fees for GCA in response to any fee increases imposed by Third-Party Partners.” Master Agreement 2.5: “Greenway may increase the fees for Services at any time upon 30 days written notice.”',
          },
          {
            title: 'May change the agreements on 30 days’ notice', at: 'Master Agreement 1.1.1',
            words: ['Greenway reserves the right to ', { mark: 'unilaterally amend the Master Agreement, Business Associate Agreement, or any Attachment at any time' }, ' by providing thirty (30) days’ advance written notice of the proposed change(s).'],
            note: 'The same section lets the client object within the 30 days and stay on the prior version. Under it, silence counts as acceptance, and at renewal the versions then posted apply. BAA 5.5 gives the same right to object to a change in the BAA, and says nothing about silence. It also lets the client object within 30 days after a renewal starts; the two sides then discuss which version applies.',
          },
          {
            title: 'Sets Florida law', at: 'Master Agreement 8.14',
            words: ['This Agreement shall be governed by and construed in accordance with ', { mark: 'the laws of the State of Florida' }, ', without giving effect to its principles of conflict of laws.'],
            note: 'Tampa courts. The BAA adds that litigation “may only be maintained on an individual basis” (5.14).',
          },
        ],
      },
      {
        title: 'The AI attachment and the privacy agreement (BAA)',
        rows: [
          {
            id: 'outside', title: 'Bars outside AI providers from training on patient information', at: 'AI Attachment 5.2',
            words: ['Greenway ', { mark: 'shall not permit any third-party AI provider to use Client PHI to train or improve that provider’s own models' }, ', products, services, or publicly available artificial intelligence systems.'],
          },
          {
            title: 'May use what it learns across its customers', at: 'AI Attachment 3.3',
            words: ['Greenway may use Learnings derived through operation of the Services ', { mark: 'across its customer base' }, ' for service improvement, product development, analytics, benchmarking, automation, and AI Functionality, provided Greenway ', { mark: 'does not disclose one customer’s Confidential Information to another customer' }, '.'],
          },
          {
            title: 'Owns statistics it compiles from the clinic’s use', at: 'Master Agreement 4.6',
            words: ['Client acknowledges that Greenway ', { mark: 'may compile Statistics based on Client’s use of the Services, including any health information' }, ' that is input or processed through the Services.'],
            note: 'The same section says the Statistics belong to Greenway, which may make them public within the law, if they do not identify the clinic or its confidential information.',
          },
          {
            title: 'Keeps models and Learnings after the agreement ends', at: 'AI Attachment 4.4',
            words: ['Expiration or termination of the Agreement ', { mark: 'shall not require Greenway to delete, discontinue use of, or otherwise impair' }, ' any Underlying Technology, Learnings, models, workflows, methodologies, analytics, or product improvements created, developed, trained, refined, or improved before such expiration or termination, provided Greenway ', { mark: 'continues to comply with its obligations regarding Client Data, Confidential Information, and PHI' }, '.'],
          },
          {
            title: 'Need not keep prompts or temporary output', at: 'AI Attachment 8.2',
            words: ['Greenway has ', { mark: 'no obligation to retain, preserve, export, recreate, regenerate, or make available prompts, transient outputs' }, ', intermediate processing artifacts, temporary workflow states, model interactions, logs, or other temporary AI-generated content.'],
            note: 'Output the clinic adopts is its data: “any AI Output that Client accepts, adopts, stores, or incorporates into its records, workflows, documentation, submissions, or systems constitutes Client Data under the Agreement.” (4.2)',
          },
          {
            id: 'breach', title: 'Reports a breach within 60 calendar days at the latest', at: 'BAA 3.1(e)',
            words: [{ mark: 'without unreasonable delay, and in any event no later than sixty (60) calendar days after discovery' }, ', notify Client of any Breach of Unsecured PHI as required by 45 C.F.R. § 164.410.'],
            note: 'Greenway pays for the notices the law requires only where its own failure is the sole cause, and it sends them or approves the cost first.',
          },
          {
            id: 'deid', title: 'May de-identify patient information and owns the result', at: 'BAA 2.6',
            words: ['Business Associate may ', { mark: 'de-identify any and all PHI' }, ' in accordance with 45 C.F.R. § 164.514(b), and use or disclose such de-identified information as permitted by applicable law.'],
            note: 'The same section: “Business Associate may use such de-identified information for any lawful purpose.” Such information “will belong exclusively to Business Associate, provided that Client will not be prevented from itself creating and using its own de-identified information.”',
          },
          {
            title: 'May use patient information for research', at: 'BAA 2.7',
            words: ['Business Associate ', { mark: 'may use or disclose PHI for research purposes' }, ', pursuant to 45 CFR § 164.512(i).'],
            note: 'BAA 2.3 allows use for its management “(including for quality control or improvement of products and services provided by Business Associate to Client and its clients generally)”.',
          },
          {
            id: 'return', title: 'Returns or destroys patient information at the end, if feasible', at: 'BAA 4.4',
            words: [{ mark: 'if feasible to do so, Business Associate will return or destroy all PHI' }, ' received from, or created or received by, Business Associate on behalf of, Client and retain no copies of such information.'],
            note: 'What it keeps stays under the BAA’s protections.',
          },
          {
            title: 'Says which document wins', at: 'BAA 5.12',
            words: ['the terms of the Business Associate Agreement shall govern ', { mark: 'unless the Service Agreement or any Attachment explicitly states its intent to supersede the Business Associate Agreement' }, '.'],
            note: 'The AI attachment: “In the event of a conflict between this AI Attachment and the Agreement, this AI Attachment shall control solely with respect to AI Functionality.”',
          },
        ],
      },
      {
        title: 'What these attachments cover',
        rows: [
          {
            id: 'scope', title: 'Hands term, renewal and warranties to another attachment', at: 'Opening',
            words: ['Greenway Clinical Assist Services are Subscription Services under the Agreement and ', { mark: 'are subject to the Subscription Services Attachment' }, '.'],
            note: 'The Purchase Schedule sets the first term. After it, the service renews by itself for the same length, again and again, unless either side gives written notice at least 60 days before a term ends (Subscription Services Attachment 5.1). At the end, Greenway gives a copy of the clinic’s data on written request, for a fee, and may destroy the data within a reasonable time (5.2).',
          },
          {
            title: 'Describes the product', at: '8.1',
            words: ['Greenway Clinical Assist may ', { mark: 'capture or receive audio from patient-provider interactions, transcribe conversations, and generate draft documentation' }, ' or other workflow-support content for review.'],
          },
          {
            title: 'The AI attachment applies once AI functions are made available', at: 'AI Attachment',
            words: ['This AI Attachment ', { mark: 'has no effect unless and until Greenway makes AI Functionality available to Client' }, '.'],
            note: 'It does not name Clinical Assist. Clinical Assist Attachment 5.1 says the product “may depend on AI-enabled functionality”.',
          },
        ],
      },
    ],
    note: ['Sources: Greenway’s ', { a: 'Clinical Assist Attachment', href: GCA }, ', ', { a: 'Artificial Intelligence Services Attachment', href: AI }, ', ', { a: 'Business Associate Agreement', href: BAA }, ' and ', { a: 'Master Agreement', href: MASTER }, ', saved on 18 December 2026, and its ', { a: 'Subscription Services Attachment', href: SUBSCRIPTION }, ', read on 31 December 2026. Rows with a bare section number quote the Clinical Assist Attachment. On 18 December 2026 we saved a Greenway “BUSINESS ASSOCIATE AGREEMENT” (footer “2026 v1”) from legalcontracts.greenwayhealth.com/Business_Associate_Agreement.pdf, the address Greenway’s legal documentation page linked for it on 17 December 2026. The PDF names no page of its own; its section 5.5 gives an email address for the place where terms are posted.'],
  },
  trials: {
    studies: [
      {
        id: 'greenway-trials', name: 'No independent study found', about: 'Searched on 18 December 2026',
        says: [{ text: 'On 18 December 2026 we searched PubMed, Europe PMC (which includes medRxiv preprints), and ClinicalTrials.gov, and ran one web search limited to the sites of JAMA Network, NEJM AI and JAMIA. We looked for Greenway Clinical Assist, Greenway Health, Intergy, Prime Suite and Novare, and found no study. A trade report in Hospital Management (10 April 2024, read 18 December 2026) says it “integrates Nabla’s ambient AI assistant with Greenway’s Prime Suite and Intergy EHR”. A 2025 trial of Nabla’s own scribe is not a study of Greenway’s product. The only Greenway figures we found are the maker’s own, up to 2.5 hours a day on its product page (read 18 December 2026), reported without a method.' }],
        quiet: 'Greenway’s 2026 attachment says the product “may be supported by or include” technology from partners, “including Nabla Technologies, Inc.” (section 7). We found no 2026 source that says Nabla is the engine. Studies of Nabla’s own scribe are not counted here. PubMed and ClinicalTrials.gov were searched again on 31 December 2026, and neither holds a study that names it. The Clinical Assist PDF overview and the gated part of the Novare case study were not read.',
      },
    ],
  },
  data: {
    point: 'Whether training under the AI attachment is a use the BAA permits is not settled by the saved documents.',
    sides: [
      {
        id: 'data-a', title: 'While it identifies a patient',
        rows: [
          { dt: 'What Greenway may do with it', dd: 'Use Service Data, which includes clinical information, to “develop, train, test, validate, improve” its products and models, “subject to applicable law and the Business Associate Agreement, where applicable”.', at: 'AI Attachment 3.2, 3.1, 2.2' },
          { dt: 'What protects it', dd: 'The BAA. No “third-party AI provider” may use it “to train or improve that provider’s own models”.', at: 'BAA 5.12; AI Attachment 5.2' },
          { dt: 'When the contract ends', dd: 'Return or destroy “if feasible to do so”. Models and Learnings trained earlier need not be deleted. Greenway must keep protecting patient data it keeps (BAA 4.4), and its duties on patient data continue (AI Attachment 4.4).', at: 'BAA 4.4; AI Attachment 4.4' },
        ],
      },
      {
        id: 'data-b', title: 'Once the identity is removed',
        rows: [
          { dt: 'What Greenway may do with it', dd: 'Use it “for any lawful purpose”. It “will belong exclusively to Business Associate”.', at: 'BAA 2.6' },
          { dt: 'What protects it', dd: 'Sale of data: not addressed in the Clinical Assist Attachment, the AI attachment or the BAA.' },
        ],
      },
    ],
    note: ['Sources: the four documents named above.'],
  },
  missing: {
    looked: ['A duty of Greenway to defend the clinic', 'Sale of data', 'In the AI attachment, the words “Clinical Assist”', 'A link to the BAA’s own page printed in the BAA'],
    ask: ['The Purchase Schedule or online enrollment terms, which set the fees and the first term', 'What it charges for a copy of your data when you leave'],
  },
};
