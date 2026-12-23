// Sliding Fee at work in a real browser. Run by hand, after a build, because it needs a browser:
//
//   node tests/browser/sliding-fee.mjs <folder that holds node_modules/playwright-core> [--dist <folder>] [--pictures <folder>]
//
// Nothing is served: the browser asks for an invented address, and this script answers each request with a file
// of the build, with the headers of public/_headers applied as the host applies them. It works from the
// keyboard alone, and fails when:
//   - the percent, the class or the printed sheet does not give the sum worked out here by hand;
//   - a class shows without a clinic's file, or anything on the page says that a family qualifies;
//   - a saved schedule does not open again as it was typed, or a damaged or foreign file is taken;
//   - a wrong box is not marked, named and read out, or focus is lost when an income is added or taken away;
//   - a schedule that differs from HRSA's manual gets no plain note beside it, or the note stops anything;
//   - a slip that would change the class goes by without an amber box, or an ordinary family gets one;
//   - the page or its sheet does not say that the guidelines may be old, by a clock set past the end of the year;
//   - the sheet runs past one page with every box full;
//   - a page the browser kept in memory comes back with the last family on it;
//   - the browser makes any request after the page is ready, or the policy has to refuse something;
//   - anything is written to cookies, storage, a database or a cache, or to the console;
//   - the page is wider than a phone's screen, at 390 or 320 pixels.
// The sums are for the 2026 guidelines. When a newer year is added, work them out again here.
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const tools = process.argv[2];
if (!tools || tools.startsWith('--')) {
  console.error('usage: node tests/browser/sliding-fee.mjs <folder with playwright-core> [--dist <folder>] [--pictures <folder>]');
  process.exit(2);
}
const { chromium } = createRequire(join(resolve(tools), 'x.js'))('playwright-core');
const dist = resolve(option('--dist') ?? join(root, 'dist'));
const pictures = option('--pictures');
if (pictures) mkdirSync(pictures, { recursive: true });
const PAGE = '/tools/sliding-fee/';
const origin = 'https://sliding-fee.test';

