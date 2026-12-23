// The page: three steps in one frame. This script asks which column is which, hands the choice to the
// worker beside it, and shows the comparison. It makes no request. The one thing it can keep is the
// choice of headings, in remember.ts, and only when the person ticks the box.
import { csvText } from '../../lib/table-csv';
import type { Choice, Role } from './engine/columns';
import { FEW, type Comparison, type Named, type Options } from './engine/compare';
import { num, plural, seconds, size, usd } from './format';
import type { Answer, FromWorker, OpenFile, SheetView, ToWorker, WorkerReady } from './protocol';
import { forget, kept, recall, remember } from './remember';
import { ROLE_WORDS, drawReport, mixedWords, savedRows, type Context } from './report';
import { TEST_ANSWER } from './selftest';
import { byId, el, fold } from './ui';

/** Above this the page does not try: the work needs many times the file's size in memory. */
const TOO_LARGE = 60 * 1024 * 1024;
/** What the price list weighs on its way here, for the line shown while it is still coming. A test holds it to the file. */
const LIST_KB = 390;

const STEP_NAMES = ['Open the export', 'Say which column is which', 'Read the comparison'];
const STEPS = STEP_NAMES.length;
/** The saved tables' own name. The opened file's name could hold a person's, so it is not carried over. */
const SAVED_AS = 'pharmacy-payments-compared.csv';

const state = {
  step: 1,
  /** The furthest step the person may open now. */
  reach: 1,
  file: null as OpenFile | null,
  sheet: 0,
  choice: {} as Choice,
  options: { fee: 'in', packages: false } as Options,
  /** Where the choice came from, for the line above it. */
  recalled: false,
  result: null as Comparison | null,
  prices: null as { first: number; last: number } | null,
  /** The worker and its price list are here, or are known not to come. */
  ready: false,
  busy: false,
  /** The names that will stand in the tables are being looked up. Nothing is compared until they are shown. */
  looking: false,
};

// ---------- The worker ----------

type Question = ToWorker extends infer M ? (M extends { id: number } ? Omit<M, 'id'> : never) : never;
type Told = { ok: true; answer: Answer } | { ok: false; problem: string; role?: Role };

let worker: Worker | null = null;
let lastId = 0;
const waiting = new Map<number, (told: Told) => void>();

