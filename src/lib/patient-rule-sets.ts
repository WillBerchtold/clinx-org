/** A state's insurance rules by set, and how a patient page joins them. Nothing here reads a file, so the page's script uses it too. */
export interface Told { ask: string; say: string; federal?: true; more?: string; tel?: { n: string; who?: string }[]; form?: string }
export interface StateRules { told: Told[]; laws: { cite: string; href: string }[]; later: string[] }
export type RuleSet = 'P1' | 'P2' | 'P3';
export type RuleSets = Record<RuleSet, StateRules>;
/** A patient whose doctor is leaving needs that answer first. */
export const LEAVING = ['When your doctor leaves the plan', 'Keeping a doctor who leaves'];
/** The sets one happening calls for as one list, each law named once. */
export function joined(sets: RuleSets, wanted: readonly RuleSet[], leaving: boolean): StateRules {
  const parts = wanted.map((s) => sets[s]), laws = new Map(parts.flatMap((p) => p.laws).reverse().map((l) => [l.cite, l] as const));
  const told = parts.flatMap((p) => p.told);
  return { told: leaving ? [...told.filter((t) => LEAVING.includes(t.ask)), ...told.filter((t) => !LEAVING.includes(t.ask))] : told, laws: [...laws.values()].reverse(), later: parts.flatMap((p) => p.later) };
}
