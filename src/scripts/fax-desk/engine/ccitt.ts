/**
 * Fax images: the coding of ITU-T T.4 (Group 3) and T.6 (Group 4), read and written.
 *
 * A fax line is a row of runs, white first, each run a code from the tables below. Group 4 and the second
 * form of Group 3 write a line by how it differs from the line above. The reader here checks every line:
 * its runs must fill the width exactly. That is how a damaged line is found, and counted.
 *
 * An image is rows of bits, most significant bit first, 1 for black, each row starting on a byte.
 */

/** Runs of 0 to 63, then of 64 to 1,728 in steps of 64. */
const WHITE =
  '00110101 000111 0111 1000 1011 1100 1110 1111 10011 10100 00111 01000 001000 000011 110100 110101 101010 101011 0100111 0001100 0001000 0010111 0000011 0000100 0101000 0101011 0010011 0100100 0011000 00000010 00000011 00011010 00011011 00010010 00010011 00010100 00010101 00010110 00010111 00101000 00101001 00101010 00101011 00101100 00101101 00000100 00000101 00001010 00001011 01010010 01010011 01010100 01010101 00100100 00100101 01011000 01011001 01011010 01011011 01001010 01001011 00110010 00110011 00110100 11011 10010 010111 0110111 00110110 00110111 01100100 01100101 01101000 01100111 011001100 011001101 011010010 011010011 011010100 011010101 011010110 011010111 011011000 011011001 011011010 011011011 010011000 010011001 010011010 011000 010011011'.split(' ');
const BLACK =
  '0000110111 010 11 10 011 0011 0010 00011 000101 000100 0000100 0000101 0000111 00000100 00000111 000011000 0000010111 0000011000 0000001000 00001100111 00001101000 00001101100 00000110111 00000101000 00000010111 00000011000 000011001010 000011001011 000011001100 000011001101 000001101000 000001101001 000001101010 000001101011 000011010010 000011010011 000011010100 000011010101 000011010110 000011010111 000001101100 000001101101 000011011010 000011011011 000001010100 000001010101 000001010110 000001010111 000001100100 000001100101 000001010010 000001010011 000000100100 000000110111 000000111000 000000100111 000000101000 000001011000 000001011001 000000101011 000000101100 000001011010 000001100110 000001100111 0000001111 000011001000 000011001001 000001011011 000000110011 000000110100 000000110101 0000001101100 0000001101101 0000001001010 0000001001011 0000001001100 0000001001101 0000001110010 0000001110011 0000001110100 0000001110101 0000001110110 0000001110111 0000001010010 0000001010011 0000001010100 0000001010101 0000001011010 0000001011011 0000001100100 0000001100101'.split(' ');
/** Runs of 1,792 to 2,560 in steps of 64, the same for both colors. */
const LONG = '00000001000 00000001100 00000001101 000000010010 000000010011 000000010100 000000010101 000000010110 000000010111 000000011100 000000011101 000000011110 000000011111'.split(' ');

const lengthOf = (i: number): number => (i < 64 ? i : (i - 63) * 64);
const codesOf = (codes: string[]): [string, number][] => [...codes.map((code, i): [string, number] => [code, lengthOf(i)]), ...LONG.map((code, i): [string, number] => [code, 1792 + i * 64])];

/** For each 13 bits that may come next: the run's length times 16, plus how many bits its code takes. -1 is no code. */
function reader(codes: string[]): Int32Array {
  const table = new Int32Array(1 << 13).fill(-1);
  for (const [code, run] of codesOf(codes)) {
    const first = parseInt(code, 2) << (13 - code.length);
    table.fill(run * 16 + code.length, first, first + (1 << (13 - code.length)));
  }
  return table;
}
const READ = [reader(WHITE), reader(BLACK)] as const;

