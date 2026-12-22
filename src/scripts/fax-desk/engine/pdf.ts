/**
 * PDF pages out of one file and into another.
 *
 * A saved file holds its own pages and what they draw with, and nothing else of the file they came from.
 * That is not what a plain copy of a page gives. Many programs list every picture of a document beside
 * every page, and links and form fields point at other pages, so a plain copy of one patient's page can
 * carry another patient's page along, out of sight. So a page is copied here piece by piece: its size,
 * its turn, what it draws, and only those fonts and pictures its drawing names. Nothing that points at
 * another page is followed. Stamps, signatures and typed answers are drawn onto the page itself.
 *
 * Pure functions over bytes: nothing here touches the page, the network or any storage.
 */
import { readFax } from './ccitt';
import type { PdfArray, PdfContext, PdfDict, PdfDocument, PdfLib, PdfObject, PdfRawStream, PdfRef } from './pdf-lib';
import { DeskProblem } from './problem';

/** What the desk is told about one page of an open file. */
export interface PageFacts {
  /** Width and height in points as the page is shown, its own turn included. */
  size: [number, number];
  /** The page's own turn, in degrees clockwise. */
  turn: number;
  /** The page holds something the screen cannot show: a picture in JPEG 2000, or one found to be missing when it was drawn. */
  unseen: boolean;
  /** The page draws a picture. */
  picture: boolean;
  /** The pictures and drawings this page shares with another page, by number. All of each goes wherever this page goes. */
  shared: number[];
  /** The page has a comment that the screen may show and a saved file leaves behind. */
  comment: boolean;
}

/** Something a person should know about a file that opened. */
export interface FileNote {
  /** The page it is about, counted from 1, or 0 for the whole file. */
  page: number;
  say: string;
}

export interface WantedPage {
  file: string;
  /** Counted from 0. */
  index: number;
  /** Degrees clockwise to add to the page's own turn. */
  turn: number;
}

const quarter = (degrees: number): number => (((Math.round(degrees / 90) * 90) % 360) + 360) % 360;

/** The lists of a page's resources that its drawing names things from. */
const LISTS = ['ExtGState', 'ColorSpace', 'Pattern', 'Shading', 'XObject', 'Font', 'Properties'] as const;
/** Colors that apply without being named. */
const UNNAMED = new Set(['DefaultGray', 'DefaultRGB', 'DefaultCMYK']);
/** Entries that are about the document, or point back into it. They are left out of what is copied. */
const LEFT_OUT = new Set(['Metadata', 'PieceInfo', 'StructParent', 'StructParents', 'OPI', 'Alternates', 'LastModified', 'Ref', 'Parent', 'P', 'Dest', 'A', 'AA', 'AF', 'B', 'Thumb', 'Measure', 'PtData', 'ID', 'Popup', 'IRT']);
/** The filters pdf-lib can undo. A page's drawing is always in one of these, or in none. */
const OPENED = new Set(['FlateDecode', 'LZWDecode', 'ASCII85Decode', 'ASCIIHexDecode', 'RunLengthDecode']);

const damagedPage = (label: string, page: number) =>
  new DeskProblem(`Page ${page} of ${label} is damaged, so the file was not opened. Ask the sender to send it again.`, 'damaged');
const damagedFile = (label: string) => new DeskProblem(`${label} could not be read as a PDF. It may be damaged or cut short. Ask the sender to send it again.`, 'damaged');

const HEX = /#([0-9a-fA-F]{2})/g;
const plainName = (name: string): string => name.replace(HEX, (_, two: string) => String.fromCharCode(parseInt(two, 16)));

/** 1 for each byte that ends a name in a PDF. */
const ENDS_NAME = new Uint8Array(256);
for (const c of [0, 9, 10, 12, 13, 32, 37, 40, 41, 47, 60, 62, 91, 93, 123, 125]) ENDS_NAME[c] = 1;

/** Every name in a page's drawing. It may find more names than are used, never fewer. */
export function namesIn(bytes: Uint8Array): Set<string> {
  const found = new Set<string>();
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] !== 0x2f) continue;
    let end = i + 1;
    while (end < bytes.length && end - i < 256 && !ENDS_NAME[bytes[end]!]) end++;
    if (end > i + 1) found.add(plainName(String.fromCharCode(...bytes.subarray(i + 1, end))));
    i = end - 1;
  }
  return found;
}

