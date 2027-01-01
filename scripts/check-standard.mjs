// The automatic checks of the design standard (STANDARD.md). A page built on the kit must pass them
// before anyone reviews it, so a review only has to judge what a script cannot: U1, U4, Q1 and Q4.
//
// Usage:
//   node scripts/check-standard.mjs [dist-folder]
//     No dependency; runs with `npm run check:dist` and in CI.
//     1. The kit's stylesheets, and the styles of every template built on the kit, use only tokens for
//        spacing, corner radii and colours.
//     2. Every template has its page type in src/lib/kit-types.ts, and STANDARD.md's table agrees.
//     3. Every built kit page has its head (why, named reader), its findings where its type needs
//        them, a source line on each table, no dollar figure with more than two decimals, no sentence said
//        twice, no run of five words in three or more places, and no style typed into a tag. Pages of one section
//        agree on the side panel. Every kit page is covered by a claims table
//        (reviews/claims-tables/*.json) whose rows are on the page and cover every finding. A row may mark
//        a date the data sets (dataDates); that part must be the date in the copied tables the pages
//        were built from (src/data/bills/), digit for digit. A row marked live holds words made from the
//        daily tables: when they move it is printed and does not fail.
//        A page off the kit may have a table too; its rows are then held to it in the same way.
//        An outside document on a page (KDoc, marked data-k-doc with its file's path) keeps its own
//        figures and phrases; a guard compares its text with the file (docProblems: what it sees and what it does not).
//        A quotation (KQuote, marked data-k-quote with its document's address) keeps its own figures,
//        sentences and phrases inside its quoted words, the blockquote that opens the part, and nowhere
//        else: the source line under them is the page's own text and is checked (quotedWords).
//        Every built page, on the kit or not, is also held to what a screen reader and a voice command go by
//        (standard/access-rules.mjs): one id a page, regions and controls named apart, one current page in
//        a list, no heading level skipped.
//     --phrases also lists the runs of five words a page uses in two places (allowed; for the builder).
//   node scripts/check-standard.mjs --browser <folder with playwright-core> [--only <path>] [--all] [dist-folder]
//     Also opens kit pages in a browser, from the dist folder on disk, at 375 and 1366 px in the light
//     and the dark scheme, and with scripts off:
//     4. No sideways scroll (scrollWidth is no wider than the window, and no block scrolls on its own).
//     5. Corner radii are 4, 6, 8 or 10 px. Controls are 44 px high.
//     6. Paddings, gaps and vertical margins are steps of the spacing scale; a note sits one fixed gap
//        under what it explains, the same everywhere on the page.
//     7. Text contrast is at least 4.5:1 (3:1 for large text) in both schemes.
//     8. Every figure on the page is there with scripts off.
//     9. The footer's Back to top link is shown, and the floating one covers no link or control (TO_TOP),
//        also at 1600 px, where a wide window leaves the page's column with a margin of its own.
//     --only /scorecard/   checks the kit pages under one path. --all checks every kit page; without it,
//     up to three pages of each section and type are opened.
//     Parts inside data-k-legacy (not yet on the kit) are skipped by 5 to 7 and listed as owed.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTROL_PX, PAGE_TYPES, RADII_PX, SPACING_PX, claimsTableProblems, dataDatesOf, docProblems, hasSidePanel, isWidePage, pageProblems, siblingProblems, tokenProblems, typeMap, typeTable, repeatedPhrases } from './standard/rules.mjs';
import { accessProblems } from './standard/access-rules.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const take = (flag, hasValue) => {
  const i = args.indexOf(flag);
  if (i === -1) return null;
  const value = hasValue ? args[i + 1] : true;
  args.splice(i, hasValue ? 2 : 1);
  return value ?? null;
};
const toolsFolder = take('--browser', true);
const only = take('--only', true);
const all = take('--all', false);
const phrases = take('--phrases', false);
const dist = resolve(args[0] ?? join(root, 'dist'));
if (!existsSync(dist)) {
  console.error(`check-standard: ${dist} does not exist. Run: npm run build`);
  process.exit(1);
}

