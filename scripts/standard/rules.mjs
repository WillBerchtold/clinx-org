// The rules of the design standard that can be read off text alone (STANDARD.md, "Automatic checks").
// scripts/check-standard.mjs applies them to the kit's stylesheets and to the built pages;
// tests/standard.test.ts holds each one to an example.

/** The page types. Must match PAGE_TYPES in src/lib/kit.ts. */
export const PAGE_TYPES = ['story', 'hub', 'report', 'record', 'directory', 'tool'];

/** The spacing scale in px (--s1 to --s8 in src/styles/tokens.css) and the corner radii (--r-xs to --r-lg). */
export const SPACING_PX = [0, 4, 8, 12, 16, 24, 32, 56, 80];
export const RADII_PX = [0, 4, 6, 8, 10];
/** The one height of a control, in px (--control). */
export const CONTROL_PX = 44;

const SPACING_PROPS = /^(margin|padding|gap|row-gap|column-gap|margin-(top|right|bottom|left|block|inline)(-start|-end)?|padding-(top|right|bottom|left|block|inline)(-start|-end)?)$/;
const RADIUS_PROPS = /^border(-(top|bottom|start|end)-(left|right|start|end))?-radius$/;
const RAW_LENGTH = /(?<![\w.-])-?(?:\d*\.)?\d+(?:px|rem|em|ch|vh|vw)\b/g;
const RAW_COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|color)\(/gi;

/** Every declaration of a stylesheet as { selector, property, value, line }. Comments are dropped. */
export function declarationsOf(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const out = [];
  const stack = [];
  let start = 0;
  let line = 1;
  let startLine = 1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\n') line += 1;
    if (c === '{') {
      stack.push(text.slice(start, i).trim());
      start = i + 1;
      startLine = line;
    } else if (c === '}' || c === ';') {
      const part = text.slice(start, i);
      const colon = part.indexOf(':');
      const selector = stack[stack.length - 1] ?? '';
      if (colon > 0 && !selector.startsWith('@')) {
        const property = part.slice(0, colon).trim().toLowerCase();
        if (/^[a-z-]+$/.test(property)) out.push({ selector, property, value: part.slice(colon + 1).trim(), line: startLine + (part.match(/\n(?=\s*\S)/g) ?? []).length });
      } else if (colon > 0 && selector.startsWith('@')) {
        // A declaration straight inside an at-rule (rare); keep it under the at-rule's name.
        const property = part.slice(0, colon).trim().toLowerCase();
        if (/^[a-z-]+$/.test(property)) out.push({ selector, property, value: part.slice(colon + 1).trim(), line: startLine });
      }
      if (c === '}') stack.pop();
      start = i + 1;
      startLine = line;
    }
  }
  return out;
}

/**
 * What a kit stylesheet may not hold: a spacing or a radius that is not a token, and a colour that is
 * not a token. Returns one sentence for each fault.
 */
export function tokenProblems(css, file) {
  const problems = [];
  for (const d of declarationsOf(css)) {
    if (d.property.startsWith('--')) continue;
    const where = `${file}:${d.line} ${d.selector} { ${d.property}: ${d.value} }`;
    const bare = d.value.replace(/var\([^()]*\)/g, 'VAR');
    if (SPACING_PROPS.test(d.property)) {
      const raw = (bare.match(RAW_LENGTH) ?? []).filter((v) => parseFloat(v) !== 0);
      if (raw.length > 0) problems.push(`${where}: spacing must come from the scale (--s1 to --s8), not ${raw.join(', ')}`);
    }
    if (RADIUS_PROPS.test(d.property)) {
      const raw = (bare.match(RAW_LENGTH) ?? []).filter((v) => parseFloat(v) !== 0);
      if (raw.length > 0 || /%/.test(bare)) problems.push(`${where}: a corner radius must be one of --r-xs, --r-sm, --r-md, --r-lg`);
    }
    const colours = d.value.match(RAW_COLOUR);
    if (colours) problems.push(`${where}: a colour must be a token, not ${colours[0]}`);
  }
  return problems;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decode = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()] ?? m));

