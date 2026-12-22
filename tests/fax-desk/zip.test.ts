import { describe, expect, it } from 'vitest';
import { crc32, zip } from '../../src/scripts/fax-desk/engine/zip';

const text = (s: string): Uint8Array => new TextEncoder().encode(s);

describe('the .zip', () => {
  it('has the known check number of a known text', () => {
    expect(crc32(text('123456789'))).toBe(0xcbf43926);
    expect(crc32(text(''))).toBe(0);
  });

  it('holds each file whole, where its list says it is, and no date', () => {
    const files = [
      { name: 'Referral.pdf', bytes: text('one') },
      { name: 'José (2).pdf', bytes: text('two and more') },
    ];
    const bytes = zip(files);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const end = bytes.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);
    let at = view.getUint32(end + 16, true);
    for (const file of files) {
      expect(view.getUint32(at, true)).toBe(0x02014b50);
      expect(view.getUint16(at + 8, true) & 0x0800).toBe(0x0800);
      expect([view.getUint16(at + 12, true), view.getUint16(at + 14, true)]).toEqual([0, 0x0021]);
      expect(view.getUint32(at + 16, true)).toBe(crc32(file.bytes));
      const long = view.getUint16(at + 28, true);
      expect(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + long))).toBe(file.name);
      const local = view.getUint32(at + 42, true);
      expect(view.getUint32(local, true)).toBe(0x04034b50);
      const body = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      expect(new TextDecoder().decode(bytes.subarray(body, body + file.bytes.length))).toBe(new TextDecoder().decode(file.bytes));
      at += 46 + long;
    }
    expect(at).toBe(end);
  });
});
