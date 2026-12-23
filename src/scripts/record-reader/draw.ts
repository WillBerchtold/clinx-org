// Draws the sender's text from the plain tree the worker made of it. Every element made here is one of a
// short list, every word goes in as text, and nothing from the file becomes an address, a style or a
// script. What the page adds itself (a mark, a note's number) stands in an element marked `data-rr-own`,
// so the second reading can leave it out when it holds the page against the file.
import type { Kind, Mark, Piece } from './engine/narrative';
import { type Child, el, icon } from './ui';

const TAGS: Partial<Record<Kind, keyof HTMLElementTagNameMap>> = {
  block: 'div',
  words: 'span',
  para: 'p',
  sub: 'sub',
  sup: 'sup',
  bullets: 'ul',
  numbers: 'ol',
  item: 'li',
  table: 'table',
  thead: 'thead',
  tbody: 'tbody',
  tfoot: 'tfoot',
  tr: 'tr',
  th: 'th',
  td: 'td',
  caption: 'caption',
  label: 'strong',
  note: 'span',
  noteref: 'span',
  media: 'span',
  link: 'span',
  odd: 'span',
};
const DIRECTED = new Set<Kind>(['para', 'item', 'th', 'td', 'caption', 'label']);
const BLOCKS = new Set<Kind>(['block', 'para', 'bullets', 'numbers', 'item', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'odd']);

export const own = (cls: string, ...children: Child[]): HTMLElement => el('span', { class: cls, 'data-rr-own': true }, ...children);

export function markLine(mark: Mark): HTMLElement {
  return own(`rr-mark is-${mark.kind}`, icon('flag', 14), el('span', {}, mark.words));
}

/** A word with a hyphen or a slash in it: 01-04-2012, mg/dL. A browser breaks lines there, and "non-" can part from "reactive". */
const WHOLE = /(?<!\S)\S+[-/]\S+/g;

/** Words as the sender typed them. Line breaks inside them are kept: some systems write a whole note that way. */
function words(text: string): Child {
  const flat = text.replace(/^\s+/, ' ').replace(/\s+$/, ' ');
  if (flat.trim() === '') return text === '' ? null : ' ';
  const parts: (Node | string)[] = [];
  let from = 0;
  for (const { 0: one, index } of flat.matchAll(WHOLE)) {
    if (one.length > 20) continue;
    parts.push(flat.slice(from, index), el('span', { class: 'rr-whole' }, one));
    from = index + one.length;
  }
  parts.push(flat.slice(from));
  if (flat.includes('\n')) return el('span', { class: 'rr-lines' }, ...parts);
  const all = document.createDocumentFragment();
  all.append(...parts.filter((part) => part !== ''));
  return all;
}

const holds = (piece: Piece, test: (kid: Piece) => boolean): boolean => piece.k.some((kid) => typeof kid !== 'string' && (test(kid) || holds(kid, test)));

/** How many columns a table has: its widest row. */
function columns(piece: Piece): number {
  let most = 1;
  for (const kid of piece.k) {
    if (typeof kid === 'string') continue;
    most = Math.max(most, kid.t === 'tr' ? kid.k.reduce((n, cell) => n + (typeof cell === 'string' ? 0 : (cell.cols ?? 1)), 0) : ['thead', 'tbody', 'tfoot'].includes(kid.t) ? columns(kid) : 1);
  }
  return most;
}

/** What a piece stands in: the section's name, for a label, and what its table is like. */
interface Around {
  name: string;
  /** Cells of the table run over several rows. */
  spans: boolean;
  head: boolean;
  columns: number;
}

