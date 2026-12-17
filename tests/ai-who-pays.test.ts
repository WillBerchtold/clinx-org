import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAKERS, type Piece } from '../src/lib/ai-samples';
import { BACK, CENTERS, CLAIMS, FACTS, HELD_SUITS, INSURANCE, INTRO, OWED, PAIRS, SCOPE, SOURCES, SUITS, WAYS, factHref, said, type Fact, type FactId } from '../src/lib/ai-who-pays';

const facts = Object.entries(FACTS) as [FactId, Fact][];
const texts = (p: Piece): string => (typeof p === 'string' ? p : 'mark' in p ? p.mark : p.cut);
const page = readFileSync('src/pages/preview/ai/who-pays/index.astro', 'utf8');
const makers = Object.keys(MAKERS).sort();

describe('who pays when AI goes wrong', () => {
  it('gives every fact an ID, a document, a place in it and the day it was read', () => {
    for (const [id, f] of facts) {
      expect(f.id).toBe(id);
      expect(SOURCES[f.source].href, id).toMatch(/^https:\/\//);
      expect(f.at.trim().length, id).toBeGreaterThan(0);
      expect(f.read, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(factHref(f).startsWith(SOURCES[f.source].href), id).toBe(true);
    }
  });

  it('uses every document and every fact it lists', () => {
    const used = new Set<string>([
      ...CLAIMS.flatMap((c) => c.facts),
      ...BACK,
      ...WAYS.flatMap((w) => w.facts),
      ...INTRO,
      ...Object.values(SCOPE).map((s) => s.fact),
      ...PAIRS.flatMap((p) => [p.site, p.clause, ...p.facts]),
      ...OWED.flatMap((o) => o.facts),
      ...SUITS.flatMap((s) => s.facts),
      ...INSURANCE.flatMap((r) => r.asks.flatMap((a) => (a.fact ? [a.fact] : []))),
      ...CENTERS.flatMap((c) => c.reasons.flatMap((r) => r.facts)),
      ...[...page.matchAll(/FACTS\.([A-Z]\d+)/g)].map((m) => m[1]!),
    ]);
    expect(facts.map(([id]) => id).filter((id) => !used.has(id))).toEqual([]);
    expect(Object.keys(SOURCES).filter((k) => !facts.some(([, f]) => f.source === k))).toEqual([]);
  });

  it('stores quotations well formed', () => {
    for (const [id, f] of facts) {
      if (!f.words) continue;
      for (const s of [f.words.map(texts).join(''), said(id)]) {
        expect(s, id).not.toMatch(/ {2}/);
        expect(s, id).not.toMatch(/ [,;:.)]/);
        expect(s, id).not.toMatch(/'/);
      }
      expect(f.words.map(texts).join(''), `${id}: words left out are marked only by a gap`).not.toContain('…');
    }
  });

  it('puts the same questions to all five makers', () => {
    expect(PAIRS.map((p) => p.maker).sort()).toEqual(makers);
    expect(OWED.map((o) => o.maker)).toEqual(makers);
    expect(BACK.map((f) => makers.find((m) => SOURCES[FACTS[f].source].href === MAKERS[m as keyof typeof MAKERS]))).toEqual(makers);
    for (const p of PAIRS) {
      expect(SOURCES[FACTS[p.site].source].name).toContain(`${p.maker} website`);
      expect(SOURCES[FACTS[p.clause].source].href).toBe(MAKERS[p.maker]);
    }
  });

  it('keeps a suit whose claims have not been read off the page', () => {
    const shown = JSON.stringify([SUITS, FACTS, SOURCES]) + page;
    for (const h of HELD_SUITS) {
      expect(SUITS.map((s) => s.id)).not.toContain(h.id);
      expect(shown).not.toContain(h.defendant);
    }
    expect(page).not.toContain('HELD_SUITS');
  });

  it('says what each suit alleges from a paper that says it, never from a docket alone', () => {
    for (const s of SUITS) {
      expect(s.alleged.trim().length, s.id).toBeGreaterThan(0);
      expect(s.facts.some((f) => SOURCES[FACTS[f].source].short !== 'Docket'), s.id).toBe(true);
    }
  });

  it('links words that are in the sentence', () => {
    for (const w of WAYS) if (w.link) expect(w.today.split(w.link.words).length, w.wrong).toBe(2);
  });
});
