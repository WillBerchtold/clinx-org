/**
 * The records behind the front page of "AI in Healthcare" (src/pages/ai/index.astro). Each fact is
 * written once here, with an ID, the document it comes from, the place in that document and the day it was
 * read. The visit, the questions and the roadmap point at facts by their IDs. A plan of ours has no date.
 */
import { LABELS } from './ai-labels';
import { LAWS, MAKERS } from './ai-samples';
import { CHOSEN } from './ai-section';
import { COURT_PAPERS } from './ai-who-pays';

/** The contract quotations on the label pages. */
const QUOTED = LABELS.reduce((n, l) => n + l.contract.groups.reduce((m, g) => m + g.rows.length, 0), 0);

/** The day every document below was read, but for the one report posted after it. */
export const READ = '2026-12-17';
/** Washington's report was posted after that day. It was read by this one. */
export const READ_LATER = '2026-12-29';
/** The day Indiana's law on claims was read. */
export const READ_INDIANA = '2026-12-31';

export const SOURCES = {
  utah: { name: 'Utah Code 13-77-103, enacted by SB 226 (2025)', short: 'Utah Code 13-77-103', href: 'https://le.utah.gov/xcode/Title13/Chapter77/13-77-S103.html' },
  wisconsin: { name: 'Afshar et al., NEJM AI, randomized trial in Wisconsin and Illinois', short: 'NEJM AI, 2025 (Wisconsin and Illinois)', href: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12858090/' },
  fda: { name: 'FDA, List of Super Intelligence-Enabled Medical Devices', short: 'FDA list, 9 December 2026', href: 'https://www.fda.gov/medical-devices/super-intelligence-enabled-medical-devices/list-super-intelligence-enabled-medical-devices' },
  california: { name: 'California Health and Safety Code 1339.75', short: 'Health and Safety Code 1339.75', href: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=HSC&sectionNum=1339.75' },
  claims: { name: 'False Claims Act, 31 U.S.C. 3729, United States Code, 2024 edition', short: '31 U.S.C. 3729', href: 'https://www.govinfo.gov/content/pkg/USCODE-2024-title31/html/USCODE-2024-title31-subtitleIII-chap37-subchapIII-sec3729.htm' },
  wiser: { name: 'Centers for Medicare & Medicaid Services, WISeR Model', short: 'Medicare’s WISeR model', href: 'https://www.cms.gov/priorities/innovation/innovation-models/wiser' },
  ucla: { name: 'Lukac et al., NEJM AI, randomized trial at UCLA', short: 'NEJM AI, 2025 (UCLA)', href: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12768499/' },
  rhode: { name: 'Rhode Island General Laws 23-108-3', short: 'Gen. Laws 23-108-3', href: 'https://webserver.rilegislature.gov/Statutes/TITLE23/23-108/23-108-3.htm' },
  colorado: { name: 'Colorado HB26-1195', short: 'HB26-1195', href: 'https://leg.colorado.gov/bills/HB26-1195' },
  texas: { name: 'Texas HB 149 (2025), enrolled text', short: 'Bus. and Com. Code 552.051', href: 'https://capitol.texas.gov/tlodocs/89R/billtext/html/HB00149F.htm' },
  insurers: { name: '42 CFR 422.122(c), Medicare Advantage prior authorization figures', short: '42 CFR 422.122(c)', href: 'https://www.ecfr.gov/current/title-42/section-422.122' },
  congress: { name: 'GovInfo, files of every bill in the 119th Congress', short: 'GovInfo bill files, 14 November 2026', href: 'https://www.govinfo.gov/bulkdata/BILLSTATUS/119' },
  budget: { name: 'Public Law 119-21, the 2025 budget law', short: 'Public Law 119-21', href: 'https://www.govinfo.gov/content/pkg/PLAW-119publ21/html/PLAW-119publ21.htm' },
  washington: { name: 'Revised Code of Washington 48.43.0161', short: 'RCW 48.43.0161', href: 'https://app.leg.wa.gov/RCW/default.aspx?cite=48.43.0161' },
  denials: { name: 'Washington State Office of the Insurance Commissioner, 2026 Health plan prior authorization data report, dated 1 January 2027', short: 'Washington’s 2026 report', href: 'https://www.insurance.wa.gov/sites/default/files/2026-12/2026-prior-authorization-report.pdf' },
  indiana: { name: 'Indiana House Enrolled Act 1271 (2026), Public Law 88, which adds IC 27-1-52', short: 'Indiana Code 27-1-52', href: 'https://iga.in.gov/legislative/2026/bills/house/1271/details' },
  fairness: { name: '45 CFR 92.210', short: '45 CFR 92.210', href: 'https://www.ecfr.gov/current/title-45/section-92.210' },
  nabla: { name: 'Nabla Terms of Service, 22 June 2026', short: 'Nabla’s terms', href: MAKERS.Nabla },
  freed: { name: 'Freed Platform Terms of Use', short: 'Freed’s terms', href: MAKERS.Freed },
  heidi: { name: 'Heidi Scribe Terms of Use, United States', short: 'Heidi’s terms', href: MAKERS.Heidi },
  menlo: { name: 'Menlo Ventures, 2025: The State of AI in Healthcare, 21 October 2025', short: 'Menlo Ventures, 2025', href: 'https://menlovc.com/perspective/2025-the-state-of-ai-in-healthcare/' },
  uds: { name: 'HRSA, Uniform Data System, health center reports for 2025', short: 'HRSA, 2025 reports', href: 'https://data.hrsa.gov/DataDownload/StaticDocuments/H80-2025.xlsx' },
  suki: { name: 'Suki Terms of Service', short: 'Suki’s terms', href: MAKERS.Suki },
} as const satisfies Record<string, { name: string; short: string; href: string }>;
export type SourceKey = keyof typeof SOURCES;

export interface Fact {
  id: string;
  /** What the document says, in our words. */
  about: string;
  source: SourceKey;
  /** The section, page or table. */
  at: string;
  read: string;
}
const all = <K extends string>(facts: Record<K, Omit<Fact, 'id' | 'read'>>): Record<K, Fact> =>
  Object.fromEntries(Object.entries<Omit<Fact, 'id' | 'read'>>(facts).map(([id, f]) => [id, { id, ...f, read: f.source === 'denials' ? READ_LATER : f.source === 'indiana' ? READ_INDIANA : READ }])) as Record<K, Fact>;

export const FACTS = all({
  V1: { about: 'A licensed professional must disclose generative AI in a high-risk interaction, such as one that collects health data or gives medical advice; out loud at the start of a spoken one, in writing before a written one', source: 'utah', at: '13-77-103(2) and (3), with the definition in 13-77-101(5)' },
  V2: { about: 'Time on notes fell 0.36 hours per 8-hour day (95% range 0.17 to 0.55) among 66 practitioners using Abridge, against their own usual-care period', source: 'wisconsin', at: 'Abstract, Methods and Results' },
  V3: { about: 'The downloadable list holds 1,709 authorizations, each with its own number, the first from 1995; some products appear more than once. The FDA says the list is not comprehensive. Counted by us from the file', source: 'fda', at: 'CSV file, every row' },
  V4: { about: 'AI-written patient communications about clinical information need a disclaimer and a way to reach a person, unless a licensed provider read and reviewed them', source: 'california', at: 'Subdivisions (a) and (b)' },
  V5: { about: 'A person who knowingly presents, or causes to be presented, a false claim for payment is liable; “knowingly” covers actual knowledge, deliberate ignorance and reckless disregard of the truth; no proof of specific intent to defraud is needed; the section does not mention software', source: 'claims', at: '3729(a)(1)(A) and (b)(1)' },
  V6: { about: 'AI and machine learning with clinical review in six states, 2026 to 2031; companies receive a percentage of the spending tied to wasteful, inappropriate care that their reviews avert; licensed clinicians determine recommendations for non-payment', source: 'wiser', at: 'Model page' },
  Q1: { about: 'Time in each note against usual care: Nabla 9.5% less (1.8% to 17.2% less), DAX Copilot 1.7% less (9.4% less to 5.9% more); how often a note held a significant inaccuracy averaged 2.8 for Nabla and 2.7 for DAX Copilot, where 2 is “rarely” and 3 is “occasionally”', source: 'ucla', at: 'Results and Table 3' },
  Q2: { about: 'Providers that use AI to document visits must notify patients and review the note for accuracy; in effect 22 June 2026', source: 'rhode', at: '23-108-3' },
  Q3: { about: 'Written, informed consent before AI records or transcribes a therapy session; in effect 12 August 2026', source: 'colorado', at: 'Bill summary' },
  Q4: { about: 'Providers must disclose AI used in relation to health care service or treatment, with a notice that the person “is interacting with” AI; note-takers are not named', source: 'texas', at: '552.051(b) and (f)' },
  Q5: { about: 'Nine items that Medicare Advantage insurers post by 31 March each year; none is about AI', source: 'insurers', at: 'Paragraph (c)' },
  Q6: { about: 'No bill mainly about AI in health care (policy area Health) had become law in the 119th Congress', source: 'congress', at: 'Bill status files dated 14 November 2026' },
  Q7: { about: 'Health programs funded by the federal health department must make reasonable efforts to find, and lower the risk of discrimination from, patient care decision support tools that use race, color, national origin, sex, age or disability as inputs', source: 'fairness', at: 'Paragraphs (b) and (c)' },
  Q8: { about: 'A person who uses the service on behalf of an entity agrees for that entity and represents having the authority to bind it', source: 'nabla', at: 'Preamble' },
  Q9: { about: 'A person who accepts for a company represents and warrants having the authority to bind it', source: 'freed', at: 'Preamble' },
  Q10: { about: 'A person who accepts on behalf of an organization represents being authorized to bind it', source: 'heidi', at: 'Section 1.1' },
  Q11: { about: 'A person who uses the platform on behalf of a company represents being authorized to accept for it', source: 'suki', at: 'Preamble' },
  Q12: { about: 'Rural health grants may pay for technology that improves care in rural hospitals, artificial intelligence included', source: 'budget', at: 'Section 71401' },
  Q13: { about: 'Insurers with at least 1% of the state’s health premiums report the percentage of total denials that were aided by artificial intelligence, by 1 October 2026 and every year after', source: 'washington', at: 'Subsection (1)(a)(i)' },
  Q15: { about: 'Shares of an estimated $600 million of 2025 U.S. ambient-scribe revenue: Microsoft 33%, Abridge 30%, Ambience 13%, Suki 10%, Nabla 4%, Freed 4%, others 7%; figures are rounded, and Heidi is not shown', source: 'menlo', at: 'Chart of ambient scribe market leaders' },
  Q16: { about: 'Of 1,356 health centers, records systems used by at least 2%, grouped by parent company: eClinicalWorks 438, Epic 321, athenahealth 239, NextGen 209, Greenway 40', source: 'uds', at: 'Sheet HITInformation, vendor fields' },
  Q14: { about: 'The state’s insurance commissioner puts out a combined report by 1 January every year; the items it must hold do not name the AI percentage', source: 'washington', at: 'Subsection (2)' },
  Q17: { about: 'For plan year 2025, insurers with at least 1% of the state’s fully insured market reported 63,961 prior authorization denials and their benefit managers 70,304, together 134,265; denials aided by AI are printed as 0 and 0.00 percent. The state counts AI that denies a request on medical necessity without a licensed clinician’s review, or AI used in any way that results in a denial. The report does not say that the state checked the 0', source: 'denials', at: 'Pages 3, 4 and 8' },
  Q18: { about: 'From 1 July 2026, a provider may not use AI or another automated tool to submit a health benefits claim unless a provider or another person who worked on the claim reviews it. An insurer may not use one as its only basis to lower a claim’s code on medical necessity unless its employee or contractor reviews the patient’s record. An insurer must say when AI was used to refuse a prior authorization request or lower a claim’s code. Medicaid and its managed care plans are left out', source: 'indiana', at: 'IC 27-1-52, sections 0.3 and 9' },
});
export type FactId = keyof typeof FACTS;
export const sourceOf = (id: FactId): (typeof SOURCES)[SourceKey] => SOURCES[FACTS[id].source];

/** One visit, from the first call to the insurer's decision: what AI can do at each place, and one thing we know there. */
export interface Stop {
  when: 'Before' | 'In the room' | 'After';
  place: string;
  does: string;
  figure: string;
  say: string;
  fact: FactId;
}
export const VISIT: readonly Stop[] = [
  { when: 'Before', place: 'The first call', does: 'AI answers the phone or the chat.', figure: 'Utah', say: 'AI that takes health details or gives medical advice for a licensed professional must say it is AI at the start.', fact: 'V1' },
  { when: 'In the room', place: 'The conversation', does: 'AI listens and drafts the note.', figure: '22 minutes', say: 'less time on notes per 8-hour day, in a randomized trial of 66 clinicians. Likely range: 10 to 33. Not one of its main outcomes.', fact: 'V2' },
  { when: 'In the room', place: 'The diagnosis', does: 'AI reads a scan or suggests a cause.', figure: '1,709', say: 'FDA authorizations of devices with AI, since 1995, are on its list. The FDA says the list is incomplete.', fact: 'V3' },
  { when: 'After', place: 'The message home', does: 'AI writes the letter, text or reply.', figure: 'California', say: 'An AI message about a patient’s health must say so and how to reach a person, unless a licensed provider reviewed it.', fact: 'V4' },
  { when: 'After', place: 'The bill', does: 'AI suggests billing codes.', figure: 'Knowingly', say: 'sending a false claim for federal money, or causing one, makes a person liable. Deliberate ignorance and reckless disregard count.', fact: 'V5' },
  { when: 'After', place: 'The insurer’s answer', does: 'AI helps review the request.', figure: 'Six states', say: 'have a Medicare test that pays companies a share of spending they avert as wasteful or inappropriate. Licensed clinicians decide refusals.', fact: 'V6' },
];

/** The questions a reader arrives with. `exhibit` names the drawing beside the answer. */
export interface Question {
  id: string;
  ask: string;
  /** The same question, short, for the row of links at the top. */
  short: string;
  answer: string;
  /** Sentences, or a short list of facts with one to a line. */
  say: string | readonly string[];
  facts: readonly FactId[];
  /** How far the answer goes. */
  gap?: string;
  more: { label: string; href: string };
  also?: { label: string; href: string };
  exhibit: 'trial' | 'told' | 'five' | 'form' | 'map' | 'steps';
}
const states = new Set(LAWS.map((l) => l.state));
const waiting = LAWS.filter((l) => l.from.includes('not yet in force')).length;
export const COUNTS = { laws: LAWS.length, states: states.size, waiting } as const;
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

export const QUESTIONS: readonly Question[] = [
  {
    id: 'works', ask: 'Does it work?', short: 'Does it work?',
    answer: 'Two AI note-takers, Abridge and Nabla, cut time on notes in trials. A third, DAX Copilot, showed no clear change.',
    say: 'UCLA compared Nabla and DAX Copilot with usual care, among 238 physicians. Physicians rated how often a note held a clinically significant error at 2.8 for Nabla and 2.7 for DAX Copilot, on a scale where 2 is “rarely” and 3 is “occasionally”. The paper sums this up as “occasionally”. Abridge was tested in a separate trial, where time on notes was not a main outcome.',
    facts: ['Q1', 'V2'], gap: 'These trials tested note-takers. They do not show how AI does when it answers phones, drafts messages or suggests a diagnosis.',
    more: { label: 'Read the UCLA trial closely', href: '/ai/labels/nabla/#trials' }, exhibit: 'trial',
  },
  {
    id: 'told', ask: 'What are patients told?', short: 'What are patients told?',
    answer: 'It depends on the state, and on what the AI does.',
    say: 'Telling a patient is a notice. Asking lets the patient say no. Some states require a clinic to tell patients. Others require it to ask first.',
    facts: ['Q2', 'Q3', 'Q4'],
    more: { label: 'See the full answer for Texas', href: '/ai/note-taking/texas/' }, exhibit: 'told',
  },
  {
    id: 'pays', ask: 'Who pays when it goes wrong?', short: 'Who pays for mistakes?',
    answer: 'We read the public documents of nine makers of AI note-takers, and the second agreement three of them post. None promises to defend or repay a clinic over a wrong note.',
    say: `Five are Abridge, Freed, Heidi, Nabla and Suki. Three of them post a second agreement for clinics, and we read those too, with the privacy policy of each of the five and the privacy agreement (BAA) of four of them. Four more are athenaAmbient, Greenway Clinical Assist, NextGen Ambient Assist and Sunoh.ai; each label states the limit of the documents we read. The label pages quote ${QUOTED} clauses, each matched to a saved copy.${CHOSEN ? ` ${CHOSEN}` : ''} This is a finding about these nine makers’ public documents, not about the market. A negotiated contract may differ, and the facts, state law or a court can still shift the cost.`,
    facts: ['Q15', 'Q16'], gap: `We searched court opinions and dockets open to the public, and read ${COURT_PAPERS} court documents. None is a decided U.S. malpractice case in which AI caused the harm. We did not search every state court.`,
    more: { label: 'Read the investigation', href: '/ai/who-pays/' }, exhibit: 'five',
  },
  {
    id: 'denials', ask: 'Is AI behind a denial?', short: 'Is AI behind denials?',
    answer: 'In Washington State, insurers reported that AI aided none of their prior authorization denials. The report does not say that anyone checked.',
    say: 'Washington had large insurers, those with at least 1% of the state’s fully insured market, report the share of prior authorization denials AI helped make, for the first time in 2026. For plan year 2025 they reported 63,961 of those denials, and their benefit managers 70,304. The state’s report prints 0 of these 134,265 as aided by AI. It counts AI that denies a request on medical necessity without a licensed clinician’s review, or AI used in any way that results in a denial. This is what they reported. It does not show that AI played no part. Medicare Advantage insurers must post yearly figures on the care they approve and refuse in advance, but that rule does not ask about AI. Indiana’s law works on both sides of a claim. Since 1 July 2026, insurers there must say when AI was used to refuse a prior authorization request or lower a claim’s code. Providers may not use AI to submit a claim unless a person who worked on it reviews it. The law leaves out Medicaid.',
    facts: ['Q17', 'Q13', 'Q5', 'Q18'],
    more: { label: 'See state rules for insurers', href: '#uses' }, exhibit: 'form',
  },
  {
    id: 'rules', ask: 'What are the rules?', short: 'What are the rules?',
    answer: 'Rules written for AI are mostly state law, and they change at the border.',
    say: [
      'Congress had passed no bill mainly about AI in health care, in bill files to 14 November 2026.',
      'A 2025 budget law lets rural health grants pay for AI.',
      `We have read ${LAWS.length - 1} state laws with AI rules, and the state’s guidance on one more, California’s SB 1120.`,
      `${WORDS[waiting]![0]!.toUpperCase()}${WORDS[waiting]!.slice(1)} of those state laws are not in force yet.`,
      'A federal rule has programs funded by the federal health department check some care decision tools for discrimination.',
    ],
    facts: ['Q6', 'Q12', 'Q7'],
    more: { label: 'See the rules by use and state', href: '#uses' }, exhibit: 'map',
  },
  {
    id: 'do', ask: 'What can a clinic do now?', short: 'What can a clinic do?',
    answer: 'Decide who is allowed to say yes.',
    say: 'Terms can be accepted for a whole clinic. The terms of Nabla, Freed, Heidi and Suki say that a person who accepts for an organization states that they have the authority to.',
    facts: ['Q9', 'Q10', 'Q8', 'Q11'],
    more: { label: 'Write your first AI policy', href: '/ai/policy/' }, also: { label: 'See four steps for this week', href: '/ai/who-pays/#week' }, exhibit: 'steps',
  },
];

/** What the laws read so far have a clinic do before AI writes up a visit. */
export const TOLD: readonly { state: string; owed: string; say: string; open?: boolean }[] = [
  { state: 'Rhode Island', owed: 'Tell', say: 'and check the note' },
  { state: 'Colorado', owed: 'Ask, in writing', say: 'before AI records therapy' },
  { state: 'Texas', owed: 'May have to tell', say: 'in our reading; untested', open: true },
];
/** The figures Medicare Advantage insurers must post each year, grouped, and the one nobody asks for. */
export const POSTED: readonly string[] = ['Share approved', 'Share denied', 'Share approved after appeal', 'Time to decide'];
export const STEPS: readonly string[] = [
  'List the AI tools already in use, with the ones that came inside other software.',
  'Name one person who approves new ones.',
  'Ask each maker, in writing: if a patient sues us over your tool’s mistake, will you defend us?',
];

/**
 * What comes next, in order. Nothing of ours carries a date. `outside` is a date somebody else set, with the
 * fact it rests on.
 */
export interface Piece {
  ask: string;
  say: string;
  href?: string;
  outside?: readonly { say: string; fact: FactId }[];
}
export const ROADMAP: readonly { id: 'launch' | 'now' | 'later'; title: string; say: string; pieces: readonly Piece[] }[] = [
  {
    id: 'launch', title: 'Out at launch', say: 'The first opening.',
    pieces: [
      { ask: 'Who pays when AI goes wrong?', say: 'An investigation of contracts, court papers and insurance.', href: '/ai/who-pays/' },
      { ask: 'What does this tool ask of us?', say: 'Labels for nine AI note-takers.', href: '#labels' },
      { ask: 'Do we have to tell patients?', say: 'The answer for note-taking in Texas.', href: '/ai/note-taking/texas/' },
      { ask: 'How do we write our first AI policy?', say: 'A guide with sample wording for staff, and a chapter on telling and asking patients.', href: '/ai/policy/' },
    ],
  },
  {
    id: 'now', title: 'Being worked on', say: 'Research has started.',
    pieces: [
      { ask: 'State-by-state guides', say: 'What each state’s law says about telling patients, consent, recording and AI in coverage decisions, and what is pending.' },
      { ask: 'What applies to us?', say: 'Pick a use and a state. The answer will cover every state, and say where a state has no law on it.' },
      { ask: 'What happened to that law?', say: 'Laws, bills and federal rules in one record, followed after they are signed.' },
    ],
  },
  {
    id: 'later', title: 'After that', say: 'Planned, in this order.',
    pieces: [
      { ask: 'What about the tool we use?', say: 'Labels for about 25 tools a clinic can buy.' },
      { ask: 'What does AI add to the bill, and what does it take away?', say: 'AI on both sides of an insurance claim.', outside: [{ say: 'Insurers’ next figures are due 31 March 2027', fact: 'Q5' }, { say: 'Washington’s next report is due 1 January 2028', fact: 'Q14' }] },
      { ask: '“HIPAA compliant”, says who?', say: 'Each tool’s badge beside its terms.' },
      { ask: 'How much time does AI really save?', say: 'The trials read together, whoever they favor.' },
      { ask: 'What should a clinic ask for?', say: 'Contract terms and questions, each tied to a finding.' },
      { ask: 'Who is shaping the rules?', say: 'Federal lobbying on health AI.' },
      { ask: 'What changed in a year?', say: 'A yearly report, once we have a year of records.' },
    ],
  },
];
/** The kinds of tools to label after note-takers, in no set order. */
export const KINDS: readonly string[] = ['Phone and scheduling agents', 'Clinical answer tools', 'Coding and billing', 'Prior authorization', 'AI inside the big record systems'];
