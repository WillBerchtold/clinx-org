// Rebate Cash at work in a real browser. Run by hand, after a build, because it needs a browser:
//
//   node tests/browser/rebate-cash.mjs <folder that holds node_modules/playwright-core> [--dist <folder>] [--pictures <folder>]
//
// Nothing is served: the browser asks for an invented address, and this script answers each request with a file
// of the build, with the headers of public/_headers applied as the host applies them. It fills the boxes from
// the keyboard alone, and fails when:
//   - the answer, the month table, the copied text or the printed sheet does not give the sum worked out here by hand;
//   - a number typed for one way of buying shows up in the other;
//   - a wrong box is not marked, named and read out, or focus is lost when a drug is added or taken away;
//   - a page the browser kept in memory comes back with the last figures on it;
//   - a link with numbers does not fill the boxes, writes over numbers typed by hand, or stays in the address;
//   - the browser makes any request after the page is ready, or the policy has to refuse something;
//   - anything is written to cookies, storage, a database or a cache, or to the console;
//   - the page is wider than a phone's screen, at 390 or 320 pixels.
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const tools = process.argv[2];
if (!tools || tools.startsWith('--')) {
  console.error('usage: node tests/browser/rebate-cash.mjs <folder with playwright-core> [--dist <folder>] [--pictures <folder>]');
  process.exit(2);
}
const { chromium } = createRequire(join(resolve(tools), 'x.js'))('playwright-core');
const dist = resolve(option('--dist') ?? join(root, 'dist'));
const pictures = option('--pictures');
if (pictures) mkdirSync(pictures, { recursive: true });
const PAGE = '/tools/rebate-cash/';
const origin = 'https://rebate-cash.test';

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
const asked = [];
async function answer(route) {
  const url = new URL(route.request().url());
  asked.push(url.href);
  if (url.origin !== origin) return route.abort();
  const path = decodeURIComponent(url.pathname);
  const file = join(dist, path.endsWith('/') ? `${path}index.html` : path);
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) return route.fulfill({ status: 404, body: 'Not found' });
  return route.fulfill({ status: 200, headers: { ...headersFor(path), 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }, body: readFileSync(file) });
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const said = [];
async function open(how = {}, hash = '') {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'], ...how });
  await context.route('**/*', answer);
  const page = await context.newPage();
  page.on('console', (m) => said.push(m.text()));
  page.on('pageerror', (e) => said.push(String(e)));
  await page.goto(origin + PAGE + hash, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const text = (page, selector) => page.locator(selector).innerText();
const figure = (page) => text(page, '.rc-result .rc-figure-value');
const shot = async (page, name, whole = false) => {
  if (!pictures) return;
  if (whole) await page.screenshot({ path: join(pictures, `${name}.png`), fullPage: true });
  else await page.locator('#rc').screenshot({ path: join(pictures, `${name}.png`) });
};
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// ---------- One total, from the keyboard alone ----------

const page = await open();
const ready = asked.length;
check((await page.locator('#cc-off').isHidden()) && (await page.locator('#rc').isVisible()), 'the tool shows, and the line for scripts off goes');
check((await text(page, '.rc-result')).includes('It still needs'), 'an empty page says what it waits for');
await shot(page, 'empty-1440');
await page.locator('input[name="rc-way"][value="total"]').focus();
// 90,000 a month between the prices, for 30 - 15 = 15 days: 45,000. A week more: 90,000 x 7 / 30 = 21,000.
// The two stops without a value are the choice of what comes first, and the box that is filled in.
for (const value of ['20000', '$110,000', null, '20', null, '15']) {
  await page.keyboard.press('Tab');
  if (value !== null) await page.keyboard.type(value);
}
equal(await figure(page), '$45,000', 'one total: 90,000 a month, out for 15 days');
check((await text(page, '.rc-stats')).includes('$21,000'), 'one more week costs 21,000 in cash', await text(page, '.rc-stats'));
// Refused 2%: 98% x 90,000 x 15 / 30 = 44,100, and 1,800 a month is gone. Late 10% for 30 days: + 9,000.
for (const value of ['2', '10', '30']) {
  await page.keyboard.press('Tab');
  await page.keyboard.type(value);
}
equal(await figure(page), '$53,100', 'with 2% refused and 10% late by 30 days');
check((await text(page, '.rc-stats')).includes('$1,800') && (await text(page, '.rc-stats')).includes('$21,600'), 'the refused money is kept apart: 1,800 a month, 21,600 a year', await text(page, '.rc-stats'));
equal(await page.locator('.rc-result .rc-days li').allInnerTexts(), ['Day 0\nBought at full price', 'Day 15\nWholesaler paid: your cash goes out', 'Day 20\nClaim sent', 'Day 30\nRebate in: your cash is back'], 'one purchase, day by day');
equal(await page.locator('.rc-detail .rc-months tr.is-level').count(), 1, 'one month is marked as the one where rebates level off');
await page.waitForTimeout(1500);
check((await page.locator('#rc-live').innerText()).includes('$53,100'), 'the answer is read out once the typing stops');
const lumps = 'This spreads your buying evenly. If you order or pay once a month, up to $90,000 more can be out at once. If once a week, up to $21,000 more.';
equal(await text(page, '.rc-figure-uneven'), lumps, 'the line on buying in lumps stands under the answer');
check((await page.locator('.rc-keep').count()) === 0, 'one total shows no price of a drug, so it carries no warning');
await shot(page, 'buy-first-1440');

// ---------- Taking it away ----------

const day = await page.evaluate(() => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }));
const head = ['Cash tied up while a 340B rebate is on its way', `Worked out on ${day} at clinx.org/tools/rebate-cash/`];
const copy = async (p) => {
  await p.locator('#rc-copy').press('Enter');
  return p.evaluate(() => navigator.clipboard.readText());
};
/** The printed sheet as text, and as a file of its own when pictures are wanted. */
async function sheet(p, name) {
  await p.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await p.emulateMedia({ media: 'print' });
  const alone = (await p.locator('#rc-paper').isVisible()) && (await p.locator('#rc').isHidden());
  const said = await text(p, '#rc-paper');
  if (pictures && name) await p.pdf({ path: join(pictures, `${name}.pdf`), format: 'Letter', margin: { top: '14mm', bottom: '14mm', left: '14mm', right: '14mm' } });
  await p.emulateMedia({ media: 'screen' });
  await p.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  return { alone, said };
}
const copied = await copy(page);
equal(copied.split('\n').slice(0, 3), [...head, ''], 'the copy opens with what it is, the day and the address');
check([lumps, 'How the drugs are bought: We buy first', 'We buy first, so the days are counted from the purchase.'].every((w) => copied.includes(w)), 'the copy names the way of buying and the line on lumps', copied);
check(['$53,100', '$1,800', 'clinx.org/tools/rebate-cash/', 'Paid late'].every((w) => copied.includes(w)) && !/made-up/i.test(copied), 'the copied text holds the answer, what went in and the address', copied.slice(0, 400));
const printed = await sheet(page, 'sheet-buy-first');
check(printed.alone && [...head, '$53,100', lumps, 'We buy first'].every((w) => printed.said.includes(w)), 'the printed sheet holds the answer, the day and the way of buying, and leaves the page out', printed.said);

