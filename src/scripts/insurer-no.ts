// Comforts on top of the two pages of "If an insurer says no". The pages work without this file.
// It opens the sheet named in the address (#medicaid-plan-before), prints, and copies. It saves and sends nothing.
const pick = (): void => {
  const [, cover, when] = /^#(.+)-(before|after|ending)$/.exec(location.hash) ?? [];
  const c = document.getElementById(`cover-${cover}`);
  const w = document.getElementById(`when-${when}`);
  if (!(c instanceof HTMLInputElement) || !(w instanceof HTMLInputElement)) return;
  c.checked = true;
  w.checked = true;
  document.getElementById('steps')?.scrollIntoView();
};
pick();
addEventListener('hashchange', pick);

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-no-print]')) {
  button.hidden = false;
  button.addEventListener('click', () => print());
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-no-copy]')) {
  button.hidden = false;
  button.addEventListener('click', async () => {
    const text = button.parentElement?.querySelector('pre')?.textContent ?? '';
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Select the words to copy';
    }
    setTimeout(() => { button.textContent = 'Copy'; }, 2000);
  });
}
