// The Fax Desk at work in a real browser. Run by hand, after a build, because it needs a browser:
//
//   node tests/browser/fax-desk.mjs <folder that holds node_modules/playwright-core> [--dist <folder>] [--webkit <program>] [--pictures <folder>]
//
// Nothing is served: the browser asks for an invented address, and this script answers each request with a file
// of the build, with the headers of public/_headers applied as the host applies them. It opens invented files,
// sorts them with the keyboard and with the mouse, saves them, and reads what was saved with other programs
// (poppler's pdftotext and pdfinfo, and unzip, when they are installed). It fails when:
//   - the browser makes any request after the tool is ready, from the page or from a worker;
//   - the policy served does not hold connect-src 'none', or the policy has to refuse something;
//   - anything is written to cookies, storage, a database or a cache, or to the console;
//   - the address or the title of the page changes;
//   - a file name, a typed name or words from a page are still in memory after the desk is cleared, or the
//     memory that held the files is not let go;
//   - a saved file does not hold the right pages, in the right order, turned the right way;
//   - a button or a key takes, turns or moves a page that is neither chosen nor open in the large view;
//   - a page the browser could not draw, or not in full, is called blank;
//   - a saved page that differs from the one on the screen is offered;
//   - anything of a fax is there after the page is left and opened again with the Back button;
//   - 200 pages make the page slow to answer a key.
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
  console.error('usage: node tests/browser/fax-desk.mjs <folder that holds node_modules/playwright-core> [--dist <folder>] [--webkit <program>] [--pictures <folder>]');
  process.exit(2);
}
const { chromium, webkit } = createRequire(join(resolve(tools), 'package.json'))('playwright-core');
const dist = resolve(option('--dist') ?? join(root, 'dist'));
const shots = option('--pictures');
const PAGE = '/tools/fax-desk/';
// Holds the invented files and what was saved from them. It is left in the computer's temporary folder.
const scratch = mkdtempSync(join(tmpdir(), 'fax-desk-'));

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
/** Puts another script in the place of the saving worker, or makes it late, for one test. It is given the worker's own script. */
let instead = null;
const origin = 'https://fax-desk.test';
async function answer(route) {
  const url = new URL(route.request().url());
  if (url.origin !== origin) return route.abort();
  const path = decodeURIComponent(url.pathname);
  const file = join(dist, path.endsWith('/') ? `${path}index.html` : path);
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) return route.fulfill({ status: 404, body: 'Not found' });
  const other = instead && /^\/_astro\/worker-/.test(path) ? await instead(readFileSync(file, 'utf8')) : null;
  return route.fulfill({ status: 200, headers: { ...headersFor(path), 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }, body: other ?? readFileSync(file) });
}
/** A new, empty browser profile that finds the build at the invented address. */
async function profile(engine, how = {}) {
  const context = await engine.newContext(how);
  await context.route('**/*', answer);
  return context;
}

// ---------- Invented files ----------

const held = { exports: {} };
new Function('module', 'exports', readFileSync(join(root, 'vendor/pdf-lib.min.js'), 'utf8'))(held, held.exports);
const lib = held.exports;

/** Words no other file has, to look for in memory afterwards. */
const SECRET = 'Quillwort Zebrafinch';
/** A PDF whose pages say which file and page they are. */
async function invented(letter, count, { turned = [], blank = [] } = {}) {
  const doc = await lib.PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(lib.StandardFonts.Helvetica);
  for (let i = 1; i <= count; i++) {
    const page = doc.addPage([612, 792]);
    if (turned.includes(i)) page.setRotation(lib.degrees(270));
    if (blank.includes(i)) continue;
    page.drawText(`Page ${letter}${i}`, { x: 60, y: 660, size: 40, font });
    page.drawText(`Patient: ${SECRET}, invented for a test`, { x: 60, y: 620, size: 14, font });
  }
  return Buffer.from(await doc.save());
}
/** A PDF as a fax server makes one: each page one large black and white picture, all different. */
async function scanned(count) {
  const doc = await lib.PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(lib.StandardFonts.Helvetica);
  let seed = 11;
  for (let i = 1; i <= count; i++) {
    const page = doc.addPage([609.88, 792]);
    const [w, h] = [1728, 2200];
    const dots = new Uint8Array((w / 8) * h).fill(255);
    for (let line = 0; line < 55; line++) {
      for (let byte = 14; byte < 200; byte++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        if (seed % 6 === 0) continue;
        for (let y = 0; y < 22; y++) dots[(150 + line * 36 + y) * (w / 8) + byte] = (seed >> (y % 11)) & 255;
      }
    }
    const picture = doc.context.register(doc.context.flateStream(dots, { Type: 'XObject', Subtype: 'Image', Width: w, Height: h, BitsPerComponent: 1, ColorSpace: 'DeviceGray' }));
    page.node.setXObject(lib.PDFName.of('Scan'), picture);
    page.pushOperators(lib.pushGraphicsState(), lib.concatTransformationMatrix(609.88, 0, 0, 792, 0, 0), lib.drawObject('Scan'), lib.popGraphicsState());
    page.drawText(`Page S${i}`, { x: 60, y: 760, size: 14, font });
  }
  return Buffer.from(await doc.save());
}
const tiffs = JSON.parse(readFileSync(join(root, 'tests/fax-desk/tiffs.json'), 'utf8')).files;
/** Puts a file on the disk to be opened from there, as a person's file is. Handing the bytes over by script would hold the page up. */
let folders = 0;
function file(name, bytes) {
  const folder = join(scratch, `in-${++folders}`);
  mkdirSync(folder);
  writeFileSync(join(folder, name), bytes);
  return join(folder, name);
}

// ---------- Reading what was saved, with other programs ----------

