import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { crc32, zip } from '../../src/scripts/fax-desk/engine/zip';
import { ZIP_LIMITS } from '../../src/scripts/record-reader/engine/unzip';
import { openFile } from '../../src/scripts/record-reader/open';
import { bytesOf, record, section } from './make';

const ana = bytesOf(record(section('S', 'x')));
const bo = bytesOf(record(section('S', 'y'), { given: 'Bo' }));
const pack = (files: Record<string, Uint8Array>): Uint8Array => zip(Object.entries(files).map(([name, bytes]) => ({ name, bytes })));
const problem = (name: string, bytes: Uint8Array): Promise<string> => openFile(name, bytes).then(() => 'it was read', (error: Error) => error.message);

/** One packed file, with sizes and marks a test can falsify. */
function packed(name: string, bytes: Uint8Array, { says = bytes.length, flags = 0, method = 8, crc = crc32(bytes) } = {}): Uint8Array {
  const body = method === 8 ? new Uint8Array(deflateRawSync(bytes)) : bytes;
  const title = bytesOf(name);
  const local = new DataView(new ArrayBuffer(30));
  const central = new DataView(new ArrayBuffer(46));
  const end = new DataView(new ArrayBuffer(22));
  local.setUint32(0, 0x04034b50, true);
  central.setUint32(0, 0x02014b50, true);
  for (const [view, at] of [[local, 6], [central, 8]] as const) {
    view.setUint16(at, flags, true);
    view.setUint16(at + 2, method, true);
    view.setUint32(at + 8, crc, true);
    view.setUint32(at + 12, body.length, true);
    view.setUint32(at + 16, says, true);
    view.setUint16(at + 20, title.length, true);
  }
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, 1, true);
  end.setUint16(10, 1, true);
  end.setUint32(12, 46 + title.length, true);
  end.setUint32(16, 30 + title.length + body.length, true);
  return new Uint8Array([...new Uint8Array(local.buffer), ...title, ...body, ...new Uint8Array(central.buffer), ...title, ...new Uint8Array(end.buffer)]);
}

describe('opening a file', () => {
  it('opens one record, and a zip with a packed one', async () => {
    expect((await openFile('a.xml', ana)).file).toMatchObject({ zip: false, patients: 1, records: [{ patient: 'Ana Invented', born: '1 January 1970' }] });
    expect((await openFile('a.zip', packed('IN/DOC.XML', ana))).file).toMatchObject({ zip: true, records: [{ name: 'DOC.XML', patient: 'Ana Invented' }] });
  });
  it('counts two patients in one zip, and names every file it did not open', async () => {
    const { file } = await openFile('two.zip', pack({ 'a.xml': ana, 'b.xml': bo, 'README.txt': bytesOf('hello'), 'more.zip': pack({ 'c.xml': ana }), 'METADATA.XML': bytesOf('<SubmitObjectsRequest/>'), 'cda.xsl': bytesOf('<x/>') }));
    expect(file.patients).toBe(2);
    expect(file.records.map((one) => one.patient)).toEqual(['Ana Invented', 'Bo Invented']);
    expect(file.others.sort()).toEqual(['METADATA.XML', 'README.txt', 'cda.xsl', 'more.zip']);
    expect((await openFile('one.zip', pack({ 'a.xml': ana, 'b.xml': ana }))).file.patients).toBe(1);
  });
  it('says when two records have one name and one date of birth, and two numbers from one giver', async () => {
    const other = (find: string, put: string): Uint8Array => bytesOf(record(section('S', 'y')).replace(find, put));
    const twins = async (second: Uint8Array): Promise<boolean> => (await openFile('t.zip', pack({ 'a.xml': ana, 'b.xml': second }))).file.twins;
    expect(await twins(other('extension="X-1"', 'extension="X-2"'))).toBe(true);
    expect(await twins(ana)).toBe(false);
    // Another giver has its own numbers.
    expect(await twins(other('root="1.2.3" extension="X-1"', 'root="9.9.9" extension="X-2"'))).toBe(false);
    expect((await openFile('a.xml', ana)).file.records[0]!.number).toBe('Record number X-1');
  });
  it('opens a record written as UTF-16 with its mark', async () => {
    const words = new TextDecoder().decode(ana).replace('encoding="UTF-8"', 'encoding="UTF-16"');
    for (const little of [true, false]) {
      const view = new DataView(new ArrayBuffer(2 + words.length * 2));
      view.setUint16(0, 0xfeff, little);
      for (let i = 0; i < words.length; i++) view.setUint16(2 + i * 2, words.charCodeAt(i), little);
      expect((await openFile('a.xml', new Uint8Array(view.buffer))).file.records[0]).toMatchObject({ patient: 'Ana Invented', problem: null });
    }
  });
  it('keeps a damaged record in the list beside a whole one, with the reason', async () => {
    const { file, bytes } = await openFile('two.zip', pack({ 'a.xml': ana, 'b.xml': bytesOf('<ClinicalDocument><a></b>') }));
    expect(file.records[1]!.problem).toMatch(/damaged/);
    expect(bytes.map(Boolean)).toEqual([true, false]);
  });
  it('stops a zip bomb while it unpacks, whatever size the zip claims', async () => {
    const zeros = new Uint8Array(ZIP_LIMITS.one + 1024 * 1024).fill(32);
    expect(await problem('bomb.zip', packed('a.xml', zeros))).toMatch(/too large|larger|more than/i);
    expect(await problem('liar.zip', packed('a.xml', zeros, { says: 100 }))).toMatch(/damaged|too large|larger|more than/i);
  });
  it('refuses a zip with a password, a packing it does not know, and one that does not add up', async () => {
    expect(await problem('locked.zip', packed('a.xml', ana, { flags: 1 }))).toMatch(/password/);
    expect(await problem('odd.zip', packed('a.xml', ana, { method: 99 }))).toMatch(/packed|password/i);
    expect(await problem('bad.zip', packed('a.xml', ana, { crc: 1 }))).toMatch(/damaged/);
    expect(await problem('short.zip', packed('a.xml', ana).slice(0, -30))).toMatch(/damaged|cut off/);
  });
  it('says what other files are', async () => {
    expect(await problem('x.pdf', bytesOf('%PDF-1.7'))).toContain('PDF');
    expect(await problem('x.xml', bytesOf('MSH|^~\\&|LAB'))).toContain('version 2');
    expect(await problem('x.xml', new Uint8Array())).toContain('empty');
    expect(await problem('x.zip', pack({ 'scan.pdf': bytesOf('%PDF') }))).toContain('holds no .xml file. It holds: scan.pdf.');
  });
});
