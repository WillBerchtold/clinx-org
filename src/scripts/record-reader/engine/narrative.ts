// The readable text of a section: what the sender wrote for a person and signed. HL7 gives the rules a
// receiver follows when it shows this text (hl7.org/cda/stds/core/narrative.html): line breaks, raised
// and lowered letters, footnotes, captions, words marked as deleted, and attachments named where they
// belong. This turns the text into a plain tree the page can draw. A tag that is not on the list below
// loses its layout and keeps its words. No address, script, style or event of the file is carried over.
import { type El, attr, tidy, wordsIn } from './xml';

/** What the codes of an entry say about one line of the text. */
export interface Mark {
  kind: 'not' | 'error' | 'state' | 'flag';
  words: string;
}

export type Kind = 'block' | 'words' | 'para' | 'br' | 'sub' | 'sup' | 'bullets' | 'numbers' | 'item' | 'table' | 'thead' | 'tbody' | 'tfoot' | 'tr' | 'th' | 'td' | 'caption' | 'label' | 'note' | 'noteref' | 'media' | 'link' | 'odd';
export type Bit = string | Piece;
export interface Piece {
  t: Kind;
  k: Bit[];
  /** b bold, i italic, u underlined, m typewriter, x crossed out, a marked as an alert by the sender, + added, - deleted since the last version. */
  s?: string;
  cols?: number;
  rows?: number;
  /** How a numbered list counts: 1, a, A, i, I. */
  count?: string;
  /** The number of a footnote, or of the one referred to; 0 when it is not in the file. */
  n?: number;
  /** Where a link led. It is shown as words and never as a link. */
  to?: string;
  /** Attachments named here, by their number in the record. */
  of?: number[];
  marks?: Mark[];
}

export interface Told {
  piece: Piece;
  tables: number;
  /** Rows of tables, without the rows of headings. */
  rows: number;
  items: number;
  /** Tables with headings and not one row under them. */
  bare: number;
  /** Tags that are not part of HL7's list for this text. */
  odd: string[];
  deleted: number;
  /** Words with a style that is not drawn. */
  plain: number;
}

/** What is shared by all the sections of one record. */
export interface Shared {
  /** Every ID in the readable text, with its element. */
  ids: Map<string, El>;
  /** What was drawn for each of those elements. */
  pieces: Map<El, Piece>;
  notes: number;
  /** The attachments by the ID the text calls them by. */
  media: Map<string, number>;
  /** The day the record was made, as the file writes it, or an empty string. */
  made: string;
  /** References to a footnote, filled in when every section has been read. */
  waiting: { piece: Piece; id: string }[];
}

const KINDS: Record<string, Kind> = {
  text: 'block',
  content: 'words',
  paragraph: 'para',
  br: 'br',
  sub: 'sub',
  sup: 'sup',
  item: 'item',
  table: 'table',
  thead: 'thead',
  tbody: 'tbody',
  tfoot: 'tfoot',
  tr: 'tr',
  th: 'th',
  td: 'td',
  footnote: 'note',
  footnoteRef: 'noteref',
  linkHtml: 'link',
};
/** They hold widths and no words. */
const SILENT = new Set(['col', 'colgroup']);
const COUNTS: Record<string, string> = { Arabic: '1', LittleAlpha: 'a', BigAlpha: 'A', LittleRoman: 'i', BigRoman: 'I' };

const cells = (el: El, name: string): number => {
  const value = Number(attr(el, name));
  return Number.isInteger(value) && value > 1 ? Math.min(value, 200) : 1;
};

/** Styles of the standard that say how lines and lists look, and nothing about the words. */
const LAYOUT = /^(|normal|[lr]rule|toprule|botrule|disc|circle|square|arabic|(little|big)(alpha|roman)|first|xlabel|xheader)$/i;
const DRAWN: readonly (readonly [RegExp, string])[] = [[/^(bold|emphasis$)/i, 'b'], [/italics?$/i, 'i'], [/^underline$/i, 'u'], [/^x?(monospace|pre)$/i, 'm'], [/strike|line-?through/i, 'x'], [/abnormal|alert|critical/i, 'a']];

