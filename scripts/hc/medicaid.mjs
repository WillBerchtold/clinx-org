// Each state's Medicaid payment to health centers: turns one file a state into the site's own table,
// src/data/health-centers/medicaid/medicaid-by-state.csv.
//
//   node scripts/hc/medicaid.mjs <folder> [STATE ...]     (no state named: every file in <folder>/final)
//
// <folder> holds final/<STATE>.csv (the rows of each state) and lists/ to lists-4/ (each document's address,
// matched by the SHA-256 of the saved file). The states named are replaced; states already in the table stay,
// so more are added by running it again. Massachusetts and Rhode Island are taken from the site's earlier
// table (medicare/medicaid.csv) until a file for them is named here.
//
// Only what a page shows is written: the answer, the document's words with their pages, the document, its
// address and its date. What by-hand.json adds (a title, the kind of date, where else to look) is kept there.
//
// A state new to the table needs in by-hand.json: under documents, the date of each document whose rows have
// no effective day; under short, one short answer for each question it answers, read from the answer column and
// nothing else; under method_kind, alternative, pps, tribal or cost; under look_in, where to look for the rest.
// The import names what is missing.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FIELDS = ['method', 'base_rate', 'yearly_update', 'scope_change', 'managed_care', 'billable_visit', 'published_rates'];
export const COLUMNS = ['state', 'field', 'n', 'status', 'answer', 'quote_1', 'page_1', 'quote_2', 'page_2', 'quote_3', 'page_3', 'document_title', 'document_url', 'document_sha256', 'spa_number', 'date_kind', 'date', 'also_quotes', 'also_title', 'also_url', 'also_date_kind', 'also_date'];
/** found: the documents answer. not_found: they do not. open: no answer is given (the earlier table's fields without one). */
export const STATUSES = ['found', 'not_found', 'open'];
export const DATE_KINDS = ['effective', 'section', 'published', 'history', 'contract', 'dated', 'updated', 'edition', 'approved', 'revised', 'rates', 'filed', 'none'];
/** How a state pays, as the short answer to the first question says it. */
export const METHOD_KINDS = ['alternative', 'pps', 'tribal', 'cost'];
export const EARLIER = ['MA', 'RI'];

/** The rows of a CSV file. A quotation mark opens a quoted cell only where the cell starts, as a spreadsheet reads it. */
export function csvRows(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) rows.push([...row, cell]);
  const [header = [], ...body] = rows;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;
