/**
 * The front page of the health centers section, and the pages that mention it. Every number here is read
 * from the copies of the parts (the records, the grants and record systems in them, the funding calendar and the shortage areas)
 * when the site is built; none is typed by hand. A count is a count of rows in the agencies' files on the day shown.
 */
import { MEDICARE_DATA, MEDICARE_DOWNLOADS, costReportSource, medicareFile } from './hc-medicare';
import { AREAS_PATH, AREAS_DOWNLOADS, day as areasDay, getIndex, num, rawFile as areasFile, stateCodes, SERIES, SERIES_INFO } from './hc-areas';
import { GRANTS_DATA, GRANTS_NAME, GRANTS_PATH, GRANT_FILES, bigDollars, grantFile, grantYears, grantsDay } from './hc-grants';
import { SYSTEMS_DATA, SYSTEMS_NAME, SYSTEMS_PATH, SYSTEM_FILES, ofFamily, systemFile, systemYears, systemsDay } from './hc-systems';
import { FUNDING_FEED, FUNDING_HOME, DOWNLOADS as FUNDING_DOWNLOADS, ahead, dayText, downloadPath, fundingFile, getFunding } from './hc-funding';
import { WORK_RULE_DATA, WORK_RULE_DOWNLOADS, WORK_RULE_PATH, fileDay, ruleStatus, workRuleFile } from './hc-work-rule';
import { DATA_PATH, DOWNLOADS as RECORDS_DOWNLOADS, RECORDS_PATH, formatDay, headerRows, listRows, placesWords, rawFile as recordsFile, recordsSource, refreshDay } from './hc-records';

export { HC_HOME, HC_NAME } from './site';

export interface Fact {
  label: string;
  value: string;
}

export interface PartCard {
  id: 'records' | 'grants' | 'systems' | 'funding' | 'areas' | 'medicare';
  label: string;
  title: string;
  say: string;
  facts: Fact[];
  href: string;
  go: string;
}

/** One downloadable file: its name, address, plain sentence, and the text served at that address. */
export interface HcFile {
  name: string;
  href: string;
  what: string;
  text: string;
  /** The day of this file, as shown, where the files of its group do not share one. */
  date?: string;
}
export interface HcFileGroup {
  id: 'records' | 'grants' | 'systems' | 'funding' | 'areas' | 'medicare' | 'workrule';
  title: string;
  page: string;
  day: string;
  files: HcFile[];
  /** Said once under the group's list. */
  note: string;
}

