/**
 * Ohio's health centers for 2025: what the 340B drugs left after their cost, from the workbook each center filed
 * with the state, beside the federal health center grants it reported to HRSA for the same calendar year.
 *
 * The two records share no ID. HRSA's 340B list ties a 340B ID to a federal grant number, and the yearly reports to
 * HRSA are filed under that number, so a workbook is joined to a report on the exact number and on nothing else,
 * never on a name (src/data/ohio-health-centers/grants.csv, written by scripts/ohio-grants.mjs). The build stops
 * when a grant number would join twice or when the workbooks and that file do not pair up.
 */
import grantsCsv from '../data/ohio-health-centers/grants.csv?raw';
import { parseCsv } from './csv';
import { formatDate, type WorkbookView } from './data';
import { toCsv } from './drug-groups';
import { formatDay, headerRows, centerPath, linesOf, recordsSource, reportedValue, type HeaderRow } from './hc-records';
import type { Source } from './kit';
import { filers, left as leftOf, sheetNote, sum, type Filer } from './ohio-accounting';
import { notCounted } from './ohio-ways';
import { SITE_URL } from './site';
import { otherSheetsOf } from './workbook-sheets';
import { roundDecimal } from './workbook';
import { readCell, scaledToText, toScaled } from './workbook-totals';

export const HEALTH_CENTERS_CSV = '/data/ohio-340b-health-center-grants-2025.csv';
export const YEAR = 2025;
/** Table 9E of the report to HRSA: line 1, every health center grant, and line 1g, the program grant alone. */
const ALL_GRANTS = 'T9e_L1_Ca';
const PROGRAM_GRANT = 'T9e_L1g_Ca';

/** The costs of running the program that the workbook asks for, each on a line of its own. */
export const COST_LINES: readonly { line: string; label: string }[] = [
  { line: 'contract_pharmacies', label: 'contract pharmacies' },
  { line: 'third_party_administrators', label: 'administrators' },
  { line: 'consultants', label: 'consultants' },
  { line: 'software_it', label: 'software' },
  { line: 'other_external', label: 'other outside payments' },
  { line: 'staffing', label: 'staff' },
  { line: 'internal_it', label: 'computer systems' },
  { line: 'other_internal', label: 'other costs of its own' },
];

/** How the 340B amount compares with the grants, before and after the program costs. */
export type Compared = 'more-after' | 'more-before' | 'not-more';
export const COMPARED: ReadonlyArray<{ id: Compared; label: string }> = [
  { id: 'more-after', label: 'More, also after program costs' },
  { id: 'more-before', label: 'More, until program costs are taken out' },
  { id: 'not-more', label: 'Not more' },
];

export interface Center {
  filer: Filer;
  /** The 340B ID as HRSA's list writes it. */
  id: string;
  grant: string;
  report: HeaderRow;
  /** 340B payments less drug cost. */
  left: bigint;
  /** The program costs the center put in its workbook, and how many of the eight lines hold a figure above 0. */
  costs: bigint;
  costLines: number;
  after: bigint;
  /** All health center grants, and the program grant alone. */
  grants: bigint;
  programGrant: bigint;
  compared: Compared;
  /** What the amount does not hold: a table with one side missing, or another sheet of the workbook. */
  note: string;
}
export interface NotJoined {
  filer: Filer;
  id: string;
  why: 'not in list' | 'look-alike' | 'another state';
  said: string;
  /** What the amount does not hold, as for a center. */
  note: string;
  /** The report with the same grant number, where it is filed from another state. */
  report?: HeaderRow;
}

const listRows = parseCsv(grantsCsv);
export const listDay = ((): string => {
  const days = new Set(listRows.map((r) => r['list_day']!));
  if (days.size !== 1) throw new Error('Ohio grants: the file mixes days of HRSA\'s list');
  return formatDate([...days][0]!);
})();

const plain = (text: string): string => text.toUpperCase().replace(/[^A-Z0-9]/g, '');
const reports = headerRows().filter((h) => h.year === YEAR);
const reportOf = (grant: string): HeaderRow | undefined => {
  const found = reports.filter((h) => plain(h.grant) === grant);
  if (found.length > 1) throw new Error(`Ohio grants: ${grant} has ${found.length} reports for ${YEAR}`);
  return found[0];
};
function grantCell(report: HeaderRow, uiid: string): bigint {
  const value = toScaled(reportedValue(report.key, YEAR, uiid) ?? '');
  if (value === null) throw new Error(`Ohio grants: ${report.key} has no figure in ${uiid}`);
  return value;
}

function whyNot(row: Record<string, string>, report: HeaderRow | undefined): Omit<NotJoined, 'filer' | 'id' | 'note'> {
  const id = row['id_340b']!;
  if (row['in_list'] !== 'yes') {
    const near = reportOf(row['grant_number_of_ids_that_begin_the_same']!);
    return { why: 'not in list', said: `HRSA's list has no ID ${id}, so there is no grant number to match.${near ? ` The IDs in it that begin the same way belong to ${near.name}.` : ''}` };
  }
  if (row['entity_type'] === 'FQHCLA') return { why: 'look-alike', said: 'A look-alike. It meets the rules for a health center and gets no health center grant.' };
  if (report && report.state !== 'OH') return { why: 'another state', report, said: `HRSA's list gives this ID to ${row['name_in_list']}, whose report to HRSA is filed from ${report.city}, ${report.state}. This page covers centers that report from Ohio.` };
  throw new Error(`Ohio grants: ${row['filing_id']} has no report to HRSA for ${YEAR}, and no reason is on file`);
}

