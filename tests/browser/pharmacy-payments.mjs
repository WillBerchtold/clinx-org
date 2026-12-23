// Pharmacy Payments at work in a real browser. Run by hand, after a build, because it needs a browser:
//
//   node tests/browser/pharmacy-payments.mjs <folder that holds node_modules/playwright-core> [--dist <folder>] [--address <http://127.0.0.1:4321>] [--pictures <folder>] [--large <file.csv>]
//
// Nothing is served: the browser asks for an invented address, and this script answers each request with a file
// of the build, with the headers of public/_headers applied as the host applies them. With --address it reads a
// running dev server instead, with the page's policy off, because a dev server writes the styles into the page.
// Only a build tests the policy. It fails when:
//   - the browser makes any request after a file is chosen, or the policy has to refuse something;
//   - a name from a patient column is anywhere on the page, in the browser's storage or in the saved tables;
//   - a pharmacy or a payer stands in a table that was not in the list of names first;
//   - a name from the payer column is in the comparison, on paper or in the saved tables of a small file;
//   - the first rows or the names go on paper from the second step;
//   - anything is stored when the box is not ticked, or anything but headings when it is;
//   - "Forget what was kept", or clearing the box, leaves something behind;
//   - the made-up file cannot be opened, compared and saved with the keyboard alone;
//   - the comparison does not print, or prints the page around it;
//   - a step is wider than the window, or a table inside a fold is drawn as a sliver.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const tools = process.argv[2];
if (!tools || tools.startsWith('--')) {
  console.error('usage: node tests/browser/pharmacy-payments.mjs <folder that holds node_modules/playwright-core> [--dist <folder>] [--address <http://127.0.0.1:4321>] [--pictures <folder>] [--large <file.csv>]');
  process.exit(2);
}
const { chromium } = createRequire(join(resolve(tools), 'package.json'))('playwright-core');
const dist = resolve(option('--dist') ?? join(root, 'dist'));
const shots = option('--pictures');
const large = option('--large');
const PAGE = '/tools/pharmacy-payments/';
const address = option('--address');
const origin = address ?? 'https://pharmacy-payments.test';
const scratch = mkdtempSync(join(tmpdir(), 'pharmacy-payments-'));
if (shots) mkdirSync(shots, { recursive: true });

let failures = 0;
function check(good, what, detail = '') {
  if (!good) failures++;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${what}${!good && detail !== '' ? `: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
}

// ---------- The site, with the host's header rules in file order. "! Name" drops a header set before. ----------

const rules = [];
for (const raw of readFileSync(join(root, 'public/_headers'), 'utf8').split('\n')) {
  if (raw.trim() === '' || raw.trimStart().startsWith('#')) continue;
  if (!/^\s/.test(raw)) rules.push({ pattern: raw.trim(), ops: [] });
  else {
    const line = raw.trim();
    const at = line.indexOf(':');
    rules.at(-1).ops.push(line.startsWith('!') ? { drop: line.slice(1).trim().toLowerCase() } : { name: line.slice(0, at).trim().toLowerCase(), value: line.slice(at + 1).trim() });
  }
}
function headersFor(path) {
  const out = {};
  for (const { pattern, ops } of rules) {
    const re = new RegExp(`^${pattern.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
    if (!re.test(path)) continue;
    for (const op of ops) {
      if (op.drop) delete out[op.drop];
      else out[op.name] = op.value;
    }
  }
  return out;
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
let asked = [];
async function answer(route) {
  const url = new URL(route.request().url());
  asked.push(url.pathname);
  if (url.origin !== origin) return route.abort();
  const path = decodeURIComponent(url.pathname);
  const file = join(dist, path.endsWith('/') ? `${path}index.html` : path);
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) return route.fulfill({ status: 404, body: 'Not found' });
  return route.fulfill({ status: 200, headers: { ...headersFor(path), 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }, body: readFileSync(file) });
}

// ---------- An invented export with people in it ----------

const SECRET = 'Zebrafinch';
const CODES = ['00591040701', '61958250101', '00003089421', '00093317431'];
const lines = ['Fill Date,Pharmacy Name,Patient Name,Rx Number,Remarks,NDC,Qty,Plan Name,Total Paid,Dispensing Fee'];
for (let i = 0; i < 80; i++) lines.push(`12/${String(1 + (i % 21)).padStart(2, '0')}/2026,${i % 2 ? 'North' : 'South'} Pharmacy,"${SECRET}, Given${i}",${90000 + i},"Quillwort${String.fromCharCode(97 + (i % 26), 97 + (i >> 4))}, Given",${CODES[i % 4]},30,Plan ${i % 3},${(20 + i).toFixed(2)},12.00`);
const export1 = join(scratch, 'export.csv');
writeFileSync(export1, lines.join('\r\n'));

const cache = join(homedir(), 'Library/Caches/ms-playwright');
const shell = existsSync(cache) && readdirSync(cache).filter((name) => name.startsWith('chromium_headless_shell-')).sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1])).flatMap((name) => readdirSync(join(cache, name)).map((sub) => join(cache, name, sub, sub.startsWith('chrome-headless-shell') ? 'chrome-headless-shell' : 'headless_shell'))).find((path) => existsSync(path));
const browser = await chromium.launch({ ...(process.env.CHROMIUM || shell ? { executablePath: process.env.CHROMIUM ?? shell } : {}) });

