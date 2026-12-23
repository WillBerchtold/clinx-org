// The worker: it holds the file the person opened and Medicaid's price list, and compares the two.
// It runs beside the page, from this site's own files, and like the page it can open no connection.
// The price list arrives with the page, all of it, before any file is opened: a list fetched to fit the
// file would tell the site which drugs are in it.
import PRICES from '../../data/nadac/prices.js?url';
import { kindOf } from '../cleaner-copy/engine/kind.js';
import { readCsv } from '../file-check/engine/read-csv.js';
import { readWorkbook } from '../file-check/engine/read-workbook.js';
import { ColumnProblem, compare, namesIn } from './engine/compare';
import { readPrices, type PriceList } from './engine/prices';
import { SAMPLE_NAME, sampleCsv } from './engine/sample';
import { firstRows, sheetOf, shown, type Grid, type Sheet } from './engine/table';
import type { Answer, FromWorker, OpenFile, SheetView, ToWorker, WorkerReady } from './protocol';
import { TEST_LIST, answerOf } from './selftest';

const scope = self as unknown as {
  postMessage(message: FromWorker | WorkerReady): void;
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
};

const PREVIEW_ROWS = 5;

let list: PriceList | null = null;
let sheets: Sheet[] = [];

function viewOf(sheet: Sheet): SheetView {
  const rows = firstRows(sheet, PREVIEW_ROWS);
  return {
    name: sheet.name,
    hidden: sheet.hidden,
    headingRow: sheet.headingRow,
    rows: sheet.rows,
    columns: sheet.columns,
    leftOut: sheet.leftOut,
    noHeading: sheet.noHeading,
    guess: sheet.guess,
    preview: sheet.columns.map(({ column }) => [column, rows.map((row) => shown(sheet, column, row))]),
  };
}

async function open(name: string, bytes: Uint8Array): Promise<OpenFile> {
  const started = performance.now();
  sheets = [];
  const told = kindOf(name, bytes);
  if ('problem' in told) throw new Error(told.problem);
  const grids = (told.kind === 'csv' ? readCsv(bytes) : await readWorkbook(bytes)) as Grid[];
  const size = bytes.length;
  sheets = grids.map(sheetOf);
  if (!sheets.some((sheet) => sheet.headingRow > 0)) {
    sheets = [];
    throw new Error('No row of headings was found in this file. The tool reads the headings to find the columns that look like patients, so it needs them. Export the file with its headings and try again.');
  }
  return { name, size, kind: told.kind === 'csv' ? 'csv' : 'workbook', sheets: sheets.map(viewOf), ms: performance.now() - started };
}

async function answer(message: ToWorker): Promise<Answer> {
  if (message.type === 'close') {
    sheets = [];
    return { type: 'closed' };
  }
  if (message.type === 'test') {
    const short = readPrices(TEST_LIST);
    const sheet = sheetOf((readCsv(new TextEncoder().encode(sampleCsv(short))) as Grid[])[0]!);
    return { type: 'tested', answer: answerOf(compare(sheet, sheet.guess, { fee: 'in', packages: false }, short)) };
  }
  if (!list) throw new Error('The price list did not arrive. Reload the page and try again.');
  if (message.type === 'sample') return { type: 'opened', file: await open(SAMPLE_NAME, new TextEncoder().encode(sampleCsv(list))) };
  if (message.type === 'open') return { type: 'opened', file: await open(message.name, message.bytes) };
  const sheet = sheets[message.sheet];
  if (!sheet) throw new Error('The file is no longer open. Choose it again.');
  if (message.type === 'names') return { type: 'named', names: namesIn(compare(sheet, message.choice, message.options, list), message.choice) };
  const started = performance.now();
  return { type: 'compared', result: compare(sheet, message.choice, message.options, list), ms: performance.now() - started };
}

function say(error: unknown): string {
  const text = error instanceof Error ? error.message : '';
  return text && text.length < 300 ? text : 'This file could not be read. It may be damaged, or protected with a password.';
}

scope.onmessage = (event) => {
  const { id } = event.data;
  answer(event.data).then(
    (told) => scope.postMessage({ id, ok: true, answer: told }),
    (error: unknown) => scope.postMessage({ id, ok: false, problem: say(error), ...(error instanceof ColumnProblem ? { role: error.role } : {}) }),
  );
};

// Tell the page these files have arrived. The page starts its count of requests after that.
const ready = (): void => scope.postMessage({ ready: true, prices: list && { first: list.days[0]!, last: list.days.at(-1)! } });
import(/* @vite-ignore */ PRICES)
  .then((held: { default: string }) => {
    list = readPrices(held.default);
  })
  .catch(() => {})
  .finally(ready);
