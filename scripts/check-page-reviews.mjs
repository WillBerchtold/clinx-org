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
export const START_PIN = 'sha256:d415894cf869a1a4f55767a76d8ffd14f7c45a0a47bffd3f8bcd0017f76fbfde';

export const SHOT_KEYS = ['1366-light', '1366-dark', '375-light', '375-dark'];
/** Files a template's output depends on that it does not import (the saved single-file copy of the tool). */
export const EXTRA_INPUTS = { 'tools/schedule-designer/index': ['scripts/standalone.mjs', 'scripts/single-file.mjs'] };

/** Folders a source file reads with node:fs at build time instead of importing (their data files count by
 *  shape, as imports do). A test fails when a file under src/ uses node:fs and is not listed here. */
export const FS_READS = { 'src/lib/hc-records.ts': ['src/data/health-centers/records/centers'] };

/** Templates that state figures or claims, and so also need a claims review (reviews/claims/<template>.json). */
export const CLAIMS = [/^writing\//, /^registry\//, /^scorecard\//, /^health-centers\//, /^data\//, /^laws\//];
export const isClaimsTemplate = (id) => CLAIMS.some((re) => re.test(id));
/** Model families whose attack counts: it must come from a family other than the builder's and the checker's
 *  (Claude). For now the xAI model (1 Dec 2026). */
export const ATTACK_FAMILIES = ['xai'];
export const ATTACK_PATH = /^team\/results\/[^/]+-attack\.md$/;

/** Built pages whose address does not follow their template's route. */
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
export const listEndpoints = (root) => sources(root, /\.(ts|js)$/).map((p) => p.replace(/\.(ts|js)$/, ''));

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
  for (const ext of ['.astro', '.ts', '.js']) if (existsSync(join(root, 'src', 'pages', id + ext))) return join(root, 'src', 'pages', id + ext);
  return null;
}

