// Makes the national table of health centers' Medicare cost reports from CMS's own files.
//
// In plain words: every health center that bills Medicare files a cost report with CMS each year (Form CMS-224-14),
// and CMS publishes them all in one file, which it replaces every quarter. This script reads the tables in that file
// and keeps, for each full report, the few figures the pages under /health-centers/cost-per-visit/ use: the cost of
// its visits, the visits, the cost per visit, and Medicare's own visits and payments, with the name and city on the
// report. centers.csv has the name on each number's latest report, and other-names.csv the reports that have another.
// It also reads CMS's area factors, which Medicare's rate is multiplied by.
//
// It reads only the cells named in CELLS. The worksheet that names the people who prepared a report (S-2) and the
// signatures (S, part II) are never read. A count of 1 to 10 visits is written as "under 11", and any figure it could
// be worked out from is left blank.
//
// Usage: node scripts/cost-reports.mjs <folder of the CMS tables> <folder of the area factor files>
//   The first folder is CMS's zip, opened: FQHC14_<year>_rpt.csv, _alpha.csv and _nmrc.csv for each year.
//   The second has one folder for each year with that year's CSV or text file from CMS's health center page.
//   FILE, below, says which copy of each was read; bring it up to date with a new copy.
// The pages read the result from src/data/medicare-cost-reports/, and `npm run check:data` checks it.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

export const DATA_DIR = join('src', 'data', 'medicare-cost-reports');
export const COST_FILES = ['reports.csv', 'centers.csv', 'other-names.csv', 'area-factors.csv'];
/** CMS's tables that are read. The last one is still being filled as reports come in. */
export const YEARS = [2019, 2020, 2021, 2022, 2023, 2024, 2025];

const FILE = {
  title: 'Federally Qualified Health Center cost reports (Form CMS-224-14), all years',
  page: 'https://www.cms.gov/data-research/statistics-trends-and-reports/cost-reports/fqhc-224-2014-form',
  url: 'https://downloads.cms.gov/files/hcris/FQHC14-ALL-YEARS.zip',
  changed_at_cms: '2026-10-05',
  retrieved_on: '2026-12-22',
  sha256: '92bb395dd7eb3e82859bb506d83e04d8e5510ae3e4cdaf40315bedafc3e07e4c',
};
/** The rate for 2019, which the site's rate line (from 2020 on) does not hold, in CMS's words. */
const RATE_2019 = {
  calendar_year: 2019,
  base_rate_usd: '169.77',
  quote: 'The 2020 base payment rate reflects a 2.2 percent increase above the 2019 base payment rate of $169.77.',
  document: 'CMS transmittal R4403CP',
  url: 'https://www.cms.gov/files/document/r4403cp.pdf',
  sha256: 'bb91099a2fc0bad17ddc148697a9a2eeaf96e738a6a0283048a9d10a39fae2be',
};
const FACTOR_PAGE = 'https://www.cms.gov/medicare/enrollment-renewal/providers-suppliers/information-centers/federally-qualified-health-centers';

export const REPORT_COLUMNS = ['cms_table', 'medicare_number', 'begin', 'end', 'status', 'numbers_covered', 'kind', 'visits', 'cost_of_visits', 'cost_per_visit', 'medicare_visits', 'medicare_payments'];
export const CENTER_COLUMNS = ['medicare_number', 'state', 'name_as_filed', 'city_as_filed'];
/** One row for each report whose own name or city is not the one in centers.csv, which has those of the latest full report. */
export const OTHER_COLUMNS = ['cms_table', 'medicare_number', 'begin', 'name_as_filed', 'city_as_filed'];
export const FACTOR_COLUMNS = ['calendar_year', 'state', 'areas', 'smallest', 'largest'];
/** The smallest count of visits the site shows. */
export const SMALLEST = 11;
export const UNDER = `under ${SMALLEST}`;

/** Worksheet, line and column of every cell that is read, beside CMS's table of reports. */
const CELLS = {
  alpha: {
    'S000001 00400 00100': 'type', // F full, L low Medicare use, N none, V none but vaccines
    'S100001 00100 00100': 'name',
    'S100001 00300 00100': 'city',
    'S100001 00300 00200': 'state',
    'S100001 01500 00100': 'kind', // 1 section 330 grant, 2 look-alike, 3 tribal or urban Indian
  },
  nmrc: {
    'B000000 01100 00200': 'visits',
    'B000000 01100 00500': 'cost',
    'B000000 01300 00600': 'perVisit',
    'B000000 01100 00900': 'medicareMedical',
    'B000000 01100 01000': 'medicareMental',
    'E000000 00100 00100': 'payments',
  },
};
/** Lines 14.00 to 14.99 and 34.00 to 34.99 of Worksheet S-1, column 2: the other Medicare numbers inside the report. */
const MEMBER = /^S100001 0(?:14|34)\d\d 00200$/;

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;
const PHONE = /(?:\(\d{3}\)\s?|\b\d{3}[-.\s])\d{3}[-.\s]\d{4}\b/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const quote = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
const csv = (rows) => `${rows.map((r) => r.map(quote).join(',')).join('\n')}\n`;