/** One page's own parts, found once when its file is opened. */
interface Leaf {
  dict: PdfDict;
  media: [number, number, number, number];
  crop: [number, number, number, number] | null;
  turn: number;
  unit: number;
  resources: PdfDict | undefined;
  /** The page's content streams, in order. */
  contents: PdfRawStream[];
  used: Set<string>;
  /** Stamps and typed answers to draw onto the page: the drawing, and where it goes. */
  marks: { form: PdfObject; at: [number, number, number, number, number, number] }[];
}

/** Unpacks Flate data with the browser's own reader, which checks it to the end. Null when it does not hold up. */
async function inflated(data: Uint8Array): Promise<Uint8Array | null> {
  // Some programs count the line break after the data as part of it.
  let end = data.length;
  while (end > 0 && end > data.length - 2 && (data[end - 1] === 10 || data[end - 1] === 13)) end--;
  for (const part of end < data.length ? [data, data.subarray(0, end)] : [data]) {
    try {
      const unpack = new DecompressionStream('deflate');
      const writer = unpack.writable.getWriter();
      // A fault in the data comes out at the reading end.
      void writer.write(part as Uint8Array<ArrayBuffer>).then(() => writer.close()).catch(() => {});
      return new Uint8Array(await new Response(unpack.readable).arrayBuffer());
    } catch {
      // Tried once more without the line break.
    }
  }
  return null;
}

export class SourcePdf {
  private readonly context: PdfContext;
  private readonly leaves: Leaf[] = [];
  /** The pages that draw each picture or drawing. */
  private readonly drawnBy = new Map<PdfRawStream, Set<Leaf>>();
  readonly facts: PageFacts[] = [];
  readonly notes: FileNote[] = [];
  /** The layers the file turns off. */
  private readonly hiddenLayers = new Set<PdfObject>();
  private layersStartOff = false;
  private readonly shownLayers = new Set<PdfObject>();

  private constructor(
    private readonly lib: PdfLib,
    doc: PdfDocument,
    private readonly label: string,
  ) {
    this.context = doc.context;
  }

  static async open(lib: PdfLib, bytes: Uint8Array, label = 'This file'): Promise<SourcePdf> {
    let doc: PdfDocument;
    try {
      doc = await lib.PDFDocument.load(bytes, { updateMetadata: false, parseSpeed: Infinity, throwOnInvalidObject: false });
    } catch (error) {
      const said = error instanceof Error ? `${error.name} ${error.message}` : String(error);
      if (/encrypt/i.test(said)) throw new DeskProblem(`${label} is protected with a password, so it was not opened. Ask the sender for a copy with no password.`, 'locked');
      throw damagedFile(label);
    }
    const source = new SourcePdf(lib, doc, label);
    try {
      source.read(doc);
    } catch (error) {
      if (error instanceof DeskProblem) throw error;
      throw damagedFile(label);
    }
    return source;
  }

  get pages(): number {
    return this.leaves.length;
  }

  // ---- Looking things up ----------------------------------------------------------------------------

