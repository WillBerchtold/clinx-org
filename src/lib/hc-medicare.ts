/**
 * Medicare and health centers: the national per-visit rate each year, and each Rhode Island and
 * Massachusetts health center's Medicare cost reports as filed. Read from
 * src/data/health-centers/medicare/, copied in by scripts/hc/medicare.mjs
 * (node scripts/sync-health-centers.mjs medicare).
 *
 * In plain words: every rate comes with CMS's own sentence that states it. Every cost report
 * number is printed as the health center filed it, with its worksheet, line and column. Nothing
 * here adds numbers across reports, ranks a health center or compares one with another. The only
 * arithmetic is the rate's change from the year before, which CMS also states.
 */
import { parseCsv } from './csv';
import { formatDay } from './hc-records';

const texts = import.meta.glob('../data/health-centers/medicare/*.{csv,json}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** The states whose cost reports ClinX holds. Must match STATES in clinx-health-centers' medicare/measures.py. */
export const COST_REPORT_STATES: readonly string[] = ['MA', 'RI'];

export const MEDICARE_DATA = '/data/health-centers/medicare/';
export const CMS_FILE_PAGE = 'https://www.cms.gov/data-research/statistics-trends-and-reports/cost-reports/fqhc-224-2014-form';

/** The downloads, each with the sentence the pages give beside it. */
export const MEDICARE_DOWNLOADS = [
  { name: 'rate.csv', what: 'Medicare’s per-visit rate for health centers each year from 2020, with the change from the year before and CMS’s own sentence that states it' },
  { name: 'gaf.csv', what: 'The area factors for Rhode Island and Massachusetts in 2020 and 2027, from CMS’s factor files' },
  { name: 'fee-schedule.csv', what: 'The physician fee schedule’s conversion factors for 2026 and 2027, quoted from the 2027 rule' },
  { name: 'cost-reports.csv', what: 'Every Rhode Island and Massachusetts health center cost report CMS publishes, one row each, the kept numbers as filed. A report not tied to a health center reads not_tied and counts toward none' },
  { name: 'measures.csv', what: 'The worksheet, line and column of each number in cost-reports.csv, in the form’s own words' },
  { name: 'medicaid.csv', what: 'Each state’s Medicaid payment to health centers, field by field, for Rhode Island and Massachusetts so far. A field reads not_confirmed and holds no value until its quote is matched against a saved copy of the state’s own document and a checker agrees' },
] as const;

/** How many states and fields the Medicaid table lists, and how many of the fields are confirmed. */
export function medicaidCounts(): { states: string[]; fields: number; confirmed: number } {
  const rows = parseCsv(text('medicaid.csv'));
  return {
    states: [...new Set(rows.map((r) => r['state']!))].sort(),
    fields: rows.length,
    confirmed: rows.filter((r) => r['status'] === 'confirmed').length,
  };
}

/** The seven Medicaid fields, in the table's order, each in plain words. */
export const MEDICAID_FIELDS: Record<string, string> = {
  method: 'How the state pays',
  base_rate: 'How each base rate was set',
  yearly_update: 'The yearly update',
  scope_change: 'When services change',
  managed_care: 'When a managed care plan pays less',
  billable_visit: 'What counts as a visit',
  published_rates: 'Where the rates are published',
};

export interface MedicaidQuote {
  text: string;
  page: string;
}

export interface MedicaidField {
  field: string;
  label: string;
  confirmed: boolean;
  value: string;
  quotes: MedicaidQuote[];
  document: string;
  url: string;
  effective: string;
  verified: string;
}

/** The stored quote, '"words" (page) | "words" (page)', split back into its parts. */
export function splitQuotes(stored: string): MedicaidQuote[] {
  if (stored.trim() === '') return [];
  return stored.split(/(?<=\)) \| (?=")/).map((part) => {
    const t = part.trim();
    const cut = t.lastIndexOf('" (');
    if (!t.startsWith('"') || cut < 1 || !t.endsWith(')')) throw new Error(`medicaid.csv: a quote is not "words" (page): ${t.slice(0, 60)}`);
    return { text: t.slice(1, cut), page: t.slice(cut + 3, -1) };
  });
}

/** Each state's Medicaid fields, in the order of MEDICAID_FIELDS. A field not confirmed carries no value, quote or source. */
export function medicaidByState(): { state: string; fields: MedicaidField[] }[] {
  const rows = parseCsv(text('medicaid.csv'));
  const states = [...new Set(rows.map((r) => r['state']!))].sort();
  const order = Object.keys(MEDICAID_FIELDS);
  return states.map((state) => ({
    state,
    fields: rows
      .filter((r) => r['state'] === state)
      .sort((x, y) => order.indexOf(x['field']!) - order.indexOf(y['field']!))
      .map((r) => {
        const confirmed = r['status'] === 'confirmed';
        return {
          field: r['field']!,
          label: MEDICAID_FIELDS[r['field']!] ?? r['field']!,
          confirmed,
          value: confirmed ? r['value']! : '',
          quotes: confirmed ? splitQuotes(r['quote']!) : [],
          document: confirmed ? r['document']! : '',
          url: confirmed ? r['source_url']! : '',
          effective: confirmed ? r['effective_date']! : '',
          verified: confirmed ? r['last_verified']! : '',
        };
      }),
  }));
}

