// The Fax Desk worker: it reads the files a person opens and writes the ones they save. It runs beside the
// page, from this site's own files, and like the page it can open no connection. What it holds is let go
// when the page says the desk is cleared.
import PDF_LIB from '../../../vendor/pdf-lib.min.js?url';
import { SourcePdf, buildPdf } from './engine/pdf';
import type { PdfLib } from './engine/pdf-lib';
import { DeskProblem } from './engine/problem';
import { sampleFax } from './engine/sample';
import { passesOwnTest } from './engine/selftest';
import { tiffToPdf } from './engine/tiff';
import { zip } from './engine/zip';
import type { FromWorker, ToWorker, WorkerReady } from './protocol';

const scope = self as unknown as {
  postMessage(message: FromWorker | WorkerReady, transfer?: Transferable[]): void;
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
  PDFLib: PdfLib;
  Map: MapConstructor;
};

// The library writes notes on odd files to the console. A note could quote a file, so nothing is written there.
for (const word of ['log', 'info', 'warn', 'error', 'debug'] as const) console[word] = () => {};

/**
 * The library keeps lists of every name it has read, for as long as it is loaded. The lists are noted as
 * they are made, so that clearing the desk can empty them of all but what the library started with.
 */
const kept: { list: Map<unknown, unknown>; own: Set<unknown> }[] = [];
async function loadLibrary(): Promise<PdfLib> {
  const Plain = scope.Map;
  const made: Map<unknown, unknown>[] = [];
  scope.Map = class extends Plain<unknown, unknown> {
    constructor(entries?: Iterable<readonly [unknown, unknown]> | null) {
      super(entries);
      made.push(this);
    }
  } as MapConstructor;
  try {
    await import(/* @vite-ignore */ PDF_LIB);
  } finally {
    scope.Map = Plain;
  }
  for (const list of made) kept.push({ list, own: new Set(list.keys()) });
  return scope.PDFLib;
}
function forgetNames(): void {
  for (const { list, own } of kept) for (const key of [...list.keys()]) if (!own.has(key)) list.delete(key);
}

let lib: PdfLib;
const open = new Map<string, SourcePdf>();

const startsWith = (bytes: Uint8Array, text: string): boolean => [...text].every((c, i) => bytes[i] === c.charCodeAt(0));

/** What kind of file the bytes are, by how they begin and not by the file's name. */
function kindOf(bytes: Uint8Array): 'pdf' | 'tiff' | null {
  if (startsWith(bytes, 'II') || startsWith(bytes, 'MM')) return 'tiff';
  // A PDF may have a few bytes of something else before it.
  for (let i = 0; i < 1024 && i < bytes.length; i++) if (bytes[i] === 0x25 && startsWith(bytes.subarray(i, i + 5), '%PDF-')) return 'pdf';
  return null;
}

async function openFile(id: number, file: string, name: string, bytes: Uint8Array): Promise<void> {
  const kind = kindOf(bytes);
  if (!kind) throw new DeskProblem(`${name} is not a PDF or a TIFF. The Fax Desk opens those two kinds of file.`, 'other');
  let view = bytes;
  const notes = [];
  if (kind === 'tiff') {
    const made = await tiffToPdf(lib, bytes, name, (done, total) => scope.postMessage({ id, ok: true, type: 'step', done, total }));
    view = made.bytes;
    notes.push(...made.notes);
  }
  const source = await SourcePdf.open(lib, view, name);
  open.set(file, source);
  notes.push(...source.notes);
  // The library copies what it needs out of the bytes, so they can be handed on.
  scope.postMessage({ id, ok: true, type: 'opened', file: { kind, pages: source.facts, notes, view } }, [view.buffer]);
}

async function answer(message: ToWorker): Promise<void> {
  const { id } = message;
  if (message.type === 'open') return openFile(id, message.file, message.name, message.bytes);
  if (message.type === 'sample') {
    const bytes = await sampleFax(lib);
    return scope.postMessage({ id, ok: true, type: 'bytes', files: [bytes] }, [bytes.buffer]);
  }
  if (message.type === 'whole') {
    const whole = (await open.get(message.file)?.readsWhole(message.index)) ?? false;
    return scope.postMessage({ id, ok: true, type: 'whole', whole });
  }
  if (message.type === 'build') {
    const total = message.files.reduce((n, pages) => n + pages.length, 0);
    let done = 0;
    const files: Uint8Array[] = [];
    for (const pages of message.files) {
      files.push(await buildPdf(lib, open, pages, () => {
        done++;
        if (done % 10 === 0) scope.postMessage({ id, ok: true, type: 'step', done, total });
      }));
    }
    return scope.postMessage({ id, ok: true, type: 'bytes', files }, files.map((f) => f.buffer));
  }
  if (message.type === 'zip') {
    const made = zip(message.files);
    // The files go back with the .zip, so the page still has them.
    const files = [made, ...message.files.map((f) => f.bytes)];
    return scope.postMessage({ id, ok: true, type: 'bytes', files }, files.map((f) => f.buffer));
  }
  if (message.type === 'close') open.delete(message.file);
  else open.clear();
  if (open.size === 0) forgetNames();
  scope.postMessage({ id, ok: true, type: 'done' });
}

function say(error: unknown): string {
  return error instanceof DeskProblem ? error.message : 'The tool could not finish this. The file may be too large for this browser. Nothing was changed.';
}

// One question at a time, in the order they came.
let last: Promise<void> = (async () => {
  let passed = false;
  try {
    lib = await loadLibrary();
    passed = await passesOwnTest(lib);
    forgetNames();
  } catch {
    // Told as a test that was not passed.
  }
  scope.postMessage({ ready: true, passed });
})();
scope.onmessage = (event) => {
  const message = event.data;
  last = last.then(() => answer(message)).catch((error: unknown) => scope.postMessage({ id: message.id, ok: false, problem: say(error) }));
};
