/** The two scripts that make the picture's files again (scripts/picture-sites.mjs, scripts/picture-people.mjs), each on a few invented lines. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { add, checkLines, readTable, share } from '../../scripts/picture-people.mjs';
import { readSites } from '../../scripts/picture-sites.mjs';
import { pictureSource } from '../../src/lib/clinic-picture';

const HEAD = 'Health Center Number,BHCMIS Organization Identification Number,BPHC Assigned Number,Site Name,Site Address,Site City,Site State Abbreviation,Site Postal Code,Operating Hours per Week,Health Center Service Delivery Site Location Setting Description,Site Status Description,Health Center Location Type Description,Health Center Type Description,Geocoding Artifact Address Primary X Coordinate,Geocoding Artifact Address Primary Y Coordinate,Data Warehouse Record Create Date,';
const site = (grant: string, org: string, id: string, name: string, status: string, x: string, y: string, day = '01/05/2027'): string =>
  `"${grant}","${org}","${id}","${name}","1 Main St, Suite 2","Elm","OH","44444-1234","40.00","School","${status}","Permanent","Service Delivery Site","${x}","${y}","${day}"`;
const REPORTS = 'health_center,grant_number,year\n05A,H80A,2024\n05A,H80B,2025\n05C,H80C,2025\n';
const list = (...rows: string[]): string => `\uFEFF${[HEAD, ...rows].join('\r\n')}\r\n`;

it('sites: the active ones of health centers with a report, by its number or its latest grant, with a point where HRSA gives one', () => {
  const { day, rows } = readSites(list(
    site('H80C', 'new number', 'S4', 'Oak', 'Active', '-81.123456', '41.5'), site('H80B', '05A', 'S2', 'Elm', 'Active', '', ''),
    site('H80B', '05A', 'S1', 'Elm', 'Active', '-80.000004', '41.000006'), site('H80B', '05A', 'S3', 'Ash', 'Closed', '-80', '41'), site('H80Z', '05Z', 'S5', 'Fir', 'Active', '-80', '41'),
  ), REPORTS);
  expect(day).toBe('2027-01-05');
  const same = ['Service Delivery Site', 'Permanent', 'School', '40.00', '1 Main St, Suite 2', 'Elm', 'OH', '44444'];
  expect(rows).toEqual([['05A', 'Elm', ...same, -80, 41.00001, ''], ['05A', 'Elm', ...same, '', '', "HRSA's list gives no point"], ['05C', 'Oak', ...same, -81.12346, 41.5, '']]);
});

it('sites: a changed column or a row cut short stops the script', () => {
  const good = site('H80B', '05A', 'S1', 'Elm', 'Active', '-80', '41');
  expect(() => readSites(list(good).replace('Site Status Description', 'Status'), REPORTS)).toThrow('no column "Site Status Description"');
  expect(() => readSites(list(good, good.slice(0, 60)), REPORTS)).toThrow('one day');
});

it('people: a withheld figure and a blank one are no figure, a place not in the table has none, and a changed column stops the script', () => {
  const file = 'GEO_ID|B17025_E001|B17025_M001|B17025_E002|B17025_M002\n0100000US|900|-555555555|90|12\n0500000US01001|x|x|x|x\n860Z200US44444|-666666666|-222222222||\n';
  const read = readTable(file, 'B17025');
  expect([read('0100000US', 1), read('0100000US', 2), read('860Z200US44444', 1), read('860Z200US44444', 2), read('860Z200US55555', 1)]).toEqual([[900, null], [90, 12], [null, null], [null, null], [null, null]]);
  expect(() => readTable(file.replace('B17025_M002', 'B17025_X002'), 'B17025')('0100000US', 2)).toThrow('no column B17025_M002');
  expect(() => readTable(file.replace('|900|', '|9e2|'), 'B17025')('0100000US', 1)).toThrow('not a whole number');
  expect(() => checkLines('B01003|1.0|0|B01003_001|Total|Total Population|Everyone|int', [])).toThrow('line 1 of table B01003 was "Total population" and is now "Everyone"');
});

it('people: figures added and their shares, with the margins worked out the way the Census Bureau gives', () => {
  expect(add([[100, 30], [50, 40], [0, 12], [0, 9]])).toEqual([150, 51]);
  expect([add([[100, 30], [null, null]]), add([[100, 30], [50, null]]), add([[7, null]])]).toEqual([[null, null], [150, null], [7, null]]);
  expect([share([150, 50], [1000, 100]), share([1, null], [4, 1]), share([0, 5], [0, 5])]).toEqual([['15.0', '4.8'], ['25.0', null], [null, null]]);
});

it('the draft names the years of the survey whose figures the site holds', () => {
  const acs = pictureSource().sources.find((s) => s.id === 'acs')!;
  expect(readFileSync('src/scripts/clinic-picture/draft/need.ts', 'utf8')).toContain(`5-year estimates, ${acs.year}'`);
  expect(acs.title).toContain(acs.year);
});
