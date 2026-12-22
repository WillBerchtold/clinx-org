/**
 * The shortage area pages' rows on the kit: the counts of a place, its designations, its health center
 * sites, and the changes between two copies of HRSA's files. Every name, type, score, status, address and
 * date is HRSA's text as published; a cell HRSA leaves empty is said in words. A row is never left out:
 * a long list is folded (FOLD_OVER), whole in the page. Counts and order come from src/lib/hc-areas.ts.
 */
import {
  areaPath, countiesText, dateText, day, EMPTY_COUNTIES, EVENTS, getState, nameOf, NO_STATE, num, scoreText, SERIES, SERIES_INFO, seriesOf, siteAddress, sourceAddress, stateCodes, STATUSES,
  type AreaEvent, type ChangeView, type NoStateRow, type ProposedRow, type RecentRow, type Series, type SiteRow, type StatusCounts,
} from './hc-areas';
import { CARE, CARE_NAMES, careList, type CenterInside } from './hc-area-changes';
import { facetValues, type Cell, type Column, type Facets, type FilterChoice, type Source } from './kit';

/** A list longer than this is folded under a line that says how many rows it holds. */
export const FOLD_OVER = 20;
/** A list longer than this has a filter above it. */
export const FILTER_OVER = 8;

/** A day as a number, so a table sorts by the calendar: 2026-12-17 -> 20261217. */
const dayValue = (iso: string): number => Number(iso.replaceAll('-', ''));
const rows = (n: number): string => `${num(n)} ${n === 1 ? 'row' : 'rows'}`;
const upper = (word: string): string => word[0]!.toUpperCase() + word.slice(1);

/** HRSA's files as the source line of a table, all of them or one. */
export const hrsaSource = (when: string): Source => ({ href: '#source-heading', label: 'HRSA’s shortage area files', date: `copied ${when}` });
export const sitesSource = (when: string): Source => ({ href: sourceAddress('Health_Center_Service_Delivery_and_LookAlike_Sites.csv'), label: 'HRSA’s health center sites file', date: `copied ${when}` });

// ---- Counts ----

export const COUNT_TABLE_COLUMNS: Column[] = [
  { key: 'name', label: 'Kind of area' },
  { key: 'Designated', label: 'Designated' },
  { key: 'Proposed For Withdrawal', label: 'Proposed', full: 'Proposed For Withdrawal, a status HRSA gives in its file' },
  { key: 'Withdrawn', label: 'Withdrawn' },
];
/** The designations of each kind by status, and under each count the rows HRSA publishes for them. */
export function countRows(counts: Record<Series, StatusCounts>): Record<string, Cell>[] {
  return SERIES.map((s) => ({
    name: SERIES_INFO[s].label,
    ...Object.fromEntries(STATUSES.map((status) => [status, { text: num(counts[s][status].designations), sub: rows(counts[s][status].file_rows) }])),
  }));
}

export const EVENT_COLUMNS: Column[] = [{ key: 'name', label: 'Kind of area' }, ...EVENTS.map((e) => ({ key: e, label: upper(e) }))];
/** The events of each kind by HRSA's own dates. */
export const eventCountRows = (counts: Record<Series, Record<AreaEvent, number>>): Record<string, Cell>[] =>
  SERIES.map((s) => ({ name: SERIES_INFO[s].label, ...Object.fromEntries(EVENTS.map((e) => [e, num(counts[s][e])])) }));

export const STATE_COLUMNS: Column[] = [{ key: 'name', label: 'State or territory', sort: true }, ...SERIES.map((s) => ({ key: s, label: SERIES_INFO[s].short, sort: true }))];
/** Every state and territory, A to Z: designated in each kind of area, and under it the designations proposed for withdrawal. The rows with no state come last. */
export const stateRows = (): Record<string, Cell>[] =>
  stateCodes().map((code) => {
    const counts = getState(code).counts.designations;
    return {
      // The rows with no state go by HRSA's code for them, XX, which also keeps them after the states.
      name: code === NO_STATE ? { text: `${code}: ${nameOf(code)[0]!.toLowerCase()}${nameOf(code).slice(1)}`, href: areaPath(code) } : { text: nameOf(code), href: areaPath(code), sub: code },
      ...Object.fromEntries(SERIES.map((s) => [s, { text: num(counts[s].Designated.designations), value: counts[s].Designated.designations, sub: `${num(counts[s]['Proposed For Withdrawal'].designations)} proposed` }])),
    };
  });

