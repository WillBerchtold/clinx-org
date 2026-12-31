/**
 * athenaAmbient's label. No contract we saved names athenaAmbient. The quotations are from two public copies
 * of athenahealth's Master Services Agreement, in the board packets of Gunnison County, Colorado, and
 * Johnston County, North Carolina, and from athenahealth's athenaOne service description, which names the
 * product. Every row says which copy it quotes. Where the two copies differ, the label shows both.
 */
import type { Label } from './types';

const GUNNISON = 'https://www.gunnisoncounty.org/ArchiveCenter/ViewFile/Item/9567';
const JOHNSTON = 'https://www.johnstonnc.com/files/board/November18_RegularAgenda.pdf';
const DESCRIPTION = 'https://www.athenahealth.com/sites/default/files/media_docs/athenaOne-Service-Description.pdf';

export const ATHENAAMBIENT: Label = {
  slug: 'athenaambient',
  name: 'athenaAmbient',
  title: 'athenaAmbient: what athenahealth’s agreement says in two county board packets',
  kind: 'AI note-taker',
  maker: 'athenahealth, Inc.',
  limit: 'Limit on liability in two counties’ copies of athenahealth’s agreement: 12 months of fees.',
  terms: 'Two county board packets, 2024 and 2025',
  read: '17 December 2026',
  description: 'What two public county copies of athenahealth’s services agreement, and its service description for athenaAmbient, ask of a clinic and promise back.',
  href: GUNNISON,
  source: 'athenahealth Master Services Agreement, Gunnison County copy',
  why: 'No saved contract names athenaAmbient; the service description that names it binds through a services agreement, and the two public county copies of that agreement differ on the cap, the law and termination.',
  head: {
    lead: { figure: '12 months of fees', href: '#cap-g', say: 'The two public county copies differ. Gunnison: both sides. Johnston: athenahealth only, doubled for a confidentiality breach or a breach of the privacy agreement (BAA) that results in a breach of unsecured patient information.' },
    beside: { title: 'De-identified information belongs to athenahealth', href: '#deid', say: 'De-identified information athenahealth makes from your patients’ records belongs to athenahealth, in both copies.' },
    found: [
      { figure: 'No study found', say: 'We found no trial or published study of athenaAmbient.', href: '#trials' },
    ],
  },
  record: {
    read: [
      { doc: 'Master Services Agreement, Gunnison County copy (form MSA.2023.1)', on: '2026-12-17' },
      { doc: 'Master Services Agreement, Johnston County copy', on: '2026-12-17' },
      { doc: 'athenaOne Base Service Description, published 9 December 2026', on: '2026-12-17' },
      { doc: 'Master Services Agreement Third Party Terms (footer “2025.v1”)', on: '2026-12-18' },
    ],
    notified: '2026-12-23',
    rechecked: '2026-12-18',
    log: [
      { on: '2026-12-31', say: 'Added: the tool is not on FDA’s list of medical devices that use AI, dated 9 December 2026. PubMed and ClinicalTrials.gov were searched again, this time for “Ambient Notes” too.' },
      { on: '2026-12-22', say: 'Read again. The BAA reads the same in the two county copies. The two proposals name different service descriptions, and we have read only the Base one. Two of our web searches did use the name “Ambient Notes”. Added: athenahealth may use or disclose de-identified data as the law permits, and the opening words of Exhibit A 7.' },
      { on: '2026-12-22', say: 'Added how many health centers named athenahealth for their record system in their 2025 report to HRSA.' },
      { on: '2026-12-18', say: 'Third-party terms read; they name neither athenaAmbient nor Ambient Notes. Added a dated trials search.' },
    ],
  },
  party: 'Your clinic',
  by: 'athenahealth',
  user: [
    { say: 'Get all disclosures and consents before starting an athenaAmbient recording', at: 'Service description 4.2', href: '#sd-consent' },
    { say: 'License Client Data to athenahealth, perpetually, to create athenahealth property; Client Data as defined excludes patient information', at: 'Sections 1 and 6, both', href: '#license' },
    { say: 'Take responsibility for treatment, “including responsibility for personal injury or loss of life”', at: '7(e), both', href: '#treat' },
  ],
  makes: [
    { say: 'Report a breach of unsecured patient information without unreasonable delay; no number of days', at: 'Exhibit A 2(e), both', href: '#breach' },
    { say: 'Return or destroy patient information at the end where feasible, except its business records and databases', at: 'Exhibit A 5, both', href: '#return' },
    { say: 'Treat all patient information as the clinic’s sole property', at: 'Exhibit A 8, both', href: '#owns' },
  ],
  ask: { say: 'Does our order include athenaAmbient, and which liability terms will we sign: a cap on both sides, or a cap on athenahealth only that doubles for patient-data breaches?', at: '8(g), both copies; Service description 4.2', href: '#cap-g' },
  contract: {
    groups: [
      {
        title: 'Your clinic',
        rows: [
          {
            id: 'sd-consent', title: 'Gets all disclosures and consents before an athenaAmbient recording starts', at: 'Service description 4.2, Consents',
            words: ['You are ', { mark: 'solely responsible for obtaining and providing all necessary and appropriate disclosures, authorizations and consents' }, ' (patient, parental or otherwise) and acknowledgments ', { mark: 'prior to starting an athenaAmbient recording' }, '.'],
          },
          {
            id: 'license', title: 'Licenses Client Data to athenahealth, perpetually', at: 'Both copies, 6',
            words: ['Client hereby grants to Athena a fully-paid up, worldwide, sub-licensable, ', { mark: 'perpetual, right and license to Client Data' }, ' for the purpose of ', { mark: 'creating Athena Property' }, '.'],
            note: 'Section 1 of both copies: “Client Data includes Client’s Confidential Information but does not include Client PHI.” PHI is patient information.',
          },
          {
            id: 'treat', title: 'Takes responsibility for treatment', at: 'Both copies, 7(e)',
            words: ['Client is ', { mark: 'responsible and liable for the treatment of patients' }, ' whom Client and its personnel treat in the course of accessing or using athenaOne Services, ', { mark: 'including responsibility for personal injury or loss of life' }, '.'],
            note: 'This is responsibility, not a promise to defend athenahealth. Third-party claims: not addressed in either county copy of the Master Services Agreement.',
          },
          {
            id: 'verify', title: 'Verifies the information entered into athenaOne', at: 'Both copies, 7(e)',
            words: ['Client shall verify and is ', { mark: 'solely responsible for the accuracy, completeness, and appropriateness' }, ' of all information entered into or selected in athenaOne or the Third Party Items by it and its Authorized Users.'],
            note: 'The service description says athenaAmbient notes “can be reviewed within the athenaOne mobile app or the athenaOne desktop application and edited prior to finalizing to ensure accuracy and completeness”. It describes review as possible; it does not say it is required.',
          },
        ],
      },
      {
        title: 'athenahealth',
        rows: [
          {
            id: 'cap-g', title: 'Gunnison: limits each side’s liability to 12 months of fees', at: 'Gunnison 8(g)',
            words: [{ cut: 'Except with respect to fees and other charges properly due and payable by Client to Athena, ', gap: '… ' }, { mark: 'each Party’s cumulative, aggregate liability' }, { cut: ' in connection with or arising in any way or in any degree from this Agreement, from the athenaOne Services, or otherwise from the acts or omissions of either Party', gap: ' …' }, ' will not exceed ', { mark: 'the total amount paid' }, ' (or, with respect to Client’s liability to Athena, the total amount paid and due and payable) by Client to Athena ', { mark: 'in the 12 months before such claim arose' }, '.'],
          },
          {
            id: 'cap-j', title: 'Johnston: limits athenahealth’s liability only, doubled for some confidentiality and patient-data breaches', at: 'Johnston 8(g)',
            words: [{ mark: 'Athena’s cumulative, aggregate liability' }, { cut: ' in connection with or arising in any way or in any degree from this Agreement, from athenaOne Services, or otherwise from the acts or omissions of Athena', gap: ' …' }, ' will not exceed the total amount paid by Client to Athena in the 12 months before such claim arose; provided, however, such limit shall be ', { mark: 'increased to 2 times the total amount paid' }, ' by Client to Athena in the 12 months before such claim arose for damages arising out of Athena’s (w) breach of the confidentiality obligations contained in Section 5 of this Agreement; and (x) breach of the Business Associate Agreement attached hereto as Exhibit A that ', { mark: 'results in a Breach of Unsecured PHI' }],
            note: 'In Johnston’s copy, indirect damages are barred for athenahealth only.',
          },
          {
            title: 'Limits damages measured by the cost of medical services or the value of claims', at: 'Both copies, 8(g)',
            words: ['if damages are measured by the cost of medical services provided or the dollar value of claims submitted, Athena’s liability for such damages ', { mark: 'will not exceed the service fees attributable to such services or claims' }, '.'],
          },
          {
            id: 'deid', title: 'Owns the de-identified information it creates', at: 'Both copies, Exhibit A 4(a)(v)',
            words: [{ mark: 'All de-identified information created by Athena' }, ' in compliance with the Agreement ', { mark: 'will belong exclusively to Athena' }, ', provided that Client will not hereby be prevented from itself creating and using its own de-identified information.'],
          },
          {
            id: 'breach', title: 'Reports a breach without unreasonable delay', at: 'Both copies, Exhibit A 2(e)',
            words: ['Such notification shall be made ', { mark: 'without unreasonable delay following the date of discovery' }, ' to enable Client to comply with the Breach disclosure requirements under the HITECH Act.'],
            note: 'No number of days.',
          },
          {
            id: 'return', title: 'Returns or destroys patient information at the end, where feasible', at: 'Both copies, Exhibit A 5',
            words: ['Upon termination of the Agreement, ', { mark: 'to the extent feasible, Athena shall return or destroy' }, ', or, to the extent return or destruction is infeasible, continue to extend protections to and limit the use and disclosure of, Client PHI'],
            note: 'The same article says it is “not feasible” for athenahealth to return or destroy its business records and transaction databases.',
          },
          {
            title: 'Keeps its business records, even where they contain patient information', at: 'Both copies, Exhibit A 7',
            words: ['Subject to the other requirements and limitations of this Exhibit A, the business records of Athena and all other records, electronic or otherwise, created or maintained by Athena in performance of the Agreement ', { mark: 'will be and remain the property of Athena, even though they may reflect or contain Client PHI' }, '.'],
          },
          {
            id: 'owns', title: 'Treats all patient information as the clinic’s property', at: 'Both copies, Exhibit A 8',
            words: ['As between the Parties, ', { mark: 'all Client PHI shall at all times be and remain the sole and exclusive property of Client' }, '.'],
          },
          {
            id: 'warrant', title: 'Does not warrant that its property will be error-free', at: 'Both copies, 8(d)',
            words: ['Athena ', { mark: 'does not warrant that Athena Property will be error-free' }, ' or will be provided (or available) without interruption or meet Client’s business or operational needs.'],
            note: 'Johnston’s copy only adds, in 8(a): “Athena will provide the athenaOne Services in substantial conformance with the Service Descriptions”.',
          },
          {
            title: 'Makes no promise that the consents athenaAmbient shows satisfy the law', at: 'Service description 4.2, Consents',
            words: ['athenahealth ', { mark: 'makes no representations or warranties' }, ' that any consents, acknowledgments or disclosures surfaced in the athenaAmbient interface satisfies your obligations under any Applicable Law'],
          },
          {
            title: 'Renews the agreement each year unless it is ended', at: 'Both copies, 3(a)',
            words: ['This Agreement will have a term of one year from the Effective Date and will ', { mark: 'automatically extend for additional consecutive one-year terms' }, ' unless terminated as set forth below.'],
          },
          {
            id: 'end-g', title: 'Gunnison: may end the agreement on 180 days’ notice', at: 'Gunnison 3(b)',
            words: ['Athena may terminate this Agreement or any athenaOne Services at any time, ', { mark: 'with or without cause' }, ', by providing Client with ', { mark: 'no less than 180 days’ Notice' }, '.'],
            note: 'In Gunnison’s copy the client may end it at any time on notice.',
          },
          {
            id: 'end-j', title: 'Johnston: either side may end the agreement on 90 days’ notice', at: 'Johnston 3(b)',
            words: [{ mark: 'Either Party' }, ' may terminate this Agreement or any athenaOne Services at any time, with or without cause, by providing the other Party with ', { mark: 'no less than 90 days’ Notice' }, '.'],
          },
          {
            title: 'Johnston: answers for data errors it causes', at: 'Johnston 7(e)',
            words: ['Athena shall be ', { mark: 'responsible for any inaccuracy in, or corruption of, the Client Data' }, ' transmitted or processed by or through the athenaOne Services, ', { mark: 'solely to the extent' }, ' any such inaccuracy or corruption is caused by Athena or its personnel.'],
            note: 'Not present in Gunnison’s copy.',
          },
          {
            title: 'Gunnison: gives the client a copy of its data at the end', at: 'Gunnison 3(g)',
            words: ['Upon termination of this Agreement, Athena shall ', { mark: 'provide Client with a copy of its data' }, ' in the format typically provided by Athena to its clients, as described in the applicable Service Description.'],
            note: 'Not present in Johnston’s copy.',
          },
          {
            title: 'Gunnison: sets Delaware law', at: 'Gunnison 12',
            words: ['This Agreement and any Dispute will be governed exclusively by, construed and enforced in accordance with ', { mark: 'the laws of the state of Delaware' }],
            note: 'Johnston’s copy says “the Commonwealth of Massachusetts”. Both send disputes first to non-binding mediation, then to court, and both waive a jury trial. No arbitration in either.',
          },
        ],
      },
      {
        title: 'The service description that names athenaAmbient',
        rows: [
          {
            id: 'sd-binds', title: 'Binds clients that sign a services agreement', at: 'Service description, introduction',
            words: ['The remainder of this document is referred to as a “Service Description” in the athenahealth services agreement and is ', { mark: 'legally binding on clients that sign an athenahealth services agreement' }, ' that includes all the athenaOne Base services.'],
          },
          {
            id: 'sd-names', title: 'Describes athenaAmbient', at: 'Service description 4.2',
            words: ['athenaAmbient is athenahealth’s ', { mark: 'embedded ambient solution' }, ' and is only available as a general release feature for Primary Care.'],
          },
        ],
      },
    ],
    note: ['Sources: rows marked Gunnison quote the Master Services Agreement (form “MSA.2023.1”) in ', { a: 'Gunnison County, Colorado’s board packet', href: GUNNISON }, ' (agenda of 21 October 2025). Rows marked Johnston quote the same form in ', { a: 'Johnston County, North Carolina’s board packet', href: JOHNSTON }, ' (meeting of 18 November 2024). Rows marked Service description quote athenahealth’s ', { a: 'athenaOne Base Service Description', href: DESCRIPTION }, ' (published 9 December 2026). Neither county copy names athenaAmbient. In both packets the signature blocks are blank in the text layer; whether either was signed is not shown.'],
  },
  trials: {
    studies: [
      {
        id: 'athenaambient-trials', name: 'No independent study found', about: 'Searched on 18 December 2026',
        says: [{ text: 'On 18 December 2026 we searched PubMed, Europe PMC (which includes medRxiv preprints), and ClinicalTrials.gov, and ran one web search limited to the sites of JAMA Network, NEJM AI and JAMIA. We looked for athenaAmbient, athenaOne and athenahealth ambient notes, and found no study. The only figures we found are athenahealth’s own. One is nearly six minutes saved per visit, reported without a method by HIT Consultant, a trade news site, on 13 August 2026 (read 18 December 2026). The other is on its product page for “Ambient Notes”, a name the page uses instead of athenaAmbient: 90% “report a meaningful reduction in burnout”, 86% “say they can give patients full attention” and 74% “report spending less time documenting”, each “Based on an athenahealth Ambient Notes customer survey, Feb–Mar 2026 (n=153)”, and, on an orthopedics card with no source, 3.6 “Minutes saved per encounter”. The page adds: “Individual customer results may vary.”' }],
        quiet: 'athenahealth’s website refuses automated reading, so its own case studies are not described here. PubMed and ClinicalTrials.gov, searched again on 31 December 2026 for athenaAmbient and for “Ambient Notes” with athenahealth: no results.',
      },
    ],
  },
  data: {
    point: 'Exhibit A, the BAA, reads the same in the two copies; only the form number at the foot of one page differs.',
    sides: [
      {
        id: 'data-a', title: 'While it identifies a patient',
        rows: [
          { dt: 'What athenahealth may do with it', dd: '“Use and disclosure of Client PHI is governed by the terms of Exhibit A.”', at: 'Section 1, both copies' },
          { dt: 'What protects it', dd: 'Exhibit A, the BAA. “Client owns Client Data and Client PHI.”', at: 'Section 1; Exhibit A 8, both copies' },
          { dt: 'When the contract ends', dd: 'Return or destroy “to the extent feasible”; business records and databases “not feasible”.', at: 'Exhibit A 5, both copies' },
        ],
      },
      {
        id: 'data-b', title: 'Once the identity is removed',
        rows: [
          { dt: 'What athenahealth may do with it', dd: 'Use or disclose it “as permitted by Applicable Law”. It “will belong exclusively to Athena”. Client may still make its own de-identified data.', at: 'Exhibit A 4(a)(v), both copies' },
          { dt: 'What protects it', dd: 'Not addressed in either county copy or in the service description, 4.2, including any use for training AI or sale of the data.' },
        ],
      },
    ],
    note: ['Gunnison’s proposal names the athenaOne Enhanced Service Description. Johnston’s names the Base one, which we quote in its December 2026 version. Neither shows whether the county bought athenaAmbient. Sources: the two county copies and the service description named above.'],
  },
  missing: {
    looked: ['In either county copy, the word “ambient”', 'In either county copy, an indemnity clause', 'A number of days for reporting a breach', 'Whether either county signed, or bought athenaAmbient'],
    ask: ['Its third-party terms, which the agreement keeps on a web page', 'Exhibit B (Security Standards) of the agreement', 'The Enhanced Service Description, if that is the one your proposal names'],
  },
};
