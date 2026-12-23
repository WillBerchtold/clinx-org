/**
 * Where 340B contract pharmacies are: in the same ZIP code area as the hospital or clinic, elsewhere in its state, in
 * a state next door, or farther. For the country, each state and each kind of site, with what each state's contract
 * pharmacy law says about the place of a pharmacy.
 *
 * In plain words: the federal registry gives an address for each site and for each of its contract pharmacies.
 * scripts/registry-reach.mjs compares the two addresses for one day of the registry and writes the counts to
 * src/data/registry/reach.json. The laws were read by hand from their saved texts (src/data/registry/reach-laws.json),
 * and each row carries the SHA-256 of the copy it was read from, so tests/reach.test.ts asks for a new reading when
 * the dataset saves a new text.
 *
 * The registry holds addresses and dates. It holds no prescriptions, no money and no patients, so nothing here says
 * how much a pharmacy dispenses, or that a pharmacy far away is wrong.
 */
import raw from '../data/registry/reach.json';
import lawFile from '../data/registry/reach-laws.json';
import { toCsv } from './drug-groups';
import { getLaws, lawsPath, type Law, type LawsData } from './laws';
import { STATES, TERRITORIES } from './state-map';

export const REACH_PATH = '/registry/reach/';
export const REACH_CSV = '/data/340b-pharmacy-reach.csv';

/** Arrangements by band: the same ZIP code area, elsewhere in the state, a state next door, farther. */
type Bands = [number, number, number, number];
interface StateRow {
  /** By kind of site: health centers, hospitals, other clinics with a federal grant. */
  all: Bands[];
  /** The same for the pharmacies matched to a company that also owns a health insurer or a pharmacy benefit manager. */
  insurer: Bands[];
  /** Sites by where their pharmacies are: only in the state, both, only in other states. */
  filers: [number, number, number][];
  /** Sites with a pharmacy in their own ZIP code area. */
  near: number[];
}
export interface LargePharmacy {
  id: string;
  name: string;
  city: string;
  state: string;
  company: string;
  out: number;
  in: number;
  places: number;
}
interface Year {
  day: string;
  /** In the state, next door, farther. */
  all: [number, number, number];
  insurer: [number, number, number];
  half: number;
  across: number;
}
interface ReachFile {
  day: string;
  source_sha256: string;
  listed: number;
  states: Record<string, StateRow>;
  pharmacies: { all: number; inside: number; across: number; only_across: number; half_inside: number };
  large: LargePharmacy[];
  filers_with_large: number;
  organizations: { all: number; none_inside: number };
  /** The first day of the next quarter: how many arrangements carry it as their start, and how many of those already end by it. */
  next: { day: string; begin: number; ended: number };
  /** The arrangements that begin on or after `since`, and those of them that begin on the first day of a quarter. */
  starts: { since: string; all: number; first_of_quarter: number };
  years: Year[];
  pairs: [string, string, number][];
}
export const REACH = raw as unknown as ReachFile;
/** The day of the registry the page is of (ISO). */
export const REACH_DAY = REACH.day;

export const KINDS = ['Health centers', 'Hospitals', 'Other clinics with a federal grant'] as const;
/** A state with fewer arrangements than this is shown as counts: a share of a handful says little. */
export const FEW = 100;

/** One group of arrangements, split by how far the pharmacy is. */
export interface Split {
  n: number;
  zip: number;
  elsewhere: number;
  /** The two before it together: every arrangement with a pharmacy in the site's own state. */
  inside: number;
  next: number;
  far: number;
}
const split = (cells: readonly Bands[]): Split => {
  const at = (b: number): number => cells.reduce((sum, c) => sum + c[b]!, 0);
  const [zip, elsewhere, next, far] = [at(0), at(1), at(2), at(3)];
  return { n: zip + elsewhere + next + far, zip, elsewhere, inside: zip + elsewhere, next, far };
};
const less = (a: Split, b: Split): Split => ({ n: a.n - b.n, zip: a.zip - b.zip, elsewhere: a.elsewhere - b.elsewhere, inside: a.inside - b.inside, next: a.next - b.next, far: a.far - b.far });

