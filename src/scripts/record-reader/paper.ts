// Makes room for wide tables before the page is printed. A sheet of paper has no scroll bar, so a table
// that is too wide loses its right side or breaks its words. A record with such a table is printed with the
// paper on its side. A table that is too wide even for that is printed as one block for each row, each
// value with its heading. Every change made here is a class, and is taken back after printing.

/** The room between the margins on the narrower of Letter and A4, upright and on its side, less the step a section inside another one takes. In CSS pixels. */
const UPRIGHT = 670;
const SIDEWAYS = 930;

/** Whether this browser turns the paper when the style sheet asks for it. An older one leaves the rule out as it reads it. */
const turns = (): boolean => CSS.supports('page', 'auto') && [...document.styleSheets].some((sheet) => [...sheet.cssRules].some((rule) => /@page\s+rr-sideways\s*\{[^}]*size/.test(rule.cssText)));

/** Gives each cell under the headings the words of the heading above it. */
function nameCells(table: HTMLTableElement): void {
  const heads = [...(table.tHead?.rows ?? [])].filter((row) => [...row.cells].every((cell) => cell.colSpan === 1)).at(-1);
  for (const body of table.tBodies) {
    for (const row of body.rows) {
      if (row.dataset['rrOwn'] !== undefined) continue;
      let column = 0;
      for (const cell of row.cells) {
        const head = cell.colSpan === 1 ? heads?.cells[column]?.textContent?.trim() : '';
        if (head) cell.dataset['head'] = `${head}: `;
        column += cell.colSpan;
      }
    }
  }
}

export function fitPaper(root: Element): void {
  const page = document.documentElement;
  // The widths are taken with the letters and the spaces of the printed page, and with no word broken.
  page.classList.add('rr-measure');
  const tables = [...root.querySelectorAll<HTMLTableElement>('.rr-table > table')].map((table) => ({ table, width: table.offsetWidth }));
  page.classList.remove('rr-measure');
  const most = turns() ? SIDEWAYS : UPRIGHT;
  let turn = false;
  for (const { table, width } of tables) {
    // Cells that run over several rows would be missing from the blocks of the later rows. Such a table stays one.
    const spans = [...table.querySelectorAll<HTMLTableCellElement>('td, th')].some((cell) => cell.rowSpan > 1);
    if (width <= UPRIGHT) table.classList.add('is-narrow');
    else if (width > most && !spans) {
      nameCells(table);
      table.classList.add('is-blocks');
    } else {
      if (width <= most) table.classList.add('is-wide');
      turn = most === SIDEWAYS;
    }
  }
  page.classList.toggle('rr-sideways', turn);
}

export function freePaper(root: Element): void {
  document.documentElement.classList.remove('rr-sideways');
  for (const table of root.querySelectorAll('.rr-table > table')) table.classList.remove('is-narrow', 'is-wide', 'is-blocks');
  for (const cell of root.querySelectorAll<HTMLElement>('[data-head]')) delete cell.dataset['head'];
}
