// Table headers keep one type on every table: small, weight 600, muted. A table that can be sorted
// adds sort buttons and space, and never its own header type.
//
// Usage:
//   node scripts/check-table-head.mjs [dist-folder]
//     Reads the stylesheets of two built pages, one whose tables cannot be sorted (/health-centers/medicare-medicaid/)
//     and one with a table that can (/scorecard/mn/). No dependency. Runs with `npm run check:dist`.
//   node scripts/check-table-head.mjs --browser <folder with playwright-core> [dist-folder]
//     Also opens both pages in a browser, in the light and the dark scheme, and compares what the
//     browser computes for each header cell with the tokens. Pages come from the dist folder on disk;
//     no connection is made. The browser is found as in scripts/brand/make-share-cards.mjs:
//     a Chromium headless shell in ~/Library/Caches/ms-playwright, or the program named in CHROMIUM.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
let toolsFolder = null;
if (args[0] === '--browser') {
  toolsFolder = args[1];
  args.splice(0, 2);
  if (!toolsFolder) {
    console.error('check-table-head: give the folder where playwright-core is installed after --browser.');
    process.exit(1);
  }
}
const dist = resolve(args[0] ?? join(root, 'dist'));
if (!existsSync(dist)) {
  console.error(`check-table-head: ${dist} does not exist. Run: npm run build`);
  process.exit(1);
}

const PAGES = [
  { url: '/health-centers/medicare-medicaid/', sortable: false },
  { url: '/scorecard/mn/', sortable: true },
];
// The header type, as the shared stylesheet must state it and as the tokens name it.
const TYPE = { color: 'var(--muted)', 'font-weight': '600', 'font-size': 'var(--text-xs)' };
const problems = [];
const fail = (where, message) => problems.push(`${where}: ${message}`);

// Every style rule of a stylesheet, with rules inside @media and the like included.
function rulesOf(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  function block(from, to, inside) {
    let i = from;
    while (i < to) {
      const open = text.indexOf('{', i);
      if (open === -1 || open >= to) break;
      const semi = text.lastIndexOf(';', open);
      const prelude = text.slice(Math.max(i, semi > i ? semi + 1 : i), open).trim();
      let depth = 1;
      let close = open + 1;
      while (close < to && depth > 0) {
        if (text[close] === '{') depth += 1;
        else if (text[close] === '}') depth -= 1;
        close += 1;
      }
      const body = text.slice(open + 1, close - 1);
      if (prelude.startsWith('@')) {
        if (/^@(media|supports|layer|container)\b/.test(prelude)) block(open + 1, close - 1, prelude);
      } else {
        const declarations = {};
        for (const part of body.split(';')) {
          const colon = part.indexOf(':');
          if (colon > 0) declarations[part.slice(0, colon).trim().toLowerCase()] = part.slice(colon + 1).trim();
        }
        rules.push({ selectors: prelude.split(',').map((s) => s.trim().replace(/\s+/g, ' ')), declarations, inside });
      }
      i = close;
    }
  }
  block(0, text.length, '');
  return rules;
}

const pageHtml = {};
for (const page of PAGES) {
  const file = join(dist, page.url, 'index.html');
  if (!existsSync(file)) {
    fail(page.url, 'the page is missing from the build');
    continue;
  }
  const html = readFileSync(file, 'utf8');
  pageHtml[page.url] = html;
  // A table can be sorted when it says so (data-sortable), or, for a kit table (KTable), when a header
  // cell carries a sort (data-k-sort).
  const tables = html.match(/<table\b[\s\S]*?<\/table>/g) ?? [];
  const sortable = tables.filter((t) => /^<table\b[^>]*\sdata-sortable\b/.test(t) || /<th\b[^>]*\sdata-k-sort\b/.test(t)).length;
  if (page.sortable && sortable === 0) fail(page.url, 'no table that can be sorted is on the page, so the check has nothing to compare');
  if (!page.sortable && (tables.length === 0 || sortable > 0)) fail(page.url, 'the page should hold tables, none of which can be sorted');

  const sheets = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].map((m) => /href="([^"]+)"/.exec(m[0])?.[1]).filter(Boolean);
  let css = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
  for (const href of sheets) {
    const sheet = join(dist, href.split('?')[0]);
    if (existsSync(sheet)) css += '\n' + readFileSync(sheet, 'utf8');
    else fail(page.url, `the stylesheet ${href} is missing from the build`);
  }
  const rules = rulesOf(css);
  // 1. The plain rule for a header cell states the whole type.
  const plain = Object.assign({}, ...rules.filter((r) => !r.inside && r.selectors.includes('thead th')).map((r) => r.declarations));
  for (const [property, value] of Object.entries(TYPE)) {
    if (plain[property] !== value) fail(page.url, `the rule "thead th" must say ${property}: ${value}; it says ${plain[property] ?? 'nothing'}`);
  }
  // 2. No rule gives the header cells of some tables a type of their own.
  for (const rule of rules) {
    for (const selector of rule.selectors) {
      if (selector === 'thead th' || !/thead th(?![\w-])[^ >+~]*$/.test(selector)) continue;
      for (const property of ['color', 'font-weight', 'font-size', 'font']) {
        const value = rule.declarations[property];
        if (value !== undefined && value !== TYPE[property]) {
          fail(page.url, `"${selector}" sets ${property}: ${value} on header cells; the header type belongs to "thead th" alone`);
        }
      }
    }
  }
}

