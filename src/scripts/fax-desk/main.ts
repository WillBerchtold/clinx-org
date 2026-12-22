// The Fax Desk page: three steps in one frame. This script shows one step at a time, hands files to the
// worker beside it, and saves what comes back. It stores nothing in the browser and makes no request once
// its own parts have arrived.
import { fileNames, pagesOf, parted, sayPages, type Desk } from './desk';
import type { WantedPage } from './engine/pdf';
import { SAMPLE_NAME } from './engine/sample';
import { Pictures, looksSame, type Drawing } from './pictures';
import type { FromWorker, ToWorker, WorkerReady } from './protocol';
import { clearSort, isDragging, lookForBlanks, renderSort, startSort } from './sort';
import { files, history, queue, type OpenFile } from './state';
import { announce, byId, el, icon, num, plural, size } from './ui';

/** Above this the page does not try: the work needs several times the file's size in memory. */
const TOO_LARGE = 150 * 1024 * 1024;

const STEP_NAMES = ['Open the files', 'Sort the pages', 'Save the files'];
const STEPS = STEP_NAMES.length;

interface Built {
  /** What was on the desk when these were made, names aside. */
  of: string;
  files: { id: number; bytes: Uint8Array; pages: number; saved: boolean }[];
}

const state = {
  step: 1,
  busy: false,
  built: null as Built | null,
  /** The person has pressed "Clear the desk" once with something not saved yet. */
  asked: false,
  lastFile: 0,
};

// ---------- The two workers ----------

type Question = ToWorker extends infer M ? (M extends { id: number } ? Omit<M, 'id'> : never) : never;
type Answer = Exclude<FromWorker, { type: 'step' }>;

let worker: Worker | null = null;
/** Set once the tool has passed its own test. No file is opened while it is null. */
let pictures: Pictures | null = null;
/** Why no file can be opened, if the tool did not start or did not pass. */
let stopped = '';
let lastId = 0;
const waiting = new Map<number, { tell: (answer: Answer) => void; step: (done: number, total: number) => void }>();

const STOPPED = 'The tool stopped while it was working. The file may be too large for this browser. Reload the page and try again.';
const NOT_STARTED = 'This browser could not start the tool. Reload the page, or try a current version of Chrome, Edge, Firefox or Safari.';
const TEST_FAILED = 'The tool did not pass its own test in this browser, so it will not open a file. Reload the page, or try another browser.';

function startWorker(): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const made = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker = made;
    made.onmessage = (event: MessageEvent<FromWorker | WorkerReady>) => {
      const answer = event.data;
      if ('ready' in answer) return resolve(answer.passed);
      const asked = waiting.get(answer.id);
      if (!asked) return;
      if (answer.ok && answer.type === 'step') return asked.step(answer.done, answer.total);
      waiting.delete(answer.id);
      asked.tell(answer);
    };
    made.onerror = () => {
      reject(new Error('worker'));
      for (const [id, asked] of waiting) asked.tell({ id, ok: false, problem: STOPPED });
      waiting.clear();
    };
  });
}

function ask(question: Question, transfer: Transferable[] = [], step: (done: number, total: number) => void = () => {}): Promise<Answer> {
  return new Promise((resolve) => {
    const id = ++lastId;
    if (!worker) return resolve({ id, ok: false, problem: NOT_STARTED });
    waiting.set(id, { tell: resolve, step });
    worker.postMessage({ ...question, id }, transfer);
  });
}

/** Ends when every part of the tool has arrived and it has passed its own test. No file is taken before. */
async function start(): Promise<void> {
  const late = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('late')), 60_000));
  const line = byId('fd-selftest');
  try {
    const [passed, drawing] = await Promise.race([Promise.all([startWorker(), Pictures.start()]), late]);
    if (passed) pictures = drawing;
    else stopped = TEST_FAILED;
  } catch {
    stopped = NOT_STARTED;
  }
  byId('fd-selftest-say').textContent = stopped ? 'Did not pass its own test' : 'Passed its own test';
  line.classList.toggle('is-warn', stopped !== '');
  byId<HTMLInputElement>('fd-file').disabled = stopped !== '';
  byId<HTMLButtonElement>('fd-sample').disabled = stopped !== '';
  byId('fd-drop').classList.remove('is-busy');
  if (stopped) showProblems([stopped]);
}
let ready: Promise<void> = Promise.resolve();