const problems = [];
const fail = (where, message) => problems.push(`${where}: ${message}`);
const walk = (dir, keep, out = []) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, keep, out);
    else if (keep(path)) out.push(path);
  }
  return out;
};
const rel = (p) => relative(root, p);

// 1. Tokens only, in the kit and in every template built on it. ------------------------------------
const kitStyles = [join(root, 'src/styles/kit.css')];
const templates = walk(join(root, 'src/pages'), (p) => p.endsWith('.astro') && !/\/_[^/]*$/.test(p));
const kitTemplates = templates.filter((p) => /components\/kit\/KPage\.astro/.test(readFileSync(p, 'utf8')));
for (const file of kitStyles) for (const p of tokenProblems(readFileSync(file, 'utf8'), rel(file))) problems.push(p);
for (const file of [...kitTemplates, ...walk(join(root, 'src/components/kit'), (p) => p.endsWith('.astro'))]) {
  const source = readFileSync(file, 'utf8');
  for (const m of source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)) for (const p of tokenProblems(m[1], rel(file))) problems.push(p);
  for (const m of source.matchAll(/^import\s+'([^']+\.css)';/gm)) {
    const css = resolve(dirname(file), m[1]);
    if (kitStyles.includes(css) || !existsSync(css)) continue;
    for (const p of tokenProblems(readFileSync(css, 'utf8'), rel(css))) problems.push(p);
  }
}

// 2. Every template has a type, and STANDARD.md says the same. ------------------------------------
const ids = templates.map((p) => relative(join(root, 'src/pages'), p).replace(/\.astro$/, '')).sort();
const map = typeMap(readFileSync(join(root, 'src/lib/kit-types.ts'), 'utf8'));
const standardPath = join(root, 'STANDARD.md');
const table = existsSync(standardPath) ? typeTable(readFileSync(standardPath, 'utf8')) : null;
if (!table) fail('STANDARD.md', 'missing');
for (const id of ids) {
  if (!map[id]) fail('src/lib/kit-types.ts', `template ${id} has no page type`);
  else if (!PAGE_TYPES.includes(map[id])) fail('src/lib/kit-types.ts', `template ${id}: "${map[id]}" is not a page type`);
  if (table && map[id] && table[id] !== map[id]) fail('STANDARD.md', `the type table gives ${id} as ${table[id] ?? 'nothing'}; src/lib/kit-types.ts says ${map[id]}`);
}
for (const id of Object.keys(map)) if (!ids.includes(id)) fail('src/lib/kit-types.ts', `names ${id}, which is not a template`);
if (table) for (const id of Object.keys(table)) if (!ids.includes(id)) fail('STANDARD.md', `the type table names ${id}, which is not a template`);

