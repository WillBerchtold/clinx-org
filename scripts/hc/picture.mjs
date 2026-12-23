// What the two scripts that make the clinic picture's files share (picture-sites.mjs and picture-people.mjs).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { partDir, sha256 } from './shared.mjs';

export const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const path = (name) => join(partDir(SITE, 'picture'), name);
export const held = (name) => readFileSync(path(name), 'utf8');

const cell = (v) => (/[",\n\r]/.test(v) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
export const csv = (rows) => rows.map((row) => `${row.map(cell).join(',')}\n`).join('');

/**
 * Writes the files that came out different, and brings SOURCE.json to them: the day, their fingerprints, and what is
 * new about the source with this id. Files that came out the same leave everything as it is.
 */
export function save(files, id, facts) {
  const changed = Object.keys(files).filter((name) => files[name] !== held(name));
  if (changed.length === 0) return 'the same as before, nothing written';
  const record = JSON.parse(held('SOURCE.json'));
  Object.assign(record.sources.find((s) => s.id === id), facts);
  record.made = new Date().toISOString().slice(0, 10);
  for (const name of changed) {
    writeFileSync(path(name), files[name]);
    record.files[name] = sha256(path(name));
  }
  writeFileSync(path('SOURCE.json'), `${JSON.stringify(record, null, 1)}\n`);
  return `${changed.join(' and ')} written, SOURCE.json brought up to date`;
}

/** Runs a script's work, and ends it with one plain sentence if something is not as it should be. */
export function run(name, work) {
  try {
    console.log(`${name}: ${work()}.`);
  } catch (error) {
    console.error(`${name}: ${error.message}`);
    process.exit(1);
  }
}