  private name(text: string) {
    return this.lib.PDFName.of(text);
  }
  private at(value: PdfObject | undefined): PdfObject | undefined {
    const found = value === undefined ? undefined : this.context.lookup(value);
    return found === this.lib.PDFNull ? undefined : found;
  }
  private get(dict: PdfDict, key: string): PdfObject | undefined {
    return this.at(dict.get(this.name(key)));
  }
  private dict(value: PdfObject | undefined): PdfDict | undefined {
    const found = this.at(value);
    return found instanceof this.lib.PDFDict ? found : undefined;
  }
  private stream(value: PdfObject | undefined): PdfRawStream | undefined {
    const found = this.at(value);
    return found instanceof this.lib.PDFRawStream ? found : undefined;
  }
  private list(value: PdfObject | undefined): PdfObject[] | undefined {
    const found = this.at(value);
    return found instanceof this.lib.PDFArray ? found.asArray() : undefined;
  }
  private number(value: PdfObject | undefined): number | undefined {
    const found = this.at(value);
    return found instanceof this.lib.PDFNumber ? found.asNumber() : undefined;
  }
  private word(value: PdfObject | undefined): string | undefined {
    const found = this.at(value);
    return found instanceof this.lib.PDFName ? plainName(found.asString().slice(1)) : undefined;
  }
  private yes(value: PdfObject | undefined): boolean {
    const found = this.at(value);
    return found instanceof this.lib.PDFBool && found.asBoolean();
  }
  private numbers(value: PdfObject | undefined, count: number): number[] | undefined {
    const items = this.list(value)?.map((item) => this.number(item));
    if (!items || items.length !== count || items.some((n) => n === undefined || !Number.isFinite(n))) return undefined;
    return items as number[];
  }
  /** Four numbers of a box, lower left corner first. */
  private box(value: PdfObject | undefined): [number, number, number, number] | undefined {
    const n = this.numbers(value, 4);
    if (!n) return undefined;
    const box: [number, number, number, number] = [Math.min(n[0]!, n[2]!), Math.min(n[1]!, n[3]!), Math.max(n[0]!, n[2]!), Math.max(n[1]!, n[3]!)];
    return box[2] - box[0] > 0 && box[3] - box[1] > 0 ? box : undefined;
  }
  /** A page's entry, or the one its branch of the page tree gives it. */
  private inherited(dict: PdfDict, key: string): PdfObject | undefined {
    let from: PdfDict | undefined = dict;
    for (let i = 0; from && i < 64; i++) {
      const value = this.get(from, key);
      if (value !== undefined) return value;
      from = this.dict(from.get(this.name('Parent')));
    }
    return undefined;
  }

  private filters(stream: PdfRawStream): string[] {
    const filter = this.get(stream.dict, 'Filter');
    if (filter === undefined) return [];
    const names = filter instanceof this.lib.PDFArray ? filter.asArray().map((f) => this.word(f)) : [this.word(filter)];
    return names.map((n) => n ?? '?');
  }
  /** What a stream holds, unpacked. Throws when it cannot be read in full. */
  private open(stream: PdfRawStream): Uint8Array {
    const filters = this.filters(stream);
    if (filters.length === 0) return stream.contents;
    if (filters.some((f) => !OPENED.has(f))) throw new Error('filter');
    const parms = this.get(stream.dict, 'DecodeParms');
    const each = parms instanceof this.lib.PDFArray ? parms.asArray() : parms ? [parms] : [];
    if (each.some((p) => (this.number(this.dict(p)?.get(this.name('Predictor'))) ?? 1) > 1)) throw new Error('predictor');
    return this.lib.decodePDFRawStream(stream).decode();
  }

  // ---- Reading the file -----------------------------------------------------------------------------

  private read(doc: PdfDocument): void {
    const catalog = this.dict(doc.catalog);
    if (!catalog) throw damagedFile(this.label);
    if (this.yes(catalog.get(this.name('NeedsRendering')))) throw this.formProblem();
    this.readLayers(catalog);

    // The page tree, first page first. A branch may stand in it once; a page may stand in it more than once.
    const root = this.dict(catalog.get(this.name('Pages')));
    if (!root) throw damagedFile(this.label);
    const seen = new Set<PdfObject>();
    const walk = [root];
    while (walk.length > 0) {
      const node = walk.pop()!;
      const kids = this.list(node.get(this.name('Kids')));
      if (!kids) {
        this.readPage(node);
        continue;
      }
      if (seen.has(node)) throw damagedFile(this.label);
      seen.add(node);
      for (let i = kids.length - 1; i >= 0; i--) {
        const kid = this.dict(kids[i]);
        if (!kid) throw damagedFile(this.label);
        walk.push(kid);
      }
    }
    if (this.leaves.length === 0) throw new DeskProblem(`${this.label} has no pages in it.`, 'damaged');

    let shared = 0;
    for (const by of this.drawnBy.values()) {
      if (new Set([...by].map((leaf) => leaf.dict)).size < 2) continue;
      shared++;
      this.leaves.forEach((leaf, i) => by.has(leaf) && this.facts[i]!.shared.push(shared));
    }
  }