export interface Reach {
  all: Split;
  insurer: Split;
  /** Everything but the insurer-owned pharmacies. */
  rest: Split;
}
const reach = (rows: readonly StateRow[], kinds: readonly number[] = [0, 1, 2]): Reach => {
  const all = split(rows.flatMap((r) => kinds.map((k) => r.all[k]!)));
  const insurer = split(rows.flatMap((r) => kinds.map((k) => r.insurer[k]!)));
  return { all, insurer, rest: less(all, insurer) };
};
const rowsOf = Object.values(REACH.states);

/** The country as a whole. */
export const nation = (): Reach => reach(rowsOf);
/** One kind of site, by its place in KINDS. */
export const byKind = (kind: number): Reach => reach(rowsOf, [kind]);

export interface Sites {
  n: number;
  onlyInside: number;
  both: number;
  /** Sites with contract pharmacies in other states only. */
  onlyOut: number;
  /** Sites with at least one contract pharmacy in their own state. */
  inside: number;
  /** Sites with one in their own ZIP code area. */
  near: number;
}
const sites = (rows: readonly StateRow[]): Sites => {
  const at = (i: number): number => rows.reduce((sum, r) => sum + r.filers.reduce((s, f) => s + f[i]!, 0), 0);
  const [onlyInside, both, onlyOut] = [at(0), at(1), at(2)];
  return { n: onlyInside + both + onlyOut, onlyInside, both, onlyOut, inside: onlyInside + both, near: rows.reduce((sum, r) => sum + r.near.reduce((s, v) => s + v, 0), 0) };
};
export const allSites = (): Sites => sites(rowsOf);

export interface ReachState extends Reach {
  code: string;
  name: string;
  sites: Sites;
  /** False for a place that shares no border with a state: Alaska, Hawaii and the islands. */
  borders: boolean;
  law: PlaceLaw | null;
}
const NO_BORDER = ['AK', 'HI', 'MP', 'PR', 'VI'];
/** Places that are not one of the 50 states. */
const NOT_STATES = ['DC', 'MP', 'PR', 'VI'];

/** A state's or a territory's name; the build stops at a code the map does not know. */
const placeName = (code: string): string => {
  const place = [...STATES, ...TERRITORIES].find((s) => s.code === code);
  if (!place) throw new Error(`Where the pharmacies are: no name for ${code}`);
  return place.name;
};