// ---------- The count of requests ----------

let chosenAt = Infinity;
let requestsSince = 0;

function showWire(): void {
  const wire = byId('fd-wire');
  const counting = chosenAt !== Infinity;
  byId('fd-wire-say').textContent = counting ? `${plural(requestsSince, 'request')} since you opened a file` : 'No connection can be opened from this page';
  wire.classList.toggle('is-counting', counting);
  wire.classList.toggle('is-warn', counting && requestsSince > 0);
}

function watchRequests(): void {
  if (typeof PerformanceObserver !== 'function') return;
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) if (entry.startTime >= chosenAt) requestsSince++;
      showWire();
    }).observe({ type: 'resource', buffered: true });
  } catch {
    // A browser without this record still runs the tool; the line keeps its first wording.
  }
}

// ---------- Moving between steps ----------

/** The pages of the desk in order, without the names, to tell whether the made files are still current. */
const orderOf = (desk: Desk): string => desk.map((s) => `${s.id}=${s.pages.map((p) => `${p.key}/${p.turn}`).join(',')}`).join(';');
const current = (): Built | null => (state.built && state.built.of === orderOf(history.desk) ? state.built : null);
const allSaved = (): boolean => history.desk.length === 0 || (current()?.files.every((f) => f.saved) ?? false);

function renderFrame(): void {
  const { step, busy } = state;
  const reach = files.size > 0 ? STEPS : 1;
  for (const button of document.querySelectorAll<HTMLButtonElement>('#fd-steps [data-go]')) {
    const n = Number(button.dataset['go']);
    button.classList.toggle('is-current', n === step);
    button.classList.toggle('is-done', n < step);
    button.disabled = busy || n === step || n > reach || (n === 3 && history.desk.length === 0);
    if (n === step) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  }
  byId('fd-where').textContent = `Step ${step} of ${STEPS}: ${STEP_NAMES[step - 1] ?? ''}`;
  for (let n = 1; n <= STEPS; n++) byId(`fd-step-${n}`).hidden = n !== step;

  const back = byId<HTMLButtonElement>('fd-back');
  const next = byId<HTMLButtonElement>('fd-next');
  const tally = byId('fd-tally');
  const pages = pagesOf(history.desk).length;
  back.hidden = step === 1;
  back.disabled = busy;
  next.disabled = busy || (step === 1 ? files.size === 0 : history.desk.length === 0);
  next.classList.toggle('accent', step !== 3);
  next.classList.toggle('ghost', step === 3);
  byId('fd-next-say').textContent = step === 1 ? 'Sort the pages' : step === 2 ? 'Save the files' : state.asked ? 'Yes, clear it' : 'Clear the desk';
  byId('fd-clear').textContent = state.asked ? 'Yes, clear it' : 'Clear the desk';
  tally.classList.toggle('is-problem', state.asked);
  const standing = `${plural(history.desk.length, 'file')} to save, ${plural(pages, 'page')}.`;
  tally.textContent = state.asked ? 'Not every file has been saved. Clear the desk anyway?' : busy ? 'Working.' : files.size === 0 ? '' : pages === 0 ? 'No page is left on the desk.' : standing;
}

function go(step: number): void {
  if (step < 1 || step > STEPS || state.busy || (step > 1 && files.size === 0)) return;
  state.step = step;
  state.asked = false;
  renderFrame();
  if (step === 1) renderFiles();
  if (step === 2) {
    byId('fd-did').textContent = '';
    renderSort();
    lookForBlanks(readsWhole);
  }
  if (step === 3) void makeFiles();
  byId(`fd-h-${step}`).focus({ preventScroll: true });
  const frame = byId('fd');
  if (frame.getBoundingClientRect().top < 0) frame.scrollIntoView({ block: 'start' });
  announce(`Step ${step} of ${STEPS}: ${STEP_NAMES[step - 1] ?? ''}`);
}