export interface FaxShape {
  columns: number;
  rows: number;
  /** 4: Group 4. 3: Group 3. 2: the plain runs of Group 3, each line on a new byte and no marks between lines. */
  group: 2 | 3 | 4;
  /** Group 3 only: lines may be written by how they differ from the line above. */
  twoWay?: boolean;
}
export interface FaxImage {
  bits: Uint8Array;
  rowBytes: number;
  /** Damaged lines. Each one is shown as the line above it. */
  bad: number;
  /** The first of them, counted from 1, or 0. */
  firstBad: number;
  /** Lines at the foot that the file does not hold. They are left white. */
  missing: number;
}

/** Turns each byte's bits around, for a fax stored lowest bit first. */
export function turnBits(data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) {
    let b = data[i]!;
    b = (b >> 4) | (b << 4);
    b = ((b & 0xcc) >> 2) | ((b & 0x33) << 2);
    out[i] = ((b & 0xaa) >> 1) | ((b & 0x55) << 1);
  }
  return out;
}

class Bits {
  at = 0;
  readonly end: number;
  constructor(private readonly data: Uint8Array) {
    this.end = data.length * 8;
  }
  /** The next `n` bits (24 at most), zeros past the end. */
  peek(n: number): number {
    const i = this.at >> 3;
    const d = this.data;
    const word = (((d[i] ?? 0) << 24) | ((d[i + 1] ?? 0) << 16) | ((d[i + 2] ?? 0) << 8) | (d[i + 3] ?? 0)) >>> 0;
    return (word << (this.at & 7)) >>> (32 - n);
  }
  /** Whether nothing but the filling of the last bytes is left. */
  empty(): boolean {
    return this.at >= this.end || (this.end - this.at <= 24 && this.peek(24) === 0);
  }
  align(): void {
    this.at = (this.at + 7) & ~7;
  }
  /** Moves past the next end of line (11 zeros or more, then a one). False when there is none. */
  toLineEnd(): boolean {
    let zeros = 0;
    for (let p = this.at; p < this.end; p++) {
      if ((this.data[p >> 3]! >> (7 - (p & 7))) & 1) {
        if (zeros >= 11) {
          this.at = p + 1;
          return true;
        }
        zeros = 0;
      } else zeros++;
    }
    return false;
  }
  /** Moves past an end of line that stands here, fill before it included. */
  lineEnd(): boolean {
    if (this.end - this.at < 12 || this.peek(11) !== 0) return false;
    return this.toLineEnd();
  }
}

/** The length of one run of a color (0 white, 1 black), or -1 when the bits are no code. */
function run(bits: Bits, color: 0 | 1): number {
  let total = 0;
  for (;;) {
    const found = READ[color][bits.peek(13)]!;
    if (found < 0) return -1;
    const length = found >> 4;
    bits.at += found & 15;
    if (bits.at > bits.end) return -1;
    total += length;
    if (length < 64) return total;
  }
}

/** Takes out runs of no length, which are no change of color. */
function tidy(line: number[]): void {
  let kept = 0;
  for (const place of line) {
    if (kept > 0 && line[kept - 1] === place) kept--;
    else line[kept++] = place;
  }
  line.length = kept;
}

/** Reads a line of plain runs into `line`, the places where its color changes. False when it is damaged. */
function plainLine(bits: Bits, columns: number, line: number[]): boolean {
  line.length = 0;
  let at = 0;
  let color: 0 | 1 = 0;
  while (at < columns) {
    const length = run(bits, color);
    if (length < 0 || at + length > columns) return false;
    at += length;
    line.push(at);
    color = color ? 0 : 1;
  }
  tidy(line);
  return true;
}

