/**
 * Health center reports as parts of the kit: the tables of one report as kit tables (KTable), its
 * figures for the head of the page, and the files the records pages offer. Every value, mark and title
 * comes from hc-records.ts; this file only decides which table a line stands in and how a cell reads.
 *
 * HRSA's tables hold up to nine columns, and some put several small tables under one code. Here each
 * becomes one or more tables that fit the page: a new one starts where a column means something else,
 * and a wide one is cut between columns. No cell is left out or shown twice.
 */
import type { Cell, Column, Download, Finding, Source } from './kit';
import {
  DOWNLOADS,
  NOT_ASKED,
  cellWords,
  centerDownload,
  columnParts,
  formatDay,
  listOfYears,
  rawFile,
  recordsSource,
  shortColumn,
  yearsOf,
  type GlanceBlock,
  type RCell,
  type RTable,
  type YearView,
} from './hc-records';
import { sizeOf } from './hc-hub';
import { numberWord, numberWordCap } from './site';
import { MEDICARE_DATA, MEDICARE_DOWNLOADS, costReportSource, medicareFile } from './hc-medicare';

// ---------------------------------------------------------------------------------------------
// One cell, one line

/** "Line 7", or HRSA's own code where it is not a line number. */
export const lineName = (line: string): string => (/^L[0-9]/.test(line) ? `Line ${line.slice(1)}` : line);

/**
 * A cell as the kit draws it. A published value stands as HRSA published it. A mark stands in words, on
 * two lines, so that a column of figures keeps its width: "Withheld" over "small count".
 */
export function recordsCell(c: RCell | null): Cell {
  // On a phone each figure stands beside its heading, so a heading with no cell says so.
  if (c === null) return { text: '', sub: NOT_ASKED };
  if (c.kind === 'value') {
    const value = Number(c.raw);
    return { text: c.text, ...(c.exponent ? { sub: 'as published' } : {}), ...(c.raw !== '' && Number.isFinite(value) ? { value } : {}) };
  }
  return inTwo(cellWords(c));
}
/** The words of a mark or a withheld cell on two lines where they have two parts. */
export function inTwo(words: string): Cell {
  const at = words.search(/, | by /);
  return at === -1 ? words : { text: words.slice(0, at), sub: words.slice(at).replace(/^, | /, '') };
}

interface Line {
  line: string;
  title: string;
  cells: RCell[];
}

/** HRSA's columns for words a health center typed. Their text is not kept, so a line says so once, under its title. */
const TYPED_COLUMN = /^(Others|Source)$/;
const isTyped = (c: RCell): boolean => TYPED_COLUMN.test(c.columnTitle);
const figures = (l: Line): RCell[] => l.cells.filter((c) => !isTyped(c));

/** What stands under a line's title: its number, the address of each cell in the order of the columns, and any typed cell. */
function under(l: Line, shown: readonly RCell[], titles = false): string {
  // Where HRSA spreads a table over several sheets, an address opens with its sheet; the sheet is named once for the cells it holds.
  let sheet = '';
  const refs = shown.filter((c) => c.ref !== '').map((c) => {
    const [cell, from] = c.ref.split(' ').reverse() as [string, string?];
    const said = from !== undefined && from !== sheet ? `${from} ${cell}` : cell;
    sheet = from ?? '';
    return said;
  });
  const parts = [`${lineName(l.line)}${refs.length > 0 ? ` · ${refs.join(', ')}` : ''}`];
  if (titles) parts.push(shown.map((c) => c.columnTitle).join('; '));
  for (const c of l.cells.filter((x) => isTyped(x) && !shown.includes(x))) parts.push(`${c.columnTitle}${c.ref !== '' ? ` (${c.ref})` : ''}: ${cellWords(c).replace(/^./, (x) => x.toLowerCase())}`);
  return parts.join('. ');
}

// ---------------------------------------------------------------------------------------------
// Which lines and columns stand together

interface Group {
  columns: { id: string; title: string }[];
  lines: Line[];
  /** True when the lines share their column codes but not their titles: each line then prints its own titles. */
  mixed?: boolean;
}

/** A group of this many columns or fewer stays apart from lines that would make it wider. */
const FITS = 4;

