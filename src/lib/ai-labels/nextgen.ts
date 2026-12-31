/**
 * NextGen Ambient Assist's label. The quotations are from NextGen's General Terms and Conditions (footer
 * "August 2026") and its business associate agreement (footer "October 2024"). Neither names Ambient
 * Assist: the terms cover "Assistive Features" in general, and an Order Form, not read, names the
 * products. The limitation of liability and the disclaimer are in capital letters in the original; in the
 * saved copy a page footer falls inside the sentence that sets the cap.
 */
import type { Label } from './types';

const TERMS = 'https://www.nextgen.com/-/media/Files/legal/2026/GeneralTermsSchedule_Aug-2026.pdf';
const BAA = 'https://www.nextgen.com/-/media/files/legal/2023/Business-Associate-Agreement';

export const NEXTGEN: Label = {
  slug: 'nextgen',
  name: 'NextGen Ambient Assist',
  title: 'NextGen Ambient Assist: what NextGen’s general terms say',
  kind: 'AI note-taker',
  maker: 'NextGen Healthcare',
  terms: 'General terms, August 2026',
  read: '18 December 2026',
  description: 'What NextGen’s public general terms and privacy agreement (BAA) ask of a clinic and promise back. They cover AI features in general and never name Ambient Assist.',
  href: TERMS,
  source: 'NextGen General Terms and Conditions',
  why: 'NextGen’s general terms (August 2026) and BAA cover “Assistive Features” in general and never name Ambient Assist; the party called “Company” is not defined in them; a clinic’s own Order Form completes the contract.',
  head: {
    lead: { figure: '12 months’ fees; privacy claims, twice that or $1,000,000 if more', href: '#cap', say: 'Each side: the fees paid or owed in the 12 months before the event giving rise to the claim. Privacy and security claims: the greater of 2 times 12 months of fees, or $1,000,000. Either party’s fraud or willful misconduct, and some breaches by the clinic, are outside these limits.' },
    beside: { title: 'Your clinic defends NextGen over “Client Data”', href: '#defends', say: 'Your clinic must defend NextGen against third-party claims arising from “Client Data”, which includes patient information; NextGen defends your clinic only against intellectual-property claims.' },
    found: [
      { figure: 'No study found', say: 'We found no trial or published study of NextGen Ambient Assist.', href: '#trials' },
    ],
  },
  record: {
    read: [
      { doc: 'General Terms and Conditions (footer “August 2026”)', on: '2026-12-18' },
      { doc: 'Business Associate Agreement (footer “October 2024”)', on: '2026-12-18' },
    ],
    notified: '2026-12-23',
    rechecked: '2026-12-18',
    log: [
      { on: '2026-12-31', say: 'Added: the tool is not on FDA’s list of medical devices that use AI, dated 9 December 2026. PubMed and ClinicalTrials.gov were searched again.' },
      { on: '2026-12-22', say: 'Read again. After the 30 days to retrieve data, NextGen deletes what remains. Added: the only remedy under its warranty, and the 15 days, not 30, to cure unpaid, undisputed fees.' },
      { on: '2026-12-22', say: 'Added how many health centers named NextGen for their record system in their 2025 report to HRSA.' },
      { on: '2026-12-21', say: 'Reworded two lines on the Order Form. They had said it is not public.' },
    ],
  },
  party: 'Your clinic',
  by: 'NextGen',
  user: [
    { say: 'Have its own policies require clinical review of AI outputs before use in patient care, and obtain any consents the law requires', at: '10.3 and 4.3', href: '#review' },
    { say: 'Pay all fees for the whole service term, whether or not it uses the service', at: '2.1', href: '#fees' },
    { say: 'Retrieve its data within 30 days after the service ends; after that NextGen deletes it', at: '11.4, 11.5', href: '#retrieve' },
  ],
  makes: [
    { say: 'Not use patient or personally identifiable data to train general-purpose models, unless the clinic authorizes it in writing', at: '10.4', href: '#training' },
    { say: 'Report a breach of unsecured patient information, or a successful security incident, within 30 days', at: 'BAA 3.3', href: '#breach' },
    { say: 'Not expand its permitted use of clinic data through an update to its online policies during the service term', at: '17.12', href: '#policies' },
  ],
  ask: { say: 'Which document will cover Ambient Assist for us: an Order Form under these general terms, or a reseller’s license? And does the training promise in 10.4 cover recordings and models built only for Ambient Assist, not just “general-purpose” models?', at: 'Opening; 10.4', href: '#scope' },
  contract: {
    groups: [
      {
        title: 'Your clinic',
        rows: [
          {
            id: 'review', title: 'Sets policies that require clinical review of AI output', at: '10.3',
            words: ['Client is responsible for establishing and communicating appropriate internal policies governing End User use of Assistive Features, including ', { mark: 'requiring appropriate clinical or professional review of Assistive Feature outputs prior to use in patient care' }, ' or other professional decision-making contexts, and ', { mark: 'obtaining any necessary consents' }, ' as may be required under applicable Law.'],
            note: 'NextGen’s side of the same section is a governance program that may include “pre-deployment testing and validation, accuracy monitoring, bias evaluation, and usage guidelines”.',
          },
          {
            title: 'Remains responsible for reliance on AI output', at: '10.3',
            words: ['Client acknowledges that outputs from Assistive Features ', { mark: 'may be inaccurate or incomplete' }, ' and that ', { mark: 'Client remains responsible for End User decisions and any reliance on such outputs' }, '.'],
          },
          {
            title: 'Remains solely responsible for clinical decisions', at: '1.3',
            words: ['Client remains ', { mark: 'solely responsible for all clinical decisions, professional judgment, and compliance with applicable Law' }, ' in the operation of its business.'],
          },
          {
            id: 'consent', title: 'Gives the notices and obtains the consents the law requires', at: '4.3',
            words: ['Client is responsible for ', { mark: 'providing any notices and obtaining any consents required by applicable Law' }, ' for Client’s collection, use, and disclosure of Client Data in connection with the Platform Services.'],
            note: 'Recording, audio and consent to record: neither document uses “record” for a visit, nor “audio”.',
          },
          {
            id: 'defends', title: 'Defends NextGen against third-party claims arising from Client Data', at: '16.4',
            words: [{ mark: 'Client will defend Company and its Affiliates' }, ', and their respective officers, directors, employees, and agents, from and against any third-party claim, and will pay the damages finally awarded or agreed in a written settlement signed by Client, ', { mark: 'arising out of or relating to: (a) Client Data;' }],
            note: 'Definition 7: “Client Data” means “all data, information, and content (including PHI, if any) submitted, uploaded, transmitted, or otherwise made available by or on behalf of Client or its End Users in connection with the Platform Services.” PHI is patient information. Items (b) to (d): the clinic’s breach of use limits or proprietary rights, use outside its rights, third-party software.',
          },
          {
            id: 'fees', title: 'Pays all fees for the whole service term', at: '2.1',
            words: ['Client’s obligation to pay all Fees for the entire Service Term is ', { mark: 'non-cancelable and irrevocable' }, ', and Fees are ', { mark: 'payable regardless of Client’s actual use of the Platform Services' }, ', implementation status, or timing of Client’s internal adoption.'],
            note: 'Ending without cause: not addressed in the general terms.',
          },
          {
            id: 'retrieve', title: 'Retrieves its data within 30 days after the service ends', at: '11.4',
            words: ['Following expiration or termination of a Platform Service, Company will make Client Data ', { mark: 'available to Client for retrieval for thirty (30) days' }, ' (or such other period as may be specified in the applicable Order Form) using Company’s standard data export capabilities and procedures'],
            note: 'The same section: “Company is not obligated to retain Client Data beyond the data availability period described in this Section, except as required by applicable Law or legal hold.” After the 30 days NextGen deletes what remains, except what the law or a legal hold requires; backups may keep it for a limited period (11.5).',
          },
        ],
      },
      {
        title: 'NextGen',
        rows: [
          {
            id: 'cap', title: 'Limits each side’s liability to 12 months of fees', at: '15.2', caps: true,
            words: [{ mark: 'Each Party’s maximum aggregate liability' }, ' for all claims arising out of or relating to this Master Agreement or the Platform Services (whether in contract, tort, strict liability, or otherwise) shall not exceed an amount equal to ', { mark: 'the aggregate of fees paid or owed by Client within the twelve (12) months' }, ' immediately preceding the event giving rise to the claim.'],
            note: 'Definition 18 lists what is outside the cap. Items (a) to (d) of that definition are all breaches by the clinic.',
          },
          {
            title: 'Sets a higher limit for privacy and security claims', at: '15.2', caps: true,
            words: ['Each Party’s maximum aggregate liability for all Privacy/Security Claims shall not exceed ', { mark: 'the greater of (A) two times (2X) the aggregate fees paid by Client in the twelve (12) months' }, ' immediately preceding the first event giving rise to such claims, and ', { mark: '(B) one million dollars (US $1,000,000)' }],
            note: 'Definition 33 covers a party’s breach of its privacy or data security obligations, and goes on to include the BAA.',
          },
          {
            title: 'Bars indirect damages for both sides', at: '15.1', caps: true,
            words: [{ mark: 'Neither Party shall be liable to the other Party' }, ', whether in contract, tort (including negligence), strict liability, or otherwise, for any ', { mark: 'consequential, special, moral, incidental, indirect, reliance, punitive, or exemplary damages' }],
          },
          {
            id: 'ip', title: 'Defends your clinic against intellectual-property claims', at: '16.1',
            words: [{ mark: 'Company will defend Client against any third-party claim' }, ' alleging that the Platform Services, as provided by Company and used by Client in accordance with this Master Agreement and the applicable Order Form, ', { mark: 'infringe or misappropriate a valid U.S. patent, copyright, trademark, or trade secret' }],
            note: 'Section 16.3 excludes claims arising from “(a) Client Data or any content, data, or materials provided by Client or End Users;”. A duty of NextGen to defend the clinic over AI output or patient injury: not addressed in the general terms.',
          },
          {
            id: 'warrant', title: 'Warrants that the services perform as its user materials describe', at: '13.3',
            words: ['Company warrants that, during the applicable Service Term, the Platform Services ', { mark: 'will perform in all material respects in accordance with the applicable User Materials' }, '.'],
            note: 'The only remedy is a reasonable effort to fix it; after 90 days, the clinic may end that service and get back prepaid, unused fees. The clinic must report the problem in writing within 30 days of finding it. Features in limited release, beta or preview: “Such features are provided “as is,” without warranty of any kind, and may be modified or discontinued at any time.” (13.5)',
          },
          {
            title: 'Otherwise provides the services “as is”', at: '14.1', caps: true,
            words: ['The Platform Services and all Company technology are ', { mark: 'provided “as is” and “as available.”' }],
          },
          {
            id: 'training', title: 'Does not train general-purpose models on patient data without written authorization', at: '10.4',
            words: ['Company ', { mark: 'will not use or disclose Client Data that constitutes PHI or personally identifiable information to train or develop general-purpose machine learning or large language models' }, ', except to the extent (a) ', { mark: 'expressly authorized by Client in writing' }, ', and (b) where such Client Data includes PHI, specifically authorized under the applicable BAA and permitted by applicable Law.'],
            note: 'The promise names “general-purpose” models. Training other models, and training on de-identified data, are not addressed in 10.4. 10.4 adds: “For clarity, Company may process Client Data as necessary to provide Assistive Features for Client as part of the Platform Services, consistent with this Master Agreement and the BAA.”',
          },
          {
            title: 'May use Client Data to improve its services', at: '10.2',
            words: ['Company may use Client Data to ', { mark: 'provide, secure, support, maintain, and improve the Platform Services' }],
          },
          {
            id: 'deid', title: 'May de-identify and aggregate Client Data', at: '10.2',
            words: ['Company may ', { mark: 'de-identify and aggregate Client Data to develop analytics, benchmarking, and related capabilities' }, ' for the Platform Services using industry-recognized de-identification techniques, and in accordance with applicable Law.'],
            note: 'The same section: “Company will not identify Client or any individual as the source of any de-identified or aggregated data.”',
          },
          {
            id: 'owns', title: 'Leaves Client Data with the clinic', at: '12.2',
            words: ['As between the Parties, ', { mark: 'Client retains all right, title, and interest in and to Client Data' }, '.'],
          },
          {
            id: 'policies', title: 'Does not widen its use of clinic data through a policy update', at: '17.12',
            words: ['Company will not, through an update to any such policy during a then-current Service Term, materially reduce Client’s purchased support level or ', { mark: 'materially expand Company’s permitted use of Client Data' }, ' beyond what is set forth in this Master Agreement and the applicable Order Form (and, for PHI, the BAA).'],
            note: 'Section 17.5: “This Master Agreement may be amended only by a written agreement signed by authorized representatives of both Parties”, except for posted Online Policies.',
          },
          {
            title: 'May raise fees each year, up to a limit', at: '2.9',
            words: ['by an amount equal to ', { mark: 'the lesser of (a) five percent (5%) or (b) the percentage increase in the U.S. Consumer Price Index' }],
            note: 'With 60 days’ notice. Renewal is at then-current fees unless the Order Form fixes them (2.10).',
          },
          {
            title: 'Either side may end the agreement for a material breach left uncured for 30 days', at: '11.2',
            words: [{ mark: 'Either Party may terminate this Master Agreement or an applicable Order Form for material breach' }, ' by the other Party, provided that the non-breaching Party gives written notice describing the breach in reasonable detail and the breaching Party ', { mark: 'fails to cure such breach within thirty (30) days' }, ' after receipt of such notice'],
            note: 'For undisputed fees that are not paid, the clinic has 15 days, not 30.',
          },
          {
            title: 'Sets Delaware law and Delaware courts', at: '17.17',
            words: ['This Master Agreement will be governed by ', { mark: 'the laws of the State of Delaware' }, ', without regard to its conflict of law principles. Any legal action arising under this Master Agreement will be brought in ', { mark: 'the state or federal courts located in Delaware' }, ', and the Parties consent to personal jurisdiction therein.'],
            note: 'Court, not arbitration.',
          },
        ],
      },
      {
        title: 'The privacy agreement (BAA)',
        rows: [
          {
            id: 'breach', title: 'Reports a breach or a successful security incident within 30 days', at: 'BAA 3.3',
            words: ['Report to Covered Entity any use or disclosure of PHI not permitted under this BAA or the Master Agreement of which Business Associate becomes aware, including ', { mark: 'a Breach of Unsecured PHI' }, ' as required at 45 C.F.R. § 164.410 and ', { mark: 'any Successful Security Incident, within thirty (30) days' }, ' of any Breach or Successful Security Incident.'],
          },
          {
            title: 'May de-identify patient information for any lawful purpose', at: 'BAA 2.3',
            words: ['Business Associate may use PHI for Data Aggregation services or ', { mark: 'to De-Identify the information for any lawful purpose' }, ', in accordance with 45 C.F.R. § 164.514(a)–(c).'],
          },
          {
            id: 'return', title: 'Returns or destroys patient information at the end', at: 'BAA 5.3',
            words: [{ mark: 'shall return to Covered Entity or destroy the PHI' }, ' received by Business Associate on behalf of, Covered Entity.'],
            note: 'The same section: “In the event Business Associate determines that returning or destroying the PHI is infeasible, Business Associate shall continue to extend the protections to such PHI as required by the HIPAA Rules and limit further use and disclosure for so long as Business Associate retains such PHI.”',
          },
          {
            title: 'Controls where it conflicts with the general terms', at: 'General terms 4.1',
            words: ['The BAA shall govern the parties’ respective obligations with respect to PHI and ', { mark: 'shall control in the event of any conflict with this Agreement' }, '.'],
          },
        ],
      },
      {
        title: 'What these terms cover',
        rows: [
          {
            id: 'scope', title: 'Cover the products named in an Order Form', at: 'Opening',
            words: ['This document states the general terms and conditions under which Company will deliver to Client ', { mark: 'the products and services identified in any Order Form executed by the Parties' }, '.'],
            note: '“Company” is not defined in the general terms. Their footer reads “Proprietary Information of NextGen Healthcare, Inc. © 2026 NXGN Management, LLC. All rights reserved.” That footer does not name the contracting party.',
          },
          {
            title: 'Cover AI features in general', at: '10.3',
            words: ['The Platform Services may include features that use ', { mark: 'automation, machine learning, or other assistive technologies (including large language models) (“Assistive Features”)' }],
            note: 'The words “Ambient Assist” are not in the general terms or the BAA. Whether Ambient Assist is a Platform Service under these terms is decided by the clinic’s own Order Form. Check that yours names it.',
          },
        ],
      },
    ],
    note: ['Sources: NextGen’s ', { a: 'General Terms and Conditions', href: TERMS }, ' (footer “August 2026”) and its ', { a: 'Business Associate Agreement', href: BAA }, ' (footer “October 2024”), both saved on 18 December 2026. The BAA names no maker in its text; its tie to NextGen is the nextgen.com address it was downloaded from. A reseller’s NextGen license (California law) and these general terms (Delaware) are two different routes; which one a clinic is under is not shown.'],
  },
  trials: {
    studies: [
      {
        id: 'nextgen-trials', name: 'No independent study found', about: 'Searched on 18 December 2026',
        says: [{ text: 'On 18 December 2026 we searched PubMed, Europe PMC (which includes medRxiv preprints), and ClinicalTrials.gov, and ran one web search limited to the sites of JAMA Network, NEJM AI and JAMIA. We looked for NextGen Ambient Assist, NextGen ambient and NextGen Healthcare, and found no study. HIT Consultant (28 November 2023) reported that Nabla’s technology “powers” it. A Nabla blog post (5 June 2024) says Nabla “has been integrated with” it since October 2023. A 2025 trial of Nabla’s own scribe is not a study of NextGen’s product. The only NextGen figures we found are the maker’s own, in an undated case study and a press release of 24 June 2024. We read all four on 18 December 2026.' }],
        quiet: 'We found no 2026 source that confirms NextGen Ambient Assist still runs on Nabla’s engine. Studies of Nabla’s own scribe are not counted here. PubMed and ClinicalTrials.gov were searched again on 31 December 2026, and neither holds a study that names it. One preprint on Research Square that lists the product was not read.',
      },
    ],
  },
  data: {
    point: 'The BAA governs patient information. The general terms add a training promise that names “general-purpose” models only.',
    sides: [
      {
        id: 'data-a', title: 'While it identifies a patient',
        rows: [
          { dt: 'What NextGen may do with it', dd: '“Business Associate may use or disclose PHI as necessary to perform the Services for, or on behalf of Covered Entity, as set forth in this BAA or in the Master Agreement between the Parties.”', at: 'BAA 2.1' },
          { dt: 'Training AI', dd: 'No training of “general-purpose machine learning or large language models” on it unless the clinic authorizes that in writing and the BAA permits it.', at: 'General terms 10.4' },
          { dt: 'When the contract ends', dd: 'Thirty days to retrieve data. NextGen then deletes it, except what the law or a legal hold requires; backups may keep it for a limited period. The terms give no date for the deletion. The BAA’s return or destroy applies to patient information, with protections kept where that is infeasible.', at: 'General terms 11.4, 11.5; BAA 5.3' },
        ],
      },
      {
        id: 'data-b', title: 'Once the identity is removed',
        rows: [
          { dt: 'What NextGen may do with it', dd: 'The general terms allow analytics and benchmarking “for the Platform Services”; the BAA allows de-identifying “for any lawful purpose”.', at: 'General terms 10.2; BAA 2.3' },
          { dt: 'What protects it', dd: 'NextGen “will not identify Client or any individual as the source”. Sale of data, and training on de-identified data: neither document addresses them.', at: 'General terms 10.2' },
        ],
      },
    ],
    note: ['Order of precedence: “(a) any BAA, but only with respect to the subject matter addressed therein (for example, PHI); (b) an applicable Order Form”, then schedules, then the general terms (17.18). Sources: the two documents named above.'],
  },
  missing: {
    looked: ['In the general terms or the BAA, the words “Ambient Assist”', 'A definition of “Company”, the party the terms bind', 'Recording, audio or consent to record', 'A right to end the agreement without cause', 'A duty of NextGen to defend the clinic over AI output or patient injury'],
    ask: ['The Order Form that names Ambient Assist', 'The Information Security Program and Online Policies the terms link to', 'The third-party terms at www.nextgen.com/thirdpartyagreements'],
  },
};