let failures = 0;
function check(good, what, detail = '') {
  if (!good) failures++;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${what}${!good && detail !== '' ? `: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
}
const equal = (got, want, what) => check(JSON.stringify(got) === JSON.stringify(want), what, `got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);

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
async function answer(route) {
  const url = new URL(route.request().url());
  if (url.origin !== origin) return route.abort();
  const path = decodeURIComponent(url.pathname);
  const file = join(dist, path.endsWith('/') ? `${path}index.html` : path);
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) return route.fulfill({ status: 404, body: 'Not found' });
  return route.fulfill({ status: 200, headers: { ...headersFor(path), 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }, body: readFileSync(file) });
}
/** The page as it would be with an invented 2027 table beside this year's: each figure $1,000 more. */
async function answerWith2027(route) {
  if (new URL(route.request().url()).pathname !== PAGE) return answer(route);
  const html = readFileSync(join(dist, PAGE, 'index.html'), 'utf8').replace(/data-years="([^"]*)"/, (_, held) => {
    const years = JSON.parse(held.replace(/&#34;|&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
    const places = Object.fromEntries(Object.entries(years[0].places).map(([place, p]) => [place, { ...p, figures: p.figures.map((n) => n + 1000) }]));
    return `data-years="${JSON.stringify([{ ...years[0], year: 2027, citation: '92 FR 1', published: '2027-01-14', places }, ...years]).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`;
  });
  return route.fulfill({ status: 200, headers: { ...headersFor(PAGE), 'content-type': TYPES['.html'] }, body: html });
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const said = [];
/** What the first page asks for. The other pages below open and close beside it. */
const asked = [];
let first = true;
async function open({ today, answers = answer, ...how } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, ...how });
  if (today) await context.clock.setFixedTime(new Date(`${today}T10:00:00`));
  await context.route('**/*', answers);
  const page = await context.newPage();
  page.on('console', (m) => said.push(m.text()));
  page.on('pageerror', (e) => said.push(String(e)));
  if (first) page.on('request', (r) => asked.push(r.url()));
  first = false;
  await page.goto(origin + PAGE, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const text = (page, selector) => page.locator(selector).innerText();
const figure = (page) => text(page, '#sf-result .sf-figure-value');
const found = (page) => text(page, '#sf-result .sf-found-name');
const shot = async (page, name, whole = false) => {
  if (!pictures) return;
  if (whole) await page.screenshot({ path: join(pictures, `${name}.png`), fullPage: true });
  else await page.locator('#sf').screenshot({ path: join(pictures, `${name}.png`) });
};
const amber = (page) => page.locator('#sf .k-tool-verdict:visible').allInnerTexts().then((all) => all.map((t) => t.replace(/\s*\n\s*/g, ' | ')));
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// ---------- The moment it starts from: five people, two pay stubs and child support, from the keyboard alone ----------

const page = await open();
const ready = asked.length;
check((await page.locator('#cc-off').isHidden()) && (await page.locator('#sf').isVisible()), 'the tool shows, and the line for scripts off goes');
check((await text(page, '#sf-result')).includes('It still needs'), 'an empty page says what it waits for');
const reach = await open({ viewport: { width: 1366, height: 768 } });
check((await reach.locator('#sf-people').boundingBox()).y < 768, 'on a laptop the first box is on the first screen', await reach.locator('#sf-people').boundingBox());
await shot(reach, 'laptop-1366');
if (pictures) await reach.screenshot({ path: join(pictures, 'first-screen-1366.png') });
await reach.context().close();
const from = asked.length;

const keys = async (p, ...steps) => {
  for (const step of steps) {
    if (step.startsWith('<')) await p.keyboard.press(step.slice(1, -1));
    else await p.keyboard.type(step);
  }
};
await page.locator('#sf-people').focus();
// One letter picks how often: E for every two weeks, T for twice a month, M for monthly.
await keys(page, '5', '<Tab>', '<Tab>', '<Tab>', '1240', '<Tab>', 'e', '<Tab>', 'First job');
// 26 x 1,240 = 32,240, over 38,680 is 83.35%.
equal(await figure(page), '83.4%', 'one pay every two weeks: 32,240 of 38,680');
equal(await text(page, '#sf-sum-2, #sf-sum-1'), '26 × $1,240 = $32,240 a year\n\nPaid on two set dates a month, such as the 1st and the 15th? Then it is twice a month: 24 × $1,240 = $29,760.', 'the pay shows its own sum, and what the other reading would give');
await page.locator('#sf-add').press('Enter');
await keys(page, '820.00', '<Tab>', 't', '<Tab>', 'Second job');
await page.locator('#sf-add').press('Enter');
check(await page.evaluate(() => document.activeElement.closest('.sf-row') === document.querySelector('.sf-row:last-child')), 'a new income takes the focus');
await keys(page, '$300', '<Tab>', 'm', '<Tab>', 'Child support');
// 32,240 + 24 x 820 = 19,680 + 3,600 = 55,520. Over 38,680 it is 1.43536.
equal(await figure(page), '143.5%', 'with the second job and the child support: 55,520 of 38,680');
equal(await page.locator('#sf-result .sf-sum div').allInnerTexts().then((all) => all.map((t) => t.replace(/\s*\n\s*/g, ' | '))), [
  'First job, every two weeks | 26 × $1,240 = $32,240 a year',
  'Second job, twice a month | 24 × $820 = $19,680 a year',
  'Child support, monthly | 12 × $300 = $3,600 a year',
  'Together | $55,520 a year',
  '2026 guideline, 5 people, 48 states and DC | $38,680',
  'Percent | $55,520 ÷ $38,680 = 1.4353…, or 143.5%',
], 'the whole sum stands beside the answer');
check((await page.locator('.sf-found, .sf-ladder').count()) === 0 && (await text(page, '#sf-result')).includes('depends on your clinic’s own schedule'), 'without a file there is a percent and no class');
check((await text(page, '#sf-result')).includes('Uses the 2026 federal poverty guidelines, 91 FR 1797, published 15 January 2026.'), 'the year of the guidelines is said in words');
await page.waitForTimeout(1500);
equal(await text(page, '#sf-live'), '143.5% of the guideline.', 'the answer is read out once the typing stops');
await shot(page, 'percent-only-1440');
await page.locator('input[name="sf-place"][value="states"]').focus();
await page.keyboard.press('ArrowRight');
equal(await figure(page), '114.8%', 'the same family in Alaska: 55,520 of 48,350');
await page.keyboard.press('ArrowRight');
equal(await figure(page), '124.8%', 'and in Hawaii: 55,520 of 44,480');
await page.keyboard.press('ArrowRight');

// ---------- A wrong box ----------

await page.locator('.sf-row:first-child .is-amount input').fill('-1240');
await page.keyboard.press('Tab');
const wrong = page.locator('.sf-row:first-child .k-form-wrong');
check((await wrong.isVisible()) && (await page.locator('.sf-row:first-child .is-amount input').getAttribute('aria-invalid')) === 'true', 'an amount below zero is marked');
equal(await text(page, '#sf-live'), 'First job: one payment: Type 0 or more. How a loss counts is for your clinic’s own policy.', 'and the note under the box is read out');
await page.waitForTimeout(1400);
equal(await text(page, '#sf-live'), 'No answer now. Check: First job: one payment.', 'so is the answer that went away');
check(await page.locator('#sf-print').isDisabled(), 'and no sheet can be printed');
await shot(page, 'wrong-1440');
await page.locator('.sf-needs button').first().press('Enter');
check(await page.evaluate(() => document.activeElement.closest('.is-amount') !== null), 'the list of boxes to check goes to the box');
await page.keyboard.press('ControlOrMeta+A');
await page.keyboard.type('1240');
check((await wrong.count()) === 0 && (await figure(page)) === '143.5%', 'the mark goes when the box is right');

// ---------- Setting up the clinic's schedule ----------

await page.locator('#sf-setup-open').press('Enter');
equal(await page.evaluate(() => document.activeElement.id), 'sf-setup-h', 'the set-up opens and takes the focus');
equal(await page.locator('#sf-classes input').evaluateAll((all) => all.map((i) => i.value + i.placeholder)), Array(11).fill(''), 'it starts with empty classes: no usual limits are offered');
await page.locator('#sf-save').press('Enter');
check((await text(page, '#sf-setup-tally')).includes('7 boxes need another look') && (await page.evaluate(() => document.activeElement.getAttribute('aria-invalid'))) === 'true', 'an empty schedule is not saved, and the first box to mend takes the focus', await text(page, '#sf-setup-tally'));
await shot(page, 'setup-empty-1440');
const LONG = 'Our board’s own words. '.repeat(40);
await page.locator('#sf-classes input').first().focus();
// Three classes and the one above: name, limit, what the patient pays.
for (const [i, cells] of [['Class A', '100', '$20 a visit'], ['Class B', '143%', '$35 a visit'], ['Class C', '200', '$50 a visit']].entries()) {
  const boxes = page.locator('.sf-class').nth(i).locator('input');
  for (const [j, value] of cells.entries()) await boxes.nth(j).fill(value);
}
equal(await text(page, '#sf-class-over'), 'Over 200%', 'the class above follows the last limit');
await page.locator('#sf-class-above-name').fill('Full fee');
await page.locator('#sf-day-2026').fill('2026-03-01');
await page.locator('#sf-name').fill('River Town Health Center');
await page.locator('#sf-def-family').fill('People who live together and share their income.');
await page.locator('#sf-def-income').fill('Pay before taxes, from the last 30 days.');
await page.locator('#sf-sheet').fill('I have told the clinic about all of my family’s income.');
const FEW = 'HRSA’s manual asks for at least three classes above 100% and up to 200% (page 34).';
const notes = (p) => p.locator('#sf-manual li').allInnerTexts();
await page.waitForFunction(() => !document.querySelector('#sf-manual').hidden);
equal(await notes(page), [`${FEW} This schedule has two.`], 'two classes between 100% and 200% get a plain note beside the schedule');
check((await text(page, '#sf-manual')).includes('National Health Service Corps sites have their own. You can save the schedule as it is.') && (await amber(page)).length === 0, 'which says whom the manual is for, and is no warning', await text(page, '#sf-manual'));
await shot(page, 'setup-1440');
const [saved] = await Promise.all([page.waitForEvent('download'), page.locator('#sf-save').press('Enter')]);
equal(saved.suggestedFilename(), 'river-town-health-center-sliding-fee-schedule.json', 'the file is named after the clinic');
const file = readFileSync(await saved.path(), 'utf8');
check(!/First job|1240|55,?520/.test(file) && JSON.parse(file).classes[1].upToPercent === '143', 'it holds the schedule and nothing about the family', file);
check((await text(page, '#sf-clinic-say')).endsWith('Next time, open it here. A note on HRSA’s manual is under “Change the schedule”.'), 'a schedule with a note is saved like any other, and the page says where the note is', await text(page, '#sf-clinic-say'));
equal([await figure(page), await found(page)], ['143.5%', 'Class C'], 'the schedule is in use at once, with the family still there');
// 143% of 38,680 is 55,312.40, so 55,520 is 207.60 over it.
equal(await amber(page), [
  'Every two weeks, or twice a month? | First job is counted as paid every two weeks. If it is paid twice a month, the class is Class B, not Class C. Check the dates on the pay stubs.',
  'Close to a limit | The income is $207.60 a year over 143%, where Class B ends and Class C begins. Check the pay stubs once more.',
], 'first the box on what would change the class, then how close the limit is, and none on a schedule with both limits of the rule');
equal(await page.locator('.sf-ladder tbody tr').allInnerTexts().then((all) => all.map((t) => t.split(/\s*[\n\t]+\s*/).join(' | '))), [
  'Class A | Up to 100% | Up to $38,680 | $20 a visit',
  'Class B | Up to 143% | Up to $55,312.40 | $35 a visit',
  'Class C | Up to 200% | Up to $77,360 | $50 a visit',
  'Full fee | Over 200% | Over $77,360 | Not written in the file',
], 'the schedule shows in dollars for this family');
equal(await page.locator('.sf-ladder tr.is-here').count(), 1, 'one class is marked');
check((await text(page, '#sf-own-income')).endsWith('Pay before taxes, from the last 30 days.') && (await text(page, '#sf-result')).includes('Your clinic has used them since 1 March 2026.'), 'the clinic’s words and its day show');
await shot(page, 'class-1440');

// ---------- The printed sheet ----------

/** The pages of the sheet, and its words. */
async function sheet(p, name) {
  await p.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await p.emulateMedia({ media: 'print' });
  const alone = (await p.locator('#sf-paper').isVisible()) && (await p.locator('#sf').isHidden());
  const words = await text(p, '#sf-paper');
  const pdf = await p.pdf({ ...(pictures && name ? { path: join(pictures, `${name}.pdf`) } : {}), format: 'Letter', margin: { top: '14mm', bottom: '14mm', left: '14mm', right: '14mm' } });
  await p.emulateMedia({ media: 'screen' });
  await p.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  return { alone, words, pages: (pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length };
}
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const now = await page.evaluate(() => [new Date().getDate(), new Date().getMonth(), new Date().getFullYear()]);
const printed = await sheet(page, 'sheet');
check(printed.alone && printed.pages === 1, 'the sheet prints alone, on one page', printed.pages);
for (const words of ['River Town Health Center', `Worked out on ${now[0]} ${months[now[1]]} ${now[2]} at clinx.org/tools/sliding-fee/`, '26 × $1,240 = $32,240 a year', '24 × $820 = $19,680 a year', '$55,520 ÷ $38,680 = 1.4353…, or 143.5%', 'Class C', '$50 a visit', '2026 federal poverty guidelines, 91 FR 1797', 'This clinic began to use them on 1 March 2026.', 'I have told the clinic about all of my family’s income.', 'Patient or family member', 'Clinic staff', 'The clinic decides the discount under its own policy.']) check(printed.words.includes(words), `the sheet says: ${words}`, printed.words);
check(printed.words.indexOf('This sheet shows a sum.') > 0 && printed.words.indexOf('This sheet shows a sum.') < printed.words.indexOf('Patient or family member') && !/signature|new ones may be out/i.test(printed.words), 'what the sheet is stands above the names, and there is no word of an old year', printed.words);
check(!/qualif|eligib/i.test(printed.words + (await text(page, '#sf'))), 'nothing says that a family qualifies');

// ---------- The next family, and the file opened again ----------

await page.locator('#sf-next').press('Enter');
equal(await page.evaluate(() => [document.activeElement.id, document.querySelectorAll('.sf-row').length, document.querySelector('#sf-people').value]), ['sf-people', 1, ''], 'the next family starts with empty boxes');
check((await text(page, '#sf-clinic-say')).startsWith('River Town Health Center') && (await page.locator('.sf-try').count()) === 0, 'and the clinic’s schedule is still open');
await page.locator('#sf-close').press('Enter');
check((await text(page, '#sf-clinic-say')).startsWith('No schedule open.') && (await page.locator('#sf-own-income').isHidden()), 'closing it takes the clinic’s words away');
const give = (p, name, body) => p.locator('#sf-file').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(body) });
await page.locator('#sf-people').fill('5');
await page.locator('.sf-row .is-amount input').fill('55,312.40');
await page.locator('.sf-row select').selectOption('year');
await give(page, 'river.json', file);
await page.waitForFunction(() => document.querySelector('.sf-found-name') !== null);
equal([await figure(page), await found(page)], ['143%', 'Class B'], 'opened again, an income right on a limit is in that class');
check((await text(page, '#sf-result .k-tool-verdict')).includes('one cent more a year is Class C'), 'which the page says');
await page.locator('.sf-row .is-amount input').fill('55,312.41');
equal([await figure(page), await found(page)], ['Just over 143%', 'Class C'], 'one cent more is the next class, and not shown as 143%');
await page.locator('#sf-setup-open').press('Enter');
const [again] = await Promise.all([page.waitForEvent('download'), page.locator('#sf-save').press('Enter')]);
equal(readFileSync(await again.path(), 'utf8').replace(/"saved": "[^"]*"/, ''), file.replace(/"saved": "[^"]*"/, ''), 'a schedule opened and saved again is the same schedule');

