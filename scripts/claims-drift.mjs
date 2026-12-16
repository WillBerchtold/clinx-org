// When a data refresh changes the words of a finding, its claims-table row no longer matches the page and
// the refresh stops before publishing. This proposes the row as the rebuilt page now says it, so the change
// arrives as a pull request to review instead of a refresh that stalls.
//
//   node scripts/claims-drift.mjs [dist-folder]
//     Reads every table in reviews/claims-tables/ against the built pages. For each row the page no longer
//     says, it finds the sentence that took its place: the page text that starts as the row starts and ends
//     as the row ends (a figure may differ, words in the middle may be new). It rewrites the row's text with
//     it, moves the row's data dates to the dates the data gives now, and marks its check as owed. Writes the
//     tables only when every such row was found; prints what changed. Exit 0 with nothing to do, 0 when it
//     wrote a proposal, 1 when a row could not be placed (then it writes nothing).
//
// It decides nothing: the proposal is read and re-checked against the data like any other claims change.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { claimsTableProblems, dataDatesOf, mainOf, textOf } from './standard/rules.mjs';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const words = (iso, withYear) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ''}`;
};
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A row's words as a pattern: any figure may change, spacing and punctuation between words may too.
const tokens = (text) => text.match(/[\p{L}\p{N}’'%$-]+(?:[.,][\p{L}\p{N}]+)*/gu) ?? [];
const pattern = (toks) => toks.map((t) => (/^\d[\d,.]*$/.test(t) ? '\\d+(?:[.,]\\d+)*' : esc(t))).join('[^\\p{L}\\p{N}]+');
const MIN_END = 3;
// Sentence ends: a full stop, question or exclamation mark followed by a space or the end.
const ends = (text) => (text.match(/[.!?](?=\s|$)/g) ?? []).length;

/** The page text that replaced `row`: it starts with the row's first words and ends with its last. */
export function placeRow(row, page) {
  const toks = tokens(row);
  if (toks.length < MIN_END * 2) return null;
  let start = null;
  for (let k = toks.length; k >= MIN_END && !start; k--) {
    const hits = [...page.matchAll(new RegExp(pattern(toks.slice(0, k)), 'gu'))];
    if (hits.length === 1) start = { at: hits[0].index, k };
    else if (hits.length > 1) return null;
  }
  if (!start) return null;
  const rest = page.slice(start.at);
  const lastChar = row.trim().slice(-1);
  for (let k = toks.length - 1; k >= MIN_END; k--) {
    const tail = new RegExp(pattern(toks.slice(-k)) + (/[\p{L}\p{N}]/u.test(lastChar) ? '' : esc(lastChar)), 'u').exec(rest);
    if (!tail) continue;
    const text = rest.slice(0, tail.index + tail[0].length).trim();
    // A short tail can also end a neighboring sentence: never take in more sentences than the row had.
    if (text.length > row.length * 2 + 40 || ends(text) > ends(row)) return null;
    return text;
  }
  return null;
}

/** The rows of `table` that its pages no longer say, rewritten as the pages say them now. */
export function proposeTable(table, pages, dates, today) {
  const raw = new Map(pages.map((p) => [p.url, textOf(mainOf(p.html)).replace(/\s+/g, ' ')]));
  const before = claimsTableProblems(table, pages, dates);
  if (before.length === 0) return { changed: [], unplaced: [], table };
  const changed = [];
  const unplaced = [];
  const claims = table.claims.map((c) => {
    const id = String(c.id);
    if (!before.some((p) => p.startsWith(`claim ${id}: `) && / does not say "/.test(p))) return c;
    const text = raw.has(c.page) ? placeRow(c.text, raw.get(c.page)) : null;
    if (!text) { unplaced.push(id); return c; }
    const next = { ...c, text };
    if (Array.isArray(c.dataDates)) {
      next.dataDates = c.dataDates
        .map((d) => (dates[d.is] ? { ...d, says: words(dates[d.is], /\d{4}$/.test(d.says)) } : d))
        .filter((d) => text.split(d.says).length === 2);
      if (next.dataDates.length === 0) delete next.dataDates;
    }
    next.check = `OWED ${today}: the words were taken from the rebuilt page by scripts/claims-drift.mjs and are not yet checked against the data; redo the check below for them. Last check: ${c.check.replace(/^OWED [^:]*: [^.]*\.[^.]*\. Last check: /, '')}`;
    changed.push({ id, was: c.text, now: text });
    return next;
  });
  const next = { ...table, claims };
  const after = claimsTableProblems(next, pages, dates).filter((p) => / does not say "/.test(p));
  for (const p of after) {
    const id = /^claim (C\d+):/.exec(p)?.[1];
    if (id && !unplaced.includes(id)) unplaced.push(id);
  }
  return { changed, unplaced, table: next };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const dist = resolve(process.argv[2] ?? join(root, 'dist'));
  const dir = join(root, 'reviews/claims-tables');
  const retrieved = (f) => { try { return JSON.parse(readFileSync(join(root, f), 'utf8')).retrieved; } catch { return undefined; } };
  const dates = dataDatesOf({ bills: retrieved('src/data/bills/340b-bills.json'), calendar: retrieved('src/data/bills/340b-events.json') });
  const today = new Date().toISOString().slice(0, 10);
  const writes = [];
  let failed = false;
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
    const table = JSON.parse(readFileSync(join(dir, name), 'utf8'));
    const pages = (table.pages ?? []).map((url) => ({ url, file: join(dist, url, 'index.html') })).filter((p) => existsSync(p.file)).map((p) => ({ url: p.url, html: readFileSync(p.file, 'utf8') }));
    const { changed, unplaced, table: next } = proposeTable(table, pages, dates, today);
    for (const id of unplaced) { failed = true; console.log(`claims-drift: ${name} ${id}: could not find what the page says in its place`); }
    for (const c of changed) console.log(`claims-drift: ${name} ${c.id}\n  was: ${c.was}\n  now: ${c.now}`);
    if (changed.length > 0) writes.push([join(dir, name), next]);
  }
  if (failed) { console.log('claims-drift: nothing written'); process.exit(1); }
  for (const [file, table] of writes) writeFileSync(file, JSON.stringify(table, null, 2) + '\n');
  console.log(writes.length ? `claims-drift: proposed changes to ${writes.length} table(s)` : 'claims-drift: every row matches its page');
}
