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
export interface Choice { id: string; name: string; hint: string; staffName?: string; staffHint?: string; /** The heading the choice stands under, where a question has many. */ group?: string }
export interface Question { legend: string; staffLegend: string; choices: readonly Choice[] }
export interface Sheet {
  /** The sheet's address on the patient page. */
  id: string;
  /** For each question, in order, the choice id the sheet answers, or several where the same rules cover them. */
  picks: readonly (string | readonly string[])[];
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
export const MOST_CHOICES = 24;

/** The classes that say which answers show this sheet. */
export function positions(section: Section, sheet: Sheet): string[] {
  return section.questions.flatMap((q, i) => [sheet.picks[i] ?? []].flat().map((id) => {
    const at = q.choices.findIndex((c) => c.id === id);
    if (at < 0) throw new Error(`${section.slug}: sheet ${sheet.id} picks no choice of question ${i + 1}`);
    return `${AXES[i]}${at + 1}`;
  }));
}

/** A number to call, with the country's 1 whether or not it is printed. */
export const telHref = (tel: string): string => `tel:+${tel.replaceAll('-', '').replace(/^(?=\d{10}$)/, '1')}`;
