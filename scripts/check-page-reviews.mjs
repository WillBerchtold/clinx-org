// The page-review gate. Reviews are kept per source file in src/pages, not per built page, in two
// classes:
//   - a page template (each .astro file): the full rubric, scored on a sample of the pages it builds,
//     with screenshots;
//   - an endpoint (each .ts or .js file: the ICS, JSON and CSV files the site serves): the lighter
//     endpoint items of the rubric (headers and shape only, no visual items, no screenshots).
//
// A source file's hash covers the file and every file it imports, followed to the end wherever it lives
// (src/data/ included), plus the version of each package it imports. Code, styles and text count in
// full. Data files (.json, .geojson, .csv, .tsv) count by their shape only: the key structure of a JSON
// file (an object whose keys are data, such as state codes or ids, counts as a map of its values'
// shape) and the header row of a CSV file, gathered as a set with no file names. So a data refresh that
// changes values or adds rows, states or files of a known shape needs no new review, while a change to
// code, design or the shape of the data does.
//
// A third record class, the claims review, applies to the templates that state figures or claims (CLAIMS
// below: writing/*, registry, scorecard, health-centers with funding and shortage areas, data, laws). It
// holds the path and sha256 of a hostile expert's attack on the page from a different model family, the
// verdicts of an independent checker on every point of it, the commit that fixed what was upheld, and a
// dated correction note when the template was already live. It is keyed on the same hash as the page
// review. The gate only checks that a valid record exists and matches; the reviews run beside the build.
//
// A narrow correction path lets a changed template publish while its page review still fails, so that a
// wrong figure on a live page can be put right without waiting for its redesign. All of these must hold:
// its claims record is a valid PASS for the new hash; its page review is a valid record of kind
// "correction" for the new hash in which every failed item also failed in the first sweep (the frozen
// baseline reviews/_sweep-at-start.json, pinned by SWEEP_PIN), so nothing may newly fail; it carries a dated
// corrections note; and it changes text and data only: no stylesheet, layout, component, script, font,
// <style> or <script> block or style="…" attribute, no file added to or dropped from what the template uses, no package version (LAYOUT
// below). Such a template shows as "pass (correction; owes Q1, Q2)", with its failed items still owed.
//
// Enforcement:
//   - a source file that is new, or changed since the gate started (reviews/_templates-at-start.json),
//     blocks publishing unless its record (reviews/templates/<id>.json or reviews/endpoints/<id>.json)
//     is a valid PASS for its current hash;
//   - one unchanged since the gate started that has no PASS "owes review": it is listed but does not
//     block, until the review sweep is finished and OWES_REVIEW_EXEMPTION below is switched off.
//
// Usage:
//   node scripts/check-page-reviews.mjs           the gate (exit 1 on a blocking template)
//   node scripts/check-page-reviews.mjs --warn    same report as GitHub warnings, exit 0 (pull requests),
//                                                 except that a carried record that fails its checks
//                                                 still fails the run (exit 1)
//   node scripts/check-page-reviews.mjs --hash health-centers/index   (or --hash data/[file].csv)
//                                                 print one template's or endpoint's current hash
//   node scripts/check-page-reviews.mjs --plan    JSON: every template, its hash, its built pages and
//                                                 a review sample (needs dist/; for reviewers)
// Options: --root <repo folder>, --dist <folder>, --reviews <folder>, --team <folder> (the folder holding
// results/, where the claims attacks are kept; default $REVIEW_TEAM_DIR; checked against each
// claims record's sha256 when present), --shots <folder> (where the
// screenshots are kept, outside the repository; default $REVIEW_SHOTS_DIR. When the folder exists,
// each record's screenshots must be in it and match their sha256; in CI it does not, and only the
// record's paths and digests are checked).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, realpathSync, statSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep, posix as pathPosix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shapeProblems, valueProblems } from './dataset-shape.mjs';

const here = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** On while the first sweep is open: an unchanged, never-passed template owes a review but does not block.
 *  Switched off (in a reviewed pull request) once every template has a PASS. */
export const OWES_REVIEW_EXEMPTION = true;

/** The sha256 of reviews/_templates-at-start.json as written when the gate started. It is frozen: it only
 *  tells "unchanged since the gate started" from "changed", and never counts as a pass. */
export const START_PIN = 'sha256:bd20afac03fdc2e4dd8640956b121697df5cd576ebf3c7b0dab1e5b5dd530d54';

export const SHOT_KEYS = ['1366-light', '1366-dark', '375-light', '375-dark'];
/** Files a template's output depends on that it does not import (the saved single-file copy of the tool). */
export const EXTRA_INPUTS = { 'tools/schedule-designer/index': ['scripts/standalone.mjs', 'scripts/single-file.mjs'] };

/** Folders a source file reads with node:fs at build time instead of importing (their data files count by
 *  shape, as imports do). A test fails when a file under src/ uses node:fs and is not listed here. */
export const FS_READS = { 'src/lib/hc-records.ts': ['src/data/health-centers/records/centers'] };

/** Templates that state figures or claims, and so also need a claims review (reviews/claims/<template>.json). */
export const CLAIMS = [/^writing\//, /^registry\//, /^scorecard\//, /^health-centers\//, /^data\//, /^laws\//];
export const isClaimsTemplate = (id) => CLAIMS.some((re) => re.test(id));
/** Model families, named by the company that makes them, whose attack counts: it must come from a family other
 *  than the builder's and the checker's (anthropic). Since 1 Dec 2026. Records name models only by neutral
 *  labels (model-a, model-b, …), never by product name. */
export const ATTACK_FAMILIES = ['xai'];
/** A record names its attack by a neutral id, attack-<date>-<slug>; the file is results/<date>-<slug>-attack.md
 *  in the team folder (--team), checked against its sha256 when that folder is present. */
export const ATTACK_ID = /^attack-(\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]*)$/;
export const attackFile = (id) => `results/${ATTACK_ID.exec(id)[1]}-attack.md`;
/** When the other family's attack came back empty twice (the first run and one narrower retry, each under
 *  gtimeout 1800 with the result file written first), a hostile expert attack by an anthropic model other than
 *  the builder's may stand in. The record names it as a substitute, says why the other family was unavailable and keeps both
 *  empty runs' raw output (raw-<name>, the file results/<name>.raw.json, with sha256). */
export const SUBSTITUTE_FAMILY = 'anthropic';
/** The neutral model labels a substitute may name: the anthropic models other than the builder's. */
export const SUBSTITUTE_MODELS = ['model-a', 'model-b', 'model-d'];
export const EMPTY_RUNS_NEEDED = 2;
export const ATTACK_TIMEOUT = 1800;
export const RAW_ID = /^raw-([a-z0-9][a-z0-9-]*)$/;
export const rawFile = (id) => `results/${RAW_ID.exec(id)[1]}.raw.json`;
export const BRIEF_ID = /^brief-[a-z0-9][a-z0-9-]*$/;

/** Built pages whose address does not follow their template's route. */
// The shared unit. A template's hash covers its own file and its page-specific imports; the files every
// page shares count once, for the shared unit "site", with its own review (reviews/shared/site.json): the
// layouts, src/lib/site.ts (the site's name, address and links), src/lib/nav.ts (the menu and the footer's
// link lists), and the stylesheets and components listed in SHARED_FILES.
// A change to a shared file blocks until the shared review passes, and no longer re-keys every template.
// Data reached through a shared file still counts in each template's hash.
export const SHARED_UNIT = 'site';
// Which stylesheets and components are listed is a band, not one line, so that a page moving from one
// component to another never forces a file in or out: a file used by more than SHARED_MIN templates must be
// listed, and a listed file may stay while more than SHARED_FLOOR templates use it. Moving a file in or out
// changes every hash that holds it, so it happens only at the band's edges (a test checks both).
// Pages move from PageHead to the kit (KHead, KPage, kit.css) one at a time: with one line at 28 the two met
// at 28 templates each, and no line could keep PageHead shared and the kit in each page's own review.
// SHARED_MIN 41 sits just under Arrow (42 templates); the kit stays in each of its pages' reviews until more
// than 41 templates use it. SHARED_FLOOR 10 keeps PageHead listed while pages leave it (29 templates on 9 Dec
// 2026, 20 with the Data page on the kit, 11 Dec): at 20 the next page would have taken it out and re-keyed
// every template still on it.
export const SHARED_MIN = 41;
export const SHARED_FLOOR = 10;
export const SHARED_DIRS = [/^src\/styles\//, /^src\/components\//];
export const SHARED_FILES = ['src/components/Arrow.astro', 'src/components/PageHead.astro', 'src/components/SiteSearch.astro', 'src/components/Wordmark.astro', 'src/styles/layout.css', 'src/styles/search-link.css', 'src/styles/search.css', 'src/styles/tokens.css'];
// The menu lives in src/lib/nav.ts, apart from site.ts: endpoints read site.ts (the address, the names) and
// keep every file they import in their own hash, so with the menu in site.ts a menu change re-keyed every one
// of them although none prints the menu. An endpoint that imports nav.ts still has it in its hash.
export const ALWAYS_SHARED_FILES = ['src/lib/site.ts', 'src/lib/nav.ts'];
export const ALWAYS_SHARED = [/^src\/layouts\//, /^src\/lib\/site\.ts$/, /^src\/lib\/nav\.ts$/];
export const isShared = (path) => ALWAYS_SHARED.some((re) => re.test(path)) || SHARED_FILES.includes(path);
// A shared file a page imports itself to print as its own content (the About page lists the menu's sections
// and their notes): reached from the page's own files, it counts in that page's hash as well as the shared
// unit's, so a menu change re-keys the shared unit and that page, and no other. Reached only through the
// layout, it stays the shared unit's.
export const PAGE_PRINTED_SHARED = ['src/lib/nav.ts'];
// The fixed sample the shared review is scored on: home, the registry, a scorecard state page, health
// centers, one writing piece and one tool; screenshots before and after the change, at every view.
// Files that hold only the look; a shared change to these alone needs no claims review.
// A CSS `content:` value: text a stylesheet puts on the page, which counts for the claims review.
const CSS_TEXT = /(?<![-\w])content\s*:\s*([^;}]*)/gi;
export const LOOK_ONLY = /\.(css|scss|sass|less|woff2?|ttf|otf|eot)$/i;
// The shared review's "before" screenshots must come from main: from a commit on the history of the
// commit being published, at or after the sweep (SWEEP_BASE).
export const SWEEP_BASE = '57d141b8883d6bdb2e95e981d3648e9841540480';
export const SHARED_SAMPLES = ['/', '/registry/', '/scorecard/mn/', '/health-centers/', '/writing/whose-pharmacies/', '/tools/file-check/'];
export const sampleSlug = (route) => route.replace(/^\/|\/$/g, '').replace(/\//g, '_') || 'home';

// The frozen first sweep that a correction is measured against: each template's hash and failed items
// then, and the sha256 of every file it used (reviews/_sweep-at-start.json, written by
// reviews/tools/sweep-baseline.mjs from main at c94f2dd).
export const SWEEP_PIN = 'sha256:124af687cbd3a9ecb870c1d232edfedfd0e535606385f1c733d8a5e7b74977ce';
export const SWEEP_BASELINE = '_sweep-at-start.json';

// Files a correction may not change: they hold the page's look, not its text or data.
export const LAYOUT = [/\.(css|scss|sass|less)$/i, /^src\/styles\//, /^src\/layouts\//, /^src\/components\//, /^src\/scripts\//, /^public\//, /^node_modules\//];
export const isLayoutFile = (path) => LAYOUT.some((re) => re.test(path));

// Files the site serves that a build step writes rather than a source file in src/pages: each is reviewed
// as an endpoint, keyed on the script that writes it.
export const EXTRA_ENDPOINTS = { 'sitemap.xml': 'scripts/sitemap.mjs' };

export const EXTRA_ROUTES = { '/tools/schedule-designer/clinx-schedule-designer.html': 'tools/schedule-designer/index' };

const sha = (data) => 'sha256:' + createHash('sha256').update(data).digest('hex');

// The history rewrite of 5 Dec 2026 (reviews/_history-rewrite.json, frozen by REWRITE_PIN): every commit has a
// new ID, and four files were reworded. Records keep the IDs and hashes they were written with. The gate reads
// a cited commit as its rewritten one (commitOf), and takes a file version the rewrite wrote (`to`) at the
// digest it had before (`from`), so a hash worked out now or at any commit is the one the review was made at.
// The map is used only while the file is as pinned and valid (rewriteProblems); otherwise nothing is mapped and
// the reviews that rest on it block.
export const HISTORY_REWRITE = '_history-rewrite.json';
export const REWRITE_PIN = 'sha256:105627e9aa8adb6dee60ca67ab1f3c5d6ee1c3706bd14744bc9775fced848e53';
export function rewriteProblems(text, pin = REWRITE_PIN) {
  if (text === null) return [`reviews/${HISTORY_REWRITE} is missing`];
  if (sha(text) !== pin) return [`reviews/${HISTORY_REWRITE} was changed; it is frozen`];
  let doc;
  try { doc = JSON.parse(text); } catch { return [`reviews/${HISTORY_REWRITE} is not JSON`]; }
  const p = [];
  const hex40 = /^[0-9a-f]{40}$/;
  const entries = Object.entries(doc.commits ?? {});
  if (!entries.length || entries.some(([a, b]) => !hex40.test(a) || !hex40.test(b) || a === b)) p.push('commits must map 40-hex commit IDs to other 40-hex IDs');
  if (new Set(entries.map(([, b]) => b)).size !== entries.length) p.push('two commits map to the same rewritten commit');
  const files = doc.files ?? [];
  const digest = /^sha256:[0-9a-f]{64}$/;
  if (!Array.isArray(files) || files.some((f) => typeof f?.path !== 'string' || !digest.test(f.from ?? '') || !digest.test(f.to ?? '') || f.from === f.to)) p.push('files must list { path, from, to } with two different sha256 digests');
  // What the rewrite changed in the built site: each built file that differs, by its sha256 before and after,
  // and the sentences that changed in it (the old text by its sha256 only). An independent checker re-ran the
  // comparison of the two builds (rerun) and reviewed the changed sentences alone (review), as for a reworded
  // carry; without both, no built file is mapped.
  const out = doc.output ?? {};
  const built = out.built ?? [];
  const hunks = out.hunks ?? [];
  const named = (x) => x?.role === 'checker' && typeof x.agent === 'string' && x.agent.trim() !== '' && typeof x.run === 'string' && x.run.trim() !== '' && /^\d{4}-\d{2}-\d{2}$/.test(x.date ?? '');
  if (!Array.isArray(built) || built.some((f) => typeof f?.file !== 'string' || !digest.test(f.from ?? '') || !digest.test(f.to ?? '') || f.from === f.to)) p.push('output.built must list { file, from, to } with two different sha256 digests');
  else if (built.length) {
    if (!Array.isArray(hunks) || !hunks.length || hunks.some((h) => !built.some((f) => f.file === h?.file) || !digest.test(h.old ?? '') || typeof h.new !== 'string' || !h.new.trim())) p.push('output.hunks must hold each changed sentence: { file (a built file listed), old (its sha256), new }');
    else if (built.some((f) => !hunks.some((h) => h.file === f.file))) p.push('every built file listed must have its changed sentences in output.hunks');
    if (!named(out.rerun) || out.rerun.outcome !== sha(JSON.stringify({ built, hunks }))) p.push('output.rerun must name the independent checker who compared the two builds, with outcome = sha256 of { built, hunks }');
    const r = out.review;
    if (!named(r) || r.verdict !== 'PASS' || r.hunks !== sha(JSON.stringify(hunks)) || r.claimsVerify?.verdict !== 'PASS') p.push('output.review must be a checker PASS on output.hunks (hunks = their sha256) with its claims verify PASS');
  }
  return p.map((x) => `reviews/${HISTORY_REWRITE}: ${x}`);
}
const REWRITE = (() => {
  const path = join(here, 'reviews', HISTORY_REWRITE);
  const text = existsSync(path) ? readFileSync(path, 'utf8') : null;
  return text !== null && !rewriteProblems(text).length ? JSON.parse(text) : null;
})();
const REWRITTEN_COMMITS = new Map(Object.entries(REWRITE?.commits ?? {}));
const REWRITTEN_FILES = new Map((REWRITE?.files ?? []).map((f) => [`${f.path}\n${f.to}`, f.from]));
const REWRITTEN_BUILT = new Map((REWRITE?.output?.built ?? []).map((f) => [`${f.file}\n${f.to}`, f.from]));
/** A built file's digest as the reviews know it: for the version the rewrite's reworded source builds, the digest
 *  the page had before (its changed sentences reviewed on their own, see rewriteProblems). */
export const builtAsReviewed = (file, digest) => REWRITTEN_BUILT.get(`${file}\n${digest}`) ?? digest;
/** The commit a cited ID names now: the rewritten commit for an ID from before the rewrite, else the ID itself. */
export const commitOf = (c) => REWRITTEN_COMMITS.get(c) ?? c;
/** A file's digest as the reviews know it: for a version the rewrite wrote, the digest it had before. */
export const asReviewed = (path, digest) => REWRITTEN_FILES.get(`${path}\n${digest}`) ?? digest;
const posix = (p) => p.split(sep).join('/');

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else out.push(path);
  }
  return out;
}

const sources = (root, ext) => {
  const pages = join(root, 'src', 'pages');
  return walk(pages)
    .map((f) => posix(relative(pages, f)))
    .filter((p) => ext.test(p) && !p.split('/').some((s) => s.startsWith('_')))
    .sort();
};

/** Every page template: src/pages/**\/*.astro, leaving out files and folders whose name starts with "_". */
export const listTemplates = (root) => sources(root, /\.astro$/).map((p) => p.slice(0, -'.astro'.length));

/** Every endpoint: src/pages/**\/*.ts or .js (data files, calendars, robots.txt), id without the .ts or .js. */
export const listEndpoints = (root) => [...sources(root, /\.(ts|js)$/).map((p) => p.replace(/\.(ts|js)$/, '')), ...Object.keys(EXTRA_ENDPOINTS).filter((id) => existsSync(join(root, EXTRA_ENDPOINTS[id])))].sort();

/** A data file: values that a refresh may change. It counts in a hash by its shape only. */
export const isData = (relPath) => /\.(json|csv|tsv|geojson)$/i.test(relPath);

const FIELD_NAME = /^[a-z_$][a-zA-Z0-9_$]*$/;
// A shape tree: { t: 'v' } a value, { t: 'null' }, { t: 'arr', of }, { t: 'obj', keys }, { t: 'map', of },
// { t: 'mix', of: [...] }. Elements of one array (and values of one map) are merged into one shape, so a
// record that lacks an optional field, or holds null, does not count as a new shape.
const NULL = { t: 'null' };
function treeOf(v) {
  if (v === null) return NULL;
  if (Array.isArray(v)) return { t: 'arr', of: v.map(treeOf).reduce(merge, null) };
  if (typeof v === 'object') {
    const keys = Object.keys(v);
    if (keys.length > 40 || keys.some((k) => !FIELD_NAME.test(k))) return { t: 'map', of: Object.values(v).map(treeOf).reduce(merge, null) };
    return { t: 'obj', keys: Object.fromEntries(keys.map((k) => [k, treeOf(v[k])])) };
  }
  return { t: 'v' };
}
function merge(a, b) {
  if (!a || a.t === 'null') return b ?? a;
  if (!b || b.t === 'null') return a;
  if (a.t !== b.t) {
    const parts = [...(a.t === 'mix' ? a.of : [a]), ...(b.t === 'mix' ? b.of : [b])];
    const byType = new Map();
    for (const x of parts) byType.set(x.t, merge(byType.get(x.t) ?? null, x));
    return byType.size === 1 ? [...byType.values()][0] : { t: 'mix', of: [...byType.values()] };
  }
  if (a.t === 'v') return a;
  if (a.t === 'obj') {
    const keys = { ...a.keys };
    for (const [k, x] of Object.entries(b.keys)) keys[k] = merge(keys[k] ?? null, x);
    return { t: 'obj', keys };
  }
  if (a.t === 'mix') return merge(merge(null, a.of.reduce(merge, null)), b);
  return { t: a.t, of: merge(a.of, b.of) };
}
function show(x) {
  if (!x || x.t === 'null' || x.t === 'v') return 'v';
  if (x.t === 'arr') return '[' + show(x.of) + ']';
  if (x.t === 'map') return '{*:' + show(x.of) + '}';
  if (x.t === 'mix') return '(' + x.of.map(show).sort().join('|') + ')';
  return '{' + Object.keys(x.keys).sort().map((k) => k + ':' + show(x.keys[k])).join(',') + '}';
}
/** The shape of a JSON value: its key structure without values. An object with more than 40 keys, or
 *  with any key that is not a field name (state codes, ids, names), is a map: only its values' shape counts. */
export const shapeOf = (v) => show(treeOf(v));
/** A data file's shape: a JSON file's key structure, a CSV file's header row. `cache` keeps shapes for one
 *  run of the gate, so a file reached from many templates is read once. */
export function dataShape(abs, cache = new Map()) {
  if (!cache.has(abs)) {
    const text = readFileSync(abs, 'utf8');
    let shape;
    if (/\.(csv|tsv)$/i.test(abs)) shape = 'columns:' + text.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0];
    else {
      // A shape depends only on the text, so the same file in another tree (a commit's copy) is parsed once.
      const key = sha(text);
      if (!SHAPE_BY_TEXT.has(key)) {
        let parsed;
        try { parsed = sha(shapeOf(JSON.parse(text))); } catch { parsed = 'unparsed:' + key; }
        SHAPE_BY_TEXT.set(key, parsed);
      }
      shape = SHAPE_BY_TEXT.get(key);
    }
    cache.set(abs, shape);
  }
  return cache.get(abs);
}
const SHAPE_BY_TEXT = new Map();
/** A file's sha256, kept in a run's cache (the same Map as its data shapes, under its own key). */
const fileSha = (abs, cache) => {
  if (!cache) return sha(readFileSync(abs));
  const key = '\0sha\0' + abs;
  if (!cache.has(key)) cache.set(key, sha(readFileSync(abs)));
  return cache.get(key);
};

const SPEC = [
  /\bimport\s+(?:[\w*{}\s,]+?\s+from\s+)?['"]([^'"]+)['"]/g, // import x from '…', import '…'
  /\bexport\s+[\w*{}\s,]+?\s+from\s+['"]([^'"]+)['"]/g, // export … from '…'
  /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g, // import('…')
  /@import\s+(?:url\()?['"]([^'"]+)['"]/g, // CSS @import
  /<script[^>]*\ssrc=['"]([^'"]+)['"]/g, // <script src="…">
];
const GLOB = /import\.meta\.glob\(\s*(\[[^\]]*\]|['"][^'"]+['"])/g;

function lockVersions(root) {
  const lock = join(root, 'package-lock.json');
  if (!existsSync(lock)) return {};
  const pkgs = JSON.parse(readFileSync(lock, 'utf8')).packages ?? {};
  const out = {};
  for (const [k, v] of Object.entries(pkgs)) if (k.startsWith('node_modules/')) out[k.slice('node_modules/'.length)] = v.version;
  return out;
}
const packageOf = (spec) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);

