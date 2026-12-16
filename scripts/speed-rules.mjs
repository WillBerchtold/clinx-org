// The rules that keep moving between pages fast, and the limits that keep it from quietly slowing
// down again. scripts/check-dist.mjs reads the built site with them; tests/speed-rules.test.ts
// checks the rules themselves.
//
// 1. Caching. Files under /_astro/ are named after their contents, so a browser may keep them for a
//    year. Nothing else may be kept that long: a page or a data file must be asked for again. The
//    search index keeps one name through every publish, so it says so outright: ask each time.
// 2. Fetching ahead. public/speculation-rules.json lets a browser fetch a page a moment before a
//    click. It must never fetch, or start from, a page that promises no request follows opening a
//    file, nor the contact pages, the search page, the previews, unlisted pages, the program's
//    addresses, downloads, data files or addresses with a query.
// 3. Size. Each kind of page has a ceiling on its HTML and on the files it asks for, set a little
//    above what the largest page of its kind weighed when the ceilings were set.

/** The one caching rule for the build's named files. */
export const NAMED_FILES_RULE = { path: '/_astro/*', value: 'public, max-age=31536000, immutable' };
/** Paths that may carry a shorter Cache-Control of their own: icons and pictures, a day. */
export const DAY_CACHED = ['/favicon.ico', '/favicon.svg', '/favicon-32.png', '/apple-touch-icon.png', '/brand/*', '/founder/*', '/icons/*'];
export const DAY_VALUE = 'public, max-age=86400';
/**
 * Files with a fixed name that a page loads as a script: a browser must ask the site each time
 * whether they changed (a short answer when they did not), so a publish is never read against an old copy.
 */
export const ALWAYS_ASK = ['/search-index.js'];
export const ALWAYS_ASK_VALUE = 'no-cache';
/** A file the build names after its contents: a dot or dash, then the 8-character fingerprint. */
export const NAMED_FILE = /[.-][A-Za-z0-9_-]{8}\.(css|js|woff2)$/;

/** Pages that must not start fetching ahead: the rule must be removed for them in _headers. */
export const NO_START = ['/tools/*', '/writing/no-phi/*', '/writing/check-a-page/*', '/contact/*', '/search/*', '/preview/*'];
/** Addresses that must never be fetched ahead, from any page. */
export const NEVER_FETCHED = [
  '/tools/',
  '/tools',
  '/tools/file-check/',
  '/tools/schedule-designer/',
  '/tools/schedule-designer/clinx-schedule-designer',
  '/tools/schedule-designer/clinx-schedule-designer.html',
  '/writing/no-phi/',
  '/writing/no-phi/demo/',
  '/writing/check-a-page/',
  '/contact/',
  '/contact',
  '/contact/sent/',
  '/contact/problem/',
  '/search/',
  '/preview/standard/',
  '/api/contact',
  '/mcp',
  '/give',
  '/give/',
  '/data/discrepancies.csv',
  '/sitemap.xml',
  '/robots.txt',
  '/speculation-rules.json',
  '/laws/?state=ri',
];
/** Ordinary pages that must stay fetchable, so a broken rule cannot pass by fetching nothing. */
export const FETCHED = ['/', '/laws/', '/registry/', '/scorecard/', '/health-centers/records/', '/methods/'];
export const RULES_FILE = '/speculation-rules.json';

/**
 * Ceilings for each page, by section and depth (a star stands for one level of the address, so the
 * key for /scorecard/ri/ is the section with one star): kilobytes of HTML, and the files it asks for as it loads (stylesheets, scripts,
 * preloads, images). Each was set on 16 December 2026 at about a fifth above the largest page of its
 * kind, and one file above the most files any of them asked for. A page that passes one is slower
 * to reach than its kind was: make it lighter, or raise the ceiling here on purpose, with the reason
 * in the commit. A kind of page not listed here gets the default.
 *
 * Raised later the same day, each again to one file above the most any page of its kind asks for:
 * every page that has site search asks for two more files, its stylesheet and its script (the same
 * two everywhere, named after their contents, so a browser keeps them for a year once it has them);
 * the Scorecard's state pages ask for one more, the script that opens more of a list (KMore), and
 * the standard's previews one more, the stylesheet of the choice cards; a tool page asks for the
 * search stylesheet only. The Tools page was raised to 28 KB for the drawings on its three cards.
 */