const have = (program) => {
  try {
    execFileSync('which', [program], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
};
const poppler = have('pdftotext') && have('pdfinfo');
const zipReader = have('unzip');
/** What each page of a PDF says ("A3", or its title in the sample) and how it is turned. */
async function reads(bytes) {
  if (!poppler) {
    const doc = await lib.PDFDocument.load(bytes);
    return doc.getPages().map((p) => ({ says: '?', turn: p.getRotation().angle }));
  }
  const path = join(scratch, 'read.pdf');
  writeFileSync(path, bytes);
  const text = execFileSync('pdftotext', ['-layout', path, '-'], { encoding: 'utf8' }).split('\f');
  const info = execFileSync('pdfinfo', ['-f', '1', '-l', '9999', path], { encoding: 'utf8' });
  return [...info.matchAll(/^Page\s+(\d+) rot:\s+(\d+)/gm)].map((m, i) => ({ says: /Page ([A-Z]\d+)/.exec(text[i] ?? '')?.[1] ?? (text[i] ?? '').split('\n').filter((line) => line.trim() !== '')[1]?.trim() ?? '', turn: Number(m[2]) }));
}
const say = (pages) => pages.map((p) => `${p.says}${p.turn ? `@${p.turn}` : ''}`).join(' ');

// ---------- Watching ----------

const WATCH = () => {
  const writes = [];
  Object.defineProperty(window, 'watched', { value: writes });
  for (const name of ['setItem', 'removeItem', 'clear']) {
    const was = Storage.prototype[name];
    Storage.prototype[name] = function (...args) {
      writes.push(`Storage.${name}`);
      return was.apply(this, args);
    };
  }
  const cookie = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
  Object.defineProperty(Document.prototype, 'cookie', { get: cookie.get, set: (v) => (writes.push('cookie'), cookie.set.call(document, v)) });
  for (const [type, method] of [[window.IDBFactory, 'open'], [window.CacheStorage, 'open'], [window.ServiceWorkerContainer, 'register'], [window.History, 'pushState'], [window.History, 'replaceState']]) {
    if (!type) continue;
    const was = type.prototype[method];
    type.prototype[method] = function (...args) {
      writes.push(method);
      return was.apply(this, args);
    };
  }
  document.addEventListener('securitypolicyviolation', (e) => writes.push(`policy refused ${e.violatedDirective}: ${e.blockedURI}`));
  const long = [];
  Object.defineProperty(window, 'longTasks', { value: long });
  try {
    new PerformanceObserver((list) => list.getEntries().forEach((e) => long.push(Math.round(e.duration)))).observe({ type: 'longtask' });
  } catch {
    // Not in every browser.
  }
};

function shell() {
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  if (process.env.CHROMIUM) return { executablePath: process.env.CHROMIUM };
  if (existsSync(cache)) {
    for (const folder of readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse()) {
      for (const sub of readdirSync(join(cache, folder)).filter((d) => d.startsWith('chrome-'))) {
        for (const name of ['headless_shell', 'chrome-headless-shell']) if (existsSync(join(cache, folder, sub, name))) return { executablePath: join(cache, folder, sub, name) };
      }
    }
  }
  return { channel: 'chrome' };
}

/** Opens the page and gives back what the tests use. `log` fills with every request after the tool is ready. */
async function openDesk(browser, { deep = false, ...how } = {}) {
  const context = await profile(browser, { acceptDownloads: true, viewport: { width: 1440, height: 900 }, ...how });
  await context.addInitScript(WATCH);
  const page = await context.newPage();
  const log = { before: [], after: [], said: [], workers: new Map() };
  let ready = false;
  const note = (what) => (ready ? log.after : log.before).push(what);
  context.on('request', (r) => note(r.url()));
  page.on('websocket', (ws) => note(ws.url()));
  page.on('console', (m) => log.said.push(`${m.type()} ${m.text()}`));
  page.on('pageerror', (e) => log.said.push(`error ${e}`));
  let cdp;
  let toWorker;
  if (deep) {
    // The browser's own log, of the page and of each worker, read apart from the driver's.
    cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    cdp.on('Network.requestWillBeSent', (e) => note(e.request.url));
    let id = 0;
    const waiting = new Map();
    const chunks = new Map();
    toWorker = (sessionId, method, params = {}) =>
      new Promise((done, fail) => {
        waiting.set(++id, { done, fail });
        cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) }).catch(fail);
      });
    toWorker.chunks = chunks;
    cdp.on('Target.attachedToTarget', (e) => {
      log.workers.set(e.sessionId, `${e.targetInfo.type} ${new URL(e.targetInfo.url).pathname}${ready ? ' (late)' : ''}`);
      chunks.set(e.sessionId, []);
      for (const method of ['Network.enable', 'Runtime.enable', 'Log.enable']) toWorker(e.sessionId, method).catch(() => {});
    });
    cdp.on('Target.receivedMessageFromTarget', (e) => {
      const m = JSON.parse(e.message);
      if (m.id) return m.error ? waiting.get(m.id)?.fail(new Error(m.error.message)) : waiting.get(m.id)?.done(m.result);
      if (m.method === 'Network.requestWillBeSent') note(m.params.request.url);
      if (m.method === 'Network.webSocketCreated') note(m.params.url);
      if (m.method === 'Runtime.consoleAPICalled') log.said.push(`worker ${m.params.type} ${JSON.stringify(m.params.args.map((a) => a.value))}`);
      if (m.method === 'Log.entryAdded') log.said.push(`worker log ${m.params.entry.text}`);
      if (m.method === 'HeapProfiler.addHeapSnapshotChunk') chunks.get(e.sessionId)?.push(m.params.chunk);
    });
    await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: false });
  }
  const response = await page.goto(origin + PAGE, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.querySelector('#fd-file').disabled, undefined, { timeout: 60_000 });
  if ((await page.textContent('#fd-selftest-say')) !== 'Passed its own test') throw new Error('a file could be opened before the tool had passed its own test');
  await page.waitForTimeout(400);
  ready = true;
  const desk = {
    context,
    page,
    log,
    cdp,
    toWorker,
    policy: response.headers()['content-security-policy'] ?? '',
    async open(...files) {
      await page.setInputFiles('#fd-file', files);
      await page.waitForFunction(() => document.querySelector('#fd-working').hidden && document.querySelector('#fd-file').value === '', undefined, { timeout: 120_000 });
    },
    /** What is on the desk, in the words of its tiles: "1 2 | 3". */
    chosen: () => page.$$eval('.fd-tile[aria-selected="true"]', (t) => t.map((x) => x.querySelector('.fd-number').textContent).join(' ')),
    /** What the bar says was done, and how many pages are chosen. */
    says: async () => (await page.textContent('.fd-say')).trim(),
    look: () => page.waitForFunction(() => document.querySelector('#fd-blank-say').textContent !== '' && !/Looking/.test(document.querySelector('#fd-blank-say').textContent), undefined, { timeout: 180_000 }),
    state: () => page.$$eval('.fd-group', (groups) => groups.map((g) => [...g.querySelectorAll('.fd-tile')].map((t) => t.querySelector('.fd-number').textContent).join(' ')).join(' | ')),
    count: () => page.$$eval('.fd-tile', (t) => t.length),
    async keys(...list) {
      for (const key of list) await page.keyboard.press(key);
    },
    async saved(press) {
      const [got] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), press()]);
      return { name: got.suggestedFilename(), bytes: readFileSync(await got.path()) };
    },
    ready: (n) => page.waitForFunction((n) => document.querySelectorAll('.fd-saves > li').length === n, n, { timeout: 120_000 }),
  };
  return desk;
}
/** The requests in a log that go anywhere: a saved file is handed over by a blob: address, inside the browser. */
const outward = (list) => list.filter((url) => !url.startsWith('blob:'));
async function quiet(desk, where) {
  await desk.page.waitForTimeout(300);
  equal(outward(desk.log.after), [], `${where}: no request after the tool was ready`);
  equal(desk.log.said, [], `${where}: nothing in the console`);
  equal(await desk.page.evaluate(() => window.watched), [], `${where}: nothing written to storage, nothing refused by the policy`);
}

