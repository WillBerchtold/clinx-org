/**
 * Each state's Medicaid payment to health centers: seven questions, each answered in the words of the
 * state's own documents. Read from src/data/health-centers/medicaid/, made by scripts/hc/medicaid.mjs.
 *
 * Every answer comes with the document's words and their page, the document's address and its date: the
 * day it took effect where it gives one, otherwise what kind of date it carries. A question the documents
 * do not answer says so and gives where to look.
 */
import { parseCsv } from './csv';
import { formatDay } from './hc-records';
import { STATES } from './state-map';

const texts = import.meta.glob('../data/health-centers/medicaid/*.{csv,json}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const text = (name: string): string => {
  const found = Object.entries(texts).find(([path]) => path.endsWith(`/medicaid/${name}`));
  if (!found) throw new Error(`No copy of medicaid/${name}. Run: node scripts/hc/medicaid.mjs <folder> <STATE> ...`);
  return found[1];
};

export const MEDICAID_PATH = '/health-centers/medicaid/';
export const MEDICAID_DATA = '/data/health-centers/medicaid/';
export const TABLE = 'medicaid-by-state.csv';
export const statePath = (code: string): string => `${MEDICAID_PATH}${code.toLowerCase()}/`;
/** CMS's page of each state's Medicaid contacts. */
export const AGENCIES = 'https://www.medicaid.gov/about-us/where-can-people-get-help-medicaid-chip';
/** The federal law on how Medicaid pays health centers. */
export const STATUTE = { href: 'https://www.ssa.gov/OP_Home/ssact/title19/1902.htm', label: 'Social Security Act section 1902(bb)' };

export interface Question {
  field: string;
  /** The question in plain words. */
  ask: string;
}
export const QUESTIONS: readonly Question[] = [
  { field: 'method', ask: 'How does Medicaid pay a health center?' },
  { field: 'base_rate', ask: 'How was each center’s rate first set?' },
  { field: 'yearly_update', ask: 'How does the rate change each year?' },
  { field: 'scope_change', ask: 'What if a center’s services change?' },
  { field: 'managed_care', ask: 'What if a managed care plan pays less?' },
  { field: 'billable_visit', ask: 'What counts as a visit?' },
  { field: 'published_rates', ask: 'Where are the rates posted?' },
];

interface ByHand {
  look_in: Record<string, string>;
  remark: Record<string, string>;
  see_also: Record<string, { field: string; holds: string; label: string }>;
  /** A state's short answer to each question it answers, read from the answers in the table. */
  short: Record<string, Record<string, string>>;
  method_kind: Record<string, 'alternative' | 'pps' | 'tribal' | 'cost'>;
  /** A state page's first sentence, where the general one would say more than the documents do. */
  opening: Record<string, string>;
  compare: { field: string; title: string; column: string }[];
}
const byHand = (): ByHand => JSON.parse(text('by-hand.json')) as ByHand;
export const openingOf = (code: string): string => byHand().opening[code] ?? '';

/** How a state pays, for the map and the opening sentence. "unstated": its documents here do not say. */
export type MethodKind = 'alternative' | 'pps' | 'tribal' | 'cost' | 'unstated';
export const METHOD_WORDS: Record<MethodKind, string> = {
  alternative: 'PPS, with an alternative method',
  pps: 'PPS; its documents state no other method',
  tribal: 'PPS; an alternative only for tribal centers',
  cost: 'Reasonable cost, settled each year',
  unstated: 'Method not stated in its documents',
};
export const methodKind = (code: string): MethodKind => byHand().method_kind[code] ?? 'unstated';

export interface Quote {
  text: string;
  page: string;
  /** The document the words stand in, where it is not the answer's first one. */
  from?: { title: string; url: string; dated: string };
}
export interface Answer {
  answer: string;
  quotes: Quote[];
  document: string;
  url: string;
  spa: string;
  dateKind: string;
  date: string;
  /** The date in words, to follow the document's name: "effective 1 July 2017". */
  dated: string;
}

const both = (days: string[]): string => (days.length < 2 ? (days[0] ?? '') : `${days.slice(0, -1).join(', ')} and ${days.at(-1)}`);

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** A day, or a month or a year where the document prints no more. */
const when = (date: string): string => (date.length === 4 ? date : date.length === 7 ? `${MONTHS[Number(date.slice(5)) - 1]} ${date.slice(0, 4)}` : formatDay(date));