// ---------- Step 1: opening files ----------

function showProblems(problems: readonly string[]): void {
  const box = byId('fd-problem');
  box.replaceChildren(...problems.map((text) => el('p', {}, text)));
  box.hidden = problems.length === 0;
}

function working(box: HTMLElement, text: string, done = 0, total = 0): void {
  const bar = total > 0 ? el('progress', { max: String(total), value: String(done), 'aria-label': text }) : el('progress', { 'aria-label': text });
  box.replaceChildren(el('span', {}, text), bar);
  box.hidden = false;
}

interface Given {
  name: string;
  size: number;
  read: () => Promise<Uint8Array>;
}

/** Whether the worker can read all of a page to its end. */
async function readsWhole(file: string, index: number): Promise<boolean> {
  const answer = await ask({ type: 'whole', file, index });
  return answer.ok && answer.type === 'whole' && answer.whole;
}

/** A name no other open file has: a second "fax.pdf" is "fax.pdf (2)". */
function ownName(name: string): string {
  const taken = new Set([...files.values()].map((f) => f.name));
  let own = name;
  for (let n = 2; taken.has(own); n++) own = `${name} (${n})`;
  return own;
}

/** Opens one file: the worker reads it for saving, PDF.js reads it for the screen, and the two have to agree. */
async function openOne(asked: Given, say: (done: number, total: number) => void): Promise<string | null> {
  const given = { ...asked, name: ownName(asked.name) };
  if (given.size > TOO_LARGE) return `${given.name} is ${size(given.size)}. This tool opens files up to ${size(TOO_LARGE)}.`;
  let bytes: Uint8Array;
  try {
    bytes = await given.read();
  } catch {
    return `The browser could not read ${given.name}. Close it in any other program and try again.`;
  }
  const id = `f${++state.lastFile}`;
  const answer = await ask({ type: 'open', file: id, name: given.name, bytes }, [bytes.buffer], say);
  if (!answer.ok) return answer.problem;
  if (answer.type !== 'opened' || !pictures) return NOT_STARTED;
  const { kind, pages, notes, view } = answer.file;
  const forget = async (problem: string): Promise<string> => {
    await ask({ type: 'close', file: id });
    return problem;
  };
  let drawing;
  try {
    drawing = await pictures.open(view);
  } catch {
    return forget(`${given.name} could not be read as a PDF. It may be damaged or cut short. Ask the sender to send it again.`);
  }
  if (!(await agrees(drawing, pages.map((p) => ({ size: p.size, turn: p.turn }))))) {
    await drawing.close();
    return forget(`${given.name} was not opened. The two readers in this tool do not agree on its pages, so it may be damaged. Ask the sender to send it again.`);
  }
  // The person has left the page: nothing goes on the desk any more.
  if (left) return null;
  const file: OpenFile = { id, name: given.name, bytes: given.size, kind, facts: pages, notes, drawing, blank: pages.map(() => undefined) };
  files.set(id, file);
  history.addFile(id, pages.length);
  return null;
}

/** Whether PDF.js finds the pages it should: how many, the shape of each and its turn. */
async function agrees(drawing: Drawing, wanted: readonly { size: [number, number]; turn: number }[]): Promise<boolean> {
  if (drawing.pages !== wanted.length) return false;
  for (const [i, page] of wanted.entries()) {
    const got = await drawing.shape(i);
    if (got.turn !== page.turn) return false;
    if (Math.abs(got.size[0] / got.size[1] / (page.size[0] / page.size[1]) - 1) > 0.01) return false;
  }
  return true;
}

