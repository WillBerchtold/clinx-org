// Opens a .zip. The browser's own DecompressionStream does the unpacking. What this file adds is the
// care: a zip can say one size and hold another, so what comes out is counted while it comes, and the
// unpacking stops at the limit whatever the zip says about itself.
import { crc32 } from '../../fax-desk/engine/zip';

export const ZIP_LIMITS = {
  /** Files named in one zip. */
  files: 5000,
  /** Records taken out of one zip. */
  records: 200,
  /** One file, unpacked. */
  one: 60 * 1024 * 1024,
  /** Everything taken out of one zip, unpacked. */
  total: 200 * 1024 * 1024,
};

export class ZipProblem extends Error {}

export interface Packed {
  name: string;
  /** What the zip says the file unpacks to. It is not trusted. */
  size: number;
  locked: boolean;
  method: number;
  crc: number;
  packed: number;
  at: number;
}

const DAMAGED = 'This .zip is damaged or was cut off. Download it again, or ask the sender for it again.';

export const isZip = (bytes: Uint8Array): boolean => bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 3 || bytes[2] === 5 || bytes[2] === 7);

function nameOf(raw: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(raw);
  } catch {
    return new TextDecoder('windows-1252').decode(raw);
  }
}

/** The list of what is in the zip, read from its end, where a zip keeps it. Folders are left out. */
export function listZip(bytes: Uint8Array): Packed[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end === -1) throw new ZipProblem(DAMAGED);
  const big = (at: number): number => {
    const value = Number(view.getBigUint64(at, true));
    if (!Number.isSafeInteger(value)) throw new ZipProblem(DAMAGED);
    return value;
  };
  let count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  // A zip written in the large form keeps the true figures in a second record.
  if ((count === 0xffff || at === 0xffffffff) && end >= 20 && view.getUint32(end - 20, true) === 0x07064b50) {
    const far = big(end - 20 + 8);
    if (far + 56 > bytes.length || view.getUint32(far, true) !== 0x06064b50) throw new ZipProblem(DAMAGED);
    count = big(far + 32);
    at = big(far + 48);
  }
  if (count > ZIP_LIMITS.files) throw new ZipProblem(`This .zip holds ${count.toLocaleString('en-US')} files, more than this page takes. Unzip it on your computer and open one record at a time.`);
  const out: Packed[] = [];
  for (let n = 0; n < count; n++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw new ZipProblem(DAMAGED);
    const flags = view.getUint16(at + 8, true);
    const [nameLength, extraLength, noteLength] = [view.getUint16(at + 28, true), view.getUint16(at + 30, true), view.getUint16(at + 32, true)];
    if (at + 46 + nameLength + extraLength + noteLength > bytes.length) throw new ZipProblem(DAMAGED);
    const file: Packed = {
      name: nameOf(bytes.subarray(at + 46, at + 46 + nameLength)),
      locked: (flags & 1) === 1,
      method: view.getUint16(at + 10, true),
      crc: view.getUint32(at + 16, true),
      packed: view.getUint32(at + 20, true),
      size: view.getUint32(at + 24, true),
      at: view.getUint32(at + 42, true),
    };
    for (let extra = at + 46 + nameLength, stop = extra + extraLength; extra + 4 <= stop; ) {
      const [kind, length] = [view.getUint16(extra, true), view.getUint16(extra + 2, true)];
      if (kind === 1) {
        let field = extra + 4;
        for (const key of ['size', 'packed', 'at'] as const) {
          if (file[key] !== 0xffffffff || field + 8 > Math.min(stop, extra + 4 + length)) continue;
          file[key] = big(field);
          field += 8;
        }
      }
      extra += 4 + length;
    }
    if (!file.name.endsWith('/') && !file.name.endsWith('\\')) out.push(file);
    at += 46 + nameLength + extraLength + noteLength;
  }
  return out;
}

/** One file out of the zip. `room` is how much may still come out of this zip in all. */
export async function unpack(bytes: Uint8Array, file: Packed, room: number): Promise<Uint8Array> {
  const tooLarge = (): never => {
    throw new ZipProblem('It unpacks to more than this page takes, so the unpacking was stopped.');
  };
  if (file.locked) throw new ZipProblem('It is locked with a password.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (file.at + 30 > bytes.length || view.getUint32(file.at, true) !== 0x04034b50) throw new ZipProblem('It is damaged inside the .zip.');
  const start = file.at + 30 + view.getUint16(file.at + 26, true) + view.getUint16(file.at + 28, true);
  if (start + file.packed > bytes.length) throw new ZipProblem('It is cut off inside the .zip.');
  const raw = bytes.subarray(start, start + file.packed);
  const most = Math.min(ZIP_LIMITS.one, room);
  let out: Uint8Array;
  if (file.method === 0) {
    if (raw.length > most) tooLarge();
    out = raw.slice();
  } else if (file.method === 8) {
    const parts: Uint8Array[] = [];
    let size = 0;
    const reader = new Blob([raw as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > most) {
          await reader.cancel().catch(() => {});
          tooLarge();
        }
        parts.push(value);
      }
    } catch (error) {
      if (error instanceof ZipProblem) throw error;
      throw new ZipProblem('It is damaged inside the .zip.');
    }
    out = new Uint8Array(size);
    let at = 0;
    for (const part of parts) {
      out.set(part, at);
      at += part.length;
    }
  } else throw new ZipProblem('It is packed in a way this page cannot undo. Unzip it on your computer and open the .xml file.');
  if (crc32(out) !== file.crc) throw new ZipProblem('It is damaged inside the .zip.');
  return out;
}