export const BUDGET_DEFAULT = { kb: 200, requests: 10 };
export const BUDGETS = {
  '/': { kb: 80, requests: 9 },
  '/about/': { kb: 40, requests: 10 },
  '/bills/*/': { kb: 380, requests: 12 },
  '/bills/': { kb: 120, requests: 11 },
  '/calendar/*/': { kb: 160, requests: 10 },
  '/calendar/': { kb: 190, requests: 11 },
  '/contact/*/': { kb: 20, requests: 8 },
  '/contact/': { kb: 30, requests: 9 },
  '/corrections/': { kb: 110, requests: 8 },
  '/data/*/': { kb: 50, requests: 10 },
  '/data/': { kb: 170, requests: 10 },
  '/health-centers/*/*/*/': { kb: 960, requests: 10 },
  '/health-centers/*/*/': { kb: 1100, requests: 13 },
  '/health-centers/*/': { kb: 340, requests: 12 },
  '/health-centers/': { kb: 40, requests: 8 },
  '/laws/*/': { kb: 80, requests: 10 },
  '/laws/': { kb: 50, requests: 10 },
  '/methods/': { kb: 370, requests: 9 },
  '/notices/': { kb: 140, requests: 10 },
  '/preview/*/*/*/': { kb: 30, requests: 10 },
  '/preview/*/*/': { kb: 60, requests: 11 },
  '/preview/*/': { kb: 150, requests: 16 },
  '/privacy/': { kb: 30, requests: 8 },
  '/products/': { kb: 20, requests: 9 },
  '/rebate-pilot/': { kb: 50, requests: 9 },
  '/registry/': { kb: 750, requests: 9 },
  '/scorecard/*/*/*/': { kb: 1110, requests: 9 },
  '/scorecard/*/*/': { kb: 3050, requests: 10 },
  '/scorecard/*/': { kb: 230, requests: 11 },
  '/scorecard/': { kb: 210, requests: 13 },
  '/sponsors/': { kb: 20, requests: 8 },
  '/terms/': { kb: 30, requests: 8 },
  '/tools/*/': { kb: 40, requests: 10 },
  '/tools/': { kb: 28, requests: 8 },
  '/writing/*/*/': { kb: 30, requests: 9 },
  '/writing/*/': { kb: 100, requests: 11 },
  '/writing/': { kb: 30, requests: 8 },
};

