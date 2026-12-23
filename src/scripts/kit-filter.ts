/**
 * Progressive enhancement for KFilter: narrows a list on the page as the reader types or picks.
 * Without this script the filter is not drawn and the list is read whole.
 *
 * Markup: a box with data-k-filter="<list id>" (hidden until this script runs) holding one search
 * input, selects and radio buttons with data-k-by="<facet>", and a button with data-k-clear; the
 * list's items carry data-k-item and their facets as data-k-f-<facet> (more than one value of a facet
 * is joined with |), and in data-k-search what a row is found by besides the words it shows; an element with
 * data-k-count="<list id>" says how many are shown.
 */

import { plain, searchWords } from './filter-words';

function enhance(box: HTMLElement): void {
  const listId = box.dataset['kFilter'] ?? '';
  const list = document.getElementById(listId);
  const input = box.querySelector<HTMLInputElement>('input[type="search"]');
  if (!list || !input) return;
  const items = Array.from(list.querySelectorAll<HTMLElement>('[data-k-item]'));
  const texts = items.map((item) => plain(`${item.textContent ?? ''} ${item.dataset['kSearch'] ?? ''}`));
  const selects = Array.from(box.querySelectorAll<HTMLSelectElement>('select[data-k-by]'));
  const radios = Array.from(box.querySelectorAll<HTMLInputElement>('input[type="radio"][data-k-by]'));
  const clear = box.querySelector<HTMLButtonElement>('[data-k-clear]');
  const count = document.querySelector<HTMLElement>(`[data-k-count="${listId}"]`);
  const things = box.dataset['kThings'] ?? 'rows';
  const total = items.length.toLocaleString('en-US');

  /** The facets picked: one value for each facet that narrows. */
  const picked = (): [string, string][] => {
    const out: [string, string][] = [];
    for (const s of selects) if (s.value !== '') out.push([s.dataset['kBy'] ?? '', s.value]);
    for (const r of radios) if (r.checked && r.value !== '') out.push([r.dataset['kBy'] ?? '', r.value]);
    return out;
  };

  const apply = (): void => {
    const words = searchWords(input.value);
    const facets = picked();
    let shown = 0;
    items.forEach((item, i) => {
      const match = words.every((w) => texts[i]!.includes(w)) && facets.every(([key, value]) => (item.getAttribute(`data-k-f-${key}`) ?? '').split('|').includes(value));
      item.hidden = !match;
      if (match) shown += 1;
    });
    const narrowed = words.length > 0 || facets.length > 0;
    if (clear) clear.hidden = !narrowed;
    if (!count) return;
    if (!narrowed) count.textContent = `${total} ${things}`;
    else if (shown === 0) count.textContent = `No ${things} match. Showing 0 of ${total}.`;
    else count.textContent = `Showing ${shown.toLocaleString('en-US')} of ${total} ${things}`;
  };

  input.addEventListener('input', apply);
  for (const s of selects) s.addEventListener('change', apply);
  for (const r of radios) r.addEventListener('change', apply);
  clear?.addEventListener('click', () => {
    input.value = '';
    for (const s of selects) s.value = '';
    for (const r of radios) r.checked = r.value === '';
    apply();
    input.focus();
  });
  box.hidden = false;
  if (count) count.hidden = false;
  apply();
}

document.querySelectorAll<HTMLElement>('[data-k-filter]:not([data-k-filter-ready])').forEach((box) => {
  box.dataset['kFilterReady'] = '';
  enhance(box);
});
