// Shortage areas beside health center sites: a small count made from HRSA's full lists of one day.
//
// In plain words: the copy in src/data/health-centers/areas/ lists what changed, but not every site and
// not a health center's own designation. HRSA's full lists of the same day do. This module reads them
// once, when the copy is made, and keeps six small tables: the health centers with a site in HRSA's
// list and the designations they hold in their own name, the own designations withdrawn in the last 365
// days, the counties with their sites and the designations in force there, one line for each area that is
// proposed for withdrawal or was withdrawn, one line for each site that stands in a county such a proposed
// area covers whole, and the counts of the whole country. It keeps no street address, telephone number,
// email address or name of a person.
//
// When the files are copied again, everything here is counted again. A person then reads the wording on
// /health-centers/shortage-areas/changes/ that rests on HRSA's yearly notice, which the law wants by 1 July.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { csvRows, windowStart } from './areas.mjs';
import { partDir, readRecord, sha256, sourceCommit } from './shared.mjs';

export const PART = 'area-sites';
/** Where HRSA's full lists of the day are, in the folder the tables come from. */
export const FROM = 'snapshots/areas/latest';

export const DISCIPLINES = ['PC', 'DH', 'MH'];
const DESIGNATED = 'Designated';
const PROPOSED = 'Proposed For Withdrawal';
const WITHDRAWN = 'Withdrawn';

/** The types HRSA gives a designation of an area or of the people in it, and the ones among them that are geographic. */
export const GEOGRAPHIC_TYPES = ['HPSA Geographic', 'HPSA Geographic High Needs', 'Geographic HPSA', 'High Needs Geographic HPSA'];
export const POPULATION_TYPES = ['HPSA Population', 'Alaskan Native Tribal Population'];
export const AREA_TYPES = [...GEOGRAPHIC_TYPES, ...POPULATION_TYPES];
/** The types HRSA gives a health center's own designation. */
export const OWN_TYPES = ['Federally Qualified Health Center', 'Federally Qualified Health Center Look A Like'];

/** HRSA's file gives no county for many of Connecticut's areas, so a list by county would leave them out without saying so. */
export const UNMATCHED_STATES = ['CT'];

export const COLUMNS = {
  'centers.csv': ['organization_id', 'name', 'state', 'sites', 'first_site_added', 'own_pc', 'own_pc_score', 'own_dh', 'own_dh_score', 'own_mh', 'own_mh_score'],
  'own-withdrawn.csv': ['organization_id', 'name', 'city', 'state', 'type', 'disciplines', 'withdrawn_on', 'sites_in_list', 'same_address_centers', 'other_sites_in_city'],
  'counties.csv': ['county', 'state', 'sites', 'health_centers', 'designated_pc', 'designated_dh', 'designated_mh', 'geographic_pc', 'geographic_mh'],
  'areas.csv': ['key', 'discipline', 'status', 'kind', 'whole_counties', 'same_area_in_force'],
  // One line for each site and kind of care. area_score is the larger score where two proposed areas cover the
  // county; designated_score is the same for the areas marked Designated that cover it whole, blank for none.
  'sites.csv': ['site', 'site_name', 'organization_id', 'city', 'county', 'state', 'discipline', 'areas', 'area_score', 'designated_score'],
};
export const FILES = ['index.json', ...Object.keys(COLUMNS)];

