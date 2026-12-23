/**
 * The federal poverty guidelines Sliding Fee works with: every year held in src/data/poverty-guidelines/,
 * newest first. A new year is a new file there and nothing else; scripts/poverty-guidelines.mjs holds each
 * file to its saved notice.
 */
import type { YearTable } from '../scripts/sliding-fee/engine';

export interface GuidelineYear extends YearTable {
  title: string;
  document: string;
  effective: string;
  url: string;
  pdf: string;
  checked: string;
  quotes: { effective: string; territories: string; definitions: string };
}

const files = import.meta.glob<GuidelineYear>('../data/poverty-guidelines/*.json', { eager: true, import: 'default' });
export const GUIDELINE_YEARS: readonly GuidelineYear[] = Object.values(files).sort((a, b) => b.year - a.year);
export const NEWEST: GuidelineYear = GUIDELINE_YEARS[0]!;
if (GUIDELINE_YEARS.length === 0) throw new Error('src/data/poverty-guidelines/ holds no year');

/** What the tool's script needs of each year, and no more. */
export const tablesForScript = (): readonly YearTable[] => GUIDELINE_YEARS.map(({ year, citation, published, places }) => ({ year, citation, published, places }));