/** The cards of the front page. */
export function partCards(): PartCard[] {
  const source = recordsSource();
  const rows = listRows();
  const byState = [...new Set(rows.map((r) => r.state))];
  const funding = getFunding();
  const forecasts = funding.opportunities.filter((o) => o.status === 'forecasted').length;
  const posted = funding.opportunities.length - forecasts;
  const grants = grantYears();
  const lastGrants = grants[grants.length - 1]!;
  const systems = systemYears();
  const lastSystems = systems[systems.length - 1]!;
  const index = getIndex();
  const primary = index.national_counts.designations['hpsa-pc'];
  return [
    {
      id: 'records',
      label: 'Public records',
      title: 'What each health center reported',
      say: 'Each health center’s yearly report to HRSA, line by line in HRSA’s own words: patients, services, staff, costs and revenue.',
      facts: [
        { label: `Health centers, ${placesWords(byState)}`, value: num(rows.length) },
        { label: 'Report years', value: `${source.years[0]} to ${source.latest_year}` },
        { label: 'HRSA refreshed the latest file', value: refreshDay(source.workbooks[String(source.latest_year)]!.report_last_refreshed) },
      ],
      href: RECORDS_PATH,
      go: 'Open the records',
    },
    {
      id: 'grants',
      label: GRANTS_NAME,
      title: 'What each health center drew, year by year',
      say: 'The base grant, the pandemic money that is running out, and dollars for each patient, for every health center, each state and the country.',
      facts: [
        { label: 'Years', value: `${grants[0]!.year} to ${lastGrants.year}` },
        { label: `Base grant drawn in ${lastGrants.year}, all health centers`, value: bigDollars(lastGrants.base) },
        { label: `COVID-19 grants drawn in ${lastGrants.year}`, value: bigDollars(lastGrants.covid) },
      ],
      href: GRANTS_PATH,
      go: 'Open the grants',
    },
    {
      id: 'systems',
      label: SYSTEMS_NAME,
      title: 'The record system each health center names',
      say: 'The electronic record system each health center told HRSA it uses: every year, every state, and the changes from one system to another.',
      facts: [
        { label: 'Years', value: `${systems[0]!.year} to ${lastSystems.year}` },
        { label: `Named eClinicalWorks in ${lastSystems.year}`, value: num(ofFamily(lastSystems, 'ecw').centers) },
        { label: `Named Epic in ${lastSystems.year}, directly or through OCHIN`, value: num(ofFamily(lastSystems, 'epic').centers) },
      ],
      href: SYSTEMS_PATH,
      go: 'Open the record systems',
    },
    {
      id: 'funding',
      label: 'Funding and deadlines',
      title: 'HRSA opportunities on one calendar',
      say: 'The dates of HRSA’s funding opportunities and of the Federal Register documents that name health centers, in date order, with a calendar file.',
      facts: [
        { label: 'Opportunities', value: `${num(funding.opportunities.length)} (${num(forecasts)} forecast, ${num(posted)} posted)` },
        // Counted from the day of the files, which the front page names in this fact's label.
        { label: 'Dates ahead', value: num(ahead(funding, funding.day).length) },
        { label: 'Federal Register documents', value: num(funding.register.length) },
      ],
      href: FUNDING_HOME,
      go: 'Open the calendar',
    },
    {
      id: 'areas',
      label: 'Shortage areas',
      title: 'HRSA designations, state by state',
      say: 'Shortage areas and underserved areas that HRSA has designated, the designations it proposes to withdraw, what changed in the last year, and the health center sites it lists.',
      facts: [
        { label: 'States and territories', value: num(stateCodes().filter((c) => c !== 'XX').length) },
        { label: `${SERIES_INFO[SERIES[0]].short}, designated`, value: num(primary.Designated.designations) },
        { label: `${SERIES_INFO[SERIES[0]].short}, proposed for withdrawal`, value: num(primary['Proposed For Withdrawal'].designations) },
      ],
      href: AREAS_PATH,
      go: 'Open the shortage areas',
    },
  ];
}

/** The day of each part's files, for the line under the cards. */
export function partDays(): { records: string; grants: string; systems: string; funding: string; areas: string } {
  const source = recordsSource();
  const latest = source.workbooks[String(source.latest_year)]!;
  return {
    records: refreshDay(latest.report_last_refreshed),
    grants: grantsDay(),
    systems: systemsDay(),
    funding: dayText(getFunding().day),
    areas: areasDay(getIndex().snapshot_day),
  };
}

