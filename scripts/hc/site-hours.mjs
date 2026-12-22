// The weekly hours of health center sites: one small count made from HRSA's full list of sites of one day.
//
// In plain words: HRSA's list has one row for each site, with its name, address and telephone number. The page on
// sites and hours needs none of those. This module reads the list once, when the copy is made, and keeps one line
// for each health center and kind of site that lists the same weekly hours, with the number of such sites. It keeps
// no site name, street, telephone number or name of a person. The names of the health centers are in the area-sites
// tables, which are counted from the same list, so the two must be of one day and agree on every health center.
//
// HRSA's words are read strictly: a word this module does not know stops the copy, so a change in HRSA's list is
// read by a person before a page counts with it.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { csvRows } from './areas.mjs';
import { FROM } from './area-sites.mjs';
import { partDir, readRecord, sha256, sourceCommit } from './shared.mjs';

export const PART = 'site-hours';
export const COLUMNS = ['organization_id', 'look_alike', 'state', 'location_type', 'at_school', 'hours_per_week', 'sites'];
export const FILES = ['index.json', 'sites.csv'];

/** HRSA's words in each column that is read, and what this module keeps of them. */
export const CENTER_TYPES = { 'Federally Qualified Health Center (FQHC)': 'no', 'Federally Qualified Health Center (FQHC) Look-Alike': 'yes' };
export const LOCATION_TYPES = ['Permanent', 'Mobile', 'Seasonal'];
export const SCHOOL_SETTING = 'Co-located with School';
export const SETTINGS = [SCHOOL_SETTING, 'Freestanding', 'Co-located with Hospital', 'Co-located with another organization', 'Co-located with a Domestic Violence Shelter', 'Unknown'];
/** The list has one role and one status. A second one would have to be read before it is counted. */
export const ROLE = 'Service Site';
export const STATUS = 'Active';

const objects = (text) => {
  const [head, ...rows] = csvRows(text);
  return rows.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((c, i) => [c, r[i]])));
};
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const HOURS = /^(?:\d{1,3}\.\d{2})?$/;
const LINE = /^[A-Za-z0-9]+,(?:yes|no),[A-Z]{2},(?:Permanent|Mobile|Seasonal),(?:yes|no),(?:\d{1,3}\.\d{2})?,[1-9]\d*$/;

/** The two files, from the text of HRSA's list and the day it is of. */
export function tables({ sites, day }) {
  const places = objects(sites);
  const known = (row, column, words) => {
    if (!words.includes(row[column])) throw new Error(`site ${row.key}: "${row[column]}" in ${column} is not a word this site knows. Read HRSA's list before counting it`);
    return row[column];
  };
  const lines = new Map();
  for (const s of places) {
    known(s, 'site_role', [ROLE]);
    known(s, 'site_status', [STATUS]);
    known(s, 'location_type', LOCATION_TYPES);
    known(s, 'location_setting', SETTINGS);
    known(s, 'health_center_type', Object.keys(CENTER_TYPES));
    if (!HOURS.test(s.hours_per_week)) throw new Error(`site ${s.key}: "${s.hours_per_week}" is not a number of hours`);
    const line = [s.bhcmis_organization_id, CENTER_TYPES[s.health_center_type], s.state, s.location_type, s.location_setting === SCHOOL_SETTING ? 'yes' : 'no', s.hours_per_week].join(',');
    lines.set(line, (lines.get(line) ?? 0) + 1);
  }
  const text = [COLUMNS.join(','), ...[...lines].map(([line, n]) => `${line},${n}`).sort(byText)].join('\n') + '\n';
  const index = { snapshot_day: day, sites: places.length, health_centers: new Set(places.map((s) => s.bhcmis_organization_id)).size };
  return { 'index.json': JSON.stringify(index, null, 2) + '\n', 'sites.csv': text };
}

