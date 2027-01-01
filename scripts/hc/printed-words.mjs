// The words of the health centers pages that scripts/check-dist.mjs lets through its banned-word rule.
//
// In plain words: the rule refuses the words best, highest, lowest, worst and "top " in any page's text. Three
// kinds of text on the health centers pages are an agency's own and are printed as published:
//   1. two of HRSA's own line titles in the records workbooks, which hold the word "best" (on the page of patients
//      by year only the one on language, which that page quotes to say that HRSA changed it; on the page of report
//      changes that one too, and the first words of the other, for the same reason),
//   2. the name, street and city of a health center or of one of its sites, as HRSA's files print them
//      (a health center in Broad Top, Pennsylvania, for example), on the records, the federal
//      grants, the care, the insurance, the charges and payments, the record systems and the peers pages, and as CMS's cost report file
//      prints them on the cost per visit pages, which set its capitals as ordinary words,
//   3. the paragraphs of HRSA's own descriptions and eligibility texts on the funding pages, and
//   4. the names in HRSA's shortage area and site files (of a designation, a site or a health center), as the
//      shortage area pages and the list of every health center's sites print them, and
//   5. the names of towns, sites and health centers on the clinic picture's pages and maps, from HRSA's site file
//      and the Census Bureau's lists of places (Rocky Top in Tennessee, for example), and the same names on the
//      role pages.
// Exactly that text is let through, on exactly those pages. ClinX's own sentences on the same pages are still
// held to the rule: only a stretch of text equal to the agency's phrase is taken out before the rule is applied.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { csvRows } from './areas.mjs';
import { parseCsv } from './records.mjs';

/** The words the page check refuses. The same expression is in scripts/check-dist.mjs and src/lib/hc-funding.ts. */
export const BANNED = /\b(?:highest|lowest|worst|best)\b|\btop\s/i;

export const RECORDS_PAGES = '/health-centers/records/';
export const GRANTS_PAGES = '/health-centers/federal-grants/';
export const CARE_PAGES = '/health-centers/care/';
export const INSURANCE_PAGES = '/health-centers/insurance/';
export const COST_PAGES = '/health-centers/cost-per-visit/';
export const PAYERS_PAGES = '/health-centers/payers/';
export const SYSTEMS_PAGES = '/health-centers/record-systems/';
export const PATIENTS_PAGE = '/health-centers/patients/index.html';
export const REPORT_CHANGES_PAGE = '/health-centers/report-changes/index.html';
export const PEERS_PAGES = '/health-centers/peers/';
export const SITES_LIST_PAGE = '/health-centers/sites/centers/index.html';
export const FUNDING_PAGES = '/health-centers/funding/';
export const AREAS_PAGES = '/health-centers/shortage-areas/';
/** The work rule's pages list the same health centers as the records, by the same published names and cities. */
export const WORK_RULE_PAGES = '/health-centers/work-rule/';
export const PICTURE_PAGES = '/health-centers/picture/';
/** The role pages list a state's health centers, and the towns their patients live in, by the same names. */
export const ROLE_PAGES = '/your-role/';

/** HRSA's own titles, as its workbooks print them, that hold a banned word. Longer first. */
export const RECORDS_TITLES = [
  'If yes, which category best describes your health center’s role in the health professional education/training process? (Select all that apply.)',
  'Patients Best Served in a Language Other than English',
];
/** The one title the page of patients by year quotes. */
export const LANGUAGE_TITLE = 'Patients Best Served in a Language Other than English';
/** The part of the other title that the page of report changes quotes: HRSA changed the word after "which". */
export const CATEGORY_WORDS = 'which category best describes your health center’s';

const escapeHtml = (t) => t.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const both = (words) => [...new Set([words, escapeHtml(words)])];

/** One paragraph for each line of a text, spaces gathered, as the funding pages print them. */
export function paragraphsOf(body) {
  return String(body)
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line !== '');
}

