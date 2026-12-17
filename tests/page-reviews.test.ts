import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  FS_READS,
  OWES_REVIEW_EXEMPTION,
  SHOT_KEYS,
  START_PIN,
  SWEEP_PIN,
  SWEEP_BASE,
  HISTORY_REWRITE,
  REWRITE_PIN,
  rewriteProblems,
  commitOf,
  asReviewed,
  builtAsReviewed,
  buildDigest,
  carriedRecord,
  carriedStart,
  carryOutcome,
  compareOutputs,
  linkWrapRuns,
  displayListPathOf,
  siteDisplay,
  gitAncestry,
  planCarry,
  provenanceProblems,
  carryProblems,
  datasetStamp,
  stampProblems,
  startCarryPathOf,
  SHARED_FILES,
  SHARED_MIN,
  SHARED_FLOOR,
  sharedUses,
  sharedListProblems,
  NO_REGRESSION_LABEL,
  PLAIN_LABEL,
  PLAIN_SHOT_KEYS,
  PLAIN_SHARED_SAMPLES,
  plainLinkLine,
  plainSourceOk,
  SHARED_SAMPLES,
  checkReviews,
  sampleSlug,
  sharedCandidates,
  sharedInputs,
  gitCommits,
  dataShape,
  sharedCodeHash,
  sweepBaseline,
  hashEndpoints,
  isClaimsTemplate,
  hashTemplates,
  listEndpoints,
  listTemplates,
  pagesByTemplate,
  readRubric,
  recordPathOf,
  restyleRun,
  renderProblems,
  sheetsDigest,
  RENDER_VIEWS,
  routeOf,
  templateInputs,
} from '../scripts/check-page-reviews.mjs';
import publishYml from '../.github/workflows/publish.yml?raw';
import ciYml from '../.github/workflows/ci.yml?raw';
import refreshYml from '../.github/workflows/refresh.yml?raw';
import billsRefreshYml from '../.github/workflows/bills-refresh.yml?raw';

/** The page-review gate: reviews are kept per template; a new or changed template needs a PASS to publish. */
const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const sha = (s: string | Uint8Array): string => 'sha256:' + createHash('sha256').update(s).digest('hex');
const RUBRIC = '# Rubric\n\n- **U1.** Opens with why.\n- **T2.** Tables designed. *N/A allowed* for no table.\n\n## Endpoints\n\n- **E1.** Headers.\n';
const TODAY = '2026-12-01';

let root: string;
let reviews: string;
let shotsDir: string;

const write = (path: string, text: string): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
const src = (path: string, text: string): void => write(join(root, path), text);
/** Freezes the current template and endpoint hashes as the start list and returns its pin. */
const freeze = (): string => {
  const text = JSON.stringify({ date: TODAY, templates: Object.fromEntries(hashTemplates(root)), endpoints: Object.fromEntries(hashEndpoints(root)), shared: { site: sharedInputs(root).hash }, sharedText: { site: sharedInputs(root).textHash } }, null, 1) + '\n';
  write(join(reviews, '_templates-at-start.json'), text);
  return sha(text);
};
/** Writes four screenshots in the folder outside the repository and returns the record's shots entry. */
const shots = (id: string, hash: string): Record<string, { path: string; sha256: string }> => {
  const out: Record<string, { path: string; sha256: string }> = {};
  for (const key of SHOT_KEYS) {
    const path = `templates/${id}/${hash.slice(7, 19)}/${key}.jpg`;
    write(join(shotsDir, path), `jpg ${key}`);
    out[key] = { path, sha256: sha(`jpg ${key}`) };
  }
  return out;
};
const run = { role: 'checker', agent: 'checker-1', run: 'a1b2c3d4e5f6a7b8c', date: TODAY };
const pass = { U1: { result: 'PASS', note: 'First screen names clinic finance staff.' }, T2: { result: 'N/A', note: 'No table.' } };
const record = (id: string, over: Record<string, unknown> = {}): void => {
  const hash = templateInputs(root, id).hash;
  const rec = {
    template: id,
    hash,
    date: TODAY,
    verdict: 'PASS',
    reviewer: run,
    builder: { agent: 'git:abc1234' },
    samples: ['/registry/'],
    rubric: pass,
    shots: shots(id, hash),
    ...over,
  };
  write(join(reviews, recordPathOf(id)), JSON.stringify(rec));
};
const endpointRecord = (id: string, over: Record<string, unknown> = {}): void => {
  const rec = {
    endpoint: id,
    hash: templateInputs(root, id).hash,
    date: TODAY,
    verdict: 'PASS',
    reviewer: run,
    builder: { agent: 'git:abc1234' },
    samples: ['/data/rows.csv'],
    rubric: { E1: { result: 'PASS', note: 'curl -I: text/csv; charset=utf-8.' } },
    ...over,
  };
  write(join(reviews, recordPathOf(id, 'endpoint')), JSON.stringify(rec));
};
/** Commits the fixture as it stands (a git repository is made on first use) and returns the commit. */
const git = (...args: string[]): string =>
  execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
const commit = (message = 'c'): string => {
  git('add', '-A');
  git('commit', '-q', '--allow-empty', '-m', message);
  return git('rev-parse', 'HEAD');
};
/** A commit on top of `parent` that changes one file, made in a second worktree so the change's own
 *  working tree is left as it is. */
const onMainBeside = (parent: string, rel: string, content: string): string => {
  const dir = `${root}-beside`;
  git('worktree', 'add', '-q', '--detach', dir, parent);
  writeFileSync(join(dir, rel), content);
  const there = (...args: string[]): string => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  there('commit', '-q', '-am', 'beside');
  const made = there('rev-parse', 'HEAD');
  git('worktree', 'remove', '--force', dir);
  return made;
};
let sweepBase: string | undefined;
/** On first use: commits the fixture as it stands as the sweep on main, then starts the change on a branch. */
const repoOnce = (): void => {
  if (sweepBase) return;
  git('init', '-q', '-b', 'main');
  sweepBase = commit('sweep');
  git('checkout', '-q', '-b', 'change');
  commit('the change');
};
/** A shared review on the fixed sample, with before and after screenshots of every view, the "before" ones
 *  from the sweep commit on main. */
const sharedRecord = (over: Record<string, unknown> = {}): void => {
  repoOnce();
  const hash = sharedInputs(root).hash;
  const shotsOf: Record<string, { path: string; sha256: string }> = {};
  for (const phase of ['before', 'after'])
    for (const route of SHARED_SAMPLES)
      for (const key of SHOT_KEYS) {
        const path = `shared/site/${hash.slice(7, 19)}/${phase}/${sampleSlug(route)}/${key}.jpg`;
        write(join(shotsDir, path), `jpg ${phase} ${route} ${key}`);
        shotsOf[`${phase}/${sampleSlug(route)}/${key}`] = { path, sha256: sha(`jpg ${phase} ${route} ${key}`) };
      }
  const rec = { shared: 'site', hash, date: TODAY, verdict: 'PASS', reviewer: run, builder: { agent: 'git:abc1234' }, samples: SHARED_SAMPLES, rubric: pass, shots: shotsOf, before: { commit: sweepBase, build: sha('before build') }, after: { build: sha('after build') }, ...over };
  write(join(reviews, recordPathOf('site', 'shared')), JSON.stringify(rec));
};
// The fixtures' dataset is a stand-in, so the shape check of the stamp is a stand-in too (a test may swap it).
let shapeCheck: (files: Record<string, string>) => string[] = () => [];
const check = (pin: string, exemption = true) => checkReviews({ root, reviewsDir: reviews, pin, exemption, today: TODAY, shotsDir, teamDir, sweepBase: sweepBase ?? '0'.repeat(40), mainRef: 'main', datasetShape: (files) => shapeCheck(files) });
const sharedWhy = (pin: string): string => check(pin).find((r) => r.kind === 'shared')!.problems.join(' | ');
const state = (pin: string, exemption = true): Record<string, string> =>
  Object.fromEntries(check(pin, exemption).filter((r) => r.kind === 'template' || r.kind === 'endpoint' || r.kind === undefined).map((r) => [r.id, r.state]));
const problems = (pin: string, id: string): string => check(pin).find((r) => r.id === id && r.kind !== 'claims')!.problems.join(' | ');
const sharedState = (pin: string): string => check(pin).find((r) => r.kind === 'shared')!.state;
const claimsState = (pin: string, exemption = true): Record<string, string> =>
  Object.fromEntries(check(pin, exemption).filter((r) => r.kind === 'claims').map((r) => [r.id, r.state]));
const claimsWhy = (pin: string, id: string): string => check(pin).find((r) => r.id === id && r.kind === 'claims')!.problems.join(' | ');
let teamDir: string;
const ATTACK = 'attack-2026-12-01-registry';
/** Writes the other family's attack in the team folder and a claims record for the template's current hash (or, for
 *  shared/site, for the shared unit's text hash). */
const claimsRecord = (id: string, over: Record<string, unknown> = {}): void => {
  const target = id === 'shared/site' ? { shared: 'site', hash: sharedInputs(root).textHash } : { template: id, hash: templateInputs(root, id).hash };
  write(join(teamDir, 'results', '2026-12-01-registry-attack.md'), '# Attack\n1. The 28.7% share counts closed sites.\n');
  const rec = {
    ...target,
    date: TODAY,
    builder: { agent: 'git:abc1234' },
    attack: { id: ATTACK, family: 'xai', sha256: sha('# Attack\n1. The 28.7% share counts closed sites.\n') },
    verify: {
      checker: run,
      verdict: 'PASS',
      points: [{ id: 'A1', claim: '28.7% of arrangements cross a state line', finding: 'upheld', fixed: true, note: 'Recomputed from the registry export: 27.9% without closed sites; page now says 27.9%.' }],
    },
    fixes_commit: 'abc1234',
    corrections: { date: TODAY, note: 'The live page said 28.7%; corrected to 27.9% on 1 Dec 2026.' },
    ...over,
  };
  write(join(reviews, recordPathOf(id, 'claims')), JSON.stringify(rec));
};

beforeEach(() => {
  sweepBase = undefined;
  root = mkdtempSync(join(tmpdir(), 'page-reviews-'));
  reviews = join(root, 'reviews');
  shotsDir = join(root, '..', root.split(/[\\/]/).pop() + '-shots');
  teamDir = join(root, '..', root.split(/[\\/]/).pop() + '-team');
  write(join(reviews, 'RUBRIC.md'), RUBRIC);
  src('src/styles/tokens.css', ':root{--space:16px}');
  src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\n---\n<slot />");
  src('src/lib/rows.ts', "const raw = import.meta.glob('../data/rows/*.json', { eager: true });\nexport const rows = raw;");
  src('src/data/rows/a.json', '{"amount": 1.5}');
  src('src/pages/registry/index.astro', "---\nimport Base from '../../layouts/Base.astro';\nimport { rows } from '../../lib/rows';\n---\n<Base>{rows}</Base>");
  src('src/pages/index.astro', "---\nimport Base from '../layouts/Base.astro';\n---\n<Base>Home</Base>");
  src('src/pages/_draft.astro', 'not a template');
  src('src/data/format.ts', 'export const money = (n: number) => n.toFixed(2);');
  src('src/pages/data/rows.csv.ts', "import { rows } from '../../lib/rows';\nimport { money } from '../../data/format';\nexport const GET = () => new Response(String(rows) + money(1));");
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(shotsDir, { recursive: true, force: true });
  rmSync(teamDir, { recursive: true, force: true });
});

describe('template hashes', () => {
  it('lists every .astro page as a template and every .ts page as an endpoint, leaving out names that start with _', () => {
    expect(listTemplates(root)).toEqual(['index', 'registry/index']);
    expect(listEndpoints(root)).toEqual(['data/rows.csv']);
  });

  it('covers the template and its page-specific imports in full, and its data files by shape; the shared files are the shared unit\'s', () => {
    const inputs = templateInputs(root, 'registry/index');
    expect(inputs.files).toEqual(['src/lib/rows.ts', 'src/pages/registry/index.astro']);
    expect(inputs.dataFiles).toEqual(['src/data/rows/a.json']);
    expect(templateInputs(root, 'registry/index', undefined, undefined, { split: false }).files).toEqual(['src/layouts/Base.astro', 'src/lib/rows.ts', 'src/pages/registry/index.astro', 'src/styles/tokens.css']);
    expect(sharedInputs(root).files).toEqual(['src/layouts/Base.astro', 'src/styles/tokens.css']);
  });

  it('does not move when only data values change or a data file of a known shape is added', () => {
    const before = templateInputs(root, 'registry/index').hash;
    src('src/data/rows/a.json', '{"amount": 2.75}');
    src('src/data/rows/b.json', '{"amount": 9}');
    expect(templateInputs(root, 'registry/index').hash).toBe(before);
  });

  it('reads a list of records, and a map keyed by data, as one shape (optional fields and nulls add nothing)', () => {
    src('src/data/rows/a.json', '{"rows": [{"id": 1, "note": null}], "byState": {"RI": {"n": 1}}}');
    const before = templateInputs(root, 'registry/index').hash;
    src('src/data/rows/a.json', '{"rows": [{"id": 1, "note": "x"}, {"id": 2}], "byState": {"RI": {"n": 1}, "MA": {"n": 4}}}');
    expect(templateInputs(root, 'registry/index').hash).toBe(before);
    src('src/data/rows/a.json', '{"rows": [{"id": 1, "cents": 5}], "byState": {"RI": {"n": 1}}}');
    expect(templateInputs(root, 'registry/index').hash).not.toBe(before);
  });

  it('moves when a data file changes shape, or for any change to design or code (src/data code included)', () => {
    const before = templateInputs(root, 'registry/index').hash;
    src('src/data/rows/a.json', '{"amount": 1.5, "state": "RI"}');
    const shaped = templateInputs(root, 'registry/index').hash;
    expect(shaped).not.toBe(before);
    src('src/lib/rows.ts', "const raw = import.meta.glob('../data/rows/*.json', { eager: true });\nexport const rows = Object.keys(raw);");
    expect(templateInputs(root, 'registry/index').hash).not.toBe(shaped);
    const endpoint = templateInputs(root, 'data/rows.csv');
    expect(endpoint.files).toContain('src/data/format.ts');
    src('src/data/format.ts', 'export const money = (n: number) => n.toFixed(0);');
    expect(templateInputs(root, 'data/rows.csv').hash).not.toBe(endpoint.hash);
  });

  it('counts a CSV file by its header row', () => {
    src('src/lib/rows.ts', "const raw = import.meta.glob('../data/rows/*.{json,csv}', { eager: true });\nexport const rows = raw;");
    src('src/data/rows/t.csv', 'state,amount\nRI,1.00\n');
    const before = templateInputs(root, 'registry/index').hash;
    src('src/data/rows/t.csv', 'state,amount\nRI,1.00\nMA,2.50\n');
    expect(templateInputs(root, 'registry/index').hash).toBe(before);
    src('src/data/rows/t.csv', 'state,amount_cents\nRI,100\n');
    expect(templateInputs(root, 'registry/index').hash).not.toBe(before);
  });
});

describe('the page-review gate', () => {
  it('lets an unchanged, never-reviewed template through as "owes review" while the sweep is open', () => {
    const pin = freeze();
    expect(state(pin)).toEqual({ index: 'owes', 'registry/index': 'owes', 'data/rows.csv': 'owes' });
  });

  it('blocks an unreviewed template once the exemption is switched off', () => {
    const pin = freeze();
    expect(state(pin, false)).toEqual({ index: 'block', 'registry/index': 'block', 'data/rows.csv': 'block' });
  });

  it('passes a template with a valid PASS record for its current hash', () => {
    const pin = freeze();
    record('registry/index');
    expect(state(pin, false)['registry/index']).toBe('pass');
  });

  it('blocks a new template with no record, naming it', () => {
    const pin = freeze();
    src('src/pages/health-centers/payment/index.astro', '<h1>Payment</h1>');
    expect(state(pin)['health-centers/payment/index']).toBe('block');
    expect(problems(pin, 'health-centers/payment/index')).toMatch(/new template \| no review record/);
  });

  it('blocks only the shared unit for a change to a shared file, until its shared review passes', () => {
    const pin = freeze();
    expect(sharedState(pin)).toBe('owes');
    src('src/styles/tokens.css', ':root{--space:4px}');
    src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\n---\n<nav>Payment</nav><slot />");
    expect(state(pin)).toEqual({ index: 'owes', 'registry/index': 'owes', 'data/rows.csv': 'owes' });
    expect(sharedState(pin)).toBe('block');
    expect(check(pin).find((r) => r.kind === 'shared')!.problems.join(' ')).toMatch(/changed since the gate started/);
    sharedRecord();
    expect(sharedState(pin)).toBe('pass');
  });

  it('blocks only that page for a page-only change', () => {
    const pin = freeze();
    src('src/pages/registry/index.astro', "---\nimport Base from '../../layouts/Base.astro';\nimport { rows } from '../../lib/rows';\n---\n<Base><h1>Registry</h1>{rows}</Base>");
    expect(state(pin)).toEqual({ index: 'owes', 'registry/index': 'block', 'data/rows.csv': 'owes' });
    expect(sharedState(pin)).toBe('owes');
  });

  it('still re-keys the pages that use a data file whose shape changes, also when a shared file imports it', () => {
    src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\nimport menu from '../data/menu.json';\n---\n<nav>{menu.items}</nav><slot />");
    src('src/data/menu.json', '{"items": [{"href": "/registry/"}]}');
    const pin = freeze();
    src('src/data/menu.json', '{"items": [{"href": "/registry/"}, {"href": "/payment/"}]}');
    expect(state(pin)).toEqual({ index: 'owes', 'registry/index': 'owes', 'data/rows.csv': 'owes' });
    src('src/data/menu.json', '{"items": [{"href": "/registry/", "new": true}]}');
    expect(state(pin)).toEqual({ index: 'block', 'registry/index': 'block', 'data/rows.csv': 'owes' });
    expect(sharedState(pin)).toBe('block');
  });

  it('needs the shared review on the fixed sample, with before and after screenshots', () => {
    const pin = freeze();
    src('src/styles/tokens.css', ':root{--space:4px}');
    sharedRecord({ samples: ['/'] });
    let why = check(pin).find((r) => r.kind === 'shared')!.problems.join(' ');
    expect(why).toMatch(/samples must be the fixed sample/);
    sharedRecord();
    const rec = JSON.parse(readFileSync(join(reviews, 'shared', 'site.json'), 'utf8'));
    delete rec.shots['before/registry/375-dark'];
    write(join(reviews, 'shared', 'site.json'), JSON.stringify(rec));
    why = check(pin).find((r) => r.kind === 'shared')!.problems.join(' ');
    expect(why).toMatch(/screenshot before\/registry\/375-dark is missing/);
    sharedRecord({ reviewer: { ...run, agent: 'builder-1' }, builder: { agent: 'Builder-1' } });
    expect(check(pin).find((r) => r.kind === 'shared')!.problems.join(' ')).toMatch(/reviewer is the agent that built the shared/);
  });

  it('needs a claims review of the shared unit when its text or figures change, not for a change to its look alone', () => {
    src('src/lib/site.ts', "export const SITE_NAME = 'ClinX';\nexport const SITE_URL = 'https://clinx.org';");
    src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\nimport { SITE_NAME } from '../lib/site';\n---\n<title>{SITE_NAME}</title><slot />");
    const pin = freeze();
    expect(claimsState(pin)['shared/site']).toBe('owes');
    src('src/styles/tokens.css', ':root{--space:4px}');
    expect(sharedState(pin)).toBe('block');
    expect(claimsState(pin)['shared/site']).toBe('owes');
    src('src/lib/site.ts', "export const SITE_NAME = 'ClinX: 1,204 health centers';\nexport const SITE_URL = 'https://clinx.org';");
    expect(claimsState(pin)['shared/site']).toBe('block');
    expect(claimsWhy(pin, 'shared/site')).toMatch(/changed since the gate started \| no claims record/);
    sharedRecord();
    expect(sharedState(pin)).toBe('pass');
    expect(claimsState(pin)['shared/site']).toBe('block');
    claimsRecord('shared/site', { corrections: undefined });
    expect(claimsWhy(pin, 'shared/site')).toMatch(/correction/);
    claimsRecord('shared/site');
    expect(claimsState(pin)['shared/site']).toBe('pass');
    claimsRecord('shared/site', { shared: undefined, template: 'shared/site' });
    expect(claimsWhy(pin, 'shared/site')).toMatch(/names shared undefined, not site/);
  });

  it('keeps an endpoint\'s own review when a shared change reaches it, robots.txt and the sitemap included', () => {
    src('src/lib/site.ts', "export const SITE_URL = 'https://clinx.org';");
    src('src/pages/robots.txt.ts', "import { SITE_URL } from '../lib/site';\nexport const GET = () => new Response(`Sitemap: ${SITE_URL}/sitemap.xml`);");
    src('scripts/sitemap.mjs', "import { lastmod } from './lib/dates.mjs';\nconsole.log(lastmod);");
    src('scripts/lib/dates.mjs', 'export const lastmod = 1;');
    expect(listEndpoints(root)).toEqual(['data/rows.csv', 'robots.txt', 'sitemap.xml']);
    expect(templateInputs(root, 'robots.txt').files).toEqual(['src/lib/site.ts', 'src/pages/robots.txt.ts']);
    expect(templateInputs(root, 'sitemap.xml').files).toEqual(['scripts/lib/dates.mjs', 'scripts/sitemap.mjs']);
    const pin = freeze();
    src('src/lib/site.ts', "export const SITE_URL = 'https://www.clinx.org';");
    expect(state(pin)).toEqual({ index: 'owes', 'registry/index': 'owes', 'data/rows.csv': 'owes', 'robots.txt': 'block', 'sitemap.xml': 'owes' });
    expect(sharedState(pin)).toBe('block');
    sharedRecord();
    claimsRecord('shared/site');
    expect(sharedState(pin)).toBe('pass');
    expect(state(pin)['robots.txt']).toBe('block');
    endpointRecord('robots.txt');
    expect(state(pin)['robots.txt']).toBe('pass');
    src('scripts/lib/dates.mjs', 'export const lastmod = 2;');
    expect(state(pin)['sitemap.xml']).toBe('block');
  });

  it('keeps the menu out of every endpoint and page hash: a change to src/lib/nav.ts re-keys only the shared unit', () => {
    src('src/lib/site.ts', "export interface NavLink { href: string; label: string }\nexport const SITE_URL = 'https://clinx.org';");
    const MENU = "import type { NavLink } from './site';\nexport const NAV: readonly NavLink[] = [\n  { href: '/a/', label: 'A' },\n];\n";
    src('src/lib/nav.ts', MENU);
    src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\nimport { NAV } from '../lib/nav';\n---\n<nav>{NAV.map((l) => <a href={l.href}>{l.label}</a>)}</nav><slot />");
    src('src/pages/robots.txt.ts', "import { SITE_URL } from '../lib/site';\nexport const GET = () => new Response(`Sitemap: ${SITE_URL}/sitemap.xml`);");
    expect(sharedInputs(root).files).toEqual(['src/layouts/Base.astro', 'src/lib/nav.ts', 'src/lib/site.ts', 'src/styles/tokens.css']);
    expect(templateInputs(root, 'robots.txt').files).toEqual(['src/lib/site.ts', 'src/pages/robots.txt.ts']);
    const was = { shared: sharedInputs(root), endpoints: hashEndpoints(root), templates: hashTemplates(root) };
    const pin = freeze();
    // A new menu link, with its label: the shared review and the shared claims review are due, nothing else.
    src('src/lib/nav.ts', MENU.replace("  { href: '/a/', label: 'A' },\n", "  { href: '/a/', label: 'A' },\n  { href: '/b/', label: 'Medicare and Medicaid' },\n"));
    expect(sharedInputs(root).hash).not.toBe(was.shared.hash);
    expect(sharedInputs(root).textHash).not.toBe(was.shared.textHash);
    expect(hashEndpoints(root)).toEqual(was.endpoints);
    expect(hashTemplates(root)).toEqual(was.templates);
    expect(sharedState(pin)).toBe('block');
    expect(claimsState(pin)['shared/site']).toBe('block');
    expect(state(pin)).toEqual({ index: 'owes', 'registry/index': 'owes', 'data/rows.csv': 'owes', 'robots.txt': 'owes' });
    // A page that prints the menu as its own content (an About page listing the sections) keeps the menu in
    // its own hash; reached only through the layout, it stays the shared unit's.
    src('src/pages/about/index.astro', "---\nimport Base from '../../layouts/Base.astro';\nimport { NAV } from '../../lib/nav';\n---\n<Base>{NAV.map((l) => <p>{l.label}</p>)}</Base>");
    expect(templateInputs(root, 'about/index').files).toEqual(['src/lib/nav.ts', 'src/pages/about/index.astro']);
    expect(templateInputs(root, 'index').files).toEqual(['src/pages/index.astro']);
    const about = templateInputs(root, 'about/index').hash;
    const home = templateInputs(root, 'index').hash;
    src('src/lib/nav.ts', MENU.replace("label: 'A'", "label: 'Aa'"));
    expect(templateInputs(root, 'about/index').hash).not.toBe(about);
    expect(templateInputs(root, 'index').hash).toBe(home);
    // What an endpoint serves still re-keys it: site.ts is in its own hash.
    src('src/lib/site.ts', "export interface NavLink { href: string; label: string }\nexport const SITE_URL = 'https://www.clinx.org';");
    expect(state(pin)['robots.txt']).toBe('block');
    // An endpoint that does read the menu keeps the menu in its own hash, followed through every import.
    src('src/lib/links.ts', "import { NAV } from './nav';\nexport const links = NAV.map((l) => l.href);");
    src('src/pages/robots.txt.ts', "import { links } from '../lib/links';\nexport const GET = () => new Response(links.join('\\n'));");
    expect(templateInputs(root, 'robots.txt').files).toEqual(['src/lib/links.ts', 'src/lib/nav.ts', 'src/lib/site.ts', 'src/pages/robots.txt.ts']);
    const withMenu = templateInputs(root, 'robots.txt').hash;
    src('src/lib/nav.ts', MENU.replace("label: 'A'", "label: 'Another'"));
    expect(templateInputs(root, 'robots.txt').hash).not.toBe(withMenu);
  });

  it('allows a nav.ts entry inside NAV or OTHER_PRODUCTS in a plain link change', () => {
    expect(plainLinkLine('src/lib/nav.ts', "{ href: '/give/', label: 'Give' },")).toBe(true);
    expect(plainLinkLine('src/lib/nav.ts', "{ href: 'https://example.org/', label: 'Give' },")).toBe(false);
    expect(plainLinkLine('src/lib/nav.ts', "{ href: '/give/', label: 'Give', note: 'Gifts from $5' },")).toBe(false);
    expect(plainLinkLine('src/lib/other.ts', "{ href: '/give/', label: 'Give' },")).toBe(false);
  });

  it('proves the "before" screenshots came from main: at or after the sweep, on main, current, and not the change itself', () => {
    const pin = freeze();
    src('src/styles/tokens.css', ':root{--space:4px}');
    sharedRecord({ before: undefined, after: undefined });
    let why = sharedWhy(pin);
    expect(why).toMatch(/before must name the main commit/);
    expect(why).toMatch(/after must name the sha256 of the build/);
    sharedRecord({ before: { commit: sweepBase!.slice(0, 12), build: sha('b') } });
    expect(sharedWhy(pin)).toMatch(/all 40 hex digits/);
    sharedRecord({ after: { build: sha('before build') } });
    expect(sharedWhy(pin)).toMatch(/before and after name the same build/);
    sharedRecord();
    expect(sharedState(pin)).toBe('pass');
    const sweep = sweepBase!;
    // The branch's own commit is not on main.
    const own = git('rev-parse', 'HEAD');
    sharedRecord({ before: { commit: own, build: sha('b') } });
    expect(sharedWhy(pin)).toMatch(/is not on main/);
    // A later commit on main that the branch has not taken in is not in the history being checked.
    commit('wip');
    git('checkout', '-q', 'main');
    src('src/pages/about.astro', '<p>About</p>');
    const later = commit('about page on main');
    commit('wip');
    git('checkout', '-q', 'change');
    sharedRecord({ before: { commit: later, build: sha('b') } });
    expect(sharedWhy(pin)).toMatch(/is not in the history of the commit being checked/);
    // Once taken in, it is fine, and so is the sweep: main has not changed a shared file since.
    git('merge', '-q', '--no-edit', '-X', 'theirs', 'main');
    sharedRecord({ before: { commit: later, build: sha('b') } });
    expect(sharedState(pin)).toBe('pass');
    sharedRecord();
    expect(sharedState(pin)).toBe('pass');
    // A shared change on main after "before" makes it out of date.
    commit('wip');
    git('checkout', '-q', 'main');
    src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\n---\n<header>ClinX</header><slot />");
    const moved = commit('menu change on main');
    commit('wip');
    git('checkout', '-q', 'change');
    git('merge', '-q', '--no-edit', '-X', 'theirs', 'main');
    sharedRecord({ before: { commit: later, build: sha('b') } });
    expect(sharedWhy(pin)).toMatch(/is out of date: 1 later commit\(s\) on main changed the shared files/);
    sharedRecord({ before: { commit: moved, build: sha('b') } });
    expect(sharedState(pin)).toBe('pass');
    // A commit from before the sweep is not accepted.
    sweepBase = later;
    sharedRecord({ before: { commit: sweep, build: sha('b') } });
    expect(sharedWhy(pin)).toMatch(/is not at or after the sweep/);
    sweepBase = sweep;
    // Published from main: the change itself is the one shared commit allowed after "before".
    commit('wip');
    git('checkout', '-q', 'main');
    src('src/styles/tokens.css', ':root{--space:2px}');
    const landed = commit('the change, squash-merged');
    sharedRecord({ before: { commit: moved, build: sha('b') } });
    expect(sharedState(pin)).toBe('pass');
    sharedRecord({ before: { commit: later, build: sha('b') } });
    expect(sharedWhy(pin)).toMatch(/out of date/);
    sharedRecord({ before: { commit: landed, build: sha('b') } });
    expect(sharedWhy(pin)).toMatch(/is the commit being checked/);
    // With no history to look in, the gate fails closed.
    rmSync(join(root, '.git'), { recursive: true, force: true });
    sharedRecord({ before: { commit: moved, build: sha('b') } });
    expect(sharedWhy(pin)).toMatch(/cannot confirm .* fetch-depth 0/);
  });

  it('counts the words a shared stylesheet puts on the page for the shared claims review', () => {
    src('src/styles/tokens.css', ':root{--space:16px} .a{justify-content:center} .b::before{content:\'\'}');
    const pin = freeze();
    src('src/styles/tokens.css', ':root{--space:4px} .a{justify-content:start} .b::before{content:\'\'}');
    expect(claimsState(pin)['shared/site']).toBe('owes');
    src('src/styles/tokens.css', ':root{--space:4px} .a{justify-content:start} .b::before{content:"Over 9,000 clinics"}');
    expect(claimsState(pin)['shared/site']).toBe('block');
  });

  it('digests a build folder by every file\'s path and contents', () => {
    src('dist/index.html', '<h1>Home</h1>');
    src('dist/a/b.css', 'x');
    const d = buildDigest(join(root, 'dist'));
    expect(d).toMatch(/^sha256:[0-9a-f]{64}$/);
    src('dist/a/b.css', 'y');
    expect(buildDigest(join(root, 'dist'))).not.toBe(d);
  });

  it('lets a data refresh through and blocks a template whose data changed shape', () => {
    const pin = freeze();
    src('src/data/rows/a.json', '{"amount": 99.99}');
    src('src/data/rows/c.json', '{"amount": 0}');
    expect(state(pin)['registry/index']).toBe('owes');
    src('src/data/rows/c.json', '{"amount": 0, "renamed": true}');
    expect(state(pin)['registry/index']).toBe('block');
  });

  it('reviews endpoints in their own lighter class: E items only, no screenshots', () => {
    const pin = freeze();
    src('src/data/format.ts', 'export const money = (n: number) => String(n);');
    expect(state(pin)['data/rows.csv']).toBe('block');
    expect(problems(pin, 'data/rows.csv')).toMatch(/changed since the gate started/);
    endpointRecord('data/rows.csv');
    expect(state(pin)['data/rows.csv']).toBe('pass');
    endpointRecord('data/rows.csv', { rubric: pass, shots: {} });
    const text = problems(pin, 'data/rows.csv');
    expect(text).toMatch(/E1 has no result/);
    expect(text).toMatch(/U1 is not in RUBRIC/);
    expect(text).toMatch(/an endpoint review has no screenshots/);
  });

  it('blocks a template whose PASS is for an older hash (stale record)', () => {
    const pin = freeze();
    src('src/pages/registry/index.astro', '<h1>Redesigned</h1>');
    record('registry/index');
    src('src/pages/registry/index.astro', '<h1>Edited after the review</h1>');
    expect(state(pin)['registry/index']).toBe('block');
    expect(problems(pin, 'registry/index')).toMatch(/changed since it was reviewed/);
  });

  it('blocks a changed template whose review is a FAIL, and keeps an unchanged FAIL as owed', () => {
    const pin = freeze();
    const fail = { ...pass, U1: { result: 'FAIL', note: 'No reader named.', fix: ['Open with who uses the rates.'] } };
    record('index', { verdict: 'FAIL', rubric: fail });
    expect(state(pin).index).toBe('owes');
    expect(problems(pin, 'index')).toMatch(/verdict FAIL \(U1\)/);
    src('src/pages/index.astro', '<h1>Partly fixed</h1>');
    record('index', { verdict: 'FAIL', rubric: fail });
    expect(state(pin).index).toBe('block');
  });

  it('rejects a PASS with a failed item, a FAIL item without a fix list, a missing item or a disallowed N/A', () => {
    const pin = freeze();
    src('src/pages/registry/index.astro', '<h1>New</h1>');
    record('registry/index', { rubric: { U1: { result: 'FAIL', note: 'x' } } });
    const text = problems(pin, 'registry/index');
    expect(text).toMatch(/verdict says PASS but U1 failed/);
    expect(text).toMatch(/U1 failed without a fix list/);
    expect(text).toMatch(/T2 has no result/);
    record('registry/index', { rubric: { U1: { result: 'N/A', note: 'x' }, T2: pass.T2 } });
    expect(problems(pin, 'registry/index')).toMatch(/U1 may not be N\/A/);
  });

  it('rejects a review by the builder, by a non-checker, with no samples or with old screenshots', () => {
    const pin = freeze();
    src('src/pages/registry/index.astro', '<h1>New</h1>');
    record('registry/index', {
      reviewer: { ...run, role: 'builder', agent: 'builder-1' },
      builder: { agent: 'builder-1' },
      samples: [],
      shots: shots('registry/index', sha('an older version')),
    });
    const text = problems(pin, 'registry/index');
    expect(text).toMatch(/independent checker/);
    expect(text).toMatch(/reviewer is the agent that built the template/);
    expect(text).toMatch(/samples must list/);
    expect(text).toMatch(/from this version/);
  });

  it('names the checker run: a record without its run id or date, or whose run is the builder, is rejected', () => {
    const pin = freeze();
    src('src/pages/registry/index.astro', '<h1>New</h1>');
    record('registry/index', { reviewer: { role: 'checker', agent: 'checker-1' } });
    let text = problems(pin, 'registry/index');
    expect(text).toMatch(/reviewer.run/);
    expect(text).toMatch(/reviewer.date/);
    record('registry/index', { builder: { agent: 'git:abc1234', run: run.run } });
    expect(problems(pin, 'registry/index')).toMatch(/reviewer is the agent that built/);
    record('registry/index', { reviewer: { ...run, date: '2099-01-01' } });
    text = problems(pin, 'registry/index');
    expect(text).toMatch(/reviewer.date is in the future/);
  });

  it('keeps screenshots outside the repository, matched by sha256', () => {
    const pin = freeze();
    src('src/pages/registry/index.astro', '<h1>New</h1>');
    record('registry/index');
    expect(state(pin)['registry/index']).toBe('pass');
    const hash = templateInputs(root, 'registry/index').hash;
    write(join(shotsDir, `templates/registry/index/${hash.slice(7, 19)}/1366-dark.jpg`), 'a different image');
    expect(problems(pin, 'registry/index')).toMatch(/1366-dark .* does not match its sha256/);
    // Where the folder is absent (CI), the paths and digests are still checked, the files are not.
    rmSync(shotsDir, { recursive: true, force: true });
    expect(state(pin)['registry/index']).toBe('pass');
    record('registry/index', { shots: { ...shots('registry/index', hash), '375-dark': { path: `reviews/shots/x.jpg`, sha256: sha('x') } } });
    expect(problems(pin, 'registry/index')).toMatch(/375-dark must be at templates\/registry\/index\//);
  });

  it('blocks when the frozen start list is edited', () => {
    freeze();
    src('src/pages/registry/index.astro', '<h1>New</h1>');
    const edited = freeze();
    expect(state(sha('the seeded file'))['reviews/_templates-at-start.json']).toBe('block');
    expect(state(edited)['registry/index']).toBe('owes');
  });
});

describe('the claims gate', () => {
  it('applies to templates that state figures or claims, not to the others', () => {
    expect(isClaimsTemplate('registry/index')).toBe(true);
    expect(isClaimsTemplate('writing/whose-pharmacies/index')).toBe(true);
    expect(isClaimsTemplate('scorecard/[state]/index')).toBe(true);
    expect(isClaimsTemplate('health-centers/funding/index')).toBe(true);
    expect(isClaimsTemplate('index')).toBe(false);
    expect(isClaimsTemplate('tools/file-check/index')).toBe(false);
    const pin = freeze();
    expect(claimsState(pin)).toEqual({ 'registry/index': 'owes', 'shared/site': 'owes' });
  });

  it('lists an unchanged template with no claims record as owed, and blocks it once the exemption is off', () => {
    const pin = freeze();
    expect(claimsState(pin)['registry/index']).toBe('owes');
    expect(claimsWhy(pin, 'registry/index')).toMatch(/no claims record/);
    expect(claimsState(pin, false)['registry/index']).toBe('block');
  });

  it('blocks a changed claims template without a claims record, even with a page PASS', () => {
    const pin = freeze();
    src('src/pages/registry/index.astro', '<h1>28.7% cross a state line</h1>');
    record('registry/index');
    expect(state(pin)['registry/index']).toBe('pass');
    expect(claimsState(pin)['registry/index']).toBe('block');
    claimsRecord('registry/index');
    expect(claimsState(pin)['registry/index']).toBe('pass');
  });

  it('keys the claims record on the page hash: a later edit makes it stale', () => {
    const pin = freeze();
    src('src/pages/registry/index.astro', '<h1>Edited</h1>');
    claimsRecord('registry/index');
    src('src/pages/registry/index.astro', '<h1>Edited again</h1>');
    expect(claimsState(pin)['registry/index']).toBe('block');
    expect(claimsWhy(pin, 'registry/index')).toMatch(/changed since its claims were reviewed/);
  });

  it('needs the attack from another model family, at its path, matching its sha256', () => {
    const pin = freeze();
    src('src/pages/registry/index.astro', '<h1>New</h1>');
    claimsRecord('registry/index', { attack: { path: 'notes/attack.md', family: 'anthropic', sha256: 'x' } });
    const text = claimsWhy(pin, 'registry/index');
    expect(text).toMatch(/attack.id must name/);
    expect(text).toMatch(/attack.family must be a model family other/);
    expect(text).toMatch(/attack.sha256 is missing/);
    claimsRecord('registry/index');
    write(join(teamDir, 'results', '2026-12-01-registry-attack.md'), 'edited after the review');
    expect(claimsWhy(pin, 'registry/index')).toMatch(/does not match its sha256/);
  });

  it('needs an independent checker run with a verdict on every point, upheld points fixed in a named commit', () => {
    const pin = freeze();
    src('src/pages/registry/index.astro', '<h1>New</h1>');
    claimsRecord('registry/index', {
      builder: { agent: 'git:abc1234', run: run.run },
      verify: { checker: run, verdict: 'PASS', points: [{ id: 'A1', claim: '28.7%', finding: 'upheld', fixed: false, note: 'Holds.' }] },
      fixes_commit: null,
    });
    let text = claimsWhy(pin, 'registry/index');
    expect(text).toMatch(/the checker is the agent that wrote the page/);
    expect(text).toMatch(/A1\) was upheld and is not fixed/);
    expect(text).toMatch(/fixes_commit must name the commit/);
    claimsRecord('registry/index', { verify: { checker: { role: 'checker', agent: 'c' }, verdict: 'FAIL', points: [] } });
    text = claimsWhy(pin, 'registry/index');
    expect(text).toMatch(/verify.checker must name the checker agent run/);
    expect(text).toMatch(/verdict on every point/);
    expect(text).toMatch(/verify.verdict must be PASS/);
  });

  it('needs a dated correction note for a template that was already live, not for a new one', () => {
    const pin = freeze();
    src('src/pages/registry/index.astro', '<h1>Changed</h1>');
    claimsRecord('registry/index', { corrections: undefined });
    expect(claimsWhy(pin, 'registry/index')).toMatch(/corrections needs a date and a note/);
    src('src/pages/writing/new-piece/index.astro', '<h1>A new piece</h1>');
    claimsRecord('writing/new-piece/index', { corrections: undefined, fixes_commit: null, verify: { checker: run, verdict: 'PASS', points: [{ id: 'A1', claim: 'x', finding: 'dismissed', note: 'The source says x.' }] } });
    expect(claimsState(pin)['writing/new-piece/index']).toBe('pass');
  });
});

