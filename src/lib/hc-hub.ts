/**
 * The front page of the health centers section, and the pages that mention it. Every number here is read
 * from the copies of the parts (the records, the ZIP codes, patients, insurance, charges and payments, care, opioid use disorder, sites, grants, record systems and peers in them, the cost per visit, the changes of the report, the funding calendar and the shortage areas)
 * when the site is built; none is typed by hand. A count is a count of rows in the agencies' files on the day shown.
 */
import { MEDICARE_DATA, MEDICARE_DOWNLOADS, costReportSource, medicareFile } from './hc-medicare';
import { MEDICAID_DATA, MEDICAID_DOWNLOADS, MEDICAID_PATH, madeDay, medicaidFile } from './hc-medicaid';
import { AREAS_PATH, AREAS_DOWNLOADS, day as areasDay, getIndex, num, rawFile as areasFile, stateCodes, SERIES, SERIES_INFO } from './hc-areas';
import { CHANGES_DATA, CHANGE_FILES, changeFile } from './hc-area-changes';
import { GRANTS_DATA, GRANTS_NAME, GRANTS_PATH, GRANT_FILES, bigDollars, grantFile, grantYears, grantsDay } from './hc-grants';
import { CARE_DATA, CARE_FILES, CARE_NAME, CARE_PATH, careDay, careFile, dentalThroughout, everyYear } from './hc-care';
import { OPIOID_DATA, OPIOID_FILES, OPIOID_NAME, OPIOID_PATH, opioidDay, opioidFile, opioidHeadline } from './hc-opioid';
import { SYSTEMS_DATA, SYSTEMS_NAME, SYSTEMS_PATH, SYSTEM_FILES, ofFamily, systemFile, systemYears, systemsDay } from './hc-systems';
import { ZIPS_DATA, ZIPS_NAME, ZIPS_PATH, ZIP_FILES, latestYear, tallyOf, yearSpan, zipFile, zipStates, zipsDay } from './hc-zips';
import { SITES_DATA, SITES_NAME, SITES_PATH, SITE_FILES, listDay, over40, shareOf, siteFile, today, yearsDay } from './hc-sites';
import { PATIENTS_DATA, PATIENTS_NAME, PATIENTS_PATH, PATIENT_FILES, LINES as PATIENT_LINES, latestPair, mustCompare, pairChange, patientFile, patientsDay } from './hc-patients';
import { COST_DATA, COST_FILES, COST_NAME, COST_PATH, costDay, costFile, costStates, lastWhole, nationalYear, whole, wholeTables } from './hc-cost-visits';
import { INSURANCE_DATA, INSURANCE_FILES, INSURANCE_NAME, INSURANCE_PATH, firstYear as firstInsured, insuranceDay, insuranceFile, lastYear as lastInsured, nationalLine } from './hc-insurance';
import { PAYERS_DATA, PAYERS_FILES, PAYERS_NAME, PAYERS_PATH, SINCE as PAID_SINCE, countryMiddle, forOne, lastYear as lastPaid, payersDay, payersFile } from './hc-payers';
import { PEERS_DATA, PEERS_NAME, PEERS_PATH, PEER_FILES, peerFile, peersDay, peersYear, reachOf } from './hc-peers';
import { REPORT_CHANGES_DATA, REPORT_CHANGES_NAME, REPORT_CHANGES_PATH, REPORT_CHANGE_FILES, reportChangeFile, reportChangesDay, tally } from './hc-report-changes';
import { FUNDING_FEED, FUNDING_HOME, DOWNLOADS as FUNDING_DOWNLOADS, ahead, dayText, downloadPath, fundingFile, getFunding } from './hc-funding';
import { WORK_RULE_DATA, WORK_RULE_DOWNLOADS, WORK_RULE_PATH, fileDay, ruleStatus, workRuleFile } from './hc-work-rule';
import { DATA_PATH, DOWNLOADS as RECORDS_DOWNLOADS, RECORDS_PATH, formatDay, headerRows, listRows, placesWords, rawFile as recordsFile, recordsSource, refreshDay } from './hc-records';

export { HC_HOME, HC_NAME } from './site';

export interface Fact {
  label: string;
  value: string;
}