/** The cells of one line of CMS's tables, which hold no line breaks inside a cell. */
export function cellsOf(line, separator = ',') {
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === separator) {
      cells.push(cell);
      cell = '';
    } else cell += c;
  }
  return [...cells, cell];
}
/** Rows of a CSV text, keyed by its header. */
export function rowsOf(text) {
  const [head, ...body] = text.replace(/\n$/, '').split('\n').map((l) => cellsOf(l));
  return { head, rows: body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? '']))) };
}
const lines = (path) => createInterface({ input: createReadStream(path, 'latin1'), crlfDelay: Infinity });
/** A fingerprint of the name and city on every full report, in the order of reports.csv: SOURCE.json keeps the one made from CMS's own cells. */
export const namesPrint = (rows) => sha256(rows.map((r) => [r.table, r.number, r.begin, r.name, r.city].join('|')).join('\n'));
const day = (us) => us.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, '$3-$1-$2');
const tidy = (text) => text.trim().replace(/\s+/g, ' ');

/** The full reports of one of CMS's tables, and how many reports of each type it holds. */
async function readYear(folder, year) {
  const path = (table) => join(folder, `FQHC14_${year}_${table}.csv`);
  const reports = new Map();
  for await (const line of lines(path('rpt'))) {
    const r = cellsOf(line);
    reports.set(r[0], { year, number: r[2], status: r[4], begin: day(r[5]), end: day(r[6]), members: 0, name: '', city: '' });
  }
  for (const table of ['alpha', 'nmrc']) {
    for await (const line of lines(path(table))) {
      // Every row starts with the report, the worksheet, the line and the column, none of them quoted oddly.
      const [record, sheet, row, column] = line.split(',', 4).map((c) => c.replaceAll('"', ''));
      const at = `${sheet} ${row} ${column}`;
      const field = CELLS[table][at];
      const member = table === 'alpha' && MEMBER.test(at);
      if (!field && !member) continue;
      const report = reports.get(record);
      if (!report) throw new Error(`${year}: a cell of a report that is not listed (${record})`);
      if (member) report.members += 1;
      else report[field] = tidy(cellsOf(line)[4]);
    }
  }
  const all = [...reports.values()];
  const types = Object.fromEntries(['F', 'L', 'N', 'V'].map((t) => [t, all.filter((r) => r.type === t).length]));
  if (Object.values(types).reduce((a, b) => a + b, 0) !== all.length) throw new Error(`${year}: a report has no type`);
  return { full: all.filter((r) => r.type === 'F'), counts: { reports: all.length, medicare_numbers: new Set(all.map((r) => r.number)).size, ...types } };
}

const small = (n) => n > 0 && n < SMALLEST;
/** One row of reports.csv. A small count is not written, nor any figure it could be worked out from. */
export function reportRow(r) {
  const visits = Number(r.visits || 0);
  const medicare = Number(r.medicareMedical || 0) + Number(r.medicareMental || 0);
  const start = [r.year, r.number, r.begin, r.end, r.status, r.members + 1, r.kind ?? ''];
  if (small(visits)) return [...start, UNDER, '', '', '', ''];
  const own = [visits, visits ? r.cost : '', visits ? r.perVisit : ''];
  if (small(medicare)) return [...start, ...own, UNDER, ''];
  if (small(visits - medicare)) return [...start, ...own, '', ''];
  return [...start, ...own, medicare, r.payments ?? ''];
}

