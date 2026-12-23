// The Sliding Fee page: reads the boxes, shows the sum and the percent beside them as they are typed, opens
// and saves the clinic's own schedule, and prints the sheet. It stores nothing in the browser and makes no
// request. The arithmetic is in engine.ts, the clinic's file in clinic.ts and the words in words.ts; this
// file only draws.
import { requestsSince, wireSay } from '../schedule-designer/wire';
import { LONGEST, MOST_BYTES, MOST_CLASSES, fileName, fileText, limitText, limitsDoubt, openFile, scheduleProblems, type Clinic } from './clinic';
import { MOST_INCOMES, PLACES, chooseYear, incomeBox, incomeName, isOften, readAmount, readFamily, readLimit, type IncomeBoxes, type Often, type Place, type Reading, type YearChoice, type YearTable } from './engine';
import { EXAMPLE_CLINIC, EXAMPLE_FAMILY } from './example';
import { NOTES_FOR, NOTES_TITLE, manualNotes } from './manual';
import { DECIDES, OFTEN_CHOICE, ROUNDING, behindSay, day, emptySay, incomeSum, payNote, reportOf, yearDoubt, yearSay, type Report } from './words';

type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | boolean | undefined>;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    node.setAttribute(name, value === true ? '' : value);
  }
  for (const child of children) if (child !== null && child !== undefined && child !== false) node.append(child);
  return node;
}

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as T;
}
type Box = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const box = <T extends Box = HTMLInputElement>(id: string): T => byId<T>(id);
const say = (text: string): void => {
  byId('sf-live').textContent = text;
};

// ---------- What the page remembers while it is open ----------

/** The guidelines the page was sent with, newest first. */
const YEARS = JSON.parse(byId('sf-data').dataset.years ?? '[]') as YearTable[];
const HELD = YEARS.map((y) => y.year);
let clinic: Clinic | null = null;
/** The invented clinic is open. */
let example = false;
/** A year the reader chose by hand, over the one the file gives. */
let picked: number | null = null;
let rows: number[] = [];
let lastRow = 0;
/** The boxes the reader has left at least once: only these are marked wrong. */
const left = new Set<string>();
let shown: { report: Report; table: YearTable; choice: YearChoice; place: Place; oldYear: string | null; plainYear: string | null } | null = null;
let later = 0;
let sayLater = 0;
/** An answer went away and that has not been read out yet. */
let gone = false;
/** The answer that was read out last, so that typing a label does not repeat it, or lose it. */
let told = '';

/** Today by the reader's own clock, as "2026-12-23". */
function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const chosen = (name: string): Place => PLACES.find((p) => p === document.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value) ?? 'states';
function choose(name: string, place: Place): void {
  for (const input of document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)) input.checked = input.value === place;
}

// ---------- The incomes, one row each ----------

function addRow(): number {
  const id = ++lastRow;
  rows.push(id);
  const often = el('select', { class: 'k-control', id: incomeBox(id, 'often') }, el('option', { value: '' }, 'Choose'), ...(Object.keys(OFTEN_CHOICE) as Often[]).map((key) => el('option', { value: key }, OFTEN_CHOICE[key])));
  const remove = el('button', { type: 'button', class: 'k-tool-link sf-remove' }, 'Remove');
  remove.addEventListener('click', () => removeRow(id));
  byId('sf-rows').append(
    el(
      'div',
      { class: 'sf-row', id: `sf-row-${id}`, role: 'group' },
      el('div', { class: 'k-form-field is-amount' }, el('label', { for: incomeBox(id, 'amount') }, 'One payment'), el('span', { class: 'sf-box' }, el('span', { class: 'sf-unit', 'aria-hidden': 'true' }, '$'), el('input', { class: 'k-control', id: incomeBox(id, 'amount'), type: 'text', inputmode: 'decimal', autocomplete: 'off' }))),
      el('div', { class: 'k-form-field is-often' }, el('label', { for: incomeBox(id, 'often') }, 'How often'), often),
      el('div', { class: 'k-form-field is-label' }, el('label', { for: incomeBox(id, 'label') }, 'What it is ', el('span', { class: 'k-form-optional' }, 'optional')), el('input', { class: 'k-control', id: incomeBox(id, 'label'), type: 'text', autocomplete: 'off', maxlength: '40' })),
      el('div', { class: 'sf-row-end' }, el('div', { class: 'sf-row-sum', id: `sf-sum-${id}` }), remove),
    ),
  );
  return id;
}

