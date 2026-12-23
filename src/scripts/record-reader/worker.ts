// The worker: it holds the file the person opened and reads it. It runs beside the page, from this site's
// own files, and like the page it can open no connection.
import type { Held } from './engine/record';
import { readRecord } from './engine/record';
import { SAMPLE, SAMPLE_NAME } from './engine/sample';
import { type Kept, openFile, readBytes, said } from './open';
import type { Answer, FromWorker, ToWorker, WorkerReady } from './protocol';
import { answerOf } from './selftest';

const scope = self as unknown as {
  postMessage(message: FromWorker | WorkerReady, transfer?: Transferable[]): void;
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
};

let kept: Kept | null = null;
let held: Held | null = null;

async function answer(message: ToWorker): Promise<Answer> {
  if (message.type === 'close') {
    kept = held = null;
    return { type: 'closed' };
  }
  if (message.type === 'test') return { type: 'tested', answer: answerOf(readRecord(SAMPLE).record) };
  if (message.type === 'open' || message.type === 'sample') {
    kept = held = null;
    const opened = message.type === 'open' ? await openFile(message.name, message.bytes) : await openFile(SAMPLE_NAME, new TextEncoder().encode(SAMPLE));
    kept = opened;
    return { type: 'opened', file: opened.file };
  }
  if (message.type === 'read') {
    const bytes = kept?.bytes[message.n];
    if (!bytes) throw new Error('The file is no longer open. Choose it again.');
    held = null;
    held = readBytes(bytes);
    return { type: 'read', record: held.record, xml: held.xml.text };
  }
  const bytes = held?.bytes(message.n);
  if (!bytes) throw new Error('This attachment could not be opened.');
  return { type: 'attachment', bytes };
}

scope.onmessage = (event) => {
  const { id } = event.data;
  answer(event.data).then(
    (told) => scope.postMessage({ id, ok: true, answer: told }),
    (error: unknown) => scope.postMessage({ id, ok: false, problem: said(error) }),
  );
};

// Tell the page these files have arrived. The page starts its count of requests after that.
scope.postMessage({ ready: true });
