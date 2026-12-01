// Medicare and health centers: what the site copies from clinx-health-centers and what it expects of the copy.
//
// In plain words: the engine's data/medicare/ folder holds Medicare's per-visit rate for health centers each year,
// each with the sentence from CMS that states it, and the Rhode Island and Massachusetts Medicare cost reports as
// filed, and each state's Medicaid payment fields read so far (shown only once confirmed). This module copies the seven files into src/data/health-centers/medicare/ after checking that they are what
// the pages were written for:
// - the same columns;
// - every rate and factor stated in its own quote;
// - the years of the rate line in a row;
// - every tie of a report to a health center made by exact grant number or a checked crosswalk with a reason;
// - the counts in index.json equal to the rows;
// - no email address or phone number anywhere.
// `npm run check:data` runs the same checks on the copy.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { csvShape } from './funding.mjs';
import { copyPart, partDir } from './shared.mjs';

const PART = 'medicare';

export const MEDICARE_FILES = ['index.json', 'rate.csv', 'gaf.csv', 'fee-schedule.csv', 'measures.csv', 'cost-reports.csv', 'medicaid.csv'];

export const CSV_COLUMNS = {
  'rate.csv': ['calendar_year', 'base_rate_usd', 'change_percent', 'update_percent_stated', 'update_quote', 'source_document', 'source_url', 'source_date', 'quote', 'retrieved_on'],
  'gaf.csv': ['calendar_year', 'state', 'locality', 'gaf', 'source_file', 'source_url', 'retrieved_on'],
  'fee-schedule.csv': ['calendar_year', 'conversion_factor', 'which', 'change_percent_stated', 'source_document', 'source_url', 'source_date', 'quote', 'retrieved_on'],
  'measures.csv': ['code', 'group', 'worksheet', 'line', 'column', 'where', 'label'],
  'medicaid.csv': ['state', 'field', 'status', 'value', 'quote', 'document', 'spa', 'page', 'effective_date', 'source_url', 'saved_copy_sha256', 'checker', 'last_verified', 'next_check', 'note'],
};

/** The columns of medicaid.csv that hold anything only when a field is confirmed. */
export const ONLY_WHEN_CONFIRMED = ['value', 'quote', 'document', 'spa', 'page', 'effective_date', 'source_url', 'saved_copy_sha256', 'checker', 'last_verified', 'next_check'];

/** The columns of cost-reports.csv before the measures; the measures follow in the order of measures.csv. */
export const REPORT_HEAD = [
  'rpt_rec_num', 'file_year', 'state', 'ccn', 'status', 'fy_begin', 'fy_end', 'name_as_filed', 'street_as_filed', 'city_as_filed', 'zip_as_filed',
  'grant_field_as_filed', 'health_center', 'grant_number', 'tie', 'tie_reason',
];