async function open(how = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true, bypassCSP: Boolean(address), ...how });
  if (!address) await context.route('**/*', answer);
  const page = await context.newPage();
  if (address) page.on('request', (request) => asked.push(request.url()));
  const said = [];
  page.on('console', (message) => message.text().startsWith('[vite]') || said.push(message.text()));
  page.on('pageerror', (error) => said.push(String(error)));
  await page.goto(origin + PAGE);
  await page.waitForFunction(() => document.getElementById('pp-selftest-say')?.textContent !== 'Testing itself on the made-up file', null, { timeout: 30_000 });
  return { context, page, said };
}
const stored = (page) => page.evaluate(() => ({ local: Object.entries({ ...localStorage }), session: sessionStorage.length, cookie: document.cookie }));
const step = (page, n) => page.waitForSelector(`#pp-step-${n}:not([hidden])`);
/** The names step 2 shows, once it has looked them up. */
async function listed(page) {
  await page.waitForFunction(() => !document.getElementById('pp-next').disabled);
  return page.evaluate(() => [...document.querySelectorAll('#pp-names-lists li')].map((one) => one.firstChild.textContent));
}
/** The words on paper, or null where pdftotext is not installed. */
async function onPaper(page, name) {
  const paper = join(shots ?? scratch, name);
  await page.pdf({ path: paper, format: 'Letter', margin: { top: '0.5in', bottom: '0.5in', left: '0.5in', right: '0.5in' } });
  try {
    return { words: execFileSync('pdftotext', ['-layout', paper, '-'], { encoding: 'utf8' }), pages: execFileSync('pdfinfo', [paper], { encoding: 'utf8' }).match(/Pages: +(\d+)/)[1] };
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    console.log('     pdftotext is not installed, so the print was not read');
    return null;
  }
}
async function savedTables(page) {
  const saving = page.waitForEvent('download');
  await page.locator('#pp-result button', { hasText: 'Save the tables' }).press('Enter');
  const saved = await saving;
  check(saved.suggestedFilename() === 'pharmacy-payments-compared.csv', 'the saved file does not carry the name of the opened one', saved.suggestedFilename());
  return readFileSync(await saved.path(), 'utf8');
}