  private formProblem(): DeskProblem {
    return new DeskProblem(`${this.label} is a form with answers this tool cannot draw. Open it in your PDF program, print it to a new PDF, and use that one here.`, 'form');
  }

  private readLayers(catalog: PdfDict): void {
    const setup = this.dict(this.dict(catalog.get(this.name('OCProperties')))?.get(this.name('D')));
    if (!setup) return;
    this.layersStartOff = this.word(setup.get(this.name('BaseState'))) === 'OFF';
    for (const layer of this.list(setup.get(this.name('OFF'))) ?? []) this.hiddenLayers.add(layer);
    for (const layer of this.list(setup.get(this.name('ON'))) ?? []) this.shownLayers.add(layer);
  }

  private readPage(dict: PdfDict): void {
    const page = this.leaves.length + 1;
    const media = this.box(this.inherited(dict, 'MediaBox')) ?? [0, 0, 612, 792];
    const asked = this.box(this.inherited(dict, 'CropBox'));
    let crop: Leaf['crop'] = null;
    if (asked) {
      const cut: [number, number, number, number] = [Math.max(asked[0], media[0]), Math.max(asked[1], media[1]), Math.min(asked[2], media[2]), Math.min(asked[3], media[3])];
      if (cut[2] > cut[0] && cut[3] > cut[1]) crop = cut;
    }
    const turn = quarter(this.number(this.inherited(dict, 'Rotate')) ?? 0);
    const unit = this.number(dict.get(this.name('UserUnit'))) ?? 1;
    const resources = this.dict(this.inherited(dict, 'Resources'));

    const contents: PdfRawStream[] = [];
    const held = dict.get(this.name('Contents'));
    if (held !== undefined) {
      const parts = this.list(held) ?? [held];
      for (const part of parts) {
        const stream = this.stream(part);
        if (!stream) throw damagedPage(this.label, page);
        contents.push(stream);
      }
    }
    let used: Set<string>;
    try {
      used = this.used(resources, contents);
    } catch {
      throw damagedPage(this.label, page);
    }
    const leaf: Leaf = { dict, media, crop, turn, unit, resources, contents, used, marks: [] };
    const comment = this.readMarks(leaf, page);
    const { unseen, picture } = this.check(leaf, page);
    this.leaves.push(leaf);
    const [x0, y0, x1, y1] = crop ?? media;
    const [w, h] = [(x1 - x0) * unit, (y1 - y0) * unit];
    this.facts.push({ size: turn % 180 === 0 ? [w, h] : [h, w], turn, unseen, picture, shared: [], comment });
  }

  /** Every name a page's drawing uses, and those of the parts inside it that borrow the page's lists. */
  private used(resources: PdfDict | undefined, contents: readonly PdfRawStream[]): Set<string> {
    const used = new Set<string>();
    for (const stream of contents) for (const n of namesIn(this.open(stream))) used.add(n);
    if (!resources) return used;
    const seen = new Set<PdfRawStream>();
    for (let grew = true; grew; ) {
      grew = false;
      for (const list of LISTS) {
        const from = this.dict(resources.get(this.name(list)));
        for (const [key, value] of from?.entries() ?? []) {
          if (!used.has(plainName(key.asString().slice(1)))) continue;
          for (const part of this.borrowers(value)) {
            if (seen.has(part)) continue;
            seen.add(part);
            for (const n of namesIn(this.open(part))) {
              if (used.has(n)) continue;
              used.add(n);
              grew = true;
            }
          }
        }
      }
    }
    return used;
  }

  /** The drawings inside a resource that have no lists of their own and use the page's. */
  private borrowers(value: PdfObject): PdfRawStream[] {
    const found = this.at(value);
    if (found instanceof this.lib.PDFRawStream) {
      const draws = this.word(found.dict.get(this.name('Subtype'))) === 'Form' || this.number(found.dict.get(this.name('PatternType'))) === 1;
      return draws && !this.dict(found.dict.get(this.name('Resources'))) ? [found] : [];
    }
    if (!(found instanceof this.lib.PDFDict)) return [];
    const mask = this.dict(found.get(this.name('SMask')))?.get(this.name('G'));
    if (mask) return this.borrowers(mask);
    if (this.word(found.get(this.name('Subtype'))) === 'Type3' && !this.dict(found.get(this.name('Resources')))) {
      const glyphs = this.dict(found.get(this.name('CharProcs')))?.entries() ?? [];
      return glyphs.map(([, glyph]) => this.stream(glyph)).filter((s) => s !== undefined);
    }
    return [];
  }