/** The text of a piece of HTML: scripts, styles and drawings dropped, tags turned into breaks. */
export function textOf(html) {
  return decode(
    html
      .replace(/<(script|style|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, '\n'),
  )
    .replace(/[ \t\r]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

/** The part of a built page inside <main>. */
export function mainOf(html) {
  const m = /<main\b[^>]*>([\s\S]*)<\/main>/i.exec(html);
  return m ? m[1] : html;
}

/**
 * Dollar figures with more than two decimals ("$9,764.98509282327"). A figure is shown as its source
 * filed it: whole dollars, one decimal or two all pass, with or without a unit ("$1,234", "$409.9M",
 * "$4.2 million"). Only a longer decimal tail is a problem.
 */
export function dollarsWithLongDecimals(text) {
  const out = [];
  for (const m of text.matchAll(/\$\d[\d,]*\.\d{3,}/g)) out.push(m[0]);
  return out;
}

/** The start and end of every outermost div that carries `attr`, in order. */
function markedDivs(html, attr) {
  const open = new RegExp(`<div\\b[^>]*\\b${attr}\\b`, 'g');
  const out = [];
  for (let m = open.exec(html); m; m = open.exec(html)) {
    const tag = /<\/?div\b/g;
    tag.lastIndex = m.index;
    let depth = 0;
    let end = html.length;
    for (let t = tag.exec(html); t; t = tag.exec(html)) {
      depth += t[0] === '<div' ? 1 : -1;
      if (depth === 0) {
        end = html.indexOf('>', t.index) + 1;
        break;
      }
    }
    out.push({ start: m.index, end });
    open.lastIndex = end;
  }
  return out;
}
const dropMarked = (html, attr) => markedDivs(html, attr).reduceRight((out, d) => out.slice(0, d.start) + out.slice(d.end), html);

/** A page without its parts that are not yet on the kit (inside a div marked data-k-legacy). */
export const dropLegacy = (html) => dropMarked(html, 'data-k-legacy');

/**
 * A page without the outside documents it shows (KDoc: a div marked data-k-doc with the file's path).
 * A document's words are the document's: a figure stands as it printed it, and its repeated phrases
 * are not the page's. Nothing else is left aside inside one, and `docProblems` is a guard that compares the part with its file.
 */
export const dropDocs = (html) => dropMarked(html, 'data-k-doc');

/** An opening tag's attributes (the text after its name) with every quoted value emptied: what is left is the attributes' names. */
const namesOf = (attrs) => attrs.replace(/"[^"]*"|'[^']*'/g, '""');
/** Where the element that opens at `from` ends (just past its closing tag), counting the same elements inside it; -1 when it never closes. */
function closeOf(html, name, from) {
  const tag = new RegExp(`<(/?)${name}(?=[\\s>/])`, 'gi');
  tag.lastIndex = from;
  let depth = 0;
  for (let t = tag.exec(html); t; t = tag.exec(html)) {
    depth += t[1] === '/' ? -1 : 1;
    if (depth === 0) return html.indexOf('>', t.index) + 1;
  }
  return -1;
}

/**
 * The quoted words of every quotation on a page (KQuote), in order: [{ start, end }], each the
 * `<blockquote>` that opens a div marked data-k-quote. Read narrowly, so that what is not a quotation
 * stays checked:
 * - the mark is an attribute of the div's own: `data-k-quote` written inside another attribute's value
 *   (a class, a title) or as part of a longer name is not the mark;
 * - the div must close, counting the divs inside it, and so must the blockquote, counting the
 *   blockquotes inside it; a part left open is no part, and nothing of it is left aside;
 * - only the blockquote that opens the part counts, and it must end inside the part. The source line
 *   under it, anything else in the part and a second blockquote are the page's own text.
 * What it does not hold: the words are not compared with the document (the checks cannot read it), and
 * the ends are found by counting tags, those inside a comment included.
 */
export function quotedWords(html) {
  const out = [];
  const open = /<div(?=[\s>/])((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi;
  for (let m = open.exec(html); m; m = open.exec(html)) {
    if (!/\sdata-k-quote(?=[\s=/]|$)/.test(namesOf(m[1]))) continue;
    const inside = open.lastIndex;
    const end = closeOf(html, 'div', m.index);
    const first = /^\s*<blockquote(?=[\s>/])(?:"[^"]*"|'[^']*'|[^>"'])*>/i.exec(html.slice(inside));
    if (end === -1 || !first) continue;
    const start = inside + first[0].length - first[0].trimStart().length;
    const stop = closeOf(html, 'blockquote', start);
    if (stop === -1 || stop > end) continue;
    out.push({ start, end: stop });
    open.lastIndex = end;
  }
  return out;
}

/**
 * A page without the quoted words of its quotations (KQuote). A quotation's words are the document's:
 * a figure stands as it printed it, and its repeated sentences and phrases are not the page's. The rest
 * of the part, its source line included, stays.
 */
export const dropQuotes = (html) => quotedWords(html).reduceRight((out, q) => out.slice(0, q.start) + out.slice(q.end), html);

/** The outside documents a page shows: [{ file, html }]. */
export function docsOf(html) {
  return markedDivs(html, 'data-k-doc').map((d) => {
    const block = html.slice(d.start, d.end);
    return { file: /^<div\b[^>]*\bdata-k-doc="([^"]*)"/.exec(block)?.[1] ?? '', html: block };
  });
}

/**
 * What an outside document on a page must be: named by the path of a markdown file under src/data/,
 * and made of that file's own pieces. A piece is a paragraph, a heading, a list item or a table cell.
 * Every paragraph, heading and list item of the part must be one of the file's pieces that is not a
 * cell, whole; a table row must be one whole row of the file, first cell to last; and all must come
 * in the file's order. So a dropped word, two halves joined, a row cut short, a cell paired with
 * another row's and an added sentence are caught. The part is text and tables in plain markup with
 * every tag closed: a tag outside DOC_TAGS (a picture, a form control, a script) or an attribute
 * outside DOC_ATTRIBUTES fails. One tag is set aside first, in one exact form: the table's own script
 * where the build put it (KIT_TABLE_SCRIPT). A part
 * may show less than the whole file. `read(path)` returns the file's text, or null when there is no
 * such file. Returns one sentence for each fault.
 *
 * This is a guard against drift, not a proof, and no page says more of it. What it does not hold,
 * some of it in the markup KDoc itself writes:
 * - case, punctuation and symbols are not compared (`exact`): "=" may become "≠";
 * - empty cells are skipped on both sides, so a value may move across an empty cell of its row;
 * - a part may leave any piece out, and rows of two tables of the file may stand in one table;
 * - every caption and every paragraph marked data-k-source is left out, however many there are;
 * - the text is read from the markup: a word a class hides is read, what a class adds is not seen;
 * - the part's end is found by counting div tags, comments included; loose text is compared after
 *   the elements beside it; a paragraph inside another is not refused.
 * - data-k-doc written inside another attribute's value is taken for a part;
 * - the words of a data-k- attribute are not read, and a cell's data-label is held to any piece of
 *   the file, not to its own column's heading.
 */
/**
 * Text made comparable for a document: like `flat`, but a digit stays itself, so a changed figure is a
 * changed word, and a mark set on a letter stays too (an s with a tilde is not an s).
 */
const exact = (text) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/&nbsp;| /g, ' ')
    .replace(/[‐-―−]/g, '-')
    .replace(/[^\p{L}\p{M}\p{N}$%.\- ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** What a part that shows a document may be built from: text and tables, nothing that carries words out of sight. */
const DOC_TAGS = new Set(['div', 'p', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'strong', 'em', 'code', 'span', 'br', 'a', 'figure', 'table', 'caption', 'colgroup', 'col', 'thead', 'tbody', 'tr', 'th', 'td']);
const DOC_ATTRIBUTES = /^(class|id|scope|href|data-label|data-k-[a-z-]+)$/;
/**
 * The one tag inside a part that is not the part's: the build sets a component's script where the page
 * first draws that component, so a page whose first table is a document's table gets the table's script
 * there. It is taken out only in this exact form: a module script, the build's own file for `KTable`,
 * and nothing between its tags. Any other script is still refused.
 */
const KIT_TABLE_SCRIPT = /<script type="module" src="\/_astro\/KTable\.astro_astro_type_script_index_\d+_lang\.[\w-]+\.js"><\/script>/g;
/** Tags whose closing tag HTML lets a writer leave out; a part closes each one, so its rows and cells are what they look like. */
const DOC_CLOSED = ['p', 'li', 'tr', 'th', 'td', 'caption'];

/** The cells of one line of a markdown table. A bar inside a code span or after a backslash is not a divider. */
function cellsOf(line) {
  const cells = [];
  let cell = '';
  let code = false;
  const inner = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i];
    if (ch === '`') code = !code;
    if (ch === '|' && !code && inner[i - 1] !== '\\') {
      cells.push(cell);
      cell = '';
    } else cell += ch;
  }
  cells.push(cell);
  return cells;
}

/**
 * The pieces of a markdown file, in order: paragraphs (their lines joined), headings, list items and
 * table cells. The list also knows its table rows (`rowOf`, not counted among its items): for each
 * piece, the number of the row it is a cell of, or null for a piece that is not a cell.
 */
export function docPieces(markdown) {
  const pieces = [];
  const rows = []; // beside `pieces`: the row a cell belongs to
  let row = 0;
  const add = (text, of = null) => {
    const piece = exact(text);
    if (piece === '') return;
    pieces.push(piece);
    rows.push(of);
  };
  let open = null; // the paragraph or list item that the next plain line continues
  const close = () => {
    if (open !== null) add(open);
    open = null;
  };
  // A link is read as its text, and an autolink (<https://…>) as its address, the way the page draws them.
  for (const raw of markdown
    .replace(/\r\n/g, '\n')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/<(https?:\/\/[^<>\s]+)>/g, '$1')
    .split('\n')) {
    const line = raw.trim();
    if (line === '') close();
    else if (/^#{1,6}\s/.test(line)) {
      close();
      add(line.replace(/^#{1,6}\s+/, ''));
    } else if (line.startsWith('|')) {
      close();
      if (!/^\|[\s:|-]+\|?$/.test(line)) {
        row += 1;
        for (const cell of cellsOf(line)) add(cell, row);
      }
    } else if (/^([-*+]|\d+[.)])\s+/.test(line)) {
      close();
      open = line.replace(/^([-*+]|\d+[.)])\s+/, '');
    } else open = open === null ? line : `${open} ${line}`;
  }
  close();
  Object.defineProperty(pieces, 'rowOf', { value: rows });
  return pieces;
}

export function docProblems(html, read) {
  const problems = [];
  const files = new Map();
  for (const found of docsOf(mainOf(html))) {
    const doc = { ...found, html: found.html.replace(KIT_TABLE_SCRIPT, '') };
    if (!/^src\/data\/[\w./-]+\.md$/.test(doc.file) || doc.file.includes('..')) {
      problems.push(`an outside document names its file as "${doc.file}"; it names a markdown file by its path under src/data/`);
      continue;
    }
    if (!files.has(doc.file)) {
      const text = read(doc.file);
      files.set(doc.file, text === null ? null : docPieces(text));
    }
    const file = files.get(doc.file);
    if (file === null) {
      problems.push(`an outside document names ${doc.file}, and there is no such file`);
      continue;
    }
    // The part is text and tables in plain markup: no picture, control or label that holds words the comparison cannot see.
    const odd = new Set();
    for (const m of doc.html.matchAll(/<([a-zA-Z][\w-]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)) {
      const tag = m[1].toLowerCase();
      if (!DOC_TAGS.has(tag)) odd.add(`<${tag}>`);
      for (const a of m[2].replace(/"[^"]*"|'[^']*'/g, '""').matchAll(/([^\s=/"]+)(?==|\s|$)/g)) if (!DOC_ATTRIBUTES.test(a[1].toLowerCase())) odd.add(`${a[1]} on <${tag}>`);
    }
    for (const tag of DOC_CLOSED) {
      const opened = (doc.html.match(new RegExp(`<${tag}\\b`, 'gi')) ?? []).length;
      const closed = (doc.html.match(new RegExp(`</${tag}>`, 'gi')) ?? []).length;
      if (opened !== closed) odd.add(`a <${tag}> without its closing tag`);
    }
    if (odd.size > 0) {
      problems.push(`an outside document (${doc.file}) holds ${[...odd].slice(0, 4).join(', ')}; the part is text and tables in plain markup, every tag closed`);
      continue;
    }
    // A cell's label for a phone is its column's heading: one of the file's pieces, like the rest.
    const labels = [...doc.html.matchAll(/\sdata-label="([^"]*)"/g)].map((m) => exact(decode(m[1]))).filter((label) => label !== '' && !file.includes(label));
    if (labels.length > 0) problems.push(`an outside document (${doc.file}) labels a cell "${labels[0]}", which its file does not say`);
    // Left out of the comparison: a table's spoken title and the source line, which the part adds (data-k-source as an attribute of its own).
    const own = doc.html
      .replace(/<caption\b[\s\S]*?<\/caption>/gi, ' ')
      .replace(/<p\b((?:"[^"]*"|[^>"])*)>[\s\S]*?<\/p>/gi, (whole, attrs) => (/\sdata-k-source(?=[\s=]|$)/.test(attrs.replace(/"[^"]*"/g, '""')) ? ' ' : whole));
    // The part's pieces in order, each with its inline marks removed; the cells of one table row are one run.
    const said = [];
    const text = (inner) => exact(textOf(inner).replace(/\n/g, ' '));
    const rest = own.replace(/<tr\b[^>]*>([\s\S]*?)<\/tr>|<(p|h[1-6]|li)\b[^>]*>([\s\S]*?)<\/\2>/gi, (_, row, _tag, inner) => {
      if (row === undefined) said.push([text(inner)]);
      else {
        const cells = [];
        const left = row.replace(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_m, _t, cell) => (cells.push(text(cell)), ' '));
        said.push(Object.assign(cells, { row: true }), ...textOf(left).split('\n').map((s) => [exact(s)]));
      }
      return ' ';
    });
    said.push(...textOf(rest).split('\n').map((s) => [exact(s)]));
    const added = [];
    let at = 0;
    let moved = null;
    for (const { row, cells } of said.map((r) => ({ row: r.row === true, cells: r.filter((s) => s !== '') })).filter((r) => r.cells.length > 0)) {
      const run = cells;
      // Where the whole run stands in the file, at or after the last one found. A table row of the part
      // is one whole row of the file, first cell to last; any other piece is a piece that is not a cell.
      const whole = (i) => {
        const of = file.rowOf[i];
        if (!row) return of === null;
        return of !== null && file.rowOf[i - 1] !== of && file.rowOf[i + run.length - 1] === of && file.rowOf[i + run.length] !== of;
      };
      const stands = (from) => {
        for (let i = file.indexOf(run[0], from); i !== -1; i = file.indexOf(run[0], i + 1)) if (whole(i) && run.every((piece, k) => file[i + k] === piece)) return i;
        return -1;
      };
      const found = stands(at);
      if (found !== -1) at = found + run.length;
      else if (stands(0) !== -1) moved ??= run[0];
      else added.push(run.join(' | '));
    }
    if (added.length > 0) problems.push(`an outside document (${doc.file}) says what its file does not: "${added[0]}"${added.length > 1 ? ` (and ${added.length - 1} more)` : ''}; the part shows the file's paragraphs, list items and table rows whole`);
    if (moved !== null) problems.push(`an outside document (${doc.file}) is out of its file's order at "${moved}"; the part keeps the file's order`);
  }
  return problems;
}

