/**
 * How the report that federally funded health centers file with HRSA has changed: the one place the page at
 * /health-centers/report-changes/ and its downloads get a line, a count or a quote from. Everything is worked out when
 * the site is built, from the list of lines in HRSA's own files (src/data/health-centers/records/lines.csv).
 *
 * The rules:
 *   1. A line is one table and one line number, as HRSA's file numbers them. Two years are compared line by line and
 *      column by column. Capitals, spaces and punctuation do not count as a change of words. A few slips in HRSA's file,
 *      such as a footnote mark stuck to a word, are put right first (SLIPS), and the build stops if one is no longer there.
 *   2. The words can change in the title of a line or in the heading of one of its columns. A line can also be new, end,
 *      gain or lose an answer box, or move: the same title under a new number, while the old number lost it.
 *   3. What a change of words means is a reading, not a count. The readings are written out in readings.json, each with
 *      its reason. Every change must have exactly one, and every reading must belong to a change: a new yearly file stops
 *      the build until someone has read it.
 *   4. HRSA's files carry their own list of the fields removed and added each year (hrsa-list.csv). The build compares it
 *      with the count here and stops at a difference that is not written out below.
 *   5. A line can count something else with no word of it in its title. Those breaks come from HRSA's manuals and are
 *      written out in documents.json (same_words), each with the two years, or the two manuals, it lies between. One that
 *      lies between the manuals for 2020 and 2023 may be older than the first file, so it is not in any count.
 *   6. Nothing here reads a value that a health center reported.
 */
import { easternDay } from './freshness';
import { TABLE_LABELS, formatDay, linesOf, recordsSource } from './hc-records';
import { parseCsv } from './csv';
import documentsJson from '../data/health-centers/report-changes/documents.json';
import readingsJson from '../data/health-centers/report-changes/readings.json';
import hrsaListCsv from '../data/health-centers/report-changes/hrsa-list.csv?raw';

export const REPORT_CHANGES_PATH = '/health-centers/report-changes/';
export const REPORT_CHANGES_DATA = '/data/health-centers/report/';
export const REPORT_CHANGES_NAME = 'Report changes';

/** The day HRSA's report files were copied, in U.S. Eastern time. */
export const reportChangesDay = (): string => formatDay(Object.values(recordsSource().workbooks).map((b) => easternDay(new Date(b.retrieved_utc))).sort().pop()!);

// ---------------------------------------------------------------------------------------------
// The lines of each year

/** Slips of the keyboard and of the file in HRSA's titles, and what they stand for. The downloads keep HRSA's text as it is. */
const SLIPS: readonly (readonly [string, string])[] = [
  ['midwives,1', 'midwives,'],
  ['midwives,2', 'midwives,'],
  ['Public Housing1', 'Public Housing'],
  ['patients? health-related', 'patients’ health-related'],
  ['?a. Yes?', '“a. Yes”'],
  ['center?s', 'center’s'],
];
const slipsUsed = new Set<string>();
/** HRSA's words with the slips put right and the spaces evened out. */
export function tidy(words: string): string {
  let out = words;
  for (const [slip, meant] of SLIPS) {
    if (!out.includes(slip)) continue;
    slipsUsed.add(slip);
    out = out.replaceAll(slip, meant);
  }
  return out.replace(/\s+/g, ' ').trim();
}
/** What two titles must share to count as the same words: their letters and digits, in order. */
const letters = (words: string): string => tidy(words).toLowerCase().replace(/[^a-z0-9]/g, '');

interface Box {
  /** The title of the line and the heading of the column, as HRSA's file has them. */
  title: string;
  heading: string;
}
export interface FormLine {
  table: string;
  line: string;
  title: string;
  boxes: ReadonlyMap<string, Box>;
}
const idOf = (table: string, line: string): string => `${table}|${line}`;

export const reportYears = (): readonly number[] => recordsSource().years;
export const firstYear = (): number => reportYears()[0]!;
export const lastYear = (): number => reportYears()[reportYears().length - 1]!;

