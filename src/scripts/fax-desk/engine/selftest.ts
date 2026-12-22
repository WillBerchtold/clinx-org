/**
 * The tool's test of itself, run each time the page opens and before it takes a file: a fax page of
 * known dots goes into a TIFF, out of it into a PDF and through the page copier, and the sample fax is split
 * and turned. Any answer but the expected one stops the tool.
 */
import { readFax, writeGroup4 } from './ccitt';
import { SourcePdf, buildPdf } from './pdf';
import type { PdfLib } from './pdf-lib';
import { SAMPLE_PAGES, sampleFax } from './sample';
import { tiffToPdf } from './tiff';

const COLUMNS = 1728;
const ROWS = 64;

/** Dots that differ on every line, with long and short runs. */
export function testDots(): Uint8Array {
  const rowBytes = COLUMNS / 8;
  const dots = new Uint8Array(rowBytes * ROWS);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLUMNS; x++) if (((x * (y + 3)) >> 7) % 3 === 0 && x > y * 9) dots[y * rowBytes + (x >> 3)]! |= 128 >> (x & 7);
  return dots;
}

/** A TIFF of one Group 4 page, 204 dots an inch across and 98 down. */
export function oneTiff(data: Uint8Array): Uint8Array {
  const entries: [tag: number, type: number, value: number][] = [[256, 3, COLUMNS], [257, 3, ROWS], [258, 3, 1], [259, 3, 4], [262, 3, 0], [273, 4, 0], [277, 3, 1], [278, 3, ROWS], [279, 4, data.length], [282, 5, 0], [283, 5, 0], [296, 3, 2]];
  const after = 8 + 2 + entries.length * 12 + 4;
  const out = new Uint8Array(after + 16 + data.length);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0x4949);
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, entries.length, true);
  entries.forEach(([tag, type, value], i) => {
    const at = 10 + i * 12;
    view.setUint16(at, tag, true);
    view.setUint16(at + 2, type, true);
    view.setUint32(at + 4, 1, true);
    view.setUint32(at + 8, tag === 273 ? after + 16 : tag === 282 ? after : tag === 283 ? after + 8 : value, true);
  });
  [204, 1, 98, 1].forEach((n, i) => view.setUint32(after + i * 4, n, true));
  out.set(data, after + 16);
  return out;
}

const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((byte, i) => byte === b[i]);

export async function passesOwnTest(lib: PdfLib): Promise<boolean> {
  const dots = testDots();
  const packed = writeGroup4(dots, COLUMNS, ROWS);
  const read = readFax(packed, { columns: COLUMNS, rows: ROWS, group: 4 });
  if (read.bad !== 0 || read.missing !== 0 || !same(read.bits, dots)) return false;
  const made = await tiffToPdf(lib, oneTiff(packed));
  const page = await SourcePdf.open(lib, made.bytes);
  const size = page.facts[0]?.size;
  if (made.pages !== 1 || !size || Math.abs(size[0] - (COLUMNS / 204) * 72) > 0.01 || Math.abs(size[1] - (ROWS / 98) * 72) > 0.01) return false;

  const fax = await SourcePdf.open(lib, await sampleFax(lib));
  if (fax.pages !== SAMPLE_PAGES) return false;
  const out = await buildPdf(lib, new Map([['a', fax], ['b', page]]), [{ file: 'a', index: 5, turn: 90 }, { file: 'b', index: 0, turn: 0 }, { file: 'a', index: 0, turn: 180 }]);
  const again = await SourcePdf.open(lib, out);
  return again.facts.map((f) => `${Math.round(f.size[0])}x${Math.round(f.size[1])}@${f.turn}`).join(' ') === '792x612@0 610x47@0 612x792@180';
}