// ---------- A wrong box ----------

await page.locator('#send').fill('two weeks');
await page.keyboard.press('Tab');
const wrong = page.locator('#send-wrong');
check((await wrong.isVisible()) && (await page.locator('#send').getAttribute('aria-invalid')) === 'true' && (await page.locator('#send').getAttribute('aria-describedby')).includes('send-wrong'), 'words in a box of days are marked, and the note is tied to the box');
equal(await text(page, '#rc-live'), 'From buying to sending the claim: Type a number of days, such as 14.', 'the note under a wrong box is read out when the box is left');
await page.waitForTimeout(1400);
equal(await text(page, '#rc-live'), 'No answer now. Check: From buying to sending the claim.', 'and so is the answer that went away, with the box to check');
await shot(page, 'wrong-1440');
check((await page.locator('.rc-try').count()) === 0, 'the example is not offered over numbers already typed');
await page.locator('.rc-needs button').first().press('Enter');
equal(await page.evaluate(() => document.activeElement.id), 'send', 'the list of boxes to check goes to the box');
await page.locator('#send').fill('20');
check((await wrong.count()) === 0 && (await figure(page)) === '$53,100', 'the mark goes when the box is right');

// ---------- The pharmacy dispenses first ----------

await page.locator('input[name="rc-first"][value="buy"]').focus();
await page.keyboard.press('ArrowRight');
const boxes = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#rc-form .rc-fields input')].filter((i) => i.checkVisibility()).map((i) => [i.id, i.value])));
equal(await boxes(), { 'total-now': '20000', 'total-full': '$110,000', claim: '', pay: '10', order: '', terms: '15', refused: '2', late: '10', 'late-days': '30' }, 'the other way keeps what means the same and leaves the rest empty');
await page.waitForTimeout(1400);
check((await page.locator('.rc-result .rc-figure-value').count()) === 0 && (await text(page, '.rc-needs')).includes('Days from dispensing to your restocking order'), 'and waits for its own days', await text(page, '.rc-result'));
equal(await text(page, '#rc-live'), 'No answer now. Still needed: Days from dispensing to sending the claim.', 'which is read out');
check((await text(page, 'label[for="terms"]')).startsWith('From that order to paying the wholesaler') && (await text(page, '#terms-hint')).endsWith('the day you order.'), 'the box for the wholesaler’s bill counts from the order');
// Claim sent 2 days after the dispense and paid in 10; the order after 7, its bill a day later: 12 - 8 = 4 days of 3,000.
for (const box of ['refused', 'late', 'late-days']) await page.locator(`#${box}`).fill('');
await page.keyboard.press('Tab');
await page.locator('input[name="rc-first"][value="dispense"]').focus();
for (const value of ['2', null, '7', '1']) {
  await page.keyboard.press('Tab');
  if (value !== null) await page.keyboard.type(value);
}
equal(await figure(page), '$12,000', 'restocked 7 days after the dispense, the wholesaler paid a day later');
equal(await page.locator('.rc-result .rc-days li').allInnerTexts(), ['Day 0\nDispensed from the pharmacy’s stock', 'Day 2\nClaim sent', 'Day 7\nRestocking order placed, at full price', 'Day 8\nWholesaler paid: your cash goes out', 'Day 12\nRebate in: your cash is back'], 'the line of days starts at the dispense');
await shot(page, 'dispense-first-1440');
const restocked = await copy(page);
check(['$12,000', 'How the drugs are bought: The pharmacy dispenses first', 'so the days are counted from the dispense.', 'Dispensing to the restocking order: 7 days', lumps].every((w) => restocked.includes(w)) && !/We buy first|first purchase/.test(restocked), 'the copy names this way and not the other', restocked);
check((await text(page, '#rc-director')).endsWith(lumps.replace('your', 'our').replace('you', 'we')), 'the words for an email end with the same caution');
const paper = await sheet(page, 'sheet-dispense-first');
check(['$12,000', 'The pharmacy dispenses first', ...head].every((w) => paper.said.includes(w)) && !paper.said.includes('We buy first'), 'so does the printed sheet', paper.said);
await page.locator('#order').fill('14');
equal(await figure(page), '$0', 'an order 14 days after the dispense needs nothing');
equal(await text(page, '.rc-figure-uneven'), lumps, 'and the line on lumps still stands');
await page.locator('input[name="rc-first"][value="dispense"]').focus();
await page.keyboard.press('ArrowLeft');
equal([(await boxes()).send, (await boxes()).terms, await figure(page)], ['20', '1', '$87,000'], 'back to buying first: its own 20 days return, and the days of the order stay out');

