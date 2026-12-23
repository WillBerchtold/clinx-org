// Makes the Census Bureau's figures of the clinic picture: src/data/health-centers/picture/people.json (the country and
// each state) and the survey's columns of zip-areas.csv beside it (each ZIP area).
//
// In plain words: every year the American Community Survey gives new figures for the last five years. This script reads
// its tables and keeps who has a low income, no insurance, is under 18 or over 65, or speaks another language, each with
// the survey's margin of error. The town, county, label point and land of a ZIP area stay as they are in the file.
//
// Usage: node scripts/picture-people.mjs --list 2025          prints the address of each file of the survey for 2021 to 2025
//        node scripts/picture-people.mjs <folder> 2025        makes the figures again from those files, saved in one folder
// Then change the survey's years in src/scripts/clinic-picture/draft/need.ts; a test fails until that is done.
//
// A margin of one line of a table is the Bureau's own. Where lines are added, it is worked out the Bureau's published way:
// the root of the sum of the squares, and for a share the formula for a part of a whole.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { csv, held, run, save } from './hc/picture.mjs';
import { parseCsv } from './hc/records.mjs';

const LESS = 'Speak English less than "very well"';
const NO_COVER = 'No health insurance coverage';
/** Each figure: its table and the lines added, with the survey's words for each line (for a table's total, the people it is of). */
const FIGURES = {
  total: ['B01003', { 1: 'Total population' }],
  income_known: ['C17002', { 1: 'Population for whom poverty status is determined' }],
  below_100: ['B17025', { 2: 'Income in the past 12 months below poverty level' }],
  below_200: ['C17002', { 2: 'Under .50', 3: '.50 to .99', 4: '1.00 to 1.24', 5: '1.25 to 1.49', 6: '1.50 to 1.84', 7: '1.85 to 1.99' }],
  insurance_known: ['B27020', { 1: 'Civilian noninstitutionalized population' }],
  uninsured: ['B27020', { 6: NO_COVER, 12: NO_COVER, 17: NO_COVER }],
  under_18: ['B09001', { 1: 'Population under 18 years' }],
  from_65: ['B09020', { 1: 'Population 65 years and over' }],
  aged_5_up: ['B06007', { 1: 'Population 5 years and over in the United States' }],
  other_language: ['B06007', { 3: 'Speak Spanish', 6: 'Speak other languages' }],
  english_less_than_very_well: ['B06007', { 5: LESS, 8: LESS }],
};
const SHARES = {
  below_100: 'income_known', below_200: 'income_known', uninsured: 'insurance_known', under_18: 'total', from_65: 'total',
  other_language: 'aged_5_up', english_less_than_very_well: 'aged_5_up',
};
/** Table C16001 has three lines for each group of languages: its speakers, and those who speak English very well and less than that. */
const LANGUAGES = 'C16001';
const groupLines = (i) => [3 * i + 3, 3 * i + 5];
/** The survey has a table of its own for Puerto Rico in place of B06007. */
const TABLES = [...new Set(Object.values(FIGURES).map(([table]) => table)), 'B06007PR', LANGUAGES];
/** The Census Bureau's number for each state, in its order; the island areas are not in the survey. */
const STATES = Object.fromEntries(
  ('01AL 02AK 04AZ 05AR 06CA 08CO 09CT 10DE 11DC 12FL 13GA 15HI 16ID 17IL 18IN 19IA 20KS 21KY 22LA 23ME 24MD 25MA 26MI 27MN 28MS 29MO 30MT 31NE ' +
    '32NV 33NH 34NJ 35NM 36NY 37NC 38ND 39OH 40OK 41OR 42PA 44RI 45SC 46SD 47TN 48TX 49UT 50VT 51VA 53WA 54WV 55WI 56WY 72PR').split(' ').map((s) => [s.slice(2), `0400000US${s.slice(0, 2)}`]),
);
const COUNTRY = '0100000US';
const zipArea = (zip) => `860Z200US${zip}`;

const folderOf = (year) => `https://www2.census.gov/programs-surveys/acs/summary_file/${year}/table-based-SF/`;
const fileOf = (table, year) => `acsdt5y${year}-${table.toLowerCase()}.dat`;
const column = (table, kind, line) => `${table}_${kind}${String(line).padStart(3, '0')}`;

