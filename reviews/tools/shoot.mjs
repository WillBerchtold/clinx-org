// The reviewer's camera and ruler. For one page template it opens each sample page of a
// served build at 1366 and 375 px, in light and dark, saves screenshots and writes the
// measurements the rubric asks for (sideways scroll, gaps between blocks, gaps under notes,
// corner radii, low-contrast text, dollar figures, what disappears with JavaScript off).
// It reads and measures only; scoring is the checker's job.
//
// Usage (with the built site served, e.g. `npx astro preview --port 4321`):
//   node reviews/tools/shoot.mjs <template id> --out <folder> [--base http://localhost:4321]
//        [--samples /a/,/b/] [--keep]
//   --keep also saves the first sample's four shots, as JPEG, to
//   <shots folder>/templates/<template>/<hash12>/, and writes their paths and sha256 to measure.json
//   (keptShots), the values a review record names. The shots folder is outside the repository (the
//   repository is public and must not grow with images): $REVIEW_SHOTS_DIR (required).
//
// A plain record (reviews/README.md, "Plain pages: the fast lane") holds two shots, 1366 light and 375 dark:
// add --plain to shoot and keep just those (for shared/site it also limits the sample to / and /registry/).
//
// The shared review (reviews/README.md, "The shared unit"): use the id shared/site and --phase before or
// after. It shoots the fixed sample pages; with --keep it saves every view of every sample to
// <shots folder>/shared/site/<hash12>/<phase>/<page>/<view>.jpg. Shoot "before" against a build of main and
// "after" against a build of the change (--base for each); <hash12> is always the change's shared hash.
// Each phase names the build folder it served (--build), and "before" names the main commit that build
// came from (--commit, which must be on main at or after the sweep): measure.json then holds the commit
// and the build's sha256, which go into the record's before and after.
//   git worktree add ../main-build origin/main && (cd ../main-build && npm ci && npm run build)
//   node reviews/tools/shoot.mjs shared/site --phase before --commit <main sha> --build ../main-build/dist --base http://127.0.0.1:4322 --keep
//   node reviews/tools/shoot.mjs shared/site --phase after --build dist --base http://127.0.0.1:4321 --keep
// Needs playwright-core and a Chromium: set PLAYWRIGHT_CORE to the package folder if it is
// not installed here.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const opt = (n, f) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : f; };
const id = argv[0];
const base = opt('--base', 'http://localhost:4321');
if (!id) { console.error('usage: node reviews/tools/shoot.mjs <template id> --out <folder>'); process.exit(1); }

const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');