// ---------- A page the browser kept ----------

await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false })));
equal(await figure(page), '$87,000', 'a first opening changes nothing');
await sheet(page);
await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
const kept = () => page.evaluate(() => ({ typed: [...document.querySelectorAll('#rc-form input.k-control')].filter((i) => i.value !== i.defaultValue).map((i) => i.id), money: /\$[\d,]*87,000|110,000/.test(document.querySelector('.k-main').textContent.replace(document.querySelector('#by-hand').textContent, '')), needs: document.querySelector('.rc-needs') !== null }));
equal(await kept(), { typed: [], money: false, needs: true }, 'Back: a page kept in memory comes back empty, with no figure left in it');
await page.locator('#total-now').fill('20000');
await page.locator('#total-full').fill('110000');
await page.locator('#send').fill('20');
const leaving = asked.length;
await page.goto(`${origin}/tools/`);
await page.goBack({ waitUntil: 'load' });
await page.waitForFunction(() => document.querySelector('.rc-needs') !== null);
equal(await kept(), { typed: [], money: false, needs: true }, 'Back: the browser’s own button shows an empty page');
const again = asked.length;

// ---------- Drug by drug ----------

await page.locator('#total-now').fill('1');
await page.locator('#rc-clear').press('Enter');
equal([await page.locator('#total-now').inputValue(), await page.locator('#pay').inputValue(), await page.evaluate(() => document.activeElement.id)], ['', '10', 'total-now'], 'Clear empties the boxes, puts 10 back and goes to the first box');
await page.locator('input[name="rc-way"][value="total"]').focus();
await page.keyboard.press('ArrowRight');
check((await page.locator('#rc-drugs').isVisible()) && (await page.locator('#rc-total').isHidden()), 'the arrow keys choose drug by drug');
await page.evaluate(() => navigator.clipboard.writeText('Drug\tPackages\tNow\tFull price\nDrug A\t100\t$100.00\t$500.00\nDrug B\t50\t200\t1,200\nDrug C\t2.5\t0.01\t4,000.01'));
await page.locator('.rc-cell.is-name input').first().focus();
await page.keyboard.press('ControlOrMeta+V');
equal(await page.locator('.rc-row').count(), 3, 'three drugs pasted from a spreadsheet make three rows, without the heading');
await page.locator('#send').fill('20');
// 100 x 400 + 50 x 1,000 + 2.5 x 4,000 = 100,000 a month, out for 30 days.
equal(await figure(page), '$100,000', 'three drugs: 100,000 a month, out for 30 days');
await page.locator('#rc-add').press('Enter');
check(await page.evaluate(() => document.activeElement.closest('.rc-row') === document.querySelector('.rc-row:last-child')), 'a new drug takes the focus');
await page.locator('.rc-row:last-child .rc-remove').press('Enter');
check(await page.evaluate(() => document.activeElement.closest('.rc-row') !== null) && (await page.locator('.rc-row').count()) === 3, 'taking a drug away leaves the focus on a drug');
await page.waitForTimeout(300);
const keep = 'This shows your 340B price for each drug. Keep it inside your clinic.';
equal(await text(page, '.rc-take .rc-keep'), keep, 'drug by drug, the warning stands beside the Print button');
equal((await copy(page)).split('\n').slice(0, 4), [...head, keep, ''], 'and at the head of the copy');
check((await sheet(page, 'sheet-drugs')).said.includes(keep), 'and on the printed sheet');
await shot(page, 'drugs-1440');

