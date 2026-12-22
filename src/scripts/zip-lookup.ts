/**
 * The ZIP code lookup (/health-centers/zip-codes/): reads ZIP codes from its box or from what follows # in the page's
 * address, and draws the health centers that named each in their reports.
 *
 * What leaves the browser: for each ZIP code, a request to this site for one file, named by the first two digits
 * (/data/health-centers/zips/02.js). The rest of a ZIP code is never part of a request. What follows # in an address
 * stays in the browser. Nothing is stored, and the page's rules let it open no other connection.
 */
import { KINDS, LOOKUP_VERSION, MOST_ZIPS, centersIn, csvLine, firstTwo, hashOf, lookupAddress, notNamedLine, readZips, tableHead, tableLines, wordsOf, zipsOfHash, type Held, type LookupFile, type LookupRow } from '../lib/zip-lookup';

/** The health centers of one ZIP code drawn before the reader asks for the rest. */
const FIRST_ROWS = 12;
/** A button that opens one or two rows is not worth a press, so a table a little longer is drawn whole. */
const FEW_MORE = 4;
/** Past this many ZIP codes each one is drawn closed, so that a long list does not make a page of hundreds of screens. */
const MOST_OPEN = 3;
/** The most words of one kind a note repeats. */
const MOST_SAID = 5;
const RECORDS = '/health-centers/records/';

const byId = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`The page has no part named ${id}`);
  return node as T;
};
type Child = Node | string | false;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) node.setAttribute(name, value);
  node.append(...children.filter((c): c is Node | string => c !== false));
  return node;
}
const plural = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

const box = byId<HTMLTextAreaElement>('zl-zips');
const problem = byId('zl-problem');
const notes = byId('zl-notes');
const out = byId('zl-out');
const key = byId('zl-key');
const foot = byId('zl-foot');
const tally = byId('zl-tally');
const live = byId('zl-live');

/** One ZIP code, and its rows in its file. No rows: no health center named it. */
interface Found {
  zip: string;
  file: LookupFile;
  rows: readonly LookupRow[];
}
let shown: Found[] = [];
let years: readonly number[] = [];
let turn = 0;

const loading = new Map<string, Promise<LookupFile>>();
/** One file of this site, imported once and kept in memory. A failed import can be tried again. */
function load(first: string): Promise<LookupFile> {
  const had = loading.get(first);
  if (had) return had;
  const asked = (import(/* @vite-ignore */ lookupAddress(first)) as Promise<{ default: LookupFile }>)
    .then(({ default: file }) => {
      if (file?.v !== LOOKUP_VERSION) throw new Error('The file is not of a known version.');
      return file;
    })
    .catch((error: unknown) => {
      loading.delete(first);
      throw error;
    });
  loading.set(first, asked);
  return asked;
}
async function find(zip: string): Promise<Found> {
  const file = await load(firstTwo(zip));
  return { zip, file, rows: file.zips[zip] ?? [] };
}

// ---------- Drawing ----------

const last = (): number => years.length - 1;
/** A table drawn as the kit draws one (KTable), so it takes the kit's styles and becomes lines on a phone. */
function table(title: string, name: string, heads: readonly string[], rows: readonly { name: Node; cells: readonly string[] }[]): HTMLElement {
  const body = el('tbody');
  const folds = rows.length > FIRST_ROWS + FEW_MORE;
  rows.forEach((row, i) => {
    const tr = el('tr', {}, el('th', { scope: 'row' }, row.name), ...row.cells.map((c, n) => el('td', { class: 'k-num', 'data-label': heads[n]! }, el('span', {}, c))));
    tr.hidden = folds && i >= FIRST_ROWS;
    body.append(tr);
  });
  const figure = el(
    'figure',
    { class: 'k-table is-stack cols-narrow' },
    el(
      'table',
      {},
      el('caption', { class: 'visually-hidden' }, title),
      el('colgroup', {}, el('col'), ...heads.map(() => el('col', { class: 'k-col-num' }))),
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, name), ...heads.map((h) => el('th', { scope: 'col', class: 'k-num' }, h)))),
      body,
    ),
  );
  if (folds) {
    const more = el('button', { type: 'button', class: 'k-tool-link' }, `Show all ${rows.length}`);
    more.addEventListener('click', () => {
      const next = body.rows[FIRST_ROWS]!;
      for (const tr of body.rows) tr.hidden = false;
      more.remove();
      // The focus goes on from where the button was: the first row it opened.
      const go = next.querySelector('a') ?? next.cells[0]!;
      if (!(go instanceof HTMLAnchorElement)) go.tabIndex = -1;
      go.focus();
    });
    figure.append(more);
  }
  return figure;
}
function centerName(file: LookupFile, row: LookupRow, linked: boolean): HTMLElement {
  const [id, name, city, state] = file.centers[row[0]]!;
  return el('span', {}, linked ? el('a', { href: `${RECORDS}${id.toLowerCase()}/` }, name) : name, el('span', { class: 'k-sub' }, `${city}, ${state}`));
}
const cells = (values: readonly Held[]): string[] => values.map(wordsOf);