/** The sentences of the running text of a page: paragraphs, headings and captions, not rows of a list or cells of a table. */
export function proseSentences(html) {
  const clean = html.replace(/<(script|style|svg|template|table|ul|ol|dl|nav)\b[\s\S]*?<\/\1>/gi, ' ');
  const out = [];
  for (const m of clean.matchAll(/<(p|h1|h2|h3|h4|figcaption|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const text = textOf(m[2]).replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();
    for (const s of text.split(/(?<=[.?!])\s+(?=[A-Z0-9"“'])/)) if (s.trim()) out.push(s.trim());
  }
  return out;
}

/** A state's card under the map: one line for each state, hidden from readers of the page's text. */
const dropMapCards = (html) => html.replace(/<p\b[^>]*\bclass="k-map-card\b[\s\S]*?<\/p>/gi, '\n');

/** The source under a figure or a picture: a citation, which every one of them must carry, is not a sentence said again. */
const dropFrom = (html) => html.replace(/<p\b[^>]*\bclass="k-fig-src"[\s\S]*?<\/p>/gi, '\n').replace(/<span\b[^>]*\bdata-k-from\b[\s\S]*?<\/span>/gi, '');

/**
 * Sentences that a page says twice. Short ones (under six words) are labels, not sentences. A map's
 * cards are rows of records, one for each state, and are left out.
 */
export function repeatedSentences(html) {
  const seen = new Map();
  for (const s of proseSentences(dropFrom(dropMapCards(html)))) {
    // A source line is repeated wherever two blocks share a source; that is the rule, not filler.
    if (s.split(/\s+/).length < 6 || /^Source: /.test(s)) continue;
    const key = s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
    seen.set(key, { text: s, n: (seen.get(key)?.n ?? 0) + 1 });
  }
  return [...seen.values()].filter((v) => v.n > 1).map((v) => v.text);
}

/**
 * Runs of five words that a page uses in `min` or more places (rubric Q4, nothing said three times).
 * Left out: legacy parts, outside documents (KDoc), the quoted words of a quotation (KQuote), tables, the list of figures that differ (KDiffs: rows of records, like a
 * table), the side panel and other navigation, source lines, and quotations (a source's own words
 * are data, and an agency repeats its phrases from year to year), which are a blockquote, or a
 * paragraph or a span marked `data-k-quoted` (an official title, which two bills may share; a
 * legislature's words for a step). A marked span holds plain words, no tag of its own. A label that
 * many rows of a list share word for word ("One state report with totals only") is data and counts
 * as one place. A list of documents (KEntries) is one place as a whole: its entries are records, so
 * an agency's name on forty of them, or two related documents described in like words, is not the
 * page saying a thing again; words the list shares with the rest of the page still count. A state's answers
 * (KAnswers) are records too, and are one place the same way. With `min` 2 this is the list a builder reads; with `min` 3 it is a fault
 * (pageProblems), because a claim may stand in the head or a finding and in the section that
 * delivers it, and nowhere else.
 */
export function repeatedPhrases(html, size = 5, min = 2) {
  const prose = dropFrom(dropQuotes(dropDocs(dropLegacy(mainOf(html)))))
    .replace(/<a\b[^>]*\bclass="k-back"[\s\S]*?<\/a>/gi, '\n') // the way back is navigation
    .replace(/<(table|nav|aside|blockquote)\b[\s\S]*?<\/\1>/gi, '\n')
    .replace(/<span class="visually-hidden">[^<]*<\/span>/gi, '') // names a link for a screen reader; nobody sees it twice
    .replace(/<(p|span)\b(?:\s+[\w-]+(?:="[^"]*")?)*?\s+data-k-quoted(?=[\s>=/])[^>]*>[\s\S]*?<\/\1>/gi, '\n')
    .replace(/<ol\b[^>]*\bclass="k-diffs"[\s\S]*?<\/ol>/gi, '\n');
  // Each list of documents is cut out and read as one place; the rest is read chunk by chunk.
  const lists = [];
  const rest = prose.replace(/<ol\b(?=[^>]*\bclass="k-(?:entries|answers)")[^>]*>[\s\S]*?<\/ol>/gi, (list) => {
    lists.push(list);
    return '\n';
  });
  const chunksOf = (part) => [...new Set(textOf(dropMapCards(part)).split('\n').map((c) => c.trim()).filter((c) => c && !/^Source: /.test(c)))];
  const placed = [
    ...chunksOf(rest).map((chunk, at) => [chunk, at]),
    ...lists.flatMap((list, n) => chunksOf(list).map((chunk) => [chunk, `list ${n}`])),
  ];
  const seen = new Map();
  placed.forEach(([chunk, at]) => {
    const words = chunk.toLowerCase().replace(/[^a-z0-9$%. ]/g, ' ').replace(/\.(?!\d)/g, ' ').split(/\s+/).filter(Boolean);
    for (let i = 0; i + size <= words.length; i++) {
      const gram = words.slice(i, i + size).join(' ');
      if (!seen.has(gram)) seen.set(gram, new Set());
      seen.get(gram).add(at);
    }
  });
  const grams = [...seen].filter(([, places]) => places.size >= min).map(([gram]) => gram);
  // Overlapping runs are one phrase: keep a run only when the run before it did not already cover it.
  return grams.filter((gram, i) => i === 0 || grams[i - 1].split(' ').slice(1).join(' ') !== gram.split(' ').slice(0, -1).join(' '));
}

/**
 * What a built kit page must hold, read off its HTML: a valid type, the head with the page's answer,
 * its evidence where the type needs it, a source line on every table, no styles typed
 * into a tag. Returns one sentence for each fault.
 */
export function pageProblems(html) {
  const problems = [];
  const type = /data-k-type="([^"]*)"/.exec(html)?.[1];
  if (!type) return ['not a kit page (no data-k-type)'];
  if (!PAGE_TYPES.includes(type)) problems.push(`"${type}" is not a page type`);
  const main = mainOf(html);
  const filled = (attr) => {
    const m = new RegExp(`<(p|h1)\\b[^>]*\\b${attr}\\b[^>]*>([\\s\\S]*?)</\\1>`).exec(main);
    return m ? textOf(m[2]).length > 0 : false;
  };
  if (!/data-k-part="head"/.test(main)) problems.push('has no page head (KHead)');
  if (!filled('data-k-answer')) problems.push('the head does not give the page’s answer (KHead, answer)');
  const findings = /<section\b[^>]*data-k-part="findings"[\s\S]*?<\/section>/.exec(main)?.[0];
  if (type === 'report' && !findings && !/data-k-part="evidence"/.test(main)) problems.push('a report page opens on its evidence (KEvidence, KFindings, or a lead in KHead)');
  if (findings) {
    const items = findings.split('class="k-finding"').slice(1);
    if (items.length < 2 || items.length > 5) problems.push(`the findings row holds ${items.length} figures; it holds two to five`);
    items.forEach((item, i) => {
      if (!/<a\b[^>]*href="[^"]+"/.test(item)) problems.push(`finding ${i + 1} has no link to its source`);
    });
  }
  const tables = (main.match(/<table\b/g) ?? []).length;
  const kitTables = (main.match(/data-k-part="table"/g) ?? []).length;
  // A grid of answers and a row of blocks hold a table too; their key and their source stand in the picture around them.
  const drawn = kitTables + (main.match(/data-k-part="(?:grid|blocks)"/g) ?? []).length;
  const sources = (main.match(/data-k-source/g) ?? []).length;
  const legacy = /data-k-legacy/.test(main);
  if (tables > drawn && !legacy) problems.push(`${tables - drawn} table(s) are not drawn by KTable, so they carry no key or source line`);
  // A run of tables from one source may share one line: each names its id, and the line stands on the page.
  const shared = [...main.matchAll(/data-k-shares="([^"]*)"/g)].map((m) => m[1]);
  const lines = new Set((main.match(/<p\b[^>]*\sdata-k-source(?=[\s>])[^>]*>/g) ?? []).map((tag) => /\sid="([^"]+)"/.exec(tag)?.[1]).filter(Boolean));
  for (const at of new Set(shared)) if (!lines.has(at)) problems.push(`a table names the source line "${at}", which is not on the page`);
  if (sources < kitTables - shared.length + new Set(shared).size) problems.push('a table has no source line');
  // What changes an answer's meaning is never in a row that opens: a picture's note stands under it.
  if (/<details\b[^>]*class="k-fold"(?:(?!<\/details>)[\s\S])*?data-k-part="evidence"/.test(main)) problems.push('a picture of the evidence sits in a row that opens; it stands under the head');
  const styled = main.match(/<[a-z][^>]*\sstyle="[^"]*"/gi) ?? [];
  if (styled.length > 0) problems.push(`${styled.length} tag(s) carry a style of their own, e.g. ${styled[0].slice(0, 80)}`);
  const kitMain = dropLegacy(main);
  const noAlt = (kitMain.match(/<img\b[^>]*>/gi) ?? []).filter((tag) => !/\salt="[^"]*\S[^"]*"/.test(tag));
  if (noAlt.length > 0) problems.push(`${noAlt.length} picture(s) have no alt text, e.g. ${noAlt[0].slice(0, 80)}`);
  for (const row of kitMain.match(/<p\b[^>]*data-k-part="actions"[\s\S]*?<\/p>/g) ?? []) {
    const buttons = row.match(/<a\b[^>]*class="[^"]*\bbtn\b[^"]*"/g) ?? [];
    if (buttons.length < 1 || buttons.length > 3) problems.push(`a row of actions holds ${buttons.length} buttons; it holds one to three`);
    if (buttons.filter((b) => !/\bghost\b/.test(b)).length > 1) problems.push('a row of actions has more than one main button');
  }
  const tags = new Set([...kitMain.matchAll(/<span\b[^>]*data-k-tag[^>]*>([\s\S]*?)<\/span>/g)].map((m) => textOf(m[1])));
  const keyed = /data-k-part="tag-key"/.test(kitMain);
  // "Calculated by ClinX" is the findings' own tag and says what it means.
  tags.delete('Calculated by ClinX');
  if (tags.size > 1 && !keyed) problems.push(`uses ${tags.size} different tags and has no legend; say what each means in a KTagKey`);
  // An outside document's figures, and those in a quotation's quoted words, stand as printed; no figure
  // of the page's own has more than two decimals, the source line under a quotation included.
  const longDecimals = dollarsWithLongDecimals(textOf(dropQuotes(dropDocs(main))));
  if (longDecimals.length > 0) problems.push(`dollar figures with more than two decimals: ${[...new Set(longDecimals)].slice(0, 6).join(', ')}`);
  const twice = repeatedSentences(dropQuotes(dropDocs(dropLegacy(main))));
  if (twice.length > 0) problems.push(`says the same sentence twice: "${twice[0]}"${twice.length > 1 ? ` (and ${twice.length - 1} more)` : ''}`);
  const thrice = repeatedPhrases(html, 5, 3);
  if (thrice.length > 0) problems.push(`uses the same words in three or more places: "${thrice[0]} ..."${thrice.length > 1 ? ` (and ${thrice.length - 1} more)` : ''}; say a claim in the head or a finding and in the section that delivers it, nowhere else`);
  return problems;
}

/** True when a built kit page carries the side panel (KSideNav). */
export const hasSidePanel = (html) => /data-k-part="side"/.test(html);

/** True when a built kit page is a working tool's (KPage `wide`): its surface takes the page's width, and it has no side panel. */
export const isWidePage = (html) => /<div class="[^"]*\bk-page\b[^"]*\bis-wide\b[^"]*"[^>]*data-k-type="tool"/.test(html);

/** The section a page belongs to: its first path segment ("/scorecard/me/" is in "scorecard"). Pages under /preview/ are grouped by their second segment, since /preview/ holds unrelated drafts. */
export function sectionOf(url) {
  const parts = url.split('/').filter(Boolean);
  if (parts.length === 0) return '';
  return parts[0] === 'preview' ? parts.slice(0, 2).join('/') : parts[0];
}

/**
 * Pages of one section must agree on the side panel: when one page of a section carries it, every
 * page of that section that is not a hub carries it too. A working tool's page (`wide`) takes the
 * page's width and carries none. `pages` is [{ url, type, side, wide }].
 */
export function siblingProblems(pages) {
  const out = [];
  const sections = new Map();
  for (const p of pages) sections.set(sectionOf(p.url), [...(sections.get(sectionOf(p.url)) ?? []), p]);
  for (const [section, group] of sections) {
    if (!group.some((p) => p.side)) continue;
    for (const p of group) if (!p.side && p.type !== 'hub' && !p.wide) out.push(`${p.url}: has no side panel, and other pages of /${section}/ have one; a ${p.type} page in a section carries KSideNav`);
  }
  return out;
}

/** Text made comparable: lower case, every digit as #, punctuation and spacing flattened. A figure that a data refresh changes still matches. */
export const flat = (text) => text.toLowerCase().replace(/&nbsp;|\u00a0|\u2011/g, (m) => (m === '\u2011' ? '-' : ' ')).replace(/\d/g, '#').replace(/[^a-z#$%.\- ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** The findings of a built page: what each one says under its figure. */
export function findingsOf(html) {
  const section = /<section\b[^>]*data-k-part="findings"[\s\S]*?<\/section>/.exec(mainOf(html))?.[0];
  if (!section) return [];
  return [...section.matchAll(/class="k-fig-say"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => textOf(m[1]).replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/**
 * The dates a claim may take from the data the page was built from (a row's `dataDates`), by name.
 * Each is read from the copied tables by `dataDatesOf`; nothing else can be named.
 */
export const DATA_DATES = {
  'bills.retrieved': "the bills table's retrieved date (src/data/bills/340b-bills.json)",
  'calendar.retrieved': "the calendar table's retrieved date (src/data/bills/340b-events.json)",
  'calendar.yearEnd': "the last day of the twelfth month from the calendar table's retrieved date (src/lib/report-year.ts)",
};

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * The named data dates, as ISO days, from the two tables' `retrieved` values ("2026-12-10"). A value
 * that is missing or not a day is left out, so a row that names it fails.
 */
export function dataDatesOf({ bills, calendar }) {
  const out = {};
  if (typeof bills === 'string' && DAY.test(bills)) out['bills.retrieved'] = bills;
  const m = typeof calendar === 'string' ? DAY.exec(calendar) : null;
  if (m) {
    out['calendar.retrieved'] = calendar;
    // The first of the thirteenth month (the retrieved month counts as the first), less one day.
    out['calendar.yearEnd'] = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + 12, 0)).toISOString().slice(0, 10);
  }
  return out;
}

/** "10 December 2026", or "10 December" when `withYear` is false. */
const dayWords = (iso, withYear) => {
  const [, y, mo, d] = DAY.exec(iso);
  return `${Number(d)} ${MONTH_NAMES[Number(mo) - 1]}${withYear ? ` ${y}` : ''}`;
};
const DATE_WORDS = new RegExp(`^\\d{1,2} (?:${MONTH_NAMES.join('|')})(?: \\d{4})?$`);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const notInNumber = (s) => new RegExp(`(?<!\\d)${escapeRe(s)}(?!\\d)`, 'g');

/**
 * A row's `dataDates`: the parts of its text that are a date the data sets, each with the name of
 * that date ([{ "says": "4 December 2026", "is": "bills.retrieved" }]). Returns the problems, and,
 * when there are none, the parts in the form the check uses: what the row says, the date the data
 * gives in the same words, and a placeholder of letters only (which `flat` keeps as it is).
 */
function dataDateParts(c, id, dates) {
  const problems = [];
  if (!Array.isArray(c.dataDates) || c.dataDates.length === 0) return { problems: [`claim ${id}: "dataDates" is a list of { says, is }`], parts: [] };
  const parts = [];
  const marks = new Map();
  for (const d of c.dataDates) {
    const says = d?.says;
    const is = d?.is;
    if (typeof says !== 'string' || !DATE_WORDS.test(says)) { problems.push(`claim ${id}: a data date's "says" is a day written as "4 December 2026" or "4 December" (${JSON.stringify(says)})`); continue; }
    if (typeof is !== 'string' || !Object.hasOwn(DATA_DATES, is)) { problems.push(`claim ${id}: "${says}" names ${JSON.stringify(is)}, which is not a data date (${Object.keys(DATA_DATES).join(', ')})`); continue; }
    if (!dates[is]) { problems.push(`claim ${id}: the data date ${is} could not be read`); continue; }
    if (parts.some((p) => p.says === says) || (c.text.match(notInNumber(says)) ?? []).length !== 1) { problems.push(`claim ${id}: "${says}" is not in the text exactly once, or is marked twice`); continue; }
    const data = dayWords(dates[is], /\d{4}$/.test(says));
    if (!marks.has(data)) marks.set(data, `zqdatadate${'abcdefghij'[marks.size] ?? 'z'}qz`);
    parts.push({ says, data, mark: marks.get(data) });
  }
  // A day with its year is put in before a day without one, so the shorter never cuts into the longer.
  parts.sort((a, b) => b.data.length - a.data.length);
  return { problems, parts };
}

/**
 * A claims table (reviews/claims-tables/<name>.json) against the pages it covers. The builder lists
 * every factual statement with its source; the reviewer checks the table and the page against each
 * other. This holds the two together: each row is well formed, its words are on the page it names,
 * and every finding on a page has a row. `pages` is [{ url, html }], the built pages the table covers.
 *
 * A row may mark the parts of its text that are a date the data sets (`dataDates`, read from `dates`,
 * which `dataDatesOf` makes). Each such part must be, on the page, exactly the date the data gives,
 * digit for digit; the rest of the row is compared as any other row is.
 *
 * A row marked `live` holds words made from the daily tables. When its page no longer says them, that
 * is not a problem: the line goes to `moved`, and so does a finding with no row on that page.
 */
export function claimsTableProblems(table, pages, dates = {}, moved = []) {
  const out = [];
  const movedOn = new Set();
  const notThere = (c, message) => {
    if (c.live === true) movedOn.add(c.page);
    (c.live === true ? moved : out).push(message);
  };
  if (!table || !Array.isArray(table.claims) || table.claims.length === 0) return ['holds no claims'];
  const ids = new Set();
  // A legacy block's styles are not checked yet, but what it says is still a statement: its words count.
  const raw = new Map(pages.map((p) => [p.url, textOf(mainOf(p.html)).replace(/\n/g, ' ')]));
  const text = new Map([...raw].map(([url, t]) => [url, flat(t)]));
  // The row's words as the findings check reads them: a marked date as the data gives it.
  const said = new Map();
  for (const c of table.claims) {
    const id = String(c.id ?? '?');
    if (!/^C\d+$/.test(id)) out.push(`claim ${id}: the id is C and a number`);
    if (ids.has(id)) out.push(`claim ${id}: the id is used twice`);
    ids.add(id);
    for (const key of ['page', 'text', 'source', 'check']) if (typeof c[key] !== 'string' || c[key].trim() === '') out.push(`claim ${id}: "${key}" is missing`);
    if (typeof c.page !== 'string' || typeof c.text !== 'string') continue;
    if (c.dataDates === undefined) {
      if (!text.has(c.page)) out.push(`claim ${id}: ${c.page} is not a built page this table covers`);
      else if (!text.get(c.page).includes(flat(c.text))) notThere(c, `claim ${id}: ${c.page} does not say "${c.text}"; the page or the table changed`);
      continue;
    }
    const { problems, parts } = dataDateParts(c, id, dates);
    out.push(...problems);
    if (problems.length > 0) continue;
    let row = c.text;
    let resolved = c.text;
    for (const p of parts) {
      row = row.replace(notInNumber(p.says), p.mark);
      resolved = resolved.replace(notInNumber(p.says), p.data);
    }
    said.set(c, resolved);
    if (!raw.has(c.page)) { out.push(`claim ${id}: ${c.page} is not a built page this table covers`); continue; }
    let page = raw.get(c.page);
    for (const p of parts) page = page.replace(notInNumber(p.data), p.mark);
    if (!flat(page).includes(flat(row))) notThere(c, `claim ${id}: ${c.page} does not say "${resolved}" (the row's words, with ${parts.map((p) => `"${p.says}" as the data's ${c.dataDates.find((d) => d.says === p.says).is}, ${p.data}`).join('; ')}); the page, the table or the data changed`);
  }
  for (const p of pages) {
    const rows = table.claims.filter((c) => c.page === p.url && typeof c.text === 'string').map((c) => flat(said.get(c) ?? c.text));
    for (const say of findingsOf(p.html)) if (!rows.some((r) => r.includes(flat(say)))) (movedOn.has(p.url) ? moved : out).push(`${p.url}: the finding "${say}" has no row in the claims table`);
  }
  return out;
}

/** The rows of the type table in STANDARD.md: `| \`template\` | type |`. */
export function typeTable(markdown) {
  const rows = {};
  for (const m of markdown.matchAll(/^\|\s*`([^`]+)`\s*\|\s*([a-z]+)\s*\|/gm)) rows[m[1]] = m[2];
  return rows;
}

/** The map in src/lib/kit-types.ts, read as text (the checks run without a TypeScript loader). */
export function typeMap(source) {
  const body = /TEMPLATE_TYPES[^=]*=\s*\{([\s\S]*?)\n\};/.exec(source)?.[1] ?? '';
  const rows = {};
  for (const m of body.matchAll(/^\s*(?:'([^']+)'|([A-Za-z0-9_]+))\s*:\s*'([a-z]+)'/gm)) rows[m[1] ?? m[2]] = m[3];
  return rows;
}