/** Lines in HRSA's order. A new group starts where a column code comes with another title, where no column is shared, and where a short line would widen a table that fits. */
function groupLines(lines: readonly Line[]): Group[] {
  interface Open {
    titles: Map<string, string>;
    lines: Line[];
  }
  const groups: Open[] = [];
  for (const l of lines) {
    const cur = groups.at(-1);
    const own = figures(l);
    const added = own.filter((c) => !cur?.titles.has(c.column)).length;
    const starts =
      cur === undefined ||
      (own.length > 0 &&
        cur.titles.size > 0 &&
        (own.some((c) => cur.titles.has(c.column) && cur.titles.get(c.column) !== c.columnTitle) ||
          added === own.length ||
          (cur.titles.size <= FITS && own.length <= FITS && cur.titles.size + added > FITS)));
    const group: Open = starts ? { titles: new Map(), lines: [] } : cur;
    if (starts) groups.push(group);
    for (const c of own) if (!group.titles.has(c.column)) group.titles.set(c.column, c.columnTitle);
    group.lines.push(l);
  }
  return groups.map((g) => {
    // The columns in the order of the line that has the most of them, then any that line does not have.
    const widest = g.lines.map(figures).reduce((a, b) => (b.length > a.length ? b : a), []);
    const order = [...new Set([...widest.map((c) => c.column), ...g.titles.keys()])];
    return { columns: order.map((id) => ({ id, title: g.titles.get(id)! })), lines: g.lines };
  });
}

const codes = (g: Group): string => g.columns.map((c) => columnParts(c.title).code).join(',');

/** Small groups that follow each other with the same column codes (the measures of Table 6B) become one table, each line with its own titles. */
function joinSmall(groups: readonly Group[]): Group[] {
  const out: Group[] = [];
  const small = (g: Group): boolean => g.lines.length <= 2 && g.columns.length > 0 && !codes(g).split(',').includes('');
  for (const g of groups) {
    const last = out.at(-1);
    if (last && small(g) && codes(last) === codes(g) && (last.mixed || small(last))) {
      last.mixed = true;
      last.lines.push(...g.lines);
    } else out.push({ ...g, lines: [...g.lines] });
  }
  return out;
}

/** Columns that stand in one table. A wide table is cut where HRSA's sections change (1a, 2a, 3a), else into threes. */
function cutColumns(g: Group): Group['columns'][] {
  const n = g.columns.length;
  const short = g.lines.every((l) => l.title.length <= 40);
  if (n <= FITS || (n === FITS + 1 && short)) return [g.columns];
  const section = (c: { title: string }): string => /^[0-9]/.exec(columnParts(c.title).code)?.[0] ?? '';
  const sections = [...new Set(g.columns.map(section))];
  if (!sections.includes('') && sections.length > 1) return sections.map((s) => g.columns.filter((c) => section(c) === s));
  const pieces = Math.ceil(n / 3);
  return Array.from({ length: pieces }, (_, i) => g.columns.slice(Math.ceil((i * n) / pieces), Math.ceil(((i + 1) * n) / pieces)));
}

// ---------------------------------------------------------------------------------------------
// The tables of one HRSA table

export interface RecordsPart {
  id: string;
  title: string;
  /** The only table under its heading, so its title is spoken and not shown twice. */
  quiet: boolean;
  columns: Column[];
  rows: Record<string, Cell>[];
  width: 'narrow' | 'normal';
  /** HRSA's column titles in one sentence under the table, where two of them are too alike for a key. */
  note?: string;
  /** The cells the table shows, so a test can hold that each is shown once. */
  uiids: string[];
}

/** The headings of columns that stand together: HRSA's own titles where all are short, else short ones, each with HRSA's title and column code in the key. */
export function headings(table: string, titles: readonly string[]): { label: string; full?: string }[] {
  const shorts = titles.map((t) => shortColumn(table, t));
  if (titles.every((t, n) => columnParts(t).words === shorts[n])) return titles.map((label) => ({ label }));
  return titles.map((full, n) => (shorts[n] === full ? { label: full } : { label: shorts[n]!, full }));
}

/** Two titles that share a run of five words read as one line said twice in a key, so they are told in one sentence instead. */
function alike(titles: readonly string[]): boolean {
  const runs = titles.map((t) => {
    const words = t.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    return new Set(words.slice(4).map((_, n) => words.slice(n, n + 5).join(' ')));
  });
  return runs.some((a, n) => runs.slice(n + 1).some((b) => [...a].some((run) => b.has(run))));
}

const range = (lines: readonly Line[]): string => {
  const first = lineName(lines[0]!.line);
  const last = lineName(lines.at(-1)!.line);
  return first === last ? first.replace(/^Line/, 'line') : `${first.replace(/^Line/, 'lines')} to ${last.replace(/^Line /, '')}`;
};
const across = (columns: Group['columns']): string => {
  const names = columns.map((c) => columnParts(c.title).code || columnParts(c.title).words);
  return names.length > 1 ? `columns ${names[0]} to ${names.at(-1)}` : `column ${names[0]}`;
};

