/**
 * Reads a TIFF, the usual file of a fax, and makes a PDF of its pages.
 *
 * A fax page is read line by line here (ccitt.ts), so a damaged line is found and told, and is written
 * into the PDF as one Group 4 image: the same dots, none redrawn. Gray and color pages keep every dot too.
 * JPEG pages are put in as they are. A page gets the size the TIFF states, from its dots per inch across and
 * down, which for a fax are often not the same.
 *
 * Pure functions over bytes: nothing here touches the page, the network or any storage.
 */
import { readFax, turnBits, writeGroup4, type FaxShape } from './ccitt';
import type { FileNote } from './pdf';
import type { PdfContext, PdfLib, PdfRawStream } from './pdf-lib';
import { DeskProblem } from './problem';

/** The tags this reader uses, by number (TIFF 6.0). */
const TAG = {
  subfile: 254,
  width: 256,
  height: 257,
  bitsPerSample: 258,
  compression: 259,
  photometric: 262,
  fillOrder: 266,
  stripOffsets: 273,
  orientation: 274,
  samplesPerPixel: 277,
  rowsPerStrip: 278,
  stripByteCounts: 279,
  xResolution: 282,
  yResolution: 283,
  planar: 284,
  t4Options: 292,
  t6Options: 293,
  resolutionUnit: 296,
  predictor: 317,
  colorMap: 320,
  tileWidth: 322,
  extraSamples: 338,
  jpegTables: 347,
} as const;

/** How the dots are packed, by number. */
const PACKED = { none: 1, plainRuns: 2, group3: 3, group4: 4, lzw: 5, oldJpeg: 6, jpeg: 7, deflate: 8, packBits: 32773, deflateOld: 32946 } as const;

/** One page of a TIFF, as its directory describes it. */
export interface TiffImage {
  width: number;
  height: number;
  bits: number[];
  samples: number;
  packed: number;
  photometric: number;
  fillOrder: number;
  orientation: number;
  predictor: number;
  planar: number;
  rowsPerStrip: number;
  strips: Uint8Array[];
  /** Dots per inch across and down. */
  dpi: [number, number];
  /** Whether the file stated them. */
  dpiStated: boolean;
  t4Options: number;
  t6Options: number;
  colorMap: number[] | undefined;
  extraSamples: number;
  jpegTables: Uint8Array | undefined;
  tiled: boolean;
}

const TYPE_SIZE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };
const MOST_PAGES = 5000;
const MOST_DOTS = 400_000_000;

const again = 'Ask the sender to send it again.';
const notTiff = (label: string) => new DeskProblem(`${label} could not be read as a TIFF. It may be damaged or cut short. ${again}`, 'damaged');
const badPage = (label: string, page: number) => new DeskProblem(`Page ${page} of ${label} is damaged, so the file was not opened. ${again}`, 'damaged');
const cannot = (label: string, what: string) => new DeskProblem(`${label} is a TIFF with ${what}, which this tool cannot read. Open it in the program it came from and save it as a PDF there.`, 'other');