  /** Stamps, signatures and typed answers, which a PDF keeps beside the page and not in its drawing. Says whether a comment is left behind. */
  private readMarks(leaf: Leaf, page: number): boolean {
    let left = false;
    for (const item of this.list(leaf.dict.get(this.name('Annots'))) ?? []) {
      const mark = this.dict(item);
      if (!mark) continue;
      const kind = this.word(mark.get(this.name('Subtype')));
      const flags = this.number(mark.get(this.name('F'))) ?? 0;
      if (kind === 'Popup' || flags & 2 || flags & 32) continue;
      // A sticky note's own drawing is only an icon, and its words would stay behind.
      if (kind === 'Text') {
        left = true;
        continue;
      }
      let drawing = this.at(this.dict(mark.get(this.name('AP')))?.get(this.name('N')));
      if (drawing instanceof this.lib.PDFDict) drawing = this.at(drawing.get(this.name(this.word(mark.get(this.name('AS'))) ?? 'Off')));
      const rect = this.box(mark.get(this.name('Rect')));
      if (!(drawing instanceof this.lib.PDFRawStream) || !rect) {
        if (kind === 'Widget' && this.answered(mark)) throw this.formProblem();
        if (kind === 'FreeText') throw this.formProblem();
        if (kind !== 'Widget' && kind !== 'Link') left = true;
        continue;
      }
      if (kind === 'Link') continue;
      const box = this.box(drawing.dict.get(this.name('BBox')));
      if (!box) continue;
      const m = this.numbers(drawing.dict.get(this.name('Matrix')), 6) ?? [1, 0, 0, 1, 0, 0];
      const corners = [
        [box[0], box[1]],
        [box[2], box[1]],
        [box[0], box[3]],
        [box[2], box[3]],
      ].map(([x, y]) => [m[0]! * x! + m[2]! * y! + m[4]!, m[1]! * x! + m[3]! * y! + m[5]!]);
      const xs = corners.map((c) => c[0]!);
      const ys = corners.map((c) => c[1]!);
      const [bx, by] = [Math.min(...xs), Math.min(...ys)];
      const [bw, bh] = [Math.max(...xs) - bx, Math.max(...ys) - by];
      if (!(bw > 0) || !(bh > 0)) continue;
      const sx = (rect[2] - rect[0]) / bw;
      const sy = (rect[3] - rect[1]) / bh;
      const form = drawing;
      try {
        this.used(this.dict(form.dict.get(this.name('Resources'))), [form]);
      } catch {
        throw damagedPage(this.label, page);
      }
      leaf.marks.push({ form, at: [sx, 0, 0, sy, rect[0] - bx * sx, rect[1] - by * sy] });
    }
    if (left) this.notes.push({ page, say: `Page ${page} has a comment or a mark that is not part of the page itself. It will not be in the files you save.` });
    return left;
  }

  /** Whether a form field holds typed words. */
  private answered(field: PdfDict): boolean {
    const kind = this.word(this.inherited(field, 'FT'));
    if (kind !== 'Tx' && kind !== 'Ch') return false;
    const value = this.inherited(field, 'V');
    if (value === undefined) return false;
    if (value instanceof this.lib.PDFArray) return value.asArray().length > 0;
    return !/^(\(\s*\)|<\s*(FEFF)?\s*>)$/i.test(String(value));
  }

