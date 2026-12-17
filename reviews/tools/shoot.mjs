// Before-and-after pictures of six sample pages, for a change to stylesheets, components or layouts. It serves
// two built sites, opens each sample page in both at 1366 and 375 px wide, in light and dark, and saves full-page
// screenshots side by side in one folder: <page>_<view>_before.png and <page>_<view>_after.png. It judges
// nothing; a person looks at the pictures. Keep them outside the repository.
//
//   node reviews/tools/shoot.mjs --before <dist> --after <dist> --out <folder> [--pages /,/registry/]
//
// The site as last published is built by scripts/deploy/build-published.sh. Needs playwright-core and a
// Chromium: set PLAYWRIGHT_CORE to the package folder (scripts/brand/tools has one) and CHROMIUM to a binary
// if playwright's own is not installed.
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, normalize, resolve } from 'node:path';

export const SAMPLES = ['/', '/registry/', '/scorecard/mn/', '/health-centers/', '/writing/whose-pharmacies/', '/tools/file-check/'];
const VIEWS = [[1366, 'light'], [1366, 'dark'], [375, 'light'], [375, 'dark']];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };

/** A static server of a build folder on a free local port. */
function serve(dir) {
  const root = resolve(dir);
  const server = createServer((req, res) => {
    let file = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!file.startsWith(root)) return res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}

const argv = process.argv.slice(2);
const opt = (n, f) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : f; };
const before = opt('--before'), after = opt('--after'), out = opt('--out');
if (!before || !after || !out) { console.error('usage: node reviews/tools/shoot.mjs --before <dist> --after <dist> --out <folder> [--pages /,/registry/]'); process.exit(2); }
const pages = opt('--pages', SAMPLES.join(',')).split(',');
mkdirSync(out, { recursive: true });
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');
const browser = await pw.chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const sites = { before: await serve(before), after: await serve(after) };
try {
  for (const route of pages) for (const [width, colorScheme] of VIEWS) for (const [phase, site] of Object.entries(sites)) {
    const ctx = await browser.newContext({ viewport: { width, height: width === 375 ? 812 : 768 }, colorScheme, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(site.url + route, { waitUntil: 'networkidle' });
    const file = join(out, `${route.replace(/^\/|\/$/g, '').replace(/\//g, '_') || 'home'}_${width}-${colorScheme}_${phase}.png`);
    await page.screenshot({ path: file, fullPage: true, animations: 'disabled' });
    await ctx.close();
  }
  console.log(`shoot: ${pages.length * VIEWS.length * 2} pictures in ${out}`);
} finally {
  await browser.close();
  sites.before.close();
  sites.after.close();
}