// ---------- Memory ----------

/** Two things about a program's memory: the size of the raw bytes it holds, and which of some words are in it. */
function look(text, words) {
  const snap = JSON.parse(text);
  const fields = snap.snapshot.meta.node_fields;
  const [name, self] = [fields.indexOf('name'), fields.indexOf('self_size')];
  let raw = 0;
  for (let i = 0; i < snap.nodes.length; i += fields.length) if (snap.strings[snap.nodes[i + name]] === 'system / JSArrayBufferData') raw += snap.nodes[i + self];
  return { raw, found: words.filter((w) => snap.strings.some((s) => s.includes(w))) };
}
async function memory(desk, words) {
  const out = {};
  const chunks = [];
  const hear = (e) => chunks.push(e.chunk);
  desk.cdp.on('HeapProfiler.addHeapSnapshotChunk', hear);
  await desk.cdp.send('HeapProfiler.collectGarbage');
  await desk.cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  desk.cdp.off('HeapProfiler.addHeapSnapshotChunk', hear);
  out.page = look(chunks.join(''), words);
  for (const [session, name] of desk.log.workers) {
    desk.toWorker.chunks.set(session, []);
    await desk.toWorker(session, 'HeapProfiler.collectGarbage');
    await desk.toWorker(session, 'HeapProfiler.takeHeapSnapshot', { reportProgress: false });
    out[/pdfjs/.test(name) ? 'drawing worker' : 'saving worker'] = look(desk.toWorker.chunks.get(session).join(''), words);
  }
  return out;
}

// ---------- The tests ----------

const browser = await chromium.launch(shell());
console.log(`Chromium ${browser.version()}, ${poppler ? 'saved files read by poppler' : 'poppler is not installed: saved files read by pdf-lib alone'}`);

/** One fax split into named files, with the keyboard alone. */
async function split(engine, label) {
  const desk = await openDesk(engine);
  const { page } = desk;
  await page.focus('#fd-sample');
  await desk.keys('Enter');
  await page.waitForFunction(() => !document.querySelector('#fd-loaded').hidden);
  await page.waitForFunction(() => document.activeElement?.id === 'fd-next');
  await desk.keys('Enter');
  await page.waitForSelector('#fd-step-2:not([hidden])');
  await page.waitForFunction(() => !document.querySelector('#fd-blank-choose').hidden, undefined, { timeout: 30_000 });
  equal(await page.textContent('#fd-blank-say'), '1 page looks blank.', `${label}, split: the blank page of the sample is found, and no other`);
  // From the heading, Tab goes to the page the keyboard is on.
  for (let i = 0; i < 30 && !(await page.evaluate(() => document.activeElement?.classList.contains('fd-tile'))); i++) await desk.keys('Tab');
  check(await page.evaluate(() => document.activeElement?.classList.contains('fd-tile')), `${label}, split: Tab reaches the pages`);
  await desk.keys('Space', 'Delete', 'ArrowRight', 'ArrowRight');
  equal(await desk.state(), '2 3 4 5 6 7 8 9', `${label}, split: Delete removes the cover page`);
  await desk.keys('Delete', 'Space', 'n', 'ArrowRight', 'r', 'ArrowRight', 'n');
  equal(await desk.state(), '2 3 | 5 6 | 7 8 9', `${label}, split: N starts a file at each patient`);
  await desk.keys('Control+z', 'Control+z', 'Control+Shift+z', 'Control+Shift+z');
  equal(await desk.state(), '2 3 | 5 6 | 7 8 9', `${label}, split: undo and redo end where they began`);
  const names = ['Referral', 'Lab report', 'Records request'];
  const inputs = await page.$$('.fd-group-head input');
  for (const [i, name] of names.entries()) await inputs[i].fill(name);
  if (shots && engine === browser) await page.screenshot({ path: join(shots, 'work-split.png') });
  await page.focus('#fd-next');
  await desk.keys('Enter');
  await desk.ready(3);
  const all = [];
  for (const [i, want] of ['Referral.pdf', 'Lab report.pdf', 'Records request.pdf'].entries()) {
    const got = await desk.saved(async () => {
      await page.focus(`.fd-saves > li:nth-child(${i + 1}) button`);
      await desk.keys('Enter');
    });
    equal(got.name, want, `${label}, split: file ${i + 1} is saved as ${want}`);
    all.push(await reads(got.bytes));
  }
  if (poppler) equal(all.map(say), ['Referral to cardiology Referral, medicines and history', 'Lab report Lab report, table of results', 'Request for records Request for records, what to send Request for records, signature'], `${label}, split: each file holds its patient's pages, in order, and the sideways page stands upright`);
  check(/9 pages opened, 7 in these files\. 2 pages are left out: pages 1 and 4\./.test(await page.textContent('#fd-out')), `${label}, split: the page says which pages are left out`, await page.textContent('.k-tool-verdict'));
  if (zipReader) {
    const zip = await desk.saved(() => page.click('.fd-zip button'));
    const path = join(scratch, 'all.zip');
    writeFileSync(path, zip.bytes);
    check(/No errors detected/.test(execFileSync('unzip', ['-t', path], { encoding: 'utf8' })), `${label}, split: the .zip is whole`);
    equal(execFileSync('unzip', ['-Z1', path], { encoding: 'utf8' }).trim().split('\n'), ['Referral.pdf', 'Lab report.pdf', 'Records request.pdf'], `${label}, split: the .zip holds the three files`);
  }
  await quiet(desk, `${label}, split`);
  await desk.context.close();
}