let cached: { centers: Center[]; notJoined: NotJoined[]; noWorkbook: HeaderRow[] } | null = null;
/** Every health center workbook once: joined to its report, or listed with the reason it is not. And Ohio's reports that no workbook joins. */
export function ohioGrants(): { centers: Center[]; notJoined: NotJoined[]; noWorkbook: HeaderRow[] } {
  if (cached) return cached;
  const line = linesOf(YEAR).find((l) => l.uiid === ALL_GRANTS);
  if (line?.table !== 'Table 9E' || !/^Total HRSA.s BPHC Grants/.test(line.lineTitle)) throw new Error(`Ohio grants: ${ALL_GRANTS} is no longer HRSA's line for all health center grants`);
  const all = filers().filter((f) => f.group === 'health-center');
  const rows = new Map(listRows.map((r) => [r['filing_id']!, r]));
  if (all.length !== rows.size || all.some((f) => !rows.has(f.id))) throw new Error(`Ohio grants: ${all.length} health center workbooks and ${rows.size} rows in grants.csv. Run scripts/ohio-grants.mjs`);

  const centers: Center[] = [];
  const notJoined: NotJoined[] = [];
  const used = new Map<string, string>();
  for (const filer of all) {
    const row = rows.get(filer.id)!;
    const [id, grant] = [row['id_340b']!, row['grant_number']!];
    const report = grant === '' ? undefined : reportOf(grant);
    if (!report || report.state !== 'OH') {
      notJoined.push({ filer, id, note: notCounted(filer), ...whyNot(row, report) });
      continue;
    }
    if (used.has(grant)) throw new Error(`Ohio grants: ${grant} joins both ${used.get(grant)} and ${filer.id}`);
    used.set(grant, filer.id);
    const costCells = COST_LINES.map((c) => readCell(filer.view.cell('costs', c.line))).flatMap((c) => (c.kind === 'figure' && c.value !== 0n ? [c.value] : []));
    const [left, costs, grants] = [filer.money.left, sum(costCells), grantCell(report, ALL_GRANTS)];
    const after = left - costs;
    centers.push({
      filer, id, grant, report, left, costs, costLines: costCells.length, after, grants,
      programGrant: grantCell(report, PROGRAM_GRANT),
      compared: after > grants ? 'more-after' : left > grants ? 'more-before' : 'not-more',
      // A sheet of words does not bear on the amounts; another filled copy of the template does.
      note: [notCounted(filer), otherSheetsOf(filer.view.filing.sourceFile)?.hold === 'copies' ? sheetNote(filer.view) : ''].filter((t) => t !== '').join(' '),
    });
  }
  const noWorkbook = reports.filter((h) => h.state === 'OH' && !used.has(plain(h.grant))).sort((a, b) => a.name.localeCompare(b.name, 'en'));
  cached = { centers, notJoined, noWorkbook };
  return cached;
}

/** Every workbook that shares a grant number with a report to HRSA: Ohio's health centers, and one that reports from another state and is not in Ohio's comparison. */
const paired = (): { filer: Filer; report: HeaderRow }[] => [...ohioGrants().centers, ...ohioGrants().notJoined.flatMap(({ filer, report }) => (report ? [{ filer, report }] : []))];
/** The workbook page of the health center with this key, where the two share a grant number. For the link on its record. */
export const workbookOf = (key: string): WorkbookView | undefined => paired().find((c) => c.report.key === key)?.filer.view;
/** The other way: the report to HRSA with the grant number of a filing's 340B ID, or nothing where none has it. */
export const reportFor = (filingId: string): HeaderRow | undefined => paired().find((c) => c.filer.id === filingId)?.report;

/** Whose ID it is, for a filer that HRSA's list places in another state: the name in the list, the city and the state. */
export function listedElsewhere(filingId: string): { name: string; city: string; state: string } | undefined {
  const row = ohioGrants().notJoined.some((n) => n.why === 'another state' && n.filer.id === filingId) ? listRows.find((r) => r['filing_id'] === filingId)! : undefined;
  const report = row && reportOf(row['grant_number']!);
  return row && report && { name: row['name_in_list']!, city: report.city, state: report.state };
}

/** The center whose 340B amount is larger than any other's, so the sums can be given without it. The pages name it, so the build stops if it becomes another. */
export const LARGEST_NAME = 'Signature Health';
export function largest(): Center {
  const found = ohioGrants().centers.reduce((a, b) => (b.left > a.left ? b : a));
  if (!found.filer.name.toUpperCase().startsWith(LARGEST_NAME.toUpperCase())) throw new Error(`Ohio grants: the health center with the most left is now ${found.filer.name}`);
  return found;
}
export const moreThanGrants = (centers: readonly Center[]): Center[] => centers.filter((c) => c.left > c.grants);
export const totals = (centers: readonly Center[]) => ({ left: leftOf(centers.map((c) => c.filer)), costs: sum(centers.map((c) => c.costs)), grants: sum(centers.map((c) => c.grants)) });