type Draft = Omit<RecordsPart, 'id' | 'title' | 'quiet'> & { say: string };

function gridDrafts(table: string, lines: readonly Line[]): Draft[] {
  return joinSmall(groupLines(lines)).flatMap((g): Draft[] => {
    if (g.columns.length === 0) return [answerDraft(g.lines)];
    const cuts = cutColumns(g);
    const named = new Map(headings(table, g.columns.map((c) => c.title)).map((h, at) => [g.columns[at]!.id, h]));
    return cuts.map((columns, n) => {
      const cellOf = (l: Line, at: number): RCell | null => figures(l).find((c) => (g.mixed ? columnParts(c.columnTitle).code === columnParts(columns[at]!.title).code : c.column === columns[at]!.id)) ?? null;
      // A line with no cell in this cut is in another one. Its typed cell is told in the first cut that has it.
      const rows = g.lines
        .map((l) => ({ l, cells: columns.map((_, at) => cellOf(l, at)) }))
        .filter(({ l, cells }) => cuts.length === 1 || cells.some((c) => c !== null) || (n === 0 && figures(l).length === 0));
      const told = !g.mixed && alike(columns.flatMap((c) => named.get(c.id)!.full ?? []));
      const heads = columns.map((c) => (told ? { label: named.get(c.id)!.label } : named.get(c.id)!));
      const typedHere = (l: Line): Line => (cuts.slice(0, n).some((cut) => cut.some((c) => figures(l).some((x) => x.column === c.id))) ? { ...l, cells: figures(l) } : l);
      return {
        say: cuts.length > 1 ? across(columns) : range(rows.map((r) => r.l)),
        columns: [{ key: 'line', label: 'Line' }, ...columns.map((c, at) => (g.mixed ? { key: `c${at}`, label: `Column (${columnParts(c.title).code})` } : { key: `c${at}`, ...heads[at]! }))],
        ...(told ? { note: `HRSA’s titles: ${columns.map((c) => c.title).join('; ')}.` } : {}),
        rows: rows.map(({ l, cells }) => {
          const shown = cells.filter((c): c is RCell => c !== null);
          return { line: { text: l.title, sub: under(typedHere(l), shown, g.mixed) }, ...Object.fromEntries(cells.map((c, at) => [`c${at}`, recordsCell(c)])) };
        }),
        width: columns.length >= FITS ? 'narrow' : 'normal',
        uiids: rows.flatMap(({ l, cells }) => [...cells.filter((c): c is RCell => c !== null), ...typedHere(l).cells.filter(isTyped)].map((c) => c.uiid)),
      };
    });
  });
}

/** Questions with one answer each: the question, and the answer in words. */
function answerDraft(lines: readonly Line[]): Draft {
  // "HIT Column A" says nothing of the question, so such titles are given once, in the key.
  const plain = (title: string): boolean => / Column [A-Z]$/.test(title) || TYPED_COLUMN.test(title);
  const generic = [...new Set(lines.flatMap((l) => l.cells.map((c) => c.columnTitle)).filter(plain))];
  return {
    say: range(lines),
    columns: [
      { key: 'line', label: 'Line' },
      { key: 'answer', label: 'Answer', kind: 'words', ...(generic.length > 0 ? { full: `HRSA's column titles: ${generic.join(', ')}` } : {}) },
    ],
    rows: lines.map((l) => {
      const c = l.cells[0] ?? null;
      const words = c === null ? '' : c.kind === 'value' ? c.text : cellWords(c);
      const sub = c === null ? '' : [plain(c.columnTitle) ? '' : c.columnTitle, c.exponent ? 'as published' : ''].filter((s) => s !== '').join(', ');
      return { line: { text: l.title, sub: under({ ...l, cells: l.cells.slice(0, 1) }, l.cells.slice(0, 1)) }, answer: sub === '' ? words : { text: words, sub } };
    }),
    width: 'normal',
    uiids: lines.flatMap((l) => l.cells.slice(0, 1).map((c) => c.uiid)),
  };
}