/** Reads every page of a TIFF. Small previews and masks that a TIFF may hold beside its pages are passed over. */
export function readTiff(bytes: Uint8Array, label = 'This file'): TiffImage[] {
  if (bytes.length < 8) throw notTiff(label);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const order = String.fromCharCode(bytes[0]!, bytes[1]!);
  if (order !== 'II' && order !== 'MM') throw notTiff(label);
  const little = order === 'II';
  const u16 = (at: number) => view.getUint16(at, little);
  const u32 = (at: number) => view.getUint32(at, little);
  if (u16(2) === 43) throw cannot(label, 'a newer inner form (BigTIFF)');
  if (u16(2) !== 42) throw notTiff(label);

  const images: TiffImage[] = [];
  const seen = new Set<number>();
  for (let next = u32(4); next !== 0; ) {
    if (seen.has(next) || next + 2 > bytes.length || seen.size >= MOST_PAGES) throw notTiff(label);
    seen.add(next);
    const count = u16(next);
    if (next + 2 + count * 12 + 4 > bytes.length) throw notTiff(label);
    const tags = new Map<number, number[]>();
    const raw = new Map<number, Uint8Array>();
    for (let i = 0; i < count; i++) {
      const at = next + 2 + i * 12;
      const tag = u16(at);
      const type = u16(at + 2);
      const n = u32(at + 4);
      const size = TYPE_SIZE[type];
      if (!size) continue;
      const where = size * n <= 4 ? at + 8 : u32(at + 8);
      // An entry that points past the end is passed over; if the page needs it, the page is refused below.
      if (where + size * n > bytes.length) continue;
      if (type === 7 || type === 1) raw.set(tag, bytes.subarray(where, where + n));
      const values: number[] = [];
      for (let k = 0; k < n && k < 1 << 20; k++) {
        const p = where + k * size;
        if (type === 3 || type === 8) values.push(u16(p));
        else if (type === 4 || type === 9 || type === 13) values.push(u32(p));
        else if (type === 5 || type === 10) values.push(u32(p + 4) === 0 ? 0 : u32(p) / u32(p + 4));
        else if (type === 1 || type === 6 || type === 7) values.push(bytes[p]!);
        else if (type === 11) values.push(view.getFloat32(p, little));
        else if (type === 12) values.push(view.getFloat64(p, little));
      }
      tags.set(tag, values);
    }
    const kind = tags.get(TAG.subfile)?.[0] ?? 0;
    if ((kind & 1) === 0 && (kind & 4) === 0) images.push(imageOf(bytes, tags, raw, label, images.length + 1));
    next = u32(next + 2 + count * 12);
  }
  if (images.length === 0) throw new DeskProblem(`${label} has no pages in it.`, 'damaged');
  return images;
}

function imageOf(bytes: Uint8Array, tags: Map<number, number[]>, raw: Map<number, Uint8Array>, label: string, page: number): TiffImage {
  const one = (tag: number, fallback: number) => tags.get(tag)?.[0] ?? fallback;
  const width = one(TAG.width, 0);
  const height = one(TAG.height, 0);
  if (width <= 0 || height <= 0 || width > 65535 || height > 200_000 || width * height > MOST_DOTS) throw badPage(label, page);
  const packed = one(TAG.compression, 1);
  const tiled = tags.has(TAG.tileWidth);
  const offsets = tags.get(TAG.stripOffsets) ?? [];
  const counts = tags.get(TAG.stripByteCounts) ?? [];
  if (!tiled && (offsets.length === 0 || (counts.length !== offsets.length && !(counts.length === 0 && offsets.length === 1)))) throw badPage(label, page);
  const strips = offsets.map((at, i) => {
    const n = counts[i] ?? bytes.length - at;
    if (at + n > bytes.length) throw badPage(label, page);
    return bytes.subarray(at, at + n);
  });
  const rowsPerStrip = Math.min(height, one(TAG.rowsPerStrip, height) || height);
  if (!tiled && one(TAG.planar, 1) === 1 && strips.length < Math.ceil(height / rowsPerStrip)) throw badPage(label, page);
  const across = one(TAG.xResolution, 0);
  const down = one(TAG.yResolution, 0);
  const unit = one(TAG.resolutionUnit, 2);
  const inch = unit === 3 ? 2.54 : 1;
  // A fax is about 204 dots an inch across. A fax-wide page that states a screen's 72 or 96 was mislabeled.
  const believed = across > 0 && down > 0 && unit !== 1 && !(FAX_WIDTHS.includes(width) && across * inch < 150);
  return {
    width,
    height,
    bits: tags.get(TAG.bitsPerSample) ?? [1],
    samples: one(TAG.samplesPerPixel, 1),
    packed,
    photometric: one(TAG.photometric, packed >= 2 && packed <= 4 ? 0 : 1),
    fillOrder: one(TAG.fillOrder, 1),
    orientation: one(TAG.orientation, 1),
    predictor: one(TAG.predictor, 1),
    planar: one(TAG.planar, 1),
    rowsPerStrip,
    strips,
    dpi: believed ? [across * inch, down * inch] : guessDpi(width, height, across, down),
    dpiStated: believed,
    t4Options: one(TAG.t4Options, 0),
    t6Options: one(TAG.t6Options, 0),
    colorMap: tags.get(TAG.colorMap),
    extraSamples: (tags.get(TAG.extraSamples) ?? []).length,
    jpegTables: raw.get(TAG.jpegTables),
    tiled,
  };
}