// ---------- The example ----------

await page.locator('#rc-clear').press('Enter');
await page.getByRole('button', { name: 'Fill in made-up numbers' }).press('Enter');
equal(await figure(page), '$53,100', 'the example, drug by drug');
check(await page.locator('#rc-made-up').isVisible(), 'the example is labeled made up');
await page.locator('input[name="rc-way"][value="drugs"]').focus();
await page.keyboard.press('ArrowLeft');
equal(await figure(page), '$53,100', 'the example gives the same answer as one total');
await page.locator('#rc-copy').press('Enter');
check(/made-up/i.test(await page.evaluate(() => navigator.clipboard.readText())), 'the copied text says the numbers are made up');
await shot(page, 'example-1440');

// ---------- A short text for an AI assistant ----------

await page.locator('#rc-prompt').press('Enter');
const forAssistant = await page.evaluate(() => navigator.clipboard.readText());
check(forAssistant.includes('$53,100') && /made-up/i.test(forAssistant) && !forAssistant.includes('Drug A') && forAssistant.split(/\s+/).length <= 185, 'the short text holds the answer, says the numbers are made up, names no drug and is short', forAssistant);
equal(await text(page, '#rc-prompt'), 'Copied', 'and the button says so');

// ---------- Opened from a link with numbers ----------

