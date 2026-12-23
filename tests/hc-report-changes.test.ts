import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BANNED } from '../scripts/hc/printed-words.mjs';
import { parseCsv } from '../src/lib/csv';
import { plain as searched, searchWords } from '../src/scripts/filter-words';
import {
  NEVER_HELD,
  READINGS,
  REPORT_CHANGE_FILES,
  SUBJECTS,
  TABLES,
  ageDay,
  betweenWords,
  changeRows,
  changedPart,
  changes,
  endedLines,
  fates,
  firstYear,
  formOf,
  hiddenBreaks,
  lastYear,
  lineWords,
  listChecks,
  newLines,
  notIn2026,
  otherCounts,
  quietLines,
  reportChangeFile,
  reportYears,
  searchText,
  tally,
  tidy,
  whereWords,
  wordGroups,
  yearTally,
  type Kind,
} from '../src/lib/hc-report-changes';
import page from '../src/pages/health-centers/report-changes/index.astro?raw';

// The second count. It shares no code with src/lib/hc-report-changes.ts but the CSV reader: it splits HRSA's field names
// at the underscore, keeps one flat list of fields for each year, and works out every kind of change from sets of fields.
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...path: string[]): string => readFileSync(join(root, 'src', 'data', 'health-centers', ...path), 'utf8');
interface Field { field: string; table: string; at: string; column: string; title: string; heading: string }
const SAME: [RegExp, string][] = [[/midwives,[12]/g, 'midwives,'], [/Public Housing1/g, 'Public Housing']];
const plain = (words: string): string => SAME.reduce((t, [from, to]) => t.replace(from, to), words).toLowerCase().split(/[^a-z0-9]+/).join('');
const books = new Map<number, Field[]>();
for (const r of parseCsv(read('records', 'lines.csv'))) {
  const [, line, ...column] = r['uiid']!.toLowerCase().split('_');
  const year = Number(r['year']);
  if (!books.has(year)) books.set(year, []);
  books.get(year)!.push({ field: r['uiid']!.toLowerCase(), table: r['table_name']!, at: `${r['table_name']}|${line!.slice(1)}`, column: column.join('_'), title: plain(r['line_title']!), heading: plain(r['column_title']!) });
}
const years = [...books.keys()].sort();
const linesOf = (year: number): Set<string> => new Set(books.get(year)!.map((f) => f.at));
const minus = <T,>(a: Iterable<T>, b: ReadonlySet<T>): T[] => [...new Set(a)].filter((x) => !b.has(x));
const titleAt = (year: number, at: string): string => books.get(year)!.find((f) => f.at === at)!.title;
/** One year against the year before: the lines, and the fields, of each kind of change. */
const seconds = new Map<number, Record<Kind, string[]>>();
function second(year: number): Record<Kind, string[]> {
  const had = seconds.get(year);
  if (had) return had;
  const [was, is] = [books.get(year - 1)!, books.get(year)!];
  const [before, now] = [linesOf(year - 1), linesOf(year)];
  const old = new Map(was.map((f) => [f.field, f]));
  const kept = is.filter((f) => old.has(f.field));
  const fresh = minus(now, before);
  // A line has moved when its title is another line's title of the year before, and that number no longer has it.
  const moved = fresh.filter((at) => [...before].some((o) => o.split('|')[0] === at.split('|')[0] && titleAt(year - 1, o) === titleAt(year, at) && (!now.has(o) || titleAt(year, o) !== titleAt(year - 1, o))));
  const found: Record<Kind, string[]> = {
    title: [...new Set(kept.filter((f) => old.get(f.field)!.title !== f.title).map((f) => f.at))],
    heading: [...new Set(kept.filter((f) => old.get(f.field)!.heading !== f.heading).map((f) => f.at))],
    new: minus(fresh, new Set(moved)),
    ended: minus(before, now),
    moved,
    'box added': is.filter((f) => before.has(f.at) && !old.has(f.field)).map((f) => f.field),
    'box ended': was.filter((f) => now.has(f.at) && !is.some((g) => g.field === f.field)).map((f) => f.field),
  };
  seconds.set(year, found);
  return found;
}
const KINDS: Kind[] = ['title', 'heading', 'new', 'ended', 'moved', 'box added', 'box ended'];
const readings = (JSON.parse(read('report-changes', 'readings.json')) as { readings: { year: number; table: string; lines: '*' | string[]; part: string; reading: string; why: string }[] }).readings;
/** The reading of one change, looked up in the file itself: the entry that names the line, or the one for the whole table. */
function readingOf(year: number, at: string, part: string): string {
  const [table, line] = at.split('|') as [string, string];
  const mine = readings.filter((r) => r.year === year && r.table === table && r.part === part);
  const named = mine.filter((r) => Array.isArray(r.lines) && r.lines.includes(line));
  const found = named.length > 0 ? named : mine.filter((r) => r.lines === '*');
  expect(found, `${year} ${at} ${part}`).toHaveLength(1);
  return found[0]!.reading;
}