/** Several files joined into one packet, with the mouse and with the keyboard. */
async function join3(engine, label) {
  const files = [file('letter.pdf', await invented('A', 2)), file('labs.pdf', await invented('B', 3, { turned: [2] })), file('notes.pdf', await invented('C', 2))];
  for (const way of ['mouse', 'keyboard']) {
    // A tall window, so that a page can be dragged past two files without scrolling.
    const desk = await openDesk(engine, { viewport: { width: 1440, height: 1800 } });
    const { page } = desk;
    await desk.open(...files);
    await page.click('#fd-next');
    if (way === 'mouse') {
      // The third file goes up one place, page B2 is turned upright, and the first page of the labs is dragged to the front.
      await page.click('.fd-group:nth-child(3) .fd-group-do button[title="Move this file up"]');
      await page.click('.fd-tile[aria-label^="Page 2 of 3, labs.pdf"]');
      await page.click('#fd-do-right');
      const from = page.locator('.fd-tile[aria-label^="Page 1 of 3, labs.pdf"]');
      await from.scrollIntoViewIfNeeded();
      await from.dragTo(page.locator('.fd-tile[aria-label^="Page 1 of 2, letter.pdf"]'), { targetPosition: { x: 12, y: 60 } });
      await page.click('#fd-do-join');
    } else {
      await page.focus('.fd-tile[tabindex="0"]');
      // B1 goes to the front. C1 and C2 are chosen together and go before B2. B2 is turned, and its file joined to the one above.
      await desk.keys('ArrowRight', 'ArrowRight', '[', '[', '[', 'End', 'Shift+ArrowLeft', '[', '[', '[', 'ArrowRight', 'ArrowRight', 'r', 'j');
    }
    equal(await page.$$eval('.fd-tile', (t) => t.map((x) => /Page (\d) of \d, (\w)/.exec(x.getAttribute('aria-label')).slice(1).reverse().join('')).join(' ')), 'l1 l1 l2 n1 n2 l2 l3', `${label}, join by ${way}: the pages stand in the order asked for`);
    await page.click('#fd-next');
    await desk.ready(1);
    const got = await desk.saved(() => page.click('.fd-saves button'));
    equal(got.name, 'document-1.pdf', `${label}, join by ${way}: one file`);
    if (poppler) equal(say(await reads(got.bytes)), 'B1 A1 A2 C1 C2 B2 B3', `${label}, join by ${way}: every page in its place, and the sideways page upright`);
    await quiet(desk, `${label}, join by ${way}`);
    await desk.context.close();
  }
}

/** Buttons and keys work on the pages that are chosen, or on the page open in the large view, and on no other. */
async function chosenOnly(engine, label) {
  const desk = await openDesk(engine);
  const { page } = desk;
  await desk.open(file('nine.pdf', await invented('A', 9)));
  await page.click('#fd-next');
  const all = '1 2 3 4 5 6 7 8 9';
  const tile = (n) => page.click(`.fd-tile[aria-label^="Page ${n} of 9"]`);
  equal([await desk.chosen(), await desk.says()], ['', 'No page is chosen. Click a page to choose it.'], `${label}, choosing: no page is chosen to begin with, and the bar says so`);
  for (const [button, nothing] of [['cut', 'no new file was started'], ['left', 'nothing was turned'], ['right', 'nothing was turned'], ['earlier', 'nothing was moved'], ['later', 'nothing was moved'], ['remove', 'nothing was removed']]) {
    // The driver clicks no button that says it is off, as these do. A person can.
    await page.click(`#fd-do-${button}`, { force: true });
    equal([await desk.state(), await desk.says()], [all, `No page is chosen, so ${nothing}. Click a page to choose it.`], `${label}, choosing: "${button}" with no page chosen does nothing and says so`);
  }
  await page.focus('.fd-tile[tabindex="0"]');
  await desk.keys('Delete', 'Backspace', 'r', 'l', 'n', 'j', '[', ']');
  equal([await desk.state(), await page.isDisabled('#fd-do-undo')], [all, true], `${label}, choosing: no key does anything to a page that only has the focus`);

  await tile(3);
  await page.dblclick('#fd-do-remove', { force: true });
  equal([await desk.state(), await desk.chosen()], ['1 2 4 5 6 7 8 9', ''], `${label}, choosing: a double click on Remove takes the chosen page and no other`);
  equal(await desk.says(), '1 page removed. Undo puts it back. No page is chosen, so nothing was removed. Click a page to choose it.', `${label}, choosing: the bar says what was removed, and how to put it back`);
  check(await page.isVisible('#fd-did'), `${label}, choosing: and it can be seen`);
  await page.click('#fd-do-undo');
  equal(await desk.state(), all, `${label}, choosing: Undo puts it back`);

  await tile(5);
  await page.keyboard.down('Delete');
  for (let i = 0; i < 6; i++) await page.keyboard.down('Delete');
  await page.keyboard.up('Delete');
  equal([await desk.state(), await desk.chosen()], ['1 2 3 4 6 7 8 9', ''], `${label}, choosing: a held Delete key takes one page`);
  await desk.keys('r');
  equal(await page.$$eval('.fd-tile', (t) => t.filter((x) => /turned/.test(x.getAttribute('aria-label'))).length), 0, `${label}, choosing: R after it turns nothing`);
  await page.click('#fd-do-undo');

  const four = async () => {
    await tile(3);
    await page.click('.fd-tile[aria-label^="Page 6 of 9"]', { modifiers: ['Shift'] });
  };
  await four();
  equal([await desk.chosen(), await desk.says()], ['3 4 5 6', 'Undone. 4 pages chosen.'], `${label}, choosing: Shift and a click choose a row of pages`);
  await page.focus('.fd-tile[aria-label^="Page 6 of 9"]');
  await desk.keys('Enter');
  await page.waitForSelector('#fd-big-page canvas');
  await page.click('#fd-big-right');
  equal(await page.$$eval('.fd-tile', (t) => t.filter((x) => /turned/.test(x.getAttribute('aria-label'))).map((x) => x.querySelector('.fd-number').textContent).join(' ')), '6', `${label}, choosing: the large view turns the page it shows, not the four that are chosen`);
  await page.click('#fd-big-cut');
  equal(await desk.state(), '1 2 3 4 5 | 6 7 8 9', `${label}, choosing: and starts a file at the page it shows`);
  await page.focus('#fd-big-page');
  await desk.keys('Delete', 'Delete', 'Delete');
  equal([await desk.state(), await page.isHidden('#fd-big'), await desk.chosen()], ['1 2 3 4 5 | 7 8 9', true, ''], `${label}, choosing: and removes that page alone, once, and closes`);
  await quiet(desk, `${label}, choosing`);
  await desk.context.close();
}

