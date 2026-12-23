// Record Reader at work in a real browser. Run by hand, after a build, because it needs a browser:
//
//   node tests/browser/record-reader.mjs <folder that holds node_modules/playwright-core> [--dist <folder>] [--pictures <folder>] [--samples <list.json>] [--paper <list.json>]
//
// Nothing is served: the browser asks for an invented address, and this script answers each request with a file
// of the build, with the headers of public/_headers applied as the host applies them. It fails when:
//   - the browser makes any request after a file is chosen, or the policy has to refuse something;
//   - a script, a picture, a link or a style of the file reaches the page;
//   - the page's address, its title or the browser's storage changes with the record;
//   - the invented record cannot be opened and read with the keyboard alone, or its headings are out of order;
//   - a second patient, a cut or a refusal is not said;
//   - the page and the browser's own reader disagree about a record;
//   - a printed page misses the line with the patient, or the print holds the page around the record;
//   - on paper, a word stands past the margin, is lost, or is broken where the table had room for it;
//   - a table wider than its frame does not say so, or one that fits says it;
//   - two people of one name are not told apart by their record numbers;
//   - a step is wider than the window at 390 px;
//   - the Back button brings a record back.
// --samples takes a JSON list of record files on this computer (["/path/one.xml", ...]) and opens every one.
// --paper takes such a list, prints each record and holds the place of every word against the margins.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zip } from '../../src/scripts/fax-desk/engine/zip.ts';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const tools = process.argv[2];
if (!tools || tools.startsWith('--')) {
  console.error('usage: node tests/browser/record-reader.mjs <folder that holds node_modules/playwright-core> [--dist <folder>] [--pictures <folder>] [--samples <list.json>] [--paper <list.json>]');
  process.exit(2);
}
const { chromium } = createRequire(join(resolve(tools), 'package.json'))('playwright-core');
const dist = resolve(option('--dist') ?? join(root, 'dist'));
const shots = option('--pictures');
const samples = option('--samples');
const papers = option('--paper');
const PAGE = '/tools/record-reader/';
const origin = 'https://record-reader.test';
const scratch = mkdtempSync(join(tmpdir(), 'record-reader-'));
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
  asked.push(url.href.replace(origin, ''));
  if (url.origin !== origin) return route.abort();
  const path = decodeURIComponent(url.pathname);
  const file = join(dist, path.endsWith('/') ? `${path}index.html` : path);
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) return route.fulfill({ status: 404, body: 'Not found' });
  return route.fulfill({ status: 200, headers: { ...headersFor(path), 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }, body: readFileSync(file) });
}

// ---------- Invented records ----------

