// The pages as pictures on the screen. PDF.js, a library by Mozilla, reads each page in a worker of its own
// and draws it on a canvas. It draws for the eye only: what is saved is written by the other worker.
import PDFJS from '../../../vendor/pdfjs.min.js?url';
import PDFJS_WORKER from '../../../vendor/pdfjs.worker.min.js?url';

interface View {
  width: number;
  height: number;
}
/** What a page draws with, by name. A picture that could not be read is held as nothing, and a font as a line of text. */
interface Parts {
  has(name: string): boolean;
  get(name: string): unknown;
}
interface Page {
  rotate: number;
  objs: Parts;
  commonObjs: Parts;
  /** The library's own record of what it drew, kept until cleanup(). */
  _intentStates: Map<string, { operatorList?: { fnArray: number[]; argsArray: unknown[] } }>;
  getViewport(o: { scale: number; rotation?: number }): View;
  render(o: { canvasContext: CanvasRenderingContext2D; viewport: View }): { promise: Promise<void> };
  cleanup(): void;
}
interface Doc {
  numPages: number;
  getPage(n: number): Promise<Page>;
}
interface Loading {
  promise: Promise<Doc>;
  destroy(): Promise<void>;
}
interface PdfJs {
  /** The number of each kind of entry in the record of what was drawn. */
  OPS: Record<string, number>;
  PDFWorker: new (o: { port: Worker; verbosity: number }) => { promise: Promise<void> };
  getDocument(o: Record<string, unknown>): Loading;
}

/** What became of a page's parts. The library leaves out a picture or a font it cannot read and goes on without a word. */
interface Drawn {
  /** A picture or a font could not be read, so the page looks emptier than it is. */
  missing: boolean;
  /** A picture was drawn. */
  picture: boolean;
}

/** One open file, for drawing. */
export class Drawing {
  constructor(
    private readonly loading: Loading,
    private readonly doc: Doc,
    private readonly ops: Record<string, number>,
  ) {}
  get pages(): number {
    return this.doc.numPages;
  }
  /** Width and height in points as shown, and the turn the page has. */
  async shape(index: number): Promise<{ size: [number, number]; turn: number }> {
    const page = await this.doc.getPage(index + 1);
    const view = page.getViewport({ scale: 1 });
    return { size: [view.width, view.height], turn: page.rotate };
  }
  /** Draws a page to fit a box, in dots, with `turn` more degrees than its own. Gives back what became of its parts. */
  async draw(canvas: HTMLCanvasElement, index: number, turn: number, box: { width: number; height: number }): Promise<Drawn> {
    const page = await this.doc.getPage(index + 1);
    const rotation = (page.rotate + turn) % 360;
    const full = page.getViewport({ scale: 1, rotation });
    const viewport = page.getViewport({ scale: Math.min(box.width / full.width, box.height / full.height), rotation });
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('No canvas');
    await page.render({ canvasContext: context, viewport }).promise;
    const drawn = this.drawn(page);
    page.cleanup();
    return drawn;
  }
  /** A page drawn very small, one gray number for each dot, to hold against another drawing of it. */
  async small(index: number, turn: number): Promise<Uint8Array> {
    const canvas = document.createElement('canvas');
    await this.draw(canvas, index, turn, SMALL);
    const { data } = canvas.getContext('2d', { alpha: false })!.getImageData(0, 0, canvas.width, canvas.height);
    canvas.width = 0;
    return Uint8Array.from({ length: data.length / 4 }, (_, i) => (data[i * 4]! + data[i * 4 + 1]! + data[i * 4 + 2]!) / 3);
  }
  private drawn(page: Page): Drawn {
    const lists = [...page._intentStates.values()].flatMap((state) => state.operatorList ?? []);
    const names = lists.flatMap((list) => list.fnArray.flatMap((entry, i) => (entry === this.ops['dependency'] ? (list.argsArray[i] as string[]) : [])));
    const paints = new Set(Object.entries(this.ops).flatMap(([name, entry]) => (/^paint.*Image/.test(name) ? [entry] : [])));
    const missing = (name: string): boolean => {
      const parts = name.startsWith('g_') ? page.commonObjs : page.objs;
      const part = parts.has(name) ? parts.get(name) : undefined;
      return !part || typeof part === 'string';
    };
    return { missing: lists.length === 0 || names.some(missing), picture: lists.some((list) => list.fnArray.some((entry) => paints.has(entry))) };
  }
  close(): Promise<void> {
    return this.loading.destroy();
  }
}

