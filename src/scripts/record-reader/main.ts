// The page: two steps in one frame. This script hands the file to the worker beside it, draws the record
// that comes back, holds the page against a second reading, and prints. It makes no request and keeps
// nothing: no address, title or stored word of the page changes with the record.
import { plural, size } from './format';
import { TOO_LARGE } from './limits';
import type { Answer, Found, FromWorker, OpenFile, ToWorker, WorkerReady } from './protocol';
import { secondReading } from './second';
import { TEST_ANSWER } from './selftest';
import { byId, el, icon } from './ui';
import { watchTables } from './draw';
import { fitPaper, freePaper } from './paper';
import { drawRecord, verdict } from './view';

const STEP_NAMES = ['Open the file', 'Read the record'];
const STEPS = STEP_NAMES.length;

const state = {
  step: 1,
  /** The furthest step the person may open now. */
  reach: 1,
  file: null as OpenFile | null,
  sample: false,
  /** Which record of the file is on the page. */
  shown: -1,
  ready: false,
  busy: false,
};

// ---------- The worker ----------

type Question = ToWorker extends infer M ? (M extends { id: number } ? Omit<M, 'id'> : never) : never;
type Told = { ok: true; answer: Answer } | { ok: false; problem: string };

let worker: Worker | null = null;
let lastId = 0;
const waiting = new Map<number, (told: Told) => void>();

// The worker's own files are fetched as the page starts. The page waits for them before it starts the
// count of requests, so the count holds only what was asked for after a file was chosen.
let tellReady: () => void = () => {};
const workerReady = new Promise<void>((resolve) => {
  tellReady = resolve;
}).then(() => {
  state.ready = true;
});

function startWorker(): void {
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  } catch {
    tellReady();
    return;
  }
  // If the worker never answers, the tool goes on and says what went wrong.
  setTimeout(tellReady, 60_000);
  worker.onmessage = (event: MessageEvent<FromWorker | WorkerReady>) => {
    if ('ready' in event.data) {
      tellReady();
      return;
    }
    const { id, ...told } = event.data;
    waiting.get(id)?.(told as Told);
    waiting.delete(id);
  };
  worker.onerror = () => {
    tellReady();
    for (const tell of waiting.values()) tell({ ok: false, problem: 'The tool stopped while it was working. The file may be too large for this browser. Reload the page and try again.' });
    waiting.clear();
  };
}

function ask(question: Question, transfer: Transferable[] = []): Promise<Told> {
  return new Promise((resolve) => {
    if (!worker) {
      resolve({ ok: false, problem: 'This browser could not start the tool. Try a current version of Chrome, Edge, Firefox or Safari.' });
      return;
    }
    const id = ++lastId;
    waiting.set(id, resolve);
    worker.postMessage({ ...question, id }, transfer);
  });
}

// ---------- The tool's test of itself ----------

const SELF_TEST_FAILED = 'This copy of the tool did not give the expected answer for its invented record, so it will not read yours. Reload the page and try again.';
let trouble: Promise<string> = Promise.resolve('');

async function testItself(): Promise<string> {
  await workerReady;
  if (!worker) return '';
  const late = new Promise<string>((resolve) => setTimeout(() => resolve(SELF_TEST_FAILED), 15_000));
  const run = ask({ type: 'test' }).then((told) => (told.ok && told.answer.type === 'tested' && told.answer.answer === TEST_ANSWER ? '' : SELF_TEST_FAILED));
  return Promise.race([run, late]);
}

function showSelfTest(problem: string): void {
  const line = byId('rr-selftest');
  if (!worker) {
    line.hidden = true;
    return;
  }
  byId('rr-selftest-say').textContent = problem === '' ? 'Passed its own test on the invented record' : 'Did not pass its own test';
  line.classList.add('is-counting');
  line.classList.toggle('is-warn', problem !== '');
  if (problem !== '') {
    byId<HTMLInputElement>('rr-file').disabled = true;
    byId<HTMLButtonElement>('rr-sample').disabled = true;
    showProblem(problem);
  }
}

// ---------- The count of requests ----------

let chosenAt = Infinity;
let requestsSince = 0;

function showWire(): void {
  if (chosenAt === Infinity) return;
  const wire = byId('rr-wire');
  byId('rr-wire-say').textContent = `${plural(requestsSince, 'request')} since you chose a file`;
  wire.classList.add('is-counting');
  wire.classList.toggle('is-warn', requestsSince > 0);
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

const announce = (text: string): void => {
  byId('rr-live').textContent = text;
};

function showProblem(text: string): void {
  const line = byId('rr-problem');
  line.textContent = text;
  line.hidden = text === '';
}

function renderFrame(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>('#rr-steps [data-go]')) {
    const n = Number(button.dataset['go']);
    const current = n === state.step;
    button.classList.toggle('is-current', current);
    button.classList.toggle('is-done', !current && n < state.step);
    button.disabled = state.busy || current || n > state.reach;
    if (current) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  }
  byId('rr-where').textContent = `Step ${state.step} of ${STEPS}: ${STEP_NAMES[state.step - 1] ?? ''}`;
  for (let n = 1; n <= STEPS; n++) byId(`rr-step-${n}`).hidden = n !== state.step;
  const back = byId<HTMLButtonElement>('rr-back');
  back.hidden = state.step === 1;
  back.disabled = state.busy;
  const next = byId<HTMLButtonElement>('rr-next');
  next.hidden = state.step === 1 && state.reach < 2;
  next.disabled = state.busy;
  next.classList.toggle('accent', state.step === 1);
  next.classList.toggle('ghost', state.step === 2);
  byId('rr-next-say').textContent = state.step === 1 ? 'Read the record' : 'Open another file';
  byId('rr-tally').textContent = state.busy ? 'Reading the file.' : state.step === 2 ? 'Nothing in the file has been changed.' : state.file && state.reach < 2 ? 'Choose a record above.' : '';
}