  /** Stops on a page whose fonts or pictures are not in the file. Notes what it draws, and says whether it holds a picture and one in JPEG 2000. */
  private check(leaf: Leaf, page: number): { unseen: boolean; picture: boolean } {
    let unseen = false;
    const seen = new Set<PdfRawStream>();
    const look = (resources: PdfDict | undefined, used: Set<string>, depth: number): void => {
      if (!resources || depth > 12) return;
      for (const list of ['XObject', 'Font'] as const) {
        for (const [key, value] of this.dict(resources.get(this.name(list)))?.entries() ?? []) {
          if (!used.has(plainName(key.asString().slice(1)))) continue;
          const found = this.at(value);
          if (list === 'Font' ? !(found instanceof this.lib.PDFDict) : !(found instanceof this.lib.PDFRawStream)) throw damagedPage(this.label, page);
          if (!(found instanceof this.lib.PDFRawStream) || seen.has(found)) continue;
          seen.add(found);
          if (this.filters(found).includes('JPXDecode')) unseen = true;
          const inner = this.dict(found.dict.get(this.name('Resources')));
          if (this.word(found.dict.get(this.name('Subtype'))) === 'Form' && inner) {
            let names: Set<string>;
            try {
              names = this.used(inner, [found]);
            } catch {
              throw damagedPage(this.label, page);
            }
            look(inner, names, depth + 1);
          }
        }
      }
    };
    look(leaf.resources, leaf.used, 0);
    // Two pages can also have one drawing between them, each showing its own part. A few bytes that only open or close one do not count.
    for (const part of [...seen, ...leaf.contents.filter((stream) => stream.contents.length > 60)]) {
      const by = this.drawnBy.get(part);
      if (by) by.add(leaf);
      else this.drawnBy.set(part, new Set([leaf]));
    }
    return { unseen, picture: [...seen].some((part) => this.word(part.dict.get(this.name('Subtype'))) === 'Image') };
  }

  /**
   * Whether all of a page's drawing and pictures can be read to the end. It is asked about a page that looks blank:
   * where the data of a picture breaks off, the screen leaves white and says nothing.
   */
  async readsWhole(index: number): Promise<boolean> {
    const leaf = this.leaves[index];
    if (!leaf) return false;
    const parts = new Set(leaf.contents);
    for (const [part, by] of this.drawnBy) if (by.has(leaf)) parts.add(part);
    for (const part of parts) {
      for (const mask of ['SMask', 'Mask']) {
        const stream = this.stream(part.dict.get(this.name(mask)));
        if (stream) parts.add(stream);
      }
      if (!(await this.reads(part))) return false;
    }
    return true;
  }
  private async reads(part: PdfRawStream): Promise<boolean> {
    let data: Uint8Array | null = part.contents;
    const held = this.get(part.dict, 'DecodeParms');
    const parms = held instanceof this.lib.PDFArray ? held.asArray() : [held];
    for (const [i, filter] of this.filters(part).entries()) {
      if (filter === 'FlateDecode' || filter === 'Fl') {
        data = await inflated(data);
        if (!data) return false;
      } else if (filter === 'CCITTFaxDecode' || filter === 'CCF') {
        const how = this.dict(parms[i]);
        const k = this.number(how?.get(this.name('K'))) ?? 0;
        const plain = k === 0 && this.yes(how?.get(this.name('EncodedByteAlign'))) && !this.yes(how?.get(this.name('EndOfLine')));
        const fax = readFax(data, {
          columns: this.number(how?.get(this.name('Columns'))) ?? 1728,
          rows: this.number(part.dict.get(this.name('Height'))) ?? 0,
          group: k < 0 ? 4 : plain ? 2 : 3,
          twoWay: k > 0,
        });
        return fax.bad === 0 && fax.missing === 0;
      } else {
        // The other kinds of picture are either drawn or reported by the library that draws the screen.
        return true;
      }
    }
    return true;
  }

  // ---- Copying --------------------------------------------------------------------------------------