function styles(el: El, told: Told): string {
  let out = '';
  for (const word of (attr(el, 'styleCode') ?? '').split(/\s+/)) {
    const drawn = DRAWN.filter(([test]) => test.test(word)).map(([, sign]) => sign).join('');
    if (drawn === '' && !LAYOUT.test(word)) told.plain++;
    out += drawn;
  }
  const revised = attr(el, 'revised');
  if (revised === 'insert') out += '+';
  if (revised === 'delete') out += '-';
  return out;
}

export const idOf = (el: El): string | null => attr(el, 'ID') ?? attr(el, 'id');

export function readNarrative(text: El, shared: Shared): Told {
  const told: Told = { piece: { t: 'block', k: [] }, tables: 0, rows: 0, items: 0, bare: 0, odd: [], deleted: 0, plain: 0 };

  const make = (el: El, inTable: boolean): Piece => {
    const known = el.ns === text.ns;
    let kind: Kind = (known ? KINDS[el.name] : undefined) ?? 'odd';
    const piece: Piece = { t: kind, k: [] };
    if (known && el.name === 'list') {
      kind = (attr(el, 'listType') ?? '').toLowerCase() === 'ordered' ? 'numbers' : 'bullets';
      const count = (attr(el, 'styleCode') ?? '').split(/\s+/).map((word) => COUNTS[word]).find(Boolean);
      if (kind === 'numbers' && count) piece.count = count;
    } else if (known && el.name === 'caption') kind = inTable && el.up?.name === 'table' ? 'caption' : 'label';
    else if (known && el.name === 'renderMultiMedia') {
      kind = 'media';
      piece.of = (attr(el, 'referencedObject') ?? '').split(/\s+/).filter(Boolean).map((id) => shared.media.get(id) ?? 0);
    } else if (kind === 'odd' && !told.odd.includes(el.name)) told.odd.push(el.name);
    piece.t = kind;

    if (kind === 'table') told.tables++;
    else if (kind === 'tr' && el.up?.name !== 'thead') told.rows++;
    else if (kind === 'item') told.items++;
    else if (kind === 'note') piece.n = ++shared.notes;
    else if (kind === 'noteref') shared.waiting.push({ piece, id: attr(el, 'IDREF') ?? '' });
    else if (kind === 'link') {
      const to = tidy(attr(el, 'href') ?? '');
      if (to !== '' && !to.startsWith('#') && !wordsIn(el).includes(to)) piece.to = to.slice(0, 2000);
    } else if (kind === 'td' || kind === 'th') {
      const [cols, rows] = [cells(el, 'colspan'), cells(el, 'rowspan')];
      if (cols > 1) piece.cols = cols;
      if (rows > 1) piece.rows = rows;
    }
    const style = styles(el, told);
    if (style !== '') piece.s = style;
    if (style.includes('-')) told.deleted++;

    const id = idOf(el);
    if (id !== null && !shared.ids.has(id)) {
      shared.ids.set(id, el);
      shared.pieces.set(el, piece);
    }
    for (const kid of el.kids) {
      if (typeof kid === 'string') piece.k.push(kid);
      else if (!(kid.ns === text.ns && SILENT.has(kid.name) && tidy(wordsIn(kid)) === '')) piece.k.push(make(kid, inTable || kind === 'table'));
    }
    if (kind === 'table') {
      const inside = (part: Piece, rows: Piece[]): Piece[] => {
        for (const kid of part.k) if (typeof kid !== 'string' && kid.t !== 'table') (kid.t === 'tr' ? rows.push(kid) : inside(kid, rows));
        return rows;
      };
      const heads = piece.k.filter((kid): kid is Piece => typeof kid !== 'string' && kid.t === 'thead');
      const rows = inside(piece, []);
      if (heads.length > 0 && rows.length > 0 && rows.length === heads.flatMap((head) => inside(head, [])).length) told.bare++;
    }
    return piece;
  };

  told.piece = make(text, false);
  return told;
}

/** The row, the item or the paragraph a piece of text stands in: what a reader takes in as one line. */
export function lineOf(el: El, stop: El): El {
  for (let up: El | null = el; up && up !== stop; up = up.up) if (['tr', 'item', 'paragraph'].includes(up.name)) return up;
  return el;
}
