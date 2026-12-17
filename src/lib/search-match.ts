/**
 * Site search: the shape of the index and the one function that matches a query against it. The
 * index is written at build time (src/lib/search-index.ts, served as /search-index.js) and read in
 * the browser by src/scripts/search.ts. This file runs in both places, so it imports nothing.
 *
 * What a reader types is matched here, in the page, and goes nowhere else.
 */

/** The version of the index's shape. The script refuses an index of another version. */
export const SEARCH_SCHEMA = 1;

/** The groups, in the order they are shown when their best matches are equally good. */
export const SEARCH_GROUPS = ['States', 'Health centers', '340B filers', 'Bills', 'State laws', 'Federal notices', 'Funding', 'Pages and tools'] as const;

/**
 * One row of the index, as a short array to keep the file small:
 * [group, title, href, meta, keys, place, year, sub, links]
 * - group: the index of its group in SEARCH_GROUPS
 * - title: the name as shown (a bill shows its number)
 * - href: the page this row opens, a path on this site; blank for a state, whose links open its pages
 * - meta: one line of facts under the title (place, year, ID)
 * - keys: more words to match, joined by "|" (numbers, other names); not shown. An ID the meta line
 *   shows after "ID" is matched as a code without being repeated here
 * - place: the two letters of the state the row belongs to ("US" for Congress), or blank
 * - year: the year that orders rows that match equally well, newest first; 0 for none
 * - sub: a second line of words under the title (a bill's title); may be blank
 * - links: for a state, its pages as [label, href] pairs
 */
export type SearchRow = [number, string, string, string?, string?, string?, number?, string?, [string, string][]?];

export interface SearchIndex {
  v: number;
  rows: SearchRow[];
}

/** A row made ready to match: its words folded once, when the index is read. */
export interface Prepared {
  row: SearchRow;
  at: number;
  /** The title and the sub line, folded. */
  names: string[];
  /** Every word of the row, folded, each with a space before it: " rhode island providence". */
  hay: string;
  /** The keys and the title folded and run together with no spaces: "hb5634". */
  compacts: string[];
  /** All the compact forms in one string, for a match inside an ID. */
  compactHay: string;
  place: string;
  year: number;
}

/** Folds text for matching: accents off, lower case, every run of other marks one space. */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** The folded text with no spaces: "H.B. 5634" and "HB5634" both read "hb5634". */
export function compact(text: string): string {
  return fold(text).replace(/ /g, '');
}

export function prepare(rows: readonly SearchRow[]): Prepared[] {
  return rows.map((row, at) => {
    const [, title, , meta = '', keys = '', place = '', year = 0, sub = '', links] = row;
    const keyList = keys === '' ? [] : keys.split('|');
    const names = [fold(title), ...(sub === '' ? [] : [fold(sub)])];
    const hay = ` ${[title, sub, meta, ...keyList].map(fold).filter(Boolean).join(' ')} `;
    // The IDs a meta line shows ("ID 011990", "340B ID CH011990, CH01199A") count as codes too.
    const shownIds = meta.split(' · ').flatMap((part) => /(?:^|\s)ID\s+(.+)$/.exec(part)?.[1]?.split(/,\s*|\s+and\s+/) ?? []);
    // A state's two letters name the state itself; on any other row they are only where it is.
    const compacts = [title, links ? place : '', ...keyList, ...shownIds].map(compact).filter(Boolean);
    return { row, at, names, hay, compacts, compactHay: compacts.join(' '), place: place.toLowerCase(), year };
  });
}

/** How well a row matched: 0 an exact name, code or number; 1 starts with the query; 2 every word starts a word; 3 every word is inside. */
export type Tier = 0 | 1 | 2 | 3;

export interface Hit {
  item: Prepared;
  tier: Tier;
  /** True when the row is in a state the query names by its two letters. */
  inPlace: boolean;
}

export interface Group {
  group: number;
  hits: Hit[];
}

