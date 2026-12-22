// Counts where contract pharmacies are: in the clinic's or hospital's own ZIP code area, elsewhere in its state, in a
// state next door, or farther.
//
// In plain words: HRSA's 340B registry lists each clinic and hospital with its street address, and each of its
// contract pharmacies with the pharmacy's address and the days the arrangement began and ended. This script reads one
// day's full copy, keeps the arrangements in force on a day, compares the two addresses and writes the counts to
// src/data/registry/reach.json. The site draws /registry/reach/ from that file (src/lib/reach.ts).
//
// Usage: node --max-old-space-size=8192 scripts/registry-reach.mjs <day.json>
// The day comes from the public registry history (https://github.com/WillBerchtold/clinx-340b-registry):
//   python3 -I tools/history.py latest day.json
// Run it again with a newer day, then read the rows that changed. tests/reach.test.ts counts the file a second way.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'src', 'data', 'registry', 'reach.json');
const fail = (message) => { console.error(`registry-reach: ${message}`); process.exit(1); };

// States that share a border on land or a bridge over a river between them. Each pair is written once.
const BORDERS = `
AL FL GA MS TN|AR LA MO MS OK TN TX|AZ CA NM NV UT|CA NV OR|CO KS NE NM OK UT WY|CT MA NY RI|DC MD VA|DE MD NJ PA
FL GA|GA NC SC TN|IA IL MN MO NE SD WI|ID MT NV OR UT WA WY|IL IN KY MO WI|IN KY MI OH|KS MO NE OK
KY MO OH TN VA WV|LA MS TX|MA NH NY RI VT|MD PA VA WV|ME NH|MI OH WI|MN ND SD WI|MO NE OK TN|MS TN|MT ND SD WY
NC SC TN VA|ND SD|NE SD WY|NH VT|NJ NY PA|NM OK TX|NV OR UT|NY PA VT|OH PA WV|OK TX|OR WA|PA WV|SD WY|TN VA|UT WY|VA WV`;
const nextTo = new Map();
for (const line of BORDERS.split(/[\n|]/).filter(Boolean)) {
  const [head, ...rest] = line.split(' ');
  for (const other of rest) for (const [a, b] of [[head, other], [other, head]]) nextTo.set(a, (nextTo.get(a) ?? new Set()).add(b));
}

// Mail, specialty and infusion pharmacies of companies that also own a health insurer or a pharmacy benefit manager,
// matched by the pharmacy's name or address lines. The rule of the registry history's tools/insurer.py, as corrected
// on 1 December 2026: Genoa's pharmacies, which sit inside clinics, are not counted here. Diplomat is matched with the
// word after it, because a pharmacy of another company stands on a street called Diplomat Drive.
const APART = /GENOA HEALTHCARE/;
const OWNERS = [
  ['CVS Health', /PROCARE PHARMACY|CVS ?SPECIALTY|CVS\/?SPECIALTY|CAREMARK|CORAM|NOVOLOGIX|AETNA SPECIALTY/],
  ['Cigna', /EXPRESS SCRIPTS|ACCREDO|CURASCRIPT|FREEDOM FERTILITY/],
  ['UnitedHealth', /OPTUM|BRIOVA|DIPLOMAT (SPECIALTY|PHARMACY)|AVELLA/],
  ['Elevance', /BIOPLUS|INGENIORX|CARELON/],
  ['Humana', /CENTERWELL|HUMANA/],
  ['Centene', /ACARIA/],
  ['Blue plans', /PRIME THERAPEUTICS/],
];
const WALMART = /WAL-?MART|SAM'?S CLUB/;
const seen = new Map();
function ownerOf(p) {
  const text = [p.name, p.address?.line1, p.address?.line2].filter(Boolean).join(' ').toUpperCase();
  if (!seen.has(text)) seen.set(text, APART.test(text) ? null : (OWNERS.find(([, rule]) => rule.test(text))?.[0] ?? null));
  return seen.get(text);
}

const KINDS = ['health', 'hospital', 'other'];
const kindOf = (type) => (['CH', 'FQHCLA', 'FQHC638'].includes(type) ? 0 : ['DSH', 'CAH', 'PED', 'CAN', 'RRC', 'SCH'].includes(type) ? 1 : 2);
const BANDS = ['zip', 'state', 'next', 'far'];

const path = process.argv[2];
if (!path) fail('give the path of one full day of the registry history');
const { taken_on: day, source_sha256: source, entities } = JSON.parse(readFileSync(path, 'utf8'));
if (!/^\d{4}-\d\d-\d\d$/.test(day ?? '')) fail('the file does not say which day it is of');

const isDay = (text) => (/^\d{4}-\d\d-\d\d/.test(text ?? '') ? text.slice(0, 10) : '');
const arrangements = [];
for (const e of entities) {
  for (const p of e.contract_pharmacies ?? []) {
    const begin = isDay(p.begin_date);
    if (!begin) continue;
    // An arrangement ends when it is ended, or when the clinic or hospital leaves the program, whichever is first.
    const end = [isDay(p.termination_date), isDay(e.termination_date)].filter(Boolean).sort()[0] ?? '9999';
    const from = e.street?.state ?? '';
    const to = p.address?.state ?? '';
    const band = from !== to ? (nextTo.get(from)?.has(to) ? 2 : 3) : (e.street?.zip ?? '').slice(0, 3) === (p.address?.zip ?? '').slice(0, 3) ? 0 : 1;
    arrangements.push({ id: e.id_340b, parent: e.parent_340b_id || e.id_340b, kind: kindOf(e.entity_type), from, to, band, begin, end, pharmacy: p, owner: ownerOf(p) });
  }
}
const inForce = (on) => arrangements.filter((a) => a.begin <= on && on < a.end);
const tally = (rows, key) => rows.reduce((out, r) => out.set(key(r), (out.get(key(r)) ?? 0) + 1), new Map());
/** How many of the largest counts it takes to hold half of them all. */
const half = (counts) => {
  const sizes = [...counts.values()].sort((a, b) => b - a);
  const all = sizes.reduce((sum, n) => sum + n, 0);
  let sum = 0;
  return sizes.findIndex((n) => (sum += n) * 2 >= all) + 1;
};

