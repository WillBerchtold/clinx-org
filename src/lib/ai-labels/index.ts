/** Every tool label of "AI in Healthcare", in the order the pages list them. A new label is a file and a line here. */
import { ABRIDGE } from './abridge';
import { FREED } from './freed';
import { HEIDI } from './heidi';
import { NABLA } from './nabla';
import { SUKI } from './suki';
import type { Label } from './types';

export const LABELS: readonly Label[] = [NABLA, ABRIDGE, FREED, HEIDI, SUKI];

/** The address of a tool's label. */
export const labelHref = (slug: string): string => `/preview/ai/labels/${slug}/`;
