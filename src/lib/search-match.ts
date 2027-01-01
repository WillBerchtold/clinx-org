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

/**
 * How well a row matched: 0 an exact name, code or number; 1 starts with the query; 2 every word starts a word; 3 every
 * word is inside. LOOSE has every real word of a question, and each number above it has one word fewer. LEAD is a page
 * that a likely search is known to want.
 */
export type Tier = number;
export const LEAD = -1;
export const LOOSE = 4;

/** The group of the site's own pages: the last. */
const PAGES = SEARCH_GROUPS.length - 1;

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

/** The rows that hold every word of the query, best first. */
function fullHits(items: readonly Prepared[], query: string, places: ReadonlySet<string>): Hit[] {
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
  return hits;
}

// ---------- Plain questions ----------

/** The words of a question that say nothing about what is looked for. Some are also a state's two letters ("in", "or", "me"): in a question they are the word. */
const FILLER: ReadonlySet<string> = new Set(
  'a about all am an and any are as at be been by can could did do does find for from get gets give go goes got had has have he her his how i if in is it its long many me much my need of on or our out please she should show so some state states tell than that the their them there these they this to up us was we were what when where which who why will with would you your'.split(' '),
);

/** Everyday words that mean the same here, each line one meaning. The first word stands for the rest. */
const SAME: readonly string[] = [
  'denied deny denies denial denials declined refused refusal rejected rejection',
  'money profit profits profitable revenue revenues income earn earns earned earning earnings net make makes made gain gains margin',
  'paid pay pays payment payments reimburse reimbursed reimbursement',
  'cost costs price prices priced',
  'insurer insurers insurance payer payers',
  'pharmacy pharmacies drugstore drugstores',
  'law laws legal illegal statute statutes',
  'bill bills legislation',
  'due deadline deadlines late overdue',
  'fine fines penalty penalties',
  'sue sues sued suing lawsuit lawsuits',
  'grant grants funding',
  'reporter reporters journalist journalists press media',
];
const LINES = SAME.map((line) => line.split(' '));
const MEANS = new Map(LINES.flatMap((line) => line.map((word) => [word, line[0]!] as const)));
const WAYS = new Map(LINES.map((line) => [line[0]!, line] as const));

/** A word without its plural ending, so "hospitals" finds "hospital". */
const single = (word: string): string => (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word);

/** The words of a query as typed, without the filler: what a question's results mark. */
export const typedWords = (text: string): string[] => fold(text).split(' ').filter((w) => w !== '' && !FILLER.has(w));
/** The meanings a question asks about, each once: one word for each group of words that mean the same. */
export const realWords = (text: string): string[] => [...new Set(typedWords(text).map((w) => MEANS.get(w) ?? single(w)))];

/** Nearly every row is about 340B, so the word counts only when it stands alone. */
const telling = (words: readonly string[]): string[] => (words.length > 1 ? words.filter((w) => w !== '340b') : [...words]);

/**
 * Whether a row has a meaning. A short word has to be a whole word, so "ai" does not find "aid". So does a word with
 * others that mean the same, or "net" would find "network".
 */
function holds(item: Prepared, word: string): boolean {
  const forms = WAYS.get(word);
  if (forms) return forms.some((form) => item.hay.includes(` ${form} `));
  return item.hay.includes(word.length <= 3 ? ` ${word} ` : ` ${word}`);
}

/** The rows that hold at least half of a question's real words, those with more of them first. */
function looseHits(items: readonly Prepared[], text: string): Hit[] {
  const words = telling(realWords(text));
  if (words.length === 0) return [];
  const query = ` ${fold(text)} `;
  const hits: Hit[] = [];
  for (const item of items) {
    // A state named in full is what the question is about: its row, which opens its pages, stands with the best.
    const isPlace = item.row[8] !== undefined && query.includes(` ${item.names[0]} `);
    const missing = words.filter((w) => !holds(item, w));
    const found = words.length - missing.length;
    // A number is what the reader is after, so a row without it is no answer: "HB 99999" does not find every HB. A year is only when.
    if (!isPlace && (found * 2 < words.length || missing.some((w) => /\d/.test(w) && !/^20\d\d$/.test(w)))) continue;
    hits.push({ item, tier: isPlace ? LOOSE : LOOSE + words.length - found, inPlace: isPlace });
  }
  return hits.sort((a, b) => a.tier - b.tier || Number(b.inPlace) - Number(a.inPlace) || b.item.year - a.item.year || a.item.at - b.item.at);
}