async function openAll(given: readonly Given[]): Promise<void> {
  if (state.busy || given.length === 0) return;
  state.busy = true;
  // A page open large would lie over the first step and hold the keyboard.
  byId<HTMLDialogElement>('fd-big').close();
  showProblems([]);
  state.step = 1;
  state.asked = false;
  const drop = byId('fd-drop');
  drop.classList.add('is-busy');
  const box = byId('fd-working');
  working(box, 'Getting ready.');
  renderFrame();
  await ready;
  if (!pictures) {
    state.busy = false;
    drop.classList.remove('is-busy');
    box.hidden = true;
    showProblems([stopped]);
    renderFrame();
    return;
  }
  if (chosenAt === Infinity) {
    chosenAt = performance.now();
    requestsSince = 0;
  }
  showWire();
  const problems: string[] = [];
  let opened = 0;
  for (const [i, one] of given.entries()) {
    const which = given.length === 1 ? 'Reading the file.' : `Reading file ${num(i + 1)} of ${num(given.length)}.`;
    working(box, which);
    const problem = await openOne(one, (done, total) => working(box, which, done, total));
    if (left) return;
    if (problem) problems.push(problem);
    else opened++;
  }
  state.busy = false;
  box.hidden = true;
  box.replaceChildren();
  drop.classList.remove('is-busy');
  byId<HTMLInputElement>('fd-file').value = '';
  showProblems(problems);
  renderFiles();
  renderFrame();
  lookForBlanks(readsWhole);
  if (opened > 0) {
    announce(`${plural(opened, 'file')} opened${problems.length ? `, ${num(problems.length)} not opened` : ''}. The next step is to sort the pages.`);
    byId('fd-next').focus({ preventScroll: true });
  }
}

const given = (list: FileList | null | undefined): Given[] => [...(list ?? [])].map((file) => ({ name: file.name, size: file.size, read: async () => new Uint8Array(await file.arrayBuffer()) }));

async function openSample(): Promise<void> {
  await ready;
  if (!pictures) return;
  const answer = await ask({ type: 'sample' });
  const bytes = answer.ok && answer.type === 'bytes' ? answer.files[0] : undefined;
  if (!bytes) return showProblems([answer.ok ? NOT_STARTED : answer.problem]);
  await openAll([{ name: SAMPLE_NAME, size: bytes.length, read: async () => bytes }]);
}

function renderFiles(): void {
  const any = files.size > 0;
  byId('fd-drop').hidden = any;
  byId('fd-loaded').hidden = !any;
  byId('fd-files').replaceChildren(
    ...[...files.values()].map((file) => {
      const off = el('button', { type: 'button', class: 'k-tool-link', 'aria-label': `Take it off: ${file.name}` }, 'Take it off');
      off.addEventListener('click', () => void takeOff(file.id));
      return el(
        'li',
        {},
        el(
          'div',
          { class: 'k-tool-file' },
          el('div', { class: 'k-tool-file-say' }, el('strong', {}, file.name), el('span', { class: 'small muted' }, `${file.kind === 'tiff' ? 'TIFF, to be saved as PDF' : 'PDF'}, ${plural(file.facts.length, 'page')}, ${size(file.bytes)}`)),
          off,
        ),
        file.notes.length > 0 && el('ul', { class: 'fd-notes' }, ...file.notes.map((note) => el('li', {}, note.say))),
      );
    }),
  );
  byId('fd-opened-say').textContent = files.size > 1 ? `Each of these ${num(files.size)} files stays a file of its own until you join them in the next step.` : 'Nothing in the file you opened is changed.';
}

async function takeOff(id: string): Promise<void> {
  const file = files.get(id);
  if (!file || state.busy) return;
  files.delete(id);
  history.dropFile(id);
  state.built = null;
  if (files.size === 0) return clearDesk();
  await Promise.all([file.drawing.close().catch(() => {}), ask({ type: 'close', file: id })]);
  renderFiles();
  renderFrame();
  byId('fd-more').focus();
  announce(`${file.name} is off the desk.`);
}

// ---------- Step 3: making and saving the files ----------

