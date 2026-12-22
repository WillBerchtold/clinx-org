/**
 * Opens a closed list while its filter is in use, and closes it again when the filter is cleared.
 * For a KFilter whose list sits in a KMore: a long list stays closed until the reader types a name or
 * picks one of its choices.
 * Without this script the filter is not drawn, and the list opens the ordinary way.
 *
 * Markup: a box with data-open-while-finding around the filter and the one disclosure it searches.
 */

export {};

document.querySelectorAll<HTMLElement>('[data-open-while-finding]').forEach((box) => {
  const input = box.querySelector<HTMLInputElement>('[data-k-filter] input[type="search"]');
  const choices = Array.from(box.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-k-filter] [data-k-by]'));
  const clear = box.querySelector<HTMLButtonElement>('[data-k-clear]');
  const list = box.querySelector<HTMLDetailsElement>('details');
  if (!input || !list) return;
  let opened = false;
  const follow = (): void => {
    const picked = choices.some((c) => c.value !== '' && (c instanceof HTMLSelectElement || c.checked));
    const finding = input.value.trim() !== '' || picked;
    if (finding && !list.open) {
      list.open = true;
      opened = true;
    } else if (!finding && opened) {
      list.open = false;
      opened = false;
    }
  };
  input.addEventListener('input', follow);
  for (const c of choices) c.addEventListener('change', follow);
  clear?.addEventListener('click', follow);
  // A page the browser brings back may still hold what was typed.
  follow();
});