/** Pages with a part that cannot be read, beside a page that is blank. */
async function broken() {
  const doc = await lib.PDFDocument.create({ updateMetadata: false });
  const name = (text) => lib.PDFName.of(text);
  const junk = Uint8Array.from({ length: 400 }, (_, i) => (i * 37) & 255);
  const [w, h] = [864, 1100];
  const dots = Uint8Array.from({ length: (w / 8) * h }, (_, i) => (i % 24 < 12 ? (i * 73) & 255 : 255));
  const packed = doc.context.flateStream(dots).contents;
  const picture = (dict, data) => {
    const page = doc.addPage([612, 792]);
    page.node.setXObject(name('Im1'), doc.context.register(lib.PDFRawStream.of(doc.context.obj({ Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: 'DeviceGray', ...dict }), data)));
    page.node.set(name('Contents'), doc.context.register(doc.context.stream('q 612 0 0 792 0 0 cm /Im1 Do Q')));
  };
  picture({ BitsPerComponent: 1, Filter: 'FlateDecode' }, packed);
  picture({ BitsPerComponent: 1, Filter: 'FlateDecode' }, packed.map((b, i) => (i === 3 ? b ^ 4 : b)));
  picture({ BitsPerComponent: 1, Filter: 'FlateDecode' }, packed.slice(0, 30));
  picture({ BitsPerComponent: 8, Filter: 'DCTDecode' }, junk);
  picture({ BitsPerComponent: 1, Filter: 'JBIG2Decode' }, junk);
  picture({ BitsPerComponent: 1, Filter: 'CCITTFaxDecode', DecodeParms: { K: -1, Columns: w, Rows: h } }, junk);
  // Words in a font that is not in the file, in a coding the page would have to load.
  const words = doc.addPage([612, 792]);
  const info = doc.context.obj({ Supplement: 2 });
  info.set(name('Registry'), lib.PDFString.of('Adobe'));
  info.set(name('Ordering'), lib.PDFString.of('Japan1'));
  const descriptor = doc.context.register(doc.context.obj({ Type: 'FontDescriptor', FontName: 'HeiseiMin-W3', Flags: 4, FontBBox: [0, -200, 1000, 900], ItalicAngle: 0, Ascent: 800, Descent: -200, CapHeight: 700, StemV: 80 }));
  const glyphs = doc.context.obj({ Type: 'Font', Subtype: 'CIDFontType0', BaseFont: 'HeiseiMin-W3', FontDescriptor: descriptor });
  glyphs.set(name('CIDSystemInfo'), info);
  words.node.setFontDictionary(name('F1'), doc.context.register(doc.context.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'HeiseiMin-W3-90ms-RKSJ-H', Encoding: '90ms-RKSJ-H', DescendantFonts: [doc.context.register(glyphs)] })));
  words.node.set(name('Contents'), doc.context.register(doc.context.stream('BT /F1 24 Tf 60 600 Td <8ab38ed28e52936391be9859> Tj ET')));
  doc.addPage([612, 792]);
  return Buffer.from(await doc.save());
}
async function neverBlank(engine, label) {
  const desk = await openDesk(engine);
  const { page } = desk;
  await desk.open(file('broken.pdf', await broken()));
  await page.click('#fd-next');
  await desk.look();
  const flags = await page.$$eval('.fd-tile', (t) => t.map((x) => (/Looks blank/.test(x.textContent) ? 'blank' : /Not shown in full/.test(x.textContent) ? 'not shown' : 'good')));
  equal(flags, ['good', 'not shown', 'not shown', 'not shown', 'not shown', 'not shown', 'not shown', 'blank'], `${label}, blank pages: a page that could not be drawn is never called blank`);
  equal(await page.textContent('#fd-blank-say'), '1 page looks blank. 6 pages could not be shown in full and are kept.', `${label}, blank pages: and the list says so`);
  await page.click('.fd-tile[aria-label^="Page 4 of 8"]');
  equal(await page.textContent('#fd-pane-note'), 'Something on this page could not be shown here. The page is kept, and saved as it is.', `${label}, blank pages: and so does the page beside it`);
  await page.click('#fd-blank-choose');
  equal(await desk.chosen(), '8', `${label}, blank pages: only the page that is blank is chosen for removal`);
  await quiet(desk, `${label}, blank pages`);
  await desk.context.close();
}

/** Two files with one name; and one picture that runs across two pages, put into two files. */
async function shared(engine, label) {
  const doc = await lib.PDFDocument.create({ updateMetadata: false });
  const dots = Uint8Array.from({ length: 108 * 400 }, (_, i) => (i * 73) & 255);
  const picture = doc.context.register(doc.context.flateStream(dots, { Type: 'XObject', Subtype: 'Image', Width: 864, Height: 400, BitsPerComponent: 1, ColorSpace: 'DeviceGray' }));
  for (const down of [-792, 0, null]) {
    const page = doc.addPage([612, 792]);
    if (down === null) continue;
    page.node.setXObject(lib.PDFName.of('Im1'), picture);
    page.node.set(lib.PDFName.of('Contents'), doc.context.register(doc.context.stream(`q 612 0 0 1584 0 ${down} cm /Im1 Do Q`)));
  }
  const desk = await openDesk(engine);
  const { page } = desk;
  await desk.open(file('fax.pdf', Buffer.from(await doc.save())), file('fax.pdf', await invented('B', 2)));
  equal(await page.$$eval('#fd-files strong', (s) => s.map((x) => x.textContent)), ['fax.pdf', 'fax.pdf (2)'], `${label}, two files of one name: the second has a number`);
  await page.click('#fd-next');
  await page.click('.fd-tile[aria-label^="Page 2 of 3, fax.pdf"]');
  check(/shares a picture or drawing with page 1\. All of it goes into every file that holds this page\./.test(await page.textContent('#fd-pane-note')), `${label}, a picture across two pages: the page says that all of it goes along`, await page.textContent('#fd-pane-note'));
  const line = async (files) => {
    await page.click('#fd-next');
    await desk.ready(files);
    const said = await page.$$eval('#fd-out .fd-note', (p) => p.map((x) => x.textContent));
    await page.click('#fd-steps [data-go="2"]');
    return said;
  };
  equal(await line(2), [], `${label}, a picture across two pages: nothing to say while both are in one file`);
  await page.click('.fd-tile[aria-label^="Page 2 of 3, fax.pdf"]');
  await page.click('#fd-do-cut');
  equal(await line(3), ['Files 1 and 2 share a picture or drawing with pages that are not in them. All of it goes along, also a part you do not see on the page.'], `${label}, a picture across two pages: the save step names the files when they are parted`);
  await quiet(desk, `${label}, a picture across two pages`);
  await desk.context.close();
}