// A section of the Washington Administrative Code ("WAC 182-548-1450") has the shape of a phone number and is not one;
// nor is an Oregon rule ("410-147-0360"): the middle three digits of a phone number never start with 0 or 1.
const PHONE = /(?<!WAC )(?<![-.\d])(?:\(\d{3}\)\s?|\b\d{3}[-.\s])[2-9]\d{2}[-.\s]\d{4}\b/;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Straight quotes and apostrophes of our own words as curly ones. A document's quoted words are never passed here. */
export const curly = (text) =>
  text
    .replace(/(^|[\s([/])'/g, '$1‘')
    .replace(/'/g, '’')
    .replace(/(^|[\s([/])"/g, '$1“')
    .replace(/"/g, '”');

/** The answer as the page words it: curly quotes, and a slip of the hand in a year or a word put right. */
export const answerWords = (text) => curly(text.replace(/(\w+ \d{1,2}),-(\d{4})/g, '$1, $2').replace(/\bre basing\b/g, 'rebasing'));

/** "Attachment 4.19-B, page 10b; PDF 9" as "Attachment 4.19-B, page 10b (PDF page 9)". */
export function pageWords(page) {
  return curly(
    page
      .replace(/;\s*saved HTML/g, '')
      .replace(/\bsaved web page\b/g, 'web page')
      .replace(/\bPDF pp\. /g, 'PDF pages ')
      .replace(/\bPDF p\.\s?(\d+)/g, 'PDF page $1')
      .replace(/\s*\(PDF page (\d+)\)\s*\(PDF \1\)/g, ' (PDF page $1)')
      .replace(/;\s*PDF (?:page )?(\d+)/g, ' (PDF page $1)')
      .replace(/\(PDF (\d+)\)/g, '(PDF page $1)')
      .replace(/; Word file, no page numbers?/g, ' (Word file without page numbers)')
      .replace(/Word file, no page numbers?/g, 'Word file without page numbers'),
  );
}

/** One day as written in a document ("July 1, 2017", "10/1/25", "12-31-11"), as 2017-07-01. */
export function isoDay(written) {
  const words = /^([A-Z][a-z]+) (\d{1,2}), (\d{4})$/.exec(written);
  const [month, day, year] = words ? [MONTHS.indexOf(words[1]) + 1, words[2], words[3]] : (/^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/.exec(written)?.slice(1) ?? [0, 0, 0]);
  const y = String(year).length === 2 ? `${Number(year) > 60 ? 19 : 20}${year}` : String(year);
  if (!Number(month) || !Number(day) || y.length !== 4) throw new Error(`not a day: "${written}"`);
  return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The date a row carries and what kind it is: its effective day, or else the date its document carries. */
export function dateOf(row, document) {
  if (row.effective_date) {
    // "July 1, 2020 (page 1c: …)" names a second day; a note on the history of a rule names no day of effect.
    const written = row.effective_date.replace(/\s*\(history line[^)]*\)/, '').replace(/\s*\([^():]+:\s*([^)]*)\)/, '; $1');
    return { date_kind: 'effective', date: [...new Set(written.split(';').map((d) => isoDay(d.trim())))].join(';') };
  }
  const section = /Section date (\d{1,2}-\d{1,2}-\d{2})/.exec(row.note ?? '');
  if (section) return { date_kind: 'section', date: isoDay(section[1]) };
  if (document?.date_kind) return { date_kind: document.date_kind, date: document.date ?? '' };
  throw new Error(`${row.state} ${row.field}: no effective day, and by-hand.json gives no date for ${row.file_name}`);
}

/** A mark of one cell, to tie a hand fix to the words it was made for. */
export const markOf = (words) => createHash('sha256').update(words).digest('hex').slice(0, 12);
/** A mark of the answers under one question, kept beside their short reading. */
export const digestOf = (rows) => createHash('sha256').update(rows.map((r) => r.answer).join('\n')).digest('hex').slice(0, 12);
/** Answered questions with no short reading yet, as "ST field". */
export const withoutShort = (rows, hand) => {
  const open = new Set(rows.filter((r) => r.status !== 'found').map((r) => `${r.state} ${r.field}`));
  return [...new Set(rows.filter((r) => !open.has(`${r.state} ${r.field}`) && !hand.short[r.state]?.[r.field]).map((r) => `${r.state} ${r.field}`))];
};
/** A question is answered when every row under it is an answer. */
export const isAnswered = (rows) => rows.length > 0 && rows.every((r) => r.status === 'found');

const blank = () => Object.fromEntries(COLUMNS.map((c) => [c, '']));

/** A quote as the page prints it: a bullet the copy holds as a private sign, and words put right by hand. */
const quoteWords = (text) => text.replace(/\uf0b7/g, '•').replace(/\bMEl\b/g, 'MEI');
const FILE_NAME = /^[A-Z]{2}-\d+-[^\s:,]+\.(?:pdf|html?|docx?)[:,]?\s*/;

/** The rows of one state's file. `address(sha256)` gives the document's address. */
export function fromFinal(state, rows, address, hand, notes = []) {
  // One document, one title: the first its rows give, or the one by-hand.json gives.
  const titles = new Map();
  const title = (sha, given) => {
    if (!titles.has(sha)) titles.set(sha, curly(hand.documents[sha]?.title ?? given));
    return titles.get(sha);
  };
  const [own, kept] = [rows.filter((r) => r.state !== state), []];
  if (own.length > 0) throw new Error(`${state}: a row of ${own[0].state}`);
  const left = (r) => (hand.leave_out ?? []).includes(`${state}:${r.field}:${r.file_sha256}`) || hand.documents[r.file_sha256?.split(';')[0]]?.leave_out;
  for (const r of rows.filter((x) => x.status !== 'found' || !left(x))) {
    const out = { ...blank(), state, field: r.field, status: r.status };
    kept.push(out);
    if (r.status !== 'found') continue;
    const [sha, other] = r.file_sha256.split(';').map((x) => x.trim());
    const document = hand.documents[sha];
    out.answer = answerWords(r.value);
    // Which quotes come from the second document, and, where it dates each part by itself, the day of the part quoted.
    const named = hand.second_quotes?.[`${state}:${r.field}:${sha.slice(0, 12)}`] ?? hand.second_quotes?.[`${state}:${r.field}`] ?? [];
    const { quotes: theirs = named, ...ownDay } = Array.isArray(named) ? {} : named;
    const second = [];
    for (const i of [1, 2, 3]) {
      const page = r[`page_${i}`] ?? '';
      if (other && (FILE_NAME.test(page) || theirs.includes(i))) second.push(i);
      // Words the copied text ran together or parted, put back as the page image shows them.
      const copied = (hand.spacing?.[state] ?? []).reduce((words, [from, to]) => words.replaceAll(from, to), quoteWords(r[`quote_${i}`] ?? ''));
      // A quote retyped from the page image holds for the copied words it replaces, and for no others.
      out[`quote_${i}`] = hand.quotes?.[`${state}:${sha.slice(0, 12)}:${markOf(r[`quote_${i}`] ?? '')}`] ?? copied;
      out[`page_${i}`] = pageWords(page.replace(FILE_NAME, ''));
    }
    out.document_title = title(sha, r.document_title);
    out.document_url = address(sha) ?? '';
    out.document_sha256 = sha;
    // A plan file posted as one document prints more than one number across its pages.
    out.spa_number = document?.spa ?? r.spa_number.replace(/ \(page footer; package is [^)]*\)/, '').replace(new RegExp(`^${state}-`), '');
    // A row the page dates in its own way, such as one that carries only an approval stamp.
    const byRow = r.effective_date ? undefined : hand.row_dates?.[`${state}:${r.field}:${sha.slice(0, 12)}`];
    try {
      Object.assign(out, byRow ?? dateOf(r, document));
    } catch (e) {
      // A document new to the table with no day of its own is shown without one, and named for the hand file.
      notes.push(e.message);
      Object.assign(out, { date_kind: 'none', date: '' });
    }
    // A misprint that could read as a slip of ours is marked beside the page number, never inside the quote.
    for (const i of [1, 2, 3]) if ((hand.as_printed?.[state] ?? []).some((misprint) => out[`quote_${i}`].includes(misprint))) out[`page_${i}`] += ', as printed';
    if (second.length > 0) {
      const also = { ...hand.documents[other], ...ownDay };
      if (!also?.title || !also.date) throw new Error(`${state} ${r.field}: by-hand.json gives no title and date for the second document`);
      Object.assign(out, { also_quotes: second.join(' '), also_title: curly(also.title), also_url: address(other) ?? '', also_date_kind: also.date_kind, also_date: also.date });
    }
  }
  // A question whose every row is left out is not answered here, and nothing is said about why.
  for (const field of FIELDS) if (!kept.some((r) => r.field === field) && rows.some((r) => r.field === field)) kept.push({ ...blank(), state, field, status: 'open' });
  return kept;
}

/** The rows of the earlier table for one state: '"words" (page) | …' as quotes, the date line left to the date. */
export function fromEarlier(state, rows) {
  return rows
    .filter((r) => r.state === state)
    .map((r) => {
      if (r.status !== 'confirmed') return { ...blank(), state, field: r.field, status: 'open' };
      const quotes = r.quote
        .split(/(?<=\)) \| (?=")/)
        .map((part) => {
          const t = part.trim();
          const cut = t.lastIndexOf('" (');
          if (!t.startsWith('"') || cut < 1 || !t.endsWith(')')) throw new Error(`${state} ${r.field}: a quote is not "words" (page)`);
          return { text: t.slice(1, cut), page: t.slice(cut + 3, -1) };
        })
        .filter((q) => !/^Approval Date:|^This health center agrees to participate/.test(q.text));
      if (quotes.length > 3) throw new Error(`${state} ${r.field}: more than three quotes`);
      const out = { ...blank(), state, field: r.field, status: 'found', answer: answerWords(r.value), document_title: curly(r.document), document_url: r.source_url, document_sha256: r.saved_copy_sha256, spa_number: r.spa.startsWith('none') ? '' : r.spa, date_kind: 'effective', date: r.effective_date };
      quotes.forEach((q, i) => {
        out[`quote_${i + 1}`] = q.text;
        out[`page_${i + 1}`] = pageWords(q.page);
      });
      return out;
    });
}

/** State, then question, then the order of the state's file, numbered within each question. */
export function ordered(rows) {
  const sorted = rows.map((r, i) => [r, i]).sort(([a, i], [b, j]) => a.state.localeCompare(b.state) || FIELDS.indexOf(a.field) - FIELDS.indexOf(b.field) || i - j);
  const seen = new Map();
  return sorted.map(([r]) => {
    const key = `${r.state} ${r.field}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
    return { ...r, n: String(seen.get(key)) };
  });
}

const cell = (v) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const toCsv = (rows) => `${[COLUMNS.join(','), ...rows.map((r) => COLUMNS.map((c) => cell(r[c] ?? '')).join(','))].join('\n')}\n`;

/** What is wrong with the table and what is added by hand to it, as plain sentences. */
export function medicaidProblems(rows, hand) {
  const problems = [];
  const say = (s) => problems.push(s);
  const states = [...new Set(rows.map((r) => r.state))];
  for (const r of rows) {
    const where = `${r.state} ${r.field} ${r.n}`;
    if (!FIELDS.includes(r.field)) say(`${where}: unknown question`);
    if (!STATUSES.includes(r.status)) say(`${where}: unknown status "${r.status}"`);
    if (r.status !== 'found') {
      if (COLUMNS.slice(4).some((c) => r[c] !== '')) say(`${where}: not answered, yet holds words or a document`);
      continue;
    }
    if (!r.answer || !r.quote_1 || !r.document_title) say(`${where}: an answer needs its words and its document`);
    for (const i of [1, 2, 3]) if (Boolean(r[`quote_${i}`]) !== Boolean(r[`page_${i}`])) say(`${where}: quote ${i} and its page go together`);
    if (!/^https?:\/\//.test(r.document_url)) say(`${where}: no address for the document`);
    const dated = r.date_kind === 'none' ? r.date === '' : /^\d{4}(-\d{2}(-\d{2})?)?([;/]\d{4}-\d{2}-\d{2})*$/.test(r.date);
    if (!DATE_KINDS.includes(r.date_kind) || !dated) say(`${where}: no date`);
    if (r.also_quotes && !/^https?:\/\//.test(r.also_url)) say(`${where}: no address for the second document`);
    if (/\.(?:pdf|html?|docx?)\b(?![^ ]*\/)/i.test([r.page_1, r.page_2, r.page_3, r.document_title].join(' '))) say(`${where}: names a file`);
    const all = Object.values(r).join(' ');
    if (EMAIL.test(all)) say(`${where}: holds an email address`);
    if (PHONE.test(all)) say(`${where}: holds a phone number`);
  }
  for (const state of states) {
    for (const field of FIELDS) {
      const of = rows.filter((r) => r.state === state && r.field === field);
      if (of.length === 0) say(`${state} ${field}: no row`);
      // A rule for some centers only, such as tribal ones, may stand beside the word that the rest is not answered.
      if (of.filter((r) => r.status !== 'found').length > 1) say(`${state} ${field}: not answered twice`);
      if (of.length > 1 && of.some((r) => r.status === 'open')) say(`${state} ${field}: answered and open`);
    }
  }
  const of = (state, field) => rows.filter((r) => r.state === state && r.field === field);
  // A short answer is ClinX's reading of the rows as they stood: when a row changes, it is read again.
  for (const [state, short] of Object.entries(hand.short)) {
    if (!states.includes(state)) continue;
    for (const field of Object.keys(short)) {
      if (!isAnswered(of(state, field))) say(`by-hand.json short ${state} ${field}: the question is not answered`);
      else if (hand.digest[`${state}:${field}`] !== digestOf(of(state, field))) say(`by-hand.json short ${state} ${field}: the answer has changed since the short one was written`);
    }
    const kind = hand.method_kind[state];
    if (short.method && !METHOD_KINDS.includes(kind)) say(`by-hand.json method_kind ${state}: say how the state pays`);
  }
  for (const [key, see] of Object.entries(hand.see_also)) {
    const [state] = key.split(':');
    if (states.includes(state) && !of(state, see.field).some((r) => [r.answer, r.quote_1, r.quote_2, r.quote_3].join(' ').includes(see.holds))) say(`by-hand.json see_also ${key}: the rows no longer say "${see.holds}"`);
  }
  return problems;
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const PART_DIR = join(root, 'src', 'data', 'health-centers', 'medicaid');
export const TABLE = 'medicaid-by-state.csv';

export const SENTENCES = 'page-sentences.csv';
/** The plain sentences a state's page adds under a question (several fields: once, at the top; "ALL …": with a document). */
export function pageSentences(rows, states) {
  const kept = rows.filter((r) => states.includes(r.state) && r.sentence.trim());
  for (const r of kept) if (!r.question.startsWith('ALL') && r.question.split(',').some((f) => !FIELDS.includes(f.trim()))) throw new Error(`${SENTENCES} ${r.state}: unknown question "${r.question}"`);
  return `${['state,question,sentence', ...kept.map((r) => [r.state, r.question, curly(r.sentence.trim())].map(cell).join(','))].join('\n')}\n`;
}

/** Reads the states' files from `from` and writes the table. Returns what it wrote and what the hand file lacks. */
export function importStates({ from, states, out = PART_DIR, today = new Date().toISOString().slice(0, 10) }) {
  if (states.length === 0 || states.some((s) => !/^[A-Z]{2}$/.test(s))) throw new Error('name the states to import, as two-letter codes');
  const hand = JSON.parse(readFileSync(join(PART_DIR, 'by-hand.json'), 'utf8'));
  const read = (path) => csvRows(readFileSync(path, 'utf8').replace(/\r\n/g, '\n'));
  const before = existsSync(join(out, TABLE)) ? read(join(out, TABLE)).filter((r) => !states.includes(r.state) && !EARLIER.includes(r.state)) : [];
  const notes = [];
  const fresh = states.flatMap((state) => {
    const addresses = new Map();
    for (const folder of ['lists', 'lists-2', 'lists-3', 'lists-4']) {
      const list = join(from, folder, `${state}.csv`);
      if (existsSync(list)) for (const r of read(list)) if (r.source_url) addresses.set(r.sha256, r.source_url);
    }
    return fromFinal(state, read(join(from, 'final', `${state}.csv`)), (sha) => addresses.get(sha), hand, notes);
  });
  const earlier = read(join(root, 'src', 'data', 'health-centers', 'medicare', 'medicaid.csv'));
  const carried = EARLIER.filter((s) => !states.includes(s)).flatMap((s) => fromEarlier(s, earlier));
  const rows = ordered([...before, ...fresh, ...carried]);
  // A short answer is marked with the answers it was read from. When those change, it is taken out, so the
  // page never carries a reading of words that are gone, and it is named to be written again.
  const stale = Object.entries(hand.short)
    .flatMap(([state, short]) => Object.keys(short).map((field) => [state, field]))
    .filter(([state, field]) => {
      const mine = rows.filter((r) => r.state === state && r.field === field);
      return rows.some((r) => r.state === state) && (!isAnswered(mine) || (hand.digest[`${state}:${field}`] && hand.digest[`${state}:${field}`] !== digestOf(mine)));
    });
  for (const [state, field] of stale) {
    delete hand.short[state][field];
    delete hand.digest[`${state}:${field}`];
  }
  // One new to the hand file is marked now.
  const marked = Object.entries(hand.short).flatMap(([state, short]) => Object.keys(short).map((field) => [state, field])).filter(([state, field]) => !hand.digest[`${state}:${field}`] && rows.some((r) => r.state === state && r.field === field));
  for (const [state, field] of marked) hand.digest[`${state}:${field}`] = digestOf(rows.filter((r) => r.state === state && r.field === field));
  const problems = medicaidProblems(rows, hand);
  if (problems.length > 0) throw new Error(`the table is not what the pages expect:\n  ${problems.join('\n  ')}`);
  writeFileSync(join(out, TABLE), toCsv(rows));
  if (marked.length + stale.length > 0 && out === PART_DIR) writeFileSync(join(PART_DIR, 'by-hand.json'), `${JSON.stringify(hand, null, 1)}\n`);
  const sentences = join(from, SENTENCES);
  writeFileSync(join(out, SENTENCES), pageSentences(existsSync(sentences) ? read(sentences) : [], [...new Set(rows.map((r) => r.state))]));
  const all = [...new Set(rows.map((r) => r.state))];
  writeFileSync(join(out, 'index.json'), `${JSON.stringify({ made: today, states: all, rows: rows.length }, null, 1)}\n`);
  const unread = withoutShort(rows, hand);
  const lacking = [...(unread.length ? [`No short answer yet in by-hand.json: ${unread.join(', ')}`] : []), ...new Set(notes)];
  return [`${rows.length} rows for ${all.length} states (${all.join(' ')})`, ...lacking].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [from, ...named] = process.argv.slice(2);
  if (!from) throw new Error('use: node scripts/hc/medicaid.mjs <folder> [STATE ...]');
  // With no state named, every state with a file in <folder>/final is imported.
  const states = named.length ? named : readdirSync(join(resolve(from), 'final')).filter((f) => /^[A-Z]{2}\.csv$/.test(f)).map((f) => f.slice(0, 2)).sort();
  console.log(`medicaid: ${importStates({ from: resolve(from), states })}`);
}
