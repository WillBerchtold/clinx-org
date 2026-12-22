// Finds the federal grant number behind each Ohio health center's 340B workbook.
//
// In plain words: HRSA's public 340B list gives a grant number beside each health center's 340B ID, and the
// yearly reports to HRSA (src/data/health-centers/records) are filed under the same number. This script looks up
// the ID of every health center workbook in a saved copy of that list and writes what it found, one row for each
// workbook, to src/data/ohio-health-centers/grants.csv. The site joins the two records on that number and on
// nothing else (src/lib/ohio-grants.ts).
//
// Usage: node scripts/ohio-grants.mjs <list.json.gz>
// The list is one day of HRSA's Covered Entity Daily Export (https://340bopais.hrsa.gov/Reports) as JSON:
// { taken_on, entities: [{ id_340b, name, entity_type, grant_number }] }.
// Run it again when Ohio adds or replaces a health center's workbook, and read the rows that changed.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { parseCsv } from './hc/records.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'src', 'data', 'ohio-health-centers', 'grants.csv');
const fail = (message) => { console.error(`ohio-grants: ${message}`); process.exit(1); };

const path = process.argv[2];
if (!path) fail('give the path of the saved list');
const list = JSON.parse(gunzipSync(readFileSync(path)));
if (!/^\d{4}-\d\d-\d\d$/.test(list.taken_on ?? '')) fail('the list does not say which day it is of');

/** An ID or a grant number without spaces, dashes and case: CHC08753-00 and CHC0875300 are one. */
const plain = (text) => (text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const listed = new Map();
for (const e of list.entities) listed.set(plain(e.id_340b), [...(listed.get(plain(e.id_340b)) ?? []), e]);

const table = (name) => parseCsv(readFileSync(join(root, 'src', 'data', 'dataset', name), 'utf8')).records;
const entities = new Map(table('entities.csv').map((r) => [r.entity_id, r]));
const rows = [];
for (const filing of table('filings.csv').filter((r) => r.state === 'OH')) {
  const entity = entities.get(filing.entity_id);
  const id = entity.hrsa_id_spelling || entity.opais_ids_as_filed;
  if (!/^(CHC?|FQHCLA)\d/.test(plain(id))) continue;
  const found = listed.get(plain(id)) ?? [];
  if (found.length > 1) fail(`${id} is in the list ${found.length} times`);
  const [entry] = found;
  // An ID the list does not hold: the entries that begin with it, when they all carry one grant number.
  const near = entry ? [] : [...new Set(list.entities.filter((e) => plain(e.id_340b).startsWith(plain(id))).map((e) => plain(e.grant_number)))];
  rows.push([filing.filing_id, id, entry ? 'yes' : 'no', entry?.entity_type ?? '', plain(entry?.grant_number), entry?.name ?? '', near.length === 1 ? near[0] : '', list.taken_on]);
}
if (rows.length === 0) fail('no health center workbook was found in the dataset');

const cell = (text) => (/[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
const header = ['filing_id', 'id_340b', 'in_list', 'entity_type', 'grant_number', 'name_in_list', 'grant_number_of_ids_that_begin_the_same', 'list_day'];
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${[header, ...rows].map((r) => r.map(cell).join(',')).join('\n')}\n`);
console.log(`ohio-grants: ${rows.length} workbooks, ${rows.filter((r) => r[4]).length} with a grant or look-alike number, list of ${list.taken_on}`);