async function makeFiles(): Promise<void> {
  const desk = history.desk;
  if (desk.length === 0 || current()) return renderSave();
  const box = byId('fd-out');
  const wait = el('div', { class: 'k-tool-working' });
  box.replaceChildren(wait);
  working(wait, 'Making the files.');
  state.built = null;
  state.busy = true;
  renderFrame();
  const wanted = desk.map((s) => s.pages.map((p): WantedPage => ({ file: p.file, index: p.index, turn: p.turn })));
  const answer = await ask({ type: 'build', files: wanted }, [], (done, total) => working(wait, 'Making the files.', done, total));
  let problem = answer.ok ? '' : answer.problem;
  if (answer.ok && answer.type === 'bytes' && pictures) {
    // Each file is opened again and its pages held to what was asked for before it is offered.
    const total = wanted.reduce((n, pages) => n + pages.length, 0);
    let done = 0;
    for (const [i, bytes] of answer.files.entries()) {
      problem = await checks(bytes, wanted[i] ?? [], i, () => ++done % 5 === 0 && working(wait, 'Opening each file again to check it.', done, total));
      if (problem) break;
    }
    if (left) return;
    if (!problem) state.built = { of: orderOf(desk), files: answer.files.map((bytes, i) => ({ id: desk[i]!.id, bytes, pages: desk[i]!.pages.length, saved: false })) };
  }
  state.busy = false;
  renderFrame();
  if (problem) box.replaceChildren(el('p', { class: 'k-tool-problem', role: 'alert' }, problem));
  else {
    renderSave();
    announce(`${plural(desk.length, 'file is', 'files are')} ready to save.`);
  }
}

/** Opens a made file again: the number, shape and turn of its pages, and that each one looks as it does on the screen. Gives back what is wrong. */
async function checks(bytes: Uint8Array, wanted: readonly WantedPage[], at: number, step: () => void): Promise<string> {
  const wrong = 'A file did not come out right when it was opened again, so nothing is offered to save. Go back, and try with fewer pages in one file.';
  if (!pictures) return wrong;
  try {
    const drawing = await pictures.open(bytes.slice());
    const shapes = wanted.map((p) => {
      const facts = files.get(p.file)?.facts[p.index];
      if (!facts) throw new Error('page');
      const [w, h] = facts.size;
      return { size: (p.turn % 180 === 0 ? [w, h] : [h, w]) as [number, number], turn: (facts.turn + p.turn) % 360 };
    });
    let problem = (await agrees(drawing, shapes)) ? '' : wrong;
    for (const [i, p] of wanted.entries()) {
      const file = files.get(p.file);
      if (problem || !file) break;
      // A comment is on the screen and is left behind on purpose, so that page is not compared.
      if (!file.facts[p.index]?.comment && !looksSame(...(await Promise.all([file.drawing.small(p.index, p.turn), drawing.small(i, 0)])))) {
        problem = `Page ${num(i + 1)} of file ${num(at + 1)} did not come out the way the screen shows it, so nothing is offered to save. Go back and take that page out, or sort this fax in another program.`;
      }
      step();
    }
    await drawing.close();
    return problem;
  } catch {
    return wrong;
  }
}

