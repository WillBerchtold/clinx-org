// Clinics near a ZIP code, and whether a visit could cost less. The ZIP code picks one file of this site by its first two digits; nothing else leaves the page.
import { NEAR_VERSION, nearAddress, type NearFile } from '../lib/near-shared';
import { guideline, isOften, readAmount, readPeople, within, yearly, type Place, type YearTable } from './sliding-fee/engine';
import { FEDERAL_ENDS } from './sliding-fee/clinic';

const box = document.querySelector<HTMLElement>('[data-wn]');
if (box) {
  box.hidden = false;
  const make = (tag: string, text = ''): HTMLElement => { const e = document.createElement(tag); e.textContent = text; return e; };
  const count = (n: number): string => n.toLocaleString('en-US');
  const zipForm = box.querySelector<HTMLElement>('[data-wn-zip]')!, list = box.querySelector<HTMLElement>('[data-wn-list]')!;
  const zipBox = zipForm.querySelector<HTMLInputElement>('[name="zip"]')!;
  const NAMES = ['no insurance', 'Medicaid, CHIP or other public insurance', 'Medicare', 'private insurance'];
  /** The insurance picked above, in the order of HRSA's table. */
  const kind = (): number => Number(document.querySelector<HTMLElement>('.wh-ask input[name="group"]:checked')?.dataset.kind ?? -1);
  let shown: { zip: string; file: NearFile } | null = null;
  const draw = (): void => {
    if (!shown) return;
    const { zip, file } = shown, rows = file.zips[zip], k = kind();
    if (!rows) { list.replaceChildren(make('p', `We found no health center within 100 miles of ${zip}. Check the ZIP code.`)); return; }
    list.replaceChildren(...[make('ol')].map((ol) => {
      ol.append(...rows.map(([at, far, patients, kinds]) => {
        const [center, name, address, town, hours] = file.sites[at]!, li = make('li'), same = kinds?.[k];
        const text = make('div');
        text.append(make('strong', name || center), make('span', `${address}, ${town}`));
        if (name) text.append(make('span', `Part of ${center}`));
        const facts = [hours ? `Open ${Math.round(hours)} hours a week.` : '', patients ? `${count(patients)} people from ${zip} went to this health center in ${file.year}${same ? `. ${count(same)} of them have ${NAMES[k]}` : ''}.` : ''].filter(Boolean).join(' ');
        if (facts) text.append(make('small', facts));
        const miles = make('b', far < 0.95 ? String(far) : String(Math.round(far)));
        miles.append(make('small', far >= 0.95 && far < 1.5 ? 'mile' : 'miles'));
        li.append(miles, text);
        return li;
      }));
      return ol;
    }), make('p', 'Miles are in a straight line from the middle of your ZIP code. Call before you go.'));
  };
  const go = zipForm.querySelector<HTMLButtonElement>('[data-wn-go]')!;
  zipBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
  go.addEventListener('click', async () => {
    const zip = zipBox.value.trim();
    if (!/^\d{5}$/.test(zip)) { list.replaceChildren(make('p', 'Type the 5 numbers of your ZIP code.')); return; }
    list.replaceChildren(make('p', 'Looking…'));
    try {
      const file = ((await import(/* @vite-ignore */ nearAddress(zip))) as { default: NearFile }).default;
      if (file.v !== NEAR_VERSION) throw new Error('Unknown version');
      if (zipBox.value.trim() !== zip) return;
      shown = { zip, file };
      draw();
    } catch { list.replaceChildren(make('p', 'The list did not load. Try again.')); }
  });
  document.querySelector('.wh-ask')?.addEventListener('change', draw);

  const pay = box.querySelector<HTMLElement>('[data-wn-pay]')!, out = box.querySelector<HTMLElement>('[data-wn-result]')!, asked = out.textContent;
  const table = JSON.parse(pay.dataset.table!) as YearTable;
  const field = (name: string): string => pay.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)!.value;
  /** Alaska and Hawaii have lines of their own. */
  const place = (): Place => { const state = document.querySelector<HTMLSelectElement>('#wh-state')?.value ?? '', zip = zipBox.value; return state === 'ak' || (!state && /^99[5-9]/.test(zip)) ? 'alaska' : state === 'hi' || (!state && /^96[78]/.test(zip)) ? 'hawaii' : 'states'; };
  const tell = (): void => {
    const people = readPeople(field('people')), income = readAmount(field('income')), often = field('often');
    if (people.kind === 'bad' || income.kind === 'bad') { out.textContent = people.kind === 'bad' ? people.say : income.kind === 'bad' ? income.say : ''; return; }
    if (people.kind !== 'ok' || income.kind !== 'ok' || !isOften(often)) { out.textContent = asked; return; }
    const line = guideline(table, place(), people.value), total = yearly(income.value, often), dollars = (cents: bigint): string => `$${Number(cents / 100n).toLocaleString('en-US')}`;
    const who = people.value === 1 ? 'one person' : `a family of ${people.value}`;
    // With a plan, the discount is on the copay; without one, on the visit. Before a plan is picked, both are said.
    const k = kind(), bill = k === 0 ? 'This is for the whole visit, with no insurance.' : k > 0 ? 'This is for the part your plan leaves you, such as a copay, if the plan’s contract allows it.' : 'No insurance? This is for the whole visit. Have insurance? This is for your copay, if the plan’s contract allows it.';
    const [big, say] = within(total, line, FEDERAL_ENDS[0])
      ? ['Free, or a small set fee', `${bill} Your income is within ${dollars(line)} a year for ${who}, and a federally funded health center gives its full discount up to there.`]
      : within(total, line, FEDERAL_ENDS[1])
        ? ['Less than full price', `${bill} Ask for the sliding fee. A federally funded health center gives part of its discount up to ${dollars(line * 2n)} a year for ${who}.`]
        : [kind() > 0 ? 'No discount' : 'Full price', `${kind() > 0 ? 'Your plan’s copay stays as it is.' : 'With no insurance, you would pay the clinic’s usual price.'} The federal discount stops at ${dollars(line * 2n)} a year for ${who}. Ask what the visit will cost before you go.`];
    out.replaceChildren(make('strong', big), ` ${say} Bring proof of your income.`);
  };
  pay.addEventListener('input', tell);
  document.getElementById('wh-state')?.addEventListener('change', tell);
  document.querySelector('.wh-ask')?.addEventListener('change', tell);
  zipBox.addEventListener('input', tell);
}
