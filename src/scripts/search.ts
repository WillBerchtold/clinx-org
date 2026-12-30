/**
 * Site search. Every page has a plain link to /search/ in its header, and that page lists the site
 * with scripts off. This script makes the same link, any other element marked data-search-open, and
 * Ctrl K or Cmd K open a search dialog; on /search/ it works in place, in the page's own box.
 *
 * Privacy: what is typed is matched in this page against an index of public names and numbers
 * (/search-index.js, built with the site and loaded only once search is opened). It is never put in
 * an address, a request, the history, storage or an error, and it is cleared when the dialog closes
 * and when the page is left. Only following a result loads a page, and that page's address is fixed.
 *
 * To open search from another link or button: give it data-search-open. A link should go to /search/,
 * so it still works where this script does not run.
 *
 *   <a href="/search/" data-search-open>Search</a>
 *
 * Pages do not load this file up front. A small script on every page (src/scripts/search-door.ts)
 * listens for those ways in and loads this file, with its stylesheet, on first use; it then calls
 * openSearch. The layout leaves both off the tool pages, the demo and the contact pages: there the
 * link is only a link.
 */
import { fold, inPageTarget, LOOSE, nearest, placeCodes, prepare, search, typedWords, SEARCH_GROUPS, SEARCH_SCHEMA, type Group, type Hit, type Prepared, type SearchIndex } from '../lib/search-match';

const INDEX_URL = '/search-index.js';
const FIRST = 3;
const MORE = 10;
const SETTLE_MS = 700;
const PRIVACY = 'Search stays in this browser. Use public names and numbers only.';
const NO_MATCH = 'No matches. Try a state, a shorter name or a bill number.';
const EXAMPLES = ['Rhode Island', 'Blackstone Valley', 'HB 5634'];
const BROWSE: readonly [string, string][] = [
  ['Scorecard states', '/scorecard/'],
  ['Health centers, A to Z', '/health-centers/records/#by-name'],
  ['Bills', '/bills/'],
  ['State laws', '/laws/'],
  ['Tools', '/tools/'],
  ['Everything, on one page', '/search/'],
];

interface Loaded {
  items: Prepared[];
  places: Set<string>;
}

let loading: Promise<Loaded> | null = null;
let loaded: Loaded | null = null;

/** The index, imported once from this site and kept in memory. A failed import can be tried again. */
function loadIndex(): Promise<Loaded> {
  loading ??= (import(/* @vite-ignore */ INDEX_URL) as Promise<{ default: SearchIndex }>)
    .then((mod) => {
      const index = mod.default;
      if (!index || index.v !== SEARCH_SCHEMA || !Array.isArray(index.rows)) throw new Error('The search index is not of a known version.');
      const items = prepare(index.rows);
      loaded = { items, places: placeCodes(items) };
      return loaded;
    })
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}

// ---------- Building the parts ----------

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

const SVG = 'http://www.w3.org/2000/svg';
/** The magnifier and the arrow, drawn with the DOM so no markup string is parsed. */
function icon(kind: 'find' | 'go'): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('fill', 'none');
  const size = kind === 'find' ? '18' : '14';
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', kind === 'find' ? 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12Zm4.5-1.5L16 16' : 'M2 7h10M8 3l4 4-4 4');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', kind === 'find' ? '2' : '1.75');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

/** The title with the words that start with the query marked. Text only: nothing is read as markup. */
function marked(title: string, words: readonly string[]): DocumentFragment {
  const frag = document.createDocumentFragment();
  const lower = title.toLowerCase();
  const spans: [number, number][] = [];
  for (const w of words) {
    if (w.length < 2) continue;
    let from = 0;
    while (from < lower.length) {
      const at = lower.indexOf(w, from);
      if (at < 0) break;
      if (at === 0 || !/[\p{L}\p{N}]/u.test(lower[at - 1]!)) {
        spans.push([at, at + w.length]);
        break;
      }
      from = at + 1;
    }
  }
  spans.sort((a, b) => a[0] - b[0]);
  let pos = 0;
  for (const [s, e] of spans) {
    if (s < pos) continue;
    if (s > pos) frag.append(title.slice(pos, s));
    frag.append(el('mark', 'k-search-mark', title.slice(s, e)));
    pos = e;
  }
  if (pos < title.length) frag.append(title.slice(pos));
  return frag;
}