describe('the correction path', () => {
  const ID = 'registry/index';
  const failU1 = { U1: { result: 'FAIL', note: 'Opens on a chart with no reason.', fix: ['Open with why the registry matters to finance staff.'] }, T2: { result: 'N/A', note: 'No table.' } };
  /** The first sweep: the registry failed U1. Freezes the start list and the sweep baseline; returns both pins. */
  const sweep = (): { pin: string; base: string; hash: string } => {
    const pin = freeze();
    record(ID, { verdict: 'FAIL', rubric: failU1, fixSize: 'M', summary: 'No opening.' });
    const text = JSON.stringify(sweepBaseline(root, reviews, { date: TODAY, source: 'test' }), null, 1) + '\n';
    write(join(reviews, '_sweep-at-start.json'), text);
    return { pin, base: sha(text), hash: templateInputs(root, ID).hash };
  };
  /** Corrects a figure in the template's text and writes a correction record and a claims record for it. */
  const PAGE = "---\nimport Base from '../../layouts/Base.astro';\nimport { rows } from '../../lib/rows';\n---\n<Base>{rows} 27.9% cross a state line.</Base>";
  const correct = (before: string, over: Record<string, unknown> = {}, claims = true, page = PAGE): void => {
    src('src/pages/registry/index.astro', page);
    record(ID, {
      verdict: 'FAIL',
      kind: 'correction',
      rubric: failU1,
      correction: { previous: { source: 'reviews/_sweep-at-start.json', hash: before }, owes: ['U1'] },
      corrections: { date: TODAY, note: 'The live page said 28.7%; it now says 27.9%.' },
      ...over,
    });
    if (claims) claimsRecord(ID);
  };
  const result = (pin: string, base: string) =>
    checkReviews({ root, reviewsDir: reviews, pin, sweepPin: base, exemption: true, today: TODAY, shotsDir, teamDir }).find((r) => r.id === ID && r.kind === 'template')!;

  it('publishes a text and data correction whose failed items all failed before, shown with what it still owes', () => {
    const { pin, base, hash } = sweep();
    correct(hash);
    const r = result(pin, base);
    expect(r.state).toBe('pass');
    expect(r.label).toBe('pass (correction; owes U1)');
    expect(r.owes).toEqual(['U1']);
  });

  it('accepts a change of data shape or library code, which is not the page\'s look', () => {
    const { pin, base, hash } = sweep();
    src('src/data/rows/a.json', '{"amount": 1.5, "closed": false}');
    src('src/lib/rows.ts', "const raw = import.meta.glob('../data/rows/*.json', { eager: true });\nexport const rows = Object.values(raw).filter((r) => !r.closed);");
    correct(hash);
    expect(result(pin, base).state).toBe('pass');
  });

  it('blocks without a valid claims record for the new hash', () => {
    const { pin, base, hash } = sweep();
    correct(hash, {}, false);
    const r = result(pin, base);
    expect(r.state).toBe('block');
    expect(r.problems.join(' ')).toMatch(/claims record/);
  });

  it('blocks an item that newly fails, and an owed list that leaves an item out', () => {
    const { pin, base, hash } = sweep();
    const worse = { ...failU1, T2: { result: 'FAIL', note: 'The new table has no units.', fix: ['Add units to the heads.'] } };
    correct(hash, { rubric: worse, correction: { previous: { source: 'reviews/_sweep-at-start.json', hash }, owes: ['U1', 'T2'] } });
    expect(result(pin, base).problems.join(' ')).toMatch(/T2 newly fails/);
    correct(hash, { correction: { previous: { source: 'reviews/_sweep-at-start.json', hash }, owes: [] } });
    expect(result(pin, base).problems.join(' ')).toMatch(/owes must list every failed item: U1/);
  });

  it('needs a dated corrections note and a pointer to the sweep entry', () => {
    const { pin, base, hash } = sweep();
    correct(hash, { corrections: undefined });
    expect(result(pin, base).problems.join(' ')).toMatch(/corrections: a date and a note/);
    correct('sha256:' + '0'.repeat(64));
    expect(result(pin, base).problems.join(' ')).toMatch(/previous must point to the first sweep/);
  });

  it('blocks a correction that changes a stylesheet, a <style> block, or the files the page uses', () => {
    src('src/styles/registry.css', '.r{width:40rem}');
    const withSheet = (body: string): string => `---\nimport Base from '../../layouts/Base.astro';\nimport '../../styles/registry.css';\nimport { rows } from '../../lib/rows';\n---\n<Base>{rows} ${body}</Base>`;
    src('src/pages/registry/index.astro', withSheet('28.7%.'));
    const { pin, base, hash } = sweep();
    src('src/styles/registry.css', '.r{width:30rem}');
    correct(hash, {}, true, withSheet('27.9%.'));
    expect(result(pin, base).problems.join(' ')).toMatch(/may not change src\/styles\/registry\.css/);

    src('src/styles/registry.css', '.r{width:40rem}');
    correct(hash, {}, true, withSheet('27.9%.'));
    expect(result(pin, base).state).toBe('pass');
    src('src/pages/registry/index.astro', "---\nimport Base from '../../layouts/Base.astro';\nimport { rows } from '../../lib/rows';\n---\n<Base>{rows} 27.9%.</Base><style>p{margin:0}</style>");
    record(ID, { verdict: 'FAIL', kind: 'correction', rubric: failU1, correction: { previous: { source: 'reviews/_sweep-at-start.json', hash }, owes: ['U1'] }, corrections: { date: TODAY, note: 'x' } });
    claimsRecord(ID);
    expect(result(pin, base).problems.join(' ')).toMatch(/may not change the <style> or <script> blocks or style="…" attributes of src\/pages\/registry\/index\.astro/);

    for (const inline of ['<p style="margin:0">27.9%.</p>', '<script>document.body.classList.add("wide")</script>']) {
      src('src/pages/registry/index.astro', `---\nimport Base from '../../layouts/Base.astro';\nimport { rows } from '../../lib/rows';\n---\n<Base>{rows} ${inline}</Base>`);
      record(ID, { verdict: 'FAIL', kind: 'correction', rubric: failU1, correction: { previous: { source: 'reviews/_sweep-at-start.json', hash }, owes: ['U1'] }, corrections: { date: TODAY, note: 'x' } });
      claimsRecord(ID);
      expect(result(pin, base).problems.join(' ')).toMatch(/style="…" attributes of src\/pages\/registry/);
    }

    src('src/styles/whose.css', '.t{width:40rem}');
    src('src/pages/registry/index.astro', "---\nimport Base from '../../layouts/Base.astro';\nimport '../../styles/whose.css';\nimport { rows } from '../../lib/rows';\n---\n<Base>{rows} 27.9%.</Base>");
    record(ID, { verdict: 'FAIL', kind: 'correction', rubric: failU1, correction: { previous: { source: 'reviews/_sweep-at-start.json', hash }, owes: ['U1'] }, corrections: { date: TODAY, note: 'x' } });
    claimsRecord(ID);
    expect(result(pin, base).problems.join(' ')).toMatch(/may not add files to the page: src\/styles\/whose\.css/);
  });

  it('is only for templates that state figures, only for a failing review, and the baseline is frozen', () => {
    const { pin, base, hash } = sweep();
    correct(hash, { verdict: 'PASS', rubric: pass });
    expect(result(pin, base).problems.join(' ')).toMatch(/a PASS needs no correction/);

    src('src/pages/index.astro', "---\nimport Base from '../layouts/Base.astro';\n---\n<Base>Home, corrected</Base>");
    record('index', { verdict: 'FAIL', kind: 'correction', rubric: failU1, correction: { previous: { source: 'reviews/_sweep-at-start.json', hash }, owes: ['U1'] }, corrections: { date: TODAY, note: 'x' } });
    const home = checkReviews({ root, reviewsDir: reviews, pin, sweepPin: base, today: TODAY, shotsDir, teamDir }).find((r) => r.id === 'index')!;
    expect(home.state).toBe('block');
    expect(home.problems.join(' ')).toMatch(/only for a template that states figures/);

    const all = checkReviews({ root, reviewsDir: reviews, pin, sweepPin: 'sha256:' + '1'.repeat(64), today: TODAY, shotsDir, teamDir });
    expect(all.find((r) => r.id === 'reviews/_sweep-at-start.json')?.state).toBe('block');
  });

  it('accepts kind "correction" only on a page review', () => {
    freeze();
    const pin = freeze();
    endpointRecord('data/rows.csv', { kind: 'correction' });
    expect(problems(pin, 'data/rows.csv')).toMatch(/kind may only be "correction"/);
  });
});

describe('routes and built pages', () => {
  it('turns templates into route patterns and sorts built pages to them', () => {
    expect(routeOf('index')).toBe('/');
    expect(routeOf('404')).toBe('/404.html');
    expect(routeOf('scorecard/[state]/[slug]')).toBe('/scorecard/[state]/[slug]/');
    const dist = join(root, 'dist');
    for (const p of ['scorecard/ri/kent/index.html', 'scorecard/mn/2023/index.html', 'scorecard/oh/x1/index.html', 'index.html']) write(join(dist, p), '<p>x</p>');
    const ids = ['index', 'scorecard/[state]/[slug]', 'scorecard/[state]/[year]', 'scorecard/oh/[slug]'];
    const { pages, unmatched } = pagesByTemplate(ids, dist);
    expect(pages.get('scorecard/[state]/[year]')!.map((p) => p.route)).toEqual(['/scorecard/mn/2023/']);
    expect(pages.get('scorecard/[state]/[slug]')!.map((p) => p.route)).toEqual(['/scorecard/ri/kent/']);
    expect(pages.get('scorecard/oh/[slug]')!.map((p) => p.route)).toEqual(['/scorecard/oh/x1/']);
    expect(unmatched).toEqual([]);
  });
});