/** A saving worker that puts the wrong page in a file, of the same shape. */
async function wrongPage(engine, label) {
  instead = (own) => `self.addEventListener('message', (e) => { if (e.data.type === 'build') for (const f of e.data.files) for (const p of f) p.index = 1 - p.index; });\n${own}`;
  const desk = await openDesk(engine);
  instead = null;
  await desk.open(file('two.pdf', await invented('A', 2)));
  await desk.page.click('#fd-straight');
  await desk.page.waitForSelector('#fd-out .k-tool-problem', { timeout: 60_000 }).catch(() => {});
  equal([await desk.page.$$eval('.fd-saves > li', (l) => l.length), await desk.page.$$eval('#fd-out .k-tool-problem', (p) => p.map((x) => x.textContent))], [0, ['Page 1 of file 1 did not come out the way the screen shows it, so nothing is offered to save. Go back and take that page out, or sort this fax in another program.']], `${label}, a wrong page in a file: it is found and not offered`);
  await desk.context.close();
}

/** Leaving the page and coming back with the Back button. */
async function leaving(engine, label) {
  const empty = (page) => page.evaluate(() => ({ files: document.querySelectorAll('#fd-files .k-tool-file').length, pages: document.querySelectorAll('.fd-tile').length, pictures: document.querySelectorAll('canvas').length, named: document.body.textContent.includes('zz-left') }));
  const nothing = { files: 0, pages: 0, pictures: 0, named: false };
  const back = (page) => page.waitForFunction(() => !document.querySelector('#fd-file').disabled && document.querySelector('#fd-selftest-say').textContent === 'Passed its own test', undefined, { timeout: 60_000 });
  const event = (page, type) => page.evaluate((type) => void window.dispatchEvent(new PageTransitionEvent(type, { persisted: true })), type);

  // What a browser does that keeps the page whole in memory, step by step.
  let desk = await openDesk(engine);
  let { page } = desk;
  await desk.open(file('zz-left.pdf', await invented('A', 4)));
  await page.click('#fd-next');
  await page.click('.fd-tile[aria-label^="Page 2 of 4"]');
  await page.waitForSelector('#fd-pane-page canvas');
  await page.click('#fd-pane-large');
  await page.waitForSelector('#fd-big-page canvas');
  await event(page, 'pagehide');
  equal(await empty(page), nothing, `${label}, leaving: nothing of the fax is on the page that is put away`);
  await page.evaluate(() => (window.old = true));
  await event(page, 'pageshow');
  await page.waitForFunction(() => !window.old);
  await back(page);
  equal(await empty(page), nothing, `${label}, leaving: the page that is brought back starts empty`);
  await desk.open(file('after.pdf', await invented('B', 2)));
  equal(await page.$$eval('#fd-files .k-tool-file', (l) => l.length), 1, `${label}, leaving: and opens a file as before`);
  await desk.context.close();

  // Left in the middle of the work.
  desk = await openDesk(engine);
  ({ page } = desk);
  await page.setInputFiles('#fd-file', [file('zz-left.pdf', await scanned(40)), file('zz-left-2.pdf', await scanned(10))]);
  await event(page, 'pagehide');
  await page.waitForTimeout(1500);
  equal(await empty(page), nothing, `${label}, leaving: a file still being opened does not arrive afterwards`);
  await desk.context.close();

  // The buttons of the browser itself.
  desk = await openDesk(engine);
  ({ page } = desk);
  await page.evaluate(() => window.addEventListener('pageshow', (e) => (window.brought = e.persisted)));
  await desk.open(file('zz-left.pdf', await invented('A', 4)));
  await page.click('#fd-next');
  await page.goto(`${origin}/tools/`);
  await page.goBack();
  await back(page);
  equal(await empty(page), nothing, `${label}, leaving: Back shows an empty desk`);
  await desk.context.close();
}

/** A file dropped while a page is open large. */
async function dropped(engine, label) {
  const desk = await openDesk(engine);
  const { page } = desk;
  await desk.open(file('first.pdf', await invented('A', 2)));
  await page.click('#fd-next');
  await page.click('.fd-tile[aria-label^="Page 1 of 2"]');
  await page.click('#fd-pane-large');
  await page.waitForSelector('#fd-big-page canvas');
  await page.evaluate((list) => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array(list)], 'second.pdf', { type: 'application/pdf' }));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }));
  }, [...(await invented('B', 2))]);
  await page.waitForFunction(() => document.querySelectorAll('#fd-files .k-tool-file').length === 2, undefined, { timeout: 60_000 });
  equal(await page.isHidden('#fd-big'), true, `${label}, a file dropped on the large view: the view closes`);
  await page.click('#fd-next', { timeout: 5000 });
  equal(await desk.count(), 4, `${label}, a file dropped on the large view: and the page can be used`);
  await quiet(desk, `${label}, a file dropped on the large view`);
  await desk.context.close();
}

/** Fax TIFFs saved as PDF, with nothing to sort. */
async function convert(engine, label) {
  const desk = await openDesk(engine);
  const { page } = desk;
  await desk.open(file('one.tif', Buffer.from(tiffs['g3-2d-fill-lsb-II'], 'base64')), file('two.tiff', Buffer.from(tiffs['g4-lsb-MM'], 'base64')));
  await page.focus('#fd-straight');
  await desk.keys('Enter');
  await desk.ready(2);
  const got = await desk.saved(() => page.click('.fd-saves > li:nth-child(2) button'));
  const path = join(scratch, 'tiff.pdf');
  writeFileSync(path, got.bytes);
  if (poppler) {
    const info = execFileSync('pdfinfo', [path], { encoding: 'utf8' });
    check(/Pages:\s+3\b/.test(info) && /Page size:\s+36\.70\d x 44\.81\d pts/.test(info), `${label}, TIFF: three pages in the shape of the paper`, info);
    const images = execFileSync('pdfimages', ['-list', path], { encoding: 'utf8' });
    check((images.match(/104\s+61\s+gray\s+1\s+1\s+ccitt/g) ?? []).length === 3, `${label}, TIFF: every dot of each page, packed as a fax`, images);
  }
  await quiet(desk, `${label}, TIFF`);
  await desk.context.close();
}