/** CMS's area factors: for each state, the smallest and the largest, with an area shared by two states in both. */
function readFactors(folder) {
  const out = [];
  const stateOf = new Map();
  for (const year of [2020, 2019, 2021, 2022, 2023, 2024, 2025, 2026]) {
    const at = join(folder, String(year));
    const inside = existsSync(join(at, 'x')) ? join(at, 'x') : at;
    const name = readdirSync(inside).find((n) => /\.(csv|txt)$/i.test(n));
    if (!name) throw new Error(`no area factor file for ${year}`);
    const text = readFileSync(join(inside, name), 'latin1');
    const found = [];
    for (const line of text.split(/\r?\n/)) {
      const cells = cellsOf(line, name.toLowerCase().endsWith('.txt') ? '\t' : ',').map((c) => c.trim());
      // The factor stands right after the area's name, the first cell of three letters or more.
      const areaAt = cells.findIndex((c) => /[A-Z]{3}/i.test(c));
      if (areaAt < 0 || !/^[01](\.\d+)?$/.test(cells[areaAt + 1] ?? '')) continue;
      const area = cells[areaAt];
      let state = cells.slice(0, areaAt).find((c) => /^[A-Z]{2}$/.test(c));
      const carrier = cells[0].padStart(5, '0');
      if (year === 2020) stateOf.set(`${carrier} ${cells[2].padStart(2, '0')}`, state);
      if (!state) state = /VIRGIN ISLANDS/.test(area) ? 'VI' : stateOf.get(`${carrier} ${cells[1].padStart(2, '0')}`);
      if (!state) throw new Error(`${year}: no state for the area ${area}`);
      found.push({ state, area, factor: Number(cells[areaAt + 1]) });
    }
    if (found.length < 109) throw new Error(`${year}: only ${found.length} areas were read`);
    // "DC + MD/VA SUBURBS" holds parts of Maryland and Virginia, and "HAWAII, GUAM" is also used for the Northern Mariana Islands.
    const shared = [['DC', ['MD', 'VA']], ['HI', ['GU', 'MP']]];
    for (const [from, to] of shared) for (const f of found.filter((x) => x.state === from)) for (const state of to) found.push({ ...f, state });
    for (const state of [...new Set(found.map((f) => f.state))].sort()) {
      const here = found.filter((f) => f.state === state).map((f) => f.factor);
      out.push([year, state, here.length, Math.min(...here).toFixed(3), Math.max(...here).toFixed(3)]);
    }
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** What is wrong with the files, as plain sentences. `texts` maps a file name to its text. */
export function costReportProblems(texts) {
  const problems = [];
  const say = (s) => problems.push(`medicare-cost-reports/${s}`);
  for (const name of [...COST_FILES, 'SOURCE.json']) if (!(name in texts)) say(`${name}: missing`);
  if (problems.length > 0) return problems;
  const source = JSON.parse(texts['SOURCE.json']);
  for (const name of COST_FILES) {
    if (source.files[name] !== sha256(texts[name])) say(`${name}: hash differs from SOURCE.json`);
    if (EMAIL.test(texts[name])) say(`${name}: holds an email address`);
    if (PHONE.test(texts[name])) say(`${name}: holds a phone number`);
  }
  const [reports, centers, others, factors] = COST_FILES.map((name) => rowsOf(texts[name]));
  for (const [name, table, columns] of [['reports.csv', reports, REPORT_COLUMNS], ['centers.csv', centers, CENTER_COLUMNS], ['other-names.csv', others, OTHER_COLUMNS], ['area-factors.csv', factors, FACTOR_COLUMNS]]) {
    if (JSON.stringify(table.head) !== JSON.stringify(columns)) say(`${name}: the columns are not the ones the pages expect`);
  }
  const known = new Set(centers.rows.map((c) => c.medicare_number));
  if (known.size !== centers.rows.length) say('centers.csv: a Medicare number is listed twice');
  const latest = new Map(centers.rows.map((c) => [c.medicare_number, { name: c.name_as_filed, city: c.city_as_filed }]));
  const own = new Map(others.rows.map((o) => [`${o.cms_table} ${o.medicare_number} ${o.begin}`, { name: o.name_as_filed, city: o.city_as_filed }]));
  if (own.size !== others.rows.length) say('other-names.csv: a report is listed twice');
  const named = reports.rows.map((r) => ({ table: r.cms_table, number: r.medicare_number, begin: r.begin, ...(own.get(`${r.cms_table} ${r.medicare_number} ${r.begin}`) ?? latest.get(r.medicare_number)) }));
  if (namesPrint(named) !== source.names_on_each_report) say('other-names.csv: the names are not the ones on the reports');
  const whole = /^\d+$/;
  for (const r of reports.rows) {
    const where = `reports.csv ${r.cms_table} ${r.medicare_number} ${r.begin}`;
    if (!known.has(r.medicare_number)) say(`${where}: not in centers.csv`);
    if (!DAY.test(r.begin) || !DAY.test(r.end) || r.begin >= r.end) say(`${where}: the dates are not a period`);
    // CMS files a report under the federal fiscal year its period begins in.
    if (Number(r.begin.slice(0, 4)) + (Number(r.begin.slice(5, 7)) >= 10 ? 1 : 0) !== Number(r.cms_table)) say(`${where}: the period does not begin in the table's year`);
    if (!/^[1-5]$/.test(r.status)) say(`${where}: unknown status "${r.status}"`);
    for (const c of ['visits', 'medicare_visits']) {
      if (r[c] !== '' && r[c] !== UNDER && !whole.test(r[c])) say(`${where}: ${c} is not a count`);
      if (whole.test(r[c]) && small(Number(r[c]))) say(`${where}: ${c} holds a count of 1 to ${SMALLEST - 1}`);
    }
    if (whole.test(r.visits) && whole.test(r.medicare_visits) && small(Number(r.visits) - Number(r.medicare_visits))) say(`${where}: the visits that are not Medicare's can be worked out, and are few`);
    if (r.visits === UNDER && [r.cost_of_visits, r.cost_per_visit, r.medicare_visits, r.medicare_payments].some((v) => v !== '')) say(`${where}: a figure stands beside a small count of visits`);
    if (r.medicare_visits === UNDER && r.medicare_payments !== '') say(`${where}: a payment stands beside a small count of Medicare visits`);
    if (r.cost_per_visit !== '' && Math.abs(Number(r.cost_of_visits) / Number(r.visits) - Number(r.cost_per_visit)) > 0.0051) say(`${where}: the cost per visit is not the cost over the visits`);
  }
  for (const [year, n] of Object.entries(source.tables)) {
    const got = reports.rows.filter((r) => r.cms_table === year).length;
    if (got !== n.F) say(`reports.csv: ${got} full reports for ${year}, and SOURCE.json says ${n.F}`);
  }
  for (const f of factors.rows) if (!(Number(f.smallest) >= 0.8 && Number(f.smallest) <= Number(f.largest) && Number(f.largest) <= 1.5)) say(`area-factors.csv ${f.calendar_year} ${f.state}: not a factor`);
  if (!source.rate_2019.quote.includes(`$${source.rate_2019.base_rate_usd}`)) say('SOURCE.json: the sentence for 2019 does not state the rate');
  return problems;
}
export const readCostReports = (root) =>
  Object.fromEntries([...COST_FILES, 'SOURCE.json'].filter((n) => existsSync(join(root, DATA_DIR, n))).map((n) => [n, readFileSync(join(root, DATA_DIR, n), 'utf8')]));

async function main() {
  const [tables, factors] = process.argv.slice(2);
  if (!tables || !factors) throw new Error('give the folder of the CMS tables and the folder of the area factor files');
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const counts = {};
  const reports = [];
  // One table at a time: they are up to 26 MB each.
  for (const year of YEARS) {
    const { full, counts: n } = await readYear(tables, year);
    counts[year] = n;
    reports.push(...full.sort((a, b) => a.number.localeCompare(b.number, 'en') || a.begin.localeCompare(b.begin)));
  }
  const centers = new Map();
  for (const r of reports) {
    const before = centers.get(r.number);
    if (before && before.state !== r.state) throw new Error(`${r.number}: the state changed from ${before.state} to ${r.state}`);
    if (!before || before.end < r.end) centers.set(r.number, r);
  }
  const others = reports.filter((r) => r.name !== centers.get(r.number).name || r.city !== centers.get(r.number).city);
  const texts = {
    'reports.csv': csv([REPORT_COLUMNS, ...reports.map(reportRow)]),
    'centers.csv': csv([CENTER_COLUMNS, ...[...centers.values()].sort((a, b) => a.state.localeCompare(b.state) || a.number.localeCompare(b.number, 'en')).map((r) => [r.number, r.state, r.name, r.city])]),
    'other-names.csv': csv([OTHER_COLUMNS, ...others.map((r) => [r.year, r.number, r.begin, r.name, r.city])]),
    'area-factors.csv': csv([FACTOR_COLUMNS, ...readFactors(factors)]),
  };
  const source = { ...FILE, area_factors_page: FACTOR_PAGE, rate_2019: RATE_2019, tables: counts, names_on_each_report: namesPrint(reports.map((r) => ({ ...r, table: r.year }))), files: Object.fromEntries(COST_FILES.map((n) => [n, sha256(texts[n])])) };
  texts['SOURCE.json'] = `${JSON.stringify(source, null, 2)}\n`;
  const problems = costReportProblems(texts);
  if (problems.length > 0) throw new Error(`the tables are not what the pages expect:\n  ${problems.slice(0, 20).join('\n  ')}`);
  mkdirSync(join(root, DATA_DIR), { recursive: true });
  for (const [name, text] of Object.entries(texts)) writeFileSync(join(root, DATA_DIR, name), text);
  console.log(`cost-reports: ${reports.length} full reports of ${centers.size} Medicare numbers, ${YEARS[0]} to ${YEARS.at(-1)}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`cost-reports: ${error.message}`);
    process.exit(1);
  });
}
