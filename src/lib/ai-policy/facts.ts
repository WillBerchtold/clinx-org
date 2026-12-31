/** Every fact on the page "Your first AI policy", once each, with its source, the day it was read and an ID. */
import type { Fact } from './types';

const READ = '2026-12-17';
const cfr = (title: number, section: string): string => `https://www.ecfr.gov/current/title-${title}/section-${section}`;
const NABLA = 'https://www.nabla.com/docs/terms';
const FREED = 'https://help.getfreed.ai/en/articles/9879697-platform-terms-of-use';
const HEIDI = 'https://www.heidihealth.com/en-us/legal/heidi-scribe-terms-of-use';
const SUKI = 'https://www.suki.ai/terms-of-service/';
const TX149 = 'https://capitol.texas.gov/tlodocs/89R/billtext/html/HB00149F.htm';
const TX1188 = 'https://capitol.texas.gov/tlodocs/89R/billtext/html/SB01188F.htm';
const RI = 'https://webserver.rilegislature.gov/Statutes/TITLE23/23-108/23-108-3.htm';
const UTAH = 'https://le.utah.gov/xcode/Title13/Chapter77/13-77-S103.html';
/** "Read" in every entry is the day we opened the source and compared the words. */
const law = (f: Omit<Fact, 'kind' | 'read'>): Fact => ({ kind: 'law', read: READ, ...f });
const term = (f: Omit<Fact, 'kind' | 'read'>): Fact => ({ kind: 'contract', read: READ, ...f });

