// Small helpers for drawing the page. Text goes in as text, never as markup.
export type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | boolean | undefined>;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    node.setAttribute(name, value === true ? '' : value);
  }
  for (const child of children) if (child !== null && child !== undefined && child !== false) node.append(child);
  return node;
}

const SVG = 'http://www.w3.org/2000/svg';
export function icon(name: string, size = 18): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `#pp-i-${name}`);
  svg.append(use);
  return svg;
}

export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as T;
}

export interface TableColumn {
  label: string;
  /** Left out, the column holds figures. */
  words?: boolean;
}
/** A cell, with the small lines under it. */
export type TableCell = string | { text: string; sub?: string | readonly string[] | undefined };

/** The kit's table, drawn here because its rows come from the person's file. The first cell of a row is its name. */
export function table(id: string, title: string, point: string | null, columns: readonly TableColumn[], rows: readonly (readonly TableCell[])[], after: Child = null): HTMLElement {
  const [name, ...values] = columns;
  // A column of figures is as wide as the kit's narrow one, or as its usual one when an amount runs to the millions.
  const long = rows.some((row) => row.some((cell, i) => i > 0 && !values[i - 1]!.words && (typeof cell === 'string' ? cell : cell.text).length > 11));
  // The tool's surface is 60rem wide, and a table has to need less than that to be drawn as one.
  const need = Math.min(57.5, Math.max(35, Math.ceil((9 + values.reduce((sum, column) => sum + (column.words ? 10 : long ? 8.5 : 6.5), 0)) / 2.5) * 2.5));
  const full = (cell: TableCell): Child[] => (typeof cell === 'string' ? [cell] : [cell.text, ...[cell.sub ?? []].flat().filter((line) => line !== '').map((line) => el('span', { class: 'k-sub' }, line))]);
  return el(
    'figure',
    { class: `k-table k-noted is-stack${long ? '' : ' cols-narrow'}${need > 35 ? ` need-${String(need).replace('.', '-')}` : ''}`, id, 'data-k-part': 'table' },
    el(
      'div',
      { class: 'k-block' },
      // Without a point the table stands in a fold, and the fold already shows its name.
      point === null ? null : el('figcaption', { class: 'k-table-head k-block' }, el('h3', { id: `${id}-h` }, title), el('p', { class: 'k-point' }, point)),
      el(
        'div',
        { class: 'k-table-fit' },
        el(
          'table',
          {},
          el('caption', { class: 'visually-hidden' }, title),
          el('colgroup', {}, el('col'), ...values.map((column) => el('col', { class: column.words ? 'k-col-short' : 'k-col-num' }))),
          el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, name!.label), ...values.map((column) => el('th', { scope: 'col', class: column.words ? undefined : 'k-num' }, column.label)))),
          el(
            'tbody',
            {},
            ...rows.map(([first, ...cells]) =>
              el(
                'tr',
                {},
                el('th', { scope: 'row' }, ...full(first!)),
                ...cells.map((cell, i) => el('td', { class: values[i]!.words ? undefined : 'k-num', 'data-label': values[i]!.label }, el('span', {}, ...full(cell)))),
              ),
            ),
          ),
        ),
      ),
    ),
    after,
  );
}

export function fold(title: string, open: boolean, ...body: Child[]): HTMLDetailsElement {
  return el('details', { class: 'k-tool-fold', open }, el('summary', {}, el('span', {}, title)), el('div', { class: 'k-tool-fold-body' }, ...body));
}

/** The shared small table inside a fold: words, then figures, or words in every column. */
export function smallTable(caption: string, headings: readonly string[], rows: readonly (readonly string[])[], words = false): HTMLElement {
  const side = (i: number): string | undefined => (i && !words ? 'is-num' : undefined);
  return el(
    'table',
    { class: 'k-tool-table' },
    el('caption', { class: 'visually-hidden' }, caption),
    el('thead', {}, el('tr', {}, ...headings.map((heading, i) => el('th', { scope: 'col', class: side(i) }, heading)))),
    el('tbody', {}, ...rows.map((row) => el('tr', {}, ...row.map((cell, i) => el(i ? 'td' : 'th', i ? { class: side(i) } : { scope: 'row', class: 'pp-row-name' }, cell))))),
  );
}