const formCache = new Map<number, Map<string, FormLine>>();
/** Every line of one year's report, in the order of HRSA's file. */
export function formOf(year: number): ReadonlyMap<string, FormLine> {
  let form = formCache.get(year);
  if (form) return form;
  form = new Map();
  for (const row of linesOf(year)) {
    const id = /^t[0-9a-z]+?_l([0-9a-z.]+?)(?:_(.+))?$/.exec(row.uiid.toLowerCase());
    if (!id) throw new Error(`${year}: no line can be read from the field name ${row.uiid}`);
    const key = idOf(row.table, id[1]!);
    const line = form.get(key) ?? { table: row.table, line: id[1]!, title: row.lineTitle, boxes: new Map<string, Box>() };
    (line.boxes as Map<string, Box>).set(id[2] ?? '', { title: row.lineTitle, heading: row.columnTitle });
    form.set(key, line);
  }
  formCache.set(year, form);
  return form;
}

/** Tables in the order of the report. */
export const TABLES: readonly string[] = Object.keys(TABLE_LABELS);
const FORM_NAMES: Readonly<Record<string, string>> = { 'Table HIT': 'Health IT form', ODE: 'Other Data Elements form', WFC: 'Workforce form' };
export const tableName = (table: string): string => FORM_NAMES[table] ?? table;
/** Lines that HRSA's file names with letters, and the form prints with no number. */
const UNNUMBERED: Readonly<Record<string, string>> = { sthl: 'Hispanic total', stnhl: 'not Hispanic total' };

const order = (table: string, year: number): string[] => [...formOf(year).values()].filter((l) => l.table === table).map((l) => l.line);
/** "line 4", "lines 1a to 1g", "lines 1a, 1c and 1e", "24 lines": in the order of the form. More than eight are counted, unless every line is to be named. */
export function lineWords(table: string, lines: readonly string[], year: number, everyLine = false): string {
  const all = order(table, year);
  const at = lines.map((l) => all.indexOf(l)).sort((a, b) => a - b);
  if (at.some((i) => i < 0)) throw new Error(`${year}: ${table} has no line ${lines.join(', ')}`);
  const name = (i: number): string => UNNUMBERED[all[i]!] ?? all[i]!;
  const thing = FORM_NAMES[table] ? 'question' : 'line';
  if (at.length === 1) return UNNUMBERED[all[at[0]!]!] ? name(at[0]!) : `${thing} ${name(at[0]!)}`;
  if (at.length > 8 && !everyLine) return at.length === all.length ? `all ${at.length} ${thing}s` : `${at.length} ${thing}s`;
  const runs: string[] = [];
  for (let i = 0; i < at.length; ) {
    let j = i;
    while (j + 1 < at.length && at[j + 1] === at[j]! + 1) j++;
    if (j - i >= 2) runs.push(`${name(at[i]!)} to ${name(at[j]!)}`);
    else for (let k = i; k <= j; k++) runs.push(name(at[k]!));
    i = j + 1;
  }
  return `${thing}s ${runs.length > 1 ? `${runs.slice(0, -1).join(', ')} and ${runs[runs.length - 1]}` : runs[0]}`;
}
export const whereWords = (table: string, lines: readonly string[], year: number, everyLine = false): string => `${tableName(table)}, ${lineWords(table, lines, year, everyLine)}`;

// ---------------------------------------------------------------------------------------------
// The readings

export type Reading = 'other' | 'check' | 'label';
export const READINGS: Readonly<Record<Reading, string>> = {
  other: 'Not the same count',
  check: 'Can be read either way',
  label: 'New label',
};
interface ReadingEntry {
  year: number;
  table: string;
  /** Line numbers, or "*" for every line of the table whose words changed that year and that no other entry names. */
  lines: string | string[];
  part: string;
  reading: string;
  why: string;
  topic?: string;
  /** The title kept its words and still counts something else: the new words of that year are not what shows it. */
  kept?: boolean;
}
const entries = readingsJson.readings as readonly ReadingEntry[];

// ---------------------------------------------------------------------------------------------
// The changes

export type Kind = 'title' | 'heading' | 'new' | 'ended' | 'moved' | 'box added' | 'box ended';
export interface Change {
  /** The first report year with the change. The year before it has the old words. */
  year: number;
  kind: Kind;
  table: string;
  line: string;
  /** HRSA's name of the column, for a heading or an answer box. */
  column: string;
  before: string;
  after: string;
  reading?: Reading;
  why: string;
  entry?: number;
}