/** Stops unless the survey's list of lines ("table shells") has the words above for every line that is added. */
export function checkLines(shells, languages) {
  const said = new Map();
  for (const [, , , id, label, , universe] of shells.split('\n').map((l) => l.split('|'))) if (label) said.set(id, /^Total:?$/.test(label) ? universe : label.replace(/:$/, ''));
  const needs = Object.values(FIGURES).flatMap(([table, lines]) => Object.entries(lines).map(([n, words]) => [table, n, words]));
  needs.push(...needs.filter(([table]) => table === 'B06007').map(([, n, words]) => ['B06007PR', n, words.replace('the United States', 'Puerto Rico')]));
  languages.forEach((name, i) => needs.push([LANGUAGES, groupLines(i)[0], name], [LANGUAGES, groupLines(i)[1], LESS]));
  for (const [table, n, words] of needs) {
    const now = said.get(column(table, '', n));
    if (now !== words) throw new Error(`line ${n} of table ${table} was "${words}" and is now "${now ?? 'not there'}": read the table again before its figures are used`);
  }
}

/** One table's file: for each ZIP area, each state and the country, a line's people and margin, or null for a figure the survey does not give. */
export function readTable(text, table) {
  const [head, ...lines] = text.trimEnd().split('\n');
  const names = head.split('|');
  const at = (name) => {
    if (!names.includes(name)) throw new Error(`the file of table ${table} has no column ${name}: its columns are not what they were`);
    return names.indexOf(name);
  };
  at('GEO_ID');
  const rows = new Map();
  for (const line of lines) if (/^(860Z200|0400000|0100000)US/.test(line)) rows.set(line.slice(0, line.indexOf('|')), line.split('|'));
  // A figure below zero is the survey's code for one that is withheld or cannot be worked out.
  const figure = (cells, i) => {
    if (cells[i] !== '' && !/^-?\d+$/.test(cells[i] ?? 'none')) throw new Error(`the file of table ${table}, ${cells[0]}: "${cells[i]}" is not a whole number`);
    return cells[i] === '' || Number(cells[i]) < 0 ? null : Number(cells[i]);
  };
  return (place, line) => {
    const [people, margin] = [at(column(table, 'E', line)), at(column(table, 'M', line))];
    const cells = rows.get(place);
    return cells ? [figure(cells, people), figure(cells, margin)] : [null, null];
  };
}

const root = (squares) => Math.round(Math.sqrt(squares));
const square = (margin) => (margin ?? 0) ** 2;
/** Lines added. Of the lines with nobody on them only the largest margin counts, as the Bureau advises. */
export function add(parts) {
  if (parts.some(([n]) => n === null)) return [null, null];
  const people = parts.reduce((sum, [n]) => sum + n, 0);
  if (parts.some(([, margin]) => margin === null)) return [people, null];
  const none = Math.max(0, ...parts.filter(([n]) => n === 0).map(([, margin]) => margin));
  return [people, root(parts.reduce((sum, [n, margin]) => sum + (n ? square(margin) : 0), square(none)))];
}
/** What is left of a whole, with its margin worked out the same way. A margin the survey does not give counts as none. */
function takeAway(whole, parts) {
  if ([whole, ...parts].some(([n]) => n === null)) return [null, null];
  return [parts.reduce((left, [n]) => left - n, whole[0]), root([whole, ...parts].reduce((sum, [, margin]) => sum + square(margin), 0))];
}
/** A share in percent to one decimal place, as text: 15.0 stays 15.0. */
export function share(part, whole) {
  if (!whole[0] || part[0] === null) return [null, null];
  const tenth = (v) => (Math.floor(1000 * v + 0.5) / 10).toFixed(1);
  const p = part[0] / whole[0];
  const [a, b] = [square(part[1]), (p * (whole[1] ?? 0)) ** 2];
  return [tenth(p), part[1] === null ? null : tenth(Math.sqrt(a >= b ? a - b : a + b) / whole[0])];
}

