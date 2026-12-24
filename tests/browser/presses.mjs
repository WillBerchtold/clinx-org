// Lists that close when focus leaves them, in Safari's engine: the box that finds a health center's picture, and
// the contents bar of a long page. Run by hand, after a build, because it needs a browser:
//
//   node tests/browser/presses.mjs <folder that holds node_modules/playwright-core and browsers/> [--dist <folder>]
//
// Nothing is served: the browser asks for an invented address, and this script answers each request with a file
// of the build. A press in Safari hands focus to the page and not to the link, so a list that closes when focus
// leaves can be gone before the press ends. It fails when a result pressed with the mouse or a finger does not
// open its picture, when a line of the contents bar does not go to its part, or when the list stays open after a press outside it or after the Tab key has left it.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const tools = process.argv[2];
if (!tools || tools.startsWith('--')) {
  console.error('usage: node tests/browser/presses.mjs <folder with playwright-core> [--dist <folder>]');
  process.exit(2);
}
const at = process.argv.indexOf('--dist');
const dist = resolve(at === -1 ? join(root, 'dist') : process.argv[at + 1]);
process.env.PLAYWRIGHT_BROWSERS_PATH ??= join(resolve(tools), 'browsers');
const { webkit } = createRequire(join(resolve(tools), 'x.js'))('playwright-core');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
const SITE = 'https://presses.test', FRONT = '/health-centers/picture/', TYPED = process.env.TYPED ?? 'providence';

const browser = await webkit.launch();
let wrong = 0;
const say = (ok, what) => { if (!ok) wrong += 1; console.log(`${ok ? 'ok   ' : 'WRONG'} ${what}`); };
for (const [kind, options] of [['mouse', { viewport: { width: 1280, height: 900 } }], ['finger', { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true }]]) {
  const context = await browser.newContext(options);
  await context.route('**/*', (route) => {
    let file = join(dist, decodeURIComponent(new URL(route.request().url()).pathname));
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    return existsSync(file) ? route.fulfill({ body: readFileSync(file), contentType: TYPES[extname(file)] ?? 'application/octet-stream' }) : route.fulfill({ status: 404, body: '' });
  });
  const page = await context.newPage();
  // Down, a moment, up: the moment is where a list that closes too soon is lost.
  const press = async (by, what) => {
    const box = await what.boundingBox(), x = box.x + 30, y = box.y + box.height / 2;
    if (by === 'finger') return page.touchscreen.tap(x, y);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(120);
    return page.mouse.up();
  };
  const results = page.locator('.cp-found a'), panel = page.locator('.cp-found');
  const find = async () => {
    await page.goto(`${SITE}${FRONT}`);
    await page.locator('#cp-find').click();
    await page.locator('#cp-find').pressSequentially(TYPED, { delay: 20 });
    await results.first().waitFor();
  };
  await find();
  const last = results.last(), href = await last.getAttribute('href');
  await last.scrollIntoViewIfNeeded();
  await press(kind, last);
  const opened = await page.waitForURL(`${SITE}${href}`, { timeout: 5000, waitUntil: 'commit' }).then(() => true, () => false);
  say(opened, `${kind}: a result pressed opens ${href}`);
  await find();
  await page.locator('h1').first().click();
  say(await panel.isHidden(), `${kind}: a press outside closes the list`);
  if (kind === 'mouse') {
    await find();
    // Out of the results by keyboard: the next thing that takes focus after the box.
    await page.evaluate(() => [...document.querySelectorAll('main a')].find((a) => !a.closest('.cp-find')).focus());
    say(await panel.isHidden(), 'keyboard: the list closes when focus goes on to another link');
  }
  // The contents bar shows on narrow screens only.
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`${SITE}${FRONT}`);
  await page.evaluate(() => window.scrollTo(0, 1500));
  const bar = page.locator('[data-k-part="parts"]'), line = bar.locator('a').last();
  await bar.locator('summary').click();
  const part = await line.getAttribute('href');
  await press(kind, line);
  await page.waitForTimeout(500);
  say(new URL(page.url()).hash === part, `${kind}: a line of the contents bar goes to ${part}`);
  await context.close();
}
await browser.close();
process.exit(wrong ? 1 : 0);
