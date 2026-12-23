/**
 * Writes a Word file from a short list of blocks: headings, paragraphs, gaps, tables, one picture. A .docx is a zip of
 * small XML files, and this writes just the ones a plain document needs, with Word's own parts for each thing: heading
 * styles, table header rows that repeat, footnotes, numbered captions, page numbers. Nothing is sent anywhere.
 *
 * The parts and their order inside each element follow the Office Open XML standard (ECMA-376, transitional).
 */
import { storeZip } from '../../cleaner-copy/engine/zip.js';

/** A piece of a paragraph: plain text, a footnote with its text, or the number of a table or picture by its id. */
export type Piece = string | { note: string } | { see: string };
export interface Column {
  head: string;
  /** Share of the page's width. The shares of a table's columns are added up, so any scale will do. */
  wide: number;
  number?: boolean;
  /** Starts a second block of the same table: some room is left before it. */
  apart?: boolean;
}
export type Block =
  | { kind: 'title' | 'section' | 'heading' | 'item'; text: string; newPage?: boolean }
  | { kind: 'text'; pieces: readonly Piece[]; /** Keeps the paragraph on the page of the next one. */ withNext?: boolean }
  | { kind: 'gap' | 'source'; text: string }
  | {
      kind: 'table';
      id: string;
      /** A table without one has no number either, and stands under the heading or paragraph before it. */
      caption?: string;
      note?: string;
      about: string;
      columns: readonly Column[];
      rows: readonly (readonly string[])[];
      /** Narrower room inside the cells, for a table with many columns. */
      tight?: boolean;
    }
  | { kind: 'picture'; id: string; caption: string; note?: string; alt: string; png: Uint8Array };
export interface Doc {
  title: string;
  /** The document's date, as 2026-12-23. */
  date: string;
  blocks: readonly Block[];
}

const FONT = 'Times New Roman';
/** Twentieths of a point: letter paper with one-inch margins. */
const PAGE = { w: 12240, h: 15840, margin: 1440 };
const WIDTH = PAGE.w - 2 * PAGE.margin;
/** A table with up to this many rows is kept whole on one page. */
const SHORT = 14;
/** English Metric Units in an inch, and the most room a picture gets. */
const EMU = 914400;
const PICTURE = { w: 6.5, h: 3.9 };

/** Whether XML can hold a character: no half of a pair, no control mark, neither of the two code points it forbids. */
const holds = (ch: string): boolean => {
  const c = ch.codePointAt(0)!;
  return c >= 0x20 ? !(c >= 0xd800 && c <= 0xdfff) && c !== 0xfffe && c !== 0xffff : c === 0x09 || c === 0x0a || c === 0x0d;
};
/** Text made safe for XML. Characters XML cannot hold at all are left out. */
const safe = (s: string): string => Array.from(s).filter(holds).join('').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** A run of text, with the curly apostrophe Word types. */
const run = (text: string, props = ''): string => `<w:r>${props && `<w:rPr>${props}</w:rPr>`}<w:t xml:space="preserve">${safe(text.replace(/'/g, '’'))}</w:t></w:r>`;
const paragraph = (style: string, inside: string, props = ''): string => `<w:p><w:pPr><w:pStyle w:val="${style}"/>${props}</w:pPr>${inside}</w:p>`;
const field = (code: string, shown: string): string => `<w:fldSimple w:instr=" ${code} ">${run(shown)}</w:fldSimple>`;