/** The widths of a fax in dots: letter and A4, B4, and A3. All are about 204 dots an inch. */
const FAX_WIDTHS = [1728, 2048, 2432];

/**
 * Dots per inch for a page that does not state them. A fax-wide page is 204 across, and 196 down, or 98 when
 * it has about half the lines a page needs. Any other page is taken as 200 when it is larger than a
 * screen, else 72. When the file gives a ratio with no unit, the ratio is kept.
 */
export function guessDpi(width: number, height: number, across = 0, down = 0): [number, number] {
  if (FAX_WIDTHS.includes(width)) return [204, height / width > 0.9 ? 196 : 98];
  const base = width > 1600 || height > 1600 ? 200 : 72;
  return across > 0 && down > 0 ? [base, (base * down) / across] : [base, base];
}

// ---- Unpacking ---------------------------------------------------------------------------------------

/** PackBits. Gives back only as much as the data holds. */
export function unpackBits(data: Uint8Array, expected: number): Uint8Array {
  const out = new Uint8Array(expected);
  let i = 0;
  let o = 0;
  while (i < data.length && o < expected) {
    const n = (data[i++]! << 24) >> 24;
    if (n >= 0) {
      const end = Math.min(i + n + 1, data.length);
      while (i < end && o < expected) out[o++] = data[i++]!;
    } else if (n !== -128 && i < data.length) {
      const b = data[i++]!;
      for (let k = 0; k < 1 - n && o < expected; k++) out[o++] = b;
    }
  }
  return out.subarray(0, o);
}

/** LZW as TIFF writes it: highest bit first, codes of 9 to 12 bits. Gives back only as much as the data holds. */
export function unLzw(data: Uint8Array, expected: number): Uint8Array {
  const out = new Uint8Array(expected);
  const prefix = new Int32Array(4096).fill(-1);
  const suffix = new Uint8Array(4096);
  const length = new Uint16Array(4096);
  const first = new Uint8Array(4096);
  for (let i = 0; i < 256; i++) {
    suffix[i] = i;
    first[i] = i;
    length[i] = 1;
  }
  let o = 0;
  let next = 258;
  let width = 9;
  let old = -1;
  let held = 0;
  let have = 0;
  let i = 0;
  const emit = (code: number): void => {
    const n = length[code]!;
    let at = o + n - 1;
    for (let c = code; c >= 0; c = prefix[c]!) {
      if (at < expected) out[at] = suffix[c]!;
      at--;
    }
    o += n;
  };
  const add = (from: number, last: number): void => {
    prefix[next] = from;
    suffix[next] = last;
    length[next] = length[from]! + 1;
    first[next] = first[from]!;
    next++;
  };
  while (o < expected) {
    while (have < width && i < data.length) {
      held = ((held << 8) | data[i++]!) >>> 0;
      have += 8;
    }
    if (have < width) break;
    const code = (held >>> (have - width)) & ((1 << width) - 1);
    have -= width;
    held &= (1 << have) - 1;
    if (code === 257) break;
    if (code === 256) {
      next = 258;
      width = 9;
      old = -1;
      continue;
    }
    if (old === -1) {
      if (code > 255) break;
      emit(code);
    } else if (code < next) {
      emit(code);
      if (next < 4096) add(old, first[code]!);
    } else if (code === next && next < 4096) {
      add(old, first[old]!);
      emit(code);
    } else break;
    old = code;
    if (next + 1 >= 1 << width && width < 12) width++;
  }
  return out.subarray(0, Math.min(o, expected));
}

