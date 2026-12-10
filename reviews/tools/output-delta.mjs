// Compares two builds of the site for the review gate's carry-forward (scripts/check-page-reviews.mjs,
// "Carry-forward"; reviews/README.md, "Wording changes").
//
// For every template and endpoint whose hash changed since --base (a commit on main where its record passed),
// it compares the unit's built files in the build of --base and the build of this working tree:
//   identical  every file byte-identical: the record carries forward as it is;
//   reworded   only text runs changed (no markup, link, figure or file): the record carries forward with
//              those hunks, once an independent checker has reviewed them (and, for a claims record, run
//              the claims verify on them);
//   display    (only with --pattern) every differing byte on every page of both whole builds follows the declared
//              display-only pattern (link-wrap: text that is a whole URL made into a link to itself,
//              <a href="…"> with the same visible text): the record carries forward with its links and the
//              whole-site comparison, once an independent checker has looked at one sample page. Anything else
//              anywhere and the plan is made as without --pattern, so the links are a full review;
//   restyled   only the stylesheet tags in a page's <head> changed (the build regrouped its CSS files) and every
//              page renders the same in every view (reviews/tools/render.mjs, mode "same"): the record carries
//              forward with the comparison as its proof, nothing to review;
//   full       anything else, or a missing build: a full review, as before.
// --base may also be a commit earlier in this same change (not on main), where a page's record was written: a
// page's own records then carry (not the shared unit, a carried start or a display change), and a reworded page
// only when the render comparison shows its layout unchanged (mode "layout"). The render comparison needs
// playwright-core and a Chromium (see render.mjs); without them those units are planned as full.
// A unit that still owes its review (the sweep exemption) has no passing record to carry: when it was unchanged
// since the gate started at --base, it gets a carried start (reviews/carried/…) instead, so it keeps owing its
// review rather than blocking.
//
// Usage (build both first: `npm run build` in a worktree of --base, and here):
//   node reviews/tools/output-delta.mjs --base <commit> --base-dist <folder> [--head-dist dist] [--pattern link-wrap] [--out plan.json] [--write --builder <agent>]
// --write writes the carried records for the identical and reworded units into reviews/. A reworded record
// (or carried start) then still needs carry.review: { role: "checker", agent, run, date, verdict: "PASS", note, hunks: <sha256 of carry.hunks> }.
// A display one needs carry.review: { role: "checker", agent, run, date, verdict: "PASS", note, sample: <built page>, site: <carry.site.wraps> };
// --write also writes the change's list of every link it added, reviews/display/<sha256>.json (the sample comes from it).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { carriedRecord, carriedStart, carryOutcome, displayListPathOf, gitAncestry, planCarry, renderProblems, unitOutputs } from '../../scripts/check-page-reviews.mjs';
import { renderCompare } from './render.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const baseArg = opt('--base', null);
const baseDist = opt('--base-dist', null);
if (!baseArg || !baseDist) { console.error('usage: output-delta.mjs --base <commit> --base-dist <folder> [--head-dist dist] [--pattern link-wrap] [--out plan.json] [--write]'); process.exit(1); }
const pattern = opt('--pattern', null);
const git = (...args) => execFileSync('git', ['-C', root, ...args]).toString().trim();
const base = git('rev-parse', '--verify', `${baseArg}^{commit}`);
const head = git('rev-parse', 'HEAD');
const reviewsDir = join(root, 'reviews');
const headDist = resolve(opt('--head-dist', join(root, 'dist')));
const plan = planCarry({ root, reviewsDir, base, baseDist: resolve(baseDist), headDist, pattern });
// A base earlier in this change (not on main): only a page's or endpoint's own records carry, a reworded one with
// its layout shown unchanged. A restyled page always needs the render comparison showing it the same.
const mainRef = opt('--main', 'origin/main');
const inChange = gitAncestry(root, base, mainRef) !== true;
if (inChange) console.log(`base ${base.slice(0, 12)} is not on ${mainRef}: carrying from a commit earlier in this change`);
let outputs = null;
for (const e of plan) {
  if (e.output === 'full') continue;
  if (inChange && (e.kind === 'shared' || e.start || e.output === 'display')) { Object.assign(e, { output: 'full', why: 'from a base earlier in the change only a page\'s own records carry' }); continue; }
  const mode = e.output === 'restyled' ? 'same' : inChange && e.output === 'reworded' ? 'layout' : null;
  if (!mode) continue;
  outputs ??= unitOutputs(root, headDist);
  try {
    e.render = await renderCompare({ baseDist: resolve(baseDist), headDist, files: outputs.get(`${e.kind}:${e.id}`) ?? [], mode });
    const why = renderProblems(e.render, mode);
    if (why.length) Object.assign(e, { output: 'full', why: why[0] });
  } catch (err) {
    Object.assign(e, { output: 'full', why: `the render comparison could not run (${String(err.message ?? err).split('\n')[0]}): a full review` });
  }
  if (e.output === 'full') { delete e.render; delete e.baseDigest; delete e.digest; delete e.context; }
}
if (plan.display) {
  const d = plan.display;
  if (d.ok) {
    console.log(`display  pattern ${d.pattern}: every difference on every page follows it: ${d.site.count} link(s) on ${d.site.changed} of ${d.site.files} built files, links ${d.site.wraps}`);
    for (const w of d.wraps) console.log(`            ${w.file} (${w.form}) <a href="${w.href}">${w.text}</a>`);
  } else console.log(`display  pattern ${d.pattern} does not hold: ${d.why}. Planned as without a pattern.`);
}