/** One word of the query against one row. Returns the best tier that word allows, or -1. */
function wordTier(item: Prepared, word: string, places: ReadonlySet<string>): 2 | 3 | -1 {
  // Two letters that are a state's code are that state, so "in" does not find every "clinic".
  if (word.length === 2 && places.has(word)) return item.place === word || item.hay.includes(` ${word} `) ? 2 : -1;
  if (item.hay.includes(` ${word}`)) return 2;
  if (word.length >= 3 && (item.hay.includes(word) || item.compactHay.includes(word))) return 3;
  return -1;
}

function tierOf(item: Prepared, query: string, packed: string, words: readonly string[], places: ReadonlySet<string>): Tier | -1 {
  if (item.names.includes(query) || (packed.length >= 2 && item.compacts.includes(packed))) return 0;
  // A query that ends in a state's two letters ends in a whole word: "in" does not start "Indiana Health".
  const last = words[words.length - 1]!;
  const open = !(last.length === 2 && places.has(last));
  if ((open && item.names.some((n) => n.startsWith(query))) || (packed.length >= 3 && item.compacts.some((c) => c.startsWith(packed)))) return 1;
  let worst: 2 | 3 = 2;
  for (const w of words) {
    const t = wordTier(item, w, places);
    if (t < 0) return -1;
    if (t === 3) worst = 3;
  }
  return worst;
}

/**
 * Matches a query against the prepared rows and returns the groups to show, best first. Rows that
 * open the same address are shown once. No figure, amount or share ever decides an order.
 */
export function search(items: readonly Prepared[], text: string, places: ReadonlySet<string>): Group[] {
  const query = fold(text);
  if (query === '') return [];
  const words = query.split(' ');
  const packed = query.replace(/ /g, '');
  const named = new Set(words.filter((w) => w.length === 2 && places.has(w)));
  const hits: Hit[] = [];
  for (const item of items) {
    const tier = tierOf(item, query, packed, words, places);
    if (tier < 0) continue;
    hits.push({ item, tier: tier as Tier, inPlace: named.size > 0 && named.has(item.place) });
  }
  hits.sort(
    (a, b) =>
      a.tier - b.tier ||
      Number(b.inPlace) - Number(a.inPlace) ||
      b.item.year - a.item.year ||
      a.item.row[1].localeCompare(b.item.row[1], 'en') ||
      a.item.at - b.item.at,
  );
  const seen = new Set<string>();
  const byGroup = new Map<number, Hit[]>();
  for (const hit of hits) {
    const href = hit.item.row[2];
    if (href !== '') {
      if (seen.has(href)) continue;
      seen.add(href);
    }
    const g = hit.item.row[0];
    const list = byGroup.get(g);
    if (list) list.push(hit);
    else byGroup.set(g, [hit]);
  }
  return [...byGroup.entries()]
    .map(([group, list]) => ({ group, hits: list }))
    .sort((a, b) => a.hits[0]!.tier - b.hits[0]!.tier || a.group - b.group);
}

/** The two-letter codes the index names, folded: the words a query may use for a state. */
export function placeCodes(items: readonly Prepared[]): Set<string> {
  const out = new Set<string>();
  for (const item of items) if (item.place.length === 2) out.add(item.place);
  return out;
}

/**
 * Where a followed result leads on the page already open: the id of the spot, or null when the click
 * leaves the page, opens elsewhere (a new tab or window, a download) or is not a plain click. A result
 * whose address is this page with a #fragment does not load a page, so the dialog must step aside.
 */
export function inPageTarget(
  link: { href: string; target: string; download: boolean },
  here: { origin: string; pathname: string; search: string },
  click: { button: number; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean },
): string | null {
  if (click.button !== 0 || click.ctrlKey || click.metaKey || click.shiftKey || click.altKey) return null;
  if ((link.target !== '' && link.target !== '_self') || link.download) return null;
  let to: URL;
  try {
    to = new URL(link.href, `${here.origin}${here.pathname}${here.search}`);
  } catch {
    return null;
  }
  if (to.origin !== here.origin || to.pathname !== here.pathname || to.search !== here.search || to.hash.length < 2) return null;
  try {
    return decodeURIComponent(to.hash.slice(1));
  } catch {
    return to.hash.slice(1);
  }
}