describe('the changes, counted a second time from HRSA’s list of fields', () => {
  it('are the same lines for every kind and every year', () => {
    expect([...reportYears()]).toEqual(years);
    for (const year of years.slice(1)) {
      const counted = second(year);
      for (const kind of KINDS) {
        const box = kind.startsWith('box');
        const mine = changes().filter((c) => c.year === year && c.kind === kind).map((c) => (box ? `${c.table}|${c.line}|${c.column}` : `${c.table}|${c.line}`));
        const theirs = box ? counted[kind].map((f) => { const b = [...books.get(year)!, ...books.get(year - 1)!].find((x) => x.field === f)!; return `${b.at}|${b.column}`; }) : counted[kind];
        expect([...new Set(mine)].sort(), `${year} ${kind}`).toEqual([...theirs].sort());
      }
      const t = yearTally(year);
      expect(t.lines).toBe(linesOf(year).size);
      expect([t.added, t.ended, t.moved, t.titles, t.headings, t.boxesAdded, t.boxesEnded]).toEqual([counted.new.length, counted.ended.length, counted.moved.length, counted.title.length, counted.heading.length, counted['box added'].length, counted['box ended'].length]);
      expect(t.reworded).toBe(new Set([...counted.title, ...counted.heading]).size);
    }
  });

  it('are the counts read by a person on 22 December 2026', () => {
    // Year: lines, new, ended, moved, titles, headings, answer boxes added and ended. A later file does not change these.
    const known: Record<number, number[]> = { 2022: [394, 2, 3, 0, 16, 61, 0, 0], 2023: [493, 108, 10, 1, 31, 25, 50, 1], 2024: [494, 1, 0, 0, 23, 1, 0, 0], 2025: [494, 5, 5, 0, 26, 105, 3, 0] };
    expect(formOf(2021).size).toBe(395);
    for (const [year, n] of Object.entries(known)) {
      const t = yearTally(Number(year));
      expect([t.lines, t.added, t.ended, t.moved, t.titles, t.headings, t.boxesAdded, t.boxesEnded], year).toEqual(n);
    }
  });

  it('sort every line of the first report by what became of it, in the whole and in each table', () => {
    const [first, last] = [linesOf(firstYear()), linesOf(lastYear())];
    const found = new Map<string, Set<string>>();
    for (const year of years.slice(1)) {
      const c = second(year);
      for (const part of ['title', 'heading'] as const) for (const at of c[part]) found.set(at, (found.get(at) ?? new Set()).add(readingOf(year, at, part)));
    }
    const fateOf = (at: string): string => (!last.has(at) ? 'ended' : ['other', 'check', 'label'].find((r) => found.get(at)?.has(r)) ?? 'same');
    const moved = new Set(years.slice(1).flatMap((y) => second(y).moved));
    for (const table of [undefined, ...TABLES]) {
      const of = (set: ReadonlySet<string>): string[] => [...set].filter((at) => table === undefined || at.startsWith(`${table}|`));
      const n = (fate: string): number => of(first).filter((at) => fateOf(at) === fate).length;
      const fresh = of(last).filter((at) => !first.has(at));
      const t = tally(table);
      expect(t, table).toEqual({ lines: of(first).length, same: n('same'), label: n('label'), check: n('check'), other: n('other'), ended: n('ended'), added: fresh.filter((at) => !moved.has(at)).length, moved: fresh.filter((at) => moved.has(at)).length, last: of(last).length });
      expect(t.same + t.label + t.check + t.other + t.ended).toBe(t.lines);
      expect(t.lines - t.ended + t.added + t.moved).toBe(t.last);
    }
    for (const [at, fate] of fates()) expect(fate, at).toBe(fateOf(at));
  });

  it('agree with HRSA’s own list of fields removed and added, but for the sixteen fields no file has', () => {
    const list = parseCsv(read('report-changes', 'hrsa-list.csv'));
    for (const check of listChecks()) {
      const [was, is] = [check.year - 1, check.year].map((y) => new Set(books.get(y)!.map((f) => f.field))) as [Set<string>, Set<string>];
      const of = (action: string): string[] => list.filter((r) => Number(r['file_year']) === check.year && r['action'] === action).map((r) => r['field']!.toLowerCase());
      expect(minus(of('added'), is)).toEqual([]);
      expect([...new Set(of('added'))].sort()).toEqual(minus(is, was).sort());
      const unknown = minus(of('removed'), was);
      expect(minus(of('removed'), new Set(unknown)).sort()).toEqual(minus(was, is).sort());
      expect(unknown).toHaveLength(check.year === NEVER_HELD.year ? 16 : 0);
      expect([...check.neverHeld].sort()).toEqual([...unknown].sort());
      const lines = unknown.map((f) => Number(/^t3b_l(\d+)/.exec(f)![1]));
      if (lines.length) expect([Math.min(...lines), Math.max(...lines)]).toEqual([13, 26]);
      expect(check.listed).toEqual({ removed: new Set(of('removed')).size, added: new Set(of('added')).size });
    }
    // The report for 2025 lost six fields on five lines and gained fifteen: five new lines, and three boxes on lines that were there.
    expect(listChecks().find((c) => c.year === 2025)).toMatchObject({ listed: { removed: 6, added: 15 }, held: { removed: 6, added: 15 } });
  });
});

