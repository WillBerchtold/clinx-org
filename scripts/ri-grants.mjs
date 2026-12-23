// Finds the federal grant number behind each Rhode Island health center's 340B filing.
//
// In plain words: the state's form asks for the filer's 340B ID numbers. HRSA's public 340B list gives a grant
// number beside each health center's ID, and the yearly reports to HRSA (src/data/health-centers/records) are filed
// under the same number. This script looks up every ID on each health center's form in a saved copy of that list and
// writes one row for each filing to src/data/rhode-island-health-centers/grants.csv. The site links the filing and
// the record on that number and on nothing else (src/lib/ri-grants.ts). Ohio has its own script (ohio-grants.mjs).
//
// Usage: node scripts/ri-grants.mjs <list.json.gz>
// The list is one day of HRSA's Covered Entity Daily Export, in the shape ohio-grants.mjs reads.
// Run it again when Rhode Island adds a health center's filing, and read the rows that changed.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { parseCsv } from './hc/records.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'src', 'data', 'rhode-island-health-centers', 'grants.csv');
const fail = (message) => { console.error(`ri-grants: ${message}`); process.exit(1); };

const path = process.argv[2];
if (!path) fail('give the path of the saved list');
const list = JSON.parse(gunzipSync(readFileSync(path)));
if (!/^\d{4}-\d\d-\d\d$/.test(list.taken_on ?? '')) fail('the list does not say which day it is of');

/** An ID or a grant number without spaces, dashes and case: CHC06666-00 and CHC0666600 are one. */
const plain = (text) => (text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const listed = new Map();
for (const e of list.entities) listed.set(plain(e.id_340b), [...(listed.get(plain(e.id_340b)) ?? []), e]);

const table = (name) => parseCsv(readFileSync(join(root, 'src', 'data', 'dataset', name), 'utf8')).records;
const entities = new Map(table('entities.csv').map((r) => [r.entity_id, r]));
const rows = [];
for (const filing of table('filings.csv').filter((r) => r.state === 'RI')) {
  const entity = entities.get(filing.entity_id);
  if (entity.entity_type !== 'health_center') continue;
  const ids = entity.opais_ids_as_filed.split(',').map((id) => id.trim()).filter((id) => id !== '');
  const [found, unknown] = [[], []];
  for (const id of ids) {
    const entries = listed.get(plain(id)) ?? [];
    if (entries.length > 1) fail(`${id} is in the list ${entries.length} times`);
    if (entries.length === 0) unknown.push(id);
    // An ID of another kind (FP, for family planning) goes with another grant, so only a health center's counts.
    else if (entries[0].entity_type === 'CH') found.push([id, entries[0]]);
  }
  const grants = [...new Set(found.map(([, e]) => plain(e.grant_number)))];
  if (grants.length !== 1 || grants[0] === '') fail(`${filing.filing_id}: its IDs lead to ${grants.length} grant numbers, not one`);
  rows.push([filing.filing_id, found.map(([id]) => id).join('; '), unknown.join('; '), grants[0], found[0][1].name, list.taken_on]);
}
if (rows.length === 0) fail('no health center filing was found in the dataset');

const cell = (text) => (/[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
const header = ['filing_id', 'ids_in_list', 'ids_not_in_list', 'grant_number', 'name_in_list', 'list_day'];
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${[header, ...rows].map((r) => r.map(cell).join(',')).join('\n')}\n`);
console.log(`ri-grants: ${rows.length} filings, each with one grant number, list of ${list.taken_on}`);
