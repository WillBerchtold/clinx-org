// Fax TIFFs written by another program (libtiff), read here and turned into PDF pages. Every dot is
// compared with the picture the file was made from.
import { describe, expect, it } from 'vitest';
import { readFax } from '../../src/scripts/fax-desk/engine/ccitt';
import { SourcePdf } from '../../src/scripts/fax-desk/engine/pdf';
import type { PdfDict, PdfObject, PdfRawStream, PdfRef } from '../../src/scripts/fax-desk/engine/pdf-lib';
import { guessDpi, readTiff, tiffToPdf } from '../../src/scripts/fax-desk/engine/tiff';
import { lib } from './lib';
import made from './tiffs.json';

const plain = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const file = (name: keyof typeof made.files): Uint8Array => plain(made.files[name]);
const wanted = made.pages.map(plain);
const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((byte, i) => byte === b[i]);

/** The pictures and the drawing words of each page of a PDF this site wrote. */
async function pagesOf(bytes: Uint8Array): Promise<{ says: string; pictures: PdfRawStream[] }[]> {
  const doc = await lib.PDFDocument.load(bytes, { updateMetadata: false });
  const context = doc.context as unknown as { lookup(o: PdfObject | undefined): PdfObject; enumerateIndirectObjects(): [PdfRef, PdfObject][] };
  const name = (s: string) => lib.PDFName.of(s);
  const pages = context.enumerateIndirectObjects().map(([, o]) => o).filter((o): o is PdfDict => o instanceof lib.PDFDict && String(o.get(name('Type'))) === '/Page');
  return pages.map((page) => {
    const contents = context.lookup(page.get(name('Contents'))) as PdfRawStream;
    const pictures = context.lookup((context.lookup(page.get(name('Resources'))) as PdfDict).get(name('XObject'))) as PdfDict;
    return {
      says: new TextDecoder('latin1').decode(lib.decodePDFRawStream(contents).decode()),
      pictures: (pictures as unknown as { entries(): [PdfObject, PdfObject][] }).entries().map(([, o]) => context.lookup(o) as PdfRawStream),
    };
  });
}

describe('fax TIFFs', () => {
  const codings = Object.keys(made.files).filter((n) => /(msb|lsb)-(II|MM)$/.test(n)) as (keyof typeof made.files)[];

  it('covers both bit orders, both byte orders, Group 3 both ways and Group 4', () => {
    expect(codings).toHaveLength(13);
    for (const part of ['g3-1d-msb', 'g3-1d-lsb', 'g3-2d-msb', 'g3-2d-fill-lsb', 'g4-msb-II', 'g4-lsb-MM', 'g4-msb-MM', 'g4-lsb-II']) expect(codings.some((n) => n.startsWith(part)), part).toBe(true);
  });

  for (const name of codings) {
    it(`${name}: three pages, every dot kept, in the shape of the paper`, async () => {
      const pdf = await tiffToPdf(lib, file(name), 'intake.tif');
      expect(pdf.notes).toEqual([]);
      const source = await SourcePdf.open(lib, pdf.bytes);
      // 104 dots at 204 to the inch, 61 dots at 98 to the inch, in points of 1/72 inch.
      expect(source.facts.map((f) => f.size)).toEqual(Array.from({ length: 3 }, () => [36.705, 44.816]));
      const pages = await pagesOf(pdf.bytes);
      expect(pages).toHaveLength(3);
      pages.forEach((page, i) => {
        expect(page.pictures).toHaveLength(1);
        const read = readFax(page.pictures[0]!.contents, { columns: 104, rows: 61, group: 4 });
        expect([read.bad, read.missing]).toEqual([0, 0]);
        expect(same(read.bits, wanted[i]!), `page ${i + 1}`).toBe(true);
      });
    });
  }

  it('gives a page with no size the size a fax has', () => {
    expect(guessDpi(1728, 2200)).toEqual([204, 196]);
    expect(guessDpi(1728, 1100)).toEqual([204, 98]);
  });

  it('turns a page the way the file says it lies', async () => {
    const turned = file('g4-msb-II').slice();
    const at = turned.findIndex((_, i) => turned[i] === 0x12 && turned[i + 1] === 0x01 && turned[i + 2] === 3 && turned[i + 3] === 0);
    if (at < 0) {
      // libtiff leaves the entry out when the page lies upright, and then nothing is turned.
      expect(readTiff(turned)[0]!.orientation).toBe(1);
      return;
    }
    turned[at + 8] = 6;
    const source = await SourcePdf.open(lib, (await tiffToPdf(lib, turned)).bytes);
    expect(source.facts.map((f) => f.turn)).toEqual([90, 0, 0]);
  });
});

describe('a picture in strips', () => {
  it('draws every strip, and writes no number a PDF cannot hold', async () => {
    const pdf = await tiffToPdf(lib, file('jpeg-strips'), 'photo.tif');
    const [page] = await pagesOf(pdf.bytes);
    expect(page!.pictures).toHaveLength(3);
    const places = [...page!.says.matchAll(/q (.+?) cm \/Fax(\d) Do Q/g)].map((m) => m[1]!.split(' ').map(Number));
    expect(places).toHaveLength(3);
    // PDF has no such thing as 5e-14: a reader skips the strip that is placed by one.
    expect(page!.says).not.toMatch(/\d[eE][-+]?\d/);
    // The strips meet: the foot of each is the head of the next, and the last ends at the foot of the page.
    expect(places.map((p) => p[5]!)).toEqual([17.28, 5.76, 0]);
    expect(places.map((p) => p[3]!)).toEqual([11.52, 11.52, 5.76]);
  });
});

describe('files that are turned away or told about', () => {
  const refuses = async (bytes: Uint8Array): Promise<string> => {
    try {
      await tiffToPdf(lib, bytes, 'intake.tif');
    } catch (error) {
      return (error as Error).message;
    }
    return 'opened';
  };

  it('a file cut short', async () => {
    const whole = file('g4-msb-II');
    for (const share of [0.02, 0.3, 0.6, 0.95]) expect(await refuses(whole.slice(0, Math.floor(whole.length * share))), String(share)).toMatch(/intake\.tif .*(damaged|cut short)/);
  });

  it('a Group 4 page with damage in the middle, with the page and the line', async () => {
    const hurt = file('g4-msb-II').slice();
    const image = readTiff(hurt)[1]!;
    const strip = image.strips[0]!;
    for (let i = 0; i < 6; i++) strip[Math.floor(strip.length / 2) + i] = [0xa5, 0x5a, 0xff, 0x13, 0x55, 0x01][i]!;
    expect(strip.buffer === hurt.buffer).toBe(true);
    expect(await refuses(hurt)).toMatch(/^Page 2 of intake\.tif is damaged from line \d+ of 61 on, so the file was not opened\./);
  });

  it('a Group 3 page with one hurt line is opened, and the page says so', async () => {
    const hurt = file('g3-1d-msb-II').slice();
    const strip = readTiff(hurt)[0]!.strips[0]!;
    for (let i = 0; i < 3; i++) strip[Math.floor(strip.length / 2) + i] = 0;
    const pdf = await tiffToPdf(lib, hurt, 'intake.tif');
    expect(pdf.pages).toBe(3);
    expect(pdf.notes[0]!.page).toBe(1);
    expect(pdf.notes[0]!.say).toMatch(/^Page 1 came with \d+ damaged lines? of 61\./);
  });

  it('a kind of TIFF it does not read', async () => {
    expect(await refuses(file('big'))).toMatch(/^intake\.tif /);
    expect(await refuses(file('big'))).not.toBe('opened');
  });
});