const objects = (text) => {
  const [head, ...rows] = csvRows(text);
  return rows.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((c, i) => [c, r[i]])));
};
const cell = (v) => (/[",\n\r]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
const csv = (name, rows) => [COLUMNS[name].join(','), ...rows.map((r) => COLUMNS[name].map((c) => cell(r[c])).join(','))].join('\n') + '\n';
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** A street address as letters and digits, without a suite, so that two spellings of one door agree. */
const door = (address, zip) => `${address.toLowerCase().split(/,|\b(?:suite|ste|unit|floor|fl|bldg|building|room|rm)\b|#/)[0].replace(/[^a-z0-9]/g, '')}|${zip.slice(0, 5)}`;
/** Every part of the area is a whole county, so a site in one of its counties stands in the area. */
const isWholeCounties = (r) => r.component_types.split(';').every((t) => t.trim().startsWith('Single County='));
const countiesOf = (r) => [...new Set(r.counties.split(';').map((c) => c.trim()).filter((c) => c !== '' && c !== 'Not Determined'))];

/** The six tables, from the texts of HRSA's two lists and the day they are of. */
export function tables({ hpsa, sites, day }) {
  const since = windowStart(day);
  const designations = objects(hpsa);
  const places = objects(sites);
  const isArea = (r) => AREA_TYPES.includes(r.designation_type);
  const isOwn = (r) => OWN_TYPES.includes(r.designation_type);
  const lately = (r) => r.status === WITHDRAWN && r.withdrawn_date_iso >= since && r.withdrawn_date_iso <= day;

  // The health centers: every organization with a site in the list, under the name most of its sites carry.
  const centers = new Map();
  for (const s of places) {
    const c = centers.get(s.bhcmis_organization_id) ?? { names: new Map(), states: new Map(), sites: 0, first: '' };
    c.names.set(s.health_center_name, (c.names.get(s.health_center_name) ?? 0) + 1);
    if (s.state !== 'XX') c.states.set(s.state, (c.states.get(s.state) ?? 0) + 1);
    c.sites++;
    if (s.added_to_scope_iso !== '' && (c.first === '' || s.added_to_scope_iso < c.first)) c.first = s.added_to_scope_iso;
    centers.set(s.bhcmis_organization_id, c);
  }
  const most = (map) => [...map].sort((a, b) => b[1] - a[1] || byText(a[0], b[0]))[0]?.[0] ?? '';
  const own = new Map();
  for (const r of designations) if (isOwn(r) && r.status !== WITHDRAWN) own.set(`${r.bhcmis_organization_id}|${r.discipline}`, r);
  const centerRows = [...centers]
    .map(([id, c]) => {
      const row = { organization_id: id, name: most(c.names), state: most(c.states), sites: c.sites, first_site_added: c.first };
      for (const d of DISCIPLINES) {
        const r = own.get(`${id}|${d}`);
        row[`own_${d.toLowerCase()}`] = r?.status ?? '';
        row[`own_${d.toLowerCase()}_score`] = r?.hpsa_score ?? '';
      }
      return row;
    })
    .sort((a, b) => byText(a.name.toLowerCase(), b.name.toLowerCase()) || byText(a.organization_id, b.organization_id));

  // Own designations withdrawn in the last 365 days, one line for each health center and day.
  const doors = new Map();
  const cities = new Map();
  for (const s of places) {
    const at = door(s.address, s.postal_code);
    doors.set(at, new Set([...(doors.get(at) ?? []), s.bhcmis_organization_id]));
    const city = `${s.city.toLowerCase()}|${s.state}`;
    cities.set(city, (cities.get(city) ?? 0) + 1);
  }
  const gone = new Map();
  for (const r of designations.filter((x) => isOwn(x) && lately(x))) {
    const key = `${r.bhcmis_organization_id}|${r.withdrawn_date_iso}`;
    const row = gone.get(key) ?? {
      organization_id: r.bhcmis_organization_id,
      name: r.name,
      city: r.city,
      state: r.primary_state,
      type: r.designation_type,
      found: [],
      withdrawn_on: r.withdrawn_date_iso,
      sites_in_list: centers.get(r.bhcmis_organization_id)?.sites ?? 0,
      same_address_centers: [...(doors.get(door(r.address, r.postal_code)) ?? [])].filter((id) => id !== r.bhcmis_organization_id).map((id) => most(centers.get(id).names)).sort(byText).join('; '),
      other_sites_in_city: cities.get(`${r.city.toLowerCase()}|${r.primary_state}`) ?? 0,
    };
    row.found.push(r.discipline);
    gone.set(key, row);
  }
  const goneRows = [...gone.values()]
    .map(({ found, ...r }) => ({ ...r, disciplines: DISCIPLINES.filter((d) => found.includes(d)).join(' ') }))
    .sort((a, b) => byText(a.state, b.state) || byText(a.name, b.name) || byText(a.withdrawn_on, b.withdrawn_on));

  // The areas proposed for withdrawal or withdrawn in the window, and whether exactly the same area is designated in the same discipline.
  const inForce = new Map();
  for (const r of designations) if (isArea(r) && r.status === DESIGNATED) inForce.set(`${r.discipline}|${r.component_fingerprint}`, r.key);
  const moving = designations.filter((r) => isArea(r) && (r.status === PROPOSED || lately(r)));
  const areaRows = moving
    .map((r) => ({
      key: r.key,
      discipline: r.discipline,
      status: r.status,
      kind: GEOGRAPHIC_TYPES.includes(r.designation_type) ? 'geographic' : 'population',
      whole_counties: isWholeCounties(r) ? 'yes' : 'no',
      same_area_in_force: inForce.get(`${r.discipline}|${r.component_fingerprint}`) ?? '',
    }))
    .sort((a, b) => byText(a.key, b.key));

  // The counties that hold a site or are named by one of those areas.
  const counties = new Map();
  const county = (name) => {
    const c = counties.get(name) ?? { sites: 0, centers: new Set(), designated: { PC: 0, DH: 0, MH: 0 }, geographic: { PC: 0, DH: 0, MH: 0 } };
    counties.set(name, c);
    return c;
  };
  let unmatched = 0;
  const leftOut = Object.fromEntries(UNMATCHED_STATES.map((st) => [st, 0]));
  for (const s of places) {
    if (s.state in leftOut) leftOut[s.state]++;
    if (s.county === '' || s.county === 'Not Determined' || s.state === 'XX' || UNMATCHED_STATES.includes(s.state)) unmatched++;
    else {
      const c = county(`${s.county}, ${s.state}`);
      c.sites++;
      c.centers.add(s.bhcmis_organization_id);
    }
  }
  const matched = (name) => !UNMATCHED_STATES.some((st) => name.endsWith(`, ${st}`));
  for (const r of moving) for (const name of countiesOf(r).filter(matched)) county(name);
  for (const r of designations) {
    if (!isArea(r) || r.status !== DESIGNATED) continue;
    for (const name of countiesOf(r)) {
      const c = counties.get(name);
      if (!c) continue;
      c.designated[r.discipline]++;
      if (GEOGRAPHIC_TYPES.includes(r.designation_type)) c.geographic[r.discipline]++;
    }
  }
  const countyRows = [...counties]
    .map(([name, c]) => ({
      county: name.slice(0, name.lastIndexOf(', ')),
      state: name.slice(name.lastIndexOf(', ') + 2),
      sites: c.sites,
      health_centers: c.centers.size,
      designated_pc: c.designated.PC,
      designated_dh: c.designated.DH,
      designated_mh: c.designated.MH,
      geographic_pc: c.geographic.PC,
      geographic_mh: c.geographic.MH,
    }))
    .sort((a, b) => byText(a.state, b.state) || byText(a.county, b.county));

  // The sites in a county that a proposed area covers whole, once for each kind of care.
  const covering = { [PROPOSED]: new Map(), [DESIGNATED]: new Map() };
  for (const r of designations) {
    if (!isArea(r) || !(r.status in covering) || !isWholeCounties(r)) continue;
    if (!/^\d+$/.test(r.hpsa_score)) throw new Error(`${r.key}: the score "${r.hpsa_score}" is not a whole number`);
    for (const name of countiesOf(r).filter(matched)) {
      const at = `${name}|${r.discipline}`;
      covering[r.status].set(at, [...(covering[r.status].get(at) ?? []), r]);
    }
  }
  const largest = (list) => (list.length === 0 ? '' : Math.max(...list.map((r) => Number(r.hpsa_score))));
  const siteRows = [];
  for (const s of places) {
    for (const d of DISCIPLINES) {
      const at = `${s.county}, ${s.state}|${d}`;
      const areas = covering[PROPOSED].get(at);
      if (!areas) continue;
      siteRows.push({
        site: s.key, site_name: s.site_name, organization_id: s.bhcmis_organization_id, city: s.city, county: s.county, state: s.state, discipline: d,
        areas: areas.map((r) => r.key).sort(byText).join('; '), area_score: largest(areas), designated_score: largest(covering[DESIGNATED].get(at) ?? []),
      });
    }
  }
  siteRows.sort((a, b) => byText(a.state, b.state) || byText(a.county, b.county) || byText(a.site, b.site) || DISCIPLINES.indexOf(a.discipline) - DISCIPLINES.indexOf(b.discipline));

  const index = {
    snapshot_day: day,
    window_start: since,
    sites: places.length,
    sites_not_matched_to_a_county: unmatched,
    states_not_matched: UNMATCHED_STATES,
    sites_in_states_not_matched: leftOut,
    health_centers: centerRows.length,
    // A health center's own designations by status, whether or not it has a site in the list.
    own_designations: Object.fromEntries([DESIGNATED, PROPOSED].map((st) => [st, designations.filter((r) => isOwn(r) && r.status === st).length])),
    own_designations_withdrawn_in_window: designations.filter((r) => isOwn(r) && lately(r)).length,
  };
  return {
    'index.json': JSON.stringify(index, null, 2) + '\n',
    'centers.csv': csv('centers.csv', centerRows),
    'own-withdrawn.csv': csv('own-withdrawn.csv', goneRows),
    'counties.csv': csv('counties.csv', countyRows),
    'areas.csv': csv('areas.csv', areaRows),
    'sites.csv': csv('sites.csv', siteRows),
  };
}

const PERSONAL = [
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/, 'an email address'],
  [/(?:\(\d{3}\)\s?|\b\d{3}[-. ])\d{3}[-. ]\d{4}\b/, 'a telephone number'],
  [/https?:\/\/|\bwww\./i, 'a web address'],
];

/**
 * What is wrong with the six tables, as plain sentences. `read` gives a file of this part and `areas` one of
 * the areas part: the two must be of the same day and list the same designations.
 */
export function tableProblems(read, areas) {
  const problems = [];
  const texts = Object.fromEntries(FILES.map((name) => [name, read(name)]));
  for (const name of FILES) if (typeof texts[name] !== 'string') problems.push(`${name}: missing`);
  if (problems.length > 0) return problems;
  for (const [name, columns] of Object.entries(COLUMNS)) if (texts[name].split('\n')[0] !== columns.join(',')) problems.push(`${name}: the columns are not the ones this site reads`);
  for (const [name, text] of Object.entries(texts)) for (const [pattern, what] of PERSONAL) if (pattern.test(text)) problems.push(`${name}: holds something shaped like ${what}`);
  if (problems.length > 0) return problems;
  const index = JSON.parse(texts['index.json']);
  const theirs = JSON.parse(areas('index.json'));
  if (index.snapshot_day !== theirs.snapshot_day || index.window_start !== theirs.window_start) return [`the counts are of ${index.snapshot_day} and the shortage areas of ${theirs.snapshot_day}. Run: node scripts/sync-health-centers.mjs areas`];
  const isArea = (r) => r.file === 'hpsa' && AREA_TYPES.includes(r.designation_type);
  const expected = [
    ...objects(areas('proposed.csv')).filter(isArea).map((r) => `${r.key}|${PROPOSED}`),
    ...objects(areas('recent.csv')).filter((r) => isArea(r) && r.event === 'withdrawn' && r.status === WITHDRAWN).map((r) => `${r.key}|${WITHDRAWN}`),
  ].sort();
  const held = objects(texts['areas.csv']).map((r) => `${r.key}|${r.status}`).sort();
  if (JSON.stringify(expected) !== JSON.stringify(held)) problems.push(`areas.csv: ${held.length} designations, but the shortage area tables of the same day list ${expected.length}, or not the same ones`);
  const centers = objects(texts['centers.csv']);
  if (centers.length !== index.health_centers || centers.reduce((n, r) => n + Number(r.sites), 0) !== index.sites) problems.push('centers.csv: the health centers or their sites are not as many as index.json says');
  if (objects(texts['counties.csv']).reduce((n, r) => n + Number(r.sites), 0) + index.sites_not_matched_to_a_county !== index.sites) problems.push('counties.csv: the sites of the counties and the sites with no county do not add up to all sites');
  // The sites in a covered county, counted from the county's side: as many lines for a kind of care as the county has sites.
  const whole = new Map(objects(texts['areas.csv']).filter((r) => r.status === PROPOSED && r.whole_counties === 'yes').map((r) => [r.key, r.discipline]));
  const covered = new Set();
  for (const r of objects(areas('proposed.csv'))) if (whole.has(r.key)) for (const name of countiesOf(r)) covered.add(`${name}|${whole.get(r.key)}`);
  const want = new Map();
  for (const r of objects(texts['counties.csv'])) for (const d of DISCIPLINES) if (covered.has(`${r.county}, ${r.state}|${d}`) && Number(r.sites) > 0) want.set(`${r.county}, ${r.state}|${d}`, Number(r.sites));
  const have = new Map();
  const listed = new Set(centers.map((r) => r.organization_id));
  for (const r of objects(texts['sites.csv'])) {
    const at = `${r.county}, ${r.state}|${r.discipline}`;
    have.set(at, (have.get(at) ?? 0) + 1);
    if (!listed.has(r.organization_id)) problems.push(`sites.csv: ${r.site} belongs to ${r.organization_id}, which centers.csv does not list`);
    for (const key of r.areas.split('; ')) if (whole.get(key) !== r.discipline) problems.push(`sites.csv: ${r.site} names ${key}, which is not a proposed area of whole counties for that kind of care`);
  }
  for (const at of new Set([...want.keys(), ...have.keys()])) if (want.get(at) !== have.get(at)) problems.push(`sites.csv: ${have.get(at) ?? 0} sites in ${at}, but counties.csv says ${want.get(at) ?? 0}`);
  return problems;
}

/** Counts the tables from HRSA's full lists of the day of the areas copy, and returns one plain sentence for the log. */
export function sync({ siteRoot, engineRoot }) {
  const dir = join(engineRoot, FROM);
  const input = (name) => {
    if (!existsSync(join(dir, name))) throw new Error(`no ${FROM}/${name} in ${engineRoot}`);
    return readFileSync(join(dir, name), 'utf8');
  };
  const day = JSON.parse(readFileSync(join(engineRoot, 'data/areas/index.json'), 'utf8')).snapshot_day;
  if (JSON.parse(input('snapshot.json')).day !== day) throw new Error(`${FROM} is not of ${day}, the day of data/areas`);
  const made = tables({ hpsa: input('hpsa.csv'), sites: input('sites.csv'), day });
  const wrong = tableProblems((name) => made[name], (name) => readFileSync(join(partDir(siteRoot, 'areas'), name), 'utf8'));
  if (wrong.length > 0) throw new Error(`the counts do not agree with the shortage area tables:\n  ${wrong.join('\n  ')}`);
  const target = partDir(siteRoot, PART);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  for (const [name, text] of Object.entries(made)) writeFileSync(join(target, name), text);
  const { commit, dirty } = sourceCommit(engineRoot, FROM);
  const record = {
    part: PART,
    snapshot_day: day,
    counted_from: Object.fromEntries(['hpsa.csv', 'sites.csv'].map((name) => [`${FROM}/${name}`, createHash('sha256').update(input(name)).digest('hex')])),
    source_commit: commit,
    source_commit_had_uncommitted_changes: dirty,
    files: Object.fromEntries(FILES.map((name) => [name, sha256(join(target, name))])),
  };
  writeFileSync(join(target, 'SOURCE.json'), JSON.stringify(record, null, 2) + '\n');
  return `${FILES.length} tables of ${day}, counted from HRSA’s full lists (${String(commit).slice(0, 7)})`;
}

/** What is wrong with the tables in this site, as plain sentences. */
export function problems({ siteRoot }) {
  const reader = (part) => (name) => (existsSync(join(partDir(siteRoot, part), name)) ? readFileSync(join(partDir(siteRoot, part), name), 'utf8') : null);
  if (readRecord(siteRoot, 'areas') === null) return ['health-centers/area-sites: the shortage area tables are missing'];
  return tableProblems(reader(PART), reader('areas')).map((p) => `health-centers/${PART}/${p}`);
}