function resolveFile(fromAbs, spec) {
  const base = resolve(dirname(fromAbs), spec.replace(/[?#].*$/, ''));
  const candidates = [base, ...['.ts', '.astro', '.mjs', '.js', '.css', '.md'].map((e) => base + e), ...['index.ts', 'index.astro', 'index.js'].map((i) => join(base, i))];
  for (const c of candidates) if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
}

function globToRegex(pattern) {
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '*' && pattern[i + 1] === '*') { re += '.*'; i++; if (pattern[i + 1] === '/') i++; }
    else if (c === '*') re += '[^/]*';
    else if (c === '{') { const end = pattern.indexOf('}', i); re += '(' + pattern.slice(i + 1, end).split(',').map((s) => s.replace(/[.+^$()|[\]\\]/g, '\\$&')).join('|') + ')'; i = end; }
    else re += c.replace(/[.+^$()|[\]\\?]/g, '\\$&');
  }
  return new RegExp('^' + re + '$');
}

/** The source file of a template or endpoint id. */
export function sourceOf(root, id) {
  if (EXTRA_ENDPOINTS[id]) return existsSync(join(root, EXTRA_ENDPOINTS[id])) ? join(root, EXTRA_ENDPOINTS[id]) : null;
  for (const ext of ['.astro', '.ts', '.js']) if (existsSync(join(root, 'src', 'pages', id + ext))) return join(root, 'src', 'pages', id + ext);
  return null;
}

/** Walks the imports from `starts`. With `split`, a shared file (isShared) and everything reached only
 *  through it count for the shared unit, not here: only the data files reached through it stay. */
function walkInputs(root, starts, { split, versions, shapes }) {
  const files = new Set();
  const data = new Set();
  const ownData = new Set();
  const packages = new Set();
  const seen = new Set();
  const queue = starts.map((abs) => [abs, false]);
  while (queue.length) {
    const [abs, viaShared] = queue.pop();
    const rel = posix(relative(root, abs));
    if (rel.startsWith('..')) continue;
    if (isData(rel)) { data.add(rel); if (!(split && viaShared)) ownData.add(rel); continue; }
    const outside = split && (viaShared || (isShared(rel) && !PAGE_PRINTED_SHARED.includes(rel)));
    const key = (outside ? 'shared:' : 'own:') + rel;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!outside) files.add(rel);
    for (const dir of FS_READS[rel] ?? []) if (existsSync(join(root, dir))) queue.push(...walk(join(root, dir)).map((f) => [f, outside]));
    const text = readFileSync(abs, 'utf8');
    for (const re of SPEC) {
      for (const m of text.matchAll(re)) {
        const spec = m[1];
        if (spec.startsWith('.')) {
          const target = resolveFile(abs, spec);
          if (target) queue.push([target, outside]);
        } else if (!outside && !spec.startsWith('/') && !/^(node|astro|virtual|https?):/.test(spec)) {
          const name = packageOf(spec);
          packages.add(`${name}@${versions[name] ?? '?'}`);
        }
      }
    }
    for (const m of text.matchAll(GLOB)) {
      for (const [, pattern] of m[1].matchAll(/['"]([^'"]+)['"]/g)) {
        const fixed = pattern.split(/[*{]/)[0];
        const dir = resolve(dirname(abs), fixed.endsWith('/') ? fixed : dirname(fixed));
        if (!existsSync(dir) || !statSync(dir).isDirectory()) continue;
        const re = globToRegex(pattern);
        for (const f of walk(dir)) {
          let relToFile = posix(relative(dirname(abs), f));
          if (!relToFile.startsWith('.')) relToFile = './' + relToFile;
          if (re.test(relToFile)) queue.push([f, outside]);
        }
      }
    }
  }
  const list = [...files].sort();
  const parts = list.map((f) => `${f}\n${asReviewed(f, sha(readFileSync(join(root, f), 'utf8').replace(/\r\n?/g, '\n')))}`);
  // Data counts by shape, as a set with no file names: a new file of a known shape changes nothing.
  const shapeSet = [...new Set([...data].map((f) => dataShape(join(root, f), shapes)))].sort();
  parts.push('data shapes', ...shapeSet);
  parts.push(...[...packages].sort());
  // The same without what only holds the look: fonts, and stylesheets except the text they put on the page
  // (a `content:` with words in it). This is what a claims review covers.
  const textParts = parts.flatMap((x, i) => {
    if (i >= list.length || !LOOK_ONLY.test(list[i])) return [x];
    if (!/\.(css|scss|sass|less)$/i.test(list[i])) return [];
    const words = [...readFileSync(join(root, list[i]), 'utf8').matchAll(CSS_TEXT)].map((m) => m[1].trim()).filter((v) => /[\p{L}\p{N}]/u.test(v));
    return words.length ? [`${list[i]}\ncss text ${sha(words.join('\n'))}`] : [];
  });
  return { files: list, dataFiles: [...data].sort(), ownDataFiles: [...ownData].sort(), packages: [...packages].sort(), hash: sha(parts.join('\n')), textHash: sha(textParts.join('\n')) };
}

/** The files, data files and packages one template or endpoint depends on, and its hash. For a page
 *  template the shared files (isShared) are left out, with what is reached only through them, except their
 *  data: they are the shared unit's, reviewed on its own. An endpoint follows everything, as does
 *  `{ split: false }` (what a template's hash was before the split). */
export function templateInputs(root, id, versions = lockVersions(root), shapes = new Map(), { split } = {}) {
  const start = sourceOf(root, id) ?? join(root, 'src', 'pages', id + '.astro');
  // Endpoints keep every file they import, shared ones included: a shared change that reaches an endpoint
  // needs that endpoint's own review. Only page templates leave the shared files to the shared unit.
  split ??= start.endsWith('.astro');
  return walkInputs(root, [start, ...(EXTRA_INPUTS[id] ?? []).map((p) => join(root, p))], { split, versions, shapes });
}

/** The shared files that exist, as repository paths. */
export function sharedFiles(root) {
  const layouts = existsSync(join(root, 'src', 'layouts')) ? walk(join(root, 'src', 'layouts')).map((f) => posix(relative(root, f))) : [];
  // src/lib/site.ts and src/lib/nav.ts are shared whether or not a layout imports them, so they are always in
  // the unit (where they exist: before the menu moved out of site.ts there was no nav.ts).
  return [...new Set([...layouts, ...ALWAYS_SHARED_FILES, ...SHARED_FILES].filter((f) => existsSync(join(root, f))))].filter((f) => isShared(f) && !isData(f)).sort();
}

/** The shared unit: every shared file and everything it imports, followed to the end (data by shape). */
export function sharedInputs(root, versions = lockVersions(root), shapes = new Map()) {
  return walkInputs(root, sharedFiles(root).map((f) => join(root, f)), { split: false, versions, shapes });
}

/** The shared unit's code: its input files outside the synced dataset (src/data/dataset/), by content, with its
 *  packages and its data shapes. When this is the same at two commits, a change between them reached every page
 *  only through the dataset (and the stamp), not through the layout. */
export function sharedCodeHash(root, versions = lockVersions(root), shapes = new Map()) {
  const s = sharedInputs(root, versions, shapes);
  // Only the dataset's data and text files are the dataset; code put in its folder is code.
  const code = s.files.filter((f) => !(f.startsWith('src/data/dataset/') && /\.(csv|json|md|svg)$/i.test(f)));
  const shapeSet = [...new Set(s.dataFiles.map((f) => dataShape(join(root, f), shapes)))].sort();
  return sha([...code.map((f) => `${f}\n${asReviewed(f, sha(readFileSync(join(root, f))))}`), 'data shapes', ...shapeSet, 'packages', ...s.packages].join('\n'));
}

/** How many templates use each file under SHARED_DIRS, shared files included. */
export function sharedUses(root) {
  const versions = lockVersions(root);
  const shapes = new Map();
  const uses = new Map();
  for (const id of listTemplates(root)) for (const f of templateInputs(root, id, versions, shapes, { split: false }).files) uses.set(f, (uses.get(f) ?? 0) + 1);
  return new Map([...uses].filter(([f]) => SHARED_DIRS.some((re) => re.test(f))));
}

/** The files under SHARED_DIRS that more than SHARED_MIN templates use (SHARED_FILES must list each). */
export function sharedCandidates(root) {
  return [...sharedUses(root)].filter(([, n]) => n > SHARED_MIN).map(([f]) => f).sort();
}

/** What is wrong with a SHARED_FILES list against the use counts (file -> templates): a file used by more than
 *  SHARED_MIN templates that is not listed, or a listed file used by SHARED_FLOOR templates or fewer. */
export function sharedListProblems(uses, listed = SHARED_FILES) {
  const out = [];
  for (const [f, n] of [...uses].sort()) if (n > SHARED_MIN && !listed.includes(f)) out.push(`${f} is used by ${n} templates, more than SHARED_MIN (${SHARED_MIN}): list it in SHARED_FILES`);
  for (const f of listed) {
    const n = uses.get(f) ?? 0;
    if (n <= SHARED_FLOOR) out.push(`${f} is listed in SHARED_FILES but used by ${n} templates, not more than SHARED_FLOOR (${SHARED_FLOOR}): take it out`);
  }
  return out;
}

/** true when commit `a` is `b` or one of its ancestors, false when it is not, null when git or the
 *  history is not there to say. Read only. */
export function gitAncestry(root, a, b) {
  try {
    execFileSync('git', ['-C', root, 'merge-base', '--is-ancestor', commitOf(a), commitOf(b)], { stdio: 'ignore' });
    return true;
  } catch (e) {
    if (e?.status === 1) return false;
    return null;
  }
}

/** Problems with where a shared review's "before" screenshots came from. They must be from main: a commit
 *  at or after the sweep base, on main (`mainRef`), and current: on a branch, no commit on main between it
 *  and where the branch left main changed a shared file, except the landed reviewed change itself; on main
 *  itself, only the one change under review did. Commits are counted on main's first-parent line, so a change
 *  landed by a merge commit counts once, as the merge, however many commits its branch had. Read-only git;
 *  fails closed when the history is not there. */
export function provenanceProblems(root, cited, { sweepBase = SWEEP_BASE, mainRef = 'origin/main', paths = [], recordPath = null, at: atCited = 'HEAD' } = {}) {
  const short = cited.slice(0, 12);
  const commit = commitOf(cited);
  const at = commitOf(atCited);
  sweepBase = commitOf(sweepBase);
  const git = (...args) => { try { return execFileSync('git', ['-C', root, ...args], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; } };
  const noHistory = `cannot confirm that before.commit ${short} is on main: the repository's history or ${mainRef} is not here (check out with fetch-depth 0)`;
  const head = git('rev-parse', '--verify', `${at}^{commit}`);
  const main = git('rev-parse', '--verify', `${mainRef}^{commit}`);
  if (!head || !main) return [noHistory];
  const checks = [[sweepBase, commit, `before.commit ${short} is not at or after the sweep (${sweepBase.slice(0, 12)})`], [commit, main, `before.commit ${short} is not on main (${mainRef})`], [commit, head, `before.commit ${short} is not in the history of the commit being checked`]];
  for (const [a, b, why] of checks) {
    const ok = gitAncestry(root, a, b);
    if (ok !== true) return [ok === null ? noHistory : why];
  }
  if (commit === head) return [`before.commit ${short} is the commit being checked: "before" must come from before the change`];
  const onMain = gitAncestry(root, head, main) === true;
  const upTo = onMain ? head : git('merge-base', head, main);
  const touched = upTo === null ? null : git('log', '--first-parent', '--format=%H', `${commit}..${upTo}`, '--', ...paths);
  if (touched === null) return [noHistory];
  const n = touched ? touched.split('\n').length : 0;
  // On a branch, the one shared commit main allows is accepted too when it is the landed, reviewed one:
  // the only shared change on main since before.commit, it carried the shared review
  // record (against its first parent, so a merge commit counts), and neither the shared files nor that
  // record changed from it to the commit being checked. Fails closed.
  const landed = !onMain && n === 1 && nonEmpty(recordPath)
    && nonEmpty(git('diff', '--name-only', `${touched}^1`, touched, '--', recordPath))
    && git('diff', '--name-only', touched, head, '--', ...paths, recordPath) === '';
  if (n > (onMain ? 1 : 0) && !landed) return [`before.commit ${short} is out of date: ${onMain ? n - 1 : n} later commit(s) on main changed the shared files; shoot "before" again from ${onMain ? 'the commit before the change' : 'where this branch left main'}`];
  return [];
}

// ---------------------------------------------------------------------------
// Carry-forward: a review that holds across a source change readers cannot see, or see only as reworded text.
//
// A change to a source file re-keys every template and endpoint that uses it, even when the page a reader gets
// is the same. Such a unit may carry its record forward to the new hash when its built output shows it.
// reviews/tools/output-delta.mjs compares two builds: one of the commit the record passed at (base, on main),
// one of the change (head). It sorts each re-keyed unit into one of three outcomes:
//   - "identical": every built file of the unit is byte-identical. The record carries forward as it is.
//   - "reworded": the files differ only in words. The markup, tags, attributes, links and file list are the
//     same. Only text runs changed: page text, a description, title, alt or aria-label value, a JSON string
//     or a CSV text cell, and each changed run is a sentence on both sides. A number or date may change only
//     inside such a sentence whose other words changed too. The record carries forward with those runs
//     (`hunks`) and a `review` of the runs alone: an independent checker's PASS, always with the claims verify
//     of those sentences and their figures against their cited sources (`review.claimsVerify`).
//   - anything else (markup, a link, a figure, a file added or dropped, a missing build) needs a full review.
// A carried record keeps everything of the review it carries (rubric, reviewer, screenshots, claims points)
// and adds `carry`: { from, reviewedAt, base, head, output, baseDigest, digest, context, rerun, hunks?, review? }.
// The gate cannot build the base commit, so `rerun` names an independent checker who re-ran the comparison
// on the same two builds and got the same outcome.
// The gate checks it against git and against the build. From git: `base` is on the history of the commit
// being checked; the record there passed at `from`, and is this record apart from `hash` and `carry`; the
// unit's hash at `base` is `from`; on main the record is still the one at `base`, or already this carry, so a
// carry never replaces a newer review there. From the build in dist/: while the shared unit and the unit's data are as
// they were where the record was written (`context`, checked against that commit), the unit's built files
// digest to `digest`, and each hunk's new text is in its file. A later shared change or data refresh is governed by its own review, as for any record.
// It fails closed when git history or dist/ is missing.

export const CARRY_OUTPUTS = ['identical', 'reworded', 'display', 'restyled'];
// The render comparison (reviews/tools/render.mjs; README.md, "Restyled pages and carries within a change"):
// every page of the unit, opened from both builds in each of the four views the page review shoots. It runs
// where the comparison is made, never in the gate (no browser there): the checker's re-run attests it, as it
// attests the base build. "same": screenshot, computed styles and boxes of every element identical. "layout":
// the same elements with the same style rules (computed styles less the sizes that follow the text), and no
// sideways scroll in the change's build; the words may reflow.
export const RENDER_VIEWS = ['1366-light', '1366-dark', '375-light', '375-dark'];
export const RENDER_MODES = ['same', 'layout'];
/** A unit with more pages than this is not rendered: its change is a full review. */
export const RENDER_MAX_PAGES = 60;
const HEX40 = /^[0-9a-f]{40}$/;
const SHA256 = /^sha256:[0-9a-f]{64}$/;

const routeRegex = (pattern) => new RegExp('^' + pattern.replace(/[.+?^$()|\\]/g, '\\$&').replace(/\[\.\.\.[^\]]+\]/g, '.+').replace(/\[[^\]]+\]/g, '[^/]+') + '$');

/** The built files (paths inside the build folder) of every template ("template:<id>") and endpoint
 *  ("endpoint:<id>"): a template's HTML pages, and the other files whose path an endpoint's id matches. */