function removeRow(id: number): void {
  const at = rows.indexOf(id);
  // Off the list before it leaves the page: taking away a box that has the focus also fires its events.
  rows.splice(at, 1);
  byId(`sf-row-${id}`).remove();
  if (rows.length === 0) addRow();
  update();
  box(incomeBox(rows[Math.min(at, rows.length - 1)]!, 'amount')).focus();
  say('Income removed.');
}

const incomes = (): IncomeBoxes[] => rows.map((id) => ({ id, label: box(incomeBox(id, 'label')).value, amount: box(incomeBox(id, 'amount')).value, often: box<HTMLSelectElement>(incomeBox(id, 'often')).value }));

/** Under each pay its own sum, and the slip to look for in a pay of that kind. */
function drawSums(all: readonly IncomeBoxes[]): void {
  all.forEach((row, i) => {
    const name = incomeName(row.label, i);
    const group = byId(`sf-row-${row.id}`);
    group.setAttribute('aria-label', name);
    const remove = group.querySelector<HTMLButtonElement>('.sf-remove')!;
    remove.setAttribute('aria-label', `Remove ${name}`);
    remove.hidden = all.length === 1;
    const amount = readAmount(row.amount);
    const sum = byId(`sf-sum-${row.id}`);
    if (amount.kind !== 'ok' || !isOften(row.often)) {
      sum.replaceChildren();
      return;
    }
    const note = payNote(amount.value, row.often);
    sum.replaceChildren(el('p', {}, incomeSum(amount.value, row.often)), ...(note === null ? [] : [el('p', { class: 'sf-note' }, note)]));
  });
}

// ---------- A box that holds something the page cannot use ----------

function markBox(input: Box, wrong: string | undefined): void {
  const field = input.closest('.k-form-field')!;
  let line = field.querySelector<HTMLElement>('.k-form-wrong');
  const others = (input.getAttribute('aria-describedby') ?? '').split(' ').filter((id) => id !== '' && id !== `${input.id}-wrong`);
  if (wrong === undefined) {
    line?.remove();
    input.removeAttribute('aria-invalid');
  } else {
    if (!line) {
      line = el('p', { class: 'k-form-wrong', id: `${input.id}-wrong` });
      field.append(line);
    }
    if (line.textContent !== wrong) line.textContent = wrong;
    input.setAttribute('aria-invalid', 'true');
    others.push(`${input.id}-wrong`);
  }
  if (others.length > 0) input.setAttribute('aria-describedby', others.join(' '));
  else input.removeAttribute('aria-describedby');
}

function markWrong(reading: Reading): void {
  const words = new Map(reading.wrong.filter((w) => left.has(w.box)).map((w) => [w.box, w.say]));
  for (const input of byId('sf-form').querySelectorAll<HTMLInputElement>('input.k-control')) markBox(input, words.get(input.id));
}

/** The words beside a box, with the income's name before them in a row. */
function labelOf(id: string): string {
  const label = document.querySelector(`label[for="${id}"]`)?.cloneNode(true) as HTMLElement | undefined;
  label?.querySelector('.k-form-optional')?.remove();
  const words = label?.textContent?.trim() || id;
  const group = byId(id).closest('[role="group"]')?.getAttribute('aria-label');
  return group ? `${group}: ${words.toLowerCase()}` : words;
}

// ---------- The answer ----------

const sumList = (report: Report): HTMLElement =>
  el('dl', { class: 'sf-sum' }, ...[...report.incomes, { label: 'Together', sum: report.total }, report.guideline, { label: 'Percent', sum: report.divide }].map((line) => el('div', {}, el('dt', {}, line.label), el('dd', {}, line.sum))));