/** The JSON files the ClinX assistant server reads, built from the same copies. */
export const MEDICARE_JSON = ['rate', 'cost-reports', 'medicaid'] as const;

const text = (name: string): string => {
  const found = Object.entries(texts).find(([path]) => path.endsWith(`/medicare/${name}`));
  if (!found) throw new Error(`No copy of medicare/${name}. Run: node scripts/sync-health-centers.mjs medicare`);
  return found[1];
};

/** A copied file's text, for the downloads. */
export const medicareFile = (name: string): string => text(name);

export interface RateRow {
  year: number;
  rate: string;
  change: string;
  stated: string;
  document: string;
  url: string;
  date: string;
  quote: string;
  /** CMS's own sentence stating the update, when an update is stated. */
  updateQuote: string;
}

/** The rate line, oldest year first. */
export function rateLine(): RateRow[] {
  return parseCsv(text('rate.csv')).map((r) => ({
    year: Number(r['calendar_year']),
    rate: r['base_rate_usd']!,
    change: r['change_percent']!,
    stated: r['update_percent_stated']!,
    document: r['source_document']!,
    url: r['source_url']!,
    date: r['source_date']!,
    quote: r['quote']!,
    updateQuote: r['update_quote']!,
  }));
}

export interface FactorRow {
  year: number;
  state: string;
  locality: string;
  gaf: string;
  url: string;
}

/** The area factors, by locality then year. */
export function areaFactors(): FactorRow[] {
  return parseCsv(text('gaf.csv'))
    .map((r) => ({ year: Number(r['calendar_year']), state: r['state']!, locality: r['locality']!, gaf: r['gaf']!, url: r['source_url']! }))
    .sort((a, b) => a.state.localeCompare(b.state) || a.locality.localeCompare(b.locality) || a.year - b.year);
}

/** "01 METROPOLITAN BOSTON" → "Metropolitan Boston". */
export function localityName(raw: string): string {
  return raw
    .replace(/^\d+\s+/, '')
    .toLowerCase()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase())
    .replace(/\bOf\b/g, 'of');
}

export interface FeeRow {
  year: number;
  factor: string;
  which: string;
  change: string;
  document: string;
  url: string;
  quote: string;
}

export function feeSchedule(): FeeRow[] {
  return parseCsv(text('fee-schedule.csv')).map((r) => ({
    year: Number(r['calendar_year']),
    factor: r['conversion_factor']!,
    which: r['which']!,
    change: r['change_percent_stated']!,
    document: r['source_document']!,
    url: r['source_url']!,
    quote: r['quote']!,
  }));
}

export interface Measure {
  code: string;
  group: string;
  where: string;
  label: string;
}

export function measures(): Measure[] {
  return parseCsv(text('measures.csv')).map((m) => ({ code: m['code']!, group: m['group']!, where: m['where']!, label: m['label']! }));
}

export const GROUPS: readonly { id: string; title: string }[] = [
  { id: 'cost', title: 'Costs (Worksheet A)' },
  { id: 'medicare', title: 'Medicare’s payments (Worksheet E)' },
  { id: 'revenue', title: 'Revenue and other income (Worksheet F-1)' },
  { id: 'visits', title: 'Visits (Worksheet S-3)' },
];

export interface CostReport {
  record: string;
  fileYear: number;
  ccn: string;
  status: string;
  fyBegin: string;
  fyEnd: string;
  name: string;
  street: string;
  city: string;
  zip: string;
  grantField: string;
  tie: 'exact_grant' | 'hand_checked';
  tieReason: string;
  values: Record<string, string>;
}

let reportCache: Map<string, CostReport[]> | null = null;

/** Every tied report, by health center key, newest fiscal year first. */
function byCenter(): Map<string, CostReport[]> {
  if (reportCache) return reportCache;
  const codes = measures().map((m) => m.code);
  const map = new Map<string, CostReport[]>();
  for (const r of parseCsv(text('cost-reports.csv'))) {
    const key = r['health_center']!;
    if (key === '') continue;
    const list = map.get(key) ?? [];
    list.push({
      record: r['rpt_rec_num']!,
      fileYear: Number(r['file_year']),
      ccn: r['ccn']!,
      status: r['status']!,
      fyBegin: r['fy_begin']!,
      fyEnd: r['fy_end']!,
      name: r['name_as_filed']!,
      street: r['street_as_filed']!,
      city: r['city_as_filed']!,
      zip: r['zip_as_filed']!,
      grantField: r['grant_field_as_filed']!,
      tie: r['tie'] as CostReport['tie'],
      tieReason: r['tie_reason']!,
      values: Object.fromEntries(codes.map((c) => [c, r[c]!])),
    });
    map.set(key, list);
  }
  for (const list of map.values()) list.sort((a, b) => b.fyEnd.localeCompare(a.fyEnd) || a.ccn.localeCompare(b.ccn));
  reportCache = map;
  return map;
}