/** The addresses inside the browser that saved files are handed over by. They are taken back after a minute, or when the desk is cleared. */
const handed = new Set<string>();
function takeBack(address: string): void {
  if (handed.delete(address)) URL.revokeObjectURL(address);
}
function save(bytes: Uint8Array, name: string, type: string): void {
  const address = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type }));
  handed.add(address);
  const link = el('a', { href: address, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  // The browser holds on to the last link pressed, so the name comes off it.
  link.removeAttribute('download');
  link.removeAttribute('href');
  window.setTimeout(() => takeBack(address), 60_000);
}

/** Which pages of the opened files are in none of the files to save. */
function leftOut(): string {
  const on = new Set(pagesOf(history.desk).map((p) => p.key));
  let total = 0;
  const parts: string[] = [];
  for (const file of files.values()) {
    const gone = file.facts.map((_, i) => i).filter((i) => !on.has(`${file.id}:${i}`));
    if (gone.length === 0) continue;
    total += gone.length;
    parts.push(`${gone.length === 1 ? 'page' : 'pages'} ${sayPages(gone)}${files.size > 1 ? ` of ${file.name}` : ''}`);
  }
  if (total === 0) return 'Every page you opened is in one of them.';
  return `${plural(total, 'page is', 'pages are')} left out: ${parts.join('; ')}.`;
}

/** A line for the files that hold only some of the pages that share a picture. */
function sharedSay(): string {
  const some = parted(history.desk, new Map([...files.values()].map((f) => [f.id, f.facts.map((p) => p.shared)])));
  if (some.length === 0) return '';
  const who = history.desk.length === 1 ? 'This file' : `${some.length === 1 ? 'File' : 'Files'} ${sayPages(some)}`;
  return `${who} ${some.length === 1 ? 'shares a picture or drawing with a page that is not in it' : 'share a picture or drawing with pages that are not in them'}. All of it goes along, also a part you do not see on the page.`;
}

function renderSave(): void {
  const built = current();
  const box = byId('fd-out');
  if (!built) return box.replaceChildren();
  const opened = [...files.values()].reduce((n, f) => n + f.facts.length, 0);
  const kept = pagesOf(history.desk).length;
  const many = built.files.length > 1;
  const rows = built.files.map((file, i) => {
    const input = el('input', { type: 'text', id: `fd-save-name-${file.id}`, maxlength: '120', autocomplete: 'off', spellcheck: 'false' });
    input.value = history.desk[i]?.name ?? '';
    input.addEventListener('input', () => {
      history.rename(file.id, input.value);
      renderFrame();
    });
    const say = el('span', {}, file.saved ? 'Save again' : 'Save');
    const button = el('button', { type: 'button', class: many ? 'btn ghost' : 'btn accent' }, icon('save'), say, el('span', { class: 'visually-hidden' }, ` file ${num(i + 1)}`));
    button.classList.toggle('is-done', file.saved);
    button.addEventListener('click', () => {
      const name = fileNames(history.desk)[i] ?? 'document.pdf';
      save(file.bytes, name, 'application/pdf');
      file.saved = true;
      say.textContent = 'Save again';
      button.classList.add('is-done');
      state.asked = false;
      renderFrame();
      announce(`Your browser is saving ${name}.`);
    });
    return el(
      'li',
      {},
      el('span', { class: 'k-tool-count' }, num(i + 1)),
      el('span', { class: 'fd-name' }, el('label', { for: input.id, class: 'visually-hidden' }, `Name of file ${num(i + 1)}`), input, el('span', { class: 'small muted', 'aria-hidden': 'true' }, '.pdf')),
      el('span', { class: 'small muted' }, `${plural(file.pages, 'page')}, ${size(file.bytes.length)}`),
      button,
    );
  });
  const zipButton = many && el('button', { type: 'button', class: 'btn accent' }, icon('save'), `Save all ${num(built.files.length)} in one .zip file`);
  if (zipButton) zipButton.addEventListener('click', () => void saveZip(built, zipButton));
  box.replaceChildren(
    el(
      'div',
      { class: 'k-tool-verdict' },
      el('span', { class: 'k-tool-badge' }, icon('check', 22)),
      el('div', {}, el('strong', {}, `${plural(built.files.length, 'file is', 'files are')} ready`), el('p', {}, `${plural(opened, 'page')} opened, ${num(kept)} in ${many ? 'these files' : 'this file'}. ${leftOut()}`)),
    ),
    el('ol', { class: 'fd-saves' }, ...rows),
    ...(sharedSay() ? [el('p', { class: 'fd-note' }, sharedSay())] : []),
    ...(zipButton ? [el('div', { class: 'fd-zip' }, zipButton)] : []),
    el('p', { class: 'small muted' }, 'Saved files go to the downloads folder of this computer, and the browser keeps their names in its list of downloads. Clearing the desk changes neither, so move or delete them the way your clinic does.'),
  );
}

async function saveZip(built: Built, button: HTMLButtonElement): Promise<void> {
  if (state.busy) return;
  state.busy = true;
  renderFrame();
  const names = fileNames(history.desk);
  const parts = built.files.map((file, i) => ({ name: names[i] ?? `document-${i + 1}.pdf`, bytes: file.bytes }));
  const answer = await ask({ type: 'zip', files: parts }, parts.map((p) => p.bytes.buffer));
  state.busy = false;
  if (left) return;
  if (!answer.ok || answer.type !== 'bytes') {
    // The files went to the worker and did not come back, so they are made again.
    state.built = null;
    renderFrame();
    byId('fd-out').replaceChildren(el('p', { class: 'k-tool-problem', role: 'alert' }, answer.ok ? STOPPED : answer.problem));
    return;
  }
  const [made, ...back] = answer.files;
  built.files.forEach((file, i) => {
    file.bytes = back[i] ?? file.bytes;
    file.saved = true;
  });
  if (made) save(made, 'documents.zip', 'application/zip');
  state.asked = false;
  button.classList.add('is-done');
  renderFrame();
  announce('Your browser is saving documents.zip.');
}

// ---------- Clearing the desk ----------

function clearDesk(): void {
  if (state.busy) return;
  queue.clear();
  clearSort();
  for (const file of files.values()) void file.drawing.close().catch(() => {});
  files.clear();
  history.clear();
  state.built = null;
  state.asked = false;
  state.step = 1;
  for (const address of [...handed]) takeBack(address);
  byId('fd-out').replaceChildren();
  byId('fd-files').replaceChildren();
  byId<HTMLInputElement>('fd-file').value = '';
  showProblems([]);
  renderFiles();
  renderFrame();
  void ask({ type: 'clear' });
  // The browser remembers the last text a pattern was tried on, which was a file name. This takes its place.
  /./.test('-');
  byId('fd-file').focus({ preventScroll: true });
  announce('The desk is clear. Files you saved are still in your downloads folder.');
}

/** Clears at once when nothing would be lost: every file saved, or nothing done yet but opening them. */
function askToClear(): void {
  if (!state.asked && (state.built !== null || history.canUndo) && !allSaved()) {
    state.asked = true;
    renderFrame();
    announce('Not every file has been saved. Press again to clear the desk anyway.');
    return;
  }
  clearDesk();
}

/**
 * A browser may keep a page a person has left whole in memory, to bring it back at the Back button. So everything
 * goes when the page is left, also in the middle of work, and a page brought back is loaded anew, empty.
 */
let left = false;
function leave(): void {
  left = true;
  state.busy = false;
  clearDesk();
  worker?.terminate();
  pictures?.stop();
}

// ---------- Starting ----------

function wire(): void {
  byId('fd-off').hidden = true;
  byId('fd').hidden = false;
  byId('fd-drop').classList.add('is-busy');
  // Both go on again when the tool has passed its own test. A file dropped before that waits for it.
  const input = byId<HTMLInputElement>('fd-file');
  input.disabled = true;
  byId<HTMLButtonElement>('fd-sample').disabled = true;
  input.addEventListener('change', () => void openAll(given(input.files)));
  byId('fd-more').addEventListener('click', () => input.click());
  byId('fd-sample').addEventListener('click', () => void openSample());
  byId('fd-straight').addEventListener('click', () => go(3));
  byId('fd-clear').addEventListener('click', askToClear);
  byId('fd-back').addEventListener('click', () => go(state.step - 1));
  byId('fd-next').addEventListener('click', () => (state.step === 3 ? askToClear() : go(state.step + 1)));
  for (const button of document.querySelectorAll<HTMLButtonElement>('#fd-steps [data-go]')) button.addEventListener('click', () => go(Number(button.dataset['go'])));

  // A file dropped anywhere on the page is opened here, and never by the browser in place of the page.
  const drop = byId('fd-drop');
  const holdsFiles = (event: DragEvent): boolean => !isDragging() && (event.dataTransfer?.types.includes('Files') ?? false);
  window.addEventListener('dragover', (event) => {
    if (isDragging()) return;
    event.preventDefault();
    drop.classList.toggle('is-over', holdsFiles(event));
  });
  window.addEventListener('dragleave', (event) => {
    if (event.relatedTarget === null) drop.classList.remove('is-over');
  });
  window.addEventListener('drop', (event) => {
    if (isDragging()) return;
    event.preventDefault();
    drop.classList.remove('is-over');
    if (holdsFiles(event)) void openAll(given(event.dataTransfer?.files));
  });
  window.addEventListener('beforeunload', (event) => {
    if (!allSaved()) event.preventDefault();
  });
  window.addEventListener('pagehide', leave);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) window.location.reload();
  });
  startSort(renderFrame);
  watchRequests();
  showWire();
  renderFiles();
  renderFrame();
  ready = start();
}

wire();