function go(step: number): void {
  if (step < 1 || step > STEPS || step > state.reach) return;
  state.step = step;
  renderFrame();
  byId(`rr-h-${step}`).focus({ preventScroll: true });
  const frame = byId('rr');
  if (frame.getBoundingClientRect().top < 0) frame.scrollIntoView({ block: 'start' });
  announce(`Step ${step} of ${STEPS}: ${STEP_NAMES[step - 1] ?? ''}`);
}

// ---------- Step 1: the file ----------

const twoPatients = (file: OpenFile): string =>
  `The records in this zip name ${file.patients} patients, or write one patient’s name or date of birth in different ways. Check the name and the date of birth each time you open one.`;

/** What to say about whose records these are, before one is read. */
const whose = (file: OpenFile): string[] => [
  ...(file.patients > 1 ? [twoPatients(file)] : []),
  ...(file.twins ? ['Two records here have the same name and date of birth and different record numbers. Check whose they are.'] : []),
];

function row(one: Found, n: number): HTMLElement {
  const lines = el('span', { class: 'k-row-main' }, el('strong', { dir: 'auto' }, one.problem ? one.name : (one.patient ?? 'No patient named')), el('span', {}, one.problem ?? [one.born ? `Born ${one.born}` : 'No date of birth in the file', one.number, one.title, one.from, one.made].filter(Boolean).join(' · ')));
  if (one.problem) return el('li', { class: 'rr-bad' }, el('div', { class: 'k-row' }, lines));
  const button = el('button', { type: 'button', class: 'btn ghost', 'aria-label': `Read record ${n + 1}, ${one.patient ?? 'no patient named'}, ${one.title ?? 'no title'}` }, 'Read', icon('right'));
  button.addEventListener('click', () => void read(n));
  return el('li', {}, el('div', { class: 'k-row' }, lines, button));
}

function renderFile(): void {
  const { file } = state;
  byId('rr-drop').hidden = Boolean(file);
  byId('rr-loaded').hidden = !file;
  if (!file) {
    byId('rr-found').replaceChildren();
    return;
  }
  const bad = file.records.filter((one) => one.problem).length;
  byId('rr-file-name').textContent = file.name;
  byId('rr-file-meta').textContent = file.zip ? `Zip, ${size(file.size)}. ${plural(file.records.length, 'record')} in it${bad ? `, and ${bad} of them cannot be read` : ''}.` : `XML file, ${size(file.size)}.`;
  byId('rr-found').replaceChildren(
    ...whose(file).map((words) => el('p', { class: 'k-tool-problem' }, words)),
    el('ul', { class: 'k-rows' }, ...file.records.map(row)),
    ...(file.others.length ? [el('p', { class: 'small muted' }, `Also in the zip, and not opened: ${file.others.slice(0, 40).join(', ')}${file.others.length > 40 ? `, and ${plural(file.others.length - 40, 'more file')}` : ''}.`)] : []),
  );
}

async function take(name: string, bytesOf: (() => Promise<Uint8Array>) | null): Promise<void> {
  if (state.busy) return;
  forgetFile();
  state.busy = true;
  const drop = byId('rr-drop');
  drop.classList.add('is-busy');
  drop.setAttribute('aria-busy', 'true');
  renderFrame();
  await workerReady;
  const problem = await trouble;
  let told: Told;
  if (problem !== '') told = { ok: false, problem };
  else {
    chosenAt = performance.now();
    requestsSince = 0;
    showWire();
    try {
      const bytes = bytesOf ? await bytesOf() : null;
      told = bytes ? await ask({ type: 'open', name, bytes }, [bytes.buffer as ArrayBuffer]) : await ask({ type: 'sample' });
    } catch {
      told = { ok: false, problem: 'The browser could not read this file. Copy it to your computer first and try again.' };
    }
  }
  state.busy = false;
  drop.classList.remove('is-busy');
  drop.removeAttribute('aria-busy');
  if (told.ok && told.answer.type === 'opened') {
    state.file = told.answer.file;
    state.sample = bytesOf === null;
    renderFile();
    renderFrame();
    const usable = state.file.records.flatMap((one, i) => (one.problem ? [] : [i]));
    // One record and nothing else to say: open it.
    if (state.file.records.length === 1 && usable.length === 1) await read(usable[0]!);
    else {
      byId('rr-h-1').focus({ preventScroll: true });
      announce(`The file has been read. ${plural(state.file.records.length, 'record')} in it. Choose one.`);
    }
    return;
  }
  if (!told.ok) showProblem(told.problem);
  renderFrame();
}

