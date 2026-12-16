/**
 * The national count of health center patients by year, calculated by ClinX from the health center
 * records (src/data/health-centers/records). For each year it adds Table 3B, line 8, column d (field
 * T3b_L8_Cd, "Total Patients") of every health center in HRSA's file for that year. HRSA's file holds
 * the Health Center Program awardees only; look-alikes report in a file of their own and are not here.
 *
 * Each center counts a patient once, but a person seen at two health centers is counted by both, so
 * the total is a count of patients reported, not of people. HRSA publishes the same national total on
 * its national data page (NATIONAL_SOURCE); tests/hc-national.test.ts compares the two.
 *
 * Nothing is estimated: if any center's cell is missing, marked or not a whole number, the build stops.
 */
import { centerKeys, headerRows, linesOf, rawFile, recordsSource } from './hc-records';

/** The field ID of the total. The 2021 file names its line L809 and its column Cd09; the field ID is the same in every year. */
export const PATIENTS_FIELD = 'T3b_L8_Cd';
/** HRSA's page that publishes the national total of the Uniform Data System, year by year. */
export const NATIONAL_SOURCE = 'https://data.hrsa.gov/topics/healthcenters/uds/overview/national';

export interface NationalYear {
  year: number;
  /** The sum of every center's total patients for the year. */
  patients: number;
  /** The number of health centers in HRSA's file for the year, each of which reported a total. */
  centers: number;
}

interface CenterFile {
  key: string;
  years: Record<string, { tables: Record<string, { status: string }>; values: Record<string, string | null> }>;
}

let cache: NationalYear[] | undefined;

/** The national total for every year of the records, earliest first. */
export function nationalPatients(): NationalYear[] {
  if (cache) return cache;
  const years = recordsSource().years;
  for (const year of years) {
    const line = linesOf(year).find((l) => l.uiid === PATIENTS_FIELD);
    if (!line || line.table !== 'Table 3B' || !/^Total Patients\b/.test(line.lineTitle) || !/^Total \(d\)/.test(line.columnTitle)) {
      throw new Error(`${PATIENTS_FIELD} is not Table 3B's total patients in the ${year} dictionary`);
    }
  }
  const listed = new Map<number, Set<string>>(years.map((y) => [y, new Set()]));
  for (const h of headerRows()) {
    const set = listed.get(h.year);
    if (!set) throw new Error(`health-centers.csv lists ${h.key} in ${h.year}, a year the records do not cover`);
    if (set.has(h.key)) throw new Error(`health-centers.csv lists ${h.key} twice in ${h.year}`);
    set.add(h.key);
  }
  const totals = new Map<number, NationalYear>(years.map((year) => [year, { year, patients: 0, centers: 0 }]));
  for (const key of centerKeys()) {
    const doc = JSON.parse(rawFile(`centers/${key}.json`)) as CenterFile;
    if (doc.key !== key) throw new Error(`centers/${key}.json holds ${doc.key}`);
    for (const [y, report] of Object.entries(doc.years)) {
      const year = Number(y);
      if (!listed.get(year)?.has(key)) throw new Error(`centers/${key}.json has ${year}, which health-centers.csv does not list`);
      const value = report.values[PATIENTS_FIELD];
      if (report.tables['Table3B']?.status !== 'row_present' || typeof value !== 'string' || !/^\d+$/.test(value)) {
        throw new Error(`No total patients for ${key} in ${year}: ${String(value)}`);
      }
      const total = totals.get(year)!;
      total.patients += Number(value);
      total.centers += 1;
    }
  }
  cache = [...totals.values()];
  for (const t of cache) {
    if (t.centers !== listed.get(t.year)!.size) throw new Error(`${t.year}: ${t.centers} totals for ${listed.get(t.year)!.size} health centers`);
    if (!Number.isSafeInteger(t.patients)) throw new Error(`${t.year}: the total is too large to add exactly`);
  }
  return cache;
}

/** A count in millions to one decimal, rounded half up: 32,746,392 is "32.7". */
export function millions(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`Not a count: ${n}`);
  const tenths = Math.floor((n + 50_000) / 100_000);
  return `${Math.floor(tenths / 10)}.${tenths % 10}`;
}
