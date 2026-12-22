/**
 * Progressive enhancement for KTable: a reader sorts the rows by a column.
 * Without this script the table is whole, in the order the server drew, and its heading says that
 * order with aria-sort.
 *
 * Markup: table[data-k-sortable]; a sortable heading carries data-k-sort="number" or "text" and
 * aria-sort; a cell may carry data-k-v, the number behind its text. Dates sort as numbers, so a column of
 * dates carries data-k-words="date" and its orders are named for dates. The headings become buttons. On a
 * phone, where a wide table is drawn as lines and has no heading row, one select does the same job, and the
 * buttons leave the keyboard's path: a control nobody can see takes no focus. Whether the heading row is
 * drawn is read from the page, never from the window's width, so the rule can change in the stylesheet alone.
 */

export {};

type Kind = 'number' | 'text';
type Dir = 'ascending' | 'descending';

const WORDS: Record<Kind | 'date', Record<Dir, string>> = {
  number: { ascending: 'smallest first', descending: 'largest first' },
  text: { ascending: 'A to Z', descending: 'Z to A' },
  date: { ascending: 'earliest first', descending: 'latest first' },
};

/** What a cell sorts by. In a column of numbers a cell without a number sorts as empty, whatever its words. */
function valueOf(cell: HTMLTableCellElement | undefined, kind: Kind): string {
  if (!cell) return '';
  if (kind === 'number') {
    const v = cell.dataset['kV'];
    return v !== undefined && v.trim() !== '' && Number.isFinite(Number(v)) ? v : '';
  }
  return (cell.dataset['kV'] ?? cell.textContent ?? '').trim();
}

function enhance(table: HTMLTableElement, index: number): void {
  const body = table.tBodies[0];
  const headings = Array.from(table.tHead?.rows[0]?.cells ?? []);
  const figure = table.closest<HTMLElement>('.k-table');
  if (!body || !figure || headings.length === 0) return;
  const title = figure.querySelector('h3, caption')?.textContent?.trim() ?? 'the table';
  const columns = headings.map((th, column) => ({ th, column, kind: th.dataset['kSort'] as Kind | undefined, words: WORDS[th.dataset['kWords'] === 'date' ? 'date' : th.dataset['kSort'] === 'number' ? 'number' : 'text'], label: th.textContent?.trim() ?? '' })).filter((c) => c.kind === 'number' || c.kind === 'text');
  if (columns.length === 0) return;

  const status = document.createElement('p');
  status.className = 'visually-hidden';
  status.setAttribute('role', 'status');

  // The select, for a phone: every column in both directions.
  const field = document.createElement('div');
  field.className = 'k-field k-table-sort';
  const select = document.createElement('select');
  select.className = 'k-control';
  select.id = `${figure.id || `k-table-${index}`}-sort`;
  select.dataset['kControl'] = '';
  const label = document.createElement('label');
  label.htmlFor = select.id;
  label.textContent = 'Sort by';
  field.append(label, select);

  const sort = (column: number, kind: Kind, dir: Dir, say: boolean): void => {
    const sign = dir === 'ascending' ? 1 : -1;
    const rows = Array.from(body.rows).map((row, i) => ({ row, i, value: valueOf(row.cells[column], kind) }));
    rows.sort((a, b) => {
      // A row without a value goes last, whichever way the column runs.
      if (a.value === '' || b.value === '') return a.value === b.value ? a.i - b.i : a.value === '' ? 1 : -1;
      const order = kind === 'number' ? Number(a.value) - Number(b.value) : a.value.localeCompare(b.value, 'en', { sensitivity: 'base', numeric: true });
      return sign * order || a.i - b.i;
    });
    body.append(...rows.map((r) => r.row));
    for (const c of columns) c.th.setAttribute('aria-sort', c.column === column ? dir : 'none');
    select.value = `${column}:${dir}`;
    const by = columns.find((c) => c.column === column);
    if (say && by) status.textContent = `${title}: sorted by ${by.label}, ${by.words[dir]}.`;
  };

  for (const c of columns) {
    const kind = c.kind!;
    const first: Dir = kind === 'number' ? 'descending' : 'ascending';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'k-sort';
    button.dataset['kControl'] = '';
    const text = document.createElement('span');
    text.textContent = c.label;
    button.append(text);
    c.th.textContent = '';
    c.th.append(button);
    c.th.classList.add('has-sort');
    button.addEventListener('click', () => {
      const now = c.th.getAttribute('aria-sort');
      const next: Dir = now === 'none' || now === null ? first : now === 'ascending' ? 'descending' : 'ascending';
      sort(c.column, kind, next, true);
    });
    for (const dir of [first, first === 'ascending' ? 'descending' : 'ascending'] as Dir[]) {
      const option = document.createElement('option');
      option.value = `${c.column}:${dir}`;
      option.textContent = `${c.label}, ${c.words[dir]}`;
      select.append(option);
    }
  }
  const drawn = columns.find((c) => c.th.getAttribute('aria-sort') === 'ascending' || c.th.getAttribute('aria-sort') === 'descending');
  if (drawn) select.value = `${drawn.column}:${drawn.th.getAttribute('aria-sort')}`;
  select.addEventListener('change', () => {
    const [column, dir] = select.value.split(':') as [string, Dir];
    const c = columns.find((x) => x.column === Number(column));
    if (c) sort(c.column, c.kind!, dir, true);
  });

  table.before(field);
  table.after(status);
  table.dataset['kSortReady'] = '';

  // The stylesheet decides where the heading row is not drawn (it shrinks the row to a pixel). The figure's
  // box changes whenever that happens, by the window's width or by the table's own.
  const head = table.tHead!;
  const reach = (): void => {
    const box = head.getBoundingClientRect();
    const drawnRow = box.width > 1 && box.height > 1;
    for (const c of columns) {
      const button = c.th.querySelector('button');
      if (drawnRow) button?.removeAttribute('tabindex');
      else button?.setAttribute('tabindex', '-1');
    }
  };
  reach();
  new ResizeObserver(reach).observe(figure);
}

document.querySelectorAll<HTMLTableElement>('table[data-k-sortable]:not([data-k-sort-ready])').forEach(enhance);