function hitItem(hit: Hit, words: readonly string[]): HTMLLIElement {
  const [, title, href, meta = '', , , , sub = '', links] = hit.item.row;
  const li = el('li');
  if (links && links.length > 0) {
    li.className = 'k-search-place';
    const head = el('p', 'k-search-place-head');
    const name = el('strong');
    name.append(marked(title, words));
    head.append(name);
    if (meta) head.append(el('span', 'k-search-meta', meta));
    const list = el('ul', 'k-search-place-links');
    list.setAttribute('aria-label', `${title}: pages`);
    for (const [label, to] of links) {
      const item = el('li');
      const a = el('a', 'k-search-chip', label);
      a.href = to;
      a.dataset['kSearchHit'] = '';
      item.append(a);
      list.append(item);
    }
    li.append(head, list);
    return li;
  }
  const a = el('a', 'k-search-hit');
  a.href = href;
  a.dataset['kSearchHit'] = '';
  const main = el('span', 'k-search-hit-main');
  const name = el('strong');
  name.append(marked(title, words));
  main.append(name);
  if (sub) main.append(el('span', 'k-search-sub', sub));
  if (meta) main.append(el('span', 'k-search-meta', meta));
  a.append(main, icon('go'));
  li.append(a);
  return li;
}

/** One search box and its results: the dialog's, or the one on /search/. */
class Panel {
  readonly root: HTMLElement;
  readonly input: HTMLInputElement;
  readonly clear: HTMLButtonElement;
  readonly out: HTMLElement;
  readonly status: HTMLElement;
  private shown = new Map<number, number>();
  private groups: Group[] = [];
  private words: string[] = [];
  private settle = 0;
  private state: 'idle' | 'loading' | 'failed' | 'ready' = 'idle';
  private readonly ids: string;
  /** False on /search/, where the page's own list of links is right under the box. */
  private readonly withBrowse: boolean;

  constructor(root: HTMLElement, ids: string, withBrowse: boolean) {
    this.root = root;
    this.ids = ids;
    this.withBrowse = withBrowse;
    this.input = root.querySelector<HTMLInputElement>('[data-k-search-input]')!;
    this.clear = root.querySelector<HTMLButtonElement>('[data-k-search-clear]')!;
    this.out = root.querySelector<HTMLElement>('[data-k-search-out]')!;
    this.status = root.querySelector<HTMLElement>('[data-k-search-status]')!;
    // Nothing typed is offered to the browser's memory of forms or to a spelling service.
    this.input.autocomplete = 'off';
    this.input.spellcheck = false;
    this.input.setAttribute('autocapitalize', 'off');
    this.input.setAttribute('autocorrect', 'off');
    this.input.addEventListener('input', () => this.update());
    this.input.addEventListener('keydown', (e) => this.onInputKey(e));
    this.clear.addEventListener('click', () => {
      this.reset();
      this.input.focus();
    });
    this.out.addEventListener('keydown', (e) => this.onResultsKey(e));
    this.out.addEventListener('focusin', (e) => {
      if (e.target instanceof HTMLElement) keepInView(e.target);
    });
  }

  /** Loads the index (once) and shows what fits the box. Edits made while it loads are kept. */
  start(): void {
    if (loaded) {
      this.state = 'ready';
      this.update();
      return;
    }
    this.state = 'loading';
    this.drawLoading();
    this.say('Loading search');
    loadIndex().then(
      () => {
        this.state = 'ready';
        this.update(true);
      },
      () => {
        this.state = 'failed';
        this.input.value = '';
        this.drawFailed();
        this.say('Search could not load.');
      },
    );
  }

  /** Empties the box and the results. */
  reset(): void {
    this.input.value = '';
    window.clearTimeout(this.settle);
    this.status.textContent = '';
    this.groups = [];
    this.words = [];
    this.shown.clear();
    this.clear.hidden = true;
    if (this.state === 'ready') this.drawStart();
    else if (this.state === 'idle') this.out.replaceChildren();
  }

  private update(announce = false): void {
    const text = this.input.value;
    this.clear.hidden = text === '';
    if (this.state === 'failed') return;
    if (this.state !== 'ready' || !loaded) {
      if (this.state === 'idle') this.start();
      return;
    }
    this.shown.clear();
    this.groups = search(loaded.items, text, loaded.places);
    // In a question only the words that were looked for are marked, not "how" or "do".
    const question = this.groups.some((g) => g.hits.some((h) => h.tier >= LOOSE));
    this.words = question ? typedWords(text) : fold(text).split(' ').filter(Boolean);
    if (text.trim() === '') this.drawStart();
    else if (this.groups.length === 0) this.drawNone();
    else this.drawGroups();
    this.announceLater(announce);
  }

