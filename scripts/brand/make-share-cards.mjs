// Draws every share card: the picture a link to a page of clinx.org shows when it is shared.
//
// In plain words: it opens scripts/brand/share-cards.html once for each card listed in
// scripts/brand/share-cards.json, fills in that card's words and the figures read from the
// repository by scripts/brand/share-proof.mjs, and saves a 1200 by 630 picture to
// public/brand/share/<id>.png. It also writes scripts/brand/share-drawn.json, the figures those
// pictures were drawn from. A test fails when the data has moved on and the pictures have not.
// The pictures are kept in the repository, so a visitor and the site's build never need this
// script. Run it when a card's words or the look change. When only the figures move, the daily
// bills refresh (.github/workflows/bills-refresh.yml) runs it and keeps the new pictures.
//
// What it needs, none of which is part of the site's own packages:
//   1. Node 22 or newer, and `npm ci` run once in this repository (the cards load the two typefaces from node_modules).
//   2. A folder where the npm package "playwright-core" is installed. Give it as the first argument.
//      scripts/brand/tools holds a locked copy: `npm ci --ignore-scripts --prefix scripts/brand/tools`.
//   3. A Chromium "headless shell" browser from Playwright, which Playwright keeps under
//      ~/Library/Caches/ms-playwright on a Mac. To use another browser, set CHROMIUM to its program.
//      On Linux the script uses the one Playwright installed:
//      `node scripts/brand/tools/node_modules/playwright-core/cli.js install --with-deps --only-shell chromium`.
//   4. Optionally ImageMagick (`magick`): when it is there, each picture is reduced to 256 colours,
//      which makes the file much smaller and looks the same on these flat drawings.
//
// Usage:
//   node scripts/brand/make-share-cards.mjs <folder with playwright-core> [card id ...]
//
// It makes no network request. Look at every picture it writes before you commit it.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import { panels } from './share-proof.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = resolve(here, '../../public/brand/share');
const list = JSON.parse(readFileSync(join(here, 'share-cards.json'), 'utf8'));
const drawn = panels();
for (const card of list.cards) if (!drawn[card.id]) throw new Error(`No figures for the ${card.id} card`);
const [toolsFolder, ...only] = process.argv.slice(2);
if (!toolsFolder) {
  console.error('Give the folder where playwright-core is installed. See the top of this file.');
  process.exit(1);
}
const { chromium } = createRequire(join(resolve(toolsFolder), 'package.json'))('playwright-core');

function browserProgram() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  // Elsewhere (the Linux machine of the bills refresh), Playwright finds the browser it installed itself.
  if (process.platform !== 'darwin') return undefined;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  const shell = readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
  if (!shell) throw new Error('No Chromium headless shell found in ' + cache + '. Set CHROMIUM to a browser program.');
  const inner = readdirSync(join(cache, shell)).find((d) => d.startsWith('chrome'));
  return join(cache, shell, inner, 'headless_shell');
}

/** The maps the cards draw, from the same code the pages are built with: the home page's outlines and dots, and the shades and key of the map that opens /your-role/. */
async function siteMaps() {
  const site = resolve(here, '../..');
  process.chdir(site);
  const vite = await createServer({ root: site, configFile: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null, ws: false } });
  try {
    const { sitesSvg } = await vite.ssrLoadModule('/src/lib/home-pictures.ts');
    const { SHAPE_FRAME, STATE_SHAPES } = await vite.ssrLoadModule('/src/lib/state-shapes.ts');
    const { MAPS } = await vite.ssrLoadModule('/src/lib/your-role-map.ts');
    const { ROLES } = await vite.ssrLoadModule('/src/lib/your-role.ts');
    const first = MAPS[ROLES[0].slug];
    const shades = { q: first.q, key: first.key, at: Object.fromEntries(Object.keys(STATE_SHAPES).sort().map((code) => [code, first.at(code).tone])) };
    return { frame: SHAPE_FRAME, states: Object.entries(STATE_SHAPES).map(([code, s]) => [code, s.d]), dots: sitesSvg(), shades };
  } finally {
    await vite.close();
  }
}
const MAPPED = ['map', 'shades'];
const map = only.length === 0 || only.some((id) => MAPPED.includes(drawn[id]?.kind)) ? await siteMaps() : undefined;

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: browserProgram(), args: ['--no-sandbox', '--disable-dev-shm-usage', '--allow-file-access-from-files'] });
try {
  for (const card of list.cards) {
    if (only.length > 0 && !only.includes(card.id)) continue;
    // A fresh page for each card, so the card handed in is the one the page draws.
    const page = await browser.newPage({ viewport: { width: list.width, height: list.height }, deviceScaleFactor: 1 });
    await page.addInitScript((c) => { window.CARD = c; }, { ...card, panel: drawn[card.id], map: MAPPED.includes(drawn[card.id].kind) ? map : undefined, where: card.id === 'home' ? 'clinx.org' : `clinx.org${card.paths[0]}` });
    await page.goto(pathToFileURL(join(here, 'share-cards.html')).href, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const file = join(out, `${card.id}.png`);
    await page.screenshot({ path: file, type: 'png' });
    await page.close();
    try {
      execFileSync('magick', [file, '-colors', '256', '-define', 'png:compression-level=9', '-strip', `PNG8:${file}`]);
    } catch {
      // No ImageMagick: the full-colour picture stays as it is.
    }
    console.log(`${card.id}.png ${(statSync(file).size / 1024).toFixed(0)} KB`);
  }
  if (only.length === 0) writeFileSync(join(here, 'share-drawn.json'), `${JSON.stringify({ cards: drawn, shades: map.shades }, null, 2)}\n`);
} finally {
  await browser.close();
}