// ---------- Files that are not a schedule ----------

for (const [name, body, words] of [
  ['report.json', '{"rows":[1,2]}', 'This is not a schedule saved by this page.'],
  ['cut.json', file.slice(0, 300), 'damaged or was changed by hand: part of it is missing'],
  ['changed.json', file.replace('"143"', '"90"'), 'class 2 has a wrong limit'],
  ['later.json', file.replace('"version": 1', '"version": 9'), 'newer copy of this page'],
  ['picture.png', '\x89PNG\r\n', 'This is not a schedule saved by this page.'],
  ['huge.json', ' '.repeat(200_000), 'This is not a schedule saved by this page.'],
]) {
  await give(page, name, body);
  await page.waitForFunction((w) => document.querySelector('#sf-problem').textContent.includes(w), words, { timeout: 3000 }).catch(() => {});
  const said = await text(page, '#sf-problem');
  check(said.includes(words) && !said.includes('Excel') && said.endsWith('The schedule that was open is still open.') && (await found(page)) === 'Class C', `${name} is refused, and the open schedule stays`, said);
}
await shot(page, 'refused-1440');
await give(page, 'river.json', file);
await page.waitForFunction(() => document.querySelector('#sf-problem').hidden);
check(true, 'a good file clears the message');
// Dropped anywhere on the page, a file opens here and the browser stays.
await page.locator('#sf-close').press('Enter');
await page.evaluate((body) => {
  const data = new DataTransfer();
  data.items.add(new File([body], 'river.json', { type: 'application/json' }));
  document.querySelector('.k-head, h1').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
}, file);
await page.waitForFunction(() => document.querySelector('.sf-found-name') !== null);
check(page.url() === origin + PAGE, 'a dropped file opens too');