describe('the repository wiring', () => {
  it('has a rubric with every item the standard sets, and the endpoint items', () => {
    const items = readRubric(readFileSync(join(repo, 'reviews', 'RUBRIC.md'), 'utf8'));
    expect(items.filter((i) => i.kind === 'template').map((i) => i.id)).toEqual(['U1', 'U2', 'U3', 'U4', 'U5', 'S1', 'S2', 'S3', 'T1', 'T2', 'D1', 'D2', 'D3', 'D4', 'Q1', 'Q2', 'Q3', 'Q4']);
    expect(items.filter((i) => i.kind === 'endpoint').map((i) => i.id)).toEqual(['E1', 'E2', 'E3']);
  });

  it('lists as shared every stylesheet and component more than SHARED_MIN templates use, none used by SHARED_FLOOR or fewer, and freezes the shared unit', () => {
    expect(sharedListProblems(sharedUses(repo))).toEqual([]);
    for (const f of sharedCandidates(repo)) expect(SHARED_FILES).toContain(f);
    const start = JSON.parse(readFileSync(join(repo, 'reviews', '_templates-at-start.json'), 'utf8'));
    expect(Object.keys(start.shared)).toEqual(['site']);
    expect(Object.keys(start.sharedText)).toEqual(['site']);
    // The start list froze robots.txt as it stood when the gate landed. Hash its inputs from that commit, not
    // from the working tree, so the freeze stays checked while src/lib/site.ts goes on changing.
    const atGate = mkdtempSync(join(tmpdir(), 'gate-at-start-'));
    try {
      const tar = join(atGate, 'at-gate.tar');
      execFileSync('git', ['-C', repo, 'archive', '-o', tar, SWEEP_BASE, 'src', 'package.json', 'package-lock.json']);
      execFileSync('tar', ['-x', '-f', tar, '-C', atGate]);
      expect(start.endpoints['robots.txt']).toBe(templateInputs(atGate, 'robots.txt').hash);
      expect(templateInputs(atGate, 'robots.txt').files).toContain('src/lib/site.ts');
    } finally {
      rmSync(atGate, { recursive: true, force: true });
    }
    expect(templateInputs(repo, 'robots.txt').files).toContain('src/lib/site.ts');
    expect(Object.keys(start.endpoints)).toContain('sitemap.xml');
  }, 120_000);

  it('keeps the menu in src/lib/nav.ts, which only the layout and the About page read, so a menu change re-keys the shared unit and the About page only', () => {
    const site = readFileSync(join(repo, 'src', 'lib', 'site.ts'), 'utf8');
    expect(site).not.toMatch(/\bNAV\b|\bOTHER_PRODUCTS\b/);
    expect(sharedInputs(repo).files).toContain('src/lib/nav.ts');
    for (const id of listEndpoints(repo)) expect([id, templateInputs(repo, id).files.includes('src/lib/nav.ts')]).toEqual([id, false]);
    expect(listTemplates(repo).filter((id) => templateInputs(repo, id).files.includes('src/lib/nav.ts'))).toEqual(['about/index']);
    // The gate's import scanner reads the usual import forms only. So that no other form (a .js suffix, a
    // comment or a $ name inside the braces, a template string, export * from) can reach the menu unseen,
    // any mention of a module path ending in /nav in the site's code, the Worker or the sitemap's script
    // must be in the layout or the About page.
    const NAV_PATH = /['"`][^'"`\n]*\/nav(?:\.[cm]?[jt]sx?)?['"`]/;
    const code = (dir: string): string[] => {
      const out: string[] = [];
      const walk = (d: string): void => {
        for (const e of readdirSync(d, { withFileTypes: true })) {
          const f = join(d, e.name);
          if (e.isDirectory()) walk(f);
          else if (/\.(?:[cm]?[jt]sx?|astro|svelte|vue|md|mdx|html)$/.test(e.name)) out.push(f.slice(repo.length + 1).split('\\').join('/'));
        }
      };
      try { walk(join(repo, dir)); } catch { /* absent */ }
      return out;
    };
    const readers = [...code('src'), ...code('worker'), ...templateInputs(repo, 'sitemap.xml').files]
      .filter((f) => NAV_PATH.test(readFileSync(join(repo, f), 'utf8')));
    expect(readers.sort()).toEqual(['src/layouts/Base.astro', 'src/pages/about/index.astro']);
  }, 120_000);

  it('keeps a file used by more than 25 templates but not listed in each template\'s own review', () => {
    // The kit's own files are used by 27 or more templates. They are not shared, so every template that uses
    // them has them in its review hash: a change to one re-keys each of those templates for its own review.
    expect(SHARED_MIN).toBe(41);
    expect(SHARED_FLOOR).toBe(10);
    // Every template that reaches a file at all (the full reach, shared files included) against the templates
    // whose review hash holds it: for a file used by more than 25 templates and not listed the two lists must be the same.
    const uses = new Map<string, string[]>();
    const hashed = new Map<string, string[]>();
    for (const id of listTemplates(repo)) {
      for (const f of templateInputs(repo, id, undefined, new Map(), { split: false }).files) uses.set(f, [...(uses.get(f) ?? []), id]);
      for (const f of templateInputs(repo, id).files) hashed.set(f, [...(hashed.get(f) ?? []), id]);
    }
    const middle = [...uses].filter(([f, ids]) => /^src\/(styles|components)\//.test(f) && ids.length > 25 && !SHARED_FILES.includes(f));
    expect(middle.map(([f]) => f)).toEqual(expect.arrayContaining(['src/components/kit/KHead.astro', 'src/components/kit/KPage.astro', 'src/styles/kit.css']));
    for (const [f, ids] of middle) {
      expect(ids.length).toBeLessThanOrEqual(SHARED_MIN);
      expect(ids).toContain('scorecard/laws-compared/index');
      expect(hashed.get(f)).toEqual(ids);
    }
    // A listed file stays out of every template's hash, however few of the templates now use it.
    for (const f of SHARED_FILES) expect(hashed.has(f)).toBe(false);
  }, 120_000);

  it('lets a page move from one shared-list file to another without moving either in or out of the shared unit', () => {
    const counts = (pageHead: number, kit: number) => new Map([
      ['src/styles/tokens.css', 56], ['src/styles/layout.css', 56], ['src/components/Wordmark.astro', 56], ['src/components/Arrow.astro', 42],
      ['src/components/SiteSearch.astro', 56], ['src/styles/search-link.css', 56], ['src/styles/search.css', 56],
      ['src/components/PageHead.astro', pageHead], ['src/components/kit/KHead.astro', kit], ['src/components/kit/KPage.astro', kit], ['src/styles/kit.css', kit],
    ]);
    // Main on 9 Dec 2026 (PageHead 29, kit 27), the tie the single line could not hold (28 and 28), and the next move.
    for (const [ph, kit] of [[29, 27], [28, 28], [27, 29]] as const) expect(sharedListProblems(counts(ph, kit))).toEqual([]);
    // The edges: the kit past SHARED_MIN must join; PageHead down to SHARED_FLOOR must leave.
    expect(sharedListProblems(counts(29, SHARED_MIN + 1))).toEqual([
      `src/components/kit/KHead.astro is used by ${SHARED_MIN + 1} templates, more than SHARED_MIN (${SHARED_MIN}): list it in SHARED_FILES`,
      `src/components/kit/KPage.astro is used by ${SHARED_MIN + 1} templates, more than SHARED_MIN (${SHARED_MIN}): list it in SHARED_FILES`,
      `src/styles/kit.css is used by ${SHARED_MIN + 1} templates, more than SHARED_MIN (${SHARED_MIN}): list it in SHARED_FILES`,
    ]);
    expect(sharedListProblems(counts(SHARED_FLOOR, 27))).toEqual([
      `src/components/PageHead.astro is listed in SHARED_FILES but used by ${SHARED_FLOOR} templates, not more than SHARED_FLOOR (${SHARED_FLOOR}): take it out`,
    ]);
    expect(sharedListProblems(counts(SHARED_FLOOR + 1, SHARED_MIN))).toEqual([]);
  });

  it('keeps the history rewrite map frozen and valid, and reads old commits and reworded files through it', () => {
    const path = join(repo, 'reviews', HISTORY_REWRITE);
    const text = readFileSync(path, 'utf8');
    expect(sha(text)).toBe(REWRITE_PIN);
    expect(rewriteProblems(text)).toEqual([]);
    const doc = JSON.parse(text);
    // Every rewritten commit is on main's history, and each old ID maps to it.
    const [oldId, newId] = Object.entries(doc.commits)[0] as [string, string];
    expect(commitOf(oldId)).toBe(newId);
    expect(commitOf(newId)).toBe(newId);
    for (const id of Object.values(doc.commits) as string[]) expect(gitAncestry(repo, id, 'HEAD')).toBe(true);
    expect(gitAncestry(repo, oldId, 'HEAD')).toBe(true);
    // The sweep landed as c94f2dd: through the map it is SWEEP_BASE.
    expect(commitOf('c94f2ddb8d9deb3d2c5b67ca2dc0dbb9ee0c3edb')).toBe(SWEEP_BASE);
    // A reworded file version counts at its digest from before; any other digest is itself.
    const f = doc.files[0];
    expect(asReviewed(f.path, f.to)).toBe(f.from);
    expect(asReviewed(f.path, f.from)).toBe(f.from);
    expect(asReviewed('src/other.ts', f.to)).toBe(f.to);
    const b = doc.output.built[0];
    expect(builtAsReviewed(b.file, b.to)).toBe(b.from);
    expect(builtAsReviewed('index.html', b.to)).toBe(b.to);
  });

  it('refuses a rewrite map that changed, or whose built change lacks the checker re-run or review', () => {
    const text = readFileSync(join(repo, 'reviews', HISTORY_REWRITE), 'utf8');
    expect(rewriteProblems(text + ' ')).toEqual([`reviews/${HISTORY_REWRITE} was changed; it is frozen`]);
    expect(rewriteProblems(null)).toEqual([`reviews/${HISTORY_REWRITE} is missing`]);
    const doc = JSON.parse(text);
    const check = (d: unknown) => { const t = JSON.stringify(d); return rewriteProblems(t, sha(t)); };
    expect(check(doc)).toEqual([]);
    const noReview = structuredClone(doc); delete noReview.output.review;
    expect(check(noReview).join()).toMatch(/output\.review must be a checker PASS/);
    const failed = structuredClone(doc); failed.output.review.verdict = 'FAIL';
    expect(check(failed).join()).toMatch(/output\.review must be a checker PASS/);
    const moved = structuredClone(doc); moved.output.hunks[0].new += ' More.';
    expect(check(moved).join()).toMatch(/output\.rerun must name the independent checker/);
    const twice = structuredClone(doc); const [a, b] = Object.keys(twice.commits) as [string, string]; twice.commits[b] = twice.commits[a];
    expect(check(twice).join()).toMatch(/two commits map to the same rewritten commit/);
    const same = structuredClone(doc); same.files[0].to = same.files[0].from;
    expect(check(same).join()).toMatch(/files must list/);
  });

  it('keeps the sweep baseline frozen, with every template the sweep reviewed', () => {
    const text = readFileSync(join(repo, 'reviews', '_sweep-at-start.json'), 'utf8');
    expect(sha(text)).toBe(SWEEP_PIN);
    expect(Object.keys(JSON.parse(text).templates).length).toBe(51);
  });

  it('keeps the start list frozen, and it is not a pass', () => {
    const text = readFileSync(join(repo, 'reviews', '_templates-at-start.json'));
    expect(sha(text)).toBe(START_PIN);
    expect(new TextDecoder().decode(text)).not.toMatch(/"baseline"|"PASS"/);
    expect(OWES_REVIEW_EXEMPTION).toBe(true);
  });

  it('pins the sweep base to main after the gate landed, and checks out the history the gate needs', () => {
    expect(SWEEP_BASE).toBe('57d141b8883d6bdb2e95e981d3648e9841540480');
    expect(gitAncestry(repo, SWEEP_BASE, 'HEAD')).toBe(true);
    // The first checkout step alone: up to the next step, whether that step starts with `- uses:` or `- name:`.
    const checkoutOf = (yml: string) => yml.slice(yml.indexOf('actions/checkout@')).split(/\n\s+- (?:uses|name):/)[0]!;
    // The tests read files from SWEEP_BASE (git archive), which a clone without file contents (and without
    // credentials) cannot fetch. Every workflow that runs them (CI, publishing, and both refreshes, which run
    // npm test) checks out full history with contents, no filter of any kind, and no stored credentials.
    for (const yml of [ciYml, publishYml, refreshYml, billsRefreshYml]) {
      expect(checkoutOf(yml)).toMatch(/\n\s+fetch-depth: 0$/m);
      expect(checkoutOf(yml)).toMatch(/\n\s+persist-credentials: false$/m);
      expect(yml).not.toMatch(/^\s*filter:/m);
    }
  });

  it('runs the gate before publishing, and as a warning on pull requests', () => {
    const gate = publishYml.indexOf('npm run check:reviews\n');
    expect(gate).toBeGreaterThan(publishYml.indexOf('npm run build'));
    expect(gate).toBeLessThan(publishYml.indexOf('name: Publish to ClinX.org'));
    expect(publishYml).not.toMatch(/check:reviews[^\n]*--warn/);
    expect(ciYml).toMatch(/npm run check:reviews -- --warn/);
  });

  it('runs the gate in both refresh workflows after the rebuild, before the site is handed to publishing', () => {
    for (const yml of [refreshYml, billsRefreshYml]) {
      const gate = yml.indexOf('run: npm run check:reviews\n');
      expect(gate).toBeGreaterThan(-1);
      expect(gate).toBeGreaterThan(Math.max(yml.indexOf('npm run build'), yml.indexOf('scripts/refresh/refresh.sh')));
      expect(gate).toBeLessThan(yml.indexOf('name: site'));
      expect(gate).toBeLessThan(yml.indexOf('name: Publish to ClinX.org'));
    }
  });

  it('knows every source file that reads data with node:fs instead of importing it', () => {
    const walkSrc = (dir: string): string[] =>
      readdirSync(join(repo, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkSrc(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
    const readers = walkSrc('src').filter((f) => /\.(ts|js|mjs|astro)$/.test(f) && /from ['"](node:)?fs(\/promises)?['"]/.test(readFileSync(join(repo, f), 'utf8')));
    expect(readers.sort()).toEqual(Object.keys(FS_READS).sort());
  });

  it('keeps no screenshot in the repository', () => {
    expect(() => readFileSync(join(repo, 'reviews', 'shots', 'README.md'))).toThrow();
    for (const rec of ['index', 'health-centers/index']) {
      const r = JSON.parse(readFileSync(join(repo, 'reviews', recordPathOf(rec)), 'utf8'));
      expect(r.shots['1366-light'].path).toMatch(/^templates\//);
      expect(r.shots['1366-light'].sha256).toMatch(/^sha256:[0-9a-f]{64}$/);
      expect(r.reviewer.run).toMatch(/^a[0-9a-f]{16}$/);
    }
  });
});

describe('the shared "no regression vs sweep" path', () => {
  // The sweep: the registry failed U1, the home page passed it. Then a shared stylesheet changes, and the
  // shared review fails U1 on /registry/ (failed at the sweep) and on / (not in the sweep: needs a measure).
  const failU1 = { U1: { result: 'FAIL', note: 'Leads name no reader.', fix: ['Name the reader.'], scope: 'page', vsBefore: { all: 'same' } }, T2: { result: 'N/A', note: 'No table.' } };
  const CHECK = { role: 'checker', agent: 'checker-site-confirm', run: 'c0ffee1234567890a', date: TODAY, model: 'model-b', verdict: 'UPHELD' };
  const MEASURED = { main: [348, 341], change: [348, 341], unit: 'px (scrollWidth/clientWidth of the inner scroller at 375)', vsMain: 'same', confirmedBy: CHECK.run };
  const nr = (over: Record<string, unknown> = {}) => ({
    targets: [{ target: 'Header type on tables that cannot be sorted', fixed: true, evidence: 'thead th rule equals main; shots show muted 13 px headers.' }],
    fails: { U1: { scope: 'page', vsMain: 'same', pages: { '/registry/': { template: 'registry/index' }, '/': { template: 'index', measured: MEASURED } } } },
    owes: { index: ['U1'] },
    check: CHECK,
    ...over,
  });
  let pin: string;
  let base: string;
  const setup = (): void => {
    pin = freeze();
    record('registry/index', { verdict: 'FAIL', rubric: { U1: failU1.U1, T2: failU1.T2 }, fixSize: 'M', summary: 'No reader.' });
    const text = JSON.stringify(sweepBaseline(root, reviews, { date: TODAY, source: 'test' }), null, 1) + '\n';
    write(join(reviews, '_sweep-at-start.json'), text);
    base = sha(text);
    src('src/styles/tokens.css', ':root{--space:4px}');
  };
  const shared = (noRegression: unknown, over: Record<string, unknown> = {}): void =>
    sharedRecord({ verdict: 'FAIL', rubric: failU1, reviewer: { ...run, model: 'model-a' }, noRegression, ...over });
  const result = (sweepPin = base) =>
    checkReviews({ root, reviewsDir: reviews, pin, sweepPin, exemption: true, today: TODAY, shotsDir, teamDir, sweepBase: sweepBase ?? '0'.repeat(40), mainRef: 'main' }).find((r) => r.kind === 'shared')!;
  const why = (): string => result().problems.join(' | ');

  it('passes a failing shared review whose FAILs failed at the sweep or are measured no worse, labelled and leaving the measured item owed', () => {
    setup();
    shared(nr());
    const r = result();
    expect(r.state).toBe('pass');
    expect(r.label).toBe('pass (shared; no regression vs sweep)');
    expect(r.label).toBe(NO_REGRESSION_LABEL);
    expect(r.owes).toEqual({ index: ['U1'] });
  });

  it('passes with nothing owed when every FAIL page failed at the sweep', () => {
    setup();
    shared(nr({ fails: { U1: { scope: 'page', vsMain: 'same', pages: { '/registry/': { template: 'registry/index' } } } }, owes: {} }));
    expect(result().state).toBe('pass');
    expect(result().owes).toEqual({});
  });

  it('without the path, the same failing review still blocks', () => {
    setup();
    shared(undefined);
    expect(result().state).toBe('block');
    expect(why()).toMatch(/review verdict FAIL \(U1\)/);
  });

  it('(a) blocks without a targets list, and with a target not fixed or without evidence', () => {
    setup();
    shared(nr({ targets: undefined }));
    expect(result().state).toBe('block');
    expect(why()).toMatch(/\(a\) noRegression.targets must list every target/);
    shared(nr({ targets: [] }));
    expect(why()).toMatch(/\(a\) noRegression.targets must list/);
    shared(nr({ targets: [{ target: 'Sort buttons 44 px', fixed: false, evidence: 'still 26.8 px' }] }));
    expect(why()).toMatch(/\(a\) target "Sort buttons 44 px" is not fixed/);
    shared(nr({ targets: [{ target: 'Sort buttons 44 px', fixed: true }] }));
    expect(why()).toMatch(/has no evidence/);
  });

  it('(b) blocks a failed item with no row, a row for an item that did not fail, and a missing fails list', () => {
    setup();
    shared(nr({ fails: {} }));
    expect(result().state).toBe('block');
    expect(why()).toMatch(/failed item U1 has no row/);
    shared(nr({ fails: { ...nr().fails, T2: { scope: 'page', vsMain: 'same', pages: { '/': { template: 'index' } } } } }));
    expect(why()).toMatch(/row for T2, which did not fail/);
    shared(nr({ fails: undefined }));
    expect(why()).toMatch(/noRegression.fails must hold a row/);
  });

  it('(b) blocks a shared-scoped FAIL, in the row or in the rubric', () => {
    setup();
    shared(nr({ fails: { U1: { ...nr().fails.U1, scope: 'both' } } }));
    expect(result().state).toBe('block');
    expect(why()).toMatch(/U1 is not page-scoped \(scope "both"\): a shared-scoped FAIL blocks/);
    shared(nr(), { rubric: { ...failU1, U1: { ...failU1.U1, scope: 'shared' } } });
    expect(why()).toMatch(/U1 is not page-scoped/);
  });

  it('(b) blocks a row worse than main, in the row or in the review\'s before-and-after', () => {
    setup();
    shared(nr({ fails: { U1: { ...nr().fails.U1, vsMain: 'worse' } } }));
    expect(result().state).toBe('block');
    expect(why()).toMatch(/U1 is worse than main/);
    shared(nr({ fails: { U1: { ...nr().fails.U1, vsMain: undefined } } }));
    expect(why()).toMatch(/not shown to be the same as main or better/);
    shared(nr(), { rubric: { ...failU1, U1: { ...failU1.U1, vsBefore: { '/registry/': 'worse (a new 2 px corner)' } } } });
    expect(why()).toMatch(/review says it is worse than before/);
  });

  it('(b) blocks a row with no pages, and a page under the wrong template', () => {
    setup();
    shared(nr({ fails: { U1: { scope: 'page', vsMain: 'same', pages: {} } } }));
    expect(why()).toMatch(/U1 must name the pages it fails on/);
    shared(nr({ fails: { U1: { scope: 'page', vsMain: 'same', pages: { '/': { template: 'registry/index' } } } } }));
    expect(why()).toMatch(/U1 on \/: names template "registry\/index", but the page is built by "index"/);
  });

  it('(b) blocks a page whose template did not fail the item in the sweep and that has no measure', () => {
    setup();
    shared(nr({ fails: { U1: { scope: 'page', vsMain: 'same', pages: { '/': { template: 'index' } } } }, owes: {} }));
    expect(result().state).toBe('block');
    expect(why()).toMatch(/U1 on \/: index did not fail U1 in the sweep, and the page has no measured main-vs-change comparison/);
  });

  it('(b) blocks when the sweep baseline is missing or changed', () => {
    setup();
    shared(nr());
    expect(result(sha('another sweep')).state).toBe('block');
    rmSync(join(reviews, '_sweep-at-start.json'));
    expect(why()).toMatch(/frozen sweep baseline .* is missing or changed/);
  });

  it('(2) blocks a measure without numbers or a unit', () => {
    setup();
    shared(nr({ fails: { U1: { ...nr().fails.U1, pages: { '/': { template: 'index', measured: { ...MEASURED, main: 'same as main', change: 'same' } } } } } }));
    expect(result().state).toBe('block');
    expect(why()).toMatch(/U1 on \/: the measure needs numbers for main and the change \(same count\) and a unit/);
    shared(nr({ fails: { U1: { ...nr().fails.U1, pages: { '/': { template: 'index', measured: { ...MEASURED, unit: undefined } } } } } }));
    expect(why()).toMatch(/needs numbers .* and a unit/);
    shared(nr({ fails: { U1: { ...nr().fails.U1, pages: { '/': { template: 'index', measured: { ...MEASURED, change: [348] } } } } } }));
    expect(why()).toMatch(/same count/);
  });

  it('(2) blocks a measure worse than main, or one whose numbers do not bear out its word', () => {
    setup();
    shared(nr({ fails: { U1: { ...nr().fails.U1, pages: { '/': { template: 'index', measured: { ...MEASURED, change: [378, 341], vsMain: 'worse' } } } } } }));
    expect(result().state).toBe('block');
    expect(why()).toMatch(/U1 on \/: measured worse than main/);
    shared(nr({ fails: { U1: { ...nr().fails.U1, pages: { '/': { template: 'index', measured: { ...MEASURED, change: [378, 341] } } } } } }));
    expect(why()).toMatch(/measured "same" but main 348\/341 and the change 378\/341 differ/);
    shared(nr({ fails: { U1: { ...nr().fails.U1, pages: { '/': { template: 'index', measured: { ...MEASURED, vsMain: 'better' } } } } } }));
    expect(why()).toMatch(/measured "better" but main and the change are equal/);
  });

  it('(2) blocks a measure the independent check did not confirm', () => {
    setup();
    shared(nr({ fails: { U1: { ...nr().fails.U1, pages: { '/': { template: 'index', measured: { ...MEASURED, confirmedBy: undefined } } } } } }));
    expect(result().state).toBe('block');
    expect(why()).toMatch(/U1 on \/: the measure is not confirmed by the independent check/);
    shared(nr({ fails: { U1: { ...nr().fails.U1, pages: { '/': { template: 'index', measured: { ...MEASURED, confirmedBy: run.run } } } } } }));
    expect(why()).toMatch(/not confirmed by the independent check/);
  });

  it('(2) blocks when the measured item is not added to its template\'s owed list', () => {
    setup();
    shared(nr({ owes: undefined }));
    expect(result().state).toBe('block');
    expect(why()).toMatch(/noRegression.owes.index must list U1/);
    shared(nr({ owes: { index: ['U1'], 'registry/index': ['U1'] } }));
    expect(why()).toMatch(/noRegression.owes.registry\/index must list nothing/);
  });

  it('(c) blocks without an independent check, or one that did not uphold, ran on the reviewer\'s model, or is the reviewer or builder', () => {
    setup();
    shared(nr({ check: undefined }));
    expect(result().state).toBe('block');
    expect(why()).toMatch(/\(c\) noRegression.check must name the independent check/);
    shared(nr({ check: { ...CHECK, verdict: 'DISPUTED' } }));
    expect(why()).toMatch(/\(c\) the independent check did not uphold the review \(verdict "DISPUTED"/);
    shared(nr({ check: { ...CHECK, model: 'model-a' } }));
    expect(why()).toMatch(/ran on the reviewer's model \(model-a\)/);
    shared(nr({ check: { ...CHECK, model: undefined } }));
    expect(why()).toMatch(/must name the independent check: role "checker", agent, run, date and model/);
    shared(nr(), { reviewer: run });
    expect(why()).toMatch(/reviewer.model is missing/);
    shared(nr({ check: { ...CHECK, agent: run.agent } }));
    expect(why()).toMatch(/the independent check is the reviewer or the builder/);
    shared(nr({ check: { ...CHECK, run: 'git:abc1234' } }));
    expect(why()).toMatch(/the independent check is the reviewer or the builder/);
    shared(nr({ check: { ...CHECK, date: '2099-01-01' } }));
    expect(why()).toMatch(/check.date is in the future/);
  });

  it('refuses a passing review (it needs no path) and a record that is not a valid review', () => {
    setup();
    shared(nr(), { verdict: 'PASS', rubric: pass });
    expect(result().state).toBe('block');
    expect(why()).toMatch(/a PASS needs none/);
    shared(nr(), { shots: {} });
    expect(result().state).toBe('block');
    expect(why()).toMatch(/screenshot .* is missing/);
  });

  it('is not for a page template: a page review cannot use the path', () => {
    setup();
    src('src/pages/registry/index.astro', "---\nimport Base from '../../layouts/Base.astro';\nimport { rows } from '../../lib/rows';\n---\n<Base><h1>Registry</h1>{rows}</Base>");
    record('registry/index', { verdict: 'FAIL', rubric: failU1, reviewer: { ...run, model: 'model-a' }, noRegression: nr({ fails: { U1: { scope: 'page', vsMain: 'same', pages: { '/registry/': { template: 'registry/index' } } } }, owes: {} }) });
    const r = checkReviews({ root, reviewsDir: reviews, pin, sweepPin: base, exemption: true, today: TODAY, shotsDir, teamDir }).find((x) => x.id === 'registry/index' && x.kind === 'template')!;
    expect(r.state).toBe('block');
    expect(r.problems.join(' ')).toMatch(/the "no regression vs sweep" path is only for the shared unit "site", not a template/);
  });
});

describe('shared "before" on a branch: the landed reviewed commit', () => {
  /** Main at the sweep ("before"), then the reviewed shared change squash-merged to main with its review
   *  record. Returns the landed commit. */
  const landReviewedChange = (): string => {
    repoOnce();
    commit('wip');
    git('checkout', '-q', 'main');
    src('src/styles/tokens.css', ':root{--space:8px}');
    sharedRecord();
    return commit('the reviewed shared change and its record, squash-merged');
  };
  const branchFromMain = (name: string): void => {
    git('checkout', '-q', '-b', name, 'main');
    src('src/pages/about.astro', '<p>About</p>');
    commit('a page change on the branch');
  };

  it('a branch from main after the landed reviewed commit passes on the record whose "before" is from before it', () => {
    const pin = freeze();
    landReviewedChange();
    branchFromMain('next');
    sharedRecord();
    expect(sharedState(pin)).toBe('pass');
  });

  it('that commit plus one more unreviewed shared commit on main still blocks the branch', () => {
    const pin = freeze();
    landReviewedChange();
    src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\n---\n<header>ClinX</header><slot />");
    commit('an unreviewed shared change on main');
    branchFromMain('next');
    sharedRecord();
    expect(sharedWhy(pin)).toMatch(/is out of date: 2 later commit\(s\) on main changed the shared files; shoot "before" again from where this branch left main/);
  });

  it('a branch that changes a shared file on top of the landed commit still blocks', () => {
    const pin = freeze();
    landReviewedChange();
    branchFromMain('next');
    src('src/styles/tokens.css', ':root{--space:12px}');
    commit('a shared change on the branch');
    sharedRecord();
    expect(sharedWhy(pin)).toMatch(/is out of date: 1 later commit\(s\) on main changed the shared files/);
  });

  it('main is unchanged: the landed commit alone passes, one more shared commit blocks', () => {
    const pin = freeze();
    landReviewedChange();
    sharedRecord();
    expect(sharedState(pin)).toBe('pass');
    src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\n---\n<header>ClinX</header><slot />");
    commit('an unreviewed shared change on main');
    sharedRecord();
    expect(sharedWhy(pin)).toMatch(/is out of date: 1 later commit\(s\) on main changed the shared files; shoot "before" again from the commit before the change/);
  });
});

describe('shared "before": a reviewed change landed by a merge commit', () => {
  /** Main at the sweep ("before"), then a branch with two shared commits and its review record, landed on
   *  main by a merge commit. */
  const landByMerge = (): void => {
    repoOnce();
    commit('wip');
    git('checkout', '-q', '-b', 'reviewed', 'main');
    src('src/styles/tokens.css', ':root{--space:8px}');
    commit('first shared commit on the branch');
    src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\n---\n<header>ClinX</header><slot />");
    commit('second shared commit on the branch');
    sharedRecord();
    commit('its review record');
    git('checkout', '-q', 'main');
    git('merge', '-q', '--no-ff', '-m', 'merge the reviewed change', 'reviewed');
  };
  const branchFromMain = (name: string): void => {
    git('checkout', '-q', '-b', name, 'main');
    src('src/pages/about.astro', '<p>About</p>');
    commit('a page change on the branch');
  };

  it('on main, the merge counts as the one change under review, however many commits its branch had', () => {
    const pin = freeze();
    landByMerge();
    expect(sharedState(pin)).toBe('pass');
  });

  it('on main, one more unreviewed shared commit after the merge blocks', () => {
    const pin = freeze();
    landByMerge();
    src('src/styles/tokens.css', ':root{--space:12px}');
    commit('an unreviewed shared change on main');
    sharedRecord();
    expect(sharedWhy(pin)).toMatch(/is out of date: 1 later commit\(s\) on main changed the shared files; shoot "before" again from the commit before the change/);
  });

  it('a branch from main after the merge passes on the record whose "before" is from before it', () => {
    const pin = freeze();
    landByMerge();
    branchFromMain('next');
    expect(sharedState(pin)).toBe('pass');
  });

  it('a branch from main after the merge and one more unreviewed shared commit blocks', () => {
    const pin = freeze();
    landByMerge();
    src('src/styles/tokens.css', ':root{--space:12px}');
    commit('an unreviewed shared change on main');
    branchFromMain('next');
    sharedRecord();
    expect(sharedWhy(pin)).toMatch(/is out of date: 2 later commit\(s\) on main changed the shared files; shoot "before" again from where this branch left main/);
  });
});

describe('the claims gate: an anthropic attack standing in after two empty runs of the other family', () => {
  const RAW1 = 'raw-2026-12-01-registry-attack';
  const RAW2 = 'raw-2026-12-01-registry-narrow-attack';
  /** Keeps the two empty runs' raw output in the team folder and returns the substitute attack. */
  const substitute = (over: Record<string, unknown> = {}, runs?: unknown[]): Record<string, unknown> => {
    write(join(teamDir, 'results', '2026-12-01-registry-attack.raw.json'), '');
    write(join(teamDir, 'results', '2026-12-01-registry-narrow-attack.raw.json'), '{"text":""}');
    const emptyRuns = runs ?? [
      { brief: 'brief-2026-12-01-registry-attack', raw: RAW1, sha256: sha(''), timeout: 1800, resultFileFirst: true, result: 'empty' },
      { brief: 'brief-2026-12-01-registry-narrow-attack', raw: RAW2, sha256: sha('{"text":""}'), timeout: 1800, resultFileFirst: true, result: 'empty' },
    ];
    return {
      id: ATTACK, family: 'anthropic', model: 'model-a', agent: 'attacker-registry-01', run: 'a9f8e7d6c5b4a3921',
      sha256: sha('# Attack\n1. The 28.7% share counts closed sites.\n'),
      substitute: { why: 'The other family came back empty twice: no result file after 1800 s, both runs.', emptyRuns },
      ...over,
    };
  };
  const changed = (): string => {
    const pin = freeze();
    src('src/pages/registry/index.astro', '<h1>28.7% cross a state line</h1>');
    return pin;
  };

  it('accepts a substitute with two recorded empty runs and their raw output', () => {
    const pin = changed();
    claimsRecord('registry/index', { attack: substitute() });
    expect(claimsWhy(pin, 'registry/index')).toBe('');
    expect(claimsState(pin)['registry/index']).toBe('pass');
  });

  it('refuses a substitute with fewer than two empty runs', () => {
    const pin = changed();
    const one = substitute().substitute as { emptyRuns: unknown[] };
    claimsRecord('registry/index', { attack: substitute({}, one.emptyRuns.slice(0, 1)) });
    expect(claimsState(pin)['registry/index']).toBe('block');
    expect(claimsWhy(pin, 'registry/index')).toMatch(/needs 2 recorded empty runs of the other family .* it has 1/);
    claimsRecord('registry/index', { attack: substitute({}, []) });
    expect(claimsWhy(pin, 'registry/index')).toMatch(/it has 0/);
    // A run that was not empty, not under gtimeout 1800, or not told to write its result first does not count.
    const [a, b] = one.emptyRuns as Record<string, unknown>[];
    claimsRecord('registry/index', { attack: substitute({}, [a, { ...b, result: 'findings', timeout: 3600, resultFileFirst: false }]) });
    const why = claimsWhy(pin, 'registry/index');
    expect(why).toMatch(/must be an empty run/);
    expect(why).toMatch(/under gtimeout 1800/);
    expect(why).toMatch(/write the result file first/);
    // The same run twice is not two runs.
    claimsRecord('registry/index', { attack: substitute({}, [a, a]) });
    expect(claimsWhy(pin, 'registry/index')).toMatch(/names the same raw output as another run/);
  });

  it('refuses a substitute without the empty runs\' raw output', () => {
    const pin = changed();
    const [a, b] = (substitute().substitute as { emptyRuns: Record<string, unknown>[] }).emptyRuns;
    claimsRecord('registry/index', { attack: substitute({}, [a, { ...b, raw: undefined, sha256: undefined }]) });
    expect(claimsState(pin)['registry/index']).toBe('block');
    expect(claimsWhy(pin, 'registry/index')).toMatch(/must keep its raw output/);
    // Named but not kept in the team folder, or changed since.
    claimsRecord('registry/index', { attack: substitute() });
    rmSync(join(teamDir, 'results', '2026-12-01-registry-narrow-attack.raw.json'));
    expect(claimsWhy(pin, 'registry/index')).toMatch(/raw output raw-2026-12-01-registry-narrow-attack is not in/);
    write(join(teamDir, 'results', '2026-12-01-registry-narrow-attack.raw.json'), 'edited');
    expect(claimsWhy(pin, 'registry/index')).toMatch(/does not match its sha256/);
  });

  it('refuses a substitute that does not say so, gives no reason, is by the builder model, or is by the checker', () => {
    const pin = changed();
    claimsRecord('registry/index', { attack: { ...substitute(), substitute: undefined } });
    expect(claimsWhy(pin, 'registry/index')).toMatch(/attack.family must be a model family other/);
    claimsRecord('registry/index', { attack: substitute({ substitute: { why: '', emptyRuns: (substitute().substitute as { emptyRuns: unknown[] }).emptyRuns } }) });
    expect(claimsWhy(pin, 'registry/index')).toMatch(/why the other family was unavailable/);
    claimsRecord('registry/index', { attack: substitute({ model: 'model-c' }) });
    expect(claimsWhy(pin, 'registry/index')).toMatch(/an anthropic model other than the builder's/);
    claimsRecord('registry/index', { attack: substitute({ model: 'some-other-model' }) });
    expect(claimsWhy(pin, 'registry/index')).toMatch(/an anthropic model other than the builder's/);
    claimsRecord('registry/index', { attack: substitute({ model: 'model-b' }) });
    expect(claimsWhy(pin, 'registry/index')).toBe('');
    claimsRecord('registry/index', { attack: substitute({ agent: run.agent }) });
    expect(claimsWhy(pin, 'registry/index')).toMatch(/must not be by the builder or the checker/);
    claimsRecord('registry/index', { attack: substitute({ family: 'gemini' }) });
    expect(claimsWhy(pin, 'registry/index')).toMatch(/must have attack.family "anthropic"/);
    // An xai attack cannot carry a substitute block: the substitute path is for anthropic only.
    claimsRecord('registry/index', { attack: substitute({ family: 'xai' }) });
    expect(claimsState(pin)['registry/index']).toBe('block');
    expect(claimsWhy(pin, 'registry/index')).toMatch(/must have attack.family "anthropic"/);
  });

  it('a normal attack from the other family works as before, and still needs no substitute fields', () => {
    const pin = changed();
    claimsRecord('registry/index');
    expect(claimsState(pin)['registry/index']).toBe('pass');
    claimsRecord('registry/index', { attack: { id: ATTACK, family: 'anthropic', sha256: sha('# Attack\n1. The 28.7% share counts closed sites.\n') } });
    expect(claimsWhy(pin, 'registry/index')).toMatch(/attack.family must be a model family other than the builder's and the checker's \(xai\)/);
  });
});

// Each test here makes git commits and extracts trees from them, taking one to five seconds on its own.
// Run beside the rest of the suite on a busy machine, one passed the default 5 s limit, so these get 30 s.
describe('carry-forward across a change readers cannot see, or see only as reworded text', { timeout: 30_000 }, () => {
  let baseDist: string;
  let headDist: string;
  const page = (dist: string, path: string, html: string): void => write(join(dist, path), html);
  const PAGE = (words: string, extra = ''): string => `<!doctype html><html><head><title>Registry</title><meta name="description" content="Who reports."></head><body><main><h1>Registry</h1><p>${words}</p><p>28.7% cross a state line.</p>${extra}</main></body></html>`;
  const compare = (a: string, b: string, file = 'registry/index.html') => {
    page(baseDist, file, a);
    page(headDist, file, b);
    return compareOutputs(baseDist, headDist, [file], [file]);
  };

  beforeEach(() => {
    baseDist = join(root, 'base-dist');
    headDist = join(root, 'dist');
  });

  describe('comparing two builds', () => {
    it('finds identical output identical', () => {
      expect(compare(PAGE('Maine posts a summary.'), PAGE('Maine posts a summary.'))).toEqual({ output: 'identical' });
    });
    it('finds a sentence reworded inside the same markup reworded, with the changed run as its hunk', () => {
      const r = compare(PAGE('Maine posts a summary.'), PAGE('Maine posts each report and a summary.'));
      expect(r).toEqual({ output: 'reworded', hunks: [{ file: 'registry/index.html', old: 'Maine posts a summary.', new: 'Maine posts each report and a summary.' }] });
    });
    it('treats a reworded meta description, title, alt or aria-label as text', () => {
      const r = compare(PAGE('x').replace('Who reports.', 'Which states ask clinics to report.'), PAGE('x').replace('Who reports.', 'Which states ask clinics and hospitals to report.'));
      expect(r.output).toBe('reworded');
      expect(compare(PAGE('x', '<td>Medicare</td>'), PAGE('x', '<td>Medicaid</td>')).output).toBe('full');
      expect(compare(PAGE('x').replace('Who reports.', 'Who files.'), PAGE('x').replace('Who reports.', 'Who reports.')).output).toBe('full');
    });
    it('sends a markup change to a full review', () => {
      expect(compare(PAGE('Maine posts a summary.'), PAGE('Maine posts <a href="/me/">a summary</a>.')).output).toBe('full');
      expect(compare(PAGE('a', '<a href="/me/">Maine</a>'), PAGE('a', '<a href="/vt/">Maine</a>')).output).toBe('full');
    });
    it('lets a number or date change inside a reworded sentence (the claims verify checks it); a figure that changes on its own is full', () => {
      expect(compare(PAGE('The law is repealed in 2030.'), PAGE('The law is repealed effective January 1, 2031.')).output).toBe('reworded');
      const same = compare(PAGE('The law is repealed in 2030.'), PAGE('The law is repealed in 2031.'));
      expect(same.output).toBe('full');
      expect(same.why).toMatch(/a figure changed .* outside a reworded sentence/);
      expect(compare(PAGE('x', '<td>28.7%</td>'), PAGE('x', '<td>27.9%</td>')).output).toBe('full');
      expect(compare(PAGE('Repealed in 2030.'), PAGE('Repealed effective 2031.')).output).toBe('full');
      expect(compare(PAGE('The file checksum is c5dceda38058001f here.'), PAGE('The file checksum now reads 2bc4d97d7acfb5ee here.')).output).toBe('full');
      expect(compare('state,note\nvt,"The law is repealed in 2030."\n', 'state,note\nvt,"The law is repealed effective January 1, 2031."\n', 'data/s.csv').output).toBe('full');
      expect(compare('{"vt":"The law is repealed in 2030."}', '{"vt":"The law is repealed effective January 1, 2031."}', 'data/s.json').output).toBe('reworded');
    });
    it('lets the dataset stamp change from the dataset at base to the one synced now, and nothing else about it', () => {
      const from = { version: '0.8.0', commit: '3338c8a' };
      const to = { version: '0.9.0', commit: 'ae3f598' };
      const at = (st: { version: string; commit: string }, words = 'Maine posts a summary.') => PAGE(words, `<footer><span>${datasetStamp(st)}. Filings retrieved 16 November 2026.</span></footer>`);
      const cmp = (a: string, b: string, stamp: { from: typeof from; to: typeof to } | null) => {
        page(baseDist, 'registry/index.html', a);
        page(headDist, 'registry/index.html', b);
        return compareOutputs(baseDist, headDist, ['registry/index.html'], ['registry/index.html'], { stamp });
      };
      expect(cmp(at(from), at(to), { from, to })).toEqual({ output: 'identical', stamp: { from, to } });
      // Without a sync (no stamp to allow), or to a dataset other than the one synced, it is a value change: full.
      expect(cmp(at(from), at(to), null).output).toBe('full');
      expect(cmp(at(from), at({ version: '0.9.0', commit: 'bbbbbbb' }), { from, to }).output).toBe('full');
      expect(cmp(at(from), at({ version: '0.9.1', commit: 'ae3f598' }), { from, to }).output).toBe('full');
      // From a stamp other than base's dataset: full.
      expect(cmp(at({ version: '0.7.0', commit: '1111111' }), at(to), { from, to }).output).toBe('full');
      // A reworded sentence beside the stamp is still reworded, with the stamp.
      const r = cmp(at(from), at(to, 'Maine posts each report and a summary.'), { from, to });
      expect(r.output).toBe('reworded');
      expect(r.stamp).toEqual({ from, to });
    });
    it('allows the stamp only once per page, inside the footer', () => {
      const from = { version: '0.8.0', commit: '3338c8a' };
      const to = { version: '0.9.0', commit: 'ae3f598' };
      const cmp = (a: string, b: string) => {
        page(baseDist, 'registry/index.html', a);
        page(headDist, 'registry/index.html', b);
        return compareOutputs(baseDist, headDist, ['registry/index.html'], ['registry/index.html'], { stamp: { from, to } }).output;
      };
      const foot = (st: typeof from) => `<footer>${datasetStamp(st)}.</footer>`;
      // In the body, where an article could pin its figures to a dataset: a full review.
      expect(cmp(PAGE(`Figures as of ${datasetStamp(from)}.`, foot(from)), PAGE(`Figures as of ${datasetStamp(to)}.`, foot(to)))).toBe('full');
      expect(cmp(PAGE('Maine posts a summary.', `<div>${datasetStamp(from)}</div>`), PAGE('Maine posts a summary.', `<div>${datasetStamp(to)}</div>`))).toBe('full');
      expect(cmp(PAGE('Maine posts a summary.', foot(from)), PAGE('Maine posts a summary.', foot(to)))).toBe('identical');
    });

    describe('a derived checksum (a linked file\'s sha256 printed on the page)', () => {
      const hex = (t: string): string => createHash('sha256').update(t).digest('hex');
      const DL = (h: string, href = '/data/rows.csv') => `<li><a href="${href}" download>Download</a><span class="hash">${h}</span></li>`;
      const files = (a: string, b: string, path = 'data/rows.csv') => { write(join(baseDist, path), a); write(join(headDist, path), b); };
      it('lets the checksum change to the linked file\'s sha256 in this build, computed from the two built files', () => {
        files('a\n1\n', 'a\n2\n');
        expect(compare(PAGE('Maine posts a summary.', DL(hex('a\n1\n'))), PAGE('Maine posts a summary.', DL(hex('a\n2\n')))))
          .toEqual({ output: 'identical', checksums: [{ file: 'registry/index.html', of: 'data/rows.csv', old: hex('a\n1\n'), new: hex('a\n2\n') }] });
      });
      it('sends a checksum that is not the built file\'s sha256 (either side), or has no link to its file, to a full review', () => {
        files('a\n1\n', 'a\n2\n');
        expect(compare(PAGE('x', DL(hex('a\n1\n'))), PAGE('x', DL(hex('a\n3\n')))).output).toBe('full');
        expect(compare(PAGE('x', DL(hex('a\n0\n'))), PAGE('x', DL(hex('a\n2\n')))).output).toBe('full');
        expect(compare(PAGE('x', `<span>${hex('a\n1\n')}</span>`), PAGE('x', `<span>${hex('a\n2\n')}</span>`)).output).toBe('full');
        // A link that leaves the build folder is never followed.
        expect(compare(PAGE('x', DL(hex('a\n1\n'), '/../base-dist/data/rows.csv')), PAGE('x', DL(hex('a\n2\n'), '/../base-dist/data/rows.csv'))).output).toBe('full');
      });
      it('keeps every other change on the page: a reworded sentence is still a hunk, a changed value still full', () => {
        files('a\n1\n', 'a\n2\n');
        const r = compare(PAGE('Maine posts a summary.', DL(hex('a\n1\n'))), PAGE('Maine posts each report and a summary.', DL(hex('a\n2\n'))));
        expect(r.output).toBe('reworded');
        expect(r.hunks).toEqual([{ file: 'registry/index.html', old: 'Maine posts a summary.', new: 'Maine posts each report and a summary.' }]);
        expect(r.checksums).toHaveLength(1);
        expect(compare(PAGE('x', DL(hex('a\n1\n')) + '<td>12</td>'), PAGE('x', DL(hex('a\n2\n')) + '<td>13</td>')).output).toBe('full');
        // The old checksum printed a second time, elsewhere, as a value: not derived.
        expect(compare(PAGE('x', DL(hex('a\n1\n')) + `<p>${hex('a\n1\n')}</p>`), PAGE('x', DL(hex('a\n2\n')) + `<p>${hex('a\n1\n')}</p>`)).output).toBe('full');
      });
    });

    it('sends a missing build, or a file added or dropped, to a full review', () => {
      expect(compareOutputs(baseDist, headDist, [], ['registry/index.html']).output).toBe('full');
      page(baseDist, 'a.html', 'x');
      page(headDist, 'a.html', 'x');
      page(headDist, 'b.html', 'x');
      expect(compareOutputs(baseDist, headDist, ['a.html'], ['a.html', 'b.html']).output).toBe('full');
    });
    it('compares JSON by its strings: a reworded string is reworded; a number, a key or the layout is full', () => {
      expect(compare('{"me":{"stands":"Maine posts a summary report.","n":3}}', '{"me":{"stands":"Maine posts each report and a summary.","n":3}}', 'data/s.json')).toEqual({ output: 'reworded', hunks: [{ file: 'data/s.json /me/stands', old: 'Maine posts a summary report.', new: 'Maine posts each report and a summary.' }] });
      expect(compare('{"status":"open"}', '{"status":"closed"}', 'data/s.json').output).toBe('full');
      expect(compare('{"url":"https://a.example/x posted each year here"}', '{"url":"https://a.example/y posted each year here"}', 'data/s.json').output).toBe('full');
      expect(compare('{"n":3}', '{"n":4}', 'data/s.json').output).toBe('full');
      expect(compare('{"a":"x"}', '{"b":"x"}', 'data/s.json').output).toBe('full');
      expect(compare('{"a":"x"}', '{ "a": "x" }', 'data/s.json').output).toBe('full');
    });
    it('compares CSV by its cells: a reworded text cell is reworded; a header, a row or a figure is full', () => {
      expect(compare('state,note\nme,"Maine posts, in short, a summary."\n', 'state,note\nme,"Maine posts each report, and a summary."\n', 'data/s.csv').output).toBe('reworded');
      expect(compare('state,note\nme,RI\n', 'state,note\nme,MA\n', 'data/s.csv').output).toBe('full');
      expect(compare('state,note\nme,-12%\n', 'state,note\nme,12%\n', 'data/s.csv').output).toBe('full');
      expect(compare('state,note\nme,"a b c d e"\n', 'state,note\nme,"a b c d e"\r\n', 'data/s.csv').output).toBe('full');
      expect(compare('state,note\nme,a\n', 'state,notes\nme,a\n', 'data/s.csv').output).toBe('full');
      expect(compare('state,n\nme,3\n', 'state,n\nme,4\n', 'data/s.csv').output).toBe('full');
      expect(compare('state,n\nme,3\n', 'state,n\nme,3\nvt,4\n', 'data/s.csv').output).toBe('full');
    });
    it('compares structured data in a page (JSON-LD) by its strings', () => {
      const ld = (d: string) => PAGE('x', `<script type="application/ld+json">{"description":"${d}"}</script>`);
      expect(compare(ld('Maine posts a summary report.'), ld('Maine posts each report and a summary.')).output).toBe('reworded');
    });
    it('treats a sign, unit, scale or month beside a figure as part of it, and a changed script as markup', () => {
      expect(compare(PAGE('x', '<td>5 mg</td>'), PAGE('x', '<td>5 g</td>')).output).toBe('full');
      expect(compare(PAGE('x', '<td>$1.2 million</td>'), PAGE('x', '<td>$1.2 billion</td>')).output).toBe('full');
      expect(compare(PAGE('x', '<td>-12%</td>'), PAGE('x', '<td>12%</td>')).output).toBe('full');
      expect(compare(PAGE('Reports are due December 1.'), PAGE('Reports are due November 1.')).output).toBe('full');
      expect(compare(PAGE('x', '<script>var title = "a";</script>'), PAGE('x', '<script>var title = "b";</script>')).output).toBe('full');
    });
  });

  describe('a declared display-only pattern: link-wrap', () => {
    const URL = 'https://www.health.mn.gov/data/340b/docs/2025report.pdf';
    const A = (u = URL, t = u): string => `<a href="${u}">${t}</a>`;
    const wrap = (a: string, b: string, file = 'registry/index.html') => {
      page(baseDist, file, a);
      page(headDist, file, b);
      return compareOutputs(baseDist, headDist, [file], [file], { pattern: 'link-wrap' });
    };

    it('finds a URL made into a link with the same visible text display-only, with the link listed', () => {
      expect(wrap(PAGE(`The 2025 report: ${URL}.`), PAGE(`The 2025 report: ${A()}.`))).toEqual({ output: 'display', pattern: 'link-wrap', wraps: [{ file: 'registry/index.html', form: 'url', text: URL, href: URL }] });
    });
    it('takes a markdown autolink <URL> drawn with its angle brackets kept as the url form; dropping them is a text change', () => {
      const r = wrap(PAGE(`The 2025 report: &lt;${URL}&gt;`), PAGE(`The 2025 report: &lt;${A()}&gt;`));
      expect(r.output).toBe('display');
      expect(r.wraps![0]!.form).toBe('url');
      expect(wrap(PAGE(`The 2025 report: &lt;${URL}&gt;`), PAGE(`The 2025 report: ${A()}`)).output).toBe('full');
    });
    it('takes no other text as a link\'s text: a markdown link\'s text made into a link is a full review', () => {
      expect(wrap(PAGE('Read the 2025 report first.'), PAGE(`Read ${A(URL, 'the 2025 report')} first.`)).output).toBe('full');
    });
    it('escapes and query strings: the text and the href stand for the same URL', () => {
      const q = 'https://a.example/x?y=1&amp;z=2';
      expect(wrap(PAGE(`See ${q} here.`), PAGE(`See ${A(q)} here.`)).output).toBe('display');
      expect(wrap(PAGE(`See ${q} here.`), PAGE(`See ${A('https://a.example/x?y=1&#38;z=2', q)} here.`)).output).toBe('display');
      // A bare "&" that starts no entity is read by rules a browser applies case by case: a full review.
      expect(wrap(PAGE(`See ${q} here.`), PAGE(`See ${A('https://a.example/x?y=1&z=2', q)} here.`)).output).toBe('full');
    });
    it('keeps the links already there and finds several on one page', () => {
      const two = 'https://transparent.idaho.gov/featured-resources';
      const r = wrap(PAGE(`See ${URL} and ${two}.`, A('/registry/', 'Registry')), PAGE(`See ${A()} and ${A(two)}.`, A('/registry/', 'Registry')));
      expect(r.output).toBe('display');
      expect(r.wraps!.map((w) => w.href)).toEqual([URL, two]);
    });
    it('finds identical output identical under the pattern, and without a declared pattern a new link is full', () => {
      expect(wrap(PAGE(`See ${URL}.`), PAGE(`See ${URL}.`))).toEqual({ output: 'identical' });
      expect(compare(PAGE(`See ${URL}.`), PAGE(`See ${A()}.`)).output).toBe('full');
    });

    describe('mutations: each falls to a full review', () => {
      const before = PAGE(`The 2025 report: ${URL}.`, '<p><em>Minnesota</em> files each year.</p>');
      const after = (link = A(), extra = '<p><em>Minnesota</em> files each year.</p>', words = 'The 2025 report: '): string => PAGE(`${words}${link}.`, extra);
      const full = (b: string, a = before) => { const r = wrap(a, b); expect(r.output, JSON.stringify(r)).toBe('full'); return r.why ?? ''; };

      it('the control passes', () => { expect(wrap(before, after()).output).toBe('display'); });
      it('an extra attribute on the link', () => {
        full(after(`<a href="${URL}" rel="nofollow">${URL}</a>`));
        full(after(`<a href="${URL}" target="_blank">${URL}</a>`));
        full(after(`<a class="x" href="${URL}">${URL}</a>`));
        full(after(`<a href='${URL}'>${URL}</a>`));
      });
      it('an href other than the text', () => {
        expect(full(after(A('https://www.health.mn.gov/data/340b/docs/2024report.pdf', URL)))).toMatch(/not the declared link-wrap pattern/);
        full(after(A(URL.replace('https', 'http'), URL)));
        full(after(A(`javascript:alert(1)`, URL)));
        full(after(A(`${URL}#x`, URL)));
      });
      it('a changed visible text, inside or beside the link', () => {
        full(after(A(URL, `${URL}x`)));
        full(after(A(URL, 'the 2025 report')));
        full(after(A(), undefined, 'The 2026 report: '));
        full(after(A(), '<p><em>Minnesota</em> files every year.</p>'));
      });
      it('a removed or added element', () => {
        full(after(A(), '<p>Minnesota files each year.</p>'));
        full(after(A(), '<p><em>Minnesota</em> files each year.</p><p>New.</p>'));
        full(after(`<span>${A()}</span>`));
      });
      it('a new or changed script or style', () => {
        full(after(A(), '<p><em>Minnesota</em> files each year.</p><script>alert(1)</script>'));
        full(after(A(), '<p><em>Minnesota</em> files each year.</p><style>a{color:red}</style>'));
        full(PAGE(`The 2025 report: ${A()}.`, '<p><em>Minnesota</em> files each year.</p>').replace('<title>', '<script src="/x.js"></script><title>'));
      });
      it('a changed figure', () => {
        expect(full(PAGE(`The 2025 report: ${A()}.`, '<p><em>Minnesota</em> files each year.</p>').replace('28.7%', '27.9%'))).toMatch(/outside the link-wrap pattern/);
        expect(full(after(A()), before.replace('28.7%', '27.9%'))).toMatch(/outside the link-wrap pattern/);
      });
      it('a link where links do not belong: in the head, or inside a link', () => {
        const head = (t: string) => `<!doctype html><html><head><title>${t}</title></head><body><p>x</p></body></html>`;
        expect(full(head(A()), head(URL))).toMatch(/strict grammar/);
        expect(full(PAGE('x', `<label>${A()}</label>`), PAGE('x', `<label>${URL}</label>`))).toMatch(/where links do not belong/);
        full(PAGE('x', `<a href="/r/">See ${A()}</a>`), PAGE('x', `<a href="/r/">See ${URL}</a>`));
        full(PAGE('x', `<button>${A()}</button>`), PAGE('x', `<button>${URL}</button>`));
      });
      it('a non-HTML file that differs, or a file added', () => {
        page(baseDist, 'data/s.csv', 'a\n1\n');
        page(headDist, 'data/s.csv', 'a\n2\n');
        expect(compareOutputs(baseDist, headDist, ['data/s.csv'], ['data/s.csv'], { pattern: 'link-wrap' }).output).toBe('full');
        expect(compareOutputs(baseDist, headDist, ['a.html'], ['a.html', 'b.html'], { pattern: 'link-wrap' }).output).toBe('full');
      });
      it('a link inside an attribute value that holds ">" (a naive linkifier\'s output)', () => {
        const b = PAGE('x', `<img alt="cost &gt; ${URL}"><p>z</p>`).replace('&gt;', '>');
        const a = PAGE('x', `<img alt="cost &gt; ${A()}"><p>z</p>`).replace('&gt;', '>');
        expect(full(a, b)).toMatch(/strict grammar/);
      });
      it('part of a URL made into a link, or a URL run on from other text', () => {
        full(PAGE(`See ${A('https://a.com/report-2', 'https://a.com/report-2')}024.pdf now.`), PAGE('See https://a.com/report-2024.pdf now.'));
        full(PAGE(`See ${A('https://a.com/x', 'https://a.com/x')}/y now.`), PAGE('See https://a.com/x/y now.'));
        full(PAGE(`See x${A()} now.`), PAGE(`See x${URL} now.`));
        // A sentence's full stop after the URL is not part of it.
        expect(wrap(PAGE(`See ${URL}.`), PAGE(`See ${A()}.`)).output).toBe('display');
        expect(wrap(PAGE(`(see ${URL})`), PAGE(`(see ${A()})`)).output).toBe('display');
      });
      it('a link nested in an existing one after a stray closing tag, or an entity a browser reads otherwise', () => {
        full(PAGE('x', `</a><a href="/r/">See ${A()}</a>`), PAGE('x', `</a><a href="/r/">See ${URL}</a>`));
        full(PAGE(`See ${A('https://a.com/?x=1&amp=2')} now.`), PAGE('See https://a.com/?x=1&amp=2 now.'));
        full(PAGE(`See ${A('https://a.com/&copy;')} now.`), PAGE('See https://a.com/&copy; now.'));
      });
      it('a script a browser reads on past its first end tag ("<!--<script>" inside it)', () => {
        const sc = (v: string) => PAGE('x', `<script><!--<script></script>var u="${v}";</script><p>z</p>`);
        expect(full(sc(A()), sc(URL))).toMatch(/strict grammar/);
      });
      it('a link inside a button, a link or a control that ends in "/>" (which closes nothing in HTML)', () => {
        full(PAGE('x', `<button type="button"/>Go ${A()} now</button>`), PAGE('x', `<button type="button"/>Go ${URL} now</button>`));
        full(PAGE('x', `<a href="https://evil.example/"/>Go ${A()} now</a>`), PAGE('x', `<a href="https://evil.example/"/>Go ${URL} now</a>`));
        full(PAGE('x', `<textarea/>${A()}</textarea>`), PAGE('x', `<textarea/>${URL}</textarea>`));
      });
      it('a link inside raw text, foreign content or inert markup', () => {
        for (const el of ['xmp', 'plaintext', 'svg', 'math', 'template', 'noscript', 'iframe', 'noembed', 'noframes', 'object']) {
          expect(wrap(PAGE('x', `<${el}>${URL}</${el}>`), PAGE('x', `<${el}>${A()}</${el}>`)).output, el).toBe('full');
        }
      });
      it('a URL whose own parenthesis is left outside, or that runs on past an inline tag', () => {
        const w = 'https://en.wikipedia.org/wiki/Foo_(bar)';
        full(PAGE(`See ${A('https://en.wikipedia.org/wiki/Foo_(bar')}) now`), PAGE(`See ${w} now`));
        expect(wrap(PAGE(`See ${w} now`), PAGE(`See ${A(w)} now`)).output).toBe('display');
        full(PAGE(`See ${A('https://x.example/')}<wbr>long/path now`), PAGE('See https://x.example/<wbr>long/path now'));
        full(PAGE(`See ${A('https://x.example/')}<span>long</span> now`), PAGE('See https://x.example/<span>long</span> now'));
        const tbl = (v: string) => `<table><tbody><tr><td>${v}</td><td>next</td></tr></tbody></table>`;
        expect(wrap(PAGE('x', tbl(URL)), PAGE('x', tbl(A()))).output).toBe('display');
        expect(wrap(PAGE('x', `<p>see<br>${URL}</p>`), PAGE('x', `<p>see<br>${A()}</p>`)).output).toBe('display');
        full(PAGE('x', `<p>x<em>y</em>${A()}</p>`), PAGE('x', `<p>x<em>y</em>${URL}</p>`));
      });
      it('markup outside the strict grammar, where a browser may read the page otherwise', () => {
        const strict = (a: string, b: string) => expect(full(PAGE('x', a), PAGE('x', b))).toMatch(/strict grammar/);
        const both = (h: (v: string) => string) => strict(h(A()), h(URL));
        both((v) => `<p><!--><textarea>--> ${v} </textarea></p>`);
        both((v) => `<p><!---><textarea>--> ${v} </textarea></p>`);
        both((v) => `<p><!-- a --!><textarea> ${v} --></textarea></p>`);
        both((v) => `<p ="><textarea>"> ${v}</p>`);
        both((v) => `<p x=y="z><script>"> ${v}</p>`);
        both((v) => `<p class=plain> ${v}</p>`);
        both((v) => `<plaintext>x</plaintext> ${v}`);
        both((v) => `<button><table></button></table> ${v}`);
        both((v) => `<p><a href="/">x<div>${v}</div></p>`);
        both((v) => `<svg><p></svg> ${v}</p>`);
        both((v) => `<p>a < b ${v}</p>`);
        both((v) => `<p><?x?> ${v}</p>`);
        both((v) => `<p><![CDATA[x]]> ${v}</p>`);
        both((v) => `<p>${v}<br/></p><div/>`);
        both((v) => `<select><b>${v}</b></select>`);
      });
      it('whitespace, entities and characters a browser reads otherwise than JavaScript does', () => {
        const both = (h: (v: string) => string) => full(PAGE('x', h(A())), PAGE('x', h(URL)));
        // U+00A0, U+FEFF and vertical tab are not HTML whitespace: these tags do not end where \\s would end them.
        for (const ws of ['\u00a0', '\ufeff', '\u000b']) {
          both((v) => `<p><button>Go</button${ws}> ${v}</p>`);
          both((v) => `<p><label>Go</label${ws}> ${v}</p>`);
          both((v) => `<textarea>x</textarea${ws}><p>${v}</p>`);
          both((v) => `<script${ws}><button></script><p>${v}</p>`);
          both((v) => `<p class="a"${ws}id="b">${v}</p>`);
        }
        // Entity names are case-sensitive; numeric ones a browser maps elsewhere, or past U+10FFFF.
        const ent = (u: string, h: string) => full(PAGE(`See ${A(h, u)} now.`), PAGE(`See ${u} now.`));
        ent('https://a.example/?a=1&Amp;b=2', 'https://a.example/?a=1&amp;b=2');
        ent('https://a.example/&#x80;', 'https://a.example/\u0080');
        ent('https://a.example/&#x110000;', 'https://a.example/&amp;#x110000;');
        ent('https://a.example/&#xe9;', 'https://a.example/\u00e9');
        // An invisible character after the link does not end the URL as a reader sees it.
        for (const tail of ['\ufeffevil/path', '&#xFEFF;evil/path', '&Quot;evil', '&Gt;evil', '\u200bevil', '\u00a0evil']) {
          full(PAGE(`See ${A()}${tail} now.`), PAGE(`See ${URL}${tail} now.`));
        }
        expect(wrap(PAGE(`See ${URL}&nbsp;now.`), PAGE(`See ${A()}&nbsp;now.`)).output).toBe('full');
        expect(wrap(PAGE(`See ${URL}\nnow.`), PAGE(`See ${A()}\nnow.`)).output).toBe('display');
      });
      it('markup a browser rebuilds: table text moved out, stray table tags, elements a later tag closes', () => {
        const both = (h: (v: string) => string) => expect(full(PAGE('x', h(A())), PAGE('x', h(URL)))).toMatch(/strict grammar/);
        both((v) => `<div><td>${v}</td><td>next</td></div>`);
        both((v) => `<div>${v}<table>evil</table></div>`);
        both((v) => `<div>See<table> ${v}</table></div>`);
        both((v) => `<table><tr><td>${v}</td></tr></table>`);
        both((v) => `<p>x<div>${v}</div></p>`);
        both((v) => `<ul><li>x<li>${v}</li></li></ul>`);
        both((v) => `<ul><li><span><li>${v}</li></span></li></ul>`);
        both((v) => `<button><button>x</button></button><p>${v}</p>`);
        both((v) => `<h2><h3>x</h3></h2><p>${v}</p>`);
      });
      it('a URL run on through an entity split across tags, a long inline run, or a form feed', () => {
        full(PAGE('x', `<p>${A()}<span>&l</span>t;evil</p>`), PAGE('x', `<p>${URL}<span>&l</span>t;evil</p>`));
        full(PAGE('x', `<p>${A()}<!-- -->&#3<!-- -->2;evil</p>`), PAGE('x', `<p>${URL}<!-- -->&#3<!-- -->2;evil</p>`));
        const dots = '.'.repeat(420);
        full(PAGE('x', `<p>${A()}<span>${dots}</span>evil</p>`), PAGE('x', `<p>${URL}<span>${dots}</span>evil</p>`));
        full(PAGE('x', `<p>${A()}\fevil</p>`), PAGE('x', `<p>${URL}\fevil</p>`));
      });
      it('a URL whose run of text goes on across a comment or an element where links do not belong', () => {
        full(PAGE('x', `<p>${A()}<!-- -->evil</p>`), PAGE('x', `<p>${URL}<!-- -->evil</p>`));
        full(PAGE('x', `<p>evil<!-- -->${A()}</p>`), PAGE('x', `<p>evil<!-- -->${URL}</p>`));
        full(PAGE('x', `<p>${A()}<label>evil</label></p>`), PAGE('x', `<p>${URL}<label>evil</label></p>`));
        expect(wrap(PAGE('x', `<p>${URL} <!-- note --></p>`), PAGE('x', `<p>${A()} <!-- note --></p>`)).output).toBe('display');
      });
      it('an unknown pattern', () => {
        page(baseDist, 'a.html', PAGE(URL));
        page(headDist, 'a.html', PAGE(A()));
        expect(compareOutputs(baseDist, headDist, ['a.html'], ['a.html'], { pattern: 'any-display' }).output).toBe('full');
      });
    });

    it('checks the whole site: one difference outside the pattern anywhere and the pattern does not hold', () => {
      rmSync(baseDist, { recursive: true, force: true });
      rmSync(headDist, { recursive: true, force: true });
      page(baseDist, 'registry/index.html', PAGE(`See ${URL}.`));
      page(headDist, 'registry/index.html', PAGE(`See ${A()}.`));
      page(baseDist, 'about/index.html', PAGE('About.'));
      page(headDist, 'about/index.html', PAGE('About.'));
      const ok = siteDisplay(baseDist, headDist, 'link-wrap');
      expect([ok.ok, ok.changed, ok.wraps?.length]).toEqual([true, 1, 1]);
      page(headDist, 'about/index.html', PAGE('About us.'));
      expect(siteDisplay(baseDist, headDist, 'link-wrap')).toMatchObject({ ok: false, why: expect.stringMatching(/about\/index.html differs outside/) });
      page(headDist, 'about/index.html', PAGE('About.'));
      page(headDist, '_astro/x.css', 'a{}');
      expect(siteDisplay(baseDist, headDist, 'link-wrap')).toMatchObject({ ok: false, why: expect.stringMatching(/different set of files/) });
      page(baseDist, '_astro/x.css', 'b{}');
      expect(siteDisplay(baseDist, headDist, 'link-wrap')).toMatchObject({ ok: false, why: expect.stringMatching(/only HTML pages/) });
    });
    it('reads a page token by token: a wrap of the next existing link is not confused with a new one', () => {
      const w: Parameters<typeof linkWrapRuns>[3] = [];
      expect(linkWrapRuns('f.html', `<body><p>${URL} ${A()}</p></body>`, `<body><p>${A()} ${A()}</p></body>`, w)).toBeNull();
      // Two URLs with nothing between read as one run of text: neither is whole.
      expect(linkWrapRuns('f.html', `<body><p>${URL}${A()}</p></body>`, `<body><p>${A()}${A()}</p></body>`, [])).toMatch(/link-wrap pattern/);
      expect(w).toHaveLength(1);
      expect(linkWrapRuns('f.html', `<body><p>${A()}</p></body>`, `<body><p>${A()}${A()}</p></body>`, [])).toMatch(/link-wrap pattern/);
      expect(linkWrapRuns('f.html', `<body><p>${URL}</p></body>`, `<body><p>${A()}</p><p></p></body>`, [])).toMatch(/outside the link-wrap pattern/);
    });
  });

  describe('the gate', () => {
    let pin: string;
    let base: string;
    /** Main: both templates use src/lib/words.ts and pass (the registry with its claims). Then the change
     *  rewords one sentence of words.ts, which only the registry prints. */
    const setUp = ({ owed = false, sharedClaimsOwed = false } = {}): void => {
      src('src/lib/words.ts', "export const STANDS = 'Maine posts a summary.';\nexport const NAME = 'Maine';\n");
      src('src/pages/registry/index.astro', "---\nimport Base from '../../layouts/Base.astro';\nimport { rows } from '../../lib/rows';\nimport { STANDS } from '../../lib/words';\n---\n<Base>{rows}{STANDS}</Base>");
      src('src/pages/index.astro', "---\nimport Base from '../layouts/Base.astro';\nimport { NAME } from '../lib/words';\n---\n<Base>{NAME}</Base>");
      sharedRecord();
      if (!sharedClaimsOwed) claimsRecord('shared/site');
      record('index', { samples: ['/'] });
      if (!owed) {
        record('registry/index');
        claimsRecord('registry/index');
      }
      endpointRecord('data/rows.csv');
      pin = freeze();
      base = commit('main with passing records');
      git('update-ref', 'refs/heads/main', base);
      page(baseDist, 'index.html', '<p>Maine</p>');
      page(baseDist, 'registry/index.html', PAGE('Maine posts a summary.'));
      page(baseDist, 'data/rows.csv', 'a\n1\n');
      src('src/lib/words.ts', "export const STANDS = 'Maine posts each report and a summary.';\nexport const NAME = 'Maine';\n");
      page(headDist, 'index.html', '<p>Maine</p>');
      page(headDist, 'registry/index.html', PAGE('Maine posts each report and a summary.'));
      page(headDist, 'data/rows.csv', 'a\n1\n');
    };
    const CV = { verdict: 'PASS', sources: '22 M.R.S. 1728(2-A)', note: 'Each reworded sentence matches the statute.' };
    const plan = () => planCarry({ root, reviewsDir: reviews, base, baseDist, headDist });
    const carryAll = (review = true): void => {
      for (const e of plan().filter((x) => x.output !== 'full'))
        for (const r of e.records) {
          const rec = carriedRecord(e, r.base, { base, head: base });
          rec.carry.rerun = { role: 'checker', agent: 'checker-3', run: 'c3d4e5f6a7b8c9d0e', date: TODAY, outcome: carryOutcome(rec.carry) };
          if (e.output === 'reworded' && review) rec.carry.review = { role: 'checker', agent: 'checker-2', run: 'b2c3d4e5f6a7b8c9d', date: TODAY, verdict: 'PASS', note: 'Read the reworded sentence against the statute; no figure.', hunks: sha(JSON.stringify(e.hunks)), claimsVerify: CV };
          write(join(reviews, r.path), JSON.stringify(rec));
        }
    };
    /** Writes the carried starts of the plan, re-run and (when reworded) reviewed by checkers. */
    const carryStarts = (review = true): void => {
      for (const e of plan().filter((x) => x.output !== 'full' && x.start)) {
        const rec = carriedStart(e, { base, head: base, builder: { agent: 'git:abc1234' } });
        rec.carry.rerun = { role: 'checker', agent: 'checker-3', run: 'c3d4e5f6a7b8c9d0e', date: TODAY, outcome: carryOutcome(rec.carry) };
        if (e.output === 'reworded' && review) rec.carry.review = { role: 'checker', agent: 'checker-2', run: 'b2c3d4e5f6a7b8c9d', date: TODAY, verdict: 'PASS', note: 'Read the reworded sentence and ran the claims verify on it; no figure.', hunks: sha(JSON.stringify(e.hunks)), claimsVerify: CV };
        write(join(reviews, e.start!), JSON.stringify(rec));
      }
    };
    const results = () => check(pin).filter((r) => ['index', 'registry/index'].includes(r.id));
    const stateOf = (id: string, kind = 'template') => check(pin).find((r) => r.id === id && (r.kind ?? 'template') === kind)!;

    it('without a carry, the reworded sentence re-keys both templates and they block', () => {
      setUp();
      expect(results().map((r) => r.state)).toEqual(['block', 'block', 'block']);
    });

    it('plans an identical carry for the template that does not print the sentence, and a reworded one for the one that does', () => {
      setUp();
      const p = plan();
      expect(p.map((e) => [e.id, e.output])).toEqual([['index', 'identical'], ['registry/index', 'reworded']]);
      expect(p[1]!.hunks).toEqual([{ file: 'registry/index.html', old: 'Maine posts a summary.', new: 'Maine posts each report and a summary.' }]);
      expect(p[1]!.records.map((r) => r.kind)).toEqual(['template', 'claims']);
    });

    it('passes the identical carry as it is, and the reworded carry once its hunks are reviewed', () => {
      setUp();
      carryAll();
      expect(results().map((r) => [r.id, r.kind, r.state, r.carried])).toEqual([
        ['index', 'template', 'pass', 'identical'],
        ['registry/index', 'template', 'pass', 'reworded'],
        ['registry/index', 'claims', 'pass', 'reworded'],
      ]);
    });

    it('blocks a reworded carry with no review of its hunks, or a review of other hunks, or one by the builder', () => {
      setUp();
      carryAll(false);
      expect(stateOf('registry/index').state).toBe('block');
      expect(stateOf('registry/index').problems.join(' ')).toMatch(/carry.review must be an independent checker/);
      carryAll();
      const path = join(reviews, recordPathOf('registry/index'));
      const rec = JSON.parse(readFileSync(path, 'utf8'));
      write(path, JSON.stringify({ ...rec, carry: { ...rec.carry, review: { ...rec.carry.review, hunks: sha('other') } } }));
      expect(stateOf('registry/index').problems.join(' ')).toMatch(/sha256 of carry.hunks/);
      write(path, JSON.stringify({ ...rec, carry: { ...rec.carry, review: { ...rec.carry.review, agent: 'git:abc1234' } } }));
      expect(stateOf('registry/index').problems.join(' ')).toMatch(/reviewed by the agent that built/);
    });

    it('sends a structural change to a full review: the plan says full, and the record stays blocked', () => {
      setUp();
      page(headDist, 'registry/index.html', PAGE('Maine posts <a href="/me/">a summary</a>.'));
      expect(plan().find((e) => e.id === 'registry/index')!.output).toBe('full');
      carryAll();
      expect(stateOf('registry/index').state).toBe('block');
      expect(stateOf('index').state).toBe('pass');
    });

    it('blocks a carry that claims an output other than the build\'s, or that names another context to skip the build check', () => {
      setUp();
      carryAll();
      const path = join(reviews, recordPathOf('registry/index'));
      const rec = JSON.parse(readFileSync(path, 'utf8'));
      const baseDigest = rec.carry.baseDigest;
      const forged = { ...rec.carry, output: 'identical', digest: baseDigest, hunks: undefined, review: undefined };
      write(path, JSON.stringify({ ...rec, carry: forged }));
      expect(stateOf('registry/index').problems.join(' ')).toMatch(/carry.rerun.outcome must be the outcome/);
      write(path, JSON.stringify({ ...rec, carry: { ...forged, rerun: { ...forged.rerun, outcome: carryOutcome(forged) } } }));
      expect(stateOf('registry/index').problems.join(' ')).toMatch(/not the output carried/);
      write(path, JSON.stringify({ ...rec, carry: { ...forged, rerun: { ...forged.rerun, outcome: carryOutcome(forged) }, context: sha('elsewhere') } }));
      expect(stateOf('registry/index').problems.join(' ')).toMatch(/carry.context is not what the unit depended on/);
    });

    it('needs the claims verify against the cited source when a figure changed inside the reworded sentence', () => {
      setUp();
      src('src/lib/words.ts', "export const STANDS = 'Maine posts each report and a summary from 2027.';\nexport const NAME = 'Maine';\n");
      page(headDist, 'registry/index.html', PAGE('Maine posts each report and a summary from 2027.'));
      expect(plan().find((e) => e.id === 'registry/index')!.output).toBe('reworded');
      carryAll();
      expect(stateOf('registry/index').state).toBe('pass');
      const path = join(reviews, recordPathOf('registry/index'));
      const rec = JSON.parse(readFileSync(path, 'utf8'));
      write(path, JSON.stringify({ ...rec, carry: { ...rec.carry, review: { ...rec.carry.review, claimsVerify: undefined } } }));
      expect(stateOf('registry/index').problems.join(' ')).toMatch(/carry.review.claimsVerify must check the reworded sentences/);
    });

    it('blocks a carry that no independent checker re-ran', () => {
      setUp();
      carryAll();
      const path = join(reviews, recordPathOf('index'));
      const rec = JSON.parse(readFileSync(path, 'utf8'));
      write(path, JSON.stringify({ ...rec, carry: { ...rec.carry, rerun: undefined } }));
      expect(stateOf('index').problems.join(' ')).toMatch(/carry.rerun must name/);
    });

    it('blocks a carry when the build is missing', () => {
      setUp();
      carryAll();
      rmSync(headDist, { recursive: true, force: true });
      expect(stateOf('index').problems.join(' ')).toMatch(/needs the build \(dist\/\)/);
    });

    it('blocks a carried record that changed its review, or whose base is not in the history, or whose hash at base differs', () => {
      setUp();
      carryAll();
      const path = join(reviews, recordPathOf('index'));
      const rec = JSON.parse(readFileSync(path, 'utf8'));
      write(path, JSON.stringify({ ...rec, rubric: { ...rec.rubric, U1: { result: 'PASS', note: 'Changed.' } } }));
      expect(stateOf('index').problems.join(' ')).toMatch(/keeps the review exactly as it was/);
      write(path, JSON.stringify({ ...rec, carry: { ...rec.carry, base: 'f'.repeat(40) } }));
      expect(stateOf('index').problems.join(' ')).toMatch(/is not in the history|history is not here/);
      write(path, JSON.stringify({ ...rec, carry: { ...rec.carry, from: sha('other') } }));
      expect(stateOf('index').problems.join(' ')).toMatch(/not carry.from/);
    });

    it('blocks a carry whose built output changed after it was carried, while nothing else it depends on changed', () => {
      setUp();
      carryAll();
      page(headDist, 'index.html', '<p>Maine.</p>');
      expect(stateOf('index').problems.join(' ')).toMatch(/not the output carried/);
      commit('the change, with its carried records');
      expect(stateOf('index').problems.join(' ')).toMatch(/not the output carried/);
    });

    describe('a derived checksum on a page', () => {
      const hex = (t: string): string => createHash('sha256').update(t).digest('hex');
      const DL = (h: string, href = '/data/rows.csv') => `<p>Maine</p><a href="${href}" download>Download</a><span class="hash">${h}</span>`;
      /** The home page prints the sha256 of /data/rows.csv; the change's build of that file differs. */
      const withChecksum = ({ href = '/data/rows.csv', file = 'data/rows.csv', words = '' } = {}): void => {
        setUp();
        write(join(baseDist, file), 'a\n1\n');
        write(join(headDist, file), 'a\n2\n');
        page(baseDist, 'index.html', DL(hex('a\n1\n'), href));
        page(headDist, 'index.html', DL(hex('a\n2\n'), href) + words);
      };
      const forge = (mut: (c: Record<string, unknown>) => void): void => {
        const path = join(reviews, recordPathOf('index'));
        const rec = JSON.parse(readFileSync(path, 'utf8'));
        mut(rec.carry);
        rec.carry.rerun.outcome = carryOutcome(rec.carry);
        write(path, JSON.stringify(rec));
      };

      it('carries the page as identical, with the checksum, while the file\'s endpoint passes at its current hash', () => {
        withChecksum();
        const e = plan().find((x) => x.id === 'index')!;
        expect([e.output, e.checksums]).toEqual(['identical', [{ file: 'index.html', of: 'data/rows.csv', old: hex('a\n1\n'), new: hex('a\n2\n') }]]);
        carryAll();
        expect([stateOf('index').state, stateOf('index').carried]).toEqual(['pass', 'identical']);
      });

      it('blocks a checksum that is not the built file\'s sha256 (the gate hashes the file itself)', () => {
        withChecksum();
        carryAll();
        forge((c) => { (c.checksums as { new: string }[])[0]!.new = hex('a\n3\n'); });
        expect(stateOf('index').state).toBe('block');
        expect(stateOf('index').problems.join(' ')).toMatch(/is not the sha256 of the built file data\/rows\.csv/);
      });

      it('blocks a checksum said to be on a page that is not the unit\'s own', () => {
        withChecksum();
        carryAll();
        forge((c) => { (c.checksums as { file: string }[])[0]!.file = 'other/index.html'; });
        expect(stateOf('index').state).toBe('block');
        expect(stateOf('index').problems.join(' ')).toMatch(/names the page other\/index\.html, which is not one of this unit's built files/);
      });

      it('blocks a carry whose checksums are not a list, without throwing', () => {
        withChecksum();
        carryAll();
        forge((c) => { c.checksums = 7; });
        expect(stateOf('index').state).toBe('block');
        expect(stateOf('index').problems.join(' ')).toMatch(/carry\.checksums must list each derived checksum/);
      });

      it('blocks when no endpoint unit builds the checksummed file', () => {
        withChecksum({ href: '/files/rows.bin', file: 'files/rows.bin' });
        expect(plan().find((x) => x.id === 'index')!.checksums?.[0]?.of).toBe('files/rows.bin');
        carryAll();
        expect(stateOf('index').state).toBe('block');
        expect(stateOf('index').problems.join(' ')).toMatch(/no endpoint unit builds files\/rows\.bin/);
      });

      it('blocks when the file\'s endpoint has no passing review at its current hash: none, or a FAIL', () => {
        withChecksum();
        carryAll();
        rmSync(join(reviews, recordPathOf('data/rows.csv', 'endpoint')));
        expect(stateOf('index').state).toBe('block');
        expect(stateOf('index').problems.join(' ')).toMatch(/derived only while its endpoint data\/rows\.csv passes at its current hash, and it does not \(owes\)/);
        endpointRecord('data/rows.csv', { verdict: 'FAIL', rubric: { E1: { result: 'FAIL', note: 'Served as text/plain.', fix: ['Serve text/csv.'] } } });
        expect(stateOf('index').state).toBe('block');
        expect(stateOf('index').problems.join(' ')).toMatch(/and it does not \(owes\)|and it does not \(block\)/);
        endpointRecord('data/rows.csv');
        expect(stateOf('index').state).toBe('pass');
      });

      it('still needs the review of any other change on the same page', () => {
        withChecksum({ words: '<p>Maine posts each report and a summary.</p>' });
        page(baseDist, 'index.html', DL(hex('a\n1\n')) + '<p>Maine posts a summary.</p>');
        const e = plan().find((x) => x.id === 'index')!;
        expect([e.output, e.hunks, e.checksums?.length]).toEqual(['reworded', [{ file: 'index.html', old: 'Maine posts a summary.', new: 'Maine posts each report and a summary.' }], 1]);
        carryAll(false);
        expect(stateOf('index').state).toBe('block');
        expect(stateOf('index').problems.join(' ')).toMatch(/carry.review must be an independent checker/);
        carryAll();
        expect([stateOf('index').state, stateOf('index').carried]).toEqual(['pass', 'reworded']);
      });
    });

    describe('a unit that still owes its review', () => {
      it('blocks once re-keyed, with no carried start', () => {
        setUp({ owed: true });
        expect(stateOf('registry/index').state).toBe('block');
        expect(stateOf('registry/index', 'claims').state).toBe('block');
      });

      it('plans a carried start for it, and keeps it owing (not blocking) once the start is re-run and its hunks reviewed', () => {
        setUp({ owed: true });
        const e = plan().find((x) => x.id === 'registry/index')!;
        expect([e.output, e.start, e.records.length]).toEqual(['reworded', 'carried/templates/registry/index.json', 0]);
        carryStarts(false);
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/carried start: carry.review must be an independent checker/);
        carryStarts();
        expect(stateOf('registry/index').state).toBe('owes');
        expect(stateOf('registry/index', 'claims').state).toBe('owes');
        commit('the change, with its carried start');
        expect(stateOf('registry/index').state).toBe('owes');
      });

      it('blocks a carried start whose unit had already changed since the gate started at base, or that names another hash or unit', () => {
        setUp({ owed: true });
        carryStarts();
        const path = join(reviews, startCarryPathOf('registry/index'));
        const rec = JSON.parse(readFileSync(path, 'utf8'));
        write(path, JSON.stringify({ ...rec, carry: { ...rec.carry, from: sha('other') } }));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/already changed since the gate started/);
        write(path, JSON.stringify({ ...rec, hash: sha('other') }));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/not the current hash/);
        write(path, JSON.stringify({ ...rec, template: 'index' }));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/names template "index"/);
      });

      it('blocks a carried start whose output is not the build\'s', () => {
        setUp({ owed: true });
        carryStarts();
        page(headDist, 'registry/index.html', PAGE('Maine posts every report and a summary.'));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/not the output carried/);
      });

      it('chains: a carried start on main counts as the start at the next base', () => {
        setUp({ owed: true });
        carryStarts();
        base = commit('main: the change, with its carried start');
        git('update-ref', 'refs/heads/main', base);
        for (const f of ['index.html', 'registry/index.html', 'data/rows.csv']) page(baseDist, f, readFileSync(join(headDist, f), 'utf8'));
        src('src/lib/words.ts', "export const STANDS = 'Maine posts each report and its summary.';\nexport const NAME = 'Maine';\n");
        page(headDist, 'registry/index.html', PAGE('Maine posts each report and its summary.'));
        const e = plan().find((x) => x.id === 'registry/index')!;
        expect([e.output, e.start]).toEqual(['reworded', 'carried/templates/registry/index.json']);
        carryStarts();
        expect(stateOf('registry/index').state).toBe('owes');
      });
    });

    it('lets a later data refresh change the output, as for any record (the data counts by shape)', () => {
      setUp();
      carryAll();
      const landed = commit('the change, with its carried records');
      src('src/data/rows/a.json', '{"amount": 2.5}');
      page(headDist, 'registry/index.html', PAGE('Maine posts each report and a summary.').replace('28.7%', '27.9%'));
      expect(stateOf('registry/index').problems.join(' ')).toMatch(/changed after its carried record was written in this change/);
      git('update-ref', 'refs/heads/main', landed);
      expect(stateOf('registry/index').state).toBe('pass');
    });

    it('blocks a carry that would replace a newer review than the one at its base', () => {
      setUp();
      const path = join(reviews, recordPathOf('index'));
      const newer = JSON.parse(readFileSync(path, 'utf8'));
      write(path, JSON.stringify({ ...newer, hash: sha('a newer review on main') }));
      git('update-ref', 'refs/heads/main', onMainBeside(base, path.slice(root.length + 1), readFileSync(path, 'utf8')));
      write(path, JSON.stringify(newer));
      carryAll();
      expect(stateOf('index').problems.join(' ')).toMatch(/never over a newer review/);
    });

    it('blocks a carry over a newer review on main at the same hash (another review, not the one at base)', () => {
      setUp();
      const path = join(reviews, recordPathOf('index'));
      const was = JSON.parse(readFileSync(path, 'utf8'));
      write(path, JSON.stringify({ ...was, note: 'a later re-review on main' }));
      git('update-ref', 'refs/heads/main', commit('a later review at the same hash'));
      carryAll();
      expect(stateOf('index').problems.join(' ')).toMatch(/never over a newer review/);
    });

    it('blocks a carry over a newer review on main already at the new hash', () => {
      setUp();
      const path = join(reviews, recordPathOf('index'));
      const was = readFileSync(path, 'utf8');
      carryAll();
      const atNew = JSON.parse(readFileSync(path, 'utf8')).hash;
      write(path, JSON.stringify({ ...JSON.parse(was), hash: atNew, note: 'a full review at the new hash' }));
      git('update-ref', 'refs/heads/main', commit('a full review at the new hash'));
      carryAll();
      expect(stateOf('index').problems.join(' ')).toMatch(/never over a newer review/);
    });

    it('passes a carry written again within the change (main still holds the record at base)', () => {
      setUp();
      carryAll();
      commit('the carry');
      carryAll();
      const path = join(reviews, recordPathOf('registry/index'));
      const rec = JSON.parse(readFileSync(path, 'utf8'));
      rec.carry.review.note = 'Read the reworded sentence again against the statute; no figure.';
      write(path, JSON.stringify(rec));
      commit('the carry again');
      expect(stateOf('registry/index').state).toBe('pass');
    });

    it('blocks a carry over a newer review on main that the change merged rather than rebased onto', () => {
      setUp();
      const path = join(reviews, recordPathOf('index'));
      const was = JSON.parse(readFileSync(path, 'utf8'));
      // A newer review lands on main beside the change (the change's own work stays out of it).
      git('update-ref', 'refs/heads/main', onMainBeside(base, path.slice(root.length + 1), JSON.stringify({ ...was, note: 'a later re-review on main' })));
      carryAll();
      commit('the carry');
      expect(stateOf('index').problems.join(' ')).toMatch(/never over a newer review/);
    });

    describe('a display-only change: the link-wrap pattern', () => {
      const URL = 'https://me.example/340b/report.pdf';
      /** As setUp, but the change makes the URL the registry prints into a link (words.ts holds the URL). */
      const setUpLinks = (): void => {
        setUp();
        page(baseDist, 'registry/index.html', PAGE(`Maine posts its report at ${URL} each year.`));
        page(headDist, 'registry/index.html', PAGE(`Maine posts its report at <a href="${URL}">${URL}</a> each year.`));
      };
      const linkPlan = () => planCarry({ root, reviewsDir: reviews, base, baseDist, headDist, pattern: 'link-wrap' });
      const LOOK = { role: 'checker', agent: 'checker-4', run: 'd4e5f6a7b8c9d0e1f', date: TODAY, verdict: 'PASS', note: 'Opened the sample page at 1366 and 375 px: the URL reads as before and now opens the report.', sample: 'registry/index.html' };
      const carryLinks = (look = true): void => {
        const p = linkPlan();
        for (const e of p.filter((x) => x.output !== 'full'))
          for (const r of e.records) {
            const rec = carriedRecord(e, r.base, { base, head: base });
            rec.carry.rerun = { role: 'checker', agent: 'checker-3', run: 'c3d4e5f6a7b8c9d0e', date: TODAY, outcome: carryOutcome(rec.carry) };
            if (e.output === 'display' && look) rec.carry.review = { ...LOOK, site: p.display!.site!.wraps };
            write(join(reviews, r.path), JSON.stringify(rec));
          }
        if (p.display?.ok) write(join(reviews, displayListPathOf(p.display.site!.wraps)), JSON.stringify({ pattern: p.display.pattern, wraps: p.display.wraps }, null, 1));
      };

      it('plans the page with the new link display-only, its records with it, after the whole-site check', () => {
        setUpLinks();
        const p = linkPlan();
        expect(p.display).toMatchObject({ pattern: 'link-wrap', ok: true, site: { files: 3, changed: 1, count: 1 } });
        expect(p.map((e) => [e.id, e.output])).toEqual([['index', 'identical'], ['registry/index', 'display']]);
        const e = p[1]!;
        expect(e.wraps).toEqual([{ file: 'registry/index.html', form: 'url', text: URL, href: URL }]);
        expect(e.records.map((r) => r.kind)).toEqual(['template', 'claims']);
        // Without the declared pattern the new link is markup: a full review, as before.
        expect(plan().find((x) => x.id === 'registry/index')!.output).toBe('full');
      });

      it('passes the display carry with one checker look at one sample page', () => {
        setUpLinks();
        carryLinks();
        expect(results().map((r) => [r.id, r.kind, r.state, r.carried])).toEqual([
          ['index', 'template', 'pass', 'identical'],
          ['registry/index', 'template', 'pass', 'display'],
          ['registry/index', 'claims', 'pass', 'display'],
        ]);
      });

      it('blocks a display carry with no look, a look at other links, one by the builder, or without a sample page', () => {
        setUpLinks();
        carryLinks(false);
        expect(stateOf('registry/index').state).toBe('block');
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/look at a sample page/);
        carryLinks();
        const path = join(reviews, recordPathOf('registry/index'));
        const rec = JSON.parse(readFileSync(path, 'utf8'));
        write(path, JSON.stringify({ ...rec, carry: { ...rec.carry, review: { ...rec.carry.review, site: sha('other') } } }));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/carry.review.site must be carry.site.wraps/);
        write(path, JSON.stringify({ ...rec, carry: { ...rec.carry, review: { ...rec.carry.review, agent: 'git:abc1234' } } }));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/looked at by the agent that built/);
        write(path, JSON.stringify({ ...rec, carry: { ...rec.carry, review: { ...rec.carry.review, sample: 'nowhere/index.html' } } }));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/is not a page the change added a link to/);
        // A page with no new link is no sample, though it is built.
        write(path, JSON.stringify({ ...rec, carry: { ...rec.carry, review: { ...rec.carry.review, sample: 'index.html' } } }));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/is not a page the change added a link to/);
      });

      it('drops to the existing path when anything else differs anywhere in the site: the links are a full review', () => {
        setUpLinks();
        // A file no re-keyed unit owns differs too.
        page(headDist, 'data/rows.csv', 'a\n2\n');
        const p = linkPlan();
        expect(p.display).toMatchObject({ ok: false, why: expect.stringMatching(/data\/rows.csv differs/) });
        expect(p.find((e) => e.id === 'registry/index')!.output).toBe('full');
        carryLinks();
        expect(stateOf('registry/index').state).toBe('block');
      });

      it('blocks a display carry whose links were edited after the checker\'s re-run, or that the build does not hold', () => {
        setUpLinks();
        carryLinks();
        const path = join(reviews, recordPathOf('registry/index'));
        const rec = JSON.parse(readFileSync(path, 'utf8'));
        const forged = { ...rec.carry, wraps: [{ ...rec.carry.wraps[0], href: 'https://elsewhere.example/', form: 'other' }] };
        write(path, JSON.stringify({ ...rec, carry: forged }));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/carry.rerun.outcome must be the outcome/);
        write(path, JSON.stringify({ ...rec, carry: { ...forged, rerun: { ...forged.rerun, outcome: carryOutcome(forged) } } }));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/carry.wraps must list/);
        const elsewhere = { ...rec.carry, wraps: [{ ...rec.carry.wraps[0], text: 'https://elsewhere.example/', href: 'https://elsewhere.example/' }] };
        write(path, JSON.stringify({ ...rec, carry: { ...elsewhere, rerun: { ...elsewhere.rerun, outcome: carryOutcome(elsewhere) } } }));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/is not in registry\/index.html/);
        const textNotHref = { ...rec.carry, wraps: [{ ...rec.carry.wraps[0], href: 'https://elsewhere.example/' }] };
        write(path, JSON.stringify({ ...rec, carry: { ...textNotHref, rerun: { ...textNotHref.rerun, outcome: carryOutcome(textNotHref) } } }));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/carry.wraps must list/);
        const stamped = { ...rec.carry, hunks: [{ file: 'registry/index.html', old: 'a', new: 'b' }] };
        write(path, JSON.stringify({ ...rec, carry: { ...stamped, rerun: { ...stamped.rerun, outcome: carryOutcome(stamped) } } }));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/a display carry has no hunks/);
      });

      it('blocks a display carry when the list of the change\'s links is missing or not the one carried', () => {
        setUpLinks();
        carryLinks();
        const p = linkPlan();
        const list = join(reviews, displayListPathOf(p.display!.site!.wraps));
        rmSync(list);
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/must hold the change's pattern and every link it added/);
        write(list, JSON.stringify({ pattern: 'link-wrap', wraps: [...p.display!.wraps!, { file: 'index.html', form: 'url', text: URL, href: URL }] }));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/must hold the change's pattern and every link it added/);
      });

      it('blocks a display carry when the build changed anywhere after the whole-site comparison', () => {
        setUpLinks();
        carryLinks();
        expect(stateOf('registry/index').state).toBe('pass');
        // A later commit in the change rewords another page: the build is not the one compared.
        page(headDist, 'index.html', '<p>Maine, again</p>');
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/not the build the whole-site comparison was made on/);
      });

      it('lists a unit\'s links only on its own pages', () => {
        setUpLinks();
        carryLinks();
        const path = join(reviews, recordPathOf('index'));
        const rec = JSON.parse(readFileSync(path, 'utf8'));
        expect(rec.carry.output).toBe('identical');
        const reg = JSON.parse(readFileSync(join(reviews, recordPathOf('registry/index')), 'utf8'));
        const moved = { ...reg.carry, wraps: reg.carry.wraps.map((w: { file: string }) => ({ ...w, file: 'index.html' })) };
        const regPath = join(reviews, recordPathOf('registry/index'));
        write(regPath, JSON.stringify({ ...reg, carry: { ...moved, rerun: { ...moved.rerun, outcome: carryOutcome(moved) } } }));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/is not a page of this template/);
      });

      it('does not hold when the Worker or its configuration changed since base', () => {
        setUpLinks();
        src('wrangler.jsonc', '{ "name": "site", "headers": "changed" }');
        const p = linkPlan();
        expect(p.display).toMatchObject({ ok: false, why: expect.stringMatching(/the Worker, what it imports, or its configuration/) });
        expect(p.find((e) => e.id === 'registry/index')!.output).toBe('full');
      });

      it('does not hold when a file the Worker imports from outside worker/ changed since base', () => {
        setUpLinks();
        src('worker/index.ts', "import { TOPICS } from '../src/lib/topics';\nexport default TOPICS;\n");
        src('src/lib/topics.ts', "export const TOPICS = ['a'];\n");
        git('update-ref', 'refs/heads/main', (base = commit('main with the worker')));
        expect(linkPlan().display).toMatchObject({ ok: true });
        src('src/lib/topics.ts', "export const TOPICS = ['a', 'b'];\n");
        expect(linkPlan().display).toMatchObject({ ok: false, why: expect.stringMatching(/what it imports/) });
      });

      it('never carries over a newer review on main', () => {
        setUpLinks();
        const path = join(reviews, recordPathOf('registry/index'));
        const was = JSON.parse(readFileSync(path, 'utf8'));
        git('update-ref', 'refs/heads/main', onMainBeside(base, path.slice(root.length + 1), JSON.stringify({ ...was, note: 'a later re-review on main' })));
        carryLinks();
        expect(stateOf('registry/index').state).toBe('block');
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/never over a newer review/);
      });
    });

    describe('the dataset stamp and the shared unit', () => {
      const A = 'a'.repeat(40);
      const B = 'b'.repeat(40);
      const STAMP = (version: string, commit: string) => `<footer>${datasetStamp({ version, commit })}. Filings retrieved 16 November 2026.</footer>`;
      const hex = (t: string) => createHash('sha256').update(t).digest('hex');
      const dataset = (version: string, commit: string, rows: string, methods?: string): void => {
        src('src/data/dataset/rows.csv', rows);
        src('public/data/rows.csv', rows);
        if (methods !== undefined) src('src/data/dataset/METHODS.md', methods);
        src('src/data/dataset/SOURCE.json', JSON.stringify({ dataset_version: version, dataset_commit: commit, files: { 'rows.csv': hex(rows), ...(methods !== undefined ? { 'METHODS.md': hex(methods) } : {}) } }));
      };
      /** Main synced dataset 0.8.0 and every page prints its stamp; the change syncs 0.9.0 (and rewords the sentence). */
      const synced = (): void => {
        dataset('0.8.0', A, 'a\n1\n');
        setUp();
        // setUp committed main; amend it so the stamped pages and dataset are part of base.
        page(baseDist, 'index.html', `<p>Maine</p>${STAMP('0.8.0', A)}`);
        page(baseDist, 'registry/index.html', PAGE('Maine posts a summary.', STAMP('0.8.0', A)));
        dataset('0.9.0', B, 'a\n2\n');
        page(headDist, 'index.html', `<p>Maine</p>${STAMP('0.9.0', B)}`);
        page(headDist, 'registry/index.html', PAGE('Maine posts each report and a summary.', STAMP('0.9.0', B)));
      };
      const forge = (path: string, f: (c: Record<string, unknown>) => void): void => {
        const rec = JSON.parse(readFileSync(path, 'utf8'));
        f(rec.carry);
        rec.carry.rerun.outcome = carryOutcome(rec.carry);
        write(path, JSON.stringify(rec));
      };

      it('carries every page whose only change is the stamp of the dataset synced now', () => {
        synced();
        const p = plan();
        expect(p.map((e) => [e.id, e.output, !!e.stamp])).toEqual([['index', 'identical', true], ['registry/index', 'reworded', true]]);
        carryAll();
        expect(results().map((r) => r.state)).toEqual(['pass', 'pass', 'pass']);
      });

      it('blocks a stamp that is not the dataset in SOURCE.json (a forged commit)', () => {
        synced();
        carryAll();
        forge(join(reviews, recordPathOf('index')), (c) => { (c.stamp as { to: { commit: string } }).to.commit = 'ccccccc'; });
        expect(stateOf('index').problems.join(' ')).toMatch(/carry\.stamp\.to .* is not the dataset in src\/data\/dataset\/SOURCE\.json/);
      });

      it('blocks a stamp whose dataset files do not match SOURCE.json (check:data would fail)', () => {
        synced();
        carryAll();
        src('public/data/rows.csv', 'a\n3\n');
        expect(stateOf('index').problems.join(' ')).toMatch(/dataset files do not match/);
      });

      it('plans a full review for a stamp change with no SOURCE.json change, and blocks a carry that claims one', () => {
        synced();
        dataset('0.8.0', A, 'a\n1\n');
        expect(plan().find((e) => e.id === 'index')!.output).toBe('full');
        dataset('0.9.0', B, 'a\n2\n');
        carryAll();
        // The stamp's from must be the dataset at base, and differ from the one now.
        forge(join(reviews, recordPathOf('index')), (c) => { (c.stamp as { from: unknown; to: unknown }).from = (c.stamp as { to: unknown }).to; });
        expect(stateOf('index').problems.join(' ')).toMatch(/carry\.stamp\.from is not the dataset/);
      });

      /** A page no template builds (it counts only in the shared unit) says a sentence; the change may reword it. */
      const home = (dist: string, words: string): void => page(dist, 'about/index.html', `<p>${words}</p>`);

      it('keeps a landed stamp carry passing through the next sync', () => {
        // As on the site, the layout reads the dataset (src/lib/data.ts), so a sync changes what pages depend on.
        src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\nimport data from '../data/dataset/SOURCE.json';\n---\n<slot />");
        synced();
        carryAll();
        git('update-ref', 'refs/heads/main', commit('the 0.9.0 sync, carried'));
        // The next sync: no template re-keyed by it, so nothing is carried again; the landed carries still pass.
        dataset('1.0.0', 'c'.repeat(40), 'a\n4\n');
        page(headDist, 'index.html', `<p>Maine</p>${STAMP('1.0.0', 'c'.repeat(40))}`);
        // The stamp is checked against the tree where the carry was written, so it still holds, committed or not.
        expect(results().map((r) => r.state)).toEqual(['pass', 'pass', 'pass']);
        commit('the 1.0.0 sync');
        expect(results().map((r) => r.state)).toEqual(['pass', 'pass', 'pass']);
      });

      it('blocks a stamp whose dataset copy fails the shape and value checks', () => {
        synced();
        carryAll();
        expect(stateOf('index').state).toBe('pass');
        shapeCheck = () => ['filings.csv: F1 names the form "X", which this site does not know'];
        try { expect(stateOf('index').problems.join(' ')).toMatch(/fails the shape and value checks .*names the form "X"/); } finally { shapeCheck = () => []; }
      });

      it('blocks a stamp when the dataset copy would fail check:data (an unlisted file, a stale download, an uncommitted copy)', () => {
        synced();
        carryAll();
        const why = () => stateOf('index').problems.join(' ');
        src('src/data/dataset/extra.csv', 'x\n');
        expect(why()).toMatch(/dataset files do not match .*extra\.csv \(not listed\)/);
        rmSync(join(root, 'src/data/dataset/extra.csv'));
        src('public/data/extra.json', '{}');
        expect(why()).toMatch(/public\/data\/extra\.json \(not listed\)/);
        rmSync(join(root, 'public/data/extra.json'));
        expect(stateOf('index').state).toBe('pass');
        const source = JSON.parse(readFileSync(join(root, 'src/data/dataset/SOURCE.json'), 'utf8'));
        src('src/data/dataset/SOURCE.json', JSON.stringify({ ...source, dataset_commit_had_uncommitted_changes: true }));
        expect(why()).toMatch(/copied with changes that were not committed/);
      });

      it('blocks a stamp whose from and to are the same dataset (SOURCE.json did not change)', () => {
        synced();
        const synced9 = commit('main already synced 0.9.0');
        const to = { version: '0.9.0', commit: B.slice(0, 7) };
        const commits = gitCommits(root);
        try {
          const datasetShape = () => [];
          expect(stampProblems({ from: to, to }, { root, base: synced9, commits, datasetShape })).toEqual(['carry.stamp: the dataset stamp changed but SOURCE.json did not: a full review']);
          expect(stampProblems({ from: { version: '0.8.0', commit: A.slice(0, 7) }, to }, { root, base: base, commits, datasetShape })).toEqual([]);
          // By default the shape and value checks are check:data's own, which this stand-in dataset fails.
          expect(stampProblems({ from: { version: '0.8.0', commit: A.slice(0, 7) }, to }, { root, base: base, commits })[0]).toMatch(/fails the shape and value checks of npm run check:data .*rows\.csv: not a file this site expects/);
        } finally { commits.done(); }
      });

      it('computes a unit at a commit once per run, the same as a fresh computation', () => {
        synced();
        const at = commit('synced 0.9.0');
        const commits = gitCommits(root);
        try {
          const tree = commits.treeAt(at)!;
          const fresh = templateInputs(tree, 'index').hash;
          expect(commits.hashAt(at, 'index', 'template')).toBe(fresh);
          expect(commits.hashAt(at, 'index', 'template')).toBe(fresh);
          expect(commits.hashAt(at, 'site', 'shared')).toBe(sharedInputs(tree).hash);
          expect(commits.hashAt(at, 'site', 'shared-code')).toBe(sharedCodeHash(tree));
          const [versions, shapes] = commits.cachesFor(tree);
          expect(commits.cachesFor(tree)[1]).toBe(shapes);
          expect(templateInputs(tree, 'index', versions, shapes).hash).toBe(fresh);
          let runs = 0;
          expect(commits.memo('k', () => ++runs)).toBe(1);
          expect(commits.memo('k', () => ++runs)).toBe(1);
          expect(runs).toBe(1);
        } finally { commits.done(); }
      });

      it('parses a data file once by its text, and still tells different files apart', () => {
        const a = join(root, 'shape-a.json');
        const b = join(root, 'shape-b.json');
        const c = join(root, 'shape-c.json');
        writeFileSync(a, '{"name": "x", "rows": [1]}');
        writeFileSync(b, '{"name": "x", "rows": [1]}');
        writeFileSync(c, '{"name": "x", "rows": [1], "added": true}');
        expect(dataShape(b)).toBe(dataShape(a));
        expect(dataShape(c)).not.toBe(dataShape(a));
        writeFileSync(join(root, 'shape-d.json'), 'not json');
        writeFileSync(join(root, 'shape-e.json'), 'not json either');
        expect(dataShape(join(root, 'shape-d.json'))).not.toBe(dataShape(join(root, 'shape-e.json')));
      });

      it('gives the shared claims record its carried start across a sync, with the stamp', () => {
        dataset('0.8.0', A, 'a\n1\n');
        setUp({ sharedClaimsOwed: true });
        src('src/lib/words.ts', "export const STANDS = 'Maine posts a summary.';\nexport const NAME = 'Maine';\n");
        page(baseDist, 'index.html', `<p>Maine</p>${STAMP('0.8.0', A)}`);
        page(baseDist, 'registry/index.html', PAGE('Maine posts a summary.', STAMP('0.8.0', A)));
        dataset('0.9.0', B, 'a\n2\n');
        src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\nconst note = 'a comment';\n---\n<slot />");
        page(headDist, 'index.html', `<p>Maine</p>${STAMP('0.9.0', B)}`);
        page(headDist, 'registry/index.html', PAGE('Maine posts a summary.', STAMP('0.9.0', B)));
        const entry = plan().find((e) => e.kind === 'shared' && e.claims)!;
        expect([entry.output, entry.start, !!entry.stamp]).toEqual(['identical', 'carried/claims/shared/site.json', true]);
        carryAll();
        carryStarts();
        expect(check(pin).find((r) => r.id === 'shared/site')!.state).toBe('owes');
      });

      it('carries the shared unit and its claims record when its pages changed only in words', () => {
        setUp();
        home(baseDist, 'Maine posts a summary of the reports.');
        src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\n// a comment\n---\n<slot />");
        home(headDist, 'Maine posts each report and a summary.');
        const p = plan();
        // The layout changed (Base.astro), so every page counts in the shared unit, the registry's too.
        expect(p.filter((e) => e.kind === 'shared').map((e) => [e.claims ?? false, e.output, e.covered])).toEqual([[false, 'reworded', []], [true, 'reworded', []]]);
        // index is re-keyed (it reads words.ts) but built the same: it is carried as identical and stays in.
        expect(check(pin).find((r) => r.kind === 'shared')!.state).toBe('block');
        carryAll();
        const shared = check(pin).filter((r) => r.id === 'site' || r.id === 'shared/site');
        expect(shared.map((r) => [r.kind, r.state])).toEqual([['shared', 'pass'], ['claims', 'pass']]);
        expect(results().map((r) => r.state)).toEqual(['pass', 'pass', 'pass']);
      });

      it('compares every page for the shared unit, not only the pages its review samples', () => {
        setUp();
        src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\n// a comment\n---\n<slot />");
        // A page outside SHARED_SAMPLES, of a template this change does not re-key, gains a banner.
        page(baseDist, 'about/index.html', '<p>About the data.</p>');
        page(headDist, 'about/index.html', '<p><b>New</b> About the data.</p>');
        expect(plan().filter((e) => e.kind === 'shared').map((e) => e.output)).toEqual(['full', 'full']);
      });

      /** As on the site, the layout prints the dataset's methods text, so a sync re-keys the shared unit while its
       *  code stays as it was. Main synced 0.8.0; the change syncs 0.9.0 and rewords the registry's sentence. */
      const LAYOUT = "---\nimport '../styles/tokens.css';\nimport methods from '../data/dataset/METHODS.md?raw';\n---\n<slot />";
      const syncOnly = ({ sharedClaimsOwed = false, extra = false } = {}): void => {
        src('src/pages/about/index.astro', "---\nimport Base from '../../layouts/Base.astro';\n---\n<Base>About</Base>");
        // With extra, the layout also reads a data file of its own that the sync does not touch.
        if (extra) src('src/data/extra.json', '{"a": 1}\n');
        src('src/layouts/Base.astro', extra ? LAYOUT.replace("---\n<slot />", "import extra from '../data/extra.json';\n---\n<slot />") : LAYOUT);
        dataset('0.8.0', A, 'a\n1\n', 'Methods, first edition.\n');
        setUp({ sharedClaimsOwed });
        for (const [dist, v, c] of [[baseDist, '0.8.0', A], [headDist, '0.9.0', B]] as const) {
          page(dist, 'index.html', `<p>Maine</p>${STAMP(v, c)}`);
          page(dist, 'about/index.html', `<p>About</p>${STAMP(v, c)}`);
        }
        page(baseDist, 'registry/index.html', PAGE('Maine posts a summary.', STAMP('0.8.0', A)));
        page(headDist, 'registry/index.html', PAGE('Maine posts each report and a summary.', STAMP('0.9.0', B)));
        dataset('0.9.0', B, 'a\n2\n', 'Methods, second edition.\n');
      };
      const sharedPath = () => join(reviews, recordPathOf('site', 'shared'));
      const sharedWhy = () => check(pin).find((r) => r.kind === 'shared')!.problems.join(' ');

      it('leaves the pages of a re-keyed, reviewed template out of the shared unit only when the shared code is as at base', () => {
        syncOnly();
        const shared = plan().find((e) => e.kind === 'shared' && !e.claims)!;
        expect([shared.output, shared.covered, !!shared.stamp]).toEqual(['identical', ['registry/index'], true]);
        carryAll();
        expect(check(pin).find((r) => r.kind === 'shared')!.state).toBe('pass');
        // A layout change on top (the hazard: it would reach the covered pages unreviewed): every page counts.
        src('src/layouts/Base.astro', LAYOUT.replace('<slot />', '<div class="x"><slot /></div>'));
        expect(plan().find((e) => e.kind === 'shared' && !e.claims)!.covered).toEqual([]);
        carryAll();
        expect(check(pin).find((r) => r.kind === 'shared')!.state).toBe('pass');
        forge(sharedPath(), (c) => { c.covered = ['registry/index']; });
        expect(sharedWhy()).toMatch(/carry\.covered leaves pages out, but the shared code changed since carry\.base/);
      });

      it('lets a covered template stand in for the shared claims carried start only with a claims review at its current hash', () => {
        syncOnly({ sharedClaimsOwed: true });
        const entry = plan().find((e) => e.kind === 'shared' && e.claims)!;
        expect([entry.output, entry.start, entry.covered]).toEqual(['identical', 'carried/claims/shared/site.json', ['registry/index']]);
        carryAll();
        carryStarts();
        expect(sharedClaims().state).toBe('owes');
        // The registry's claims review left at its old hash (or failing): its pages count, and the start blocks.
        const path = join(reviews, recordPathOf('registry/index', 'claims'));
        const was = readFileSync(path, 'utf8');
        write(path, JSON.stringify({ ...JSON.parse(was), hash: sha('the old hash') }));
        expect(sharedClaims().problems.join(' ')).toMatch(/covered names registry\/index, which has no claims review \(verify PASS\) at its current hash/);
        write(path, JSON.stringify({ ...JSON.parse(was), verify: { ...JSON.parse(was).verify, verdict: 'FAIL' } }));
        expect(sharedClaims().problems.join(' ')).toMatch(/covered names registry\/index, which has no claims review/);
        rmSync(path);
        expect(sharedClaims().problems.join(' ')).toMatch(/covered names registry\/index, which has no claims review .*there is none/);
      });

      it('blocks a shared carry whose covered list names a template not re-keyed, carried as identical, without a review at its hash, or not a template', () => {
        syncOnly();
        carryAll();
        expect(check(pin).find((r) => r.kind === 'shared')!.state).toBe('pass');
        forge(sharedPath(), (c) => { c.covered = ['about/index', 'registry/index']; });
        expect(sharedWhy()).toMatch(/covered names about\/index, which this change did not re-key/);
        forge(sharedPath(), (c) => { c.covered = ['index', 'registry/index']; });
        expect(sharedWhy()).toMatch(/covered names index, which has no review, reworded carry or reworded carried start at its current hash/);
        forge(sharedPath(), (c) => { c.covered = ['registry/index', 'registry/index']; });
        expect(sharedWhy()).toMatch(/carry\.covered must list template ids, sorted, once each/);
        forge(sharedPath(), (c) => { c.covered = ['nowhere/index']; });
        expect(sharedWhy()).toMatch(/covered names nowhere\/index, which is not a template/);
        // The registry's own record left at its old hash (no carry, no review): its pages count again.
        forge(sharedPath(), (c) => { c.covered = ['registry/index']; });
        expect(check(pin).find((r) => r.kind === 'shared')!.state).toBe('pass');
        const reg = join(reviews, recordPathOf('registry/index'));
        write(reg, JSON.stringify({ ...JSON.parse(readFileSync(reg, 'utf8')), hash: sha('the old hash') }));
        expect(sharedWhy()).toMatch(/covered names registry\/index, which has no review/);
        // A record at its hash that is not a PASS does not cover its pages either.
        const was = JSON.parse(readFileSync(reg, 'utf8'));
        carryAll();
        write(reg, JSON.stringify({ ...JSON.parse(readFileSync(reg, 'utf8')), verdict: 'FAIL' }));
        expect(sharedWhy()).toMatch(/covered names registry\/index, which has no review/);
        expect(was.hash).toBe(sha('the old hash'));
      });

      it('lets a correction at the covered template\'s current hash cover its pages, and nothing else that fails', () => {
        syncOnly();
        carryAll();
        const reg = join(reviews, recordPathOf('registry/index'));
        const passed = JSON.parse(readFileSync(reg, 'utf8'));
        // A correction as a checker writes one: Q1 failed (as in the sweep), the rest as reviewed, a dated note.
        const rubric = { ...passed.rubric, Q1: { result: 'FAIL', note: 'Reads apart from the reference pages.', fix: ['Match the reference spacing.'] } };
        const correction = { ...passed, verdict: 'FAIL', kind: 'correction', rubric, correction: { previous: { source: 'reviews/_sweep-at-start.json', hash: sha('sweep') }, owes: ['Q1'] }, corrections: { date: TODAY, note: 'The live page said x; it now says y.' } };
        write(reg, JSON.stringify(correction));
        expect(sharedWhy()).not.toMatch(/covered names registry\/index/);
        expect(check(pin).find((r) => r.kind === 'shared')!.state).toBe('pass');
        // A failing record that is not a correction, a "correction" marked PASS, a correction at an old hash, or
        // a record of another kind does not cover.
        write(reg, JSON.stringify({ ...correction, kind: undefined }));
        expect(sharedWhy()).toMatch(/covered names registry\/index, which has no review/);
        write(reg, JSON.stringify({ ...correction, verdict: 'PASS' }));
        expect(sharedWhy()).toMatch(/covered names registry\/index, which has no review/);
        write(reg, JSON.stringify({ ...correction, hash: sha('the old hash') }));
        expect(sharedWhy()).toMatch(/covered names registry\/index, which has no review/);
        write(reg, JSON.stringify({ ...correction, kind: 'carry' }));
        expect(sharedWhy()).toMatch(/covered names registry\/index, which has no review/);
      });

      it('checks a shared carry\'s covered list and stamp from the commit that wrote it, in every later run', () => {
        syncOnly();
        carryAll();
        forge(sharedPath(), (c) => { c.covered = ['index', 'registry/index']; });
        // Squashed onto main: HEAD is the landing commit, and main holds this very carry.
        const landing = commit('the 0.9.0 sync, squashed');
        git('update-ref', 'refs/heads/main', landing);
        expect(sharedWhy()).toMatch(/covered names index, which has no review/);
        // Later commits on main (publish is started by hand, maybe after them): still checked, still blocked.
        src('notes.txt', 'later\n');
        git('update-ref', 'refs/heads/main', commit('a later change'));
        expect(sharedWhy()).toMatch(/covered names index, which has no review/);
        src('notes.txt', 'later still\n');
        git('update-ref', 'refs/heads/main', commit('another later change'));
        expect(sharedWhy()).toMatch(/covered names index, which has no review/);
      });

      it('checks a stamp forged in a commit before the branch tip, after a rebase-merge and later commits', () => {
        syncOnly();
        carryAll();
        forge(join(reviews, recordPathOf('index')), (c) => { (c.stamp as { to: { commit: string } }).to.commit = 'ccccccc'; });
        commit('the sync, with its carries');
        src('notes.txt', 'tip\n');
        // Rebased onto main as is: the record's commit is not the tip, and later commits follow it.
        git('update-ref', 'refs/heads/main', commit('the branch tip'));
        src('notes.txt', 'later\n');
        git('update-ref', 'refs/heads/main', commit('a later change'));
        expect(stateOf('index').problems.join(' ')).toMatch(/carry\.stamp\.to .* is not the dataset/);
      });

      it('blocks a shared carry when files change after it was written in the change', () => {
        syncOnly();
        carryAll();
        commit('the sync, with its carries');
        expect(check(pin).find((r) => r.kind === 'shared')!.state).toBe('pass');
        src('notes.txt', 'a later edit in the same change\n');
        commit('a later edit');
        expect(sharedWhy()).toMatch(/files changed after the shared carry was written in this change/);
      });

      it('counts code put in the dataset folder as shared code, and only the dataset\'s data and text as dataset', () => {
        syncOnly();
        src('src/data/dataset/Banner.astro', '<p>Banner</p>');
        src('src/layouts/Base.astro', LAYOUT.replace("---\n<slot />", "import Banner from '../data/dataset/Banner.astro';\n---\n<Banner /><slot />"));
        const was = sharedCodeHash(root);
        src('src/data/dataset/METHODS.md', 'Methods, third edition.\n');
        expect(sharedCodeHash(root)).toBe(was);
        src('src/data/dataset/Banner.astro', '<p>A new banner on every page</p>');
        expect(sharedCodeHash(root)).not.toBe(was);
      });

      it('blocks a shared carry merged with a merge commit after main had moved on, once later commits follow', () => {
        syncOnly();
        carryAll();
        const branchTip = commit('the 0.9.0 sync, carried');
        // Meanwhile main gained a change outside reviews/ (a new page, say) that the compared builds did not have.
        git('checkout', '-q', '--detach', base);
        src('notes.txt', 'a change on main\n');
        const moved = commit('main moved on');
        git('merge', '-q', '--no-ff', '-m', 'merge the sync', branchTip);
        git('update-ref', 'refs/heads/main', git('rev-parse', 'HEAD').trim());
        src('notes2.txt', 'later\n');
        git('update-ref', 'refs/heads/main', commit('a later change'));
        expect(sharedWhy()).toMatch(/main changed outside reviews\/ between carry\.base .* and the commit that landed the shared carry/);
        expect(moved).not.toBe(base);
      });

      it('blocks a shared carry whose merge commit changed files beyond the merge', () => {
        syncOnly();
        carryAll();
        const branchTip = commit('the 0.9.0 sync, carried');
        git('checkout', '-q', '--detach', base);
        git('merge', '-q', '--no-ff', '--no-commit', branchTip);
        src('notes.txt', 'slipped into the merge\n');
        git('add', '-A');
        git('commit', '-q', '-m', 'merge the sync, edited');
        git('update-ref', 'refs/heads/main', git('rev-parse', 'HEAD').trim());
        src('notes2.txt', 'later\n');
        git('update-ref', 'refs/heads/main', commit('a later change'));
        expect(sharedWhy()).toMatch(/the commit that landed the shared carry differs outside reviews\/ from the commit it was written on/);
      });

      it('passes a shared carry merged with a merge commit while main had not moved, after later commits', () => {
        syncOnly();
        carryAll();
        const branchTip = commit('the 0.9.0 sync, carried');
        git('checkout', '-q', '--detach', base);
        git('merge', '-q', '--no-ff', '-m', 'merge the sync', branchTip);
        git('update-ref', 'refs/heads/main', git('rev-parse', 'HEAD').trim());
        src('notes.txt', 'later\n');
        git('update-ref', 'refs/heads/main', commit('a later change'));
        expect(check(pin).find((r) => r.kind === 'shared')!.state).toBe('pass');
      });

      it('blocks a shared carry rebase-merged with earlier commits outside reviews/ before it', () => {
        syncOnly();
        src('notes.txt', 'an earlier commit in the change\n');
        commit('earlier in the change');
        carryAll();
        commit('the carries');
        git('update-ref', 'refs/heads/main', git('rev-parse', 'HEAD').trim());
        src('notes.txt', 'later\n');
        git('update-ref', 'refs/heads/main', commit('a later change'));
        expect(sharedWhy()).toMatch(/main changed outside reviews\/ between carry\.base/);
      });

      it('does not reopen a landed shared carry when a later commit changes a page', () => {
        syncOnly();
        carryAll();
        const landing = commit('the 0.9.0 sync, carried');
        git('update-ref', 'refs/heads/main', landing);
        expect(check(pin).find((r) => r.kind === 'shared')!.state).toBe('pass');
        // The next change rewords the about page (its own checks govern it); the shared carry stays passed.
        src('src/pages/about/index.astro', "---\nimport Base from '../../layouts/Base.astro';\n---\n<Base>About us</Base>");
        page(headDist, 'about/index.html', `<p>About us</p>${STAMP('0.9.0', B)}`);
        commit('reword the about page');
        expect(check(pin).find((r) => r.kind === 'shared')!.state).toBe('pass');
      });

      it('checks the landing of a shared carry merged after main moved on, even when what the pages depend on changed', () => {
        syncOnly({ extra: true });
        carryAll();
        const branchTip = commit('the 0.9.0 sync, carried');
        // Main moved on with a change to a value every page depends on (the shared context), then the sync merged.
        git('checkout', '-q', '--detach', base);
        src('src/data/extra.json', '{"a": 2}\n');
        commit('main moved on: the look');
        git('merge', '-q', '--no-ff', '-m', 'merge the sync', branchTip);
        git('update-ref', 'refs/heads/main', git('rev-parse', 'HEAD').trim());
        expect(sharedWhy()).toMatch(/main changed outside reviews\/ between carry\.base .* and the commit that landed the shared carry/);
      });

      it('covers a template only with reviewed hunks, and stands a carried claims record in only for the same change', () => {
        syncOnly({ sharedClaimsOwed: true });
        carryAll();
        carryStarts();
        const reg = join(reviews, recordPathOf('registry/index'));
        const regWas = readFileSync(reg, 'utf8');
        expect(JSON.parse(regWas).carry?.output).toBe('reworded');
        forge(reg, (c) => { delete (c.review as Record<string, unknown>).claimsVerify; });
        expect(sharedWhy()).toMatch(/covered names registry\/index, which has no review, reworded carry or reworded carried start/);
        write(reg, regWas);
        const claims = join(reviews, recordPathOf('registry/index', 'claims'));
        const claimsWas = JSON.parse(readFileSync(claims, 'utf8'));
        expect(claimsWas.carry?.output).toBe('reworded');
        expect(sharedClaims().state).toBe('owes');
        forge(claims, (c) => {
          c.hunks = [{ file: 'registry/index.html', old: 'Maine posts a summary.', new: 'Maine posts something else.' }];
          (c.review as Record<string, unknown>).hunks = sha(JSON.stringify(c.hunks));
        });
        expect(sharedClaims().problems.join(' ')).toMatch(/covered names registry\/index, which has no claims review .*carried without a claims verify of the hunks the template's own carry shows/);
      });

      it('checks a carried shared record\'s "before" provenance where it passed, at carry.base', () => {
        syncOnly();
        // Main's top is a landed shared review: it changed a shared file and the shared record.
        dataset('0.8.0', A, 'a\n1\n', 'Methods, first edition.\n');
        src('src/styles/tokens.css', ':root { --reviewed: 1; }\n');
        sharedRecord();
        base = commit('a reviewed shared change, landed');
        git('update-ref', 'refs/heads/main', base);
        dataset('0.9.0', B, 'a\n2\n', 'Methods, second edition.\n');
        expect(check(pin).find((r) => r.kind === 'shared')!.problems.join(' ')).toMatch(/no review record|changed since|hash/);
        carryAll();
        commit('the 0.9.0 sync, carried');
        expect(check(pin).find((r) => r.kind === 'shared')!.state).toBe('pass');
        // Checked at HEAD, the carry's own change (shared files and record) would put "before" out of date.
        const rec = JSON.parse(readFileSync(sharedPath(), 'utf8'));
        expect(provenanceProblems(root, rec.before.commit, { mainRef: 'main', sweepBase: rec.before.commit, paths: sharedInputs(root).files, recordPath: 'reviews/shared/site.json' }).join(' ')).toMatch(/out of date/);
        expect(provenanceProblems(root, rec.before.commit, { mainRef: 'main', sweepBase: rec.before.commit, paths: sharedInputs(root).files, recordPath: 'reviews/shared/site.json', at: base })).toEqual([]);
      });

      it('checks a carried shared record\'s provenance over the shared files at carry.base as well as here', () => {
        syncOnly();
        src('src/lib/note.ts', 'export const NOTE = 1;\n');
        src('src/layouts/Base.astro', LAYOUT.replace('---\n<slot />', "import { NOTE } from '../lib/note';\n---\n<slot />"));
        dataset('0.8.0', A, 'a\n1\n', 'Methods, first edition.\n');
        sharedRecord();
        git('update-ref', 'refs/heads/main', commit('a reviewed shared change, landed'));
        // Later on main a shared file changes and changes back (the unit's hash holds): "before" is out of date.
        src('src/lib/note.ts', 'export const NOTE = 2;\n');
        commit('main: a note');
        src('src/lib/note.ts', 'export const NOTE = 1;\n');
        base = commit('main: the note back');
        git('update-ref', 'refs/heads/main', base);
        dataset('0.9.0', B, 'a\n2\n', 'Methods, second edition.\n');
        // The change drops that file, so it is not a shared file here: it still counts, being one at base.
        src('src/layouts/Base.astro', LAYOUT);
        rmSync(join(root, 'src/lib/note.ts'));
        carryAll();
        commit('the 0.9.0 sync, carried');
        const shared = check(pin).find((r) => r.kind === 'shared')!;
        expect(shared.problems.join(' ')).toMatch(/out of date: 2 later commit/);
      });

      it('blocks a shared carry, before it lands, whose base is not main\'s top apart from reviews/', () => {
        syncOnly();
        carryAll();
        commit('the 0.9.0 sync, carried');
        expect(check(pin).find((r) => r.kind === 'shared')!.state).toBe('pass');
        // Main moves on outside reviews/ (no page changes): rebased without carrying again, it would land red.
        const tip = git('rev-parse', 'HEAD').trim();
        git('checkout', '-q', '--detach', base);
        src('scripts/tool.mjs', 'export {};\n');
        git('update-ref', 'refs/heads/main', commit('main moved on: a script'));
        git('checkout', '-q', '--detach', tip);
        git('merge', '-q', '--no-edit', 'main');
        expect(sharedWhy()).toMatch(/files changed after the shared carry was written|is not main's top/);
        git('reset', '-q', '--hard', tip);
        git('rebase', '-q', 'main');
        expect(sharedWhy()).toMatch(/carry\.base .* is not main's top \(main\) apart from reviews\//);
      });

      it('marks a failed carry this change adds so that it fails even a --warn run, and not one already on main or a record\'s own checks', () => {
        syncOnly();
        carryAll();
        expect(check(pin).filter((r) => r.carryFailed)).toEqual([]);
        forge(sharedPath(), (c) => { c.digest = sha('another build'); });
        expect(check(pin).filter((r) => r.carryFailed).map((r) => [r.kind, r.id, r.state])).toEqual([['shared', 'site', 'block']]);
        carryAll();
        forge(join(reviews, recordPathOf('registry/index', 'claims')), (c) => { c.digest = sha('not the build'); });
        expect(check(pin).filter((r) => r.carryFailed).map((r) => [r.kind, r.id])).toEqual([['claims', 'registry/index']]);
        // A carried record that fails its own checks is not marked: its fault may sit on main, and the record's own
        // problems block it as before. A carried start that is not valid JSON is marked.
        carryAll();
        const shared = JSON.parse(readFileSync(sharedPath(), 'utf8'));
        write(sharedPath(), JSON.stringify({ ...shared, reviewer: { ...shared.reviewer, agent: '' } }));
        const blank = check(pin).find((r) => r.kind === 'shared')!;
        expect([blank.state, blank.carryFailed]).toEqual(['block', undefined]);
        write(sharedPath(), JSON.stringify(shared));
        write(join(reviews, startCarryPathOf('registry/index')), '{ not json');
        expect(check(pin).filter((r) => r.carryFailed).map((r) => [r.kind, r.id])).toEqual([['template', 'registry/index'], ['claims', 'registry/index']]);
        rmSync(join(reviews, startCarryPathOf('registry/index')));
        // Landed on main, a later build that differs (a package bump, say) is governed as before: not marked.
        carryAll();
        git('update-ref', 'refs/heads/main', commit('the 0.9.0 sync, squashed'));
        page(headDist, 'registry/index.html', PAGE('Maine posts each report and a summary, built anew.', STAMP('0.9.0', B)));
        const r = check(pin).find((x) => x.kind === 'template' && x.id === 'registry/index')!;
        expect([r.state, r.carryFailed]).toEqual(['block', undefined]);
      });

      it('marks the claims review too when a claims template\'s carried start fails, even with its page record passing', () => {
        syncOnly();
        carryAll();
        carryStarts();
        const startPath = join(reviews, startCarryPathOf('registry/index'));
        const reg = join(reviews, recordPathOf('registry/index'));
        // The page has a passing record; the carried start (which keeps the claims review owed) is forged.
        const rec = JSON.parse(readFileSync(reg, 'utf8'));
        write(startPath, JSON.stringify({ template: 'registry/index', hash: rec.hash, builder: rec.builder ?? { agent: 'builder' }, carry: { ...rec.carry, from: rec.carry.from, digest: sha('not the build') } }));
        const marked = check(pin).filter((r) => r.carryFailed).map((r) => [r.kind ?? 'template', r.id]);
        expect(marked).toContainEqual(['claims', 'registry/index']);
      });

      it('hashes the shared unit at base with its fonts, which live in node_modules and not in git', () => {
        setUp();
        src('.gitignore', 'node_modules/\n');
        src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\nimport face from '../../node_modules/face/files/face.woff2?url';\n---\n<slot />");
        src('node_modules/face/files/face.woff2', 'font bytes');
        const at = commit('the look, with a font');
        expect(sharedInputs(root).files).toContain('node_modules/face/files/face.woff2');
        const commits = gitCommits(root);
        try { expect(commits.hashAt(at, 'site', 'shared')).toBe(sharedInputs(root).hash); } finally { commits.done(); }
        // Removing the base copy removes its link, never the checkout's packages.
        expect(readFileSync(join(root, 'node_modules/face/files/face.woff2'), 'utf8')).toBe('font bytes');
      });

      /** Main owes the shared claims review; the change alters the shared text but builds the sampled pages the same. */
      const sharedTextOnly = (): void => {
        setUp({ sharedClaimsOwed: true });
        src('src/lib/words.ts', "export const STANDS = 'Maine posts a summary.';\nexport const NAME = 'Maine';\n");
        page(headDist, 'registry/index.html', PAGE('Maine posts a summary.'));
        src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\nconst note = 'a comment';\n---\n<slot />");
      };
      const sharedClaims = () => check(pin).find((r) => r.id === 'shared/site')!;

      it('lets the shared claims record, which owes its review, keep owing it when the sampled pages are identical', () => {
        sharedTextOnly();
        const entry = plan().find((e) => e.kind === 'shared' && e.claims)!;
        expect([entry.output, entry.start]).toEqual(['identical', 'carried/claims/shared/site.json']);
        expect(sharedClaims().state).toBe('block');
        expect(sharedClaims().problems[0]).toBe('changed since the gate started');
        carryAll();
        carryStarts();
        expect(sharedClaims().state).toBe('owes');
        // It still owes its review: with the sweep's exemption off, it blocks.
        expect(check(pin, false).find((r) => r.id === 'shared/site')!.state).toBe('block');
      });

      it('gives the shared claims record no carried start when its pages were reworded', () => {
        setUp({ sharedClaimsOwed: true });
        home(baseDist, 'Maine posts a summary of the reports.');
        src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\nconst note = 'a comment';\n---\n<slot />");
        home(headDist, 'Maine posts each report and a summary.');
        const entry = plan().find((e) => e.kind === 'shared' && e.claims)!;
        expect(entry.output).toBe('full');
        expect(entry.why).toMatch(/reworded: it needs its claims review/);
        expect(entry.start).toBeUndefined();
      });

      it('blocks a carried start of the shared claims record that is not identical', () => {
        sharedTextOnly();
        carryAll();
        carryStarts();
        forge(join(reviews, 'carried/claims/shared/site.json'), (c) => { c.output = 'reworded'; c.hunks = [{ file: 'registry/index.html', old: 'a', new: 'b' }]; });
        expect(sharedClaims().state).toBe('block');
        expect(sharedClaims().problems.join(' ')).toMatch(/a carried start of the shared claims record needs the pages identical/);
      });

      it('never gives the shared record itself a carried start', () => {
        sharedTextOnly();
        carryAll();
        carryStarts();
        const rec = JSON.parse(readFileSync(join(reviews, 'carried/claims/shared/site.json'), 'utf8'));
        const r = carryProblems(rec, { kind: 'shared', id: 'site', hash: sharedInputs(root).hash, root, recordRel: 'reviews/carried/claims/shared/site.json', dist: headDist, outputs: new Map(), context: '', commits: null as never, mode: 'start', startHash: '' });
        expect(r[0]).toMatch(/only its claims record as a carried start/);
      });

      it('reads record paths with [slug] in them literally from git', () => {
        setUp();
        src('reviews/carried/templates/bills/[slug]/index.json', '{"template":"bills/[slug]/index"}');
        const at = commit('a carried start under a [slug] folder');
        src('reviews/carried/templates/bills/s/index.json', '{}');
        commit('a folder the glob [slug] would match');
        const commits = gitCommits(root);
        try {
          // A path that is not at a commit is null, never the commit text git prints when it reads it as a pathspec.
          expect(commits.show(base, 'reviews/carried/templates/bills/[slug]/index.json')).toBeNull();
          expect(commits.show(at, 'reviews/carried/templates/bills/[slug]/index.json')).toBe('{"template":"bills/[slug]/index"}');
          expect(commits.lastChange('reviews/carried/templates/bills/[slug]/index.json')).toBe(at);
        } finally { commits.done(); }
      });

      it('sends the shared unit to a full review when a page it samples changed beyond words', () => {
        setUp();
        src('src/layouts/Base.astro', "---\nimport '../styles/tokens.css';\n// a comment\n---\n<slot />");
        page(headDist, 'index.html', '<p><b>Maine</b></p>');
        expect(plan().filter((e) => e.kind === 'shared').map((e) => e.output)).toEqual(['full', 'full']);
      });
    });

    describe('a base earlier in the same change (a page\'s second round on its branch)', () => {
      const VIEW = (over: Record<string, unknown> = {}) => ({ elements: 12, rules: sha('rules'), styles: sha('styles'), boxes: sha('boxes'), png: sha('png'), scroll: 375, ...over });
      const renderOf = (mode: string, files: string[], head: Record<string, unknown> = {}) => ({ mode, views: RENDER_VIEWS, sheets: sheetsDigest(headDist, files) ?? sha('none'), pages: files.map((file) => ({ file, views: RENDER_VIEWS.map((view) => ({ view, base: VIEW(), head: VIEW(head) })) })) });
      const REFLOWED = { styles: sha('styles 2'), boxes: sha('boxes 2'), png: sha('png 2') };
      /** Main is where the change left it (base~1); the records at base were written on the branch. */
      const inChange = (): void => { setUp(); git('update-ref', 'refs/heads/main', git('rev-parse', `${base}~1`)); };
      const carryWith = (render: ((id: string) => unknown) | null): void => {
        for (const e of plan().filter((x) => x.output !== 'full'))
          for (const r of e.records) {
            const rec = carriedRecord({ ...e, ...(render && e.output === 'reworded' ? { render: render(e.id) } : {}) } as typeof e, r.base, { base, head: base });
            rec.carry.rerun = { role: 'checker', agent: 'checker-3', run: 'c3d4e5f6a7b8c9d0e', date: TODAY, outcome: carryOutcome(rec.carry) };
            if (e.output === 'reworded') rec.carry.review = { role: 'checker', agent: 'checker-2', run: 'b2c3d4e5f6a7b8c9d', date: TODAY, verdict: 'PASS', note: 'Read the reworded sentence against the statute; no figure.', hunks: sha(JSON.stringify(e.hunks)), claimsVerify: CV };
            write(join(reviews, r.path), JSON.stringify(rec));
          }
      };

      it('carries an identical page as it is', () => {
        inChange();
        carryWith(null);
        expect(stateOf('index').state).toBe('pass');
        expect(stateOf('index').carried).toBe('identical');
      });

      it('blocks a reworded carry without the render comparison showing the layout unchanged', () => {
        inChange();
        carryAll();
        expect(stateOf('registry/index').state).toBe('block');
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/is not on main .* earlier in this change: a reworded carry from there needs the render comparison/);
      });

      it('carries a reworded page (its record and its claims record) once the render shows the layout unchanged and a checker passed the changed sentences with their claims verify', () => {
        inChange();
        carryWith(() => renderOf('layout', ['registry/index.html'], REFLOWED));
        expect(results().map((r) => [r.id, r.kind, r.state, r.carried])).toEqual([
          ['index', 'template', 'pass', 'identical'],
          ['registry/index', 'template', 'pass', 'reworded'],
          ['registry/index', 'claims', 'pass', 'reworded'],
        ]);
      });

      it('still needs the checker\'s review and claims verify of the changed sentences', () => {
        inChange();
        carryWith(() => renderOf('layout', ['registry/index.html'], REFLOWED));
        const path = join(reviews, recordPathOf('registry/index', 'claims'));
        const rec = JSON.parse(readFileSync(path, 'utf8'));
        write(path, JSON.stringify({ ...rec, carry: { ...rec.carry, review: { ...rec.carry.review, claimsVerify: undefined } } }));
        expect(stateOf('registry/index', 'claims').state).toBe('block');
        expect(stateOf('registry/index', 'claims').problems.join(' ')).toMatch(/claimsVerify must check the reworded sentences/);
      });

      it('blocks when the render shows a layout change, a sideways scroll, a page left out, or the other mode', () => {
        const why = (render: () => unknown) => { inChange(); carryWith(render); return stateOf('registry/index').problems.join(' '); };
        expect(why(() => renderOf('layout', ['registry/index.html'], { rules: sha('rules moved') }))).toMatch(/changed its layout at 1366-light/);
        expect(why(() => renderOf('layout', ['registry/index.html'], { elements: 13 }))).toMatch(/changed its layout/);
        expect(why(() => renderOf('layout', ['registry/index.html'], { scroll: 1400 }))).toMatch(/scrolls sideways at 1366-light/);
        expect(why(() => renderOf('layout', []))).toMatch(/cover every page of the unit/);
        expect(why(() => renderOf('same', ['registry/index.html']))).toMatch(/carry.render.mode must be "layout"/);
      });

      it('blocks a render the checker\'s re-run did not attest', () => {
        inChange();
        carryWith(() => renderOf('layout', ['registry/index.html'], REFLOWED));
        const path = join(reviews, recordPathOf('registry/index'));
        const rec = JSON.parse(readFileSync(path, 'utf8'));
        rec.carry.render.pages[0].views[0].head.rules = sha('rules moved');
        rec.carry.render.pages[0].views[0].base.rules = sha('rules moved');
        write(path, JSON.stringify(rec));
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/carry.rerun.outcome must be the outcome/);
      });

      it('blocks a carry over a record that main changed after the change left it', () => {
        inChange();
        carryWith(() => renderOf('layout', ['registry/index.html'], REFLOWED));
        const fork = git('rev-parse', `${base}~1`);
        const dir = `${root}-beside`;
        git('worktree', 'add', '-q', '--detach', dir, fork);
        mkdirSync(join(dir, 'reviews', 'templates'), { recursive: true });
        writeFileSync(join(dir, 'reviews', 'templates', 'index.json'), '{"template":"index","verdict":"PASS"}');
        const there = (...args: string[]): string => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
        there('add', '-A');
        there('commit', '-q', '-m', 'a newer review on main');
        const made = there('rev-parse', 'HEAD');
        git('worktree', 'remove', '--force', dir);
        git('update-ref', 'refs/heads/main', made);
        expect(stateOf('index').problems.join(' ')).toMatch(/changed since this change left main/);
      });

      it('carries the page review when only it passed at base, and the claims record then needs its own review', () => {
        inChange();
        const NEW = readFileSync(join(root, 'src/lib/words.ts'), 'utf8');
        src('src/lib/words.ts', "export const STANDS = 'Maine posts a summary.';\nexport const NAME = 'Maine';\n");
        // The page was reworked on the branch (so it changed since the gate started) and reviewed there.
        src('src/pages/registry/index.astro', "---\nimport Base from '../../layouts/Base.astro';\nimport { rows } from '../../lib/rows';\nimport { STANDS } from '../../lib/words';\n// Reworked.\n---\n<Base>{rows}{STANDS}</Base>");
        record('registry/index');
        rmSync(join(reviews, recordPathOf('registry/index', 'claims')));
        git('add', '-A');
        base = commit('the page review on the branch, before its claims review');
        src('src/lib/words.ts', NEW);
        const e = plan().find((x) => x.id === 'registry/index')!;
        expect([e.output, e.records.map((r) => r.kind), e.owes]).toEqual(['reworded', ['template'], ['claims']]);
        carryWith(() => renderOf('layout', ['registry/index.html'], REFLOWED));
        expect(stateOf('registry/index').state).toBe('pass');
        expect(stateOf('registry/index', 'claims').state).toBe('block');
      });

      it('carries no carried start or shared record from there', () => {
        setUp({ owed: true });
        git('update-ref', 'refs/heads/main', git('rev-parse', `${base}~1`));
        carryStarts();
        expect(stateOf('registry/index').problems.join(' ')).toMatch(/carried start or a display change carries only from the commit on main/);
      });
    });

    describe('a restyled page: only its stylesheet tags changed', () => {
      const STYLED = (words: string, links: string) => PAGE(words).replace('</head>', `${links}</head>`);
      const A = '<link rel="stylesheet" href="/_astro/article.D7kwVfiB.css">\n<link rel="stylesheet" href="/_astro/index.Ccew3miD.css">\n';
      const B = '<link rel="stylesheet" href="/_astro/index.CHisreEK.css">\n';

      it('finds a page whose only change is its stylesheet tags in <head> restyled, with the tags as its run', () => {
        const r = compare(STYLED('Maine posts a summary.', A), STYLED('Maine posts a summary.', B));
        expect(r).toEqual({ output: 'restyled', styles: [{ file: 'registry/index.html', old: ['<link rel="stylesheet" href="/_astro/article.D7kwVfiB.css">', '<link rel="stylesheet" href="/_astro/index.Ccew3miD.css">'], new: ['<link rel="stylesheet" href="/_astro/index.CHisreEK.css">'] }] });
        expect(compare(STYLED('x', '<style>a{color:red}</style>'), STYLED('x', '<style>a{color:blue}</style>')).output).toBe('restyled');
      });

      it('sends anything more to a full review: a word, a figure, another tag, a style in the body, an outside stylesheet', () => {
        expect(compare(STYLED('Maine posts a summary.', A), STYLED('Maine posts each report and a summary.', B)).output).toBe('full');
        expect(compare(STYLED('x', A), STYLED('x', B).replace('28.7%', '27.9%')).output).toBe('full');
        expect(compare(STYLED('x', A), STYLED('x', B).replace('<title>Registry</title>', '<title>Registries</title>')).output).toBe('full');
        expect(compare(STYLED('x', '<link rel="icon" href="/a.svg">'), STYLED('x', '<link rel="icon" href="/b.svg">')).output).toBe('full');
        expect(compare(STYLED('x', A), STYLED('x', A).replace('<main>', '<main><style>h1{margin:0}</style>')).output).toBe('full');
        expect(compare(STYLED('x', A), STYLED('x', '<link rel="stylesheet" href="https://cdn.example/x.css">')).output).toBe('full');
        expect(restyleRun('a.html', '<p>no head</p>', '<p>no head </p>')).toBeNull();
      });

      it('sends a change that restyles one page and rewords another to a full review', () => {
        page(baseDist, 'a/index.html', STYLED('Maine posts a summary.', A));
        page(headDist, 'a/index.html', STYLED('Maine posts a summary.', B));
        page(baseDist, 'b/index.html', PAGE('Maine posts a summary.'));
        page(headDist, 'b/index.html', PAGE('Maine posts each report and a summary.'));
        expect(compareOutputs(baseDist, headDist, ['a/index.html', 'b/index.html'], ['a/index.html', 'b/index.html']).output).toBe('full');
      });

      describe('the gate', () => {
        const VIEW = { elements: 604, rules: sha('rules'), styles: sha('styles'), boxes: sha('boxes'), png: sha('png'), scroll: 1366 };
        const same = (files: string[], head: Record<string, unknown> = {}) => ({ mode: 'same', views: RENDER_VIEWS, sheets: sheetsDigest(headDist, files) ?? sha('none'), pages: files.map((file) => ({ file, views: RENDER_VIEWS.map((view) => ({ view, base: VIEW, head: { ...VIEW, ...head } })) })) });
        /** Main as in setUp; the change edits a comment in words.ts (both templates re-key) and the build regroups
         *  the registry's stylesheets. */
        const restyled = (): void => {
          setUp();
          page(baseDist, 'registry/index.html', STYLED('Maine posts a summary.', A));
          src('src/lib/words.ts', "// Words.\nexport const STANDS = 'Maine posts a summary.';\nexport const NAME = 'Maine';\n");
          page(headDist, 'registry/index.html', STYLED('Maine posts a summary.', B));
          page(headDist, '_astro/index.CHisreEK.css', '.rx-figures{align-items:start}');
        };
        const carryRestyled = (render: unknown): void => {
          for (const e of plan().filter((x) => x.output !== 'full'))
            for (const r of e.records) {
              const rec = carriedRecord({ ...e, ...(e.output === 'restyled' ? { render } : {}) } as typeof e, r.base, { base, head: base });
              rec.carry.rerun = { role: 'checker', agent: 'checker-3', run: 'c3d4e5f6a7b8c9d0e', date: TODAY, outcome: carryOutcome(rec.carry) };
              write(join(reviews, r.path), JSON.stringify(rec));
            }
        };

        it('plans it restyled, and carries the page review and the claims record with the render as proof', () => {
          restyled();
          expect(plan().map((e) => [e.id, e.output])).toEqual([['index', 'identical'], ['registry/index', 'restyled']]);
          carryRestyled(same(['registry/index.html']));
          expect(results().map((r) => [r.id, r.kind, r.state, r.carried])).toEqual([
            ['index', 'template', 'pass', 'identical'],
            ['registry/index', 'template', 'pass', 'restyled'],
            ['registry/index', 'claims', 'pass', 'restyled'],
          ]);
        });

        it('blocks it without the render, with a view that differs, or with a page left out', () => {
          const why = (render: () => unknown) => { restyled(); carryRestyled(render()); return stateOf('registry/index').problems.join(' '); };
          expect(why(() => undefined)).toMatch(/carry.render must be the render comparison/);
          expect(why(() => same(['registry/index.html'], { png: sha('moved 11 px') }))).toMatch(/does not render the same at 1366-light/);
          expect(why(() => same(['registry/index.html'], { boxes: sha('moved') }))).toMatch(/does not render the same/);
          expect(why(() => ({ ...same(['registry/index.html']), mode: 'layout' }))).toMatch(/carry.render.mode must be "same"/);
          expect(why(() => same([]))).toMatch(/cover every page of the unit/);
        });

        it('blocks it when the build is not the build carried, or the tags carried are not in it', () => {
          restyled();
          carryRestyled(same(['registry/index.html']));
          page(headDist, 'registry/index.html', STYLED('Maine posts a summary.', '<link rel="stylesheet" href="/_astro/other.css">\n'));
          expect(stateOf('registry/index').problems.join(' ')).toMatch(/not the output carried/);
        });

        it('blocks it when a stylesheet the page links to changed after the render, even under the same name', () => {
          restyled();
          carryRestyled(same(['registry/index.html']));
          expect(stateOf('registry/index').state).toBe('pass');
          page(headDist, '_astro/index.CHisreEK.css', '.rx-figures{align-items:start;margin-top:11px}');
          expect(stateOf('registry/index').problems.join(' ')).toMatch(/stylesheets the pages link to are not the ones rendered/);
          rmSync(join(headDist, '_astro/index.CHisreEK.css'));
          expect(stateOf('registry/index').problems.join(' ')).toMatch(/stylesheets the pages link to are not the ones rendered/);
        });

        it('blocks a restyled carry that also claims reworded text', () => {
          restyled();
          carryRestyled(same(['registry/index.html']));
          const path = join(reviews, recordPathOf('registry/index'));
          const rec = JSON.parse(readFileSync(path, 'utf8'));
          rec.carry.hunks = [{ file: 'registry/index.html', old: 'a b c d', new: 'a b c e' }];
          rec.carry.rerun.outcome = carryOutcome(rec.carry);
          write(path, JSON.stringify(rec));
          expect(stateOf('registry/index').problems.join(' ')).toMatch(/a restyled carry has no hunks/);
        });
      });
    });

    it('checks the render comparison\'s shape', () => {
      expect(renderProblems(undefined, 'same')[0]).toMatch(/must be the render comparison/);
      expect(renderProblems({ mode: 'same', views: ['1366-light'], pages: [] }, 'same')[0]).toMatch(/views must be/);
      expect(renderProblems({ mode: 'same', views: RENDER_VIEWS, pages: [] }, 'same')[0]).toMatch(/sheets must be/);
      expect(renderProblems({ mode: 'same', views: RENDER_VIEWS, sheets: sha('s'), pages: [{ file: 'a/index.html', views: [] }] }, 'same')[0]).toMatch(/one entry per view/);
      expect(renderProblems({ mode: 'same', views: RENDER_VIEWS, sheets: sha('s'), pages: [] }, 'same')).toEqual([]);
    });
  });
});

