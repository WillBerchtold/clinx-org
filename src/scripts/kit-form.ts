/**
 * A kit form (KForm) works with scripts off. With them on, a long text shows how much of its limit
 * is used. Nothing here opens a connection or reads what is typed beyond its length.
 */
for (const count of document.querySelectorAll<HTMLElement>('[data-k-count]')) {
  const field = document.getElementById(count.dataset['kCount'] ?? '');
  const now = count.querySelector<HTMLElement>('[data-k-count-now]');
  if (!(field instanceof HTMLTextAreaElement) || !now || field.maxLength <= 0) continue;
  const show = (): void => {
    now.textContent = field.value.length.toLocaleString('en-US');
    count.classList.toggle('is-near', field.value.length > field.maxLength * 0.9);
  };
  count.hidden = false;
  field.addEventListener('input', show);
  show();
}