/** Undoes predictor 2, where each dot is stored as how it differs from the one before it. */
function undoPredictor(data: Uint8Array, width: number, rows: number, samples: number): void {
  const row = width * samples;
  for (let r = 0; r < rows; r++) {
    const start = r * row;
    for (let i = samples; i < row; i++) data[start + i] = (data[start + i]! + data[start + i - samples]!) & 0xff;
  }
}

/** A JPEG strip with the tables the file keeps apart put back in after its start mark. */
function withTables(strip: Uint8Array, tables: Uint8Array): Uint8Array {
  const inner = tables.subarray(2, tables.length - 2);
  const out = new Uint8Array(strip.length + inner.length);
  out.set(strip.subarray(0, 2), 0);
  out.set(inner, 2);
  out.set(strip.subarray(2), 2 + inner.length);
  return out;
}

// ---- Making the PDF ----------------------------------------------------------------------------------

/** Quarter turns for each orientation a TIFF can state, and whether the page is stored mirrored. */
const ORIENTED: Record<number, [turn: number, mirrored: boolean]> = { 1: [0, false], 2: [0, true], 3: [180, false], 4: [180, true], 5: [270, true], 6: [90, false], 7: [90, true], 8: [270, false] };

/** A number as PDF writes one. It has no way to write 5e-14, so a very small number must become 0. */
const plain = (n: number): string => String(Number(n.toFixed(5)));

const count = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** A PDF with one page for each page of the TIFF, and what a person should know about them. */
export async function tiffToPdf(lib: PdfLib, bytes: Uint8Array, label = 'This file', step: (done: number, total: number) => void = () => {}): Promise<{ bytes: Uint8Array; pages: number; notes: FileNote[] }> {
  const images = readTiff(bytes, label);
  const doc = await lib.PDFDocument.create({ updateMetadata: false });
  const notes: FileNote[] = [];
  images.forEach((image, i) => {
    const page = i + 1;
    const bands = bandsOf(lib, doc.context, image, label, page, notes);
    // Down to a thousandth of a point, so that a reader drawing dot for dot does not round up to one dot more.
    const points = (dots: number, inch: number) => Math.floor((dots / inch) * 72000 + 1e-6) / 1000;
    const w = points(image.width, image.dpi[0]);
    const h = points(image.height, image.dpi[1]);
    if (!(w >= 3 && h >= 3 && w <= 14400 && h <= 14400)) throw new DeskProblem(`Page ${page} of ${label} states a size no PDF page can have.`, 'damaged');
    const [turn, mirrored] = ORIENTED[image.orientation] ?? [0, false];
    const node = doc.addPage([w, h]).node;
    const pictures: Record<string, unknown> = {};
    let say = '';
    let top = 0;
    bands.forEach((band, b) => {
      const bandH = (band.rows / image.height) * h;
      pictures[`Fax${b}`] = doc.context.register(band.stream);
      const y = h - top - bandH;
      const place = mirrored ? [-w, 0, 0, bandH, w, y] : [w, 0, 0, bandH, 0, y];
      say += `q ${place.map(plain).join(' ')} cm /Fax${b} Do Q\n`;
      top += bandH;
    });
    node.set(lib.PDFName.of('Resources'), doc.context.obj({ XObject: pictures }));
    node.set(lib.PDFName.of('Contents'), doc.context.register(doc.context.flateStream(say)));
    if (turn) node.set(lib.PDFName.of('Rotate'), doc.context.obj(turn));
    step(page, images.length);
  });
  if (images.some((image) => !image.dpiStated)) notes.unshift({ page: 0, say: 'The file does not say how large its pages are. They were given the size a fax usually has.' });
  return { bytes: await doc.save({ objectsPerTick: Infinity }), pages: images.length, notes };
}