  /** Says how many results there are, once typing has settled. The words typed are not repeated. */
  private announceLater(now: boolean): void {
    window.clearTimeout(this.settle);
    const tell = (): void => {
      if (this.input.value.trim() === '') {
        this.say('');
        return;
      }
      const n = this.groups.reduce((sum, g) => sum + g.hits.length, 0);
      const kinds = this.groups.length;
      this.say(n === 0 ? 'No matches.' : `${n.toLocaleString('en-US')} ${n === 1 ? 'result' : 'results'}${kinds > 1 ? ` in ${kinds} groups` : ''}.`);
    };
    if (now) tell();
    else this.settle = window.setTimeout(tell, SETTLE_MS);
  }

  private say(words: string): void {
    this.status.textContent = words;
  }

  private browse(heading: string): HTMLElement {
    const box = el('div', 'k-search-browse');
    const id = `${this.ids}-browse`;
    const h = el('h2', 'k-search-h', heading);
    h.id = id;
    const list = el('ul', 'k-search-links');
    list.setAttribute('aria-labelledby', id);
    for (const [label, href] of BROWSE) {
      if (href === '/search/' && location.pathname === '/search/') continue;
      const li = el('li');
      const a = el('a', 'k-search-chip', label);
      a.href = href;
      a.dataset['kSearchHit'] = '';
      li.append(a);
      list.append(li);
    }
    box.append(h, list);
    return box;
  }

  private drawStart(): void {
    const box = el('div', 'k-search-start');
    const id = `${this.ids}-try`;
    const h = el('h2', 'k-search-h', 'Try');
    h.id = id;
    const list = el('ul', 'k-search-links');
    list.setAttribute('aria-labelledby', id);
    for (const example of EXAMPLES) {
      const li = el('li');
      const b = el('button', 'k-search-chip is-try', example);
      b.type = 'button';
      b.addEventListener('click', () => {
        this.input.value = example;
        this.update(true);
        this.input.focus();
      });
      li.append(b);
      list.append(li);
    }
    box.append(h, list);
    this.out.replaceChildren(...[box, this.withBrowse && this.browse('Browse')].filter((n): n is HTMLElement => n instanceof HTMLElement));
  }

  private drawLoading(): void {
    this.out.replaceChildren(el('p', 'k-search-line', 'Loading search…'));
  }

  private drawFailed(): void {
    const box = el('div', 'k-search-empty');
    box.append(el('p', 'k-search-line', this.withBrowse ? 'Search could not load. Every page is still one link away on the search page.' : 'Search could not load. Every page is still one link away in the list below.'));
    const retry = el('button', 'k-search-chip k-search-retry', 'Try again');
    retry.type = 'button';
    retry.addEventListener('click', () => {
      this.state = 'idle';
      this.start();
      this.input.focus();
    });
    box.append(retry);
    this.out.replaceChildren(...[box, this.withBrowse && this.browse('Browse')].filter((n): n is HTMLElement => n instanceof HTMLElement));
  }

  private drawNone(): void {
    const box = el('div', 'k-search-empty');
    box.append(el('p', 'k-search-line', NO_MATCH));
    const again = el('button', 'k-search-chip', 'Clear');
    again.type = 'button';
    again.addEventListener('click', () => {
      this.reset();
      this.input.focus();
    });
    box.append(again);
    const close = loaded ? nearest(loaded.items, this.input.value) : [];
    this.out.replaceChildren(box, ...(close.length > 0 ? [this.closest(close)] : []), this.browse('Browse instead'));
  }

  /** The nearest places and pages to a search that found nothing, drawn as results are. */
  private closest(rows: readonly Prepared[]): HTMLElement {
    const section = el('section', 'k-search-group');
    const id = `${this.ids}-near`;
    section.setAttribute('aria-labelledby', id);
    const h = el('h2', 'k-search-h', 'Nearest on ClinX');
    h.id = id;
    const list = el('ul', 'k-search-hits');
    for (const item of rows) list.append(hitItem({ item, tier: LOOSE, inPlace: false }, []));
    section.append(h, list);
    return section;
  }

  private drawGroups(): void {
    const frag = document.createDocumentFragment();
    for (const g of this.groups) frag.append(this.drawGroup(g));
    this.out.replaceChildren(frag);
    this.out.scrollTop = 0;
  }

