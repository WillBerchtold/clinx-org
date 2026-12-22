// The page copier: order, turn, size, what comes along, what must not, and what is refused.
// Every page here is invented.
import { describe, expect, it } from 'vitest';
import { writeGroup4 } from '../../src/scripts/fax-desk/engine/ccitt';
import { SourcePdf, buildPdf, namesIn } from '../../src/scripts/fax-desk/engine/pdf';
import type { PdfDict, PdfObject, PdfRawStream, PdfRef } from '../../src/scripts/fax-desk/engine/pdf-lib';
import { lib } from './lib';

const text = (bytes: Uint8Array): string => new TextDecoder('latin1').decode(bytes);
const raw = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0));

/** A PDF written by hand from its objects, 1 first. The last given is the trailer's extra entries. */
function handmade(objects: readonly string[], extra = ''): Uint8Array {
  let out = '%PDF-1.7\n';
  const at: number[] = [];
  objects.forEach((o, i) => {
    at.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const start = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`;
  return raw(`${out}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R ${extra} >>\nstartxref\n${start}\n%%EOF\n`);
}
const stream = (dict: string, body: string): string => `<< ${dict} /Length ${body.length} >>\nstream\n${body}\nendstream`;

/** Pages of the widths given, each with its own words. */
async function sample(widths: readonly number[], turns: readonly number[] = []): Promise<Uint8Array> {
  const doc = await lib.PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(lib.StandardFonts['Helvetica']!);
  widths.forEach((width, i) => {
    const page = doc.addPage([width, 400]);
    page.drawText(`Page number ${i + 1}`, { x: 20, y: 360, size: 12, font });
    if (turns[i]) page.setRotation(lib.degrees(turns[i]!));
  });
  return doc.save();
}

/** What a built file holds: each page's width, height and turn, and every stream unpacked. */
async function inside(bytes: Uint8Array): Promise<{ pages: { size: [number, number]; turn: number }[]; all: string }> {
  const again = await SourcePdf.open(lib, bytes);
  const doc = await lib.PDFDocument.load(bytes, { updateMetadata: false });
  let all = '';
  const every = (doc.context as unknown as { enumerateIndirectObjects(): [PdfRef, PdfObject][] }).enumerateIndirectObjects();
  for (const [, value] of every) {
    if (value instanceof lib.PDFRawStream) {
      const s: PdfRawStream = value;
      let body = '';
      try {
        body = text(lib.decodePDFRawStream(s).decode());
      } catch {
        body = text(s.contents);
      }
      all += `${String(s.dict)}\n${body}\n`;
    } else all += `${String(value)}\n`;
  }
  return { pages: again.facts.map((f) => ({ size: f.size, turn: f.turn })), all };
}

const open = (bytes: Uint8Array, label = 'intake.pdf') => SourcePdf.open(lib, bytes, label);
const pages = (file: string, ...indices: number[]) => indices.map((index) => ({ file, index, turn: 0 }));

describe('order, turn and size', () => {
  it('puts pages of several files in the order asked for', async () => {
    const files = new Map([
      ['a', await open(await sample([101, 102, 103]))],
      ['b', await open(await sample([201, 202]))],
    ]);
    const made = await buildPdf(lib, files, [...pages('b', 1), ...pages('a', 2, 0), ...pages('b', 0), ...pages('a', 1)]);
    expect((await inside(made)).pages.map((p) => p.size[0])).toEqual([202, 103, 101, 201, 102]);
  });

  it('adds a turn to the page’s own', async () => {
    const files = new Map([['a', await open(await sample([100, 100, 100, 100], [0, 90, 270, 180]))]]);
    const made = await buildPdf(lib, files, [0, 1, 2, 3].map((index) => ({ file: 'a', index, turn: 90 })));
    const got = (await inside(made)).pages;
    expect(got.map((p) => p.turn)).toEqual([90, 180, 0, 270]);
    expect(got.map((p) => p.size)).toEqual([[400, 100], [100, 400], [100, 400], [400, 100]]);
  });

  it('keeps a size, a crop, a turn and fonts that the page takes from its branch', async () => {
    const file = handmade([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 500 700] /CropBox [10 20 400 600] /Rotate 90 /Resources << /Font << /F1 5 0 R >> >> >>',
      '<< /Type /Page /Parent 2 0 R /Contents 4 0 R /UserUnit 2 >>',
      stream('', 'BT /F1 12 Tf 20 20 Td (Hello) Tj ET'),
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ]);
    const source = await open(file);
    expect(source.facts[0]).toEqual({ size: [1160, 780], turn: 90, unseen: false, picture: false, shared: [], comment: false });
    const made = await inside(await buildPdf(lib, new Map([['a', source]]), pages('a', 0)));
    expect(made.pages).toEqual([{ size: [1160, 780], turn: 90 }]);
    expect(made.all).toContain('/BaseFont /Helvetica');
  });

  it('takes a page that stands in the file twice', async () => {
    const file = handmade([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R 4 0 R 3 0 R] /Count 3 /MediaBox [0 0 612 792] >>',
      '<< /Type /Page /Parent 2 0 R /Contents 5 0 R >>',
      '<< /Type /Page /Parent 2 0 R /Contents 6 0 R /MediaBox [0 0 300 400] >>',
      stream('', '1 1 100 100 re 5 5 200 200 re 9 9 300 300 re f % FIRST'),
      stream('', '1 1 100 100 re 5 5 200 200 re 9 9 300 300 re f % OTHER'),
    ]);
    const source = await open(file);
    expect(source.facts.map((f) => f.size[0])).toEqual([612, 300, 612]);
    // The same page twice shares its drawing with itself, which carries nothing of another page along.
    expect(source.facts.map((f) => f.shared)).toEqual([[], [], []]);
    expect((await inside(await buildPdf(lib, new Map([['a', source]]), pages('a', 2)))).all).not.toContain('OTHER');
  });
});

describe('what comes along', () => {
  /** Two patients' pages, where each page lists both pictures and links to the other, as many programs write it. */
  const shared = handmade(
    [
      '<< /Type /Catalog /Pages 2 0 R /Outlines 12 0 R /Names << /Dests 12 0 R >> >>',
      '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 /MediaBox [0 0 612 792] /Resources 7 0 R >>',
      '<< /Type /Page /Parent 2 0 R /Contents 5 0 R /Annots [10 0 R] /B [11 0 R] /StructParents 0 >>',
      '<< /Type /Page /Parent 2 0 R /Contents 6 0 R >>',
      stream('', 'q 600 0 0 700 0 0 cm /Im#31 Do Q'),
      stream('', 'q 600 0 0 700 0 0 cm /Im2 Do Q BT (SECOND-PATIENT-WORDS) Tj ET'),
      '<< /XObject << /Im1 8 0 R /Im2 9 0 R >> /ProcSet [/PDF] >>',
      stream('/Type /XObject /Subtype /Image /Width 8 /Height 8 /BitsPerComponent 1 /ColorSpace /DeviceGray', 'FIRST-PX'),
      stream('/Type /XObject /Subtype /Image /Width 8 /Height 8 /BitsPerComponent 1 /ColorSpace /DeviceGray /Metadata 5 0 R', 'SECOND-P'),
      '<< /Type /Annot /Subtype /Link /Rect [0 0 9 9] /Dest [4 0 R /Fit] >>',
      '<< /T 12 0 R /P 4 0 R /N 11 0 R /V 11 0 R >>',
      '<< /Title (SECOND-PATIENT-NAME) /Dest [4 0 R /Fit] >>',
    ],
    '/Info << /Title (SECOND-PATIENT-TITLE) /Author (Someone) >>',
  );

  it('leaves the other patient’s page, picture, links, bookmarks and title behind', async () => {
    const files = new Map([['a', await open(shared)]]);
    const one = await inside(await buildPdf(lib, files, pages('a', 0)));
    expect(one.all).toContain('FIRST-PX');
    expect(one.all).not.toMatch(/SECOND|Someone|\/Dest|\/Outlines|\/Info|Producer|CreationDate/);
    const two = await inside(await buildPdf(lib, files, pages('a', 1)));
    expect(two.all).toContain('SECOND-P');
    expect(two.all).not.toContain('FIRST-PX');
  });

  it('keeps the words under a black box, which is why the page says it blacks out nothing', async () => {
    const doc = await lib.PDFDocument.create({ updateMetadata: false });
    const font = await doc.embedFont(lib.StandardFonts['Helvetica']!);
    const page = doc.addPage([300, 200]);
    page.drawText('COVERED-NAME', { x: 20, y: 100, size: 12, font });
    (page as unknown as { drawRectangle(o: object): void }).drawRectangle({ x: 10, y: 90, width: 200, height: 30 });
    const source = await open(await doc.save());
    const made = await inside(await buildPdf(lib, new Map([['a', source]]), pages('a', 0)));
    const hex = [...'COVERED-NAME'].map((c) => c.charCodeAt(0).toString(16).toUpperCase()).join('');
    expect(made.all.includes(hex) || made.all.includes('COVERED-NAME')).toBe(true);
  });

  it('writes no program name, title or date into the file', async () => {
    const files = new Map([['a', await open(shared)]]);
    const bytes = text(await buildPdf(lib, files, pages('a', 0)));
    expect(bytes).not.toMatch(/\/Info|\/Producer|\/Creator|\/ModDate|pdf-lib/i);
  });

  it('copies a picture two pages share once', async () => {
    const files = new Map([['a', await open(shared)]]);
    const made = await inside(await buildPdf(lib, files, pages('a', 0, 0, 0)));
    expect(made.pages.length).toBe(3);
    expect(made.all.split('FIRST-PX').length - 1).toBe(1);
  });

  /** Two pages that each show one half of a picture that runs across both, and a third with a picture of its own. */
  const across = handmade([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 /MediaBox [0 0 612 792] /Resources << /XObject << /Im1 9 0 R /Im2 10 0 R >> >> >>',
    '<< /Type /Page /Parent 2 0 R /Contents 6 0 R >>',
    '<< /Type /Page /Parent 2 0 R /Contents 7 0 R >>',
    '<< /Type /Page /Parent 2 0 R /Contents 8 0 R >>',
    stream('', 'q 612 0 0 1584 0 -792 cm /Im1 Do Q'),
    stream('', 'q 612 0 0 1584 0 0 cm /Im1 Do Q'),
    stream('', 'q 612 0 0 792 0 0 cm /Im2 Do Q'),
    stream('/Type /XObject /Subtype /Image /Width 8 /Height 16 /BitsPerComponent 1 /ColorSpace /DeviceGray', 'TOP-HALFLOW-HALF'),
    stream('/Type /XObject /Subtype /Image /Width 8 /Height 8 /BitsPerComponent 1 /ColorSpace /DeviceGray', 'THIRD-PX'),
  ]);
  it('marks the pages that share one picture, because all of it goes with each of them', async () => {
    const source = await open(across);
    expect(source.facts.map((f) => f.shared)).toEqual([[1], [1], []]);
    expect((await inside(await buildPdf(lib, new Map([['a', source]]), pages('a', 0)))).all).toContain('TOP-HALFLOW-HALF');
    // One set of pictures listed for all pages is no sharing: only what a page draws counts.
    expect((await open(shared)).facts.map((f) => f.shared)).toEqual([[], []]);
  });
  it('marks two pages that show parts of one long drawing', async () => {
    const file = handmade([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
      '<< /Type /Page /Parent 2 0 R /Contents 5 0 R /MediaBox [0 0 612 792] >>',
      '<< /Type /Page /Parent 2 0 R /Contents 5 0 R /MediaBox [0 792 612 1584] >>',
      stream('', 'BT 40 600 Td (Words of the first page) Tj ET BT 40 1400 Td (Words of the second page) Tj ET'),
    ]);
    expect((await open(file)).facts.map((f) => f.shared)).toEqual([[1], [1]]);
  });

  it('leaves a sticky note behind and says so, also when the note has a drawing of its own', async () => {
    const file = handmade([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 612 792] >>',
      '<< /Type /Page /Parent 2 0 R /Contents 4 0 R /Annots [5 0 R] >>',
      stream('', 'q Q'),
      '<< /Type /Annot /Subtype /Text /Rect [300 700 320 720] /Contents (CALL-THE-PATIENT) /AP << /N 6 0 R >> >>',
      stream('/Type /XObject /Subtype /Form /BBox [0 0 20 20]', '1 0 0 rg 0 0 20 20 re f % NOTE-ICON'),
    ]);
    const source = await open(file);
    expect(source.notes).toEqual([{ page: 1, say: 'Page 1 has a comment or a mark that is not part of the page itself. It will not be in the files you save.' }]);
    expect(source.facts[0]!.comment).toBe(true);
    expect((await inside(await buildPdf(lib, new Map([['a', source]]), pages('a', 0)))).all).not.toMatch(/CALL-THE|NOTE-ICON/);
  });

  it('draws stamps and typed answers onto the page, and says when a comment stays behind', async () => {
    const file = handmade([
      '<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [7 0 R] >> >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 612 792] >>',
      '<< /Type /Page /Parent 2 0 R /Contents 4 0 R /Annots [5 0 R 7 0 R 8 0 R 9 0 R] >>',
      stream('', 'q 0.5 0 0 0.5 0 0 cm'),
      '<< /Type /Annot /Subtype /Stamp /Rect [100 100 300 200] /AP << /N 6 0 R >> /P 3 0 R /Contents (stamp note) >>',
      stream('/Type /XObject /Subtype /Form /BBox [0 0 100 50]', 'BT (RECEIVED-STAMP) Tj ET'),
      '<< /Type /Annot /Subtype /Widget /FT /Tx /V (typed) /Rect [10 10 60 30] /AP << /N 6 0 R >> >>',
      '<< /Type /Annot /Subtype /Text /Rect [1 1 9 9] /Contents (A sticky note) >>',
      '<< /Type /Annot /Subtype /Stamp /F 2 /Rect [1 1 9 9] /AP << /N 6 0 R >> >>',
    ]);
    const source = await open(file);
    expect(source.notes).toEqual([{ page: 1, say: 'Page 1 has a comment or a mark that is not part of the page itself. It will not be in the files you save.' }]);
    const made = await inside(await buildPdf(lib, new Map([['a', source]]), pages('a', 0)));
    expect(made.all).toContain('RECEIVED-STAMP');
    // Scaled from 100 by 50 to 200 by 100, at 100, 100; then from 100 by 50 to 50 by 20, at 10, 10.
    expect(made.all).toContain('/Page Do\nq 2 0 0 2 100 100 cm /Mark1 Do Q\nq 0.5 0 0 0.4 10 10 cm /Mark2 Do Q');
    expect(made.all).not.toMatch(/sticky|stamp note|\/Annots/);
  });

  it('keeps a layer that is turned off turned off, and the rule of a group of layers', async () => {
    const file = handmade([
      '<< /Type /Catalog /Pages 2 0 R /OCProperties << /OCGs [6 0 R 7 0 R] /D << /OFF [6 0 R] >> >> >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 612 792] >>',
      '<< /Type /Page /Parent 2 0 R /Contents 4 0 R /Resources << /Properties << /L1 6 0 R /L2 8 0 R /L3 7 0 R >> >> >>',
      stream('', '/OC /L1 BDC 0 0 9 9 re f EMC /OC /L2 BDC 9 9 9 9 re f EMC'),
      'null',
      '<< /Type /OCG /Name (Hidden) >>',
      '<< /Type /OCG /Name (Shown) >>',
      '<< /Type /OCMD /OCGs [6 0 R] /P /AllOff >>',
    ]);
    const made = await buildPdf(lib, new Map([['a', await open(file)]]), pages('a', 0));
    const doc = await lib.PDFDocument.load(made, { updateMetadata: false });
    const setup = String(doc.context.lookup(doc.catalog!.get(lib.PDFName.of('OCProperties'))));
    expect(setup).toMatch(/\/OCGs \[ \d+ 0 R \]/);
    expect(setup).toMatch(/\/OFF \[ \d+ 0 R \]/);
    expect((await inside(made)).all).toContain('/P /AllOff');
  });

  it('follows names into parts that borrow the page’s lists', async () => {
    const file = handmade([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 612 792] >>',
      '<< /Type /Page /Parent 2 0 R /Contents 4 0 R /Resources << /XObject << /Outer 5 0 R /Inner 6 0 R /Other 7 0 R >> >> >>',
      stream('', '/Outer Do'),
      stream('/Type /XObject /Subtype /Form /BBox [0 0 9 9]', '/Inner Do'),
      stream('/Type /XObject /Subtype /Form /BBox [0 0 9 9]', '% INNER-PART'),
      stream('/Type /XObject /Subtype /Form /BBox [0 0 9 9]', '% OTHER-PART'),
    ]);
    const made = await inside(await buildPdf(lib, new Map([['a', await open(file)]]), pages('a', 0)));
    expect(made.all).toContain('INNER-PART');
    expect(made.all).not.toContain('OTHER-PART');
  });

  it('reads every name in a drawing', () => {
    expect([...namesIn(raw('/A Do/B#20C gs[/D]/E(x)/F<</G 1>>'))]).toEqual(['A', 'B C', 'D', 'E', 'F', 'G']);
  });
});

describe('a page that looks blank', () => {
  const [columns, rows] = [64, 200];
  /** Black and white dots, as a page of words would have them. */
  const dots = Uint8Array.from({ length: (columns / 8) * rows }, (_, i) => (i * 73) & 255);
  const white = new Uint8Array(dots.length);
  const reads = async (dict: string, data: Uint8Array, contents = '/Im1 Do'): Promise<boolean> => {
    const picture = stream(`/Type /XObject /Subtype /Image /Width ${columns} /Height ${rows} /BitsPerComponent 1 /ColorSpace /DeviceGray ${dict}`, String.fromCharCode(...data));
    const file = handmade(['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 612 792] >>', '<< /Type /Page /Parent 2 0 R /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>', stream('', contents), picture]);
    return (await open(file)).readsWhole(0);
  };
  const pack = async (data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const hurt = (data: Uint8Array, at: number): Uint8Array => data.map((b, i) => (i === at ? b ^ 0x55 : b));

  it('is one only when its picture can be read to the end', async () => {
    const flate = '/Filter /FlateDecode';
    const packed = await pack(dots);
    expect(await reads(flate, packed)).toBe(true);
    expect(await reads(flate, await pack(white))).toBe(true);
    // A line break counted as part of the data is no damage.
    expect(await reads(flate, Uint8Array.from([...packed, 13, 10]))).toBe(true);
    expect(await reads(flate, packed.slice(0, packed.length >> 1))).toBe(false);
    for (const at of [0, 5, packed.length >> 1, packed.length - 1]) expect(await reads(flate, hurt(packed, at)), String(at)).toBe(false);
  });
  it('is one only when its fax lines are all there', async () => {
    const fax = `/Filter /CCITTFaxDecode /DecodeParms << /K -1 /Columns ${columns} /Rows ${rows} >>`;
    const packed = writeGroup4(dots, columns, rows);
    expect(await reads(fax, packed)).toBe(true);
    expect(await reads(fax, writeGroup4(white, columns, rows))).toBe(true);
    expect(await reads(fax, packed.slice(0, packed.length >> 1))).toBe(false);
    expect(await reads(fax, writeGroup4(white, columns, rows / 2))).toBe(false);
  });
});

describe('files that are refused', () => {
  const refusal = async (bytes: Uint8Array): Promise<string> => {
    try {
      await open(bytes);
    } catch (error) {
      return (error as Error).message;
    }
    return 'opened';
  };
  const page = (contents: string, more: readonly string[] = [], entries = '') =>
    handmade(['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 612 792] >>', `<< /Type /Page /Parent 2 0 R /Contents 4 0 R ${entries} >>`, contents, ...more]);

  it('says a file is protected with a password', async () => {
    const file = handmade(['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [] /Count 0 >>', '<< /Filter /Standard /V 1 /R 2 /O (x) /U (x) /P -4 >>'], '/Encrypt 3 0 R');
    expect(await refusal(file)).toBe('intake.pdf is protected with a password, so it was not opened. Ask the sender for a copy with no password.');
  });

  it('says a file is damaged, and which page when it can', async () => {
    const whole = await sample([100, 100, 100]);
    expect(await refusal(whole.slice(0, whole.length >> 1))).toMatch(/^intake\.pdf could not be read as a PDF\. It may be damaged or cut short\./);
    expect(await refusal(raw('%PDF-1.4 and nothing else'))).toMatch(/could not be read as a PDF/);
    expect(await refusal(page(stream('/Filter /FlateDecode', 'this is not packed')))).toMatch(/^Page 1 of intake\.pdf is damaged/);
    expect(await refusal(page('null'))).toMatch(/^Page 1 of intake\.pdf is damaged/);
    expect(await refusal(page(stream('', '/Im1 Do'), [], '/Resources << /XObject << /Im1 99 0 R >> >>'))).toMatch(/^Page 1 of intake\.pdf is damaged/);
    expect(await refusal(handmade(['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [2 0 R] /Count 1 >>']))).toMatch(/could not be read/);
  });

  it('says a form has answers it cannot draw', async () => {
    const field = '<< /Type /Annot /Subtype /Widget /FT /Tx /V (typed) /Rect [10 10 60 30] >>';
    expect(await refusal(page(stream('', ''), [field], '/Annots [5 0 R]'))).toMatch(/^intake\.pdf is a form with answers this tool cannot draw\./);
    expect(await refusal(page(stream('', ''), [field.replace('(typed)', '()')], '/Annots [5 0 R]'))).toBe('opened');
  });

  it('flags a picture the screen cannot show', async () => {
    const picture = stream('/Type /XObject /Subtype /Image /Width 8 /Height 8 /Filter /JPXDecode', 'xxxx');
    const source = await open(page(stream('', '/Im1 Do'), [picture], '/Resources << /XObject << /Im1 5 0 R >> >>'));
    expect(source.facts[0]!.unseen).toBe(true);
  });
});

/** Kept so the type of a dictionary is checked where the tests read one. */
export type Read = PdfDict;
