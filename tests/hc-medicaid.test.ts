import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { COLUMNS, FIELDS, PART_DIR, TABLE as TABLE_NAME, curly, dateOf, fromEarlier, fromFinal, importStates, isoDay, medicaidProblems, ordered, pageWords, toCsv, withoutShort } from '../scripts/hc/medicaid.mjs';
import { csvRows } from "../scripts/hc/medicaid.mjs";
import { MEDICAID_DOWNLOADS, QUESTIONS, TABLE, answering, comparisons, dateWords, documentsOf, medicaidFile, statePages, statePath } from '../src/lib/hc-medicaid';
import { STATES } from '../src/lib/state-map';

const table = () => csvRows(readFileSync(join(PART_DIR, TABLE_NAME), 'utf8')) as Record<string, string>[];
const hand = () => JSON.parse(readFileSync(join(PART_DIR, 'by-hand.json'), 'utf8'));

describe('the import of the states’ files', () => {
  const made: string[] = [];
  afterEach(() => made.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

  const HEAD = 'state,field,status,value,quote_1,page_1,quote_2,page_2,quote_3,page_3,claim_map,document_title,file_name,file_sha256,spa_number,effective_date,note,from_row,change';
  const line = (cells: Record<string, string>) => HEAD.split(',').map((c) => `"${(cells[c] ?? '').replace(/"/g, '""')}"`).join(',');
  /** A folder as the import reads it, for one made-up state with two rows under one question. */
  function folder(over: Record<string, string> = {}): { from: string; out: string } {
    const from = mkdtempSync(join(tmpdir(), 'medicaid-'));
    made.push(from);
    for (const d of ['final', 'lists', 'out']) mkdirSync(join(from, d), { recursive: true });
    const found = { state: 'ZZ', status: 'found', value: "A center's rate, set by the plan.", quote_1: 'The center\'s rate is "per visit".', page_1: 'Attachment 4.19-B, page 2; PDF 3', claim_map: 'CLAIM', document_title: 'A plan', file_name: 'ZZ-1-plan.pdf', file_sha256: 'abc', effective_date: 'July 1, 2017', note: 'a note to ourselves', from_row: '4', change: 'reworded', ...over };
    const rows = FIELDS.flatMap((field) => (field === 'method' ? [line({ ...found, field }), line({ ...found, field, value: 'A second row.' })] : [line({ state: 'ZZ', field, status: 'not_found' })]));
    writeFileSync(join(from, 'final', 'ZZ.csv'), `${HEAD}\n${rows.join('\n')}\n`);
    writeFileSync(join(from, 'lists', 'ZZ.csv'), 'state,sha256,source_url\nZZ,abc,https://example.gov/plan.pdf\n');
    return { from, out: join(from, 'out') };
  }

  it('keeps the rows of one question in order, the quotes as printed, and none of the working columns', () => {
    const { from, out } = folder();
    importStates({ from, states: ['ZZ'], out, today: '2026-12-31' });
    const text = readFileSync(join(out, TABLE_NAME), 'utf8');
    expect(text.split('\n')[0]).toBe(COLUMNS.join(','));
    for (const private_ of ['CLAIM', 'a note to ourselves', 'reworded', 'ZZ-1-plan']) expect(text).not.toContain(private_);
    const mine = (csvRows(text) as Record<string, string>[]).filter((r) => r['state'] === 'ZZ');
    expect(mine.map((r) => `${r['field']} ${r['n']}`)).toEqual(['method 1', 'method 2', ...FIELDS.slice(1).map((f) => `${f} 1`)]);
    expect(mine[0]).toMatchObject({ answer: 'A center’s rate, set by the plan.', quote_1: 'The center\'s rate is "per visit".', page_1: 'Attachment 4.19-B, page 2 (PDF page 3)', document_url: 'https://example.gov/plan.pdf', date_kind: 'effective', date: '2017-07-01' });
  });

  it('keeps the states already in the table when others are imported', () => {
    const { from, out } = folder();
    importStates({ from, states: ['ZZ'], out });
    const first = readFileSync(join(out, TABLE_NAME), 'utf8');
    importStates({ from, states: ['ZZ'], out });
    expect(readFileSync(join(out, TABLE_NAME), 'utf8')).toBe(first);
    expect(JSON.parse(readFileSync(join(out, 'index.json'), 'utf8')).states).toEqual(['MA', 'RI', 'ZZ']);
  });

  it('refuses a document with no address, and names an answer with no date as having none', () => {
    const lost = folder({ file_sha256: 'other' });
    expect(() => importStates({ from: lost.from, states: ['ZZ'], out: lost.out })).toThrow(/no address for the document/);
    const undated = folder({ effective_date: '' });
    expect(JSON.stringify(importStates({ from: undated.from, states: ['ZZ'], out: undated.out }))).toContain('no effective day');
    expect((csvRows(readFileSync(join(undated.out, TABLE_NAME), 'utf8')) as Record<string, string>[]).find((r) => r['state'] === 'ZZ')).toMatchObject({ date_kind: 'none', date: '' });
    expect(() => importStates({ from: undated.from, states: [], out: undated.out })).toThrow(/name the states/);
  });

  it('names a date for what it is when there is no effective day', () => {
    expect(dateOf({ effective_date: '01/01/01; 2/24/21' }, undefined)).toEqual({ date_kind: 'effective', date: '2001-01-01;2021-02-24' });
    expect(dateOf({ effective_date: '', note: 'Manual. Section date 2-1-24.' }, undefined)).toEqual({ date_kind: 'section', date: '2024-02-01' });
    expect(dateOf({ effective_date: '', note: '' }, { date_kind: 'published', date: '2026-01-21' })).toEqual({ date_kind: 'published', date: '2026-01-21' });
    expect(isoDay('7-1-26')).toBe('2026-07-01');
    expect(() => isoDay('last year')).toThrow();
  });

  it('takes the two states of the earlier table, with no words for a field it did not answer', () => {
    const earlier = csvRows(readFileSync(join(PART_DIR, '..', 'medicare', 'medicaid.csv'), 'utf8')) as Record<string, string>[];
    const ri = fromEarlier('RI', earlier) as Record<string, string>[];
    expect(ri.map((r) => r['field'])).toHaveLength(7);
    for (const r of ri.filter((x) => x['status'] === 'open')) expect([r['answer'], r['quote_1'], r['document_url']]).toEqual(['', '', '']);
  });

  it('takes a second document, a month for a date and a mark beside a misprint from the hand file', () => {
    const byHand = {
      documents: { abc: { date_kind: 'dated', date: '2026-05' }, def: { title: 'A later notice', date_kind: 'effective', date: '2026-01-01' } },
      as_printed: { ZZ: ['MEij'] },
      spacing: { ZZ: [['thefollowing', 'the following']] },
    };
    const found = { state: 'ZZ', field: 'method', status: 'found', value: 'An answer.', quote_1: 'the MEij and thefollowing', page_1: 'page 1', quote_2: 'Later words.', page_2: 'ZZ-2-notice.pdf: page 4', document_title: 'A plan', file_sha256: 'abc; def', spa_number: '', effective_date: '', note: '' };
    const [row] = fromFinal('ZZ', [found], (s: string) => `https://example.gov/${s}`, byHand) as Record<string, string>[];
    expect(row).toMatchObject({ quote_1: 'the MEij and the following', page_1: 'page 1, as printed', page_2: 'page 4', also_quotes: '2', also_title: 'A later notice', date_kind: 'dated', date: '2026-05' });
    expect(dateWords('dated', '2026-05')).toBe('dated May 2026');
    expect(dateWords('edition', '2026')).toBe('2026 edition');
  });

  it('words pages and quotation marks of our own', () => {
    expect(pageWords('PDF pp. 22-23; saved HTML')).toBe('PDF pages 22-23');
    expect(pageWords('page 3 (PDF 3)')).toBe('page 3 (PDF page 3)');
    expect(pageWords('rule 59G; Word file, no page numbers')).toBe('rule 59G (Word file without page numbers)');
    expect(curly("the state's \"rate\"")).toBe('the state’s “rate”');
    expect(toCsv(ordered([{ state: 'ZZ', field: 'method', answer: 'a, b' }]))).toContain('"a, b"');
  });
});

describe('the table the pages read', () => {
  it('is what the pages expect, seven questions for each state', () => {
    expect(medicaidProblems(table(), hand())).toEqual([]);
    expect(table().length).toBeGreaterThanOrEqual(7 * statePages().length);
  });

  it('holds no path of a computer, no dash used as a pause and no word of how it was read', () => {
    for (const name of [TABLE_NAME, 'by-hand.json', 'index.json']) {
      // The documents' own words stand as they print them, dashes and all.
      const text = name === TABLE_NAME ? JSON.stringify(table().map((r) => Object.entries(r).filter(([k]) => !k.startsWith('quote_')))) : readFileSync(join(PART_DIR, name), 'utf8');
      expect(text).not.toMatch(/\/Users\/|—|claim_map|from_row|\b(?:checker|reader)\b/i);
    }
  });

  it('has a short answer for every answered question, read from the answers as they now stand', () => {
    expect(withoutShort(table(), hand())).toEqual([]);
    const changed = table().map((r) => (r['state'] === 'AK' && r['field'] === 'method' ? { ...r, answer: 'Another answer.' } : r));
    expect(medicaidProblems(changed, hand())).toContain('by-hand.json short AK method: the answer has changed since the short one was written');
    for (const [state, short] of Object.entries(hand().short as Record<string, Record<string, string>>)) for (const [field, says] of Object.entries(short)) expect(says.length, `${state} ${field}`).toBeLessThanOrEqual(90);
  });
});

describe('the Medicaid pages', () => {
  const states = statePages();

  it('give each state its seven questions, with an answer or a place to look', () => {
    for (const s of states) {
      expect(STATES.map((x) => x.code)).toContain(s.code);
      expect(s.questions.map((q) => q.field)).toEqual(QUESTIONS.map((q) => q.field));
      expect(QUESTIONS.map((q) => q.field)).toEqual(FIELDS);
      for (const q of s.questions) {
        if (q.status === 'found') for (const a of q.answers) expect(a.quotes.length * a.url.length, `${s.code} ${q.field}`).toBeGreaterThan(0);
        // A rule for some centers may be shown under a question the documents do not otherwise answer.
        else for (const a of q.answers) expect(a.quotes.length, `${s.code} ${q.field}`).toBeGreaterThan(0);
      }
      expect(documentsOf(s).length, s.code).toBeGreaterThan(0);
      expect(statePath(s.code)).toBe(`/health-centers/medicaid/${s.code.toLowerCase()}/`);
    }
  });

  it('call only an effective day effective', () => {
    expect(dateWords('effective', '2017-07-01')).toBe('effective 1 July 2017');
    expect(dateWords('published', '2026-01-21')).toBe('handbook published 21 January 2026');
    expect(dateWords('history', '2016-06-29')).toBe('rule last amended 29 June 2016');
    expect(dateWords('contract', '2026-07-01/2027-06-30')).toBe('contract period 1 July 2026 to 30 June 2027');
    expect(() => dateWords('guess', '2026-01-01')).toThrow();
  });

  it('show the District of Columbia’s new-provider rate beside its yearly update', () => {
    const q = states.find((s) => s.code === 'DC')!.questions.find((x) => x.field === 'yearly_update')!;
    expect(q.beside!.answer.answer).toContain('rebas');
  });

  it('compare the states one thing at a time, a row for each', () => {
    for (const c of comparisons()) {
      expect(c.rows.map((r) => r.code)).toEqual(states.map((s) => s.code));
      expect(c.rows.filter((r) => r.answered).length).toBe(answering(c.field));
      for (const r of c.rows) expect(r.says, `${c.field} ${r.code}`).not.toBe('Answered on the state’s page');
    }
  });

  it('keeps the page sentences as ours: under their question, at the top, or with an undated document', () => {
    const of = (code: string) => states.find((s) => s.code === code)!;
    expect(of('WI').questions.find((q) => q.field === 'yearly_update')!.notes.join(' ')).toContain('The two documents differ.');
    expect(of('CT').top).toContain('25-AK');
    expect(of('CT').questions.flatMap((q) => q.notes)).toEqual([]);
    expect(documentsOf(of('MD')).filter((d) => d.note).length).toBeGreaterThan(0);
    expect(documentsOf(of('MD')).some((d) => !d.note)).toBe(true);
    expect(medicaidFile('medicaid-by-state.json')).not.toMatch(/"(?:from_row|change|claim_map)"/);
  });

  it('writes a bare page number as a page', () => {
    for (const s of states) for (const q of s.questions) for (const a of q.answers) for (const quote of a.quotes) expect(quote.page, `${s.code} ${q.field}`).not.toMatch(/^\d[\d, -]*$/);
  });

  it('offers the same answers as CSV and JSON', () => {
    expect(MEDICAID_DOWNLOADS.map((d) => d.name)).toEqual([TABLE, 'medicaid-by-state.json']);
    expect(medicaidFile(TABLE)).toBe(readFileSync(join(PART_DIR, TABLE_NAME), 'utf8'));
    const doc = JSON.parse(medicaidFile('medicaid-by-state.json')) as { states: Record<string, { questions: { answers: unknown[] }[] }> };
    expect(Object.keys(doc.states).sort()).toEqual(states.map((s) => s.code).sort());
    const answers = Object.values(doc.states).flatMap((s) => s.questions.flatMap((q) => q.answers));
    expect(answers.length).toBe(table().filter((r) => r['status'] === 'found').length);
  });
});
