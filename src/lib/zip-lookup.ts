/**
 * The ZIP code lookup's own rules, with nothing in them that needs the build: the page's script, the files it reads
 * and the tests all use this one copy. What is typed is read here, a count's words are chosen here, and the table a
 * reader saves is written here, so the page, the lookup files and the CSV files cannot say different things.
 */

/** The version of the lookup files. The script refuses a file of another version. */
export const LOOKUP_VERSION = 1;
/** The most ZIP codes one lookup takes. A longer list belongs in the state files. */
export const MOST_ZIPS = 60;

/** A count as a file holds it: the number, 'h' where it is hidden, 'b' where the health center entered nothing, null where HRSA's file has no row. */
export type Held = number | 'h' | 'b' | null;
/** The four kinds of insurance HRSA's table has, in its order. */
export const KINDS = [
  { id: 'uninsured', label: 'No insurance' },
  { id: 'medicaid_chip_other_public', label: 'Medicaid, CHIP and other public' },
  { id: 'medicare', label: 'Medicare' },
  { id: 'private', label: 'Private' },
] as const;

/** The words of a cell with no number in it. The page explains each one. */
export const WITHHELD = 'Withheld';
export const NO_ENTRY = 'No entry';
export const NOT_LISTED = 'Not listed';
export const wordsOf = (v: Held): string => (v === 'h' ? WITHHELD : v === 'b' ? NO_ENTRY : v === null ? NOT_LISTED : v.toLocaleString('en-US'));
/** The same for a file: a plain number, or the word. */
export const fileWords = (v: Held): string => (typeof v === 'number' ? String(v) : wordsOf(v));

/** A health center in a lookup file: its key, name, city and state, as HRSA's latest file prints them. */
export type LookupCenter = readonly [key: string, name: string, city: string, state: string];
/**
 * One health center's counts for one ZIP code: its place in the file's list of centers, its patients in each year,
 * and the four kinds of insurance for the latest year (left out when it has no row that year).
 */
export type LookupRow = readonly [center: number, patients: readonly Held[], kinds?: readonly Held[]];
export interface LookupFile {
  v: number;
  years: readonly number[];
  centers: readonly LookupCenter[];
  zips: Readonly<Record<string, readonly LookupRow[]>>;
}

/** The lookup files: one for each first two digits of a ZIP code, 00 to 99. */
export const LOOKUP_DATA = '/data/health-centers/zips/';
export const firstTwo = (zip: string): string => zip.slice(0, 2);
export const lookupAddress = (first: string): string => `${LOOKUP_DATA}${first}.js`;

export interface Read {
  /** The ZIP codes, each once, in the order typed. */
  zips: string[];
  /** Shorter numbers read as ZIP codes whose first zeros a spreadsheet dropped. */
  padded: { typed: string; zip: string }[];
  /** What was typed and is not a ZIP code. */
  not: string[];
  /** ZIP codes past the most one lookup takes. */
  over: number;
}
/** The first ZIP code in use. A shorter number below it has not lost its zeros: it is a count from the next column. */
const FIRST_ZIP = 501;
/**
 * Reads what a person typed or pasted: ZIP codes apart by spaces, commas, semicolons or line breaks, in quotes or not,
 * with or without the four extra digits, and with or without the hyphen before them.
 */
export function readZips(typed: string): Read {
  const zips: string[] = [];
  const padded: Read['padded'] = [];
  const not: string[] = [];
  const words = typed.split(/[\s,;]+/).map((w) => w.replace(/^["'“”‘’]+|["'“”‘’.]+$/g, ''));
  for (const word of words.filter((w) => w !== '')) {
    const digits = /^(\d{3,5})(?:[-–]\d{4})?$/.exec(word)?.[1] ?? /^(\d{5})\d{4}$/.exec(word)?.[1];
    if (digits === undefined || (digits.length < 5 && Number(digits) < FIRST_ZIP)) {
      not.push(word);
      continue;
    }
    const zip = digits.padStart(5, '0');
    if (digits.length < 5 && !padded.some((p) => p.zip === zip)) padded.push({ typed: digits, zip });
    if (!zips.includes(zip)) zips.push(zip);
  }
  return { zips: zips.slice(0, MOST_ZIPS), padded, not, over: Math.max(0, zips.length - MOST_ZIPS) };
}

/** The part of the page's address that names a lookup: "#02907,02908". A browser keeps what follows # to itself. */
export const hashOf = (zips: readonly string[]): string => `#${zips.join(',')}`;
/** The ZIP codes an address names, or none when what follows # is something else, such as a section of the page. */
export function zipsOfHash(hash: string): string[] {
  const words = hash.replace(/^#/, '').replace(/%2C/gi, ',');
  return /^\d{5}(,\d{5})*$/.test(words) ? readZips(words).zips : [];
}

/** How many health centers a ZIP code has a row for in one year, out of the file's years. */
export const centersIn = (rows: readonly LookupRow[], year: number): number => rows.filter((r) => r[1][year] !== null).length;

const quote = (t: string): string => (/[",\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t);
export const csvLine = (cells: readonly string[]): string => `${cells.map(quote).join(',')}\n`;
/** The columns of every table of ZIP codes and health centers: the state files and the one a reader saves. */
export const tableHead = (years: readonly number[]): string[] => {
  const last = years[years.length - 1]!;
  return ['zip', 'health_center', 'name', 'city', 'state', ...years.map((y) => `patients_${y}`), ...KINDS.map((k) => `${k.id}_${last}`)];
};
/** The rows of that table for one ZIP code. A health center with no row in the latest year has no kinds of insurance to give. */
export const tableLines = (zip: string, rows: readonly LookupRow[], centers: readonly LookupCenter[]): string[] =>
  rows.map((r) => csvLine([zip, ...centers[r[0]]!, ...r[1].map(fileWords), ...(r[2] ?? KINDS.map(() => null)).map(fileWords)]));
/** The line of a ZIP code no health center named, so that a list a reader saves has every ZIP code they typed. */
export const NOT_NAMED = 'No health center named it';
export const notNamedLine = (zip: string, years: readonly number[]): string => csvLine([zip, '', NOT_NAMED, '', '', ...[...years, ...KINDS].map(() => NOT_LISTED)]);
