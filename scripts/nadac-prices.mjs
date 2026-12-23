// Makes the copy of the public drug price list that Pharmacy Payments carries (src/data/nadac/).
//
// In plain words: Medicaid publishes NADAC, the average price pharmacies pay for each drug, as one
// large file a year. A new list is added to it every week. This script reads that file and keeps the
// few columns the tool needs: the drug code, its name, its unit, and its price on each weekly list.
// Drugs that share a name, a unit and every price are written once. No price is rounded or changed.
//
// To bring it up to date:
//   node scripts/nadac-prices.mjs --get <an empty folder>       fetches this year's file and last year's
//   node scripts/nadac-prices.mjs <file.csv> [<file.csv> ...]   makes the copy from saved files, which keep the names they came with
//   node scripts/nadac-prices.mjs --check                       says whether the copy matches its record
//
// The copy holds the last 53 weekly lists it is given, a year and a week. Before the new year's file
// holds a year of its own, give last year's file too.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'src', 'data', 'nadac');
const PRICES = join(dir, 'prices.js');
const ABOUT = join(dir, 'about.json');

const CATALOG = 'https://data.medicaid.gov/api/1/metastore/schemas/dataset/items';
const FILES = 'https://download.medicaid.gov/data/';
const TITLE = /^NADAC \(National Average Drug Acquisition Cost\) (\d{4})$/;
const KEEP_LISTS = 53;
const UNITS = ['EA', 'ML', 'GM'];
const COLUMNS = ['NDC Description', 'NDC', 'NADAC Per Unit', 'Pricing Unit', 'As of Date'];

const stop = (why) => {
  console.error(`nadac-prices: ${why}`);
  process.exit(1);
};
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** One line of a CSV file as its fields. No field of this file holds a line break. */
function fields(line) {
  if (!line.includes('"')) return line.split(',');
  const out = [];
  let at = 0;
  while (at <= line.length) {
    let value = '';
    if (line[at] === '"') {
      at++;
      for (;;) {
        const q = line.indexOf('"', at);
        if (q === -1) stop(`a quoted field runs over the end of a line: ${line.slice(0, 80)}`);
        value += line.slice(at, q);
        at = q + 1;
        if (line[at] !== '"') break;
        value += '"';
        at++;
      }
      if (at < line.length && line[at] !== ',') stop(`a field goes on after its closing quote: ${line.slice(0, 80)}`);
    } else {
      const end = line.indexOf(',', at);
      value = line.slice(at, end === -1 ? line.length : end);
      at += value.length;
    }
    out.push(value);
    if (at >= line.length) break;
    at++;
    if (at === line.length) {
      out.push('');
      break;
    }
  }
  return out;
}

/** 12/23/2026 as 2026-12-23. */
function isoDate(text) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) stop(`not a date: ${text}`);
  return `${m[3]}-${m[1]}-${m[2]}`;
}

/** A price as a whole number of hundred-thousandths of a dollar: 0.02345 is 2345. The file gives five decimals. */
function wholePrice(text) {
  const m = /^(\d+)(?:\.(\d{1,5})0*)?$/.exec(text);
  if (!m) stop(`not a price with up to five decimals: ${text}`);
  return Number(m[1]) * 100000 + Number((m[2] ?? '').padEnd(5, '0'));
}