/** The steps of the comparison, from nothing left to twice the grants or more. Each center is in one of them. */
export const BANDS: ReadonlyArray<{ label: string; holds: (amount: bigint, grants: bigint) => boolean }> = [
  { label: 'Zero or below', holds: (a) => a <= 0n },
  { label: 'Under half the grants', holds: (a, g) => a > 0n && 2n * a < g },
  { label: 'Half the grants, up to all of them', holds: (a, g) => 2n * a >= g && a <= g },
  { label: 'More than the grants, up to twice', holds: (a, g) => a > g && a < 2n * g },
  { label: 'Twice the grants or more', holds: (a, g) => a >= 2n * g && a > 0n },
];

/** HRSA's workbook of the yearly reports, and the list the grant numbers come from. */
export function reportsSource(): Source {
  const book = recordsSource().workbooks[String(YEAR)];
  if (!book) throw new Error(`No workbook facts for ${YEAR}`);
  return { href: book.url, label: `HRSA's workbook of health center reports for ${YEAR}`, date: `retrieved ${formatDay(book.retrieved_utc.slice(0, 10))}` };
}
export const listSource = (): Source => ({ href: 'https://340bopais.hrsa.gov/Reports', label: "HRSA's 340B list, Covered Entity Daily Export", date: listDay });

const amount = (value: bigint): string => roundDecimal(scaledToText(value), 2) ?? '';
interface CsvRow { filer: Filer; id: string; center?: Center; said: string }
/** The download: one row for each health center workbook, the joined ones and the others, by name. */
export const GRANT_COLUMNS: ReadonlyArray<{ key: string; holds: string; value: (r: CsvRow) => string }> = [
  { key: 'id_340b', holds: "The 340B ID, as HRSA's list writes it.", value: (r) => r.id },
  { key: 'filer', holds: "The filer's name in HRSA's list, or its ID.", value: (r) => r.filer.name },
  { key: 'joined', holds: 'yes where one report to HRSA has the same grant number.', value: (r) => (r.center ? 'yes' : 'no') },
  { key: 'grant_number', holds: 'The federal grant number both records share. Empty where nothing was joined.', value: (r) => r.center?.grant ?? '' },
  { key: 'payments', holds: 'Payments received for 340B drugs, in dollars. A drug table with one side missing is not in it.', value: (r) => amount(r.filer.money.paid) },
  { key: 'drug_cost', holds: 'Acquisition cost of those drugs.', value: (r) => amount(r.filer.money.cost) },
  { key: 'payments_less_drug_cost', holds: 'The first amount less the second.', value: (r) => amount(r.filer.money.left) },
  { key: 'program_costs', holds: `The costs of running the program in the workbook, added: ${COST_LINES.map((c) => c.label).join(', ')}. Empty where the workbook gives none.`, value: (r) => (r.center && r.center.costLines > 0 ? amount(r.center.costs) : '') },
  { key: 'after_program_costs', holds: 'What is left when those costs are taken out too.', value: (r) => (r.center ? amount(r.center.after) : '') },
  { key: 'health_center_grants', holds: 'All health center grants, from line 1 of Table 9E as reported to HRSA.', value: (r) => (r.center ? amount(r.center.grants) : '') },
  { key: 'program_grant_alone', holds: 'Line 1g of that table. It leaves out grants for buildings and for COVID-19.', value: (r) => (r.center ? amount(r.center.programGrant) : '') },
  { key: 'compared', holds: '340B amount against all health center grants.', value: (r) => COMPARED.find((c) => c.id === r.center?.compared)?.label ?? '' },
  { key: 'note', holds: 'Why a workbook was not joined, or what its amount does not hold.', value: (r) => r.said },
  { key: 'workbook_page', holds: "The filer's page on ClinX.", value: (r) => `${SITE_URL}${r.filer.view.path}` },
  { key: 'report_page', holds: 'The page on ClinX with the report those grants are in.', value: (r) => (r.center ? `${SITE_URL}${centerPath(r.center.report.key, YEAR)}` : '') },
];
export function healthCentersCsv(): string {
  const { centers, notJoined } = ohioGrants();
  const byId = new Map([...centers.map((c): [string, CsvRow] => [c.filer.id, { filer: c.filer, id: c.id, center: c, said: c.note }]), ...notJoined.map((n): [string, CsvRow] => [n.filer.id, { filer: n.filer, id: n.id, said: [n.said, n.note].filter((t) => t !== '').join(' ') }])]);
  const rows = filers().flatMap((f) => byId.get(f.id) ?? []);
  return toCsv(GRANT_COLUMNS.map((c) => c.key), rows.map((r) => GRANT_COLUMNS.map((c) => c.value(r))));
}
