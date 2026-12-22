// The second step: the pages laid out in the files they will be saved in, one page large enough to read, and
// what can be done with them by mouse, finger or keyboard.
import * as D from './desk';
import type { Desk, PageItem, Stack } from './desk';
import { looksBlank } from './pictures';
import { files, history, queue } from './state';
import { announce, byId, el, icon, num, plural } from './ui';

interface Tile {
  node: HTMLLIElement;
  picture: HTMLElement;
  number: HTMLElement;
  chip: HTMLElement;
  /** The turn the picture on the tile was drawn with, or null when there is none. */
  drawn: number | null;
  near: boolean;
}
interface Group {
  node: HTMLElement;
  title: HTMLElement;
  name: HTMLInputElement;
  nameLabel: HTMLElement;
  count: HTMLElement;
  up: HTMLButtonElement;
  down: HTMLButtonElement;
  join: HTMLButtonElement;
  list: HTMLOListElement;
}

const tiles = new Map<string, Tile>();
const groups = new Map<number, Group>();
/** The page the keyboard is on and the reading pane shows. */
let current: string | null = null;
/** Where a run of chosen pages started. */
let anchor: string | null = null;
let chosen: ReadonlySet<string> = new Set();
let dragging = false;
let changed: () => void = () => {};

const isLarge = (): boolean => byId<HTMLDialogElement>('fd-big').open;
/**
 * The pages every button and key works on: the page shown in the large view while that is open, and otherwise
 * the pages that are chosen, which the list marks and the bar counts. Never a page that is neither.
 */
const targets = (): ReadonlySet<string> => (isLarge() ? new Set(current ? [current] : []) : chosen);

const items = (): PageItem[] => D.pagesOf(history.desk);
const itemOf = (key: string | null): PageItem | undefined => items().find((p) => p.key === key);
const stackOf = (key: string | null): Stack | undefined => history.desk.find((s) => s.pages.some((p) => p.key === key));

/** "Page 3 of 9", and which opened file it came from when there is more than one. */
function sayPage(item: PageItem): string {
  const file = files.get(item.file);
  const where = files.size > 1 && file ? `, ${file.name}` : '';
  return `Page ${num(item.index + 1)} of ${num(file?.facts.length ?? 0)}${where}`;
}

/** What a person should know about a page while reading it. */
function pageNote(item: PageItem): string {
  const facts = files.get(item.file)?.facts ?? [];
  const same = D.sharing(facts.map((f) => f.shared), item.index);
  return [
    facts[item.index]?.unseen && 'Something on this page could not be shown here. The page is kept, and saved as it is.',
    same.length > 0 && `This page shares a picture or drawing with page${same.length === 1 ? '' : 's'} ${D.sayPages(same)}. All of it goes into every file that holds this page.`,
  ].filter(Boolean).join(' ');
}

// ---------- Pictures ----------

/** The room a page has on a tile, in CSS pixels. */
const TILE = { width: 120, height: 156 };
/** Pictures kept beyond this many are let go when they are out of sight. */
const MOST_PICTURES = 90;
const sharp = (): number => Math.min(2, Math.max(1, window.devicePixelRatio || 1));

const watcher = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      const key = (entry.target as HTMLElement).dataset['key'] ?? '';
      const tile = tiles.get(key);
      if (!tile) continue;
      tile.near = entry.isIntersecting;
      if (tile.near) drawTile(key);
      else queue.drop(`tile ${key}`);
    }
  },
  { rootMargin: '500px 0px' },
);

