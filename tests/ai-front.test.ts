import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FACTS, QUESTIONS, ROADMAP, SOURCES, VISIT, type Fact } from '../src/lib/ai-front';

const facts = Object.entries(FACTS) as [string, Fact][];
const page = readFileSync('src/pages/preview/ai/index.astro', 'utf8');

describe('the front page of AI in Healthcare', () => {
  it('gives every fact an ID, a document, a place in it and the day it was read', () => {
    for (const [id, f] of facts) {
      expect(f.id).toBe(id);
      expect(SOURCES[f.source].href, id).toMatch(/^https:\/\//);
      expect(f.at.trim().length, id).toBeGreaterThan(0);
      expect(f.read, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('uses every fact and every document it lists', () => {
    const used = new Set<string>([...VISIT.map((s) => s.fact), ...QUESTIONS.flatMap((q) => q.facts), ...ROADMAP.flatMap((s) => s.pieces).flatMap((p) => p.outside ?? []).map((o) => o.fact)]);
    expect(facts.map(([id]) => id).filter((id) => !used.has(id))).toEqual([]);
    expect(Object.keys(SOURCES).filter((k) => !facts.some(([, f]) => f.source === k))).toEqual([]);
  });

  it('answers each question with a source or with a page of ours that holds them', () => {
    for (const q of QUESTIONS) expect(q.facts.length > 0 || q.more.href === '/preview/ai/who-pays/', q.id).toBe(true);
    for (const q of QUESTIONS) if (q.more.href.startsWith('#')) expect(page).toContain(`id="${q.more.href.slice(1)}"`);
  });

  it('puts no date on our own plans, only on what others have set', () => {
    for (const p of ROADMAP.flatMap((s) => s.pieces)) {
      expect(`${p.ask} ${p.say}`, p.ask).not.toMatch(/\b20\d\d\b|January|February|March|April|May |June|July|August|September|October|November|December/);
      for (const o of p.outside ?? []) expect(FACTS[o.fact]).toBeDefined();
    }
  });
});
