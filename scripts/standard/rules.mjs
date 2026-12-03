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
 * Dollar figures that do not show cents. A figure with a spelled-out unit ("$4.2 million") is a
 * rounded figure that says so, and passes.
 */
export function dollarsWithoutCents(text) {
  const out = [];
  for (const m of text.matchAll(/\$\d[\d,]*(\.\d+)?/g)) {
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 12);
    if (/^\s?(thousand|million|billion|trillion)\b/i.test(after)) continue;
    const decimals = m[1] ? m[1].length - 1 : 0;
    if (decimals !== 2) out.push(m[0]);
  }
  return out;
}

/** A page without its parts that are not yet on the kit (inside a div marked data-k-legacy). */
export function dropLegacy(html) {
  let out = html;
  for (;;) {
    const start = out.search(/<div\b[^>]*\bdata-k-legacy\b/);
    if (start === -1) return out;
    const tag = /<\/?div\b/g;
    tag.lastIndex = start;
    let depth = 0;
    let end = out.length;
    for (let m = tag.exec(out); m; m = tag.exec(out)) {
      depth += m[0] === '<div' ? 1 : -1;
      if (depth === 0) {
        end = out.indexOf('>', m.index) + 1;
        break;
      }
    }
    out = out.slice(0, start) + out.slice(end);
  }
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

/**
 * Sentences that a page says twice. Short ones (under six words) are labels, not sentences. A map's
 * cards are rows of records, one for each state, and are left out.
 */
export function repeatedSentences(html) {
  const seen = new Map();
  for (const s of proseSentences(dropMapCards(html))) {
    // A source line is repeated wherever two blocks share a source; that is the rule, not filler.
    if (s.split(/\s+/).length < 6 || /^Source: /.test(s)) continue;
    const key = s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
    seen.set(key, { text: s, n: (seen.get(key)?.n ?? 0) + 1 });
  }
  return [...seen.values()].filter((v) => v.n > 1).map((v) => v.text);
}

/**
 * Runs of five words that a page uses in `min` or more places (rubric Q4, nothing said three times).
 * Left out: legacy parts, tables, the list of figures that differ (KDiffs: rows of records, like a
 * table), the side panel and other navigation, source lines, and quotations (a source's own words
 * are data, and an agency repeats its phrases from year to year), which are a blockquote or a
 * paragraph marked `data-k-quoted` (an official title, which two bills may share). A label that
 * many rows of a list share word for word ("One state report with totals only") is data and counts
 * as one place. A list of documents (KEntries) is one place as a whole: its entries are records, so
 * an agency's name on forty of them, or two related documents described in like words, is not the
 * page saying a thing again; words the list shares with the rest of the page still count. With `min` 2 this is the list a builder reads; with `min` 3 it is a fault
 * (pageProblems), because a claim may stand in the head or a finding and in the section that
 * delivers it, and nowhere else.
 */
export function repeatedPhrases(html, size = 5, min = 2) {
  const prose = dropLegacy(mainOf(html))
    .replace(/<(table|nav|aside|blockquote)\b[\s\S]*?<\/\1>/gi, '\n')
    .replace(/<p\b(?:\s+[\w-]+(?:="[^"]*")?)*?\s+data-k-quoted(?=[\s>=/])[^>]*>[\s\S]*?<\/p>/gi, '\n')
    .replace(/<ol\b[^>]*\bclass="k-diffs"[\s\S]*?<\/ol>/gi, '\n');
  // Each list of documents is cut out and read as one place; the rest is read chunk by chunk.
  const lists = [];
  const rest = prose.replace(/<ol\b(?=[^>]*\bclass="k-entries")[^>]*>[\s\S]*?<\/ol>/gi, (list) => {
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
 * What a built kit page must hold, read off its HTML: a valid type, the head with its why and its
 * named reader, findings where the type needs them, a source line on every table, no styles typed
 * into a tag. Returns one sentence for each fault.
 */
export function pageProblems(html) {
  const problems = [];
  const type = /data-k-type="([^"]*)"/.exec(html)?.[1];
  if (!type) return ['not a kit page (no data-k-type)'];
  if (!PAGE_TYPES.includes(type)) problems.push(`"${type}" is not a page type`);
  const main = mainOf(html);
  const filled = (attr) => {
    const m = new RegExp(`<p\\b[^>]*\\b${attr}\\b[^>]*>([\\s\\S]*?)</p>`).exec(main);
    return m ? textOf(m[1]).length > 0 : false;
  };
  if (!/data-k-part="head"/.test(main)) problems.push('has no page head (KHead)');
  if (!filled('data-k-why')) problems.push('the head does not say why the page matters');
  if (!filled('data-k-reader')) problems.push('the head names no reader');
  const findings = /<section\b[^>]*data-k-part="findings"[\s\S]*?<\/section>/.exec(main)?.[0];
  if (type === 'report' && !findings) problems.push('a report page leads with its findings (KFindings)');
  if (findings) {
    const items = findings.split('class="k-finding"').slice(1);
    if (items.length < 2 || items.length > 5) problems.push(`the findings row holds ${items.length} figures; it holds two to five`);
    items.forEach((item, i) => {
      if (!/<a\b[^>]*href="[^"]+"/.test(item)) problems.push(`finding ${i + 1} has no link to its source`);
    });
  }
  const tables = (main.match(/<table\b/g) ?? []).length;
  const kitTables = (main.match(/data-k-part="table"/g) ?? []).length;
  const sources = (main.match(/data-k-source/g) ?? []).length;
  const legacy = /data-k-legacy/.test(main);
  if (tables > kitTables && !legacy) problems.push(`${tables - kitTables} table(s) are not drawn by KTable, so they carry no key or source line`);
  if (sources < kitTables) problems.push('a table has no source line');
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
  const noCents = dollarsWithoutCents(textOf(main));
  if (noCents.length > 0) problems.push(`dollar figures without cents: ${[...new Set(noCents)].slice(0, 6).join(', ')}`);
  const twice = repeatedSentences(dropLegacy(main));
  if (twice.length > 0) problems.push(`says the same sentence twice: "${twice[0]}"${twice.length > 1 ? ` (and ${twice.length - 1} more)` : ''}`);
  const thrice = repeatedPhrases(html, 5, 3);
  if (thrice.length > 0) problems.push(`uses the same words in three or more places: "${thrice[0]} ..."${thrice.length > 1 ? ` (and ${thrice.length - 1} more)` : ''}; say a claim in the head or a finding and in the section that delivers it, nowhere else`);
  return problems;
}

/** True when a built kit page carries the side panel (KSideNav). */
export const hasSidePanel = (html) => /data-k-part="side"/.test(html);

/** The section a page belongs to: its first path segment ("/scorecard/me/" is in "scorecard"). Pages under /preview/ are grouped by their second segment, since /preview/ holds unrelated drafts. */
export function sectionOf(url) {
  const parts = url.split('/').filter(Boolean);
  if (parts.length === 0) return '';
  return parts[0] === 'preview' ? parts.slice(0, 2).join('/') : parts[0];
}

/**
 * Pages of one section must agree on the side panel: when one page of a section carries it, every
 * page of that section that is not a hub carries it too. `pages` is [{ url, type, side }].
 */
export function siblingProblems(pages) {
  const out = [];
  const sections = new Map();
  for (const p of pages) sections.set(sectionOf(p.url), [...(sections.get(sectionOf(p.url)) ?? []), p]);
  for (const [section, group] of sections) {
    if (!group.some((p) => p.side)) continue;
    for (const p of group) if (!p.side && p.type !== 'hub') out.push(`${p.url}: has no side panel, and other pages of /${section}/ have one; a ${p.type} page in a section carries KSideNav`);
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
 * A claims table (reviews/claims-tables/<name>.json) against the pages it covers. The builder lists
 * every factual statement with its source; the reviewer checks the table and the page against each
 * other. This holds the two together: each row is well formed, its words are on the page it names,
 * and every finding on a page has a row. `pages` is [{ url, html }], the built pages the table covers.
 */
export function claimsTableProblems(table, pages) {
  const out = [];
  if (!table || !Array.isArray(table.claims) || table.claims.length === 0) return ['holds no claims'];
  const ids = new Set();
  // A legacy block's styles are not checked yet, but what it says is still a statement: its words count.
  const text = new Map(pages.map((p) => [p.url, flat(textOf(mainOf(p.html)).replace(/\n/g, ' '))]));
  for (const c of table.claims) {
    const id = String(c.id ?? '?');
    if (!/^C\d+$/.test(id)) out.push(`claim ${id}: the id is C and a number`);
    if (ids.has(id)) out.push(`claim ${id}: the id is used twice`);
    ids.add(id);
    for (const key of ['page', 'text', 'source', 'check']) if (typeof c[key] !== 'string' || c[key].trim() === '') out.push(`claim ${id}: "${key}" is missing`);
    if (typeof c.page !== 'string' || typeof c.text !== 'string') continue;
    if (!text.has(c.page)) out.push(`claim ${id}: ${c.page} is not a built page this table covers`);
    else if (!text.get(c.page).includes(flat(c.text))) out.push(`claim ${id}: ${c.page} does not say "${c.text}"; the page or the table changed`);
  }
  for (const p of pages) {
    const rows = table.claims.filter((c) => c.page === p.url && typeof c.text === 'string').map((c) => flat(c.text));
    for (const say of findingsOf(p.html)) if (!rows.some((r) => r.includes(flat(say)))) out.push(`${p.url}: the finding "${say}" has no row in the claims table`);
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