describe('the readings', () => {
  it('are one for each change of words, with a reason, and none is left over', () => {
    const used = new Set(changes().filter((c) => c.reading).map((c) => c.entry));
    expect(used.size).toBe(readings.length);
    for (const c of changes()) {
      expect(Boolean(c.reading), `${c.year} ${c.table} ${c.line}`).toBe(c.kind === 'title' || c.kind === 'heading');
      if (c.reading) expect(c.reading).toBe(readingOf(c.year, `${c.table}|${c.line}`, c.kind));
    }
    for (const r of readings) {
      expect(Object.keys(READINGS)).toContain(r.reading);
      expect(r.why).toMatch(/[.”]$/);
    }
  });

  it('give a page topic to each change after which a line does not count the same thing', () => {
    const rows = otherCounts();
    const covered = new Set(rows.flatMap((r) => r.lines.map((l) => `${r.year}|${r.table}|${l}`)));
    const counted = new Set(changes().filter((c) => c.reading === 'other').map((c) => `${c.year}|${c.table}|${c.line}`));
    expect([...covered].sort()).toEqual([...counted].sort());
    expect(rows.flatMap((r) => r.lines).length).toBe(counted.size);
  });
});

describe('the rows of the page', () => {
  it('hold every change', () => {
    const inGroups = wordGroups().reduce((n, g) => n + g.lines.length, 0);
    // A line with two headings changed in the same way is one line of a group, so lines are counted, not headings.
    expect(inGroups).toBeGreaterThanOrEqual(new Set(changes().filter((c) => c.reading).map((c) => `${c.year}|${c.table}|${c.line}|${c.kind}`)).size);
    const rows = changeRows();
    const held = new Set(rows.flatMap((r) => r.lines.map((l) => `${r.year}|${r.table}|${l}|${r.part}`)));
    const PART: Record<Kind, string> = { title: 'Title', heading: 'Column heading', new: 'Line', ended: 'Line', moved: 'Line', 'box added': 'Answer box', 'box ended': 'Answer box' };
    const counted = new Set(changes().map((c) => `${c.year}|${c.table}|${c.line}|${PART[c.kind]}`));
    expect([...held].sort()).toEqual([...counted].sort());
    expect(rows.map((r) => r.year)).toEqual([...rows.map((r) => r.year)].sort((a, b) => b - a));
    for (const r of rows) for (const words of [r.before, r.after, r.reading, r.why]) expect(words.trim(), `${r.year} ${r.table}`).not.toBe('');
  });

  it('say what a measure or a question is about where only a part of its title is shown', () => {
    const rows = changeRows();
    for (const r of rows.filter((x) => x.before.startsWith('…') || x.after.startsWith('…'))) expect(r.subject, `${r.year} ${r.table} ${r.lines.join(' ')}`).toBeTruthy();
    // No subject is left over.
    for (const [table, of] of Object.entries(SUBJECTS)) for (const line of Object.keys(of)) expect(rows.some((r) => r.table === table && r.lines.includes(line) && r.part !== 'Line'), `${table} ${line}`).toBe(true);
    const about = (word: string) => rows.filter((r) => r.table === 'ODE' && r.subject?.includes(word)).map((r) => `${r.lines[0]} ${r.year}`);
    expect(about('Opioid')).toEqual(['1a 2025', '1b 2025', '1a 2024', '1a 2023', '1b 2023', '1a 2022']);
  });

  it('say what the end of each line means, and what each new line asks', () => {
    const ends = years.slice(1).flatMap((y) => second(y).ended);
    expect(endedLines().flatMap((e) => e.lines.map((l) => `${e.table}|${l}`)).sort()).toEqual([...ends].sort());
    const starts = years.slice(1).flatMap((y) => second(y).new.map((at) => `${y}|${at}`));
    expect(newLines().flatMap((n) => n.lines.map((l) => `${n.year}|${n.table}|${l}`)).sort()).toEqual([...starts].sort());
    for (const e of endedLines()) if (e.quote) expect(e.page).toBeGreaterThan(0);
  });

  it('name a break the words do not show only where the title stayed the same, or where two manuals show it', () => {
    for (const h of [...hiddenBreaks(), ...ageDay()]) for (const line of h.lines) {
      const at = `${h.table}|${line}`;
      const held = years.filter((y) => y >= h.from && y <= h.to);
      expect(held.length, at).toBeGreaterThan(1);
      if (h.from >= firstYear()) expect(new Set(held.map((y) => titleAt(y, at))).size, at).toBe(1);
      else expect([h.from, h.to, betweenWords(h)]).toEqual([2020, 2023, 'Between HRSA’s 2020 and 2023 manuals, so it may lie before 2021']);
    }
    // Table 3A but for its total, and every line of Table 4 with a column for children.
    const [three, four] = [ageDay().find((h) => h.table === 'Table 3A')!, ageDay().find((h) => h.table === 'Table 4')!];
    expect(three.lines.map((l) => `Table 3A|${l}`).sort()).toEqual([...linesOf(2021)].filter((at) => at.startsWith('Table 3A|') && !titleAt(2021, at).startsWith('total')).sort());
    expect([...four.lines].sort()).toEqual([...new Set(books.get(2021)!.filter((f) => f.table === 'Table 4' && f.heading.startsWith('017years')).map((f) => f.at.split('|')[1]!))].sort());
  });

  it('count the lines of the first screen: 20 with another count, 18 that ended, and at least 15 with the same words', () => {
    const t = tally();
    expect([t.lines, t.same, t.label, t.check, t.other, t.ended]).toEqual([395, 275, 60, 22, 20, 18]);
    // "At least 1 in 11": 38 of 395 lines.
    expect((t.other + t.ended) * 11).toBeGreaterThanOrEqual(t.lines);
    const manual = (JSON.parse(read('report-changes', 'documents.json')) as { same_words: { from: number; table: string; lines: string[] }[] }).same_words.filter((h) => h.from >= 2021);
    const unchanged = new Set(manual.flatMap((h) => h.lines.map((l) => `${h.table}|${l}`)).filter((at) => years.every((y) => linesOf(y).has(at)) && years.slice(1).every((y) => !second(y).title.includes(at) && !second(y).heading.includes(at))));
    expect(unchanged.size).toBe(15);
    expect([...quietLines()].sort()).toEqual([...unchanged].sort());
  });

  it('count the lines that are not in the 2026 form once each: the 73 of the June notice and five it does not name', () => {
    const dropped = notIn2026();
    const lines = dropped.flatMap((p) => p.lines.map((l) => `${p.table}|${l}`));
    expect(new Set(lines).size).toBe(lines.length);
    expect(lines.length).toBe(78);
    expect(lines.length - dropped.flatMap((p) => p.unnamed).length).toBe(73);
    for (const at of lines) expect(linesOf(2025).has(at), at).toBe(true);
    expect(Object.fromEntries(dropped.map((p) => [p.table, p.lines.length]))).toEqual({ 'Table 4': 3, 'Table 5': 13, 'Table 6A': 11, 'Table 8A': 12, 'Table 9D': 12, 'Table 9E': 12, 'Table HIT': 14, ODE: 1 });
  });
});