// ---------- What a clerk can get wrong ----------

/** A schedule with these limits, as a saved file. */
const schedule = (limits, more = {}) => JSON.stringify({ ...JSON.parse(file), clinic: 'Hill Clinic', classes: limits.map((n, i) => ({ name: 'ABCDEFGHIJ'[i], upToPercent: String(n), pays: `$${20 + 10 * i} a visit` })), ...more });
const USUAL = [100, 125, 150, 200];
const start = async (body, how) => {
  const p = await open(how);
  if (body) {
    await give(p, 'hill.json', body);
    await p.waitForFunction(() => document.querySelector('#sf-clinic-say').textContent.startsWith('Hill'));
  }
  return p;
};
const type = async (p, people, ...pays) => {
  await p.locator('#sf-people').fill(String(people));
  for (const [i, [amount, often]] of pays.entries()) {
    if ((await p.locator('.sf-row').count()) <= i) await p.locator('#sf-add').click();
    await p.locator('.sf-row .is-amount input').nth(i).fill(amount);
    await p.locator('.sf-row select').nth(i).selectOption(often);
  }
};
const desk = await start(schedule(USUAL), { viewport: { width: 1366, height: 768 } });
// 26 x 1,450 = 37,700, over 33,000 is 114.2%.
await type(desk, 4, ['1450', 'two-weeks']);
equal([await figure(desk), await found(desk), await amber(desk)], ['114.2%', 'B', []], 'an ordinary family on a laptop: a class and no amber box');
// As it stands when the clinic's file has just been opened: the tool at the start of the screen.
await desk.evaluate(() => document.querySelector('#sf').scrollIntoView({ block: 'start' }));
const line = await desk.locator('.sf-ladder tr.is-here').boundingBox();
check(line.y + line.height < 768, 'and its line of the schedule is on that screen', line);
if (pictures) await desk.screenshot({ path: join(pictures, 'desk-1366.png') });
// 2 x 26 x 1,000 = 52,000 is 157.6%. With both twice a month it is 48,000, or 145.5%.
await type(desk, 4, ['1000', 'two-weeks'], ['1000', 'two-weeks']);
equal([await found(desk), await amber(desk)], ['D', ['Every two weeks, or twice a month? | Income 1 and Income 2 are counted as paid every two weeks. If all of them are paid twice a month, the class is C, not D. Check the dates on the pay stubs.']], 'two pays mistyped the same way get one question');
await desk.waitForTimeout(1500);
equal(await text(desk, '#sf-live'), '157.6% of the guideline. Class: D. Every two weeks, or twice a month?', 'which is read out with the class');
await shot(desk, 'two-pays-1366');
await desk.locator('#sf-next').press('Enter');
await type(desk, 1, ['18.50', 'week']);
check((await text(desk, '.sf-row-sum')).endsWith('Is this an hourly rate? Type the rate times the hours in the pay period.') && (await found(desk)) === 'A', 'a pay under $100 gets a question and still an answer', await text(desk, '.sf-row-sum'));
await shot(desk, 'hourly-1366');
await type(desk, 1, ['9300', 'year']);
check((await text(desk, '.sf-row-sum')).endsWith('This should cover a whole year. A year-to-date total does not.'), 'a yearly amount gets its note', await text(desk, '.sf-row-sum'));
await desk.locator('#sf-add').click();
check((await text(desk, '#sf-result')).includes('One income line is empty and is not counted.'), 'a line left empty is said to be left out');
await desk.locator('.sf-row:last-child .is-amount input').fill('0');
check(!(await text(desk, '#sf-result')).includes('is empty'), 'and a typed 0 is not empty');
await desk.context().close();

