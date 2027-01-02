// The rules that keep moving between pages fast, and the limits that keep it from quietly slowing
// down again. scripts/check-dist.mjs reads the built site with them; tests/speed-rules.test.ts
// checks the rules themselves.
//
// 1. Caching. Files under /_astro/ are named after their contents, so a browser may keep them for a
//    year. Nothing else may be kept that long: a page or a data file must be asked for again. The
//    search index keeps one name through every publish, so it says so outright: ask each time.
// 2. Fetching ahead. public/speculation-rules.json lets a browser fetch a page a moment before a
//    click, and fetch at once the two links a few pages mark once loaded (AHEAD). It must never fetch, or start from, a page that promises no request follows opening a
//    file, nor the contact pages, the search page, the previews, unlisted pages, the program's
//    addresses, downloads, data files or addresses with a query.
// 3. Size. Each kind of page has a ceiling on its HTML and on the files it asks for, set a little
//    above what the largest page of its kind weighed when the ceilings were set.
import { readFileSync } from 'node:fs';

/** The one caching rule for the build's named files. */
export const NAMED_FILES_RULE = { path: '/_astro/*', value: 'public, max-age=31536000, immutable' };
/** Paths that may carry a shorter Cache-Control of their own: icons, pictures and the theme's few lines, a day. The page waits for theme.js before it draws, so it is not asked for again on every click. */
export const DAY_CACHED = ['/favicon.ico', '/favicon.svg', '/favicon-32.png', '/apple-touch-icon.png', '/brand/*', '/founder/*', '/icons/*', '/theme.js', '/home-sites.svg'];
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
  '/tools/fax-desk/',
  '/tools/file-check/',
  '/tools/rebate-cash/',
  '/tools/pharmacy-payments/',
  '/tools/sliding-fee/',
  '/tools/record-reader/',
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
  '/copilot/clinx-agent.zip',
  '/mcp/clinic',
  '/give',
  '/give/',
  '/data/discrepancies.csv',
  '/sitemap.xml',
  '/sitemap-pages.xml',
  '/sitemap-records.xml',
  '/robots.txt',
  '/speculation-rules.json',
  '/laws/?state=ri',
];
/** Ordinary pages that must stay fetchable, so a broken rule cannot pass by fetching nothing. */
export const FETCHED = ['/', '/laws/', '/registry/', '/scorecard/', '/health-centers/records/', '/methods/'];
export const RULES_FILE = '/speculation-rules.json';
/**
 * The two links a page marks once it has loaded, so the rules fetch their pages at once
 * (src/scripts/fetch-ahead.ts reads the same file): on a phone nothing is pointed at before a tap.
 * Each is an ordinary page linked from the page's content; no more than two per page.
 */
export const AHEAD = JSON.parse(readFileSync(new URL('../src/lib/fetch-ahead.json', import.meta.url), 'utf8'));
export const AHEAD_MAX = 2;
/**
 * Pages that are fetched ahead but never prepared (prerendered): the Scorecard's drug lists, up to
 * 2.5 MB of HTML and 80,000 elements, cost a quarter of a second of work to prepare on a fast
 * computer. Every other ordinary page may be prepared once the reader points at or presses its link;
 * its entrance motion waits for the reader to arrive (src/scripts/fetch-ahead.ts).
 */
export const NEVER_PREPARED = ['/scorecard/ri/drugs/', '/scorecard/ri/rhode-island-hospital/drugs/'];
/** The mark, and the only rule allowed to fetch without the reader pointing: it must pick marked links. */
export const AHEAD_MARK = '[data-fetch-ahead]';