describe('the search', () => {
  /** What the page's own filter does with a row: its words and its hidden words, and every word typed must be there. */
  const texts = changeRows().map((r) => ({ r, text: searched([whereWords(r.table, r.lines, r.form), r.subject ?? '', `${r.year} report, ${r.part}`, r.before, r.after, r.reading, r.why, searchText(r)].join(' ')) }));
  const find = (typed: string) => texts.filter(({ text }) => searchWords(typed).every((w) => text.includes(w))).map(({ r }) => r);

  it('finds the words a clinic would type', () => {
    for (const typed of ['mammogram', 'dental', 'depression', 'blood pressure', 'diabetes', 'HIV', 'vaccines', 'homeless', 'Spanish', 'pharmacy', 'oral exam', 'line 28', 'colonoscopy', 'pap test', 'smoking', 'farmworkers', 'birth control', 'well child', 'cholesterol', 'suboxone', 'interpreter', 'social determinants', 'birth weight', 'mental health']) expect(find(typed).length, typed).toBeGreaterThan(0);
  });

  it('finds every line whose words changed by its number and by each word of its title', () => {
    for (const c of changes().filter((x) => x.kind === 'title' || x.kind === 'heading')) {
      const title = tidy(formOf(c.year).get(`${c.table}|${c.line}`)!.title);
      const hits = find(`${c.line} ${title.split(/[\s,;:()“”]+/).join(' ')}`);
      expect(hits.some((r) => r.year === c.year && r.table === c.table && r.lines.includes(c.line)), `${c.year} ${c.table} ${c.line}`).toBe(true);
    }
  });
});

