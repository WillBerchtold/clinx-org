// The Rebate Cash page: reads the boxes, shows the answer beside them as they are typed, and copies or
// prints it. A link can fill the boxes (link.ts). It stores nothing in the browser and makes no request. The
// arithmetic is in engine.ts and the words in words.ts; this file only draws.
import { requestsSince, wireSay } from '../schedule-designer/wire';
import { MOST_DRUGS, answer, billOf, drugBox, read, readAmount, readCells, type BoxName, type Boxes, type DrugBoxes, type Plan, type Reading } from './engine';
import { boxesFrom, type Filled } from './link';
import { asEmail, asPromptWithCaution } from './pass-on';
import { HEAD, LEFT_OUT, RESTS_ON, ROUNDING, asText, days, price, reportOf, workedOut, type Report } from './words';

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

const box = (name: BoxName): HTMLInputElement => byId<HTMLInputElement>(name);

// ---------- What the page remembers while it is open ----------

/** The days a maker has under the pilot, as the page was sent with it. Clear puts it back. */
const PAY = box('pay').defaultValue;
let rows: number[] = [];
let lastRow = 0;
/** The boxes the example filled in and nobody has typed in since. */
const madeUp = new Set<BoxName>();
/** The boxes a link filled in and nobody has typed in since. */
const fromLink = new Set<BoxName>();
/** What the page says about the link that was opened, after the first words. '' when there is nothing to add. */
let linkSay = '';
/** A link opened while the boxes held the reader's own numbers: it waits for their choice. */
let waiting: Filled | null = null;
/** The boxes the reader has left at least once: only these are marked wrong. */
const left = new Set<BoxName>();
let shown: { plan: Plan; report: Report } | null = null;
let later = 0;
let sayLater = 0;
/** An answer went away and that has not been read out yet. */
let gone = false;

const way = (): Boxes['way'] => (document.querySelector<HTMLInputElement>('input[name="rc-way"]:checked')?.value === 'drugs' ? 'drugs' : 'total');
const first = (): Boxes['first'] => (document.querySelector<HTMLInputElement>('input[name="rc-first"]:checked')?.value === 'dispense' ? 'dispense' : 'buy');

/** The reader has typed in this box, so it no longer holds what the example or a link put there. */
function typedOver(name: BoxName): void {
  madeUp.delete(name);
  fromLink.delete(name);
}

/** Shows the boxes of the two choices made. What the other choice holds stays out of sight and out of the sum. */
function showChosen(): void {
  byId('rc-total').hidden = way() !== 'total';
  byId('rc-drugs').hidden = way() !== 'drugs';
  for (const part of byId('rc-form').querySelectorAll<HTMLElement>('[data-first]')) part.hidden = part.dataset.first !== first();
}

// ---------- The drugs, one row each ----------

const CELLS = [
  { key: 'name', label: 'Drug', mode: 'text', unit: '' },
  { key: 'packages', label: 'Packages', mode: 'decimal', unit: '' },
  { key: 'now', label: 'Price now', mode: 'decimal', unit: '$' },
  { key: 'full', label: 'Full price', mode: 'decimal', unit: '$' },
] as const;

function addRow(): number {
  const id = ++lastRow;
  rows.push(id);
  const field = (cell: (typeof CELLS)[number]): HTMLElement => {
    const name = drugBox(id, cell.key);
    return el(
      'div',
      { class: `k-form-field rc-cell is-${cell.key}` },
      el('label', { for: name }, cell.label),
      el('span', { class: 'rc-box' }, cell.unit !== '' && el('span', { class: 'rc-unit', 'aria-hidden': 'true' }, cell.unit), el('input', { class: 'k-control', id: name, type: 'text', inputmode: cell.mode, autocomplete: 'off', 'data-row': String(id) })),
    );
  };
  const remove = el('button', { type: 'button', class: 'k-tool-link rc-remove' }, 'Remove');
  remove.addEventListener('click', () => removeRow(id));
  byId('rc-rows').append(el('div', { class: 'rc-row', id: `rc-row-${id}`, role: 'group' }, ...CELLS.map(field), el('div', { class: 'rc-row-end' }, el('p', { class: 'rc-row-gap', id: `rc-gap-${id}` }), remove)));
  return id;
}

