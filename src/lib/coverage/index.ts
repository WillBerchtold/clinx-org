/** The sheets for the kinds of coverage in kinds.ts, by section. Each file holds one family of coverage and its sources. */
import type { Sheet } from '../patient-types';
import { DUALS } from './duals';
import { CHILDREN_AND_TRIBAL } from './children-tribal';
import { JOB_AND_OTHER } from './job-other';
import { MILITARY } from './military';

export type SectionSlug = 'insurer-says-no' | 'no-doctor-in-time' | 'care-interrupted' | 'equipment-stuck' | 'plan-rules';
/** One family's sheets for every section. */
export type Family = Readonly<Record<SectionSlug, readonly Sheet[]>>;

export const moreSheets = (section: SectionSlug): Sheet[] => [JOB_AND_OTHER, DUALS, CHILDREN_AND_TRIBAL, MILITARY].flatMap((f) => [...f[section]]);
