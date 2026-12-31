/**
 * The details of a page: sections that open (KSection drawn as a row, KMore inside one).
 *
 * - An address that names a section, or a part inside a closed one, opens every row that holds it.
 * - "Show all sources" opens every row and keeps that choice in this browser (`clinx-show-all`). The switch is
 *   drawn only here; with scripts off each row still opens on its own.
 * - Paper holds what the page holds: every row opens for printing and closes again after.
 */

export {};

const KEY = 'clinx-show-all';
const rows = Array.from(document.querySelectorAll<HTMLDetailsElement>('details.k-fold'));

function reveal(): void {
  let id = '';
  try {
    id = decodeURIComponent(location.hash.slice(1));
  } catch {
    return;
  }
  const target = id === '' ? null : document.getElementById(id);
  if (!target) return;
  let opened = false;
  for (let row = target.closest('details'); row; row = row.parentElement?.closest('details') ?? null) {
    if (!row.open && row.matches('.k-fold, .k-more, .k-entry-more')) {
      row.open = true;
      opened = true;
    }
  }
  if (opened) target.scrollIntoView();
}

if (rows.length > 0) {
  const all = (): HTMLDetailsElement[] => Array.from(document.querySelectorAll<HTMLDetailsElement>('details:is(.k-fold, .k-fold .k-more, .k-fold .k-entry-more)'));
  const button = document.querySelector<HTMLButtonElement>('[data-show-all]');
  const set = (on: boolean): void => {
    button?.setAttribute('aria-checked', String(on));
    all().forEach((d) => (d.open = on));
  };
  if (button) {
    let kept = false;
    try {
      kept = localStorage.getItem(KEY) === 'yes';
    } catch {
      // Storage is turned off: the rows start closed.
    }
    if (kept) set(true);
    button.hidden = false;
    button.addEventListener('click', () => {
      const on = button.getAttribute('aria-checked') !== 'true';
      set(on);
      try {
        if (on) localStorage.setItem(KEY, 'yes');
        else localStorage.removeItem(KEY);
      } catch {
        // The choice lasts for this page.
      }
    });
  }
  window.addEventListener('hashchange', reveal);
  // A second press on the same link changes no address, so the press itself is heard too.
  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="#"]') : null;
    if (link && link.hash === location.hash) reveal();
  });
  reveal();

  let printed: HTMLDetailsElement[] = [];
  window.addEventListener('beforeprint', () => {
    printed = all().filter((d) => !d.open);
    printed.forEach((d) => (d.open = true));
  });
  window.addEventListener('afterprint', () => {
    printed.forEach((d) => (d.open = false));
    printed = [];
  });
}