/** The paragraphs of HRSA's descriptions and eligibility texts that hold a banned word, read from the copied file. */
export function fundingParagraphs(root) {
  const file = join(root, 'src', 'data', 'health-centers', 'funding', 'opportunities.json');
  if (!existsSync(file)) return [];
  const rows = JSON.parse(readFileSync(file, 'utf8'));
  const list = Array.isArray(rows) ? rows : rows.opportunities;
  return [...new Set(list.flatMap((o) => [o.description, o.eligibility].flatMap((t) => paragraphsOf(t ?? ''))))].filter((p) => BANNED.test(p));
}

/** The columns of HRSA's lists of health centers and of sites that hold a name or a place. */
export const NAME_COLUMNS = ['name_as_published', 'street', 'address_line_2', 'city'];
export const SITE_NAME_COLUMNS = ['site_name', 'operated_by', 'street', 'city'];

/**
 * The names and places HRSA's files print for a health center or a site that hold a banned word, read from
 * the copied files. `centersCsv` is the text of health-centers.csv and `centerDocs` the parsed center files.
 */
export function namesWithBannedWord(centersCsv, centerDocs) {
  const found = new Set();
  const take = (words) => {
    if (typeof words === 'string' && BANNED.test(`${words} `)) found.add(words);
  };
  for (const row of parseCsv(centersCsv).records) for (const column of NAME_COLUMNS) take(row[column]);
  for (const doc of centerDocs) {
    for (const year of Object.values(doc.years ?? {})) {
      const columns = year.sites?.columns ?? [];
      const at = SITE_NAME_COLUMNS.map((c) => columns.indexOf(c)).filter((i) => i >= 0);
      for (const site of year.sites?.rows ?? []) for (const i of at) take(site[i]);
    }
  }
  return [...found];
}

/** The same, from the site's copy of the records. */
export function recordsNames(root) {
  const dir = join(root, 'src', 'data', 'health-centers', 'records');
  const list = join(dir, 'health-centers.csv');
  if (!existsSync(list)) return [];
  const folder = join(dir, 'centers');
  const docs = existsSync(folder) ? readdirSync(folder).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(folder, f), 'utf8'))) : [];
  return namesWithBannedWord(readFileSync(list, 'utf8'), docs);
}

/** The name columns of the shortage area tables. In changes.csv, a before or after value counts only on a row whose field is a name. */
export const AREAS_NAME_COLUMNS = { 'recent.csv': ['name'], 'proposed.csv': ['name'], 'sites-recent.csv': ['site_name', 'health_center_name'], 'changes.csv': ['name'] };
export const AREAS_NAME_FIELDS = ['name', 'site_name', 'health_center_name'];

/** The name columns of the counts of sites and designations beside them (src/data/health-centers/area-sites/). */
export const AREA_SITES_NAME_COLUMNS = { 'centers.csv': ['name'], 'own-withdrawn.csv': ['name', 'city', 'same_address_centers'], 'sites.csv': ['site_name', 'city'] };

/** The names in the site's copy of the shortage area tables that hold a banned word. */
export function areasNames(root) {
  const found = new Set();
  const files = [...Object.entries(AREAS_NAME_COLUMNS).map((e) => ['areas', ...e]), ...Object.entries(AREA_SITES_NAME_COLUMNS).map((e) => ['area-sites', ...e])];
  for (const [part, file, columns] of files) {
    const path = join(root, 'src', 'data', 'health-centers', part, file);
    if (!existsSync(path)) continue;
    const [head, ...rows] = csvRows(readFileSync(path, 'utf8'));
    const at = columns.map((c) => head.indexOf(c)).filter((i) => i >= 0);
    const field = head.indexOf('field');
    const values = file === 'changes.csv' ? [head.indexOf('before'), head.indexOf('after')] : [];
    for (const row of rows) {
      const cells = [...at, ...(AREAS_NAME_FIELDS.includes(row[field]) ? values : [])];
      for (const i of cells) if (typeof row[i] === 'string' && BANNED.test(`${row[i]} `)) found.add(row[i]);
    }
  }
  return [...found];
}

