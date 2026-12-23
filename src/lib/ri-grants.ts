/**
 * Rhode Island's health center 340B filings, each beside the report to HRSA with the same grant number: for the link
 * from a filing to the health center's record, and back.
 *
 * The two records share no ID. The state's form gives 340B IDs. HRSA's 340B list ties each to a federal grant number,
 * and the yearly reports to HRSA are filed under that number, so the two are matched on the exact number and on nothing
 * else, never on a name (src/data/rhode-island-health-centers/grants.csv, written by scripts/ri-grants.mjs). The build
 * stops when a grant number would match twice or when the filings and that file do not pair up.
 */
import grantsCsv from '../data/rhode-island-health-centers/grants.csv?raw';
import { parseCsv } from './csv';
import { formatDate, getDataset, type Entity, type Filing } from './data';
import { headerRows, type HeaderRow } from './hc-records';

export interface RiFiling {
  filing: Filing;
  entity: Entity;
  /** Its report to HRSA for the year of the filing. */
  report: HeaderRow;
}

const listRows = parseCsv(grantsCsv);
/** The day of HRSA's 340B list the grant numbers come from. */
export const riListDay = ((): string => {
  const days = new Set(listRows.map((r) => r['list_day']!));
  if (days.size !== 1) throw new Error("Rhode Island grants: the file mixes days of HRSA's list");
  return formatDate([...days][0]!);
})();

let cached: RiFiling[] | undefined;
/** Every health center filing that has a report to HRSA for its year, the latest year first. */
export function riFilings(): RiFiling[] {
  if (cached) return cached;
  const data = getDataset();
  const centers = new Map(data.entities.filter((e) => e.state === 'RI' && e.entityType === 'health_center').map((e) => [e.entityId, e]));
  const filings = data.filings.filter((f) => centers.has(f.entityId));
  const grants = new Map(listRows.map((r) => [r['filing_id']!, r['grant_number']!]));
  if (filings.length !== grants.size || filings.some((f) => !grants.has(f.filingId))) throw new Error(`Rhode Island grants: ${filings.length} health center filings and ${grants.size} rows in grants.csv. Run scripts/ri-grants.mjs`);
  cached = filings
    .flatMap((filing) => {
      const found = headerRows().filter((h) => String(h.year) === filing.reportingYear && h.grant === grants.get(filing.filingId));
      if (found.length > 1) throw new Error(`Rhode Island grants: ${filing.filingId} matches ${found.length} reports`);
      return found.map((report) => ({ filing, entity: centers.get(filing.entityId)!, report }));
    })
    .sort((a, b) => b.report.year - a.report.year);
  const used = new Set(cached.map((r) => `${r.report.key}/${r.report.year}`));
  if (used.size !== cached.length) throw new Error('Rhode Island grants: two filings match one report');
  return cached;
}

/** The filing of the health center with this key, where the two share a grant number. For the link on its record. */
export const riFilingOf = (key: string): RiFiling | undefined => riFilings().find((r) => r.report.key === key);
/** The other way: the report to HRSA with the grant number of a filing's 340B IDs, or nothing where none was matched. */
export const riReportFor = (filingId: string): HeaderRow | undefined => riFilings().find((r) => r.filing.filingId === filingId)?.report;
