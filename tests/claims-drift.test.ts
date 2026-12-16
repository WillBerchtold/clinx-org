import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { placeRow, proposeTable } from '../scripts/claims-drift.mjs';
import { owedClaimsRows } from '../scripts/check-page-reviews.mjs';

const page = (say: string) => `<html><body><main><section><h2>By year</h2><p>${say}</p><p>Other words.</p></section></main></body></html>`;
const old = 'Fewer state bills were filed in 2026 than in 2025, 66 against 141, to 10 December 2026; 4 of the 66 are bills filed early for 2027 sessions, 2 in Missouri and 2 in Texas; the one bill filed in 2024, Montana HB 740, was filed early for its 2025 session.';
const now = 'Fewer state bills were filed in 2026 than in 2025, 67 against 141, to 16 December 2026; 5 of the 67 are bills filed early for 2027 sessions, 2 in Missouri, 1 in Montana and 2 in Texas; the one bill filed in 2024, Montana HB 740, was filed early for its 2025 session.';
const table = () => ({
  pages: ['/bills/'],
  claims: [
    { id: 'C1', page: '/bills/', text: 'Other words.', source: 's', check: 'c' },
    { id: 'C12', page: '/bills/', text: old, source: 's', check: 'Counted 2026-12-10.', dataDates: [{ says: '10 December 2026', is: 'bills.retrieved' }] },
  ],
});

describe('claims drift', () => {
  it('finds the sentence that replaced a row, with new words in the middle', () => {
    expect(placeRow(old, `By year ${now} Other words.`)).toBe(now);
  });

  it('places nothing when the sentence is gone or its start is not unique', () => {
    expect(placeRow(old, 'By year Something else entirely. Other words.')).toBeNull();
    expect(placeRow(old, `${now} ${now}`)).toBeNull();
  });

  it('rewrites only the drifted row, moves its data date and marks its check as owed', () => {
    const { changed, unplaced, table: next } = proposeTable(table(), [{ url: '/bills/', html: page(now) }], { 'bills.retrieved': '2026-12-16' }, '2026-12-16');
    expect(unplaced).toEqual([]);
    expect(changed.map((c) => c.id)).toEqual(['C12']);
    const c12 = next.claims.find((c: { id: string }) => c.id === 'C12')!;
    expect(c12.text).toBe(now);
    expect(c12.dataDates).toEqual([{ says: '16 December 2026', is: 'bills.retrieved' }]);
    expect(c12.check).toMatch(/^OWED 2026-12-16: .* Last check: Counted 2026-12-10\.$/);
    expect(next.claims.find((c: { id: string }) => c.id === 'C1')).toEqual(table().claims[0]);
  });

  it('leaves a table alone when every row still matches', () => {
    const t = { ...table(), claims: [table().claims[0]] };
    const { changed, unplaced } = proposeTable(t, [{ url: '/bills/', html: page(now) }], {}, '2026-12-16');
    expect(changed).toEqual([]);
    expect(unplaced).toEqual([]);
  });
  // The calendar's state lines (claim C27 is Rhode Island's) all end "Select the state to see them." When a
  // state drops to one step its line ends "... see it.", and the nearest matching end is the next state's.
  const atlas = (ri: string) => `New York 58 dated steps of its 340B bills on the calendar. Select the state to see them. ${ri} Massachusetts 25 dated steps of its 340B bills on the calendar. Select the state to see them. Oregon 42 dated steps of its 340B bills on the calendar. Select the state to see them.`;
  const c27 = 'Rhode Island 22 dated steps of its 340B bills on the calendar. Select the state to see them.';

  it('follows calendar C27 when only its figure moves', () => {
    const next = 'Rhode Island 23 dated steps of its 340B bills on the calendar. Select the state to see them.';
    expect(placeRow(c27, atlas(next))).toBe(next);
  });

  it('never takes in the next state\'s sentence when calendar C27 drops to one step', () => {
    const one = 'Rhode Island 1 dated step of its 340B bills on the calendar. Select the state to see it.';
    expect(placeRow(c27, atlas(one))).toBeNull();
    const { changed, unplaced } = proposeTable(
      { pages: ['/calendar/'], claims: [{ id: 'C27', page: '/calendar/', text: c27, source: 's', check: 'c' }] },
      [{ url: '/calendar/', html: `<html><body><main><p>${atlas(one)}</p></main></body></html>` }], {}, '2026-12-16',
    );
    expect(changed).toEqual([]);
    expect(unplaced).toEqual(['C27']);
  });
});

describe('owed claims rows', () => {
  it('names every row whose check starts "OWED " and no other', () => {
    const dir = mkdtempSync(join(tmpdir(), 'owed-'));
    try {
      mkdirSync(join(dir, 'claims-tables'), { recursive: true });
      writeFileSync(join(dir, 'claims-tables', 'bills.json'), JSON.stringify({ claims: [
        { id: 'C1', check: 'Counted 2026-12-10.' },
        { id: 'C2', check: 'OWED 2026-12-16: the words were taken from the rebuilt page. Last check: Counted.' },
        { id: 'C3', check: 'Was OWED once; now counted.' },
      ] }));
      writeFileSync(join(dir, 'claims-tables', 'calendar.json'), JSON.stringify({ claims: [{ id: 'C27', check: 'OWED 2026-12-17: x' }] }));
      expect(owedClaimsRows(dir)).toEqual(['bills.json C2', 'calendar.json C27']);
      expect(owedClaimsRows(join(dir, 'nothing-here'))).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