interface Band {
  stream: PdfRawStream;
  rows: number;
}

function bandsOf(lib: PdfLib, context: PdfContext, image: TiffImage, label: string, page: number, notes: FileNote[]): Band[] {
  const { width, height, packed, samples } = image;
  const depth = image.bits[0] ?? 1;
  if (image.tiled) throw cannot(label, 'its picture cut into tiles');
  if (packed === PACKED.oldJpeg) throw cannot(label, 'an old form of JPEG in it');
  if (image.planar === 2 && samples > 1) throw cannot(label, 'its colors stored apart');
  if (image.bits.some((b) => b !== depth)) throw cannot(label, 'colors of unequal depth');
  const strips = image.strips.slice(0, Math.ceil(height / image.rowsPerStrip));
  const rowsOf = (i: number) => Math.min(image.rowsPerStrip, height - i * image.rowsPerStrip);
  const base = { Type: 'XObject', Subtype: 'Image', Width: width };

  if (packed === PACKED.jpeg) {
    if (image.extraSamples > 0) throw cannot(label, 'see-through dots');
    if ((samples !== 1 && samples !== 3) || depth !== 8) throw cannot(label, 'a kind of color meant for printing presses');
    return strips.map((strip, i) => {
      if (strip[0] !== 0xff || strip[1] !== 0xd8) throw badPage(label, page);
      const data = image.jpegTables && image.jpegTables.length > 4 ? withTables(strip, image.jpegTables) : strip.slice();
      const parms = samples === 3 && image.photometric === 2 ? { DecodeParms: { ColorTransform: 0 } } : {};
      return { rows: rowsOf(i), stream: context.stream(data, { ...base, Height: rowsOf(i), BitsPerComponent: 8, ColorSpace: samples === 1 ? 'DeviceGray' : 'DeviceRGB', Filter: 'DCTDecode', ...parms }) };
    });
  }

  const rowBytes = Math.ceil((width * samples * depth) / 8);
  const all = new Uint8Array(rowBytes * height);
  const raw = (strip: Uint8Array): Uint8Array => (image.fillOrder === 2 ? turnBits(strip) : strip);

  if (packed === PACKED.plainRuns || packed === PACKED.group3 || packed === PACKED.group4) {
    if (samples !== 1 || depth !== 1) throw badPage(label, page);
    if ((packed === PACKED.group3 && image.t4Options & 2) || (packed === PACKED.group4 && image.t6Options & 2)) throw cannot(label, 'fax lines that are not packed');
    let bad = 0;
    let missing = 0;
    strips.forEach((strip, i) => {
      const shape: FaxShape = { columns: width, rows: rowsOf(i), group: packed as 2 | 3 | 4, twoWay: packed === PACKED.group3 && (image.t4Options & 1) === 1 };
      const read = readFax(raw(strip), shape);
      if (packed !== PACKED.group3 && read.bad > 0) {
        const line = i * image.rowsPerStrip + read.firstBad;
        throw new DeskProblem(`Page ${page} of ${label} is damaged from line ${line.toLocaleString('en-US')} of ${height.toLocaleString('en-US')} on, so the file was not opened. ${again}`, 'damaged');
      }
      bad += read.bad;
      missing += read.missing;
      all.set(read.bits, i * image.rowsPerStrip * rowBytes);
    });
    if (missing === height || bad * 5 > height) throw badPage(label, page);
    if (bad > 0) notes.push({ page, say: `Page ${page} came with ${count(bad, 'damaged line')} of ${height.toLocaleString('en-US')}. Each is shown as the line above it.` });
    if (missing > 0) notes.push({ page, say: `Page ${page} ends early. The last ${count(missing, 'line')} of ${height.toLocaleString('en-US')} ${missing === 1 ? 'is' : 'are'} not in the file and ${missing === 1 ? 'is' : 'are'} left white.` });
  } else {
    if (packed !== PACKED.none && packed !== PACKED.packBits && packed !== PACKED.lzw && packed !== PACKED.deflate && packed !== PACKED.deflateOld) throw cannot(label, 'a rare way of packing its dots');
    if (image.predictor !== 1 && !(image.predictor === 2 && depth === 8)) throw cannot(label, 'a rare way of packing its dots');
    strips.forEach((strip, i) => {
      const want = rowBytes * rowsOf(i);
      let data: Uint8Array;
      try {
        data = unpack(lib, context, raw(strip), packed, want);
      } catch {
        throw badPage(label, page);
      }
      if (data.length < want) throw badPage(label, page);
      if (image.predictor === 2) undoPredictor(data, width, rowsOf(i), samples);
      all.set(data.subarray(0, want), i * image.rowsPerStrip * rowBytes);
    });
  }

  // Black and white pages of any packing go in as Group 4.
  if (depth === 1 && samples === 1 && (image.photometric === 0 || image.photometric === 1)) {
    if (image.photometric === 1) for (let i = 0; i < all.length; i++) all[i] = all[i]! ^ 0xff;
    const dict = { ...base, Height: height, BitsPerComponent: 1, ColorSpace: 'DeviceGray', Filter: 'CCITTFaxDecode', DecodeParms: { K: -1, Columns: width, Rows: height, BlackIs1: false } };
    return [{ rows: height, stream: context.stream(writeGroup4(all, width, height), dict) }];
  }
  const color = colorOf(lib, image, depth, label, page);
  const dots = image.extraSamples > 0 ? withoutExtra(all, image, depth, label) : all;
  return [{ rows: height, stream: context.flateStream(dots, { ...base, Height: height, ...color }) }];
}

