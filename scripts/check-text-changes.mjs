// The review gate. It asks one question: did the words or numbers a reader sees change, compared with the
// site as last published? It reads two built sites, the one last published (built again from the commit the
// tag "published" points to, by scripts/deploy/build-published.sh) and the new one, and compares what each
// page says: headings, sentences, table rows, link text, the text given for pictures, charts and controls,
// page titles and descriptions, the words of the structured data, and the column names of the downloads
// (their data rows are not compared).
//
//   No change: it passes.
//   A change: it lists the changed sentences, old and new, grouped, and blocks until a record in
//     reviews/records/ names this exact set of changes by its hash (reviews/README.md).
//   Data only: when the code is the commit last published and only data files differ (the daily and monthly
//     refreshes), the changes pass and are listed for the log. Claims-table rows are checked by check:dist.
//   A claims-table row whose check starts "OWED " always blocks.
//
//   node scripts/check-text-changes.mjs --old <published dist> [--new dist] [--published <commit>] [--warn]
//     --published  the commit last published: decides "data only" and the reminder about pictures
//     --root       the checkout to read records, claims tables and git from (default: this one)
//     --warn       print everything, never fail (pull requests)
//     --list <file>  where to write the full list of changes (default: the system's temporary folder)
//     --write-record <file> --author <label> --checked-by <label> --note <source>
//                  write the record for this exact set, one note for every group (the bills refresh's proposals)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decode } from './standard/rules.mjs';

const BLOCK = new Set('address article aside blockquote br button caption dd desc details dialog div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr label legend li main nav ol optgroup option p pre section select summary table tbody text textarea tfoot thead title tr ul'.split(' '));
const ATTR = { alt: 'Picture text', 'aria-label': 'Label', 'aria-description': 'Description', title: 'Tooltip', placeholder: 'Placeholder', 'aria-valuetext': 'Value' };
// What the refresh jobs write. A change anywhere else, or a new commit, is a change of code.
const DATA_FILE = /^(src\/data|public\/data|public\/brand\/share|refresh|reference)\/[^]*\.(json|csv|png)$|^refresh\/reports\/[^/]+\.(md|json)$|^scripts\/brand\/share-drawn\.json$/;
const LOOKS = /\.(css|astro)$|^src\/(components|layouts|styles)\//;
const NOT_SEEN = 'Not compared: words drawn by scripts after a page loads, words a stylesheet paints (other than the column names of stacked tables), words inside pictures (share cards and other PNGs), calendar (.ics) event text, and the data rows of downloads.';