// 3. The built kit pages, as text. ----------------------------------------------------------------
// The pages are read one at a time: the site has thousands, and only the kit pages are kept (by address and type).
const pages = [];
// The claims tables: every factual statement of a kit page with its source, written by the builder.
const tablesDir = join(root, 'reviews/claims-tables');
const tables = (existsSync(tablesDir) ? readdirSync(tablesDir).filter((n) => n.endsWith('.json')).sort() : []).map((name) => {
  try {
    return { name, ...JSON.parse(readFileSync(join(tablesDir, name), 'utf8')), kept: [] };
  } catch (e) {
    fail(`reviews/claims-tables/${name}`, `is not valid JSON (${e.message})`);
    return { name, covers: [], pages: [], claims: [], kept: [] };
  }
});
// A table that names the page exactly speaks for it over one that covers it by a prefix ("/bills/*"), so a
// section's front page can keep its own table while one table covers every page under it.
const coveredBy = (url) => {
  const exact = tables.filter((t) => (t.covers ?? []).includes(url));
  return exact.length > 0 ? exact : tables.filter((t) => (t.covers ?? []).some((c) => c.endsWith('*') && url.startsWith(c.slice(0, -1))));
};
// One file holds a kit page's markup and is not a page of the site: the standalone copy of Schedule
// Designer, a download made from that tool's page (scripts/standalone.mjs). It has no menu and no
// footer, and scripts/check-dist.mjs holds it to its own rules.
const STANDALONE = '/tools/schedule-designer/clinx-schedule-designer.html';
for (const file of walk(dist, (p) => p.endsWith('.html')).sort()) {
  const html = readFileSync(file, 'utf8');
  const type = /data-k-type="([^"]*)"/.exec(html)?.[1];
  const url = '/' + relative(dist, file).replace(/index\.html$/, '');
  if (url === STANDALONE) continue;
  // Every page of the site, on the kit or not: what a screen reader and a voice command go by.
  for (const message of accessProblems(html)) fail(url, message);
  if (type === undefined) {
    // A page off the kit needs no table. Where one covers it, its rows are held to the page as a kit page's are.
    const own = coveredBy(url);
    if (own.length > 1) fail(url, `covered by more than one claims table (${own.map((t) => t.name).join(', ')})`);
    for (const t of own) if ((t.pages ?? []).includes(url)) t.kept.push({ url, html });
    continue;
  }
  pages.push({ url, type, side: hasSidePanel(html), wide: isWidePage(html) });
  // The bar of parts: read from the sections, read from the side panel, and kept off the page with its own bar.
  const bar = { '/search/': true, '/methods/': false, '/ai/policy/': false }[url];
  if (bar !== undefined && html.includes('data-k-part="parts"') !== bar) fail(url, bar ? 'the bar of parts is missing (KParts)' : 'has its own sticky bar, so it takes no bar of parts');
  for (const message of pageProblems(html)) fail(url, message);
  // An outside document is held to its file: the two rules it is spared apply to the file's own words only.
  for (const message of docProblems(html, (file) => (existsSync(join(root, file)) ? readFileSync(join(root, file), 'utf8') : null))) fail(url, message);
  const mine = coveredBy(url);
  if (mine.length === 0) fail(url, 'no claims table covers this page; list its factual statements and their sources in reviews/claims-tables/ (STANDARD.md, "The claims table")');
  if (mine.length > 1) fail(url, `covered by more than one claims table (${mine.map((t) => t.name).join(', ')})`);
  for (const t of mine) if ((t.pages ?? []).includes(url)) t.kept.push({ url, html });
  // For the reviewer of Q4: words the page uses in more than one place. A list to read, not a fault.
  if (phrases) for (const phrase of repeatedPhrases(html)) console.log(`check-standard: ${url} uses "${phrase} ..." in more than one place`);
}
for (const message of siblingProblems(pages)) problems.push(message);
// The dates a claim may take from the data (a row's dataDates): read from the tables the pages were built from.
const retrievedOf = (file) => {
  try {
    return JSON.parse(readFileSync(join(root, file), 'utf8')).retrieved;
  } catch {
    return undefined;
  }
};
const dates = dataDatesOf({ bills: retrievedOf('src/data/bills/340b-bills.json'), calendar: retrievedOf('src/data/bills/340b-events.json') });
for (const t of tables) {
  const where = `reviews/claims-tables/${t.name}`;
  if (!Array.isArray(t.pages) || t.pages.length === 0) fail(where, 'names no page ("pages": the built pages its rows are checked against)');
  for (const url of t.pages ?? []) if (!t.kept.some((p) => p.url === url)) fail(where, `names ${url}, which is not a built page it covers`);
  const moved = [];
  for (const message of claimsTableProblems(t, t.kept, dates, moved)) fail(where, message);
  for (const message of moved) console.log(`check-standard: moved with the data, ${where}: ${message}`);
}
if (pages.length === 0) fail('dist', 'holds no kit page; the reference pages under /preview/standard/ should be there');

// 4 to 8. In a browser. ----------------------------------------------------------------------------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.csv': 'text/csv', '.txt': 'text/plain', '.xml': 'application/xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