/** The files, data files and packages one template or endpoint depends on, and its hash. */
export function templateInputs(root, id, versions = lockVersions(root), shapes = new Map()) {
  const start = sourceOf(root, id) ?? join(root, 'src', 'pages', id + '.astro');
  const files = new Set();
  const data = new Set();
  const packages = new Set();
  const queue = [start, ...(EXTRA_INPUTS[id] ?? []).map((p) => join(root, p))];
  while (queue.length) {
    const abs = queue.pop();
    const rel = posix(relative(root, abs));
    if (files.has(rel) || data.has(rel) || rel.startsWith('..')) continue;
    if (isData(rel)) { data.add(rel); continue; }
    files.add(rel);
    for (const dir of FS_READS[rel] ?? []) if (existsSync(join(root, dir))) queue.push(...walk(join(root, dir)));
    const text = readFileSync(abs, 'utf8');
    for (const re of SPEC) {
      for (const m of text.matchAll(re)) {
        const spec = m[1];
        if (spec.startsWith('.')) {
          const target = resolveFile(abs, spec);
          if (target) queue.push(target);
        } else if (!spec.startsWith('/') && !/^(node|astro|virtual|https?):/.test(spec)) {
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
          if (re.test(relToFile)) queue.push(f);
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
  return { files: list, dataFiles: [...data].sort(), packages: [...packages].sort(), hash: sha(parts.join('\n')) };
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
export function recordProblems(record, { id, hash, rubric, kind = 'template', shotsDir = null, today = new Date().toISOString().slice(0, 10) }) {
  const p = [];
  if (!record || typeof record !== 'object') return ['the record is not a JSON object'];
  if (record.baseline !== undefined) p.push('a review record may not say "baseline"');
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
  if (!Array.isArray(record.samples) || record.samples.length === 0 || !record.samples.every(nonEmpty)) p.push('samples must list the built pages the template was scored on');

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
  // Screenshots are kept outside the repository; the record holds each one's path and sha256.
  const shots = record.shots ?? {};
  const hash12 = hash.slice(7, 19);
  for (const key of SHOT_KEYS) {
    const shot = shots[key];
    if (!shot || typeof shot !== 'object' || !nonEmpty(shot.path)) { p.push(`screenshot ${key} is missing (shots.${key}.path and .sha256)`); continue; }
    if (shot.path !== `templates/${id}/${hash12}/${key}.jpg`) { p.push(`screenshot ${key} must be at templates/${id}/${hash12}/${key}.jpg in the screenshot folder (from this version of the template)`); continue; }
    if (!/^sha256:[0-9a-f]{64}$/.test(shot.sha256 ?? '')) { p.push(`screenshot ${key} has no sha256`); continue; }
    if (shotsDir && existsSync(shotsDir)) {
      const file = join(shotsDir, ...shot.path.split('/'));
      if (!existsSync(file)) p.push(`screenshot ${key} (${shot.path}) is not in ${shotsDir}`);
      else if (sha(readFileSync(file)) !== shot.sha256) p.push(`screenshot ${key} (${shot.path}) does not match its sha256`);
    }
  }
  return p;
}

export const recordPathOf = (id, kind = 'template') => join({ endpoint: 'endpoints', claims: 'claims', template: 'templates' }[kind], ...id.split('/')) + '.json';

/** Problems that make a claims record unusable for this template at this hash. `wasLive` is true when the
 *  template was already live when the gate started (it is in the start list): then a dated correction note
 *  is required. `teamDir`, when it exists, is the folder that holds team/results/ (checked against sha256). */
export function claimsProblems(record, { id, hash, wasLive, teamDir = null, today = new Date().toISOString().slice(0, 10) }) {
  const p = [];
  if (!record || typeof record !== 'object') return ['the record is not a JSON object'];
  if (record.template !== id) p.push(`the record names template ${JSON.stringify(record.template)}, not ${id}`);
  if (record.hash !== hash) p.push(`the template changed since its claims were reviewed (record ${String(record.hash).slice(0, 19)}…, now ${hash.slice(0, 19)}…): review them again`);
  if (!isDate(record.date)) p.push('the date is missing or not YYYY-MM-DD');
  else if (record.date > today) p.push('the date is in the future');
  const builder = record.builder ?? {};
  if (!nonEmpty(builder.agent)) p.push('builder.agent (who wrote the page and its fixes) is missing');
  const doer = [builder.agent, builder.run].filter(nonEmpty).map(sameName);

  const attack = record.attack ?? {};
  if (!nonEmpty(attack.path) || !ATTACK_PATH.test(attack.path)) p.push('attack.path must name the adversarial review, team/results/<name>-attack.md');
  if (!ATTACK_FAMILIES.includes(attack.family)) p.push(`attack.family must be a model family other than the builder's and the checker's (${ATTACK_FAMILIES.join(', ')})`);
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
export function checkReviews({ root, reviewsDir, pin = START_PIN, exemption = OWES_REVIEW_EXEMPTION, today, shotsDir = process.env.REVIEW_SHOTS_DIR || null, teamDir = process.env.REVIEW_TEAM_DIR || null }) {
  const results = [];
  const blocking = (target, problems) => results.push({ id: target, state: 'block', problems });
  let start = { template: {}, endpoint: {} };
  const startPath = join(reviewsDir, '_templates-at-start.json');
  if (!existsSync(startPath)) blocking('reviews/_templates-at-start.json', ['missing']);
  else {
    const raw = readFileSync(startPath, 'utf8');
    if (sha(raw) !== pin) blocking('reviews/_templates-at-start.json', ['the start list was changed; it is frozen. Review the template instead']);
    else { const s = JSON.parse(raw); start = { template: s.templates ?? {}, endpoint: s.endpoints ?? {} }; }
  }
  const rubricPath = join(reviewsDir, 'RUBRIC.md');
  const items = existsSync(rubricPath) ? readRubric(readFileSync(rubricPath, 'utf8')) : [];
  const rubricOf = { template: items.filter((i) => i.kind === 'template'), endpoint: items.filter((i) => i.kind === 'endpoint') };
  if (!rubricOf.template.length || !rubricOf.endpoint.length) blocking('reviews/RUBRIC.md', ['missing, or no page or endpoint items found']);

  const versions = lockVersions(root);
  const shapes = new Map();
  const all = [...listTemplates(root).map((id) => ['template', id]), ...listEndpoints(root).map((id) => ['endpoint', id])];
  for (const [kind, id] of all) {
    const hash = templateInputs(root, id, versions, shapes).hash;
    const recordPath = join(reviewsDir, recordPathOf(id, kind));
    let record = null;
    let problems = [];
    if (existsSync(recordPath)) {
      try { record = JSON.parse(readFileSync(recordPath, 'utf8')); } catch { problems = ['the record is not valid JSON']; }
      if (record) problems = recordProblems(record, { id, hash, rubric: rubricOf[kind], kind, shotsDir, today });
    }
    const was = start[kind][id];
    const unchanged = was === hash;
    if (record && problems.length === 0 && record.verdict === 'PASS') results.push({ id, kind, state: 'pass', problems: [] });
    else {
      const failedItems = record?.rubric ? Object.entries(record.rubric).filter(([, r]) => r?.result === 'FAIL').map(([k]) => k) : [];
      const why = problems.length ? problems
        : record ? [`review verdict FAIL (${failedItems.join(', ')}): fix the ${kind} and have it reviewed again`]
        : ['no review record'];
      if (unchanged && exemption) results.push({ id, kind, state: 'owes', problems: why });
      else results.push({ id, kind, state: 'block', problems: unchanged ? why : [was ? 'changed since the gate started' : `new ${kind}`, ...why] });
    }

    if (kind !== 'template' || !isClaimsTemplate(id)) continue;
    // The claims review of the same template, on the same hash.
    const claimsPath = join(reviewsDir, recordPathOf(id, 'claims'));
    let claims = null;
    let claimProblems = ['no claims record'];
    if (existsSync(claimsPath)) {
      try { claims = JSON.parse(readFileSync(claimsPath, 'utf8')); } catch { claimProblems = ['the claims record is not valid JSON']; }
      if (claims) claimProblems = claimsProblems(claims, { id, hash, wasLive: was !== undefined, teamDir, today });
    }
    if (claimProblems.length === 0) results.push({ id, kind: 'claims', state: 'pass', problems: [] });
    else if (unchanged && exemption) results.push({ id, kind: 'claims', state: 'owes', problems: claimProblems });
    else results.push({ id, kind: 'claims', state: 'block', problems: unchanged ? claimProblems : [was ? 'changed since the gate started' : 'new template', ...claimProblems] });
  }
  return results;
}

function main(argv) {
  const opt = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
  const root = resolve(opt('--root', here));
  const reviewsDir = resolve(opt('--reviews', join(root, 'reviews')));
  const want = opt('--hash', null);
  if (want) {
    if (!sourceOf(root, want)) { console.error(`check-page-reviews: no template or endpoint src/pages/${want}(.astro|.ts|.js)`); return 1; }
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
    console.log(JSON.stringify({ templates: plan, endpoints, unmatched }, null, 1));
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
  const of = (k) => results.filter((r) => r.kind === k);
  const owed = (k) => of(k).filter((r) => r.state === 'owes').length;
  console.log(`check-page-reviews: ${count('pass')} passed, ${count('owes')} owe a review (not blocking until the sweep ends), ${count('block')} block publishing. Owed: ${owed('template')} of ${of('template').length} page reviews, ${owed('endpoint')} of ${of('endpoint').length} endpoint reviews, ${owed('claims')} of ${of('claims').length} claims reviews. See reviews/README.md.`);
  return count('block') && !warn ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