/** Reads a line written by how it differs from the line above. */
function comparedLine(bits: Bits, columns: number, above: readonly number[], line: number[]): boolean {
  line.length = 0;
  let at = -1;
  let color: 0 | 1 = 0;
  let k = 0;
  const change = (i: number): number => above[i] ?? columns;
  while (at < columns) {
    // b1: the first change on the line above, to the other color, after where this line stands.
    while (k > 0 && change(k - 1) > at) k--;
    while (change(k) <= at && change(k) < columns) k++;
    if ((k & 1) !== color) k++;
    const b1 = change(k);
    const next = bits.peek(7);
    let move: number | null = null;
    if (next >= 64) (bits.at += 1), (move = 0);
    else if (next >> 4 === 3) (bits.at += 3), (move = 1);
    else if (next >> 4 === 2) (bits.at += 3), (move = -1);
    else if (next >> 4 === 1) {
      bits.at += 3;
      const first = run(bits, color);
      const second = first < 0 ? -1 : run(bits, color ? 0 : 1);
      const from = Math.max(at, 0);
      if (second < 0 || from + first + second > columns) return false;
      line.push(from + first, from + first + second);
      at = from + first + second;
      if (at === 0) return false;
      continue;
    } else if (next >> 3 === 1) {
      bits.at += 4;
      at = change(k + 1);
      if (at >= columns) return false;
      continue;
    } else if (next >> 1 === 3) (bits.at += 6), (move = 2);
    else if (next >> 1 === 2) (bits.at += 6), (move = -2);
    else if (next === 3) (bits.at += 7), (move = 3);
    else if (next === 2) (bits.at += 7), (move = -3);
    if (move === null || bits.at > bits.end) return false;
    const to = b1 + move;
    if (to <= at || to > columns) return false;
    line.push(to);
    at = to;
    color = color ? 0 : 1;
  }
  tidy(line);
  return true;
}

/** Paints the black runs of a line, given the places where its color changes. */
function paint(bits: Uint8Array, start: number, line: readonly number[], columns: number): void {
  for (let i = 0; i < line.length; i += 2) {
    const from = line[i]!;
    const to = Math.min(line[i + 1] ?? columns, columns);
    if (to <= from) continue;
    const [a, b] = [start + (from >> 3), start + (to >> 3)];
    const head = 0xff >> (from & 7);
    const tail = 0xff & ~(0xff >> (to & 7));
    if (a === b) bits[a]! |= head & tail;
    else {
      bits[a]! |= head;
      bits.fill(0xff, a + 1, b);
      if (tail) bits[b]! |= tail;
    }
  }
}

/** Reads a fax image. The data has its highest bit first. */
export function readFax(data: Uint8Array, shape: FaxShape): FaxImage {
  const { columns, rows, group } = shape;
  const rowBytes = (columns + 7) >> 3;
  const out = new Uint8Array(rowBytes * rows);
  const bits = new Bits(data);
  let above: number[] = [];
  let line: number[] = [];
  let bad = 0;
  let firstBad = 0;
  /** Set after a damaged line: a line that leans on the one above cannot be trusted until a plain one comes. */
  let lost = false;
  for (let row = 0; row < rows; row++) {
    let good: boolean;
    if (group !== 3) {
      if (group === 2) bits.align();
      // The mark that ends a Group 4 image, or the end of plain runs: the lines after it are not in the file.
      if (group === 4 ? bits.peek(24) === 0x001001 : bits.empty()) return { bits: out, rowBytes, bad, firstBad, missing: rows - row };
      good = group === 4 ? comparedLine(bits, columns, above, line) : plainLine(bits, columns, line);
      // Every line after a damaged one would be wrong too, so the reading stops.
      if (!good) return { bits: out, rowBytes, bad: 1, firstBad: row + 1, missing: rows - row - 1 };
    } else {
      let marks = 0;
      let plain = true;
      while (bits.lineEnd()) {
        marks++;
        if (shape.twoWay) {
          plain = bits.peek(1) === 1;
          bits.at += 1;
        }
      }
      // Several marks in a row are the end of the page.
      if (marks >= 3 || bits.empty()) return { bits: out, rowBytes, bad, firstBad, missing: rows - row };
      const start = bits.at;
      good = plain ? plainLine(bits, columns, line) : !lost && comparedLine(bits, columns, above, line);
      if (good && plain) lost = false;
      if (!good) {
        lost = true;
        // Go on from the next mark between lines.
        bits.at = start;
        if (bits.toLineEnd()) bits.at -= 12;
        else bits.at = bits.end;
      }
    }
    if (good) {
      const last = above;
      above = line;
      line = last;
    } else {
      bad++;
      if (!firstBad) firstBad = row + 1;
    }
    paint(out, row * rowBytes, above, columns);
  }
  return { bits: out, rowBytes, bad, firstBad, missing: 0 };
}