/** The width and height a PNG says it has. */
export function pngSize(png: Uint8Array): { w: number; h: number } {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (png.length < 24 || signature.some((b, i) => png[i] !== b)) throw new Error('The map is not a PNG picture.');
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { w: view.getUint32(16), h: view.getUint32(20) };
}

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function styles(): string {
  const style = (id: string, name: string, based: string, ppr: string, rpr: string, more = ''): string =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="${based}"/>${more}<w:qFormat/><w:pPr>${ppr}</w:pPr>${rpr && `<w:rPr>${rpr}</w:rPr>`}</w:style>`;
  const next = '<w:next w:val="Normal"/>';
  const size = (half: number): string => `<w:sz w:val="${half}"/><w:szCs w:val="${half}"/>`;
  const edges = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((e) => `<w:${e} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`).join('');
  return `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONT}" w:eastAsia="${FONT}" w:hAnsi="${FONT}" w:cs="${FONT}"/>${size(24)}<w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>${[
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:widowControl/></w:pPr></w:style>',
    '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>',
    '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>',
    style('Title', 'Title', 'Normal', '<w:keepNext/><w:spacing w:after="60"/>', `<w:b/><w:bCs/>${size(32)}`, next),
    style('Heading1', 'heading 1', 'Normal', '<w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/>', `<w:b/><w:bCs/>${size(28)}`, next),
    style('Heading2', 'heading 2', 'Normal', '<w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="60"/><w:outlineLvl w:val="1"/>', `<w:b/><w:bCs/>${size(24)}`, next),
    style('Heading3', 'heading 3', 'Normal', '<w:keepNext/><w:keepLines/><w:spacing w:before="120" w:after="20"/><w:outlineLvl w:val="2"/>', `<w:i/><w:iCs/>${size(24)}`, next),
    style('Caption', 'caption', 'Normal', '<w:keepNext/><w:keepLines/><w:spacing w:before="120" w:after="60"/>', `<w:b/><w:bCs/>${size(22)}`, next),
    style('Gap', 'Gap', 'Normal', '<w:spacing w:after="80"/>', ''),
    style('Bibliography', 'Bibliography', 'Normal', '<w:keepLines/><w:ind w:left="360" w:hanging="360"/>', size(22)),
    style('TableText', 'Table Text', 'Normal', '<w:spacing w:before="20" w:after="20"/>', size(20)),
    style('TableNote', 'Table Note', 'Normal', '<w:spacing w:before="60" w:after="180"/>', size(20)),
    style('FootnoteText', 'footnote text', 'Normal', '<w:spacing w:after="0"/>', size(20)),
    style('Footer', 'footer', 'Normal', '<w:spacing w:after="0"/><w:jc w:val="center"/>', size(20)),
    '<w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:basedOn w:val="DefaultParagraphFont"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>',
    `<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders>${edges}</w:tblBorders></w:tblPr></w:style>`,
  ].join('')}</w:styles>`;
}

const mark = '<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteRef/></w:r>';
function footnotes(notes: readonly string[]): string {
  const line = (id: number, type: string, tag: string): string => `<w:footnote w:type="${type}" w:id="${id}"><w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:${tag}/></w:r></w:p></w:footnote>`;
  return `${HEAD}<w:footnotes ${NS}>${line(-1, 'separator', 'separator')}${line(0, 'continuationSeparator', 'continuationSeparator')}${notes
    .map((n, i) => `<w:footnote w:id="${i + 1}">${paragraph('FootnoteText', mark + run(` ${n}`))}</w:footnote>`)
    .join('')}</w:footnotes>`;
}

export function writeDocx(doc: Doc): Uint8Array {
  const notes: string[] = [];
  let bookmarks = 0;
  // The number each table and picture gets, in the order they stand, so a sentence can name one that comes later.
  const numbers = new Map<string, string>();
  let tables = 0, figures = 0;
  for (const b of doc.blocks) if (b.kind === 'table' && b.caption) numbers.set(b.id, `Table ${++tables}`);
    else if (b.kind === 'picture') numbers.set(b.id, `Figure ${++figures}`);

  const pieces = (list: readonly Piece[]): string =>
    list
      .map((p) => {
        if (typeof p === 'string') return run(p);
        if ('note' in p) return `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="${notes.push(p.note)}"/></w:r>`;
        const shown = numbers.get(p.see);
        if (!shown) throw new Error(`The draft names a table or picture it does not have: ${p.see}`);
        return field(`REF _Ref_${p.see} \\h`, shown);
      })
      .join('');
  const caption = (id: string, text: string, note: string | undefined): string => {
    const [label, n] = numbers.get(id)!.split(' ') as [string, string];
    const at = ++bookmarks;
    return paragraph('Caption', `<w:bookmarkStart w:id="${at}" w:name="_Ref_${id}"/>${run(`${label} `)}${field(`SEQ ${label} \\* ARABIC`, n)}<w:bookmarkEnd w:id="${at}"/>${pieces([`. ${text}`, ...(note ? [{ note }] : [])])}`);
  };

  const table = (b: Extract<Block, { kind: 'table' }>, noted: boolean): string => {
    const all = b.columns.reduce((sum, c) => sum + c.wide, 0);
    const widths = b.columns.map((c) => Math.floor((c.wide / all) * WIDTH));
    widths[0]! += WIDTH - widths.reduce((x, y) => x + y, 0);
    const cell = (text: string, i: number, head: boolean, keep: boolean): string =>
      `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/>${b.columns[i]!.apart ? '<w:tcMar><w:left w:w="260" w:type="dxa"/></w:tcMar>' : ''}${head ? '<w:vAlign w:val="bottom"/>' : ''}</w:tcPr>${paragraph('TableText', run(text, head ? '<w:b/><w:bCs/>' : ''), `${keep ? '<w:keepNext/>' : ''}${b.columns[i]!.number ? '<w:jc w:val="right"/>' : ''}`)}</w:tc>`;
    // The header row repeats on every page, no row is cut in two, a short table is kept whole on one page, and the last row stays with the note under it.
    const row = (cells: readonly string[], head: boolean, keep: boolean): string =>
      `<w:tr><w:trPr><w:cantSplit/>${head ? '<w:tblHeader/>' : ''}</w:trPr>${cells.map((t, i) => cell(t, i, head, keep)).join('')}</w:tr>`;
    const last = b.rows.length - 1;
    // A long table may break, but never with fewer than three rows on either side.
    const keeps = (i: number): boolean => (i === last ? noted : last < SHORT || i < 2 || i >= last - 2);
    const cells = b.tight ? '<w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar>' : '';
    return `${b.caption ? caption(b.id, b.caption, b.note) : ''}<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${WIDTH}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${cells}<w:tblLook w:val="0020" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/><w:tblCaption w:val="${safe(b.caption ?? b.about)}"/><w:tblDescription w:val="${safe(b.about)}"/></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${row(b.columns.map((c) => c.head), true, true)}${b.rows
      .map((r, i) => row(r, false, keeps(i)))
      .join('')}</w:tbl>`;
  };

  const media: Uint8Array[] = [];
  const picture = (b: Extract<Block, { kind: 'picture' }>): string => {
    const { w, h } = pngSize(b.png);
    const scale = Math.min(PICTURE.w / w, PICTURE.h / h);
    const [cx, cy] = [Math.round(w * scale * EMU), Math.round(h * scale * EMU)];
    const n = media.push(b.png);
    const name = `<%tag% id="${n}" name="Picture ${n}" descr="${safe(b.alt)}"/>`;
    const a = 'http://schemas.openxmlformats.org/drawingml/2006';
    const drawing = `<w:drawing><wp:inline xmlns:wp="${a}/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/>${name.replace('%tag%', 'wp:docPr')}<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${a}/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${a}/main"><a:graphicData uri="${a}/picture"><pic:pic xmlns:pic="${a}/picture"><pic:nvPicPr>${name.replace('%tag%', 'pic:cNvPr')}<pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdPicture${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
    return `${caption(b.id, b.caption, b.note)}${paragraph('Normal', `<w:r>${drawing}</w:r>`)}`;
  };

  const STYLE = { title: 'Title', section: 'Heading1', heading: 'Heading2', item: 'Heading3' } as const;
  const body = doc.blocks
    .map((b, i) => {
      switch (b.kind) {
        case 'text':
          // The paragraph right under a table is set as its note, close to it.
          return paragraph(doc.blocks[i - 1]?.kind === 'table' ? 'TableNote' : 'Normal', pieces(b.pieces), b.withNext ? '<w:keepNext/>' : '');
        case 'gap':
          return paragraph('Gap', run(`[Your clinic: ${b.text}]`, '<w:highlight w:val="yellow"/>'), doc.blocks[i - 1]?.kind === 'table' ? '<w:spacing w:before="140" w:after="80"/>' : '');
        case 'source':
          return paragraph('Bibliography', run(b.text));
        case 'table':
          return table(b, doc.blocks[i + 1]?.kind === 'text');
        case 'picture':
          return picture(b);
        default:
          return paragraph(STYLE[b.kind], run(b.text), b.newPage ? '<w:pageBreakBefore/>' : '');
      }
    })
    .join('');

  const document = `${HEAD}<w:document ${NS}><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="${PAGE.w}" w:h="${PAGE.h}"/><w:pgMar w:top="${PAGE.margin}" w:right="${PAGE.margin}" w:bottom="${PAGE.margin}" w:left="${PAGE.margin}" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const ooxml = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
  const part = (name: string, type: string): string => `<Override PartName="/${name}" ContentType="${type}"/>`;
  const rel = (id: string, type: string, target: string): string => `<Relationship Id="${id}" Type="${type}" Target="${target}"/>`;
  const rels = (list: string[]): string => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.join('')}</Relationships>`;
  const stamp = `<dcterms:%tag% xsi:type="dcterms:W3CDTF">${doc.date}T00:00:00Z</dcterms:%tag%>`;
  return storeZip([
    {
      name: '[Content_Types].xml',
      text: `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${[
        part('word/document.xml', `${ooxml}.document.main+xml`),
        part('word/styles.xml', `${ooxml}.styles+xml`),
        part('word/settings.xml', `${ooxml}.settings+xml`),
        part('word/footnotes.xml', `${ooxml}.footnotes+xml`),
        part('word/footer1.xml', `${ooxml}.footer+xml`),
        part('docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml'),
        part('docProps/app.xml', 'application/vnd.openxmlformats-officedocument.extended-properties+xml'),
      ].join('')}</Types>`,
    },
    {
      name: '_rels/.rels',
      text: rels([
        rel('rId1', `${REL}/officeDocument`, 'word/document.xml'),
        rel('rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'),
        rel('rId3', `${REL}/extended-properties`, 'docProps/app.xml'),
      ]),
    },
    {
      name: 'docProps/core.xml',
      text: `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${safe(doc.title)}</dc:title><dc:creator>ClinX</dc:creator>${stamp.replaceAll('%tag%', 'created')}${stamp.replaceAll('%tag%', 'modified')}<dc:language>en-US</dc:language></cp:coreProperties>`,
    },
    { name: 'docProps/app.xml', text: `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>ClinX</Application></Properties>` },
    { name: 'word/document.xml', text: document },
    { name: 'word/styles.xml', text: styles() },
    {
      name: 'word/settings.xml',
      text: `${HEAD}<w:settings ${NS}><w:zoom w:percent="100"/><w:defaultTabStop w:val="720"/><w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><w:themeFontLang w:val="en-US"/></w:settings>`,
    },
    { name: 'word/footnotes.xml', text: footnotes(notes) },
    { name: 'word/footer1.xml', text: `${HEAD}<w:ftr ${NS}>${paragraph('Footer', field('PAGE', '1'))}</w:ftr>` },
    {
      name: 'word/_rels/document.xml.rels',
      text: rels([
        rel('rIdStyles', `${REL}/styles`, 'styles.xml'),
        rel('rIdSettings', `${REL}/settings`, 'settings.xml'),
        rel('rIdFootnotes', `${REL}/footnotes`, 'footnotes.xml'),
        rel('rIdFooter', `${REL}/footer`, 'footer1.xml'),
        ...media.map((_, i) => rel(`rIdPicture${i + 1}`, `${REL}/image`, `media/map${i + 1}.png`)),
      ]),
    },
    ...media.map((data, i) => ({ name: `word/media/map${i + 1}.png`, data })),
  ]);
}