let changesCache: readonly Change[] | undefined;
/** Every change of every line, from one year to the next. */
export function changes(): readonly Change[] {
  if (changesCache) return changesCache;
  const out: Change[] = [];
  const used = new Set<number>();
  const read = (year: number, table: string, line: string, part: 'title' | 'heading'): Pick<Change, 'reading' | 'why' | 'entry'> => {
    const mine = entries.map((e, i) => ({ e, i })).filter(({ e }) => e.year === year && e.table === table && e.part === part);
    const named = mine.filter(({ e }) => e.lines !== '*' && e.lines.includes(line));
    const hits = named.length ? named : mine.filter(({ e }) => e.lines === '*');
    const hit = hits[0];
    if (!hit || hits.length !== 1) throw new Error(`${year}: the ${part} of ${table}, line ${line} changed and has ${hits.length} readings. Read both and write one in src/data/health-centers/report-changes/readings.json`);
    if (!(hit.e.reading in READINGS)) throw new Error(`No reading "${hit.e.reading}"`);
    used.add(hit.i);
    return { reading: hit.e.reading as Reading, why: hit.e.why, entry: hit.i };
  };
  for (const year of reportYears().slice(1)) {
    const [was, is] = [formOf(year - 1), formOf(year)];
    const lost = [...was].filter(([key, l]) => letters(is.get(key)?.title ?? '') !== letters(l.title)).map(([, l]) => l);
    for (const [key, a] of was) {
      const b = is.get(key);
      const at = { year, table: a.table, line: a.line };
      if (!b) {
        out.push({ ...at, kind: 'ended', column: '', before: a.title, after: '', why: '' });
        continue;
      }
      const shared = [...a.boxes].flatMap(([column, box]) => (b.boxes.has(column) ? [{ column, a: box, b: b.boxes.get(column)! }] : []));
      const title = shared.find((c) => letters(c.a.title) !== letters(c.b.title));
      if (title) out.push({ ...at, kind: 'title', column: '', before: title.a.title, after: title.b.title, ...read(year, a.table, a.line, 'title') });
      for (const c of shared.filter((x) => letters(x.a.heading) !== letters(x.b.heading))) {
        out.push({ ...at, kind: 'heading', column: c.column, before: c.a.heading, after: c.b.heading, ...read(year, a.table, a.line, 'heading') });
      }
      for (const [column, box] of a.boxes) if (!b.boxes.has(column)) out.push({ ...at, kind: 'box ended', column, before: box.heading, after: '', why: '' });
      for (const [column, box] of b.boxes) if (!a.boxes.has(column)) out.push({ ...at, kind: 'box added', column, before: '', after: box.heading, why: '' });
    }
    for (const [key, b] of is) {
      if (was.has(key)) continue;
      const from = lost.filter((l) => l.table === b.table && letters(l.title) === letters(b.title));
      const at = { year, table: b.table, line: b.line, column: '' };
      if (from.length === 1) out.push({ ...at, kind: 'moved', before: from[0]!.title, after: b.title, why: `The number changed from ${from[0]!.line} to ${b.line}.` });
      else out.push({ ...at, kind: 'new', before: '', after: b.title, why: '' });
    }
  }
  const idle = entries.filter((_, i) => !used.has(i));
  if (idle.length) throw new Error(`${idle.length} readings in readings.json belong to no change, the first for ${idle[0]!.year}, ${idle[0]!.table}`);
  const slips = SLIPS.filter(([slip]) => !slipsUsed.has(slip));
  if (slips.length) throw new Error(`HRSA's file no longer has the slip "${slips[0]![0]}"`);
  changesCache = out;
  return out;
}
const of = (kind: Kind, year?: number): readonly Change[] => changes().filter((c) => c.kind === kind && (year === undefined || c.year === year));
const REWORDED: readonly Kind[] = ['title', 'heading'];
const RANK: readonly Reading[] = ['label', 'check', 'other'];

// ---------------------------------------------------------------------------------------------
// The counts