function takeFile(file: File): void {
  if (file.size > TOO_LARGE) {
    showProblem(`This file is ${size(file.size)}. The tool takes files up to ${size(TOO_LARGE)}.`);
    return;
  }
  void take(file.name, async () => new Uint8Array(await file.arrayBuffer()));
}

function forgetFile(): void {
  Object.assign(state, { file: null, sample: false, shown: -1, reach: 1, step: 1 });
  byId<HTMLInputElement>('rr-file').value = '';
  byId('rr-record').replaceChildren();
  showProblem('');
  void ask({ type: 'close' });
  renderFile();
  renderFrame();
}

// ---------- Step 2: the record ----------

async function read(n: number): Promise<void> {
  if (state.busy || !state.file) return;
  if (state.shown === n) {
    go(2);
    return;
  }
  state.busy = true;
  showProblem('');
  renderFrame();
  const told = await ask({ type: 'read', n });
  state.busy = false;
  // The person may have closed the file while it was being read.
  if (!state.file) return;
  if (!told.ok || told.answer.type !== 'read') {
    showProblem(told.ok ? 'The record could not be read.' : told.problem);
    renderFrame();
    return;
  }
  const { record, xml } = told.answer;
  const view = drawRecord(record, whose(state.file), state.sample, { print: () => window.print(), save: (one) => void saveAttachment(one, record.attachments[one - 1]?.kind ?? null) });
  byId('rr-record').replaceChildren(view.node);
  byId('rr-verdict').replaceChildren(verdict(record, secondReading(xml, view.drawn)));
  state.shown = n;
  state.reach = 2;
  go(2);
  watchTables(view.node);
  // The page's own heading takes a third of a small screen. The record starts at the top.
  byId('rr').scrollIntoView({ block: 'start' });
}

async function saveAttachment(n: number, kind: string | null): Promise<void> {
  const told = await ask({ type: 'attachment', n });
  if (!told.ok || told.answer.type !== 'attachment') {
    announce(told.ok ? 'The attachment could not be opened.' : told.problem);
    return;
  }
  // The name holds nothing of the record. The type is "a file", so the browser saves it and never opens it here.
  const url = URL.createObjectURL(new Blob([told.answer.bytes as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }));
  const link = el('a', { href: url, download: `attachment-${n}.${kind ?? 'bin'}` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  announce(`Your browser is saving attachment ${n}.`);
}

// ---------- Start ----------

function start(): void {
  const frame = document.getElementById('rr');
  if (!frame) return;
  byId('rr-off').hidden = true;
  frame.hidden = false;
  startWorker();
  watchRequests();
  trouble = testItself();
  void trouble.then(showSelfTest);

  for (const button of document.querySelectorAll<HTMLButtonElement>('#rr-steps [data-go]')) button.addEventListener('click', () => go(Number(button.dataset['go'])));
  byId('rr-back').addEventListener('click', () => go(1));
  byId('rr-next').addEventListener('click', () => {
    if (state.step === 1) go(2);
    else {
      forgetFile();
      go(1);
    }
  });
  const input = byId<HTMLInputElement>('rr-file');
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) takeFile(file);
  });
  byId('rr-sample').addEventListener('click', () => void take('', null));
  byId('rr-other').addEventListener('click', () => {
    forgetFile();
    byId('rr-file').focus();
  });

  // A file dropped anywhere on the page must never open in the tab in place of the tool.
  const drop = byId('rr-drop');
  window.addEventListener('dragover', (event) => event.preventDefault());
  window.addEventListener('drop', (event) => {
    event.preventDefault();
    drop.classList.remove('is-over');
    const file = event.dataTransfer?.files[0];
    if (file && !state.file) takeFile(file);
  });
  drop.addEventListener('dragenter', () => drop.classList.add('is-over'));
  drop.addEventListener('dragleave', (event) => {
    if (!(event.relatedTarget instanceof Node) || !drop.contains(event.relatedTarget)) drop.classList.remove('is-over');
  });

  // On paper the head of the record is always there, open or not on the screen.
  let closed: HTMLDetailsElement[] = [];
  window.addEventListener('beforeprint', () => {
    closed = [...document.querySelectorAll<HTMLDetailsElement>('.rr-head:not([open])')];
    for (const one of closed) one.open = true;
    fitPaper(byId('rr-record'));
  });
  window.addEventListener('afterprint', () => {
    freePaper(byId('rr-record'));
    for (const one of closed) one.open = false;
    closed = [];
  });
  // On a shared computer the browser's Back button must not bring a record back.
  window.addEventListener('pagehide', forgetFile);
  renderFrame();
}

start();
