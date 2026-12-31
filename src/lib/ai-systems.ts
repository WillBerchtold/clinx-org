/**
 * The AI note-taker that the maker of a record system sells, beside the health centers that named the system:
 * the table on /health-centers/record-systems/ and one line on each label that has a matching system. The counts
 * are those of ./hc-systems.ts, by the same rule for names. Naming a system is not using its maker's note-taker,
 * and both places say so.
 */
import { LABELS } from './ai-labels';
import type { Label } from './ai-labels/types';
import { FRONT } from './ai-section';
import { SYSTEMS_PATH, familyLabel, ofFamily, systemYears, type FamilyId, type Tally } from './hc-systems';

export const OWN_ID = 'note-takers';
export const OWN_HREF = `${SYSTEMS_PATH}#${OWN_ID}`;

interface Taker {
  system: FamilyId;
  /** The second line of HRSA's list that is added in, where there is one. */
  through?: string;
  /** The tool's label, where ClinX has one. */
  label?: Label['slug'];
  /**
   * The label's first figure, worded to stand beside the others: whose fees it counts and what doubles it. Left out
   * where the label's own words do. tests/hc-systems.test.ts holds each to the sentence on its label.
   */
  limit?: string;
  /** With no label: the tool's name, the maker's own saved page, and what that page calls it. None, where no page was read. */
  page?: { name: string; href: string; called?: string };
  /** With no label: where the contract stands, and where that is written down. */
  contract?: { say: string; href?: string };
}

const TAKERS: readonly Taker[] = [
  { system: 'ecw', label: 'sunoh' },
  { system: 'epic', through: 'OCHIN', page: { name: 'Epic AI Charting', href: 'https://www.epic.com/software/art/', called: 'called Art on Epic’s page' }, contract: { say: 'Not on the pages we saved', href: `${FRONT}#epic` } },
  { system: 'athena', label: 'athenaambient', limit: '12 months of fees; one copy doubles it for some confidentiality and patient-data breaches' },
  { system: 'nextgen', through: 'OSIS', label: 'nextgen', limit: '12 months’ fees; for privacy claims, 2 times that or $1,000,000, whichever is more' },
  { system: 'greenway', label: 'greenway', limit: '3 months of Clinical Assist fees or $25,000, whichever is less' },
  { system: 'allscripts', page: { name: 'Veradigm Ambient Scribe', href: 'https://veradigm.com/veradigm-ambient-scribe/' }, contract: { say: 'Not on its product page' } },
  { system: 'cerner', contract: { say: 'Ask Oracle' } },
];

export interface OwnTaker extends Omit<Taker, 'label'> {
  name: string;
  label: Label | null;
  named: Tally;
}

const latest = () => systemYears().at(-1)!;

/** Each maker with a row, the one named by the most health centers first. */
export const ownTakers = (): OwnTaker[] =>
  TAKERS.map(({ label, ...t }) => {
    const found = label ? LABELS.find((l) => l.slug === label) : null;
    if (found === undefined) throw new Error(`No tool label at "${label}"`);
    return { ...t, name: familyLabel(t.system), label: found, named: ofFamily(latest(), t.system) };
  }).sort((a, b) => b.named.centers - a.named.centers);

/** Health centers that named a company on HRSA's list with no row in the table. Names left as Other are not among them. */
export const notLookedAt = (): number => {
  const y = latest();
  const rows = new Set<FamilyId>([...TAKERS.map((t) => t.system), 'other', 'none']);
  return [...y.family].filter(([f]) => !rows.has(f)).reduce((n, [, t]) => n + t.centers, 0);
};

/** The count printed on a tool's label: null for a tool whose maker sells no record system on HRSA's list. */
export const namedMaker = (slug: Label['slug']): { centers: number; year: number } | null => {
  const t = TAKERS.find((x) => x.label === slug);
  return t ? { centers: ofFamily(latest(), t.system).centers, year: latest().year } : null;
};
