import { describe, expect, it } from 'vitest';
import { DECISIONS, FACTS, PUBLISHED, QUESTIONS, STAGES, factsOf, unused } from '../src/lib/ai-policy';

const facts = [...FACTS.values()];
/** Everything we say in our own voice. Sample wording and quotations are left out. */
const ours = [
  ...facts.flatMap((f) => [f.say, f.note ?? '']),
  ...DECISIONS.flatMap((d) => [d.question, d.point, d.room, d.silent ?? '', ...d.advice, ...d.open, d.looser.place?.say ?? '', ...[d.stricter, d.looser].flatMap((c) => [c.short, c.rule, c.cost, c.onlyIf])]),
  ...QUESTIONS.flatMap((q) => [q.ask, q.found]),
  ...PUBLISHED.map((p) => p.good),
];

describe('the first AI policy guide', () => {
  it('numbers its decisions in order, and every one stands in one stage', () => {
    expect(DECISIONS.map((d) => d.n)).toEqual(DECISIONS.map((_, i) => i + 1));
    expect(new Set(DECISIONS.map((d) => d.slug)).size).toBe(DECISIONS.length);
    expect(STAGES.flatMap((s) => Array.from({ length: s.to - s.from + 1 }, (_, i) => s.from + i))).toEqual(DECISIONS.map((d) => d.n));
  });

  it('shows each fact under one decision only, so that its ID names one place on the page', () => {
    const ids = DECISIONS.flatMap((d) => factsOf(d).map((f) => f.id));
    expect(ids.length).toBe(new Set(ids).size);
    expect(unused()).toEqual([]);
  });

  it('gives every fact a source, the day it was read, and words or a note', () => {
    for (const f of facts) {
      expect(f.href, f.id).toMatch(/^https:\/\//);
      expect(f.read, f.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Boolean(f.words ?? f.note), f.id).toBe(true);
      if (f.kind === 'law') expect(f.words, f.id).toBeTruthy();
    }
    for (const p of PUBLISHED) expect([p.href.slice(0, 8), p.read.length]).toEqual(['https://', 10]);
  });

  it('lists only law under the law, and no law under our suggestion', () => {
    for (const d of DECISIONS) {
      for (const g of d.law) for (const id of g.facts) expect(FACTS.get(id)?.kind, id).toBe('law');
      for (const id of d.why) expect(FACTS.get(id)?.kind, id).not.toBe('law');
    }
  });

  it('tells nobody what they must do outside the sample wording', () => {
    for (const s of ours) expect(s).not.toMatch(/you must|you are required|is compliant|makes you compliant/i);
  });

  it('keeps to plain words and straight copy', () => {
    for (const s of [...ours, ...DECISIONS.flatMap((d) => [d.stricter.sample, d.looser.sample])]) {
      expect(s).not.toMatch(/landscape|navigat|robust|crucial|leverage|seamless|organisation|—|'|"| {2}/i);
    }
  });

  it('keeps each sample to five sentences a person can remember', () => {
    for (const d of DECISIONS) for (const c of [d.stricter, d.looser]) expect((c.sample.match(/[.?!](?= |$)/g) ?? []).length, `${d.slug}: ${c.short}`).toBeLessThanOrEqual(5);
  });

  it('calls a court paper an allegation until a court has ruled', () => {
    for (const f of facts.filter((x) => x.kind === 'court' && /complaint|class action/i.test(x.say))) {
      expect(f.say, f.id).toMatch(/alleges/);
      expect(f.note, f.id).toMatch(/^An allegation\./);
    }
  });
});
