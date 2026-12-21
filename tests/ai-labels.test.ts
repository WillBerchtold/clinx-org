import { describe, expect, it } from 'vitest';
import { COMPARED, type Piece } from '../src/lib/ai-samples';
import { LABELS } from '../src/lib/ai-labels';
import { CHOSEN } from '../src/lib/ai-section';
import methodsPage from '../src/pages/methods/index.astro?raw';

/** The quotation as the page shows it: each cut replaced by its gap. */
const shown = (words: readonly Piece[]): string =>
  words.map((p) => (typeof p === 'string' ? p : 'mark' in p ? p.mark : p.gap ?? ' … ')).join('');
/** The quotation with every cut put back: the words as they stand in the contract. */
const whole = (words: readonly Piece[]): string =>
  words.map((p) => (typeof p === 'string' ? p : 'mark' in p ? p.mark : p.cut)).join('');
const texts = (p: Piece): string[] => (typeof p === 'string' ? [p] : 'mark' in p ? [p.mark] : [p.cut]);

describe('the tool labels', () => {
  it('states the same rule for choosing products on the Methods page', () => {
    for (const part of ['at least 4% of U.S. ambient-scribe revenue', 'published October 2025', 'at least 2% of the 1,356 federally funded health centers that reported to HRSA for 2025']) {
      expect(CHOSEN).toContain(part);
      expect(methodsPage.replace('published in October', 'published October')).toContain(part);
    }
  });

  it('has one label for each maker, each at its own address', () => {
    expect(new Set(LABELS.map((l) => l.slug)).size).toBe(LABELS.length);
    for (const l of LABELS) {
      expect(Object.keys(COMPARED)).toContain(l.name);
      expect(l.slug).toMatch(/^[a-z]+$/);
      expect(l.name.toLowerCase().startsWith(l.slug), l.slug).toBe(true);
      expect(l.href).toBe(COMPARED[l.name]);
    }
  });

  it('keeps every label’s record: a day for each document read and for the last recheck', () => {
    const day = /^\d{4}-\d{2}-\d{2}$/;
    /** Whole days from a day in UTC to now. The clock is read in UTC, so the answer is the same on every machine. */
    const daysSince = (iso: string): number => Math.floor((Date.now() - Date.parse(`${iso}T00:00:00Z`)) / 86_400_000);
    for (const l of LABELS) {
      expect(l.record.read.length, `${l.name}: the label has no “Terms read” date; add each document and the day it was read to record.read`).toBeGreaterThan(0);
      for (const r of l.record.read) expect(r.on, `${l.name}: “${r.doc}” needs the day it was read, as 2026-12-17`).toMatch(day);
      expect(l.record.rechecked, `${l.name}: record.rechecked must be a day, as 2026-12-17`).toMatch(day);
      expect(daysSince(l.record.rechecked), `${l.name}: record.rechecked is a day that has not come yet`).toBeGreaterThanOrEqual(-1);
      // A late recheck is a reminder, not a failure: the page prints its own day, and a failure here would stop every other page from publishing.
      if (daysSince(l.record.rechecked) > 35) console.warn(`${l.name}: “Last rechecked” is ${l.record.rechecked}, more than 35 days ago; read the maker’s documents again, then set record.rechecked`);
      if (l.record.notified) expect(l.record.notified).toMatch(day);
      for (const e of l.record.log) {
        expect(e.on).toMatch(day);
        if (e.from === 'maker') expect(e.say.trim().split(/\s+/).length, `${l.name}: a maker’s response is printed up to 150 words`).toBeLessThanOrEqual(150);
      }
    }
  });

  it('gives both sides the same room in the label', () => {
    for (const l of LABELS) expect([l.slug, l.user.length]).toEqual([l.slug, l.makes.length]);
  });

  for (const l of LABELS) {
    const rows = l.contract.groups.flatMap((g) => g.rows);
    const ids = [...rows.flatMap((r) => (r.id ? [r.id] : [])), ...l.trials.studies.map((s) => s.id), ...l.data.sides.map((d) => d.id), 'trials', 'label'];

    it(`${l.name}: every link in the label leads to a row, a study or a section on the page`, () => {
      expect(new Set(ids).size).toBe(ids.length);
      const links = [l.head.lead, l.head.beside, ...l.head.found, ...l.user, ...l.makes, l.ask].map((d) => d.href);
      for (const href of links) expect(ids.map((id) => `#${id}`)).toContain(href);
    });

    it(`${l.name}: every stored quotation is well formed`, () => {
      for (const r of rows) {
        const where = `${l.slug} ${r.at} "${r.title}"`;
        expect(r.words.length, where).toBeGreaterThan(0);
        for (const p of r.words) {
          for (const t of texts(p)) {
            // Words left out are marked only by a gap, never typed into the quotation.
            expect(t.includes('…'), `${where}: "${t}"`).toBe(false);
            expect(t.length, where).toBeGreaterThan(0);
          }
          if (typeof p !== 'string' && 'mark' in p) expect(p.mark.trim(), `${where}: marked words`).toBe(p.mark);
          if (typeof p !== 'string' && 'cut' in p && p.gap !== undefined) expect(p.gap.includes('…'), where).toBe(true);
        }
        for (const s of [shown(r.words), whole(r.words)]) {
          expect(s, `${where}: two spaces`).not.toMatch(/ {2}/);
          expect(s, `${where}: space before a mark`).not.toMatch(/ [,;:.)]/);
          expect(s.trim(), `${where}: space at an end`).toBe(s);
          expect((s.match(/“/g) ?? []).length, `${where}: quotation marks`).toBe((s.match(/”/g) ?? []).length);
          expect(s, `${where}: a straight apostrophe in our copy`).not.toMatch(/(?<!attorneys)'/);
        }
        expect(r.at.trim().length, where).toBeGreaterThan(0);
      }
    });
  }
});
