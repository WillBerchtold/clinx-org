// The messages that pass between the page and its worker. The worker is a second script from this site
// that holds the file and the price list, so the page stays quick to use.
import type { Choice, Role } from './engine/columns';
import type { Comparison, NamedIn, Options } from './engine/compare';
import type { Column } from './engine/table';

export type ToWorker =
  | { id: number; type: 'open'; name: string; bytes: Uint8Array }
  | { id: number; type: 'sample' }
  | { id: number; type: 'names' | 'compare'; sheet: number; choice: Choice; options: Options }
  | { id: number; type: 'test' }
  | { id: number; type: 'close' };

/** One sheet, as the page needs it to ask which column is which. No column that looks like one about a person is in it. */
export interface SheetView {
  name: string;
  hidden: boolean;
  headingRow: number;
  rows: number;
  columns: Column[];
  leftOut: string[];
  noHeading: number;
  guess: Choice;
  /** The first rows, as pairs of a column number and the text of each row in it. */
  preview: [column: number, cells: string[]][];
}

export interface OpenFile {
  name: string;
  size: number;
  kind: 'csv' | 'workbook';
  sheets: SheetView[];
  /** How long the reading took, in milliseconds. */
  ms: number;
}

export type Answer = { type: 'opened'; file: OpenFile } | { type: 'named'; names: NamedIn } | { type: 'compared'; result: Comparison; ms: number } | { type: 'tested'; answer: string } | { type: 'closed' };

export type FromWorker = { id: number; ok: true; answer: Answer } | { id: number; ok: false; problem: string; role?: Role };

/** The worker's first message: its own files have arrived, the price list with them, or the list did not. */
export type WorkerReady = { ready: true; prices: { first: number; last: number } | null };
