// What is in the file a person chose: one record, or a zip with one or more. Everything in a zip is
// named: the records, what could not be read and why, and the files that hold no record.
import { decode } from './engine/decode';
import { notXml } from './engine/kind';
import type { Patient } from './engine/header';
import { type Held, readRecord } from './engine/record';
import { ZIP_LIMITS, isZip, listZip, unpack } from './engine/unzip';
import type { Found, OpenFile } from './protocol';

export interface Kept {
  file: OpenFile;
  /** The bytes of each record, by its place in the list. Null when it cannot be read. */
  bytes: (Uint8Array | null)[];
}

export function readBytes(bytes: Uint8Array): Held {
  const no = notXml(bytes);
  if (no) throw new Error(no);
  const { text, warn } = decode(bytes);
  return readRecord(text, warn);
}

const said = (error: unknown): string => {
  const words = error instanceof Error ? error.message : '';
  return words !== '' && words.length < 400 && !(error instanceof RangeError) && !(error instanceof TypeError) ? words : 'This file could not be read. It may be damaged, or too large for this browser.';
};
export { said };

/** Nothing but the name of a file and why it cannot be read. */
const bad = (name: string, error: unknown): Found => ({ name, patient: null, born: null, number: null, title: null, made: null, from: null, problem: said(error) });

function found(name: string, bytes: Uint8Array, keys: Map<Found, string[]>): Found {
  try {
    const { header } = readBytes(bytes).record;
    const each = (words: (one: Patient) => string | null | undefined): string | null => header.patients.map(words).filter(Boolean).join(' and ') || null;
    const told: Found = { name, patient: each((one) => one.name ?? 'No name'), born: each((one) => one.born?.words), number: each((one) => one.number), title: header.title ?? header.kind, made: header.made?.words ?? null, from: header.keeper ?? header.authors[0] ?? null, problem: null };
    keys.set(told, header.patients.flatMap((one) => one.keys));
    return told;
  } catch (error) {
    return bad(name, error);
  }
}

/** Two records are of one patient here only when the name and the day of birth are written alike. */
const same = (one: Found): string => `${(one.patient ?? '').normalize('NFC').toLowerCase()}|${one.born ?? ''}`;

/** Whether one giver of numbers has given these two records different ones. */
function apart(a: readonly string[], b: readonly string[]): boolean {
  const giver = (key: string): string => key.slice(0, key.indexOf('|'));
  return a.some((key) => b.some((other) => giver(other) === giver(key)) && !a.some((mine) => giver(mine) === giver(key) && b.includes(mine)));
}

/** The last part of a path inside a zip. */
const leaf = (path: string): string => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;

export async function openFile(name: string, bytes: Uint8Array): Promise<Kept> {
  const keys = new Map<Found, string[]>();
  if (!isZip(bytes)) {
    const no = notXml(bytes);
    if (no) throw new Error(no);
    const only = found(name, bytes, keys);
    if (only.problem) throw new Error(only.problem);
    return { file: { name, size: bytes.length, zip: false, records: [only], others: [], patients: 1, twins: false }, bytes: [bytes] };
  }
  const files = listZip(bytes);
  const records: Found[] = [];
  const kept: (Uint8Array | null)[] = [];
  const others: string[] = [];
  let room = ZIP_LIMITS.total;
  for (const file of files) {
    const short = leaf(file.name);
    if (!/\.(xml|cda|ccda?)$/i.test(short) || short.startsWith('._')) {
      if (!short.startsWith('._')) others.push(short);
      continue;
    }
    if (records.length >= ZIP_LIMITS.records) throw new Error(`This zip holds more than ${ZIP_LIMITS.records} records. Unpack it on your computer and open the ones you need.`);
    try {
      const own = await unpack(bytes, file, room);
      room -= own.length;
      const told = found(short, own, keys);
      // The packing list and the style sheet that travel with a record are not records, and are named as such.
      if (told.problem && /^This (is|XML file is) (the packing list|a style sheet)/.test(told.problem)) {
        others.push(short);
        continue;
      }
      records.push(told);
      kept.push(told.problem ? null : own);
    } catch (error) {
      records.push(bad(short, error));
      kept.push(null);
    }
  }
  if (records.length === 0) throw new Error(`This zip holds no .xml file.${others.length ? ` It holds: ${others.slice(0, 8).join(', ')}${others.length > 8 ? `, and ${others.length - 8} more` : ''}.` : ''} Ask the sender for the record itself.`);
  if (kept.every((one) => one === null) && records.length === 1) throw new Error(records[0]!.problem ?? 'The record in this zip could not be read.');
  const good = records.filter((one) => !one.problem);
  const twins = good.some((one, i) => good.slice(0, i).some((other) => one.patient !== null && same(one) === same(other) && apart(keys.get(one)!, keys.get(other)!)));
  return { file: { name, size: bytes.length, zip: true, records, others, patients: new Set(good.map(same)).size, twins }, bytes: kept };
}