/** Files that are not opened, told in plain words, beside one that is. */
async function refuse(engine, label) {
  const desk = await openDesk(engine);
  const { page } = desk;
  const good = await invented('A', 2);
  const g4 = Buffer.from(tiffs['g4-msb-II'], 'base64');
  const encrypted = Buffer.from(good.toString('latin1').replace(/\/Root 1 0 R|\/Root \d+ 0 R/, (m) => `${m} /Encrypt 1 0 R`), 'latin1');
  await desk.open(file('good.pdf', good), file('cut.pdf', good.subarray(0, good.length >> 1)), file('cut.tif', g4.subarray(0, g4.length >> 1)), file('letter.pdf', Buffer.from('Dear front desk')), file('locked.pdf', encrypted), file('empty.pdf', Buffer.alloc(0)));
  const said = await page.$$eval('#fd-problem p', (p) => p.map((x) => x.textContent));
  equal(said.length, 5, `${label}, refusals: five of six files are turned away`);
  for (const line of said) console.log(`     "${line}"`);
  equal(await page.$$eval('#fd-files strong', (s) => s.map((x) => x.textContent)), ['good.pdf'], `${label}, refusals: the good one is on the desk`);
  if (shots && engine === browser) await page.screenshot({ path: join(shots, 'work-refused.png') });
  await quiet(desk, `${label}, refusals`);
  await desk.context.close();
}

/** Everything the page promises about what it keeps, with the browser's own logs and its memory read. */
async function keepsNothing() {
  const desk = await openDesk(browser, { deep: true });
  const { page, log } = desk;
  const [title, address] = [await page.title(), page.url()];
  for (const part of ["default-src 'none'", "script-src 'self'", "connect-src 'none'", "form-action 'none'"]) check(desk.policy.includes(part), `keeps nothing: the policy served holds ${part}`, desk.policy);
  check(!/unsafe|blob:|data:/.test(desk.policy), 'keeps nothing: the policy served allows nothing more', desk.policy);
  equal(log.workers.size, 2, 'keeps nothing: two workers, both started before a file is opened');
  check(log.before.every((url) => url.startsWith(origin)), 'keeps nothing: everything the page loads is its own', log.before.filter((u) => !u.startsWith(origin)));
  const words = ['zz-intake-name', 'Typed By Hand', 'Quillwort', 'Zebrafinch'];
  // A round with another file first, so that what the tool sets up once is not counted.
  await desk.open(file('warm.pdf', await scanned(3)));
  await page.click('#fd-next');
  await page.waitForTimeout(800);
  await page.click('#fd-back');
  await page.click('#fd-clear');
  await page.waitForTimeout(500);
  const before = await memory(desk, words);
  await desk.open(file('zz-intake-name.pdf', await invented('A', 5, { blank: [3] })), file('zz-intake-name-2.pdf', await scanned(40)));
  await page.click('#fd-next');
  await page.waitForTimeout(1500);
  await page.click('.fd-group-head input');
  await desk.keys('ControlOrMeta+a');
  await page.keyboard.type('Typed By Hand');
  await page.click('.fd-tile[aria-label^="Page 2 of 5"]');
  await desk.keys('n', 'r', 'Enter');
  await page.waitForTimeout(500);
  await desk.keys('Escape');
  const during = await memory(desk, words);
  check(during.page.found.length > 0 && during['saving worker'].raw > before['saving worker'].raw + 1_000_000, 'keeps nothing: the memory check sees names and files while they are open', during);
  await page.click('#fd-next');
  await desk.ready(3);
  await desk.saved(() => page.click('.fd-saves > li:nth-child(1) button'));
  await desk.saved(() => page.click('.fd-zip button'));
  equal([await page.title(), page.url()], [title, address], 'keeps nothing: the title and the address of the page never change');
  await page.click('#fd-next');
  check(!(await page.isHidden('#fd-drop')), 'keeps nothing: the desk is clear');
  await page.waitForTimeout(500);
  const after = await memory(desk, words);
  const mb = (n) => (n / 1048576).toFixed(1);
  for (const [who, now] of Object.entries(after)) {
    equal(now.found, [], `keeps nothing: no file name, typed name or word of a page is left in the ${who}`);
    check(now.raw < before[who].raw + 600_000, `keeps nothing: file memory of the ${who} was ${mb(before[who].raw)} MB before, ${mb(during[who].raw)} MB with files open, ${mb(now.raw)} MB after clearing`);
  }
  equal(await page.$$eval('canvas', (c) => c.length), 0, 'keeps nothing: no picture is left on the page');
  const kept = await page.evaluate(async () => ({ local: localStorage.length, session: sessionStorage.length, cookie: document.cookie, databases: (await indexedDB.databases()).length, workers: navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).length : 0 }));
  equal(kept, { local: 0, session: 0, cookie: '', databases: 0, workers: 0 }, 'keeps nothing: storage, cookies and databases are empty');
  equal(await page.textContent('#fd-wire-say'), '0 requests since you opened a file', 'keeps nothing: the page counts no request either');
  await quiet(desk, 'keeps nothing');
  await desk.context.close();
}

