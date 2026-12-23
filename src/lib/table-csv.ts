/** The rows of a table on a page, and those rows as the text of a CSV file (src/scripts/save-table.ts). */

const words = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** A figure as the page prints it, with the commas of a whole number taken out so every program reads it as a number. */
export const figure = (text: string): string => (/^\d{1,3}(?:,\d{3})+$/.test(text) ? text.replaceAll(',', '') : text);

/** The headings, then each row: its name, city, state, figures, and the address its name links to. */
export function tableRows(table: HTMLTableElement): string[][] {
  const headings = Array.from(table.querySelectorAll('thead th'), words);
  const rows = Array.from(table.querySelectorAll('tbody tr'), (row) => {
    const name = row.querySelector('th');
    const link = name?.querySelector('a');
    const place = words(name?.querySelector('.k-sub'));
    const cut = place.lastIndexOf(', ');
    const figures = Array.from(row.querySelectorAll('td'), (cell) => figure(words(cell)));
    return [words(link), place.slice(0, cut), place.slice(cut + 2), ...figures, link?.href ?? ''];
  });
  return [[headings[0] ?? '', 'City', 'State', ...headings.slice(1), 'Report'], ...rows];
}

/**
 * The text of the file. It opens with a byte order mark, so Excel reads the accents. A cell that a spreadsheet would
 * run as a formula is given a leading apostrophe. A minus sign is let through only before a plain number or a percent.
 */
export function csvText(rows: readonly (readonly string[])[]): string {
  const cell = (v: string): string => {
    const safe = /^[=+@\t\r]|^-(?![\d.,]+%?$)/.test(v) ? `'${v}` : v;
    return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  return `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