/** The rules of a _headers file: each path with its indented lines. */
export function headerRules(text) {
  const rules = [];
  for (const line of text.split('\n')) {
    if (/^\s*(#|$)/.test(line)) continue;
    if (/^\S/.test(line)) rules.push({ path: line.trim(), lines: [] });
    else if (rules.length > 0) rules[rules.length - 1].lines.push(line.trim());
  }
  return rules;
}

/** What is wrong with the caching rules, given _headers and the names of the files in /_astro/. */
export function cachingProblems(headersText, astroNames) {
  const out = [];
  const rules = headerRules(headersText);
  const named = rules.filter((r) => r.path === NAMED_FILES_RULE.path);
  const value = named.flatMap((r) => r.lines).filter((l) => /^Cache-Control:/i.test(l));
  if (value.length !== 1 || value[0].replace(/^Cache-Control:\s*/i, '') !== NAMED_FILES_RULE.value) {
    out.push(`_headers must give ${NAMED_FILES_RULE.path} exactly one line "Cache-Control: ${NAMED_FILES_RULE.value}"`);
  }
  for (const path of ALWAYS_ASK) {
    const cc = rules.filter((r) => r.path === path).flatMap((r) => r.lines).filter((l) => /^Cache-Control:/i.test(l));
    if (cc.length !== 1 || cc[0].replace(/^Cache-Control:\s*/i, '') !== ALWAYS_ASK_VALUE) out.push(`_headers must give ${path} exactly one line "Cache-Control: ${ALWAYS_ASK_VALUE}"`);
  }
  for (const r of rules) {
    const cc = r.lines.filter((l) => /^Cache-Control:/i.test(l));
    if (cc.length === 0 || r.path === NAMED_FILES_RULE.path || ALWAYS_ASK.includes(r.path)) continue;
    // The host joins the values of two rules that set the same header, so no wider rule may set it.
    if (!DAY_CACHED.includes(r.path)) out.push(`_headers sets Cache-Control on ${r.path}; only the named files and the icons and pictures may be kept`);
    else if (cc.length !== 1 || cc[0].replace(/^Cache-Control:\s*/i, '') !== DAY_VALUE) out.push(`_headers must keep ${r.path} for a day only ("Cache-Control: ${DAY_VALUE}")`);
  }
  for (const name of astroNames) {
    if (!NAMED_FILE.test(name)) out.push(`/_astro/${name} is not named after its contents, so it must not be kept for a year`);
  }
  return out;
}

/**
 * A URL pattern as the rules file writes it, turned into a test. Only the forms the file uses are
 * read: literal text, `*` (anything), `{/*}?` (nothing, or a slash and anything), a group in
 * brackets holding a regular expression, which may be followed by `?` (optional), and a final `\?`
 * (no query). Anything else is refused, so a new form cannot be read wrongly here.
 */
export function readPattern(pattern) {
  let p = pattern;
  let noQuery = false;
  if (p.endsWith('\\?')) {
    noQuery = true;
    p = p.slice(0, -2);
  }
  if (!p.startsWith('/')) throw new Error(`pattern ${pattern}: must start with /`);
  let re = '';
  for (let i = 0; i < p.length; i += 1) {
    if (p.startsWith('{/*}?', i)) {
      re += '(?:/.*)?';
      i += 4;
    } else if (p[i] === '(') {
      const end = p.indexOf(')', i);
      const inner = p.slice(i + 1, end);
      if (end < 0 || inner.includes('(')) throw new Error(`pattern ${pattern}: a group this check does not read`);
      re += `(?:${inner})`;
      i = end;
      if (p[i + 1] === '?') {
        re += '?';
        i += 1;
      }
    } else if (p[i] === '*') re += '.*';
    else if (/[{}()?:+\\]/.test(p[i])) throw new Error(`pattern ${pattern}: the form at "${p.slice(i)}" is not one this check reads`);
    else re += p[i].replace(/[.^$|[\]]/g, '\\$&');
  }
  const path = new RegExp(`^${re}$`);
  // With no query part written, a URL pattern matches any query.
  return (url) => path.test(url.pathname) && (!noQuery || url.search === '');
}

/** The link conditions the rules file may use, as plain tests of a link. */
const SELECTORS = {
  '[download]': (link) => link.download,
  ':root:has(meta[name=robots][content*=noindex]) *': (link) => link.onUnlistedPage,
};

function test(where, link) {
  if ('and' in where) return where.and.every((w) => test(w, link));
  if ('or' in where) return where.or.some((w) => test(w, link));
  if ('not' in where) return !test(where.not, link);
  if ('href_matches' in where) {
    const list = Array.isArray(where.href_matches) ? where.href_matches : [where.href_matches];
    if (list.some((p) => typeof p !== 'string')) throw new Error('href_matches: only written patterns are read');
    return link.sameSite && list.some((p) => readPattern(p)(link));
  }
  if ('selector_matches' in where) {
    const list = Array.isArray(where.selector_matches) ? where.selector_matches : [where.selector_matches];
    return list.some((s) => {
      if (!(s in SELECTORS)) throw new Error(`selector_matches: "${s}" is not one this check reads`);
      return SELECTORS[s](link);
    });
  }
  throw new Error(`a condition this check does not read: ${JSON.stringify(where)}`);
}

/** A link as the rules see it. `href` is a site path, with or without a query, or a full address. */
export function linkTo(href, { download = false, onUnlistedPage = false } = {}) {
  const url = new URL(href, 'https://clinx.org');
  return { pathname: url.pathname, search: url.search, sameSite: url.origin === 'https://clinx.org', download, onUnlistedPage };
}

/** True when the rules would let a browser fetch this link ahead. */
export function fetchedAhead(rules, link) {
  if (rules.prerender) return true;
  return (rules.prefetch ?? []).some((rule) => rule.source === 'document' && test(rule.where ?? { href_matches: '/*' }, link));
}

/** What is wrong with the rules for fetching ahead, given the rules file and _headers. */
export function speculationProblems(rules, headersText) {
  const out = [];
  const kinds = Object.keys(rules);
  if (kinds.some((k) => k !== 'prefetch')) out.push(`the rules may only fetch pages (prefetch), not ${kinds.filter((k) => k !== 'prefetch').join(', ')}: a page made ready in the background runs its scripts before the reader arrives`);
  for (const rule of rules.prefetch ?? []) {
    if (rule.source !== 'document') out.push('each rule must pick links from the page (source "document"), not list addresses');
    if (!['moderate', 'conservative'].includes(rule.eagerness)) out.push(`eagerness "${rule.eagerness}" fetches pages the reader has not pointed at; use moderate or conservative`);
  }
  try {
    for (const href of NEVER_FETCHED) if (fetchedAhead(rules, linkTo(href))) out.push(`the rules would fetch ${href} ahead`);
    for (const href of ['/laws/', 'https://example.org/']) if (fetchedAhead(rules, linkTo(href, { download: true }))) out.push(`the rules would fetch a download link (${href}) ahead`);
    if (fetchedAhead(rules, linkTo('/laws/', { onUnlistedPage: true }))) out.push('the rules would fetch ahead from a page search engines are asked not to list');
    if (fetchedAhead(rules, linkTo('https://example.org/'))) out.push('the rules would fetch another site ahead');
    for (const href of FETCHED) if (!fetchedAhead(rules, linkTo(href))) out.push(`the rules no longer fetch ${href} ahead; check that they still work at all`);
  } catch (e) {
    out.push(`the rules file could not be read: ${e.message}`);
  }
  const header = headerRules(headersText);
  const all = header.find((r) => r.path === '/*');
  if (!all || !all.lines.includes(`Speculation-Rules: "${RULES_FILE}"`)) out.push(`_headers must name the rules file on every page: "Speculation-Rules: \\"${RULES_FILE}\\"" under /*`);
  for (const path of NO_START) {
    const rule = header.find((r) => r.path === path);
    if (!rule || !rule.lines.includes('! Speculation-Rules')) out.push(`_headers must remove the rules for ${path} ("! Speculation-Rules")`);
  }
  const file = header.find((r) => r.path === RULES_FILE);
  if (!file || !file.lines.includes('Content-Type: application/speculationrules+json')) out.push(`_headers must send ${RULES_FILE} as application/speculationrules+json`);
  return out;
}

/** The files a page asks for as it loads: stylesheets, scripts, preloads and images. */
export function pageRequests(html) {
  const found = new Set();
  for (const m of html.matchAll(/<link\b[^>]*\brel="(?:stylesheet|preload|modulepreload)"[^>]*>/g)) {
    const href = /\bhref="([^"]+)"/.exec(m[0]);
    if (href) found.add(href[1]);
  }
  for (const m of html.matchAll(/<(?:script|img)\b[^>]*\bsrc="([^"]+)"/g)) found.add(m[1]);
  return found.size;
}

/** The ceiling for a page at this path: its section, with a star for each level under it. */
export function budgetFor(path) {
  const segs = path.split('/').filter(Boolean);
  const key = segs.length === 0 ? '/' : `/${segs[0]}/${'*/'.repeat(segs.length - 1)}`;
  return BUDGETS[key] ?? BUDGET_DEFAULT;
}