export type Fate = 'same' | Reading | 'ended';
/** What became of each line of the first year's report by the last: the reading that changes the count most stands for a line reworded more than once. */
export function fates(): ReadonlyMap<string, Fate> {
  const end = formOf(lastYear());
  const worst = new Map<string, Reading>();
  for (const c of changes()) {
    if (!c.reading) continue;
    const key = idOf(c.table, c.line);
    const had = worst.get(key);
    if (!had || RANK.indexOf(c.reading) > RANK.indexOf(had)) worst.set(key, c.reading);
  }
  return new Map([...formOf(firstYear()).keys()].map((key): [string, Fate] => [key, end.has(key) ? worst.get(key) ?? 'same' : 'ended']));
}
export interface Tally {
  lines: number;
  same: number;
  label: number;
  check: number;
  other: number;
  ended: number;
  /** Lines of the last year's report that the first did not have, without the ones that only moved. */
  added: number;
  moved: number;
  last: number;
}
/** The first year's lines sorted by what became of them, for one table or for the whole report. */
export function tally(table?: string): Tally {
  const mine = [...fates()].filter(([key]) => table === undefined || key.startsWith(`${table}|`)).map(([, f]) => f);
  const n = (f: Fate): number => mine.filter((x) => x === f).length;
  const [first, last] = [formOf(firstYear()), formOf(lastYear())];
  const fresh = [...last].filter(([key, l]) => !first.has(key) && (table === undefined || l.table === table));
  const moves = new Set(of('moved').map((c) => idOf(c.table, c.line)));
  const moved = fresh.filter(([key]) => moves.has(key)).length;
  return { lines: mine.length, same: n('same'), label: n('label'), check: n('check'), other: n('other'), ended: n('ended'), added: fresh.length - moved, moved, last: [...last.values()].filter((l) => table === undefined || l.table === table).length };
}
export interface YearTally {
  year: number;
  lines: number;
  added: number;
  ended: number;
  moved: number;
  titles: number;
  headings: number;
  /** Lines with a new title, a new heading or both. */
  reworded: number;
  boxesAdded: number;
  boxesEnded: number;
}
/** What changed in one year's report against the year before. */
export function yearTally(year: number): YearTally {
  const lines = (kinds: readonly Kind[]): number => new Set(changes().filter((c) => c.year === year && kinds.includes(c.kind)).map((c) => idOf(c.table, c.line))).size;
  return { year, lines: formOf(year).size, added: lines(['new']), ended: lines(['ended']), moved: lines(['moved']), titles: lines(['title']), headings: lines(['heading']), reworded: lines(REWORDED), boxesAdded: of('box added', year).length, boxesEnded: of('box ended', year).length };
}

// ---------------------------------------------------------------------------------------------
// HRSA's own list of fields

export interface ListCheck {
  year: number;
  listed: { removed: number; added: number };
  held: { removed: number; added: number };
  /** Fields that HRSA's list removes and that none of the files has, in any year. */
  neverHeld: readonly string[];
}
/** The lines HRSA's 2024 list removes, though its file for 2023 does not have them. */
export const NEVER_HELD = { year: 2024, table: 'Table 3B', from: '13', to: '26', fields: 16, sets: [{ from: '13', to: '19', asked: 'sexual orientation' }, { from: '20', to: '26', asked: 'gender identity' }] } as const;
/** HRSA's list of removed and added fields beside the fields in its files, for each year. */
export function listChecks(): readonly ListCheck[] {
  const list = parseCsv(hrsaListCsv).map((r) => ({ year: Number(r['file_year']), action: r['action']!, field: r['field']!.toLowerCase() }));
  const fields = (year: number): Set<string> => new Set(linesOf(year).map((l) => l.uiid.toLowerCase()));
  const ever = new Set(reportYears().flatMap((y) => [...fields(y)]));
  return reportYears().slice(1).map((year) => {
    const [was, is] = [fields(year - 1), fields(year)];
    const listed = (action: string): Set<string> => new Set(list.filter((r) => r.year === year && r.action === action).map((r) => r.field));
    const [removed, added] = [listed('removed'), listed('added')];
    const [gone, come] = [[...was].filter((f) => !is.has(f)), [...is].filter((f) => !was.has(f))];
    const neverHeld = [...removed].filter((f) => !gone.includes(f));
    const odd = [...neverHeld.filter((f) => ever.has(f)), ...gone.filter((f) => !removed.has(f)), ...come.filter((f) => !added.has(f)), ...[...added].filter((f) => !come.includes(f))];
    if (odd.length) throw new Error(`${year}: HRSA's list of fields and its files disagree on ${odd.join(', ')}`);
    if (neverHeld.length !== (year === NEVER_HELD.year ? NEVER_HELD.fields : 0)) throw new Error(`${year}: HRSA's list removes ${neverHeld.length} fields that no file has`);
    return { year, listed: { removed: removed.size, added: added.size }, held: { removed: gone.length, added: come.length }, neverHeld };
  });
}

