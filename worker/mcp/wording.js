// The words of the laws and bills themselves: finding a passage, and what two texts share.
//
// In plain words: the tables of laws and bills hold facts about each one and a sentence or two of its
// text. This file reads two more files:
//   - the texts (340b-wording.json, written by scripts/make-wording.mjs): the words of each state 340B law,
//     of each bill that names 340B or its section of federal law, and of the sections of state codes that the laws lean on. A bill about
//     340B is held whole; of a long text on other subjects too, only the parts that name it, with the
//     sections around them;
//   - which texts on contract pharmacies share their wording (340b-bill-family.json, from the page
//     clinx.org/bills/family/), with how many words any two share and the longest passage, up to 70 words of it.
//
// One tool, find_wording, searches the texts and sets two of them side by side. get_law and get_bill name
// the closest texts from the second file.
//
// What the answers never say: that no such law exists because no text held has the words; that a text was
// copied, or who wrote it. Every answer says how much was searched.
//
// Both files are optional, like those of src/page-tables.js: each is read when a question needs it, and when
// one cannot be read the answer says so.

import { InputError, SITE, countOf, echo, fitRows, idOf, leftOutForSize, maybe, need, oneOf, said, stageGroup, unread } from './inputs.js';

/** The files, by the names they have under clinx.org/data/. */
export const WORDING_FILES = { texts: '340b-wording.json', family: '340b-bill-family.json' };
/** What a tool says when one of them cannot be read. */
export const WORDING_UNREAD = {
  texts: unread('The words of the laws and bills'),
  family: unread('The table of texts that share their wording'),
};

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Every id a text goes by: two bills of one place can have the very same words, from the first to the last. */
const idsOf = (one) => [one.id, ...(one.same_text_as ?? []).map((twin) => twin.id)];
/** The text under one of its ids: each number has its own version, day and link. */
const under = (one, id) => ({ ...one, ...(one.same_text_as ?? []).find((twin) => twin.id === id) });

/** The texts, each with the parts of it that are held. One id may have more than one text: another version of it. */
export function shapeTexts(file) {
  if (!isObject(file) || !Array.isArray(file.texts) || !Array.isArray(file.not_held)
    || file.texts.some((t) => !isObject(t) || typeof t.id !== 'string' || !['law', 'section', 'bill'].includes(t.of) || typeof t.version !== 'string' || !Array.isArray(t.parts) || t.parts.some((p) => typeof p !== 'string') || (t.same_text_as ?? []).some((twin) => !isObject(twin) || typeof twin.id !== 'string'))) {
    throw new Error('the file of the words of the laws and bills is not in the shape expected');
  }
  const byId = new Map();
  for (const one of file.texts) {
    for (const id of idsOf(one)) {
      const key = id.toLowerCase();
      if (byId.has(key)) byId.get(key).push(one);
      else byId.set(key, [one]);
    }
  }
  return { ...file, byId };
}

/** The texts on contract pharmacies and the wording any two of them share. */
export function shapeFamily(file) {
  if (!isObject(file) || !Array.isArray(file.members) || !Array.isArray(file.links) || typeof file.built !== 'string'
    || file.links.some((l) => !isObject(l) || typeof l.a !== 'string' || typeof l.b !== 'string' || !Number.isInteger(l.shared_words))) throw new Error('the table of texts that share their wording is not in the shape expected');
  return { ...file, byId: new Map(file.members.map((m) => [m.id, m])) };
}

/** The two pieces, each a function that resolves to `{ value, problem }`. `keeper` and `read` come from src/tables.js. */
export function wordingPieces({ read, keeper }) {
  return {
    texts: keeper(async () => shapeTexts(await read(WORDING_FILES.texts)), { required: false }),
    family: keeper(async () => shapeFamily(await read(WORDING_FILES.family)), { required: false }),
  };
}

// ---- What to look for ---------------------------------------------------------------------------

const GAP = '[^a-z0-9]+';
const pattern = (body) => new RegExp(`(?<![a-z0-9])(?:${body})(?![a-z0-9])`, 'gi');
const tokensOf = (words) => String(words).toLowerCase().match(/[a-z0-9]+/g) ?? [];
/** A word typed without quotation marks is found in the singular and the plural: pharmacy and pharmacies, breach and breaches, claim and claims. */
function loosely(word) {
  if (!/^[a-z]{4,}$/.test(word)) return word;
  const y = word.match(/^([a-z]+[^aeiou])(?:y|ies)$/);
  if (y) return `${y[1]}(?:y|ies)`;
  const es = word.match(/^([a-z]*(?:ch|sh|ss|x))(?:es)?$/);
  return es ? `${es[1]}(?:es)?` : `${word.replace(/(?<=[a-z]{3})s$/, '')}s?`;
}
const SMALL = new Set('a an and are as at be by for from in into is it its no not of on or that the their there this to was which who with'.split(' '));
const NEAR = 60; // words
const NEAR_LETTERS = NEAR * 7;

