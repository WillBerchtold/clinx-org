// The fax image reader and writer: every run length, both colors, against itself and against tables read back.
import { describe, expect, it } from 'vitest';
import { readFax, turnBits, writeGroup4 } from '../../src/scripts/fax-desk/engine/ccitt';

/** Pseudo-random numbers that are the same on every run. */
function numbers(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An image of random runs. `keep` is how alike each line is to the one above it. */
function image(columns: number, rows: number, longest: number, keep: number, seed: number): Uint8Array {
  const next = numbers(seed);
  const rowBytes = (columns + 7) >> 3;
  const out = new Uint8Array(rowBytes * rows);
  for (let y = 0; y < rows; y++) {
    if (y > 0 && next() < keep) {
      out.copyWithin(y * rowBytes, (y - 1) * rowBytes, y * rowBytes);
      const x = Math.floor(next() * columns);
      out[y * rowBytes + (x >> 3)]! ^= 128 >> (x & 7);
      continue;
    }
    let color = next() < 0.5 ? 1 : 0;
    for (let x = 0; x < columns; color ^= 1) {
      const length = 1 + Math.floor(next() * next() * longest);
      if (color) for (let k = x; k < Math.min(columns, x + length); k++) out[y * rowBytes + (k >> 3)]! |= 128 >> (k & 7);
      x += length;
    }
  }
  return out;
}

describe('Group 4', () => {
  for (const [columns, rows, longest, keep] of [
    [1728, 300, 90, 0.7],
    [1728, 120, 2600, 0.2],
    [2432, 60, 6000, 0.3],
    [6001, 40, 9000, 0.3],
    [13, 200, 5, 0.5],
    [1, 40, 1, 0.5],
    [64, 100, 70, 0],
  ] as const) {
    it(`gives back ${columns} by ${rows} dots as they were`, () => {
      const was = image(columns, rows, longest, keep, columns + rows);
      const read = readFax(writeGroup4(was, columns, rows), { columns, rows, group: 4 });
      expect([read.bad, read.missing]).toEqual([0, 0]);
      expect(read.bits.length === was.length && read.bits.every((byte, i) => byte === was[i])).toBe(true);
    });
  }

  it('reads every run from 0 to 2,700 in both colors', () => {
    // Each line starts white for n dots, is black for 2,700 - n, and turns white. The line above never helps.
    const columns = 2701;
    const rowBytes = (columns + 7) >> 3;
    const was = new Uint8Array(rowBytes * 2701);
    for (let n = 0; n <= 2700; n++) {
      // Lines jump about, so that no change stands within three dots of the one above.
      const at = (n * 1009) % 2701;
      for (let x = at; x < 2700; x++) was[n * rowBytes + (x >> 3)]! |= 128 >> (x & 7);
    }
    const read = readFax(writeGroup4(was, columns, 2701), { columns, rows: 2701, group: 4 });
    expect([read.bad, read.missing]).toEqual([0, 0]);
    expect(read.bits.length === was.length && read.bits.every((byte, i) => byte === was[i])).toBe(true);
  });

  it('says which line a damaged image breaks at', () => {
    const was = image(1728, 200, 60, 0.2, 7);
    const data = writeGroup4(was, 1728, 200);
    data.fill(0, data.length >> 1, (data.length >> 1) + 8);
    const read = readFax(data, { columns: 1728, rows: 200, group: 4 });
    expect(read.bad).toBe(1);
    expect(read.firstBad).toBeGreaterThan(50);
    expect(read.firstBad).toBeLessThan(150);
    expect(read.bits.subarray(0, 216 * 50)).toEqual(was.subarray(0, 216 * 50));
  });

  it('tells lines the file does not hold from damaged ones', () => {
    const was = image(1728, 100, 60, 0.5, 9);
    const read = readFax(writeGroup4(was, 1728, 100), { columns: 1728, rows: 130, group: 4 });
    expect([read.bad, read.missing]).toEqual([0, 30]);
    expect(read.bits.subarray(100 * 216).every((b) => b === 0)).toBe(true);
  });
});

it('turns the bits of each byte around', () => {
  expect([...turnBits(Uint8Array.from([0x01, 0x80, 0xf0, 0x35]))]).toEqual([0x80, 0x01, 0x0f, 0xac]);
});