// ---------------------------------------------------------------------------------------------
// What the documents add

export const DOCUMENTS = documentsJson.documents;
export interface Hidden {
  /** The two reports, or the two manuals, that the break lies between. */
  from: number;
  to: number;
  table: string;
  lines: string[];
  topic?: string;
  why: string;
  /** Where HRSA says so: the manual and its page. */
  source?: string;
}
/** A break between two manuals of which the first is older than the first report held: it may lie before that report. */
export const mayBeEarlier = (h: Hidden): boolean => h.from < firstYear();
export const betweenWords = (h: Hidden): string => (mayBeEarlier(h) ? `Between HRSA’s ${h.from} and ${h.to} manuals, so it may lie before ${firstYear()}` : `Between ${h.from} and ${h.to}`);
/** The lines of a list, each one in every report the break can lie in. */
function hiddenOf(list: readonly Hidden[]): readonly Hidden[] {
  for (const h of list) {
    const years = reportYears().filter((y) => y >= h.from && y <= h.to);
    if (h.from >= h.to || years[years.length - 1] !== h.to) throw new Error(`${h.table}: no report for ${h.to}`);
    for (const line of h.lines) {
      const key = idOf(h.table, line);
      for (const y of years) if (!formOf(y).has(key)) throw new Error(`${h.table}, line ${line} is not in the ${y} report`);
      const told = changes().some((c) => idOf(c.table, c.line) === key && c.year > h.from && c.year <= h.to && (c.reading === 'other' || (c.kind === 'title' && !mayBeEarlier(h))));
      if (told) throw new Error(`${h.table}, line ${line} has a new title between ${h.from} and ${h.to}, so its words may show the break`);
    }
  }
  return list;
}
/** Lines that count something else with no word of it in their title. */
export const hiddenBreaks = (): readonly (Hidden & { topic: string })[] => hiddenOf(documentsJson.same_words) as readonly (Hidden & { topic: string })[];
/** Lines that sort patients by age: HRSA moved the day for taking a patient's age. */
export const ageDay = (): readonly Hidden[] => hiddenOf(documentsJson.age_day);
/** Lines of the first report with the same words in every year, where HRSA's manuals change what goes on them after that report. */
export const quietLines = (): readonly string[] => {
  const known = fates();
  return [...new Set(hiddenBreaks().filter((h) => !mayBeEarlier(h)).flatMap((h) => h.lines.map((l) => idOf(h.table, l))))].filter((key) => known.get(key) === 'same');
};
export interface EndedLine {
  table: string;
  lines: string[];
  last: number;
  asked: string;
  means: string;
  page?: number;
  quote?: string;
}
/** Every line that ended, with what that means for a reader. */
export function endedLines(): readonly EndedLine[] {
  const gone = of('ended');
  const rows = (documentsJson.ended as (Omit<EndedLine, 'last' | 'asked'> & { topic?: string })[]).map((e) => {
    const mine = gone.filter((c) => c.table === e.table && e.lines.includes(c.line));
    if (mine.length !== e.lines.length || new Set(mine.map((c) => c.year)).size !== 1) throw new Error(`${e.table}, ${e.lines.join(', ')} did not end together`);
    if (e.lines.length > 1 && !e.topic) throw new Error(`${e.table}, ${e.lines.join(', ')} needs words for the group`);
    return { ...e, last: mine[0]!.year - 1, asked: e.topic ?? tidy(mine[0]!.before) };
  });
  if (rows.reduce((n, r) => n + r.lines.length, 0) !== gone.length) throw new Error('A line ended and documents.json does not say what that means for a reader');
  return rows;
}
export interface NewLines {
  year: number;
  table: string;
  lines: string[];
  what: string;
}
/** Every new line in plain words, grouped as the report groups them. */
export function newLines(): readonly NewLines[] {
  const fresh = of('new');
  const rows = (documentsJson.new as { year: number; table: string; lines: string | string[]; what: string }[]).map((e) => {
    const mine = fresh.filter((c) => c.year === e.year && c.table === e.table && (e.lines === '*' || e.lines.includes(c.line))).map((c) => c.line);
    if (mine.length === 0 || (e.lines !== '*' && mine.length !== e.lines.length)) throw new Error(`${e.year}: ${e.table} has no new line ${String(e.lines)}`);
    return { ...e, lines: mine };
  });
  if (rows.reduce((n, r) => n + r.lines.length, 0) !== fresh.length) throw new Error('A line is new and documents.json does not say what it asks');
  return rows;
}
export interface Dropped {
  table: string;
  lines: string[];
  /** Those that the notice of June 2026 does not name. */
  unnamed: readonly string[];
  what: string;
  of: number;
}
/** The lines of the 2025 report that HRSA's approved form for 2026 does not have. A line with only a new number is not one. */
export function notIn2026(): readonly Dropped[] {
  if (lastYear() !== 2025) throw new Error('HRSA’s file for 2026 is here: the build now finds the lines that ended itself. Take out this list and its section of the page');
  return (documentsJson.not_in_2026 as (Omit<Dropped, 'of' | 'unnamed'> & { unnamed?: string[] })[]).map((p) => {
    for (const line of p.lines) if (!formOf(lastYear()).has(idOf(p.table, line))) throw new Error(`${p.table}, line ${line} is not in the ${lastYear()} report`);
    if (new Set(p.lines).size !== p.lines.length) throw new Error(`${p.table} names a line twice`);
    const unnamed = p.unnamed ?? [];
    if (unnamed.some((l) => !p.lines.includes(l))) throw new Error(`${p.table}: a line the notice does not name is not on the list`);
    return { ...p, unnamed, of: tally(p.table).last };
  });
}