function letGo(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

function drawTile(key: string): void {
  const tile = tiles.get(key);
  const item = itemOf(key);
  if (!tile || !item || tile.drawn === item.turn) return;
  queue.add(1, `tile ${key}`, async () => {
    const file = files.get(item.file);
    const wanted = itemOf(key);
    if (!file || !wanted) return;
    const canvas = el('canvas');
    try {
      await file.drawing.draw(canvas, wanted.index, wanted.turn, { width: TILE.width * sharp(), height: TILE.height * sharp() });
    } catch {
      return;
    }
    if (tiles.get(key) !== tile) return letGo(canvas);
    letGo(tile.picture.querySelector('canvas'));
    tile.picture.replaceChildren(canvas);
    tile.drawn = wanted.turn;
    thin();
    // The page may have been turned again while it was drawn.
    if (itemOf(key)?.turn !== wanted.turn) drawTile(key);
  });
}

function thin(): void {
  const drawn = [...tiles.values()].filter((t) => t.drawn !== null);
  let over = drawn.length - MOST_PICTURES;
  for (const tile of drawn) {
    if (over <= 0) return;
    if (tile.near) continue;
    letGo(tile.picture.querySelector('canvas'));
    tile.picture.replaceChildren();
    tile.drawn = null;
    over--;
  }
}

/** Draws the current page into a frame as wide as the frame is, then puts it in place of what was there. */
function drawInto(frame: HTMLElement, job: string): void {
  const key = current;
  const item = itemOf(key);
  const file = item && files.get(item.file);
  if (!item || !file) {
    letGo(frame.querySelector('canvas'));
    frame.replaceChildren();
    return;
  }
  const width = frame.clientWidth;
  if (width === 0) return;
  queue.add(0, job, async () => {
    const canvas = el('canvas', { role: 'img', 'aria-label': `Picture of ${sayPage(item)}` });
    let failed = false;
    try {
      await file.drawing.draw(canvas, item.index, item.turn, { width: width * sharp(), height: 14_000 });
    } catch {
      failed = true;
    }
    if (current !== key || itemOf(key)?.turn !== item.turn) return letGo(canvas);
    letGo(frame.querySelector('canvas'));
    frame.replaceChildren(failed ? el('p', { class: 'small muted' }, 'This page could not be drawn on the screen. It is saved as it is.') : canvas);
    frame.scrollTop = 0;
  });
}

/**
 * Looks over every page for blank ones, a little at a time, after what is on the screen. A page is only called blank
 * when `whole` says that all of it can be read: the screen shows nothing for what it cannot read.
 */
export function lookForBlanks(whole: (file: string, index: number) => Promise<boolean>): void {
  for (const file of files.values()) {
    file.facts.forEach((facts, index) => {
      if (file.blank[index] !== undefined) return;
      queue.add(2, `blank ${D.pageKey(file.id, index)}`, async () => {
        const canvas = el('canvas');
        let blank = false;
        try {
          if (!facts.unseen) {
            const drawn = await file.drawing.draw(canvas, index, 0, { width: 240, height: 320 });
            blank = looksBlank(canvas);
            facts.unseen = drawn.missing || (blank && ((facts.picture && !drawn.picture) || !(await whole(file.id, index))));
          }
        } catch {
          facts.unseen = true;
        }
        letGo(canvas);
        if (!files.has(file.id)) return;
        // What the screen could not show would look like nothing, so such a page is never called blank.
        file.blank[index] = blank && !facts.unseen;
        const item = itemOf(D.pageKey(file.id, index));
        if (item && (blank || facts.unseen)) dressTile(item);
        if (item && facts.unseen && item.key === current) renderPane();
        renderBlanks();
      });
    });
  }
  renderBlanks();
}

const isBlank = (item: PageItem): boolean => files.get(item.file)?.blank[item.index] === true;

function renderBlanks(): void {
  const all = [...files.values()].flatMap((f) => f.blank);
  const seen = all.filter((b) => b !== undefined).length;
  const blank = items().filter(isBlank).length;
  const unseen = items().filter((p) => files.get(p.file)?.facts[p.index]?.unseen).length;
  const say = byId('fd-blank-say');
  const button = byId<HTMLButtonElement>('fd-blank-choose');
  const looking = seen < all.length;
  say.textContent = [
    looking ? `Looking for blank pages: ${num(seen)} of ${num(all.length)}.` : blank === 0 ? 'No page looks blank.' : `${plural(blank, 'page looks', 'pages look')} blank.`,
    unseen > 0 && `${plural(unseen, 'page')} could not be shown in full and ${unseen === 1 ? 'is' : 'are'} kept.`,
  ].filter(Boolean).join(' ');
  button.hidden = looking || blank === 0;
  button.textContent = blank === 1 ? 'Choose it' : 'Choose them';
}

// ---------- Drawing the desk ----------

function makeTile(key: string): Tile {
  const picture = el('span', { class: 'fd-picture' });
  const number = el('span', { class: 'fd-number' });
  const chip = el('span', { class: 'fd-chip' });
  const node = el('li', { class: 'fd-tile', role: 'option', id: `fd-page-${key.replace(':', '-')}`, 'data-key': key, draggable: 'true', tabindex: '-1' }, picture, el('span', { class: 'fd-tick', 'aria-hidden': 'true' }, icon('check', 14)), el('span', { class: 'fd-under' }, number, chip));
  const tile: Tile = { node, picture, number, chip, drawn: null, near: false };
  tiles.set(key, tile);
  watcher.observe(node);
  return tile;
}

/** Sets a tile's words and marks to what its page is now. */
function dressTile(item: PageItem): void {
  const tile = tiles.get(item.key);
  if (!tile) return;
  const facts = files.get(item.file)?.facts[item.index];
  const marks = [isBlank(item) && 'Looks blank', item.turn !== 0 && 'turned', facts?.unseen && 'Not shown in full'].filter(Boolean);
  tile.number.textContent = num(item.index + 1);
  tile.chip.textContent = facts?.unseen ? 'Not shown in full' : isBlank(item) ? 'Looks blank' : '';
  tile.node.setAttribute('aria-label', [sayPage(item), ...marks].join(', '));
  const on = chosen.has(item.key);
  tile.node.setAttribute('aria-selected', String(on));
  tile.node.classList.toggle('is-current', item.key === current);
  tile.node.tabIndex = item.key === current ? 0 : -1;
}

function button(name: string, label: string, act: () => void): HTMLButtonElement {
  const made = el('button', { type: 'button', class: 'fd-small', title: label }, icon(name), el('span', { class: 'visually-hidden' }, label));
  made.addEventListener('click', act);
  return made;
}

function makeGroup(id: number): Group {
  const title = el('h3', { id: `fd-file-${id}` });
  const count = el('span', { class: 'small muted' });
  const name = el('input', { type: 'text', id: `fd-name-${id}`, maxlength: '120', autocomplete: 'off', spellcheck: 'false' });
  name.addEventListener('input', () => {
    history.rename(id, name.value);
    changed();
  });
  const nameLabel = el('label', { for: `fd-name-${id}`, class: 'visually-hidden' });
  const up = button('up', 'Move this file up', () => moveGroup(id, -1));
  const down = button('down', 'Move this file down', () => moveGroup(id, 1));
  const join = el('button', { type: 'button', class: 'k-tool-link' }, 'Join to the file above');
  join.addEventListener('click', () => joinUp(id));
  const list = el('ol', { class: 'fd-tiles', role: 'listbox', 'aria-multiselectable': 'true', 'data-id': String(id) });
  const head = el(
    'header',
    { class: 'fd-group-head' },
    title,
    el('span', { class: 'fd-name' }, nameLabel, name, el('span', { class: 'small muted', 'aria-hidden': 'true' }, '.pdf')),
    el('span', { class: 'fd-group-do' }, up, down),
    el('span', { class: 'fd-group-sub' }, count, join),
  );
  const node = el('section', { class: 'fd-group', 'aria-labelledby': `fd-file-${id}` }, head, list);
  const group = { node, title, name, nameLabel, count, up, down, join, list };
  groups.set(id, group);
  return group;
}

export function renderSort(): void {
  const desk = history.desk;
  const had = document.activeElement;
  const keys = new Set(items().map((p) => p.key));
  for (const [key, tile] of tiles) {
    if (keys.has(key)) continue;
    watcher.unobserve(tile.node);
    queue.drop(`tile ${key}`);
    letGo(tile.picture.querySelector('canvas'));
    tile.node.remove();
    tiles.delete(key);
  }
  for (const [id, group] of groups) {
    if (desk.some((s) => s.id === id)) continue;
    group.node.remove();
    groups.delete(id);
  }
  chosen = new Set([...chosen].filter((key) => keys.has(key)));
  if (!current || !keys.has(current)) current = items()[0]?.key ?? null;
  if (!anchor || !keys.has(anchor)) anchor = current;

  const box = byId('fd-groups');
  desk.forEach((stack, i) => {
    const group = groups.get(stack.id) ?? makeGroup(stack.id);
    group.title.textContent = desk.length === 1 ? 'One file' : `File ${num(i + 1)}`;
    group.nameLabel.textContent = `Name of file ${num(i + 1)}`;
    if (group.name.value !== stack.name) group.name.value = stack.name;
    group.count.textContent = plural(stack.pages.length, 'page');
    group.up.disabled = i === 0;
    group.down.disabled = i === desk.length - 1;
    group.up.hidden = group.down.hidden = desk.length === 1;
    group.join.hidden = i === 0;
    group.list.setAttribute('aria-label', `Pages of file ${num(i + 1)}`);
    if (box.children[i] !== group.node) box.insertBefore(group.node, box.children[i] ?? null);
    stack.pages.forEach((item, k) => {
      const tile = tiles.get(item.key) ?? makeTile(item.key);
      if (group.list.children[k] !== tile.node) group.list.insertBefore(tile.node, group.list.children[k] ?? null);
      dressTile(item);
      if (tile.near) drawTile(item.key);
      else if (tile.drawn !== null && tile.drawn !== item.turn) {
        letGo(tile.picture.querySelector('canvas'));
        tile.picture.replaceChildren();
        tile.drawn = null;
      }
    });
  });

  renderBar();
  renderBlanks();
  renderPane();
  // Moving a tile in the page takes the focus off it.
  if (had instanceof HTMLElement && had !== document.activeElement && byId('fd-step-2').contains(had)) had.focus({ preventScroll: true });
}

/** The buttons that work on the chosen pages. With none chosen they keep the keyboard, look dim, and say why when pressed. */
const NEED_PAGES = ['fd-do-cut', 'fd-do-left', 'fd-do-right', 'fd-do-earlier', 'fd-do-later', 'fd-do-remove'];

function renderBar(): void {
  const on = targets();
  const some = on.size > 0;
  const key = firstOf(on);
  const first = some && stackOf(key)?.pages[0]?.key === key;
  const set = (id: string, off: boolean): void => {
    const b = byId<HTMLButtonElement>(id);
    // A button that turns off while it holds the focus would lose the person's place.
    if (off && document.activeElement === b) (isLarge() ? byId('fd-big-page') : tiles.get(current ?? '')?.node)?.focus({ preventScroll: true });
    b.disabled = off;
  };
  const all = items();
  for (const id of NEED_PAGES) byId(id).setAttribute('aria-disabled', String(!some));
  set('fd-do-cut', first);
  set('fd-do-earlier', some && D.same(D.moveBy(history.desk, on, -1), history.desk));
  set('fd-do-later', some && D.same(D.moveBy(history.desk, on, 1), history.desk));
  set('fd-do-undo', !history.canUndo);
  set('fd-do-redo', !history.canRedo);
  set('fd-big-cut', first);
  byId<HTMLButtonElement>('fd-do-all').hidden = all.length < 2 || chosen.size === all.length;
  byId<HTMLButtonElement>('fd-do-join').hidden = history.desk.length < 2;
  byId('fd-chosen').textContent = chosen.size > 0 ? `${plural(chosen.size, 'page')} chosen.` : all.length > 0 ? 'No page is chosen. Click a page to choose it.' : '';
}

function renderPane(): void {
  const item = itemOf(current);
  const all = items();
  const at = item ? all.indexOf(item) : -1;
  for (const [say, note, prev, next] of [
    ['fd-pane-say', 'fd-pane-note', 'fd-pane-prev', 'fd-pane-next'],
    ['fd-big-say', 'fd-big-note', 'fd-big-prev', 'fd-big-next'],
  ] as const) {
    byId(say).textContent = item ? sayPage(item) : '';
    byId(note).textContent = item ? pageNote(item) : '';
    byId<HTMLButtonElement>(prev).disabled = at <= 0;
    byId<HTMLButtonElement>(next).disabled = at < 0 || at >= all.length - 1;
  }
  drawInto(byId('fd-pane-page'), 'pane');
  if (item && isLarge()) drawInto(byId('fd-big-page'), 'big');
  else if (isLarge()) byId<HTMLDialogElement>('fd-big').close();
}

// ---------- Choosing pages ----------

const firstOf = (keys: ReadonlySet<string>): string | null => items().find((p) => keys.has(p.key))?.key ?? null;

function dressAll(): void {
  for (const item of items()) dressTile(item);
}

/** Goes to a page. `how` is what happens to the pages chosen before. */
function goTo(key: string, how: 'only' | 'run' | 'toggle' | 'move', focus = true): void {
  current = key;
  if (how === 'only') {
    chosen = new Set([key]);
    anchor = key;
  } else if (how === 'toggle') {
    chosen = new Set(chosen.has(key) ? [...chosen].filter((k) => k !== key) : [...chosen, key]);
    anchor = key;
  } else if (how === 'run') {
    const all = items().map((p) => p.key);
    const [a, b] = [all.indexOf(anchor ?? key), all.indexOf(key)];
    chosen = new Set(all.slice(Math.min(a, b), Math.max(a, b) + 1));
  }
  dressAll();
  renderBar();
  renderPane();
  changed();
  const tile = tiles.get(key);
  if (!tile) return;
  if (focus) tile.node.focus({ preventScroll: true });
  tile.node.scrollIntoView({ block: 'nearest' });
}

function step(by: number, how: 'only' | 'run' | 'move' = 'only', focus = true): void {
  const all = items();
  const at = all.findIndex((p) => p.key === current);
  const to = all[Math.max(0, Math.min(all.length - 1, at + by))];
  if (to && to.key !== current) goTo(to.key, how, focus);
}

/** The page above or below, by where the tiles stand on the screen. */
function stepRow(down: boolean, how: 'only' | 'run'): void {
  const here = tiles.get(current ?? '')?.node.getBoundingClientRect();
  if (!here) return;
  const x = here.left + here.width / 2;
  let best: { key: string; far: number } | null = null;
  for (const [key, tile] of tiles) {
    const r = tile.node.getBoundingClientRect();
    const away = down ? r.top - here.bottom : here.top - r.bottom;
    if (away < -4) continue;
    const far = away * 20 + Math.abs(r.left + r.width / 2 - x);
    if (!best || far < best.far) best = { key, far };
  }
  if (best) goTo(best.key, how);
}

function chooseAll(): void {
  chosen = new Set(items().map((p) => p.key));
  dressAll();
  renderBar();
  changed();
  announce(`All ${plural(chosen.size, 'page')} chosen.`);
}

function chooseBlanks(): void {
  const blank = items().filter(isBlank);
  if (blank.length === 0) return;
  chosen = new Set(blank.map((p) => p.key));
  goTo(blank[0]!.key, 'move');
  announce(`${plural(blank.length, 'page')} chosen. Look at each one before you remove it.`);
}

// ---------- What can be done with them ----------

/** Says what was done, on the screen beside the count of chosen pages and to a screen reader. */
function tell(text: string): void {
  byId('fd-did').textContent = text;
  announce(text);
}

/** The pages to work on. When there are none, nothing is done and the bar says so. */
function pagesFor(nothing: string): ReadonlySet<string> | null {
  const on = targets();
  if (on.size > 0) return on;
  const say = `No page is chosen, so ${nothing}.`;
  if (items().length > 0) byId('fd-chosen').textContent = `${say} Click a page to choose it.`;
  announce(say);
  return null;
}

function act(next: Desk, say: string): void {
  if (!history.take(next)) return;
  renderSort();
  changed();
  tell(say);
}

/** Puts the keyboard on the page it was on, or on Undo when no page is left. */
function toPage(): void {
  (tiles.get(current ?? '')?.node ?? byId('fd-do-undo')).focus({ preventScroll: true });
}

function cut(): void {
  const on = pagesFor('no new file was started');
  const key = on && firstOf(on);
  if (!key || stackOf(key)?.pages[0]?.key === key) return;
  const next = D.cutAt(history.desk, key);
  const at = next.findIndex((s) => s.pages[0]?.key === key);
  current = key;
  chosen = new Set([key]);
  act(next, `File ${num(at + 1)} starts here. There are ${plural(next.length, 'file')} now.`);
}
function turn(by: 90 | -90): void {
  const on = pagesFor('nothing was turned');
  if (on) act(D.turn(history.desk, on, by), `${plural(on.size, 'page')} turned ${by > 0 ? 'right' : 'left'}.`);
}
function remove(): void {
  const on = pagesFor('nothing was removed');
  if (!on) return;
  const all = items();
  const last = all.findLastIndex((p) => on.has(p.key));
  const next = all.slice(last + 1).find((p) => !on.has(p.key)) ?? all.slice(0, last + 1).findLast((p) => !on.has(p.key));
  const desk = D.remove(history.desk, on);
  const onTile = document.activeElement?.closest('.fd-tile') !== null;
  // Nothing is chosen after this and the large view closes, so a second press takes no further page.
  current = next?.key ?? null;
  chosen = new Set();
  if (isLarge()) byId<HTMLDialogElement>('fd-big').close();
  act(desk, `${plural(on.size, 'page')} removed. Undo puts ${on.size === 1 ? 'it' : 'them'} back.`);
  if (onTile) toPage();
}
function move(by: -1 | 1): void {
  const on = pagesFor('nothing was moved');
  if (!on) return;
  act(D.moveBy(history.desk, on, by), `${plural(on.size, 'page')} moved ${by < 0 ? 'earlier' : 'later'}, in file ${num(history.desk.findIndex((s) => s === stackOf(firstOf(on))) + 1)}.`);
  tiles.get(current ?? '')?.node.scrollIntoView({ block: 'nearest' });
}
function joinUp(id: number): void {
  const at = history.desk.findIndex((s) => s.id === id);
  const had = groups.get(id)?.join === document.activeElement;
  act(D.joinToAbove(history.desk, id), `Joined to file ${num(at)}. There ${history.desk.length === 2 ? 'is' : 'are'} ${plural(history.desk.length - 1, 'file')} now.`);
  if (had) toPage();
}
function moveGroup(id: number, by: -1 | 1): void {
  const next = D.moveStack(history.desk, id, by);
  act(next, `Now file ${num(next.findIndex((s) => s.id === id) + 1)} of ${num(next.length)}.`);
  const group = groups.get(id);
  if (group && document.activeElement === document.body) (by < 0 ? group.down : group.up).focus();
}
function back(): void {
  if (!history.canUndo) return;
  history.undo();
  renderSort();
  changed();
  tell('Undone.');
}
function again(): void {
  if (!history.canRedo) return;
  history.redo();
  renderSort();
  changed();
  tell('Done again.');
}

function openLarge(): void {
  const big = byId<HTMLDialogElement>('fd-big');
  if (!current || big.open) return;
  big.showModal();
  byId('fd-big-page').focus({ preventScroll: true });
  renderBar();
  renderPane();
}

// ---------- Keys ----------

/** Keys that work on a page in the list, and in the large view. Gives back whether the key was one of them. */
function pageKeys(event: KeyboardEvent, large: boolean): boolean {
  const { key } = event;
  const mod = event.ctrlKey || event.metaKey;
  if (mod && key.toLowerCase() === 'a' && !large) chooseAll();
  else if (mod || event.altKey) return false;
  else if (key === 'ArrowRight') step(1, event.shiftKey && !large ? 'run' : 'only', !large);
  else if (key === 'ArrowLeft') step(-1, event.shiftKey && !large ? 'run' : 'only', !large);
  else if (key === 'ArrowDown' && !large) stepRow(true, event.shiftKey ? 'run' : 'only');
  else if (key === 'ArrowUp' && !large) stepRow(false, event.shiftKey ? 'run' : 'only');
  else if (key === 'Home' && !large) step(-Infinity, event.shiftKey ? 'run' : 'only');
  else if (key === 'End' && !large) step(Infinity, event.shiftKey ? 'run' : 'only');
  else if (key === ' ' && !large && current) goTo(current, 'toggle');
  else if (key === 'Enter' && !large) openLarge();
  else if (key === 'n' || key === 'N') cut();
  else if (key === 'j' || key === 'J') {
    const on = pagesFor('nothing was joined');
    const stack = on && stackOf(firstOf(on));
    if (stack) joinUp(stack.id);
  } else if (key === 'l' || key === 'L') turn(-90);
  else if (key === 'r' || key === 'R') turn(90);
  else if (key === '[') move(-1);
  else if (key === ']') move(1);
  else if (key === 'Delete' || key === 'Backspace') remove();
  else return false;
  return true;
}

function onKeys(event: KeyboardEvent): void {
  if (byId('fd-step-2').hidden) return;
  const target = event.target as HTMLElement;
  if (target instanceof HTMLInputElement) return;
  const mod = event.ctrlKey || event.metaKey;
  const letter = event.key.toLowerCase();
  if (mod && !event.altKey && (letter === 'z' || letter === 'y')) {
    event.preventDefault();
    if (letter === 'y' || event.shiftKey) again();
    else back();
    return;
  }
  const large = isLarge();
  const onPage = large ? target.id === 'fd-big-page' : target.closest('.fd-tile') !== null;
  if (onPage && pageKeys(event, large)) event.preventDefault();
}

// ---------- Dragging ----------

function clearMarks(): void {
  for (const node of document.querySelectorAll('.is-before, .is-after')) node.classList.remove('is-before', 'is-after');
  byId('fd-new').classList.remove('is-over');
}
/** Where a drop at this spot would put the pages: a file, and the page they would stand before. */
function placeAt(event: DragEvent): { id: number; before: string | null; tile: HTMLElement; after: boolean } | null {
  const target = event.target as HTMLElement;
  const list = target.closest<HTMLElement>('.fd-group')?.querySelector<HTMLElement>('.fd-tiles');
  if (!list) return null;
  let best: { tile: HTMLElement; far: number; after: boolean } | null = null;
  for (const tile of list.querySelectorAll<HTMLElement>('.fd-tile')) {
    const r = tile.getBoundingClientRect();
    const dy = event.clientY < r.top ? r.top - event.clientY : event.clientY > r.bottom ? event.clientY - r.bottom : 0;
    const middle = r.left + r.width / 2;
    const far = dy * 20 + Math.abs(event.clientX - middle);
    if (!best || far < best.far) best = { tile, far, after: event.clientX > middle };
  }
  if (!best) return null;
  const pages = history.desk.find((s) => String(s.id) === list.dataset['id'])?.pages ?? [];
  const at = pages.findIndex((p) => p.key === best.tile.dataset['key']) + (best.after ? 1 : 0);
  return { id: Number(list.dataset['id']), before: pages[at]?.key ?? null, tile: best.tile, after: best.after };
}

export const isDragging = (): boolean => dragging;

function startDragging(): void {
  const work = byId('fd-work');
  const drop = byId('fd-new');
  work.addEventListener('dragstart', (event) => {
    const key = (event.target as HTMLElement).closest<HTMLElement>('.fd-tile')?.dataset['key'];
    if (!key || !event.dataTransfer) return event.preventDefault();
    if (!chosen.has(key)) goTo(key, 'only');
    dragging = true;
    event.dataTransfer.effectAllowed = 'move';
    // Some browsers start no drag without something in it. It carries no name and no page.
    event.dataTransfer.setData('text/plain', ' ');
    work.classList.add('is-dragging');
  });
  work.addEventListener('dragover', (event) => {
    if (!dragging) return;
    event.preventDefault();
    clearMarks();
    if (drop.contains(event.target as Node)) drop.classList.add('is-over');
    else {
      const place = placeAt(event);
      place?.tile.classList.add(place.after ? 'is-after' : 'is-before');
    }
  });
  work.addEventListener('drop', (event) => {
    if (!dragging) return;
    event.preventDefault();
    if (drop.contains(event.target as Node)) act(D.moveToNew(history.desk, chosen), `${plural(chosen.size, 'page')} moved to a new file.`);
    else {
      const place = placeAt(event);
      if (place) act(D.moveTo(history.desk, chosen, place.id, place.before), `${plural(chosen.size, 'page')} moved.`);
    }
  });
  document.addEventListener('dragend', () => {
    dragging = false;
    work.classList.remove('is-dragging');
    clearMarks();
  });
}

// ---------- Starting and clearing ----------

export function startSort(tell: () => void): void {
  changed = tell;
  const on = (id: string, run: () => void): void => byId(id).addEventListener('click', run);
  on('fd-do-cut', cut);
  on('fd-do-left', () => turn(-90));
  on('fd-do-right', () => turn(90));
  on('fd-do-earlier', () => move(-1));
  on('fd-do-later', () => move(1));
  on('fd-do-remove', remove);
  on('fd-do-undo', back);
  on('fd-do-redo', again);
  on('fd-do-all', chooseAll);
  on('fd-do-join', () => act(D.joinAll(history.desk), 'Joined into one file.'));
  on('fd-blank-choose', chooseBlanks);
  on('fd-pane-prev', () => step(-1, 'only', false));
  on('fd-pane-next', () => step(1, 'only', false));
  on('fd-pane-large', openLarge);
  on('fd-big-prev', () => step(-1, 'only', false));
  on('fd-big-next', () => step(1, 'only', false));
  on('fd-big-left', () => turn(-90));
  on('fd-big-right', () => turn(90));
  on('fd-big-cut', cut);
  on('fd-big-remove', remove);
  on('fd-big-close', () => byId<HTMLDialogElement>('fd-big').close());
  byId('fd-big').addEventListener('close', () => {
    letGo(byId('fd-big-page').querySelector('canvas'));
    byId('fd-big-page').replaceChildren();
    renderBar();
    toPage();
  });
  byId('fd-groups').addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const key = target.closest<HTMLElement>('.fd-tile')?.dataset['key'];
    if (!key) return;
    const toggles = event.ctrlKey || event.metaKey || target.closest('.fd-tick') !== null;
    goTo(key, toggles ? 'toggle' : event.shiftKey ? 'run' : 'only');
  });
  byId('fd-groups').addEventListener('dblclick', (event) => {
    if ((event.target as HTMLElement).closest('.fd-tile')) openLarge();
  });
  document.addEventListener('keydown', onKeys);
  startDragging();
  let width = 0;
  new ResizeObserver(() => {
    const now = byId('fd-pane-page').clientWidth;
    if (Math.abs(now - width) < 8) return;
    width = now;
    if (now > 0) drawInto(byId('fd-pane-page'), 'pane');
  }).observe(byId('fd-pane-page'));
}

/** Takes every page, picture and name off this step. */
export function clearSort(): void {
  queue.clear();
  if (isLarge()) byId<HTMLDialogElement>('fd-big').close();
  for (const canvas of byId('fd-step-2').querySelectorAll('canvas')) letGo(canvas);
  for (const tile of tiles.values()) watcher.unobserve(tile.node);
  tiles.clear();
  groups.clear();
  byId('fd-groups').replaceChildren();
  byId('fd-pane-page').replaceChildren();
  byId('fd-big-page').replaceChildren();
  for (const id of ['fd-pane-say', 'fd-pane-note', 'fd-big-say', 'fd-big-note', 'fd-did', 'fd-chosen']) byId(id).textContent = '';
  current = null;
  anchor = null;
  chosen = new Set();
}