const sha = (s) => 'sha256:' + createHash('sha256').update(s).digest('hex');
for (const e of plan) {
  if (e.output !== 'full') e.outcome = carryOutcome(e);
  console.log(`${e.output.padEnd(9)} ${e.kind} ${e.id}${e.claims ? ' (claims)' : ''}${e.stamp ? ` (dataset stamp ${e.stamp.from.version} → ${e.stamp.to.version})` : ''}${e.checksums ? ` (derived checksums: ${e.checksums.map((c) => c.of).join(', ')})` : ''}${e.outcome ? ` outcome ${e.outcome}` : ''}${e.start && e.output !== 'full' ? ' (carried start: it owes its review)' : ''}${e.owes?.length && e.output !== 'full' ? ` (not carried, needs its own review: ${e.owes.join(', ')})` : ''}${e.output === 'full' ? `: ${e.why}` : e.output === 'reworded' ? `: ${e.hunks.length} hunk(s), hunks ${sha(JSON.stringify(e.hunks))}` : e.output === 'display' ? `: ${e.wraps.length} link(s) (${e.pattern})` : e.output === 'restyled' ? `: stylesheet tags of ${e.styles.length} page(s)` : ''}${e.render ? ` (render ${e.render.mode}: ${e.render.pages.length} page(s) x ${e.render.views.length} views)` : ''}`);
  if (e.output === 'reworded') for (const h of e.hunks) console.log(`            ${h.file}\n              - ${h.old.trim()}\n              + ${h.new.trim()}`);
  if (e.output === 'restyled') for (const st of e.styles) console.log(`            ${st.file}\n              - ${st.old.join('\n              - ')}\n              + ${st.new.join('\n              + ')}`);
}
const count = (o) => plan.filter((e) => e.output === o).length;
console.log(`output-delta: ${plan.length} re-keyed since ${base.slice(0, 12)}: ${count('identical')} identical, ${count('reworded')} reworded, ${count('display')} display-only, ${count('restyled')} restyled, ${count('full')} need a full review.`);
const out = opt('--out', null);
if (out) writeFileSync(out, JSON.stringify(plan.map(({ records, ...e }) => ({ ...e, hunksSha256: e.hunks ? sha(JSON.stringify(e.hunks)) : undefined })), null, 1) + '\n');
if (argv.includes('--write')) {
  if (git('status', '--porcelain', '--', ':!reviews')) { console.error('output-delta: --write needs a committed change (carry.head is HEAD): commit everything outside reviews/ first'); process.exit(1); }
  const builder = opt('--builder', null);
  if (!builder && plan.some((e) => e.start && e.output !== 'full')) { console.error('output-delta: --write needs --builder <agent> (who made the change) for the carried starts'); process.exit(1); }
  if (plan.display?.ok && plan.some((e) => e.output === 'display')) {
    const file = join(reviewsDir, displayListPathOf(plan.display.site.wraps));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ pattern: plan.display.pattern, wraps: plan.display.wraps }, null, 1) + '\n');
  }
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
  console.log('output-delta: carried records written; each reworded one still needs carry.review, and each display one the one checker look (carry.review with sample and site).');
}