const NAMED = { rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', middot: '·', times: '×', thinsp: ' ', shy: '' };
const squash = (s) => decode(s.replace(/&([a-z]+);/g, (m, e) => NAMED[e] ?? m)).replace(/\s+/g, ' ').replace(/ (?=[.,;:!?)\]’”])|(?<=[(\[“‘]) /g, '').trim();
// Spaces between letters or digits stay, so "not able" and "notable" differ.
const flat = (s) => s.replace(/([\p{L}\p{N}])\s+(?=[\p{L}\p{N}])/gu, '$1\u2423').replace(/\s+/g, '');
const META = { description: 'Page description', 'og:title': 'Share title', 'og:description': 'Share description', 'twitter:title': 'Share title', 'twitter:description': 'Share description' };
// A sentence ends at . ! or ? after a small letter, a digit or a closing mark, so "H.R. 12" and "U.S." stay whole.
const sentences = (s) => s.split(/(?<=[\p{Ll}\p{N})”"’%][.!?])(?<!\b(?:Mrs?|Ms|Dr|Rep|Sen|St|No|vs|Inc|Jr|Sr)\.)\s+(?=[\p{Lu}\p{N}"“‘($])/u);

/** What a reader sees on one HTML page, as a list of sentences and rows. Throws on unreadable structured data. */
export function pageUnits(html) {
  const units = [];
  const add = (s, label = '') => { s = squash(s); if (/[\p{L}\p{N}]/u.test(s)) for (const x of sentences(s)) units.push(label + x); };
  for (const m of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try { data = JSON.parse(m[1]); } catch { throw new Error('its structured data does not parse'); }
    for (const [k, v] of jsonWords(data)) add(v, `Structured data, ${k}: `);
  }
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const name = /\b(?:name|property)="([^"]*)"/i.exec(m[0])?.[1]?.toLowerCase();
    const content = /\bcontent="([^"]*)"/i.exec(m[0])?.[1];
    if (META[name] && content) add(content, `${META[name]}: `);
  }
  const body = html.replace(/<!--[\s\S]*?-->|<![^>]*>/g, ' ').replace(/<(script|style|template)\b[\s\S]*?<\/\1\s*>/gi, ' ');
  let buf = '';
  for (const m of body.matchAll(/<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+)/g)) {
    if (m[4] !== undefined) { buf += m[4]; continue; }
    buf += ' ';
    const tag = m[2].toLowerCase();
    if (tag === 'td' || tag === 'th') { if (!m[1] && buf.trim()) buf += ' | '; } else if (BLOCK.has(tag)) { add(buf); buf = ''; }
    // A cell's data-label is painted before it on phones (stacked tables): read it as part of the cell.
    if (!m[1]) for (const a of m[3].matchAll(/\s([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) { const k = a[1].toLowerCase(); if (k === 'data-label') buf += `${a[2] ?? a[3]}: `; else if (ATTR[k]) add(a[2] ?? a[3], `${ATTR[k]}: `); }
  }
  add(buf);
  return units;
}

/** The words of structured data: its strings, leaving out links and long lists (data rows). */
function jsonWords(v, key = '', out = []) {
  if (typeof v === 'string') { if (!/^(https?:|mailto:|\/)/.test(v) && !key.startsWith('@')) out.push([key, v]); }
  else if (Array.isArray(v)) { if (v.length <= 20) for (const x of v) jsonWords(x, key, out); }
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) jsonWords(x, k, out);
  return out;
}

/** The column names of a download: a CSV's header row, or the field names used anywhere in a JSON file. */
export function downloadUnits(file, text) {
  if (file.endsWith('.csv')) return [`Column names: ${text.replace(/^﻿/, '').split(/\r?\n/, 1)[0]}`];
  const keys = new Set();
  const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (/^[A-Za-z][\w ]*$/.test(k) && !/^[A-Z]{1,3}$/.test(k)) keys.add(k); walk(x); } };
  walk(JSON.parse(text));
  return keys.size ? [`Field names: ${[...keys].sort().join(', ')}`] : [];
}