/** Reads one file into `lists`: list date -> Map of code -> price. Names and units go to `drugs`, the newest list's words last. */
async function read(path, lists, drugs) {
  let at = null;
  let rows = 0;
  for await (const raw of createInterface({ input: createReadStream(path, 'utf8'), crlfDelay: Infinity })) {
    const line = at === null ? raw.replace(/^\uFEFF/, '') : raw;
    if (line === '') continue;
    const row = fields(line);
    if (at === null) {
      at = COLUMNS.map((name) => row.indexOf(name));
      const missing = COLUMNS.filter((_, i) => at[i] === -1);
      if (missing.length) stop(`${basename(path)} has no column named ${missing.join(', ')}. The file's layout has changed.`);
      continue;
    }
    const [name, code, price, unit, asOf] = at.map((i) => row[i] ?? '');
    if (!/^\d{11}$/.test(code)) stop(`not an 11-digit drug code: ${code}`);
    if (!UNITS.includes(unit)) stop(`${code} is priced by "${unit}", a unit the tool does not know`);
    if (/[|`\\\n]|\$\{/.test(name)) stop(`${code} has a mark in its name that the copy uses: ${name}`);
    const day = isoDate(asOf);
    let list = lists.get(day);
    if (!list) lists.set(day, (list = new Map()));
    if (list.has(code) && list.get(code) !== wholePrice(price)) stop(`${code} has two prices on the list of ${day}`);
    list.set(code, wholePrice(price));
    const known = drugs.get(code);
    if (!known || known.day <= day) drugs.set(code, { name: name.trim().replace(/\s+/g, ' '), unit, day });
    rows++;
  }
  return rows;
}

/**
 * The text the page reads. First line: the date of each list. Then one line for each group of drugs with
 * one name, one unit and one run of prices:
 *   name | unit | price changes | codes
 * An empty name means the name of the line above. Numbers are in base 36 and each is written as the
 * step from the one before it, which keeps the file small. "0,1gn 5,-3" reads: on the first list the
 * price is 1gn; five lists later it is 3 less. A change with no price means the drug left the list.
 */
function pack(days, lists, drugs) {
  const runs = new Map();
  const codes = new Set(days.flatMap((day) => [...lists.get(day).keys()]));
  for (const code of codes) {
    const steps = [];
    let last;
    let lastAt = 0;
    let lastPrice = 0;
    days.forEach((day, i) => {
      const price = lists.get(day).get(code);
      if (price === last) return;
      steps.push((i - lastAt).toString(36) + (price === undefined ? '' : `,${(price - lastPrice).toString(36)}`));
      last = price;
      lastAt = i;
      if (price !== undefined) lastPrice = price;
    });
    const { name, unit } = drugs.get(code);
    const key = `${name}|${unit[0]}|${steps.join(' ')}`;
    if (runs.has(key)) runs.get(key).push(code);
    else runs.set(key, [code]);
  }
  const order = [...runs].sort(([a], [b]) => (a < b ? -1 : 1));
  let above = '';
  const lines = order.map(([key, own]) => {
    const name = key.slice(0, key.indexOf('|'));
    const rest = key.slice(name.length);
    let before = 0;
    const steps = own.sort().map((code) => {
      const step = Number(code) - before;
      before = Number(code);
      return step.toString(36);
    });
    const line = `${name === above ? '' : name}${rest}|${steps.join(' ')}`;
    above = name;
    return line;
  });
  return { text: [days.join(' '), ...lines].join('\n'), codes: codes.size, groups: lines.length };
}

async function make(paths) {
  const lists = new Map();
  const drugs = new Map();
  const files = [];
  for (const path of paths) {
    if (!existsSync(path)) stop(`no such file: ${path}`);
    const rows = await read(path, lists, drugs);
    const hash = createHash('sha256');
    for await (const part of createReadStream(path)) hash.update(part);
    files.push({ name: basename(path), address: `${FILES}${basename(path)}`, bytes: statSync(path).size, rows, sha256: hash.digest('hex') });
  }
  const days = [...lists.keys()].sort().slice(-KEEP_LISTS);
  if (days.length === 0) stop('no weekly list was found');
  const newest = lists.get(days.at(-1));
  if (newest.size < 20000) stop(`the newest list holds only ${newest.size} drugs. It may be cut short.`);
  const { text, codes, groups } = pack(days, lists, drugs);
  const js = `// Made by scripts/nadac-prices.mjs from Medicaid's NADAC file. Do not edit by hand.\nexport default \`${text}\`;\n`;
  const units = Object.fromEntries(UNITS.map((unit) => [unit, [...newest.keys()].filter((code) => drugs.get(code).unit === unit).length]));
  mkdirSync(dir, { recursive: true });
  writeFileSync(PRICES, js);
  const about = {
    title: 'NADAC (National Average Drug Acquisition Cost)',
    publisher: 'Centers for Medicare & Medicaid Services',
    page: 'https://www.medicaid.gov/medicaid/nadac',
    catalog: 'https://data.medicaid.gov',
    license: 'https://www.usa.gov/publicdomain/label/1.0/',
    files,
    first: days[0],
    last: days.at(-1),
    lists: days.length,
    codes,
    groups,
    newest: { codes: newest.size, units },
    copy: { file: 'prices.js', bytes: Buffer.byteLength(js), sha256: sha256(js) },
  };
  writeFileSync(ABOUT, `${JSON.stringify(about, null, 2)}\n`);
  console.log(`nadac-prices: ${days.length} weekly lists, ${days[0]} to ${days.at(-1)}; ${codes} codes in ${groups} groups; ${Math.round(about.copy.bytes / 1024)} KB`);
}

/** Fetches the file of the two newest years the catalog names, one after the other, into an empty folder. */
async function get(folder) {
  mkdirSync(folder, { recursive: true });
  if (readdirSync(folder).length) stop(`${folder} is not empty`);
  const answer = await fetch(`${CATALOG}?show-reference-ids=true`);
  if (!answer.ok) stop(`the catalog answered ${answer.status}`);
  const years = (await answer.json())
    .flatMap((item) => {
      const year = TITLE.exec(item.title ?? '')?.[1];
      return year ? [{ year, item }] : [];
    })
    .sort((a, b) => (a.year < b.year ? 1 : -1))
    .slice(0, 2);
  if (years.length === 0) stop('the catalog names no NADAC file');
  for (const { year, item } of years) {
    if (item.license !== 'https://www.usa.gov/publicdomain/label/1.0/') stop(`the terms of the ${year} file have changed: ${item.license}`);
    const parts = (item.distribution ?? []).map((d) => d.data?.downloadURL ?? d.downloadURL).filter(Boolean);
    const address = parts.find((url) => url.startsWith(FILES) && /^[\w.-]+\.csv$/.test(url.slice(FILES.length)));
    if (!address) stop(`the catalog gives no address for the ${year} file on download.medicaid.gov`);
    const file = await fetch(address);
    if (!file.ok || !file.body) stop(`${address} answered ${file.status}`);
    const to = join(folder, basename(new URL(address).pathname));
    await pipeline(Readable.fromWeb(file.body), createWriteStream(to));
    console.log(`nadac-prices: saved ${to}`);
  }
}

/** The copy against its own record: the fingerprint, and that no price list was cut short on the way. */
function check() {
  const about = JSON.parse(readFileSync(ABOUT, 'utf8'));
  const js = readFileSync(PRICES);
  if (sha256(js) !== about.copy.sha256 || js.length !== about.copy.bytes) stop('src/data/nadac/prices.js is not the file its record describes. Make it again; do not edit it.');
  console.log(`nadac-prices: the copy matches its record; newest list ${about.last}`);
}

const args = process.argv.slice(2);
if (args[0] === '--check') check();
else if (args[0] === '--get' && args[1]) await get(resolve(args[1]));
else if (args.length && !args[0].startsWith('--')) await make(args.map((path) => resolve(path)));
else stop('give it the saved file, or --get <folder>, or --check. See the top of this script.');