export class Pictures {
  private constructor(
    private readonly pdfjs: PdfJs,
    private readonly port: Worker,
    private readonly worker: object,
  ) {}
  /** Loads the library and starts its worker. Everything it will ever ask for has arrived when this ends. */
  static async start(): Promise<Pictures> {
    const pdfjs = (await import(/* @vite-ignore */ PDFJS)) as PdfJs;
    const port = new Worker(PDFJS_WORKER, { type: 'module' });
    const worker = new pdfjs.PDFWorker({ port, verbosity: 0 });
    await worker.promise;
    return new Pictures(pdfjs, port, worker);
  }
  /** Ends the worker, with everything it holds. */
  stop(): void {
    this.port.terminate();
  }
  /** Opens a PDF. The bytes are handed to the worker and are not this script's to use afterwards. */
  async open(bytes: Uint8Array): Promise<Drawing> {
    const loading = this.pdfjs.getDocument({
      data: bytes,
      worker: this.worker,
      // The page allows no script made from text, no font from an address and no request, so none is tried.
      isEvalSupported: false,
      useSystemFonts: true,
      useWorkerFetch: false,
      disableAutoFetch: true,
      disableRange: true,
      disableStream: true,
      verbosity: 0,
    });
    try {
      return new Drawing(loading, await loading.promise, this.pdfjs.OPS);
    } catch (error) {
      await loading.destroy().catch(() => {});
      throw error;
    }
  }
}

/** The room for a page drawn to be compared, in dots. */
const SMALL = { width: 60, height: 80 };

/**
 * Whether two small drawings are of the same page. One library draws both at one size, so they come out alike to
 * within a shade of gray; two pages of one form with another name on each do not.
 */
export function looksSame(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((dot, i) => Math.abs(dot - b[i]!) <= 8);
}

/** The share of a page's top that a fax machine prints its own line on. */
const TOP = 0.055;

/**
 * Whether a drawn page looks blank: nothing darker than a very pale gray on it, but for a few specks and the
 * line a fax machine prints along the top. It is a guess to help a person look, so it leans toward "not blank".
 */
export function looksBlank(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) return false;
  const from = Math.ceil(canvas.height * TOP);
  const { data } = context.getImageData(0, from, canvas.width, canvas.height - from);
  let marks = 0;
  for (let i = 0; i < data.length; i += 4) if (Math.min(data[i]!, data[i + 1]!, data[i + 2]!) < 232 && ++marks > 4) return false;
  return true;
}

/** Work that waits its turn: what the person is looking at first, two pages at a time. */
export class Queue {
  private waiting: { rank: number; key: string; run: () => Promise<void> }[] = [];
  private running = 0;
  /** Adds work under a key. Work waiting under the same key is replaced. */
  add(rank: number, key: string, run: () => Promise<void>): void {
    this.drop(key);
    const at = this.waiting.findIndex((job) => job.rank > rank);
    this.waiting.splice(at < 0 ? this.waiting.length : at, 0, { rank, key, run });
    this.next();
  }
  drop(key: string): void {
    this.waiting = this.waiting.filter((job) => job.key !== key);
  }
  clear(): void {
    this.waiting = [];
  }
  private next(): void {
    while (this.running < 2) {
      const job = this.waiting.shift();
      if (!job) return;
      this.running++;
      void job
        .run()
        .catch(() => {})
        .then(() => {
          this.running--;
          this.next();
        });
    }
  }
}