// The worker's own files, the price list with them, are fetched as the page starts. The page waits for
// them before it starts the count of requests, so the count holds only what was asked for after a file
// was chosen.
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
  setTimeout(tellReady, 180_000);
  worker.onmessage = (event: MessageEvent<FromWorker | WorkerReady>) => {
    if ('ready' in event.data) {
      state.prices = event.data.prices;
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

const SELF_TEST_FAILED = 'This copy of the tool did not give the expected answer for its made-up file, so it will not read yours. Reload the page and try again.';
const NO_PRICES = 'The price list did not arrive, so the tool cannot compare. Check the connection, reload the page and try again.';
let trouble: Promise<string> = Promise.resolve('');

async function testItself(): Promise<string> {
  await workerReady;
  if (!worker) return '';
  if (!state.prices) return NO_PRICES;
  const late = new Promise<string>((resolve) => setTimeout(() => resolve(SELF_TEST_FAILED), 15_000));
  const run = ask({ type: 'test' }).then((told) => (told.ok && told.answer.type === 'tested' && told.answer.answer === TEST_ANSWER ? '' : SELF_TEST_FAILED));
  return Promise.race([run, late]);
}

function showSelfTest(problem: string): void {
  const line = byId('pp-selftest');
  if (!worker) {
    line.hidden = true;
    return;
  }
  byId('pp-selftest-say').textContent = problem === '' ? 'Passed its own test on the made-up file' : problem === NO_PRICES ? 'The price list did not arrive' : 'Did not pass its own test';
  line.classList.add('is-counting');
  line.classList.toggle('is-warn', problem !== '');
  if (problem !== '') {
    byId<HTMLInputElement>('pp-file').disabled = true;
    byId<HTMLButtonElement>('pp-sample').disabled = true;
    showProblem(problem);
  }
}

// ---------- The count of requests ----------

let chosenAt = Infinity;
let requestsSince = 0;

function showWire(): void {
  if (chosenAt === Infinity) return;
  const wire = byId('pp-wire');
  byId('pp-wire-say').textContent = `${plural(requestsSince, 'request')} since you chose a file`;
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
  byId('pp-live').textContent = text;
};

function showProblem(text: string, box = 'pp-problem'): void {
  const line = byId(box);
  line.textContent = text;
  line.hidden = text === '';
}

function renderFrame(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>('#pp-steps [data-go]')) {
    const n = Number(button.dataset['go']);
    const current = n === state.step;
    button.classList.toggle('is-current', current);
    button.classList.toggle('is-done', !current && n <= state.reach && n < Math.max(state.step, state.reach));
    button.disabled = state.busy || current || n > state.reach;
    if (current) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  }
  byId('pp-where').textContent = `Step ${state.step} of ${STEPS}: ${STEP_NAMES[state.step - 1] ?? ''}`;
  for (let n = 1; n <= STEPS; n++) byId(`pp-step-${n}`).hidden = n !== state.step;

  const back = byId<HTMLButtonElement>('pp-back');
  const next = byId<HTMLButtonElement>('pp-next');
  const tally = byId('pp-tally');
  back.hidden = state.step === 1;
  back.disabled = state.busy;
  next.classList.toggle('accent', state.step < STEPS);
  next.classList.toggle('ghost', state.step === STEPS);
  next.disabled = state.busy || (state.step === 1 && !state.file) || (state.step === 2 && state.looking);
  byId('pp-next-say').textContent = state.step === 1 ? 'Say which column is which' : state.step === 2 ? 'Compare' : 'Open another export';
  if (state.busy) tally.textContent = state.step !== 1 ? 'Comparing.' : state.ready ? 'Reading the file.' : `Waiting for the price list (${LIST_KB} KB).`;
  else if (state.step === 1) tally.textContent = state.file ? 'Nothing in the file has been changed.' : '';
  else if (state.step === 2) tally.textContent = state.choice.paid === undefined ? 'Choose the column that holds what was paid.' : `${plural(Object.keys(state.choice).length, 'column')} chosen.`;
  else tally.textContent = state.result ? `${plural(state.result.total.claims, 'claim')}, paid ${usd(state.result.total.paid)}.` : '';
}

function go(step: number): void {
  if (step < 1 || step > STEPS || step > state.reach) return;
  state.step = step;
  if (step === 2) renderColumns();
  else clearColumns();
  renderFrame();
  byId(`pp-h-${step}`).focus({ preventScroll: true });
  const frame = byId('pp');
  if (frame.getBoundingClientRect().top < 0) frame.scrollIntoView({ block: 'start' });
  announce(`Step ${step} of ${STEPS}: ${STEP_NAMES[step - 1] ?? ''}`);
}

// ---------- Step 1: the file ----------

const sheetNow = (): SheetView | null => state.file?.sheets[state.sheet] ?? null;

function stat(label: string, value: string): HTMLElement {
  return el('div', {}, el('dt', {}, label), el('dd', {}, value));
}

const leftOutWords = (sheet: SheetView): string =>
  sheet.leftOut.length ? `Left out, because they look like columns about people: ${sheet.leftOut.join(', ')}. This page does not show them, count them or use them.` : 'No column looks like one about patients. If one does hold patients, do not choose it in the next step.';

function renderFile(): void {
  const file = state.file;
  byId('pp-drop').hidden = Boolean(file);
  byId('pp-loaded').hidden = !file;
  const sheet = sheetNow();
  if (!file || !sheet) return;
  byId('pp-file-name').textContent = file.name;
  byId('pp-file-meta').textContent = `${file.kind === 'csv' ? 'CSV file' : `Excel workbook, ${plural(file.sheets.length, 'sheet')}`}, ${size(file.size)}. Read in ${seconds(file.ms)}.`;
  const usable = file.sheets.map((one, i) => [one, i] as const).filter(([one]) => one.headingRow > 0);
  const picker = byId('pp-sheet-pick');
  picker.hidden = usable.length < 2;
  byId<HTMLSelectElement>('pp-sheet').replaceChildren(...usable.map(([one, i]) => el('option', { value: String(i), selected: i === state.sheet }, one.hidden ? `${one.name} (hidden in the workbook)` : one.name)));
  byId('pp-file-stats').replaceChildren(stat('Rows of data', num(sheet.rows)), stat('Columns to choose from', num(sheet.columns.length)), stat('Columns that look like people, left out', num(sheet.leftOut.length)), stat('Columns with no heading, left out', num(sheet.noHeading)));
  byId('pp-left-out').textContent = leftOutWords(sheet);
}

/** Takes the sheet's columns: the choice kept from last time when its headings are all here, or a guess from the headings. */
function takeSheet(index: number): void {
  state.sheet = index;
  const sheet = sheetNow();
  if (!sheet) return;
  const before = recall(sheet.columns, kept());
  state.recalled = before !== null;
  state.choice = { ...(before?.choice ?? sheet.guess) };
  state.options = { fee: before?.fee ?? 'in', packages: false };
  state.result = null;
  state.reach = 2;
}

async function take(name: string, read: (() => Promise<Uint8Array>) | null): Promise<void> {
  if (state.busy) return;
  state.busy = true;
  showProblem('');
  const drop = byId('pp-drop');
  drop.classList.add('is-busy');
  drop.setAttribute('aria-busy', 'true');
  renderFrame();
  await workerReady;
  renderFrame();
  const problem = await trouble;
  let told: Told;
  if (problem !== '') told = { ok: false, problem };
  else {
    chosenAt = performance.now();
    requestsSince = 0;
    showWire();
    try {
      const bytes = read ? await read() : null;
      told = bytes ? await ask({ type: 'open', name, bytes }, [bytes.buffer as ArrayBuffer]) : await ask({ type: 'sample' });
    } catch {
      told = { ok: false, problem: 'The browser could not read this file. Close it in Excel and try again.' };
    }
  }
  state.busy = false;
  drop.classList.remove('is-busy');
  drop.removeAttribute('aria-busy');
  // The button or the file picker that had the focus is about to be hidden.
  const lost = document.activeElement === document.body || drop.contains(document.activeElement);
  if (told.ok && told.answer.type === 'opened') {
    state.file = told.answer.file;
    // Open on the sheet with the most rows among those that have headings.
    const sheets = state.file.sheets;
    takeSheet(sheets.reduce((most, one, i) => (one.headingRow > 0 && (sheets[most]!.headingRow === 0 || one.rows > sheets[most]!.rows) ? i : most), 0));
    renderFile();
    announce(`${state.file.name} has been read. Nothing in it has been changed.`);
  } else if (!told.ok) showProblem(told.problem);
  renderFrame();
  if (state.file && lost) byId('pp-next').focus();
}

function takeFile(file: File): void {
  if (file.size > TOO_LARGE) {
    showProblem(`This file is ${size(file.size)}. The tool takes files up to ${size(TOO_LARGE)}. Export a shorter period and try again.`);
    return;
  }
  void take(file.name, async () => new Uint8Array(await file.arrayBuffer()));
}

function forgetFile(): void {
  Object.assign(state, { file: null, result: null, sheet: 0, choice: {}, reach: 1 });
  byId<HTMLInputElement>('pp-file').value = '';
  byId('pp-result').replaceChildren();
  showProblem('');
  void ask({ type: 'close' });
  renderFile();
  renderFrame();
}

// ---------- Step 2: which column is which ----------

const ROLES = Object.keys(ROLE_WORDS) as Role[];

function renderColumns(): void {
  const sheet = sheetNow();
  if (!sheet) return;
  byId('pp-recalled').hidden = !state.recalled;
  for (const role of ROLES) {
    byId<HTMLSelectElement>(`pp-role-${role}`).replaceChildren(
      el('option', { value: '', selected: state.choice[role] === undefined }, role === 'paid' ? 'Choose a column' : 'None'),
      ...sheet.columns.map(({ column, heading }) => el('option', { value: String(column), selected: state.choice[role] === column }, heading)),
    );
  }
  byId<HTMLInputElement>('pp-remember').checked = state.recalled;
  byId('pp-forget').hidden = kept().length === 0;
  byId('pp-left-out-2').textContent = leftOutWords(sheet);
  showProblem('', 'pp-problem-2');
  renderChoice();
}

/** What follows from the choice: the question about the fee, and the preview of the chosen columns. */
function renderChoice(changed = false): void {
  const sheet = sheetNow();
  if (!sheet) return;
  byId('pp-fee').hidden = state.choice.fee === undefined;
  byId<HTMLInputElement>(`pp-fee-${state.options.fee}`).checked = true;
  const cells = new Map(sheet.preview);
  const chosen = ROLES.filter((role) => state.choice[role] !== undefined);
  const rows = cells.get(sheet.columns[0]?.column ?? 0)?.length ?? 0;
  const heading = (role: Role): string => sheet.columns.find(({ column }) => column === state.choice[role])?.heading ?? '';
  byId('pp-preview').replaceChildren(
    el(
      'table',
      { class: 'k-tool-table' },
      el('caption', { class: 'visually-hidden' }, 'The first rows of the columns you chose'),
      el('thead', {}, el('tr', {}, ...chosen.map((role) => el('th', { scope: 'col' }, ROLE_WORDS[role], el('span', { class: 'pp-heading' }, heading(role)))))),
      el('tbody', {}, ...Array.from({ length: rows }, (_, i) => el('tr', {}, ...chosen.map((role) => el('td', {}, cells.get(state.choice[role]!)?.[i] || 'Blank'))))),
    ),
  );
  byId('pp-preview').hidden = chosen.length === 0;
  void listNames(changed);
}

/** The first rows and the names stand on the page only while this step is open. */
function clearColumns(): void {
  byId('pp-preview').replaceChildren();
  byId('pp-names-lists').replaceChildren();
}

/** A long list shows this many names, and the rest in a fold. */
const SHOWN_NAMES = 20;
let lastLook = 0;

/**
 * The names that will stand in the tables, before anything is compared. No rule can tell one person with
 * ten fills from a payer with ten claims, so the person who knows the file decides.
 */
async function listNames(changed: boolean): Promise<void> {
  const turn = ++lastLook;
  const { pharmacy, payer } = state.choice;
  const box = byId('pp-names');
  if (pharmacy === undefined && payer === undefined) {
    box.hidden = true;
    state.looking = false;
    renderFrame();
    return;
  }
  state.looking = true;
  renderFrame();
  const told = await ask({ type: 'names', sheet: state.sheet, choice: { ...state.choice }, options: state.options });
  if (turn !== lastLook) return;
  state.looking = false;
  if (state.step !== 2) return;
  const lists: HTMLElement[] = [];
  const count: string[] = [];
  if (told.ok && told.answer.type === 'named') {
    const { names } = told.answer;
    for (const which of ['pharmacy', 'payer'] as const) {
      const one = names[which];
      if (!one) continue;
      if (one.names.length) count.push(plural(one.names.length, which === 'pharmacy' ? 'pharmacy' : 'payer', which === 'pharmacy' ? 'pharmacies' : 'payers'));
      lists.push(el('div', {}, el('h4', {}, which === 'pharmacy' ? 'Pharmacies' : 'Payers'), ...namesOf(which, one)));
    }
  } else if (!told.ok) lists.push(el('p', { class: 'small muted' }, told.problem));
  byId('pp-names-say').hidden = count.length === 0;
  byId('pp-names-lists').replaceChildren(...lists);
  box.hidden = false;
  if (changed) announce(count.length ? `Names in the tables now: ${count.join(' and ')}.` : 'No name will be in the tables.');
  renderFrame();
}

function namesOf(which: 'pharmacy' | 'payer', { names, few, mixed }: Named): HTMLElement[] {
  const [one, many] = which === 'pharmacy' ? ['pharmacy', 'pharmacies'] : ['payer', 'payers'];
  const say = (text: string): HTMLElement => el('p', { class: 'small muted' }, text);
  if (mixed) return [say(mixedWords(which, mixed))];
  const list = (some: Named['names']): HTMLElement => el('ul', { class: 'pp-name-list' }, ...some.map(({ name, claims }) => el('li', {}, name, el('span', {}, plural(claims, 'claim')))));
  const out: HTMLElement[] = [];
  if (names.length) out.push(list(names.slice(0, SHOWN_NAMES)));
  else out.push(say(`No ${one} has ${FEW} claims or more, so none is named.`));
  if (names.length > SHOWN_NAMES) out.push(fold(`${num(names.length - SHOWN_NAMES)} more`, false, list(names.slice(SHOWN_NAMES))));
  if (few) out.push(say(`${plural(few, one, many)} with fewer than ${FEW} claims will be added up and not named.`));
  return out;
}

function choose(role: Role, value: string): void {
  if (value === '') delete state.choice[role];
  else state.choice[role] = Number(value);
  state.result = null;
  state.reach = 2;
  showProblem('', 'pp-problem-2');
  renderChoice(true);
  renderFrame();
}

/** Two parts read from one column would count it twice, so the page asks first. */
function twice(): string {
  const seen = new Map<number, Role>();
  for (const role of ROLES) {
    const column = state.choice[role];
    if (column === undefined) continue;
    const other = seen.get(column);
    if (other) return `${ROLE_WORDS[other]} and ${ROLE_WORDS[role]} are both set to the same column. Change one of them.`;
    seen.set(column, role);
  }
  return '';
}

// ---------- Step 3: the comparison ----------

async function run(): Promise<boolean> {
  const sheet = sheetNow();
  const file = state.file;
  if (!sheet || !file || state.busy || state.looking) return false;
  const same = twice();
  if (same !== '') {
    showProblem(same, 'pp-problem-2');
    return false;
  }
  state.busy = true;
  renderFrame();
  const told = await ask({ type: 'compare', sheet: state.sheet, choice: state.choice, options: state.options });
  state.busy = false;
  if (!told.ok || told.answer.type !== 'compared') {
    showProblem(told.ok ? '' : told.problem, 'pp-problem-2');
    renderFrame();
    if (!told.ok && told.role) byId(`pp-role-${told.role}`).focus();
    return false;
  }
  const result = told.answer.result;
  if (result.total.claims === 0) {
    showProblem('No row of this sheet could be counted as a claim. Check the column chosen for what was paid.', 'pp-problem-2');
    renderFrame();
    byId('pp-role-paid').focus();
    return false;
  }
  state.result = result;
  state.reach = STEPS;
  const context: Context = { fileName: file.name, sheetName: file.sheets.length > 1 ? sheet.name : null, columns: sheet.columns, leftOut: sheet.leftOut, choice: state.choice, options: state.options, prices: state.prices!, today: Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000) };
  byId('pp-result').replaceChildren(
    ...drawReport(result, context, {
      print: () => window.print(),
      save: () => save(csvText(savedRows(result, context)), SAVED_AS),
      packages: () => {
        state.options = { ...state.options, packages: !state.options.packages };
        void run().then((done) => {
          if (!done) return;
          announce('Compared again.');
          document.querySelector<HTMLButtonElement>('.pp-packages')?.focus();
        });
      },
    }),
  );
  renderFrame();
  return true;
}