export function drawPiece(piece: Piece, around: Around): Node {
  if (piece.t === 'br') return el('br');
  const inside = piece.t === 'para' && holds(piece, (kid) => BLOCKS.has(kid.t));
  const block = piece.t === 'odd' && holds(piece, (kid) => BLOCKS.has(kid.t));
  const style = piece.s ?? '';
  const crossed = style.includes('-');
  const struck = style.includes('x');
  const tag = inside || block ? 'div' : crossed && piece.t === 'words' ? 'del' : style.includes('+') && piece.t === 'words' ? 'ins' : (TAGS[piece.t] ?? 'span');
  const classes = [
    piece.t === 'para' ? 'rr-para' : '',
    piece.t === 'label' ? 'rr-label' : '',
    piece.t === 'note' ? 'rr-note' : '',
    style.includes('b') ? 'rr-b' : '',
    style.includes('i') ? 'rr-i' : '',
    style.includes('u') ? 'rr-u' : '',
    style.includes('m') ? 'rr-m' : '',
    style.includes('a') ? 'rr-alert' : '',
    crossed || struck ? 'rr-del' : '',
  ].filter(Boolean);
  const node = el(tag, {
    class: classes.join(' ') || undefined,
    scope: piece.t === 'th' && around.head ? 'col' : undefined,
    colspan: piece.cols ? String(piece.cols) : undefined,
    rowspan: piece.rows ? String(piece.rows) : undefined,
    // The direction follows the first letter, so a line in Arabic or Hebrew is not set backwards.
    dir: DIRECTED.has(piece.t) ? 'auto' : undefined,
    type: piece.count,
  });
  const within: Around = piece.t === 'table' ? { ...around, spans: holds(piece, (kid) => (kid.rows ?? 1) > 1), columns: columns(piece) } : piece.t === 'thead' ? { ...around, head: true } : around;
  if (piece.t === 'note') node.append(own('rr-note-name', piece.n ? `Note ${piece.n}: ` : 'Note: '));
  let waiting: Node | null = null;
  for (const kid of piece.k) {
    const drawn = typeof kid === 'string' ? words(kid) : drawPiece(kid, within);
    // Where a link led is said after the bracket or full stop that closes it.
    const close = waiting && typeof kid === 'string' ? (/^[)\].,;:]+/.exec(kid)?.[0] ?? '') : '';
    if (waiting) {
      node.append(close, waiting);
      waiting = null;
    }
    if (close !== '') node.append(words((kid as string).slice(close.length)) || '');
    else if (drawn) node.append(drawn);
    if (typeof kid !== 'string' && kid.to) waiting = own('rr-aside', ` (the sender’s link goes to ${kid.to})`);
    // A mark on a row stands under it, across the table. Where cells run over several rows a new row would
    // push them aside, so there it stands in the row's first cell.
    if (typeof kid !== 'string' && kid.t === 'tr' && kid.marks?.length && !within.spans) node.append(el('tr', { class: 'rr-mark-row', 'data-rr-own': true }, el('td', { colspan: String(within.columns) }, ...kid.marks.map(markLine))));
  }
  if (waiting) node.append(waiting);
  if (piece.t === 'noteref') node.append(own('rr-aside', piece.n ? ` (see note ${piece.n})` : ' (points to a note that is not in the file)'));
  if (piece.t === 'media') node.append(own('rr-aside', piece.of?.length && piece.of.every((n) => n > 0) ? ` (see attachment ${piece.of.join(' and ')}, at the end of the record)` : ' (points to a picture or file that is not in this record)'));
  if (crossed) node.append(own('rr-aside', ' (marked by the sender as deleted)'));
  if (struck) node.append(own('rr-aside', ' (crossed out by the sender)'));
  if (style.includes('+')) node.append(own('rr-aside', ' (marked by the sender as added)'));
  if (piece.marks?.length && (piece.t !== 'tr' || around.spans)) (piece.t === 'tr' ? (node.querySelector(':scope > th, :scope > td') ?? node) : node).append(...piece.marks.map(markLine));
  if (piece.t !== 'table') return node;
  // A wide table scrolls inside its own frame, and the keyboard can reach that frame. The line above it
  // stands there only while it is true: see watchTables.
  const line = el('p', { class: 'rr-wide', id: `rr-wide-${++frames}`, 'data-rr-own': true, hidden: true }, 'This table is wider than the page. Scroll it sideways to see every column.');
  return el('div', { class: 'rr-framed' }, line, el('div', { class: 'rr-table-box' }, el('div', { class: 'rr-table', tabindex: '0', role: 'group', 'aria-label': `Table in ${around.name}`, 'data-line': line.id }, node)));
}
let frames = 0;

let watch: ResizeObserver | null = null;
/**
 * Says above a table that it is wider than its frame, and shades the side where more of it follows. The
 * browser calls this after each change of size and before it paints, so nothing jumps.
 */
export function watchTables(root: Element): void {
  watch?.disconnect();
  const tell = (frame: HTMLElement): void => {
    const more = frame.scrollWidth - frame.clientWidth;
    const line = frame.dataset['line']!;
    document.getElementById(line)?.toggleAttribute('hidden', more <= 1);
    // Somebody who comes to the table by keyboard hears the line too.
    if (more > 1) frame.setAttribute('aria-describedby', line);
    else frame.removeAttribute('aria-describedby');
    frame.parentElement!.classList.toggle('is-more', more - Math.abs(frame.scrollLeft) > 1);
  };
  watch = new ResizeObserver((changes) => changes.forEach(({ target }) => tell(target.closest<HTMLElement>('.rr-table')!)));
  for (const frame of root.querySelectorAll<HTMLElement>('.rr-table')) {
    watch.observe(frame);
    watch.observe(frame.firstElementChild!);
    frame.addEventListener('scroll', () => tell(frame), { passive: true });
  }
}

export const drawText = (piece: Piece, name: string): Node => drawPiece(piece, { name, spans: false, head: false, columns: 1 });
