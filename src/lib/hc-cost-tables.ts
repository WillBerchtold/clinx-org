/**
 * How many health centers' cost tables HRSA withholds in its public file, year by year, counted from the copies of the
 * reports (src/data/health-centers/records). The cost table is Table 8A.
 *
 * In plain words: HRSA marks a withheld cell with three dashes, and the mark takes two forms in its files. Up to the
 * file for 2024 the health center has no named row in the table: its row is one of those whose ID and every cell
 * is the mark. In the file for 2025 the row is named and every cell in it is the mark. Both are counted here as one
 * thing, a table withheld whole. A table withheld in part would be a third thing, and it stops the build.
 */
import { MARKS, headerRows, linesOf, rawFile, recordsSource } from './hc-records';

const TABLE = 'Table 8A';
const SHEET = 'Table8A';
const WITHHELD = MARKS.find((m) => m.name === 'withheld_confidential')!;
/** HRSA's own words for the mark, from the cover sheet of its workbooks. */
export const WITHHELD_WORDS = WITHHELD.cover;
/** The first year of the count. In the file for the year before it HRSA withholds the table for nearly every health center. */
export const COST_FROM = 2022;

interface CenterFile {
  key: string;
  years: Record<string, { tables: Record<string, { status: string }>; values: Record<string, string | null> }>;
}
export interface CostYear {
  year: number;
  /** Health centers in the file for that year. */
  all: number;
  /** The keys of those whose cost table is withheld whole. */
  withheld: ReadonlySet<string>;
}

let cache: CostYear[] | undefined;
/** Every year of the files, earliest first. */
export function costYears(): CostYear[] {
  if (cache) return cache;
  const years = recordsSource().years;
  const cells = new Map(years.map((y) => [y, linesOf(y).filter((l) => l.table === TABLE).map((l) => l.uiid)]));
  const withheld = new Map(years.map((y) => [y, new Set<string>()]));
  const all = new Map(years.map((y) => [y, 0]));
  for (const key of new Set(headerRows().map((h) => h.key))) {
    const doc = JSON.parse(rawFile(`centers/${key}.json`)) as CenterFile;
    for (const [y, report] of Object.entries(doc.years)) {
      const year = Number(y);
      const ids = cells.get(year);
      if (!ids || ids.length === 0) throw new Error(`${year}: the records name no cell of ${TABLE}`);
      all.set(year, all.get(year)! + 1);
      const status = report.tables[SHEET]?.status;
      const marked = ids.filter((id) => report.values[id] === WITHHELD.mark).length;
      if (status === 'row_withheld_unnamed' || (status === 'row_present' && marked === ids.length)) withheld.get(year)!.add(key);
      else if (status !== 'row_present' || marked > 0) throw new Error(`${key} in ${year}: ${TABLE} is ${status ?? 'missing'}, with ${marked} of ${ids.length} cells withheld`);
    }
  }
  cache = years.map((year) => ({ year, all: all.get(year)!, withheld: withheld.get(year)! }));
  return cache;
}