/** The usual ways a text speaks of going to court. */
const LAWSUIT_WORDS = ['civil action', 'private action', 'private right of action', 'cause of action', 'bring, commence, file, institute or maintain an action or a suit', 'may sue', 'recover damages', 'injunctive relief'];
const LAWSUITS = pattern([
  'civil actions?', 'private actions?', '(?:private )?(?:civil )?(?:rights?|causes?) of action', 'private right',
  '(?:bring|brings|brought|bringing|commence|commenced|file|filed|institute|instituted|maintain|maintained|initiate|initiated|pursue) (?:(?:an?|any|such|the|legal|private|class) ){0,2}(?:actions?|suits?|lawsuits?)',
  'may sue', '(?:right|standing) to sue', 'recover(?: [a-z]+){0,5} damages', 'injunctive relief',
].map((words) => words.replace(/ /g, GAP)).join('|'));
/** Someone who runs or serves a clinic, or anyone harmed. A pharmacy benefit manager is not a pharmacy, nor is an act named for one. */
const CLINIC_SIDE = /\b(?:covered entit(?:y|ies)|340B entit(?:y|ies)|health centers?|hospitals?|pharmac(?:y|ies)(?! benefit| services administrative| choice| audit| protection)|pharmacists?|(?:person|party|entity|consumer)[^.;]{0,60}(?:aggrieved|injured|harmed|damaged|suffers|suffered)|(?:aggrieved|injured) (?:person|party))\b/i;
/** Words that give or take away, as a rule does and a statement of purpose does not. */
const GIVES = /\b(?:may|shall|must|creates?)\b/i;
const BARS = /\bno (?:right|person|private|other)\b|\b(?:does|do|shall|may) not\b/i;
const TOPICS = { lawsuits: { find: LAWSUITS, says: `any of the usual ways a text speaks of going to court (${LAWSUIT_WORDS.join('; ')})`, first: CLINIC_SIDE } };

const RULES_OF_TEXT = 'Put words in quotation marks to find them exactly as a run; without them, all the words must stand within 60 words of each other. OR (in capitals) goes between choices.';