// ---------------------------------------------------------------------------------------------
// The words for the page: the changed part of a title, and the changes in groups

const WHOLE = 16;
const AROUND = 4;
/** The changed parts of two titles with a few words on each side, and "…" where words are left out. A short title is shown whole. */
export function changedPart(before: string, after: string): { before: string; after: string } {
  const [a, b] = [tidy(before).split(' '), tidy(after).split(' ')];
  if (!before || !after || Math.max(a.length, b.length) <= WHOLE) return { before: tidy(before), after: tidy(after) };
  const same = (i: number, j: number): boolean => letters(a[i]!) === letters(b[j]!);
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) best[i]![j] = same(i, j) ? best[i + 1]![j + 1]! + 1 : Math.max(best[i + 1]![j]!, best[i]![j + 1]!);
  const [keepA, keepB] = [new Set<number>(), new Set<number>()];
  const near = (keep: Set<number>, at: number): void => { for (let k = at - AROUND; k < at + AROUND; k++) keep.add(k); };
  for (let i = 0, j = 0; i < a.length || j < b.length; ) {
    if (i < a.length && j < b.length && same(i, j)) { i++; j++; continue; }
    near(keepA, i);
    near(keepB, j);
    if (j >= b.length || (i < a.length && best[i + 1]![j]! >= best[i]![j + 1]!)) keepA.add(i++);
    else keepB.add(j++);
    near(keepA, i);
    near(keepB, j);
  }
  const cut = (words: readonly string[], keep: ReadonlySet<number>): string => {
    const out: string[] = [];
    words.forEach((w, i) => { if (keep.has(i)) out.push(w); else if (out[out.length - 1] !== '…') out.push('…'); });
    return out.join(' ');
  };
  return { before: cut(a, keepA), after: cut(b, keepB) };
}

