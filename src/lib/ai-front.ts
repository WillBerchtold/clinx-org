/**
 * The records behind the front page of "AI in Healthcare" (src/pages/preview/ai/index.astro). Each fact is
 * written once here, with an ID, the document it comes from, the place in that document and the day it was
 * read. The visit, the questions and the roadmap point at facts by their IDs. A plan of ours has no date.
 */
import { LAWS, MAKERS } from './ai-samples';

/** The day every document below was read. */
export const READ = '2026-12-17';

export const SOURCES = {
  utah: { name: 'Utah Code 13-77-103, enacted by SB 226 (2025)', short: 'Utah Code 13-77-103', href: 'https://le.utah.gov/xcode/Title13/Chapter77/13-77-S103.html' },
  wisconsin: { name: 'Afshar et al., NEJM AI, randomized trial in Wisconsin and Illinois', short: 'NEJM AI, December 2025', href: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12858090/' },
  fda: { name: 'FDA, List of Super Intelligence-Enabled Medical Devices', short: 'FDA list, 9 December 2026', href: 'https://www.fda.gov/medical-devices/super-intelligence-enabled-medical-devices/list-super-intelligence-enabled-medical-devices' },
  california: { name: 'California Health and Safety Code 1339.75', short: 'Health and Safety Code 1339.75', href: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=HSC&sectionNum=1339.75' },
  claims: { name: 'False Claims Act, 31 U.S.C. 3729, United States Code, 2024 edition', short: '31 U.S.C. 3729', href: 'https://www.govinfo.gov/content/pkg/USCODE-2024-title31/html/USCODE-2024-title31-subtitleIII-chap37-subchapIII-sec3729.htm' },
  wiser: { name: 'Centers for Medicare & Medicaid Services, WISeR Model', short: 'Medicare’s WISeR model', href: 'https://www.cms.gov/priorities/innovation/innovation-models/wiser' },
  ucla: { name: 'Lukac et al., NEJM AI, randomized trial at UCLA', short: 'NEJM AI, December 2025', href: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12768499/' },
  rhode: { name: 'Rhode Island General Laws 23-108-3', short: 'Gen. Laws 23-108-3', href: 'https://webserver.rilegislature.gov/Statutes/TITLE23/23-108/23-108-3.htm' },
  colorado: { name: 'Colorado HB26-1195', short: 'HB26-1195', href: 'https://leg.colorado.gov/bills/HB26-1195' },
  texas: { name: 'Texas HB 149 (2025), enrolled text', short: 'Bus. and Com. Code 552.051', href: 'https://capitol.texas.gov/tlodocs/89R/billtext/html/HB00149F.htm' },
  insurers: { name: '42 CFR 422.122(c), Medicare Advantage prior authorization figures', short: '42 CFR 422.122(c)', href: 'https://www.ecfr.gov/current/title-42/section-422.122' },
  congress: { name: 'GovInfo, files of every bill in the 119th Congress', short: 'GovInfo bill files, 14 November 2026', href: 'https://www.govinfo.gov/bulkdata/BILLSTATUS/119' },
  fairness: { name: '45 CFR 92.210', short: '45 CFR 92.210', href: 'https://www.ecfr.gov/current/title-45/section-92.210' },
  nabla: { name: 'Nabla Terms of Service, 22 June 2026', short: 'Nabla’s terms', href: MAKERS.Nabla },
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
  Object.fromEntries(Object.entries<Omit<Fact, 'id' | 'read'>>(facts).map(([id, f]) => [id, { id, ...f, read: READ }])) as Record<K, Fact>;

export const FACTS = all({
  V1: { about: 'A licensed professional must disclose generative AI in a high-risk interaction, such as one that collects health data or gives medical advice; out loud at the start of a spoken one, in writing before a written one', source: 'utah', at: '13-77-103(2) and (3), with the definition in 13-77-101(5)' },
  V2: { about: 'Time on notes fell 0.36 hours a day (95% range 0.17 to 0.55) among 66 practitioners', source: 'wisconsin', at: 'Abstract' },
  V3: { about: 'The downloadable list holds 1,709 devices authorized for marketing; the FDA says it is not comprehensive. Counted by us from the file', source: 'fda', at: 'CSV file, every row' },
  V4: { about: 'AI-written patient communications about clinical information need a disclaimer and a way to reach a person, unless a licensed provider read and reviewed them', source: 'california', at: 'Subdivisions (a) and (b)' },
  V5: { about: 'A person who knowingly presents a false claim to the United States for payment is liable; “knowingly” covers actual knowledge, deliberate ignorance and reckless disregard of the truth; the section does not mention software', source: 'claims', at: '3729(a)(1)(A) and (b)(1)' },
  V6: { about: 'AI and machine learning with clinical review in six states, 2026 to 2031; companies receive a share of averted spending; licensed clinicians determine recommendations for non-payment', source: 'wiser', at: 'Model page' },
  Q1: { about: 'Time in each note against usual care: Nabla 9.5% less (1.8% to 17.2% less), DAX Copilot 1.7% less (9.4% less to 5.9% more); significant inaccuracies noted “occasionally”', source: 'ucla', at: 'Results' },
  Q2: { about: 'Providers that use AI to document visits must notify patients and review the note for accuracy; in effect 22 June 2026', source: 'rhode', at: '23-108-3' },
  Q3: { about: 'Written, informed consent before AI records or transcribes a therapy session; in effect 12 August 2026', source: 'colorado', at: 'Bill summary' },
  Q4: { about: 'Providers must disclose AI used in relation to health care service or treatment, with a notice that the person “is interacting with” AI; note-takers are not named', source: 'texas', at: '552.051(b) and (f)' },
  Q5: { about: 'Nine items that Medicare Advantage insurers post by 31 March each year; none is about AI', source: 'insurers', at: 'Paragraph (c)' },
  Q6: { about: 'No health AI bill had become law in the 119th Congress', source: 'congress', at: 'Bill status files dated 14 November 2026' },
  Q7: { about: 'Health programs that take federal funds must make reasonable efforts to find and lower the risk of discrimination in patient care decision support tools', source: 'fairness', at: 'Paragraphs (b) and (c)' },
  Q8: { about: 'A person who uses the service on behalf of an entity agrees for that entity and represents having the authority to bind it', source: 'nabla', at: 'Preamble' },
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
  { when: 'In the room', place: 'The conversation', does: 'AI listens and drafts the note.', figure: '22 minutes', say: 'less note-writing a day, in a trial of 66 clinicians. Likely range: 10 to 33.', fact: 'V2' },
  { when: 'In the room', place: 'The diagnosis', does: 'AI reads a scan or suggests a cause.', figure: '1,709', say: 'devices with AI are on the FDA’s list of those allowed on the market. It says the list is incomplete.', fact: 'V3' },
  { when: 'After', place: 'The message home', does: 'AI writes the letter, text or reply.', figure: 'California', say: 'An AI message about a patient’s health must say so, unless a licensed provider reviewed it.', fact: 'V4' },
  { when: 'After', place: 'The bill', does: 'AI suggests billing codes.', figure: 'The sender', say: 'is liable for a false claim for federal money if they knew or recklessly ignored the truth. An honest mistake is neither. The law does not mention software.', fact: 'V5' },
  { when: 'After', place: 'The insurer’s answer', does: 'AI helps review the request.', figure: 'Six states', say: 'have a Medicare test that pays companies a share of the spending they prevent. Clinicians decide refusals.', fact: 'V6' },
];

/** The questions a reader arrives with. `exhibit` names the drawing beside the answer. */
export interface Question {
  id: string;
  ask: string;
  /** The same question, short, for the row of links at the top. */
  short: string;
  answer: string;
  say: string;
  facts: readonly FactId[];
  /** What we have not read or found yet. */
  gap?: string;
  more: { label: string; href: string };
  exhibit: 'trial' | 'told' | 'five' | 'form' | 'map' | 'steps';
}
const states = new Set(LAWS.map((l) => l.state));
const waiting = LAWS.filter((l) => l.from.includes('not yet in force')).length;
export const COUNTS = { laws: LAWS.length, states: states.size, waiting } as const;
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

export const QUESTIONS: readonly Question[] = [
  {
    id: 'works', ask: 'Does it work?', short: 'Does it work?',
    answer: 'One tool saved time. Another showed no clear change.',
    say: 'UCLA tested two AI note-takers with 238 physicians. The physicians reported significant errors in the notes “occasionally”.',
    facts: ['Q1'], gap: 'We have not yet reviewed trials of phone, message or diagnosis tools.',
    more: { label: 'Read the trial closely', href: '/preview/ai/labels/nabla/#trials' }, exhibit: 'trial',
  },
  {
    id: 'told', ask: 'What are patients told?', short: 'What are patients told?',
    answer: 'It depends on the state, and on what the AI does.',
    say: 'Telling a patient is a notice. Asking lets the patient say no. State laws differ on which one a clinic owes.',
    facts: ['Q2', 'Q3', 'Q4'],
    more: { label: 'See the full answer for Texas', href: '/preview/ai/note-taking/texas/' }, exhibit: 'told',
  },
  {
    id: 'pays', ask: 'Who pays when it goes wrong?', short: 'Who pays for mistakes?',
    answer: 'Still unsettled. No contract we read covers the clinic for a wrong note.',
    say: 'We read the published terms of five AI note-takers. None promises to cover a patient’s claim over a wrong note. The facts, state law or a court can still shift the cost.',
    facts: [], gap: 'We found no decided U.S. malpractice case in which AI caused the harm.',
    more: { label: 'Read the investigation', href: '/preview/ai/who-pays/' }, exhibit: 'five',
  },
  {
    id: 'denials', ask: 'Is AI behind a denial?', short: 'Is AI behind denials?',
    answer: 'We found no public count of how often AI denies care.',
    say: 'Medicare Advantage insurers must post yearly figures on the care they approve and refuse in advance. The rule does not ask about AI.',
    facts: ['Q5'], gap: 'We have not read a state law on AI in billing yet.',
    more: { label: 'See state rules for insurers', href: '#uses' }, exhibit: 'form',
  },
  {
    id: 'rules', ask: 'What are the rules?', short: 'What are the rules?',
    answer: 'Mostly state law, and it changes at the border.',
    say: `Congress had passed no health AI law this session, in files to 14 November 2026. Of the ${LAWS.length} state laws we have read, ${WORDS[waiting]} are not in force yet. One federal rule has health programs that take federal funds check decision tools for discrimination.`,
    facts: ['Q6', 'Q7'],
    more: { label: 'See the rules by use and state', href: '#uses' }, exhibit: 'map',
  },
  {
    id: 'do', ask: 'What can a clinic do now?', short: 'What can a clinic do?',
    answer: 'Decide who is allowed to say yes.',
    say: 'Terms can be accepted for a whole clinic. Nabla, an AI note-taker, says that a person who uses it for an organization agrees for that organization, and promises they have the authority to.',
    facts: ['Q8'],
    more: { label: 'See five steps for this week', href: '/preview/ai/who-pays/#week' }, exhibit: 'steps',
  },
];

/** What the laws read so far have a clinic do before AI writes up a visit. */
export const TOLD: readonly { state: string; owed: string; say: string; open?: boolean }[] = [
  { state: 'Rhode Island', owed: 'Tell', say: 'when AI documents a visit' },
  { state: 'Colorado', owed: 'Ask, in writing', say: 'before AI records therapy' },
  { state: 'Texas', owed: 'May have to tell', say: 'when AI takes notes; untested', open: true },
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
  outside?: { say: string; fact: FactId };
}
export const ROADMAP: readonly { id: 'launch' | 'now' | 'later'; title: string; say: string; pieces: readonly Piece[] }[] = [
  {
    id: 'launch', title: 'Out at launch', say: 'Ready for launch, after a final fact check.',
    pieces: [
      { ask: 'Who pays when AI goes wrong?', say: 'An investigation of contracts, court papers and insurance.', href: '/preview/ai/who-pays/' },
      { ask: 'What does this tool ask of us?', say: 'Labels for five AI note-takers.', href: '#labels' },
      { ask: 'Do we have to tell patients?', say: 'The answer for note-taking in Texas.', href: '/preview/ai/note-taking/texas/' },
      { ask: 'How do we write our first AI policy?', say: 'A guide with sample wording for staff, and a chapter on telling and asking patients.' },
    ],
  },
  {
    id: 'now', title: 'Being worked on', say: 'Research has started.',
    pieces: [
      { ask: 'What applies to us?', say: 'Pick a use and a state. The answer covers every state, and says where we found no law.' },
      { ask: 'What happened to that law?', say: 'Laws, bills and federal rules in one record, followed after they are signed.' },
      { ask: 'What about the tool we use?', say: 'Labels for about 25 tools a clinic can buy.' },
    ],
  },
  {
    id: 'later', title: 'After that', say: 'Planned, in this order.',
    pieces: [
      { ask: 'What does AI add to the bill, and what does it take away?', say: 'AI on both sides of an insurance claim.', outside: { say: 'Insurers’ next figures are due 31 March 2027', fact: 'Q5' } },
      { ask: '“HIPAA compliant”, says who?', say: 'Each tool’s badge beside its terms.' },
      { ask: 'How much time does AI really save?', say: 'The trials read together, whoever they favor.' },
      { ask: 'What should a clinic ask for?', say: 'Contract terms and questions, each tied to a finding.' },
      { ask: 'Who is shaping the rules?', say: 'Federal lobbying on health AI.' },
      { ask: 'What changed in a year?', say: 'A yearly report, once we have a year of records.' },
    ],
  },
];
/** The kinds of tools to label after note-takers, in the order being weighed. */
export const KINDS: readonly string[] = ['Phone and scheduling agents', 'Clinical answer tools', 'Coding and billing', 'Prior authorization', 'AI inside the big record systems'];
