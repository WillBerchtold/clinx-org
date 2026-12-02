/**
 * Progressive enhancement for KFilter: narrows a list on the page as the reader types.
 * Without this script the box is not drawn and the list is read whole.
 *
 * Markup: a box with data-k-filter="<list id>" (hidden until this script runs) holding one input;
 * the list's items carry data-k-item; an element with data-k-count="<list id>" shows the count.
 */

export {};

function enhance(box: HTMLElement): void {
  const listId = box.dataset['kFilter'] ?? '';
  const list = document.getElementById(listId);
  const input = box.querySelector<HTMLInputElement>('input');
  if (!list || !input) return;
  const items = Array.from(list.querySelectorAll<HTMLElement>('[data-k-item]'));
  const texts = items.map((item) => (item.dataset['kSearch'] ?? item.textContent ?? '').toLowerCase());
  const count = document.querySelector<HTMLElement>(`[data-k-count="${listId}"]`);
  const things = box.dataset['kThings'] ?? 'rows';
  const total = items.length.toLocaleString('en-US');

  const apply = (): void => {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    items.forEach((item, i) => {
      const match = words.every((w) => texts[i]!.includes(w));
      item.hidden = !match;
      if (match) shown += 1;
    });
    if (count) count.textContent = words.length === 0 ? `${total} ${things}` : `${shown.toLocaleString('en-US')} of ${total} ${things}`;
  };

  input.addEventListener('input', apply);
  box.hidden = false;
  if (count) count.hidden = false;
  apply();
}

document.querySelectorAll<HTMLElement>('[data-k-filter]').forEach(enhance);