function ladder(report: Report): HTMLElement | null {
  if (!report.ladder) return null;
  return el(
    'table',
    { class: 'k-tool-table sf-ladder' },
    el('caption', { class: 'visually-hidden' }, 'The classes of your clinic’s schedule, for a family of this size'),
    el('thead', {}, el('tr', {}, ...['Class', 'Yearly income', 'Patient pays'].map((h) => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, ...report.ladder.map((r) => el('tr', { class: r.here && 'is-here', 'aria-current': r.here && 'true' }, el('th', { scope: 'row' }, r.name, el('span', {}, r.limit)), el('td', {}, r.range), el('td', {}, r.pays || 'Not written in the file')))),
  );
}

const warning = (title: string, words: string): HTMLElement => el('div', { class: 'k-tool-verdict is-warn' }, el('div', {}, el('p', {}, el('strong', {}, title), words)));

function showAnswer(report: Report, lines: readonly string[], empty: string | null): void {
  byId('sf-result').replaceChildren(
    ...[
      el(
        'div',
        { class: 'sf-figures' },
        el('div', {}, el('p', { class: 'sf-figure-value' }, report.percent)),
        report.found && el('div', { class: 'sf-found' }, el('p', { class: 'sf-figure-label' }, example ? 'On the invented schedule' : 'On your clinic’s schedule'), el('p', { class: 'sf-found-name' }, report.found.name), report.found.pays !== '' && el('p', {}, report.found.pays)),
      ),
      el('p', { class: 'sf-under' }, report.under),
      empty !== null && el('p', { class: 'sf-note' }, empty),
      ...report.doubts.map((d) => warning(d.title, d.say)),
      ladder(report),
      !report.found && el('p', { class: 'sf-note' }, 'Which discount class this is depends on your clinic’s own schedule. Open your clinic’s file to see it here.'),
      el('div', {}, el('h4', {}, 'The sum'), sumList(report)),
      el('p', { class: 'sf-note' }, lines.join(' ')),
    ].filter((n): n is HTMLElement => n instanceof HTMLElement),
  );
  byId('sf-tally').replaceChildren(el('strong', {}, report.percent), ...(report.found ? [`, ${report.found.name}`] : []));
}

const typedIn = (): boolean => [...byId('sf-form').querySelectorAll<HTMLInputElement | HTMLSelectElement>('input.k-control, select.k-control')].some((i) => i.value !== '');

/** With a box blank or wrong there is no answer: the page lists what it waits for, each a way to its box. */
function showWaiting(reading: Reading): void {
  const go = (id: string, words: string): HTMLElement => {
    const button = el('button', { type: 'button', class: 'k-tool-link' }, words);
    button.addEventListener('click', () => byId(id).focus());
    return el('li', {}, button);
  };
  const tryIt = el('button', { type: 'button', class: 'btn ghost' }, 'Try an invented clinic');
  tryIt.addEventListener('click', openExample);
  byId('sf-result').replaceChildren(
    ...[
      reading.wrong.length > 0 && el('div', { class: 'sf-needs' }, el('p', {}, 'Check these boxes:'), el('ul', {}, ...reading.wrong.map((w) => go(w.box, labelOf(w.box))))),
      reading.needed.length > 0 && el('div', { class: 'sf-needs' }, el('p', {}, 'The percent appears here. It still needs:'), el('ul', {}, ...reading.needed.map((n) => go(n.box, n.say)))),
      !typedIn() && !clinic && el('div', { class: 'sf-try' }, el('p', { class: 'sf-note' }, 'New here? See it work with a made-up family and schedule.'), tryIt),
    ].filter((n): n is HTMLDivElement => n instanceof HTMLElement),
  );
  byId('sf-tally').textContent = '';
}

function drawYears(year: number): void {
  // One year held is no choice. With two, the clerk can go back to the one before for an older sheet.
  byId('sf-years').hidden = YEARS.length < 2;
  for (const input of byId('sf-years').querySelectorAll<HTMLInputElement>('input')) input.checked = Number(input.value) === year;
}

function drawClinic(): void {
  const words = byId('sf-clinic-say');
  if (!clinic) words.replaceChildren(el('strong', {}, 'No schedule open. '), 'You get the percent without one. Your clinic’s own schedule adds the discount class.');
  else if (example) words.replaceChildren(el('strong', {}, 'An invented clinic. '), 'Its classes and amounts are made up. Do not use them for a patient.');
  else words.replaceChildren(el('strong', {}, `${clinic.clinic || 'Your clinic’s schedule'}. `), `Schedule saved on ${day(clinic.saved)}.`);
  byId('sf-clinic').classList.toggle('is-open', clinic !== null);
  byId('sf-pick').hidden = clinic !== null && !example;
  byId('sf-setup-open').textContent = clinic && !example ? 'Change the schedule' : 'Set up a schedule';
  byId('sf-close').hidden = clinic === null;
  const own = (id: string, title: string, text: string): void => {
    byId(id).hidden = text === '';
    byId(id).replaceChildren(el('strong', {}, title), text);
  };
  own('sf-own-family', 'Your clinic’s words on family: ', clinic?.family ?? '');
  own('sf-own-income', 'Your clinic’s words on income: ', clinic?.income ?? '');
  const note = byId('sf-made-up');
  note.hidden = !example;
  if (example) note.replaceChildren(el('p', {}, el('strong', {}, 'Made-up numbers'), 'This is an example. Close it to start with a real family.'));
}

function update(): void {
  const all = incomes();
  const reading = readFamily({ people: box('sf-people').value, place: chosen('sf-place'), incomes: all });
  drawSums(all);
  markWrong(reading);
  window.clearTimeout(later);
  window.clearTimeout(sayLater);
  byId('sf-next').hidden = !typedIn();
  byId<HTMLButtonElement>('sf-add').hidden = rows.length >= MOST_INCOMES;

  const today = todayIso();
  const byFile = chooseYear(HELD, clinic?.guidelines ?? {}, today);
  const choice: YearChoice = picked === null ? byFile : { kind: 'use', year: picked, since: clinic?.guidelines[String(picked)] ?? null, waiting: null };
  const table = YEARS.find((y) => y.year === choice.year)!;
  drawYears(choice.year);
  const own = example ? null : clinic;
  const behind = behindSay(today, HELD);
  const plainYear = behind?.plain === true ? behind.say : null;
  const lines = [...yearSay(choice, table, own), ...(plainYear === null ? [] : [plainYear])];

  const usable = reading.family !== null && choice.kind === 'use';
  byId<HTMLButtonElement>('sf-print').disabled = !usable;
  if (reading.family && choice.kind === 'use') {
    gone = false;
    const oldYear = yearDoubt(choice, own, today, HELD);
    const report = reportOf(reading.family, table, clinic, { example, year: oldYear, newer: YEARS.find((y) => y.year === choice.waiting?.year) });
    shown = { report, table, choice, place: reading.family.place, oldYear, plainYear };
    byId('sf-result').classList.remove('is-old');
    showAnswer(report, lines, emptySay(reading.empty));
    const answer = `${report.percent} of the guideline${report.found ? `. Class: ${report.found.name}` : ''}.${report.doubts.map((d) => ` ${d.title}${d.title.endsWith('?') ? '' : '.'}`).join('')}`;
    if (answer !== told) {
      sayLater = window.setTimeout(() => {
        told = answer;
        say(answer);
      }, 1200);
    }
    return;
  }
  // A number half typed should not make the answer blink: it fades at once and goes a moment later.
  byId('sf-result').classList.toggle('is-old', shown !== null);
  gone ||= shown !== null;
  if (gone) {
    const [wrong, need] = [reading.wrong[0], reading.needed[0]];
    sayLater = window.setTimeout(() => {
      gone = false;
      told = '';
      say(`No answer now. ${wrong ? `Check: ${labelOf(wrong.box)}` : need ? `Still needed: ${need.say}` : lines[0]!}.`);
    }, 1200);
  }
  const wait = shown === null ? 0 : 700;
  shown = null;
  const show = (): void => {
    byId('sf-result').classList.remove('is-old');
    if (choice.kind === 'too-early') {
      byId('sf-result').replaceChildren(warning('Not started yet', lines[0]!));
      byId('sf-tally').textContent = '';
    } else showWaiting(reading);
  };
  if (wait === 0) show();
  else later = window.setTimeout(show, wait);
}

// ---------- The next family, the example, and an empty page ----------

function emptyFamily(): void {
  const before = rows;
  rows = [];
  for (const id of before) byId(`sf-row-${id}`).remove();
  left.clear();
  addRow();
  box('sf-people').value = '';
  choose('sf-place', clinic?.place ?? 'states');
  byId('sf-paper').replaceChildren();
  limitsBox(null);
  // An empty page has no answer: the old one goes at once and does not fade.
  shown = null;
  gone = false;
  told = '';
}

function useClinic(next: Clinic | null, made = false): void {
  const clear = example || made;
  clinic = next;
  example = made;
  picked = null;
  problem(null);
  limitsBox(null);
  // The invented family never stays behind beside a real schedule.
  if (clear) emptyFamily();
  else if (next) choose('sf-place', next.place);
  drawClinic();
}

function openExample(): void {
  useClinic(EXAMPLE_CLINIC, true);
  box('sf-people').value = EXAMPLE_FAMILY.people;
  EXAMPLE_FAMILY.incomes.forEach((row, i) => {
    const id = rows[i] ?? addRow();
    box(incomeBox(id, 'label')).value = row.label;
    box(incomeBox(id, 'amount')).value = row.amount;
    box<HTMLSelectElement>(incomeBox(id, 'often')).value = row.often;
  });
  update();
  byId('sf-answer-h').focus();
}

function nextFamily(): void {
  if (example) useClinic(null);
  else emptyFamily();
  drawClinic();
  update();
  box('sf-people').focus();
  say('The boxes are clear. The schedule is as it was.');
}

// ---------- The clinic's file ----------

function problem(words: string | null): void {
  byId('sf-problem').hidden = words === null;
  byId('sf-problem').textContent = words ?? '';
}

/** What looks like a slip in the schedule's limits: said once, as it is saved or opened, and gone with the next family. */
function limitsBox(words: string | null): void {
  byId('sf-limits').hidden = words === null;
  byId('sf-limits').replaceChildren(...(words === null ? [] : [el('p', {}, el('strong', {}, 'Check the limits'), words)]));
}

async function readFile(file: File): Promise<void> {
  const opened = file.size > MOST_BYTES ? openFile('') : openFile(await file.text().catch(() => ''));
  if (opened.kind === 'bad') {
    // Only while the button with these words is on the page: with a schedule open it reads "Change the schedule".
    const typeIt = opened.foreign && (!clinic || example) ? ' If your schedule is in Excel or on paper, choose “Set up a schedule” and type it.' : '';
    problem(`${opened.say}${typeIt}${clinic ? ' The schedule that was open is still open.' : ''}`);
    return;
  }
  if (!byId('sf-setup').hidden) closeSetup();
  useClinic(opened.clinic);
  const doubt = limitsDoubt(opened.clinic.classes);
  limitsBox(doubt);
  update();
  say(`${opened.clinic.clinic || 'The schedule'} is open.${doubt === null ? '' : ` ${doubt}`}`);
  byId(shown ? 'sf-answer-h' : 'sf-people').focus();
}

/** Hands the file to the browser, which puts it in the downloads folder. It is made here and sent nowhere. */
function download(name: string, text: string): void {
  const address = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = el('a', { href: address, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(address), 10_000);
}

// ---------- Setting up the schedule ----------

let classes: number[] = [];
let lastClass = 0;
const classBox = (id: number | 'above', cell: 'name' | 'upTo' | 'pays'): string => `sf-class-${id}-${cell}`;

function classRow(id: number | 'above'): HTMLElement {
  const above = id === 'above';
  const field = (cell: 'name' | 'upTo' | 'pays', label: string, attrs: Attrs): HTMLElement => el('div', { class: `k-form-field is-${cell}` }, el('label', { for: classBox(id, cell) }, label), cell === 'upTo' ? el('span', { class: 'sf-box' }, el('input', { class: 'k-control', id: classBox(id, cell), type: 'text', autocomplete: 'off', ...attrs }), el('span', { class: 'sf-unit', 'aria-hidden': 'true' }, '%')) : el('input', { class: 'k-control', id: classBox(id, cell), type: 'text', autocomplete: 'off', ...attrs }));
  const remove = el('button', { type: 'button', class: 'k-tool-link sf-remove' }, 'Remove');
  if (!above) remove.addEventListener('click', () => removeClass(id));
  return el(
    'div',
    { class: `sf-class${above ? ' is-above' : ''}`, id: `sf-class-${id}`, role: 'group' },
    field('name', 'Name of the class', { maxlength: String(LONGEST.name) }),
    above ? el('p', { class: 'sf-class-over', id: 'sf-class-over' }, 'Over the last limit') : field('upTo', 'Up to and including', { inputmode: 'decimal' }),
    field('pays', 'What the patient pays', { maxlength: String(LONGEST.pays) }),
    !above && remove,
  );
}

function addClass(): number {
  const id = ++lastClass;
  classes.push(id);
  byId('sf-class-above').before(classRow(id));
  return id;
}

function removeClass(id: number): void {
  const at = classes.indexOf(id);
  byId(`sf-class-${id}`).remove();
  classes.splice(at, 1);
  if (classes.length === 0) addClass();
  nameClasses();
  drawNotes();
  box(classBox(classes[Math.min(at, classes.length - 1)]!, 'name')).focus();
  say('Class removed.');
}

const typedClasses = (): { name: string; upTo: string; pays: string }[] => classes.map((id) => ({ name: box(classBox(id, 'name')).value.trim(), upTo: box(classBox(id, 'upTo')).value, pays: box(classBox(id, 'pays')).value.trim() }));

const typedAbove = (): { name: string; pays: string } => ({ name: box(classBox('above', 'name')).value.trim(), pays: box(classBox('above', 'pays')).value.trim() });

let notesLater = 0;
let notesShown = '';
/** Under the classes, what they show beside HRSA's manual: plain notes that stop nothing. Gives back what is new, to read out. */
function drawNotes(): string {
  window.clearTimeout(notesLater);
  const notes = manualNotes(typedClasses(), typedAbove());
  byId('sf-manual').hidden = notes.length === 0;
  byId('sf-manual').replaceChildren(...(notes.length === 0 ? [] : [el('p', {}, el('strong', {}, NOTES_TITLE)), el('ul', {}, ...notes.map((note) => el('li', {}, note))), el('p', { class: 'sf-note' }, `${NOTES_FOR} `, el('a', { href: '#manual' }, 'Read what the manual asks for'), '.')]));
  const before = notesShown;
  notesShown = notes.join(' ');
  return notesShown === before ? '' : notesShown;
}

function nameClasses(): void {
  const typed = typedClasses();
  classes.forEach((id, i) => {
    const name = typed[i]!.name || `Class ${i + 1}`;
    byId(`sf-class-${id}`).setAttribute('aria-label', name);
    const remove = byId(`sf-class-${id}`).querySelector<HTMLButtonElement>('.sf-remove')!;
    remove.setAttribute('aria-label', `Remove ${name}`);
    remove.hidden = classes.length === 1;
  });
  byId('sf-class-above').setAttribute('aria-label', 'Over the last limit');
  const last = readLimit(typed.at(-1)!.upTo);
  byId('sf-class-over').textContent = last.kind === 'ok' ? `Over ${limitText(last.value)}%` : 'Over the last limit';
  byId('sf-class-add').hidden = classes.length >= MOST_CLASSES;
}

function openSetup(): void {
  const from = example ? null : clinic;
  classes = [];
  byId('sf-classes').replaceChildren(classRow('above'));
  for (const k of from?.classes ?? [null, null, null]) {
    const id = addClass();
    if (!k) continue;
    box(classBox(id, 'name')).value = k.name;
    box(classBox(id, 'upTo')).value = limitText(k.upTo);
    box(classBox(id, 'pays')).value = k.pays;
  }
  box(classBox('above', 'name')).value = from?.above.name ?? '';
  box(classBox('above', 'pays')).value = from?.above.pays ?? '';
  choose('sf-setup-place', from?.place ?? chosen('sf-place'));
  for (const year of HELD) box(`sf-day-${year}`).value = from?.guidelines[String(year)] ?? '';
  box('sf-name').value = from?.clinic ?? '';
  box<HTMLTextAreaElement>('sf-def-family').value = from?.family ?? '';
  box<HTMLTextAreaElement>('sf-def-income').value = from?.income ?? '';
  box<HTMLTextAreaElement>('sf-sheet').value = from?.sheet ?? '';
  byId('sf-setup-tally').textContent = '';
  for (const input of byId('sf-setup-form').querySelectorAll<Box>('.k-control')) markBox(input, undefined);
  nameClasses();
  drawNotes();
  showStep('setup');
}

/** One view at a time, each with its own bar at the bottom. The focus goes to the heading of the one that opens. */
function showStep(step: 'family' | 'setup'): void {
  byId('sf-step').hidden = step !== 'family';
  byId('sf-foot').hidden = step !== 'family';
  byId('sf-setup').hidden = step !== 'setup';
  byId('sf-setup-foot').hidden = step !== 'setup';
  const heading = byId(step === 'family' ? 'sf-h' : 'sf-setup-h');
  heading.focus({ preventScroll: true });
  byId('sf').scrollIntoView({ block: 'start' });
}
const closeSetup = (): void => showStep('family');

function saveSetup(): void {
  const typed = typedClasses();
  const above = typedAbove();
  const problems = scheduleProblems(typed, above);
  const wrong = new Map(problems.map((p) => [classBox(classes[p.at] ?? 'above', p.part), p.say]));
  const guidelines: Record<string, string> = Object.fromEntries(Object.entries((example ? null : clinic)?.guidelines ?? {}).filter(([year]) => !HELD.includes(Number(year))));
  for (const year of HELD) {
    const input = box(`sf-day-${year}`);
    if (input.validity.badInput || !input.validity.valid) wrong.set(input.id, 'Type a whole date, or leave it empty.');
    else if (input.value !== '') guidelines[String(year)] = input.value;
  }
  for (const input of byId('sf-setup-form').querySelectorAll<Box>('.k-control')) markBox(input, wrong.get(input.id));
  if (wrong.size > 0) {
    const words = `${wrong.size} ${wrong.size === 1 ? 'box needs' : 'boxes need'} another look.`;
    byId('sf-setup-tally').textContent = words;
    say(words);
    byId('sf-setup-form').querySelector<HTMLElement>('[aria-invalid]')?.focus();
    return;
  }
  const next: Clinic = {
    clinic: box('sf-name').value.trim(),
    place: chosen('sf-setup-place'),
    classes: typed.map((k) => {
      const limit = readLimit(k.upTo);
      return { name: k.name, pays: k.pays, upTo: limit.kind === 'ok' ? limit.value : 0n };
    }),
    above,
    family: box<HTMLTextAreaElement>('sf-def-family').value.trim(),
    income: box<HTMLTextAreaElement>('sf-def-income').value.trim(),
    guidelines,
    sheet: box<HTMLTextAreaElement>('sf-sheet').value.trim(),
    saved: todayIso(),
  };
  const name = fileName(next.clinic);
  download(name, fileText(next));
  useClinic(next);
  const doubt = limitsDoubt(next.classes);
  limitsBox(doubt);
  drawNotes();
  const notes = byId('sf-manual').querySelectorAll('li').length;
  const beside = notes === 0 ? '' : ` ${notes === 1 ? 'A note' : `${notes} notes`} on HRSA’s manual ${notes === 1 ? 'is' : 'are'} under “Change the schedule”.`;
  byId('sf-clinic-say').append(` The file is ${name}, in your downloads folder. Next time, open it here.${beside}`);
  showStep('family');
  update();
  say(`Saved as ${name} and open now.${doubt === null ? '' : ` ${doubt}`}${beside}`);
}

// ---------- The printed sheet ----------

const ADDRESS = 'clinx.org/tools/sliding-fee/';
/** Text of the clinic on one page: it keeps its lines while they are few. */
const onPaper = (text: string): string => (text.split('\n').length > 10 ? text.replace(/\s*\n\s*/g, ' ') : text);
const blank = (label: string): HTMLElement => el('div', {}, el('span', {}, label));

/** The sheet to sign, drawn as the browser gets ready to print. Without an answer the page prints as it is. */
function drawPaper(): void {
  const paper = byId('sf-paper');
  const ready = shown !== null && !byId('sf-step').hidden;
  document.documentElement.classList.toggle('sf-printing', ready);
  if (!shown || !ready) {
    paper.replaceChildren();
    return;
  }
  const { report, table, choice, place, oldYear, plainYear } = shown;
  // Many incomes or a long text go on one page in smaller type.
  paper.classList.toggle('is-full', report.incomes.length > 5 || (clinic !== null && clinic.family.length + clinic.income.length + clinic.sheet.length > 700));
  const since = choice.kind === 'use' && choice.since !== null ? ` This clinic began to use them on ${day(choice.since)}.` : '';
  paper.replaceChildren(
    ...[
      example && el('p', { class: 'sf-paper-warn' }, 'An example with an invented clinic and an invented family. Not for a patient.'),
      el('div', { class: 'sf-paper-head' }, el('div', {}, clinic && clinic.clinic !== '' && el('p', { class: 'sf-paper-clinic' }, clinic.clinic), el('h2', {}, 'Family income and the poverty guideline')), el('p', {}, `Worked out on ${day(todayIso())} at ${ADDRESS}`)),
      el('div', { class: 'sf-paper-blanks' }, blank('Name'), blank('Record number')),
      sumList(report),
      el('div', { class: 'sf-paper-found' }, el('p', {}, 'Percent of the guideline', el('strong', {}, report.percent)), report.found ? el('p', {}, 'Class on the clinic’s schedule', el('strong', {}, report.found.name), report.found.pays) : el('div', { class: 'sf-paper-blanks' }, blank('Class on the clinic’s schedule'))),
      el('p', {}, `${table.year} federal poverty guidelines, ${table.citation}, published ${day(table.published)}${place === 'states' ? '' : `, for ${place === 'alaska' ? 'Alaska' : 'Hawaii'}`}.${since}${plainYear === null ? '' : ` ${plainYear}`} ${ROUNDING}`),
      oldYear !== null && el('p', { class: 'sf-paper-warn' }, oldYear),
      clinic && clinic.family !== '' && el('p', {}, el('strong', {}, 'Family: '), onPaper(clinic.family)),
      clinic && clinic.income !== '' && el('p', {}, el('strong', {}, 'Income: '), onPaper(clinic.income)),
      clinic && clinic.sheet !== '' ? el('p', { class: 'sf-paper-words' }, onPaper(clinic.sheet)) : el('div', { class: 'sf-paper-blanks is-notes' }, blank('Notes')),
      el('p', {}, DECIDES),
      el('div', { class: 'sf-paper-blanks is-signed' }, blank('Patient or family member'), blank('Date'), blank('Clinic staff'), blank('Date')),
    ].filter((n): n is HTMLElement => n instanceof HTMLElement),
  );
}

// ---------- The line that counts the page's requests ----------

function watchRequests(): void {
  if (typeof PerformanceObserver !== 'function') return;
  const icons = [...document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')].map((link) => link.href);
  let loadedAt = Infinity;
  let requests = 0;
  const show = (): void => {
    if (loadedAt === Infinity) return;
    byId('sf-wire-say').textContent = wireSay(requests);
    byId('sf-wire').classList.add('is-counting');
    byId('sf-wire').classList.toggle('is-warn', requests > 0);
  };
  try {
    new PerformanceObserver((list) => {
      requests += requestsSince(list.getEntries(), loadedAt, icons);
      show();
    }).observe({ type: 'resource', buffered: true });
  } catch {
    return;
  }
  const loaded = (): void => {
    loadedAt = performance.now();
    show();
  };
  if (document.readyState === 'complete') loaded();
  else window.addEventListener('load', loaded, { once: true });
}

// ---------- Start ----------

const form = byId('sf-form');
form.addEventListener('input', update);
form.addEventListener('focusout', (event) => {
  if (!(event.target instanceof HTMLInputElement) || event.target.type === 'radio' || event.target.value === '') return;
  const { id } = event.target;
  // A box that is being taken away has nothing left to check.
  if (!event.target.isConnected) return;
  left.add(id);
  const reading = readFamily({ people: box('sf-people').value, place: chosen('sf-place'), incomes: incomes() });
  markWrong(reading);
  // The note appears under a box the reader has just left, so it is also read out.
  const wrong = reading.wrong.find((w) => w.box === id);
  if (wrong) say(`${labelOf(id)}: ${wrong.say}`);
});
byId('sf-add').addEventListener('click', () => {
  const id = addRow();
  update();
  box(incomeBox(id, 'amount')).focus();
});
byId('sf-next').addEventListener('click', nextFamily);
byId('sf-print').addEventListener('click', () => window.print());

const picker = box('sf-file');
picker.addEventListener('change', () => {
  const file = picker.files?.[0];
  // Emptied at once, so the same file can be chosen again after it is mended.
  picker.value = '';
  if (file) void readFile(file);
});
byId('sf-close').addEventListener('click', () => {
  useClinic(null);
  update();
  box('sf-people').focus();
  say('The schedule is closed.');
});
// A file dropped anywhere on the page opens here. Without this the browser would leave the page to show it.
document.addEventListener('dragover', (event) => {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
});
document.addEventListener('drop', (event) => {
  const file = event.dataTransfer?.files[0];
  if (!file) return;
  event.preventDefault();
  void readFile(file);
});

byId('sf-setup-open').addEventListener('click', openSetup);
byId('sf-class-add').addEventListener('click', () => {
  const id = addClass();
  nameClasses();
  drawNotes();
  box(classBox(id, 'name')).focus();
});
byId('sf-setup-form').addEventListener('input', (event) => {
  nameClasses();
  // A box under repair is no longer marked. Saving looks at all of them again.
  if (event.target instanceof HTMLElement && event.target.matches('.k-control')) markBox(event.target as Box, undefined);
  byId('sf-setup-tally').textContent = '';
  // Once the typing rests, so that no note comes and goes with each letter or moves a box under a click.
  window.clearTimeout(notesLater);
  notesLater = window.setTimeout(() => {
    const fresh = drawNotes();
    if (fresh !== '' && !byId('sf-setup').hidden) say(fresh);
  }, 700);
});
byId('sf-cancel').addEventListener('click', closeSetup);
byId('sf-save').addEventListener('click', saveSetup);

if (YEARS.length > 1) {
  byId('sf-years').append(
    el('div', { class: 'k-seg', role: 'group', 'aria-label': 'Which year’s guidelines' }, ...YEARS.map((y) => el('label', {}, el('input', { class: 'visually-hidden', type: 'radio', name: 'sf-year', value: String(y.year) }), el('span', {}, `${y.year} guidelines`)))),
  );
  byId('sf-years').addEventListener('input', (event) => {
    picked = Number((event.target as HTMLInputElement).value);
    update();
  });
}

// A browser can keep a page that was left and show it again as it was. On a shared computer the next person
// would see the last family's numbers, so the page comes back empty.
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  if (!byId('sf-setup').hidden) closeSetup();
  useClinic(null);
  emptyFamily();
  update();
});
window.addEventListener('beforeprint', drawPaper);
window.addEventListener('afterprint', () => document.documentElement.classList.remove('sf-printing'));

emptyFamily();
// A browser can put typed values back after a reload. The page starts empty.
drawClinic();
byId('cc-off').hidden = true;
byId('sf').hidden = false;
update();
watchRequests();