const DEFAULT_SHELL = join(process.env.HOME, 'Library/Caches/ms-playwright/chromium_headless_shell-1187/chrome-mac/headless_shell');
const plan = JSON.parse(execFileSync('node', [join(root, 'scripts/check-page-reviews.mjs'), '--plan'], { maxBuffer: 1 << 26 }).toString());
const sharedId = id.startsWith('shared/') ? id.slice('shared/'.length) : null;
const phase = opt('--phase', null);
if (sharedId && (sharedId !== plan.shared.unit || !['before', 'after'].includes(phase))) { console.error(`usage: node reviews/tools/shoot.mjs shared/${plan.shared.unit} --phase before|after --base <url> [--keep]`); process.exit(1); }
// Where the shared review's screenshots came from: the build folder's sha256 and, before, the main commit.
let provenance = null;
if (sharedId) {
  const { buildDigest, provenanceProblems } = await import(join(root, 'scripts/check-page-reviews.mjs'));
  const build = opt('--build', null);
  if (!build || !existsSync(join(resolve(build), 'index.html'))) { console.error('--build <folder> must name the built site that --base serves (it holds index.html)'); process.exit(1); }
  provenance = { build: buildDigest(resolve(build)) };
  if (phase === 'before') {
    let commit = null;
    try { commit = execFileSync('git', ['-C', root, 'rev-parse', '--verify', (opt('--commit', '') || 'none') + '^{commit}']).toString().trim(); } catch {}
    if (!commit) { console.error('--commit <sha> must name the main commit the "before" build was made from'); process.exit(1); }
    const why = provenanceProblems(root, commit, { paths: plan.shared.files });
    if (why.length) { console.error(why.join('\n')); process.exit(1); }
    provenance.commit = commit;
  }
}
const t = sharedId ? { template: id, hash: plan.shared.hash, pages: null, samples: plan.shared.samples, files: plan.shared.files } : plan.templates.find((x) => x.template === id);
if (!t) { console.error(`no template ${id}`); process.exit(1); }
const slugOf = (route) => route.replace(/^\/|\/$/g, '').replace(/\//g, '_') || 'home';
const keepPath = (si, route, key) => (sharedId ? `shared/${sharedId}/${hash12}/${phase}/${slugOf(route)}/${key}.jpg` : si === 0 ? `templates/${id}/${hash12}/${key}.jpg` : null);
// --plain: the two views a plain record holds (1366 light and 375 dark). For the shared unit it also shoots
// only the two sample pages a plain shared record names.
const plain = argv.includes('--plain');
const VIEWS = plain ? [[1366, 'light'], [375, 'dark']] : [[1366, 'light'], [1366, 'dark'], [375, 'light'], [375, 'dark']];
const samples = sharedId ? (plain ? ['/', '/registry/'] : t.samples) : opt('--samples', null)?.split(',') ?? t.samples;
const hash12 = t.hash.slice(7, 19);
if (!process.env.REVIEW_SHOTS_DIR) { console.error('shoot: set REVIEW_SHOTS_DIR to the screenshot folder outside the repository'); process.exit(1); }
const shotsRoot = resolve(process.env.REVIEW_SHOTS_DIR);
// Working shots (PNGs) go outside the repository too, so no image can be committed by accident.
const out = resolve(opt('--out', join(shotsRoot, 'work', id, phase ?? '')));
const inRepo = (p) => p === root || p.startsWith(root + '/');
if (inRepo(shotsRoot) || inRepo(out)) { console.error('the shots folder and --out must be outside the repository'); process.exit(1); }
mkdirSync(out, { recursive: true });

const MEASURE = () => {
  const vw = innerWidth;
  const doc = document.documentElement;
  const sel = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : '');
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.height > 0 && r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const main = document.querySelector('main') ?? document.body;
  // Sideways scroll
  const overflow = { pageScrollWidth: doc.scrollWidth, viewport: vw, scrollers: [], tooWide: [] };
  for (const el of main.querySelectorAll('*')) {
    if (!visible(el)) continue;
    const s = getComputedStyle(el);
    if (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1) overflow.scrollers.push({ el: sel(el), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
    const r = el.getBoundingClientRect();
    if (r.right > vw + 1 && overflow.tooWide.length < 10) overflow.tooWide.push({ el: sel(el), right: Math.round(r.right) });
  }
  // Gaps between sibling blocks (in flow, stacked vertically)
  const gaps = [];
  const noteGaps = [];
  const isNote = (el) => /note|source|caption|foot|fine|small|aside|meta|key/i.test(el.className + ' ' + el.tagName) || el.tagName === 'SMALL' || el.tagName === 'FIGCAPTION';
  const isCard = (el) => /card|tile|table|figure|chart|panel|box|readout/i.test(el.className + ' ' + el.tagName) || ['TABLE', 'FIGURE'].includes(el.tagName);
  for (const parent of main.querySelectorAll('*')) {
    const kids = [...parent.children].filter((k) => visible(k) && getComputedStyle(k).position !== 'absolute' && getComputedStyle(k).position !== 'fixed');
    for (let i = 1; i < kids.length; i++) {
      const a = kids[i - 1].getBoundingClientRect();
      const b = kids[i].getBoundingClientRect();
      if (b.top < a.bottom - 1 || Math.abs(a.left - b.left) > 40) continue; // not stacked
      const g = Math.round((b.top - a.bottom) * 10) / 10;
      const entry = { gap: g, above: sel(kids[i - 1]), below: sel(kids[i]), y: Math.round(b.top + scrollY) };
      gaps.push(entry);
      if (isNote(kids[i]) && isCard(kids[i - 1])) noteGaps.push(entry);
    }
  }
  const hist = {};
  for (const g of gaps) hist[g.gap] = (hist[g.gap] ?? 0) + 1;
  // Corner radii
  const radii = {};
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el)) continue;
    const r = getComputedStyle(el).borderTopLeftRadius;
    if (r && r !== '0px') (radii[r] ??= { count: 0, example: sel(el) }).count++;
  }
  // Contrast
  // A computed colour may be rgb() or, from color-mix(), color(srgb ...) in fractions: the canvas reads either as 0 to 255.
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  pen.canvas.width = pen.canvas.height = 1;
  const rgba = (c) => { pen.clearRect(0, 0, 1, 1); pen.fillStyle = c; pen.fillRect(0, 0, 1, 1); const d = pen.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const lum = (c) => { const m = rgba(c); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; if (rgba(b)[3] > 0.5) return b; } return getComputedStyle(doc).backgroundColor || 'rgb(255,255,255)'; };
  const low = [];
  for (const el of main.querySelectorAll('p, li, td, th, span, a, h1, h2, h3, h4, small, figcaption, dd, dt, label, strong')) {
    if (!visible(el) || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const s = getComputedStyle(el);
    const L1 = lum(s.color), L2 = lum(bgOf(el));
    const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && Number(s.fontWeight) >= 700);
    if (ratio < (big ? 3 : 4.5)) low.push({ el: sel(el), ratio: Math.round(ratio * 100) / 100, text: el.textContent.trim().slice(0, 40) });
  }
  const text = main.innerText;
  return {
    title: document.title,
    h1: document.querySelector('h1')?.innerText ?? null,
    firstScreenText: [...main.querySelectorAll('h1, h2, p, li')].filter((e) => e.getBoundingClientRect().top < innerHeight && visible(e)).map((e) => e.innerText.trim()).filter(Boolean).slice(0, 12),
    height: doc.scrollHeight,
    overflow,
    gapHistogram: hist,
    noteGaps,
    unevenGapsSample: gaps.filter((g) => g.gap > 0 && g.gap < 8).slice(0, 15),
    radii,
    lowContrast: low.slice(0, 15),
    lowContrastCount: low.length,
    // Only `longTails` (more than two decimals) is a problem. `withCents` and `noCents` are for the reviewer to read:
    // a whole-dollar figure is fine as filed, and is listed so one rounded to thousands without saying so can be seen.
    dollars: { withCents: (text.match(/\$[\d,]+\.\d{2}(?!\d)/g) ?? []).length, longTails: (text.match(/\$[\d,]+\.\d{3,}/g) ?? []).slice(0, 5), noCents: (text.match(/\$[\d,]+(?![.\d])/g) ?? []).slice(0, 10) },
    tables: [...main.querySelectorAll('table')].map((tb) => ({ cols: tb.rows[0]?.cells.length ?? 0, rows: tb.rows.length, width: Math.round(tb.getBoundingClientRect().width) })),
    links: { total: main.querySelectorAll('a').length, external: [...main.querySelectorAll('a[href^="http"]')].length },
    asideNav: !!document.querySelector('aside nav, nav[aria-label*="ection" i], .side, [class*="side"]'),
    text,
  };
};