describe('the sample of 70 charts', () => {
  it('leaves a smaller pile at exactly 70 after 2021, and not an empty one', () => {
    // The reason given for Table 6B in 2022 says so. Only centers are counted: with 70 in column b on one of twelve lines.
    const lines = ['10', '11', '11a', '12', '13', '17a', '18', '20', '20a', '21', '21a', '22'];
    const fields = lines.map((l) => `t6b_l${l}_cb`);
    const folder = join(root, 'src', 'data', 'health-centers', 'records', 'centers');
    const at70 = new Map(years.map((y) => [y, 0]));
    for (const name of readdirSync(folder)) {
      const center = JSON.parse(readFileSync(join(folder, name), 'utf8')) as { years: Record<string, { values: Record<string, unknown> }> };
      for (const y of years) {
        const values = Object.entries(center.years[y]?.values ?? {});
        if (values.some(([k, v]) => fields.includes(k.toLowerCase()) && Number(v) === 70)) at70.set(y, at70.get(y)! + 1);
      }
    }
    expect([...at70.values()]).toEqual([101, 34, 26, 24, 15]);
    const fate = fates();
    expect(lines.map((l) => fate.get(`Table 6B|${l}`))).toEqual(lines.map(() => 'check'));
  }, 60_000);
});

describe('the words for a line and for a change', () => {
  it('name lines in the order of the form', () => {
    expect(lineWords('Table 9E', ['1p'], 2024)).toBe('line 1p');
    expect(lineWords('Table 9E', ['1n', '1l', '1m'], 2024)).toBe('lines 1l to 1n');
    expect(lineWords('Table 9E', ['1l', '3b'], 2024)).toBe('lines 1l and 3b');
    expect(whereWords('Table HIT', ['1d'], 2021)).toBe('Health IT form, question 1d');
    expect(() => lineWords('Table 9E', ['1l'], 2025)).toThrow(/has no line/);
  });

  it('show a short title whole, and a long one with every word that changed', () => {
    expect(changedPart('Dental Services', 'Oral Health Services')).toEqual({ before: 'Dental Services', after: 'Oral Health Services' });
    const long = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen';
    const cut = changedPart(long, long.replace('nine', 'NEW'));
    expect(cut).toEqual({ before: '… five six seven eight nine ten eleven twelve thirteen …', after: '… five six seven eight NEW ten eleven twelve thirteen …' });
    // Every stretch between two marks stands in HRSA's title, word for word.
    for (const g of wordGroups()) for (const [part, side] of [[g.before, 'before'], [g.after, 'after']] as const) {
      const full = changes().filter((c) => c.year === g.year && c.table === g.table && c.kind === g.kind && g.lines.includes(c.line)).map((c) => tidy(c[side]));
      for (const stretch of part.split('…').map((s) => s.trim()).filter(Boolean)) expect(full.some((t) => t.includes(stretch)), stretch).toBe(true);
    }
  });

  it('put right only slips that are in HRSA’s file', () => {
    expect(tidy('Public Housing1  (All)')).toBe('Public Housing (All)');
    expect(tidy('Patients  aged 1')).toBe('Patients aged 1');
  });
});

