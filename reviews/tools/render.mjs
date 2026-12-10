// The render comparison for the review gate's carry-forward (scripts/check-page-reviews.mjs, RENDER_VIEWS;
// reviews/README.md, "Restyled pages and carries within a change").
//
// It serves two builds of the site, opens each page of a unit from both in the four views the page review shoots
// (1366 and 375 px wide, light and dark), and records for each view:
//   elements  how many elements the page has (body and everything in it);
//   rules     the sha256 of every element's tag and computed style, less the properties that follow the size of
//             the text (width, height, block and inline size, top, right, bottom, left, insets, transform and
//             perspective origins, and grid tracks, which read as the sizes they resolved to): the page's style
//             rules as applied;
//   styles    the same with every property;
//   boxes     the sha256 of every element's box (position and size, to a tenth of a pixel);
//   png       the sha256 of the full-page screenshot, with animations held at their start;
//   scroll    the page's width as scrolled (document.documentElement.scrollWidth).
// It also records the sha256 of the stylesheets the pages link to in the change's build (sheets), which the gate
// recomputes. The gate checks the result as the carry records it (carry.render); it never runs this file.
//
// Needs playwright-core and a Chromium: set PLAYWRIGHT_CORE to the package folder if it is not installed here, and
// CHROMIUM to a Chromium or headless shell binary if playwright's own is not installed.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, normalize, resolve } from 'node:path';
import { RENDER_MAX_PAGES, RENDER_VIEWS, sheetsDigest } from '../../scripts/check-page-reviews.mjs';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain', '.csv': 'text/csv', '.ics': 'text/calendar' };
const SIZE_PROPS = new Set(['width', 'height', 'inline-size', 'block-size', 'top', 'right', 'bottom', 'left', 'inset-block-start', 'inset-block-end', 'inset-inline-start', 'inset-inline-end', 'transform-origin', 'perspective-origin', 'grid-template-rows', 'grid-template-columns']);
const sha = (x) => 'sha256:' + createHash('sha256').update(x).digest('hex');

/** A static server of a build folder on a free local port: { url, close }. */
function serve(dir) {
  const root = resolve(dir);
  const server = createServer((req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = normalize(join(root, path));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((done) => server.close(done)) })));
}

/** The route a built page is served at. */
const routeOf = (file) => '/' + file.replace(/(^|\/)index\.html$/, '$1');

async function shoot(browser, url, view) {
  const [w, scheme] = view.split('-');
  const width = Number(w);
  const ctx = await browser.newContext({ viewport: { width, height: width === 375 ? 812 : 768 }, colorScheme: scheme, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  try {
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 0; }));
    const png = await page.screenshot({ fullPage: true, animations: 'disabled' });
    const rows = await page.evaluate((size) => {
      const skip = new Set(size);
      const out = { all: [], rules: [], boxes: [], scroll: document.documentElement.scrollWidth };
      for (const el of document.querySelectorAll('body, body *')) {
        const cs = getComputedStyle(el);
        let all = el.tagName + '|';
        let rules = el.tagName + '|';
        for (let i = 0; i < cs.length; i++) {
          const kv = `${cs[i]}:${cs.getPropertyValue(cs[i])};`;
          all += kv;
          if (!skip.has(cs[i])) rules += kv;
        }
        const r = el.getBoundingClientRect();
        out.all.push(all);
        out.rules.push(rules);
        out.boxes.push(`${el.tagName}|${Math.round(r.left * 10)},${Math.round((r.top + scrollY) * 10)},${Math.round(r.width * 10)},${Math.round(r.height * 10)}`);
      }
      return out;
    }, [...SIZE_PROPS]);
    return { elements: rows.all.length, rules: sha(rows.rules.join('\n')), styles: sha(rows.all.join('\n')), boxes: sha(rows.boxes.join('\n')), png: sha(png), scroll: rows.scroll };
  } finally { await ctx.close(); }
}

/** Renders every page (built HTML file) from both builds in every view: { pages } as carry.render holds them. */
export async function renderPages({ baseDist, headDist, files }) {
  const html = files.filter((f) => /\.html$/i.test(f)).sort();
  if (html.length > RENDER_MAX_PAGES) throw new Error(`${html.length} pages: more than the ${RENDER_MAX_PAGES} the render comparison covers`);
  const require = createRequire(import.meta.url);
  const pw = require(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');
  const browser = await pw.chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const [a, b] = await Promise.all([serve(baseDist), serve(headDist)]);
  try {
    const pages = [];
    for (const file of html) {
      const views = [];
      for (const view of RENDER_VIEWS) views.push({ view, base: await shoot(browser, a.url + routeOf(file), view), head: await shoot(browser, b.url + routeOf(file), view) });
      pages.push({ file, views });
    }
    return pages;
  } finally {
    await browser.close();
    await a.close();
    await b.close();
  }
}

/** The render comparison for one unit in a mode ("same" or "layout"), as carry.render holds it. */
export async function renderCompare({ baseDist, headDist, files, mode }) {
  return { mode, views: RENDER_VIEWS, sheets: sheetsDigest(headDist, files), pages: await renderPages({ baseDist, headDist, files }) };
}