  /** Copies pages of this file into `out`. One copier is used for a whole file, so what pages share is copied once. */
  copier(out: PdfContext): PageCopier {
    const { lib } = this;
    const placed = new Map<PdfObject, PdfRef>();
    const waiting: [PdfRef, PdfObject][] = [];
    const layers: { ref: PdfRef; off: boolean }[] = [];

    const isPlace = (value: PdfObject): boolean => {
      const type = value instanceof lib.PDFDict ? this.word(value.get(this.name('Type'))) : undefined;
      return type === 'Page' || type === 'Pages' || type === 'Catalog';
    };
    const refer = (ref: PdfRef): PdfObject => {
      const known = placed.get(ref);
      if (known) return known;
      const target = this.at(ref);
      if (target === undefined || target instanceof lib.PDFInvalidObject || isPlace(target)) return lib.PDFNull;
      const made = out.nextRef();
      placed.set(ref, made);
      waiting.push([made, target]);
      if (target instanceof lib.PDFDict && this.word(target.get(this.name('Type'))) === 'OCG') {
        layers.push({ ref: made, off: this.layersStartOff ? !this.shownLayers.has(ref) : this.hiddenLayers.has(ref) });
      }
      return made;
    };
    const copy = (value: PdfObject): PdfObject => {
      if (value instanceof lib.PDFRef) return refer(value);
      if (value instanceof lib.PDFRawStream) return copyStream(value);
      if (value instanceof lib.PDFDict) return isPlace(value) ? lib.PDFNull : copyDict(value);
      if (value instanceof lib.PDFArray) {
        const made = lib.PDFArray.withContext(out);
        for (const item of value.asArray()) made.push(copy(item));
        return made;
      }
      return value;
    };
    const copyDict = (value: PdfDict): PdfDict => {
      const made = lib.PDFDict.withContext(out);
      // A list of glyphs or colors may have an entry called A or B, so entries are left out of typed parts only.
      const typed = value.has(this.name('Type')) || value.has(this.name('Subtype')) || value.has(this.name('PatternType'));
      // In a group of layers, P says which of them must be on for the group to show.
      const layered = this.word(value.get(this.name('Type'))) === 'OCMD';
      for (const [key, item] of value.entries()) {
        const name = key.asString().slice(1);
        if (typed && LEFT_OUT.has(name) && !(name === 'P' && layered)) continue;
        if (name === 'Resources') continue;
        made.set(key, copy(item));
      }
      // A font drawn from small pictures has lists of its own.
      const own = this.dict(value.get(this.name('Resources')));
      if (own) {
        const glyphs = (this.dict(value.get(this.name('CharProcs')))?.entries() ?? []).map(([, g]) => this.stream(g)).filter((s) => s !== undefined);
        made.set(this.name('Resources'), prune(own, this.used(own, glyphs)));
      }
      return made;
    };
    const copyStream = (value: PdfRawStream): PdfRawStream => {
      const made = lib.PDFDict.withContext(out);
      const inner = this.dict(value.dict.get(this.name('Resources')));
      for (const [key, item] of value.dict.entries()) {
        const name = key.asString().slice(1);
        if (LEFT_OUT.has(name) || name === 'Resources' || name === 'Length') continue;
        made.set(key, copy(item));
      }
      if (inner) made.set(this.name('Resources'), prune(inner, this.used(inner, [value])));
      return lib.PDFRawStream.of(made, value.contents);
    };
    /** A page's lists with only the entries its drawing names. */
    const prune = (resources: PdfDict, used: Set<string>): PdfDict => {
      const made = lib.PDFDict.withContext(out);
      for (const list of LISTS) {
        const from = this.dict(resources.get(this.name(list)));
        if (!from) continue;
        const kept = lib.PDFDict.withContext(out);
        let any = false;
        for (const [key, value] of from.entries()) {
          const name = plainName(key.asString().slice(1));
          if (!used.has(name) && !(list === 'ColorSpace' && UNNAMED.has(name))) continue;
          kept.set(key, copy(value));
          any = true;
        }
        if (any) made.set(this.name(list), kept);
      }
      return made;
    };
    const settle = (): void => {
      for (let next = waiting.pop(); next; next = waiting.pop()) out.assign(next[0], copy(next[1]));
    };
    const place = (stream: PdfRawStream): PdfRef => {
      const known = placed.get(stream);
      if (known) return known;
      const ref = out.register(copyStream(stream));
      placed.set(stream, ref);
      return ref;
    };

    return {
      layers,
      page: (index, turn, node) => {
        const leaf = this.leaves[index];
        if (!leaf) throw new Error('No such page');
        for (const [key] of node.entries()) if (!['Type', 'Parent'].includes(key.asString().slice(1))) node.delete(key);
        node.set(this.name('MediaBox'), out.obj(leaf.media));
        if (leaf.crop) node.set(this.name('CropBox'), out.obj(leaf.crop));
        const turned = quarter(leaf.turn + turn);
        if (turned) node.set(this.name('Rotate'), out.obj(turned));
        if (leaf.unit !== 1) node.set(this.name('UserUnit'), out.obj(leaf.unit));
        const group = this.dict(leaf.dict.get(this.name('Group')));
        if (group) node.set(this.name('Group'), copyDict(group));
        const resources = leaf.resources ? prune(leaf.resources, leaf.used) : lib.PDFDict.withContext(out);
        if (leaf.marks.length === 0) {
          node.set(this.name('Resources'), resources);
          if (leaf.contents.length > 0) node.set(this.name('Contents'), out.obj(leaf.contents.map(place)));
        } else {
          // The page's own drawing goes in as one part, so whatever state it ends in cannot shift the marks over it.
          const parts = leaf.contents.map((s) => this.open(s));
          const whole = new Uint8Array(parts.reduce((n, p) => n + p.length + 1, 0));
          let at = 0;
          for (const part of parts) {
            whole.set(part, at);
            whole[at + part.length] = 10;
            at += part.length + 1;
          }
          const own = out.flateStream(whole, { Type: 'XObject', Subtype: 'Form', BBox: leaf.media });
          own.dict.set(this.name('Resources'), resources);
          const drawn = lib.PDFDict.withContext(out);
          drawn.set(this.name('Page'), out.register(own));
          let say = '/Page Do\n';
          leaf.marks.forEach((mark, i) => {
            drawn.set(this.name(`Mark${i + 1}`), place(mark.form as PdfRawStream));
            say += `q ${mark.at.map((n) => Number(n.toFixed(5))).join(' ')} cm /Mark${i + 1} Do Q\n`;
          });
          const lists = lib.PDFDict.withContext(out);
          lists.set(this.name('XObject'), drawn);
          node.set(this.name('Resources'), lists);
          node.set(this.name('Contents'), out.register(out.flateStream(say)));
        }
        settle();
      },
    };
  }
}