/** The date a document carries, named for what it is. Only an effective day is called one. */
export function dateWords(kind: string, date: string): string {
  if (kind === 'contract' || kind === 'rates') {
    const [from, to] = date.split('/');
    return `${kind === 'contract' ? 'contract period' : 'rates for'} ${formatDay(from!)} to ${formatDay(to!)}`;
  }
  if (kind === 'edition') return `${date} edition`;
  if (kind === 'none') return 'no date given';
  const named: Record<string, string> = { effective: 'effective', approved: 'approved', revised: 'revised', section: 'section revised', published: 'handbook published', history: 'rule last amended', dated: 'dated', updated: 'updated', filed: 'filed' };
  if (!named[kind]) throw new Error(`medicaid: unknown kind of date "${kind}"`);
  return `${named[kind]} ${both(date.split(';').map(when))}`;
}

export interface Asked extends Question {
  status: 'found' | 'not_found' | 'open';
  answers: Answer[];
  /** Where else to look, when the documents do not answer. */
  lookIn: string;
  /** ClinX's own sentences on how the answers read: not quotes. */
  notes: string[];
  /** An answer to another question that bears on this one, shown beside it. */
  beside: { label: string; answer: Answer } | null;
}

export interface StatePage {
  code: string;
  /** "Alaska", "District of Columbia". */
  name: string;
  /** The name as it stands in a sentence: "the District of Columbia". */
  the: string;
  /** How many of the seven questions the documents answer. */
  answered: number;
  questions: Asked[];
  /** ClinX's sentence on several questions at once, shown once at the top of the page. */
  top: string;
  /** ClinX's sentence on the documents that give no date, shown with the list of documents. */
  onUndated: string;
}

let cache: StatePage[] | null = null;

/** Every state with a page, in the order of their codes. */
export function statePages(): StatePage[] {
  if (cache) return cache;
  const rows = parseCsv(text(TABLE));
  const hand = byHand();
  // page-sentences.csv: one field, several fields (the top of the page), or "ALL …" (the list of documents).
  const sentences = parseCsv(text('page-sentences.csv'));
  const answerOf = (r: Record<string, string>): Answer => ({
    answer: r['answer']!,
    quotes: [1, 2, 3]
      .filter((i) => r[`quote_${i}`])
      .map((i) => ({
        text: r[`quote_${i}`]!,
        // A bare number is a page number.
        page: r[`page_${i}`]!.replace(/^\d[\d, -]*$/, 'page $&'),
        ...(r['also_quotes']!.split(' ').includes(String(i)) ? { from: { title: r['also_title']!, url: r['also_url']!, dated: dateWords(r['also_date_kind']!, r['also_date']!) } } : {}),
      })),
    document: r['document_title']!,
    url: r['document_url']!,
    spa: r['spa_number']!,
    dateKind: r['date_kind']!,
    date: r['date']!,
    dated: dateWords(r['date_kind']!, r['date']!),
  });
  cache = [...new Set(rows.map((r) => r['state']!))].map((code) => {
    const mine = rows.filter((r) => r['state'] === code);
    const of = (field: string) => mine.filter((r) => r['field'] === field);
    const questions = QUESTIONS.map((q): Asked => {
      const list = of(q.field);
      if (list.length === 0) throw new Error(`${TABLE}: ${code} has no row for ${q.field}`);
      const see = hand.see_also[`${code}:${q.field}`];
      const beside = see ? of(see.field).find((r) => [r['answer'], r['quote_1'], r['quote_2'], r['quote_3']].join(' ').includes(see.holds)) : undefined;
      return {
        ...q,
        // A rule for some centers only does not answer the question: it stays unanswered, with the rule shown.
        status: (list.find((r) => r['status'] !== 'found')?.['status'] ?? 'found') as Asked['status'],
        answers: list.filter((r) => r['status'] === 'found').map(answerOf),
        lookIn: hand.look_in[`${code}:${q.field}`] ?? '',
        notes: [...sentences.filter((n) => n['state'] === code && n['question'] === q.field).map((n) => n['sentence']!), hand.remark[`${code}:${q.field}`] ?? ''].filter(Boolean),
        beside: see && beside ? { label: see.label, answer: answerOf(beside) } : null,
      };
    });
    const name = STATES.find((s) => s.code === code)!.name;
    const theirs = sentences.filter((n) => n['state'] === code);
    const top = theirs.filter((n) => !n['question']!.startsWith('ALL') && n['question']!.includes(',')).map((n) => n['sentence']).join(' ');
    const onUndated = theirs.filter((n) => n['question']!.startsWith('ALL')).map((n) => n['sentence']).join(' ');
    return { code, name, the: code === 'DC' ? `the ${name}` : name, answered: questions.filter((q) => q.status === 'found').length, questions, top, onUndated };
  });
  return cache;
}