function removeRow(id: number): void {
  const at = rows.indexOf(id);
  byId(`rc-row-${id}`).remove();
  rows.splice(at, 1);
  for (const cell of CELLS) typedOver(drugBox(id, cell.key));
  if (rows.length === 0) addRow();
  update();
  box(drugBox(rows[Math.min(at, rows.length - 1)]!, 'name')).focus();
  announce('Drug removed.');
}

function nameRows(drugs: readonly DrugBoxes[]): void {
  drugs.forEach((d, i) => {
    const name = d.name.trim() || `Drug ${i + 1}`;
    byId(`rc-row-${d.id}`).setAttribute('aria-label', name);
    byId(`rc-row-${d.id}`).querySelector('.rc-remove')!.setAttribute('aria-label', `Remove ${name}`);
    const count = readAmount(d.packages);
    const now = readAmount(d.now);
    const full = readAmount(d.full);
    // The difference in price for one package, so a slip in either price shows at once.
    byId(`rc-gap-${d.id}`).textContent = now.kind === 'ok' && full.kind === 'ok' && full.value >= now.value ? `${price(full.value - now.value)} a package${count.kind === 'ok' ? '' : ' in difference'}` : '';
  });
}

/** Cells copied from a spreadsheet go into the rows from the box they were pasted in. */
function paste(event: ClipboardEvent): void {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.dataset.row) return;
  const text = event.clipboardData?.getData('text/plain') ?? '';
  if (!/[\t\n]/.test(text.trim())) return;
  event.preventDefault();
  const cells = readCells(text.trim());
  const fromRow = rows.indexOf(Number(input.dataset.row));
  const fromCell = CELLS.findIndex((c) => input.id === drugBox(Number(input.dataset.row), c.key));
  const fit = cells.slice(0, MOST_DRUGS - fromRow);
  fit.forEach((line, i) => {
    while (rows.length <= fromRow + i) addRow();
    line.slice(0, CELLS.length - fromCell).forEach((value, j) => {
      const target = box(drugBox(rows[fromRow + i]!, CELLS[fromCell + j]!.key));
      target.value = value;
      typedOver(target.id);
      left.add(target.id);
    });
  });
  update();
  announce(`${fit.length} ${fit.length === 1 ? 'row' : 'rows'} pasted.${fit.length < cells.length ? ` The page takes ${MOST_DRUGS} drugs, so ${cells.length - fit.length} were left out.` : ''}`);
}

// ---------- Reading the boxes ----------

function boxes(): Boxes {
  return {
    way: way(),
    totalNow: box('total-now').value,
    totalFull: box('total-full').value,
    drugs: rows.map((id) => ({ id, name: box(drugBox(id, 'name')).value, packages: box(drugBox(id, 'packages')).value, now: box(drugBox(id, 'now')).value, full: box(drugBox(id, 'full')).value })),
    first: first(),
    send: box('send').value,
    claim: box('claim').value,
    order: box('order').value,
    pay: box('pay').value,
    terms: box('terms').value,
    refused: box('refused').value,
    late: box('late').value,
    lateDays: box('late-days').value,
  };
}

