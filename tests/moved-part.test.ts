import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cwd } from 'node:process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseSections } from '../src/lib/doc-blocks';
import dictionaryFile from '../src/data/dataset/DATA_DICTIONARY.md?raw';
import dataPage from '../src/pages/data/index.astro?raw';
import dictionaryPage from '../src/pages/data/dictionary/index.astro?raw';

/**
 * The data dictionary left the Data page for a page of its own (/data/dictionary/). Every address that named
 * a part of it on the Data page still leads to that part: a file's section, a heading inside one, a table.
 */
const sections = parseSections(dictionaryFile).filter((s) => s.title !== '');
const headings = sections.flatMap((s) => s.blocks.flatMap((b) => (b.kind === 'h3' ? [b.id] : [])));
const tables = sections.flatMap((s) => s.blocks.filter((b) => b.kind === 'table').map((_, n) => `doc-${s.id}-table-${n + 1}`));
/** Every id that moved: as KSection, KDoc and KTable write them. */
const moved = [...sections.flatMap((s) => [s.id, `${s.id}-h`]), ...headings, ...tables.flatMap((id) => [id, `${id}-rows`])];
const rows = new Set(sections.map((s) => s.id));
const stays = new Set(['top', 'main', 'find', 'filings', 'bills', 'notices', 'calendar', 'cite', 'health-centers', 'health-centers-medicare', 'data-dictionary', 'data-dictionary-h']);

/** Opens the Data page at an address, with the script as the page runs it, and says where the reader is sent. */
async function open(hash: string): Promise<string | null> {
  let sent: string | null = null;
  vi.stubGlobal('location', { hash, replace: (to: string) => (sent = to) });
  vi.stubGlobal('window', { addEventListener: () => undefined });
  vi.stubGlobal('document', {
    getElementById: (id: string) => (rows.has(id) ? { matches: (selector: string) => selector === '#data-dictionary li' } : stays.has(id) ? { matches: () => false } : null),
  });
  vi.resetModules();
  await import('../src/scripts/moved-part');
  return sent;
}
afterEach(() => vi.unstubAllGlobals());

describe('an address of a part of the data dictionary on the Data page', () => {
  it('is read from the file: sections, headings inside them and tables', () => {
    expect(sections.length).toBeGreaterThanOrEqual(12);
    expect(headings).toEqual(expect.arrayContaining(['vermont-s-keys', 'minnesota-s-keys', 'minnesota-s-keys-for-the-2023-data-report', 'maine-s-keys', 'idaho-s-keys', 'ohio-s-keys']));
    expect(tables).toContain('doc-line-items-csv-table-8');
    expect(new Set(moved).size).toBe(moved.length);
  });
  it('is sent on to the same part of the dictionary', async () => {
    for (const id of moved) expect(await open(`#${id}`), id).toBe(`/data/dictionary/#${id}`);
  });
  it('leaves every other address of the page where it is, and one that cannot be read', async () => {
    for (const id of stays) expect(await open(`#${id}`), id).toBeNull();
    for (const hash of ['', '#', '#%E0%A4%A']) expect(await open(hash), hash).toBeNull();
  });
  it('has a row on the Data page that carries it, for a reader with scripts off', () => {
    expect(dataPage).toContain('id="data-dictionary"');
    expect(dataPage).toContain('rows={dictionaryParts.map((sec) => ({ id: sec.id, href: `${DICTIONARY}#${sec.id}`');
    expect(dataPage).toContain("import '../../scripts/moved-part';");
    expect(dictionaryPage).toContain('<KSection id={s.id}');
    expect(dictionaryPage).toContain('<KDoc id={`doc-${s.id}`}');
  });
});

const page = (path: string): string => join(cwd(), 'dist', path, 'index.html');
describe.skipIf(!existsSync(page('data/dictionary')))('the built pages', () => {
  const idsOf = (path: string): string[] => Array.from(readFileSync(page(path), 'utf8').matchAll(/<[a-z][^>]*?\sid="([^"]+)"/g), (m) => m[1]!);
  it('hold every part on the dictionary, and only the rows on the Data page, no id twice', () => {
    const [data, dictionary] = [idsOf('data'), idsOf('data/dictionary')];
    for (const id of moved) expect(dictionary, id).toContain(id);
    expect(data.filter((id) => moved.includes(id))).toEqual(sections.map((s) => s.id));
    for (const id of stays) expect(data, id).toContain(id);
    for (const ids of [data, dictionary]) expect(new Set(ids).size).toBe(ids.length);
  });
});
