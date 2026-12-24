// Puts into the built site map the day each page's own words last changed, before a publish. The words are those
// inside <main> but the side panel, the day of the page's data and the day of the build, by the mark each entry
// carries (scripts/sitemap-files.mjs).
//
//   The live map's mark is the same:    the page keeps its live date, or stays without one.
//   The mark is different, or the live map does not have the page: today.
//   The live map has no mark to compare (its first time, or marks made another way): the site as last published,
//     built again, stands in for it. Without that page either, the day is not known and none is written.
//
// So a date is always a day this script saw the words change, and a page it has not seen change has none.
//
//   node scripts/sitemap-dates.mjs [--old <the site as last published, built, with maps by scripts/sitemap.mjs>]
//
// It changes nothing unless the live maps can be read and the new maps list the same pages as before. The jobs
// that publish run it after every check and go on if it fails: the maps then have no dates.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES, RECORDS, builtMaps, comparable, entriesOf, liveMaps, mapText } from './sitemap-files.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** A live date is kept only if it is a day, and not one still to come. */
const kept = (date, today) => (date && /^\d{4}-\d\d-\d\d$/.test(date) && date <= today ? date : undefined);

/** The entries with their dates. `live` and `old` are the entries of the live maps and of the site as last published. */
export function dated(entries, live, old, today) {
  const liveBy = new Map(live.map((e) => [e.address, e]));
  const oldBy = new Map(old.map((e) => [e.address, e]));
  return entries.map(({ address, mark }) => {
    const was = liveBy.get(address);
    if (!was) return { address, mark, date: today };
    const before = comparable(was.mark, mark) ? was.mark : oldBy.get(address)?.mark;
    if (!comparable(before, mark)) return { address, mark };
    return { address, mark, date: before === mark ? kept(was.date, today) : today };
  });
}

/** The live maps, asked for up to three times: a page's earlier date is kept nowhere else. */
async function liveWithPatience(tries = 3) {
  for (let i = 1; ; i++) {
    try {
      return entriesOf(await liveMaps());
    } catch (error) {
      if (i === tries) throw error;
      await new Promise((done) => setTimeout(done, i * 5000));
    }
  }
}

async function main(args) {
  const dist = join(root, 'dist');
  const i = args.indexOf('--old');
  const oldText = i === -1 ? null : builtMaps(resolve(args[i + 1]));
  if (builtMaps(dist) === null) return console.log('sitemap-dates: this build has no site map, so there is nothing to date.');
  const live = await liveWithPatience();
  // The day in U.S. Eastern time, as everywhere on the site (src/lib/freshness.ts).
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const written = [];
  const count = { today: 0, kept: 0, none: 0 };
  for (const name of [PAGES, RECORDS]) {
    const file = join(dist, name);
    if (!existsSync(file)) continue;
    const before = entriesOf(readFileSync(file, 'utf8'));
    const text = mapText(dated(before, live, oldText === null ? [] : entriesOf(oldText), today));
    const after = entriesOf(text);
    if (after.map((e) => e.address).join('\n') !== before.map((e) => e.address).join('\n')) throw new Error(`${name} would list other pages than the build wrote`);
    for (const e of after) count[e.date === today ? 'today' : e.date ? 'kept' : 'none'] += 1;
    written.push([file, text]);
  }
  for (const [file, text] of written) {
    writeFileSync(`${file}.new`, text);
    renameSync(`${file}.new`, file);
  }
  console.log(`sitemap-dates: ${count.today} pages dated ${today}, ${count.kept} kept an earlier date, ${count.none} have none.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`sitemap-dates: ${error instanceof Error ? error.message : error}. The maps are as the build wrote them.`);
    process.exit(1);
  });
}