/** What is wrong with the two files, as plain sentences. `read` gives a file of this part, `theirs` one of the area-sites part. */
export function tableProblems(read, theirs) {
  const texts = Object.fromEntries(FILES.map((name) => [name, read(name)]));
  const missing = FILES.filter((name) => typeof texts[name] !== 'string');
  if (missing.length > 0) return missing.map((name) => `${name}: missing`);
  const [head, ...lines] = texts['sites.csv'].trimEnd().split('\n');
  if (head !== COLUMNS.join(',')) return ['sites.csv: the columns are not the ones this site reads'];
  const odd = lines.find((l) => !LINE.test(l));
  if (odd !== undefined) return [`sites.csv: a line is not in the form this site reads: ${odd.slice(0, 80)}`];
  const index = JSON.parse(texts['index.json']);
  const other = JSON.parse(theirs('index.json'));
  if (index.snapshot_day !== other.snapshot_day) return [`the hours are of ${index.snapshot_day} and the health centers of ${other.snapshot_day}. Run: node scripts/sync-health-centers.mjs areas`];
  const count = new Map();
  for (const r of objects(texts['sites.csv'])) count.set(r.organization_id, (count.get(r.organization_id) ?? 0) + Number(r.sites));
  const problems = [];
  if ([...count.values()].reduce((a, b) => a + b, 0) !== index.sites || count.size !== index.health_centers) problems.push('sites.csv: the sites or the health centers are not as many as index.json says');
  const centers = objects(theirs('centers.csv'));
  if (centers.length !== count.size || centers.some((c) => Number(c.sites) !== count.get(c.organization_id))) problems.push('sites.csv: the health centers or their sites are not those of area-sites/centers.csv');
  return problems;
}

/** Counts the list of the day of the area-sites tables, and returns one plain sentence for the log. */
export function sync({ siteRoot, engineRoot }) {
  const dir = join(engineRoot, FROM);
  for (const name of ['sites.csv', 'snapshot.json']) if (!existsSync(join(dir, name))) throw new Error(`no ${FROM}/${name} in ${engineRoot}`);
  const sites = readFileSync(join(dir, 'sites.csv'), 'utf8');
  const made = tables({ sites, day: JSON.parse(readFileSync(join(dir, 'snapshot.json'), 'utf8')).day });
  const wrong = tableProblems((name) => made[name], (name) => readFileSync(join(partDir(siteRoot, 'area-sites'), name), 'utf8'));
  if (wrong.length > 0) throw new Error(`the count does not agree with the area-sites tables:\n  ${wrong.join('\n  ')}`);
  const target = partDir(siteRoot, PART);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  for (const [name, text] of Object.entries(made)) writeFileSync(join(target, name), text);
  const { commit, dirty } = sourceCommit(engineRoot, FROM);
  const index = JSON.parse(made['index.json']);
  const record = {
    part: PART,
    snapshot_day: index.snapshot_day,
    counted_from: { [`${FROM}/sites.csv`]: createHash('sha256').update(sites).digest('hex') },
    source_commit: commit,
    source_commit_had_uncommitted_changes: dirty,
    files: Object.fromEntries(FILES.map((name) => [name, sha256(join(target, name))])),
  };
  writeFileSync(join(target, 'SOURCE.json'), JSON.stringify(record, null, 2) + '\n');
  return `the hours of ${index.sites} sites of ${index.snapshot_day}, counted from HRSA’s full list (${String(commit).slice(0, 7)})`;
}

/** What is wrong with the files in this site, as plain sentences. */
export function problems({ siteRoot }) {
  const reader = (part) => (name) => (existsSync(join(partDir(siteRoot, part), name)) ? readFileSync(join(partDir(siteRoot, part), name), 'utf8') : null);
  if (readRecord(siteRoot, 'area-sites') === null) return ['health-centers/site-hours: the area-sites tables are missing'];
  return tableProblems(reader(PART), reader('area-sites')).map((p) => `health-centers/${PART}/${p}`);
}