// The Chromium to use: CHROMIUM_PATH, else the headless shell in Playwright's cache (macOS).
const executablePath = process.env.CHROMIUM_PATH ?? (existsSync(DEFAULT_SHELL) ? DEFAULT_SHELL : undefined);
const browser = await pw.chromium.launch({ executablePath });
const report = { template: id, hash: t.hash, pagesBuilt: t.pages, samples, files: t.files, ...(provenance ? { [phase]: provenance } : {}), pages: [] };
for (const [si, route] of samples.entries()) {
  const slug = si === 0 ? 'sample1' : `sample${si + 1}`;
  const entry = { route, views: {} };
  {
    for (const [width, scheme] of VIEWS) {
      const ctx = await browser.newContext({ viewport: { width, height: width === 375 ? 812 : 900 }, colorScheme: scheme, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const errors = [];
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(base + route, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => d.setAttribute('data-review-closed', d.open ? '' : '1')));
      const m = await page.evaluate(MEASURE);
      const key = `${width}-${scheme}`;
      const shot = join(out, `${slug}-${key}.png`);
      const h = Math.min(m.height, 6000);
      await page.screenshot({ path: shot, clip: { x: 0, y: 0, width, height: h }, fullPage: true });
      const firstScreen = join(out, `${slug}-${key}-first-screen.png`);
      await page.screenshot({ path: firstScreen });
      const kept = argv.includes('--keep') ? keepPath(si, route, key) : null;
      if (kept) {
        const file = join(shotsRoot, ...kept.split('/'));
        mkdirSync(dirname(file), { recursive: true });
        await page.screenshot({ path: file, type: 'jpeg', quality: 60, clip: { x: 0, y: 0, width, height: Math.min(m.height, 4000) }, fullPage: true });
      }
      const { text, ...rest } = m;
      entry.views[key] = { ...(scheme === 'light' ? rest : { lowContrast: m.lowContrast, lowContrastCount: m.lowContrastCount, radiiCount: Object.keys(m.radii).length }), consoleErrors: errors, shot, firstScreen, cutAt: m.height > 6000 ? 6000 : null };
      if (width === 1366 && scheme === 'light') entry.textWithJs = text;
      await ctx.close();
    }
  }
  // JavaScript off: what disappears
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(base + route, { waitUntil: 'load' });
  const noJs = await page.evaluate(() => (document.querySelector('main') ?? document.body).innerText);
  await ctx.close();
  const nums = (s) => new Set(s.match(/\$?[\d][\d,]*(\.\d+)?%?/g) ?? []);
  const on = nums(entry.textWithJs);
  const off = nums(noJs);
  entry.jsOff = { textLengthWithJs: entry.textWithJs.length, textLengthWithoutJs: noJs.length, figuresMissingWithoutJs: [...on].filter((n) => !off.has(n)).slice(0, 20) };
  delete entry.textWithJs;
  report.pages.push(entry);
}
await browser.close();
if (argv.includes('--keep')) {
  const views = VIEWS.map(([w, c]) => `${w}-${c}`);
  const entries = sharedId ? samples.flatMap((route) => views.map((k) => [`${phase}/${slugOf(route)}/${k}`, keepPath(0, route, k)])) : views.map((k) => [k, keepPath(0, samples[0], k)]);
  report.keptShots = Object.fromEntries(entries.map(([k, path]) => [k, { path, sha256: 'sha256:' + createHash('sha256').update(readFileSync(join(shotsRoot, ...path.split('/')))).digest('hex') }]));
}
writeFileSync(join(out, 'measure.json'), JSON.stringify(report, null, 1));
console.log(join(out, 'measure.json'));