export interface ChangeGroup {
  year: number;
  table: string;
  kind: Kind;
  lines: string[];
  before: string;
  after: string;
  reading?: Reading;
  why: string;
  topic?: string;
  kept?: boolean;
}
/** The changes of words, one row for each change that several lines share: the same table, year, words before and words after. */
export function wordGroups(): readonly ChangeGroup[] {
  const out = new Map<string, ChangeGroup>();
  for (const c of changes()) {
    if (!REWORDED.includes(c.kind)) continue;
    const part = changedPart(c.before, c.after);
    const key = [c.year, c.table, c.kind, c.entry, part.before, part.after].join('|');
    const had = out.get(key);
    const { topic, kept } = entries[c.entry!]!;
    if (had) { if (!had.lines.includes(c.line)) had.lines.push(c.line); }
    else out.set(key, { year: c.year, table: c.table, kind: c.kind, lines: [c.line], ...part, reading: c.reading!, why: c.why, ...(topic ? { topic } : {}), ...(kept ? { kept } : {}) });
  }
  return [...out.values()].sort((x, y) => y.year - x.year || TABLES.indexOf(x.table) - TABLES.indexOf(y.table));
}
/** The changes after which a line counts something else, one row for each line and year: the title's words where both changed. */
export function otherCounts(): readonly (ChangeGroup & { topic: string })[] {
  const seen = new Set<string>();
  return wordGroups().filter((g) => g.reading === 'other').sort((x, y) => x.year - y.year || (x.kind === 'title' ? -1 : 1) - (y.kind === 'title' ? -1 : 1)).flatMap((g) => {
    const key = `${g.year}|${g.table}|${g.lines.join(',')}`;
    if (seen.has(key)) return [];
    seen.add(key);
    if (!g.topic) throw new Error(`${g.year}: ${g.table}, line ${g.lines.join(', ')} counts something else and has no topic`);
    const title = g.kept ? { before: tidy(formOf(g.year).get(idOf(g.table, g.lines[0]!))!.title), after: 'The same title' } : {};
    return [{ ...g, ...title, topic: g.topic }];
  });
}

/** What a measure or a question is about, in a few words: its title is long, and a row shows only the part that changed. */
export const SUBJECTS: Readonly<Record<string, Readonly<Record<string, string>>>> = documentsJson.subjects;

/** One row of the full list: a change that several lines share, with what stood before, what stands now, and ClinX's reading. */
export interface ChangeRow {
  year: number;
  table: string;
  lines: readonly string[];
  /** The year whose form has these line numbers. */
  form: number;
  part: 'Title' | 'Column heading' | 'Line' | 'Answer box';
  /** What the line is about, where the words shown do not say it. */
  subject?: string;
  before: string;
  after: string;
  reading: string;
  why: string;
}
/** Everyday words beside HRSA's, for the search only: a reader types "blood pressure" where HRSA writes "hypertension". */
const EVERYDAY = Object.entries(documentsJson.everyday as Readonly<Record<string, string>>);
/**
 * What the search finds a row by besides the words it shows: the number and the full title of every line it stands for,
 * since a row can stand for 105 lines and name none, and a long title is cut. Each word once.
 */
export function searchText(r: ChangeRow): string {
  const years = [r.year - 1, r.year].filter((y) => reportYears().includes(y));
  const titles = r.lines.flatMap((l) => [l, ...years.map((y) => tidy(formOf(y).get(idOf(r.table, l))?.title ?? ''))]);
  const words = [r.table, ...titles, r.subject ?? '', r.before, r.after].join(' ').toLowerCase();
  const also = EVERYDAY.filter(([word]) => words.includes(word)).map(([, more]) => more);
  return [...new Set([...titles, ...also].join(' ').toLowerCase().split(/[\s,;:()“”]+/).filter(Boolean))].join(' ');
}
/** Every change, the latest report first, in the order of the tables. */
export function changeRows(): readonly ChangeRow[] {
  const subjectOf = (g: ChangeGroup): { subject?: string } => {
    const mine = SUBJECTS[g.table];
    if (mine && g.lines.length === 1) {
      const subject = mine[g.lines[0]!];
      if (!subject) throw new Error(`${g.table}, line ${g.lines[0]} got new words: say in documents.json what it is about`);
      return { subject };
    }
    return g.kind === 'heading' && g.topic ? { subject: g.topic } : {};
  };
  const words = wordGroups().map((g): ChangeRow => ({ ...subjectOf(g), year: g.year, table: g.table, lines: g.lines, form: g.year, part: g.kind === 'title' ? 'Title' : 'Column heading', before: g.before, after: g.after, reading: READINGS[g.reading!], why: g.why }));
  const ended = endedLines().map((e): ChangeRow => ({ year: e.last + 1, table: e.table, lines: e.lines, form: e.last, part: 'Line', before: e.asked, after: 'No such line', reading: `Ended after ${e.last}`, why: e.means }));
  const fresh = newLines().map((n): ChangeRow => ({ year: n.year, table: n.table, lines: n.lines, form: n.year, part: 'Line', before: 'No such line', after: n.what, reading: `Starts in ${n.year}`, why: 'Nothing earlier to compare.' }));
  const moved = of('moved').map((c): ChangeRow => ({ year: c.year, table: c.table, lines: [c.line], form: c.year, part: 'Line', before: tidy(c.before), after: tidy(c.after), reading: 'New number, same title', why: c.why }));
  const boxes = (documentsJson.boxes as { year: number; table: string; kind: string; what: string; why: string }[]).map((b): ChangeRow => {
    const mine = of(b.kind as Kind, b.year).filter((c) => c.table === b.table);
    if (!mine.length) throw new Error(`${b.year}: ${b.table} has no ${b.kind}`);
    const added = b.kind === 'box added';
    return { year: b.year, table: b.table, lines: [...new Set(mine.map((c) => c.line))], form: b.year, part: 'Answer box', before: added ? 'No such box' : b.what, after: added ? b.what : 'No such box', reading: added ? 'New answer box' : 'Answer box ended', why: b.why };
  });
  const held = new Set(boxes.map((b) => `${b.year}|${b.table}`));
  for (const c of changes()) if (c.kind.startsWith('box') && !held.has(`${c.year}|${c.table}`)) throw new Error(`${c.year}: ${c.table} gained or lost an answer box, and documents.json does not say which`);
  return [...words, ...ended, ...fresh, ...moved, ...boxes].sort((x, y) => y.year - x.year || TABLES.indexOf(x.table) - TABLES.indexOf(y.table));
}

