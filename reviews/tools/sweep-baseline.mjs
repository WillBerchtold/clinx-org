// Writes reviews/_sweep-at-start.json, the frozen first sweep a correction is measured against: for each
// template whose review matches its hash and the start list, the hash, the failed items and the digest of
// every file it used. Run once, on main after the sweep merged (10a1e23); then put the printed sha256 in
// SWEEP_PIN in scripts/check-page-reviews.mjs. It refuses to overwrite the frozen file.
// Usage: node reviews/tools/sweep-baseline.mjs --source "main at 10a1e23" [--date 2026-12-01]
import { existsSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SWEEP_BASELINE, sweepBaseline } from '../../scripts/check-page-reviews.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const opt = (n, f) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : f; };
const out = join(root, 'reviews', SWEEP_BASELINE);
if (existsSync(out)) { console.error(`reviews/${SWEEP_BASELINE} exists and is frozen`); process.exit(1); }
const source = opt('--source', null);
if (!source) { console.error('usage: node reviews/tools/sweep-baseline.mjs --source "main at <commit>"'); process.exit(1); }
const base = sweepBaseline(root, join(root, 'reviews'), { date: opt('--date', new Date().toISOString().slice(0, 10)), source });
const text = JSON.stringify(base, null, 1) + '\n';
writeFileSync(out, text);
console.log(`reviews/${SWEEP_BASELINE}: ${Object.keys(base.templates).length} templates, ${Object.keys(base.files).length} files`);
console.log('SWEEP_PIN = sha256:' + createHash('sha256').update(text).digest('hex'));
