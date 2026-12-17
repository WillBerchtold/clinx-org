/**
 * The way into site search, on every page that offers it. It is small on purpose: the search script
 * and the dialog's stylesheet (src/scripts/search.ts, src/styles/search.css) load only when a reader
 * is about to use them, so a page that is only read pays nothing for them.
 *
 * - Pointing at the search link, pressing on it or moving to it with the keyboard starts the load.
 * - A click on the link, or Ctrl K or Cmd K, opens search once both files have arrived. The dialog is
 *   drawn only after its stylesheet is in, so it never shows unstyled.
 * - Keys typed while the files load are kept and put in the box when it opens.
 * - If the files cannot load, the link's own address, /search/, opens instead. With scripts off the
 *   link is only a link.
 * - On /search/ the page's own box needs the script at once, so it loads straight away.
 */

import sheetHref from '../styles/search.css?url';

type Search = typeof import('./search');

const SEARCH_PAGE = '/search/';
let loading: Promise<Search> | null = null;
let ready: Search | null = null;

/** The dialog's stylesheet, linked once; settles when it has loaded (at once if the page already has it). */
function sheet(): Promise<void> {
  // The page at /search/ carries these styles as its own.
  if (document.querySelector('[data-k-search="page"]')) return Promise.resolve();
  if (document.querySelector(`link[rel="stylesheet"][href="${sheetHref}"]`)) return Promise.resolve();
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = sheetHref;
  const done = new Promise<void>((resolve, reject) => {
    link.addEventListener('load', () => resolve());
    link.addEventListener('error', () => {
      link.remove();
      reject(new Error('search styles'));
    });
  });
  document.head.append(link);
  return done;
}

function load(): Promise<Search> {
  loading ??= Promise.all([import('./search'), sheet()]).then(([m]) => (ready = m));
  return loading;
}

function warm(): void {
  load().catch(() => {
    // Tried again on the next way in.
    loading = null;
  });
}

/** Keys typed between asking for search and its arrival. Null when nothing is waiting. */
let typed: string | null = null;

function keep(e: KeyboardEvent): void {
  if (typed === null || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') {
    typed = null;
    e.preventDefault();
  } else if (e.key === 'Backspace') {
    typed = typed.slice(0, -1);
    e.preventDefault();
  } else if (e.key.length === 1) {
    typed += e.key;
    e.preventDefault();
  }
}

function open(from: Element | null): void {
  if (ready) {
    ready.openSearch();
    return;
  }
  if (typed !== null) return;
  typed = '';
  load().then(
    (m) => {
      const keys = typed;
      typed = null;
      if (keys !== null) m.openSearch(keys);
    },
    () => {
      typed = null;
      loading = null;
      location.assign(from instanceof HTMLAnchorElement ? from.href : SEARCH_PAGE);
    },
  );
}

/** True when a key press belongs to a field, a menu or a dialog other than search. */
function busy(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest('[data-k-search]') || target.closest('.k-search-dialog')) return false;
  if (target.isContentEditable || target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return true;
  return [...document.querySelectorAll('dialog[open]')].some((d) => !d.classList.contains('k-search-dialog'));
}

const doors = document.querySelectorAll<HTMLElement>('[data-search-open]');
for (const link of doors) {
  link.setAttribute('aria-keyshortcuts', 'Control+K Meta+K');
  link.addEventListener('pointerenter', warm, { once: true });
  link.addEventListener('pointerdown', warm, { once: true });
  link.addEventListener('focus', warm, { once: true });
}

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const trigger = e.target instanceof Element ? e.target.closest('[data-search-open]') : null;
  if (!trigger) return;
  e.preventDefault();
  open(trigger);
});

document.addEventListener(
  'keydown',
  (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k' && !busy(e.target)) {
      e.preventDefault();
      open(null);
      return;
    }
    keep(e);
  },
  true,
);

if (document.querySelector('[data-k-search="page"]')) warm();