  private drawGroup(g: Group): HTMLElement {
    const section = el('section', 'k-search-group');
    const id = `${this.ids}-g${g.group}`;
    section.setAttribute('aria-labelledby', id);
    section.dataset['group'] = String(g.group);
    const h = el('h2', 'k-search-h');
    h.id = id;
    h.append(SEARCH_GROUPS[g.group] ?? '', el('span', 'k-search-count', g.hits.length.toLocaleString('en-US')));
    const list = el('ul', 'k-search-hits');
    const upTo = this.shown.get(g.group) ?? FIRST;
    for (const hit of g.hits.slice(0, upTo)) list.append(hitItem(hit, this.words));
    section.append(h, list);
    const left = g.hits.length - upTo;
    if (left > 0) {
      const more = el('button', 'k-search-more', `Show ${Math.min(MORE, left).toLocaleString('en-US')} more`);
      more.type = 'button';
      more.addEventListener('click', () => this.showMore(g, list, more));
      section.append(more);
    }
    return section;
  }

  private showMore(g: Group, list: HTMLElement, button: HTMLButtonElement): void {
    const from = this.shown.get(g.group) ?? FIRST;
    const to = from + MORE;
    this.shown.set(g.group, to);
    const added = g.hits.slice(from, to).map((hit) => hitItem(hit, this.words));
    list.append(...added);
    const left = g.hits.length - to;
    if (left > 0) button.textContent = `Show ${Math.min(MORE, left).toLocaleString('en-US')} more`;
    else {
      button.remove();
      added[0]?.querySelector<HTMLElement>('a')?.focus();
    }
    this.say(`${added.length} more ${SEARCH_GROUPS[g.group] ?? ''} shown.`);
  }

  /** The results a reader can move through with the arrow keys, in the order shown. */
  private stops(): HTMLElement[] {
    return [...this.out.querySelectorAll<HTMLElement>('[data-k-search-hit]')];
  }

  private onInputKey(e: KeyboardEvent): void {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      const first = this.stops()[0];
      if (e.key === 'Enter' && this.input.value.trim() === '') return;
      if (first) {
        e.preventDefault();
        first.focus();
      } else if (e.key === 'Enter') e.preventDefault();
    }
  }

  private onResultsKey(e: KeyboardEvent): void {
    if (e.isComposing || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    const stops = this.stops();
    const at = stops.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    e.preventDefault();
    if (e.key === 'ArrowDown') stops[Math.min(at + 1, stops.length - 1)]!.focus();
    else if (at === 0) this.input.focus();
    else stops[at - 1]!.focus();
  }
}

/** Keeps a focused result above the on-screen keyboard and inside its scrolling list. */
function keepInView(target: HTMLElement): void {
  target.scrollIntoView({ block: 'nearest' });
  const view = window.visualViewport;
  if (!view) return;
  const bottom = view.offsetTop + view.height;
  const box = target.getBoundingClientRect();
  const scroller = target.closest<HTMLElement>('[data-k-search-out]');
  if (box.bottom > bottom - 8 && scroller) scroller.scrollTop += box.bottom - bottom + 16;
}

// ---------- The dialog ----------

let dialog: HTMLDialogElement | null = null;
let panel: Panel | null = null;
let opener: Element | null = null;
/** The id of the spot on this page that a followed result leads to, while the dialog closes for it. */
let goingTo: string | null = null;

/** Puts focus on the spot a result led to, without moving the page the browser has already moved. */
function focusSpot(id: string): void {
  const spot = document.getElementById(id);
  if (!spot) return;
  const into = spot instanceof HTMLDetailsElement ? spot.querySelector<HTMLElement>(':scope > summary') ?? spot : spot;
  if (!into.matches('a[href], button, input, select, textarea, summary, [tabindex]')) {
    into.tabIndex = -1;
    into.addEventListener('blur', () => into.removeAttribute('tabindex'), { once: true });
  }
  into.focus({ preventScroll: true });
}

