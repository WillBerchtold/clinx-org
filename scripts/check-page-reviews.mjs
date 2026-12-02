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
//   node scripts/check-page-reviews.mjs --warn    same report as GitHub warnings, exit 0 (pull requests)
//   node scripts/check-page-reviews.mjs --hash health-centers/index   (or --hash data/[file].csv)
//                                                 print one template's or endpoint's current hash
//   node scripts/check-page-reviews.mjs --plan    JSON: every template, its hash, its built pages and
//                                                 a review sample (needs dist/; for reviewers)
// Options: --root <repo folder>, --dist <folder>, --reviews <folder>, --team <folder> (the folder holding
// team/results/, where the claims attacks are kept; default $REVIEW_TEAM_DIR; checked against each
// claims record's sha256 when present), --shots <folder> (where the
// screenshots are kept, outside the repository; default $REVIEW_SHOTS_DIR. When the folder exists,
// each record's screenshots must be in it and match their sha256; in CI it does not, and only the
// record's paths and digests are checked).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** On while the first sweep is open: an unchanged, never-passed template owes a review but does not block.
 *  Switched off (in a reviewed pull request) once every template has a PASS. */
export const OWES_REVIEW_EXEMPTION = true;

/** The sha256 of reviews/_templates-at-start.json as written when the gate started. It is frozen: it only
 *  tells "unchanged since the gate started" from "changed", and never counts as a pass. */
export const START_PIN = 'sha256:05c83b281689154ca952afd4865d79259c2e11076be34c2a86f9c018864e3615';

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
// layouts, src/lib/site.ts (the menu and links), and the stylesheets and components that more than
// SHARED_MIN templates use (listed in SHARED_FILES; a test keeps the list current). A change to a shared
// file blocks until the shared review passes, and no longer re-keys every template. Data reached through
// a shared file still counts in each template's hash.
export const SHARED_UNIT = 'site';
export const SHARED_MIN = 25;
export const SHARED_DIRS = [/^src\/styles\//, /^src\/components\//];
export const SHARED_FILES = ['src/components/Arrow.astro', 'src/components/PageHead.astro', 'src/components/Wordmark.astro', 'src/styles/layout.css', 'src/styles/tokens.css'];
export const ALWAYS_SHARED = [/^src\/layouts\//, /^src\/lib\/site\.ts$/];
export const isShared = (path) => ALWAYS_SHARED.some((re) => re.test(path)) || SHARED_FILES.includes(path);
// The fixed sample the shared review is scored on: home, the registry, a scorecard state page, health
// centers, one writing piece and one tool; screenshots before and after the change, at every view.
// Files that hold only the look; a shared change to these alone needs no claims review.
// A CSS `content:` value: text a stylesheet puts on the page, which counts for the claims review.
const CSS_TEXT = /(?<![-\w])content\s*:\s*([^;}]*)/gi;
export const LOOK_ONLY = /\.(css|scss|sass|less|woff2?|ttf|otf|eot)$/i;
// The shared review's "before" screenshots must come from main: from a commit on the history of the
// commit being published, at or after the sweep (SWEEP_BASE).
export const SWEEP_BASE = '10a1e231bf687d37b7872d78e33e1090f76afa63';
export const SHARED_SAMPLES = ['/', '/registry/', '/scorecard/mn/', '/health-centers/', '/writing/whose-pharmacies/', '/tools/file-check/'];
export const sampleSlug = (route) => route.replace(/^\/|\/$/g, '').replace(/\//g, '_') || 'home';

// The frozen first sweep that a correction is measured against: each template's hash and failed items
// then, and the sha256 of every file it used (reviews/_sweep-at-start.json, written by
// reviews/tools/sweep-baseline.mjs from main at 10a1e23).
export const SWEEP_PIN = 'sha256:b7450dbb5160e93ca354e7094a0ba5a6c1ca268a383db63d982ed96596120b87';
export const SWEEP_BASELINE = '_sweep-at-start.json';

// Files a correction may not change: they hold the page's look, not its text or data.
export const LAYOUT = [/\.(css|scss|sass|less)$/i, /^src\/styles\//, /^src\/layouts\//, /^src\/components\//, /^src\/scripts\//, /^public\//, /^node_modules\//];
export const isLayoutFile = (path) => LAYOUT.some((re) => re.test(path));

// Files the site serves that a build step writes rather than a source file in src/pages: each is reviewed
// as an endpoint, keyed on the script that writes it.
export const EXTRA_ENDPOINTS = { 'sitemap.xml': 'scripts/sitemap.mjs' };

export const EXTRA_ROUTES = { '/tools/schedule-designer/clinx-schedule-designer.html': 'tools/schedule-designer/index' };

const sha = (data) => 'sha256:' + createHash('sha256').update(data).digest('hex');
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
      try { shape = sha(shapeOf(JSON.parse(text))); } catch { shape = 'unparsed:' + sha(text); }
    }
    cache.set(abs, shape);
  }
  return cache.get(abs);
}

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
  const packages = new Set();
  const seen = new Set();
  const queue = starts.map((abs) => [abs, false]);
  while (queue.length) {
    const [abs, viaShared] = queue.pop();
    const rel = posix(relative(root, abs));
    if (rel.startsWith('..')) continue;
    if (isData(rel)) { data.add(rel); continue; }
    const outside = split && (viaShared || isShared(rel));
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
  const parts = list.map((f) => `${f}\n${sha(readFileSync(join(root, f), 'utf8').replace(/\r\n?/g, '\n'))}`);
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
  return { files: list, dataFiles: [...data].sort(), packages: [...packages].sort(), hash: sha(parts.join('\n')), textHash: sha(textParts.join('\n')) };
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
  // src/lib/site.ts is shared whether or not a layout imports it, so it is always in the unit.
  return [...new Set([...layouts, 'src/lib/site.ts', ...SHARED_FILES].filter((f) => existsSync(join(root, f))))].filter((f) => isShared(f) && !isData(f)).sort();
}

