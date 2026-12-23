/**
 * The small parts that tie a health center's record page, and a state's list of records, to the rest of the site:
 *   - grantStrip: the federal grants of every year held, for the page of a health center's latest report;
 *   - moreOf: the health center's place in the site's other pages ("More on this health center");
 *   - stateTotals: what a state's health centers drew in the latest year, and how many cost tables HRSA withholds.
 *
 * Every figure comes from the module that owns it (hc-grants, hc-cost-tables, ohio-grants, hc-medicare), so a record
 * page and the page it leads to cannot differ. No change between years is worked out and no health center is ranked.
 *
 * What stays withheld: HRSA withholds no grant cell, and hc-grants stops the build if it ever does, so a state's total
 * has no hidden part. The count of withheld cost tables adds up what each report's own page already says, and holds
 * no cost.
 */
import { CARE_LIST, CARE_PATH } from './hc-care';
import { costYears } from './hc-cost-tables';
import { grantStates, grantsCenterPath, totalOf, yearsDrawn, type GrantYear } from './hc-grants';
import { INSURANCE_NAME, insuranceCenterPath } from './hc-insurance';
import { COST_REPORT_STATES, costReportsOf } from './hc-medicare';
import { PAYERS_NAME, payersCenterPath } from './hc-payers';
import { hasPicture } from './clinic-picture-cut';
import { PICTURE_NAME, picturePath } from './clinic-picture-shared';
import { PEERS_NAME, hasPeersPage, peersCenterPath, peersYear } from './hc-peers';
import { headerRows, lastYearOf, listOfYears, recordsSource, yearsMissing } from './hc-records';
import { SYSTEMS_LIST, SYSTEMS_PATH } from './hc-systems';
import { YEAR as OHIO_YEAR, workbookOf } from './ohio-grants';
import { riFilingOf } from './ri-grants';

/** The years of the strip, earliest first. An earlier report's page has none: it stays with its own year and links to the grants page. */
export const grantStrip = (key: string, year: number): GrantYear[] => (year === lastYearOf(key) ? yearsDrawn(key) : []);

/** Why the strip stops before the latest file, for a health center that HRSA's later files do not list. Said under the table. */
export function whyItEnds(key: string): string {
  const last = lastYearOf(key);
  const later = yearsMissing(key).filter((y) => y > last);
  if (later.length === 0) return '';
  const one = later.length === 1;
  return `HRSA's ${one ? 'file' : 'files'} for ${listOfYears(later)} ${one ? 'has' : 'have'} no row under this ID, so the table ends with ${last}. The ${one ? 'file does' : 'files do'} not say why. It may have closed, joined another health center or taken a new number.`;
}

/** The health center's other pages, each only where it has one. The grants are left out where the strip has its own link. */
export function moreOf(key: string, year: number): { label: string; value: string; href: string }[] {
  const latest = peersYear();
  const header = headerRows().find((h) => h.key === key && h.year === year);
  if (!header) throw new Error(`No report of ${key} for ${year}`);
  // The 340B report it filed with a state, where ClinX shows it: Ohio's workbooks and Rhode Island's forms.
  const workbook = workbookOf(key);
  const form = riFilingOf(key);
  // Nothing where HRSA withholds the payment table in every year.
  const paid = payersCenterPath(key);
  return [
    ...(hasPicture(key) ? [{ label: PICTURE_NAME, value: 'See where its patients live, on a map', href: picturePath(key) }] : []),
    ...(grantStrip(key, year).length === 0 ? [{ label: 'Federal grants', value: 'See its federal grants, year by year', href: grantsCenterPath(key) }] : []),
    { label: INSURANCE_NAME, value: 'See its patients by insurance, year by year', href: insuranceCenterPath(key) },
    ...(paid ? [{ label: PAYERS_NAME, value: 'See what it collected for each dollar charged, by who paid', href: paid }] : []),
    // The lists of the latest year, and the pages of peers, hold only the health centers that reported for it.
    ...(hasPeersPage(key)
      ? [
          { label: PEERS_NAME, value: `See the health centers like it in ${latest}`, href: peersCenterPath(key) },
          { label: 'Care by year', value: `Find its care in the list for ${latest}`, href: CARE_LIST },
          { label: 'Record systems', value: `Find its row in the record systems list for ${latest}`, href: SYSTEMS_LIST },
        ]
      : [
          { label: 'Care by year', value: 'See care at health centers, year by year', href: CARE_PATH },
          { label: 'Record systems', value: 'See the record systems health centers name', href: SYSTEMS_PATH },
        ]),
    ...(workbook ? [{ label: '340B report', value: `See the workbook it filed with Ohio for ${OHIO_YEAR}, matched by grant number`, href: workbook.path }] : []),
    ...(form ? [{ label: '340B report', value: `See the form it filed with Rhode Island for ${form.report.year}, matched by grant number`, href: form.entity.path }] : []),
    ...(COST_REPORT_STATES.includes(header.state) && costReportsOf(key).length > 0 ? [{ label: 'Medicare', value: 'See its Medicare cost reports, further down this page', href: '#medicare' }] : []),
  ];
}

export interface StateTotals {
  year: number;
  /** The health centers with a report for the year. Each is counted in both figures. */
  centers: number;
  /** All health center grants they drew: base, COVID-19 and capital. */
  drew: number;
  /** Those whose whole cost table HRSA withholds. */
  withheld: number;
  /** The first year the grants page compares, and the health centers it counts: those that reported in both. */
  comparedFrom: number;
  comparedCenters: number;
}
/** A state's latest year, or nothing with one health center: both figures would be its own, as the grants page has it. */
export function stateTotals(code: string): StateTotals | undefined {
  const year = recordsSource().latest_year;
  const here = grantStates().find((s) => s.code === code);
  if (!here) throw new Error(`No health center of ${code}`);
  const total = totalOf(here.centers, year);
  const keys = headerRows().filter((h) => h.state === code && h.year === year).map((h) => h.key);
  if (total.centers !== keys.length) throw new Error(`${code}: the grants cover ${total.centers} health centers for ${year}, and the file lists ${keys.length}`);
  if (total.centers < 2) return undefined;
  const hidden = costYears().find((y) => y.year === year)!.withheld;
  return { year, centers: total.centers, drew: total.all, withheld: keys.filter((k) => hidden.has(k)).length, comparedFrom: here.pair.from.year, comparedCenters: here.pair.centers.length };
}
