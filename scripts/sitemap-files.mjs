// The site map's files, and how they are read and written. /sitemap.xml is an index that names two maps: the
// main pages, and the pages of single records (one health center's reports, peers and picture, one 340B
// filing). A search engine reports on each map apart, so a gap among thousands of records does not hide one
// among the main pages.
//
// Each page's entry has its address, the day its own words last changed when that day is known, and a mark: a
// short code made from those words. The mark sits in an XML comment, which search engines skip.
// scripts/sitemap.mjs writes the maps, scripts/sitemap-dates.mjs puts the dates in before a publish, and
// scripts/indexnow.mjs and scripts/check-dist.mjs read them.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decode, mainOf } from './standard/rules.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const SITE = 'https://clinx.org';
export const INDEX = 'sitemap.xml';
export const PAGES = 'sitemap-pages.xml';
export const RECORDS = 'sitemap-records.xml';

/**
 * Whether an address is the page of one record. Under /scorecard/<state>/ that is every page but the state's
 * years, its drug list and the pages that have a folder of their own in src/pages.
 */
export function isRecord(address, pages = join(root, 'src', 'pages')) {
  const path = address.replace(SITE, '');
  if (/^\/health-centers\/(records\/(?![a-z]{2}\/)|peers\/|picture\/)[^/]+\//.test(path)) return true;
  const [, state, slug] = /^\/scorecard\/([a-z]{2})\/([^/]+)\//.exec(path) ?? [];
  return Boolean(slug) && !/^\d{4}$/.test(slug) && slug !== 'drugs' && !existsSync(join(pages, 'scorecard', state, slug));
}

/** The number in front of every mark. Raise it when `markOf` changes: marks with different numbers are never compared. */
const MARK_KIND = 1;

/** The side panel of a page (src/components/kit/KSideNav.astro): links to other pages, the same on many pages. */
const PANEL = /<aside\b[^>]*\bclass="k-side"[^>]*>[\s\S]*?<\/aside>/g;
/** The line under a page's first words that says the day of its data (src/components/kit/KHead.astro). */
const DATA_LINE = /<li\b[^>]*>\s*<b\b[^>]*>Data as of<\/b>([\s\S]*?)<\/li>/g;
const DAY = /\d{1,2} [A-Z][a-z]+ \d{4}/g;
/** What a page says about the day it was built, which is another day at every publish. */
const BUILT = /, the day this page was built|\d+ days(?= before this page was built|\s*is how old these files are)/g;

/**
 * A page's mark, from its own words: those inside <main>, without the side panel, styles, scripts and spaces.
 * The day of the page's data and the day it was built are left out wherever its text prints them, so data read
 * again with nothing new in it, or a new build, does not make a new mark. A table's words all count: a day in a
 * row is the row's own, even when it is also the day of the data.
 */
export function markOf(html) {
  const main = mainOf(html)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|template)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(PANEL, '');
  const wordsOf = (part) => decode(part.replace(/<[^>]+>/g, ''));
  const text = wordsOf(main);
  const days = [...main.matchAll(DATA_LINE)].flatMap((m) => m[1].match(DAY) ?? []);
  for (const m of text.matchAll(/(\d{1,2} [A-Z][a-z]+ \d{4}), the day this page was built/g)) days.push(m[1]);
  const cut = (part) => [...new Set(days)].reduce((left, day) => left.replace(new RegExp(`(?<!\\d)${day}`, 'g'), ''), part.replace(BUILT, ''));
  const words = main
    .split(/(<table\b[\s\S]*?<\/table>)/)
    .map((part) => (part.startsWith('<table') ? wordsOf(part) : cut(wordsOf(part))))
    .join('')
    .replace(/\s+/g, '');
  return `${MARK_KIND}.${createHash('sha256').update(words).digest('hex').slice(0, 16)}`;
}

/** Whether two marks were made the same way, so that different marks mean different words. */
export const comparable = (a, b) => Boolean(a && b) && a.split('.')[0] === b.split('.')[0];

const HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n';
const NS = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
const escape = (s) => s.replace(/&/g, '&amp;');

/** One map's text, from entries { address, date?, mark? }. */
export function mapText(entries) {
  const lines = entries.map((e) => `  <url><loc>${escape(e.address)}</loc>${e.date ? `<lastmod>${e.date}</lastmod>` : ''}${e.mark ? `<!--${e.mark}-->` : ''}</url>`);
  return `${HEAD}<urlset ${NS}>\n${lines.join('\n')}\n</urlset>\n`;
}

/** The index's text, from the names of the maps. */
export function indexText(names) {
  return `${HEAD}<sitemapindex ${NS}>\n${names.map((n) => `  <sitemap><loc>${SITE}/${n}</loc></sitemap>`).join('\n')}\n</sitemapindex>\n`;
}

/** The entries of one or more maps' text. */
export function entriesOf(xml) {
  return [...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?(?:\s*<!--([^>]*)-->)?/g)].map((m) => ({
    address: m[1].replace(/&amp;/g, '&'),
    date: m[2],
    mark: m[3],
  }));
}

/** The maps an index names, by file name; null when the text is itself a list of pages. */
export function mapsNamed(xml) {
  if (!xml.includes('<sitemapindex')) return null;
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => {
    const name = m[1].startsWith(`${SITE}/`) ? m[1].slice(SITE.length + 1) : '';
    if (!/^sitemap-[a-z]+\.xml$/.test(name)) throw new Error(`${INDEX}: ${m[1]} is not one of this site's maps`);
    return name;
  });
}

/** The text of every map of a built site, one after another; null when the build has no site map. */
export function builtMaps(dist = join(root, 'dist')) {
  if (!existsSync(join(dist, INDEX))) return null;
  const index = readFileSync(join(dist, INDEX), 'utf8');
  const names = mapsNamed(index);
  return names === null ? index : names.map((n) => readFileSync(join(dist, n), 'utf8')).join('');
}

/** The text of every map of the live site, one after another. Throws when any of them cannot be read or lists no page. */
export async function liveMaps(get = (address) => fetch(address, { signal: AbortSignal.timeout(30_000) })) {
  const read = async (name) => {
    const response = await get(`${SITE}/${name}`);
    if (!response.ok) throw new Error(`the live ${name} answered ${response.status}`);
    return response.text();
  };
  // Something else can come back in a map's place with the same answer code, such as a page that says "try again".
  const listed = (name, text) => {
    if (entriesOf(text).length === 0) throw new Error(`the live ${name} lists no page`);
    return text;
  };
  const index = await read(INDEX);
  const names = mapsNamed(index);
  if (names === null) return listed(INDEX, index);
  if (names.length === 0) throw new Error(`the live ${INDEX} names no map`);
  const maps = [];
  for (const name of names) maps.push(listed(name, await read(name)));
  return maps.join('');
}