// ---- Designations ----

/** A score sorts as a number; a mark such as NA, or a blank, has no place in that order. */
const scoreCell = (score: string): Cell => ({ text: scoreText(score), ...(/^-?\d+(\.\d+)?$/.test(score) ? { value: Number(score) } : {}) });
const designationName = (r: ProposedRow | RecentRow): Cell => ({ text: r.name, sub: `ID ${r.id} · ${SERIES_INFO[seriesOf(r)].short} · ${r.designation_type}` });
const counties = (r: { counties: string }): string => countiesText(r.counties) || EMPTY_COUNTIES;
const dated = (iso: string, published: string): Cell => ({ text: dateText(published), ...(iso === '' ? {} : { value: dayValue(iso) }) });

/** The kinds of area a list holds, as a select, when it holds more than one. */
export function kindChoice(list: readonly { file: string; discipline: string }[]): FilterChoice[] {
  const present = SERIES.filter((s) => list.some((r) => seriesOf(r) === s));
  return present.length > 1 ? [{ key: 'kind', label: 'Kind of area', all: 'All kinds', options: present.map((s) => ({ value: s, label: SERIES_INFO[s].short })) }] : [];
}
export const kindFacets = (list: readonly { file: string; discipline: string }[]): Facets[] => list.map((r) => ({ kind: seriesOf(r) }));

export const PROPOSED_COLUMNS: Column[] = [
  { key: 'name', label: 'Name', sort: true },
  { key: 'counties', label: 'Counties', kind: 'words' },
  { key: 'score', label: 'Score', sort: true },
  { key: 'designated', label: 'Designated', full: 'HRSA’s designation date', sort: true, dates: true },
  { key: 'updated', label: 'Updated', full: 'HRSA’s last update date', sort: true, dates: true },
];
export const proposedCells = (list: readonly ProposedRow[]): Record<string, Cell>[] =>
  list.map((r) => ({
    name: designationName(r),
    counties: counties(r),
    score: scoreCell(r.score),
    designated: dated(r.designation_date_iso, r.designation_date_as_published),
    updated: dated(r.last_update_date_iso, r.last_update_date_as_published),
  }));

export const eventColumns = (dateLabel: string, dateFull?: string): Column[] => [
  { key: 'name', label: 'Name', sort: true },
  { key: 'counties', label: 'Counties', kind: 'words' },
  { key: 'status', label: 'Status', kind: 'words', full: 'The status in HRSA’s file on the day of the copy', sort: true },
  { key: 'score', label: 'Score', sort: true },
  { key: 'date', label: dateLabel, ...(dateFull ? { full: dateFull } : {}), sort: true, dates: true },
];
export const eventCells = (list: readonly RecentRow[]): Record<string, Cell>[] =>
  list.map((r) => ({ name: designationName(r), counties: counties(r), status: r.status, score: scoreCell(r.score), date: dated(r.event_date_iso, r.event_date_as_published) }));

export const NO_STATE_COLUMNS: Column[] = [
  { key: 'name', label: 'Name', sort: true },
  { key: 'status', label: 'Status', kind: 'words', sort: true },
  { key: 'last', label: 'Last state given', kind: 'words', sort: true },
];
export const noStateCells = (list: readonly NoStateRow[]): Record<string, Cell>[] =>
  list.map((r) => ({
    name: { text: r.name, sub: `${SERIES_INFO[seriesOf(r)].short} · ${r.file} ${r.key}` },
    status: r.status,
    last: r.last_state_given === '' ? 'None in ClinX’s copies' : { text: nameOf(r.last_state_given), ...(r.last_state_given_in_copy_of === '' ? {} : { sub: `In HRSA’s file of ${day(r.last_state_given_in_copy_of)}` }) },
  }));

// ---- Sites ----

const siteName = (s: SiteRow): Cell => ({ text: s.site_name, sub: `Site ${s.key}` });
const center = (s: SiteRow): Cell => ({ text: s.health_center_name, sub: `Number ${s.health_center_number}` });
const address = (s: SiteRow): Cell => ({ text: siteAddress(s), sub: s.county === '' ? 'No county in HRSA’s file' : `County: ${s.county}` });