function unpack(lib: PdfLib, context: PdfContext, strip: Uint8Array, packed: number, want: number): Uint8Array {
  if (packed === PACKED.packBits) return unpackBits(strip, want);
  if (packed === PACKED.lzw) return unLzw(strip, want);
  if (packed === PACKED.none) return strip.slice(0, want);
  return lib.decodePDFRawStream(context.stream(strip, { Filter: 'FlateDecode' })).decode().slice();
}

/** The color entries of the PDF's picture. */
function colorOf(lib: PdfLib, image: TiffImage, depth: number, label: string, page: number): Record<string, unknown> {
  if (![1, 2, 4, 8].includes(depth)) throw cannot(label, `${depth} bits for each dot`);
  const colors = image.samples - image.extraSamples;
  const kind = image.photometric;
  if ((kind === 0 || kind === 1) && colors === 1) return { ColorSpace: 'DeviceGray', BitsPerComponent: depth, ...(kind === 0 ? { Decode: [1, 0] } : {}) };
  if (kind === 2 && colors === 3 && depth === 8) return { ColorSpace: 'DeviceRGB', BitsPerComponent: 8 };
  if (kind === 3 && colors === 1) {
    const n = 1 << depth;
    const map = image.colorMap;
    if (!map || map.length < 3 * n) throw badPage(label, page);
    let hex = '';
    for (let i = 0; i < n; i++) for (const at of [i, n + i, 2 * n + i]) hex += (map[at]! >> 8).toString(16).padStart(2, '0');
    return { ColorSpace: ['Indexed', 'DeviceRGB', n - 1, lib.PDFHexString.of(hex)], BitsPerComponent: depth };
  }
  throw cannot(label, 'a kind of color meant for printing presses or photographs');
}

/** Drops what a dot holds beside its color, such as how see-through it is. */
function withoutExtra(all: Uint8Array, image: TiffImage, depth: number, label: string): Uint8Array {
  if (depth !== 8) throw cannot(label, 'see-through dots');
  const keep = image.samples - image.extraSamples;
  const dots = image.width * image.height;
  const out = new Uint8Array(dots * keep);
  for (let i = 0; i < dots; i++) for (let k = 0; k < keep; k++) out[i * keep + k] = all[i * image.samples + k]!;
  return out;
}