// 3. What a browser computes, when a browser is given.
if (toolsFolder) {
  const { chromium } = createRequire(join(resolve(toolsFolder), 'package.json'))('playwright-core');
  const program = () => {
    if (process.env.CHROMIUM) return process.env.CHROMIUM;
    const cache = join(homedir(), 'Library/Caches/ms-playwright');
    const shell = readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
    if (!shell) throw new Error('No Chromium headless shell found in ' + cache + '. Set CHROMIUM to a browser program.');
    return join(cache, shell, readdirSync(join(cache, shell)).find((d) => d.startsWith('chrome')), 'headless_shell');
  };
  const KINDS = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
  const HOST = 'http://clinx.check';
  const browser = await chromium.launch({ executablePath: program() });
  try {
    const seen = {};
    for (const scheme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, offline: false });
      // The pages open in light; dark is the reader's own choice, kept under this name (public/theme.js).
      if (scheme === 'dark') await context.addInitScript(() => localStorage.setItem('clinx-theme', 'dark'));
      // Every address is answered from the dist folder; anything else is refused.
      await context.route('**/*', (route) => {
        const address = new URL(route.request().url());
        let file = join(dist, decodeURIComponent(address.pathname));
        if (address.origin !== HOST || !file.startsWith(dist)) return route.abort();
        if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
        if (!existsSync(file)) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ status: 200, contentType: KINDS[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
      });
      for (const page of PAGES) {
        const tab = await context.newPage();
        await tab.goto(HOST + page.url, { waitUntil: 'load' });
        await tab.waitForTimeout(300);
        const got = await tab.evaluate(() => {
          const probe = document.createElement('span');
          probe.style.cssText = 'position:absolute;color:var(--muted);font-size:var(--text-xs)';
          document.body.append(probe);
          const token = { color: getComputedStyle(probe).color, 'font-size': getComputedStyle(probe).fontSize, 'font-weight': '600' };
          probe.remove();
          const cells = [];
          for (const table of document.querySelectorAll('table')) {
            const th = [...table.querySelectorAll('thead th')].find((cell) => cell.getBoundingClientRect().width > 0);
            if (!th) continue;
            const style = getComputedStyle(th);
            cells.push({ sortable: table.hasAttribute('data-sortable') || table.querySelector('th[data-k-sort]') !== null, words: th.textContent.trim().slice(0, 30), color: style.color, 'font-size': style.fontSize, 'font-weight': style.fontWeight });
          }
          return { token, cells };
        });
        const where = `${page.url} (${scheme})`;
        if (got.cells.length === 0) fail(where, 'no header cell is shown');
        if (page.sortable && !got.cells.some((c) => c.sortable)) fail(where, 'no header cell of a table that can be sorted is shown');
        for (const cell of got.cells) {
          for (const property of Object.keys(TYPE)) {
            if (cell[property] !== got.token[property]) {
              fail(where, `the header "${cell.words}" of a table that ${cell.sortable ? 'can' : 'cannot'} be sorted has ${property} ${cell[property]}; the token gives ${got.token[property]}`);
            }
          }
        }
        (seen[scheme] ??= []).push(...got.cells.map((c) => `${c.color} ${c['font-size']} ${c['font-weight']}`));
        await tab.close();
      }
      await context.close();
      if (new Set(seen[scheme]).size > 1) fail(`(${scheme})`, `header cells differ between tables: ${[...new Set(seen[scheme])].join(' | ')}`);
    }
    if (problems.length === 0) console.log(`check-table-head: in a browser, light ${seen.light[0]}, dark ${seen.dark[0]}, on ${seen.light.length} tables of ${PAGES.length} pages.`);
  } finally {
    await browser.close();
  }
}

if (problems.length > 0) {
  for (const p of problems.slice(0, 40)) console.error(`check-table-head: ${p}`);
  console.error(`check-table-head: FAILED with ${problems.length} problem(s).`);
  process.exit(1);
}
console.log(`check-table-head: header cells keep one type on tables that can and cannot be sorted (${PAGES.map((p) => p.url).join(', ')})${toolsFolder ? ', stylesheets and browser' : ', stylesheets'}. All checks pass.`);
