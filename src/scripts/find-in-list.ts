/**
 * Progressive enhancement: finds a health center by name or city in the list of all of them.
 * Without this script the search box is not drawn, and the list can be opened and read whole.
 *
 * Markup: an element with `data-find` (hidden until this script runs) holding an input with
 * `data-find-text`; a `details` element with `data-find-list` whose items are `li` elements, each
 * with the words to match as its own text and, in `data-state`, the two letters of its state;
 * `data-find-count` for the count and `data-find-none` for no match.
 */

export {};

function enhance(box: HTMLElement): void {
  const text = box.querySelector<HTMLInputElement>('[data-find-text]');
  const list = document.querySelector<HTMLDetailsElement>('details[data-find-list]');
  const count = document.querySelector<HTMLElement>('[data-find-count]');
  const none = document.querySelector<HTMLElement>('[data-find-none]');
  if (!text || !list) return;
  const items = Array.from(list.querySelectorAll<HTMLElement>('li'));
  // The words to match, read once: the item's own text (name, city, state) and its state's two letters.
  // Each part (the name, the place) is read on its own, so two parts never run together as one word.
  const haystacks = items.map((item) => {
    const parts = Array.from(item.children, (part) => part.textContent ?? '');
    return `${parts.join(' ')} ${item.dataset['state'] ?? ''}`.replace(/\s+/g, ' ').trim().toLowerCase();
  });
  const hidden = items.map((item) => item.hidden);
  const total = items.length.toLocaleString('en-US');
  // The list opens while the reader is searching, and closes again if it was this script that opened it.
  let openedHere = false;

  const apply = (): void => {
    const words = text.value.toLowerCase().split(/\s+/).filter(Boolean);
    const searching = words.length > 0;
    let shown = 0;
    for (let i = 0; i < items.length; i += 1) {
      const match = words.every((w) => haystacks[i]!.includes(w));
      if (match) shown += 1;
      // Only an item whose state changes is touched, so a key press does not restyle the whole list.
      if (hidden[i] === match) {
        hidden[i] = !match;
        items[i]!.hidden = !match;
      }
    }
    if (searching && !list.open) {
      list.open = true;
      openedHere = true;
    } else if (!searching && openedHere) {
      list.open = false;
      openedHere = false;
    }
    list.hidden = searching && shown === 0;
    if (count) count.textContent = searching ? `Showing ${shown.toLocaleString('en-US')} of ${total}.` : '';
    if (none) none.hidden = !searching || shown > 0;
  };

  text.addEventListener('input', apply);
  box.hidden = false;
  apply();
}

document.querySelectorAll<HTMLElement>('[data-find]').forEach(enhance);