const ALL: readonly Fact[] = [
  /* ---------- Law ---------- */
  law({
    id: 'L1', who: 'Federal', cite: '45 CFR 164.530(i)(1)', href: cfr(45, '164.530'),
    say: 'HIPAA asks a covered clinic for written policies on patient information, sized to the clinic.',
    words: 'A covered entity must implement policies and procedures with respect to protected health information … The policies and procedures must be reasonably designed, taking into account the size and the type of activities that relate to protected health information undertaken by a covered entity, to ensure such compliance.',
  }),
  law({
    id: 'L2', who: 'Federal', cite: '45 CFR 164.308(a)(1)(ii)(A)', href: cfr(45, '164.308'),
    say: 'A covered clinic assesses the risks to its electronic patient information. A new tool that handles it is part of that.',
    words: 'Conduct an accurate and thorough assessment of the potential risks and vulnerabilities to the confidentiality, integrity, and availability of electronic protected health information held by the covered entity or business associate.',
    note: 'The text does not mention AI. That a new tool belongs in the assessment is our reading.',
  }),
  law({
    id: 'L3', who: 'Federal', cite: '45 CFR 164.504(e)(2)(ii)(D)', href: cfr(45, '164.504'),
    say: 'If an update sends patient information to another company, your vendor has to hold that company to the same limits.',
    words: 'ensure that any subcontractors that create, receive, maintain, or transmit protected health information on behalf of the business associate agree to the same restrictions and conditions that apply to the business associate with respect to such information',
    note: 'This is a term the clinic’s agreement with its vendor has to contain. It makes no exception for a feature that arrives in an update.',
  }),
  law({
    id: 'L4', who: 'Federal', cite: '45 CFR 164.502(a)', href: cfr(45, '164.502'),
    say: 'Patient information may be used or shared only in the ways HIPAA allows.',
    words: 'A covered entity or business associate may not use or disclose protected health information, except as permitted or required by this subpart or by subpart C of part 160 of this subchapter.',
    note: 'A rule in force from 19 January 2027 (91 FR 74848) changes other parts of this section. It does not change the words quoted here.',
  }),
  law({
    id: 'L5', who: 'Federal', cite: '45 CFR 164.502(e)(1)(i)', href: cfr(45, '164.502'),
    say: 'A vendor may hold it once the clinic has a promise that it will be protected. In practice that is a signed BAA, short for business associate agreement.',
    words: 'A covered entity may disclose protected health information to a business associate and may allow a business associate to create, receive, maintain, or transmit protected health information on its behalf, if the covered entity obtains satisfactory assurance that the business associate will appropriately safeguard the information.',
  }),
  law({
    id: 'L6', who: 'Federal', cite: '45 CFR 164.502(b)', href: cfr(45, '164.502'),
    say: 'Many uses are also held to the minimum needed for the task.',
    words: 'must make reasonable efforts to limit protected health information to the minimum necessary to accomplish the intended purpose of the use, disclosure, or request',
    note: 'The section lists exceptions. One is sharing with another health care provider for treatment.',
  }),
  law({
    id: 'L7', who: 'Federal', cite: '45 CFR 164.404(a)(2) and (b)', href: cfr(45, '164.404'),
    say: 'Patients are told of a breach without unreasonable delay, within 60 days of its discovery. The clock can start when anyone on staff knows, or would have known with reasonable care.',
    words: 'A covered entity shall be deemed to have knowledge of a breach if such breach is known, or by exercising reasonable diligence would have been known, to any person, other than the person committing the breach, who is a workforce member or agent of the covered entity … without unreasonable delay and in no case later than 60 calendar days after discovery of a breach',
    note: 'The rule covers breaches of “unsecured” patient information. Section 164.412 allows a delay when law enforcement asks.',
  }),
  law({
    id: 'L8', who: 'Federal', cite: '45 CFR 164.308(a)(6)(i)', href: cfr(45, '164.308'),
    say: 'A covered clinic has a procedure for security incidents.',
    words: 'Implement policies and procedures to address security incidents.',
  }),
  law({
    id: 'L9', who: 'Federal', cite: '45 CFR 164.530(f)', href: cfr(45, '164.530'),
    say: 'It limits the harm it knows about when patient information is misused, by the clinic or by its vendor.',
    words: 'A covered entity must mitigate, to the extent practicable, any harmful effect that is known to the covered entity of a use or disclosure of protected health information in violation of its policies and procedures or the requirements of this subpart by the covered entity or its business associate.',
  }),
  law({
    id: 'L10', who: 'Federal', cite: '21 CFR 803.3(d) and 803.30(a)', href: cfr(21, '803.30'),
    say: 'Hospitals, surgery centers and some outpatient facilities report deaths and serious injuries linked to a medical device within 10 work days. A physician’s office is not in that group.',
    words: 'Device user facility means a hospital, ambulatory surgical facility, nursing home, outpatient diagnostic facility, or outpatient treatment facility as defined in this section, which is not a physician’s office, as defined in this section. … as soon as practicable but no more than 10 work days after the day that you become aware of information, from any source, that reasonably suggests that a device has or may have caused or contributed to the death of a patient of your facility',
    note: 'This matters only for an AI tool that is a medical device.',
  }),
  law({
    id: 'L11', who: 'Federal', cite: '45 CFR 164.504(e)(2)(ii)', href: cfr(45, '164.504'),
    say: 'The BAA says the vendor will stay within the contract, use safeguards, report misuse and breaches, and return or destroy the information at the end if that is feasible. The required list does not mention AI training, limits on what the vendor owes, or how well a tool works.',
    words: 'Not use or further disclose the information other than as permitted or required by the contract or as required by law … Use appropriate safeguards … Report to the covered entity any use or disclosure of the information not provided for by its contract of which it becomes aware, including breaches of unsecured protected health information as required by § 164.410 … At termination of the contract, if feasible, return or destroy all protected health information',
  }),
  law({
    id: 'L12', who: 'Rhode Island', cite: 'Gen. Laws 23-108-3', href: RI, from: '2026-06-22',
    say: 'Providers and facilities that use AI to document visits tell patients so. The text asks for no consent and gives no right to opt out.',
    words: 'Any and all healthcare providers and healthcare facilities that employ artificial intelligence (“AI”) to document in-person or telehealth visits shall notify patients of the use of AI for that sole purpose',
  }),
  law({
    id: 'L13', who: 'Texas', cite: 'Bus. & Com. Code 552.051(f)', href: TX149, from: '2026-01-01',
    say: 'A provider discloses AI used in relation to care by the day the service is first given. We think this may cover a note-taker, though the notice it calls for is that the patient is “interacting” with AI. No ruling we read says so.',
    words: 'If an artificial intelligence system is used in relation to health care service or treatment, the provider of the service or treatment shall provide the disclosure under Subsection (b) to the recipient of the service or treatment or the recipient’s personal representative not later than the date the service or treatment is first provided, except in the case of emergency, in which case the provider shall provide the required disclosure as soon as reasonably possible.',
    note: 'The law does not name note-takers. No court ruling or attorney general guidance we have read addresses the point.',
  }),
  law({
    id: 'L14', who: 'Utah', cite: 'Utah Code 13-77-103(2) and (3)(a)', href: UTAH, from: '2025-05-07',
    say: 'People in licensed occupations say so out loud at the start when a patient is “interacting” with generative AI in a high-risk way. Collecting health data counts as high-risk.',
    words: 'prominently disclose when an individual receiving services is interacting with generative artificial intelligence in the provision of regulated services if the use of generative artificial intelligence constitutes a high-risk artificial intelligence interaction … verbally at the start of a verbal interaction',
    note: 'Passed as section 13-75-103 in SB 226 (2025) and renumbered 13-77-103 in the Utah Code. The chapter defines generative AI as designed to “simulate human conversation”. Whether a tool that only listens fits is not settled.',
    recheck: { by: '2027-07-01', why: 'Chapter 77 takes its definition of AI from 13-72-101, and Utah Code 63I-2-213(2) repeals chapter 72 on 1 July 2027.' },
  }),
  law({
    id: 'L15', who: 'Federal', cite: '18 U.S.C. 2511(2)(d)', href: 'https://www.govinfo.gov/content/pkg/USCODE-2023-title18/html/USCODE-2023-title18-partI-chap119-sec2511.htm',
    say: 'Under the federal recording law, one person in the conversation agreeing is enough, unless the recording is made to commit a crime or a wrong that can be sued over.',
    words: 'where such person is a party to the communication or where one of the parties to the communication has given prior consent to such interception unless such communication is intercepted for the purpose of committing any criminal or tortious act',
    note: 'Read in the 2023 edition of the United States Code.',
  }),
  law({
    id: 'L16', who: 'Washington', cite: 'RCW 9.73.030(1)(b) and (3)', href: 'https://app.leg.wa.gov/RCW/default.aspx?cite=9.73.030',
    say: 'Recording a private conversation takes the consent of everyone in it. A clear announcement to all of them counts as consent, and the announcement itself is recorded too.',
    words: 'without first obtaining the consent of all the persons engaged in the conversation … consent shall be considered obtained whenever one party has announced to all other parties engaged in the communication or conversation, in any reasonably effective manner, that such communication or conversation is about to be recorded or transmitted: PROVIDED, That if the conversation is to be recorded that said announcement shall also be recorded',
  }),
  law({
    id: 'L17', who: 'Colorado', cite: 'C.R.S. 12-245-224.5(4)(a)', href: 'https://leg.colorado.gov/bills/HB26-1195', from: '2026-08-12',
    say: 'Before AI records or transcribes a psychotherapy session, the client is told in writing and agrees in writing. Saying no cannot cost the client care.',
    words: 'is informed in advance in writing … consents in writing to the use of the artificial intelligence system … shall not be used as a basis to deny psychotherapy services',
    note: 'Added by HB26-1195, 2026 session laws chapter 358. The act prints these words in capital letters.',
  }),
  law({
    id: 'L30', who: 'California', cite: 'Penal Code 632(a) and (c)', href: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PEN&sectionNum=632',
    say: 'Recording a confidential conversation takes the consent of everyone in it. The law covers talk in person and by phone.',
    words: 'without the consent of all parties to a confidential communication, uses an electronic amplifying or recording device to eavesdrop upon or record the confidential communication … “confidential communication” means any communication carried on in circumstances as may reasonably indicate that any party to the communication desires it to be confined to the parties thereto, but excludes a communication made in a public gathering or in any legislative, judicial, executive, or administrative proceeding open to the public, or in any other circumstance in which the parties to the communication may reasonably expect that the communication may be overheard or recorded',
    note: 'A crime, with a fine or jail. The recording suits on this page are civil ones. The section does not mention clinics or AI.',
  }),
  law({
    id: 'L18', who: 'Rhode Island', cite: 'Gen. Laws 23-108-3, review', href: RI, from: '2026-06-22',
    say: 'The same providers check the AI’s note for accuracy after the visit.',
    words: 'review the AI-generated documentation for accuracy after the visit',
  }),
  law({
    id: 'L19', who: 'Texas', cite: 'Health & Safety Code 183.005(a)(3)', href: TX1188, from: '2025-09-01',
    say: 'A practitioner who uses AI to help diagnose reviews all the records it creates, to Texas Medical Board standards.',
    words: 'the practitioner reviews all records created with artificial intelligence in a manner that is consistent with medical records standards developed by the Texas Medical Board',
    note: 'This is about AI used for diagnosis. It does not name note-taking.',
  }),
  law({
    id: 'L20', who: 'Federal', cite: '45 CFR 164.316(b)(2)(i)', href: cfr(45, '164.316'),
    say: 'HIPAA security policies are kept for six years. That is the policy itself. It says nothing about recordings of visits.',
    words: 'Retain the documentation required by paragraph (b)(1) of this section for 6 years from the date of its creation or the date when it last was in effect, whichever is later.',
  }),
  law({
    id: 'L21', who: 'Texas', cite: 'Bus. & Com. Code 552.051(c) and (d)', href: TX149, from: '2026-01-01',
    say: 'The notice about AI is clear, easy to see and in plain language. It is given even where the AI would be obvious.',
    words: 'regardless of whether it would be obvious to a reasonable consumer that the consumer is interacting with an artificial intelligence system … must be clear and conspicuous … must be written in plain language',
    note: 'A chat or phone tool for patients fits the words “used in relation to health care service” at least as well as a note-taker does. That is our reading.',
  }),
  law({
    id: 'L22', who: 'Utah', cite: 'Utah Code 13-77-103(3)(b)', href: UTAH, from: '2025-05-07',
    say: 'Where Utah’s rule for licensed occupations applies to a written exchange, the notice comes in writing before it starts.',
    words: 'in writing before the start of a written interaction',
    recheck: { by: '2027-07-01', why: 'Chapter 77 takes its definition of AI from 13-72-101, and Utah Code 63I-2-213(2) repeals chapter 72 on 1 July 2027.' },
  }),
  law({
    id: 'L31', who: 'California', cite: 'Health & Safety Code 1339.75', href: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=HSC&sectionNum=1339.75', from: '2025-01-01',
    say: 'A message about a patient’s health that generative AI wrote says so, and says how to reach a person. This does not apply once a licensed or certified provider has read and reviewed it. Scheduling and billing are left out.',
    words: 'A disclaimer that indicates to the patient that the communication was generated by generative artificial intelligence. … Clear instructions describing how a patient may contact a human health care provider, employee of the health facility, clinic, physician’s office, or office of a group provider, or other appropriate person. … If a communication is generated by generative artificial intelligence and read and reviewed by a human licensed or certified health care provider, the requirements of subdivision (a) do not apply. … This information does not include administrative matters, including, but not limited to, appointment scheduling, billing, or other clerical or business matters.',
    note: 'It names health facilities, clinics, physician’s offices and group practices. For phone calls, the notice is spoken at the start and at the end.',
  }),
  law({
    id: 'L23', who: 'Federal', cite: '45 CFR 92.210(b) and (c)', href: cfr(45, '92.210'),
    say: 'If the clinic takes federal health funds, it makes reasonable efforts to find care decision tools that use race, color, national origin, sex, age or disability, and to lower the risk of discrimination from them.',
    words: 'A covered entity has an ongoing duty to make reasonable efforts to identify uses of patient care decision support tools in its health programs or activities that employ input variables or factors that measure race, color, national origin, sex, age, or disability. … must make reasonable efforts to mitigate the risk of discrimination resulting from the tool’s use in its health programs or activities',
    note: 'Section 92.4 defines these as tools used “to support clinical decision-making”. Neither section mentions note-takers.',
  }),
  law({
    id: 'L24', who: 'Texas', cite: 'Health & Safety Code 183.005(b)', href: TX1188, from: '2025-09-01',
    say: 'A practitioner who uses AI to help diagnose tells the patients. The section does not say when.',
    words: 'A health care practitioner who uses artificial intelligence for diagnostic purposes as described by Subsection (a) must disclose the practitioner’s use of that technology to the practitioner’s patients.',
  }),
  law({
    id: 'L25', who: 'Federal', cite: '91 FR 67916', href: 'https://www.federalregister.gov/d/2026-21943', from: '2026-12-28',
    say: 'Certified health record software no longer has to show users the facts behind its predictive tools. A clinic that wants them will have to ask.',
    words: 'reduces the scope of the “decision support interventions” certification criterion to fully remove the super intelligence “model card” requirements in § 170.315(b)(11)(iv) for source attribute support',
    note: 'The rule writes “super intelligence” for AI. It does not stop a vendor from sharing these facts.',
  }),
  law({
    id: 'L26', who: 'Federal', cite: '45 CFR 164.530(b)(1)', href: cfr(45, '164.530'),
    say: 'A covered clinic trains everyone on its patient information policies, as fits each job.',
    words: 'A covered entity must train all members of its workforce on the policies and procedures with respect to protected health information required by this subpart and subpart D of this part, as necessary and appropriate for the members of the workforce to carry out their functions within the covered entity.',
  }),
  law({
    id: 'L27', who: 'Federal', cite: '45 CFR 164.530(i)(2)(i)', href: cfr(45, '164.530'),
    say: 'It changes those policies when the law changes.',
    words: 'A covered entity must change its policies and procedures as necessary and appropriate to comply with changes in the law',
  }),
  law({
    id: 'L28', who: 'Federal', cite: '45 CFR 164.316(b)(2)(iii)', href: cfr(45, '164.316'),
    say: 'Security policies are reviewed “periodically”. The rule names no number of months.',
    words: 'Review documentation periodically, and update as needed, in response to environmental or operational changes affecting the security of the electronic protected health information.',
  }),
  law({
    id: 'L29', who: 'Federal', cite: '91 FR 74848', href: 'https://www.federalregister.gov/d/2026-23429', from: '2027-01-19',
    say: 'Changes to the HIPAA Privacy Rule take effect. Clinics have until 19 July 2027 to comply. The official summary does not mention AI.',
    words: 'The modifications in this final rule promote the essential sharing of individuals’ protected health information (PHI) for care coordination and individual engagement while continuing to protect its privacy and security. … Persons subject to this regulation must comply with the applicable requirements of this final rule by July 19, 2027.',
    note: 'The rule changes parts of two sections this guide quotes (164.502 and 164.514), but none of the words quoted here. It rewrites the section on a patient’s right to see records (164.524), so read the new text before 19 July 2027.',
  }),
  law({
    id: 'L32', who: 'Federal', cite: '45 CFR 164.402, “Breach” (2)', href: cfr(45, '164.402'),
    say: 'If patient information goes to a tool in a way HIPAA does not allow, such as with no privacy agreement (BAA), that is presumed to be a breach. A risk assessment can show a low chance that it was compromised.',
    words: 'use, or disclosure of protected health information in a manner not permitted under subpart E is presumed to be a breach unless the covered entity or business associate, as applicable, demonstrates that there is a low probability that the protected health information has been compromised based on a risk assessment',
    note: 'The section lists a few exceptions, and breach notices are owed only for “unsecured” information.',
  }),
  law({
    id: 'L33', who: 'Federal', cite: '45 CFR 164.304', href: cfr(45, '164.304'),
    say: 'What HIPAA means by a security incident.',
    words: 'Security incident means the attempted or successful unauthorized access, use, disclosure, modification, or destruction of information or interference with system operations in an information system.',
  }),
  law({
    id: 'L34', who: 'Federal', cite: '45 CFR 164.514(b)', href: cfr(45, '164.514'),
    say: 'HIPAA’s test for de-identified information.',
    words: 'A covered entity may determine that health information is not individually identifiable health information only if',
    note: 'There are two ways: a documented finding by an expert, or removing a set list of identifiers. The list is in the section.',
  }),
  law({
    id: 'L35', who: 'Federal', cite: '45 CFR part 164, section 164.504(e)(2)(i)', href: cfr(45, '164.504'),
    say: 'The BAA also sets out the uses the vendor may make of patient information. With narrow exceptions, it cannot allow a use HIPAA would not allow the clinic. Training on identifiable data has to fit inside that.',
    words: 'Establish the permitted and required uses and disclosures of protected health information by the business associate. The contract may not authorize the business associate to use or further disclose the information in a manner that would violate the requirements of this subpart, if done by the covered entity, except that',
    note: 'The exceptions are the vendor’s own management and administration, and combining data for the clinic’s health care operations. The text does not mention AI. The last sentence is our reading.',
  }),

  /* ---------- Contracts: the public terms of five AI note-takers ---------- */
  term({
    id: 'T1', who: 'Nabla', cite: 'Terms, opening', href: NABLA,
    say: 'Its terms say that whoever accepts them for an organization accepts them for the organization, and promises they have the authority to.',
    words: 'If you are using the Services on behalf of an entity, you are agreeing to this Agreement for that entity and are representing to us that you have the authority to bind that entity to this Agreement',
  }),
  term({
    id: 'T2', who: 'Freed', cite: 'Terms, section 3', href: FREED,
    say: 'Says it has no warranty, support or other obligations during a free trial.',
    words: 'during any trial period, we will have no warranty, indemnity, support or other obligations',
    note: 'Freed’s help page says its BAA applies from the moment an account is created. How the two fit together is not stated.',
  }),
  term({
    id: 'T3', who: 'Nabla', cite: 'BAA, section 2.F', href: NABLA,
    say: 'Once patient information is de-identified under HIPAA’s standard, the agreement no longer protects it.',
    words: 'Once PHI has been de-identified pursuant to 45 CFR 164.514(b), such information is no longer Protected Health Information and no longer subject to this BAA.',
  }),
  term({
    id: 'T4', who: 'Nabla', cite: 'Terms, section 16', href: NABLA,
    say: 'The main terms say they win over the BAA.',
    words: 'In case of inconsistency between the Agreement and the Business Associate Agreement, the terms of the Agreement shall prevail.',
  }),
  term({
    id: 'T5', who: 'Nabla', cite: 'BAA, section 16.A', href: NABLA,
    say: 'The BAA says it wins over the main terms.',
    words: 'In case of contradiction between the terms of this BAA and any term of the Agreement, the terms of this BAA will prevail if it does not conflict with applicable laws.',
  }),
  term({
    id: 'T6', who: 'Heidi', cite: 'BAA, section 4.1', href: 'https://www.heidihealth.com/en-us/legal/business-associate-agreement',
    say: 'Breach notice within 72 hours of discovery.',
    words: 'in any event within 72 hours, after discovery of (a) a Breach of Unsecured PHI, or (b) any successful Security Incident affecting Covered Entity’s Electronic PHI',
  }),
  term({
    id: 'T7', who: 'Nabla', cite: 'BAA, section 5', href: NABLA,
    say: 'Breach notice within seven calendar days of discovery.',
    words: 'in no case later than seven (7) calendar days after discovery of a Breach',
  }),
  term({
    id: 'T8', who: 'Freed', cite: 'Schedule A, 2(k)', href: FREED,
    say: 'Breach notice within ten days of discovery.',
    words: 'Business Associate shall notify Covered Entity within ten (10) days of Discovery of any Breach of Unsecured PHI.',
  }),
  term({
    id: 'T25', who: 'Abridge', cite: 'BAA, section 2.4', href: 'https://www.abridge.com/terms/business-associate-agreement',
    say: 'Notice of security incidents, breaches included, within ten business days.',
    words: 'each Security Incident, including Breaches of Unsecured PHI, within ten (10) business days of becoming aware',
  }),
  term({
    id: 'T9', who: 'Nabla', cite: 'Terms, section 9', href: NABLA,
    say: 'May train its own AI on de-identified data.',
    words: 'Nabla may collect, process, and otherwise use de-identified data that is transmitted to Nabla through your use of the Services for training of Nabla’s internal artificial intelligence model',
  }),
  term({
    id: 'T10', who: 'Suki', cite: 'Terms, section 4.1', href: SUKI,
    say: 'May use customer data to train its models.',
    words: 'for the purpose of using the Customer Data for system tuning, grammar tuning, training of acoustic models and other models, tools and algorithms',
    note: 'The terms do not say the data is de-identified first. Suki’s separate BAA does not mention training; it lets Suki use patient data “as necessary to perform the Services pursuant to the Services Agreement”, among other uses it lists. The terms say the BAA “will permit Suki to use such information as set forth in this Agreement” (2.4).',
  }),
  term({
    id: 'T11', who: 'Freed', cite: 'Terms, section 7', href: FREED,
    say: 'Trains on your data with your consent in settings, and on de-identified data linked to your account.',
    words: 'to train the AI/ML models to improve the Platform, including but not limited to improving the Platform accuracy, efficiency and quality of speech recognition and Output, with your consent provided via Platform settings. … We will also link your De-identified Data with your customer ID and use it to customize and train our Platform',
  }),
  term({
    id: 'T12', who: 'Heidi', cite: 'Privacy policy, section 8.2', href: 'https://www.heidihealth.com/en-us/legal/privacy-policy',
    say: 'Does not train on data from customers with an organization agreement or a paid plan, and does not train on health information.',
    words: 'No customer data (including outputs) is used as an input to train, fine-tune or otherwise improve any AI model, whether operated by Heidi or by any third party. … We do not use Content from paid individual plans, or De-identified Information derived from that Content, to train, fine-tune or otherwise improve any AI model … We do not use Health Information as an input to train, develop or improve any AI model',
    note: 'On a free plan, content may be used for training once it is de-identified.',
  }),
  term({
    id: 'T13', who: 'Nabla', cite: 'Terms, section 2', href: NABLA,
    say: 'New terms apply as soon as they are posted, and using the service accepts them. Fee changes wait until the next calendar month.',
    words: 'Any such changes are effective immediately when we post them and apply to all access to and use of the Services thereafter. … once we post any changes, your continued use of the Services constitutes your acceptance of the revised Terms. … any change to the Fees and Payment terms as described in Section 5 will enter in force only on the calendar month following the revision of this Agreement.',
  }),
  term({
    id: 'T14', who: 'Abridge', cite: 'Clinician terms, section 2(a)', href: 'https://www.abridge.com/terms/clinician',
    say: 'Consent is the clinician’s job, with no “where required”.',
    words: 'You and not Abridge shall be solely responsible to obtain Your patient’s consent',
  }),
  term({
    id: 'T15', who: 'Freed', cite: 'Terms, section 16', href: FREED,
    say: 'The clinic promises it has consents, “including written consents to record”, and sends copies when Freed asks.',
    words: 'consents from patients, their parents and/or legal guardians, including written consents to record patient visit sessions … Upon our request, you shall provide copies of such Consents to us.',
  }),
  term({
    id: 'T16', who: 'Heidi', cite: 'Terms, section 5.2', href: HEIDI,
    say: 'The user gets patient consent to recording where it is required.',
    words: 'obtaining patient consent to recording where required',
  }),
  term({
    id: 'T17', who: 'Suki', cite: 'Terms, section 2.6(d)', href: SUKI,
    say: 'The customer gives any notices, gets any consents and follows recording laws.',
    words: 'solely responsible for (i) providing any notices or obtaining any permissions, consents, and rights necessary for Suki to process any Customer Data generated from such features and (ii) complying with any applicable laws and regulations relating to the recording of conversations (including any federal or state wiretapping laws)',
  }),
  term({
    id: 'T18', who: 'Nabla', cite: 'Terms, section 8', href: NABLA,
    say: 'The user gets any consent the law requires.',
    words: 'If required by applicable data protection legislation or other law or regulation, you will inform third parties that you are providing their Personal Information to us for processing and will ensure that any required third parties have given their consent to such disclosure and processing.',
  }),
  term({
    id: 'T19', who: 'Nabla', cite: 'Terms, section 3.10', href: NABLA,
    say: 'The customer reviews everything the tool writes. The company makes no promise that its billing codes are right.',
    words: 'Nabla makes no representation or warranty that any coding output is accurate, complete, compliant, or reimbursable. You are solely responsible for reviewing, validating, and determining the appropriateness of any output prior to use … human review is required for all outputs generated by the Services.',
  }),
  term({
    id: 'T20', who: 'Suki', cite: 'Terms, section 2.6(c)', href: SUKI,
    say: 'The customer alone answers for accuracy.',
    words: 'Customer is solely responsible for the accuracy and verification of any transcripts and reports generated by Customer’s use of the Suki Platform',
  }),
  term({
    id: 'T21', who: 'Freed', cite: 'Terms, section 8', href: FREED,
    say: 'Two settings: delete the recording right after processing, or keep it as long as the rest of the data. The terms do not say which one is on to begin with.',
    words: 'you have the option in the Platform settings to choose to (i) delete the Patient Recordings immediately once they are processed by the Platform; or (ii) store the Patient Recordings in the Platform in accordance with the same retention setting you select for the rest of Your Data. … you are solely responsible for the options you select',
  }),
  term({
    id: 'T22', who: 'Heidi', cite: 'Product terms, section 2', href: 'https://www.heidihealth.com/en-us/legal/product-terms',
    say: 'Recordings are not kept unless a feature that saves them is switched on.',
    words: 'Audio is used to create your transcript and is not retained as a stored recording unless you enable a feature that saves recordings',
  }),
  term({
    id: 'T23', who: 'Heidi', cite: 'Terms, section 7.1', href: HEIDI,
    say: 'Clinical decisions stay with the clinician.',
    words: 'All clinical decisions remain your sole responsibility',
  }),
  term({
    id: 'T24', who: 'Heidi', cite: 'Terms, section 7.1, outputs', href: HEIDI,
    say: 'The user reviews every output before relying on it.',
    words: 'You must review and verify every output before relying on it or using it in patient care.',
  }),

  /* ---------- Studies and a survey ---------- */
  {
    id: 'S1', kind: 'study', who: 'UCLA trial', cite: 'NEJM AI, December 2025', href: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12768499/', read: READ,
    say: 'One of two AI note-takers cut time in each note by 9.5% against usual care. The other showed no clear effect. Time spent fixing a draft inside the AI tool was not counted.',
    words: 'does not account for time spent editing the AI scribe–generated draft within the vendor platforms',
    note: '238 physicians, 2 products and a usual-care group. The likely range for the 9.5% runs from 1.8% to 17.2%.',
  },
  {
    id: 'S2', kind: 'study', who: 'Suki study', cite: 'Frontiers in AI, October 2025', href: 'https://doi.org/10.3389/frai.2025.1691499', read: READ,
    say: 'Reviewers of 97 real visits found invented content in 31% of the AI’s notes and 20% of notes written by physicians.',
    note: 'All the authors have commercial ties to Suki, and Suki paid part of the publication fees. Overall quality scores were close: 4.20 for the AI and 4.25 for the physicians.',
  },
  {
    id: 'S3', kind: 'survey', who: 'MGMA poll', cite: 'MGMA Stat, 1 December 2026', href: 'https://www.mgma.com/mgma-stat/most-medical-groups-get-patient-consent-before-using-ai-scribes', read: READ,
    say: 'Of 318 medical groups that answered, 72% said they get consent before an AI note-taker is used and 12% said they do not. Most said few patients refuse.',
    note: 'The other groups were unsure (4%) or use no AI note-taker (13%). MGMA also advises switching off chart text that says “consent obtained” by default.',
  },

  /* ---------- Courts ---------- */
  {
    id: 'C1', kind: 'court', who: 'Sutter Health', cite: 'N.D. Cal. 4:26-cv-03012', href: 'https://www.govinfo.gov/content/pkg/USCOURTS-cand-4_26-cv-03012/pdf/USCOURTS-cand-4_26-cv-03012-1.pdf', read: READ,
    say: 'A proposed class action filed in April 2026 alleges that Sutter Health recorded patient visits with an AI scribe made by Abridge without valid consent. The scribe’s maker is not a defendant.',
    note: 'An allegation. Sutter has asked the court to dismiss the case, and the judge had not ruled as of 17 December 2026. The link is to a court order in the case. We read the first complaint in a copy posted by a law firm.',
  },
  {
    id: 'C2', kind: 'court', who: 'Allegheny Health Network', cite: 'Allegheny County C.P., November 2026', href: 'https://www.classaction.org/media/2546000-2546214-hr-v-allegheny-health-network-et-al-complaint.pdf', read: READ,
    say: 'A November 2026 complaint against Allegheny Health Network and Highmark Health alleges that patient visits were recorded with Abridge’s tool without consent, and, “upon information and belief”, that the recordings were used to train the vendor’s models. It sues the health systems, not Abridge.',
    words: 'Upon information and belief, Defendants negotiated no such restriction with Abridge AI, Inc.',
    note: 'An allegation. Complaint, paragraphs 42 and 135, read in a copy posted by ClassAction.org. “Restriction” means a contract term against keeping patient data or training on it.',
  },
  {
    id: 'C3', kind: 'court', who: 'Otter.ai', cite: 'N.D. Cal. 5:25-cv-06911', href: 'https://www.govinfo.gov/content/pkg/USCOURTS-cand-5_25-cv-06911/pdf/USCOURTS-cand-5_25-cv-06911-1.pdf', read: READ,
    say: 'Makers can be sued too. In August 2026 a federal judge in California let wiretap and privacy claims proceed against Otter.ai, the maker of a meeting note-taker.',
    words: 'The motion is DENIED in all other respects.',
    note: 'Order on the motion to dismiss, page 23. The motion was granted in part. The tool is for meetings in general, not for clinics.',
  },
  {
    id: 'C4', kind: 'court', who: 'Federal malpractice cover: two appeals courts', cite: '8th Cir. No. 24-1726, page 10', href: 'https://ecf.ca8.uscourts.gov/opndir/26/02/241726P.pdf', read: READ,
    say: 'Two federal appeals courts held that the cover does not reach claims about a health center’s data security after a hack.',
    words: 'does not confer immunity for claims concerning ARcare’s data security practices',
    note: 'Hale v. ARcare, February 2026. The other is Ford v. Sandhills Medical Foundation, 4th Cir. No. 22-2268, March 2024. Both are about hacked records, not a recording of a visit.',
  },
  {
    id: 'C6', kind: 'court', who: 'Federal malpractice cover: Alaska', cite: 'D. Alaska 3:25-cv-00298, page 39', href: 'https://www.govinfo.gov/content/pkg/USCOURTS-akd-3_25-cv-00298/pdf/USCOURTS-akd-3_25-cv-00298-0.pdf', read: READ,
    say: 'In September 2026 a federal judge in Alaska held that the cover does reach data-breach claims against a health center.',
    words: 'Plaintiffs’ data breach claims are derived from ANHC providing medical care to Plaintiffs and are thus a “related function” under 42 U.S.C. § 233(a)',
    note: 'Hoy v. Anchorage Neighborhood Health Center, 16 September 2026. This too is about hacked records.',
  },
  {
    id: 'C5', kind: 'court', who: 'One Washington court', cite: 'AMA report, 10 September 2026', href: 'https://www.ama-assn.org/practice-management/digital-health/patients-don-t-have-right-ambient-ai-recordings-court-says', read: READ,
    say: 'In August 2026 one trial court in Washington said a clinic’s AI recording fell outside a patient’s right to see records under that state’s law.',
    words: 'administrative purpose',
    note: 'Clark County Superior Court, 7 August 2026, as reported by the American Medical Association, which links no copy of the order. It is one court in one state and no reason by itself to keep or delete a recording.',
  },

  /* ---------- Guidance from others ---------- */
  {
    id: 'G1', kind: 'guidance', who: 'ProAssurance, an insurer', cite: 'ProVisions, May 2025', href: 'https://agents.proassurance.com/provisions/may25', read: READ,
    say: 'This malpractice insurer sees little reason to keep audio once the note is accurate, and expects that kept audio can be demanded in a lawsuit.',
    words: 'scant justification',
  },
  {
    id: 'G2', kind: 'guidance', who: 'New York health centers', cite: 'CHCANYS model policy, July 2025', href: 'https://www.chcanys.org/sites/default/files/CHC%20Model%20Policy%20on%20the%20Use%20of%20Artificial%20Intelligence_2025.07.21.pdf', read: READ,
    say: 'A model policy for health centers warns that automatic replies to patients can miss a clinical message and delay care.',
    note: 'We read the version dated July 2025. A revision is dated July 2026. Ask the association for it before you copy from this one.',
  },
];

export const FACTS: ReadonlyMap<string, Fact> = new Map(ALL.map((f) => [f.id, f]));
export const factOf = (id: string): Fact => {
  const f = FACTS.get(id);
  if (!f) throw new Error(`ai-policy: no fact ${id}`);
  return f;
};