/** The documents a state's answers come from, each once, with the dates its answers carry. */
export function documentsOf(state: StatePage): { title: string; url: string; dates: string[]; spa: string[]; note: string }[] {
  const found = new Map<string, { title: string; url: string; dates: string[]; spa: string[] }>();
  const answers = state.questions.flatMap((q) => q.answers);
  // A second document an answer quotes is listed too, without a number of its own.
  const others = answers.flatMap((a) => a.quotes.flatMap((q) => (q.from ? [{ document: q.from.title, url: q.from.url, dated: q.from.dated, spa: '' }] : [])));
  for (const a of [...answers, ...others]) {
    const d = found.get(a.url) ?? { title: a.document, url: a.url, dates: [], spa: [] };
    if (!d.dates.includes(a.dated)) d.dates.push(a.dated);
    if (a.spa && !d.spa.includes(a.spa)) d.spa.push(a.spa);
    found.set(a.url, d);
  }
  return [...found.values()].map((d) => ({ ...d, note: d.dates.every((dated) => dated === dateWords('none', '')) ? state.onUndated : '' }));
}

export interface Comparison {
  field: string;
  title: string;
  column: string;
  rows: { code: string; name: string; says: string; answered: boolean; dated: string }[];
}

/** The things the states are compared on, one at a time. A short reading is kept only for an answered question. */
export function comparisons(): Comparison[] {
  return byHand().compare.map((thing) => ({
    field: thing.field,
    title: thing.title,
    column: thing.column,
    rows: statePages().map((s) => {
      const q = s.questions.find((x) => x.field === thing.field)!;
      const answered = q.status === 'found';
      const says = !answered ? (q.status === 'open' ? 'No answer here' : 'Not in its documents') : shortOf(s.code, thing.field) || 'See the state’s page';
      return { code: s.code, name: s.name, says, answered, dated: [...new Set(q.answers.map((a) => a.dated))].join('; ') };
    }),
  }));
}

/** The short reading of one state's answer to one question, when one is kept. */
export const shortOf = (code: string, field: string): string => byHand().short[code]?.[field] ?? '';

/** How many states answer a question. */
export const answering = (field: string): number => statePages().filter((s) => s.questions.find((q) => q.field === field)!.status === 'found').length;

/** The day the table was made. */
export const madeDay = (): string => (JSON.parse(text('index.json')) as { made: string }).made;

export const MEDICAID_DOWNLOADS = [
  { name: TABLE, what: 'Each state’s answers to seven questions on Medicaid payment to health centers: every answer with the document’s words, their pages, its address and its date where it gives one' },
  { name: 'medicaid-by-state.json', what: 'The same answers in JSON, state by state and question by question' },
] as const;

const NOT_ADVICE = 'Public information about how Medicaid pays health centers. Not billing, coding or legal advice.';

export function medicaidFile(name: string): string {
  if (name === TABLE) return text(TABLE);
  return `${JSON.stringify({
    about: 'Each state’s Medicaid payment to health centers, question by question, in the words of the state’s own documents. Each answer is as of the date its document carries.',
    note: NOT_ADVICE,
    made: madeDay(),
    states: Object.fromEntries(
      statePages().map((s) => [
        s.code,
        {
          name: s.name,
          page: `https://clinx.org${statePath(s.code)}`,
          ...(s.top ? { clinx_note: s.top } : {}),
          ...(s.onUndated ? { clinx_note_on_undated_documents: s.onUndated } : {}),
          questions: s.questions.map((q) => ({
            field: q.field,
            question: q.ask,
            status: q.status,
            ...(q.notes.length > 0 ? { clinx_notes: q.notes } : {}),
            ...(q.status !== 'found' && q.lookIn ? { where_to_look: q.lookIn } : {}),
            answers: q.answers.map((a) => ({ answer: a.answer, quotes: a.quotes, document: a.document, url: a.url, spa_number: a.spa, date_kind: a.dateKind, date: a.date })),
          })),
        },
      ]),
    ),
  })}\n`;
}
