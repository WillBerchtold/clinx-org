// Builds the bill family tree: which state contract pharmacy bills and laws share wording, word for word.
// Usage: node scripts/bill-family.mjs [bills-folder] [laws-folder]
// Defaults: the sibling folders ../clinx-340b-bills and ../clinx-340b (beside this repository).
//
// In plain words: the bills table lists every state bill that names 340B, and the bills folder keeps
// the official text of each one, as the legislature published it. The laws dataset keeps the text of
// every state 340B law. This reads the texts of the bills and laws about contract pharmacies, finds
// every passage two of them share word for word, and writes down each pair that shares enough, with
// the evidence: how many words they share, the longest shared passage in the bill's own words, and
// the facts from the tables that tie them (the same number, the same sponsor, the law a bill became).
// It never says which text came first or who wrote it: only that the words are the same.
//
// Output: src/data/bill-family/340b-bill-family.json. The page is built from it, and the site serves
// its links as /data/340b-bill-links.csv (src/pages/data/340b-bill-links.csv.ts).
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from './hc/records.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const billsDir = resolve(process.argv[2] ?? join(root, '..', 'clinx-340b-bills'));
const lawsDir = resolve(process.argv[3] ?? join(root, '..', 'clinx-340b'));
const outJson = join(root, 'src', 'data', 'bill-family', '340b-bill-family.json');

/** The kind of bill and law the tree is about. */
const KIND = 'contract-pharmacy';
/** A shared run shorter than this many words is not counted (phrases like "the united states department of"). */
const MIN_RUN = 12;
/** Two texts are linked when the passages they share, counted in words, reach this many. */
const MIN_SHARED = 40;
/** A passage counts only if it holds one of these words: the rest is the common frame of any bill (severability, dates, definitions of health information). */
const SUBJECT = new Set(['340b', 'pharmacy', 'pharmacies', 'manufacturer', 'manufacturers', 'drug', 'drugs', 'covered', '256b']);
/** ... and one of those passages runs at least this many words: a whole sentence, not a few phrases in common. */
const MIN_LONGEST = 20;
/** Twins: two bills in one session whose shared words are at least this share of the shorter text. */
const TWIN = 0.6;
/** Filed again: a bill in a later session whose shared words are at least this share of the shorter text. */
const AGAIN = 0.5;
/** The longest passage is shown up to this many words. */
const SHOW = 70;

function fail(message) {
  console.error(`bill-family: ${message}`);
  process.exit(1);
}