try {
  // ---------- The made-up file, with the keyboard alone ----------
  {
    const { context, page, said } = await open();
    check((await page.textContent('#pp-selftest-say')) === 'Passed its own test on the made-up file', 'the tool passes its own test', await page.textContent('#pp-selftest-say'));
    asked = [];
    await page.focus('#pp-sample');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#pp-loaded:not([hidden])');
    check((await page.evaluate(() => document.activeElement?.id)) === 'pp-next', 'the focus goes on to the next step');
    await page.keyboard.press('Enter');
    await step(page, 2);
    check((await page.evaluate(() => document.activeElement?.id)) === 'pp-h-2', 'the focus is on the heading of the second step');
    const names = await listed(page);
    check(names.length === 7 && names.includes('North Pharmacy'), 'the second step lists the three pharmacies and four payers', names);
    const early = await onPaper(page, 'step-2-on-paper.pdf');
    if (early) check(!/North Pharmacy|These names will be|The first rows/.test(early.words), 'the names and the first rows do not print from the second step', early.words);
    await page.focus('#pp-next');
    await page.keyboard.press('Enter');
    await step(page, 3);
    const inTables = await page.evaluate(() => ['pp-by-pharmacy', 'pp-by-payer'].flatMap((id) => [...document.querySelectorAll(`#${id} tbody th`)].map((one) => one.textContent)));
    check(inTables.length === 9 && inTables.filter((name) => !/^All /.test(name)).every((name) => names.includes(name)), 'no name is in the tables that was not in the list', inTables);
    check((await page.evaluate(() => document.querySelectorAll('#pp-names-lists li, #pp-preview td').length)) === 0, 'the list and the first rows are gone from the page after the second step');
    check((await page.locator('#pp-by-pharmacy tbody tr').count()) === 4 && (await page.locator('#pp-by-payer tbody tr').count()) === 5, 'three pharmacies and four payers, each with a line for all');
    const saved = await savedTables(page);
    check(saved.split('\n').length > 40 && /North Pharmacy/.test(saved) && !/Invented|Person \d/.test(saved), 'the saved tables hold the comparison and nobody’s name');
    check(asked.length === 0, 'no request after a file is chosen', asked);
    check((await page.textContent('#pp-wire-say')) === '0 requests since you chose a file', 'the page counts none', await page.textContent('#pp-wire-say'));
    check(said.length === 0, 'nothing in the console, and nothing the policy had to refuse', said);
    const store = await stored(page);
    check(store.local.length === 0 && store.session === 0 && store.cookie === '', 'nothing is stored', store);
    // On paper.
    const paper = await onPaper(page, 'on-paper.pdf');
    if (paper) {
      const { words, pages } = paper;
      check(!/\.csv|\.xlsx/i.test(words), 'the name of the opened file is not on paper');
      check(/By pharmacy/.test(words) && /By payer/.test(words) && !/What the public price is|Open another export|Save the tables/.test(words), 'the comparison prints, and nothing around it', words.slice(0, 400));
      console.log(`     ${pages} pages of paper`);
    }
    await context.close();
  }

  // ---------- A file with people in it ----------
  {
    const { context, page } = await open();
    await page.setInputFiles('#pp-file', export1);
    await page.waitForSelector('#pp-loaded:not([hidden])');
    const left = await page.textContent('#pp-left-out');
    check(['Patient Name', 'Rx Number', 'Remarks'].every((heading) => left.includes(heading)), 'the columns about people are named and left out, one of them by its cells', left);
    await page.click('#pp-next');
    await step(page, 2);
    check((await page.locator('#pp-role-pharmacy option', { hasText: 'Patient' }).count()) === 0, 'a column about people cannot be chosen');
    await page.check('#pp-remember');
    await page.click('#pp-next');
    await step(page, 3);
    const html = await page.content();
    check(!html.includes(SECRET) && !html.includes('Quillwort'), 'no name is anywhere on the page');
    const store = await stored(page);
    check(store.local.length === 1 && store.local[0][0] === 'clinx-pharmacy-payments' && !/North|South|Plan \d|2026|export\.csv/.test(store.local[0][1]), 'one record is kept, with headings only', store.local);
    // The same layout again: the choice comes back, and can be forgotten.
    await page.reload();
    await page.setInputFiles('#pp-file', export1);
    await page.waitForSelector('#pp-loaded:not([hidden])');
    await page.click('#pp-next');
    await step(page, 2);
    check(await page.isVisible('#pp-recalled'), 'the page says it used the columns from last time');
    await page.click('#pp-forget');
    check((await stored(page)).local.length === 0 && !(await page.isVisible('#pp-forget')), 'forgetting leaves nothing');
    await page.click('#pp-next');
    await step(page, 3);
    check((await stored(page)).local.length === 0, 'and nothing is kept again');
    // Clearing the box is the same as forgetting.
    await page.click('#pp-back');
    await step(page, 2);
    await page.check('#pp-remember');
    await listed(page);
    await page.click('#pp-next');
    await step(page, 3);
    check((await stored(page)).local.length === 1, 'ticked again, it is kept again');
    await page.click('#pp-back');
    await step(page, 2);
    await page.uncheck('#pp-remember');
    check((await stored(page)).local.length === 0, 'clearing the box leaves nothing');
    // Without a payer the page makes the other tables.
    await page.selectOption('#pp-role-payer', '');
    const names = await listed(page);
    check(names.length === 2 && names.every((name) => /Pharmacy/.test(name)), 'with no payer column the list holds pharmacies alone', names);
    await page.click('#pp-next');
    await step(page, 3);
    check((await page.locator('#pp-by-payer').count()) === 0 && (await page.locator('#pp-by-pharmacy').count()) === 1, 'and the comparison has no payer table');
    await context.close();
  }

  // ---------- People in the payer column of small files ----------
  for (const rows of [12, 30, 80]) {
    const { context, page } = await open();
    const people = ['Fill Date,Pharmacy,Insurance Name,NDC,Drug Name,Qty,Total Paid', ...Array.from({ length: rows }, (_, i) => `12/${String(1 + (i % 21)).padStart(2, '0')}/2026,${i % 2 ? 'North' : 'South'} Pharmacy,${i % 3 ? `Plan ${i % 2}` : `Given${String.fromCharCode(97 + (i % 26))} ${SECRET}`},${i % 4 ? CODES[i % 4] : '99999000101'},${SECRET} cream,30,${(20 + i).toFixed(2)}`)];
    const small = join(scratch, `small-${rows}.csv`);
    writeFileSync(small, people.join('\n'));
    await page.setInputFiles('#pp-file', small);
    await page.waitForSelector('#pp-loaded:not([hidden])');
    await page.click('#pp-next');
    await step(page, 2);
    const names = await listed(page);
    await page.click('#pp-next');
    await step(page, 3);
    const paper = await onPaper(page, `small-${rows}.pdf`);
    const all = [await page.content(), await savedTables(page), paper?.words ?? ''].join('\n');
    check(!names.join().includes(SECRET) && !all.includes(SECRET), `${rows} rows with people in the payer and drug name columns: no name in the comparison, on paper or saved`);
    await context.close();
  }

  // ---------- Narrow windows, and pictures ----------
  for (const [width, colorScheme] of [[1440, 'light'], [1440, 'dark'], [390, 'light'], [390, 'dark']]) {
    const { context, page } = await open({ viewport: { width, height: width === 390 ? 844 : 900 }, colorScheme });
    const look = async (name) => {
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(wide <= 0, `${name} at ${width} px, ${colorScheme}, is no wider than the window`, `${wide} px over`);
      if (shots) await page.screenshot({ path: join(shots, `${name}_${width}-${colorScheme}.png`), fullPage: true, animations: 'disabled' });
    };
    await look('1-open');
    await page.click('#pp-sample');
    await page.waitForSelector('#pp-loaded:not([hidden])');
    await look('1-read');
    await page.click('#pp-next');
    await step(page, 2);
    await look('2-columns');
    await page.click('#pp-next');
    await step(page, 3);
    await look('3-comparison');
    for (const fold of await page.locator('#pp-result details').all()) await fold.evaluate((one) => (one.open = true));
    const thin = await page.evaluate(() => [...document.querySelectorAll('#pp-result table')].filter((one) => one.getBoundingClientRect().width < Math.min(300, innerWidth - 100)).map((one) => one.caption?.textContent ?? ''));
    check(thin.length === 0, `every table has its width at ${width} px, ${colorScheme}`, thin);
    await look('3-comparison-open');
    await context.close();
  }

  // ---------- A large file ----------
  if (large) {
    const { context, page } = await open();
    // The memory of every process of this browser, in KB, asked of the system: a worker's own is not in the page's count.
    const memory = () => {
      const all = execFileSync('ps', ['-axo', 'pid=,ppid=,rss='], { encoding: 'utf8' }).trim().split('\n').map((line) => line.trim().split(/\s+/).map(Number));
      const ours = new Set([process.pid]);
      for (let grew = true; grew; ) {
        grew = false;
        for (const [pid, parent] of all) if (ours.has(parent) && !ours.has(pid)) grew = Boolean(ours.add(pid));
      }
      return all.reduce((sum, [pid, , size]) => sum + (ours.has(pid) && pid !== process.pid ? size : 0), 0);
    };
    const before = memory();
    let most = before;
    const watch = setInterval(() => (most = Math.max(most, memory())), 50);
    const started = Date.now();
    await page.setInputFiles('#pp-file', large);
    await page.waitForSelector('#pp-loaded:not([hidden])', { timeout: 120_000 });
    const read = Date.now() - started;
    await page.click('#pp-next');
    await step(page, 2);
    const compared = Date.now();
    await page.click('#pp-next');
    await page.waitForSelector('#pp-step-3:not([hidden])', { timeout: 120_000 });
    const took = Date.now() - compared;
    await page.waitForTimeout(500);
    clearInterval(watch);
    const mb = (kb) => Math.round(kb / 1024);
    console.log(`     ${(statSync(large).size / 1e6).toFixed(1)} MB: opened in ${read} ms, compared in ${took} ms. The browser held ${mb(before)} MB before, ${mb(most)} MB at the most, ${mb(memory())} MB after. ${await page.textContent('#pp-tally')}`);
    check(read < 30_000 && took < 15_000, 'a large file takes seconds');
    await context.close();
  }

  // ---------- With scripts off ----------
  {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    if (!address) await context.route('**/*', answer);
    const page = await context.newPage();
    await page.goto(origin + PAGE);
    check(await page.isVisible('#pp-off'), 'with scripts off the page says it needs them');
    check(await page.isVisible('#public-price'), 'and still explains the public price');
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