describe('the downloads', () => {
  it('have a row for each change and for each line, and HRSA’s full words', () => {
    expect(REPORT_CHANGE_FILES.map((f) => f.name)).toEqual(['changes.csv', 'lines.csv']);
    const rows = parseCsv(reportChangeFile('changes.csv'));
    expect(rows.length).toBe(changes().length);
    const titles = new Set(parseCsv(read('records', 'lines.csv')).flatMap((r) => [r['line_title']!, r['column_title']!]));
    for (const r of rows) for (const words of [r['words_before']!, r['words_after']!]) if (words) expect(titles.has(words), words).toBe(true);
    const lines = parseCsv(reportChangeFile('lines.csv'));
    const everyLine = new Set(years.flatMap((y) => [...linesOf(y)]));
    expect(lines.map((r) => `${r['table']}|${r['line']}`).sort()).toEqual([...everyLine].sort());
    for (const r of lines) for (const y of years) expect(r[`in_${y}`], `${r['table']} ${r['line']} ${y}`).toBe(linesOf(y).has(`${r['table']}|${r['line']}`) ? 'yes' : 'no');
  });

  it('hold the lines of the report only: no health center and no value', () => {
    expect(reportChangeFile('changes.csv').split('\n')[0]).toBe('report_year,year_before,table,line,column,what_changed,words_before,words_after,clinx_reading,reason');
    expect(reportChangeFile('lines.csv').split('\n')[0]).toBe(`table,line,first_report,last_report,${years.map((y) => `in_${y}`).join(',')},since_${years[0]},latest_title,known_break`);
    const lines = parseCsv(reportChangeFile('lines.csv'));
    const breaks = new Set([...hiddenBreaks(), ...ageDay()].flatMap((h) => h.lines.map((l) => `${h.table}|${l}`)));
    expect(lines.filter((r) => r['known_break']).map((r) => `${r['table']}|${r['line']}`).sort()).toEqual([...breaks].sort());
    expect(lines.find((r) => r['table'] === 'Table 9E' && r['line'] === '3')!['known_break']).toBe('Between 2024 and 2025: What is left of the Provider Relief Fund, on line 3b in 2024, is reported here in 2025 (2025 manual, page 174).');
  });
});

describe('the page', () => {
  it('keeps the site’s words', () => {
    const own = page.replace(/\/\*\*[\s\S]*?\*\//g, '');
    expect(BANNED.test(own)).toBe(false);
    expect(own).not.toContain('—');
    expect(own).not.toMatch(/\b(?:simply|just|seamless|powerful|unlock|dive)\b/i);
    expect(own).not.toContain('style=');
    // The text a reader sees that ClinX wrote in the data files is held to the same rule.
    const documents = JSON.parse(read('report-changes', 'documents.json')) as Record<'same_words' | 'age_day' | 'ended' | 'new' | 'boxes' | 'not_in_2026', { why?: string; means?: string; what?: string; topic?: string }[]>;
    const written = [...readings.map((r) => r.why), ...[documents.same_words, documents.age_day, documents.ended, documents.new, documents.boxes, documents.not_in_2026].flat().flatMap((r) => [r.why, r.means, r.what, r.topic]).filter((t): t is string => t !== undefined)];
    for (const words of written) {
      expect(BANNED.test(words), words).toBe(false);
      expect(words).not.toMatch(/[—–]/);
    }
  });
});