/** Each state, the District of Columbia and each territory with a contract pharmacy arrangement, A to Z by name. */
export function reachStates(): ReachState[] {
  const laws = new Map(placeLaws().map((l) => [l.state, l]));
  return Object.entries(REACH.states)
    .map(([code, row]) => ({ code, name: placeName(code), ...reach([row]), sites: sites([row]), borders: !NO_BORDER.includes(code), law: laws.get(code) ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}
/** The 50 states alone. */
export const fiftyStates = (): ReachState[] => reachStates().filter((s) => !NOT_STATES.includes(s.code));
/** Whether more than half of a group's arrangements are with a pharmacy in the site's own state. */
export const mostlyInside = (s: Split): boolean => s.inside * 2 > s.n;

// ---------- The laws ----------

/** What a law's text says about where a contract pharmacy is. */
export type Says = 'outside' | 'tied' | 'any' | 'silent';
export const SAYS: readonly Says[] = ['outside', 'tied', 'any', 'silent'];
export const SAYS_LABEL: Readonly<Record<Says, string>> = {
  outside: 'Speaks of pharmacies outside the state',
  tied: 'Ties the arrangement to the state',
  any: 'Any place the hospital or clinic authorizes',
  silent: 'Does not say where',
};

interface LawRow {
  id: string;
  text: string;
  more: string;
  says: Says;
  words: string;
  at: string;
  note?: string;
  /** Where the law sends a reader for the meaning of "pharmacy". */
  defined_at?: string;
  /** That definition as read on the state's own site: whether it speaks of places outside the state. None when ClinX did not read it. */
  definition?: { says: 'outside' | 'silent'; words?: string; url: string };
  /** True when the quoted words stand in the law's second official text (more_url), not the first. */
  in_more?: boolean;
  /** The later act that rewrote this law, and now stands for the state. */
  replaced_by?: string;
  /** The earlier law this act changes in part. Its words on where a pharmacy is still hold, so it stands for the state. */
  adds_to?: string;
}
export interface PlaceLaw {
  id: string;
  state: string;
  name: string;
  law: Law;
  says: Says;
  /** The law's own words, and where in it they stand. */
  words: string;
  at: string;
  note: string;
  definedAt: string;
  definition: LawRow['definition'] | null;
  /** The second official text, for a law whose quoted words are there and not in the first; empty for the rest. */
  quotedAt: string;
  read: { text: string; more: string };
}
const lawRows = lawFile as unknown as { read: string; laws: LawRow[] };
/** The day the laws were read for this page (ISO). */
export const LAWS_READ_ON = lawRows.read;

/**
 * One law for each state with a contract pharmacy law, by the state's name. It stops the build when the file and the
 * laws table disagree: a contract pharmacy law with no row, or a row for a law the table does not tag as one. Where a
 * later act rewrote an earlier one, the later act stands for the state. Where a later act changed only another part, the
 * earlier one does.
 */
export function placeLaws(data: LawsData = getLaws()): PlaceLaw[] {
  const tagged = new Map(data.laws.filter((l) => l.kinds.includes('contract-pharmacy')).map((l) => [l.lawId, l]));
  const stop = (id: string, what: string): never => {
    throw new Error(`Contract pharmacy laws, by place: ${id} ${what}. Read its saved text and correct src/data/registry/reach-laws.json`);
  };
  const ids = new Set(lawRows.laws.map((r) => r.id));
  for (const id of tagged.keys()) if (!ids.has(id)) stop(id, 'has no row');
  if (ids.size !== lawRows.laws.length) stop('a law', 'has two rows');
  const out = lawRows.laws
    .map((r) => ({ r, law: tagged.get(r.id) ?? stop(r.id, 'is not a contract pharmacy law in the laws table') }))
    .filter(({ r, law }) => {
      if (![r.words, r.at].every((v) => v.trim()) || !SAYS.includes(r.says)) stop(r.id, 'has an empty cell');
      if (r.in_more && !law.moreUrl) stop(r.id, 'has no second official text to link to');
      if (r.definition && !r.defined_at) stop(r.id, 'has a definition and no section for it');
      if (r.replaced_by && !tagged.has(r.replaced_by)) stop(r.id, 'is replaced by a law the table does not hold');
      if (r.adds_to && tagged.get(r.adds_to)?.state !== law.state) stop(r.id, 'adds to a law of its state that the table does not hold');
      return !r.replaced_by && !r.adds_to;
    })
    .map(({ r, law }): PlaceLaw => ({ id: r.id, state: law.state, name: placeName(law.state), law, says: r.says, words: r.words, at: r.at, note: r.note ?? '', definedAt: r.defined_at ?? '', definition: r.definition ?? null, quotedAt: r.in_more ? law.moreUrl : '', read: { text: r.text, more: r.more } }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  if (new Set(out.map((l) => l.state)).size !== out.length) stop('a state', 'has two laws in force on this page');
  return out;
}
/** The laws that take the meaning of "pharmacy" from another section, and which of those sections were read. */
export function definitions(laws: readonly PlaceLaw[] = placeLaws()): Record<'all' | 'outside' | 'silent' | 'unread', PlaceLaw[]> {
  const all = laws.filter((l) => l.definedAt);
  return { all, outside: all.filter((l) => l.definition?.says === 'outside'), silent: all.filter((l) => l.definition?.says === 'silent'), unread: all.filter((l) => !l.definition) };
}
/** The rows as the file has them, the earlier acts too. */
export const lawReadings = (): readonly LawRow[] => lawRows.laws;
/** A law's entry on its state's laws page, which links to the official text and the saved copy. */
export const placeLawPath = (l: PlaceLaw): string => `${lawsPath(l.state)}#${l.id}`;

// ---------- The pharmacies that hold half of what crosses a state line ----------

/** A name in the registry's capitals, as words: "MOUNT PROSPECT" as "Mount Prospect". */
export const inWords = (text: string): string => text.toLowerCase().replace(/(^|[\s/-])([a-z])/g, (_, gap: string, letter: string) => gap + letter.toUpperCase());

// ---------- The file ----------

/** The columns of the file, each with what it holds. */
export const CSV_COLUMNS: ReadonlyArray<{ key: string; holds: string; value: (s: ReachState) => string }> = [
  { key: 'state', holds: 'The two letters of the state, district or territory of the site.', value: (s) => s.code },
  { key: 'name', holds: 'Its name.', value: (s) => s.name },
  { key: 'day', holds: 'The day of the registry the row counts.', value: () => REACH_DAY },
  { key: 'arrangements', holds: 'Arrangements in force that day: one site, one contract pharmacy.', value: (s) => String(s.all.n) },
  { key: 'same_zip_area', holds: 'Those whose pharmacy has the same first three ZIP code digits as the site, in the same state.', value: (s) => String(s.all.zip) },
  { key: 'elsewhere_in_state', holds: 'Those with a pharmacy elsewhere in the state.', value: (s) => String(s.all.elsewhere) },
  { key: 'state_next_door', holds: 'Those whose pharmacy is over the border, in a neighboring state.', value: (s) => String(s.all.next) },
  { key: 'farther', holds: 'Those with a pharmacy in any other state.', value: (s) => String(s.all.far) },
  { key: 'insurer_owned', holds: 'Those with an insurer-owned pharmacy, as this page uses the word.', value: (s) => String(s.insurer.n) },
  { key: 'insurer_owned_in_state', holds: 'Of those, the ones with a pharmacy in the state.', value: (s) => String(s.insurer.inside) },
  { key: 'sites', holds: 'Sites, by 340B ID, with a contract pharmacy.', value: (s) => String(s.sites.n) },
  { key: 'sites_one_in_state', holds: 'Sites with a contract pharmacy in their own state.', value: (s) => String(s.sites.inside) },
  { key: 'sites_one_in_zip_area', holds: 'Sites with one in their own ZIP code area.', value: (s) => String(s.sites.near) },
  { key: 'sites_none_in_state', holds: 'Sites with contract pharmacies in other states only.', value: (s) => String(s.sites.onlyOut) },
  { key: 'law_id', holds: 'The state’s contract pharmacy law, by its name in state-laws.csv. Blank where the table has none.', value: (s) => s.law?.id ?? '' },
  { key: 'law_on_place', holds: 'What ClinX reads in the law’s text about where a contract pharmacy is.', value: (s) => (s.law ? SAYS_LABEL[s.law.says] : '') },
  { key: 'law_words', holds: 'The law’s own words on it.', value: (s) => s.law?.words ?? '' },
  { key: 'law_section', holds: 'Where the words stand.', value: (s) => s.law?.at ?? '' },
  { key: 'law_note', holds: 'What ClinX adds about those words, such as what a definition in another section covers.', value: (s) => s.law?.note ?? '' },
];
export const reachCsv = (): string => toCsv(CSV_COLUMNS.map((c) => c.key), reachStates().map((s) => CSV_COLUMNS.map((c) => c.value(s))));