// Numbers and dates: digits and month names.
const numbers = (s) => s.replace(/[$]?\d[\d,.:%]*/g, '#').replace(/\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/g, '#');
// Names: capitalized words in sentences of four words or more, never the first word and never a common word, so
// "Some" to "Most" stays a change of words. Only a change of numbers and dates groups with every capital masked.
const COMMON = new Set('a all an and any at both but by each either every few for from he her his how if in it its many more most much my neither new no none not of on one only or our she so some that the their there these they this those to two we what when where which who why with yes you'.split(' '));
const names = (s) => { const t = numbers(s); let first = true; return (t.match(/\s/g) ?? []).length < 3 ? t : t.replace(/[\p{L}’'.-]+/gu, (w) => { const keep = first || !/^\p{Lu}/u.test(w) || COMMON.has(w.toLowerCase()); first = false; return keep ? w : 'N'; }); };
const loose = (s) => numbers(s).replace(/\p{Lu}[\p{L}’'.-]*/gu, 'N');
const tokens = (s) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
const like = (x, y) => { let n = 0; for (const t of x) if (y.has(t)) n++; return n / Math.max(1, x.size + y.size - n); };

/** Drops each x that says, letter for letter, what one to four consecutive ys say (markup that split or joined
 *  the same words differently), and those ys. Spaces do not count, except between two digits. */
function rejoin(xs, ys) {
  const keepX = new Set(xs.keys()), keepY = new Set(ys.keys()), at = new Map(), y = ys.map(flat);
  xs.forEach((x, i) => { const f = flat(x); at.get(f)?.push(i) ?? at.set(f, [i]); });
  for (let j = 0; j < ys.length; j++) {
    for (let k = 0, run = ''; k < 4 && j + k < ys.length && keepY.has(j + k); k++) {
      run = k ? run + (/[\p{L}\p{N}]$/u.test(run) && /^[\p{L}\p{N}]/u.test(y[j + k]) ? '\u2423' : '') + y[j + k] : y[j];
      const i = at.get(run)?.find((x) => keepX.has(x));
      if (i !== undefined) { keepX.delete(i); for (let d = 0; d <= k; d++) keepY.delete(j + d); break; }
    }
  }
  return [xs.filter((_, i) => keepX.has(i)), ys.filter((_, i) => keepY.has(i))];
}

/** The sentences one page lost and gained, paired as old and new where one replaced the other. */
export function pageChanges(oldUnits, newUnits) {
  const left = new Map();
  for (const u of oldUnits) left.set(u, (left.get(u) ?? 0) + 1);
  let added = newUnits.filter((u) => (left.get(u) ? (left.set(u, left.get(u) - 1), false) : true));
  let removed = oldUnits.filter((u) => left.get(u) > 0 && (left.set(u, left.get(u) - 1), true));
  [removed, added] = rejoin(removed, added);
  [added, removed] = rejoin(added, removed);
  const free = new Set(added.keys()), slow = added.length * removed.length < 40000, bags = slow ? added.map(tokens) : [];
  // The added sentences by pattern, last first: the same pattern goes first, and only then the most words in common.
  const alike = new Map();
  for (let i = added.length - 1; i >= 0; i--) { const n = names(added[i]); alike.get(n)?.push(i) ?? alike.set(n, [i]); }
  const pairs = removed.map((was) => {
    const same = alike.get(names(was)) ?? [];
    while (same.length && !free.has(same.at(-1))) same.pop();
    let best = same.at(-1) ?? -1, score = 0.34;
    if (best < 0 && slow) { const bag = tokens(was); for (const i of free) { const s = like(bag, bags[i]); if (s > score) { best = i; score = s; } } }
    if (best < 0) return { was, now: null };
    free.delete(best);
    return { was, now: added[best] };
  });
  const lone = pairs.filter((p) => p.now === null);
  if (lone.length === 1 && free.size === 1) { const [i] = free; lone[0].now = added[i]; free.clear(); }
  return [...pairs, ...[...free].map((i) => ({ was: null, now: added[i] }))];
}

function filesOf(dir, out = [], base = dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) filesOf(p, out, base); else if (/\.(html|csv|json)$|^llms.*\.txt$/.test(e.name)) out.push(relative(base, p));
  }
  return out;
}

const unitsOf = (file, buf) => (file.endsWith('.html') ? pageUnits(buf.toString('utf8')) : file.endsWith('.txt') ? buf.toString('utf8').split('\n').map(squash).filter(Boolean) : downloadUnits(file, buf.toString('utf8')));
const kindOf = ({ was, now }) => (was === null ? 'added' : now === null ? 'removed' : numbers(was) === numbers(now) ? 'numbers' : names(was) === names(now) ? 'names' : 'words');
const sha = (s) => createHash('sha256').update(s).digest('hex');
// The versions of one pattern that are kept to show; a changed name is always shown. The hash covers every change on
// every page, shown or not.
const SHOWN = 40;
// A sentence cut out of a page keeps the whole page in memory. A copy does not.
const own = (s) => (s === null ? null : Buffer.from(s).toString());

/** Compares two built sites. Returns the changes grouped by pattern, their hash, and what could not be read. */
export function compareSites(oldDir, newDir) {
  const problems = [];
  for (const [d, what] of [[oldDir, 'the site as last published'], [newDir, 'the new site']]) if (!d || !existsSync(join(d, 'index.html'))) problems.push(`cannot see ${what}: no built site at ${d ?? '(not given)'}`);
  if (problems.length) return { problems, groups: [], hash: null, pages: 0 };
  const oldFiles = new Set(filesOf(oldDir)), newFiles = new Set(filesOf(newDir));
  const groups = new Map(), all = createHash('sha256');
  for (const file of [...new Set([...oldFiles, ...newFiles])].sort()) {
    const read = (dir, has) => { if (!has) return null; try { return readFileSync(join(dir, file)); } catch (e) { problems.push(`cannot read ${file}: ${e.code ?? e.message}`); return null; } };
    const a = read(oldDir, oldFiles.has(file)), b = read(newDir, newFiles.has(file));
    if (a && b && a.equals(b)) continue;
    let ua = [], ub = [];
    try { ua = a ? unitsOf(file, a) : []; ub = b ? unitsOf(file, b) : []; } catch (e) { problems.push(`cannot read the words of ${file}: ${e.message}`); continue; }
    if (file.endsWith('.html') && ((a && !ua.length) || (b && !ub.length))) { problems.push(`cannot see any words on ${file}`); continue; }
    const changes = pageChanges(ua, ub);
    if (changes.length) all.update(JSON.stringify([file, changes.map((c) => [c.was, c.now])]));
    for (const c of changes) {
      const kind = kindOf(c), mask = kind === 'numbers' ? loose : names, key = [kind, mask(c.was ?? ''), mask(c.now ?? '')].join('\u0000');
      const g = groups.get(key) ?? groups.set(key, { id: sha(key).slice(0, 8), kind, pairs: new Map(), more: 0, files: new Set() }).get(key);
      const pk = `${c.was}\u0000${c.now}`;
      g.files.add(file);
      const p = g.pairs.get(pk) ?? (kind === 'names' || g.pairs.size < SHOWN ? g.pairs.set(pk, { was: own(c.was), now: own(c.now), files: [] }).get(pk) : null);
      if (p) p.files.push(file); else g.more++;
    }
  }
  if (!newFiles.size || ![...newFiles].some((f) => f.endsWith('.html'))) problems.push('cannot see any pages in the new site');
  const order = ['words', 'removed', 'added', 'names', 'numbers'];
  const list = [...groups.values()].sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind) || y.files.size - x.files.size || x.id.localeCompare(y.id));
  return { problems, groups: list, hash: list.length ? `sha256:${all.digest('hex')}` : null, pages: [...newFiles].filter((f) => f.endsWith('.html')).length };
}

// A note names a source when it holds an address or a file path. Plain navigation words may say "wording only":
// four words or fewer, no digit, month or capital after the first letter, and no sentence end.
const SOURCE = /https?:\/\/\S|\b[\w.-]+\/[\w-]+\/|\b[\w-]+\.(?:json|csv|md|pdf|xlsx?|html|ts|mjs|astro)\b/i;
const plainText = (s) => { const t = (s ?? '').replace(/^[^:]{1,30}: /, ''); return numbers(t) === t && !/[.!?]$/.test(t) && t.split(/\s+/).length <= 4 && !/\p{Lu}/u.test(t.slice(1)); };
const NEGATION = /\b(?:not|no|never|without|un[\p{L}]+)\b|n[’']t\b/giu;
const negations = (s) => (s ?? '').toLowerCase().match(NEGATION)?.sort().join() ?? '';
export const plainGroup = (g) => [...g.pairs.values()].every((p) => plainText(p.was) && plainText(p.now) && negations(p.was) === negations(p.now));

// Pages made from one template and a data file change by the thousand when the template does. From this many changed
// patterns up, one note in "pages" may cover the rows and labels under an address. A sentence always needs its own note.
const MANY = 1000;
const sentence = (g) => [...g.pairs.values()].some((p) => [p.was, p.now].some((s) => /[.!?]$/.test(s ?? '') && !s.includes(' | ')));

/** Problems with the record that names `hash`, or a note that none does. Every group needs a note in `checks`. */
export function recordProblems(dir, hash, groups) {
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
  const found = files.map((f) => { try { return [f, JSON.parse(readFileSync(join(dir, f), 'utf8'))]; } catch { return [f, null]; } });
  const bad = found.filter(([, r]) => r === null).map(([f]) => `reviews/records/${f} is not valid JSON`);
  const hit = found.find(([, r]) => r?.changes === hash);
  if (!hit) return [...bad, `no record in reviews/records/ names this set of changes (${hash})`];
  const [f, r] = hit, label = /^\p{L}[\p{L}\p{N} -]{1,59}$/u;
  const p = [];
  if (!label.test(r.checkedBy ?? '') || !label.test(r.author ?? '')) p.push('"author" and "checkedBy" must be neutral labels such as "author-1" and "reviewer-2", or a role such as "refresh job"');
  if (r.checkedBy === r.author) p.push('it was checked by its own author');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date ?? '')) p.push('"date" must be a day, YYYY-MM-DD');
  const covered = new Set();
  for (const [at, note] of Object.entries(r.pages ?? {})) {
    const under = groups.filter((g) => [...g.files].every((x) => x.startsWith(at)));
    if (!/^[a-z0-9-]+\/([a-z0-9-]+\/)+$/.test(at) || under.length < MANY) p.push(`the note for the pages under ${at} does not count: it covers ${under.length} patterns, and one note for many pages needs ${MANY} or more under an address such as health-centers/records/`);
    else if (typeof note !== 'string' || !SOURCE.test(note)) p.push(`the note for the pages under ${at} names no source`);
    else for (const g of under) if (!sentence(g)) covered.add(g.id);
  }
  for (const g of groups) {
    const note = typeof r.checks?.[g.id] === 'string' ? r.checks[g.id].trim() : '';
    if (!note && covered.has(g.id)) continue;
    if (!note) p.push(`no note in "checks" for ${g.id}`);
    else if (!plainGroup(g) && !SOURCE.test(note)) p.push(`the note for ${g.id} names no source: it holds a number, date, name or claim, so name the file or address it was checked against`);
  }
  return [...bad, ...p.map((x) => `reviews/records/${f}: ${x}`)];
}