/** A file dropped before the tool has passed its own test waits, and is not opened at all if the test fails. */
async function early(engine, label) {
  const bytes = [...(await invented('A', 2))];
  const drop = (page) =>
    page.evaluate((list) => {
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(list)], 'early.pdf', { type: 'application/pdf' }));
      window.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }));
    }, bytes);
  const opened = (page) => page.$$eval('#fd-files .k-tool-file', (list) => list.length);
  // A context of its own each time, since a browser keeps the scripts of the site.
  let context = await profile(engine);
  let page = await context.newPage();
  let go;
  const held = new Promise((done) => (go = done));
  instead = () => held;
  await page.goto(origin + PAGE, { waitUntil: 'load' });
  await drop(page);
  await page.waitForTimeout(800);
  equal([await opened(page), await page.isDisabled('#fd-file'), await page.isDisabled('#fd-sample')], [0, true, true], `${label}, early: nothing opens before the tool has passed its own test`);
  go(null);
  await page.waitForFunction(() => document.querySelectorAll('#fd-files .k-tool-file').length === 1, undefined, { timeout: 60_000 });
  check(true, `${label}, early: a file dropped too soon opens once the test is passed`);
  instead = () => 'postMessage({ ready: true, passed: false })';
  await context.close();
  context = await profile(engine);
  page = await context.newPage();
  await page.goto(origin + PAGE, { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('#fd-selftest-say').textContent === 'Did not pass its own test', undefined, { timeout: 60_000 });
  await drop(page);
  await page.waitForTimeout(800);
  equal([await opened(page), await page.isDisabled('#fd-file'), await page.isDisabled('#fd-sample')], [0, true, true], `${label}, early: a tool that fails its own test opens nothing`);
  check((await page.textContent('#fd')).includes('it will not open a file'), `${label}, early: and says why`);
  instead = null;
  await context.close();
}

/** 200 scanned pages. */
async function large(engine, label) {
  const desk = await openDesk(engine);
  const { page } = desk;
  const bytes = await scanned(200);
  let from = Date.now();
  await desk.open(file('large.pdf', bytes));
  console.log(`     200 pages, ${(bytes.length / 1048576).toFixed(1)} MB, opened in ${((Date.now() - from) / 1000).toFixed(1)} s`);
  await page.click('#fd-next');
  await page.focus('.fd-tile[tabindex="0"]');
  const answers = [];
  /** How long from a key to the next picture of the page, as the page itself sees it. */
  const press = async (key) => {
    await page.evaluate(() => {
      window.took = new Promise((done) => addEventListener('keydown', () => { const t = performance.now(); requestAnimationFrame(() => setTimeout(() => done(performance.now() - t))); }, { once: true, capture: true }));
    });
    await page.keyboard.press(key);
    answers.push([key, Math.round(await page.evaluate(() => window.took))]);
  };
  for (const key of ['ArrowRight', 'ArrowDown', 'ArrowDown', 'n', 'ArrowDown', 'r', ']', 'End', 'n', 'ArrowUp', 'Delete', 'Control+a', 'r', 'Control+z', 'Home']) await press(key);
  const most = Math.max(...answers.map(([, ms]) => ms));
  check(most < 250, `${label}, 200 pages: a key is answered within ${most} ms`, answers);
  from = Date.now();
  await page.waitForFunction(() => /^No page looks blank|look/.test(document.querySelector('#fd-blank-say').textContent) && !/Looking/.test(document.querySelector('#fd-blank-say').textContent), undefined, { timeout: 180_000 });
  console.log(`     every page looked over for blanks ${((Date.now() - from) / 1000).toFixed(1)} s later`);
  check((await page.$$('.fd-tile canvas')).length <= 100, `${label}, 200 pages: no more than 100 pictures are held`, String((await page.$$('.fd-tile canvas')).length));
  from = Date.now();
  await page.click('#fd-next');
  await desk.ready(3);
  console.log(`     three files made and checked in ${((Date.now() - from) / 1000).toFixed(1)} s`);
  const long = await page.evaluate(() => window.longTasks);
  // Not every browser keeps this record.
  if (await page.evaluate(() => PerformanceObserver.supportedEntryTypes.includes('longtask'))) check(Math.max(0, ...long) < 400, `${label}, 200 pages: no task holds the page up for 400 ms; the longest listed took ${Math.max(0, ...long)} ms`, long);
  const zip = await desk.saved(() => page.click('.fd-zip button'));
  if (zipReader && poppler) {
    const path = join(scratch, 'large.zip');
    writeFileSync(path, zip.bytes);
    const out = join(scratch, 'large');
    execFileSync('unzip', ['-q', '-o', path, '-d', out]);
    const pages = [];
    for (const name of readdirSync(out).sort()) pages.push(...(await reads(readFileSync(join(out, name)))).map((p) => p.says));
    equal(pages.length, 199, `${label}, 200 pages: 199 pages saved after one was removed`);
    equal(new Set(pages).size, 199, `${label}, 200 pages: none twice`);
  }
  await quiet(desk, `${label}, 200 pages`);
  await desk.context.close();
}

/** The page on a phone, with a finger: choose by the tick, turn, open a page large. */
async function phone() {
  const desk = await openDesk(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const { page } = desk;
  await page.tap('#fd-sample');
  await page.waitForFunction(() => !document.querySelector('#fd-loaded').hidden);
  await page.tap('#fd-next');
  await page.tap('.fd-tile:nth-child(6)');
  await page.tap('#fd-pane-large');
  await page.waitForSelector('#fd-big-page canvas');
  await page.tap('#fd-big-right');
  await page.waitForTimeout(400);
  const [wide, high] = await page.$eval('#fd-big-page canvas', (c) => [c.width, c.height]);
  // The page is a table wider than it is tall, so upright it lies wide.
  check(wide > high && wide > 600, 'phone: the sideways page opens large and is turned upright', [wide, high]);
  await page.tap('#fd-big-close');
  equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'phone: nothing is wider than the screen');
  await quiet(desk, 'phone');
  await desk.context.close();
}

try {
  await split(browser, 'Chromium');
  await join3(browser, 'Chromium');
  await convert(browser, 'Chromium');
  await refuse(browser, 'Chromium');
  await early(browser, 'Chromium');
  for (const test of [chosenOnly, neverBlank, shared, wrongPage, leaving, dropped]) await test(browser, 'Chromium');
  await keepsNothing();
  await large(browser, 'Chromium');
  await phone();
  await browser.close();
  const other = option('--webkit');
  if (other) {
    const safari = await webkit.launch({ executablePath: other });
    console.log(`WebKit ${safari.version()}`);
    await split(safari, 'WebKit');
    await join3(safari, 'WebKit');
    await convert(safari, 'WebKit');
    await refuse(safari, 'WebKit');
    await early(safari, 'WebKit');
    for (const test of [chosenOnly, neverBlank, shared, wrongPage, leaving, dropped]) await test(safari, 'WebKit');
    await large(safari, 'WebKit');
    await safari.close();
  }
} catch (error) {
  failures++;
  console.log(`FAIL the test stopped: ${error.stack}`);
} finally {
  await browser.close().catch(() => {});
}
console.log(failures === 0 ? 'fax-desk: all checks passed' : `fax-desk: ${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