// Runs in the page. Returns what breaks rules 4 to 7, and the text of the page for rule 8.
const MEASURE = ({ spacing, radii, control }) => {
  const doc = document.documentElement;
  const kit = document.querySelector('[data-k-type]');
  const out = { wide: null, scrollers: [], radii: [], controls: [], spacing: [], notes: [], contrast: [], legacy: [], text: '' };
  if (!kit) return out;
  const sel = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : '');
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.height > 0 && r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const inLegacy = (el) => !!el.closest('[data-k-legacy]');
  const near = (v, list) => list.some((x) => Math.abs(v - x) <= 0.51);
  const add = (list, item) => list.length < 12 && list.push(item);
  out.legacy = [...new Set([...kit.querySelectorAll('[data-k-legacy]')].map((el) => el.getAttribute('data-k-legacy') || sel(el)))];

  if (doc.scrollWidth > innerWidth) {
    const culprit = [...kit.querySelectorAll('*')].find((el) => visible(el) && el.getBoundingClientRect().right > innerWidth + 1);
    out.wide = { scrollWidth: doc.scrollWidth, window: innerWidth, first: culprit ? sel(culprit) : '' };
  }

  for (const el of kit.querySelectorAll('*')) {
    // Text kept for screen readers only (.visually-hidden) takes no room on the page.
    if (el.closest('svg') || el.closest('.visually-hidden') || !visible(el)) continue;
    const s = getComputedStyle(el);
    if (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1) add(out.scrollers, `${sel(el)} scrolls sideways on its own (${el.scrollWidth} px of content in ${el.clientWidth} px)`);
    if (inLegacy(el)) continue;
    for (const corner of ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius']) {
      const first = s[corner].split(' ')[0];
      const v = parseFloat(first);
      if (first.endsWith('%') ? v !== 0 : !near(v, radii)) {
        add(out.radii, `${sel(el)} has a ${s[corner]} corner`);
        break;
      }
    }
    for (const prop of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'rowGap', 'columnGap', 'marginTop', 'marginBottom']) {
      if (el.classList.contains('wrap') && /^padding(Left|Right)$/.test(prop)) continue; // the page gutter, a token of its own
      const raw = s[prop];
      if (raw === 'normal' || raw === 'auto') continue;
      const v = parseFloat(raw);
      if (!Number.isFinite(v) || near(Math.abs(v), spacing)) continue;
      add(out.spacing, `${sel(el)} has ${prop} ${raw}`);
    }
  }

  for (const el of kit.querySelectorAll('[data-k-control], .btn, input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), select, button')) {
    if (inLegacy(el) || !visible(el)) continue;
    const h = el.getBoundingClientRect().height;
    if (Math.abs(h - control) > 0.51) add(out.controls, `${sel(el)} is ${Math.round(h * 10) / 10} px high`);
  }

  const noteGaps = [];
  for (const note of kit.querySelectorAll('[data-k-note]')) {
    if (inLegacy(note) || !visible(note)) continue;
    let above = note.previousElementSibling;
    while (above && !visible(above)) above = above.previousElementSibling;
    if (!above) continue;
    noteGaps.push({ gap: Math.round((note.getBoundingClientRect().top - above.getBoundingClientRect().bottom) * 10) / 10, el: sel(above) });
  }
  const gaps = [...new Set(noteGaps.map((n) => n.gap))];
  if (gaps.length > 1) out.notes.push(`notes sit ${gaps.join(', ')} px under what they explain; they sit one gap under it everywhere (${noteGaps.find((n) => n.gap !== noteGaps[0].gap).el})`);
  else if (gaps.length === 1 && !near(gaps[0], spacing.filter((x) => x > 0))) out.notes.push(`notes sit ${gaps[0]} px under what they explain, which is not a step of the scale`);

  // A computed colour may be rgb() or, from color-mix(), color(srgb ...) in fractions: the canvas reads either as 0 to 255.
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  pen.canvas.width = pen.canvas.height = 1;
  const rgba = (c) => {
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = c;
    pen.fillRect(0, 0, 1, 1);
    const d = pen.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const lum = (c) => {
    const m = rgba(c);
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]);
  };
  const bgOf = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const b = getComputedStyle(e).backgroundColor;
      if (rgba(b)[3] > 0.5) return b;
    }
    return 'rgb(255, 255, 255)';
  };
  for (const el of kit.querySelectorAll('p, li, td, th, span, a, h1, h2, h3, h4, small, figcaption, dd, dt, label, strong, b, blockquote, time, input')) {
    if (inLegacy(el) || el.closest('svg') || !visible(el)) continue;
    if (el.tagName !== 'INPUT' && ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const s = getComputedStyle(el);
    const a = lum(s.color);
    const b = lum(bgOf(el));
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && Number(s.fontWeight) >= 700);
    if (ratio < (big ? 3 : 4.5)) add(out.contrast, `${sel(el)} "${(el.textContent || el.placeholder || '').trim().slice(0, 30)}" has contrast ${Math.round(ratio * 100) / 100}:1`);
  }

  // The text, without the status line of a filter (it counts what a script narrowed, and is not content),
  // what a search box draws from what is typed in it (its results, examples and messages), and the
  // working surface of a tool, which a script draws from what a person puts into it. A table's sort menu on a phone
  // is drawn by a script too and only repeats the column headings.
  const copy = kit.cloneNode(true);
  copy.querySelectorAll('[data-k-count], [data-k-search="page"] > [data-k-search-out], [data-k-part="tool"], .k-table-sort, script, style').forEach((el) => el.remove());
  out.text = copy.textContent;
  return out;
};

