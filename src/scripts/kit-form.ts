/**
 * A kit form (KForm) works with scripts off. With them on, a long text shows how much of its limit
 * is used, and each field the browser finds wrong says so in a line of words under it (the browser's own
 * message names only the first). Nothing here opens a connection or reads what is typed beyond its length
 * and the browser's own checks.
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

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
/** What to do about a field the browser finds wrong. */
function wordsFor(field: Control): string {
  if (field.validity.valueMissing) return field instanceof HTMLSelectElement ? 'Choose one from the list.' : 'Fill this in: the form needs it.';
  if (field.validity.typeMismatch && field.type === 'email') return 'This is not a whole email address, such as name@example.org.';
  return field.validationMessage;
}
const knowsUsed = CSS.supports('selector(:user-invalid)');
for (const field of document.querySelectorAll<Control>('form.k-form .k-control')) {
  const line = document.createElement('p');
  line.className = 'k-form-wrong';
  line.id = `${field.id}-wrong`;
  line.hidden = true;
  field.after(line);
  const hint = field.getAttribute('aria-describedby') ?? '';
  // The line comes with the warning edge: after the reader has used the field, or tried to send.
  let sent = false;
  const say = (): void => {
    const wrong = !field.validity.valid && (sent || (knowsUsed && field.matches(':user-invalid')));
    line.textContent = wrong ? wordsFor(field) : '';
    line.hidden = !wrong;
    if (wrong) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
    const about = [wrong ? line.id : '', hint].filter(Boolean).join(' ');
    if (about) field.setAttribute('aria-describedby', about);
    else field.removeAttribute('aria-describedby');
  };
  field.addEventListener('invalid', () => {
    sent = true;
    say();
  });
  for (const kind of ['input', 'change', 'blur']) field.addEventListener(kind, () => window.setTimeout(say));
}
