/**
 * Progressive enhancement for a filtered table of amounts: while a filter narrows the rows, a line says what
 * the amounts still on show add up to. Money is added in whole cents, from the number each cell sorts by.
 *
 * Markup: an element with data-rows-sum="<rows id>", data-scale and data-column (the heading of the column).
 */
import { addCents, formatAtScale, type AmountScale } from '../lib/drugs';

document.querySelectorAll<HTMLElement>('[data-rows-sum]').forEach((line) => {
  const body = document.getElementById(line.dataset['rowsSum'] ?? '');
  if (!body) return;
  const scale: AmountScale = line.dataset['scale'] === '0' ? 0 : 2;
  const column = line.dataset['column'] ?? 'Amount';
  const rows = Array.from(body.querySelectorAll<HTMLElement>('[data-k-item]')).map((row) => ({
    row,
    cents: Number(row.querySelector<HTMLElement>(`td[data-label="${column}"]`)?.dataset['kV'] ?? 0),
  }));

  const draw = (): void => {
    const shown = rows.filter((r) => !r.row.hidden);
    const narrowed = shown.length > 0 && shown.length < rows.length;
    line.hidden = !narrowed;
    line.textContent = narrowed ? `The amounts shown add up to ${formatAtScale(addCents(shown.map((r) => r.cents)), scale)} (added by this page).` : '';
  };

  new MutationObserver(draw).observe(body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  draw();
});