// 9. The way back to the top never covers the page: the footer's link is shown, and where the floating
// button shows, no link or control of the page is under it at any point of a scroll down the page.
// With scripts off nothing moves the button and no frame callback runs, so the scroll is not waited on (wait false).
const TO_TOP = async (wait) => {
  const out = [];
  const foot = document.querySelector('.foot-top');
  if (!foot || foot.offsetParent === null) out.push("the footer's Back to top link is not shown");
  const button = document.querySelector('.to-top');
  if (!button) return out;
  const controls = [...document.querySelectorAll('a[href], button, input, select, textarea, summary')].filter((el) => el !== button && !button.contains(el));
  const height = document.documentElement.scrollHeight;
  const step = Math.max(40, Math.ceil(height / 80));
  for (let y = 0; y < height && out.length < 3; y += step) {
    window.scrollTo(0, y);
    if (wait) await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const style = getComputedStyle(button);
    if (style.display === 'none' || style.visibility !== 'visible') continue;
    const b = button.getBoundingClientRect();
    const under = controls.find((el) => [...el.getClientRects()].some((r) => r.width > 0 && r.right > b.left && r.left < b.right && r.bottom > b.top && r.top < b.bottom));
    if (under) out.push(`the floating Back to top button covers "${(under.textContent ?? '').trim().slice(0, 40)}" at scroll ${y}`);
  }
  window.scrollTo(0, 0);
  return out;
};

// The rows that open are opened first, so what they hold is measured too.
const OPEN = () => document.querySelectorAll('details.k-fold').forEach((d) => (d.open = true));