/** What the files say of one ZIP code, in a sentence or two. */
function sayOf({ rows }: Found): string {
  if (rows.length === 0) return `No health center named this ZIP code in its reports for ${years[0]} to ${years[last()]}. HRSA tells health centers to put ZIP codes with 10 or fewer of their patients together, so this does not mean no one from here is a patient. It may also not be a ZIP code in use: this page cannot tell.`;
  const [then, now] = [centersIn(rows, 0), centersIn(rows, last())];
  const before = `In ${years[0]}, ${then === 0 ? 'none did' : `${then === 1 ? 'one health center' : `${then} health centers`} named it`}.`;
  if (now === 0) return `No health center named this ZIP code in its report for ${years[last()]}. One or more did in an earlier year.`;
  if (now === 1) return `One health center named this ZIP code in its ${years[last()]} report, and no other did. Another may have 10 or fewer patients here, which HRSA has it report without the ZIP code. ${before}`;
  return `${now} health centers named this ZIP code in their ${years[last()]} reports. ${before}`;
}

/** The tables of one ZIP code: its health centers by year, and their patients' insurance in the latest. */
function tables({ zip, file, rows }: Found): HTMLElement[] {
  if (rows.length === 0) return [];
  const parts: HTMLElement[] = [];
  parts.push(table(`Patients reported from ${zip}, by health center and year`, 'Patients reported', years.map(String), rows.map((r) => ({ name: centerName(file, r, true), cells: cells(r[1]) }))));
  const now = rows.filter((r) => r[2] !== undefined);
  if (now.length > 0) {
    const kinds = table(`Main medical insurance of the patients reported from ${zip} in ${years[last()]}`, 'Patients by insurance', KINDS.map((k) => k.label), now.map((r) => ({ name: centerName(file, r, false), cells: cells(r[2]!) })));
    parts.push(el('details', { class: 'k-tool-fold' }, el('summary', {}, el('span', {}, `Their medical insurance in ${years[last()]}`)), el('div', { class: 'zl-fold' }, kinds)));
  }
  return parts;
}
/** One ZIP code: its number, what the files say of it, and its tables. */
function block(found: Found): HTMLElement {
  const id = `zl-h-${found.zip}`;
  return el('section', { class: 'zl-zip', 'aria-labelledby': id }, el('div', { class: 'zl-zip-head' }, el('h3', { id, tabindex: '-1' }, found.zip), el('p', {}, sayOf(found))), ...tables(found));
}
/** The same in a long list: closed, with its number of health centers on the line that opens it. */
function closed(found: Found): HTMLElement {
  const now = centersIn(found.rows, last());
  return el('details', { class: 'k-tool-fold zl-closed' }, el('summary', {}, el('h3', { id: `zl-h-${found.zip}` }, found.zip), el('span', {}, `${now === 0 ? 'Not named' : plural(now, 'health center')} in ${years[last()]}`)), el('div', { class: 'zl-fold zl-open' }, el('p', {}, sayOf(found)), ...tables(found)));
}

/** Of the ZIP codes looked up, how many one health center alone named in the latest year, and how many none did. */
function sayOfAll(all: readonly Found[]): string {
  const now = all.map((f) => centersIn(f.rows, last()));
  const [one, none] = [now.filter((n) => n === 1).length, now.filter((n) => n === 0).length];
  const were = (n: number): string => `${n} of these ${all.length} ZIP codes ${n === 1 ? 'was' : 'were'} named by`;
  if (one + none === 0) return `In ${years[last()]}, each of these ${all.length} ZIP codes was named by more than one health center.`;
  if (one === 0) return `In ${years[last()]}, ${were(none)} no health center.`;
  return `In ${years[last()]}, ${were(one)} one health center and no other.${none > 0 ? ` No health center named ${none} of them.` : ''}`;
}

/** With several ZIP codes: how many health centers each had, year by year, and a way down to each. */
function overview(all: readonly Found[]): HTMLElement {
  const rows = all.map((f) => {
    const go = el('button', { type: 'button', class: 'k-tool-link' }, f.zip);
    go.addEventListener('click', () => {
      // A closed ZIP code is opened on the way, and its own line takes the focus.
      const head = byId(`zl-h-${f.zip}`);
      const line = head.closest('summary') ?? head;
      if (line.parentElement instanceof HTMLDetailsElement) line.parentElement.open = true;
      line.scrollIntoView();
      line.focus({ preventScroll: true });
    });
    return { name: go, cells: years.map((_, i) => String(centersIn(f.rows, i))) };
  });
  const figure = table('Health centers that named each ZIP code, by year', 'Health centers', years.map(String), rows);
  figure.classList.add('zl-overview');
  return el('section', { class: 'zl-zip', 'aria-labelledby': 'zl-h-all' }, el('div', { class: 'zl-zip-head' }, el('h3', { id: 'zl-h-all' }, 'Side by side'), el('p', {}, `${sayOfAll(all)}${all.length > MOST_OPEN ? ' Choose one to open it.' : ''}`)), figure);
}