const sha = (text) => createHash('sha256').update(text).digest('hex');
const commitOf = (dir) => {
  try {
    return execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
};

/** The words of a text, lower case, with where each one sits in the original, so a passage can be shown as printed. */
function wordsOf(text) {
  const words = [];
  const starts = [];
  const ends = [];
  for (const m of text.matchAll(/[A-Za-z0-9]+/g)) {
    words.push(m[0].toLowerCase());
    starts.push(m.index);
    ends.push(m.index + m[0].length);
  }
  return { text, words, starts, ends };
}

// ---------- The members: bills and laws about contract pharmacies ----------

const billsPath = join(billsDir, 'data', '340b-bills.json');
if (!existsSync(billsPath)) fail(`no data/340b-bills.json in ${billsDir}`);
const billsDoc = JSON.parse(readFileSync(billsPath, 'utf8'));
// A bill whose stage is its death no longer says how far it got before it died: its last passing vote does.
const eventsPath = join(billsDir, 'data', '340b-events.json');
if (!existsSync(eventsPath)) fail(`no data/340b-events.json in ${billsDir}`);
const lastPassed = new Map();
for (const e of JSON.parse(readFileSync(eventsPath, 'utf8')).events) {
  if (e.kind !== 'vote on passage' || !/\bpassed\b/i.test(e.what) || /fail/i.test(e.what)) continue;
  if (e.day > (lastPassed.get(e.bill_id) ?? '')) lastPassed.set(e.bill_id, e.day);
}
const lawsPath = join(lawsDir, 'laws', 'laws.csv');
if (!existsSync(lawsPath)) fail(`no laws/laws.csv in ${lawsDir}`);
const laws = parseCsv(readFileSync(lawsPath, 'utf8')).records;

/**
 * A bill number reduced to its chamber and its digits, so the two tables' spellings meet:
 * "SB 114", "S 0114 Substitute A" and "S. 114" are S114; "E2SSB 5981" is S5981; "H.266" is H266; "LB 168" is LB168.
 */
function numberKey(s) {
  // The last letters-then-digits group: "E2SSB 5981" is SSB 5981, not E 2.
  const m = [...s.toUpperCase().matchAll(/([A-Z][A-Z.]*)\s*(\d[\d-]*)/g)].at(-1);
  if (!m) return s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const letters = m[1].replace(/[^A-Z]/g, '');
  const chamber = /S[BF]?$/.test(letters) ? 'S' : /(H[BF]?|AB?)$/.test(letters) ? 'H' : letters;
  return chamber + m[2].replace(/-/g, '').replace(/^0+/, '');
}
const yearOf = (iso) => (iso ? Number(iso.slice(0, 4)) : null);
const ENACTED = /^(became law|signed|enacted|chaptered)/i;

const bills = billsDoc.bills.filter((b) => b.jurisdiction !== 'US' && (b.kinds ?? []).includes(KIND));
const cpLaws = laws.filter((l) => l.kinds.split(/[;|,\s]+/).includes(KIND));

/**
 * The bills of a law that the bills table also lists: same state, same number (a law may name two, one from each
 * chamber), introduced in the law's year or the year before. A bill listed under two sessions: the listing whose
 * session holds the law's year, else the later one.
 */
function billsOfLaw(law) {
  const year = Number(law.session_year);
  const out = [];
  for (const one of law.bill.split(';').map((x) => x.trim()).filter(Boolean)) {
    const key = numberKey(one);
    const found = bills.filter((b) => b.jurisdiction === law.state && numberKey(b.bill) === key && [year - 1, year].includes(yearOf(b.introduced_date)));
    if (found.length === 0) continue;
    out.push(found.find((b) => b.session.includes(String(year))) ?? found.sort((p, q) => q.bill_id.localeCompare(p.bill_id))[0]);
  }
  // A law that names a bill from each chamber is matched to the one the bills table shows as enacted, where it
  // shows exactly one: the other chamber's bill stopped in committee and did not become law.
  const enacted = out.filter((b) => ENACTED.test(b.stage ?? ''));
  return enacted.length === 1 ? enacted : out;
}

const members = [];
const lawOfBill = new Map();
const lawsAsBills = new Set();
for (const law of cpLaws) {
  for (const bill of billsOfLaw(law)) {
    lawOfBill.set(bill.bill_id, law);
    lawsAsBills.add(law.law_id);
  }
}
const lawName = (law) => law.act || law.citation;

// A bills-table step that marks a bill becoming law: the governor's signature or approval, or its filing as law.
const GOVERNOR_STEP = /governor (approved|signed)|signed by (the )?governor|approved by (the )?governor/i;
const LAW_STEP = /signed|approved|became law|filed with secretary of state|public act|chapter|pub\. ch\./i;
/**
 * The day a bill became law and what that day is: 'passed' for the bills table's became-law step, the governor's
 * step or the law's signing day; 'effective' when the record holds only the day the law took effect; '' for none.
 */
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
// A day the action's own words give ("approved bill on June 8, 2026"), which wins over the row's action date.
function actionDay(action) {
  const m = action.match(/\bon ([A-Z][a-z]+) (\d{1,2}), (\d{4})/);
  const month = m ? MONTHS.indexOf(m[1].toLowerCase()) + 1 : 0;
  return month ? `${m[3]}-${String(month).padStart(2, '0')}-${m[2].padStart(2, '0')}` : '';
}
function lawDay(b, law) {
  if (law && law.signed_date) return [law.signed_date, 'passed'];
  if (b && GOVERNOR_STEP.test(b.latest_action ?? '') && b.latest_action_date) return [actionDay(b.latest_action) || b.latest_action_date, 'passed'];
  if (b && b.stage === 'Became law' && b.stage_date) return [b.stage_date, 'passed'];
  if (b && law && LAW_STEP.test(b.latest_action ?? '') && b.latest_action_date) return [b.latest_action_date, 'passed'];
  if (law && law.effective_date) return [law.effective_date, 'effective'];
  return ['', ''];
}
const INTRODUCED_TEXT = /introduc|filed|^bill text$|^[a-z]{0,3}\d+[a-z]?$|^printer's no/i;
const ENACTED_TEXT = /enrol|enact|final version|signed|slip law|_cd\d|sub a|passed legislature/i;
// A later printing: its words are not the filed text, whatever step the bills table records.
const LATER_TEXT = /substitute|engross|amend|revised|committee|passed|enrol|enact|signed|final/i;
const US_DAY = /\((\d{2})\/(\d{2})\/(\d{4})\)/;
/**
 * The day of the version of a bill that is compared, and how it is known: 'introduced' (the text as filed),
 * 'law' (the enacted text, dated by the day it became law), 'printing' (the version's own date in the bills
 * table), or 'furthest-step' (a later printing with no date of its own: the day of the furthest step the bill
 * reached, the latest the version can be).
 */
function versionDay(b, lawDate) {
  const v = (b.text_version ?? '').trim();
  const intro = b.introduced_date || '';
  if (!LATER_TEXT.test(v) && (b.stage === 'Introduced' || INTRODUCED_TEXT.test(v))) return [intro, 'introduced'];
  if (b.text_date) return [b.text_date, 'printing'];
  const us = v.match(US_DAY);
  if (us) return [`${us[3]}-${us[1]}-${us[2]}`, 'printing'];
  if (lawDate && ENACTED_TEXT.test(v)) return [lawDate, 'law'];
  // The furthest step the bill reached (for a bill that died, its last passing vote, not its death); where the
  // record shows no step past filing, its latest action.
  const reached = b.stage === 'Did not pass' ? lastPassed.get(b.bill_id) : b.stage_date;
  const step = reached && reached > intro ? reached : b.latest_action_date || b.stage_date;
  return [step || intro, 'furthest-step'];
}
/** A law's own bill in the whole bills table, where the table shows it became law. */
const lawBill = (law) =>
  billsDoc.bills.find((b) => b.jurisdiction === law.state && b.stage === 'Became law' && b.stage_date &&
    law.bill.split(';').some((one) => one.trim() && numberKey(one) === numberKey(b.bill)) && yearOf(b.stage_date) === Number(law.session_year));

/**
 * One bill, one text. The bills table lists a bill again under a two-year legislature's second session with the
 * same number and the same filing day; such listings are one bill and count once. The listing matched to a law
 * stands for it, else the later session's listing; the others are kept in `listings`.
 */
const oneBill = new Map();
for (const b of bills) {
  const key = b.introduced_date ? `${b.jurisdiction}|${numberKey(b.bill)}|${b.introduced_date}` : b.bill_id;
  if (!oneBill.has(key)) oneBill.set(key, []);
  oneBill.get(key).push(b);
}
const listingsOf = new Map();
const filedIn = new Map();
const distinctBills = [];
for (const group of oneBill.values()) {
  const pick = group.find((b) => lawOfBill.has(b.bill_id)) ?? [...group].sort((p, q) => q.session.localeCompare(p.session))[0];
  listingsOf.set(pick.bill_id, group.map((b) => b.bill_id).sort());
  // The bill belongs to the session it was filed in, the first of its listings, whichever listing stands for it.
  filedIn.set(pick.bill_id, group.map((b) => b.session).sort()[0]);
  distinctBills.push(pick);
}
for (const b of distinctBills) {
  const law = lawOfBill.get(b.bill_id);
  const [lawDate, lawKind] = law || b.stage === 'Became law' ? lawDay(b, law) : ['', ''];
  // A bill that became law but whose saved text is not the enacted one is compared in the law's own text.
  const useLaw = law && law.source_text && !ENACTED_TEXT.test(b.text_version ?? '') && existsSync(join(lawsDir, law.source_text));
  const [textDay, textBasis] = useLaw ? [lawDate, 'law'] : versionDay(b, lawDate);
  members.push({
    id: b.bill_id,
    type: 'bill',
    state: b.jurisdiction,
    number: b.bill,
    session: filedIn.get(b.bill_id),
    date: b.introduced_date || '',
    // A bill sits in time by the day of the version compared (see versionDay); where the bills table has no day,
    // at the start of its session's first year.
    order: textDay || `${b.session.match(/\d{4}/)?.[0] ?? '9999'}-01-01`,
    order_basis: textDay ? textBasis : 'session',
    sponsor: b.sponsor,
    title: b.title,
    stage: b.stage,
    law_id: law ? law.law_id : '',
    law_name: law ? lawName(law) : '',
    listings: listingsOf.get(b.bill_id),
    // The day it became law (see lawDay), and whether that is the day it passed or the day it took effect.
    law_date: lawDate,
    law_date_kind: lawKind,
    text_url: useLaw ? law.source_url : b.text_url,
    text_version: useLaw ? lawName(law) : b.text_version,
    textFile: useLaw ? join(lawsDir, law.source_text) : join(billsDir, 'raw', 'state-texts', `${b.bill_id}.txt`),
  });
}
for (const law of cpLaws) {
  if (lawsAsBills.has(law.law_id)) continue;
  const lb = lawBill(law);
  // The same day the map fills from: signed, the governor's step or the became-law step, else the day it took effect.
  const [day] = lawDay(lb, law);
  members.push({
    id: law.law_id,
    type: 'law',
    state: law.state,
    number: law.bill,
    session: law.session_year,
    date: day,
    // A law with no day on record sits at the end of its year: it passed after the year's bills were filed.
    order: day || `${law.session_year}-12-31`,
    order_basis: day ? 'law' : 'year-end',
    sponsor: '',
    title: law.title,
    stage: 'Law',
    ...(([d, k]) => ({ law_date: d, law_date_kind: k }))(lawDay(lawBill(law), law)),
    law_id: law.law_id,
    law_name: lawName(law),
    text_url: law.source_url,
    text_version: lawName(law),
    textFile: law.source_text ? join(lawsDir, law.source_text) : '',
  });
}

/**
 * The bill's own text. Some legislatures publish a text saved from a word processor, and the saved copy
 * then opens with the file's document properties (file and template names, the people who edited it,
 * timestamps, language codes such as "EN-US X-NONE"). They are not part of the bill: cut everything up
 * to the last language code near the top.
 */
export function bodyOf(text) {
  const head = text.slice(0, 4000);
  const re = /\bX-NONE\b/g;
  let end = -1;
  for (let m; (m = re.exec(head)); ) end = m.index + m[0].length;
  return end < 0 ? text : text.slice(end);
}

const texts = new Map();
const notCompared = [];
for (const m of members) {
  if (m.textFile && existsSync(m.textFile)) {
    texts.set(m.id, wordsOf(bodyOf(readFileSync(m.textFile, 'utf8'))));
  } else {
    notCompared.push(m.id);
  }
}
if (texts.size < members.length / 2) fail(`only ${texts.size} of ${members.length} texts found: is ${join(billsDir, 'raw', 'state-texts')} there?`);

// ---------- Shared passages ----------

const K = MIN_RUN;
function gramsOf(words) {
  const index = new Map();
  for (let i = 0; i + K <= words.length; i++) {
    const key = words.slice(i, i + K).join(' ');
    const list = index.get(key);
    if (list) list.push(i);
    else index.set(key, [i]);
  }
  return index;
}
const grams = new Map([...texts].map(([id, t]) => [id, gramsOf(t.words)]));

/** Runs of words in A that also stand, in the same order, in B. Greedy: each word of A is in at most one run. */
function sharedRuns(a, b, bGrams) {
  const A = a.words;
  const B = b.words;
  const runs = [];
  let i = 0;
  while (i + K <= A.length) {
    const at = bGrams.get(A.slice(i, i + K).join(' '));
    if (!at) {
      i++;
      continue;
    }
    let bestLen = 0;
    let bestJ = 0;
    for (const j of at.slice(0, 50)) {
      let n = K;
      while (i + n < A.length && j + n < B.length && A[i + n] === B[j + n]) n++;
      if (n > bestLen) {
        bestLen = n;
        bestJ = j;
      }
    }
    runs.push({ i, j: bestJ, n: bestLen });
    i += bestLen;
  }
  return runs.filter((r) => A.slice(r.i, r.i + r.n).some((w) => SUBJECT.has(w)));
}

const passage = (t, start, n) => {
  const shown = Math.min(n, SHOW);
  const raw = t.text.slice(t.starts[start], t.ends[start + shown - 1]).replace(/\s+/g, ' ').trim();
  return shown < n ? `${raw} …` : raw;
};

const byId = new Map(members.map((m) => [m.id, m]));
const chamber = (number) => (/^(H|A)/i.test(number) ? 'house' : /^S/i.test(number) ? 'senate' : 'other');
const sameSponsor = (a, b) => {
  const names = (s) => new Set(s.split(/;\s*/).map((n) => n.trim().toLowerCase()).filter(Boolean));
  const x = names(a.sponsor);
  const y = names(b.sponsor);
  return [...x].filter((n) => y.has(n));
};

const links = [];
const ids = [...texts.keys()].sort();
for (let p = 0; p < ids.length; p++) {
  for (let q = p + 1; q < ids.length; q++) {
    // Order each pair by date, then id, so "a" is the earlier text in the table.
    let [x, y] = [byId.get(ids[p]), byId.get(ids[q])];
    if (`${y.order}|${y.id}` < `${x.order}|${x.id}`) [x, y] = [y, x];
    const a = texts.get(x.id);
    const b = texts.get(y.id);
    const runs = sharedRuns(a, b, grams.get(y.id));
    // Words of A in a shared run (each once), and words of B in one (each once, though B may repeat a
    // passage A holds once). "Shared words" is the smaller: words that stand in both texts.
    const sharedA = runs.reduce((s, r) => s + r.n, 0);
    const inB = new Set();
    for (const r of runs) for (let k = r.j; k < r.j + r.n; k++) inB.add(k);
    const shared = Math.min(sharedA, inB.size);
    const sameNumber = x.state === y.state && numberKey(x.number) === numberKey(y.number) && x.type === 'bill' && y.type === 'bill';
    const becameLaw = (x.type === 'bill' && x.law_id && x.law_id === y.law_id) || false;
    const longest = runs.reduce((best, r) => (r.n > best.n ? r : best), { n: 0, i: 0 });
    if ((shared < MIN_SHARED || longest.n < MIN_LONGEST) && !sameNumber) continue;
    const shareA = a.words.length ? sharedA / a.words.length : 0;
    const shareB = b.words.length ? inB.size / b.words.length : 0;
    const shareShort = Math.max(shareA, shareB);
    const sponsors = x.type === 'bill' && y.type === 'bill' && x.state === y.state ? sameSponsor(x, y) : [];
    let kind;
    if (x.state !== y.state) kind = 'across-states';
    else if (sameNumber && x.session !== y.session) kind = 'carried-over';
    else if (x.type !== 'bill' || y.type !== 'bill') kind = 'same-state';
    else if (x.session === y.session && shareShort >= TWIN && chamber(x.number) !== chamber(y.number)) kind = 'twins';
    else if (x.session !== y.session && shareShort >= AGAIN) kind = 'filed-again';
    else kind = 'same-state';
    links.push({
      a: x.id,
      b: y.id,
      kind,
      shared_words: shared,
      share_a: Math.round(shareA * 1000) / 1000,
      share_b: Math.round(shareB * 1000) / 1000,
      longest_words: longest.n,
      longest_passage: longest.n ? passage(a, longest.i, longest.n) : '',
      same_number: sameNumber,
      same_sponsor: sponsors.length > 0 ? x.sponsor.split(/;\s*/).filter((n) => sponsors.includes(n.trim().toLowerCase())).join('; ') : '',
      same_law: becameLaw,
    });
  }
}

// ---------- The tree: each text under its closest earlier text ----------
//
// For every bill and law, its parent is the earlier text in this record that shares the most words with it
// (the same bill listed again in a later year goes under its first listing). A text that shares fewer than
// MIN_SHARED words with every earlier one is a root. This says where the closest wording stands in the record;
// it does not say the later text was copied from that one.

const parents = new Map();
for (const m of members) {
  const earlier = links.filter((l) => l.b === m.id);
  if (earlier.length === 0) continue;
  const pick = earlier.find((l) => l.kind === 'carried-over') ?? earlier.sort((p, q) => q.shared_words - p.shared_words || q.longest_words - p.longest_words || p.a.localeCompare(q.a))[0];
  if (pick) parents.set(m.id, pick);
}
const children = new Map();
for (const [child, link] of parents) {
  if (!children.has(link.a)) children.set(link.a, []);
  children.get(link.a).push(child);
}
const byOrder = (p, q) => `${byId.get(p).order}|${p}`.localeCompare(`${byId.get(q).order}|${q}`);
const sizeOf = (id) => 1 + (children.get(id) ?? []).reduce((n, c) => n + sizeOf(c), 0);
const roots = members.filter((m) => texts.has(m.id) && !parents.has(m.id)).map((m) => m.id);
const families = roots
  .filter((id) => children.has(id))
  .sort((p, q) => sizeOf(q) - sizeOf(p) || byOrder(p, q))
  .map((root, n) => {
    const ids = [];
    const walk = (id) => {
      ids.push(id);
      for (const c of (children.get(id) ?? []).sort(byOrder)) walk(c);
    };
    walk(root);
    return { family: n + 1, root, members: ids, states: [...new Set(ids.map((id) => byId.get(id).state))].sort() };
  });
const alone = roots.filter((id) => !children.has(id)).sort(byOrder);

// ---------- The phrase that recurs ----------
//
// The run of words found in the most of the largest family's link passages (the same rule as travellingPassage in
// src/lib/bill-family.ts, which the page checks against this), then every text whose whole saved text holds it.
function recurringPhrase(family, n = 12) {
  if (!family) return '';
  const inFamily = new Set(family.members);
  const held = family.members.map((id) => parents.get(id)).filter((l) => l && inFamily.has(l.a)).map((l) => l.longest_passage);
  const toks = (t) => t.split(/\s+/).filter(Boolean);
  const norm = (w) => w.toLowerCase().replace(/[^a-z0-9]/g, '');
  const count = new Map();
  held.forEach((t, i) => {
    const w = toks(t).map(norm);
    for (let k = 0; k + n <= w.length; k++) {
      const key = w.slice(k, k + n).join(' ');
      if (!count.has(key)) count.set(key, new Set());
      count.get(key).add(i);
    }
  });
  let bestKey = '';
  let best = new Set();
  for (const [k, set] of count) if (set.size > best.size) [bestKey, best] = [k, set];
  if (!bestKey) return '';
  const holders = [...best].map((i) => held[i]);
  const first = toks(holders[0]);
  const firstN = first.map(norm);
  const at = Math.max(0, firstN.findIndex((_, k) => firstN.slice(k, k + n).join(' ') === bestKey));
  let lo = at;
  let hi = at + n;
  const all = (x, y) => holders.every((t) => toks(t).map(norm).join(' ').includes(firstN.slice(x, y).join(' ')));
  while (lo > 0 && all(lo - 1, hi)) lo--;
  while (hi < first.length && all(lo, hi + 1)) hi++;
  return first.slice(lo, hi).join(' ').replace(/^[^A-Za-z0-9]+/, '');
}
const phraseWords = recurringPhrase(families[0]);
const phraseKey = ` ${wordsOf(phraseWords).words.join(' ')} `;
const holdsPhrase = (id) => Boolean(phraseWords) && texts.has(id) && ` ${texts.get(id).words.join(' ')} `.includes(phraseKey);

const sources = {
  bills: { retrieved: billsDoc.retrieved, commit: commitOf(billsDir), sha256: sha(readFileSync(billsPath)) },
  laws: { commit: commitOf(lawsDir), sha256: sha(readFileSync(lawsPath)) },
};
const document = {
  // The day in Eastern time, the site's clock.
  built: new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }),
  kind: KIND,
  rules: { min_run: MIN_RUN, min_shared: MIN_SHARED, min_longest: MIN_LONGEST, show_words: SHOW, twin_share: TWIN, again_share: AGAIN, subject_words: [...SUBJECT] },
  sources,
  members: members.map(({ textFile, ...m }) => {
    const up = parents.get(m.id);
    return {
      ...m,
      compared: texts.has(m.id),
      words: texts.get(m.id)?.words.length ?? 0,
      parent: up ? up.a : '',
      relatives: links.filter((l) => l.a === m.id || l.b === m.id).length,
    };
  }),
  links: links.sort((p, q) => p.a.localeCompare(q.a) || p.b.localeCompare(q.b)),
  families,
  alone,
  // The recurring phrase, and every text whose whole saved text holds it.
  phrase: { words: phraseWords, texts: members.filter((m) => holdsPhrase(m.id)).map((m) => m.id) },
  not_compared: notCompared,
};

mkdirSync(dirname(outJson), { recursive: true });
writeFileSync(outJson, JSON.stringify(document, null, 1) + '\n');
const counts = links.reduce((c, l) => ((c[l.kind] = (c[l.kind] ?? 0) + 1), c), {});
console.log(`bill-family: ${members.length} members (${texts.size} compared), ${links.length} links ${JSON.stringify(counts)}, ${families.length} families`);
