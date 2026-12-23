// The file as this tool holds it: one sheet, its headings, and its cells by column. The site's own file
// reader (File Check's) opens the workbook or the CSV file; here the columns about people are dropped
// before anything else looks at them.
import { headingRowOf } from '../../file-check/engine/grid.js';
import { DATE, KIND, PLAIN, SPACES } from '../../file-check/engine/classify.js';
import { aboutPerson, guess, looksLikePeople, type Choice } from './columns';
import { readDate } from './amounts';

/** What the reader gives for one sheet. */
export interface Grid {
  name: string;
  csv: boolean;
  hidden: boolean;
  columns: Map<number, { rows: number[]; cls: number[]; text: string[] }>;
  lastRow: number;
  totalsRows: Set<number>;
  tableRows: Set<number>;
  from1904: boolean;
}

export interface Column {
  column: number;
  heading: string;
}

export interface Sheet {
  name: string;
  hidden: boolean;
  /** The row that holds the headings. 0 when none was found, and then the sheet cannot be used. */
  headingRow: number;
  /** How many rows under the headings hold something. */
  rows: number;
  lastRow: number;
  /** The columns that can be chosen, left to right. */
  columns: Column[];
  /** The headings of the columns left out because they are about a person, by their heading or by what their cells look like. */
  leftOut: string[];
  /** How many columns with something in them have no heading. They are left out too, since nobody can say what they hold. */
  noHeading: number;
  guess: Choice;
  /** Column number to its cells, one place for each row of the sheet; '' for an empty cell. */
  cells: Map<number, string[]>;
  /** Column number to whether its cells are kept as dates. */
  dates: Map<number, Uint8Array>;
  /** Rows that a table names as its totals, or where a cell says "total". */
  totals: Set<number>;
  from1904: boolean;
}

/** "Total", "Grand total:", "Harbor Pharmacy subtotal", "Totals for November". Not "Total Care Pharmacy". */
const TOTAL = /^(?:grand |sub[- ]?|report |page |overall )?totals?(?::| for | of | by )|\b(?:sub[- ]?)?totals?:?$/i;

export function sheetOf(grid: Grid): Sheet {
  const headingRow = headingRowOf(grid as never) as number;
  const sheet: Sheet = { name: grid.name, hidden: grid.hidden, headingRow, rows: 0, lastRow: grid.lastRow, columns: [], leftOut: [], noHeading: 0, guess: {}, cells: new Map(), dates: new Map(), totals: new Set(grid.totalsRows), from1904: grid.from1904 };
  const filled = new Uint8Array(grid.lastRow + 1);
  const headings = new Map<string, number>();
  let sure = grid.tableRows.size > 0;
  for (const [column, own] of [...grid.columns].sort(([a], [b]) => a - b)) {
    const at = own.rows.indexOf(headingRow);
    const heading = headingRow > 0 && at !== -1 ? own.text[at]!.replace(/\s+/g, ' ').trim() : '';
    let holds = false;
    for (let i = 0; i < own.rows.length; i++) {
      const row = own.rows[i]!;
      if (row <= headingRow || (own.cls[i]! & KIND) === SPACES) continue;
      holds = true;
      filled[row] = 1;
      if (own.text[i]!.length < 80 && TOTAL.test(own.text[i]!.trim())) sheet.totals.add(row);
    }
    if (heading === '') {
      if (holds) sheet.noHeading++;
      continue;
    }
    // A heading made of words over cells that are mostly numbers or dates is plainly a heading.
    if ((own.cls[at]! & KIND) === PLAIN) {
      let cells = 0;
      let words = 0;
      for (let i = 0; i < own.rows.length; i++) {
        const kind = own.cls[i]! & KIND;
        if (own.rows[i]! <= headingRow || kind === SPACES) continue;
        cells++;
        if (kind === PLAIN) words++;
      }
      if (cells > 0 && words < cells / 2) sure = true;
    }
    if (aboutPerson(heading) || looksLikePeople(heading, own.text.filter((_, i) => own.rows[i]! > headingRow))) {
      sheet.leftOut.push(heading);
      continue;
    }
    // Two columns with one heading are told apart by their place.
    const times = (headings.get(heading) ?? 0) + 1;
    headings.set(heading, times);
    sheet.columns.push({ column, heading: times === 1 ? heading : `${heading} (${times})` });
    const cells = new Array<string>(grid.lastRow + 1).fill('');
    let dates: Uint8Array | null = null;
    for (let i = 0; i < own.rows.length; i++) {
      const row = own.rows[i]!;
      if (row <= headingRow) continue;
      cells[row] = own.text[i]!;
      if ((own.cls[i]! & KIND) === DATE) (dates ??= new Uint8Array(grid.lastRow + 1))[row] = 1;
    }
    sheet.cells.set(column, cells);
    if (dates) sheet.dates.set(column, dates);
  }
  for (const one of filled) sheet.rows += one;
  sheet.guess = guess(sheet.columns);
  // With no plain sign of headings, the row taken for them may be the first claim, with a person in it.
  // Nothing of it is shown, and the page asks for a file with headings.
  if (!sure && Object.keys(sheet.guess).length < 2) {
    Object.assign(sheet, { headingRow: 0, columns: [], leftOut: [], noHeading: 0, guess: {} });
    sheet.cells.clear();
    sheet.dates.clear();
  }
  // What the reader held, people's columns with it, is let go here.
  grid.columns.clear();
  return sheet;
}

/** A cell as the preview shows it: a date the workbook keeps as a count of days is written as a date. */
export function shown(sheet: Sheet, column: number, row: number): string {
  const text = sheet.cells.get(column)?.[row]?.trim() ?? '';
  if (sheet.dates.get(column)?.[row] !== 1) return text;
  const day = readDate(text, true, sheet.from1904);
  if (day === null) return text;
  const at = new Date(day * 86400000);
  return `${at.getUTCMonth() + 1}/${at.getUTCDate()}/${at.getUTCFullYear()}`;
}

/** The first rows of data, for the preview: rows with something in at least half the columns, and not a row of totals. */
export function firstRows(sheet: Sheet, count: number): number[] {
  const out: number[] = [];
  for (let row = sheet.headingRow + 1; row <= sheet.lastRow && out.length < count; row++) {
    if (sheet.totals.has(row)) continue;
    let filled = 0;
    for (const cells of sheet.cells.values()) if (cells[row]!.trim() !== '') filled++;
    if (filled * 2 >= sheet.columns.length) out.push(row);
  }
  return out;
}
