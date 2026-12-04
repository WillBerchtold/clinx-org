// Compares two builds of the site for the review gate's carry-forward (scripts/check-page-reviews.mjs,
// "Carry-forward"; reviews/README.md, "Wording changes").
//
// For every template and endpoint whose hash changed since --base (a commit on main where its record passed),
// it compares the unit's built files in the build of --base and the build of this working tree:
//   identical  every file byte-identical: the record carries forward as it is;
//   reworded   only text runs changed (no markup, link, figure or file): the record carries forward with
//              those hunks, once an independent checker has reviewed them (and, for a claims record, run
//              the claims verify on them);
//   full       anything else, or a missing build: a full review, as before.
// A unit that still owes its review (the sweep exemption) has no passing record to carry: when it was unchanged
// since the gate started at --base, it gets a carried start (reviews/carried/…) instead, so it keeps owing its
// review rather than blocking.
//
// Usage (build both first: `npm run build` in a worktree of --base, and here):
//   node reviews/tools/output-delta.mjs --base <commit> --base-dist <folder> [--head-dist dist] [--out plan.json] [--write --builder <agent>]
// --write writes the carried records for the identical and reworded units into reviews/. A reworded record
// (or carried start) then still needs carry.review: { role: "checker", agent, run, date, verdict: "PASS", note, hunks: <sha256 of carry.hunks> }.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { carriedRecord, carriedStart, carryOutcome, planCarry } from '../../scripts/check-page-reviews.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const baseArg = opt('--base', null);
const baseDist = opt('--base-dist', null);
if (!baseArg || !baseDist) { console.error('usage: output-delta.mjs --base <commit> --base-dist <folder> [--head-dist dist] [--out plan.json] [--write]'); process.exit(1); }
const git = (...args) => execFileSync('git', ['-C', root, ...args]).toString().trim();
const base = git('rev-parse', '--verify', `${baseArg}^{commit}`);
const head = git('rev-parse', 'HEAD');
const reviewsDir = join(root, 'reviews');
const plan = planCarry({ root, reviewsDir, base, baseDist: resolve(baseDist), headDist: resolve(opt('--head-dist', join(root, 'dist'))) });

const sha = (s) => 'sha256:' + createHash('sha256').update(s).digest('hex');
for (const e of plan) {
  if (e.output !== 'full') e.outcome = carryOutcome(e);
  console.log(`${e.output.padEnd(9)} ${e.kind} ${e.id}${e.claims ? ' (claims)' : ''}${e.stamp ? ` (dataset stamp ${e.stamp.from.version} → ${e.stamp.to.version})` : ''}${e.checksums ? ` (derived checksums: ${e.checksums.map((c) => c.of).join(', ')})` : ''}${e.outcome ? ` outcome ${e.outcome}` : ''}${e.start && e.output !== 'full' ? ' (carried start: it owes its review)' : ''}${e.output === 'full' ? `: ${e.why}` : e.output === 'reworded' ? `: ${e.hunks.length} hunk(s), hunks ${sha(JSON.stringify(e.hunks))}` : ''}`);
  if (e.output === 'reworded') for (const h of e.hunks) console.log(`            ${h.file}\n              - ${h.old.trim()}\n              + ${h.new.trim()}`);
}
const count = (o) => plan.filter((e) => e.output === o).length;
console.log(`output-delta: ${plan.length} re-keyed since ${base.slice(0, 12)}: ${count('identical')} identical, ${count('reworded')} reworded, ${count('full')} need a full review.`);
const out = opt('--out', null);
if (out) writeFileSync(out, JSON.stringify(plan.map(({ records, ...e }) => ({ ...e, hunksSha256: e.hunks ? sha(JSON.stringify(e.hunks)) : undefined })), null, 1) + '\n');
if (argv.includes('--write')) {
  if (git('status', '--porcelain', '--', ':!reviews')) { console.error('output-delta: --write needs a committed change (carry.head is HEAD): commit everything outside reviews/ first'); process.exit(1); }
  const builder = opt('--builder', null);
  if (!builder && plan.some((e) => e.start && e.output !== 'full')) { console.error('output-delta: --write needs --builder <agent> (who made the change) for the carried starts'); process.exit(1); }
  for (const e of plan.filter((x) => x.output !== 'full')) {
    for (const r of e.records) {
      const file = join(reviewsDir, ...r.path.split('/'));
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(carriedRecord(e, r.base, { base, head }), null, 2) + '\n');
    }
    if (e.start) {
      const file = join(reviewsDir, ...e.start.split('/'));
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(carriedStart(e, { base, head, builder: { agent: builder } }), null, 2) + '\n');
    }
  }
  console.log('output-delta: carried records written; each reworded one still needs carry.review.');
}