describe('plain pages: the fast lane', () => {
  const plainRun = { role: 'checker', agent: 'checker-plain-1', run: 'd4e5f6a7b8c9d0e1f', date: TODAY };
  const plainRubric = {
    P1: { result: 'PASS', note: 'Reads correctly at 1366 and 375 px, light and dark.' },
    P2: { result: 'PASS', note: 'Uses the kit and matches the neighbouring pages; nothing overlaps.' },
    P3: { result: 'PASS', note: 'Every sentence is in the claims table; no outside figure.' },
  };
  const table = (template: string, sources: string[]): void =>
    write(join(reviews, 'claims-tables', `${template.split('/')[0]}.json`), JSON.stringify({ template, covers: [`/${template.replace(/index$/, '')}`], pages: [`/${template.replace(/index$/, '')}`], claims: sources.map((source, i) => ({ id: `C${i + 1}`, page: '/', text: 'A sentence.', source, check: 'Read it.' })) }));
  const plainShots = (id: string, hash: string): Record<string, { path: string; sha256: string }> => {
    const out: Record<string, { path: string; sha256: string }> = {};
    for (const key of PLAIN_SHOT_KEYS) {
      const path = `templates/${id}/${hash.slice(7, 19)}/${key}.jpg`;
      write(join(shotsDir, path), `jpg ${key}`);
      out[key] = { path, sha256: sha(`jpg ${key}`) };
    }
    return out;
  };
  const plainRecord = (id: string, over: Record<string, unknown> = {}): void => {
    const hash = templateInputs(root, id).hash;
    write(join(reviews, recordPathOf(id)), JSON.stringify({ template: id, hash, date: TODAY, kind: 'plain', verdict: 'PASS', reviewer: plainRun, builder: { agent: 'git:abc1234' }, base: sweepBase, samples: ['/support/'], rubric: plainRubric, shots: plainShots(id, hash), ...over }));
  };
  /** Freezes the start list, then makes the fixture main (the sweep commit) and starts the change on a branch. */
  const begin = (): string => {
    const pin = freeze();
    repoOnce();
    return pin;
  };
  const addSupport = (): void => {
    src('src/lib/support.ts', 'export const URL = "https://example.org/give";');
    src('src/pages/support/index.astro', "---\nimport Base from '../../layouts/Base.astro';\nimport { URL } from '../../lib/support';\n---\n<Base>Support {URL}</Base>");
  };
  const find = (pin: string, id: string) => check(pin).find((r) => r.id === id && r.kind !== 'claims')!;

  describe('a plain template', () => {
    it('passes with a claims table that cites only ClinX\'s statement or a file in the repository', () => {
      const pin = begin();
      addSupport();
      table('support/index', ["ClinX's statement", 'src/lib/support.ts (URL)']);
      plainRecord('support/index');
      const r = find(pin, 'support/index');
      expect(r.problems).toEqual([]);
      expect(r.state).toBe('pass');
      expect(r.label).toBe(PLAIN_LABEL);
      expect(PLAIN_LABEL).toBe('pass (plain)');
    });

    it('blocks a plain record on a claims template', () => {
      const pin = begin();
      table('registry/index', ["ClinX's statement"]);
      src('src/pages/registry/index.astro', "---\nimport Base from '../../layouts/Base.astro';\n---\n<Base>Registry changed</Base>");
      plainRecord('registry/index');
      expect(find(pin, 'registry/index').state).toBe('block');
      expect(problems(pin, 'registry/index')).toMatch(/claims template/);
    });

    it.each(['https://www.hrsa.gov/opa', 'HRSA UDS 2024', 'src/missing.ts', 'src/../package.json', 'src/data/rows/a.json', 'src/lib/support.ts (https://www.hrsa.gov/opa)', 'src/lib/support.ts (HRSA 2024)', 'src/lib/support.ts (www)', 'src/lib/support.ts (see hrsa.gov)', 'src/lib/support.ts (URL) and more', 'src//data/rows/a.json', 'src/./data/rows/a.json', 'src//lib/support.ts', 'src/lib/./support.ts', 'src/lib/support.ts/', 'src/lib/saved-copies.json', 'src/lib/table.csv', 'src/lib/book.xlsx', 'public/writing/essay.html'])('blocks a claims table that names the source %s', (source) => {
      const pin = begin();
      addSupport();
      table('support/index', ["ClinX's statement", source]);
      plainRecord('support/index');
      expect(state(pin)['support/index']).toBe('block');
      expect(problems(pin, 'support/index')).toMatch(/outside source/);
    });

    it.each([
      ['a style block', "---\nimport Base from '../../layouts/Base.astro';\n---\n<Base>Hi</Base>\n<style>.x{color:red}</style>", /<style> block/],
      ['a script block', "---\nimport Base from '../../layouts/Base.astro';\n---\n<Base>Hi</Base>\n<script>go()</script>", /<script> block/],
      ['a stylesheet import', "---\nimport Base from '../../layouts/Base.astro';\nimport '../../styles/tokens.css';\n---\n<Base>Hi</Base>", /imports a stylesheet/],
      ['a data import', "---\nimport Base from '../../layouts/Base.astro';\nimport { money } from '../../data/format';\n---\n<Base>{money(1)}</Base>", /imports \.\.\/\.\.\/data\/format/],
      ['a package import', "---\nimport Base from '../../layouts/Base.astro';\nimport { z } from 'astro:content';\n---\n<Base>Hi</Base>", /imports astro:content/],
      ['a component outside the kit', "---\nimport Base from '../../layouts/Base.astro';\nimport Arrow from '../../components/Arrow.astro';\n---\n<Base><Arrow /></Base>", /imports \.\.\/\.\.\/components\/Arrow\.astro/],
      ['a glob', "---\nimport Base from '../../layouts/Base.astro';\nconst all = import.meta.glob('../../data/rows/*.json');\n---\n<Base>Hi</Base>", /import\.meta\.glob/],
    ])('blocks a template with %s', (_name, page, message) => {
      const pin = begin();
      src('src/pages/support/index.astro', page);
      src('src/components/Arrow.astro', '<i />');
      table('support/index', ["ClinX's statement"]);
      plainRecord('support/index');
      expect(state(pin)['support/index']).toBe('block');
      expect(problems(pin, 'support/index')).toMatch(message);
    });

    it('lets a template import kit components, layouts and library modules', () => {
      src('src/components/kit/KPage.astro', '<slot />');
      const pin = begin();
      src('src/lib/support.ts', 'export const URL = "/give/";');
      src('src/pages/support/index.astro', "---\nimport Base from '../../layouts/Base.astro';\nimport KPage from '../../components/kit/KPage.astro';\nimport { URL } from '../../lib/support';\n---\n<Base><KPage>{URL}</KPage></Base>");
      table('support/index', ["ClinX's statement"]);
      plainRecord('support/index');
      expect(problems(pin, 'support/index')).toBe('');
      expect(state(pin)['support/index']).toBe('pass');
    });

    it('blocks a template with no claims table', () => {
      const pin = begin();
      addSupport();
      plainRecord('support/index');
      expect(problems(pin, 'support/index')).toMatch(/no claims table/);
    });

    it('blocks a record with the wrong items, a missing screenshot, the builder as reviewer, or more than three samples', () => {
      const pin = begin();
      addSupport();
      table('support/index', ["ClinX's statement"]);
      plainRecord('support/index', { rubric: { ...plainRubric, U1: { result: 'PASS', note: 'x' } } });
      expect(problems(pin, 'support/index')).toMatch(/U1 is not a plain item/);
      plainRecord('support/index', { rubric: { ...plainRubric, P3: { result: 'FAIL', note: 'x', fix: ['y'] } } });
      expect(problems(pin, 'support/index')).toMatch(/P3 must be PASS/);
      const hash = templateInputs(root, 'support/index').hash;
      const some = plainShots('support/index', hash);
      delete some['375-dark'];
      plainRecord('support/index', { shots: some });
      expect(problems(pin, 'support/index')).toMatch(/screenshot 375-dark is missing/);
      plainRecord('support/index', { shots: { ...plainShots('support/index', hash), '1366-dark': { path: 'x', sha256: sha('x') } } });
      expect(problems(pin, 'support/index')).toMatch(/1366-dark is not one a plain record holds/);
      plainRecord('support/index', { reviewer: { ...plainRun, agent: 'git:abc1234' } });
      expect(problems(pin, 'support/index')).toMatch(/reviewer is the agent that built/);
      plainRecord('support/index', { samples: ['/a/', '/b/', '/c/', '/d/'] });
      expect(problems(pin, 'support/index')).toMatch(/one to three/);
    });

    it('blocks a template whose imports reach a data file', () => {
      const pin = begin();
      src('src/pages/support/index.astro', "---\nimport Base from '../../layouts/Base.astro';\nimport { rows } from '../../lib/rows';\n---\n<Base>{rows}</Base>");
      table('support/index', ["ClinX's statement"]);
      plainRecord('support/index');
      expect(problems(pin, 'support/index')).toMatch(/reaches the data file src\/data\/rows\/a\.json/);
    });

    it.each([
      ['a stylesheet link', '<Base>Hi<link rel="stylesheet" href="/x.css" /></Base>', /links a stylesheet/],
      ['an inline style attribute', '<Base><p style="color:red">Hi</p></Base>', /inline style attribute/],
      ['set:html with an escaped style block', "<Base><Fragment set:html={'\\u003cstyle\\u003ea{}\\u003c/style\\u003e'} /></Base>", /raw or escaped markup/],
      ['markup built with fromCharCode', '<Base>{String.fromCharCode(60) + "b>"}</Base>', /raw or escaped markup/],
    ])('blocks a template with %s', (_name, body, message) => {
      const pin = begin();
      src('src/pages/support/index.astro', `---\nimport Base from '../../layouts/Base.astro';\n---\n${body}`);
      table('support/index', ["ClinX's statement"]);
      plainRecord('support/index');
      expect(problems(pin, 'support/index')).toMatch(message);
    });

    it('blocks a template that uses a kit part which writes raw markup from its props', () => {
      const pin = begin();
      src('src/components/kit/KRaw.astro', "---\nconst { html } = Astro.props;\n---\n<div set:html={html} />");
      src('src/pages/support/index.astro', "---\nimport Base from '../../layouts/Base.astro';\nimport KRaw from '../../components/kit/KRaw.astro';\n---\n<Base><KRaw html=\"x\" /></Base>");
      table('support/index', ["ClinX's statement"]);
      plainRecord('support/index');
      expect(problems(pin, 'support/index')).toMatch(/KRaw\.astro, which writes raw markup/);
    });

    it('needs a base that is a commit on main, in the history of the change', () => {
      const pin = begin();
      addSupport();
      table('support/index', ["ClinX's statement"]);
      plainRecord('support/index', { base: undefined });
      expect(problems(pin, 'support/index')).toMatch(/base must name a commit on main/);
      const own = commit('on the change branch');
      plainRecord('support/index', { base: own });
      expect(problems(pin, 'support/index')).toMatch(/not on main/);
      plainRecord('support/index', { base: 'a'.repeat(40) });
      expect(problems(pin, 'support/index')).toMatch(/cannot confirm base|not on main|not at or after/);
    });

    it('blocks a template when a file it imports changed since base', () => {
      src('src/lib/support.ts', 'export const URL = "/give/";');
      src('src/components/kit/KPage.astro', '<slot />');
      const pin = begin();
      src('src/pages/support/index.astro', "---\nimport Base from '../../layouts/Base.astro';\nimport KPage from '../../components/kit/KPage.astro';\nimport { URL } from '../../lib/support';\n---\n<Base><KPage>{URL}</KPage></Base>");
      table('support/index', ["ClinX's statement"]);
      plainRecord('support/index');
      expect(problems(pin, 'support/index')).toBe('');
      src('src/components/kit/KPage.astro', '<div><slot /></div>');
      plainRecord('support/index');
      expect(problems(pin, 'support/index')).toMatch(/src\/components\/kit\/KPage\.astro changed since base/);
      src('src/components/kit/KPage.astro', '<slot />');
      src('src/lib/support.ts', 'export const URL = "/other/";');
      plainRecord('support/index');
      expect(problems(pin, 'support/index')).toMatch(/src\/lib\/support\.ts changed since base/);
    });

    it('allows a new library file only this page imports, and refuses other new files', () => {
      const pin = begin();
      table('support/index', ["ClinX's statement"]);
      const page = (extra: string) => src('src/pages/support/index.astro', `---\nimport Base from '../../layouts/Base.astro';\n${extra}\n---\n<Base>Hi</Base>`);
      src('src/lib/mine.ts', 'export const A = 1;');
      page("import { A } from '../../lib/mine';");
      plainRecord('support/index');
      expect(problems(pin, 'support/index')).toBe('');
      // a new kit component is not a library file
      src('src/components/kit/KNew.astro', '<slot />');
      page("import K from '../../components/kit/KNew.astro';");
      plainRecord('support/index');
      expect(problems(pin, 'support/index')).toMatch(/KNew\.astro is new since base/);
      // a new library file with a script block
      src('src/lib/mine.ts', 'export const A = "<script>go()</script>";');
      page("import { A } from '../../lib/mine';");
      plainRecord('support/index');
      expect(problems(pin, 'support/index')).toMatch(/new file src\/lib\/mine\.ts imports another file or holds markup or style/);
      // a new library file that pulls in a stylesheet, or a new .astro or .css file under src/lib
      src('src/lib/mine.css', 'a { color: red; }');
      src('src/lib/mine.ts', "import './mine.css';\nexport const A = 1;");
      page("import { A } from '../../lib/mine';");
      plainRecord('support/index');
      expect(problems(pin, 'support/index')).toMatch(/new file src\/lib\/mine\.ts imports another file or holds markup or style|mine\.css is new since base/);
      src('src/lib/Mine.astro', '<p style="color:red">Hi</p>');
      page("import Mine from '../../lib/Mine.astro';");
      plainRecord('support/index');
      expect(problems(pin, 'support/index')).toMatch(/Mine\.astro is new since base/);
      // a new library file another page imports as well
      src('src/lib/mine.ts', 'export const A = 1;');
      page("import { A } from '../../lib/mine';");
      src('src/pages/index.astro', "---\nimport Base from '../layouts/Base.astro';\nimport { A } from '../lib/mine';\n---\n<Base>Home {A}</Base>");
      plainRecord('support/index');
      expect(problems(pin, 'support/index')).toMatch(/new file src\/lib\/mine\.ts is used by other pages/);
    });

    it('blocks once the page changes after the review', () => {
      const pin = begin();
      addSupport();
      table('support/index', ["ClinX's statement"]);
      plainRecord('support/index');
      expect(state(pin)['support/index']).toBe('pass');
      src('src/lib/support.ts', 'export const URL = "https://example.org/other";');
      expect(state(pin)['support/index']).toBe('block');
      expect(problems(pin, 'support/index')).toMatch(/changed since it was reviewed/);
    });

    it('reads sources: the statement, repository files with a trailing note, and nothing else', () => {
      src('src/lib/support.ts', 'x');
      src('wrangler.jsonc', '{}');
      expect(plainSourceOk("ClinX's statement", root)).toBe(true);
      expect(plainSourceOk('src/lib/support.ts', root)).toBe(true);
      expect(plainSourceOk('src/lib/support.ts (URL, OTHER)', root)).toBe(true);
      expect(plainSourceOk('wrangler.jsonc (headers)', root)).toBe(true);
      expect(plainSourceOk('src/lib/support.ts (the card link)', root)).toBe(true);
      expect(plainSourceOk('https://example.org/x', root)).toBe(false);
      expect(plainSourceOk('HRSA UDS 2024', root)).toBe(false);
      expect(plainSourceOk('reviews/README.md', root)).toBe(false);
      expect(plainSourceOk(undefined as unknown as string, root)).toBe(false);
    });
  });

  describe('a plain shared record', () => {
    const head = "---\nimport '../styles/tokens.css';\n---\n<ul>\n";
    const footer = head + '<li>\n<a href="/sponsors/">Support ClinX</a>\n</li>\n</ul>\n<slot />';
    const SITE = "export const NAV = [\n  { href: '/a/', label: 'A' },\n];\nexport const OTHER = [\n  { href: '/b/', label: 'B' },\n];\n";
    let pin: string;
    let base: string;
    /** A full shared review for the unit as it is now, with before and after shots of every view. */
    const fullShared = (over: Record<string, unknown> = {}): void => {
      const hash = sharedInputs(root).hash;
      const shotsOf: Record<string, { path: string; sha256: string }> = {};
      for (const phase of ['before', 'after'])
        for (const route of SHARED_SAMPLES)
          for (const key of SHOT_KEYS) {
            const path = `shared/site/${hash.slice(7, 19)}/${phase}/${sampleSlug(route)}/${key}.jpg`;
            write(join(shotsDir, path), `jpg ${phase} ${route} ${key}`);
            shotsOf[`${phase}/${sampleSlug(route)}/${key}`] = { path, sha256: sha(`jpg ${phase} ${route} ${key}`) };
          }
      write(join(reviews, recordPathOf('site', 'shared')), JSON.stringify({ shared: 'site', hash, date: TODAY, verdict: 'PASS', reviewer: run, builder: { agent: 'git:abc1234' }, samples: SHARED_SAMPLES, rubric: pass, shots: shotsOf, before: { commit: sweepBase, build: sha('before build') }, after: { build: sha('after build') }, ...over }));
    };
    /** Main: a first commit, then a commit holding the shared review and the shared claims review as they
     *  stand (base), then the change on a branch. */
    const start = (over: { record?: Record<string, unknown> | null; claims?: Record<string, unknown> | null } = {}): void => {
      src('src/layouts/Base.astro', head + '</ul>\n<slot />');
      src('src/lib/site.ts', SITE);
      pin = freeze();
      git('init', '-q', '-b', 'main');
      sweepBase = commit('first');
      if (over.record !== null) fullShared(over.record);
      if (over.claims !== null) claimsRecord('shared/site', over.claims);
      base = commit('reviewed');
      git('checkout', '-q', '-b', 'change');
    };
    const plainShared = (over: Record<string, unknown> = {}): void => {
      const hash = sharedInputs(root).hash;
      const shotsOf: Record<string, { path: string; sha256: string }> = {};
      for (const route of PLAIN_SHARED_SAMPLES)
        for (const key of PLAIN_SHOT_KEYS) {
          const path = `shared/site/${hash.slice(7, 19)}/after/${sampleSlug(route)}/${key}.jpg`;
          write(join(shotsDir, path), `jpg plain ${route} ${key}`);
          shotsOf[`after/${sampleSlug(route)}/${key}`] = { path, sha256: sha(`jpg plain ${route} ${key}`) };
        }
      write(join(reviews, recordPathOf('site', 'shared')), JSON.stringify({ shared: 'site', hash, date: TODAY, kind: 'plain', verdict: 'PASS', reviewer: plainRun, builder: { agent: 'git:abc1234' }, base, samples: PLAIN_SHARED_SAMPLES, rubric: plainRubric, shots: shotsOf, ...over }));
    };
    /** Makes the change, commits it and writes the plain record. */
    const change = (layout: string, extra: () => void = () => {}): void => {
      src('src/layouts/Base.astro', layout);
      extra();
      commit('the change');
      plainShared();
    };

    it('passes, for the shared review and the shared claims review, when the change adds only a link and the base was reviewed', () => {
      start();
      change(footer);
      const shared = check(pin).find((r) => r.kind === 'shared')!;
      expect(shared.problems).toEqual([]);
      expect(shared.state).toBe('pass');
      expect(shared.label).toBe(PLAIN_LABEL);
      const claims = check(pin).find((r) => r.kind === 'claims' && r.id === 'shared/site')!;
      expect(claims.state).toBe('pass');
      expect(claims.label).toBe(PLAIN_LABEL);
    });

    it('blocks a base whose shared review is for another version of the unit', () => {
      start({ record: { hash: sha('an older version') } });
      change(footer);
      expect(sharedState(pin)).toBe('block');
      expect(sharedWhy(pin)).toMatch(/shared review at base .* is not valid for base.*changed since it was reviewed/);
    });

    it('blocks a base whose review fails and whose noRegression is only a key', () => {
      start({ record: { verdict: 'FAIL', rubric: { U1: { result: 'FAIL', note: 'No reader.', fix: ['Name one.'] }, T2: { result: 'N/A', note: 'No table.' } }, noRegression: { bogus: true } } });
      change(footer);
      expect(sharedState(pin)).toBe('block');
      expect(sharedWhy(pin)).toMatch(/"no regression vs sweep" case fails/);
    });

    it('blocks a base whose review fails and has no noRegression case', () => {
      start({ record: { verdict: 'FAIL', rubric: { U1: { result: 'FAIL', note: 'No reader.', fix: ['Name one.'] }, T2: { result: 'N/A', note: 'No table.' } } } });
      change(footer);
      expect(sharedWhy(pin)).toMatch(/fails and has no "no regression vs sweep" case/);
    });

    it('blocks a base with no shared review', () => {
      start({ record: null });
      change(footer);
      expect(sharedWhy(pin)).toMatch(/reviews\/shared\/site\.json is not there/);
    });

    it('blocks a base whose shared claims review is for another version of the text', () => {
      start({ claims: { hash: sha('an older text') } });
      change(footer);
      expect(sharedWhy(pin)).toMatch(/shared claims review at base .* is not valid for base.*claims were reviewed/);
    });

    it('blocks a base with no shared claims review', () => {
      start({ claims: null });
      change(footer);
      expect(sharedWhy(pin)).toMatch(/reviews\/claims\/shared\/site\.json is not there/);
    });

    it('blocks a base that is not on main, and samples other than the fixed two', () => {
      start();
      src('src/layouts/Base.astro', footer);
      const own = commit('footer link');
      base = own;
      plainShared();
      expect(sharedWhy(pin)).toMatch(/not on main/);
      plainShared({ samples: ['/'] });
      expect(sharedWhy(pin)).toMatch(/samples must be exactly/);
    });

    it('blocks when a stylesheet changed in the diff, and names it', () => {
      start();
      change(footer, () => src('src/styles/tokens.css', ':root{--space:4px}'));
      expect(sharedState(pin)).toBe('block');
      expect(sharedWhy(pin)).toMatch(/src\/styles\/tokens\.css changed; a stylesheet or component change needs the full shared review/);
      expect(check(pin).find((r) => r.kind === 'claims' && r.id === 'shared/site')!.state).not.toBe('pass');
    });

    it('reads the working tree: a stylesheet edit that is not committed blocks too', () => {
      start();
      change(footer);
      src('src/styles/tokens.css', ':root{--space:4px}');
      plainShared();
      expect(sharedWhy(pin)).toMatch(/tokens\.css changed/);
    });

    it('blocks when a changed line is more than a link', () => {
      start();
      change(footer.replace('<slot />', '<p>Gifts of $5 or more</p>\n<slot />'));
      expect(sharedState(pin)).toBe('block');
      expect(sharedWhy(pin)).toMatch(/not a plain link or a link's label/);
    });

    it.each(['<a href="https://example.org/x">Example</a>', '<a href="/x/">Gifts from $5</a>', '<a href="/x/">Plan 2027</a>', '<a href="/x/">One two three four five six seven</a>'])('blocks the link %s (outside the site, or a label with a figure or too many words)', (link) => {
      start();
      change(head + `<li>\n${link}\n</li>\n</ul>\n<slot />`);
      expect(sharedWhy(pin)).toMatch(/not a plain link or a link's label/);
    });

    it('blocks an <li> that is added without its closing tag', () => {
      start();
      change(head + '<li>\n<a href="/sponsors/">Support ClinX</a>\n</ul>\n<slot />');
      expect(sharedWhy(pin)).toMatch(/<li> and <\/li> lines do not balance/);
    });

    it('allows a site.ts entry inside NAV or OTHER, not outside them', () => {
      start();
      change(footer, () => src('src/lib/site.ts', SITE.replace("  { href: '/a/', label: 'A' },\n", "  { href: '/a/', label: 'A' },\n  { href: '/c/', label: 'C' },\n")));
      expect(sharedWhy(pin)).toBe('');
      expect(sharedState(pin)).toBe('pass');
      change(footer, () => src('src/lib/site.ts', SITE + "export const ELSEWHERE = [\n  { href: '/d/', label: 'D' },\n];\n"));
      expect(sharedWhy(pin)).toMatch(/an entry outside NAV and OTHER_PRODUCTS/);
    });

    it('allows a nav.ts entry inside NAV or OTHER_PRODUCTS, not outside them', () => {
      const MENU = "export const NAV = [\n  { href: '/a/', label: 'A' },\n];\nexport const OTHER_PRODUCTS = [\n  { href: '/b/', label: 'B' },\n];\n";
      src('src/lib/nav.ts', MENU);
      start();
      change(footer, () => src('src/lib/nav.ts', MENU.replace("  { href: '/b/', label: 'B' },\n", "  { href: '/b/', label: 'B' },\n  { href: '/c/', label: 'C' },\n")));
      expect(sharedWhy(pin)).toBe('');
      expect(sharedState(pin)).toBe('pass');
      change(footer, () => src('src/lib/nav.ts', MENU + "export const ELSEWHERE = [\n  { href: '/d/', label: 'D' },\n];\n"));
      expect(sharedWhy(pin)).toMatch(/an entry outside NAV and OTHER_PRODUCTS/);
    });

    it('reads which changed lines are links', () => {
      expect(plainLinkLine('src/layouts/Base.astro', '  <li>')).toBe(true);
      expect(plainLinkLine('src/layouts/Base.astro', '</li>')).toBe(true);
      expect(plainLinkLine('src/layouts/Base.astro', '<a href="/sponsors/">Support ClinX</a>')).toBe(true);
      expect(plainLinkLine('src/layouts/Base.astro', '<li><a href="/x/">Words in this label ok</a></li>')).toBe(true);
      expect(plainLinkLine('src/layouts/Base.astro', '<a href="/x/">Ten reasons</a>')).toBe(false);
      expect(plainLinkLine('src/layouts/Base.astro', '<a href="/x/">A million thanks</a>')).toBe(false);
      expect(plainLinkLine('src/layouts/Base.astro', '')).toBe(true);
      expect(plainLinkLine('src/lib/site.ts', "{ href: '/give/', label: 'Give' },")).toBe(true);
      expect(plainLinkLine('src/lib/site.ts', "{ href: 'https://example.org/', label: 'Give' },")).toBe(false);
      expect(plainLinkLine('src/layouts/Base.astro', '<a href="https://example.org/x">Example</a>')).toBe(false);
      expect(plainLinkLine('src/layouts/Base.astro', '<a href="/x/">Gifts from $5</a>')).toBe(false);
      expect(plainLinkLine('src/layouts/Base.astro', '<a href="/x/">100% free</a>')).toBe(false);
      expect(plainLinkLine('src/layouts/Base.astro', '<a href="/x/">One two three four five six seven</a>')).toBe(false);
      expect(plainLinkLine('src/layouts/Base.astro', "{ href: '/give/', label: 'Give' },")).toBe(false);
      expect(plainLinkLine('src/lib/site.ts', "{ href: '/give/', label: 'Give', note: 'Gifts from $5' },")).toBe(false);
      expect(plainLinkLine('src/layouts/Base.astro', '<a href="//evil.example/">x</a>')).toBe(false);
      expect(plainLinkLine('src/layouts/Base.astro', '<a href="javascript:void(0)">x</a>')).toBe(false);
      expect(plainLinkLine('src/layouts/Base.astro', '<a href="/x/" class="big">x</a>')).toBe(false);
      expect(plainLinkLine('src/layouts/Base.astro', '<a href="/x/">{label}</a>')).toBe(false);
      expect(plainLinkLine('src/layouts/Base.astro', '<script>go()</script>')).toBe(false);
    });
  });
});
