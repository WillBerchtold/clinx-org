/**
 * Progressive enhancement: finds a health center by name or city in the list of all of them.
 * Without this script the search box is not drawn, and the list can be opened and read whole.
 *
 * Markup: an element with `data-find` (hidden until this script runs) holding an input with
 * `data-find-text`; a `details` element with `data-find-list` whose items are `li` elements, each
 * with the words to match as its own text and, in `data-state`, the two letters of its state;
 * `data-find-count` for the count and `data-find-none` for no match.
 * A checkbox with `data-find-only="<name>"`, anywhere on the page, keeps only the items that carry `data-<name>`;
 * the element with `data-find-also` around it is hidden until this script runs.
 * Matches are shown twenty at a time: `data-find-more` holds a `data-find-next` and a
 * `data-find-all` button. While a search is typed, the list's heading (`data-find-title`) and
 * its line (`data-find-sub`) name the matches instead of the whole list. Before printing, the
 * whole list is opened and shown.
 */

export {};

function enhance(box: HTMLElement): void {
  const text = box.querySelector<HTMLInputElement>('[data-find-text]');
  const list = document.querySelector<HTMLDetailsElement>('details[data-find-list]');
  const count = document.querySelector<HTMLElement>('[data-find-count]');
  const none = document.querySelector<HTMLElement>('[data-find-none]');
  if (!text || !list) return;
  const only = document.querySelector<HTMLInputElement>('input[data-find-only]');
  const items = Array.from(list.querySelectorAll<HTMLElement>('li'));
  // The words to match, read once: the item's own text (name, city, state) and its state's two letters.
  // Each part (the name, the place) is read on its own, so two parts never run together as one word.
  // The comma the place shows between its city and its state is left out, so a search matches the
  // same centers as one over the plain name, city, state and code.
  const haystacks = items.map((item) => {
    const parts = Array.from(item.children, (part) => part.textContent ?? '');
    const place = parts.length > 1 ? parts.pop()!.replace(/,(?=[^,]*$)/, ' ') : '';
    return `${[...parts, place].join(' ')} ${item.dataset['state'] ?? ''}`.replace(/\s+/g, ' ').trim().toLowerCase();
  });
  const kept = items.map((item) => only !== null && item.hasAttribute(`data-${only.dataset['findOnly'] ?? ''}`));
  const total = items.length.toLocaleString('en-US');
  const step = 20;
  let limit = step;
  const more = document.querySelector<HTMLElement>('[data-find-more]');
  const next = more?.querySelector<HTMLButtonElement>('[data-find-next]');
  const all = more?.querySelector<HTMLButtonElement>('[data-find-all]');
  const title = list.querySelector<HTMLElement>('[data-find-title]');
  const sub = list.querySelector<HTMLElement>('[data-find-sub]');
  const words0 = { title: title?.textContent ?? '', sub: sub?.textContent ?? '' };
  // The list opens while the reader is searching, and closes again if it was this script that opened it.
  let openedHere = false;

  const apply = (): void => {
    const words = text.value.toLowerCase().split(/\s+/).filter(Boolean);
    const narrowed = only?.checked ?? false;
    const searching = words.length > 0 || narrowed;
    const matches: HTMLElement[] = [];
    for (let i = 0; i < items.length; i += 1) {
      if ((!narrowed || kept[i]) && words.every((w) => haystacks[i]!.includes(w))) matches.push(items[i]!);
    }
    const shown = matches.length;
    show(matches, searching ? limit : Infinity);
    if (searching && !list.open) {
      list.open = true;
      openedHere = true;
    } else if (!searching && openedHere) {
      list.open = false;
      openedHere = false;
    }
    list.hidden = searching && shown === 0;
    if (count) count.textContent = searching ? countWords(shown, limit) : '';
    if (none) none.hidden = !searching || shown > 0;
    if (title) title.textContent = searching ? (shown === 1 ? 'Matching center' : 'Matching centers') : words0.title;
    if (sub) sub.textContent = searching ? 'Each with its city and its state or territory' : words0.sub;
    if (more) more.hidden = !searching || shown <= limit;
    if (next) next.textContent = `Show ${Math.min(step, shown - limit).toLocaleString('en-US')} more`;
  };

  // Shows the first `upTo` matches and hides every other item, touching only the items that change.
  const show = (matches: HTMLElement[], upTo: number): void => {
    const on = new Set(matches.slice(0, upTo));
    for (const item of items) {
      const hide = !on.has(item);
      if (item.hidden !== hide) item.hidden = hide;
    }
  };

  const countWords = (shown: number, upTo: number): string => {
    const n = shown.toLocaleString('en-US');
    const of = `${n} of ${total} health centers ${shown === 1 ? 'matches' : 'match'}.`;
    return shown > upTo ? `${of} Showing the first ${upTo.toLocaleString('en-US')}.` : of;
  };

  // After more matches are shown, the first new one takes the focus, so a keyboard reader goes on from there.
  const grow = (to: number): void => {
    const before = limit;
    limit = to;
    apply();
    const first = items.filter((item) => !item.hidden)[before];
    first?.querySelector<HTMLAnchorElement>('a')?.focus();
  };

  const again = (): void => {
    limit = step;
    apply();
  };
  text.addEventListener('input', again);
  only?.addEventListener('change', again);
  next?.addEventListener('click', () => grow(limit + step));
  all?.addEventListener('click', () => grow(Infinity));

  // Paper holds the whole list, as it does with scripts off once the list is opened.
  let printedOpen = false;
  window.addEventListener('beforeprint', () => {
    printedOpen = !list.open;
    list.open = true;
    list.hidden = false;
    show(items, Infinity);
  });
  window.addEventListener('afterprint', () => {
    if (printedOpen) list.open = false;
    printedOpen = false;
    apply();
  });
  box.hidden = false;
  document.querySelectorAll<HTMLElement>('[data-find-also]').forEach((also) => (also.hidden = false));
  apply();
}

document.querySelectorAll<HTMLElement>('[data-find]').forEach(enhance);