// ---- Writing Group 4 ---------------------------------------------------------------------------------

const code = (text: string): [number, number] => [parseInt(text, 2), text.length];
const WRITE = [WHITE, BLACK].map((codes) => new Map(codesOf(codes).map(([text, length]) => [length, code(text)])));
const MOVES = new Map([
  [0, code('1')],
  [1, code('011')],
  [-1, code('010')],
  [2, code('000011')],
  [-2, code('000010')],
  [3, code('0000011')],
  [-3, code('0000010')],
]);

/** The places in a row where the color changes, white first. */
function changes(bits: Uint8Array, start: number, columns: number, line: number[]): void {
  line.length = 0;
  let color = 0;
  for (let x = 0; x < columns; ) {
    const byte = bits[start + (x >> 3)]!;
    // A whole byte of the color in hand holds no change.
    if ((x & 7) === 0 && byte === (color ? 0xff : 0) && x + 8 <= columns) {
      x += 8;
      continue;
    }
    if (((byte >> (7 - (x & 7))) & 1) !== color) {
      line.push(x);
      color ^= 1;
    }
    x++;
  }
}

/** Writes an image as Group 4. Nothing of the image is lost. */
export function writeGroup4(image: Uint8Array, columns: number, rows: number): Uint8Array {
  const rowBytes = (columns + 7) >> 3;
  let out = new Uint8Array(1 << 14);
  let size = 0;
  let held = 0;
  let count = 0;
  const put = ([value, length]: [number, number]): void => {
    held = (held << length) | value;
    count += length;
    while (count >= 8) {
      if (size === out.length) {
        const more = new Uint8Array(out.length * 2);
        more.set(out);
        out = more;
      }
      out[size++] = (held >> (count - 8)) & 0xff;
      count -= 8;
    }
    held &= (1 << count) - 1;
  };
  const putRun = (length: number, color: number): void => {
    let left = length;
    const codes = WRITE[color]!;
    while (left >= 2560) {
      put(codes.get(2560)!);
      left -= 2560;
    }
    if (left >= 64) {
      put(codes.get(left & ~63)!);
      left &= 63;
    }
    put(codes.get(left)!);
  };
  let above: number[] = [];
  let line: number[] = [];
  for (let row = 0; row < rows; row++) {
    changes(image, row * rowBytes, columns, line);
    let at = -1;
    let color = 0;
    let i = 0;
    let k = 0;
    while (at < columns) {
      while (i < line.length && (line[i]! <= at || (i & 1) !== color)) i++;
      const a1 = line[i] ?? columns;
      while (k > 0 && (above[k - 1] ?? columns) > at) k--;
      while ((above[k] ?? columns) <= at && (above[k] ?? columns) < columns) k++;
      if ((k & 1) !== color) k++;
      const b1 = above[k] ?? columns;
      const b2 = above[k + 1] ?? columns;
      if (b2 < a1) {
        put([1, 4]);
        at = b2;
        continue;
      }
      const move = MOVES.get(a1 - b1);
      if (move) {
        put(move);
        at = a1;
        color ^= 1;
      } else {
        const a2 = line[i + 1] ?? columns;
        const from = Math.max(at, 0);
        put([1, 3]);
        putRun(a1 - from, color);
        putRun(a2 - a1, color ^ 1);
        at = a2;
      }
    }
    const last = above;
    above = line;
    line = last;
  }
  put([1, 12]);
  put([1, 12]);
  if (count > 0) put([0, 8 - count]);
  return out.slice(0, size);
}
