import { guideline, isOften, readAmount, readPeople, within, yearly, type Place, type YearTable } from './sliding-fee/engine';
import { FEDERAL_ENDS } from './sliding-fee/clinic';
// Comforts on top of the role pages, which work without this file. It opens the row named in the address and copies a passage with its citation. It saves and sends nothing.
const openNamed = (): void => {
  const row = document.getElementById(location.hash.slice(1));
  if (row instanceof HTMLDetailsElement) { row.open = true; row.scrollIntoView(); }
};
openNamed();
addEventListener('hashchange', openNamed);

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-yr-copy]')) {
  button.hidden = false;
  button.addEventListener('click', async () => {
    const figure = button.closest('figure');
    const source = figure?.querySelector('figcaption a');
    try {
      await navigator.clipboard.writeText(`“${figure?.querySelector('blockquote')?.textContent ?? ''}”\n${source?.textContent ?? ''}\n${source?.getAttribute('href') ?? ''}`);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Select the words to copy';
    }
    setTimeout(() => { button.textContent = 'Copy'; }, 2000);
  });
}

// The payment clock turns its days into dates once a day is picked.
const start = document.querySelector<HTMLInputElement>('[data-ck-start]');
if (start) {
  start.closest<HTMLElement>('[data-ck-ask]')!.hidden = false;
  start.addEventListener('input', () => {
    const from = Date.parse(start.value);
    for (const e of document.querySelectorAll<HTMLElement>('[data-day]')) {
      e.dataset.was ??= e.textContent ?? '';
      const d = new Date(from + Number(e.dataset.day) * 864e5);
      e.textContent = Number.isNaN(from) ? e.dataset.was : `${e.dataset.pre ?? ''}${d.getUTCDate()} ${d.toLocaleString('en', { month: 'short', timeZone: 'UTC' })} ${d.getUTCFullYear()}`;
    }
  });
}

// A plan picked for one situation is picked for the others too.
for (const input of document.querySelectorAll<HTMLInputElement>('.pl-row input')) input.addEventListener('change', () => {
  for (const other of document.querySelectorAll<HTMLInputElement>(`.pl-row input[value="${input.value}"]`)) if (other.name !== input.name) { other.checked = true; const more = other.closest('.pl-row.more') ? other.closest('.pl-rows')!.querySelector<HTMLInputElement>('.pl-all input') : null; if (more) more.checked = true; }
});
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-pl-copy]')) {
  button.hidden = false;
  button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(button.parentElement!.querySelector('[data-pl-letter]')!.textContent!); button.textContent = 'Copied'; } catch { button.textContent = 'Select the words to copy'; }
    setTimeout(() => { button.textContent = 'Copy'; }, 2000);
  });
}

// Where one patient falls on the sliding fee.
const fee = document.querySelector<HTMLElement>('[data-fe]');
if (fee) {
  fee.hidden = false;
  const table = JSON.parse(fee.dataset.table!) as YearTable, out = fee.querySelector('output')!, asked = out.textContent;
  const field = (name: string): string => fee.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)!.value;
  fee.addEventListener('input', () => {
    const people = readPeople(field('people')), income = readAmount(field('income')), often = field('often');
    if (people.kind !== 'ok' || income.kind !== 'ok' || !isOften(often)) { out.textContent = people.kind === 'bad' ? people.say : income.kind === 'bad' ? income.say : asked; return; }
    const line = guideline(table, fee.dataset.place as Place, people.value), year = yearly(income.value, often);
    const [big, say] = within(year, line, FEDERAL_ENDS[0]) ? ['Full discount', 'Free, or your center’s small set fee.'] : within(year, line, FEDERAL_ENDS[1]) ? ['Part of the price', 'Your center’s schedule sets which class.'] : ['No discount', 'The sliding fee ends at twice the guideline. Another grant may still help.'];
    const strong = document.createElement('strong');
    strong.textContent = big;
    out.replaceChildren(strong, say);
  });
}