function buildDialog(): HTMLDialogElement {
  const d = el('dialog', 'k-search-dialog');
  d.setAttribute('aria-labelledby', 'k-search-dialog-label');
  const root = el('div', 'k-search is-dialog');
  const top = el('div', 'k-search-top');
  const label = el('label', 'k-search-label', 'Search ClinX');
  label.id = 'k-search-dialog-label';
  label.htmlFor = 'k-search-dialog-q';
  const close = el('button', 'k-search-close', 'Close');
  close.type = 'button';
  close.addEventListener('click', () => closeDialog());
  top.append(label, close);
  const box = el('div', 'k-search-box');
  const input = el('input', 'k-search-input');
  input.type = 'search';
  input.id = 'k-search-dialog-q';
  input.dataset['kSearchInput'] = '';
  input.setAttribute('aria-describedby', 'k-search-dialog-note');
  input.enterKeyHint = 'go';
  const clear = el('button', 'k-search-clear', 'Clear');
  clear.type = 'button';
  clear.hidden = true;
  clear.dataset['kSearchClear'] = '';
  box.append(icon('find'), input, clear);
  const note = el('p', 'k-search-note', PRIVACY);
  note.id = 'k-search-dialog-note';
  const head = el('div', 'k-search-head');
  head.append(top, box, note);
  const status = el('p', 'visually-hidden');
  status.setAttribute('role', 'status');
  status.dataset['kSearchStatus'] = '';
  const out = el('div', 'k-search-out');
  out.dataset['kSearchOut'] = '';
  root.append(head, status, out);
  d.append(root);
  // Escape closes, clears and gives focus back; a click on the dim backdrop does too.
  d.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeDialog();
  });
  d.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.isComposing) {
      e.preventDefault();
      closeDialog();
    }
  });
  d.addEventListener('click', (e) => {
    if (e.target === d) closeDialog();
  });
  // A result that leads to a spot on this page loads nothing: the dialog closes, the browser moves to
  // the spot as the click goes on, and focus goes there. Other clicks (a new tab, another page) are left alone.
  d.addEventListener('click', (e) => {
    if (e.defaultPrevented || !(e.target instanceof Element)) return;
    const a = e.target.closest('a[href]');
    if (!(a instanceof HTMLAnchorElement)) return;
    const id = inPageTarget({ href: a.href, target: a.target, download: a.hasAttribute('download') }, location, e);
    if (id === null) return;
    goingTo = id;
    closeDialog();
  });
  d.addEventListener('close', () => {
    panel?.reset();
    const back = opener;
    opener = null;
    const spot = goingTo;
    goingTo = null;
    if (spot !== null) focusSpot(spot);
    else if (back instanceof HTMLElement && back.isConnected) back.focus();
    else document.querySelector<HTMLElement>('.site-search')?.focus();
  });
  document.body.append(d);
  panel = new Panel(root, 'k-search-dialog', true);
  return d;
}

function closeMenus(): void {
  for (const menu of document.querySelectorAll<HTMLDetailsElement>('details.nav-menu[open], details.nav-drop[open]')) menu.open = false;
}

function openDialog(): void {
  closeMenus();
  dialog ??= buildDialog();
  if (dialog.open) {
    panel!.input.focus();
    return;
  }
  opener = document.activeElement;
  dialog.showModal();
  panel!.input.focus();
  panel!.start();
}

function closeDialog(): void {
  if (dialog?.open) dialog.close();
}

// ---------- On /search/: the box in the page ----------

const pageRoot = document.querySelector<HTMLElement>('[data-k-search="page"]');
let pagePanel: Panel | null = null;
if (pageRoot) {
  pageRoot.hidden = false;
  pagePanel = new Panel(pageRoot, 'k-search-page', false);
  pagePanel.input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.isComposing) {
      e.preventDefault();
      pagePanel!.reset();
    }
  });
  pagePanel.start();
}

// ---------- The way in ----------

/**
 * Opens search: the dialog, or on /search/ the page's own box. What was typed while this file was
 * still loading arrives as `typed` and is put in the box as if typed there.
 */
export function openSearch(typed = ''): void {
  if (pagePanel) {
    closeMenus();
    pagePanel.input.focus();
    pagePanel.input.select();
    pagePanel.input.scrollIntoView({ block: 'center' });
  } else openDialog();
  if (typed !== '') {
    const input = (pagePanel ?? panel)!.input;
    input.value = typed;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

// Nothing typed survives leaving the page, or coming back to it from the browser's history.
const forget = (): void => {
  panel?.reset();
  pagePanel?.reset();
  if (dialog?.open) {
    opener = null;
    goingTo = null;
    dialog.close();
  }
};
window.addEventListener('pagehide', forget);
window.addEventListener('pageshow', (e) => {
  if (e.persisted) forget();
});