const quiet = asked.length;
const LINK = '#v1&way=total&total-now=20000&total-full=110000&first=buy&send=20&pay=10';
const link = await open({}, LINK);
// 90,000 a month between the prices, out for 30 days.
equal(await figure(link), '$90,000', 'a link fills the boxes and the answer is there');
equal([await link.locator('#total-now').inputValue(), await link.locator('#send').inputValue()], ['20,000', '20'], 'with its numbers in the boxes');
equal(await text(link, '#rc-from-link'), 'Filled in from the link you opened. Check each number against your own records.', 'the page says where they came from');
equal(await link.evaluate(() => location.href), origin + PAGE, 'and the numbers leave the address');
await shot(link, 'from-link-1440');
await link.locator('#total-now').fill('30000');
await link.evaluate((hash) => { location.hash = hash; }, LINK.replace('110000', '120000'));
await link.waitForTimeout(200);
equal([await link.locator('#total-now').inputValue(), await link.evaluate(() => location.hash)], ['30000', ''], 'a second link does not write over a number typed by hand');
check((await text(link, '#rc-from-link')).startsWith('The link you opened holds other numbers.'), 'it asks first', await text(link, '#rc-from-link'));
await link.locator('#rc-from-link button').press('Enter');
equal(await figure(link), '$100,000', 'and fills the boxes once told to');
await link.locator('#rc-clear').press('Enter');
check(await link.locator('#rc-from-link').isHidden(), 'Clear takes the line away');
await link.context().close();
for (const [bad, what] of [['#v1&way=total&total-now=x&total-full=110000&send=20', 'a link with one bad number leaves that box blank and says so'], ['#v1&%E0%A4%A', 'a broken link breaks nothing'], ['#calc', 'another address part is let be']]) {
  const p = await open({}, bad);
  const told = await p.locator('#rc-from-link').innerText();
  check((await p.locator('.rc-needs').count()) === 1 && (bad.includes('=x') ? told.includes('Part of the link could not be read') : !told.includes('Filled in')), what, told);
  await p.context().close();
}

// ---------- What it leaves behind ----------

equal([...asked.slice(ready, leaving), ...asked.slice(again, quiet)].filter((u) => !/favicon|icon/.test(u)), [], 'no request after the page was ready');
check((await text(page, '#rc-wire-say')).startsWith('0 ') || /no request/i.test(await text(page, '#rc-wire-say')), 'the page counts no request', await text(page, '#rc-wire-say'));
equal(await page.evaluate(async () => [document.cookie, localStorage.length, sessionStorage.length, (await indexedDB.databases()).length, (await caches.keys()).length, location.href]), ['', 0, 0, 0, 0, origin + PAGE], 'nothing is kept in the browser and the address is unchanged');
equal(said, [], 'nothing is written to the console');

// ---------- Pictures and widths ----------

for (const [width, scheme] of [[1440, 'light'], [1440, 'dark'], [390, 'light'], [390, 'dark'], [320, 'light']]) {
  const p = await open({ viewport: { width, height: width < 500 ? 844 : 1000 }, colorScheme: scheme, deviceScaleFactor: width < 500 ? 2 : 1 });
  equal(await wide(p), 0, `${width} ${scheme}: the empty page is no wider than the screen`);
  if (width !== 320) await shot(p, `page-${width}-${scheme}`, true);
  await p.getByRole('button', { name: 'Fill in made-up numbers' }).click();
  equal(await wide(p), 0, `${width} ${scheme}: nor is the answer`);
  await shot(p, `buy-first-${width}-${scheme}`);
  await p.getByText('The pharmacy dispenses first', { exact: true }).click();
  equal(await wide(p), 0, `${width} ${scheme}: nor is the other way of buying`);
  await shot(p, `dispense-first-${width}-${scheme}`);
  if (width === 320) {
    const seen = await p.evaluate(() => Object.fromEntries(['#rc-clear', '#rc-copy', 'label[for="terms"]', '#terms'].map((s) => [s, document.querySelector(s).getBoundingClientRect().toJSON()])));
    check(seen['#rc-clear'].bottom <= seen['#rc-copy'].top && seen['label[for="terms"]'].bottom <= seen['#terms'].top, '320: the two buttons stand one above the other, and a label above its box', seen);
  }
  await p.getByText('We buy first', { exact: true }).click();
  await p.getByText('Drug by drug').click();
  equal(await wide(p), 0, `${width} ${scheme}: nor are the drugs`);
  await shot(p, `drugs-${width}-${scheme}`);
  // The largest amounts the page takes.
  for (const input of await p.locator('.rc-row .is-packages input, .rc-row .is-full input').all()) await input.fill('999,999,999');
  equal(await wide(p), 0, `${width} ${scheme}: nor are very large numbers`);
  if (width < 500) await shot(p, `large-${width}-${scheme}`);
  await p.context().close();
}
const plain = await open({ javaScriptEnabled: false });
check((await plain.locator('#cc-off').isVisible()) && (await plain.locator('#rc').isHidden()) && (await plain.locator('#by-hand').innerText()).includes('$45,000'), 'with scripts off, the page says so and gives the sum by hand');
await shot(plain, 'scripts-off', true).catch(() => {});

await browser.close();
console.log(failures === 0 ? '\nAll good.' : `\n${failures} failed.`);
process.exit(failures === 0 ? 0 : 1);
