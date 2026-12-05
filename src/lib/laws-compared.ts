/**
 * The state reporting laws side by side: for each state with a law the laws table tags as reporting,
 * what the law has reported, who files, who receives it, how often, and what the law makes public.
 * Every cell was read from the law's saved text in the dataset (src/data/laws-compared/laws-compared.json);
 * where a law is silent the cell says so. The law's own name and link come from the laws table.
 */
import compared from '../data/laws-compared/laws-compared.json';
import { getLaws, lawsOf, type Law, type LawsData } from './laws';
import { stateName } from './states';

/** What a law makes public, in the law's own terms. */
export type PublicForm = 'posted' | 'named' | 'some-by-filer' | 'combined' | 'set-by-law' | 'on-request' | 'private' | 'not-said';

export const PUBLIC_FORM_LABEL: Readonly<Record<PublicForm, string>> = {
  posted: "Each filer's report is posted",
  named: 'A report to legislative committees names some filers',
  'some-by-filer': 'A state report shows some items by filer',
  combined: 'A report of combined figures',
  'set-by-law': 'Posting set by law',
  'on-request': 'Combined totals, on request',
  private: 'Kept confidential',
  'not-said': 'The law does not say',
};

export interface ComparedLaw {
  state: string;
  name: string;
  laws: readonly Law[];
  what: string;
  files: string;
  receives: string;
  often: string;
  form: PublicForm;
  public: string;
}

interface Row {
  state: string;
  laws: string[];
  what: string;
  files: string;
  receives: string;
  often: string;
  form: string;
  public: string;
}

/** The day the laws were read for the comparison, as an ISO date. */
export const COMPARED_READ_ON: string = (compared as { read: string }).read;

/** The address of the comparison page. */
export const LAWS_COMPARED_PATH = '/scorecard/laws-compared/';

/**
 * The comparison, one entry per state, by state name. It stops the build when the file and the laws
 * table disagree: a state with a reporting law that has no row, a row for a state without one, or a
 * row that names a law the table does not hold.
 */
export function lawsCompared(data: LawsData = getLaws()): ComparedLaw[] {
  const rows = (compared as { states: Row[] }).states;
  const reporting = new Set(data.laws.filter((l) => l.kinds.includes('reporting')).map((l) => l.state));
  const covered = new Set(rows.map((r) => r.state));
  for (const code of reporting) if (!covered.has(code)) throw new Error(`Laws compared: ${code} has a reporting law and no row`);
  for (const code of covered) if (!reporting.has(code)) throw new Error(`Laws compared: ${code} has a row and no reporting law`);
  if (covered.size !== rows.length) throw new Error('Laws compared: a state has two rows');
  return rows
    .map((r) => {
      const own = lawsOf(data, r.state);
      const laws = r.laws.map((id) => {
        const law = own.find((l) => l.lawId === id);
        if (!law) throw new Error(`Laws compared: ${r.state} names ${id}, which the laws table does not hold for that state`);
        return law;
      });
      if (!(r.form in PUBLIC_FORM_LABEL)) throw new Error(`Laws compared: ${r.state} has the unknown form "${r.form}"`);
      for (const key of ['what', 'files', 'receives', 'often', 'public'] as const) {
        if (r[key].trim() === '') throw new Error(`Laws compared: ${r.state} has an empty "${key}"`);
      }
      return { state: r.state, name: stateName(r.state), laws, what: r.what, files: r.files, receives: r.receives, often: r.often, form: r.form as PublicForm, public: r.public };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}
