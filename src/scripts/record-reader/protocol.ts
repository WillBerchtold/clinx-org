// The messages that pass between the page and its worker. The worker is a second script from this site
// that holds the file and reads it, so the page stays quick to use.
import type { ReadRecord } from './engine/record';

export type ToWorker =
  | { id: number; type: 'open'; name: string; bytes: Uint8Array }
  | { id: number; type: 'sample' }
  | { id: number; type: 'read'; n: number }
  | { id: number; type: 'attachment'; n: number }
  | { id: number; type: 'test' }
  | { id: number; type: 'close' };

/** One record of the file, as the list shows it before it is opened. */
export interface Found {
  name: string;
  patient: string | null;
  born: string | null;
  /** The number the sender keeps the patient under. */
  number: string | null;
  title: string | null;
  made: string | null;
  from: string | null;
  /** Why it cannot be read, or null. */
  problem: string | null;
}

export interface OpenFile {
  name: string;
  size: number;
  zip: boolean;
  records: Found[];
  /** Files in the zip that hold no record, by name. */
  others: string[];
  /** How many patients the records name. Another spelling counts as another one. */
  patients: number;
  /** Two records have one name, one date of birth and different numbers from the same giver. */
  twins: boolean;
}

export type Answer =
  | { type: 'opened'; file: OpenFile }
  | { type: 'read'; record: ReadRecord; xml: string }
  | { type: 'attachment'; bytes: Uint8Array }
  | { type: 'tested'; answer: string }
  | { type: 'closed' };

export type FromWorker = { id: number; ok: true; answer: Answer } | { id: number; ok: false; problem: string };

/** The worker's first message: its own files have arrived. */
export type WorkerReady = { ready: true };
