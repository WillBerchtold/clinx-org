/**
 * Saves a table of the page as a CSV file, made in the browser from what the page shows. Nothing is sent or fetched.
 * Without this script the button is not drawn, and the table reads whole.
 *
 * Markup: a hidden button with data-save-table (the id of a KTable) and data-save-as (the name of the file). Where the
 * row's name has a second line, "City, ST", it becomes two columns. A figure is saved as the page prints it.
 */
import { csvText, tableRows } from '../lib/table-csv';

document.querySelectorAll<HTMLButtonElement>('[data-save-table]').forEach((button) => {
  const table = document.getElementById(button.dataset['saveTable'] ?? '')?.querySelector('table');
  if (!table) return;
  button.addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([csvText(tableRows(table))], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = button.dataset['saveAs'] ?? 'table.csv';
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  });
  button.hidden = false;
});