/** The shared unit: every shared file and everything it imports, followed to the end (data by shape). */
export function sharedInputs(root, versions = lockVersions(root), shapes = new Map()) {
  return walkInputs(root, sharedFiles(root).map((f) => join(root, f)), { split: false, versions, shapes });
}

/** The files under SHARED_DIRS that more than SHARED_MIN templates use (what SHARED_FILES must list). */
export function sharedCandidates(root) {
  const versions = lockVersions(root);
  const shapes = new Map();
  const uses = new Map();
  for (const id of listTemplates(root)) for (const f of templateInputs(root, id, versions, shapes, { split: false }).files) uses.set(f, (uses.get(f) ?? 0) + 1);
  return [...uses].filter(([f, n]) => n > SHARED_MIN && SHARED_DIRS.some((re) => re.test(f))).map(([f]) => f).sort();
}

/** true when commit `a` is `b` or one of its ancestors, false when it is not, null when git or the
 *  history is not there to say. Read only. */
export function gitAncestry(root, a, b) {
  try {
    execFileSync('git', ['-C', root, 'merge-base', '--is-ancestor', a, b], { stdio: 'ignore' });
    return true;
  } catch (e) {
    if (e?.status === 1) return false;
    return null;
  }
}

/** Problems with where a shared review's "before" screenshots came from. They must be from main: a commit
 *  at or after the sweep base, on main (`mainRef`), and current: on a branch, no commit on main between it
 *  and where the branch left main changed a shared file, except the landed reviewed change itself; on main
 *  itself, only the one change under review did. Read-only git; fails closed when the history is not there. */
export function provenanceProblems(root, commit, { sweepBase = SWEEP_BASE, mainRef = 'origin/main', paths = [], recordPath = null } = {}) {
  const short = commit.slice(0, 12);
  const git = (...args) => { try { return execFileSync('git', ['-C', root, ...args], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; } };
  const noHistory = `cannot confirm that before.commit ${short} is on main: the repository's history or ${mainRef} is not here (check out with fetch-depth 0)`;
  const head = git('rev-parse', '--verify', 'HEAD^{commit}');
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
  const touched = upTo === null ? null : git('log', '--format=%H', `${commit}..${upTo}`, '--', ...paths);
  if (touched === null) return [noHistory];
  const n = touched ? touched.split('\n').length : 0;
  // On a branch, the one shared commit main allows is accepted too when it is the landed, reviewed one:
  // the only shared change on main since before.commit, it carried the shared review
  // record, and neither the shared files nor that record changed from it to the commit being checked.
  // Fails closed.
  const landed = !onMain && n === 1 && nonEmpty(recordPath)
    && nonEmpty(git('log', '-1', '--format=%H', `${touched}^!`, '--', recordPath))
    && git('diff', '--name-only', touched, head, '--', ...paths, recordPath) === '';
  if (n > (onMain ? 1 : 0) && !landed) return [`before.commit ${short} is out of date: ${onMain ? n - 1 : n} later commit(s) on main changed the shared files; shoot "before" again from ${onMain ? 'the commit before the change' : 'where this branch left main'}`];
  return [];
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
  const out = { sha256: sha(text) };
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
export function recordProblems(record, { id, hash, rubric, kind = 'template', shotsDir = null, root = '.', sweepBase = SWEEP_BASE, mainRef = 'origin/main', sharedPaths = [], recordPath = null, today = new Date().toISOString().slice(0, 10) }) {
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
    else p.push(...provenanceProblems(root, before.commit, { sweepBase, mainRef, paths: sharedPaths, recordPath }));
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
  const hash12 = hash.slice(7, 19);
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
      const file = join(teamDir, ...r.raw.split('/').slice(1));
      if (!existsSync(file)) p.push(`${label}: the raw output ${r.raw} is not in ${teamDir}`);
      else if (sha(readFileSync(file)) !== r.sha256) p.push(`${label}: the raw output ${r.raw} does not match its sha256`);
    }
  });
  return p;
}

