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
  checkReviews,
  hashEndpoints,
  isClaimsTemplate,
  hashTemplates,
  listEndpoints,
  listTemplates,
  pagesByTemplate,
  readRubric,
  recordPathOf,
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
  const text = JSON.stringify({ date: TODAY, templates: Object.fromEntries(hashTemplates(root)), endpoints: Object.fromEntries(hashEndpoints(root)) }, null, 1) + '\n';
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
const check = (pin: string, exemption = true) => checkReviews({ root, reviewsDir: reviews, pin, exemption, today: TODAY, shotsDir, teamDir });
const state = (pin: string, exemption = true): Record<string, string> =>
  Object.fromEntries(check(pin, exemption).filter((r) => r.kind !== 'claims').map((r) => [r.id, r.state]));
const problems = (pin: string, id: string): string => check(pin).find((r) => r.id === id && r.kind !== 'claims')!.problems.join(' | ');
const claimsState = (pin: string, exemption = true): Record<string, string> =>
  Object.fromEntries(check(pin, exemption).filter((r) => r.kind === 'claims').map((r) => [r.id, r.state]));
const claimsWhy = (pin: string, id: string): string => check(pin).find((r) => r.id === id && r.kind === 'claims')!.problems.join(' | ');
let teamDir: string;
const ATTACK = 'team/results/2026-12-01-registry-attack.md';
/** Writes the xAI model's attack in the team folder and a claims record for the template's current hash. */
const claimsRecord = (id: string, over: Record<string, unknown> = {}): void => {
  write(join(teamDir, 'results', '2026-12-01-registry-attack.md'), '# Attack\n1. The 28.7% share counts closed sites.\n');
  const rec = {
    template: id,
    hash: templateInputs(root, id).hash,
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

  it('covers the template and every layout, library and style it imports in full, and its data files by shape', () => {
    const inputs = templateInputs(root, 'registry/index');
    expect(inputs.files).toEqual(['src/layouts/Base.astro', 'src/lib/rows.ts', 'src/pages/registry/index.astro', 'src/styles/tokens.css']);
    expect(inputs.dataFiles).toEqual(['src/data/rows/a.json']);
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
    src('src/styles/tokens.css', ':root{--space:12px}');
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

  it('blocks a template changed since the gate started (a shared style counts)', () => {
    const pin = freeze();
    src('src/styles/tokens.css', ':root{--space:4px}');
    expect(state(pin)).toEqual({ index: 'block', 'registry/index': 'block', 'data/rows.csv': 'owes' });
    expect(problems(pin, 'index')).toMatch(/changed since the gate started/);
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
    expect(text).toMatch(/from this version of the template/);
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
    expect(claimsState(pin)).toEqual({ 'registry/index': 'owes' });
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
    claimsRecord('registry/index', { attack: { path: 'notes/attack.md', family: 'claude', sha256: 'x' } });
    const text = claimsWhy(pin, 'registry/index');
    expect(text).toMatch(/attack.path must name/);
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

  it('keeps the start list frozen, and it is not a pass', () => {
    const text = readFileSync(join(repo, 'reviews', '_templates-at-start.json'));
    expect(sha(text)).toBe(START_PIN);
    expect(new TextDecoder().decode(text)).not.toMatch(/"baseline"|"PASS"/);
    expect(OWES_REVIEW_EXEMPTION).toBe(true);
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