/** A table of questions: lines that share two columns (trainees before and after a degree) are a grid, the rest are questions with an answer. */
function questionDrafts(table: string, lines: readonly Line[]): Draft[] {
  const paired = new Set(lines.filter((l) => l.cells.length > 1).flatMap((l) => l.cells.map((c) => c.columnTitle)));
  const runs: { grid: boolean; lines: Line[] }[] = [];
  for (const l of lines) {
    const grid = l.cells.every((c) => paired.has(c.columnTitle));
    const last = runs.at(-1);
    if (last && last.grid === grid) last.lines.push(l);
    else runs.push({ grid, lines: [l] });
  }
  return runs.flatMap((r) => (r.grid ? gridDrafts(table, r.lines) : [answerDraft(r.lines)]));
}

/** One of HRSA's tables as the tables of the page, in HRSA's order. */
export function recordsParts(table: RTable): RecordsPart[] {
  const lines: Line[] = table.blocks.flatMap((b) => b.rows).map((r) => ({ line: r.line, title: r.title, cells: r.cells.filter((c): c is RCell => c !== null) }));
  const drafts = table.questions ? questionDrafts(table.name, lines) : gridDrafts(table.name, lines);
  const only = drafts.length === 1;
  return drafts.map(({ say, ...rest }, n) => ({ ...rest, id: n === 0 ? table.id : `${table.id}-${n + 1}`, title: only ? tableTitle(table) : `${table.name}, ${say}`, quiet: only }));
}

/** "Table 3A: Patients by age and sex assigned at birth". */
export const tableTitle = (t: RTable): string => (t.label === '' ? t.name : `${t.name}: ${t.label}`);

/** What a closed table says beside its name: how many lines it has, or why it shows none. */
export function tableMeta(t: RTable): string {
  if (t.status === 'unnamed') return 'No named row';
  if (t.status === 'absent') return 'No row';
  if (t.onlyMark !== null) return t.onlyMark === 'no_entry' ? 'No entry' : 'Withheld';
  return `${t.lineCount} ${t.lineCount === 1 ? 'line' : 'lines'}`;
}

// ---------------------------------------------------------------------------------------------
// Where a figure comes from

const retrieved = (view: YearView): string => formatDay(view.workbook.retrieved_utc.slice(0, 10));

/** HRSA's workbook of a year under a table, in few words: the head of the page and the Source section name it in full. */
export const bookLabel = (year: number, part = ''): string => `HRSA, ${year} workbook${part === '' ? '' : `, ${part}`}`;
/** The source line of a table: HRSA's workbook, with the sheet and the row this health center has in it. */
export function tableSource(view: YearView, table: RTable): Source {
  const where = table.sheets.map((s) => `sheet ${s.sheet}${s.row !== null && s.status === 'row_present' ? `, row ${s.row}` : ''}`).join(' and ');
  return { href: view.workbook.url, label: bookLabel(view.year, where), date: `retrieved ${retrieved(view)}` };
}

/**
 * A few lines of a table drawn out for the section at a glance. A bar stands beside each figure where the table has
 * one column of figures and every cell is one. Two columns side by side get none: each would have its own scale, and
 * the smaller figure could have the longer bar. A mark's words need the bar's room on a phone.
 */
export function glancePart(g: GlanceBlock): { columns: Column[]; rows: Record<string, Cell>[]; bars: boolean } {
  const rows = g.rows.map((r) => {
    const line: Line = { line: r.line, title: r.title, cells: r.cells.filter((c): c is RCell => c !== null) };
    return { line: { text: r.title, sub: under(line, line.cells) }, ...Object.fromEntries(r.cells.map((c, at) => [`c${at}`, recordsCell(c)])) } as Record<string, Cell>;
  });
  const bars = g.columns.length === 1 && g.rows.every((r) => r.cells.every((c) => c?.kind === 'value' && Number(c.raw) >= 0));
  const heads = headings(g.table.name, g.columns.map((c) => c.title));
  return { columns: [{ key: 'line', label: 'Line' }, ...heads.map((h, at): Column => ({ key: `c${at}`, ...h, ...(bars ? { bar: 'max' as const } : {}) }))], rows, bars };
}

/**
 * The figures at the head of a report: its total patients and visits where HRSA published them, then what
 * its lists hold. A withheld figure is not a finding; the section at a glance says what is not shown.
 */