/** The names and cities in CMS's cost report file that hold a banned word. The file prints them in capitals. */
export function costReportNames(root) {
  const paths = ['centers.csv', 'other-names.csv'].map((name) => join(root, 'src', 'data', 'medicare-cost-reports', name)).filter((path) => existsSync(path));
  return [...new Set(paths.flatMap((path) => parseCsv(readFileSync(path, 'utf8')).records).flatMap((r) => [r.name_as_filed, r.city_as_filed]).filter((w) => BANNED.test(`${w} `)))];
}
const escapeRule = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The names on the clinic picture that hold a banned word, as its data files print them. */
export function pictureNames(root) {
  const names = { 'sites.csv': ['name', 'city'], 'towns.csv': ['name'], 'zip-areas.csv': ['town', 'county'] };
  const found = new Set();
  for (const [file, columns] of Object.entries(names)) {
    const path = join(root, 'src', 'data', 'health-centers', 'picture', file);
    if (!existsSync(path)) continue;
    for (const row of parseCsv(readFileSync(path, 'utf8')).records) for (const c of columns) if (BANNED.test(`${row[c]} `)) found.add(row[c]);
  }
  return [...found];
}

/** Everything the allowance needs, read once. */
export function printedHcWords(root) {
  return {
    picture: [...recordsNames(root), ...pictureNames(root)].flatMap(both).sort((a, b) => b.length - a.length),
    records: [...RECORDS_TITLES, ...recordsNames(root)].flatMap(both).sort((a, b) => b.length - a.length),
    names: recordsNames(root).flatMap(both).sort((a, b) => b.length - a.length),
    funding: fundingParagraphs(root).flatMap(both).sort((a, b) => b.length - a.length),
    costs: costReportNames(root).flatMap(both).sort((a, b) => b.length - a.length),
    areas: areasNames(root).flatMap(both).sort((a, b) => b.length - a.length),
    names: recordsNames(root).flatMap(both).sort((a, b) => b.length - a.length),
  };
}

/** The page's text with the agency's own phrases taken out, where the page is one that prints them. */
export function withoutPrintedHcWords(page, text, words) {
  let checked = text;
  if (page.startsWith(RECORDS_PAGES)) for (const phrase of words.records) checked = checked.replaceAll(phrase, ' ');
  if (page === PATIENTS_PAGE || page === REPORT_CHANGES_PAGE) checked = checked.replaceAll(LANGUAGE_TITLE, ' ');
  if (page === REPORT_CHANGES_PAGE) for (const words of both(CATEGORY_WORDS)) checked = checked.replaceAll(words, ' ');
  if (page.startsWith(GRANTS_PAGES) || page.startsWith(CARE_PAGES) || page.startsWith(INSURANCE_PAGES) || page.startsWith(PAYERS_PAGES) || page.startsWith(SYSTEMS_PAGES) || page.startsWith(PEERS_PAGES)) for (const name of words.names ?? []) checked = checked.replaceAll(name, ' ');
  // The picture sets HRSA's capitals as ordinary words.
  if (page.startsWith(PICTURE_PAGES) || page.startsWith(ROLE_PAGES)) for (const name of words.picture ?? []) checked = checked.replace(new RegExp(escapeRule(name), 'gi'), ' ');
  if (page.startsWith(COST_PAGES)) for (const name of words.costs ?? []) checked = checked.replace(new RegExp(escapeRule(name), 'gi'), ' ');
  if (page.startsWith(FUNDING_PAGES)) for (const paragraph of words.funding) checked = checked.replaceAll(paragraph, ' ');
  if (page.startsWith(WORK_RULE_PAGES)) for (const name of words.names ?? []) checked = checked.replaceAll(name, ' ');
  if (page.startsWith(AREAS_PAGES) || page === SITES_LIST_PAGE) for (const phrase of words.areas ?? []) checked = checked.replaceAll(phrase, ' ');
  return checked;
}