const now = inForce(day);
if (now.some((a) => !/^[A-Z]{2}$/.test(a.from) || !/^[A-Z]{2}$/.test(a.to))) fail('an arrangement in force has no state');

// Each state: arrangements by kind of filer and by band, all of them and the insurer-owned ones, and what each filer has.
const states = {};
for (const code of [...new Set(now.map((a) => a.from))].sort()) {
  const here = now.filter((a) => a.from === code);
  const grid = (rows) => KINDS.map((_, k) => BANDS.map((__, b) => rows.filter((a) => a.kind === k && a.band === b).length));
  const filers = KINDS.map(() => [0, 0, 0]);
  const near = [0, 0, 0];
  const by = new Map();
  for (const a of here) by.set(a.id, [...(by.get(a.id) ?? []), a]);
  for (const own of by.values()) {
    const inside = own.filter((a) => a.band < 2).length;
    filers[own[0].kind][inside === own.length ? 0 : inside > 0 ? 1 : 2] += 1;
    if (own.some((a) => a.band === 0)) near[own[0].kind] += 1;
  }
  states[code] = { all: grid(here), insurer: grid(here.filter((a) => a.owner)), filers, near };
}

// The pharmacies: by the registry's own number for each.
const id = (a) => a.pharmacy.pharmacy_id;
const across = now.filter((a) => a.band > 1);
const outside = tally(across, id);
const inside = tally(now.filter((a) => a.band < 2), id);
const ranked = [...outside].sort((a, b) => b[1] - a[1] || Number(a[0]) - Number(b[0]));
const enough = half(outside);
if (ranked[enough - 1][1] === ranked[enough][1]) fail('the last pharmacy of the half ties with the next one: say so on the page');
const large = ranked.slice(0, enough).map(([key, out]) => {
  const { pharmacy: p, owner } = now.find((a) => id(a) === key);
  const company = owner ?? (WALMART.test(p.name.toUpperCase()) ? 'Walmart' : fail(`${p.name} has no company`));
  const places = new Set(across.filter((a) => id(a) === key).map((a) => a.from)).size;
  return { id: key, name: p.name, city: p.address.city, state: p.address.state, company, out, in: inside.get(key) ?? 0, places };
});

const organizations = new Map();
for (const a of now) organizations.set(a.parent, [...(organizations.get(a.parent) ?? []), a.band < 2]);
const years = [];
for (let y = 2017; `${y}-01-01` <= day; y += 1) {
  const then = inForce(`${y}-01-01`);
  const row = (rows) => [rows.filter((a) => a.band < 2).length, rows.filter((a) => a.band === 2).length, rows.filter((a) => a.band === 3).length];
  years.push({ day: `${y}-01-01`, all: row(then), insurer: row(then.filter((a) => a.owner)), half: half(tally(then.filter((a) => a.band > 1), id)), across: new Set(then.filter((a) => a.band > 1).map(id)).size });
}
const large27 = new Set(large.map((p) => p.id));
// How the count dates: what is registered to begin on the first day of the next quarter, how much of that already has
// an end on or before that day, and how many arrangements of recent years began on the first day of a quarter.
const quarter = (Math.floor((Number(day.slice(5, 7)) - 1) / 3) + 1) * 3;
const nextQuarter = quarter === 12 ? `${Number(day.slice(0, 4)) + 1}-01-01` : `${day.slice(0, 4)}-${String(quarter + 1).padStart(2, '0')}-01`;
const coming = arrangements.filter((a) => a.begin === nextQuarter);
const since = `${Number(day.slice(0, 4)) - 1}-01-01`;
const recent = arrangements.filter((a) => a.begin >= since);
const out = {
  day,
  source_sha256: source,
  listed: entities.length,
  kinds: KINDS,
  bands: BANDS,
  states,
  pharmacies: { all: new Set(now.map(id)).size, inside: inside.size, across: outside.size, only_across: [...outside.keys()].filter((k) => !inside.has(k)).length, half_inside: half(inside) },
  large,
  filers_with_large: new Set(across.filter((a) => large27.has(id(a))).map((a) => a.id)).size,
  organizations: {
    all: organizations.size,
    none_inside: [...organizations.values()].filter((v) => !v.some(Boolean)).length,
  },
  next: { day: nextQuarter, begin: coming.length, ended: coming.filter((a) => a.end <= nextQuarter).length },
  starts: { since, all: recent.length, first_of_quarter: recent.filter((a) => /-(01|04|07|10)-01$/.test(a.begin)).length },
  years,
  pairs: [...tally(now, (a) => `${a.from} ${a.to}`)].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, n]) => [...key.split(' '), n]),
};
const text = JSON.stringify(out, null, 1).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_, inner) => `[${inner.replace(/\s*\n\s*/g, ' ')}]`);
writeFileSync(target, `${text}\n`);
console.log(`registry-reach: ${now.length} arrangements in force on ${day}, ${across.length} of them across a state line, half of those at ${enough} pharmacies`);