async function toComparison(): Promise<void> {
  if (!(await run())) return;
  const sheet = sheetNow();
  if (sheet && byId<HTMLInputElement>('pp-remember').checked) state.recalled = remember(sheet.columns, state.choice, state.options.fee);
  go(STEPS);
}

function save(text: string, name: string): void {
  const address = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const link = el('a', { href: address, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(address), 60_000);
  announce(`Your browser is saving ${name}.`);
}

// ---------- Start ----------

function start(): void {
  const frame = document.getElementById('pp');
  if (!frame) return;
  byId('pp-off').hidden = true;
  frame.hidden = false;
  startWorker();
  watchRequests();
  trouble = testItself();
  void trouble.then(showSelfTest);

  for (const button of document.querySelectorAll<HTMLButtonElement>('#pp-steps [data-go]')) {
    button.addEventListener('click', () => {
      const step = Number(button.dataset['go']);
      if (step === STEPS && !state.result) void toComparison();
      else go(step);
    });
  }
  byId('pp-back').addEventListener('click', () => go(state.step - 1));
  byId('pp-next').addEventListener('click', () => {
    if (state.step === 1) go(2);
    else if (state.step === 2) void toComparison();
    else {
      forgetFile();
      go(1);
    }
  });

  const input = byId<HTMLInputElement>('pp-file');
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) takeFile(file);
  });
  byId('pp-sample').addEventListener('click', () => void take('', null));
  byId('pp-other').addEventListener('click', () => {
    forgetFile();
    byId('pp-file').focus();
  });
  byId<HTMLSelectElement>('pp-sheet').addEventListener('change', (event) => {
    takeSheet(Number((event.target as HTMLSelectElement).value));
    renderFile();
    renderFrame();
  });

  for (const role of ROLES) byId<HTMLSelectElement>(`pp-role-${role}`).addEventListener('change', (event) => choose(role, (event.target as HTMLSelectElement).value));
  for (const fee of ['in', 'out'] as const) {
    byId<HTMLInputElement>(`pp-fee-${fee}`).addEventListener('change', () => {
      state.options = { ...state.options, fee };
      state.result = null;
      state.reach = 2;
      // Whether the fee is in the amount decides which rows are reversals, and so how many claims a name has.
      void listNames(true);
    });
  }
  const forgetKept = (): void => {
    forget();
    state.recalled = false;
    byId<HTMLInputElement>('pp-remember').checked = false;
    byId('pp-forget').hidden = true;
    byId('pp-recalled').hidden = true;
    announce('The columns kept on this computer are forgotten.');
  };
  byId('pp-forget').addEventListener('click', () => {
    forgetKept();
    byId('pp-remember').focus();
  });
  byId('pp-remember').addEventListener('change', (event) => {
    if (!(event.target as HTMLInputElement).checked && kept().length > 0) forgetKept();
  });

  // A file dropped anywhere on the page must never open in the tab in place of the tool.
  const drop = byId('pp-drop');
  window.addEventListener('dragover', (event) => event.preventDefault());
  window.addEventListener('drop', (event) => {
    event.preventDefault();
    drop.classList.remove('is-over');
    const file = event.dataTransfer?.files[0];
    if (file && state.step === 1 && !state.file) takeFile(file);
  });
  drop.addEventListener('dragenter', () => drop.classList.add('is-over'));
  drop.addEventListener('dragleave', (event) => {
    if (!(event.relatedTarget instanceof Node) || !drop.contains(event.relatedTarget)) drop.classList.remove('is-over');
  });
  renderFrame();
}

start();