export function unitOutputs(root, dist) {
  const templates = listTemplates(root);
  const endpoints = listEndpoints(root);
  const out = new Map();
  const { pages } = pagesByTemplate(templates, dist);
  for (const id of templates) out.set(`template:${id}`, pages.get(id).map((p) => posix(relative(dist, p.file))).sort());
  const matchers = endpoints.map((id) => ({ id, re: routeRegex(id), dynamic: (id.match(/\[/g) ?? []).length })).sort((a, b) => a.dynamic - b.dynamic);
  for (const id of endpoints) out.set(`endpoint:${id}`, []);
  for (const f of walk(dist)) {
    const rel = posix(relative(dist, f));
    if (rel.endsWith('.html')) continue;
    const m = matchers.find((x) => x.re.test(rel));
    if (m) out.get(`endpoint:${m.id}`).push(rel);
  }
  for (const id of endpoints) out.get(`endpoint:${id}`).sort();
  // The shared unit: every page (each page is also its own template's unit). Its layout is on all of them.
  out.set(`shared:${SHARED_UNIT}`, walk(dist).map((f) => posix(relative(dist, f))).filter((f) => f.endsWith('.html')).sort());
  return out;
}

/** The sha256 of a unit's built files (path and content of each), or null when it built none. */
export function outputDigest(dist, files) {
  if (!files?.length) return null;
  return sha([...files].sort().map((f) => `${f}\n${builtAsReviewed(f, sha(readFileSync(join(dist, f))))}`).join('\n'));
}

// A figure: a run of digits with its separators, its sign or comparison before it and its unit or scale after
// it; a month name; a scale word. Any change to one of these is a changed figure.
const FIGURES = /(?:[-+\u2212<>\u2264\u2265~$\u20ac\u00a3]|&lt;|&gt;|&#\d+;)?\d+(?:[.,]\d+)*(?:\s?(?:%|[\p{L}\u00b5]+))?|\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|thousand|million|billion|trillion|percent|half|quarter|double|twice|none|no|zero|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|last|before|after|above|below|over|under|more|less|fewer|most|least|not)\b/giu;
const figuresOf = (s) => (s.match(FIGURES) ?? []).map((x) => x.toLowerCase()).join(' ');
// The words of a run, without its figures: a sentence that was reworded changes these too.
const wordsOf = (s) => s.replace(FIGURES, ' ').match(/\p{L}[\p{L}'’-]*/gu) ?? [];
/** True when a figure in the hunk changed (a number or date inside a reworded sentence). For the tools and
 *  the reviewer: every reworded carry's review includes the claims verify, figure or not. */
export const hunkHasFigure = (h) => figuresOf(h.old) !== figuresOf(h.new);
// Attribute values that hold words a reader sees, which a rewording may change.
const TEXT_ATTRS = new Set(['alt', 'title', 'aria-label']);
const META_TEXT = /^(description|og:title|og:description|twitter:title|twitter:description)$/i;
const MARKUP = /<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>|<!--[\s\S]*?-->|<[^>]*>/gi;
const ATTR = /(\s)([^\s=/>]+)(\s*=\s*)("[^"]*"|'[^']*')/g;

/** A tag with its text attribute values taken out: [the rest, the values]. */
function splitTag(tag) {
  const values = [];
  const meta = /^<meta\b/i.test(tag) ? (/\s(?:name|property)\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? '') : '';
  const rest = tag.replace(ATTR, (all, sp, name, eq, value) => {
    const n = name.toLowerCase();
    if (TEXT_ATTRS.has(n) || (n === 'content' && META_TEXT.test(meta))) { values.push(value.slice(1, -1)); return `${sp}${name}${eq}\u0000`; }
    return all;
  });
  return [rest, values];
}

/** One changed text run, or a refusal. A number or date may change only inside a reworded sentence (its words
 *  changed too, at least four words on each side); it then goes to the claims verify with the rest of the hunk.
 *  A figure that changes on its own (a value, count, total or table cell, or a CSV cell) is a computed figure:
 *  a full review. */
const URLISH = /^\s*(?:(?:https?|mailto|tel|ftp|data|javascript|file):|\/|#|\.\.?\/)|\b(?:https?:\/\/|www\.)/i;
function textRun(file, a, b, hunks, { cell = false, value = false } = {}) {
  if (a === b) return null;
  // A changed run is a value (a code, a status, a name, a label, a link, a table cell) unless it is a sentence
  // on both sides: four words or more besides its figures, and no link.
  if ((URLISH.test(a) || URLISH.test(b) || wordsOf(a).length < 4 || wordsOf(b).length < 4)) return `a value changed in ${file} (not a sentence): "${a.trim().slice(0, 80)}" → "${b.trim().slice(0, 80)}"`;
  if (figuresOf(a) !== figuresOf(b)) {
    const wa = wordsOf(a);
    const wb = wordsOf(b);
    // A checksum or identifier (letters and digits in one token) is a computed value, never a sentence.
    const ident = /(?=[\p{L}\d]*\d)(?=[\p{L}\d]*\p{L})[\p{L}\d]{7,}|\d{7,}/u;
    const sentence = !cell && !ident.test(a) && !ident.test(b) && wa.length >= 4 && wb.length >= 4 && wa.join(' ') !== wb.join(' ');
    if (!sentence) return `a figure changed in ${file}${cell ? ' (a table cell)' : ' outside a reworded sentence'}: "${a.trim().slice(0, 80)}" → "${b.trim().slice(0, 80)}"`;
  }
  hunks.push({ file, old: a, new: b });
  return null;
}

function htmlRuns(file, a, b, hunks) {
  const tokens = (s) => {
    const out = [];
    let last = 0;
    for (const m of s.matchAll(MARKUP)) {
      out.push({ text: s.slice(last, m.index) }, { tag: m[0] });
      last = m.index + m[0].length;
    }
    out.push({ text: s.slice(last) });
    return out;
  };
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.length !== tb.length) return `the markup of ${file} changed (${ta.length} → ${tb.length} parts)`;
  for (let i = 0; i < ta.length; i++) {
    if ('text' in ta[i]) { const why = textRun(file, ta[i].text, tb[i].text, hunks); if (why) return why; continue; }
    if (ta[i].tag === tb[i].tag) continue;
    const isLd = (t) => /^<script\b[^>]*\stype\s*=\s*["']application\/ld\+json["']/i.test(t);
    if ([ta[i].tag, tb[i].tag].some((t) => /^<(?:script|style)\b/i.test(t)) && !(isLd(ta[i].tag) && isLd(tb[i].tag))) return `a script or style in ${file} changed`;
    const ld = /^(<script\b[^>]*\stype\s*=\s*["']application\/ld\+json["'][^>]*>)([\s\S]*)(<\/script\s*>)$/i;
    const la = ld.exec(ta[i].tag);
    const lb = ld.exec(tb[i].tag);
    if (la && lb && la[1] === lb[1]) { const why = jsonRuns(file, la[2], lb[2], hunks); if (why) return why; continue; }
    const [ra, va] = splitTag(ta[i].tag);
    const [rb, vb] = splitTag(tb[i].tag);
    if (ra !== rb || va.length !== vb.length) return `the markup of ${file} changed: ${ta[i].tag.slice(0, 80)} → ${tb[i].tag.slice(0, 80)}`;
    for (let k = 0; k < va.length; k++) { const why = textRun(file, va[k], vb[k], hunks); if (why) return why; }
  }
  return null;
}

function jsonRuns(file, a, b, hunks) {
  let ja, jb;
  try { ja = JSON.parse(a); jb = JSON.parse(b); } catch { return `${file} differs and is not JSON on both sides`; }
  const before = hunks.length;
  const walkJson = (x, y, path) => {
    if (typeof x === 'string' && typeof y === 'string') return textRun(`${file} ${path}`, x, y, hunks, { value: true });
    if (x === null || y === null || typeof x !== 'object' || typeof y !== 'object') return Object.is(x, y) ? null : `a value changed in ${file} at ${path}`;
    if (Array.isArray(x) !== Array.isArray(y)) return `the shape of ${file} changed at ${path}`;
    const kx = Object.keys(x);
    const ky = Object.keys(y);
    if (kx.join('\u0000') !== ky.join('\u0000')) return `the shape of ${file} changed at ${path}`;
    for (const k of kx) { const why = walkJson(x[k], y[k], `${path}/${k}`); if (why) return why; }
    return null;
  };
  const why = walkJson(ja, jb, '');
  if (why) return why;
  if (hunks.length === before) return `${file} changed only in its layout`;
  // The text must be the same apart from the changed strings, written the same way.
  let text = a;
  let at = 0;
  for (const h of hunks.slice(before)) {
    const from = JSON.stringify(h.old).slice(1, -1);
    const i = text.indexOf(from, at);
    if (i < 0) return `${file} changed in more than its strings`;
    const to = JSON.stringify(h.new).slice(1, -1);
    text = text.slice(0, i) + to + text.slice(i + from.length);
    at = i + to.length;
  }
  return text === b ? null : `${file} changed in more than its strings`;
}

function csvRows(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function csvRuns(file, a, b, hunks) {
  const before = hunks.length;
  const why = csvCells(file, a, b, hunks);
  if (why) return why;
  if (hunks.length === before) return `${file} changed only in its layout (quoting or line endings)`;
  // The bytes must be the same apart from the changed cells, written the same way.
  let text = a;
  let at = 0;
  for (const h of hunks.slice(before)) {
    const forms = [h.old, `"${h.old.replace(/"/g, '""')}"`];
    const from = forms.map((f) => [f, text.indexOf(f, at)]).filter(([, i]) => i >= 0).sort((x, y) => x[1] - y[1])[0];
    if (!from) return `${file} changed in more than its cells`;
    const to = from[0].startsWith('"') && !h.old.startsWith('"') ? `"${h.new.replace(/"/g, '""')}"` : h.new;
    text = text.slice(0, from[1]) + to + text.slice(from[1] + from[0].length);
    at = from[1] + to.length;
  }
  return text === b ? null : `${file} changed in more than its cells`;
}

function csvCells(file, a, b, hunks) {
  const ra = csvRows(a);
  const rb = csvRows(b);
  if (ra.length !== rb.length) return `the rows of ${file} changed (${ra.length} → ${rb.length})`;
  for (let r = 0; r < ra.length; r++) {
    if (ra[r].length !== rb[r].length) return `the columns of ${file} changed at row ${r + 1}`;
    for (let c = 0; c < ra[r].length; c++) {
      if (ra[r][c] === rb[r][c]) continue;
      if (r === 0) return `the header of ${file} changed`;
      const why = textRun(`${file} row ${r + 1} column ${c + 1}`, ra[r][c], rb[r][c], hunks, { cell: true });
      if (why) return why;
    }
  }
  return null;
}

// Restyled pages (reviews/README.md, "Restyled pages and carries within a change"). The build groups CSS into
// files named by their content, so a stylesheet change elsewhere can rename or regroup the files a page links to
// while the page looks exactly the same. Such a page differs only in its <head>, only by its stylesheet tags:
// <link rel="stylesheet" href="/…"> (a file of this site) and <style> blocks, with the whitespace after each.
// Everything else, the whole <body> included, is byte-identical. Whether it still looks the same is for the
// render comparison, never assumed.
const STYLE_TAG = /(?:<link\b[^>]*>|<style\b[^>]*>[\s\S]*?<\/style\s*>)\s*/gi;
const isStylesheetTag = (t) => /^<style\b/i.test(t) || (/\srel\s*=\s*(["']?)stylesheet\1[\s>/]/i.test(t) && /\shref\s*=\s*(["'])\/(?!\/)[^"'<>]*\1/i.test(t));
/** The page's stylesheet tags, old and new, when they are its only difference; else null. */
export function restyleRun(file, a, b) {
  const split = (s) => {
    const end = s.search(/<\/head\s*>/i);
    if (end < 0) return null;
    const tags = [];
    const head = s.slice(0, end).replace(STYLE_TAG, (all) => {
      const tag = all.trimEnd();
      if (!isStylesheetTag(tag)) return all;
      tags.push(tag);
      return '';
    });
    return { head, tags, rest: s.slice(end) };
  };
  const x = split(a);
  const y = split(b);
  if (!x || !y || x.head !== y.head || x.rest !== y.rest) return null;
  if (x.tags.join('\n') === y.tags.join('\n')) return null;
  return { file, old: x.tags, new: y.tags };
}

/** Problems with a carry's render comparison (carry.render) for the mode the carry needs. */
export function renderProblems(r, mode) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return [`carry.render must be the render comparison of reviews/tools/output-delta.mjs (mode "${mode}")`];
  if (r.mode !== mode) return [`carry.render.mode must be "${mode}"`];
  if (JSON.stringify(r.views) !== JSON.stringify(RENDER_VIEWS)) return [`carry.render.views must be ${RENDER_VIEWS.join(', ')}`];
  if (!SHA256.test(r.sheets ?? '')) return ['carry.render.sheets must be the sha256 of the stylesheets the pages link to in the change\'s build'];
  if (!Array.isArray(r.pages) || r.pages.length > RENDER_MAX_PAGES) return [`carry.render.pages must list every page of the unit (at most ${RENDER_MAX_PAGES})`];
  const shot = (v) => v && Number.isInteger(v.elements) && v.elements > 0 && Number.isInteger(v.scroll) && ['rules', 'styles', 'boxes', 'png'].every((k) => SHA256.test(v[k] ?? ''));
  for (const pg of r.pages) {
    if (!pg || !nonEmpty(pg.file) || !/\.html$/i.test(pg.file) || !Array.isArray(pg.views) || JSON.stringify(pg.views.map((v) => v?.view)) !== JSON.stringify(RENDER_VIEWS)) return ['carry.render.pages must each be { file, views: one entry per view, in order }'];
    for (const v of pg.views) {
      if (!shot(v.base) || !shot(v.head)) return [`carry.render for ${pg.file} at ${v.view} must give, for base and head, elements, scroll and the sha256 of rules, styles, boxes and png`];
      const width = Number(v.view.split('-')[0]);
      if (mode === 'same' && JSON.stringify(v.base) !== JSON.stringify(v.head)) return [`${pg.file} does not render the same at ${v.view}: a restyled carry needs every view identical (screenshot, computed styles, boxes)`];
      if (mode === 'layout' && (v.base.elements !== v.head.elements || v.base.rules !== v.head.rules)) return [`${pg.file} changed its layout at ${v.view} (its elements or their style rules): a full review`];
      if (mode === 'layout' && v.head.scroll > width) return [`${pg.file} scrolls sideways at ${v.view} in the change's build (${v.head.scroll} px): a full review`];
    }
  }
  return [];
}

/** The sha256 of every stylesheet of this site the unit's pages link to (path and content), or null when one is
 *  missing. A carry that rests on the render comparison records it (carry.render.sheets), so a later change to a
 *  stylesheet file is seen even where it keeps its name. */
export function sheetsDigest(dist, files) {
  const seen = new Set();
  for (const f of files.filter((x) => /\.html$/i.test(x))) {
    const text = readFileSync(join(dist, f), 'utf8');
    const head = text.slice(0, Math.max(0, text.search(/<\/head\s*>/i)));
    for (const m of head.matchAll(/<link\b[^>]*>/gi)) {
      if (!isStylesheetTag(m[0])) continue;
      seen.add(/\shref\s*=\s*(["'])(\/[^"'<>]*)\1/i.exec(m[0])[2].split(/[?#]/)[0]);
    }
  }
  const rows = [];
  for (const href of [...seen].sort()) {
    const file = join(dist, decodeURIComponent(href));
    if (!existsSync(file)) return null;
    rows.push(`${href}\n${sha(readFileSync(file))}`);
  }
  return sha(rows.join('\n'));
}

/** Problems with a carry's render comparison against the build: it covers exactly the unit's HTML pages. */
function renderFilesProblems(r, files, dist) {
  if (!Array.isArray(r?.pages) || !RENDER_MODES.includes(r?.mode)) return [`carry.render must be the render comparison of reviews/tools/output-delta.mjs (mode ${RENDER_MODES.join(' or ')})`];
  const shape = renderProblems(r, r.mode);
  if (shape.length) return shape;
  const html = files.filter((f) => /\.html$/i.test(f)).sort();
  const got = r.pages.map((pg) => pg.file).sort();
  if (JSON.stringify(html) !== JSON.stringify(got)) return [`carry.render must cover every page of the unit and no other (${html.length} built, ${got.length} rendered): compare the builds again with reviews/tools/output-delta.mjs`];
  if (r.sheets !== sheetsDigest(dist, files)) return ['the stylesheets the pages link to are not the ones rendered (carry.render.sheets): compare the builds again with reviews/tools/output-delta.mjs'];
  return [];
}

// Display-only changes (reviews/README.md, "Display-only changes"). A change may declare the one pattern its
// output follows. The first, `link-wrap`: a whole http(s) URL in a page's text becomes a link to itself,
//   S  → <a href="S">S</a>
// with the same visible text. The anchor is exactly `<a href="…">`, no other attribute, in the body and outside
// any element where a link does not belong. Every other byte of the page is the same. A page whose markup falls
// outside a strict grammar (displayTokens) is a full review, as is anything else.
export const DISPLAY_PATTERNS = ['link-wrap'];
const LINK_OPEN = /^<a href="([^"<>]*)">$/;
const LINK_CLOSE = /^<\/a>$/;
// A URL of printable ASCII only (no space, quote, angle bracket or backtick): nothing invisible, nothing a browser
// reads otherwise. A URL with any other character is a full review.
const HTTP_URL = /^https?:\/\/[!#-&(-;=?-_a-~]+$/i;
const WRAP_FORMS = ['url'];
// Where a link may not be added: inside a link, a control, a title, an option or SVG.
const NO_LINK_INSIDE = new Set(['a', 'button', 'textarea', 'option', 'select', 'title', 'label', 'summary', 'svg', 'object', 'desc']);
// Tags that end a run of text (a URL never continues across them). Every other tag, comment or script may sit
// inside a URL as the reader sees it (<wbr>, <span>, <!-- -->…), so a URL that meets one is read on past it.
const TEXT_BREAK = new Set(['br', 'p', 'div', 'li', 'ul', 'ol', 'dl', 'dt', 'dd', 'td', 'th', 'tr', 'table', 'thead', 'tbody', 'tfoot', 'caption', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article', 'header', 'footer', 'nav', 'main', 'aside', 'blockquote', 'pre', 'figure', 'figcaption', 'hr', 'body', 'html', 'details', 'form', 'fieldset', 'address']);
// The strict grammar (displayTokens): elements it never admits, elements that hold only text, void elements, and
// the HTML tags that end SVG in a browser.
const NEVER = new Set(['plaintext', 'xmp', 'noembed', 'noframes', 'iframe', 'noscript', 'template', 'math', 'foreignobject', 'frameset', 'frame', 'listing', 'image', 'isindex', 'optgroup', 'datalist', 'embed', 'applet', 'marquee']);
const TEXT_ONLY = new Set(['title', 'textarea', 'option', 'desc']);
// Table structure: the only children each table element may have (anything else, and any text but whitespace,
// a browser moves out of the table or wraps in elements of its own), and where each table element may sit.
const TABLE_CHILDREN = { table: ['caption', 'colgroup', 'thead', 'tbody', 'tfoot', 'script', 'style'], thead: ['tr', 'script', 'style'], tbody: ['tr', 'script', 'style'], tfoot: ['tr', 'script', 'style'], tr: ['td', 'th', 'script', 'style'], colgroup: ['col'] };
const TABLE_PARENT = { caption: ['table'], colgroup: ['table'], thead: ['table'], tbody: ['table'], tfoot: ['table'], tr: ['thead', 'tbody', 'tfoot'], td: ['tr'], th: ['tr'], col: ['colgroup'] };
// Start tags that close an open <p> in a browser; elements a browser closes when the same one starts again.
const CLOSES_P = new Set(['address', 'article', 'aside', 'blockquote', 'center', 'details', 'dialog', 'dir', 'div', 'dl', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'li', 'dd', 'dt', 'main', 'menu', 'nav', 'ol', 'p', 'pre', 'search', 'section', 'summary', 'table', 'ul']);
const NO_NESTING = new Set(['a', 'button', 'form', 'nobr', 'dd', 'dt', 'html', 'head', 'body']);
const HEADING = /^h[1-6]$/;
const VOID = new Set(['area', 'base', 'br', 'col', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'param', 'keygen']);
const SVG_ENDS = new Set(['b', 'big', 'blockquote', 'body', 'br', 'center', 'code', 'dd', 'div', 'dl', 'dt', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'head', 'hr', 'i', 'img', 'li', 'menu', 'meta', 'nobr', 'ol', 'p', 'pre', 'ruby', 's', 'small', 'span', 'strong', 'strike', 'sub', 'sup', 'table', 'tt', 'u', 'ul', 'var', 'font', 'script', 'style']);
const START_TAG = /<([a-zA-Z][a-zA-Z0-9-]*)((?:[\t\n\f\r ]+[a-zA-Z_:@][a-zA-Z0-9_:.@-]*(?:="[^"]*"|='[^']*')?)*)[\t\n\f\r ]*(\/?)>/y;
const END_TAG = /<\/([a-zA-Z][a-zA-Z0-9-]*)[\t\n\f\r ]*>/y;
const DOCTYPE = /<!doctype html>/iy;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
// Entity names are case-sensitive in HTML (&amp; is one, &Amp; is not); a numeric one is read only where a browser
// reads it as its own code point (not 0-31, 127-159, a surrogate or past U+10FFFF).
const ENTITY = /&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g;
const numeric = (e) => {
  const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return Number.isFinite(n) && n >= 0x20 && !(n >= 0x7f && n <= 0x9f) && !(n >= 0xd800 && n <= 0xdfff) && n <= 0x10ffff ? String.fromCodePoint(n) : null;
};
/** HTML text or an attribute value as the characters it stands for. */
export const decodeHtml = (s) => s.replace(ENTITY, (all, e) => {
  if (e[0] === '#') return numeric(e) ?? all;
  return Object.hasOwn(ENTITIES, e) ? ENTITIES[e] : all;
});
// Text whose every "&" starts an entity decodeHtml knows, so a browser reads it as decodeHtml does.
const plainEntities = (s) => !s.replace(ENTITY, (all, e) => ((e[0] === '#' ? numeric(e) !== null : Object.hasOwn(ENTITIES, e)) ? '' : all)).includes('&');
/** A page as text and tags, read under a strict grammar where a browser cannot read it otherwise; null (a full
 *  review) for any page outside it. Every "<" in text begins a doctype, a comment, a start tag or an end tag of
 *  the forms below; an attribute has a name and a quoted value or none; comments are plain (never <!-->, <!--->,
 *  "--" or "--!>" inside); tags nest strictly, each end tag closing the innermost open element and every element
 *  closed (none implied); "/>" only on void elements and in SVG; script and style only outside SVG, closed by an
 *  exact </script> or </style> and holding no "<!--"; title, textarea, option and desc hold only text; select
 *  holds only options; MathML, template, iframe, noscript and the other raw or inert elements never. Each text
 *  token carries whether a link may be added there: in the body, outside every element of NO_LINK_INSIDE. */
export function displayTokens(s) {
  const out = [];
  const stack = [];
  let text = '';
  let body = false;
  let textOnly = null;
  let i = 0;
  let outside = false;
  const flush = () => {
    if (TABLE_CHILDREN[stack[stack.length - 1]] && /[^\t\n\f\r ]/.test(text)) outside = true;
    out.push({ text, linkable: body && !stack.some((n) => NO_LINK_INSIDE.has(n)) });
    text = '';
  };
  const at = (re) => { re.lastIndex = i; return re.exec(s); };
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    if (lt < 0) { text += s.slice(i); break; }
    text += s.slice(i, lt);
    i = lt;
    const end = at(END_TAG);
    if (textOnly !== null && end?.[1].toLowerCase() !== textOnly) return null;
    if (end) {
      const name = end[1].toLowerCase();
      if (stack[stack.length - 1] !== name) return null;
      flush();
      out.push({ tag: end[0] });
      stack.pop();
      if (name === 'body') body = false;
      textOnly = null;
      i += end[0].length;
      continue;
    }
    if (s.startsWith('<!--', i)) {
      const e = s.indexOf('-->', i + 4);
      const inner = e < 0 ? '' : s.slice(i + 4, e);
      if (e < 0 || /^-?>/.test(inner) || inner.includes('--') || inner.endsWith('-')) return null;
      flush();
      out.push({ tag: s.slice(i, e + 3) });
      i = e + 3;
      continue;
    }
    const doctype = at(DOCTYPE);
    if (doctype) { flush(); out.push({ tag: doctype[0] }); i += doctype[0].length; continue; }
    const start = at(START_TAG);
    if (!start) return null;
    const name = start[1].toLowerCase();
    const inSvg = stack.includes('svg');
    const selfClose = start[3] === '/';
    const top = stack[stack.length - 1];
    if (NEVER.has(name) || (inSvg && SVG_ENDS.has(name)) || (top === 'select' && name !== 'option')) return null;
    if (!inSvg) {
      if (TABLE_CHILDREN[top] && !TABLE_CHILDREN[top].includes(name)) return null;
      if (TABLE_PARENT[name] && !TABLE_PARENT[name].includes(top)) return null;
      if (CLOSES_P.has(name) && stack.includes('p')) return null;
      if (NO_NESTING.has(name) && stack.includes(name)) return null;
      if (HEADING.test(name) && HEADING.test(top ?? '')) return null;
      if (name === 'li' && stack.findLast((n) => n === 'li' || n === 'ul' || n === 'ol' || n === 'menu') === 'li') return null;
    }
    flush();
    i += start[0].length;
    if (name === 'script' || name === 'style') {
      const close = new RegExp(`</${name}`, 'ig');
      close.lastIndex = i;
      const c = close.exec(s);
      if (!c || s[c.index + name.length + 2] !== '>' || s.slice(i, c.index).includes('<!--')) return null;
      out.push({ tag: s.slice(lt, c.index + name.length + 3) });
      i = c.index + name.length + 3;
      continue;
    }
    out.push({ tag: start[0] });
    if (inSvg || name === 'svg') { if (!selfClose) stack.push(name); }
    else if (VOID.has(name)) { /* opens nothing */ }
    else if (selfClose) return null;
    else stack.push(name);
    if (name === 'body') body = true;
    if (TEXT_ONLY.has(name) && stack[stack.length - 1] === name) textOnly = name;
  }
  if (stack.length || textOnly !== null || outside) return null;
  out.push({ text, linkable: false });
  return out;
}
const tagName = (tag) => /^<\/?([a-zA-Z][\w-]*)/.exec(tag)?.[1].toLowerCase() ?? null;
/** The text a reader sees from token `k` on (or back from it), read across every tag, comment and script but
 *  those that break text. */
function readOn(tokens, k, step) {
  let s = '';
  for (let m = k; m >= 0 && m < tokens.length; m += step) {
    const x = tokens[m];
    if ('tag' in x) {
      if (TEXT_BREAK.has(tagName(x.tag))) break;
      continue;
    }
    const t = decodeHtml(x.text);
    s = step > 0 ? s + t : t + s;
    if (/[\t\n\r ]/.test(t)) break;
  }
  return s;
}
// The punctuation that may end a sentence after a URL; ")" only when the URL has no "(" of its own left open.
const URL_TAIL = /[.,;:!?\]}'"*]+$/;
/** Whether the link wraps a whole URL of the page's text: `t` its text (decoded), `before` and `after` what a
 *  reader sees around it. Nothing of the URL runs on before it, and after it at most the punctuation that ends a
 *  sentence. */
function wholeUrl(t, before, after) {
  const prev = before.slice(-1);
  if (prev !== '' && !/[\t\n\r <>"([{'*]/.test(prev)) return false;
  const open = (t.match(/\(/g)?.length ?? 0) - (t.match(/\)/g)?.length ?? 0);
  let more = /^[^\t\n\r <>"]*/.exec(after)[0];
  for (let was = -1; was !== more.length;) {
    was = more.length;
    more = more.replace(URL_TAIL, '');
    if (open <= 0) more = more.replace(/\)+$/, '');
  }
  return more === '';
}
/** One HTML file under the link-wrap pattern: null when every difference is a wrap (pushed to `wraps`), else why not. */
export function linkWrapRuns(file, a, b, wraps) {
  const ta = displayTokens(a);
  const tb = displayTokens(b);
  if (!ta || !tb) return `${file} holds markup outside the strict grammar the link-wrap check reads (reviews/README.md): a full review`;
  const outside = (s) => `${file} differs outside the link-wrap pattern: "${String(s).trim().slice(0, 80)}"`;
  let j = 0;
  for (let i = 0; i < ta.length; i++) {
    const x = ta[i];
    if ('tag' in x) {
      if (tb[j]?.tag !== x.tag) return `the markup of ${file} changed outside the link-wrap pattern: ${x.tag.slice(0, 80)} → ${String(tb[j]?.tag ?? tb[j]?.text ?? '(end)').slice(0, 80)}`;
      j++;
      continue;
    }
    let rest = x.text;
    let seen = '';
    for (;;) {
      const piece = tb[j]?.text;
      if (piece === undefined) return outside(rest);
      const next = tb[j + 1];
      const last = i + 1 >= ta.length;
      if (rest === piece && (last ? j + 1 >= tb.length : next?.tag === ta[i + 1].tag)) { j++; break; }
      const open = next?.tag !== undefined ? LINK_OPEN.exec(next.tag) : null;
      if (!open || tb[j + 2]?.text === undefined || !LINK_CLOSE.test(tb[j + 3]?.tag ?? '') || tb[j + 4]?.text === undefined) return rest.startsWith(piece) ? outside(next?.tag ?? rest.slice(piece.length)) : outside(piece);
      if (!rest.startsWith(piece)) return outside(piece);
      const text = tb[j + 2].text;
      const href = open[1];
      if (!x.linkable) return `a link was added in ${file} where links do not belong (in the head, or inside a link, control, title, option or SVG): <a href="${href.slice(0, 60)}">`;
      const after = rest.slice(piece.length);
      const t = decodeHtml(text);
      const ok = text !== '' && after.startsWith(text) && plainEntities(text) && plainEntities(href) && HTTP_URL.test(t) && t === decodeHtml(href)
        && wholeUrl(t, readOn(ta, i - 1, -1).concat(decodeHtml(seen + piece)), decodeHtml(after.slice(text.length)).concat(readOn(ta, i + 1, 1)));
      if (!ok) return `a link in ${file} is not the declared link-wrap pattern (its text is not the whole URL it links to, as the page showed it): <a href="${href.slice(0, 60)}">${text.slice(0, 60)}</a>`;
      wraps.push({ file, form: 'url', text, href });
      seen += piece + text;
      rest = after.slice(text.length);
      j += 4;
    }
  }
  return j === tb.length ? null : outside(tb[j]?.tag ?? tb[j]?.text ?? '');
}

/** Two whole builds under a declared pattern: every file in both, each byte-identical or (an HTML page) different
 *  only by the pattern. { ok: true, wraps, files, changed } or { ok: false, why }. */
export function siteDisplay(baseDist, headDist, pattern) {
  if (!DISPLAY_PATTERNS.includes(pattern)) return { ok: false, why: `unknown display pattern ${JSON.stringify(pattern)} (known: ${DISPLAY_PATTERNS.join(', ')})` };
  if (!baseDist || !headDist || !existsSync(baseDist) || !existsSync(headDist)) return { ok: false, why: 'a build is missing' };
  const list = (d) => walk(d).map((f) => posix(relative(d, f))).sort();
  const fa = list(baseDist);
  const fb = list(headDist);
  if (fa.join('\n') !== fb.join('\n')) return { ok: false, why: 'the two builds hold a different set of files' };
  const wraps = [];
  let changed = 0;
  for (const f of fb) {
    const a = readFileSync(join(baseDist, f));
    const b = readFileSync(join(headDist, f));
    if (a.equals(b)) continue;
    changed++;
    if (!/\.html$/i.test(f)) return { ok: false, why: `${f} differs, and only HTML pages can follow the ${pattern} pattern` };
    const before = wraps.length;
    const why = linkWrapRuns(f, a.toString('utf8'), b.toString('utf8'), wraps);
    if (why) return { ok: false, why };
    if (wraps.length === before) return { ok: false, why: `${f} differs, but not by a link` };
  }
  if (!wraps.length) return { ok: false, why: `nothing on any page follows the ${pattern} pattern` };
  return { ok: true, wraps, files: fb.length, changed };
}

/** The dataset stamp every page's footer prints: "Dataset version 0.9.0 (ae3f598)". */
export const datasetStamp = ({ version, commit }) => `Dataset version ${version} (<span class="mono">${String(commit).slice(0, 7)}</span>)`;
const DATASET_SOURCE = 'src/data/dataset/SOURCE.json';
/** The dataset version and commit a SOURCE.json text records, or null. */
export function stampOf(sourceText) {
  try {
    const s = JSON.parse(sourceText);
    return typeof s.dataset_version === 'string' && /^[0-9a-f]{40}$/.test(s.dataset_commit ?? '') ? { version: s.dataset_version, commit: s.dataset_commit.slice(0, 7) } : null;
  } catch { return null; }
}

/** The shape and value checks npm run check:data makes on the dataset copy (files: name -> text). */
export const datasetShapeProblems = (files) => { const p = shapeProblems(files); return p.length ? p : valueProblems(files); };

/** Problems with a carry's dataset stamp change ({ from, to }), checked in this run: `to` is the version and
 *  commit in src/data/dataset/SOURCE.json now, every file it lists matches its sha256 (what check:data checks),
 *  `from` is SOURCE.json's at carry.base, and the two differ. */
export function stampProblems(stamp, { root, base, commits, datasetShape = datasetShapeProblems }) {
  const ok = (x) => x && typeof x === 'object' && typeof x.version === 'string' && /^[0-9a-f]{7}$/.test(x.commit ?? '');
  if (!ok(stamp?.from) || !ok(stamp?.to)) return ['carry.stamp must be { from: { version, commit }, to: { version, commit } } (commit: 7 hex digits)'];
  const sourcePath = join(root, DATASET_SOURCE);
  const nowText = existsSync(sourcePath) ? readFileSync(sourcePath, 'utf8') : null;
  const now = nowText === null ? null : stampOf(nowText);
  if (!now) return [`carry.stamp: ${DATASET_SOURCE} is missing or names no dataset version and commit`];
  if (now.version !== stamp.to.version || now.commit !== stamp.to.commit) return [`carry.stamp.to (${stamp.to.version}, ${stamp.to.commit}) is not the dataset in ${DATASET_SOURCE} (${now.version}, ${now.commit}): a full review`];
  const record = JSON.parse(nowText);
  const files = record.files ?? {};
  const dir = dirname(sourcePath);
  const hexOf = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
  const pub = join(root, 'public', 'data');
  // The dataset checks of scripts/check-data.mjs: every listed file in the source tree, nothing unlisted there,
  // and every download in public/data listed and the same bytes (the bills table and the health center
  // folder have their own records), each CSV and JSON file there.
  let billFiles = [];
  try { billFiles = Object.keys(JSON.parse(readFileSync(join(root, 'src', 'data', 'bills', 'SOURCE.json'), 'utf8')).files ?? {}); } catch { /* none */ }
  const bad = Object.entries(files).filter(([name, hex]) => !existsSync(join(dir, name)) || hexOf(join(dir, name)) !== hex
    || (/\.(csv|json)$/.test(name) && !existsSync(join(pub, name)))).map(([name]) => name);
  for (const name of readdirSync(dir)) if (name !== 'SOURCE.json' && !(name in files)) bad.push(`${name} (not listed)`);
  for (const name of existsSync(pub) ? readdirSync(pub) : []) {
    if (billFiles.includes(name) || name === 'health-centers') continue;
    if (!(name in files)) bad.push(`public/data/${name} (not listed)`);
    else if (hexOf(join(pub, name)) !== files[name]) bad.push(`public/data/${name}`);
  }
  if (!Object.keys(files).length || bad.length) return [`carry.stamp: the dataset files do not match ${DATASET_SOURCE}${bad.length ? ` (${bad.slice(0, 3).join(', ')})` : ''}: run npm run check:data`];
  const texts = Object.fromEntries(Object.keys(files).filter((n) => /\.(csv|json|svg)$/.test(n)).map((n) => [n, readFileSync(join(dir, n), 'utf8')]));
  const shape = datasetShape(texts);
  if (shape.length) return [`carry.stamp: the dataset copy fails the shape and value checks of npm run check:data (${shape.slice(0, 2).join('; ')})`];
  if (record.dataset_commit_had_uncommitted_changes) return [`carry.stamp: ${DATASET_SOURCE} says the dataset was copied with changes that were not committed: a full review`];
  const then = stampOf(commits.show(base, DATASET_SOURCE) ?? '');
  if (!then || then.version !== stamp.from.version || then.commit !== stamp.from.commit) return [`carry.stamp.from is not the dataset in ${DATASET_SOURCE} at carry.base: a full review`];
  if (then.version === now.version && then.commit === now.commit) return ['carry.stamp: the dataset stamp changed but SOURCE.json did not: a full review'];
  return [];
}

const HEX64 = /\b[0-9a-f]{64}\b/g;
const hexOf = (buf) => createHash('sha256').update(buf).digest('hex');

/** A page that links to a file and prints its sha256 (the downloads on /data/) changes that checksum whenever
 *  the file changes. Such a checksum is derived, not a value: it changed from the sha256 of the linked file in
 *  the base build to the sha256 of the same file in this build, as computed here from the two built files.
 *  Each one found is swapped for the same mark on both sides (so the rest of the page is compared as before)
 *  and listed as { file, of, old, new }. Anything else that differs stays a normal hunk or a full review. */
function derivedChecksums(file, ta, tb, baseDist, headDist) {
  const found = [];
  const inA = new Set(ta.match(HEX64) ?? []);
  const inB = new Set(tb.match(HEX64) ?? []);
  const gone = new Set([...inA].filter((h) => !inB.has(h)));
  const came = new Set([...inB].filter((h) => !inA.has(h)));
  if (!gone.size || !came.size) return { ta, tb, found };
  const links = (t) => new Set([...t.matchAll(/\shref\s*=\s*"(\/[^"#?]+)"/gi)].map((m) => m[1]).filter((h) => !h.endsWith('/') && !/\.html?$/i.test(h)));
  const linkedA = links(ta);
  for (const href of [...links(tb)].filter((h) => linkedA.has(h)).sort()) {
    let rel;
    try { rel = decodeURIComponent(href.slice(1)); } catch { continue; }
    if (rel.split('/').some((x) => x === '..' || x === '.' || x === '')) continue;
    const a = join(baseDist, rel);
    const b = join(headDist, rel);
    if (!existsSync(a) || !existsSync(b) || !statSync(a).isFile() || !statSync(b).isFile()) continue;
    const oldHex = hexOf(readFileSync(a));
    const newHex = hexOf(readFileSync(b));
    if (oldHex === newHex || !gone.has(oldHex) || !came.has(newHex)) continue;
    // The same number of times on each side, so a checksum cannot stand in for a value printed elsewhere.
    if (ta.split(oldHex).length !== tb.split(newHex).length) continue;
    const mark = `\u0000checksum:${rel}\u0000`;
    ta = ta.split(oldHex).join(mark);
    tb = tb.split(newHex).join(mark);
    found.push({ file, of: rel, old: oldHex, new: newHex });
  }
  return { ta, tb, found };
}

/** Compares one unit's built files in two builds: { output: 'identical' }, { output: 'reworded', hunks }, or
 *  { output: 'full', why }. With `stamp` ({ from, to }: the dataset synced at base and now), the footer's
 *  dataset stamp (one per page, inside <footer>) may change from `from` to `to`; the result then has `stamp`.
 *  A linked file's sha256 printed on the page may change to that file's sha256 in this build (a derived checksum,
 *  see derivedChecksums); the result then has `checksums`. */
export function compareOutputs(baseDist, headDist, baseFiles, headFiles, { stamp = null, pattern = null } = {}) {
  if (!baseFiles?.length || !headFiles?.length) return { output: 'full', why: 'no built files to compare (a missing build means a full review)' };
  if (baseFiles.join('\n') !== headFiles.join('\n')) return { output: 'full', why: 'the unit builds a different set of files' };
  // A declared display pattern: every difference is the pattern, or it is a full review (no rewording, no stamp).
  if (pattern !== null) {
    if (!DISPLAY_PATTERNS.includes(pattern)) return { output: 'full', why: `unknown display pattern ${JSON.stringify(pattern)}` };
    const wraps = [];
    for (const f of headFiles) {
      const a = readFileSync(join(baseDist, f));
      const b = readFileSync(join(headDist, f));
      if (a.equals(b)) continue;
      if (!/\.html$/i.test(f)) return { output: 'full', why: `${f} differs, and only HTML pages can follow the ${pattern} pattern` };
      const before = wraps.length;
      const why = linkWrapRuns(f, a.toString('utf8'), b.toString('utf8'), wraps);
      if (why) return { output: 'full', why };
      if (wraps.length === before) return { output: 'full', why: `${f} differs, but not by a link` };
    }
    return wraps.length ? { output: 'display', pattern, wraps } : { output: 'identical' };
  }
  const hunks = [];
  const checksums = [];
  const styles = [];
  let stamped = false;
  const MARK = '\u0000dataset-stamp\u0000';
  for (const f of headFiles) {
    const a = readFileSync(join(baseDist, f));
    const b = readFileSync(join(headDist, f));
    if (a.equals(b)) continue;
    let ta = a.toString('utf8');
    let tb = b.toString('utf8');
    if (stamp && /\.html$/i.test(f)) {
      const sa = datasetStamp(stamp.from);
      const sb = datasetStamp(stamp.to);
      // One stamp on each side, in the page's footer, from the base dataset to this one.
      const inFooter = (t, x) => { const i = t.indexOf(x); return t.lastIndexOf('<footer', i) > t.lastIndexOf('</footer>', i) && t.indexOf('</footer>', i) > i; };
      if (ta.split(sa).length === 2 && tb.split(sb).length === 2 && inFooter(ta, sa) && inFooter(tb, sb)) {
        ta = ta.split(sa).join(MARK);
        tb = tb.split(sb).join(MARK);
        stamped = true;
        if (ta === tb) continue;
      }
    }
    if (/\.html$/i.test(f)) {
      const d = derivedChecksums(f, ta, tb, baseDist, headDist);
      if (d.found.length) {
        ({ ta, tb } = d);
        checksums.push(...d.found);
        if (ta === tb) continue;
      }
    }
    const own = [];
    const why = /\.html$/i.test(f) ? htmlRuns(f, ta, tb, own)
      : /\.json$/i.test(f) ? jsonRuns(f, ta, tb, own)
      : /\.csv$/i.test(f) ? csvRuns(f, ta, tb, own)
      : `${f} differs, and only HTML, JSON and CSV files can be reworded`;
    if (!why) { hunks.push(...own); continue; }
    // A page whose only difference is its stylesheet tags in <head> (the build regrouped its CSS files): restyled,
    // which stands only with the render comparison showing the page the same (reviews/tools/output-delta.mjs).
    const restyle = /\.html$/i.test(f) && !stamped && !checksums.length ? restyleRun(f, ta, tb) : null;
    if (!restyle) return { output: 'full', why };
    styles.push(restyle);
  }
  if (styles.length) {
    if (hunks.length || stamped || checksums.length) return { output: 'full', why: `${styles[0].file} changed its stylesheet tags and other files changed their text: a restyled change keeps every word as it was` };
    return { output: 'restyled', styles };
  }
  const st = { ...(stamped ? { stamp } : {}), ...(checksums.length ? { checksums } : {}) };
  return hunks.length ? { output: 'reworded', hunks, ...st } : { output: 'identical', ...st };
}

/** What an independent re-run of the comparison attests for one unit: its output, both digests and the hunks. */
export const carryOutcome = (c) => sha(JSON.stringify({ output: c?.output, baseDigest: c?.baseDigest, digest: c?.digest, hunks: c?.hunks ?? [], ...(c?.stamp ? { stamp: c.stamp } : {}), ...(c?.checksums ? { checksums: c.checksums } : {}), ...(c?.covered ? { covered: c.covered } : {}), ...(c?.output === 'display' ? { pattern: c.pattern, wraps: c.wraps, site: c.site } : {}), ...(c?.output === 'restyled' ? { styles: c.styles } : {}), ...(c?.render !== undefined ? { render: c.render } : {}) }));

/** The endpoint unit that builds a file (its id), or null. */
export function endpointOf(outputs, file) {
  for (const [key, files] of outputs ?? []) if (key.startsWith('endpoint:') && files.includes(file)) return key.slice('endpoint:'.length);
  return null;
}

/** Problems with a carry's derived checksums (see derivedChecksums), checked on this build: each is the sha256
 *  the gate computes from the built file it names, it is printed on its page, and an endpoint unit builds that
 *  file. That the endpoint passes at its current hash is checked once every unit's state is known (checkAll). */
export function checksumProblems(list, { dist, outputs, files = null }) {
  const HEX = /^[0-9a-f]{64}$/;
  if (!Array.isArray(list) || !list.length || !list.every((x) => x && nonEmpty(x.file) && nonEmpty(x.of) && HEX.test(x.old ?? '') && HEX.test(x.new ?? '') && x.old !== x.new)) return ['carry.checksums must list each derived checksum: { file, of, old, new } (64 hex digits each, old and new different)'];
  const p = [];
  for (const c of list) {
    const label = `the checksum ${c.new.slice(0, 12)}… on ${c.file}`;
    if (c.of.split('/').some((x) => x === '..' || x === '.' || x === '')) { p.push(`${label} names ${c.of}, which is not a file in the build`); continue; }
    if (c.file.split('/').some((x) => x === '..' || x === '.' || x === '') || (files && !files.includes(c.file))) { p.push(`${label} names the page ${c.file}, which is not one of this unit's built files`); continue; }
    const file = join(dist, c.of);
    if (!existsSync(file) || !statSync(file).isFile() || hexOf(readFileSync(file)) !== c.new) { p.push(`${label} is not the sha256 of the built file ${c.of}: a full review`); continue; }
    const page = join(dist, c.file);
    if (!existsSync(page) || !readFileSync(page, 'utf8').includes(c.new)) p.push(`${label} is not printed on that page in the build`);
    if (!endpointOf(outputs, c.of)) p.push(`no endpoint unit builds ${c.of}, so ${label} is not derived from a reviewed file: a full review`);
  }
  return p;
}

/** The shared unit's built files: every page, less the pages of the templates in `covered`. */
export function sharedOutputs(outputs, covered) {
  const out = new Set(outputs.get(`shared:${SHARED_UNIT}`) ?? []);
  for (const t of covered) for (const f of outputs.get(`template:${t}`) ?? []) out.delete(f);
  return [...out].sort();
}

/** Whether a reworded carry's hunks have their checker's review and claims verify (PASS, on these hunks), or a
 *  display carry its checker's look at a sample page (PASS, on this change's links). */
const hunksReviewed = (c) => (c?.output === 'reworded' && Array.isArray(c.hunks) && c.hunks.length > 0 && c.review?.role === 'checker' && c.review.verdict === 'PASS' && c.review.hunks === sha(JSON.stringify(c.hunks)) && c.review.claimsVerify?.verdict === 'PASS')
  || (c?.output === 'display' && Array.isArray(c.wraps) && c.wraps.length > 0 && c.review?.role === 'checker' && c.review.verdict === 'PASS' && SHA256.test(c.site?.wraps ?? '') && c.review.site === c.site.wraps);

/** Whether a hunk's new text is in the built file, as written there (raw, JSON-escaped or CSV-quoted). */
export function hunkInFile(dist, hunk) {
  const path = join(dist, hunk.file.split(' ')[0]);
  if (!existsSync(path)) return false;
  const text = readFileSync(path, 'utf8');
  return [hunk.new, JSON.stringify(hunk.new).slice(1, -1), hunk.new.replace(/"/g, '""')].some((v) => text.includes(v));
}

const canonical = (v) => (Array.isArray(v) ? v.map(canonical) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonical(v[k])])) : v);
/** A record without its hash and carry: what a carry must keep as it was. */
export const carriedPart = (record) => { const { hash, carry, ...rest } = record ?? {}; return JSON.stringify(canonical(rest)); };

/** What a carried record depends on besides its own hash: the shared unit's hash and the content of the
 *  unit's data files (which count by shape in its hash). */
export function carryContext(root, inputs, versions = lockVersions(root), shapes = new Map()) {
  const data = inputs.dataFiles.map((f) => `${f}\n${fileSha(join(root, f), shapes)}`).join('\n');
  return sha(`${sharedInputs(root, versions, shapes).hash}\n${sha(data)}`);
}

/** Read-only access to commits for the carry checks: a file's text at a commit, and a unit's hash at a commit
 *  (from an extracted copy of the commit's whole tracked tree: a unit's inputs reach outside src/, e.g.
 *  reference/ and STANDARD.md). Call done() to remove the copies. */
export function gitCommits(root) {
  const copies = new Map();
  // One run's caches. A commit's extracted tree never changes, so a unit's hash or context there is computed
  // once per run, and its package versions and data shapes are read once per tree, however many carried
  // records ask (each data file's shape is a full parse: repeating it per record made the gate take minutes).
  const caches = new Map();
  const cacheOf = (dir) => {
    if (!caches.has(dir)) caches.set(dir, { versions: lockVersions(dir), shapes: new Map() });
    return caches.get(dir);
  };
  const results = new Map();
  const memo = (key, fn) => {
    if (!results.has(key)) results.set(key, fn());
    return results.get(key);
  };
  const git = (args, opts = {}) => { try { return execFileSync('git', ['-C', root, ...args], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 30, ...opts }); } catch { return null; } };
  const copyOf = (cited) => {
    const commit = commitOf(cited);
    if (copies.has(commit)) return copies.get(commit);
    let dir = null;
    if (git(['cat-file', '-e', `${commit}^{commit}`]) !== null) {
      dir = mkdtempSync(join(tmpdir(), 'carry-'));
      try { execFileSync('bash', ['-c', 'set -o pipefail; git -C "$1" archive "$2" | tar -x -C "$0"', dir, root, commit], { stdio: 'ignore' }); }
      catch { rmSync(dir, { recursive: true, force: true }); dir = null; }
      // Fonts and other package files are read from node_modules, which git does not hold. The lock at that
      // commit is in the hash, so lending this checkout's packages can only make a hash differ (fail closed).
      if (dir && existsSync(join(root, 'node_modules'))) symlinkSync(realpathSync(join(root, 'node_modules')), join(dir, 'node_modules'), 'dir');
    }
    copies.set(commit, dir);
    return dir;
  };
  return {
    // `cat-file blob`, not `show`: for a path that is not there, `show` reads "<rev>:<path>" with [slug] in it as
    // a pathspec and prints a commit instead of failing. Paths are literal ([slug] is a folder, not a glob).
    show: (commit, path) => git(['cat-file', 'blob', `${commitOf(commit)}:${path}`])?.toString('utf8') ?? null,
    /** `kind` 'shared' is the shared unit's hash, 'shared-text' its text hash (its claims review's). */
    hashAt: (commit, id, kind) => memo(`hash\0${commit}\0${id}\0${kind}`, () => {
      const dir = copyOf(commit);
      if (!dir) return null;
      const { versions, shapes } = cacheOf(dir);
      if (kind === 'shared-code') return id === SHARED_UNIT ? sharedCodeHash(dir, versions, shapes) : null;
      if (kind === 'shared' || kind === 'shared-text') return id === SHARED_UNIT ? sharedInputs(dir, versions, shapes)[kind === 'shared' ? 'hash' : 'textHash'] : null;
      if (!sourceOf(dir, id)) return null;
      return templateInputs(dir, id, versions, shapes).hash;
    }),
    contextAt: (commit, id, kind) => memo(`context\0${commit}\0${id}\0${kind}`, () => {
      const dir = copyOf(commit);
      if (!dir) return null;
      const { versions, shapes } = cacheOf(dir);
      if (kind === 'shared' || kind === 'shared-text') return id === SHARED_UNIT ? carryContext(dir, sharedInputs(dir, versions, shapes), versions, shapes) : null;
      if (!sourceOf(dir, id)) return null;
      return carryContext(dir, templateInputs(dir, id, versions, shapes), versions, shapes);
    }),
    /** A value computed once per run for a key (the same check asked by many carried records). */
    memo,
    /** The run's package versions and data shapes for a tree ([versions, shapes], for templateInputs and the like). */
    cachesFor: (dir) => { const c = cacheOf(dir); return [c.versions, c.shapes]; },
    /** The commit's tracked tree, extracted (with this checkout's node_modules lent), or null. */
    treeAt: (commit) => copyOf(commit),
    /** Whether a tracked file outside reviews/ differs between the commit and the working tree (false when git
     *  cannot say: the output is then compared, which fails closed). */
    changedSince: (commit) => {
      try { execFileSync('git', ['-C', root, 'diff', '--quiet', commitOf(commit), '--', '.', ':(exclude)reviews'], { stdio: 'ignore' }); return false; }
      catch (e) { return e?.status === 1; }
    },
    /** Whether the tracked trees of two commits differ outside reviews/: true, false, or null when git cannot say. */
    differs: (a, b) => {
      try { execFileSync('git', ['-C', root, 'diff', '--quiet', commitOf(a), commitOf(b), '--', '.', ':(exclude)reviews'], { stdio: 'ignore' }); return false; }
      catch (e) { return e?.status === 1 ? true : null; }
    },
    /** The last commit on HEAD's first-parent line that changed the path (the one that landed it on main). */
    landing: (path) => git(['--literal-pathspecs', 'log', '--first-parent', '-1', '--format=%H', 'HEAD', '--', path])?.toString('utf8').trim() || null,
    lastChange: (path) => git(['--literal-pathspecs', 'log', '-1', '--format=%H', 'HEAD', '--', path])?.toString('utf8').trim() || null,
    /** The commit where two lines of history meet (where a change left main), or null. */
    mergeBase: (a, b) => git(['merge-base', a, b])?.toString('utf8').trim() || null,
    done: () => { for (const dir of copies.values()) if (dir) rmSync(dir, { recursive: true, force: true }); copies.clear(); caches.clear(); results.clear(); },
  };
}

/** Problems with a record's `carry` (see "Carry-forward" above). `kind` is the record's class: template,
 *  endpoint or claims (for claims, `unitKind` is template); `recordRel` its path in the repository. */
export function carryProblems(record, { kind, unitKind = kind, hashKind = unitKind, id, hash, root, recordRel, dist, outputs, context, commits, mode = 'record', startHash, mainRef = 'origin/main', reviewsDir = join(root, 'reviews'), datasetShape = datasetShapeProblems, teamDir = null, today = new Date().toISOString().slice(0, 10) }) {
  const c = record.carry;
  if (!c || typeof c !== 'object' || Array.isArray(c)) return ['carry must be an object'];
  if (unitKind === 'shared' && (id !== SHARED_UNIT || (mode === 'start' && kind !== 'claims'))) return [`only the shared unit "${SHARED_UNIT}" and its claims record can be carried as shared, and only its claims record as a carried start`];
  const p = [];
  if (mode === 'start') {
    if (record[unitKind] !== id) p.push(`the carried start names ${unitKind} ${JSON.stringify(record[unitKind])}, not ${id}`);
    if (record.hash !== hash) p.push(`the carried start is for ${String(record.hash).slice(0, 19)}…, not the current hash ${hash.slice(0, 19)}…`);
    if (!nonEmpty(record.builder?.agent)) p.push('builder.agent (who made the change) is missing');
    if (!SHA256.test(c.from ?? '')) p.push('carry.from must be a sha256 hash');
    // The shared unit's claims record owes its review in the sweep; it keeps owing it across a change only
    // while its pages are built the same, apart from the dataset stamp of a sync.
    if (unitKind === 'shared' && c.output !== 'identical') p.push('a carried start of the shared claims record needs the pages identical (apart from the dataset stamp): a reworded shared change needs its claims review');
  } else if (!SHA256.test(c.from ?? '') || !SHA256.test(c.reviewedAt ?? '')) p.push('carry.from and carry.reviewedAt must be sha256 hashes');
  if (!HEX40.test(c.base ?? '') || !HEX40.test(c.head ?? '')) p.push('carry.base and carry.head must be commits (all 40 hex digits)');
  if (!CARRY_OUTPUTS.includes(c.output)) p.push(`carry.output must be ${CARRY_OUTPUTS.join(' or ')}`);
  if (!SHA256.test(c.digest ?? '') || !SHA256.test(c.baseDigest ?? '') || !SHA256.test(c.context ?? '')) p.push('carry.digest, carry.baseDigest and carry.context must be sha256 hashes');
  if (c.from === hash) p.push('carry.from is the current hash: nothing to carry');
  // The gate cannot build the base commit, so an independent checker re-runs the comparison on the same two
  // builds and gets the same outcome, as a checker vouches for a review today.
  const rr = c.rerun ?? {};
  if (rr.role !== 'checker' || !nonEmpty(rr.agent) || !nonEmpty(rr.run)) p.push('carry.rerun must name the independent checker who re-ran reviews/tools/output-delta.mjs on the same builds (role "checker", agent, run)');
  else if (rr.outcome !== carryOutcome(c)) p.push('carry.rerun.outcome must be the outcome the checker\'s own run printed for this unit (the sha256 of its output, digests and hunks)');
  else if (!isDate(rr.date) || rr.date > today) p.push('carry.rerun.date is missing, not YYYY-MM-DD, or in the future');
  else if ([rr.agent, rr.run].some((x) => [record.builder?.agent, record.builder?.run].filter(nonEmpty).map(sameName).includes(sameName(x)))) p.push('the comparison was re-run by the agent that built the change');
  if (p.length) return p;

  if (c.output === 'identical') {
    const allowed = c.stamp !== undefined || c.checksums !== undefined;
    if (c.baseDigest === c.digest ? allowed : !allowed) p.push('an identical carry has the same output digest at base and head (or differs only by the dataset stamp, carry.stamp, or derived checksums, carry.checksums)');
    if (c.hunks !== undefined || c.review !== undefined) p.push('an identical carry has no hunks and no review');
  } else if (c.output === 'display') {
    // A declared display-only pattern (see "Display-only changes"): every differing byte of every built page was
    // the pattern, as the checker's re-run on the same two builds attests (carry.site, bound by rerun.outcome).
    // One checker looks at one sample page; the review is the same on every record of the change.
    if (!DISPLAY_PATTERNS.includes(c.pattern)) p.push(`carry.pattern must be a declared display pattern (${DISPLAY_PATTERNS.join(', ')})`);
    if (c.baseDigest === c.digest) p.push('a display carry has a different output at base and head');
    if (c.hunks !== undefined || c.stamp !== undefined) p.push('a display carry has no hunks and no dataset stamp: every difference is the pattern');
    const wrapOk = (w) => w && nonEmpty(w.file) && /\.html$/i.test(w.file.split(' ')[0]) && WRAP_FORMS.includes(w.form) && nonEmpty(w.text) && typeof w.href === 'string' && !/["<>]/.test(w.href) && HTTP_URL.test(decodeHtml(w.href)) && decodeHtml(w.text) === decodeHtml(w.href);
    if (!Array.isArray(c.wraps) || !c.wraps.length || !c.wraps.every(wrapOk)) p.push('carry.wraps must list each link the pattern added: { file, form: "url", text, href }, an http(s) href that is its text');
    const s = c.site ?? {};
    if (s.pattern !== c.pattern || !SHA256.test(s.baseDigest ?? '') || !SHA256.test(s.digest ?? '') || s.baseDigest === s.digest || !SHA256.test(s.wraps ?? '') || !Number.isInteger(s.count) || s.count < (c.wraps?.length ?? 1) || !Number.isInteger(s.files) || !Number.isInteger(s.changed) || s.changed < 1) p.push('carry.site must be the whole-site comparison under the pattern: { pattern, files, changed, count, wraps: sha256 of every link added, baseDigest, digest }');
    const r = c.review ?? {};
    if (r.role !== 'checker' || !nonEmpty(r.agent) || !nonEmpty(r.run)) p.push('carry.review must be an independent checker\'s look at a sample page of the change (role "checker", agent, run)');
    if (!isDate(r.date)) p.push('carry.review.date is missing or not YYYY-MM-DD');
    else if (r.date > today) p.push('carry.review.date is in the future');
    if (r.verdict !== 'PASS') p.push('carry.review.verdict must be PASS');
    if (!nonEmpty(r.note)) p.push('carry.review.note must say what was checked');
    if (!nonEmpty(r.sample) || !/\.html$/i.test(r.sample)) p.push('carry.review.sample must name the built page the checker looked at');
    if (r.site !== s.wraps) p.push('carry.review.site must be carry.site.wraps: the change\'s links as looked at');
    const doer = [record.builder?.agent, record.builder?.run].filter(nonEmpty).map(sameName);
    if ([r.agent, r.run].some((x) => nonEmpty(x) && doer.includes(sameName(x)))) p.push('the sample page was looked at by the agent that built the change');
  } else if (c.output === 'restyled') {
    // Only the page's stylesheet tags changed, and every page renders the same in every view, as the checker's
    // re-run on the same two builds attests (carry.render, bound by rerun.outcome). Its words are the same, so
    // nothing is reviewed again: the comparison is the proof.
    if (c.baseDigest === c.digest) p.push('a restyled carry has a different output at base and head');
    if (['hunks', 'review', 'stamp', 'checksums', 'wraps', 'pattern', 'site'].some((k) => c[k] !== undefined)) p.push('a restyled carry has no hunks, review, dataset stamp, checksums or links: its words are the same');
    const tagsOk = (t) => Array.isArray(t) && t.every((x) => typeof x === 'string' && isStylesheetTag(x));
    if (!Array.isArray(c.styles) || !c.styles.length || !c.styles.every((s) => s && nonEmpty(s.file) && /\.html$/i.test(s.file) && tagsOk(s.old) && tagsOk(s.new) && s.old.join('\n') !== s.new.join('\n'))) p.push('carry.styles must list each page whose stylesheet tags changed: { file, old, new }');
    p.push(...renderProblems(c.render, 'same'));
  } else {
    if (c.baseDigest === c.digest) p.push('a reworded carry has a different output at base and head');
    if (!Array.isArray(c.hunks) || !c.hunks.length || !c.hunks.every((h) => h && nonEmpty(h.file) && typeof h.old === 'string' && typeof h.new === 'string' && h.old !== h.new)) p.push('carry.hunks must list each changed text run: { file, old, new }');
    else {
      const r = c.review ?? {};
      if (r.role !== 'checker' || !nonEmpty(r.agent) || !nonEmpty(r.run)) p.push(`carry.review must be an independent checker's ${kind === 'claims' ? 'claims verify' : 'review'} of the hunks (role "checker", agent, run)`);
      if (!isDate(r.date)) p.push('carry.review.date is missing or not YYYY-MM-DD');
      else if (r.date > today) p.push('carry.review.date is in the future');
      if (r.verdict !== 'PASS') p.push('carry.review.verdict must be PASS');
      if (!nonEmpty(r.note)) p.push('carry.review.note must say what was checked');
      // Every reworded sentence is claims-verified against its cited source, with any figure in it.
      {
        const cv = r.claimsVerify ?? {};
        if (cv.verdict !== 'PASS' || !nonEmpty(cv.sources) || !nonEmpty(cv.note)) p.push('carry.review.claimsVerify must check the reworded sentences (and any figure in them) against their cited sources ({ verdict: "PASS", sources, note })');
      }
      if (r.hunks !== sha(JSON.stringify(c.hunks))) p.push('carry.review.hunks must be the sha256 of carry.hunks as reviewed');
      const doer = [record.builder?.agent, record.builder?.run].filter(nonEmpty).map(sameName);
      if ([r.agent, r.run].some((x) => nonEmpty(x) && doer.includes(sameName(x)))) p.push('the hunks were reviewed by the agent that built the change');
    }
  }
  if (p.length) return p;

  // Git: the record passed at base, on the history of what is being checked, and only its hash and carry changed.
  const onHistory = gitAncestry(root, c.base, 'HEAD');
  if (onHistory !== true) return [onHistory === null ? `cannot confirm carry.base ${c.base.slice(0, 12)}: the repository's history is not here (check out with fetch-depth 0)` : `carry.base ${c.base.slice(0, 12)} is not in the history of the commit being checked`];
  // The base is on main, where every record was gated, or a commit earlier in this same change, where its record
  // was written (a page's second round: reviewed sentences fixed, or its stylesheets regrouped). From there only a
  // page's or endpoint's own records carry, and a reworded page only with the render comparison showing its layout
  // unchanged. The record itself is checked again here as any record is (it is the same apart from hash and carry).
  const onMain = gitAncestry(root, c.base, mainRef);
  if (onMain === null) return [`cannot confirm whether carry.base ${c.base.slice(0, 12)} is on main: ${mainRef} is not here (check out with fetch-depth 0)`];
  const inChange = onMain !== true;
  if (inChange) {
    if (mode === 'start' || unitKind === 'shared' || c.output === 'display') return [`carry.base ${c.base.slice(0, 12)} is not on main (${mainRef}): a shared record, a carried start or a display change carries only from the commit on main the change starts from`];
    if (c.output === 'reworded') {
      const rp = renderProblems(c.render, 'layout');
      if (rp.length) return [`carry.base ${c.base.slice(0, 12)} is not on main (${mainRef}) but earlier in this change: a reworded carry from there needs the render comparison showing the layout unchanged (${rp[0]})`];
    }
  }
  const baseText = commits.show(c.base, recordRel);
  let baseRecord = null;
  try { baseRecord = baseText === null ? null : JSON.parse(baseText); } catch { /* reported below */ }
  if (mode === 'start') {
    // At base the unit was unchanged since the gate started: its hash there is the start list's, or a carried
    // start on main named it.
    if (c.from !== startHash && baseRecord?.hash !== c.from) p.push(`at carry.base the ${unitKind} had already changed since the gate started (carry.from is neither its start-list hash nor a carried start there): it needs its review`);
  } else {
    if (!baseRecord) return [`there is no record at ${recordRel} in carry.base ${c.base.slice(0, 12)} to carry`];
    if (baseRecord.hash !== c.from) p.push(`the record at carry.base is for ${String(baseRecord.hash).slice(0, 19)}…, not carry.from`);
    if (c.reviewedAt !== (baseRecord.carry?.reviewedAt ?? baseRecord.hash)) p.push('carry.reviewedAt must be the hash the review was made at (the base record\'s own, or its carry.reviewedAt)');
    if (carriedPart(baseRecord) !== carriedPart(record)) p.push('the record changed more than its hash and carry: a carry keeps the review exactly as it was');
  }
  const atBase = commits.hashAt(c.base, id, hashKind);
  if (atBase === null) p.push(`cannot work out the ${unitKind}'s hash at carry.base ${c.base.slice(0, 12)}`);
  else if (atBase !== c.from) p.push(`the ${unitKind}'s hash at carry.base is ${atBase.slice(0, 19)}…, not carry.from`);
  if (p.length) return p;

  // carry.context is what the unit depended on besides its hash where the record was written: the working tree
  // when the record is not committed yet, else the last commit that changed the record.
  const committed = commits.show('HEAD', recordRel);
  const written = committed !== null && existsSync(join(root, recordRel)) && readFileSync(join(root, recordRel), 'utf8') === committed ? commits.lastChange(recordRel) : null;
  // On main, the unit's record (or carried start) is still the one at carry.base (the same JSON), or already
  // this carry: a carry never replaces a newer review on main, whether the change rebased onto it or merged it.
  const onMainText = commits.show(mainRef, recordRel);
  let onMainRecord = null;
  try { onMainRecord = onMainText === null ? null : JSON.parse(onMainText); } catch { onMainRecord = undefined; }
  const same = (x, y) => x !== undefined && y !== undefined && JSON.stringify(x) === JSON.stringify(y);
  // From a base earlier in the change: main's record is still the one the change started from (none, or the same),
  // so no newer review landed on main meanwhile.
  let atFork = null;
  if (inChange) {
    const fork = commits.mergeBase('HEAD', mainRef);
    const forkText = fork ? commits.show(fork, recordRel) : null;
    try { atFork = forkText === null ? null : JSON.parse(forkText); } catch { atFork = undefined; }
  }
  const mainOk = inChange
    ? (onMainRecord === null && atFork === null) || same(onMainRecord, atFork)
    : onMainRecord === null
      ? mode === 'start' && c.from === startHash && baseRecord === null
      : same(onMainRecord, baseRecord) || same(onMainRecord, record);
  if (!mainOk) return [inChange ? `on main (${mainRef}), ${recordRel} changed since this change left main: merge main and review again, never carry over a newer review there` : `on main (${mainRef}), ${recordRel} is ${onMainRecord === undefined ? 'not readable' : onMainRecord === null ? 'not there' : 'neither the record at carry.base nor this carry'}: carry from the record on main, and never over a newer review there`];
  // The stamp and carry.covered are checked against the tree where the carried record was written (the working
  // tree while it is not committed, else the last commit that changed it), read from git: so they hold in every
  // later run, whichever commit is checked, and need no run on the landing commit.
  const at = written ? commits.treeAt(written) : root;
  if (at === null) return [`cannot read the commit ${String(written).slice(0, 12)} where the carried record was written`];
  const atReviews = join(at, relative(root, reviewsDir));
  // The dataset stamp: it may change only to the dataset synced there (SOURCE.json, whose files check out
  // there, as npm run check:data checks them) from the one synced at base, and only when the sync changed it.
  if (c.stamp !== undefined) {
    const runStamp = () => stampProblems(c.stamp, { root: at, base: c.base, commits, datasetShape });
    // Only a tree read from git is unchanging within the run; the working tree is checked each time.
    const sp = written && commits.memo && datasetShape === datasetShapeProblems ? commits.memo(`stamp\0${written}\0${c.base}\0${JSON.stringify(c.stamp)}`, runStamp) : runStamp();
    if (sp.length) return sp;
  }
  // The shared unit: its output is every built page except those of the templates this change re-keyed that
  // have their own review or reviewed hunks (carry.covered). Covered pages are left out only when the shared
  // code (everything but the synced dataset's data files) is as it was at carry.base, so no layout change
  // reaches them unreviewed. Each covered template must be re-keyed since carry.base, with a record at its hash
  // there that is a review (a PASS, or a correction) or a reworded carry, or a reworded carried start.
  if (unitKind === 'shared') {
    const cov = c.covered;
    const ids = listTemplates(at);
    const atCaches = commits.cachesFor?.(at) ?? [];
    if (!Array.isArray(cov) || cov.some((x) => typeof x !== 'string') || JSON.stringify([...new Set(cov)].sort()) !== JSON.stringify(cov)) return ['carry.covered must list template ids, sorted, once each'];
    if (cov.length && commits.hashAt(c.base, SHARED_UNIT, 'shared-code') !== (written && commits.memo ? commits.memo(`shared-code\0${written}`, () => sharedCodeHash(at, ...atCaches)) : sharedCodeHash(at, ...atCaches))) return ['carry.covered leaves pages out, but the shared code changed since carry.base (not only the dataset): every page counts in the shared unit'];
    for (const t of cov) {
      if (!ids.includes(t)) return [`carry.covered names ${t}, which is not a template`];
      const now = templateInputs(at, t, ...atCaches).hash;
      if (commits.hashAt(c.base, t, 'template') === now) return [`carry.covered names ${t}, which this change did not re-key: its pages count in the shared unit`];
      const read = (f) => { try { return JSON.parse(readFileSync(join(atReviews, f), 'utf8')); } catch { return null; } };
      const rec = read(recordPathOf(t, 'template'));
      const start = read(startCarryPathOf(t, 'template'));
      // A correction at the current hash is a full review too (its failed items all failed in the sweep); the
      // template's own entry checks it as a correction. An invalid one blocks a template changed since the gate
      // started; on a template unchanged since then it leaves the template owing a review, as a faulty PASS does.
      const fullReview = (rec?.verdict === 'PASS' && rec.kind === undefined) || (rec?.kind === 'correction' && rec.verdict === 'FAIL');
      const reviewed = rec?.hash === now && fullReview && (rec.carry === undefined || hunksReviewed(rec.carry));
      const startReworded = start?.hash === now && hunksReviewed(start.carry);
      if (!reviewed && !startReworded) return [`carry.covered names ${t}, which has no review, reworded carry or reworded carried start at its current hash: its pages count in the shared unit (a display carry or carried start with its look counts as reviewed)`];
      // The shared claims record's carried start needs the shared text identical on every page; a covered
      // template's pages stand in only with a claims review (attack and verify PASS) at its current hash, so
      // changed shared text on them always gets a claims check.
      if (mode === 'start' && kind === 'claims') {
        const cr = read(recordPathOf(t, 'claims'));
        // A claims record carried to this hash stands in only with its hunks claims-verified, and only for the
        // change the template's own carry or carried start describes (the same hunks and output).
        const own = reviewed && rec.carry ? rec.carry : startReworded ? start.carry : null;
        const sameChange = (x) => own !== null && hunksReviewed(x) && x.output === own.output && x.digest === own.digest && JSON.stringify(x.hunks ?? x.wraps) === JSON.stringify(own.hunks ?? own.wraps);
        const cp = !cr ? ['there is none'] : cr.carry !== undefined && !sameChange(cr.carry) ? ['it is carried without a claims verify of the hunks the template\'s own carry shows'] : claimsProblems(cr, { id: t, hash: now, wasLive: false, field: 'template', teamDir, today });
        if (cp.length) return [`carry.covered names ${t}, which has no claims review (verify PASS) at its current hash for the shared claims record's carried start to stand on (reviews/${posix(recordPathOf(t, 'claims'))}: ${cp[0]}): its pages count in the shared claims comparison`];
      }
    }
  } else if (unitKind !== 'shared' && c.covered !== undefined) return ['carry.covered is for the shared unit only'];
  const contextThen = written ? commits.contextAt(written, id, hashKind) : context;
  if (contextThen === null) return [`cannot work out the ${unitKind}'s context where its carried record was written`];
  if (c.context !== contextThen) return ['carry.context is not what the unit depended on where the carried record was written (the shared unit and its data)'];
  // The build: while nothing else it depends on changed, its output must be the one carried.
  if (!dist || !existsSync(dist)) return ['a carried record needs the build (dist/) to confirm its output: run npm run build first'];
  const onMainNow = written && gitAncestry(root, written, mainRef) === true;
  // A shared carry on main: the pages compared must be the pages main got. The commit that landed the carry (the
  // last commit on HEAD's first-parent line that changed the record) came straight after carry.base, apart from
  // reviews/, and holds what the carry was written on. A merge with main moved on, or a rebase-merge of earlier
  // commits, fails here: rebase, rebuild and carry again.
  const landed = () => {
    const landing = commits.landing(recordRel);
    const ok = (a, b) => commits.differs(a, b) === false;
    if (!landing || !ok(c.base, `${landing}^1`)) return [`main changed outside reviews/ between carry.base ${c.base.slice(0, 12)} and the commit that landed the shared carry: its pages were not the pages compared (rebase onto main, rebuild and carry again; land it by squash or a merge commit)`];
    if (!ok(written, landing)) return ['the commit that landed the shared carry differs outside reviews/ from the commit it was written on: its pages were not the pages compared'];
    return [];
  };
  if (context !== c.context) {
    // Once the carry is on main, what it depends on may change as for any record (a data refresh, a shared
    // change, each under its own checks); within the change that wrote the carry, the output must be the one
    // carried.
    if (!onMainNow) return ['what the unit depends on changed after its carried record was written in this change: compare the builds again with reviews/tools/output-delta.mjs'];
    return unitKind === 'shared' ? landed() : [];
  }
  const files = unitKind === 'shared' ? sharedOutputs(outputs, c.covered ?? []) : outputs.get(`${unitKind}:${id}`) ?? [];
  // A shared carry spans every page. Its whole output is compared while nothing outside reviews/ changed since
  // the record was written. Within the change, a later change to anything means comparing the builds again: the
  // pull request's run, which builds the merge with main's top, confirms the carry before it can land (a failed
  // carry fails that run). Once the carry is on main, the landing check ties what main got to that tree, and a
  // later commit (under its own checks) does not reopen it.
  if (unitKind === 'shared' && written && commits.changedSince(written)) {
    if (!onMainNow) return ['files changed after the shared carry was written in this change: compare the builds again with reviews/tools/output-delta.mjs'];
    return landed();
  }
  // Before it lands, a shared carry is carried from main's top (apart from reviews/), as the landing check will
  // require once it is on main: so a carry that passes here does not turn red after landing.
  if (unitKind === 'shared' && !onMainNow && commits.differs(c.base, mainRef) !== false) return [`carry.base ${c.base.slice(0, 12)} is not main's top (${mainRef}) apart from reviews/: rebase onto main, rebuild and carry again`];
  if (outputDigest(dist, files) !== c.digest) return [`the ${unitKind}'s built output is not the output carried (carry.digest): compare the builds again with reviews/tools/output-delta.mjs`];
  if (c.checksums !== undefined) p.push(...checksumProblems(c.checksums, { dist, outputs, files }));
  if (c.output === 'reworded') for (const h of c.hunks) if (!hunkInFile(dist, h)) p.push(`the reworded text "${h.new.trim().slice(0, 60)}" is not in ${h.file.split(' ')[0]}`);
  if (c.render !== undefined) p.push(...renderFilesProblems(c.render, files, dist));
  if (c.output === 'restyled') for (const s of c.styles) {
    const text = files.includes(s.file) && existsSync(join(dist, s.file)) ? readFileSync(join(dist, s.file), 'utf8') : null;
    if (text === null || !s.new.every((t) => text.includes(t))) p.push(`the stylesheet tags carried for ${s.file} are not in the build`);
  }
  if (c.output === 'display') p.push(...displayProblems(c, { root, dist, files, reviewsDir, commits, unitKind, landed: onMainNow }));
  return p;
}

// What the site serves besides dist/: the Worker, every file it imports, and its configuration and deploy files
// (headers, CSP, routes, the wrangler version). A display-only change leaves them as they were at base.
export const SERVING = ['worker', 'functions', 'wrangler.jsonc', 'wrangler.toml', 'deploy'];
/** The serving files of a tree: SERVING, and every file the Worker imports from elsewhere in the repository. */
export function servingFiles(root) {
  const out = new Set(SERVING);
  const queue = SERVING.filter((f) => existsSync(join(root, f)) && statSync(join(root, f)).isDirectory()).flatMap((d) => walk(join(root, d))).filter((f) => /\.(ts|js|mjs|cjs|json)$/.test(f) && !f.includes(`${sep}node_modules${sep}`));
  const seen = new Set();
  while (queue.length) {
    const abs = queue.pop();
    if (seen.has(abs)) continue;
    seen.add(abs);
    const rel = posix(relative(root, abs));
    if (rel.startsWith('..')) continue;
    out.add(rel);
    let text = '';
    try { text = readFileSync(abs, 'utf8'); } catch { continue; }
    for (const re of SPEC) for (const m of text.matchAll(re)) if (m[1].startsWith('.')) { const t = resolveFile(abs, m[1]); if (t) queue.push(t); }
  }
  return [...out].sort();
}
/** Whether the serving files are the same in the working tree as at `base` (tracked and untracked): true, false, or null. */
export function servingSame(root, base) {
  const paths = servingFiles(root);
  try { execFileSync('git', ['-C', root, 'diff', '--quiet', commitOf(base), '--', ...paths], { stdio: 'ignore' }); }
  catch (e) { return e?.status === 1 ? false : null; }
  try { return execFileSync('git', ['-C', root, 'ls-files', '--others', '--exclude-standard', '--', ...paths]).toString().trim() === ''; }
  catch { return null; }
}
/** Where a display change's list of every link it added is kept: reviews/display/<sha256 hex>.json, { pattern, wraps }. */
export const displayListPathOf = (wrapsSha) => join('display', String(wrapsSha).replace(/^sha256:/, '') + '.json');
const wrapKey = (w) => JSON.stringify([w.file, w.form, w.text, w.href]);
const hasLink = (dist, w) => { const path = join(dist, w.file); return existsSync(path) && readFileSync(path, 'utf8').includes(`<a href="${w.href}">${w.text}</a>`); };
/** A display carry against the build and the change's list of links (see "Display-only changes"). */
function displayProblems(c, { root, dist, files, reviewsDir, commits, unitKind, landed }) {
  const p = [];
  const own = new Set(files);
  for (const w of c.wraps) {
    if (!own.has(w.file)) p.push(`carry.wraps lists ${w.file}, which is not a page of this ${unitKind}`);
    else if (!hasLink(dist, w)) p.push(`the link <a href="${w.href.slice(0, 60)}"> is not in ${w.file}`);
  }
  // The list of every link the change added, bound to carry.site.wraps: the sample and this unit's links come from it.
  let list = null;
  try { list = JSON.parse(readFileSync(join(reviewsDir, displayListPathOf(c.site.wraps)), 'utf8')); } catch { /* reported below */ }
  if (!list || list.pattern !== c.pattern || !Array.isArray(list.wraps) || sha(JSON.stringify(list.wraps)) !== c.site.wraps || list.wraps.length !== c.site.count) return [...p, `reviews/${posix(displayListPathOf(c.site.wraps))} must hold the change's pattern and every link it added ({ pattern, wraps }), whose sha256 is carry.site.wraps: write it with reviews/tools/output-delta.mjs --write`];
  const all = new Set(list.wraps.map(wrapKey));
  if (c.wraps.some((w) => !all.has(wrapKey(w)))) p.push('carry.wraps lists a link that is not in the change\'s list of links (carry.site.wraps)');
  if (!list.wraps.some((w) => w.file === c.review.sample)) p.push(`carry.review.sample ${c.review.sample} is not a page the change added a link to`);
  else if (!existsSync(join(dist, c.review.sample))) p.push(`carry.review.sample ${c.review.sample} is not a built page`);
  // Until the change lands, the build is the one the whole-site comparison was made on, with every link in place,
  // and what the site serves besides dist/ is as at base: anything else changed since is a full review.
  if (!landed) {
    if (buildDigest(dist) !== c.site.digest) p.push('the build (dist/) is not the build the whole-site comparison was made on (carry.site.digest): something else changed; compare the builds again with reviews/tools/output-delta.mjs --pattern');
    else for (const w of list.wraps) if (!hasLink(dist, w)) { p.push(`the link <a href="${w.href.slice(0, 60)}"> is not in ${w.file}`); break; }
    const same = servingSame(root, c.base);
    if (same !== true) p.push(same === null ? 'cannot confirm that the Worker and its configuration are as at carry.base' : 'the Worker, what it imports, or its configuration or deploy files changed since carry.base: not a display-only change');
  }
  return p;
}

/** For reviews/tools/output-delta.mjs: every template and endpoint whose hash changed since `base`, with what
 *  its two builds show (identical, reworded with its hunks, or full with the reason) and its records at base.
 *  With a declared display `pattern`, the two whole builds are compared first: when every difference on every
 *  page is the pattern, each unit is identical or `display` (with its links); when anything else differs
 *  anywhere, the plan is made as without a pattern, so the links are a full review. The returned list has
 *  `display`: { pattern, ok, why? , site? }. */
export function planCarry({ root, reviewsDir = join(root, 'reviews'), base, baseDist, headDist, pattern = null }) {
  const commits = gitCommits(root);
  try {
    const versions = lockVersions(root);
    const shapes = new Map();
    const baseOut = baseDist && existsSync(baseDist) ? unitOutputs(root, baseDist) : null;
    const headOut = headDist && existsSync(headDist) ? unitOutputs(root, headDist) : null;
    const rel = posix(relative(root, reviewsDir));
    let startList = {};
    try { const s = JSON.parse(readFileSync(join(reviewsDir, '_templates-at-start.json'), 'utf8')); startList = { template: s.templates ?? {}, endpoint: s.endpoints ?? {}, sharedText: s.sharedText ?? {} }; } catch { startList = { template: {}, endpoint: {}, sharedText: {} }; }
    const plan = [];
    // The dataset stamp may change when the change syncs a new dataset (SOURCE.json differs from base's).
    const stampFrom = stampOf(commits.show(base, DATASET_SOURCE) ?? '');
    const stampTo = existsSync(join(root, DATASET_SOURCE)) ? stampOf(readFileSync(join(root, DATASET_SOURCE), 'utf8')) : null;
    const stamp = stampFrom && stampTo && (stampFrom.version !== stampTo.version || stampFrom.commit !== stampTo.commit) ? { from: stampFrom, to: stampTo } : null;
    // A declared display pattern holds only when the whole site follows it; else the existing path, as if undeclared.
    let display = null;
    let opts = { stamp };
    if (pattern !== null) {
      const same = servingSame(root, base);
      const site = same !== true ? { ok: false, why: same === null ? 'cannot confirm that the Worker and its configuration are as at base' : 'the Worker, what it imports, or its configuration or deploy files changed since base' } : siteDisplay(baseDist, headDist, pattern);
      if (site.ok) {
        const summary = { pattern, files: site.files, changed: site.changed, count: site.wraps.length, wraps: sha(JSON.stringify(site.wraps)), baseDigest: buildDigest(baseDist), digest: buildDigest(headDist) };
        display = { pattern, ok: true, site: summary, wraps: site.wraps };
        opts = { pattern };
      } else display = { pattern, ok: false, why: site.why };
    }
    const withSite = (r) => (r.output === 'display' ? { ...r, site: display.site } : r);
    const compare = (key) => (baseOut && headOut ? withSite(compareOutputs(baseDist, headDist, baseOut.get(key), headOut.get(key), opts)) : { output: 'full', why: 'a build is missing (a missing build means a full review)' });
    const atBase = (path) => { try { return JSON.parse(commits.show(base, `${rel}/${path}`) ?? 'null'); } catch { return null; } };
    for (const [kind, id] of [...listTemplates(root).map((id) => ['template', id]), ...listEndpoints(root).map((id) => ['endpoint', id])]) {
      const inputs = templateInputs(root, id, versions, shapes);
      const from = commits.hashAt(base, id, kind);
      if (from === null || from === inputs.hash) continue;
      const key = `${kind}:${id}`;
      const entry = { kind, id, from, hash: inputs.hash, ...compare(key), records: [] };
      let owed = false;
      for (const rk of [kind, ...(kind === 'template' && isClaimsTemplate(id) ? ['claims'] : [])]) {
        const path = posix(recordPathOf(id, rk));
        const rec = atBase(path);
        // A record carries when it passed at base, as a PASS or (a page review) as a correction; the gate checks it again.
        const passing = rec && rec.hash === from && (rk === 'claims' ? rec.verify?.verdict === 'PASS' : (rec.verdict === 'PASS' && rec.kind === undefined) || rec.kind === 'correction');
        if (passing) entry.records.push({ kind: rk, path, base: rec });
        else owed = true;
      }
      // A unit that owes a review keeps owing it, not blocking, when it was unchanged since the gate started at base.
      if (owed) {
        const startPath = posix(startCarryPathOf(id, kind));
        const unchanged = startList[kind]?.[id] === from || atBase(startPath)?.hash === from;
        if (unchanged) entry.start = startPath;
        // A record that passed at base still carries when another of the unit's records did not (a page reviewed
        // on its branch before its claims review): the one owed needs its own review at the new hash, as always.
        else if (entry.records.length) entry.owes = [kind, ...(kind === 'template' && isClaimsTemplate(id) ? ['claims'] : [])].filter((rk) => !entry.records.some((r) => r.kind === rk));
        else if (entry.output !== 'full') Object.assign(entry, { output: 'full', why: `it owes a review and had changed since the gate started at base (${from.slice(0, 19)}…): nothing to carry` });
      }
      if (entry.output !== 'full') Object.assign(entry, { baseDigest: outputDigest(baseDist, baseOut.get(key)), digest: outputDigest(headDist, headOut.get(key)), context: carryContext(root, inputs, versions, shapes) });
      plan.push(entry);
    }
    // The shared unit and its claims record: carried when every page is identical (or reworded), apart from the
    // pages of the templates re-keyed above that have their own review or reviewed hunks (covered).
    {
      // Pages are left out only when the shared code is as it was at base (a dataset sync): a layout change
      // reaches every page, so then every page counts.
      const codeSame = commits.hashAt(base, SHARED_UNIT, 'shared-code') === sharedCodeHash(root, versions, shapes);
      const covered = codeSame ? plan.filter((e) => e.kind === 'template' && e.output !== 'identical').map((e) => e.id).sort() : [];
      const shared = [];
      const inputs = sharedInputs(root, versions, shapes);
      const files = (out) => sharedOutputs(out, covered);
      const cmp = baseOut && headOut ? withSite(compareOutputs(baseDist, headDist, files(baseOut), files(headOut), opts)) : { output: 'full', why: 'a build is missing (a missing build means a full review)' };
      for (const [hashKind, rk, path, field] of [['shared', 'shared', recordPathOf(SHARED_UNIT, 'shared'), 'hash'], ['shared-text', 'claims', recordPathOf(`shared/${SHARED_UNIT}`, 'claims'), 'textHash']]) {
        const from = commits.hashAt(base, SHARED_UNIT, hashKind);
        if (from === null || from === inputs[field]) continue;
        const entry = { kind: 'shared', id: SHARED_UNIT, ...(rk === 'claims' ? { claims: true } : {}), from, hash: inputs[field], ...cmp, ...(cmp.output !== 'full' ? { covered } : {}), records: [] };
        const rec = atBase(posix(path));
        // The shared record passes as "no regression vs sweep" (the gate checks it again); a claims record by its verify.
        if (rec && rec.hash === from && (rk === 'claims' ? rec.verify?.verdict === 'PASS' : true)) entry.records.push({ kind: rk, path: posix(path), base: rec });
        else if (rk === 'claims' && entry.output === 'identical' && (startList.sharedText?.[SHARED_UNIT] === from || atBase(posix(startCarryPathOf(`shared/${SHARED_UNIT}`, 'claims')))?.hash === from)) {
          // It owes its claims review in the sweep and was unchanged since the gate started at base: a carried start.
          entry.start = posix(startCarryPathOf(`shared/${SHARED_UNIT}`, 'claims'));
        } else if (entry.output !== 'full') Object.assign(entry, { output: 'full', why: rk === 'claims' && entry.output !== 'identical' ? `the shared claims record owes its review and pages were ${entry.output === 'display' ? 'given links' : 'reworded'}: it needs its claims review` : `no ${rk === 'claims' ? 'claims ' : ''}record of the shared unit passed at base to carry` });
        if (entry.output !== 'full') Object.assign(entry, { baseDigest: outputDigest(baseDist, files(baseOut)), digest: outputDigest(headDist, files(headOut)), context: carryContext(root, inputs, versions, shapes) });
        else delete entry.covered;
        shared.push(entry);
      }
      plan.unshift(...shared);
    }
    if (display) plan.display = display;
    return plan;
  } finally { commits.done(); }
}

/** Where a carried start is kept: reviews/carried/templates/<id>.json, reviews/carried/endpoints/<id>.json, or
 *  (the shared unit's claims record) reviews/carried/claims/shared/site.json. */
export const startCarryPathOf = (id, kind = 'template') => join('carried', { endpoint: 'endpoints', claims: 'claims', template: 'templates' }[kind], ...id.split('/')) + '.json';

/** A carried start: the unit still counts as unchanged since the gate started (so an owed review stays owed, not
 *  blocking) at the plan entry's hash. */
export function carriedStart(entry, { base, head, builder }) {
  const { carry } = carriedRecord(entry, { hash: entry.from }, { base, head });
  delete carry.reviewedAt;
  return { [entry.kind]: entry.id, hash: entry.hash, builder, carry };
}

/** A base record carried forward to the plan entry's hash (a reworded carry still needs its review). */
export function carriedRecord(entry, baseRecord, { base, head }) {
  return {
    ...baseRecord,
    hash: entry.hash,
    carry: {
      from: entry.from,
      reviewedAt: baseRecord.carry?.reviewedAt ?? baseRecord.hash,
      base,
      head,
      output: entry.output,
      baseDigest: entry.baseDigest,
      digest: entry.digest,
      context: entry.context,
      ...(entry.output === 'reworded' ? { hunks: entry.hunks } : {}),
      ...(entry.output === 'display' ? { pattern: entry.pattern, wraps: entry.wraps, site: entry.site } : {}),
      ...(entry.output === 'restyled' ? { styles: entry.styles } : {}),
      ...(entry.render ? { render: entry.render } : {}),
      ...(entry.stamp ? { stamp: entry.stamp } : {}),
      ...(entry.checksums ? { checksums: entry.checksums } : {}),
      ...(entry.covered ? { covered: entry.covered } : {}),
    },
  };
}

/** The sha256 of a build folder: every file's path and sha256, in order. */
export function buildDigest(dir) {
  const files = walk(dir).map((f) => posix(relative(dir, f))).sort();
  return sha(files.map((f) => `${f}\n${sha(readFileSync(join(dir, f)))}`).join('\n'));
}

const STYLE_BLOCK = /<style\b[^>]*>[\s\S]*?<\/style>/gi;
const SCRIPT_BLOCK = /<script\b[^>]*>[\s\S]*?<\/script>/gi;
const STYLE_ATTR = /\bstyle\s*=\s*(\{[^}]*\}|"[^"]*"|'[^']*')/gi;
const fileDigest = (root, path) => {
  const text = readFileSync(join(root, path), 'utf8').replace(/\r\n?/g, '\n');
  const out = { sha256: asReviewed(path, sha(text)) };
  // The look and behaviour an .astro file carries inline: <style> and <script> blocks, style="…" attributes.
  if (path.endsWith('.astro')) out.style = sha([...(text.match(STYLE_BLOCK) ?? []), ...(text.match(SCRIPT_BLOCK) ?? []), ...(text.match(STYLE_ATTR) ?? [])].join('\n'));
  return out;
};

/** The sweep baseline: for each template whose review record matches both its current hash and the start
 *  list, its hash, failed items, input files and packages; and the digest of every such file (with the
 *  digest of its <style> blocks for an .astro file). */
export function sweepBaseline(root, reviewsDir, { date, source } = {}) {
  const start = JSON.parse(readFileSync(join(reviewsDir, '_templates-at-start.json'), 'utf8')).templates ?? {};
  const versions = lockVersions(root);
  const shapes = new Map();
  const templates = {};
  const files = {};
  for (const id of listTemplates(root)) {
    const path = join(reviewsDir, recordPathOf(id));
    if (!existsSync(path)) continue;
    const rec = JSON.parse(readFileSync(path, 'utf8'));
    const inputs = templateInputs(root, id, versions, shapes);
    if (rec.hash !== inputs.hash || start[id] !== inputs.hash) continue;
    const failed = Object.entries(rec.rubric ?? {}).filter(([, r]) => r?.result === 'FAIL').map(([k]) => k).sort();
    templates[id] = { hash: inputs.hash, verdict: rec.verdict, failed, inputs: inputs.files, packages: inputs.packages };
    for (const f of inputs.files) files[f] ??= fileDigest(root, f);
  }
  const sorted = Object.fromEntries(Object.keys(files).sort().map((k) => [k, files[k]]));
  return { date, source, note: 'Frozen. The first sweep, as a correction is measured against it (reviews/README.md, "Corrections"). Do not edit; SWEEP_PIN in scripts/check-page-reviews.mjs pins it.', templates, files: sorted };
}

/** Problems that keep a correction-class page review from letting a changed template publish. `inputs` is
 *  templateInputs() now; `base` the sweep baseline (or null); `claimsOk` whether its claims record passed. */
export function correctionProblems(record, { id, root, inputs, base, claimsOk, today = new Date().toISOString().slice(0, 10) }) {
  const p = [];
  if (!isClaimsTemplate(id)) return ['a correction is only for a template that states figures (CLAIMS)'];
  if (!claimsOk) p.push('a correction needs a valid PASS claims record for the new hash');
  if (record.verdict !== 'FAIL') p.push('a correction record is for a review that still fails; a PASS needs no correction');
  const c = record.corrections ?? {};
  if (!isDate(c.date) || !nonEmpty(c.note)) p.push('a correction needs corrections: a date and a note saying what was wrong on the live page and what it now says');
  else if (c.date > today) p.push('corrections.date is in the future');
  const before = base?.templates?.[id];
  if (!before) return [...p, `the sweep baseline has no entry for ${id}, so there is nothing to show that its failed items failed before`];
  const prev = record.correction?.previous ?? {};
  if (prev.source !== `reviews/${SWEEP_BASELINE}` || prev.hash !== before.hash) p.push(`correction.previous must point to the first sweep: { "source": "reviews/${SWEEP_BASELINE}", "hash": "${before.hash}" }`);
  if (inputs.hash === before.hash) p.push('the template has not changed since the sweep; there is nothing to correct');
  const failed = Object.entries(record.rubric ?? {}).filter(([, r]) => r?.result === 'FAIL').map(([k]) => k).sort();
  const owes = Array.isArray(record.correction?.owes) ? [...record.correction.owes].sort() : null;
  if (!owes || owes.join() !== failed.join()) p.push(`correction.owes must list every failed item: ${failed.join(', ') || 'none'}`);
  const newly = failed.filter((k) => !before.failed.includes(k));
  if (newly.length) p.push(`${newly.join(', ')} newly ${newly.length > 1 ? 'fail' : 'fails'} (passed in the sweep): a correction may not make the page worse`);
  // Text and data only.
  const added = inputs.files.filter((f) => !before.inputs.includes(f));
  const dropped = before.inputs.filter((f) => !inputs.files.includes(f));
  if (added.length) p.push(`a correction may not add files to the page: ${added.join(', ')}`);
  if (dropped.length) p.push(`a correction may not drop files from the page: ${dropped.join(', ')}`);
  if (inputs.packages.join() !== before.packages.join()) p.push('a correction may not change package versions');
  for (const f of inputs.files.filter((x) => before.inputs.includes(x))) {
    const now = fileDigest(root, f);
    const then = base.files?.[f];
    if (!then || now.sha256 === then.sha256) continue;
    if (isLayoutFile(f)) p.push(`a correction may not change ${f}: it holds the page's look, not its text or data`);
    else if (now.style !== then.style) p.push(`a correction may not change the <style> or <script> blocks or style="…" attributes of ${f}`);
  }
  return p;
}

// The shared unit's "no regression" path (1 Dec 2026). A review of the shared
// unit "site" that still fails passes as "pass (shared; no regression vs sweep)", never as a plain pass,
// when its record's `noRegression` shows all of:
//   (a) targets: every target the change set out to fix, each fixed, with its evidence;
//   (b) fails: a row for every failed item and for no other, scope "page" (never "shared" or "both"), not
//       worse than main, naming each page it fails on and that page's template. For each page either
//       (1) the template is in the frozen sweep's failed list for that item, or (2) the page carries a
//       measured main-vs-change comparison (numbers and a unit), the same or better, confirmed by the
//       independent check; the item is then owed by that template (`owes`), so its own review picks it up;
//   (c) check: an independent checker on a model other than the reviewer's, not the reviewer or the
//       builder, whose verdict is UPHELD.
// Anything missing or failing refuses the path; a page template or endpoint cannot use it.
export const NO_REGRESSION_LABEL = 'pass (shared; no regression vs sweep)';
const NO_WORSE = ['same', 'better'];
const numbers = (v) => (typeof v === 'number' ? [v] : Array.isArray(v) ? v : null);
const isMeasure = (v) => { const n = numbers(v); return !!n && n.length > 0 && n.every((x) => typeof x === 'number' && Number.isFinite(x)); };

/** The template that builds a route (static segments win over [params]), or null. */
export function templateOfRoute(ids, route) {
  const m = ids
    .map((id) => {
      const r = routeOf(id);
      const dynamic = (r.match(/\[/g) ?? []).length - (r.match(/\[year\]/g) ?? []).length / 2;
      const re = new RegExp('^' + r.replace(/[.+?^$()|\\]/g, '\\$&').replace(/\[\.\.\.[^\]]+\]/g, '.+').replace(/\[year\]/g, '\\d{4}').replace(/\[[^\]]+\]/g, '[^/]+') + '$');
      return { id, re, dynamic };
    })
    .sort((a, b) => a.dynamic - b.dynamic)
    .find((x) => x.re.test(route));
  return m ? m.id : null;
}

/** Problems that keep a failing shared review from passing as "no regression vs sweep". `base` is the
 *  frozen sweep baseline (or null); `rubric` the record's items. Returns { problems, owes }. */
export function noRegressionProblems(record, { kind, id, root, base, rubric, today = new Date().toISOString().slice(0, 10) }) {
  if (kind !== 'shared' || id !== SHARED_UNIT) return { problems: [`the "no regression vs sweep" path is only for the shared unit "${SHARED_UNIT}", not a ${kind === 'shared' ? 'shared unit ' + id : kind}`], owes: {} };
  const p = [];
  const nr = record.noRegression;
  if (!nr || typeof nr !== 'object') return { problems: ['noRegression is missing'], owes: {} };
  if (record.verdict !== 'FAIL') p.push('the "no regression vs sweep" path is for a review that still fails; a PASS needs none');
  const results = record.rubric ?? {};
  const failed = rubric.filter((i) => results[i.id]?.result === 'FAIL').map((i) => i.id);

  // (a) Every target fixed.
  const targets = nr.targets;
  if (!Array.isArray(targets) || targets.length === 0) p.push('(a) noRegression.targets must list every target the change set out to fix');
  else targets.forEach((t, i) => {
    const label = `(a) target ${nonEmpty(t?.target) ? JSON.stringify(t.target) : `[${i}]`}`;
    if (!nonEmpty(t?.target)) p.push(`${label} needs a name`);
    if (t?.fixed !== true) p.push(`${label} is not fixed`);
    if (!nonEmpty(t?.evidence)) p.push(`${label} has no evidence that it is fixed`);
  });

  // (c) The independent check, on another model, upheld it.
  const check = nr.check ?? {};
  const reviewer = record.reviewer ?? {};
  const builder = record.builder ?? {};
  if (check.role !== 'checker' || !nonEmpty(check.agent) || !nonEmpty(check.run) || !isDate(check.date) || !nonEmpty(check.model)) p.push('(c) noRegression.check must name the independent check: role "checker", agent, run, date and model');
  else if (check.date > today) p.push('(c) noRegression.check.date is in the future');
  if (check.verdict !== 'UPHELD') p.push(`(c) the independent check did not uphold the review (verdict ${JSON.stringify(check.verdict ?? null)}, needs "UPHELD")`);
  if (!nonEmpty(reviewer.model)) p.push('(c) reviewer.model is missing, so the check cannot be shown to be on a different model');
  else if (nonEmpty(check.model) && sameName(check.model) === sameName(reviewer.model)) p.push(`(c) the independent check ran on the reviewer's model (${check.model}); it must be a different model`);
  const others = [reviewer.agent, reviewer.run, builder.agent, builder.run].filter(nonEmpty).map(sameName);
  if ([check.agent, check.run].some((x) => nonEmpty(x) && others.includes(sameName(x)))) p.push('(c) the independent check is the reviewer or the builder');
  const upheld = check.verdict === 'UPHELD' && nonEmpty(check.run);

  // (b) Every remaining FAIL is page-scoped, no worse than main, and failed at the sweep or is measured.
  const owes = {};
  const fails = nr.fails;
  if (!fails || typeof fails !== 'object' || Array.isArray(fails)) p.push('(b) noRegression.fails must hold a row for every failed item');
  else {
    if (!base) p.push(`(b) the frozen sweep baseline (reviews/${SWEEP_BASELINE}) is missing or changed, so no page can be shown to have failed before`);
    const ids = listTemplates(root);
    for (const item of failed) if (!fails[item]) p.push(`(b) failed item ${item} has no row in noRegression.fails`);
    for (const [item, row] of Object.entries(fails)) {
      if (!failed.includes(item)) { p.push(`(b) noRegression.fails has a row for ${item}, which did not fail`); continue; }
      if (row?.scope !== 'page' || (results[item]?.scope !== undefined && results[item].scope !== 'page')) p.push(`(b) ${item} is not page-scoped (scope ${JSON.stringify(row?.scope ?? results[item]?.scope ?? null)}): a shared-scoped FAIL blocks`);
      if (!NO_WORSE.includes(row?.vsMain)) p.push(`(b) ${item} is ${row?.vsMain === 'worse' ? 'worse than main' : 'not shown to be the same as main or better (vsMain "same" or "better")'}`);
      for (const v of Object.values(results[item]?.vsBefore ?? {})) if (/\bworse\b/i.test(String(v))) p.push(`(b) ${item}'s review says it is worse than before: ${JSON.stringify(v)}`);
      const pages = row?.pages;
      if (!pages || typeof pages !== 'object' || Array.isArray(pages) || Object.keys(pages).length === 0) { p.push(`(b) ${item} must name the pages it fails on`); continue; }
      for (const [route, pg] of Object.entries(pages)) {
        const where = `(b) ${item} on ${route}`;
        const tpl = pg?.template;
        if (!nonEmpty(tpl) || templateOfRoute(ids, route) !== tpl) { p.push(`${where}: names template ${JSON.stringify(tpl ?? null)}, but the page is built by ${JSON.stringify(templateOfRoute(ids, route))}`); continue; }
        if (base?.templates?.[tpl]?.failed?.includes(item)) continue; // (1) it failed at the sweep
        // (2) a measured main-vs-change comparison, the same or better, confirmed by the independent check.
        const m = pg?.measured;
        if (!m || typeof m !== 'object') { p.push(`${where}: ${tpl} did not fail ${item} in the sweep, and the page has no measured main-vs-change comparison`); continue; }
        if (!isMeasure(m.main) || !isMeasure(m.change) || numbers(m.main).length !== numbers(m.change).length || !nonEmpty(m.unit)) { p.push(`${where}: the measure needs numbers for main and the change (same count) and a unit`); continue; }
        if (!NO_WORSE.includes(m.vsMain)) p.push(`${where}: measured ${m.vsMain === 'worse' ? 'worse than main' : 'not as the same or better (vsMain)'}`);
        else if (m.vsMain === 'same' && numbers(m.main).join() !== numbers(m.change).join()) p.push(`${where}: measured "same" but main ${numbers(m.main).join('/')} and the change ${numbers(m.change).join('/')} differ`);
        else if (m.vsMain === 'better' && numbers(m.main).join() === numbers(m.change).join()) p.push(`${where}: measured "better" but main and the change are equal`);
        if (!upheld || m.confirmedBy !== check.run) p.push(`${where}: the measure is not confirmed by the independent check (confirmedBy must be the UPHELD check's run)`);
        (owes[tpl] ??= new Set()).add(item);
      }
    }
  }
  const wanted = Object.fromEntries(Object.entries(owes).map(([t, s]) => [t, [...s].sort()]));
  const given = nr.owes && typeof nr.owes === 'object' && !Array.isArray(nr.owes) ? Object.fromEntries(Object.entries(nr.owes).map(([t, v]) => [t, Array.isArray(v) ? [...v].sort() : v])) : {};
  const keys = [...new Set([...Object.keys(wanted), ...Object.keys(given)])].sort();
  for (const t of keys) if (JSON.stringify(wanted[t] ?? []) !== JSON.stringify(given[t] ?? [])) p.push(`(b) noRegression.owes.${t} must list ${(wanted[t] ?? []).join(', ') || 'nothing'}: each item a page passes on a measure is owed by its template`);
  return { problems: p, owes: wanted };
}

export function hashTemplates(root) {
  const versions = lockVersions(root);
  const shapes = new Map();
  return new Map(listTemplates(root).map((id) => [id, templateInputs(root, id, versions, shapes).hash]));
}

export function hashEndpoints(root) {
  const versions = lockVersions(root);
  const shapes = new Map();
  return new Map(listEndpoints(root).map((id) => [id, templateInputs(root, id, versions, shapes).hash]));
}

/** The route pattern of a template: scorecard/[state]/[slug] -> /scorecard/[state]/[slug]/, 404 -> /404.html. */
export function routeOf(id) {
  if (id === '404') return '/404.html';
  const path = id.replace(/(^|\/)index$/, '');
  return '/' + (path ? path + '/' : '');
}

/** Which template built each page in dist/: static segments win over [params]. */
export function pagesByTemplate(ids, dist) {
  const matchers = ids
    .map((id) => {
      const route = routeOf(id);
      // A [year] parameter is four digits, so it is tried before a [slug] in the same place.
      const dynamic = (route.match(/\[/g) ?? []).length - (route.match(/\[year\]/g) ?? []).length / 2;
      const re = new RegExp('^' + route.replace(/[.+?^$()|\\]/g, '\\$&').replace(/\[\.\.\.[^\]]+\]/g, '.+').replace(/\[year\]/g, '\\d{4}').replace(/\[[^\]]+\]/g, '[^/]+') + '$');
      return { id, re, dynamic };
    })
    .sort((a, b) => a.dynamic - b.dynamic);
  const out = new Map(ids.map((id) => [id, []]));
  const unmatched = [];
  for (const f of walk(dist).filter((f) => f.endsWith('.html'))) {
    const rel = posix(relative(dist, f));
    const route = rel === 'index.html' ? '/' : rel.endsWith('/index.html') ? '/' + rel.slice(0, -'index.html'.length) : '/' + rel;
    const owner = EXTRA_ROUTES[route];
    const m = owner ? matchers.find((x) => x.id === owner) : matchers.find((x) => x.re.test(route));
    if (m) out.get(m.id).push({ route, size: statSync(f).size, file: f });
    else unmatched.push(route);
  }
  return { pages: out, unmatched };
}

/** The review sample: the largest page, the smallest, and one with "Not confirmed" or empty values. */
export function sampleOf(pages) {
  if (pages.length <= 3) return pages.map((p) => p.route);
  const bySize = [...pages].sort((a, b) => b.size - a.size);
  const picks = [bySize[0], bySize[bySize.length - 1]];
  const gappy = bySize.find((p) => !picks.includes(p) && /Not confirmed|<td[^>]*>\s*(—|-|)\s*<\/td>/.test(readFileSync(p.file, 'utf8')));
  picks.push(gappy ?? bySize[Math.floor(bySize.length / 2)]);
  return picks.map((p) => p.route);
}

/** The rubric's item ids, which of them may be marked N/A, and their class: E items are for endpoints,
 *  all others for page templates. */
export function readRubric(text) {
  const items = [];
  for (const m of text.matchAll(/^- \*\*([A-Z]\d+)\.\*\*(.*)$/gm)) items.push({ id: m[1], naAllowed: /\*N\/A allowed/.test(m[2]), kind: m[1].startsWith('E') ? 'endpoint' : 'template' });
  return items;
}

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const nonEmpty = (s) => typeof s === 'string' && s.trim() !== '';
const sameName = (s) => s.trim().toLowerCase();

/** Problems that make a record unusable as a review of this template or endpoint at this hash (whatever
 *  its verdict). `rubric` is the items of the record's class; `kind` is "template" or "endpoint". */
export function recordProblems(record, { id, hash, rubric, kind = 'template', shotsHash = hash, shotsDir = null, root = '.', sweepBase = SWEEP_BASE, mainRef = 'origin/main', sharedPaths = [], recordPath = null, provenanceAt = null, today = new Date().toISOString().slice(0, 10) }) {
  const p = [];
  if (!record || typeof record !== 'object') return ['the record is not a JSON object'];
  if (record.baseline !== undefined) p.push('a review record may not say "baseline"');
  if (record.kind !== undefined && !(kind === 'template' && record.kind === 'correction')) p.push('the record\'s kind may only be "correction", on a page review');
  if (record[kind] !== id) p.push(`the record names ${kind} ${JSON.stringify(record[kind])}, not ${id}`);
  if (record.hash !== hash) p.push(`the template changed since it was reviewed (record ${String(record.hash).slice(0, 19)}…, now ${hash.slice(0, 19)}…): review it again`);
  if (!isDate(record.date)) p.push('the date is missing or not YYYY-MM-DD');
  else if (record.date > today) p.push('the date is in the future');
  const reviewer = record.reviewer ?? {};
  const builder = record.builder ?? {};
  if (reviewer.role !== 'checker') p.push('the reviewer must be an independent checker agent (reviewer.role "checker")');
  if (!nonEmpty(reviewer.agent)) p.push('reviewer.agent (the checker\'s name) is missing');
  if (!nonEmpty(reviewer.run)) p.push('reviewer.run (the id of the checker agent\'s run) is missing');
  if (!isDate(reviewer.date)) p.push('reviewer.date (the day of the checker\'s run) is missing or not YYYY-MM-DD');
  else if (reviewer.date > today) p.push('reviewer.date is in the future');
  if (!nonEmpty(builder.agent)) p.push('builder.agent is missing');
  const doer = [builder.agent, builder.run].filter(nonEmpty).map(sameName);
  if ([reviewer.agent, reviewer.run].some((x) => nonEmpty(x) && doer.includes(sameName(x)))) p.push(`the reviewer is the agent that built the ${kind}`);
  if (kind === 'shared') {
    const before = record.before ?? {};
    const after = record.after ?? {};
    if (!/^[0-9a-f]{40}$/.test(before.commit ?? '') || !/^sha256:[0-9a-f]{64}$/.test(before.build ?? '')) p.push('before must name the main commit the "before" screenshots were built from (all 40 hex digits) and the sha256 of that build (shoot.mjs --phase before --commit … --build …)');
    // A carried shared record keeps the review and its "before" screenshots as they passed at carry.base, on
    // main (the carry checks confirm that record there): their provenance is checked there. The carry's own
    // change touches the shared files and the record, so checked at HEAD it would always be out of date.
    else p.push(...provenanceProblems(root, before.commit, { sweepBase, mainRef, paths: sharedPaths, recordPath, ...(HEX40.test(record.carry?.base ?? '') ? { at: record.carry.base } : provenanceAt ? { at: provenanceAt } : {}) }));
    if (!/^sha256:[0-9a-f]{64}$/.test(after.build ?? '')) p.push('after must name the sha256 of the build the "after" screenshots were taken from (shoot.mjs --phase after --build …)');
    else if (after.build === before.build) p.push('before and after name the same build: the "before" screenshots must be of main, not of the change');
    if (JSON.stringify(record.samples) !== JSON.stringify(SHARED_SAMPLES)) p.push(`samples must be the fixed sample of the shared review: ${SHARED_SAMPLES.join(', ')}`);
  } else if (!Array.isArray(record.samples) || record.samples.length === 0 || !record.samples.every(nonEmpty)) p.push('samples must list the built pages the template was scored on');

  const results = record.rubric ?? {};
  for (const item of rubric) {
    const r = results[item.id];
    if (!r) { p.push(`rubric item ${item.id} has no result`); continue; }
    if (!nonEmpty(r.note)) p.push(`rubric item ${item.id} has no note saying what was checked`);
    if (r.result === 'N/A' && !item.naAllowed) p.push(`rubric item ${item.id} may not be N/A`);
    else if (r.result === 'FAIL' && !(Array.isArray(r.fix) && r.fix.length && r.fix.every(nonEmpty))) p.push(`rubric item ${item.id} failed without a fix list`);
    else if (!['PASS', 'FAIL', 'N/A'].includes(r.result)) p.push(`rubric item ${item.id} result must be PASS, FAIL or N/A`);
  }
  for (const k of Object.keys(results)) if (!rubric.some((i) => i.id === k)) p.push(`rubric item ${k} is not in RUBRIC.md`);
  const failed = rubric.filter((i) => results[i.id]?.result === 'FAIL').map((i) => i.id);
  if (record.verdict === 'PASS' && failed.length) p.push(`the verdict says PASS but ${failed.join(', ')} failed; any failed item fails the review`);
  if (record.verdict === 'FAIL' && !failed.length) p.push('the verdict says FAIL but no rubric item failed');
  if (!['PASS', 'FAIL'].includes(record.verdict)) p.push('the verdict must be PASS or FAIL');

  if (kind === 'endpoint') {
    if (record.shots !== undefined) p.push('an endpoint review has no screenshots');
    return p;
  }
  // Screenshots are kept outside the repository; the record holds each one's path and sha256. A shared
  // review has one for every view of every sample page, before the change and after it.
  const shots = record.shots ?? {};
  const hash12 = shotsHash.slice(7, 19);
  const wanted = kind === 'shared'
    ? ['before', 'after'].flatMap((phase) => SHARED_SAMPLES.flatMap((route) => SHOT_KEYS.map((k) => [`${phase}/${sampleSlug(route)}/${k}`, `shared/${id}/${hash12}/${phase}/${sampleSlug(route)}/${k}.jpg`])))
    : SHOT_KEYS.map((k) => [k, `templates/${id}/${hash12}/${k}.jpg`]);
  for (const [key, path] of wanted) {
    const shot = shots[key];
    if (!shot || typeof shot !== 'object' || !nonEmpty(shot.path)) { p.push(`screenshot ${key} is missing (shots["${key}"].path and .sha256)`); continue; }
    if (shot.path !== path) { p.push(`screenshot ${key} must be at ${path} in the screenshot folder (from this version)`); continue; }
    if (!/^sha256:[0-9a-f]{64}$/.test(shot.sha256 ?? '')) { p.push(`screenshot ${key} has no sha256`); continue; }
    if (shotsDir && existsSync(shotsDir)) {
      const file = join(shotsDir, ...shot.path.split('/'));
      if (!existsSync(file)) p.push(`screenshot ${key} (${shot.path}) is not in ${shotsDir}`);
      else if (sha(readFileSync(file)) !== shot.sha256) p.push(`screenshot ${key} (${shot.path}) does not match its sha256`);
    }
  }
  return p;
}

export const recordPathOf = (id, kind = 'template') => join({ endpoint: 'endpoints', claims: 'claims', template: 'templates', shared: 'shared' }[kind], ...id.split('/')) + '.json';

/** Problems with a substitute attack: an anthropic attack, by a model other than the builder's and by a run
 *  that is neither the builder nor the checker, standing in only after two recorded empty runs of the other family, each
 *  under gtimeout 1800 with the result file written first, whose raw output is kept. `doer` holds the
 *  builder's and the checker's names and runs (lower case). */
export function substituteProblems(attack, { teamDir = null, doer = [] } = {}) {
  const p = [];
  const why = 'the substitute attack';
  if (attack.family !== SUBSTITUTE_FAMILY) p.push(`${why} must have attack.family "${SUBSTITUTE_FAMILY}"`);
  const sub = attack.substitute;
  if (!sub || typeof sub !== 'object') return [...p, `${why} must be an object: attack.substitute with why the other family was unavailable and its two empty runs`];
  if (!nonEmpty(attack.model) || !SUBSTITUTE_MODELS.includes(attack.model)) p.push(`${why} must name its model (attack.model) by its neutral label, an anthropic model other than the builder's (${SUBSTITUTE_MODELS.join(', ')})`);
  if (!nonEmpty(attack.agent) || !nonEmpty(attack.run)) p.push(`${why} must name the attacking agent run (attack.agent, attack.run)`);
  else if ([attack.agent, attack.run].some((x) => doer.includes(sameName(x)))) p.push(`${why} must not be by the builder or the checker`);
  if (!nonEmpty(sub.why)) p.push(`${why} must say why the other family was unavailable (attack.substitute.why)`);
  const runs = Array.isArray(sub.emptyRuns) ? sub.emptyRuns : [];
  if (runs.length < EMPTY_RUNS_NEEDED) p.push(`${why} needs ${EMPTY_RUNS_NEEDED} recorded empty runs of the other family (the first and one narrower retry); it has ${runs.length}`);
  const seen = new Set();
  runs.forEach((r, i) => {
    const label = `attack.substitute.emptyRuns[${i}]`;
    if (r?.result !== 'empty') p.push(`${label} must be an empty run (result "empty")`);
    if (r?.timeout !== ATTACK_TIMEOUT) p.push(`${label} must have run under gtimeout ${ATTACK_TIMEOUT} (timeout ${ATTACK_TIMEOUT})`);
    if (r?.resultFileFirst !== true) p.push(`${label} must have told the attacker to write the result file first (resultFileFirst true)`);
    if (!nonEmpty(r?.brief) || !BRIEF_ID.test(r.brief)) p.push(`${label} must name its brief by id, brief-<name>`);
    if (!nonEmpty(r?.raw) || !RAW_ID.test(r.raw) || !/^sha256:[0-9a-f]{64}$/.test(r?.sha256 ?? '')) { p.push(`${label} must keep its raw output: raw (raw-<name>) and its sha256`); return; }
    if (seen.has(r.raw)) p.push(`${label} names the same raw output as another run`);
    seen.add(r.raw);
    if (teamDir && existsSync(teamDir)) {
      const file = join(teamDir, ...rawFile(r.raw).split('/'));
      if (!existsSync(file)) p.push(`${label}: the raw output ${r.raw} is not in ${teamDir}`);
      else if (sha(readFileSync(file)) !== r.sha256) p.push(`${label}: the raw output ${r.raw} does not match its sha256`);
    }
  });
  return p;
}

/** Problems that make a claims record unusable for this template at this hash. `wasLive` is true when the
 *  template was already live when the gate started (it is in the start list): then a dated correction note
 *  is required. `teamDir`, when it exists, is the folder that holds results/ (checked against sha256). */
export function claimsProblems(record, { id, hash, wasLive, field = 'template', teamDir = null, today = new Date().toISOString().slice(0, 10) }) {
  const p = [];
  if (!record || typeof record !== 'object') return ['the record is not a JSON object'];
  if (record[field] !== id) p.push(`the record names ${field} ${JSON.stringify(record[field])}, not ${id}`);
  if (record.hash !== hash) p.push(`the template changed since its claims were reviewed (record ${String(record.hash).slice(0, 19)}…, now ${hash.slice(0, 19)}…): review them again`);
  if (!isDate(record.date)) p.push('the date is missing or not YYYY-MM-DD');
  else if (record.date > today) p.push('the date is in the future');
  const builder = record.builder ?? {};
  if (!nonEmpty(builder.agent)) p.push('builder.agent (who wrote the page and its fixes) is missing');
  const doer = [builder.agent, builder.run].filter(nonEmpty).map(sameName);

  const attack = record.attack ?? {};
  if (!nonEmpty(attack.id) || !ATTACK_ID.test(attack.id)) p.push('attack.id must name the adversarial review, attack-<date>-<slug>');
  if (attack.substitute !== undefined) p.push(...substituteProblems(attack, { teamDir, doer: [...doer, ...[record.verify?.checker?.agent, record.verify?.checker?.run].filter(nonEmpty).map(sameName)] }));
  else if (!ATTACK_FAMILIES.includes(attack.family)) p.push(`attack.family must be a model family other than the builder's and the checker's (${ATTACK_FAMILIES.join(', ')})`);
  if (!/^sha256:[0-9a-f]{64}$/.test(attack.sha256 ?? '')) p.push('attack.sha256 is missing');
  else if (teamDir && existsSync(teamDir) && nonEmpty(attack.id) && ATTACK_ID.test(attack.id)) {
    const file = join(teamDir, ...attackFile(attack.id).split('/'));
    if (!existsSync(file)) p.push(`the attack ${attack.id} is not in ${teamDir}`);
    else if (sha(readFileSync(file)) !== attack.sha256) p.push(`the attack ${attack.id} does not match its sha256`);
  }

  const verify = record.verify ?? {};
  const checker = verify.checker ?? {};
  if (checker.role !== 'checker' || !nonEmpty(checker.agent) || !nonEmpty(checker.run) || !isDate(checker.date)) p.push('verify.checker must name the checker agent run: role "checker", agent, run, date');
  else if (checker.date > today) p.push('verify.checker.date is in the future');
  if ([checker.agent, checker.run].some((x) => nonEmpty(x) && doer.includes(sameName(x)))) p.push('the checker is the agent that wrote the page');
  const points = verify.points;
  if (!Array.isArray(points) || points.length === 0) p.push('verify.points must hold the checker\'s verdict on every point of the attack');
  else {
    points.forEach((pt, i) => {
      const label = `verify.points[${i}]${nonEmpty(pt?.id) ? ` (${pt.id})` : ''}`;
      if (!nonEmpty(pt?.id) || !nonEmpty(pt?.claim)) p.push(`${label} needs an id and the claim it is about`);
      if (!['upheld', 'dismissed'].includes(pt?.finding)) p.push(`${label} finding must be "upheld" or "dismissed"`);
      if (!nonEmpty(pt?.note)) p.push(`${label} has no note saying what the checker checked`);
      if (pt?.finding === 'upheld' && pt?.fixed !== true) p.push(`${label} was upheld and is not fixed`);
    });
  }
  if (verify.verdict !== 'PASS') p.push('verify.verdict must be PASS: every upheld point fixed');
  const upheld = Array.isArray(points) && points.some((pt) => pt?.finding === 'upheld');
  if (upheld && !/^[0-9a-f]{7,40}$/.test(record.fixes_commit ?? '')) p.push('fixes_commit must name the commit that fixed the upheld points');
  if (!upheld && record.fixes_commit !== null && !/^[0-9a-f]{7,40}$/.test(record.fixes_commit ?? '')) p.push('fixes_commit must be a commit, or null when nothing was upheld');
  if (wasLive) {
    const c = record.corrections ?? {};
    if (!isDate(c.date) || !nonEmpty(c.note)) p.push('corrections needs a date and a note: the template was already live, so say what the review changed on the live page (or that nothing needed correcting)');
  }
  return p;
}

// ---------------------------------------------------------------------------
// Plain pages: the fast lane. A page that states no figure and cites no outside source, and a change to the
// shared unit that only adds, renames or removes a link, pass on a light independent check: three items and
// two screenshots instead of the full rubric, four screenshots and a claims review. Anything else keeps the
// full process; a record that says "plain" and fails a condition below blocks, naming the condition.
// The items are listed here, not in RUBRIC.md, so adding them leaves every other record as it is.

export const PLAIN_LABEL = 'pass (plain)';
export const PLAIN_SHOT_KEYS = ['1366-light', '375-dark'];
export const PLAIN_SHARED_SAMPLES = ['/', '/registry/'];
export const PLAIN_ITEMS = ['P1', 'P2', 'P3'];
const PLAIN_SOURCE_ROOTS = /^(?:src|worker|public|scripts)\//;

const posix_normalize = (p) => pathPosix.normalize(p);
const PLAIN_NOTE_NAMES = /^[A-Z_][A-Z0-9_]*(?:, [A-Z_][A-Z0-9_]*)*$/;
const PLAIN_NOTE_WORDS = /^[A-Za-z][A-Za-z ,'-]{0,60}$/;
/** Whether a claim's source is ClinX's own statement or a file in this repository (not its data: a file under
 *  src/data/ or public/data/ holds outside figures). After a path, one note in brackets is allowed: a list of
 *  constant names such as "(SPONSOR_URL, OTHER_URL)", or a few plain words with no digit and no address.
 *  Anything else is an outside source. */
export function plainSourceOk(source, root) {
  if (typeof source !== 'string') return false;
  if (source === "ClinX's statement") return true;
  const m = /^([A-Za-z0-9_./\[\]-]+?)(?: \(([^()]*)\))?$/.exec(source);
  if (!m) return false;
  const [, path, note] = m;
  // The path must already be in its plainest form: no empty, "." or ".." segment, so no spelling can slip past
  // the folder tests below while still naming the same file.
  if (path.split('/').some((s) => s === '' || s === '.' || s === '..') || posix_normalize(path) !== path) return false;
  if (!(PLAIN_SOURCE_ROOTS.test(path) || path === 'wrangler.jsonc')) return false;
  if (/^(?:src\/data|public\/data|public\/writing)\//.test(path) || /\.(?:json|csv|tsv|geojson|xlsx?)$/i.test(path)) return false;
  if (note !== undefined && !(PLAIN_NOTE_NAMES.test(note) || (PLAIN_NOTE_WORDS.test(note) && !/\b(?:https?|www)\b/i.test(note)))) return false;
  try { return statSync(join(root, path)).isFile(); } catch { return false; }
}

const PLAIN_IMPORT_OK = /^src\/(?:components\/kit|layouts|lib)\//;
/** Problems with what a plain template is made of: it imports only kit components, layouts and library
 *  modules, has no style or script block and imports no stylesheet. */
export function plainBuildProblems(root, id) {
  const abs = sourceOf(root, id);
  if (!abs) return [];
  const text = readFileSync(abs, 'utf8');
  const p = [];
  if (/<style\b/i.test(text)) p.push('plain refused: the template has a <style> block; a page with its own styles needs the full review');
  if (/<script\b/i.test(text)) p.push('plain refused: the template has a <script> block; a page with its own script needs the full review');
  if (/import\.meta\.glob\b/.test(text)) p.push('plain refused: the template reads files with import.meta.glob');
  if (/<link\b[^>]*\brel\s*=\s*["']?stylesheet/i.test(text)) p.push('plain refused: the template links a stylesheet');
  if (/\sstyle\s*=/i.test(text)) p.push('plain refused: the template has an inline style attribute');
  if (/set:html|set:text|\\u00?3c|\\x3c|&lt;|&#0*60;|&#x0*3c;|fromCharCode|String\.raw/i.test(text)) p.push('plain refused: the template writes raw or escaped markup (set:html, an escaped "<", fromCharCode); it needs the full review');
  const specs = new Set();
  for (const re of SPEC.slice(0, 3)) for (const m of text.matchAll(re)) specs.add(m[1]);
  for (const spec of specs) {
    if (/\.(css|scss|sass|less)$/i.test(spec)) { p.push(`plain refused: the template imports a stylesheet (${spec})`); continue; }
    const rel = spec.startsWith('.') ? posix(relative(root, resolve(dirname(abs), spec))) : null;
    if (!rel || !PLAIN_IMPORT_OK.test(rel)) { p.push(`plain refused: the template imports ${spec}; plain allows only src/components/kit/, src/layouts/ and src/lib/ modules`); continue; }
    if (/^src\/components\/kit\/.+\.astro$/.test(rel) && existsSync(join(root, rel)) && /set:html/.test(readFileSync(join(root, rel), 'utf8'))) p.push(`plain refused: the template uses ${rel.split('/').pop()}, which writes raw markup from its props; it needs the full review`);
  }
  return p;
}

/** Problems with a plain template's closure (what the template imports, the shared unit aside): it reaches no
 *  data file, and every file in it other than the page itself is as it was at `base`, a commit on main.
 *  The one exception is a file that is new since base, sits under src/lib/, is code (not data), has no style
 *  or script block and is imported by this template alone: it is part of this page, so it is covered by the
 *  page's own review. A changed kit component or library, which re-keys other pages too, goes to the full
 *  review. Read-only git; it fails closed when the history is not there. */
export function plainClosureProblems(root, id, base, { inputs, commits, mainRef = 'origin/main', sweepBase = SWEEP_BASE }) {
  if (!HEX40.test(base ?? '')) return ['plain refused: base must name a commit on main (all 40 hex digits)'];
  const short = base.slice(0, 12);
  const noHistory = `plain refused: cannot confirm base ${short}: the repository's history or ${mainRef} is not here (check out with fetch-depth 0)`;
  const at = commitOf(base);
  const head = (ref) => { try { return execFileSync('git', ['-C', root, 'rev-parse', '--verify', `${ref}^{commit}`], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; } };
  if (!head(at) || !head(mainRef)) return [noHistory];
  for (const [a, b, why] of [[sweepBase, base, `base ${short} is not at or after the sweep`], [base, mainRef, `base ${short} is not on main (${mainRef})`], [base, 'HEAD', `base ${short} is not in the history of the commit being checked`]]) {
    const ok = gitAncestry(root, a, b);
    if (ok !== true) return [ok === null ? noHistory : `plain refused: ${why}`];
  }
  const p = [];
  for (const f of inputs.ownDataFiles ?? []) p.push(`plain refused: the template reaches the data file ${f}; a page that shows data needs the full review`);
  const own = sourceOf(root, id);
  const ownRel = own ? posix(relative(root, own)) : null;
  const others = [];
  const otherUses = (file) => {
    if (!others.length) {
      const versions = lockVersions(root);
      const shapes = new Map();
      others.push(sharedInputs(root, versions, shapes).files);
      for (const t of [...listTemplates(root), ...listEndpoints(root)]) if (t !== id) others.push(templateInputs(root, t, versions, shapes).files);
    }
    return others.some((files) => files.includes(file));
  };
  for (const f of inputs.files) {
    if (f === ownRel || f.startsWith('node_modules/')) continue;
    const now = readFileSync(join(root, f), 'utf8');
    const was = commits.show(base, f);
    if (was === now) continue;
    if (was !== null) { p.push(`plain refused: ${f} changed since base ${short}; a change to a file other pages use needs the full review`); continue; }
    if (!/^src\/lib\/[^/]+\.(?:ts|js|mjs)$/.test(f) || isData(f)) p.push(`plain refused: ${f} is new since base ${short}; only a new script file (.ts, .js) directly under src/lib/ may be part of a plain page`);
    else if (/<|\bstyle\b|set:html|\bimport\b|\brequire\s*\(/i.test(now)) p.push(`plain refused: the new file ${f} imports another file or holds markup or style; it needs the full review`);
    else if (otherUses(f)) p.push(`plain refused: the new file ${f} is used by other pages as well as this one`);
  }
  if (inputs.packages.length && commits.show(base, 'package-lock.json') !== readFileSync(join(root, 'package-lock.json'), 'utf8')) p.push(`plain refused: package-lock.json changed since base ${short}, and the template uses packages`);
  return p;
}

/** Problems common to both plain records: who reviewed, the three items, the screenshots. `wanted(hash12)`
 *  lists the [key, path] pairs the record must hold, and no others. */
function plainRecordProblems(record, { id, field, hash, wanted, shotsDir, today }) {
  const p = [];
  if (record.kind !== 'plain') p.push('the record\'s kind must be "plain"');
  for (const k of ['baseline', 'carry', 'correction', 'corrections', 'noRegression']) if (record[k] !== undefined) p.push(`a plain record may not carry "${k}"`);
  if (record[field] !== id) p.push(`the record names ${field} ${JSON.stringify(record[field])}, not ${id}`);
  if (record.hash !== hash) p.push(`the ${field} changed since it was reviewed (record ${String(record.hash).slice(0, 19)}…, now ${hash.slice(0, 19)}…): review it again`);
  if (!isDate(record.date)) p.push('the date is missing or not YYYY-MM-DD');
  else if (record.date > today) p.push('the date is in the future');
  if (record.verdict !== 'PASS') p.push('a plain record must have the verdict PASS (a change that fails an item goes through the full review)');
  const reviewer = record.reviewer ?? {};
  const builder = record.builder ?? {};
  if (reviewer.role !== 'checker') p.push('the reviewer must be an independent checker agent (reviewer.role "checker")');
  if (!nonEmpty(reviewer.agent)) p.push('reviewer.agent (the checker\'s name) is missing');
  if (!nonEmpty(reviewer.run)) p.push('reviewer.run (the id of the checker agent\'s run) is missing');
  if (!isDate(reviewer.date)) p.push('reviewer.date (the day of the checker\'s run) is missing or not YYYY-MM-DD');
  else if (reviewer.date > today) p.push('reviewer.date is in the future');
  if (!nonEmpty(builder.agent)) p.push('builder.agent is missing');
  const doer = [builder.agent, builder.run].filter(nonEmpty).map(sameName);
  if ([reviewer.agent, reviewer.run].some((x) => nonEmpty(x) && doer.includes(sameName(x)))) p.push('the reviewer is the agent that built the change');
  const results = record.rubric ?? {};
  for (const item of PLAIN_ITEMS) {
    const r = results[item];
    if (!r) p.push(`plain item ${item} has no result`);
    else if (r.result !== 'PASS') p.push(`plain item ${item} must be PASS (a plain record has no FAIL or N/A)`);
    else if (!nonEmpty(r.note)) p.push(`plain item ${item} has no note saying what was checked`);
  }
  for (const k of Object.keys(results)) if (!PLAIN_ITEMS.includes(k)) p.push(`rubric item ${k} is not a plain item (${PLAIN_ITEMS.join(', ')})`);
  const shots = record.shots ?? {};
  const list = wanted(hash.slice(7, 19));
  for (const key of Object.keys(shots)) if (!list.some(([k]) => k === key)) p.push(`screenshot ${key} is not one a plain record holds`);
  for (const [key, path] of list) {
    const shot = shots[key];
    if (!shot || typeof shot !== 'object' || !nonEmpty(shot.path)) { p.push(`screenshot ${key} is missing (shots["${key}"].path and .sha256)`); continue; }
    if (shot.path !== path) { p.push(`screenshot ${key} must be at ${path} in the screenshot folder (from this version)`); continue; }
    if (!SHA256.test(shot.sha256 ?? '')) { p.push(`screenshot ${key} has no sha256`); continue; }
    if (shotsDir && existsSync(shotsDir)) {
      const file = join(shotsDir, ...shot.path.split('/'));
      if (!existsSync(file)) p.push(`screenshot ${key} (${shot.path}) is not in ${shotsDir}`);
      else if (sha(readFileSync(file)) !== shot.sha256) p.push(`screenshot ${key} (${shot.path}) does not match its sha256`);
    }
  }
  return p;
}

/** Problems that keep a template's "plain" record from passing. Every condition of the fast lane is named.
 *  `built` is the template's built routes when a build is there, else null. */
export function plainTemplateProblems(record, { id, hash, root, reviewsDir = join(root, 'reviews'), built = null, shotsDir = null, inputs = null, commits = null, mainRef = 'origin/main', sweepBase = SWEEP_BASE, today = new Date().toISOString().slice(0, 10) }) {
  const p = [];
  if (!record || typeof record !== 'object') return ['the record is not a JSON object'];
  if (inputs && commits) p.push(...plainClosureProblems(root, id, record.base, { inputs, commits, mainRef, sweepBase }));
  else p.push('plain refused: the template\'s files cannot be compared with base here');
  if (isClaimsTemplate(id)) p.push(`plain refused: ${id} is a claims template (it states figures or claims), so it needs the full page review and the claims review`);
  p.push(...plainBuildProblems(root, id));
  const tables = [];
  const dir = join(reviewsDir, 'claims-tables');
  if (existsSync(dir)) {
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
      let t = null;
      try { t = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { p.push(`plain refused: reviews/claims-tables/${f} is not valid JSON`); continue; }
      if (t?.template === id) tables.push([f, t]);
    }
  }
  if (!tables.length) p.push(`plain refused: no claims table in reviews/claims-tables/ names the template ${id}`);
  for (const [f, t] of tables) {
    if (!Array.isArray(t.claims) || t.claims.length === 0) { p.push(`plain refused: reviews/claims-tables/${f} lists no claims`); continue; }
    for (const c of t.claims) if (!plainSourceOk(c?.source, root)) p.push(`plain refused: claim ${c?.id ?? '?'} in reviews/claims-tables/${f} cites an outside source (${JSON.stringify(c?.source)}); plain allows only "ClinX's statement" or a file in this repository`);
  }
  const samples = record.samples;
  if (!Array.isArray(samples) || samples.length < 1 || samples.length > 3 || !samples.every((x) => nonEmpty(x) && x.startsWith('/'))) p.push('samples must list one to three built pages of the template');
  else if (built && !samples.every((x) => built.includes(x))) p.push(`samples must be pages this template builds (${built.slice(0, 3).join(', ')}${built.length > 3 ? ', …' : ''})`);
  p.push(...plainRecordProblems(record, { id, field: 'template', hash, wanted: (h) => PLAIN_SHOT_KEYS.map((k) => [k, `templates/${id}/${h}/${k}.jpg`]), shotsDir, today }));
  return p;
}

const SITE_HREF = String.raw`/(?!/)[^"'\s<>{}\\]*`;
const LI_LINE = /^<\/?li>$/;
const LINK_LINE = new RegExp(String.raw`^(?:<li>)?<a href="${SITE_HREF}">([^<>{}"]+)</a>(?:</li>)?$`);
const ENTRY_LINE = new RegExp(String.raw`^\{ href: '${SITE_HREF}', label: '([^'<>{}\\]+)' \},?$`);
/** A link's label in a plain change: at most six words, with no digit, `$` or `%` (a figure goes through the
 *  full review). */
const plainLabelOk = (label) => label.trim() !== '' && label.trim().split(/\s+/).length <= 6 && !/[\d$%]/.test(label) && !/\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|hundred|thousand|million)\b/i.test(label);
/** Whether one added or removed line only carries a link or a link's label: a site-relative address and a
 *  short label with no figure. A `{ href, label }` entry counts only in src/lib/site.ts or src/lib/nav.ts (the
 *  caller checks which array it sits in). Blank lines count. */
export const plainLinkLine = (file, line) => {
  const t = line.replace(/\r$/, '').trim();
  if (t === '' || LI_LINE.test(t)) return true;
  const m = LINK_LINE.exec(t) ?? (PLAIN_LINK_FILES.includes(file) ? ENTRY_LINE.exec(t) : null);
  return !!m && plainLabelOk(m[1]);
};
/** How many `<li>` open and `</li>` close on a line that plainLinkLine accepted. */
const liCount = (line) => { const t = line.trim(); return [t.startsWith('<li>') ? 1 : 0, t.endsWith('</li>') ? 1 : 0]; };
/** The 1-based line ranges of the named `export const` arrays in a text of src/lib/site.ts or src/lib/nav.ts. */
const arrayRanges = (text, names) => {
  const lines = text.split('\n');
  const out = [];
  for (const name of names) {
    const start = lines.findIndex((l) => new RegExp(`^export const ${name}\\b`).test(l));
    if (start < 0) continue;
    let end = start;
    if (!/\];\s*$/.test(lines[start])) { end = lines.findIndex((l, i) => i > start && /^\];\s*$/.test(l)); if (end < 0) continue; }
    out.push([start + 1, end + 1]);
  }
  return out;
};
const PLAIN_LINK_ARRAYS = ['NAV', 'OTHER_PRODUCTS'];
/** The files whose NAV and OTHER_PRODUCTS arrays may take a `{ href, label }` entry in a plain change: site.ts
 *  held the menu until it moved to nav.ts. */
const PLAIN_LINK_FILES = ['src/lib/site.ts', 'src/lib/nav.ts'];

/** Problems with the shared review and the shared claims review at `base`: each must have been valid for the
 *  shared unit as it was there (its hash is the unit's hash at base; a full pass, or the "no regression vs
 *  sweep" path checked in full against base). A change that lands unreviewed cannot then be used as a base. */
function plainBaseProblems(root, base, { commits, dir, was, sweepBase, mainRef, shotsDir, teamDir, rubric, sweepBaseline, today }) {
  const p = [];
  const short = base.slice(0, 12);
  const parse = (path) => { try { return JSON.parse(commits.show(base, path) ?? 'null'); } catch { return null; } };
  const rec = parse('reviews/shared/site.json');
  const hash = commits.hashAt(base, SHARED_UNIT, 'shared');
  const textHash = commits.hashAt(base, SHARED_UNIT, 'shared-text');
  if (!hash || !textHash) return [`plain refused: cannot work out the shared unit's hash at base ${short}`];
  const rubricFile = join(dir, 'reviews', 'RUBRIC.md');
  const items = existsSync(rubricFile) ? readRubric(readFileSync(rubricFile, 'utf8')).filter((i) => i.kind === 'template') : rubric;
  const why = `plain refused: the shared review at base ${short} is not valid for base`;
  if (!rec) p.push(`${why} (reviews/shared/site.json is not there)`);
  else if (rec.kind !== undefined) p.push(`${why} (it is a "${rec.kind}" record; use the commit of the last full shared review as base)`);
  else if (rec.carry !== undefined) p.push(`${why} (it is a carried record, which cannot be checked from here; use the commit of the last full shared review as base)`);
  else {
    const rp = recordProblems(rec, { id: SHARED_UNIT, hash, rubric: items, kind: 'shared', shotsDir, root, sweepBase, mainRef, sharedPaths: was.files, recordPath: 'reviews/shared/site.json', provenanceAt: base, today });
    if (rp.length) p.push(`${why}: ${rp.join('; ')}`);
    else if (rec.verdict !== 'PASS') {
      const nr = rec.noRegression === undefined ? null : noRegressionProblems(rec, { kind: 'shared', id: SHARED_UNIT, root: dir, base: sweepBaseline, rubric: items, today });
      if (!nr) p.push(`${why}: it fails and has no "no regression vs sweep" case`);
      else if (nr.problems.length) p.push(`${why}: its "no regression vs sweep" case fails (${nr.problems.join('; ')})`);
    }
  }
  const claims = parse('reviews/claims/shared/site.json');
  const cwhy = `plain refused: the shared claims review at base ${short} is not valid for base`;
  if (!claims) p.push(`${cwhy} (reviews/claims/shared/site.json is not there)`);
  else if (claims.carry !== undefined) p.push(`${cwhy} (it is a carried record, which cannot be checked from here; use the commit of the last full shared review as base)`);
  else {
    const cp = claimsProblems(claims, { id: SHARED_UNIT, hash: textHash, wasLive: true, field: 'shared', teamDir, today });
    if (cp.length) p.push(`${cwhy}: ${cp.join('; ')}`);
  }
  return p;
}

/** Problems with the change to the shared unit between `base` and the working tree: it may only add, rename
 *  or remove links. Read-only git; it fails closed when the history is not there. */
export function plainSharedChangeProblems(root, base, { inputs, shapes, commits, mainRef = 'origin/main', sweepBase = SWEEP_BASE, shotsDir = null, teamDir = null, rubric = [], sweepBaseline = null, today = new Date().toISOString().slice(0, 10) }) {
  const p = [];
  if (!HEX40.test(base ?? '')) return ['plain refused: base must name the commit where the previous shared review passed (all 40 hex digits)'];
  const short = base.slice(0, 12);
  const git = (...args) => { try { return execFileSync('git', ['-C', root, '--literal-pathspecs', ...args], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 }).toString(); } catch { return null; } };
  const noHistory = `plain refused: cannot confirm base ${short}: the repository's history or ${mainRef} is not here (check out with fetch-depth 0)`;
  const at = commitOf(base);
  if (git('rev-parse', '--verify', `${at}^{commit}`) === null || git('rev-parse', '--verify', `${mainRef}^{commit}`) === null) return [noHistory];
  for (const [a, b, why] of [[sweepBase, base, `base ${short} is not at or after the sweep`], [base, mainRef, `base ${short} is not on main (${mainRef})`], [base, 'HEAD', `base ${short} is not in the history of the commit being checked`]]) {
    const ok = gitAncestry(root, a, b);
    if (ok !== true) return [ok === null ? noHistory : `plain refused: ${why}`];
  }
  const dir = commits.treeAt(base);
  if (!dir) return [noHistory];
  const [bv, bs] = commits.cachesFor(dir);
  const was = sharedInputs(dir, bv, bs);
  p.push(...plainBaseProblems(root, base, { commits, dir, was, sweepBase, mainRef, shotsDir, teamDir, rubric, sweepBaseline, today }));
  const shapeSet = (r, i, sh) => [...new Set(i.dataFiles.map((f) => dataShape(join(r, f), sh)))].sort().join('\n');
  if (JSON.stringify(was.files) !== JSON.stringify(inputs.files)) p.push(`plain refused: a file was added to or removed from the shared unit since base ${short} (${[...inputs.files.filter((f) => !was.files.includes(f)), ...was.files.filter((f) => !inputs.files.includes(f))].join(', ')})`);
  if (JSON.stringify(was.packages) !== JSON.stringify(inputs.packages)) p.push(`plain refused: a package the shared unit uses changed since base ${short}`);
  if (shapeSet(dir, was, bs) !== shapeSet(root, inputs, shapes)) p.push(`plain refused: the shape of a data file the shared unit reads changed since base ${short}`);
  // The change is read against the working tree, so an edit not yet committed counts.
  const names = git('diff', '--no-renames', '--name-status', at);
  if (names === null) return [...p, noHistory];
  for (const line of names.split('\n').filter(Boolean)) {
    const file = line.split('\t').slice(1).join('\t');
    if (/^src\/(?:styles|components)\//.test(file)) p.push(`plain refused: ${file} changed; a stylesheet or component change needs the full shared review`);
  }
  const files = [...new Set([...inputs.files, ...was.files])].filter((f) => !f.startsWith('node_modules/'));
  const diff = git('diff', '--no-renames', '--no-ext-diff', '-U0', at, '--', ...files);
  if (diff === null) return [...p, noHistory];
  const arrays = new Map(PLAIN_LINK_FILES.map((f) => [f, {
    old: arrayRanges(commits.show(base, f) ?? '', PLAIN_LINK_ARRAYS),
    now: arrayRanges(existsSync(join(root, f)) ? readFileSync(join(root, f), 'utf8') : '', PLAIN_LINK_ARRAYS),
  }]));
  const within = (ranges, n) => ranges.some(([a, b]) => n >= a && n <= b);
  let file = null;
  let inHunk = false;
  let oldNo = 0;
  let newNo = 0;
  const bad = new Map();
  const note = (f, why) => bad.set(f, [...(bad.get(f) ?? []), why]);
  const li = new Map();
  for (const line of diff.split('\n')) {
    const head = /^diff --git a\/(.+) b\/(.+)$/.exec(line);
    if (head) { file = head[2]; inHunk = false; continue; }
    if (/^Binary files /.test(line)) { note(file, 'a binary change'); continue; }
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) { inHunk = true; oldNo = Number(hunk[1]); newNo = Number(hunk[2]); continue; }
    if (!inHunk || !(line.startsWith('+') || line.startsWith('-'))) continue;
    const added = line.startsWith('+');
    const text = line.slice(1);
    const n = added ? newNo++ : oldNo++;
    if (!plainLinkLine(file, text)) { note(file, line.length > 90 ? line.slice(0, 90) + '…' : line); continue; }
    if (arrays.has(file) && ENTRY_LINE.test(text.trim()) && !within(added ? arrays.get(file).now : arrays.get(file).old, n)) note(file, `${line.trim()} (an entry outside ${PLAIN_LINK_ARRAYS.join(' and ')})`);
    const [open, close] = liCount(text);
    const c = li.get(file) ?? [0, 0];
    const sign = added ? 1 : -1;
    li.set(file, [c[0] + sign * open, c[1] + sign * close]);
  }
  // Over the whole diff of a file, the <li> lines added minus removed must equal the </li> lines added minus removed.
  for (const [f, [open, close]] of li) if (open !== close) note(f, `<li> and </li> lines do not balance (net ${open} open, ${close} close)`);
  for (const [f, lines] of bad) p.push(`plain refused: ${f} has a changed line that is not a plain link or a link's label (${lines.slice(0, 2).join(' | ')}${lines.length > 2 ? ` | +${lines.length - 2} more` : ''}); plain allows a site-relative link with a short label of no more than six words and no figure`);
  return p;
}

/** Problems that keep the shared unit's "plain" record from passing. When it passes, it covers the shared
 *  claims review as well. */
export function plainSharedProblems(record, { hash, inputs, shapes, root, commits, mainRef, sweepBase, shotsDir = null, teamDir = null, rubric = [], sweepBaseline = null, today = new Date().toISOString().slice(0, 10) }) {
  if (!record || typeof record !== 'object') return ['the record is not a JSON object'];
  const p = [];
  if (JSON.stringify(record.samples) !== JSON.stringify(PLAIN_SHARED_SAMPLES)) p.push(`samples must be exactly ${PLAIN_SHARED_SAMPLES.join(', ')}`);
  p.push(...plainRecordProblems(record, {
    id: SHARED_UNIT, field: 'shared', hash, shotsDir, today,
    wanted: (h) => PLAIN_SHARED_SAMPLES.flatMap((route) => PLAIN_SHOT_KEYS.map((k) => [`after/${sampleSlug(route)}/${k}`, `shared/${SHARED_UNIT}/${h}/after/${sampleSlug(route)}/${k}.jpg`])),
  }));
  p.push(...plainSharedChangeProblems(root, record.base, { inputs, shapes, commits, mainRef, sweepBase, shotsDir, teamDir, rubric, sweepBaseline, today }));
  return p;
}

/**
 * Runs the gate. Each template ends in one state:
 *   pass     a valid PASS record for its current hash
 *   owes     unchanged since the gate started and no PASS yet (does not block while the exemption is on)
 *   block    new or changed, with no valid PASS for its current hash (or the exemption is off)
 */
export function checkReviews({ root, reviewsDir, pin = START_PIN, sweepPin = SWEEP_PIN, sweepBase = SWEEP_BASE, mainRef = 'origin/main', exemption = OWES_REVIEW_EXEMPTION, today, shotsDir = process.env.REVIEW_SHOTS_DIR || null, teamDir = process.env.REVIEW_TEAM_DIR || null, dist = join(root, 'dist'), datasetShape = datasetShapeProblems }) {
  const commits = gitCommits(root);
  try { return checkAll({ root, reviewsDir, pin, sweepPin, sweepBase, mainRef, exemption, today, shotsDir, teamDir, dist, commits, datasetShape }); } finally { commits.done(); }
}

function checkAll({ root, reviewsDir, pin, sweepPin, sweepBase, mainRef, exemption, today, shotsDir, teamDir, dist, commits, datasetShape }) {
  const results = [];
  const blocking = (target, problems) => results.push({ id: target, state: 'block', problems });
  let start = { template: {}, endpoint: {}, shared: {}, sharedText: {} };
  const startPath = join(reviewsDir, '_templates-at-start.json');
  if (!existsSync(startPath)) blocking('reviews/_templates-at-start.json', ['missing']);
  else {
    const raw = readFileSync(startPath, 'utf8');
    if (sha(raw) !== pin) blocking('reviews/_templates-at-start.json', ['the start list was changed; it is frozen. Review the template instead']);
    else { const s = JSON.parse(raw); start = { template: s.templates ?? {}, endpoint: s.endpoints ?? {}, shared: s.shared ?? {}, sharedText: s.sharedText ?? {} }; }
  }
  // The sweep baseline is optional (without it no correction can pass), but frozen when present.
  let base = null;
  const basePath = join(reviewsDir, SWEEP_BASELINE);
  if (existsSync(basePath)) {
    const raw = readFileSync(basePath, 'utf8');
    if (sha(raw) !== sweepPin) blocking(`reviews/${SWEEP_BASELINE}`, ['the sweep baseline was changed; it is frozen']);
    else base = JSON.parse(raw);
  }
  // The history rewrite's map is frozen too: while it is not as pinned, nothing is mapped (and this blocks).
  const rewritePath = join(reviewsDir, HISTORY_REWRITE);
  if (existsSync(rewritePath)) {
    const rw = rewriteProblems(readFileSync(rewritePath, 'utf8'));
    if (rw.length) blocking(`reviews/${HISTORY_REWRITE}`, rw);
  }
  const rubricPath = join(reviewsDir, 'RUBRIC.md');
  const items = existsSync(rubricPath) ? readRubric(readFileSync(rubricPath, 'utf8')) : [];
  const rubricOf = { template: items.filter((i) => i.kind === 'template'), endpoint: items.filter((i) => i.kind === 'endpoint') };
  rubricOf.shared = rubricOf.template;
  if (!rubricOf.template.length || !rubricOf.endpoint.length) blocking('reviews/RUBRIC.md', ['missing, or no page or endpoint items found']);

  const versions = lockVersions(root);
  const shapes = new Map();
  // Carried records (see "Carry-forward"): the build's files per unit, read once when a carry needs them.
  let outputs = null;
  // The built pages of every template, read once when a plain record needs them.
  let builtPages = null;
  // Units whose carried record or carried start fails its checks: these block in every run, --warn included
  // (a pull request's run checks the pages main will get, so a carry is confirmed before it can land).
  // Only a carry this change adds or changes (its file differs from main's) fails the run this way: one already
  // on main is governed as before (a warning in --warn, blocking in the blocking runs).
  const carryFailed = new Set();
  const fromMain = (path) => { const rel = posix(relative(root, path)); const now = existsSync(path) ? readFileSync(path, 'utf8') : null; return now !== null && commits.show(mainRef, rel) !== now; };
  const failed = (keys, path, p) => { if (p.length && fromMain(path)) for (const k of keys) carryFailed.add(k); return p; };
  // A carry with derived checksums stands only while each checksummed file's endpoint passes at its current hash:
  // checked once every unit's state is known, below.
  const derived = [];
  const needs = (keys, rec, p, path) => {
    const list = rec?.carry?.checksums;
    if (p.length || list === undefined) return p;
    // Checked in full by checksumProblems; a carry already on main whose context moved skips that, so the shape is checked here too.
    if (!Array.isArray(list) || !list.every((x) => x && nonEmpty(x.file) && nonEmpty(x.of))) return ['carry.checksums must list each derived checksum: { file, of, old, new }'];
    derived.push({ keys, checksums: list, path });
    return p;
  };
  const carry = (rec, { kind, unitKind, hashKind = unitKind, id, hash, inputs, recordPath }) => {
    if (rec?.carry === undefined) return [];
    if (outputs === null) outputs = dist && existsSync(dist) ? unitOutputs(root, dist) : new Map();
    const keys = [`${kind === 'claims' ? 'claims' : kind}|${kind === 'claims' && unitKind === 'shared' ? `shared/${id}` : id}`];
    return needs(keys, rec, failed(keys, recordPath, carryProblems(rec, { kind, unitKind, hashKind, id, hash, root, recordRel: posix(relative(root, recordPath)), dist, outputs, context: carryContext(root, inputs, versions, shapes), commits, mainRef, reviewsDir, datasetShape, teamDir, today })), recordPath);
  };
  // A carried shared record's provenance is checked at carry.base, so its paths are the shared files there as well
  // as here: a shared file the carry removed or added still counts.
  const provenancePaths = (kind, record, inputs) => {
    if (kind !== 'shared' || !HEX40.test(record?.carry?.base ?? '')) return inputs.files;
    const dir = commits.treeAt(record.carry.base);
    return dir ? [...new Set([...inputs.files, ...sharedInputs(dir, ...(commits.cachesFor?.(dir) ?? [])).files])].sort() : inputs.files;
  };
  const all = [['shared', SHARED_UNIT], ...listTemplates(root).map((id) => ['template', id]), ...listEndpoints(root).map((id) => ['endpoint', id])];
  for (const [kind, id] of all) {
    const inputs = kind === 'shared' ? sharedInputs(root, versions, shapes) : templateInputs(root, id, versions, shapes);
    const hash = inputs.hash;
    const recordPath = join(reviewsDir, recordPathOf(id, kind));
    let record = null;
    let problems = [];
    if (existsSync(recordPath)) {
      try { record = JSON.parse(readFileSync(recordPath, 'utf8')); } catch { problems = ['the record is not valid JSON']; }
      if (record?.kind === 'plain') {
        if (kind === 'shared') problems = plainSharedProblems(record, { hash, inputs, shapes, root, commits, mainRef, sweepBase, shotsDir, teamDir, rubric: rubricOf.shared, sweepBaseline: base, today });
        else if (kind === 'template') {
          builtPages ??= dist && existsSync(dist) ? pagesByTemplate(listTemplates(root), dist).pages : new Map();
          const routes = builtPages.get(id)?.map((x) => x.route) ?? [];
          problems = plainTemplateProblems(record, { id, hash, root, reviewsDir, built: routes.length ? routes : null, shotsDir, inputs, commits, mainRef, sweepBase, today });
        } else problems = ['a plain record is for a page template or the shared unit only'];
      } else if (record) {
        const shotsHash = /^sha256:[0-9a-f]{64}$/.test(record.carry?.reviewedAt ?? '') ? record.carry.reviewedAt : hash;
        problems = recordProblems(record, { id, hash, rubric: rubricOf[kind], kind, shotsHash, shotsDir, root, sweepBase, mainRef, sharedPaths: provenancePaths(kind, record, inputs), recordPath: posix(relative(root, recordPath)), today });
        if (problems.length === 0) problems = carry(record, { kind, unitKind: kind, id, hash, inputs, recordPath });
      }
    }
    const was = start[kind][id];
    // A carried start (reviews/carried/…) keeps a unit that owes its review "unchanged since the gate started"
    // across a change readers cannot see, or see only as reworded text checked on its own.
    let startCarried = false;
    let startProblems = [];
    const startFile = kind === 'shared' ? null : join(reviewsDir, startCarryPathOf(id, kind));
    if (was !== hash && startFile && existsSync(startFile)) {
      let sc = null;
      try { sc = JSON.parse(readFileSync(startFile, 'utf8')); } catch { /* reported below */ }
      // A template's carried start also keeps its claims review unchanged since the gate started: both count.
      // One left on main from an earlier hash is stale: its file is main's, so it is not marked.
      const scProblems = needs([`${kind}|${id}`, `claims|${id}`], sc, failed([`${kind}|${id}`, `claims|${id}`], startFile, sc === null ? ['the carried start is not valid JSON'] : carryProblems(sc, { kind, unitKind: kind, id, hash, root, recordRel: posix(relative(root, startFile)), dist, outputs: (outputs ??= dist && existsSync(dist) ? unitOutputs(root, dist) : new Map()), context: carryContext(root, inputs, versions, shapes), commits, mode: 'start', startHash: was, mainRef, reviewsDir, datasetShape, teamDir, today })), startFile);
      if (scProblems.length === 0) startCarried = true;
      else startProblems = scProblems.map((x) => `carried start: ${x}`);
    }
    const unchanged = was === hash || startCarried;

    // The claims review of the same template, on the same hash. The shared unit has one too, keyed on its
    // text: its files without the stylesheets and fonts (a change to the look alone needs none).
    let claimsResult = null;
    const plainOk = record?.kind === 'plain' && problems.length === 0;
    // A valid plain shared record covers the shared claims review too.
    if (kind === 'shared' && plainOk) claimsResult = { id: `shared/${id}`, kind: 'claims', state: 'pass', plain: true, label: PLAIN_LABEL, problems: [] };
    else if ((kind === 'template' && isClaimsTemplate(id)) || kind === 'shared') {
      const claimsId = kind === 'shared' ? `shared/${id}` : id;
      const claimsHash = kind === 'shared' ? inputs.textHash : hash;
      const claimsWas = kind === 'shared' ? start.sharedText[id] : was;
      let claimsStartCarried = false;
      let claimsStartProblems = [];
      const claimsStartFile = kind === 'shared' ? join(reviewsDir, startCarryPathOf(claimsId, 'claims')) : null;
      if (claimsWas !== claimsHash && claimsStartFile && existsSync(claimsStartFile)) {
        let sc = null;
        try { sc = JSON.parse(readFileSync(claimsStartFile, 'utf8')); } catch { /* reported below */ }
        const scProblems = needs([`claims|${claimsId}`], sc, failed([`claims|${claimsId}`], claimsStartFile, sc === null ? ['the carried start is not valid JSON'] : carryProblems(sc, { kind: 'claims', unitKind: 'shared', hashKind: 'shared-text', id, hash: claimsHash, root, recordRel: posix(relative(root, claimsStartFile)), dist, outputs: (outputs ??= dist && existsSync(dist) ? unitOutputs(root, dist) : new Map()), context: carryContext(root, inputs, versions, shapes), commits, mode: 'start', startHash: claimsWas, mainRef, reviewsDir, datasetShape, teamDir, today })), claimsStartFile);
        if (scProblems.length === 0) claimsStartCarried = true;
        else claimsStartProblems = scProblems.map((x) => `carried start: ${x}`);
      }
      const claimsUnchanged = claimsWas === claimsHash || (kind === 'template' && startCarried) || claimsStartCarried;
      const claimsPath = join(reviewsDir, recordPathOf(claimsId, 'claims'));
      let claims = null;
      let claimProblems = ['no claims record'];
      if (existsSync(claimsPath)) {
        try { claims = JSON.parse(readFileSync(claimsPath, 'utf8')); } catch { claimProblems = ['the claims record is not valid JSON']; }
        if (claims) claimProblems = claimsProblems(claims, { id, hash: claimsHash, wasLive: claimsWas !== undefined, field: kind === 'shared' ? 'shared' : 'template', teamDir, today });
        if (claims && claimProblems.length === 0) claimProblems = carry(claims, { kind: 'claims', unitKind: kind, hashKind: kind === 'shared' ? 'shared-text' : kind, id, hash: claimsHash, inputs, recordPath: claimsPath });
      }
      if (claimProblems.length === 0) claimsResult = { id: claimsId, kind: 'claims', state: 'pass', ...(claims.carry ? { carried: claims.carry.output } : {}), problems: [] };
      else if (claimsUnchanged && exemption) claimsResult = { id: claimsId, kind: 'claims', state: 'owes', problems: claimProblems };
      else claimsResult = { id: claimsId, kind: 'claims', state: 'block', problems: claimsUnchanged ? claimProblems : [claimsWas ? 'changed since the gate started' : `new ${kind}`, ...(kind === 'template' ? startProblems : claimsStartProblems), ...claimProblems] };
    }

    const correction = kind === 'template' && record?.kind === 'correction' && problems.length === 0
      ? correctionProblems(record, { id, root, inputs, base, claimsOk: claimsResult?.state === 'pass', today }) : null;
    const noRegression = record?.noRegression !== undefined && problems.length === 0
      ? noRegressionProblems(record, { kind, id, root, base, rubric: rubricOf[kind], today }) : null;
    if (plainOk) results.push({ id, kind, state: 'pass', plain: true, label: PLAIN_LABEL, problems: [] });
    else if (record && problems.length === 0 && record.verdict === 'PASS' && record.kind === undefined && !noRegression) results.push({ id, kind, state: 'pass', ...(record.carry ? { carried: record.carry.output } : {}), problems: [] });
    else if (correction && correction.length === 0) {
      const owes = record.correction.owes;
      results.push({ id, kind, state: 'pass', correction: true, owes, label: `pass (correction; owes ${owes.join(', ')})`, problems: [] });
    } else if (noRegression && noRegression.problems.length === 0) {
      results.push({ id, kind, state: 'pass', noRegression: true, owes: noRegression.owes, label: NO_REGRESSION_LABEL, problems: [] });
    } else {
      const failedItems = record?.rubric ? Object.entries(record.rubric).filter(([, r]) => r?.result === 'FAIL').map(([k]) => k) : [];
      const why = problems.length ? problems
        : record?.kind === 'correction' ? [`correction refused: ${correction.join('; ')}`]
        : noRegression ? [`"no regression vs sweep" refused: ${noRegression.problems.join('; ')}`]
        : record ? [`review verdict FAIL (${failedItems.join(', ')}): fix the ${kind} and have it reviewed again`]
        : ['no review record'];
      if (unchanged && exemption) results.push({ id, kind, state: 'owes', problems: why });
      else results.push({ id, kind, state: 'block', problems: unchanged ? why : [was ? 'changed since the gate started' : `new ${kind}`, ...startProblems, ...why] });
    }
    if (claimsResult) results.push(claimsResult);
  }
  // Derived checksums: each checksummed file's endpoint must pass (a review, a correction, or a valid carry) at
  // its current hash. Otherwise the units whose carry rests on it block.
  const endpointState = new Map(results.filter((r) => r.kind === 'endpoint').map((r) => [r.id, r.state]));
  for (const d of derived) {
    const why = [];
    for (const c of d.checksums) {
      const e = endpointOf(outputs, c.of);
      if (e && endpointState.get(e) !== 'pass') why.push(`the checksum of ${c.of} on ${c.file} is derived only while its endpoint ${e} passes at its current hash, and it does not (${endpointState.get(e) ?? 'no state'}): review the endpoint`);
    }
    if (!why.length) continue;
    // A carry this change adds or changes fails the run, as any failed carry does.
    if (fromMain(d.path)) for (const k of d.keys) carryFailed.add(k);
    for (const r of results) if (d.keys.includes(`${r.kind}|${r.id}`)) { r.state = 'block'; r.problems = [...r.problems, ...why]; delete r.carried; }
  }
  for (const r of results) if (carryFailed.has(`${r.kind}|${r.id}`)) r.carryFailed = true;
  return results;
}

/** Claims rows whose check is still owed (scripts/claims-drift.mjs marks a row it rewrote "OWED <day>: ..."),
 *  as "<file> <id>". Such a row's words are not yet checked against the data, so it must not publish. */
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

function main(argv) {
  const opt = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
  const root = resolve(opt('--root', here));
  const reviewsDir = resolve(opt('--reviews', join(root, 'reviews')));
  const want = opt('--hash', null);
  if (want === `shared/${SHARED_UNIT}`) { console.log(sharedInputs(root).hash); return 0; }
  if (want === `shared/${SHARED_UNIT}/text`) { console.log(sharedInputs(root).textHash); return 0; }
  if (want) {
    if (!sourceOf(root, want)) { console.error(`check-page-reviews: no template or endpoint src/pages/${want}(.astro|.ts|.js) or ${Object.keys(EXTRA_ENDPOINTS).join(', ')}`); return 1; }
    console.log(templateInputs(root, want).hash);
    return 0;
  }
  if (argv.includes('--plan')) {
    const dist = resolve(opt('--dist', join(root, 'dist')));
    const ids = listTemplates(root);
    const { pages, unmatched } = pagesByTemplate(ids, dist);
    const versions = lockVersions(root);
    const shapes = new Map();
    const plan = ids.map((id) => {
      const inputs = templateInputs(root, id, versions, shapes);
      const built = pages.get(id);
      return { template: id, route: routeOf(id), hash: inputs.hash, pages: built.length, samples: sampleOf(built), files: inputs.files, dataFiles: inputs.dataFiles.length, packages: inputs.packages };
    });
    const endpoints = listEndpoints(root).map((id) => {
      const inputs = templateInputs(root, id, versions, shapes);
      return { endpoint: id, hash: inputs.hash, files: inputs.files, dataFiles: inputs.dataFiles.length, packages: inputs.packages };
    });
    const si = sharedInputs(root, versions, shapes);
    const shared = { unit: SHARED_UNIT, hash: si.hash, textHash: si.textHash, samples: SHARED_SAMPLES, files: si.files, dataFiles: si.dataFiles.length, packages: si.packages };
    console.log(JSON.stringify({ templates: plan, endpoints, shared, unmatched }, null, 1));
    return 0;
  }
  const warn = argv.includes('--warn');
  const results = checkReviews({ root, reviewsDir, dist: resolve(opt('--dist', join(root, 'dist'))), shotsDir: opt('--shots', process.env.REVIEW_SHOTS_DIR || null), teamDir: opt('--team', process.env.REVIEW_TEAM_DIR || null) });
  const count = (s) => results.filter((r) => r.state === s).length;
  for (const r of results.filter((r) => r.state === 'block')) {
    const line = `${r.kind ?? 'file'} ${r.id}: ${r.problems.join('; ')}`;
    console.log(warn ? `::warning title=Review needed before publishing::${line}` : `  BLOCKS  ${line}`);
  }
  for (const r of results.filter((r) => r.state === 'owes')) console.log(`  owes review  ${r.kind} ${r.id}: ${r.problems.join('; ')}`);
  const across = { identical: 'cannot see', reworded: 'see only as reworded text, checked on its own', display: 'see only as text made into links (a declared display-only pattern, checked across every page)' };
  for (const r of results.filter((r) => r.carried)) console.log(`  pass (carried, output ${r.carried})  ${r.kind} ${r.id}: its review carries forward across a change readers ${across[r.carried] ?? 'see'}`);
  for (const r of results.filter((r) => r.plain)) console.log(`  ${r.label}  ${r.kind} ${r.id}: no figures or outside sources${r.kind === 'template' ? '' : ' (links and labels only)'}; passed on the light independent check`);
  for (const r of results.filter((r) => r.correction)) console.log(`  ${r.label}  template ${r.id}: published as a correction; its failed items are still owed`);
  for (const r of results.filter((r) => r.noRegression)) console.log(`  ${r.label}  ${r.kind} ${r.id}: its remaining FAILs are page items that failed at the sweep or measured no worse than main${Object.keys(r.owes).length ? `; now also owed: ${Object.entries(r.owes).map(([t, i]) => `${t}: ${i.join(', ')}`).join('; ')}` : ''}`);
  const of = (k) => results.filter((r) => r.kind === k);
  const owed = (k) => of(k).filter((r) => r.state === 'owes').length;
  const corrections = results.filter((r) => r.correction);
  console.log(`check-page-reviews: ${count('pass')} passed${corrections.length ? ` (${corrections.length} as a correction, still owing ${corrections.map((r) => `${r.id}: ${r.owes.join(', ')}`).join('; ')})` : ''}, ${count('owes')} owe a review (not blocking until the sweep ends), ${count('block')} block publishing. Owed: ${owed('shared')} of ${of('shared').length} shared review, ${owed('template')} of ${of('template').length} page reviews, ${owed('endpoint')} of ${of('endpoint').length} endpoint reviews, ${owed('claims')} of ${of('claims').length} claims reviews. See reviews/README.md.`);
  const owedRows = owedClaimsRows(reviewsDir);
  for (const row of owedRows) console.log(`${warn ? '::warning title=Claims row not yet checked::' : '  BLOCKS  '}claims row ${row}: its check is owed (it starts "OWED "); check its words against the data and write the check before publishing`);
  const carryFails = results.filter((r) => r.carryFailed);
  for (const r of carryFails) console.log(`${warn ? '::error title=A carried record fails its checks::' : '  CARRY FAILS  '}${r.kind} ${r.id}: ${r.problems.join('; ')}`);
  return ((count('block') || owedRows.length) && !warn) || carryFails.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