/** The searches we expect most, and the pages that answer each, the main one first. Any words of the same meaning ask the same. */
export const LEADS: readonly { asks: readonly string[]; opens: readonly string[] }[] = [
  { asks: ['contract pharmacy', 'contract pharmacy law'], opens: ['/laws/contract-pharmacy/', '/laws/delivery-and-payment/', '/laws/when-broken/'] },
  { asks: ['denial', 'claim denial', 'insurance denial', 'insurance claim denial'], opens: ['/patients/what-happened/claim-denied/', '/ai/', '/patients/what-happened/care-refused/'] },
  { asks: ['ai denial', 'ai claim denial', 'ai insurance denial', 'ai insurance claim denial', 'prior authorization'], opens: ['/ai/', '/patients/what-happened/claim-denied/', '/patients/what-happened/care-refused/'] },
  { asks: ['profit', 'hospital profit', 'clinic profit'], opens: ['/scorecard/'] },
  { asks: ['rebate', 'rebate pilot', 'rebate model'], opens: ['/rebate-pilot/', '/tools/rebate-cash/'] },
  { asks: ['deadline', 'report deadline'], opens: ['/scorecard/reporting-laws/', '/calendar/'] },
  { asks: ['sliding fee scale'], opens: ['/tools/sliding-fee/'] },
  { asks: ['medicare rate', 'medicare payment rate'], opens: ['/health-centers/medicare-medicaid/'] },
];
const asked = (text: string): string => telling(realWords(text)).sort().join(' ');
const OPENS = new Map(LEADS.flatMap(({ asks, opens }) => asks.map((ask) => [asked(ask), opens] as const)));

function leadHits(items: readonly Prepared[], text: string): Hit[] {
  return (OPENS.get(asked(text)) ?? []).flatMap((href) => {
    const item = items.find((i) => i.row[2] === href);
    return item ? [{ item, tier: LEAD, inPlace: false }] : [];
  });
}

/** Two words of five letters or more that differ by one letter: added, dropped or changed. */
function near(a: string, b: string): boolean {
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let at = 0;
  while (at < a.length && a[at] === b[at]) at += 1;
  return a.slice(at + 1) === b.slice(at + 1) || a.slice(at) === b.slice(at + 1) || a.slice(at + 1) === b.slice(at);
}

/** For a search that found nothing: up to four states and pages that share one of its words, or miss it by a letter. */
export function nearest(items: readonly Prepared[], text: string): Prepared[] {
  const words = telling(realWords(text));
  return items
    .filter((item) => item.row[0] === PAGES || item.row[8] !== undefined)
    .map((item) => {
      const own = item.hay.trim().split(' ');
      return { item, score: words.reduce((sum, w) => sum + (holds(item, w) ? 2 : own.some((o) => near(w, single(o))) ? 1 : 0), 0) };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.item.at - b.item.at)
    .slice(0, 4)
    .map(({ item }) => item);
}

/**
 * Matches a query against the prepared rows and returns the groups to show, best first. Rows that
 * open the same address are shown once. No figure, amount or share ever decides an order.
 *
 * A name, a bill number or an ID is matched by every one of its words, and nothing is added to what that finds. Only
 * when no row has each word at the start of one of its own is the query read as a question, and what that finds
 * stands below.
 */
export function search(items: readonly Prepared[], text: string, places: ReadonlySet<string>): Group[] {
  const query = fold(text);
  if (query === '') return [];
  const full = fullHits(items, query, places);
  const loose = (full[0]?.tier ?? 3) < 3 ? [] : looseHits(items, text);
  // The exact name of something opens it, so nothing is put before it.
  const named = full.some((h) => h.tier === 0 && h.item.names.includes(query));
  return grouped([...(named ? [] : leadHits(items, text)), ...full, ...loose]);
}

/** The hits by group, each address once, the group with the best match first. */
function grouped(hits: readonly Hit[]): Group[] {
  // A question is mostly answered by a state's report or a page, so of groups that match one equally well those two come first.
  const place = ({ group, hits: list }: Group): number => (list[0]!.tier < LOOSE ? group : list[0]!.inPlace ? -2 : group === PAGES ? -1 : group);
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
    .sort((a, b) => a.hits[0]!.tier - b.hits[0]!.tier || place(a) - place(b));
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
