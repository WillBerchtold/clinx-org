import { describe, expect, it } from 'vitest';
import { MAKERS, type Piece } from '../src/lib/ai-samples';
import { LABELS } from '../src/lib/ai-labels';

/** The quotation as the page shows it: each cut replaced by its gap. */
const shown = (words: readonly Piece[]): string =>
  words.map((p) => (typeof p === 'string' ? p : 'mark' in p ? p.mark : p.gap ?? ' … ')).join('');
/** The quotation with every cut put back: the words as they stand in the contract. */
const whole = (words: readonly Piece[]): string =>
  words.map((p) => (typeof p === 'string' ? p : 'mark' in p ? p.mark : p.cut)).join('');
const texts = (p: Piece): string[] => (typeof p === 'string' ? [p] : 'mark' in p ? [p.mark] : [p.cut]);

describe('the tool labels', () => {
  it('has one label for each maker, each at its own address', () => {
    expect(new Set(LABELS.map((l) => l.slug)).size).toBe(LABELS.length);
    for (const l of LABELS) {
      expect(Object.keys(MAKERS)).toContain(l.name);
      expect(l.slug).toBe(l.name.toLowerCase());
      expect(l.href).toBe(MAKERS[l.name]);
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