/**
 * Ceilings for each page, by kind (see budgetKey): kilobytes of HTML, and the files it asks for as it
 * loads (stylesheets, scripts, preloads, images). Each kilobyte ceiling sits about a fifth above the
 * largest page of its kind in the build of 16 December 2026, and each file count one above the most
 * files any of them asked for. Beside each is what main measured on the same day, and that build.
 * A page that passes one is slower to reach than its kind was: make it lighter, or raise the ceiling
 * here on purpose, with the reason in the commit. A kind of page not listed here gets the default.
 *
 * Every page that offers site search asks for two small files more than main did: the stylesheet
 * that draws the search link and the script that opens search. The search script itself and the
 * dialog's stylesheet load on first use, so no page counts them.
 *
 * Every page also asks for one small file more than it did before 30 December 2026: theme.js, under
 * half a kilobyte, which puts back a reader's choice of dark before the page is drawn. The site's
 * policy allows no script inside a page, so it is a file of its own; every file count rose by one for it.
 */
export const BUDGET_DEFAULT = { kb: 70, requests: 10 };
export const BUDGETS = {
  '/': { kb: 94, requests: 10 }, // 78 KB, 24 KB as sent: the drawn map and the two charts are 60 KB of it, read with no script; the dots are a picture of their own (31 December 2026)
  '/about/': { kb: 57, requests: 11 }, // 55 KB, a third of it the menu and the footer, which gain a link with each new page: the last is the Medicaid pages (31 December 2026)
  '/for-clinics/*/': { kb: 200, requests: 11 }, // each sheet's words for staff, with its sources, for 23 kinds of coverage: 163 KB, 24 KB as sent (31 December 2026)
  '/patients/*/': { kb: 350, requests: 11 }, // every answer for every kind of coverage is in the page, so it works with no script and prints: 23 kinds and up to 69 sheets, 288 KB, 38 KB as sent (31 December 2026)
  '/patients/what-happened/*/': { kb: 195, requests: 11 }, // the same words as the sheets above for one thing that happened: the steps, the calls and a letter for each of 22 kinds of insurance, so they read with no script: 179 KB, 27 KB as sent; a state's own rules are a page each, up to 35 KB (1 January 2027)
  '/your-role/*/*/': { kb: 92, requests: 10 }, // one job in one state, with the law's words under each answer, read with no script: half are under 50 KB, 9 in 10 under 70; the largest is the doctor's, 82 KB (1 January 2027)
  '/your-role/behavioral-health/*/': { kb: 125, requests: 10 }, // the job with the most rules, from holds to duties to warn, for five licenses: 113 KB (1 January 2027)
  '/your-role/billing/*/': { kb: 140, requests: 10 }, // the steps and a letter for each of the plans, for the claims that come back, read with no script: 125 KB (1 January 2027)
  '/your-role/referrals/*/': { kb: 160, requests: 10 }, // the same for a patient the plan can't place: 145 KB (1 January 2027)
  '/your-role/prior-auth/*/': { kb: 235, requests: 10 }, // the same for four things a plan can do: 214 KB, 42 KB as sent (1 January 2027)
  '/ai/': { kb: 170, requests: 17 }, // the section's front page holds its answers, the grid of states and every source with no script
  '/ai/*/': { kb: 165, requests: 12 }, // the policy guide is one page so that it prints as one handout, sources and all, with no script: 151 KB; the investigation is 58 KB
  '/ai/*/*/': { kb: 93, requests: 11 }, // Greenway's is 90 KB since its two further attachments were read (31 December 2026); a tool's label holds the sentences of its contracts and its record, so none waits on a script (Greenway's 84 KB with nine contracts side by side and the corrections of 22 December 2026); the Texas answer 22 KB
  '/bills/': { kb: 120, requests: 12 }, // main 92 KB, 8 files; this build 93 KB, 10 files
  '/bills/*/': { kb: 380, requests: 13 }, // main 314 KB, 9 files; this build 315 KB, 11 files
  '/calendar/': { kb: 190, requests: 12 }, // main 156 KB, 8 files; this build 157 KB, 10 files
  '/calendar/*/': { kb: 160, requests: 11 }, // main 126 KB, 7 files; this build 126 KB, 9 files
  '/contact/': { kb: 28, requests: 10 }, // main 17 KB, 7 files; this build 17 KB, 8 files; the menu and the footer gain a link with each new page (22 December 2026)
  '/contact/*/': { kb: 25, requests: 9 }, // main 16 KB, 6 files; this build 16 KB, 7 files; the menu and the footer gain a link with each new page (22 December 2026)
  '/data/': { kb: 170, requests: 11 }, // every table to download is listed here, with its fingerprint, and each new part adds about 5 KB (the cost per visit files and the charges and payments files on 22 December 2026); the data dictionary has its own page
  '/data/dictionary/': { kb: 125, requests: 11 }, // 103 KB: every column of every file of the 340B dataset, read with no script (22 December 2026)
  '/data/*/': { kb: 47, requests: 11 }, // main 34 KB, 7 files; this build 34 KB, 9 files; 45 KB on /data/assistants/ with the menu and the footer, which gain a link with each new page (23 December 2026)
  '/health-centers/': { kb: 58, requests: 9 }, // ten parts and the files behind each, 52 KB: each part adds a card and its downloads, about 3 KB (22 December 2026)
  '/health-centers/*/': { kb: 390, requests: 13 }, // the records index is the largest: 374 KB, 12 files, 57 KB as sent; each of its 1,377 names says whether its cost table is withheld, for the choice beside the search box
  '/health-centers/*/*/': { kb: 1100, requests: 14 }, // main 916 KB, 10 files; this build 917 KB, 12 files
  '/health-centers/*/centers/': { kb: 1250, requests: 14 }, // every health center in one list that reads whole with no script: 1,356 rows of six figures for the care each reported, 1130 KB, 100 KB as sent; the list of record systems 931 KB
  '/health-centers/*/*/*/': { kb: 970, requests: 11 }, // main 800 KB, 7 files; this build 800 KB, 9 files
  '/health-centers/picture/': { kb: 320, requests: 14 }, // 288 KB: one center's map at full size, drawn, and the 27 health centers with no picture
  '/health-centers/picture/*/': { kb: 1600, requests: 15 }, // 1,350 pages: half are under 250 KB, 9 in 10 under 450; the largest, 1,360 KB and about 240 KB as sent, is a center with patients from 893 ZIP codes, whose drawn map and whose table of every ZIP code are both there with no script
  '/laws/': { kb: 90, requests: 11 }, // 74 KB: the drawn map is 30 KB of it, and the table of the states reads with no script
  '/laws/*/': { kb: 110, requests: 11 }, // 91 KB for the kind with the most laws, a state's page is up to 70 KB: the drawn map is 30 KB of each
  '/laws/delivery-and-payment/': { kb: 135, requests: 11 }, // 133 KB: the drawn map is 30 KB of it, and the 51 rows with their dates and the words of 19 laws and court orders read with no script
  '/laws/when-broken/': { kb: 190, requests: 12 }, // 179 KB, 11 files, four of them styles and one each for the filter, the sorting and the parts that open: the drawn map is 30 KB of it, and the 78 laws, the federal rule and what was left unread read with no script (23 December 2026)
  '/methods/': { kb: 390, requests: 10 }, // 371 KB: how every part is made, on one page that reads with no script; each new part adds a section (22 December 2026)
  '/notices/': { kb: 140, requests: 11 }, // main 111 KB, 7 files; this build 111 KB, 9 files
  '/preview/*/': { kb: 170, requests: 17 }, // main 125 KB, 12 files; this build 134 KB, 15 files
  '/preview/*/*/': { kb: 82, requests: 12 }, // 81 KB, 11 files: the sample tool page shows every part of the kit and a row for each template, about 440 bytes a row, and nine templates came with the role pages and the patients' "What happened?" (1 January 2027); the menu and the footer gain a link with each new page (22 December 2026)
  '/preview/*/*/*/': { kb: 33, requests: 11 }, // main 22 KB, 6 files; this build 30 KB, 9 files; the menu and the footer gain a link with each new page (22 December 2026)
  '/privacy/': { kb: 35, requests: 9 }, // main 21 KB, 5 files; this build 22 KB, 7 files; the menu and the footer gain a link with each new page (22 December 2026)
  '/products/': { kb: 25, requests: 10 }, // main 15 KB, 6 files; this build 16 KB, 8 files; the menu and the footer gain a link with each new page (22 December 2026)
  '/rebate-pilot/': { kb: 66, requests: 10 }, // main 39 KB, 6 files; 54 KB with the page's opening and the patient links (30 December 2026); about 63 KB with each maker's plan, its mailbox and what HRSA's page adds (31 December 2026); the menu and the footer gain a link with each new page (22 December 2026)
  '/registry/': { kb: 750, requests: 10 }, // main 621 KB, 6 files; this build 621 KB, 8 files
  '/reporters/': { kb: 105, requests: 13 }, // 89 KB, 11 files: a row of links for each of 59 states and territories, read with no script
  '/registry/*/': { kb: 140, requests: 12 }, // 120 KB: five figures for each of 54 places, the 27 pharmacies and the words of 22 laws, read with no script; one page today, and a second page of this kind should be measured before it uses this
  '/scorecard/': { kb: 220, requests: 14 }, // main 167 KB, 10 files; this build 176 KB, 12 files
  '/scorecard/*/': { kb: 230, requests: 12 }, // main 184 KB, 7 files; this build 188 KB, 10 files
  '/scorecard/*/accounting/': { kb: 200, requests: 12 }, // 175 KB: a row for each filer with its own words, read with no script
  '/scorecard/*/money/': { kb: 240, requests: 12 }, // 213 KB: a row for each filer with its three amounts and its fee, read with no script
  '/scorecard/*/*/': { kb: 120, requests: 11 }, // main 93 KB, 7 files; this build 93 KB, 9 files
  '/scorecard/*/*/drugs/': { kb: 1150, requests: 13 }, // before the kit 926 KB, 8 files; on the kit 1048 KB, 11 files: the rows' filter, the sorting and the sum of the rows shown are three small scripts, not one
  '/scorecard/*/drugs/': { kb: 3050, requests: 12 }, // before the kit 2543 KB, 8 files; on the kit 2104 KB, 10 files, for the same reason
  '/search/': { kb: 120, requests: 10 }, // 97 KB: its list of pages, read with no script, grows with every section and every new page, and with the week's bills and notices, so a busy week has room (January 1, 2027)
  '/sponsors/': { kb: 25, requests: 9 }, // main 16 KB, 5 files; this build 17 KB, 7 files; 20 KB now, because the menu and the footer gain a link with each page
  '/terms/': { kb: 35, requests: 9 }, // main 24 KB, 5 files; this build 25 KB, 7 files; the menu and the footer gain a link with each new page (22 December 2026)
  '/tools/': { kb: 43, requests: 9 }, // main 16 KB, 5 files; this build 23 KB, 7 files; 32 KB with a fourth tool, whose card draws the pages of its sample; 39 KB with the rows for the front desk and the records office (23 December 2026)
  '/tools/*/': { kb: 48, requests: 11 }, // 40 KB, 9 files; the menu and the footer gain a link with each new page (22 December 2026)
  '/writing/': { kb: 33, requests: 9 }, // main 20 KB, 5 files; this build 20 KB, 7 files; 27 KB with three more pieces: who pays when AI goes wrong, and the two on Ohio's 340B money (22 December 2026); 28 KB with the four new health centers pages in the menu and the foot
  '/writing/*/': { kb: 110, requests: 12 }, // main 83 KB, 8 files; this build 83 KB, 10 files
  '/writing/*/*/': { kb: 28, requests: 10 }, // main 17 KB, 7 files; this build 18 KB, 8 files; the menu and the footer gain a link with each new page (22 December 2026)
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
  [AHEAD_MARK]: (link) => link.marked,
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
export function linkTo(href, { download = false, onUnlistedPage = false, marked = false } = {}) {
  const url = new URL(href, 'https://clinx.org');
  return { pathname: url.pathname, search: url.search, sameSite: url.origin === 'https://clinx.org', download, onUnlistedPage, marked };
}

/** True when the rules would let a browser fetch this link ahead. */
export function fetchedAhead(rules, link) {
  return [...(rules.prerender ?? []), ...(rules.prefetch ?? [])].some((rule) => rule.source === 'document' && test(rule.where ?? { href_matches: '/*' }, link));
}

/** What is wrong with the rules for fetching ahead, given the rules file and _headers. */
export function speculationProblems(rules, headersText) {
  const out = [];
  const kinds = Object.keys(rules);
  if (kinds.some((k) => k !== 'prefetch' && k !== 'prerender')) out.push(`the rules may only fetch pages or prepare them, not ${kinds.filter((k) => k !== 'prefetch' && k !== 'prerender').join(', ')}`);
  for (const rule of rules.prerender ?? []) {
    if (rule.source !== 'document') out.push('a rule that prepares pages must pick links from the page (source "document")');
    if (!['moderate', 'conservative'].includes(rule.eagerness)) out.push(`a page is prepared only when the reader points at or presses its link (moderate or conservative), not "${rule.eagerness}"`);
    try {
      for (const href of NEVER_PREPARED) if (fetchedAhead({ prerender: [rule] }, linkTo(href)) || fetchedAhead({ prerender: [rule] }, linkTo(href, { marked: true }))) out.push(`the rules would prepare ${href}, which is only ever fetched`);
    } catch (e) {
      out.push(`a rule that prepares pages could not be read: ${e.message}`);
    }
  }
  for (const rule of rules.prefetch ?? []) {
    if (rule.source !== 'document') out.push('each rule must pick links from the page (source "document"), not list addresses');
    const marked = (rule.where?.and ?? []).some((w) => w.selector_matches === AHEAD_MARK);
    if (rule.eagerness === 'immediate' && !marked) out.push(`eagerness "immediate" is only for links marked ${AHEAD_MARK}`);
    else if (!['moderate', 'conservative', 'immediate'].includes(rule.eagerness)) out.push(`eagerness "${rule.eagerness}" fetches pages the reader has not pointed at; use moderate or conservative`);
  }
  try {
    for (const href of NEVER_FETCHED) for (const marked of [false, true]) if (fetchedAhead(rules, linkTo(href, { marked }))) out.push(`the rules would fetch ${href} ahead${marked ? ' when marked' : ''}`);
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

/** The list of links marked to fetch ahead (AHEAD): two at most per page, each an ordinary page of this site. */
export function aheadProblems(ahead = AHEAD) {
  const out = [];
  for (const [page, urls] of Object.entries(ahead)) {
    if (!Array.isArray(urls) || urls.length === 0) out.push(`${page}: names no page`);
    else if (urls.length > AHEAD_MAX) out.push(`${page}: names ${urls.length} pages; at most ${AHEAD_MAX}`);
    for (const url of urls ?? []) {
      if (typeof url !== 'string' || !url.startsWith('/') || url.startsWith('//') || /[?#.]/.test(url) || !url.endsWith('/')) out.push(`${page}: ${url} is not one of this site's pages`);
      else if (NEVER_FETCHED.includes(url) || NO_START.some((p) => readPattern(p)(new URL(url, 'https://clinx.org')))) out.push(`${page}: ${url} is never fetched ahead`);
    }
    if (NO_START.some((p) => readPattern(p)(new URL(page, 'https://clinx.org')))) out.push(`${page} may not start fetches`);
  }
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

/** The ceiling for a page at this path: its own, or that of its section, with a star for each level under it. */
export function budgetFor(path) {
  return BUDGETS[path] ?? BUDGETS[path.replace(/[^/]+\/$/, '*/')] ?? BUDGETS[budgetKey(path, true)] ?? BUDGETS[budgetKey(path, false)] ?? BUDGET_DEFAULT;
}

/**
 * The key of a page's kind: its section, with a star for each level under it. With `named`, a page two
 * or more levels down keeps its last part (the Scorecard's drug lists are /scorecard/ * /drugs/), so a
 * kind far heavier than its neighbors can have a ceiling of its own.
 */
export function budgetKey(path, named) {
  const segs = path.split('/').filter(Boolean);
  if (segs.length === 0) return '/';
  if (named && segs.length >= 3) return `/${segs[0]}/${'*/'.repeat(segs.length - 2)}${segs.at(-1)}/`;
  return `/${segs[0]}/${'*/'.repeat(segs.length - 1)}`;
}
