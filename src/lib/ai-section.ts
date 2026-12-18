/** The pieces of "AI in Healthcare" by name, so that a link to one reads the same on every page. */
export const FRONT = '/preview/ai/';

export interface SectionPiece {
  title: string;
  say: string;
  href: string;
}
/** How the makers were chosen. */
export const CHOSEN =
  'Our rule is to label every note-taker with at least 4% of U.S. ambient-scribe revenue in Menlo Ventures’ latest per-company estimate (2025, published October 2025), and the note-taker built into each records system used by at least 2% of the 1,356 federally funded health centers that reported to HRSA for 2025. Menlo Ventures is an investor in Heidi, which this rule does not select. We kept Heidi’s label.';

/** The makers the rule adds. Nothing is said about them until their documents are read. */
export const READING: readonly string[] = ['Microsoft Dragon Copilot', 'Ambience', 'Epic AI Charting', 'Sunoh', 'athenaAmbient', 'NextGen Ambient Assist', 'Greenway Clinical Assist'];

export const PIECES = {
  front: { title: 'AI in Healthcare', say: 'What we know today, the rules by state and what comes next.', href: FRONT },
  pays: { title: 'Who pays when AI goes wrong?', say: 'What contracts, court papers and insurance rules say.', href: `${FRONT}who-pays/` },
  policy: { title: 'Your first AI policy', say: 'Ten decisions for a clinic, with sample wording for staff.', href: `${FRONT}policy/` },
  labels: { title: 'Tool labels', say: 'Five AI note-takers’ public terms and trials, each in the same form.', href: `${FRONT}#labels` },
  texas: { title: 'Note-taking in Texas', say: 'Whether the law says to tell the patient.', href: `${FRONT}note-taking/texas/` },
} as const satisfies Record<string, SectionPiece>;
export type PieceKey = keyof typeof PIECES;
