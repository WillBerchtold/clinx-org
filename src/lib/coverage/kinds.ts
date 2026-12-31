/**
 * Every kind of coverage a reader may have, in the order and under the headings each section's question shows them.
 * A section words the common kinds itself (patient-sources.ts, insurer-no.ts); the rest are named here once, and
 * `everyKind` puts both together. So no section can leave a kind out: tests/patients.test.ts checks each one.
 */
import type { Choice } from '../patient-types';

export const GROUPS = ['From a job, or bought yourself', 'Medicare', 'Medicaid and CHIP', 'Military, veterans and tribal', 'Not sure?'] as const;
export type Group = (typeof GROUPS)[number];
const [JOB, MEDICARE, MEDICAID, SERVICE, UNSURE] = GROUPS;

/** Which heading a kind stands under, in the order shown. The first ids are the ones the sections word themselves. */
const PLACE: readonly (readonly [string, Group])[] = [
  ['private', JOB], ['market', JOB], ['self-funded', JOB], ['job', JOB], ['government', JOB], ['federal', JOB], ['church', JOB], ['short-term', JOB], ['sharing', JOB],
  ['medicare', MEDICARE], ['medicare-advantage', MEDICARE], ['medicare-drugs', MEDICARE], ['medigap', MEDICARE], ['dual-one', MEDICARE], ['dual-two', MEDICARE], ['pace', MEDICARE],
  ['medicaid-plan', MEDICAID], ['medicaid-state', MEDICAID], ['chip', MEDICAID],
  ['tricare', SERVICE], ['tricare-life', SERVICE], ['va', SERVICE], ['champva', SERVICE], ['ihs', SERVICE],
  ['other', UNSURE],
];

/** The kinds that are worded once for every section. */
export const MORE: readonly Choice[] = [
  { id: 'government', name: 'State, city or school job plan', hint: 'Your employer is a state or local government', staffHint: 'The employer is a state or local government' },
  { id: 'federal', name: 'Federal or postal employee plan', hint: 'FEHB or PSHB, working or retired' },
  { id: 'church', name: 'Church plan, or an older “grandfathered” plan', hint: 'Your plan’s papers say so', staffHint: 'The plan’s papers say so' },
  { id: 'short-term', name: 'Short-term plan', hint: 'Sold for a few months at a time' },
  { id: 'sharing', name: 'Health care sharing ministry', hint: 'Members share each other’s bills' },
  { id: 'medigap', name: 'Medicare and a Medigap policy', hint: 'A supplement that pays after Original Medicare' },
  { id: 'dual-one', name: 'Medicare and Medicaid in one plan', hint: 'One plan runs both, with one appeal' },
  { id: 'dual-two', name: 'Medicare and Medicaid, separately', hint: 'A card for each' },
  { id: 'pace', name: 'PACE', hint: 'Care through a PACE center' },
  { id: 'chip', name: 'CHIP', hint: 'Children’s coverage, often under your state’s own name', staffHint: 'Children’s coverage, often under the state’s own name' },
  { id: 'tricare', name: 'TRICARE', hint: 'Military, retired military and family. Humana Military and TriWest run it.' },
  { id: 'tricare-life', name: 'TRICARE For Life', hint: 'TRICARE with Medicare' },
  { id: 'va', name: 'VA health care', hint: 'Care from the VA, or that it sends you out for', staffHint: 'Care from the VA, or that it sends them out for' },
  { id: 'champva', name: 'CHAMPVA', hint: 'Family of some veterans' },
  { id: 'ihs', name: 'Indian Health Service', hint: 'IHS, tribal or urban Indian care' },
];

/** A section's own kinds and all the others, each under its heading. */
export function everyKind(own: readonly Choice[]): Choice[] {
  const all = [...own, ...MORE];
  for (const c of all) if (!PLACE.some(([id]) => id === c.id)) throw new Error(`"${c.id}" is not a kind of coverage that src/lib/coverage/kinds.ts places`);
  return PLACE.flatMap(([id, group]) => all.filter((c) => c.id === id).map((c) => ({ ...c, group })));
}
/** What a sheet is headed with: the kind's name. */
export const kindName = (id: string): string => {
  const c = MORE.find((m) => m.id === id);
  if (!c) throw new Error(`No kind "${id}"`);
  return c.name;
};
