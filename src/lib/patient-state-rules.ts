/** What a state's own insurance rules add to a patient's steps, from src/data/your-role/rules-patients.json. They reach a plan the patient bought, or a job plan that buys insurance. */
import type { Happening } from './patient-happened';
import { LEAVING, joined, type RuleSet, type RuleSets, type StateRules, type Told } from './patient-rule-sets';
import { namedCite } from './your-role';
import { fedRule, laterOf, moreToIt, ruleOf } from './your-role-rules';

/** The kinds of plan a state's insurance rules can reach. A federal employee plan, a job plan the employer pays for itself, a short-term plan and a sharing ministry are not among them. */
export const OWN = ['private', 'government', 'church'];
const APPEAL = ['claim-denied', 'care-refused', 'care-ending'], NETWORK = ['out-of-network', 'doctor-leaving'];
/** States whose law sets no days of its own to appeal to the plan, and states whose law gives no general right to keep a doctor: there the federal rule leads. */
export const NO_DAYS = ['HI', 'IA', 'ID', 'MA', 'MS', 'NC', 'NV'], NO_RIGHT = ['ID', 'MS', 'ND', 'NE', 'UT', 'WV', 'WY'];
/** States whose law lets a plan give fewer days than the federal 180. */
export const FEWER: Record<string, number> = { DE: 30, KY: 60, NY: 45, SC: 60, TX: 30, WY: 30 };
/** The states a page warns about. The Texas law covers a denial made before or during care, so it is not on the page for a claim. */
export const fewerOn = (h: Happening): string[] => (h.slug === 'care-refused' ? Object.keys(FEWER) : h.slug === 'claim-denied' ? Object.keys(FEWER).filter((c) => c !== 'TX') : []);

const ROWS: Record<string, readonly (readonly [key: string, ask: string])[]> = {
  P1: [['P1.internal', 'Ask your plan to look again'], ['P1.urgent', 'When you can’t wait'], ['P1.external', 'Ask for a review outside the plan'], ['P1.cost', 'What an appeal costs'], ['P1.covered', 'Who these appeal rules cover']],
  P2: [['P2.outside_network', 'When no one in the plan can see you'], ['P2.distance', 'How far is too far'], ['P2.wait', 'How long is too long to wait'], ['P2.doctor_leaves', 'When your doctor leaves the plan'], ['P2.covered', 'Who these network rules cover']],
  P3: [['P3.office', 'Who takes your complaint'], ['P3.how', 'How to complain'], ['P3.order', 'What the office can do'], ['P3.covered', 'Who the office can help']],
};
/** Which of the three sets of rules a happening calls for, in order. */
export const setsFor = (h: Happening): RuleSet[] => [...(APPEAL.includes(h.slug) ? ['P1' as const] : []), ...(NETWORK.includes(h.slug) ? ['P2' as const] : []), 'P3'];
function rulesIn(code: string, set: RuleSet): StateRules {
  const laws = new Map<string, { cite: string; href: string }>();
  const keep = (from: readonly { cite: string; href: string }[]): void => { for (const l of from) { const cite = namedCite(code, l.cite, l.href); if (!laws.has(cite) || (l.href && !laws.get(cite)!.href)) laws.set(cite, { cite, href: l.href }); } };
  const fed = (id: string, ask: string): Told => { const f = fedRule(id); keep(f.laws); return { ask, say: f.say, federal: true }; };
  const told = ROWS[set]!.flatMap(([key, ask]): Told[] => {
    const a = ruleOf(code, key), pair = key === 'P1.internal' ? fed('appeal-180', 'How long you have to appeal') : key === 'P2.doctor_leaves' ? fed('keep-doctor', LEAVING[1]!) : null;
    if (a) keep(a.laws);
    const contact = key === 'P3.office' ? ruleOf(code, 'P3.covered')?.contact : undefined;
    const own: Told[] = a ? [{ ask, say: a.say.replace(/https?:\/\//g, ''), ...(a.part ? { more: moreToIt(set, code) } : {}), ...(contact?.tel.length ? { tel: contact.tel } : {}), ...(contact?.href ? { form: contact.href } : {}) }] : [];
    return !pair ? own : (key === 'P1.internal' ? NO_DAYS : NO_RIGHT).includes(code) ? [pair, ...own] : [...own, pair];
  });
  const later = laterOf(code, set);
  return { told, laws: [...laws.values()], later: later ? [later] : [] };
}
export const ruleSets = (code: string): RuleSets => ({ P1: rulesIn(code, 'P1'), P2: rulesIn(code, 'P2'), P3: rulesIn(code, 'P3') });
export const stateRules = (h: Happening, code: string): StateRules => joined(ruleSets(code), setsFor(h), h.slug === 'doctor-leaving');
/** Where the state takes a complaint online, when its office names a page for it. */
export const formOf = (code: string): string | undefined => ruleOf(code, 'P3.office') && ruleOf(code, 'P3.covered')?.contact?.href;
/** The sets as a script file carries them: the only addresses are the https links of laws (scripts/data-scripts.mjs). The form's address is a link on the page, and a law on a site without https is named, with its link on the state's own page. */
export function setsForFile(code: string): RuleSets {
  const slim = ({ told, laws, later }: StateRules): StateRules => ({ told: told.map(({ form, ...t }) => (form ? { ...t, form: 'on the page' } : t)), laws: laws.map((l) => (l.href.startsWith('https://') ? l : { cite: l.cite, href: '' })), later });
  const { P1, P2, P3 } = ruleSets(code);
  return { P1: slim(P1), P2: slim(P2), P3: slim(P3) };
}
/** The page that gives one state's rules in full, and the part of it a happening needs. */
export const rulesPath = (st: string): string => `/patients/what-happened/state-rules/${st.toLowerCase()}/`;
export const RULE_PARTS: readonly { set: RuleSet; id: string; name: string; steps: readonly string[] }[] = [
  { set: 'P1', id: 'appeal', name: 'If your plan says no', steps: ['claim-denied', 'care-refused', 'care-ending'] },
  { set: 'P2', id: 'network', name: 'Finding a doctor in your plan', steps: ['out-of-network', 'doctor-leaving'] },
  { set: 'P3', id: 'complain', name: 'Who to complain to', steps: ['surprise-bill', 'equipment'] },
];
