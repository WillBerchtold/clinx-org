/** Every tool label of "AI in Healthcare", in the order the pages list them. A new label is a file and a line here. */
import { ABRIDGE } from './abridge';
import { ATHENAAMBIENT } from './athenaambient';
import { FREED } from './freed';
import { GREENWAY } from './greenway';
import { HEIDI } from './heidi';
import { NABLA } from './nabla';
import { NEXTGEN } from './nextgen';
import { SUKI } from './suki';
import { SUNOH } from './sunoh';
import type { Label } from './types';

export const LABELS: readonly Label[] = [NABLA, ABRIDGE, FREED, HEIDI, SUKI, SUNOH, ATHENAAMBIENT, NEXTGEN, GREENWAY];

/** The address of a tool's label. */
export const labelHref = (slug: string): string => `/ai/labels/${slug}/`;