// The place chosen by hand, against the one in the file. 26 x 3,100 = 80,600: 105.0% of 76,750 and 131.3% of 61,400.
const north = await start(schedule(USUAL, { place: 'alaska' }));
await type(north, 9, ['3100', 'two-weeks']);
check((await found(north)) === 'B' && !(await amber(north)).some((t) => t.includes('Check the place')), 'the file’s own place gets no box');
await north.locator('input[name="sf-place"][value="alaska"]').focus();
await north.keyboard.press('ArrowLeft');
equal([await found(north), (await amber(north))[0]], ['C', 'Check the place | Your clinic’s file says Alaska. With those guidelines the class is B, not C.'], 'another place does, first of all');
await shot(north, 'place-1440');
await north.context().close();

// Limits that look like a slip: said when the schedule is opened or saved, never refused, and gone with the next family.
const RULE = 'The federal rule for health centers sets limits at 100% and 200%. A clinic outside that rule may use others. Check this schedule against your policy.';
const odd = await start(schedule([10, 125, 150, 200]));
equal(await amber(odd), [`Check the limits | No class ends at 100%. ${RULE}`], '10 typed for 100 is asked about when the file is opened');
check((await text(odd, '#sf-live')).endsWith(`is open. No class ends at 100%. ${RULE}`), 'and read out');
await type(odd, 4, ['1450', 'two-weeks']);
equal(await found(odd), 'B', 'the schedule works all the same');
await shot(odd, 'limits-1440');
await odd.locator('#sf-next').press('Enter');
await type(odd, 4, ['1450', 'two-weeks']);
equal([await found(odd), await amber(odd)], ['B', []], 'the next family does not get the same box');
await odd.locator('#sf-setup-open').press('Enter');
await odd.locator('.sf-class').nth(0).locator('input').nth(1).fill('100');
await odd.locator('.sf-class').nth(3).locator('input').nth(1).fill('175');
await Promise.all([odd.waitForEvent('download'), odd.locator('#sf-save').press('Enter')]);
equal(await amber(odd), [`Check the limits | The last class ends at 175%. ${RULE}`], 'a last limit of 175 is asked about when the schedule is saved');
await odd.locator('#sf-setup-open').press('Enter');
await odd.locator('.sf-class').nth(3).locator('input').nth(1).fill('200');
await Promise.all([odd.waitForEvent('download'), odd.locator('#sf-save').press('Enter')]);
equal(await amber(odd), [], 'and mended, it is not');
await odd.locator('#sf-close').press('Enter');
await give(odd, 'fees.xlsx', 'PK\x03\x04');
await odd.waitForFunction(() => !document.querySelector('#sf-problem').hidden);
equal(await text(odd, '#sf-problem'), 'This is not a schedule saved by this page. Look for a file whose name ends in “sliding-fee-schedule.json”. If your schedule is in Excel or on paper, choose “Set up a schedule” and type it.', 'a clinic with its schedule in Excel is told to type it');
await odd.context().close();