/** The files the parts offer, grouped by part, as the Data page and the front page list them. */
export function fileGroups(): HcFileGroup[] {
  const funding = getFunding();
  const index = getIndex();
  return [
    {
      id: 'records',
      title: 'Public records',
      page: RECORDS_PATH,
      day: `HRSA’s latest file was refreshed on ${refreshDay(recordsSource().workbooks[String(recordsSource().latest_year)]!.report_last_refreshed)}`,
      files: [
        { name: 'health-centers.csv', href: RECORDS_DOWNLOADS.centers, what: 'One row for each health center and year: name, address, funding flags and the number of rows in HRSA’s list of sites, as HRSA published them', text: recordsFile('health-centers.csv') },
        { name: 'coverage.csv', href: RECORDS_DOWNLOADS.coverage, what: 'One row for each state or territory and year: the number of health centers HRSA’s file lists there, and whether their reports are on ClinX', text: recordsFile('coverage.csv') },
        { name: 'lines.csv', href: RECORDS_DOWNLOADS.lines, what: 'The lines and columns of the reports: HRSA’s table, line and column titles, and the kind of value each holds', text: recordsFile('lines.csv') },
      ],
      note: `One file for each health center, with all its years and every cell address, is linked from that health center’s pages. There are ${num(new Set(headerRows().map((h) => h.key)).size)}, at ${DATA_PATH}centers/ followed by the center’s number and .json.`,
    },
    {
      id: 'grants',
      title: GRANTS_NAME,
      page: GRANTS_PATH,
      day: `Counted from HRSA’s report files, copied on ${grantsDay()}`,
      files: GRANT_FILES.map((f) => ({ name: f.name, href: `${GRANTS_DATA}${f.name}`, what: f.what, text: grantFile(f.name) })),
      note: `Added up by ClinX from HRSA’s report files, copied on ${grantsDay()}.`,
    },
    {
      id: 'systems',
      title: SYSTEMS_NAME,
      page: SYSTEMS_PATH,
      day: `Grouped from the report files copied on ${systemsDay()}`,
      files: SYSTEM_FILES.map((f) => ({ name: f.name, href: `${SYSTEMS_DATA}${f.name}`, what: f.what, text: systemFile(f.name) })),
      note: `Grouped and counted by ClinX from HRSA’s report files, copied on ${systemsDay()}.`,
    },
    {
      id: 'funding',
      title: 'Funding and deadlines',
      page: FUNDING_HOME,
      day: `Files of ${dayText(funding.day)}`,
      files: FUNDING_DOWNLOADS.map((d) => ({ name: d.name, href: downloadPath(d.name), what: d.what.replace(/\.$/, ''), text: fundingFile(d.name) })),
      note: `The calendar file, ${FUNDING_FEED}, holds the ${num(funding.events.length)} dated events as all-day events that a calendar app can open or subscribe to.`,
    },
    {
      id: 'areas',
      title: 'Shortage areas',
      page: AREAS_PATH,
      day: `Files of ${areasDay(index.snapshot_day)}`,
      files: [
        { name: 'states.json', href: `${AREAS_DOWNLOADS}states.json`, what: 'Counts for every state and territory', text: areasFile('states.json') },
        { name: 'recent.csv', href: `${AREAS_DOWNLOADS}recent.csv`, what: 'Every designated, withdrawn and updated event of the last 365 days, all states', text: areasFile('recent.csv') },
        { name: 'proposed.csv', href: `${AREAS_DOWNLOADS}proposed.csv`, what: 'Every designation HRSA marks Proposed For Withdrawal, all states', text: areasFile('proposed.csv') },
        { name: 'sites-recent.csv', href: `${AREAS_DOWNLOADS}sites-recent.csv`, what: 'Health center sites added to scope in the last 365 days, all states', text: areasFile('sites-recent.csv') },
        { name: 'changes.csv', href: `${AREAS_DOWNLOADS}changes.csv`, what: 'Changes between ClinX’s copies, all states', text: areasFile('changes.csv') },
      ],
      note: `One file for each state or territory is at ${AREAS_DOWNLOADS}states/ followed by the state code and .json. There are ${num(stateCodes().length)}.`,
    },
    {
      id: 'medicare',
      title: 'Medicare',
      page: '/health-centers/#medicare-heading',
      day: `CMS’s cost report file retrieved on ${costReportSource().day}`,
      files: MEDICARE_DOWNLOADS.map((d) => ({ name: d.name, href: `${MEDICARE_DATA}${d.name}`, what: d.what, text: medicareFile(d.name) })),
      note: 'Cost reports are held for Rhode Island and Massachusetts so far. Each Rhode Island and Massachusetts health center’s page lists its own.',
    },
    {
      id: 'workrule',
      title: 'Medicaid’s work rule',
      page: WORK_RULE_PATH,
      day: `Where each state stands was checked on ${formatDay(ruleStatus().checked)}`,
      files: WORK_RULE_DOWNLOADS.map((d) => ({ name: d.name, href: `${WORK_RULE_DATA}${d.name}`, what: d.what, text: workRuleFile(d.name), date: formatDay(fileDay(d.name)) })),
      note: 'The numbers are as the health centers reported them to HRSA; the totals and shares are ClinX’s. Where each state stands is from KFF’s tracker and the states’ own pages.',
    },
  ];
}

/** A file's size in plain units. */
export function sizeOf(text: string): string {
  const bytes = new TextEncoder().encode(text).length;
  return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** The SHA-256 of a text, in hexadecimal. */
export async function sha256Of(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
