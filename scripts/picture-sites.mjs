// Makes the clinic picture's list of sites (src/data/health-centers/picture/sites.csv) from HRSA's own list.
//
// In plain words: HRSA publishes every site of every health center, with the point its address stands at. This script
// keeps the active sites of the health centers whose reports the site holds, and the few columns the picture shows.
// No telephone number, web address or name of a person is kept. A site HRSA gives no point for stays in, and says so.
//
// Usage: node scripts/picture-sites.mjs <Health_Center_Service_Delivery_and_LookAlike_Sites.csv>
// The file is at https://data.hrsa.gov/DataDownload/DD_Files/Health_Center_Service_Delivery_and_LookAlike_Sites.csv
// The other copies of this list in the repository leave the points out, so they cannot stand in for it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITE, csv, held, run, save } from './hc/picture.mjs';
import { parseCsv } from './hc/records.mjs';
import { partDir } from './hc/shared.mjs';

/** The picture's columns that are HRSA's cells as they are, by HRSA's names for them. */
const KEPT = {
  name: 'Site Name',
  role: 'Health Center Type Description',
  location_type: 'Health Center Location Type Description',
  setting: 'Health Center Service Delivery Site Location Setting Description',
  hours_a_week: 'Operating Hours per Week',
  address: 'Site Address',
  city: 'Site City',
  state: 'Site State Abbreviation',
};
const [ID, ORGANIZATION, GRANT, STATUS, ZIP, LON, LAT, DAY] = [
  'BPHC Assigned Number', 'BHCMIS Organization Identification Number', 'Health Center Number', 'Site Status Description', 'Site Postal Code',
  'Geocoding Artifact Address Primary X Coordinate', 'Geocoding Artifact Address Primary Y Coordinate', 'Data Warehouse Record Create Date',
];

/** The rows of sites.csv and the day of the list, from the texts of HRSA's list and of the reports' health-centers.csv. */
export function readSites(list, reports) {
  const { header, records } = parseCsv(list.replace(/^\uFEFF/, ''));
  const gone = [ID, ORGANIZATION, GRANT, STATUS, ...Object.values(KEPT), ZIP, LON, LAT, DAY].filter((name) => !header.includes(name));
  if (gone.length > 0) throw new Error(`HRSA's list has no column ${gone.map((name) => `"${name}"`).join(', ')}: see what it is called now`);
  // The last column is the day of the list, so a row cut short shows here too.
  const days = [...new Set(records.map((r) => r[DAY]))];
  const day = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(days[0] ?? '');
  if (days.length !== 1 || !day) throw new Error(`the rows of HRSA's list should all carry one day, but they carry ${days.length}: download it again`);

  // A health center's sites are filed under its number with HRSA, or else under the grant number of its latest report.
  const latest = new Map();
  for (const r of parseCsv(reports).records) if (!(Number(latest.get(r.health_center)?.year) > Number(r.year))) latest.set(r.health_center, r);
  const byGrant = new Map([...latest].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, r]) => [r.grant_number, key]));
  const rows = [];
  for (const r of records) {
    const key = latest.has(r[ORGANIZATION]) ? r[ORGANIZATION] : byGrant.get(r[GRANT]);
    if (key === undefined || r[STATUS] !== 'Active') continue;
    const point = [r[LON], r[LAT]].map((v) => Number(Number(v).toFixed(5)));
    if (point.includes(NaN)) throw new Error(`${r[ID]}: its point is not two numbers`);
    const placed = !point.includes(0); // blank in HRSA's list
    rows.push({ id: r[ID], cells: [key, ...Object.values(KEPT).map((c) => r[c]), r[ZIP].slice(0, 5), ...(placed ? [...point, ''] : ['', '', "HRSA's list gives no point"])] });
  }
  if (rows.length === 0) throw new Error("HRSA's list has no active site of a health center with a report");
  const order = ({ id, cells: [key, name] }) => [key, name, id];
  rows.sort((a, b) => { const [x, y] = [order(a), order(b)], i = x.findIndex((v, n) => v !== y[n]); return i < 0 ? 0 : x[i] < y[i] ? -1 : 1; });
  return { day: `${day[3]}-${day[1]}-${day[2]}`, rows: rows.map((r) => r.cells) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run('picture-sites', () => {
    if (!process.argv[2]) throw new Error("give the path of HRSA's list of sites");
    const { day, rows } = readSites(readFileSync(process.argv[2], 'utf8'), readFileSync(join(partDir(SITE, 'records'), 'health-centers.csv'), 'utf8'));
    const before = parseCsv(held('sites.csv')).records.length;
    const said = save({ 'sites.csv': csv([['health_center', ...Object.keys(KEPT), 'zip', 'lon', 'lat', 'point_note'], ...rows]) }, 'sites', { year: day.slice(0, 4), copied: day });
    return `HRSA's list of ${day}: ${rows.length} sites (${before} before) of ${new Set(rows.map((r) => r[0])).size} health centers, ${rows.filter((r) => r.at(-1) !== '').length} without a point; ${said}`;
  });
}