export interface PartCard {
  id: 'records' | 'zips' | 'patients' | 'insurance' | 'payers' | 'care' | 'opioid' | 'sites' | 'costs' | 'grants' | 'systems' | 'peers' | 'report' | 'funding' | 'areas' | 'medicare';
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
  id: 'records' | 'zips' | 'patients' | 'insurance' | 'payers' | 'care' | 'opioid' | 'sites' | 'costs' | 'grants' | 'systems' | 'peers' | 'report' | 'funding' | 'areas' | 'medicare' | 'medicaid' | 'workrule';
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
  const patients = mustCompare('all');
  const care = everyYear();
  const lastCare = care[care.length - 1]!;
  const dental = dentalThroughout();
  const { last: opioid, same: opioidEvery } = opioidHeadline();
  const systems = systemYears();
  const lastSystems = systems[systems.length - 1]!;
  const zips = tallyOf(latestYear());
  const sites = today();
  const costYears = wholeTables();
  const visitCost = nationalYear(lastWhole());
  const peers = reachOf('page');
  const lines = tally();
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
        { label: 'HRSA refreshed the latest file', value: recordsRefreshed() },
      ],
      href: RECORDS_PATH,
      go: 'Open the records',
    },
    {
      id: 'zips',
      label: ZIPS_NAME,
      title: 'Who reports patients from a ZIP code',
      say: 'Type one or more ZIP codes and see each health center that reported patients from them, how many, year by year, and by which insurance.',
      facts: [
        { label: 'Years', value: `${yearSpan()[0]} to ${yearSpan()[1]}` },
        { label: `ZIP codes health centers named in ${latestYear()}`, value: num(zips.zips) },
        { label: 'Of them, named by one health center only', value: num(zips.one) },
      ],
      href: ZIPS_PATH,
      go: 'Look up a ZIP code',
    },
    {
      id: 'patients',
      label: PATIENTS_NAME,
      title: 'Which patients they reported more of, and fewer of',
      say: 'Children, people with and without insurance, agricultural workers, veterans and more: the same health centers from one year to the next, for the country and for each state large enough to show.',
      facts: [
        { label: 'Years compared', value: `${latestPair().from} and ${latestPair().to}` },
        { label: 'Groups of patients', value: num(PATIENT_LINES.length) },
        { label: `All patients at the same ${num(patients.centers)} health centers`, value: pairChange(patients) },
      ],
      href: PATIENTS_PATH,
      go: 'Open patients by year',
    },
    {
      id: 'insurance',
      label: INSURANCE_NAME,
      title: 'Private insurance, Medicaid or none, year by year',
      say: 'The main insurance of health center patients, adults and children apart: every year, for the country, each state and every health center.',
      facts: [
        { label: 'Years', value: `${firstInsured()} to ${lastInsured()}` },
        { label: `Patients with private insurance in ${lastInsured()}`, value: nationalLine('private').years.at(-1)!.share },
        { label: `Patients with none in ${lastInsured()}`, value: nationalLine('none').years.at(-1)!.share },
      ],
      href: INSURANCE_PATH,
      go: 'Open insurance by year',
    },
    {
      id: 'payers',
      label: PAYERS_NAME,
      title: 'What health centers charged, and what they collected',
      say: 'Medicaid, Medicare, private insurance and patients themselves: what came in for each dollar charged, with sliding fee discounts and bad debt, where HRSA publishes the figures.',
      facts: [
        { label: 'Years compared', value: `${PAID_SINCE} to ${lastPaid()}` },
        { label: `Collected for each $1 charged to Medicaid in ${lastPaid()}, at the middle one published`, value: forOne(countryMiddle(lastPaid(), 'medicaid').middle) },
        { label: 'For each $1 charged to patients', value: forOne(countryMiddle(lastPaid(), 'patients').middle) },
      ],
      href: PAYERS_PATH,
      go: 'Open charges and payments',
    },
    {
      id: 'care',
      label: CARE_NAME,
      title: 'Which care each health center reported',
      say: 'Dental care, care at schools, prenatal care and opioid medication: how many health centers reported each, every state, and whose reports went from none to some or the other way.',
      facts: [
        { label: 'Years', value: `${care[0]!.year} to ${lastCare.year}` },
        { label: `Reported dental care in ${lastCare.year}`, value: num(lastCare.dental.centers) },
        { label: 'Reported dental care in every year', value: `${num(dental.dental)} of ${num(dental.reporting)}` },
      ],
      href: CARE_PATH,
      go: 'Open the care pages',
    },
    {
      id: 'opioid',
      label: OPIOID_NAME,
      title: 'Medication for opioid use disorder, as reported',
      say: 'How many health centers reported patients and how many reported none, by setting, size and state, with what HRSA asked in each year.',
      facts: [
        { label: `Reported patients in ${opioid.year}`, value: `${num(opioid.some)} of ${num(opioid.reports)}` },
        { label: `Reported none in ${opioid.year}`, value: num(opioid.none) },
        { label: 'Reported none in any of five years', value: `${num(opioidEvery.none)} of ${num(opioidEvery.filed)}` },
      ],
      href: OPIOID_PATH,
      go: 'Open the page on opioid use disorder',
    },
    {
      id: 'sites',
      label: SITES_NAME,
      title: 'Where they see patients, and the weekly hours they list',
      say: 'Clinics, sites at schools, vans and seasonal sites, with the weekly hours each one lists: every state, every health center, and how the lists changed from year to year.',
      facts: [
        { label: `Sites, at ${num(sites.centers)} health centers`, value: num(sites.all.sites) },
        { label: 'Clinics that list more than 40 hours a week', value: shareOf(over40(sites.kinds.clinic), sites.kinds.clinic) },
        { label: 'Sites at schools', value: num(sites.kinds.school.sites) },
      ],
      href: SITES_PATH,
      go: 'Open sites and hours',
    },
    {
      id: 'costs',
      label: COST_NAME,
      title: 'What a visit costs, by the centers’ own reports',
      say: 'The cost per visit health centers file with Medicare, next to the rate Medicare pays: every year, every state and each center.',
      facts: [
        { label: 'Years', value: `${costYears[0]} to ${lastWhole()}` },
        { label: `Middle cost per visit, ${lastWhole()}`, value: whole(visitCost.middle) },
        { label: 'Reports above Medicare’s rate', value: `${num(visitCost.above)} of ${num(visitCost.reports)}` },
      ],
      href: COST_PATH,
      go: 'Open the cost per visit',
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
      say: 'The electronic record system each health center told HRSA it uses: every year, every state, and where the answer changed.',
      facts: [
        { label: 'Years', value: `${systems[0]!.year} to ${lastSystems.year}` },
        { label: `Named eClinicalWorks in ${lastSystems.year}`, value: num(ofFamily(lastSystems, 'ecw').centers) },
        { label: `Named Epic in ${lastSystems.year}, directly or through OCHIN`, value: num(ofFamily(lastSystems, 'epic').centers) },
      ],
      href: SYSTEMS_PATH,
      go: 'Open the record systems',
    },
    {
      id: 'peers',
      label: PEERS_NAME,
      title: 'The health centers like yours',
      say: 'Pick a health center and see the ones like it by one written rule, with where its published figures fall among theirs. Nothing is ranked.',
      facts: [
        { label: 'Report year', value: String(peersYear()) },
        { label: 'Health centers with ten or more peers', value: num(peers.enough) },
        { label: 'With fewer, or none', value: num(peers.few + peers.none) },
      ],
      href: PEERS_PATH,
      go: 'Find the peers',
    },
    {
      id: 'report',
      label: REPORT_CHANGES_NAME,
      title: 'Which lines of the report changed',
      say: 'The lines HRSA added, ended or reworded in the yearly report, with the words before and after, and what cannot be compared from one year to another.',
      facts: [
        { label: 'Report years', value: `${source.years[0]} to ${source.latest_year}` },
        { label: `Lines in the ${source.latest_year} report`, value: num(lines.last) },
        { label: `Lines of the ${source.years[0]} report with the same words in every year`, value: `${num(lines.same)} of ${num(lines.lines)}` },
      ],
      href: REPORT_CHANGES_PATH,
      go: 'Open the changes',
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
      say: 'Shortage areas and underserved areas that HRSA has designated, the ones it marks Proposed For Withdrawal, what changed in the last year, and the health center sites it lists.',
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

/** The day HRSA says it last refreshed its latest workbook. Files are dated by the day ClinX copied them (partDays). */
export const recordsRefreshed = (): string => refreshDay(recordsSource().workbooks[String(recordsSource().latest_year)]!.report_last_refreshed);

/** The day of each part's files, for the line under the cards. */
export function partDays(): { records: string; zips: string; patients: string; insurance: string; payers: string; care: string; opioid: string; sites: string; costs: string; grants: string; systems: string; peers: string; report: string; funding: string; areas: string } {
  return {
    // The day the workbooks were copied, as every other part that rests on them says it.
    records: zipsDay(),
    zips: zipsDay(),
    patients: patientsDay(),
    insurance: insuranceDay(),
    payers: payersDay(),
    care: careDay(),
    opioid: opioidDay(),
    sites: listDay(),
    costs: costDay(),
    grants: grantsDay(),
    systems: systemsDay(),
    peers: peersDay(),
    report: reportChangesDay(),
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
      day: `HRSA’s latest file was refreshed on ${recordsRefreshed()}`,
      files: [
        { name: 'health-centers.csv', href: RECORDS_DOWNLOADS.centers, what: 'One row for each health center and year: name, address, funding flags and the number of rows in HRSA’s list of sites, as HRSA published them', text: recordsFile('health-centers.csv') },
        { name: 'coverage.csv', href: RECORDS_DOWNLOADS.coverage, what: 'One row for each state or territory and year: the number of health centers HRSA’s file lists there, and whether their reports are on ClinX', text: recordsFile('coverage.csv') },
        { name: 'lines.csv', href: RECORDS_DOWNLOADS.lines, what: 'The lines and columns of the reports: HRSA’s table, line and column titles, and the kind of value each holds', text: recordsFile('lines.csv') },
      ],
      note: `One file for each health center, with all its years and every cell address, is linked from that health center’s pages. There are ${num(new Set(headerRows().map((h) => h.key)).size)}, at ${DATA_PATH}centers/ followed by the center’s number and .json.`,
    },
    {
      id: 'zips',
      title: ZIPS_NAME,
      page: ZIPS_PATH,
      day: `From HRSA’s tables of patients by ZIP code, copied ${zipsDay()}`,
      files: ZIP_FILES.map((f) => ({ name: f.name, href: `${ZIPS_DATA}${f.name}`, what: f.what, text: zipFile(f.name) })),
      note: `Each state’s own file, with every health center and its patients, is linked from the state table on the ZIP code page. There are ${num(zipStates().length)}, with one for the ZIP codes that could not be placed in a state.`,
    },
    {
      id: 'patients',
      title: PATIENTS_NAME,
      page: PATIENTS_PATH,
      day: `Compared by ClinX from HRSA’s report files of ${patientsDay()}`,
      files: PATIENT_FILES.map((f) => ({ name: f.name, href: `${PATIENTS_DATA}${f.name}`, what: f.what, text: patientFile(f.name) })),
      note: 'Totals for the country and the states only. A health center with a withheld count is left out, and no file lists health centers.',
    },
    {
      id: 'insurance',
      title: INSURANCE_NAME,
      page: INSURANCE_PATH,
      day: `Counted from HRSA’s report files, copied on ${insuranceDay()}`,
      files: INSURANCE_FILES.map((f) => ({ name: f.name, href: `${INSURANCE_DATA}${f.name}`, what: f.what, text: insuranceFile(f.name) })),
      note: 'Added up by ClinX from the counts HRSA printed. A count of 1 to 15 patients is marked withheld, and a total ClinX leaves out is marked not shown.',
    },
    {
      id: 'payers',
      title: PAYERS_NAME,
      page: PAYERS_PATH,
      day: `Worked out from HRSA’s report files, copied on ${payersDay()}`,
      files: PAYERS_FILES.map((f) => ({ name: f.name, href: `${PAYERS_DATA}${f.name}`, what: f.what, text: payersFile(f.name) })),
      note: 'For the health centers whose payment table HRSA publishes. The others are marked withheld.',
    },
    {
      id: 'care',
      title: CARE_NAME,
      page: CARE_PATH,
      day: `Counted from HRSA’s reports in the copy of ${careDay()}`,
      files: CARE_FILES.map((f) => ({ name: f.name, href: `${CARE_DATA}${f.name}`, what: f.what, text: careFile(f.name) })),
      note: 'These counts are ClinX’s own. A count of 1 to 15 patients is marked withheld.',
    },
    {
      id: 'opioid',
      title: OPIOID_NAME,
      page: OPIOID_PATH,
      day: `Counted from HRSA’s reports in the copy of ${opioidDay()}`,
      files: OPIOID_FILES.map((f) => ({ name: f.name, href: `${OPIOID_DATA}${f.name}`, what: f.what, text: opioidFile(f.name) })),
      note: 'HRSA changed which patients count in 2023, 2024 and 2025, so a difference between two years is not a count of new care. No file lists health centers.',
    },
    {
      id: 'sites',
      title: SITES_NAME,
      page: SITES_PATH,
      day: `Counted from HRSA’s list of service sites of ${listDay()}`,
      files: SITE_FILES.map((f) => ({ name: f.name, href: `${SITES_DATA}${f.name}`, what: f.what, text: siteFile(f.name), ...(f.name === 'years.csv' ? { date: yearsDay() } : {}) })),
      note: 'The hours are what each health center entered. The yearly file has funded health centers only, so its totals are not those of the other two.',
    },
    {
      id: 'costs',
      title: COST_NAME,
      page: COST_PATH,
      day: `Counted from CMS’s cost report file, copied on ${costDay()}`,
      files: COST_FILES.map((f) => ({ name: f.name, href: `${COST_DATA}${f.name}`, what: f.what, text: costFile(f.name) })),
      note: `Each state’s page has its own file, with every full report as filed. There are ${num(costStates().length)}, at ${COST_DATA}states/ followed by the state code and .csv.`,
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
      id: 'peers',
      title: PEERS_NAME,
      page: PEERS_PATH,
      day: `Matched by ClinX. Its copy of HRSA’s files is from ${peersDay()}`,
      files: PEER_FILES.map((f) => ({ name: f.name, href: `${PEERS_DATA}${f.name}`, what: f.what, text: peerFile(f.name) })),
      note: `The matches and the middle halves are ClinX’s. The figures are HRSA’s, in a copy from ${peersDay()}.`,
    },
    {
      id: 'report',
      title: REPORT_CHANGES_NAME,
      page: REPORT_CHANGES_PATH,
      day: `Compared by ClinX from the lists of lines in HRSA’s report files, copied on ${reportChangesDay()}`,
      files: REPORT_CHANGE_FILES.map((f) => ({ name: f.name, href: `${REPORT_CHANGES_DATA}${f.name}`, what: f.what, text: reportChangeFile(f.name) })),
      note: 'The words are HRSA’s and the readings are ClinX’s. Neither file has a value that a health center reported.',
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
        ...CHANGE_FILES.map((f) => ({ name: f.name, href: `${CHANGES_DATA}${f.name}`, what: f.what, text: changeFile(f.name) })),
      ],
      note: `One file for each state or territory is at ${AREAS_DOWNLOADS}states/ followed by the state code and .json. There are ${num(stateCodes().length)}: one for each of ${num(stateCodes().filter((c) => c !== 'XX').length)} states and territories, and XX for the rows that give no state.`,
    },
    {
      id: 'medicare',
      title: 'Medicare',
      page: '/health-centers/medicare-medicaid/#rate',
      day: `CMS’s cost report file retrieved on ${costReportSource().day}`,
      files: MEDICARE_DOWNLOADS.map((d) => ({ name: d.name, href: `${MEDICARE_DATA}${d.name}`, what: d.what, text: medicareFile(d.name) })),
      note: 'The cost reports here are matched to health centers’ records in Rhode Island and Massachusetts only. The cost per visit files cover the country.',
    },
    {
      id: 'medicaid',
      title: 'Medicaid payment by state',
      page: MEDICAID_PATH,
      day: `The table was made on ${formatDay(madeDay())}`,
      files: MEDICAID_DOWNLOADS.map((d) => ({ name: d.name, href: `${MEDICAID_DATA}${d.name}`, what: d.what, text: medicaidFile(d.name), date: formatDay(madeDay()) })),
      note: 'Each answer is as of the date its document carries; where a document gives no date, the page says so. The words in quotation are the documents’ own; the answers beside them are ClinX’s reading.',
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