/** A health center's tied cost reports, newest fiscal year first; empty when none is tied. */
export function costReportsOf(key: string): CostReport[] {
  return byCenter().get(key) ?? [];
}

/** Every distinct CCN among a center's reports, in order of first appearance. */
export function ccnsOf(reports: readonly CostReport[]): string[] {
  return [...new Set(reports.map((r) => r.ccn))];
}

/** "$1,098,121" for a whole-dollar figure as filed; a figure with cents keeps them. Empty stays empty. */
export function dollars(raw: string): string {
  if (raw === '') return '';
  const negative = raw.startsWith('-');
  const [whole, cents] = raw.replace(/^-/, '').split('.');
  const grouped = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const amount = cents === undefined ? grouped : `${grouped}.${cents.padEnd(2, '0')}`;
  return `${negative ? '−' : ''}$${amount}`;
}

/** "193,661" for a count as filed. Empty stays empty. */
export function count(raw: string): string {
  if (raw === '') return '';
  const negative = raw.startsWith('-');
  return `${negative ? '−' : ''}${raw.replace(/^-/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

/** A number as the page prints it: visits as counts, the rest as dollars. */
export function shown(group: string, raw: string): string {
  return group === 'visits' ? count(raw) : dollars(raw);
}

/** "Jul 2022 to Jun 2023", the span of a fiscal year. */
export function fiscalYear(begin: string, end: string): string {
  const short = (iso: string): string => formatDay(iso).replace(/^\d+ /, '').replace(/^(\w{3})\w*/, '$1');
  return `${short(begin)} to ${short(end)}`;
}

/** The tie of a report in words. */
export function tieWords(r: CostReport): string {
  return r.tie === 'exact_grant'
    ? 'The report’s grant number field holds this health center’s grant number.'
    : `Checked by hand: ${r.tieReason}`;
}

/** The day CMS's file was retrieved, and its address, for the source lines. */
export function costReportSource(): { day: string; url: string; sha256: string } {
  const index = JSON.parse(text('index.json')) as { cost_reports: { source: { retrieved_utc: string; url: string; sha256: string } } };
  const s = index.cost_reports.source;
  return { day: formatDay(s.retrieved_utc.slice(0, 10)), url: s.url, sha256: s.sha256 };
}

/** "+2.6%" or "−2.31%". */
export function signed(percent: string): string {
  if (percent === '') return '';
  return percent.startsWith('-') ? `−${percent.slice(1)}%` : `+${percent}%`;
}

const NOT_ADVICE = 'Public information about how Medicare and Medicaid pay health centers. Not billing, coding or legal advice.';

/**
 * One of the JSON files for the ClinX assistant server. The values are the CSV copies' own, unchanged;
 * the cost reports keep their columns once and each report as a row, as filed.
 */
export function medicareJson(name: (typeof MEDICARE_JSON)[number]): string {
  if (name === 'rate') {
    return JSON.stringify({
      about: 'Medicare’s national per-visit rate for health centers (FQHC PPS base rate) each year, the change from the year before, and the sentence from CMS that states the rate. The area factors are for Rhode Island and Massachusetts only.',
      note: NOT_ADVICE,
      rates: parseCsv(text('rate.csv')),
      area_factors: parseCsv(text('gaf.csv')),
      fee_schedule: parseCsv(text('fee-schedule.csv')),
    });
  }
  if (name === 'cost-reports') {
    const index = JSON.parse(text('index.json')) as { cost_reports: Record<string, unknown> };
    const rows = parseCsv(text('cost-reports.csv'));
    const columns = rows.length > 0 ? Object.keys(rows[0]!) : [];
    return JSON.stringify({
      about: 'Every Rhode Island and Massachusetts health center Medicare cost report in CMS’s file (Form CMS-224-14), each kept number as filed. A report is tied to a health center only by its exact grant number or by a check written down with its reason. A report whose tie is not_tied counts toward no health center.',
      note: `Numbers are as filed. A report covers its own fiscal year. Numbers are never added across reports. ${NOT_ADVICE}`,
      cms_file_page: CMS_FILE_PAGE,
      source: index.cost_reports['source'],
      measures: parseCsv(text('measures.csv')),
      columns,
      reports: rows.map((r) => columns.map((c) => r[c] ?? '')),
    });
  }
  const rows = parseCsv(text('medicaid.csv'));
  const states: Record<string, Record<string, string>[]> = {};
  for (const r of rows) (states[r['state']!] ??= []).push(r);
  return JSON.stringify({
    about: 'Each state’s Medicaid payment to health centers, field by field, for Rhode Island and Massachusetts so far. A field is confirmed only when its quote has been matched against a saved copy of the state’s own document and a checker agreed; a field not confirmed holds no value. A state not listed has not been read.',
    note: NOT_ADVICE,
    states,
  });
}
