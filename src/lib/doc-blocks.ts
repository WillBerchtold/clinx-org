/**
 * An outside document as blocks, for the kit part that draws each block itself (KDoc): the dataset's
 * own markdown files (METHODS.md, DATA_DICTIONARY.md). It reads what they use: headings, paragraphs,
 * bullet lists and tables; bold, code and links inside a line (a link to a web address, written
 * [text](https://…) or <https://…>, is drawn as a link, an autolink keeping its angle brackets as the
 * document shows them; any other link is written as its text).
 * The text of a block is kept as the document wrote it. The pages that are not on the kit yet draw
 * the same files with src/lib/markdown.ts; this file takes over as they move.
 */
import { escapeXml, plainText, slugify } from './markdown';

// A web address as escaped text: http or https, up to a space, a quote or an angle bracket.
const WEB = 'https?://(?:(?!&gt;|&lt;|&quot;)[^\\s<>"])+';
// In [text](address) the address ends at the first ")", so a link inside parentheses keeps the closing one as text.
const LINK = new RegExp(`\\[([^\\]]+)\\]\\((https?://(?:(?!&gt;|&lt;|&quot;)[^\\s<>"()])+)\\)`, 'g');
const AUTOLINK = new RegExp(`&lt;(${WEB})&gt;`, 'g');

/** One line's marks as HTML. All text is escaped first, so a link's address is escaped as its href. */
export function inlineHtml(text: string): string {
  // Code spans first, and nothing inside one is read as a mark, so a tag never crosses another.
  return escapeXml(text)
    .split(/(`[^`]+`)/)
    .map((part) =>
      /^`[^`]+`$/.test(part)
        ? `<code>${part.slice(1, -1)}</code>`
        : part
            // A link to a web address ([text](https://…)) and an autolink (<https://…>) are drawn as links, the
            // autolink's angle brackets kept as the document shows them; any other link is written as its text.
            .replace(LINK, '<a href="$2">$1</a>')
            .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
            .replace(AUTOLINK, '&lt;<a href="$1">$1</a>&gt;')
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>'),
    )
    .join('');
}

function splitRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells: string[] = [];
  let cell = '';
  let inCode = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i]!;
    if (ch === '`') inCode = !inCode;
    if (ch === '|' && !inCode && trimmed[i - 1] !== '\\') {
      cells.push(cell.trim());
      cell = '';
    } else cell += ch;
  }
  cells.push(cell.trim());
  return cells;
}

const isTableRule = (line: string): boolean => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line);

/** One block of a section of a document, in the document's order. Text is kept as the document wrote it (markdown). */
export type Block =
  | { kind: 'p'; text: string }
  | { kind: 'h3'; id: string; text: string }
  | { kind: 'list'; items: string[] }
  /** `caption` says what the table is, from the heading it stands under and the line that leads into it. */
  | { kind: 'table'; caption: string; head: string[]; rows: string[][] };

/** A section of a document as its blocks, for a part that draws each block itself (KDoc). */
export interface BlockSection {
  id: string;
  title: string;
  blocks: Block[];
}

/** Splits the document at its `##` headings. Text before the first `##` is returned as a section with an empty title. */
export function parseSections(markdown: string): BlockSection[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const sections: BlockSection[] = [];
  let current: { title: string; blocks: Block[] } = { title: '', blocks: [] };
  let heading = '';
  let lastParagraph = '';
  let i = 0;

  const flush = (): void => {
    if (current.title !== '' || current.blocks.length > 0) sections.push({ id: slugify(current.title), title: current.title, blocks: current.blocks });
  };

  while (i < lines.length) {
    const line = lines[i]!;
    if (line.trim() === '') {
      i++;
    } else if (/^# /.test(line)) {
      i++; // the document's own title
    } else if (/^## /.test(line)) {
      flush();
      heading = line.slice(3).trim();
      current = { title: heading, blocks: [] };
      lastParagraph = '';
      i++;
    } else if (/^### /.test(line)) {
      const text = line.slice(4).trim();
      current.blocks.push({ kind: 'h3', id: slugify(text), text });
      i++;
    } else if (/^\s*\|/.test(line) && i + 1 < lines.length && isTableRule(lines[i + 1]!)) {
      const rows: string[] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i]!)) rows.push(lines[i++]!);
      const short = lastParagraph !== '' && plainText(lastParagraph).length <= 100;
      const caption = short ? `${plainText(heading)}: ${plainText(lastParagraph).replace(/[.:]$/, '')}` : plainText(heading);
      current.blocks.push({ kind: 'table', caption, head: splitRow(rows[0]!), rows: rows.slice(2).map(splitRow) });
    } else if (/^\s*[-*] /.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*] /.test(lines[i]!)) {
        let item = lines[i]!.replace(/^\s*[-*] /, '');
        i++;
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]!)) item += ' ' + lines[i++]!.trim();
        items.push(item);
      }
      current.blocks.push({ kind: 'list', items });
      lastParagraph = '';
    } else {
      const paragraph: string[] = [lines[i++]!.trim()];
      while (i < lines.length && lines[i]!.trim() !== '' && !/^(#{1,3} |\s*\||\s*[-*] )/.test(lines[i]!)) paragraph.push(lines[i++]!.trim());
      lastParagraph = paragraph.join(' ');
      current.blocks.push({ kind: 'p', text: lastParagraph });
    }
  }
  flush();
  return sections;
}