// ---------- The schedule beside HRSA's manual ----------

const beside = await start(schedule(USUAL));
check(!(await text(beside, '#sf-clinic-say')).includes('manual'), 'opening a file says nothing of the manual');
await beside.locator('#sf-setup-open').press('Enter');
check(await beside.locator('#sf-manual').isHidden(), 'three classes with a charge that rises get no note');
const cell = (row, at) => beside.locator('.sf-class').nth(row).locator('input').nth(at);
/** Types, waits for the notes to settle, and gives them. */
const after = async (...typed) => {
  for (const [row, at, value] of typed) await cell(row, at).fill(value);
  await beside.waitForTimeout(900);
  return notes(beside);
};
equal(await after([0, 2, '$30 a visit']), ['HRSA’s manual asks for a nominal charge that is less than what the first class above 100% pays (page 33). Here it is not less: A “$30 a visit”, B “$30 a visit”.'], 'a nominal charge as large as the next class gets a note');
check((await text(beside, '#sf-live')).startsWith('HRSA’s manual asks for a nominal charge'), 'and it is read out', await text(beside, '#sf-live'));
equal(await after([1, 2, '25% of the charge']), [], 'a percentage and an amount in dollars are not compared');
equal(await after([0, 2, '$20 a visit'], [1, 2, '$30 a visit'], [3, 2, '$40 a visit']), ['HRSA’s manual asks for discounts that change with income between 100% and 200% (page 34). Here the patient’s share does not rise: C “$40 a visit”, D “$40 a visit”.'], 'a share that stays the same gets a note');
equal(await after([3, 1, '250'], [3, 2, '$50 a visit']), ['HRSA’s manual asks for no discount above 200% (page 34). D goes up to 250%. Another grant or subsidy may support more (page 62).'], 'a class past 200% gets a note');
equal(await after([3, 1, '']), [], 'a schedule with a box still empty gets none');
equal(await after([3, 1, '200']), [], 'and mended, none');
await beside.locator('.sf-class').nth(2).getByRole('button').press('Enter');
equal(await notes(beside), [`${FEW} This schedule has two.`], 'taking a class away looks again at once');
await Promise.all([beside.waitForEvent('download'), beside.locator('#sf-save').press('Enter')]);
await type(beside, 4, ['1450', 'two-weeks']);
equal([await found(beside), await amber(beside)], ['B', []], 'the schedule is saved and used, with no box for the family');
await beside.locator('#sf-next').press('Enter');
check(!(await text(beside, '#sf-clinic-say')).includes('manual'), 'and the next family sees nothing of it');
await beside.context().close();

// ---------- Guidelines that may be old, by the clock ----------