// ---------------------------------------------------------------------------------------------
// Downloads

const quote = (v: string | number): string => (/[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
const csv = (rows: readonly (readonly (string | number)[])[]): string => `${rows.map((r) => r.map(quote).join(',')).join('\n')}\n`;
const KIND_WORDS: Readonly<Record<Kind, string>> = { title: 'new words in the title', heading: 'new words in the column heading', new: 'new line', ended: 'line ended', moved: 'line moved', 'box added': 'answer box added', 'box ended': 'answer box ended' };
const changesCsv = (): string => csv([['report_year', 'year_before', 'table', 'line', 'column', 'what_changed', 'words_before', 'words_after', 'clinx_reading', 'reason'], ...changes().map((c) => [c.year, c.year - 1, c.table, c.line, c.column, KIND_WORDS[c.kind], c.before, c.after, c.reading ? READINGS[c.reading] : '', c.why])]);
function linesCsv(): string {
  const years = reportYears();
  const keys = [...new Set(years.flatMap((y) => [...formOf(y).keys()]))];
  const known = fates();
  const hidden = [...hiddenBreaks(), ...ageDay()];
  const breaksOf = (table: string, line: string): string => hidden.filter((h) => h.table === table && h.lines.includes(line)).map((h) => `${betweenWords(h)}: ${h.why.replace(/\.$/, '')}${h.source ? ` (${h.source})` : ''}.`).join(' ');
  const words: Readonly<Record<Fate, string>> = { same: 'Same words in every year', ...READINGS, ended: 'Ended' };
  const rows = keys.map((key) => {
    const held = years.filter((y) => formOf(y).has(key));
    const latest = formOf(held[held.length - 1]!).get(key)!;
    const fate = known.get(key);
    return [latest.table, latest.line, held[0]!, held[held.length - 1]!, ...years.map((y) => (held.includes(y) ? 'yes' : 'no')), fate ? words[fate] : 'Not in the first report', latest.title, breaksOf(latest.table, latest.line)];
  });
  return csv([['table', 'line', 'first_report', 'last_report', ...years.map((y) => `in_${y}`), `since_${years[0]}`, 'latest_title', 'known_break'], ...rows.sort((x, y) => TABLES.indexOf(String(x[0])) - TABLES.indexOf(String(y[0])))]);
}
export const REPORT_CHANGE_FILES: readonly { name: string; what: string; text: () => string }[] = [
  { name: 'changes.csv', what: 'Every change of every line: the report year, HRSA’s full words before and after, ClinX’s reading and the reason for it', text: changesCsv },
  { name: 'lines.csv', what: 'Every line of the report, the years it was in, its latest title, what became of it, and any break ClinX found that its words do not show', text: linesCsv },
];
const texts = new Map<string, string>();
/** The text of one download. */
export function reportChangeFile(name: string): string {
  let text = texts.get(name);
  if (text === undefined) {
    const file = REPORT_CHANGE_FILES.find((f) => f.name === name);
    if (!file) throw new Error(`No download ${name}`);
    text = file.text();
    texts.set(name, text);
  }
  return text;
}