/** Claims-table rows whose check is still owed (scripts/claims-drift.mjs marks a row it rewrote "OWED <day>: ..."). */
export function owedClaimsRows(reviewsDir) {
  const dir = join(reviewsDir, 'claims-tables');
  if (!existsSync(dir)) return [];
  const owed = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
    let t = null;
    try { t = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { continue; }
    for (const c of Array.isArray(t?.claims) ? t.claims : []) if (typeof c?.check === 'string' && c.check.startsWith('OWED ')) owed.push(`${f} ${c.id}`);
  }
  return owed;
}

/** What changed in the repository since the published commit, and whether the code is that same commit. */
export function sincePublished(root, published) {
  const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' });
  const head = git('rev-parse', 'HEAD').trim(), pub = git('rev-parse', `${published}^{commit}`).trim();
  const changed = [...git('diff', '--no-renames', '--name-only', pub).split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')].filter((f) => f && !f.startsWith('_'));
  return { pub, dataOnly: head === pub && changed.every((f) => DATA_FILE.test(f)), looks: changed.some((f) => LOOKS.test(f)) };
}

const route = (f) => `/${f.replace(/(^|\/)index\.html$/, '$1')}`;
const quote = (s) => (s === null ? '(nothing)' : `"${s}"`);
const TITLE = { words: 'Words changed', removed: 'Removed', added: 'Added', names: 'Names changed', numbers: 'Numbers or dates changed' };

/** The report a person reads. Every changed name is shown, up to 40 pairs of any other pattern, and three examples
 *  where only numbers and dates differ. What is left is counted. With `full`, each pair comes with every page it is on. */
export function reportLines(groups, pages, full = false) {
  const out = [];
  for (const g of full ? groups : groups.slice(0, 500)) {
    const ps = [...g.pairs.values()], few = g.kind === 'numbers' && !full ? ps.slice(0, 3) : ps;
    const where = g.files.size >= pages * 0.9 && pages > 10 ? `on ${g.files.size} pages (every page: the shared header, menu or footer)` : `on ${g.files.size} page${g.files.size > 1 ? 's' : ''}`;
    out.push('', `[${g.id}] ${TITLE[g.kind]} ${where}${g.more ? `, more than ${ps.length} different versions` : ps.length > 1 ? `, ${ps.length} different versions` : ''}${few.length < ps.length ? ` (only numbers and dates differ; ${few.length} examples, all in the full list)` : ''}:`);
    for (const p of few) out.push(`  on ${full ? p.files.map(route).join(', ') : route(p.files[0]) + (p.files.length > 1 ? ` and ${p.files.length - 1} more` : '')}`, `  was: ${quote(p.was)}`, `  now: ${quote(p.now)}`);
    if (g.more) out.push(`  and ${g.more} more changes of this pattern, all in the hash`);
  }
  if (!full && groups.length > 500) out.push('', `and ${groups.length - 500} more changed patterns, in the full list`);
  return out;
}

function main(argv) {
  const opt = (n, f) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : f; };
  const root = resolve(opt('--root', join(dirname(fileURLToPath(import.meta.url)), '..')));
  const warn = argv.includes('--warn');
  const old = opt('--old', null) && resolve(opt('--old')), now = resolve(opt('--new', join(root, 'dist')));
  const since = opt('--published', null) ? sincePublished(root, opt('--published')) : null;
  const { problems, groups, hash, pages } = compareSites(old, now);
  const owed = owedClaimsRows(join(root, 'reviews'));
  let blocks = [...problems, ...owed.map((r) => `claims row ${r}: its check is owed (it starts "OWED "); check its words against the data and write the check`)];
  console.log(reportLines(groups, pages).join('\n'));
  const list = resolve(opt('--list', join(tmpdir(), 'text-changes.txt')));
  writeFileSync(list, (groups.length ? reportLines(groups, pages, true).join('\n') : 'No change a reader sees.') + '\n');
  console.log(`\nThe full list, every pair with every page: ${list}`);
  if (opt('--write-record', null)) {
    if (!groups.length) { console.log('check-text-changes: no change a reader sees, so no record to write.'); return problems.length ? 1 : 0; }
    const rec = { changes: hash, author: opt('--author'), checkedBy: opt('--checked-by'), date: new Date().toISOString().slice(0, 10), checks: Object.fromEntries(groups.map((g) => [g.id, opt('--note')])) };
    writeFileSync(resolve(opt('--write-record')), JSON.stringify(rec, null, 2) + '\n');
    console.log(`check-text-changes: wrote ${opt('--write-record')} for ${groups.length} groups; it matches only this exact set.`);
    return problems.length ? 1 : 0;
  }
  console.log(`\n${NOT_SEEN}`);
  if (since?.looks) console.log('Styles, components or layouts changed. They do not block: look at before-and-after pictures of six sample pages (node reviews/tools/shoot.mjs, reviews/README.md).');
  if (groups.length && since?.dataOnly) console.log(`\nData only: the code is the commit last published (${since.pub.slice(0, 7)}) and only data files differ, so these ${groups.length} changes pass. Changed findings are checked by the claims tables, except live rows (npm run check:dist).`);
  else if (groups.length && !problems.length) {
    const rp = recordProblems(join(root, 'reviews/records'), hash, groups);
    if (rp.length) {
      blocks = [...blocks, ...rp];
      console.log(`\nTo publish, add a record such as reviews/records/${new Date().toISOString().slice(0, 10)}-<name>.json:\n${JSON.stringify({ changes: hash, author: 'author-1', checkedBy: 'reviewer-1', date: 'YYYY-MM-DD', checks: Object.fromEntries(groups.slice(0, 500).map((g) => [g.id, plainGroup(g) ? 'wording only' : 'the file or address it was checked against'])) }, null, 2)}`);
    }
  }
  for (const b of blocks) console.log(`${warn ? '::warning title=Before publishing::' : '  BLOCKS  '}${b}`);
  console.log(`\ncheck-text-changes: ${groups.length} changed sentence pattern${groups.length === 1 ? '' : 's'} across ${new Set(groups.flatMap((g) => [...g.files])).size} files, compared with the site as last published${since ? ` (${since.pub.slice(0, 7)})` : ''}. ${blocks.length ? (warn ? 'Would block publishing.' : 'Publishing is blocked.') : 'Passes.'}`);
  return blocks.length && !warn ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
