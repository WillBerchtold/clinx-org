// Saves the bills table's rows of one Congress, the 119th, to src/data/congress-119/bills.json.
//
//   node scripts/save-congress.mjs
//
// The page /bills/congress-119/ reads the bills table. If the table ever stops holding that Congress, the
// page uses this copy instead and shows the day it was saved. Run by hand, never by a refresh, and only
// from a table that still holds the rows. The file has the shape of src/data/bills/340b-bills.json, so
// the same reader checks it (parseBills in src/lib/bills.ts).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const table = JSON.parse(readFileSync(join(root, 'src/data/bills/340b-bills.json'), 'utf8'));
const bills = table.bills.filter((b) => b.jurisdiction === 'US' && b.session === '119th Congress');
if (bills.length === 0) throw new Error('The bills table holds no bill of the 119th Congress; the saved copy stays as it is');
const to = join(root, 'src/data/congress-119/bills.json');
mkdirSync(dirname(to), { recursive: true });
writeFileSync(to, `${JSON.stringify({ retrieved: table.retrieved, roles: table.roles, bills }, null, 1)}\n`);
console.log(`save-congress: ${bills.length} bills of the 119th Congress, as of ${table.retrieved}`);