const BEHIND = 'It is 2027, and this page still holds the 2026 guidelines. New ones may be out.';
// In January a plain line says it; from 1 February it is a box.
for (const [today, old, box] of [['2026-12-31', false, false], ['2027-01-01', true, false], ['2027-01-31', true, false], ['2027-02-01', true, true]]) {
  for (const body of [schedule(USUAL), null]) {
    const p = await start(body, { today, viewport: { width: 1366, height: 768 } });
    await type(p, 4, ['1450', 'two-weeks']);
    const paper = await sheet(p, old && body ? `sheet-${today}` : undefined);
    equal([await amber(p), (await text(p, '#sf-result')).includes(BEHIND), paper.words.includes(BEHIND), paper.pages], [box ? [`Check the year | ${BEHIND}`] : [], old, old, 1], `${today}, ${body ? 'with' : 'without'} a file: ${box ? 'a box and the sheet say that the year may be old' : old ? 'a plain line and the sheet say it' : 'no word of an old year'}`);
    if (old && body) await shot(p, `year-${today}`);
    await p.context().close();
  }
}
// A year on: a table for 2027 is held, and the clinic's file has a day for 2026 only. 33,500 is 101.5% of 33,000 and 98.5% of 34,000.
const ASK = 'The 2027 guidelines are out. Your file has no start day for them, so this page keeps to 2026. Add the day under “Change the schedule”.';
const waits = await start(schedule(USUAL), { today: '2027-02-02', answers: answerWith2027 });
await type(waits, 4, ['33500', 'year']);
equal([await figure(waits), await amber(waits)], ['101.5%', [`Check the year | ${ASK}`, 'Close to a limit | The income is $500 a year over 100%, where A ends and B begins. Check the pay stubs once more.']], 'a new year is out and the file has no day for it: the page keeps to the old one and asks first of all');
check((await sheet(waits, 'sheet-old-year')).words.includes(ASK), 'and the sheet says the same');
await shot(waits, 'year-waits');
await give(waits, 'hill.json', schedule(USUAL, { clinic: 'Hill Clinic 2', guidelines: { 2026: '2026-03-01', 2027: '2027-02-01' } }));
await waits.waitForFunction(() => document.querySelector('#sf-clinic-say').textContent.startsWith('Hill Clinic 2'));
equal([await figure(waits), (await amber(waits)).filter((t) => t.includes('year |'))], ['98.5%', []], 'with the day in the file the new year is in use and there is nothing to ask');
await waits.context().close();

// ---------- The fullest sheet still fits one page ----------

const full = JSON.parse(file);
full.clinic = 'W'.repeat(80);
full.classes = Array.from({ length: 10 }, (_, i) => ({ name: `Class ${i} ${'W'.repeat(30)}`, upToPercent: String(100 + i * 10), pays: 'W '.repeat(60) }));
full.above = { name: 'W'.repeat(40), pays: 'W '.repeat(60) };
full.family = LONG.slice(0, 400);
full.income = LONG.slice(0, 400);
full.sheet = `${'A line.\n'.repeat(60)}${LONG}`.slice(0, 700);
await give(page, 'full.json', JSON.stringify(full));
await page.waitForFunction(() => document.querySelector('#sf-clinic-say').textContent.startsWith('WWW'));
for (let i = await page.locator('.sf-row').count(); i < 10; i++) await page.locator('#sf-add').click();
check(await page.locator('#sf-add').isHidden(), 'the page takes ten incomes');
for (const row of await page.locator('.sf-row').all()) {
  await row.locator('.is-label input').fill('W'.repeat(40));
  await row.locator('.is-amount input').fill('99,999,999.99');
  await row.locator('select').selectOption('two-weeks');
}
await page.locator('#sf-people').fill('99');
// 10 x 26 x 99,999,999.99 = 25,999,999,997.40, over 55,720 + 91 x 5,680 = 572,600.
equal(await figure(page), '4,540,691.6%', 'the largest numbers the page takes');
const fullest = await sheet(page, 'sheet-fullest');
equal(fullest.pages, 1, 'with every box full the sheet is still one page');
// The longest line about the year: the file has no day for the newer table, and the calendar is past that one too.
const late = await open({ today: '2028-02-01', answers: answerWith2027 });
await give(late, 'full.json', JSON.stringify(full));
await late.waitForFunction(() => document.querySelector('#sf-clinic-say').textContent.startsWith('WWW'));
await type(late, 99, ...Array.from({ length: 10 }, () => ['99,999,999.99', 'two-weeks']));
for (const label of await late.locator('.sf-row .is-label input').all()) await label.fill('W'.repeat(40));
const latest = await sheet(late, 'sheet-fullest-late');
check(latest.pages === 1 && latest.words.includes(`${ASK} It is 2028, and this page still holds the 2027 guidelines.`), 'also with the longest line about an old year on it', latest);
await late.context().close();
equal(await wide(page), 0, 'and the page is no wider than the screen');
await page.locator('.sf-row:last-child .sf-remove').press('Enter');
check(await page.evaluate(() => document.activeElement.closest('.sf-row') !== null) && (await page.locator('.sf-row').count()) === 9, 'taking an income away leaves the focus on one');

// ---------- A page the browser kept ----------

