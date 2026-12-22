/** Packs files into one .zip, as they are: the pages of a PDF are packed already. */

let table: Uint32Array | undefined;
/** The check number a .zip keeps for each file (CRC-32). */
export function crc32(bytes: Uint8Array): number {
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = table[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Every file is dated 1 January 1980, the first date a .zip can hold, so the .zip does not say when it was made. */
export function zip(files: readonly { name: string; bytes: Uint8Array }[]): Uint8Array {
  const DATE = 0x0021;
  const UTF8 = 0x0800;
  const entries = files.map((file) => ({ name: new TextEncoder().encode(file.name), bytes: file.bytes, crc: crc32(file.bytes), at: 0 }));
  const local = entries.reduce((n, e) => n + 30 + e.name.length + e.bytes.length, 0);
  const central = entries.reduce((n, e) => n + 46 + e.name.length, 0);
  const out = new Uint8Array(local + central + 22);
  const view = new DataView(out.buffer);
  let at = 0;
  const u16 = (value: number) => (view.setUint16(at, value, true), (at += 2));
  const u32 = (value: number) => (view.setUint32(at, value, true), (at += 4));
  const put = (bytes: Uint8Array) => (out.set(bytes, at), (at += bytes.length));
  for (const entry of entries) {
    entry.at = at;
    u32(0x04034b50);
    for (const v of [20, UTF8, 0, 0, DATE]) u16(v);
    for (const v of [entry.crc, entry.bytes.length, entry.bytes.length]) u32(v);
    u16(entry.name.length);
    u16(0);
    put(entry.name);
    put(entry.bytes);
  }
  const start = at;
  for (const entry of entries) {
    u32(0x02014b50);
    for (const v of [20, 20, UTF8, 0, 0, DATE]) u16(v);
    for (const v of [entry.crc, entry.bytes.length, entry.bytes.length]) u32(v);
    u16(entry.name.length);
    for (const v of [0, 0, 0, 0]) u16(v);
    u32(0);
    u32(entry.at);
    put(entry.name);
  }
  const size = at - start;
  u32(0x06054b50);
  for (const v of [0, 0, entries.length, entries.length]) u16(v);
  u32(size);
  u32(start);
  u16(0);
  return out;
}