export function recordsFindings(view: YearView): Finding[] {
  const out: Finding[] = [];
  const total = (id: string, say: (title: string) => string): void => {
    const g = view.glance.find((x) => x.id === id);
    for (const c of g?.rows[0]?.cells ?? []) {
      if (c?.kind === 'value') out.push({ figure: c.text, say: say(columnParts(c.columnTitle).words), source: { href: `#${g!.table.id}`, label: `${g!.table.name}, cell ${c.ref}` } });
    }
  };
  total('glance-patients', () => `Total patients the health center reported for ${view.year}.`);
  total('glance-visits', (title) => `${title} in ${view.year}, from the Grand Total line of Table 5.`);
  const count = (n: number): string => n.toLocaleString('en-US');
  const twice = view.sites.filter((s) => s.rows > 1).length;
  const printed = twice === 0 ? '' : ` Its list prints ${twice === 1 ? 'one' : twice} of them twice.`;
  if (view.sites.length > 0) out.push({ figure: count(view.sites.length), say: `${view.sites.length === 1 ? 'Site' : 'Sites'} HRSA lists for the health center in ${view.year}.${printed}`, source: { href: '#sites', label: 'HRSA’s list of sites' }, calculated: true });
  if (out.length < 2) out.push({ figure: count(view.zips.length), say: `ZIP code rows HRSA lists for the health center in ${view.year}.`, source: { href: '#zips', label: 'Patients by ZIP code' }, calculated: true });
  return out;
}

/**
 * What stands above the table of sites: how many there are, how the list behind them differs where it does, and the
 * status HRSA gives them.
 */
export function sitesPoint(view: YearView): string {
  const n = view.sites.length;
  const out = [`The ${n} ${n === 1 ? 'site' : 'sites'} on HRSA's list for ${view.year}, in the file's order${view.sitesAsOf !== '' ? `, as of ${view.sitesAsOf}` : ''}.`];
  const twice = view.sites.filter((s) => s.rows > 1).length;
  if (twice > 0) out.push(`HRSA's list has ${view.siteRows} rows: ${twice === 1 ? 'one site is' : `${twice} sites are`} printed twice, and ${twice === 1 ? 'it is' : 'each is'} shown here once.`);
  for (const a of view.sitesAlike) {
    const one = a.years.length === 1;
    out.push(`${numberWordCap(a.rows)} rows are alike, at ${a.address}. HRSA's ${one ? 'list' : 'lists'} for ${listOfYears(a.years)} ${one ? 'names' : 'name'} ${numberWord(a.rows)} such sites there, so each row is shown.`);
  }
  const others = [...new Set(view.sites.map((s) => s.status))].filter((s) => s !== 'Active');
  if (others.length === 0) out.push(n === 1 ? 'HRSA marks it Active.' : 'HRSA marks each of them Active.');
  for (const status of others) {
    const marked = view.sites.filter((s) => s.status === status).length;
    out.push(`HRSA marks ${n === 1 ? 'it' : `${numberWord(marked)} of them`} ${status}.`);
  }
  return out.join(' ');
}

// ---------------------------------------------------------------------------------------------
// The files

const sizes = new Map<string, string>();
/** A file's size, worked out once: these files are named on thousands of pages. */
const sizeOnce = (name: string, read: () => string): string => {
  if (!sizes.has(name)) sizes.set(name, sizeOf(read()));
  return sizes.get(name)!;
};
/** The day the newest of HRSA's workbooks was retrieved: the day of the tables that hold every year. */
const latestDay = (): string => {
  const source = recordsSource();
  return formatDay(source.workbooks[String(source.latest_year)]!.retrieved_utc.slice(0, 10));
};
const row = (name: 'centers' | 'lines' | 'coverage', file: string, holds: string): Download => ({ href: DOWNLOADS[name], file, holds, date: latestDay(), size: sizeOnce(file, () => rawFile(file)) });

export const centersFile = (): Download => row('centers', 'health-centers.csv', 'All health centers listed: one row for each health center and year');
export const linesFile = (): Download => row('lines', 'lines.csv', 'Lines and columns of the report, for each year');
export const coverageFile = (): Download => row('coverage', 'coverage.csv', 'Health centers by state and year');
/** One health center's own file: its values for every year HRSA's files list it, as HRSA published them. */
export const centerFile = (key: string): Download => ({ href: centerDownload(key), file: centerDownload(key).split('/').pop()!, holds: `This health center: ${listOfYears(yearsOf(key))}`, date: latestDay(), size: sizeOf(rawFile(`centers/${key}.json`)) });
/** The two files behind the Medicare cost reports of a health center's page. */
export const medicareFiles = (): Download[] =>
  MEDICARE_DOWNLOADS.filter((d) => d.name === 'cost-reports.csv' || d.name === 'measures.csv').map((d) => ({ href: `${MEDICARE_DATA}${d.name}`, file: d.name, holds: d.what, date: costReportSource().day, size: sizeOnce(`medicare/${d.name}`, () => medicareFile(d.name)) }));
