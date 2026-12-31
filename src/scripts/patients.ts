// Comforts on top of the patient and staff pages. The pages work without this file.
// It picks the answers for the sheet named in the address (#medicaid-plan-before), prints, and copies. It saves and sends nothing.
const pick = (): void => {
  const sheet = document.getElementById(location.hash.slice(1));
  if (!sheet?.classList.contains('pt-sheet')) return;
  for (const place of sheet.classList) {
    const radio = /^[ab]\d$/.test(place) ? document.getElementById(place) : null;
    if (radio instanceof HTMLInputElement) radio.checked = true;
  }
  document.getElementById('steps')?.scrollIntoView();
};
pick();
addEventListener('hashchange', pick);

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-pt-print]')) {
  button.hidden = false;
  button.addEventListener('click', () => print());
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-pt-copy]')) {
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