export const SITE_COLUMNS: Column[] = [
  { key: 'name', label: 'Site', sort: true },
  { key: 'center', label: 'Health center', kind: 'words', sort: true },
  { key: 'address', label: 'Address', kind: 'words' },
  { key: 'added', label: 'Added', full: 'HRSA’s date “Site Added to Scope this Date”', sort: true, dates: true },
];
export const siteCells = (list: readonly SiteRow[]): Record<string, Cell>[] =>
  list.map((s) => ({ name: siteName(s), center: center(s), address: address(s), added: dated(s.added_to_scope_iso, s.added_to_scope_as_published) }));

export const NOT_ACTIVE_COLUMNS: Column[] = [
  { key: 'name', label: 'Site' },
  { key: 'center', label: 'Health center', kind: 'words' },
  { key: 'address', label: 'Address', kind: 'words' },
  { key: 'status', label: 'Status', kind: 'words' },
];
export const notActiveCells = (list: readonly SiteRow[]): Record<string, Cell>[] => list.map((s) => ({ name: siteName(s), center: center(s), address: address(s), status: s.site_status }));

// ---- Sites in a marked area ----

export const INSIDE_COLUMNS: Column[] = [
  { key: 'name', label: 'Health center', full: 'The health center, and the county its sites are in', sort: true },
  { key: 'sites', label: 'Its sites there', kind: 'words', full: 'The sites HRSA lists for the health center in that county' },
  { key: 'scores', label: 'Scores', kind: 'words', full: 'For each kind of care with such an area, HRSA’s score of the marked area and of the health center’s own designation' },
  { key: 'above', label: 'Area scores higher for', kind: 'words', full: 'The kinds of care in which the marked area has the larger score' },
];
/** One row for each health center and county: its sites there, and the two scores for each kind of care. */
export const insideCells = (list: readonly CenterInside[]): Record<string, Cell>[] =>
  list.map((r) => ({
    name: { text: r.center.name, sub: r.county },
    sites: { text: r.sites.join('; '), sub: `${num(r.sites.length)} ${r.sites.length === 1 ? 'site' : 'sites'}` },
    scores: r.care.map((c) => `${CARE_NAMES[c.care]}: area ${c.areaScore}, own ${c.ownScore ?? 'none'}`).join('; '),
    above: careList(r.above),
  }));
export const insideFacets = (list: readonly CenterInside[]): Facets[] => list.map((r) => ({ care: facetValues(...r.care.map((c) => c.care.toLowerCase()), ...(r.above.length > 0 ? ['above'] : [])) }));
/** The kinds of care with a marked area, and the rows where the area scores above the health center's own. */
export function insideChoice(list: readonly CenterInside[]): FilterChoice[] {
  const kinds = CARE.filter((k) => list.some((r) => r.care.some((c) => c.care === k)));
  const above = list.some((r) => r.above.length > 0);
  if (kinds.length + (above ? 1 : 0) < 2) return [];
  return [{ key: 'care', label: 'Marked for', all: 'Any kind of care', options: [...kinds.map((k) => ({ value: k.toLowerCase(), label: CARE_NAMES[k] })), ...(above ? [{ value: 'above', label: 'Area scores higher' }] : [])] }];
}

// ---- Changes between copies ----

export const CHANGE_COLUMNS: Column[] = [
  { key: 'name', label: 'Name', sort: true },
  { key: 'kind', label: 'Change', kind: 'words', sort: true },
  { key: 'before', label: 'Before', kind: 'words' },
  { key: 'after', label: 'After', kind: 'words' },
  { key: 'copy', label: 'Seen in', kind: 'words', full: 'The later of the two copies compared, and under it the earlier one', sort: true, dates: true },
];
export const changeCells = (list: readonly ChangeView[]): Record<string, Cell>[] =>
  list.map((c) => ({
    name: { text: c.name, sub: c.ref },
    kind: { text: upper(c.kind), ...(c.field === '' ? {} : { sub: c.field }) },
    before: c.before,
    after: c.after,
    copy: { text: c.to, value: dayValue(c.toIso), sub: `from ${c.from}` },
  }));
export const changeFacets = (list: readonly ChangeView[]): Facets[] => list.map((c) => ({ kind: c.kind.replaceAll(' ', '-') }));
/** The kinds of change a list holds, as a select, when it holds more than one. */
export function changeChoice(list: readonly ChangeView[]): FilterChoice[] {
  const kinds = [...new Set(list.map((c) => c.kind))];
  return kinds.length > 1 ? [{ key: 'kind', label: 'Kind of change', all: 'All kinds', options: kinds.map((k) => ({ value: k.replaceAll(' ', '-'), label: upper(k) })) }] : [];
}