function draw(all: Found[]): void {
  shown = all;
  years = all[0]!.file.years;
  out.replaceChildren(...(all.length > 1 ? [overview(all)] : []), ...(all.length > MOST_OPEN ? [el('div', { class: 'k-tool-folds' }, ...all.map(closed))] : all.map(block)));
  out.hidden = false;
  key.hidden = all.every((f) => f.rows.length === 0);
  foot.hidden = false;
  const centers = new Set(all.flatMap((f) => f.rows.map((r) => f.file.centers[r[0]]![0]))).size;
  tally.textContent = `${plural(all.length, 'ZIP code')}, ${plural(centers, 'health center')}`;
  live.textContent = all.length === 1 ? `${all[0]!.zip}. ${sayOf(all[0]!)}` : `${plural(all.length, 'ZIP code')} looked up, ${plural(centers, 'health center')} listed.`;
}

function tell(words: string): void {
  problem.textContent = words;
  problem.hidden = words === '';
}
/** The box says whether its own words were refused, and points to the line that says why. */
const boxHint = box.getAttribute('aria-describedby') ?? '';
function mark(wrong: boolean): void {
  box.setAttribute('aria-invalid', String(wrong));
  box.setAttribute('aria-describedby', wrong ? `${problem.id} ${boxHint}`.trim() : boxHint);
}
/** What was read in another way than typed, said in plain words. */
function noteOn(read: ReturnType<typeof readZips>): void {
  const said: string[] = [];
  const some = (words: readonly string[]): string => `${words.slice(0, MOST_SAID).join(', ')}${words.length > MOST_SAID ? ` and ${words.length - MOST_SAID} more` : ''}`;
  if (read.padded.length > 0) said.push(`Read ${some(read.padded.map((p) => `${p.typed} as ${p.zip}`))}, because a spreadsheet drops the first zeros.`);
  if (read.not.length > 0) said.push(`Left out, not a ZIP code: ${some(read.not)}.`);
  if (read.over > 0) said.push(`Only the first ${MOST_ZIPS} are shown; ${plural(read.over, 'more was', 'more were')} left out. The state files below hold every ZIP code.`);
  notes.textContent = said.join(' ');
  notes.hidden = said.length === 0;
}

async function lookUp(typed: string, write: boolean): Promise<void> {
  const mine = (turn += 1);
  const read = readZips(typed);
  noteOn(read);
  mark(read.zips.length === 0);
  if (read.zips.length === 0) {
    tell('Type at least one ZIP code of five digits, such as 02907.');
    box.focus();
    return;
  }
  tell('');
  const slow = window.setTimeout(() => (live.textContent = 'Looking up.'), 400);
  try {
    const all = await Promise.all(read.zips.map(find));
    if (mine !== turn) return;
    draw(all);
    if (write) history.replaceState(null, '', hashOf(read.zips));
  } catch {
    if (mine === turn) tell('The file for one of these ZIP codes did not load. Check the connection and try again.');
  } finally {
    window.clearTimeout(slow);
  }
}

// ---------- Taking it away ----------

function saveCsv(): void {
  const text = csvLine(tableHead(years)) + shown.flatMap((f) => (f.rows.length > 0 ? tableLines(f.zip, f.rows, f.file.centers) : [notNamedLine(f.zip, years)])).join('');
  const address = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const link = el('a', { href: address, download: shown.length === 1 ? `health-centers-${shown[0]!.zip}.csv` : 'health-centers-by-zip-code.csv' });
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(address), 60_000);
  live.textContent = 'Saved as a CSV file.';
}
async function copyAddress(button: HTMLButtonElement): Promise<void> {
  const label = button.textContent;
  const address = new URL(hashOf(shown.map((f) => f.zip)), location.href).href;
  let done = true;
  try {
    await navigator.clipboard.writeText(address);
  } catch {
    done = false;
  }
  button.textContent = done ? 'Copied' : 'Copy it from the address bar';
  live.textContent = done ? 'Link copied.' : 'Your browser did not allow the copy. The link is in the address bar.';
  window.setTimeout(() => (button.textContent = label), 4000);
}

function fromAddress(): boolean {
  const zips = zipsOfHash(location.hash);
  if (zips.length === 0) return false;
  box.value = zips.join(', ');
  void lookUp(box.value, false);
  return true;
}

byId('zl-go').addEventListener('click', () => void lookUp(box.value, true));
box.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  void lookUp(box.value, true);
});
byId('zl-example').addEventListener('click', () => {
  box.value = byId('zl-example').dataset['zips'] ?? '';
  void lookUp(box.value, true);
});
byId('zl-save').addEventListener('click', saveCsv);
byId<HTMLButtonElement>('zl-copy').addEventListener('click', (event) => void copyAddress(event.currentTarget as HTMLButtonElement));
window.addEventListener('hashchange', fromAddress);

byId('zl').hidden = false;
byId('zl-off').hidden = true;
fromAddress();