/** Marks the boxes that hold something the page cannot use, with what to do, once the reader has left them. */
function markWrong(reading: Reading): void {
  const say = new Map(reading.wrong.filter((w) => left.has(w.box)).map((w) => [w.box, w.say]));
  for (const input of byId('rc-form').querySelectorAll<HTMLInputElement>('input.k-control')) {
    const field = input.closest('.k-form-field')!;
    const wrong = say.get(input.id);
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
}

// ---------- Showing the answer ----------

/** One purchase from its first day, the purchase or the dispense, to the day its rebate arrives, day by day. */
function purchase(plan: Plan): HTMLElement {
  const back = plan.send + plan.pay;
  const bill = billOf(plan);
  const own = Math.max(0, back - bill);
  const restocks = plan.first === 'dispense';
  const events = [
    { day: 0, say: restocks ? 'Dispensed from the pharmacy’s stock' : 'Bought at full price' },
    ...(restocks ? [{ day: plan.order, say: 'Restocking order placed, at full price' }] : []),
    { day: bill, say: own > 0 ? 'Wholesaler paid: your cash goes out' : 'Wholesaler paid' },
    { day: plan.send, say: 'Claim sent' },
    { day: back, say: own > 0 ? 'Rebate in: your cash is back' : 'Rebate in' },
  ].sort((x, y) => x.day - y.day);
  // The stretch between these two is the clinic's own money: its part of the line is drawn heavier.
  const [from, to] = [events.findIndex((e) => e.say.startsWith('Wholesaler')), events.findIndex((e) => e.say.startsWith('Rebate'))];
  return el(
    'div',
    { class: 'rc-purchase' },
    el('h4', {}, restocks ? 'One dispense, paid on time' : 'One purchase, paid on time'),
    el('ol', { class: 'rc-days' }, ...events.map((e, i) => el('li', { class: own > 0 && i >= from && i < to && 'is-out' }, el('strong', {}, `Day ${e.day}`), el('span', {}, e.say)))),
    el('p', { class: 'rc-note' }, own > 0 ? `Your own money is out for ${days(own)}, the heavy part of the line.` : 'Your own money is out for 0 days.'),
  );
}

const sums = (report: Report): HTMLElement => el('ol', { class: 'rc-sum' }, ...report.sum.map((s) => el('li', {}, el('strong', {}, s.title), ...s.lines.map((l) => el('span', {}, l)))));

function monthTable(report: Report): HTMLElement {
  const { heads, rows: lines } = report.months;
  const most = lines.reduce((m, r) => (r.waiting > m ? r.waiting : m), 1n);
  const table = el(
    'table',
    { class: 'k-tool-table rc-months' },
    el('thead', {}, el('tr', {}, ...heads.map((h, i) => el('th', { scope: 'col', class: i > 0 && 'is-num' }, h)))),
    el(
      'tbody',
      {},
      ...lines.map((r) => {
        const bar = el('span', { class: 'rc-bar', 'aria-hidden': 'true' });
        bar.style.width = `${Number((r.waiting * 1000n) / most) / 10}%`;
        return el(
          'tr',
          { class: r.level && 'is-level' },
          el('th', { scope: 'row' }, r.cells[0]!, r.level && el('span', { class: 'rc-level' }, 'rebates level off')),
          ...r.cells.slice(1).map((c, i) => el('td', { class: 'is-num' }, i === 0 && bar, el('span', { class: 'rc-cash' }, c))),
        );
      }),
    ),
  );
  // Very large amounts can be wider than a phone: the table then moves sideways in its own frame, by touch or by key.
  return el('div', { class: 'rc-scroll', role: 'group', 'aria-label': 'Month by month', tabindex: '0' }, table);
}

function showAnswer(plan: Plan, report: Report): void {
  byId('rc-result').replaceChildren(
    el('div', { class: 'rc-figure' }, el('p', { class: 'rc-figure-label' }, report.label), el('p', { class: 'rc-figure-value' }, report.figure), el('p', { class: 'rc-figure-under' }, report.under), report.uneven !== null && el('p', { class: 'rc-figure-uneven' }, report.uneven)),
    el('dl', { class: 'rc-stats' }, ...report.stats.map((s) => el('div', {}, el('dt', {}, s.label), el('dd', {}, s.value, el('span', {}, s.note))))),
    purchase(plan),
  );
  byId('rc-detail').replaceChildren(
    el('section', { class: 'rc-words' }, el('h3', {}, 'In words, for an email'), el('p', { id: 'rc-director' }, asEmail(report)), el('div', { class: 'rc-take' }, printButton(), report.keep !== null && el('p', { class: 'rc-keep' }, report.keep)), el('p', { class: 'rc-note' }, '“Copy for Copilot” takes a shorter text with the totals only. It works in any AI assistant. ', el('a', { href: '/copilot/' }, 'How to use it'))),
    el('section', {}, el('h3', {}, 'The sum'), sums(report), el('p', { class: 'rc-note' }, ROUNDING)),
    el('section', {}, el('h3', {}, 'Month by month'), monthTable(report), el('p', { class: 'rc-note' }, report.months.note)),
  );
  byId('rc-detail').hidden = false;
  byId('rc-tally').replaceChildren(`${report.label}: `, el('strong', {}, report.figure));
}

/** True once the page holds anything the reader or the example put in. The example is offered only before that, so it never writes over a number. */
const typedIn = (): boolean => [...byId('rc-form').querySelectorAll<HTMLInputElement>('input.k-control')].some((i) => i.value !== i.defaultValue);

/** The words beside a box: its label as it stands now, with the drug's name before it in a row of drugs. */
function labelOf(name: BoxName): string {
  const label = document.querySelector(`label[for="${name}"]`)?.cloneNode(true) as HTMLElement | undefined;
  for (const part of label?.querySelectorAll('[hidden], .k-form-optional') ?? []) part.remove();
  const words = label?.textContent?.trim().replace(/\s+/g, ' ') || name;
  const group = box(name).closest('.rc-row')?.getAttribute('aria-label');
  return group ? `${group}: ${words.toLowerCase()}` : words;
}

/** With a box blank or wrong there is no answer: the page lists what it waits for, each a way to its box. */
function showWaiting(reading: Reading): void {
  const go = (name: BoxName, words: string): HTMLElement => {
    const button = el('button', { type: 'button', class: 'k-tool-link' }, words);
    button.addEventListener('click', () => box(name).focus());
    return el('li', {}, button);
  };
  const example = el('button', { type: 'button', class: 'btn ghost' }, 'Fill in made-up numbers');
  example.addEventListener('click', fillExample);
  byId('rc-result').replaceChildren(
    ...[
      reading.wrong.length > 0 && el('div', { class: 'rc-needs' }, el('p', {}, 'Check these boxes:'), el('ul', {}, ...reading.wrong.map((w) => go(w.box, labelOf(w.box))))),
      reading.needed.length > 0 && el('div', { class: 'rc-needs' }, el('p', {}, 'The answer appears here. It still needs:'), el('ul', {}, ...reading.needed.map((n) => go(n.box, n.say)))),
      !typedIn() && el('div', { class: 'rc-try' }, el('p', { class: 'rc-note' }, 'To see how it works first, use an example with round numbers that belong to no real drug.'), example),
    ].filter((n): n is HTMLDivElement => n instanceof HTMLElement),
  );
  byId('rc-detail').hidden = true;
  byId('rc-detail').replaceChildren();
  byId('rc-tally').textContent = '';
}

/** Which boxes in play still hold the example's numbers: a box out of sight counts for nothing. */
const inPlay = (names: Set<BoxName>): BoxName[] => [...names].filter((name) => box(name).closest('[hidden]') === null);
const madeUpNow = (): BoxName[] => inPlay(madeUp);
const madeUpSay = (): string | null => (madeUpNow().length > 0 ? 'Made-up numbers: this is an example' : null);

function showMadeUp(): void {
  const count = madeUpNow().length;
  const note = byId('rc-made-up');
  note.hidden = count === 0;
  if (count > 0) note.replaceChildren(el('p', {}, el('strong', {}, 'Made-up numbers'), `${count} ${count === 1 ? 'box still holds' : 'boxes still hold'} the example. Type over ${count === 1 ? 'it' : 'them'}, or clear the boxes.`));
}

const LINK_SAY = 'Filled in from the link you opened. Check each number against your own records.';

/** Says that a link filled the boxes, for as long as one of them holds what it put there. */
function showLink(): void {
  const note = byId('rc-from-link');
  const line = (...words: Child[]): void => note.replaceChildren(el('p', {}, ...words));
  note.hidden = false;
  if (waiting) {
    const use = el('button', { type: 'button', class: 'k-tool-link' }, 'Use the link’s numbers');
    use.addEventListener('click', () => {
      if (waiting) fillFrom(waiting);
      byId('rc-answer-h').focus();
    });
    line('The link you opened holds other numbers. The boxes still hold yours. ', use);
  } else if (inPlay(fromLink).length > 0) line(LINK_SAY, linkSay);
  else if (linkSay !== '' && !typedIn()) line(linkSay);
  else note.hidden = true;
}

function announce(text: string): void {
  byId('rc-live').textContent = text;
}

function update(): void {
  showChosen();
  const now = boxes();
  const reading = read(now);
  nameRows(now.drugs);
  markWrong(reading);
  showMadeUp();
  showLink();
  window.clearTimeout(later);
  window.clearTimeout(sayLater);
  byId('rc-clear').hidden = !typedIn();
  for (const id of ['rc-copy', 'rc-prompt']) byId<HTMLButtonElement>(id).disabled = reading.plan === null;
  if (reading.plan) {
    gone = false;
    const before = shown?.report.figure;
    shown = { plan: reading.plan, report: reportOf(reading.plan, answer(reading.plan)) };
    byId('rc-result').classList.remove('is-old');
    byId('rc-detail').classList.remove('is-old');
    showAnswer(shown.plan, shown.report);
    if (before !== shown.report.figure) sayLater = window.setTimeout(() => shown && announce(`${shown.report.label}: ${shown.report.figure}.`), 1200);
    return;
  }
  // A number half typed ("1,5" on the way to 1,500) should not make the answer blink: it fades at once and goes a moment later.
  byId('rc-result').classList.toggle('is-old', shown !== null);
  byId('rc-detail').classList.toggle('is-old', shown !== null);
  gone ||= shown !== null;
  if (gone) {
    const [wrong, need] = [reading.wrong[0], reading.needed[0]];
    sayLater = window.setTimeout(() => {
      gone = false;
      announce(`No answer now. ${wrong ? `Check: ${labelOf(wrong.box)}` : `Still needed: ${need?.say ?? ''}`}.`);
    }, 1200);
  }
  const wait = shown === null ? 0 : 700;
  shown = null;
  const show = (): void => {
    byId('rc-result').classList.remove('is-old');
    showWaiting(reading);
  };
  if (wait === 0) show();
  else later = window.setTimeout(show, wait);
}

// ---------- The example, and an empty page ----------

const EXAMPLE: Record<string, string> = { 'total-now': '20,000', 'total-full': '110,000', send: '20', claim: '2', pay: '10', order: '7', terms: '15', refused: '2', late: '10', 'late-days': '30' };
const EXAMPLE_DRUGS = [
  { name: 'Drug A', packages: '100', now: '100', full: '500' },
  { name: 'Drug B', packages: '50', now: '200', full: '1,200' },
];

function empty(): void {
  madeUp.clear();
  fromLink.clear();
  linkSay = '';
  waiting = null;
  left.clear();
  for (const id of rows) byId(`rc-row-${id}`).remove();
  rows = [];
  addRow();
  addRow();
  for (const name of Object.keys(EXAMPLE)) box(name).value = name === 'pay' ? PAY : '';
  byId('rc-paper').replaceChildren();
  // An empty page has no answer: the old one goes at once and does not fade.
  shown = null;
  gone = false;
}

function fillExample(): void {
  empty();
  const put = (name: BoxName, value: string): void => {
    box(name).value = value;
    if (name !== 'pay') madeUp.add(name);
  };
  for (const [name, value] of Object.entries(EXAMPLE)) put(name, value);
  EXAMPLE_DRUGS.forEach((d, i) => CELLS.forEach((c) => put(drugBox(rows[i]!, c.key), d[c.key])));
  update();
  byId('rc-answer-h').focus();
}

function clear(): void {
  empty();
  update();
  box(way() === 'total' ? 'total-now' : drugBox(rows[0]!, 'name')).focus();
  announce('The boxes are clear.');
}

// ---------- A link that fills the boxes ----------

/** "20000" as the page writes it: "20,000". */
const commas = (value: string): string => value.replace(/^\d+/, (whole) => Number(whole).toLocaleString('en-US'));

function fillFrom(link: Filled): void {
  empty();
  const put = (name: BoxName, value: string): void => {
    if (value === '') return;
    box(name).value = value;
    fromLink.add(name);
  };
  const choose = (group: string, value: string): void => {
    byId('rc-form').querySelector<HTMLInputElement>(`input[name="${group}"][value="${value}"]`)!.checked = true;
  };
  choose('rc-way', link.way);
  choose('rc-first', link.first);
  put('total-now', commas(link.totalNow));
  put('total-full', commas(link.totalFull));
  link.drugs.forEach((d, i) => {
    const id = rows[i] ?? addRow();
    put(drugBox(id, 'name'), d.name);
    for (const cell of ['packages', 'now', 'full'] as const) put(drugBox(id, cell), commas(d[cell]));
  });
  for (const [name, value] of [['send', link.send], ['claim', link.claim], ['order', link.order], ['pay', link.pay ?? ''], ['terms', link.terms], ['refused', link.refused], ['late', link.late], ['late-days', link.lateDays]] as const) put(name, value);
  if (fromLink.size === 0) linkSay = 'The link you opened could not be read. Type your numbers here.';
  else if (link.skipped.length > 0) linkSay = ' Part of the link could not be read, so look for boxes left blank.';
  update();
  announce(byId('rc-from-link').textContent ?? '');
}

/**
 * Reads the part of the address after the #. The browser sends it to no one. It is taken out of the address
 * as soon as it is read: the numbers in the boxes can change, and an address passed on should hold no prices.
 */
function openLink(): void {
  const link = boxesFrom(location.hash);
  if (!link) return;
  history.replaceState(history.state, '', location.pathname + location.search);
  const own = [...byId('rc-form').querySelectorAll<HTMLInputElement>('input.k-control')].some((i) => i.value !== i.defaultValue && !madeUp.has(i.id) && !fromLink.has(i.id));
  if (!own) {
    fillFrom(link);
    return;
  }
  waiting = link;
  showLink();
  announce('The link you opened holds other numbers. The boxes still hold yours.');
}

// ---------- Taking it away ----------

const ADDRESS = 'clinx.org/tools/rebate-cash/';
/** Today, by the reader's own clock: "22 December 2026". */
const today = (): string => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** Copies a text with one of the two buttons, which says so for a moment and then goes back to its own words. */
async function copyText(id: 'rc-copy' | 'rc-prompt', text: string): Promise<void> {
  const button = byId<HTMLButtonElement>(id);
  const label = byId(`${id}-say`);
  label.dataset.say ??= label.textContent ?? '';
  let done = false;
  try {
    await navigator.clipboard.writeText(text);
    done = true;
  } catch {
    // Some browsers refuse. The text is shown on the page instead, already selected.
  }
  document.getElementById('rc-by-hand')?.remove();
  if (done) {
    label.textContent = 'Copied';
    button.classList.add('is-done');
    announce('Copied.');
  } else {
    const pre = el('pre', { class: 'k-tool-pre', id: 'rc-by-hand', tabindex: '0' }, text);
    byId('rc-detail').append(pre);
    pre.focus();
    window.getSelection()?.selectAllChildren(pre);
    announce('Your browser did not allow the copy. The text is selected at the end of the tool, ready to copy.');
  }
  window.setTimeout(() => {
    label.textContent = label.dataset.say ?? '';
    button.classList.remove('is-done');
  }, 2200);
}

function printButton(): HTMLButtonElement {
  const button = el('button', { type: 'button', class: 'btn ghost' }, 'Print the result');
  button.addEventListener('click', () => window.print());
  return button;
}

/** The sheet of paper: the whole result, drawn as the browser gets ready to print. Without a result the page prints as it is. */
function drawPaper(): void {
  const paper = byId('rc-paper');
  document.documentElement.classList.toggle('rc-printing', shown !== null);
  if (!shown) {
    paper.replaceChildren();
    return;
  }
  const { report } = shown;
  const warn = madeUpSay();
  paper.replaceChildren(
    ...[
      warn !== null && el('p', { class: 'rc-paper-warn' }, warn),
      el('p', { class: 'rc-paper-kicker' }, HEAD),
      el('p', {}, workedOut(today(), ADDRESS)),
      report.keep !== null && el('p', { class: 'rc-keep' }, report.keep),
      el('p', { class: 'rc-figure-label' }, report.label),
      el('p', { class: 'rc-figure-value' }, report.figure),
      el('p', {}, report.director),
      report.uneven !== null && el('p', {}, report.uneven),
      el('div', { class: 'rc-paper-cols' }, el('section', {}, el('h2', {}, 'What went in'), el('dl', { class: 'rc-paper-in' }, ...report.inputs.flatMap((i) => [el('dt', {}, i.label), el('dd', {}, i.value)]))), el('section', {}, el('h2', {}, 'Month by month'), monthTable(report), el('p', { class: 'rc-note' }, report.months.note))),
      el('h2', {}, 'The sum'),
      sums(report),
      el('p', { class: 'rc-note' }, ROUNDING),
      el('p', { class: 'rc-note' }, `${RESTS_ON} ${LEFT_OUT}`),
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
    byId('rc-wire-say').textContent = wireSay(requests);
    byId('rc-wire').classList.add('is-counting');
    byId('rc-wire').classList.toggle('is-warn', requests > 0);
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

const form = byId('rc-form');
form.addEventListener('input', (event) => {
  if (event.target instanceof HTMLInputElement) typedOver(event.target.id);
  update();
});
form.addEventListener('focusout', (event) => {
  if (!(event.target instanceof HTMLInputElement) || event.target.type === 'radio' || event.target.value === '') return;
  const { id } = event.target;
  left.add(id);
  const reading = read(boxes());
  markWrong(reading);
  // The note appears under a box the reader has just left, so it is also read out.
  const wrong = reading.wrong.find((w) => w.box === id);
  if (wrong) announce(`${labelOf(id)}: ${wrong.say}`);
});
byId('rc-rows').addEventListener('paste', paste);
byId('rc-add').addEventListener('click', () => {
  if (rows.length >= MOST_DRUGS) {
    announce(`The page takes ${MOST_DRUGS} drugs.`);
    return;
  }
  const id = addRow();
  update();
  box(drugBox(id, 'name')).focus();
});
byId('rc-clear').addEventListener('click', clear);
byId('rc-copy').addEventListener('click', () => shown && void copyText('rc-copy', asText(shown.report, today(), ADDRESS, madeUpSay())));
byId('rc-prompt').addEventListener('click', () => shown && void copyText('rc-prompt', asPromptWithCaution(shown.report, today(), madeUpSay())));
// A browser can keep a page that was left and show it again as it was. On a shared computer the next person
// would see the last one's prices, so the page comes back empty.
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  empty();
  update();
});
// A link opened in a tab that already shows the page changes only the part after the #.
window.addEventListener('hashchange', openLink);
window.addEventListener('beforeprint', drawPaper);
window.addEventListener('afterprint', () => document.documentElement.classList.remove('rc-printing'));

addRow();
addRow();
byId('cc-off').hidden = true;
byId('rc').hidden = false;
update();
openLink();
watchRequests();
