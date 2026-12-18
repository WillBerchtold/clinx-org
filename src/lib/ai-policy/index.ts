/** "Your first AI policy": the data behind the page, and what the page and its checks ask of it. */
import { DECISIONS, QUESTIONS } from './decisions';
import { FACTS, factOf } from './facts';
import type { Decision, Fact } from './types';

export { DECISIONS, QUESTIONS, STAGES } from './decisions';
export { FACTS, factOf } from './facts';
export { PUBLISHED } from './published';
export type { Choice, Decision, Fact, FactKind, Published, VendorQuestion } from './types';

export const anchorOf = (d: Pick<Decision, 'slug'>): string => `d-${d.slug}`;

/** The facts one decision rests on, in the order the page uses them, each once. */
export function factsOf(d: Decision): readonly Fact[] {
  const ids = [...d.law.flatMap((g) => g.facts), ...(d.slug === 'vendor' ? QUESTIONS.flatMap((q) => q.facts) : []), ...d.why, ...(d.also ?? [])];
  return [...new Set(ids)].map(factOf);
}

/** Facts in the file that no decision uses: there should be none. */
export const unused = (): string[] => {
  const used = new Set(DECISIONS.flatMap((d) => factsOf(d).map((f) => f.id)));
  return [...FACTS.keys()].filter((id) => !used.has(id));
};
