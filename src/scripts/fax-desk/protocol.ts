// The messages that pass between the Fax Desk page and its worker. The worker is a second script from
// this site that reads and writes the files, so the page stays quick to use.
import type { FileNote, PageFacts, WantedPage } from './engine/pdf';

export type ToWorker =
  | { id: number; type: 'open'; file: string; name: string; bytes: Uint8Array }
  | { id: number; type: 'sample' }
  /** Whether all of a page that looks blank can be read. */
  | { id: number; type: 'whole'; file: string; index: number }
  | { id: number; type: 'build'; files: WantedPage[][] }
  | { id: number; type: 'zip'; files: { name: string; bytes: Uint8Array }[] }
  | { id: number; type: 'close'; file: string }
  | { id: number; type: 'clear' };

export interface OpenedFile {
  kind: 'pdf' | 'tiff';
  pages: PageFacts[];
  notes: FileNote[];
  /** The file as a PDF, for drawing its pages on the screen. */
  view: Uint8Array;
}

export type FromWorker =
  | { id: number; ok: true; type: 'opened'; file: OpenedFile }
  | { id: number; ok: true; type: 'bytes'; files: Uint8Array[] }
  | { id: number; ok: true; type: 'whole'; whole: boolean }
  | { id: number; ok: true; type: 'done' }
  | { id: number; ok: false; problem: string }
  /** How far a long piece of work has come. More follows. */
  | { id: number; ok: true; type: 'step'; done: number; total: number };

/** The worker's first message: it and its library have arrived, and whether it passed its own test. */
export type WorkerReady = { ready: true; passed: boolean };