await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
const kept = () => page.evaluate(() => ({ typed: [...document.querySelectorAll('#sf-form input.k-control, #sf-form select')].filter((i) => i.value !== '').length, left: /WWW|99,999/.test(document.querySelector('#sf').textContent + document.querySelector('#sf-paper').textContent), needs: document.querySelector('.sf-needs') !== null }));
equal(await kept(), { typed: 0, left: false, needs: true }, 'Back: a page kept in memory comes back empty, with no family and no schedule in it');
await page.locator('#sf-people').fill('4');
const leaving = asked.length;
await page.goto(`${origin}/tools/`);
await page.goBack({ waitUntil: 'load' });
await page.waitForFunction(() => document.querySelector('.sf-needs') !== null);
equal(await kept(), { typed: 0, left: false, needs: true }, 'Back: the browser’s own button shows an empty page');
const later = asked.length;

// ---------- No income, and the example ----------

await page.locator('#sf-people').fill('3');
check((await text(page, '#sf-result')).includes('or 0 if there is none'), 'an empty income is not taken for none');
await page.locator('.sf-row .is-amount input').fill('0');
equal(await figure(page), '0%', 'a typed 0 is an answer, and needs no pay day');
await page.locator('#sf-next').press('Enter');
await page.getByRole('button', { name: 'Try an invented clinic' }).press('Enter');
equal([await figure(page), await found(page)], ['143.5%', 'Yellow'], 'the example');
check((await page.locator('#sf-made-up').isVisible()) && (await sheet(page, 'sheet-example')).words.startsWith('An example with an invented clinic'), 'it is labeled as made up, on the page and on the sheet');
await page.locator('#sf-setup-open').press('Enter');
equal(await page.locator('#sf-classes input').evaluateAll((all) => all.map((i) => i.value).join('')), '', 'the invented schedule cannot become a clinic’s file: the set-up starts empty');
await page.locator('#sf-cancel').press('Enter');
await page.locator('#sf-close').press('Enter');
equal((await kept()).typed, 0, 'closing the example takes its family away too');

// ---------- What it leaves behind ----------

equal([...asked.slice(from, leaving), ...asked.slice(later)].filter((u) => !/favicon|icon/.test(u)), [], 'no request after the page was ready');
check(ready > 0 && /^0 /.test(await text(page, '#sf-wire-say')), 'the page counts no request', await text(page, '#sf-wire-say'));
equal(await page.evaluate(async () => [document.cookie, localStorage.length, sessionStorage.length, (await indexedDB.databases()).length, (await caches.keys()).length, location.href]), ['', 0, 0, 0, 0, origin + PAGE], 'nothing is kept in the browser and the address is unchanged');
equal(said, [], 'nothing is written to the console');

// ---------- Pictures and widths ----------

for (const [width, scheme] of [[1440, 'light'], [1440, 'dark'], [390, 'light'], [390, 'dark'], [320, 'light']]) {
  const p = await open({ viewport: { width, height: width < 500 ? 844 : 1000 }, colorScheme: scheme, deviceScaleFactor: width < 500 ? 2 : 1 });
  equal(await wide(p), 0, `${width} ${scheme}: the empty page is no wider than the screen`);
  if (width !== 320) await shot(p, `page-${width}-${scheme}`, true);
  await p.getByRole('button', { name: 'Try an invented clinic' }).click();
  equal(await wide(p), 0, `${width} ${scheme}: nor is the answer`);
  await shot(p, `example-${width}-${scheme}`);
  const cut = await p.evaluate(() => {
    const select = document.querySelector('.sf-row select');
    const style = getComputedStyle(select);
    const pen = document.createElement('canvas').getContext('2d');
    pen.font = style.font;
    // 20 pixels for the arrow the browser draws.
    return pen.measureText('Every two weeks').width + parseFloat(style.paddingLeft) + 20 > select.clientWidth;
  });
  check(!cut, `${width} ${scheme}: “Every two weeks” is not cut off in its box`);
  await give(p, 'full.json', JSON.stringify(full));
  await p.waitForFunction(() => document.querySelector('#sf-clinic-say').textContent.startsWith('WWW'));
  await p.locator('#sf-people').fill('99');
  await p.locator('.sf-row .is-amount input').first().fill('99,999,999.99');
  await p.locator('.sf-row select').first().selectOption('week');
  equal(await wide(p), 0, `${width} ${scheme}: nor are very long words and large numbers`);
  if (width < 500) await shot(p, `large-${width}-${scheme}`);
  await give(p, 'river.json', file);
  await p.waitForFunction(() => document.querySelector('#sf-clinic-say').textContent.startsWith('River'));
  await p.locator('#sf-setup-open').click();
  equal(await wide(p), 0, `${width} ${scheme}: nor is the set-up, with its note`);
  await shot(p, `setup-${width}-${scheme}`);
  await p.context().close();
}
const plain = await open({ javaScriptEnabled: false });
check((await plain.locator('#cc-off').isVisible()) && (await plain.locator('#sf').isHidden()) && (await plain.locator('#by-hand').innerText()).includes('143.5%') && (await plain.locator('#guidelines').innerText()).includes('$38,680'), 'with scripts off, the page says so and gives the sum by hand and the guidelines');
await shot(plain, 'scripts-off', true).catch(() => {});

await browser.close();
console.log(failures === 0 ? '\nAll good.' : `\n${failures} failed.`);
process.exit(failures === 0 ? 0 : 1);