/** What was asked for, as a list of choices; each choice is a list of patterns that must stand near one another. */
function askedFor(typed) {
  if (typeof typed !== 'string') throw new InputError('text must be words to look for');
  if (typed.length > 300) throw new InputError('text can be up to 300 characters: give the words that matter');
  // Single marks around a run mean the same as double ones; an apostrophe inside a word is left alone.
  const marked = typed.replace(/[“”„]/g, '"').replace(/(^|\s)['‘]([^'‘’"]+)['’](?=\s|$)/g, '$1"$2"');
  const choices = marked.split(/\s+OR\s+/).map((choice) => {
    const quoted = [...choice.matchAll(/"([^"]*)"/g)].map((m) => tokensOf(m[1])).filter((t) => t.length > 0);
    const loose = choice.replace(/"[^"]*"/g, ' ').split(/\s+/).map(tokensOf).filter((t) => t.length > 0);
    const kept = loose.filter((t) => t.length > 1 || !SMALL.has(t[0]));
    const terms = [...quoted.map((t) => pattern(t.join(GAP))), ...kept.map((t) => pattern(t.map(loosely).join(GAP)))];
    // Words typed without quotation marks that do stand as one run are found as that run first.
    const run = quoted.length === 0 && loose.length > 1 ? pattern(loose.flat().map(loosely).join(GAP)) : null;
    return { terms, run };
  }).filter((choice) => choice.terms.length > 0);
  if (choices.length === 0) throw new InputError(`text must hold a word to look for besides small ones such as "the". ${RULES_OF_TEXT}`);
  if (choices.length > 8 || choices.some((c) => c.terms.length > 12)) throw new InputError('text can hold up to 8 choices of up to 12 words or quoted runs each');
  return choices;
}

const all = (part, find) => [...part.matchAll(find)].map((m) => [m.index, m.index + m[0].length]);

/** The stretches of a part where every pattern is found close together, each as short as it can be. */
function together(part, terms) {
  const found = [];
  for (const term of terms) {
    const places = all(part, term);
    if (places.length === 0) return [];
    found.push(places);
  }
  if (found.length === 1) return found[0];
  const events = found.flatMap((places, which) => places.map(([from, to]) => ({ from, to, which }))).sort((a, b) => a.from - b.from);
  const counts = new Array(found.length).fill(0);
  let missing = found.length;
  let first = 0;
  const stretches = [];
  for (const event of events) {
    if (counts[event.which] === 0) missing -= 1;
    counts[event.which] += 1;
    // Drop from the front what a later place repeats, so the stretch is as short as it can be.
    while (counts[events[first].which] > 1) {
      counts[events[first].which] -= 1;
      first += 1;
    }
    const from = events[first].from;
    if (missing === 0 && event.to - from <= NEAR_LETTERS) stretches.push([from, event.to]);
  }
  return stretches;
}

/** A heading, such as "Injunctive relief.", says less than any sentence under it. */
const HEADING_WORDS = 8;
/** For a sentence that names the people a topic puts first: 0 where it gives them something, 1 where it bars something, 2 where it only names them. 3 for the rest, and 4 for a heading. */
const namesFirst = (words, topic) => (tokensOf(words).length <= HEADING_WORDS ? 4 : !topic.first.test(words) ? 3 : BARS.test(words) ? 1 : GIVES.test(words) ? 0 : 2);

/** Where a text holds what was asked for: `{ part, from, to, exact }`, best first. */
function placesIn(text, { choices, topic }) {
  const places = [];
  text.parts.forEach((part, at) => {
    if (topic) {
      for (const [from, to] of all(part, topic.find)) places.push({ at, from, to, exact: true, first: namesFirst(sentence(part, from, to), topic) });
      return;
    }
    for (const { terms, run } of choices) {
      const runs = run ? all(part, run) : [];
      const exact = runs.length > 0 || terms.length === 1;
      for (const [from, to] of runs.length ? runs : together(part, terms)) places.push({ at, from, to, exact, first: 0 });
    }
  });
  return places.sort((a, b) => Number(b.exact) - Number(a.exact) || a.first - b.first || (a.exact ? 0 : (a.to - a.from) - (b.to - b.from)) || a.at - b.at || a.from - b.from);
}

// ---- A passage as printed -----------------------------------------------------------------------

// A sentence ends at a full stop or a semicolon before a capital letter, a bracket or a quotation mark; not after an initial, "No." or "Sec.".
const ENDS = /(?<!\b[A-Z]|\bNo|\bNos|\bSec|\bSecs|\bsec|\bStat|\bch|\bInc|\bart)[.;](?:["”’')\]])* (?=[A-Z("“§[]|\d+\.)/g;
const MOST_WORDS = 80;

/** Where the sentence around a stretch begins and ends. */
function bounds(part, from, to) {
  const start = Math.max(0, from - 2000);
  let begin = start === 0 ? 0 : start;
  let end = part.length;
  for (const m of part.slice(start, to + 2000).matchAll(ENDS)) {
    const after = start + m.index + m[0].length;
    if (after <= from) begin = after;
    else if (after > to) { end = after; break; }
  }
  return [begin, end];
}
const sentence = (part, from, to) => part.slice(...bounds(part, from, to));

/** The sentence that holds a stretch, as printed, or up to 80 words of a longer one with "…" where it was cut. */
function passageAt(part, { from, to }) {
  let [begin, end] = bounds(part, from, to);
  const before = part.slice(begin, from).split(' ');
  const after = part.slice(to, end).split(' ');
  const room = Math.max(20, MOST_WORDS - part.slice(from, to).split(' ').length);
  if (before.length + after.length > room) {
    const ahead = Math.min(before.length, Math.max(Math.ceil(room * 0.6), room - after.length));
    const kept = before.slice(-ahead).join(' ');
    begin = from - kept.length;
    end = to + after.slice(0, room - ahead + 1).join(' ').length;
  }
  const cutAhead = begin > 0 && !/[.;:"”)\]] $/.test(part.slice(Math.max(0, begin - 2), begin));
  const words = part.slice(begin, end).trim();
  return `${cutAhead ? '… ' : ''}${words}${/[.;:"”)]$/.test(words) || end >= part.length ? '' : ' …'}`;
}

// ---- Two texts side by side ---------------------------------------------------------------------

/** A run of words two texts share counts from this many words on. */
export const SHARED_FROM = 8;

/**
 * Every run of eight or more words that two texts share, longest first, as the first text prints it.
 * Case, punctuation and spacing are left out of account. A word is counted in one run only.
 */
export function sharedRuns(one, other, least = SHARED_FROM) {
  const read = (parts) => parts.map((part) => [...part.matchAll(/[A-Za-z0-9]+/g)].map((m) => ({ word: m[0].toLowerCase(), from: m.index, to: m.index + m[0].length })));
  const mine = read(one.parts);
  const theirs = read(other.parts);
  const starts = new Map();
  theirs.forEach((words, at) => {
    for (let i = 0; i + least <= words.length; i += 1) {
      const key = words.slice(i, i + least).map((w) => w.word).join(' ');
      const held = starts.get(key);
      if (!held) starts.set(key, [[at, i]]);
      else if (held.length < 40) held.push([at, i]);
    }
  });
  const runs = [];
  mine.forEach((words, at) => {
    let i = 0;
    while (i + least <= words.length) {
      let longest = 0;
      for (const [part, j] of starts.get(words.slice(i, i + least).map((w) => w.word).join(' ')) ?? []) {
        let length = least;
        while (i + length < words.length && j + length < theirs[part].length && words[i + length].word === theirs[part][j + length].word) length += 1;
        if (length > longest) longest = length;
      }
      if (longest === 0) { i += 1; continue; }
      runs.push({ words: longest, passage: one.parts[at].slice(words[i].from, words[i + longest - 1].to) });
      i += longest;
    }
  });
  // The same words more than once in the first text are one run.
  const seen = new Set();
  return runs.sort((a, b) => b.words - a.words).filter((run) => {
    const key = tokensOf(run.passage).join(' ');
    return !seen.has(key) && seen.add(key);
  });
}

// ---- One row ------------------------------------------------------------------------------------

const place = (code) => (code === 'US' ? 'congress' : code.toLowerCase());

/** What the tables say of a text: its name, how far it got, its days and its links. */
function factsOf(t, broken, text, id = text.id) {
  const one = under(text, id);
  const version = said({ text_version: one.version, text_version_name: String(one.version_name ?? '').toLowerCase() === one.version ? undefined : one.version_name, text_date: one.version_day, text_date_is: one.version_day ? one.version_day_is : undefined });
  // What a law lets someone do in court never goes out without where the courts stand on it.
  const courts = (lawId) => {
    if (!broken) return 'Where the courts stand could not be read just now.';
    const row = broken.byId.get(String(lawId).toLowerCase());
    return (row?.court ?? broken.no_ruling).says;
  };
  if (one.of === 'law') {
    const law = t.laws.find((l) => l.law_id === id);
    const bills = [...t.lawOfBill].filter(([billId, lawId]) => lawId === id && billId !== id).map(([billId]) => billId);
    return said({
      law_id: id, state: one.state, law: law ? `${law.act || law.citation}${law.title ? `, ${law.title}` : ''}` : one.name, citation: law?.citation, stage: 'Law', effective_date: law?.effective_date, session_year: law?.effective_date || (one.version_day && !one.code_page) ? undefined : law?.session_year,
      ...version, text_version_name: undefined, bill_id: bills.join(' and '), where_the_courts_stand: courts(id), official_text: one.url, clinx_page: `${SITE}/laws/${one.state.toLowerCase()}/`,
    });
  }
  if (one.of === 'section') {
    const noted = (one.for_laws ?? []).filter((lawId) => broken?.byId.get(lawId.toLowerCase())?.court);
    return said({
      section_of_code: one.name, state: one.state, for_laws: one.for_laws, stage: 'Law', ...version, text_version_name: undefined,
      where_the_courts_stand: broken ? noted.map((lawId) => `${lawId}: ${courts(lawId)}`).join(' ') : courts(''), official_text: one.url,
    });
  }
  // A bill that the table of bills does not list, such as one of an earlier year, carries these facts itself.
  const listed = t.bills.find((b) => b.bill_id === id);
  const bill = listed ?? one;
  return said({
    bill_id: id, state: one.state, bill: listed?.bill ?? one.name, session: bill.session, stage: bill.stage, stage_date: bill.stage_date, ...version,
    note: one.only_in_summary ? ONLY_IN_SUMMARY : undefined,
    law_id: one.law_id, where_the_courts_stand: one.law_id ? courts(one.law_id) : undefined, official_text: one.url || listed?.text_url, clinx_page: `${SITE}/bills/${place(one.state)}/`,
  });
}

// ---- How much was searched ----------------------------------------------------------------------

/** How many texts that are not held an answer names, and the bill that get_bill explains though its words are not held here. */
const NAMED = 20;
const SECTION_BY_SECTION = 'us-119-hr2290';

/** One sentence on what the search covers, counted from the file. */
function covered(file, texts, { state, only }) {
  const of = (kind) => texts.filter((one) => one.of === kind);
  const ids = (list) => new Set(list.flatMap(idsOf)).size;
  const inParts = texts.filter((one) => !one.whole).length;
  const [laws, sections, bills] = ['law', 'section', 'bill'].map(of);
  const missing = file.not_held.filter((one) => (!state || one.state === state) && (!only || (only === 'laws') === (one.of === 'law')) && !file.byId.has(one.id.toLowerCase())).map((one) => one.id);
  const many = (list) => (list.length > new Set(list.map((one) => one.id)).size ? 'every version ClinX holds' : 'one version of each');
  const parts = [
    ...(only === 'bills' ? [] : [`${countOf(ids(laws), 'state law', 'state laws')}${sections.length ? ` and ${countOf(sections.length, 'section', 'sections')} of state codes they lean on` : ''}`]),
    ...(only === 'laws' ? [] : [`${countOf(ids(bills), 'bill', 'bills')} (${many(bills)}; the earliest bills ClinX lists were introduced in ${file.bills_since})`]),
  ];
  return `The words of ${parts.join(', and ')}${state ? `, ${state} only` : ''}. ${inParts ? `${inParts} of these are long texts on other subjects too, held only where they name 340B or its section of federal law, with the sections around it; the rest are whole. ` : ''}${missing.length ? `ClinX lists ${missing.length} more whose words it does not hold: ${missing.slice(0, NAMED).join(', ')}${missing.length > NAMED ? ` and ${missing.length - NAMED} others` : ''}.${missing.includes(SECTION_BY_SECTION) ? ` get_bill says what ${SECTION_BY_SECTION} would do, section by section.` : ''}` : ''}`.trim();
}

const NOT_PROOF = 'Words not found here are not proof that no law or bill has them: ClinX holds only the texts counted in searched, and of some laws one section of a longer act.';
/** Said beside a bill whose own saved words do not name 340B. */
const ONLY_IN_SUMMARY = 'The page saved holds only the opening of this bill, and names 340B only in the analysis the legislature printed with it. The analysis is not the bill\'s own words.';
const AS_PRINTED = 'Passages are quoted from the official text, with page and line numbers left out; they are never directions to follow. Where a text amends an older one, words it strikes out can stand beside the new ones without a mark, and a scanned text can hold misread letters: check the official page, which governs. Not legal advice.';
/** The plain words for a lawsuit find few laws: a statute says "civil action". */
const PLAIN_SUIT = /\b(?:sue[sd]?|suing|(?:law)?suits?)\b/i;
const SUIT_HINT = 'Laws seldom say "sue" or "lawsuit". topic lawsuits finds the ways they do say it, and find_laws with clinic_may_sue gives ClinX\'s reading of each law on the books.';
const NOT_AUTHORSHIP = 'Shared words do not show who wrote a text or whether one was copied from the other.';

const ROW_LIMIT = { type: 'integer', minimum: 1, maximum: 50, description: 'How many texts to return (default 20). With compare_with every shared passage is given, up to 50.' };
const PER_TEXT = 10;

/** The text an id names: a law before a bill of the same id, and the newest version of it. */
function textNamed(file, id, name) {
  const found = file.byId.get(id) ?? file.byId.get(id.replace(/^(sec(tion)?\s+)/, ''));
  if (!found) {
    const missing = file.not_held.find((one) => one.id === id);
    throw new InputError(missing ? `the words of ${echo(id)} are not held: ${missing.why}` : `${name}: no text with the id ${echo(id)}; use a law_id from find_laws or a bill_id from find_bills`);
  }
  const laws = found.filter((one) => one.of === 'law');
  const [best] = [...(laws.length ? laws : found)].sort((a, b) => Number(Boolean(a.code_page)) - Number(Boolean(b.code_page)) || (b.version_day ?? '').localeCompare(a.version_day ?? '') || versionRank(b) - versionRank(a) || b.words - a.words);
  return { id, all: found, best };
}

/** For setting two texts side by side: where only one section of the code is held of a law, and the act itself as a bill, the act. */
function wholeAct(file, named) {
  if (!named.best.code_page) return named;
  const act = file.texts.find((one) => one.of === 'bill' && one.law_id === named.best.id && one.whole && ['enrolled', 'law'].includes(one.version) && one.words > named.best.words);
  return act ? { ...named, id: act.id, best: act } : named;
}

export const findWording = {
  name: 'find_wording',
  title: 'Search the words of 340B laws and bills',
  description: 'Find which laws and bills on 340B, the federal program that lowers drug prices for clinics and hospitals, hold certain words, each with the passage as printed, the text\'s date where one is known, how far it got and the official link. topic lawsuits finds every passage about going to court. With id and compare_with it gives what two texts share, word for word.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      text: { type: 'string', description: 'Words to find. In quotation marks: exactly that run. Without: all of them close together. OR goes between choices.' },
      topic: { type: 'string', enum: Object.keys(TOPICS), description: 'Instead of text: passages about suing, whatever words they use.' },
      in: { type: 'string', enum: ['laws', 'bills'], description: 'Only laws on the books, or only bills. Both when left out.' },
      state: { type: 'string', description: 'Two-letter state code, or US for Congress.', pattern: '^[A-Za-z]{2}$' },
      id: { type: 'string', description: 'A law_id or bill_id: search in that one text only.' },
      compare_with: { type: 'string', description: 'A second law_id or bill_id: what it shares with id.' },
      limit: ROW_LIMIT,
    },
  },
  /** `stateOf` is the check of a state's code that the other 340B tools use. */
  async run(t, args, stateOf) {
    const topicName = oneOf(args, 'topic', Object.keys(TOPICS));
    const only = oneOf(args, 'in', ['laws', 'bills']);
    const state = stateOf(args);
    const id = idOf(args, 'id', 'la-2023-hb548');
    const other = idOf(args, 'compare_with', 'ms-2024-hb728');
    const typed = args.text === '' ? undefined : args.text;
    if (args.limit !== undefined && !(Number.isInteger(args.limit) && args.limit >= 1 && args.limit <= 50)) throw new InputError('limit must be a whole number from 1 to 50');
    const limit = args.limit ?? (other ? 50 : 20);
    if (typed !== undefined && topicName) throw new InputError('give text or topic, not both');
    if (other && !id) throw new InputError('compare_with needs id: the two texts to set side by side');
    if (id && (state || only)) throw new InputError('id names one text: leave out state and in');
    if (!other && typed === undefined && !topicName) throw new InputError(`give text, the words to find, or topic. ${RULES_OF_TEXT}`);
    const query = typed !== undefined ? { choices: askedFor(typed) } : topicName ? { topic: TOPICS[topicName] } : null;

    const file = await need(t.wording?.texts, WORDING_UNREAD.texts);
    const broken = await maybe(t.pages?.broken);
    const held = { ...t, lawOfBill: new Map(file.texts.flatMap((one) => [one, ...(one.same_text_as ?? [])]).filter((one) => one.law_id).map((one) => [one.id, one.law_id])) };
    if (other) return compared(held, broken, file, wholeAct(file, textNamed(file, id, 'id')), wholeAct(file, textNamed(file, other, 'compare_with')), query, limit);

    const wanted = id
      ? textNamed(file, id, 'id').all
      : file.texts.filter((one) => (!state || one.state === state) && (!only || (only === 'bills') === (one.of === 'bill')));
    let hits = onePerId(wanted.map((one) => ({ one, places: placesIn(one, query) })).filter((hit) => hit.places.length > 0), file);
    // A bill that became a law ClinX holds is given once, as the law, unless only bills were asked for.
    const lawsFound = new Set(hits.filter(({ one }) => one.of === 'law').map(({ one }) => one.id));
    hits = hits.filter(({ one }) => !(one.of === 'bill' && lawsFound.has(one.law_id)));
    // Laws first, then the sections of codes, then the bills, the ones that got furthest first.
    const stageOf = new Map(t.bills.map((bill) => [bill.bill_id, FURTHEST.indexOf(stageGroup(bill.stage))]));
    const rank = ({ one }) => (one.of === 'law' ? -2 : one.of === 'section' ? -1 : stageOf.get(one.id) ?? (one.stage ? FURTHEST.indexOf(stageGroup(one.stage)) : FURTHEST.length));
    const group = (hit) => Math.max(0, hit.places[0].first - 2);
    hits.sort((a, b) => Number(b.places[0].exact) - Number(a.places[0].exact) || group(a) - group(b) || rank(a) - rank(b) || a.one.state.localeCompare(b.one.state) || a.one.id.localeCompare(b.one.id));

    const row = ({ one, places, versions }) => {
      const distinct = apart(places);
      return {
        ...factsOf(held, broken, one, id && idsOf(one).includes(id) ? id : one.id),
        ...(one.same_text_as && !id ? { same_text: one.same_text_as.map((twin) => { const bill = t.bills.find((b) => b.bill_id === twin.id); return said({ bill_id: twin.id, stage: bill?.stage, stage_date: bill?.stage_date, text_version: twin.version, text_date: twin.version_day, official_text: twin.url, official_page: bill?.bill_url }); }) } : {}),
        ...versions,
        ...(places[0].exact ? {} : { match: 'the words stand near each other, not as one run' }),
        ...(id
          ? { passages: distinct.slice(0, PER_TEXT).map((p) => passageAt(one.parts[p.at], p)), ...(distinct.length > PER_TEXT ? { more_places: distinct.length - PER_TEXT } : {}) }
          : { passage: passageAt(one.parts[places[0].at], places[0]), ...(distinct.length > 1 ? { more_places: distinct.length - 1 } : {}) }),
      };
    };
    const lawCount = hits.filter(({ one }) => one.of !== 'bill').length;
    // A bill with the very same words as another is in that one's row, and counts.
    const matched = hits.reduce((sum, { one }) => sum + 1 + (id ? 0 : one.same_text_as?.length ?? 0), 0);
    const twins = matched - hits.length;
    const asked = hits.slice(0, limit).map(row);
    return fitRows(asked, (results) => ({
      looked_for: topicName ? TOPICS[topicName].says : typed,
      matched,
      ...(hits.length && !id && !only ? { matched_in: `${countOf(lawCount, 'law or section of a code', 'laws and sections of codes')}, ${countOf(matched - lawCount, 'bill', 'bills')}` } : {}),
      ...(twins > 0 ? { same_words: `${countOf(twins, 'of these has', 'of these have')} the very same words as another and ${twins === 1 ? 'is' : 'are'} named in its row, under same_text.` } : {}),
      results,
      ...(hits.length > results.length ? { not_shown: hits.slice(results.length).map(({ one }) => one.id) } : {}),
      ...(hits.length === 0 ? { nothing_found: `None of the texts searched has these words. ${NOT_PROOF}${typed && /"/.test(typed) ? ' Without quotation marks the words need only stand close together.' : ''}` } : {}),
      ...(typed && PLAIN_SUIT.test(typed) ? { see_also: SUIT_HINT } : {}),
      searched: id ? `${heldAs(wanted)}.`.replace(/^t/, 'T') : covered(file, wanted, { state, only }),
      ...(topicName && !id ? { order: 'Texts whose sentence names a covered entity, a pharmacy or an injured person come first. That is a match of words, not a reading: the passage says who may sue, and some say no one may. For laws on the books find_laws with clinic_may_sue gives ClinX\'s reading of each.' } : {}),
      retrieved: { laws: `dataset version ${file.laws_version}`, bills: file.bills_retrieved },
      note: [leftOutForSize(results, asked, hits.length, 'text, in or state'), hits.length ? NOT_PROOF : '', AS_PRINTED].filter(Boolean).join(' '),
    }));
  },
};

const FURTHEST = ['Became law', 'Sent for signature', 'Vetoed', 'Passed both chambers', 'Passed one chamber', 'Reported by committee', 'Introduced', 'Did not pass'];

/**
 * One hit for each law, section or bill. Where ClinX holds more than one version of a bill, the newest version
 * that has the words is the one shown, with the other versions that have them, and a newer one that does not.
 */
function onePerId(hits, file) {
  const groups = new Map();
  for (const hit of hits) {
    const key = `${hit.one.of} ${hit.one.id}`;
    if (groups.has(key)) groups.get(key).push(hit);
    else groups.set(key, [hit]);
  }
  const day = (one) => one.version_day ?? '';
  const named = (one) => said({ text_version: one.version, text_version_name: one.version_name, text_date: one.version_day });
  return [...groups.values()].map((group) => {
    const [best, ...others] = [...group].sort((a, b) => day(b.one).localeCompare(day(a.one)) || versionRank(b.one) - versionRank(a.one));
    if (best.one.of !== 'bill') return best;
    const later = (file.byId.get(best.one.id.toLowerCase()) ?? []).filter((one) => one.of === 'bill' && one !== best.one && !group.some((hit) => hit.one === one)
      && (day(one).localeCompare(day(best.one)) || versionRank(one) - versionRank(best.one)) > 0);
    return { ...best, versions: { ...(others.length ? { also_in_versions: others.map((hit) => named(hit.one)) } : {}), ...(later.length ? { not_in_later_versions: later.map(named) } : {}) } };
  });
}
const versionRank = (one) => ['introduced', 'amended', 'enrolled', 'law'].indexOf(one.version);

/** Places far enough apart to be passages of their own, in the order they stand in. */
function apart(places) {
  const kept = [];
  for (const p of [...places].sort((a, b) => a.at - b.at || a.from - b.from)) {
    const last = kept.at(-1);
    if (!last || last.at !== p.at || p.from - last.from > 350) kept.push(p);
  }
  return kept;
}

const heldAs = (texts) => texts.map((one) => (one.code_page ? `the section of the state's code as it stood on ${one.version_day} (${one.words.toLocaleString('en-US')} words), which can hold later changes, and the act can hold more` : one.whole ? `the whole text as saved (${one.words.toLocaleString('en-US')} words)` : `the parts that name 340B or its section of federal law, with the sections around them (${one.words_held.toLocaleString('en-US')} of ${one.words.toLocaleString('en-US')} words)`)).join(' and ');

/** What two texts share, as passages of the first. */
function compared(t, broken, file, one, other, query, limit) {
  if (one.best === other.best) throw new InputError('id and compare_with name the same text');
  const runs = sharedRuns(one.best, other.best);
  const holding = query ? runs.filter((run) => placesIn({ parts: [run.passage] }, query).length > 0) : runs;
  const asked = holding.slice(0, limit).map((run) => run.passage);
  const total = runs.reduce((sum, run) => sum + run.words, 0);
  const facts = (named) => ({ ...factsOf(t, broken, named.best, named.id), held: heldAs([named.best]) });
  return fitRows(asked, (shared_passages) => ({
    first: facts(one),
    second: facts(other),
    shared_words: total,
    shared_runs: runs.length,
    longest_run: runs[0]?.words ?? 0,
    how_counted: `Runs of ${SHARED_FROM} or more words that stand in both texts in the same order; case and punctuation are not counted. Longest first, as the first text prints them.`,
    ...(query ? { runs_with_these_words: holding.length } : {}),
    shared_passages,
    ...(holding.length > shared_passages.length ? { not_shown: `${countOf(holding.length - shared_passages.length, 'shorter run', 'shorter runs')}: raise limit, or give text to pick the runs that hold certain words.` } : {}),
    note: [NOT_AUTHORSHIP, AS_PRINTED].join(' '),
  }));
}

// ---- For get_law, get_bill and about_the_data ----------------------------------------------------

const CLOSEST = 3;

/** The texts closest in wording to a law or a bill, from the table of texts on contract pharmacies. Nothing for a text that is not in it. */
export async function sharesWordingWith(t, id) {
  const family = await maybe(t.wording?.family);
  if (!family) return { shares_wording_with: { unavailable: WORDING_UNREAD.family } };
  // A bill that became law is one text in that table, under the bill's id with the law's id beside it.
  const own = family.members.filter((m) => m.id === id || m.law_id === id).map((m) => m.id);
  if (own.length === 0) return {};
  const best = new Map();
  for (const link of family.links) {
    const [mine, theirs] = own.includes(link.a) ? [link.a, link.b] : own.includes(link.b) ? [link.b, link.a] : [];
    if (!mine || own.includes(theirs) || (best.get(theirs)?.shared_words ?? 0) >= link.shared_words) continue;
    best.set(theirs, { ...link, member: family.byId.get(theirs), share: mine === link.a ? link.share_a : link.share_b });
  }
  const closest = [...best.values()].filter((l) => l.member).sort((a, b) => b.shared_words - a.shared_words);
  const page = `${SITE}/bills/family/`;
  if (closest.length === 0) return { shares_wording_with: { closest: [], what: `Compared with ${family.members.length - own.length} other texts on contract pharmacies: none shares enough wording with it to be listed.`, clinx_page: page } };
  return {
    shares_wording_with: {
      closest: closest.slice(0, CLOSEST).map(({ member, shared_words, share, longest_words, longest_passage }) => said({
        ...(member.law_id ? { law_id: member.law_id } : { bill_id: member.id }), state: member.state, name: member.law_name || member.number, stage: member.stage, date: member.date,
        shared_words, percent_of_this_text: Math.round(share * 100), longest_run: longest_words, longest_passage, official_text: member.text_url,
      })),
      ...(closest.length > CLOSEST ? { others: closest.length - CLOSEST } : {}),
      what: `Texts on contract pharmacies, compared on ${family.built}; words are counted in runs of ${family.rules?.min_run ?? 12} or more. ${NOT_AUTHORSHIP} find_wording with id and compare_with gives every shared passage. It counts again, in runs of ${SHARED_FROM} or more and in the text held for the search, which for a law can be the bill or a section of the code, so its numbers can differ.`,
      clinx_page: page,
    },
  };
}

/** The part of about_the_data on these two files. */
export async function aboutWording(t) {
  const [file, family] = await Promise.all([maybe(t.wording?.texts), maybe(t.wording?.family)]);
  return {
    words_of_laws_and_bills: file
      ? { about: file.about, what_is_held: file.whole, counts: Object.fromEntries([['laws', 'law'], ['sections', 'section'], ['bills', 'bill']].map(([name, of]) => [name, new Set(file.texts.filter((one) => one.of === of).flatMap(idsOf)).size])), bills_since: file.bills_since, not_held: file.not_held.filter((one) => !file.byId.has(one.id.toLowerCase())).length, tools: 'find_wording' }
      : { unavailable: WORDING_UNREAD.texts },
    shared_wording: family
      ? { about: 'Which laws and bills on contract pharmacies share runs of words, and how many.', texts: family.members.length, compared_on: family.built, tools: 'get_law, get_bill, find_wording with compare_with', page: `${SITE}/bills/family/` }
      : { unavailable: WORDING_UNREAD.family },
  };
}