export const TIES = ['exact_grant', 'hand_checked', 'not_tied'];
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;
const PHONE = /(?:\(\d{3}\)\s?|\b\d{3}[-.\s])\d{3}[-.\s]\d{4}\b/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Rows of a CSV text keyed by its header. */
export function csvRows(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  const [header = [], ...body] = rows;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

/** What is wrong with the six files, as plain sentences. `texts` maps a file name to its text. */
export function medicareProblems(texts) {
  const problems = [];
  const say = (s) => problems.push(s);
  for (const name of MEDICARE_FILES) if (!(name in texts)) say(`${name} is missing`);
  if (problems.length > 0) return problems;
  for (const [name, text] of Object.entries(texts)) {
    if (EMAIL.test(text)) say(`${name}: holds an email address`);
    if (PHONE.test(text)) say(`${name}: holds a phone number`);
  }
  for (const [name, columns] of Object.entries(CSV_COLUMNS)) {
    if (JSON.stringify(csvShape(texts[name]).header) !== JSON.stringify(columns)) say(`${name}: the columns are not the ones the pages expect`);
  }
  const rates = csvRows(texts['rate.csv']);
  rates.forEach((r, i) => {
    if (!r.quote.includes(r.base_rate_usd)) say(`rate.csv ${r.calendar_year}: the quote does not state the rate`);
    if (r.update_percent_stated && !r.update_quote.includes(`${r.update_percent_stated} percent`)) say(`rate.csv ${r.calendar_year}: no quote states the ${r.update_percent_stated}% update`);
    if (!DAY.test(r.source_date)) say(`rate.csv ${r.calendar_year}: the document date is not a day`);
    if (!r.source_url.startsWith('https://')) say(`rate.csv ${r.calendar_year}: the source is not an https address`);
    if (i > 0 && Number(r.calendar_year) !== Number(rates[i - 1].calendar_year) + 1) say(`rate.csv: ${r.calendar_year} does not follow ${rates[i - 1].calendar_year}`);
    if (i > 0 && r.change_percent === '') say(`rate.csv ${r.calendar_year}: no change from the year before`);
  });
  for (const f of csvRows(texts['fee-schedule.csv'])) if (!f.quote.includes(f.conversion_factor)) say(`fee-schedule.csv ${f.calendar_year}: the quote does not state the factor`);
  const measures = csvRows(texts['measures.csv']).map((m) => m.code);
  if (JSON.stringify(csvShape(texts['cost-reports.csv']).header) !== JSON.stringify([...REPORT_HEAD, ...measures])) say('cost-reports.csv: the columns are not the ones the pages expect');
  const reports = csvRows(texts['cost-reports.csv']);
  for (const r of reports) {
    if (!TIES.includes(r.tie)) say(`cost-reports.csv ${r.rpt_rec_num}: unknown tie "${r.tie}"`);
    if ((r.tie === 'not_tied') !== (r.health_center === '')) say(`cost-reports.csv ${r.rpt_rec_num}: a health center without a tie, or a tie without one`);
    if (r.tie === 'exact_grant' && !r.grant_field_as_filed.toUpperCase().replace(/ /g, '').includes(r.grant_number)) say(`cost-reports.csv ${r.rpt_rec_num}: tied by grant, but the grant field does not hold ${r.grant_number}`);
    if (r.tie === 'hand_checked' && r.tie_reason.trim() === '') say(`cost-reports.csv ${r.rpt_rec_num}: tied by hand without a reason`);
    if (!DAY.test(r.fy_begin) || !DAY.test(r.fy_end)) say(`cost-reports.csv ${r.rpt_rec_num}: a fiscal year date is not a day`);
    for (const m of measures) if (r[m] !== '' && !/^-?\d+(\.\d+)?$/.test(r[m])) say(`cost-reports.csv ${r.rpt_rec_num}: ${m} is not a number`);
  }
  for (const m of csvRows(texts['medicaid.csv'])) {
    const where = `medicaid.csv ${m.state} ${m.field}`;
    if (m.status === 'not_confirmed' && ONLY_WHEN_CONFIRMED.some((c) => m[c] !== '')) say(`${where}: not confirmed, yet holds a value or a source`);
    if (m.status === 'confirmed' && (ONLY_WHEN_CONFIRMED.some((c) => m[c] === '') || m.checker !== 'agree')) say(`${where}: confirmed without everything a confirmed field needs`);
    if (m.status !== 'confirmed' && m.status !== 'not_confirmed') say(`${where}: unknown status "${m.status}"`);
  }
  const index = JSON.parse(texts['index.json']);
  if (index.cost_reports?.reports !== reports.length) say(`index.json: says ${index.cost_reports?.reports} reports, the file holds ${reports.length}`);
  if (JSON.stringify(index.rate_years) !== JSON.stringify(rates.map((r) => Number(r.calendar_year)))) say('index.json: the rate years differ from rate.csv');
  return problems;
}

const readTexts = (dir) => Object.fromEntries(MEDICARE_FILES.filter((name) => existsSync(join(dir, name))).map((name) => [name, readFileSync(join(dir, name), 'utf8')]));

/** Copies the files into the site and says in one sentence what it copied. Throws when the files are not what the pages expect. */
export function sync({ siteRoot, engineRoot }) {
  const from = 'data/medicare';
  const texts = readTexts(join(engineRoot, from));
  const problems = medicareProblems(texts);
  if (problems.length > 0) throw new Error(`the medicare tables are not what this site expects:\n  ${problems.join('\n  ')}`);
  const index = JSON.parse(texts['index.json']);
  const record = copyPart({
    siteRoot,
    engineRoot,
    part: PART,
    from,
    names: MEDICARE_FILES,
    facts: { cms_file_retrieved_utc: index.cost_reports.source.retrieved_utc, reports: index.cost_reports.reports, rate_years: index.rate_years },
  });
  return `${record.rate_years.length} years of the rate and ${record.reports} cost reports (${record.source_commit ? record.source_commit.slice(0, 7) : 'no commit yet'})`;
}

/** What is wrong with the copy in the site, as plain sentences; empty when it is what the pages expect. */
export function problems({ siteRoot }) {
  return medicareProblems(readTexts(partDir(siteRoot, PART)));
}
