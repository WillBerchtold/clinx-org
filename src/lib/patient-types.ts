/**
 * What a patient section is made of. Each section is one file of words and sources (src/lib/patient-*.ts),
 * drawn twice by src/components/patients: the page for the patient and the page for clinic staff.
 * A reader answers up to two questions and gets one sheet. Each statement of law names its source.
 */

export interface Rule { label: string; href: string }
export interface Step { do: string; say: string; rules?: readonly Rule[]; link?: { href: string; label: string } }
export interface Call { who: string; tel?: string; href?: string; say?: string }
/** The deadline or the one thing to know first. `staff` is the same line where the patient's says "you". */
export interface Clock { figure: string; say: string; staff: string; rules?: readonly Rule[] }
export interface Fact { say: string; rules?: readonly Rule[] }
export interface Who { ask: string; can: string; rules?: readonly Rule[] }
export interface Staff { say: readonly string[]; who: readonly Who[]; dont: readonly string[] }
export interface Choice { id: string; name: string; hint: string; staffName?: string; staffHint?: string }
export interface Question { legend: string; staffLegend: string; choices: readonly Choice[] }
export interface Sheet {
  /** The sheet's address on the patient page. */
  id: string;
  /** One choice id for each question, in the order of the questions. */
  picks: readonly string[];
  which: string;
  staffWhich: string;
  clock: Clock;
  /** What the law gives, and where it gives nothing. */
  facts?: { title: string; lines: readonly Fact[] };
  steps: readonly Step[];
  calls: readonly Call[];
  letter?: string;
  staff: Staff;
}
export interface Section {
  slug: string;
  title: string;
  staffTitle: string;
  description: string;
  staffDescription: string;
  lead: string;
  staffLead: string;
  /** The coverage the page does not cover, in a few words. */
  notCovered: string;
  /** The emergency line: the part in bold, then the rest. */
  urgent: { strong: string; rest: string };
  /** Said before the reader picks, where it changes what they should do. */
  warning?: string;
  /** At most two. */
  questions: readonly Question[];
  sheets: readonly Sheet[];
  leave: readonly string[];
  hard: readonly { q: string; a: string }[];
}

/** The letters that stand for the two questions in a radio button's id and a sheet's classes (a1, b4). */
export const AXES = ['a', 'b'] as const;
/** As many choices as src/styles/patients.css knows for one question. */
export const MOST_CHOICES = 7;

/** The classes that say which answers show this sheet. */
export function positions(section: Section, sheet: Sheet): string[] {
  return section.questions.map((q, i) => {
    const at = q.choices.findIndex((c) => c.id === sheet.picks[i]);
    if (at < 0) throw new Error(`${section.slug}: sheet ${sheet.id} picks no choice of question ${i + 1}`);
    return `${AXES[i]}${at + 1}`;
  });
}

export const telHref = (tel: string): string => `tel:+${tel.replaceAll('-', '')}`;