export interface PageCopier {
  /** The layers copied so far, and whether each is turned off. */
  readonly layers: readonly { ref: PdfRef; off: boolean }[];
  /** Fills `node`, a page of the new file, with a page of this one, turned by `turn` more degrees. */
  page(index: number, turn: number, node: PdfDict): void;
}

/** One new PDF holding the pages asked for, in order. It carries no title, author, program name or date. */
export async function buildPdf(lib: PdfLib, sources: ReadonlyMap<string, SourcePdf>, pages: readonly WantedPage[], step: () => void = () => {}): Promise<Uint8Array> {
  if (pages.length === 0) throw new Error('A file needs a page');
  const doc = await lib.PDFDocument.create({ updateMetadata: false });
  const copiers = new Map<string, PageCopier>();
  for (const want of pages) {
    const source = sources.get(want.file);
    if (!source) throw new Error('A page of a file that is not open');
    let copier = copiers.get(want.file);
    if (!copier) copiers.set(want.file, (copier = source.copier(doc.context)));
    copier.page(want.index, want.turn, doc.addPage([612, 792]).node);
    step();
  }
  const layers = [...copiers.values()].flatMap((c) => c.layers);
  if (layers.length > 0 && doc.catalog) {
    const list = (items: typeof layers): PdfArray => {
      const made = lib.PDFArray.withContext(doc.context);
      for (const item of items) made.push(item.ref);
      return made;
    };
    const setup = lib.PDFDict.withContext(doc.context);
    setup.set(lib.PDFName.of('OFF'), list(layers.filter((l) => l.off)));
    const all = lib.PDFDict.withContext(doc.context);
    all.set(lib.PDFName.of('OCGs'), list(layers));
    all.set(lib.PDFName.of('D'), setup);
    doc.catalog.set(lib.PDFName.of('OCProperties'), all);
  }
  return doc.save({ objectsPerTick: Infinity });
}