/** Problems that make a claims record unusable for this template at this hash. `wasLive` is true when the
 *  template was already live when the gate started (it is in the start list): then a dated correction note
 *  is required. `teamDir`, when it exists, is the folder that holds team/results/ (checked against sha256). */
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
  if (!nonEmpty(attack.path) || !ATTACK_PATH.test(attack.path)) p.push('attack.path must name the adversarial review, team/results/<name>-attack.md');
  if (attack.substitute !== undefined) p.push(...substituteProblems(attack, { teamDir, doer: [...doer, ...[record.verify?.checker?.agent, record.verify?.checker?.run].filter(nonEmpty).map(sameName)] }));
  else if (!ATTACK_FAMILIES.includes(attack.family)) p.push(`attack.family must be a model family other than the builder's and the checker's (${ATTACK_FAMILIES.join(', ')})`);
  if (!/^sha256:[0-9a-f]{64}$/.test(attack.sha256 ?? '')) p.push('attack.sha256 is missing');
  else if (teamDir && existsSync(teamDir) && nonEmpty(attack.path) && ATTACK_PATH.test(attack.path)) {
    const file = join(teamDir, ...attack.path.split('/').slice(1));
    if (!existsSync(file)) p.push(`the attack ${attack.path} is not in ${teamDir}`);
    else if (sha(readFileSync(file)) !== attack.sha256) p.push(`the attack ${attack.path} does not match its sha256`);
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

/**
 * Runs the gate. Each template ends in one state:
 *   pass     a valid PASS record for its current hash
 *   owes     unchanged since the gate started and no PASS yet (does not block while the exemption is on)
 *   block    new or changed, with no valid PASS for its current hash (or the exemption is off)
 */
export function checkReviews({ root, reviewsDir, pin = START_PIN, sweepPin = SWEEP_PIN, sweepBase = SWEEP_BASE, mainRef = 'origin/main', exemption = OWES_REVIEW_EXEMPTION, today, shotsDir = process.env.REVIEW_SHOTS_DIR || null, teamDir = process.env.REVIEW_TEAM_DIR || null }) {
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
  const rubricPath = join(reviewsDir, 'RUBRIC.md');
  const items = existsSync(rubricPath) ? readRubric(readFileSync(rubricPath, 'utf8')) : [];
  const rubricOf = { template: items.filter((i) => i.kind === 'template'), endpoint: items.filter((i) => i.kind === 'endpoint') };
  rubricOf.shared = rubricOf.template;
  if (!rubricOf.template.length || !rubricOf.endpoint.length) blocking('reviews/RUBRIC.md', ['missing, or no page or endpoint items found']);

  const versions = lockVersions(root);
  const shapes = new Map();
  const all = [['shared', SHARED_UNIT], ...listTemplates(root).map((id) => ['template', id]), ...listEndpoints(root).map((id) => ['endpoint', id])];
  for (const [kind, id] of all) {
    const inputs = kind === 'shared' ? sharedInputs(root, versions, shapes) : templateInputs(root, id, versions, shapes);
    const hash = inputs.hash;
    const recordPath = join(reviewsDir, recordPathOf(id, kind));
    let record = null;
    let problems = [];
    if (existsSync(recordPath)) {
      try { record = JSON.parse(readFileSync(recordPath, 'utf8')); } catch { problems = ['the record is not valid JSON']; }
      if (record) problems = recordProblems(record, { id, hash, rubric: rubricOf[kind], kind, shotsDir, root, sweepBase, mainRef, sharedPaths: inputs.files, recordPath: posix(relative(root, recordPath)), today });
    }
    const was = start[kind][id];
    const unchanged = was === hash;

    // The claims review of the same template, on the same hash. The shared unit has one too, keyed on its
    // text: its files without the stylesheets and fonts (a change to the look alone needs none).
    let claimsResult = null;
    if ((kind === 'template' && isClaimsTemplate(id)) || kind === 'shared') {
      const claimsId = kind === 'shared' ? `shared/${id}` : id;
      const claimsHash = kind === 'shared' ? inputs.textHash : hash;
      const claimsWas = kind === 'shared' ? start.sharedText[id] : was;
      const claimsUnchanged = claimsWas === claimsHash;
      const claimsPath = join(reviewsDir, recordPathOf(claimsId, 'claims'));
      let claims = null;
      let claimProblems = ['no claims record'];
      if (existsSync(claimsPath)) {
        try { claims = JSON.parse(readFileSync(claimsPath, 'utf8')); } catch { claimProblems = ['the claims record is not valid JSON']; }
        if (claims) claimProblems = claimsProblems(claims, { id, hash: claimsHash, wasLive: claimsWas !== undefined, field: kind === 'shared' ? 'shared' : 'template', teamDir, today });
      }
      if (claimProblems.length === 0) claimsResult = { id: claimsId, kind: 'claims', state: 'pass', problems: [] };
      else if (claimsUnchanged && exemption) claimsResult = { id: claimsId, kind: 'claims', state: 'owes', problems: claimProblems };
      else claimsResult = { id: claimsId, kind: 'claims', state: 'block', problems: claimsUnchanged ? claimProblems : [claimsWas ? 'changed since the gate started' : `new ${kind}`, ...claimProblems] };
    }

    const correction = kind === 'template' && record?.kind === 'correction' && problems.length === 0
      ? correctionProblems(record, { id, root, inputs, base, claimsOk: claimsResult?.state === 'pass', today }) : null;
    const noRegression = record?.noRegression !== undefined && problems.length === 0
      ? noRegressionProblems(record, { kind, id, root, base, rubric: rubricOf[kind], today }) : null;
    if (record && problems.length === 0 && record.verdict === 'PASS' && record.kind === undefined && !noRegression) results.push({ id, kind, state: 'pass', problems: [] });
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
      else results.push({ id, kind, state: 'block', problems: unchanged ? why : [was ? 'changed since the gate started' : `new ${kind}`, ...why] });
    }
    if (claimsResult) results.push(claimsResult);
  }
  return results;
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
  const results = checkReviews({ root, reviewsDir, shotsDir: opt('--shots', process.env.REVIEW_SHOTS_DIR || null), teamDir: opt('--team', process.env.REVIEW_TEAM_DIR || null) });
  const count = (s) => results.filter((r) => r.state === s).length;
  for (const r of results.filter((r) => r.state === 'block')) {
    const line = `${r.kind ?? 'file'} ${r.id}: ${r.problems.join('; ')}`;
    console.log(warn ? `::warning title=Review needed before publishing::${line}` : `  BLOCKS  ${line}`);
  }
  for (const r of results.filter((r) => r.state === 'owes')) console.log(`  owes review  ${r.kind} ${r.id}: ${r.problems.join('; ')}`);
  for (const r of results.filter((r) => r.correction)) console.log(`  ${r.label}  template ${r.id}: published as a correction; its failed items are still owed`);
  for (const r of results.filter((r) => r.noRegression)) console.log(`  ${r.label}  ${r.kind} ${r.id}: its remaining FAILs are page items that failed at the sweep or measured no worse than main${Object.keys(r.owes).length ? `; now also owed: ${Object.entries(r.owes).map(([t, i]) => `${t}: ${i.join(', ')}`).join('; ')}` : ''}`);
  const of = (k) => results.filter((r) => r.kind === k);
  const owed = (k) => of(k).filter((r) => r.state === 'owes').length;
  const corrections = results.filter((r) => r.correction);
  console.log(`check-page-reviews: ${count('pass')} passed${corrections.length ? ` (${corrections.length} as a correction, still owing ${corrections.map((r) => `${r.id}: ${r.owes.join(', ')}`).join('; ')})` : ''}, ${count('owes')} owe a review (not blocking until the sweep ends), ${count('block')} block publishing. Owed: ${owed('shared')} of ${of('shared').length} shared review, ${owed('template')} of ${of('template').length} page reviews, ${owed('endpoint')} of ${of('endpoint').length} endpoint reviews, ${owed('claims')} of ${of('claims').length} claims reviews. See reviews/README.md.`);
  return count('block') && !warn ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