const record = (sections, given = 'Ana', born = '19700101') => `<?xml version="1.0" encoding="UTF-8"?>
<ClinicalDocument xmlns="urn:hl7-org:v3" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><title>Invented note</title><effectiveTime value="20260914"/>
<recordTarget><patientRole><id root="1.2.3" extension="X-1"/><patient><name><given>${given}</given><family>Invented-Zebrafinch</family></name><birthTime value="${born}"/></patient></patientRole></recordTarget>
<component><structuredBody>${sections}</structuredBody></component></ClinicalDocument>`;
const section = (title, text, entries = '') => `<component><section><title>${title}</title><text>${text}</text>${entries}</section></component>`;
const bytes = (text) => new TextEncoder().encode(text);
const put = (name, data) => {
  const path = join(scratch, name);
  writeFileSync(path, data);
  return path;
};
const attack = put('attack.xml', record(
  section('Attack', '<script>window.hit = 1</script><img src="https://outside.invalid/a.png" onerror="window.hit = 2"/><linkHtml href="javascript:window.hit=3">press here</linkHtml><linkHtml href="https://outside.invalid/b">and here</linkHtml><paragraph styleCode="background:url(https://outside.invalid/c)" onclick="window.hit=4">&lt;img src=x onerror=window.hit=5&gt;</paragraph><iframe src="https://outside.invalid/d"/><object data="https://outside.invalid/e"/><style>body { display: none }</style><renderMultiMedia referencedObject="m"/>',
    `<entry><observationMedia classCode="OBS" moodCode="EVN" ID="m"><value mediaType="application/pdf" representation="B64">${Buffer.from('%PDF-1.4 invented').toString('base64')}</value></observationMedia></entry>`),
).replace('<ClinicalDocument', '<?xml-stylesheet type="text/xsl" href="https://outside.invalid/f.xsl"?><ClinicalDocument'));
const long = put('long.xml', record([1, 2, 3].map((n) => section(`Long ${n}`, `<table><thead><tr><th>Day</th><th>Reading</th><th>Note</th></tr></thead><tbody>${Array.from({ length: 120 }, (_, i) => `<tr><td>Day ${i + 1}</td><td>${100 + (i % 40)}</td><td>Invented note number ${i + 1} for list ${n}</td></tr>`).join('')}</tbody></table>`)).join('')));
const whole = record(section('One', 'first') + section('Two', '<list><item>a</item><item>b</item></list>'));
const cut = put('cut.xml', whole.slice(0, whole.indexOf('<item>b') + 7));
const headOnly = put('head.xml', whole.replace(/<component>[\s\S]*<\/component>/, ''));
const two = put('two.zip', zip([{ name: 'a.xml', bytes: bytes(record(section('S', 'x'))) }, { name: 'b.xml', bytes: bytes(record(section('S', 'y'), 'Bo')) }, { name: 'README.txt', bytes: bytes('hello') }]));
// Tables of 8, 13 and 34 columns: one that fits an upright page, one for a page on its side, and one too wide for either.
const grid = (columns, cell = '') => `<table><thead><tr>${Array.from({ length: columns }, (_, i) => `<th>Heading${i + 1}</th>`).join('')}</tr></thead><tbody>${[1, 2, 3].map((r) => `<tr>${Array.from({ length: columns }, (_, i) => `<td${i === 0 ? cell : ''}>${(1000 * r + i + 0.0732).toFixed(4)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const wideTables = [8, 13, 34].map((columns) => [columns, put(`wide-${columns}.xml`, record(section('Before', 'Some words before the table.') + section('Wide', grid(columns)) + section('After', grid(3))))]);
const twins = put('twins.zip', zip([{ name: 'a.xml', bytes: bytes(record(section('S', 'x'))) }, { name: 'b.xml', bytes: bytes(record(section('S', 'y')).replace('"X-1"', '"X-9"')) }]));
const refusals = [
  [put('other.xml', '<rss><channel/></rss>'), /not a clinical record/],
  [put('bomb.xml', '<!DOCTYPE r [<!ENTITY a "ha"><!ENTITY b "&a;&a;">]><r>&b;</r>'), /DOCTYPE/],
  [put('scan.pdf', '%PDF-1.7'), /PDF/],
  [put('none.zip', zip([{ name: 'a.pdf', bytes: bytes('%PDF') }])), /holds no \.xml file/],
];

const cache = join(homedir(), 'Library/Caches/ms-playwright');
const shell = existsSync(cache) && readdirSync(cache).filter((name) => name.startsWith('chromium_headless_shell-')).sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1])).flatMap((name) => readdirSync(join(cache, name)).map((sub) => join(cache, name, sub, sub.startsWith('chrome-headless-shell') ? 'chrome-headless-shell' : 'headless_shell'))).find((path) => existsSync(path));
const browser = await chromium.launch({ ...(process.env.CHROMIUM || shell ? { executablePath: process.env.CHROMIUM ?? shell } : {}) });

async function open(how = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true, ...how });
  await context.route('**/*', answer);
  const page = await context.newPage();
  const said = [];
  page.on('console', (message) => said.push(message.text()));
  page.on('pageerror', (error) => said.push(String(error)));
  page.on('dialog', (dialog) => (said.push(`a window: ${dialog.message()}`), dialog.dismiss()));
  await page.goto(origin + PAGE);
  await page.waitForFunction(() => document.getElementById('rr-selftest-say')?.textContent !== 'Testing itself on the invented record', null, { timeout: 30_000 });
  asked = [];
  return { context, page, said };
}
const choose = async (page, path) => {
  await page.setInputFiles('#rr-file', path);
  await page.waitForFunction(() => !document.getElementById('rr-problem').hidden || !document.getElementById('rr-loaded').hidden);
};
const shown = (page) => page.waitForSelector('#rr-step-2:not([hidden]) #rr-verdict > *');
const agrees = (page) => page.evaluate(() => !/do not agree|could not check/.test(document.querySelector('#rr-verdict .k-tool-verdict').textContent));
const words = (page, where) => page.evaluate((sel) => document.querySelector(sel)?.textContent ?? '', where);
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function print(page, name, format = 'Letter') {
  const paper = join(shots ?? scratch, name);
  // Real printing sends these two events itself. With the media set by hand, the page would be measured as if on paper.
  await page.pdf({ path: paper, format, preferCSSPageSize: true });
  return paper;
}
function pdfText(paper, how) {
  try {
    return execFileSync('pdftotext', [how, paper, '-'], { encoding: 'utf8', maxBuffer: 1 << 30 });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    console.log('     pdftotext is not installed, so the print was not read');
    return null;
  }
}
const onPaper = async (page, name) => pdfText(await print(page, name), '-layout')?.split('\f').slice(0, -1) ?? null;

/**
 * Where every word stands on paper. `past`: words that end beyond the margin. `gone`: words of the sender's tables that
 * are not whole on any page, though the widest page has room for a word of that length.
 */
async function wordsOnPaper(page, name, format) {
  const sent = await page.evaluate(() => [...new Set([...document.querySelectorAll('.rr-table :is(td, th)')].flatMap((cell) => [...cell.querySelectorAll('*'), cell].flatMap((node) => [...node.childNodes].filter((kid) => kid.nodeType === 3 && !kid.parentElement.closest('[data-rr-own]')).flatMap((kid) => kid.data.split(/\s+/)))))].filter(Boolean));
  const raw = pdfText(await print(page, name, format), '-bbox');
  if (raw === null) return null;
  const written = (text) => text.replace(/&(lt|gt|amp|quot|#39|apos);/g, (_, one) => ({ lt: '<', gt: '>', amp: '&', quot: '"', '#39': "'", apos: "'" })[one]);
  const plain = (text) => text.normalize('NFKC').replace(/[\u00AD\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '');
  const past = [];
  const found = new Set();
  const read = [];
  let sideways = false;
  const pages = raw.split('<page ').slice(1);
  for (const [n, one] of pages.entries()) {
    const [, width, height] = /width="([\d.]+)" height="([\d.]+)"/.exec(one).map(Number);
    sideways ||= width > height;
    for (const [, left, right, text] of one.matchAll(/<word xMin="([-\d.]+)" yMin="[-\d.]+" xMax="([-\d.]+)" yMax="[-\d.]+">([\s\S]*?)<\/word>/g)) {
      // The margin is 14 mm: 39.7 points, which the browser rounds to whole pixels.
      if (Number(right) > width - 38.5 || Number(left) < 38.5) past.push(`page ${n + 1}: ${written(text)}`);
      found.add(plain(written(text)));
      read.push(plain(written(text)));
    }
  }
  const all = [...found].join(' ');
  // A letter the font lacks comes from another font, and pdftotext then reads two words. So a word with such a letter is
  // looked for with no spaces. Longer words than 20 letters may break at their own hyphens and slashes: see draw.ts.
  const bare = (words) => words.replace(/[\x00-\x1F\x7F-\x9F\uFFFD]/g, '');
  const close = bare(read.join(''));
  const gone = sent.filter((raw) => {
    const one = plain(raw);
    if (one === '' || all.includes(one) || (one.length > 20 && /\S[-/]\S/.test(one))) return false;
    return !/[^\x20-\x7E]/.test(raw) || !close.includes(bare(one));
  });
  return { pages: pages.length, sideways, past, gone, text: read.join(' ') };
}

try {
  // ---------- The invented record, with the keyboard alone ----------
  {
    const { context, page, said } = await open();
    check((await words(page, '#rr-selftest-say')) === 'Passed its own test on the invented record', 'the tool passes its own test', await words(page, '#rr-selftest-say'));
    const before = await page.evaluate(() => [document.title, location.href]);
    await page.focus('#rr-sample');
    await page.keyboard.press('Enter');
    await shown(page);
    check((await page.evaluate(() => document.activeElement?.id)) === 'rr-h-2', 'the focus is on the heading of the second step');
    check(await agrees(page), 'two readings of the invented record agree', await words(page, '#rr-verdict'));
    check((await words(page, '.rr-state')).includes('INVENTED SAMPLE'), 'the invented record says that it is invented');
    const headings = await page.evaluate(() => [...document.querySelectorAll('#rr-step-2 :is(h2, h3, h4, h5, h6)')].filter((one) => one.checkVisibility()).map((one) => Number(one.tagName[1])));
    check(headings[0] === 2 && headings.every((level, i) => i === 0 || level <= headings[i - 1] + 1), 'the headings go down one level at a time', headings);
    const names = await page.evaluate(() => [[...document.querySelectorAll('.rr-list .k-tool-sheet-name')].map((one) => one.textContent), [...document.querySelectorAll('.rr-section-head [id^="rr-s-"]')].map((one) => one.textContent)]);
    check(names[0].length === 8 && names[0].join() === names[1].join(), 'the list of sections and the sections are the same, in the same order', names);
    await page.evaluate(() => document.querySelector('.rr-list li:nth-child(4) button').focus());
    await page.keyboard.press('Enter');
    check((await page.evaluate(() => document.activeElement?.textContent)) === names[0][3], 'the list leads to the section');
    check((await page.locator('.rr-mark.is-not').count()) > 0, 'an entry the codes call "not" has a flag on its line');
    check((await page.evaluate(() => [document.title, location.href])).join() === before.join(), 'the title and the address stay as they were');
    check((await page.evaluate(() => localStorage.length + sessionStorage.length + document.cookie.length)) === 0, 'nothing is stored');
    check(asked.length === 0 && (await words(page, '#rr-wire-say')) === '0 requests since you chose a file', 'no request after the file was chosen', asked);
    check(said.length === 0, 'the browser’s console is empty', said);
    if (shots) {
      await page.evaluate(() => scrollTo(0, 0));
      for (const scheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme: scheme });
        await page.screenshot({ path: join(shots, `record-1440-${scheme}.png`), fullPage: true });
      }
      await page.emulateMedia({ colorScheme: null });
    }
    const paper = await onPaper(page, 'sample.pdf');
    if (paper) {
      check(paper.every((one) => one.includes('María Ejemplo-Sample') && one.includes('INVENTED SAMPLE')), 'every printed page names the patient and says it is invented', paper.map((one) => one.slice(0, 200)));
      const all = paper.join('\n');
      check(!/Open the file|Print, or save|Choose a file|coded entries behind|The text comes first/.test(all) && all.includes('Read this first'), 'the print holds the record and nothing around it');
      check(/Page 1 of \d/.test(paper[0]), 'the pages are numbered', paper[0].slice(-200));
      check(all.includes('Everyone and everything') && /Number: /.test(all), 'the head of the record is printed whole');
    }
    await page.keyboard.press('Tab');
    await page.goto(`${origin}/tools/`);
    await page.goBack();
    check(!(await page.content()).includes('Ejemplo'), 'the Back button does not bring the record back');
    await context.close();
  }

  // ---------- A file that tries to reach out ----------
  {
    const { context, page, said } = await open();
    await choose(page, attack);
    await shown(page);
    const inside = await page.evaluate(() => {
      const at = document.getElementById('rr-record');
      return { hit: window.hit ?? null, bad: at.querySelectorAll('script, img, iframe, object, embed, link, style, a, form, input, [style], [onclick], [onerror], [src], [href]:not(use)').length, text: at.textContent };
    });
    check(inside.hit === null && inside.bad === 0, 'no script, picture, link or style of the file is on the page', inside.bad);
    check(['window.hit = 1', 'press here', 'and here', '<img src=x onerror=window.hit=5>', 'body { display: none }'].every((one) => inside.text.includes(one)), 'their words are shown as words');
    check(await agrees(page), 'two readings agree on it', await words(page, '#rr-verdict'));
    const saving = page.waitForEvent('download');
    await page.locator('.rr-file button').press('Enter');
    const saved = await saving;
    check(saved.suggestedFilename() === 'attachment-1.pdf' && readFileSync(await saved.path(), 'utf8') === '%PDF-1.4 invented', 'the attachment is saved whole, under a name that holds nothing of the record', saved.suggestedFilename());
    check(asked.length === 0, 'no request after the file was chosen', asked);
    check(said.length === 0, 'the policy had nothing to refuse', said);
    await context.close();
  }

  // ---------- Two patients, a cut, and refusals ----------
  {
    const { context, page } = await open();
    await choose(page, two);
    check(/name 2 patients/.test(await words(page, '#rr-found .k-tool-problem')), 'a zip with two patients says so before a record is opened', await words(page, '#rr-found'));
    check((await words(page, '#rr-found')).includes('README.txt'), 'the file that was not opened is named');
    if (shots) await page.screenshot({ path: join(shots, 'two-1440.png'), fullPage: true });
    await page.locator('#rr-found button').nth(1).press('Enter');
    await shown(page);
    check((await words(page, '#rr-name')) === 'Bo Invented-Zebrafinch' && (await words(page, '.rr-first')).includes('name 2 patients'), 'the second record opens under its own patient, with the warning', await words(page, '#rr-name'));
    await page.locator('#rr-next').press('Enter');
    await choose(page, cut);
    await shown(page);
    check((await words(page, '.rr-state')).includes('CUT OFF') && /cut off\. It ends on line/.test(await words(page, '.rr-first')) && (await page.locator('.rr-cut').count()) === 1, 'a cut-off record says so at the head, in the list and where it ends');
    const good = () => page.locator('#rr-verdict .k-tool-verdict:not(.is-warn)').count();
    check((await good()) === 0 && (await words(page, '#rr-verdict')).startsWith('Only the part before the cut'), 'a cut-off record gets no good news', await words(page, '#rr-verdict'));
    const paper = await onPaper(page, 'cut.pdf');
    if (paper) check(paper.every((one) => one.includes('CUT OFF')), 'every printed page of a cut-off record says so');
    await page.locator('#rr-next').press('Enter');
    await choose(page, headOnly);
    await shown(page);
    check((await good()) === 0 && (await words(page, '#rr-verdict')).startsWith('This file has no section of text'), 'a record with a head alone gets no good news', await words(page, '#rr-verdict'));
    for (const [path, why] of refusals) {
      await page.locator('#rr-next').press('Enter').catch(() => {});
      if (await page.locator('#rr-other').isVisible()) await page.locator('#rr-other').press('Enter');
      await choose(page, path);
      check(why.test(await words(page, '#rr-problem')) && (await page.locator('#rr-step-2').isHidden()), `${basename(path)} is refused in plain words`, await words(page, '#rr-problem'));
    }
    check(asked.length === 0, 'no request after the files were chosen', asked);
    await context.close();
  }

  // ---------- Two people of one name ----------
  {
    const { context, page } = await open();
    await choose(page, twins);
    const listed = await words(page, '#rr-found');
    check(/same name and date of birth and different record numbers/.test(listed) && ['Record number X-1', 'Record number X-9'].every((one) => listed.includes(one)), 'two people of one name are told apart by their numbers before a record is opened', listed);
    await page.locator('#rr-found button').nth(1).press('Enter');
    await shown(page);
    check((await words(page, '.rr-born')).includes('Record number X-9') && (await words(page, '.rr-running')).includes('Record number X-9') && /different record numbers/.test(await words(page, '.rr-first')), 'the number stands beside the date of birth and at the head of the printed page', await words(page, '.rr-born'));
    await context.close();
  }

  // ---------- Tables wider than the window and the paper ----------
  {
    const { context, page } = await open();
    for (const [columns, path] of wideTables) {
      if (await page.locator('#rr-next').isVisible()) await page.locator('#rr-next').press('Enter');
      await choose(page, path);
      await shown(page);
      for (const width of [1440, 600, 1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.waitForTimeout(80);
        const told = await page.evaluate(() => [...document.querySelectorAll('.rr-table')].map((frame) => ({ over: frame.scrollWidth > frame.clientWidth + 1, line: document.getElementById(frame.dataset.line).checkVisibility(), heard: frame.hasAttribute('aria-describedby'), shade: frame.parentElement.classList.contains('is-more') })));
        check(told.length === 2 && told.every((one) => one.over === one.line && one.over === one.heard && one.over === one.shade) && (columns !== 34 || told[0].over), `${columns} columns at ${width} px: the line above a table is there when it is true, and only then`, told);
      }
      await page.evaluate(() => { const frame = document.querySelector('.rr-table'); frame.scrollLeft = frame.scrollWidth; });
      await page.waitForTimeout(80);
      check(!(await page.evaluate(() => document.querySelector('.rr-table-box').classList.contains('is-more'))), `${columns} columns: at the end of the table the shade is gone`);
      await page.setViewportSize({ width: 1440, height: 900 });
      if (shots) await page.screenshot({ path: join(shots, `wide-${columns}-1440.png`), fullPage: true });
      for (const format of ['Letter', 'A4']) {
        const paper = await wordsOnPaper(page, `wide-${columns}-${format}.pdf`, format);
        if (!paper) continue;
        check(paper.past.length === 0 && paper.gone.length === 0, `${columns} columns on ${format}: every word is whole and inside the margins`, { past: paper.past.slice(0, 5), gone: paper.gone.slice(0, 5) });
        check(paper.sideways === (columns === 13), `${columns} columns on ${format}: the paper is ${columns === 13 ? 'on its side' : 'upright'}`);
        if (columns === 34) check(/Heading20: 2019\.0732/.test(paper.text), `${columns} columns on ${format}: each value stands with its heading`);
      }
      const left = await page.evaluate(() => document.documentElement.className + [...document.querySelectorAll('.rr-table table')].map((one) => one.className).join('') + document.querySelectorAll('[data-head]').length);
      check(!/rr-sideways|rr-measure|is-/.test(left) && left.endsWith('0'), `${columns} columns: after printing the screen is as it was`, left);
    }
    await context.close();
  }

  // ---------- A long record on paper, and a narrow window ----------
  {
    const { context, page } = await open({ viewport: { width: 390, height: 844 } });
    check((await wide(page)) === 0, 'the first step fits 390 px', await wide(page));
    if (shots) await page.screenshot({ path: join(shots, 'open-390-light.png'), fullPage: true });
    await choose(page, long);
    await shown(page);
    check((await wide(page)) === 0, 'a record fits 390 px', await wide(page));
    const paper = await onPaper(page, 'long.pdf');
    if (paper) {
      check(paper.length > 4 && paper.every((one) => one.includes('Ana Invented-Zebrafinch') && one.includes('Born 1 January 1970')), `every one of ${paper.length} printed pages names the patient`, paper.map((one) => one.trimStart().slice(0, 90)));
      check([1, 2, 3].every((n) => Array.from({ length: 120 }, (_, i) => `number ${i + 1} for list ${n}`).every((one) => paper.join('\n').includes(one))), 'every row of a long record is on paper');
    }
    await page.locator('#rr-next').press('Enter');
    await page.locator('#rr-sample').press('Enter');
    await shown(page);
    check((await wide(page)) === 0, 'the invented record fits 390 px', await wide(page));
    if (shots) for (const scheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.screenshot({ path: join(shots, `record-390-${scheme}.png`), fullPage: true });
    }
    await context.close();
  }

  // ---------- The print of records from other makers ----------
  if (papers) {
    const { context, page } = await open();
    const out = [];
    for (const path of JSON.parse(readFileSync(papers, 'utf8'))) {
      if (await page.locator('#rr-step-2').isVisible()) await page.evaluate(() => document.getElementById('rr-next').click());
      else if (await page.locator('#rr-other').isVisible()) await page.evaluate(() => document.getElementById('rr-other').click());
      await choose(page, path);
      if (await page.locator('#rr-found button').count() > 1) await page.evaluate(() => document.querySelector('#rr-found button').click());
      if (!(await shown(page).then(() => true, () => false))) continue;
      const { text, ...paper } = await wordsOnPaper(page, 'paper.pdf', 'Letter');
      out.push({ path, ...paper });
    }
    writeFileSync(join(shots ?? scratch, 'paper.json'), JSON.stringify(out, null, 1));
    console.log(`     ${out.length} records printed, ${out.filter((one) => one.sideways).length} of them on their side, ${out.reduce((n, one) => n + one.pages, 0)} pages. The list is at ${join(shots ?? scratch, 'paper.json')}`);
    check(out.every((one) => one.past.length === 0), 'no word of any record stands past the margin', out.filter((one) => one.past.length).slice(0, 5).map((one) => [basename(one.path), one.past.slice(0, 3)]));
    check(out.every((one) => one.gone.length === 0), 'no word of any table is lost or broken', out.filter((one) => one.gone.length).slice(0, 8).map((one) => [basename(one.path), one.gone.slice(0, 4)]));
    await context.close();
  }

  // ---------- Records from other makers ----------
  if (samples) {
    const { context, page, said } = await open();
    const out = [];
    for (const path of JSON.parse(readFileSync(samples, 'utf8'))) {
      if (await page.locator('#rr-step-2').isVisible()) await page.evaluate(() => document.getElementById('rr-next').click());
      else if (await page.locator('#rr-other').isVisible()) await page.evaluate(() => document.getElementById('rr-other').click());
      await choose(page, path);
      const problem = await page.evaluate(() => (document.getElementById('rr-problem').hidden ? '' : document.getElementById('rr-problem').textContent));
      if (problem) {
        out.push({ path, result: 'refused', problem });
        continue;
      }
      const inZip = await page.locator('#rr-found button').count();
      for (let n = 0; n < Math.max(1, inZip); n++) {
        if (await page.locator('#rr-step-2').isHidden()) await page.evaluate((i) => document.querySelectorAll('#rr-found button')[i].click(), n);
        await shown(page);
        out.push({ path, n, result: (await agrees(page)) ? 'agree' : 'differ', say: await words(page, '#rr-verdict'), over: await wide(page) });
        if (n + 1 < inZip) await page.evaluate(() => document.getElementById('rr-back').click());
      }
    }
    writeFileSync(join(shots ?? scratch, 'samples.json'), JSON.stringify(out, null, 1));
    const by = (what) => out.filter((one) => one.result === what);
    console.log(`     ${out.length} records: ${by('agree').length} read the same twice, ${by('differ').length} differ, ${by('refused').length} files refused. The list is at ${join(shots ?? scratch, 'samples.json')}`);
    check(by('differ').length === 0, 'both readings agree on every record that opens', by('differ').slice(0, 5));
    check(out.every((one) => !one.over), 'none is wider than the window', out.filter((one) => one.over).slice(0, 5).map((one) => one.path));
    check(asked.length === 0, 'no request after the files were chosen', asked.slice(0, 5));
    check(said.length === 0, 'the browser’s console is empty', said.slice(0, 5));
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? 'Record Reader: every check passed' : `Record Reader: ${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