/** The two files again, from `read(table)`, which gives one table's file, and the two files as they are. */
export function makePeople(read, shells, people, zipAreas) {
  const { languages } = JSON.parse(people);
  checkLines(shells, languages);
  const tables = Object.fromEntries(TABLES.map((table) => [table, readTable(read(table), table)]));
  const { B06007: inStates, B06007PR: inPuertoRico } = tables;
  tables.B06007 = (place, line) => (inStates(place, line)[0] === null ? inPuertoRico : inStates)(place, line);
  const figuresOf = (place) => Object.entries(FIGURES).map(([name, [table, lines]]) => [name, add(Object.keys(lines).map((n) => tables[table](place, n)))]);
  const spoken = (place) => languages.map((_, i) => [i, ...groupLines(i).map((n) => tables[LANGUAGES](place, n))]).filter(([, [n]]) => n).sort((a, b) => b[1][0] - a[1][0] || a[0] - b[0]);
  const placeOf = (place, name) => {
    const fig = Object.fromEntries(figuresOf(place));
    if (fig.total[0] === null) throw new Error(`the survey's files have no figures for ${name}`);
    const out = {};
    for (const key of Object.keys(FIGURES)) {
      if (key === 'from_65') out.from_18_to_64 = takeAway(fig.total, [fig.under_18, fig.from_65]);
      out[key] = fig[key];
    }
    out.shares = Object.fromEntries(Object.entries(SHARES).map(([part, whole]) => [part, share(fig[part], fig[whole])]));
    const said = spoken(place);
    return { ...out, languages: said.length > 0 ? said : null };
  };
  const all = { languages, states: Object.fromEntries(Object.entries(STATES).map(([code, place]) => [code, placeOf(place, code)])), country: placeOf(COUNTRY, 'the country') };

  const { header, records } = parseCsv(zipAreas);
  const kept = ['zip_area', 'town', 'county', 'state', 'label_lon', 'label_lat', 'label_room_m', 'land_km2'];
  const columns = [...kept, ...Object.keys(FIGURES).flatMap((name) => [name, `${name}_moe`]), 'languages'];
  if (header.join() !== columns.join()) throw new Error('the columns of zip-areas.csv are not the ones this script writes');
  const rows = records.map((r) => [
    ...kept.map((c) => r[c]),
    ...figuresOf(zipArea(r.zip_area)).flatMap(([, figure]) => figure.map((v) => v ?? '')),
    spoken(zipArea(r.zip_area)).map(([i, ...pairs]) => [i, ...pairs.flat().map((v) => v ?? '')].join(':')).join(' '),
  ]);
  const without = rows.filter((r) => r[kept.length] === '').length;
  if (without === rows.length) throw new Error("the survey's files have no figures for any ZIP area: see how they name one now");
  return { files: { 'people.json': `${JSON.stringify(all).replace(/"(\d+\.\d)"/g, '$1')}\n`, 'zip-areas.csv': csv([columns, ...rows]) }, areas: rows.length, without };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [folder, year] = process.argv.slice(2);
  run('picture-people', () => {
    if (!folder || !/^20\d\d$/.test(year ?? '')) throw new Error('give the folder of the files (or --list) and the last year of the survey, such as 2025');
    const years = `${year - 4} to ${year}`;
    if (folder === '--list') return `the survey for ${years}\n${[...TABLES.map((table) => `${folderOf(year)}data/5YRData/${fileOf(table, year)}`), `${folderOf(year)}documentation/ACS${year}5YR_Table_Shells.txt`].join('\n')}\nSave all ${TABLES.length + 1} in one folder`;
    const shells = readdirSync(folder).find((name) => /shells/i.test(name));
    const missing = [...TABLES.map((table) => fileOf(table, year)).filter((name) => !existsSync(join(folder, name))), ...(shells ? [] : ['list of lines (Table_Shells.txt)'])];
    if (missing.length > 0) throw new Error(`the folder has no ${missing.join(', no ')}: --list ${year} prints where each file is`);
    const read = (name) => readFileSync(join(folder, name), 'utf8');
    const { files, areas, without } = makePeople((table) => read(fileOf(table, year)), read(shells), held('people.json'), held('zip-areas.csv'));
    const source = JSON.parse(held('SOURCE.json')).sources.find((s) => s.id === 'acs');
    const said = save(files, 'acs', { title: source.title.replace(source.year, years), year: years, url: `${folderOf(year)}data/5YRData/`, copied: new Date().toISOString().slice(0, 10) });
    return `the survey for ${years}: the country, ${Object.keys(STATES).length} states and territories and ${areas} ZIP areas, ${without} of them not in the survey; ${said}`;
  });
}