if (toolsFolder) {
  const { chromium } = createRequire(join(resolve(toolsFolder), 'package.json'))('playwright-core');
  const program = () => {
    if (process.env.CHROMIUM) return process.env.CHROMIUM;
    const cache = join(homedir(), 'Library/Caches/ms-playwright');
    const shell = readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
    if (!shell) throw new Error('No Chromium headless shell found in ' + cache + '. Set CHROMIUM to a browser program.');
    const folder = join(cache, shell);
    const sub = readdirSync(folder).find((d) => d.startsWith('chrome-'));
    return join(folder, sub, 'headless_shell');
  };
  // The pages to open: all of them, those under one path, or up to three of each section and type.
  let chosen = only ? pages.filter((p) => p.url.startsWith(only)) : pages;
  if (!all && !only) {
    const groups = new Map();
    for (const p of chosen) {
      const key = `${p.url.split('/')[1] ?? ''}|${p.type}`;
      groups.set(key, [...(groups.get(key) ?? []), p]);
    }
    chosen = [...groups.values()].flatMap((g) => (g[0].url.startsWith('/preview/standard/') ? g : g.slice(0, 3)));
  }
  if (only && chosen.length === 0) fail(only, 'no kit page is built under this path');

  // The built site, served from disk to this machine only.
  const server = createServer((req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = join(dist, path);
    if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) {
      res.writeHead(404).end('Not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: program() });
  const owed = new Set();
  const numbers = (s) => new Set(s.match(/\$?\d[\d,]*(\.\d+)?%?/g) ?? []);
  try {
    for (const p of chosen) {
      let textWithScripts = '';
      for (const width of [1366, 375]) {
        for (const scheme of ['light', 'dark']) {
          const context = await browser.newContext({ viewport: { width, height: width === 375 ? 812 : 900 }, deviceScaleFactor: 1 });
          if (scheme === 'dark') await context.addInitScript(() => localStorage.setItem('clinx-theme', 'dark'));
          const page = await context.newPage();
          const errors = [];
          page.on('pageerror', (e) => errors.push(String(e)));
          page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
          await page.goto(base + p.url, { waitUntil: 'networkidle' });
          await page.evaluate(OPEN);
          const m = await page.evaluate(MEASURE, { spacing: SPACING_PX, radii: RADII_PX, control: CONTROL_PX });
          const where = `${p.url} at ${width} px, ${scheme}`;
          if (m.wide) fail(where, `scrolls sideways: the page is ${m.wide.scrollWidth} px wide in a ${m.wide.window} px window (${m.wide.first})`);
          for (const message of [...m.scrollers, ...m.contrast]) fail(where, message);
          if (scheme === 'light') {
            for (const message of [...m.radii, ...m.controls, ...m.spacing, ...m.notes, ...(await page.evaluate(TO_TOP, true))]) fail(where, message);
            for (const message of errors) fail(where, `the browser reports an error: ${message.slice(0, 160)}`);
          }
          m.legacy.forEach((name) => owed.add(name));
          if (width === 1366 && scheme === 'light') textWithScripts = m.text;
          await context.close();
        }
      }
      // A wide window, light only: just the floating Back to top button, which sits by the window's edge.
      {
        const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
        const page = await context.newPage();
        await page.goto(base + p.url, { waitUntil: 'networkidle' });
        for (const message of await page.evaluate(TO_TOP, true)) fail(`${p.url} at 1600 px, light`, message);
        await context.close();
      }
      const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, javaScriptEnabled: false });
      const page = await context.newPage();
      await page.goto(base + p.url, { waitUntil: 'load' });
      await page.evaluate(OPEN);
      const m = await page.evaluate(MEASURE, { spacing: SPACING_PX, radii: RADII_PX, control: CONTROL_PX });
      for (const message of await page.evaluate(TO_TOP, false)) fail(`${p.url} with scripts off`, message);
      await context.close();
      const off = numbers(m.text);
      const missing = [...numbers(textWithScripts)].filter((n) => !off.has(n));
      if (missing.length > 0) fail(p.url, `with scripts off these figures are missing: ${missing.slice(0, 8).join(', ')}`);
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (problems.length === 0) console.log(`check-standard: in a browser, ${chosen.length} kit page(s) at 375 and 1366 px, light and dark, at 1600 px for the Back to top button, and with scripts off.${owed.size > 0 ? ` Not yet on the kit, skipped: ${[...owed].join(', ')}.` : ''}`);
}

if (problems.length > 0) {
  console.error(`check-standard: ${problems.length} problem(s).`);
  for (const p of problems) console.error('  ' + p);
  process.exit(1);
}
console.log(`check-standard: ${pages.length} kit page(s) from ${kitTemplates.length} template(s), ${ids.length} templates typed${toolsFolder ? ', text and browser' : ', text'}. All checks pass.`);
