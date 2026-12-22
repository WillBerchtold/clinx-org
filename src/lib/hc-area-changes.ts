/**
 * Shortage areas that HRSA marks Proposed For Withdrawal or withdrew in the last 365 days, beside health center sites:
 * the health centers' own designations, the areas by kind of care, and the counties with a site that one of
 * those areas names. The lists of areas come from the shortage area copy (src/data/health-centers/areas/); the
 * sites, the own designations and the areas marked Designated in each county from the counts of the same day
 * (src/data/health-centers/area-sites/, made by scripts/hc/area-sites.mjs). Nothing here is typed by hand.
 *
 * In plain words: a county is counted when HRSA names it in an area's list of counties. The area can be a part
 * of the county, so a site in the county can stand outside the area. No county or health center is ranked.
 */
import { parseCsv } from './csv';
import { AREAS_PATH, NO_STATE, getIndex, nameOf, rawFile as areasFile, stateCodes } from './hc-areas';

export const CHANGES_PATH = `${AREAS_PATH}changes/`;
export const CHANGES_NAME = 'Changes and health centers';
export const CHANGES_DATA = '/data/health-centers/designations/';

export const CARE = ['PC', 'DH', 'MH'] as const;
export type Care = (typeof CARE)[number];
export const CARE_NAMES: Readonly<Record<Care, string>> = { PC: 'Primary care', DH: 'Dental health', MH: 'Mental health' };

const FILES = import.meta.glob('../data/health-centers/area-sites/*.{json,csv}', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const held = (name: string): string => {
  const text = FILES[`../data/health-centers/area-sites/${name}`];
  if (text === undefined) throw new Error(`no counted file ${name}`);
  return text;
};
const once = <T>(make: () => T): (() => T) => {
  let made: { value: T } | null = null;
  return () => (made ??= { value: make() }).value;
};
const whole = (text: string): number => {
  if (!/^\d+$/.test(text)) throw new Error(`"${text}" is not a whole number`);
  return Number(text);
};
const care = (text: string): Care => {
  if (!(CARE as readonly string[]).includes(text)) throw new Error(`unknown kind of care ${text}`);
  return text as Care;
};

export interface SitesIndex {
  snapshot_day: string;
  window_start: string;
  sites: number;
  sites_not_matched_to_a_county: number;
  states_not_matched: string[];
  health_centers: number;
  own_designations: Record<'Designated' | 'Proposed For Withdrawal', number>;
  own_designations_withdrawn_in_window: number;
}
/** The day and the counts of the whole country. The two copies are always of one day (scripts/hc/area-sites.mjs). */
export const sitesIndex = once((): SitesIndex => {
  const index = JSON.parse(held('index.json')) as SitesIndex;
  if (index.snapshot_day !== getIndex().snapshot_day) throw new Error(`The site counts are of ${index.snapshot_day}, the shortage areas of ${getIndex().snapshot_day}`);
  return index;
});

// ---- The areas ----

export type Move = 'proposed' | 'withdrawn';
export interface MovingArea {
  key: string;
  care: Care;
  move: Move;
  /** Geographic: everyone in the area. Population: a group of the people in it, such as people with low incomes. */
  kind: 'geographic' | 'population';
  /** Every part of the area is a whole county. */
  wholeCounties: boolean;
  /** The designation that covers exactly the same area in the same kind of care and is marked Designated, or nothing. */
  sameArea: string;
  name: string;
  type: string;
  state: string;
  /** "Autauga County, AL". */
  counties: string[];
  /** HRSA's withdrawn date, for one that was withdrawn. */
  withdrawnOn: string;
}

const counties = (list: string): string[] => [...new Set(list.split(';').map((c) => c.trim()).filter((c) => c !== '' && c !== 'Not Determined'))];

/** Every area marked Proposed For Withdrawal, and every one withdrawn in the last 365 days, with HRSA's row for each. */
export const movingAreas = once((): MovingArea[] => {
  const rows = new Map<string, Record<string, string>>();
  for (const r of parseCsv(areasFile('proposed.csv'))) rows.set(`${r['key']}|${r['status']}`, r);
  for (const r of parseCsv(areasFile('recent.csv'))) if (r['event'] === 'withdrawn') rows.set(`${r['key']}|${r['status']}`, r);
  return parseCsv(held('areas.csv')).map((a) => {
    const r = rows.get(`${a['key']}|${a['status']}`);
    if (!r) throw new Error(`${a['key']} (${a['status']}) is not in the shortage area tables`);
    const move: Move = a['status'] === 'Withdrawn' ? 'withdrawn' : 'proposed';
    return {
      key: a['key']!, care: care(a['discipline']!), move, kind: a['kind'] === 'geographic' ? 'geographic' : 'population', wholeCounties: a['whole_counties'] === 'yes', sameArea: a['same_area_in_force']!,
      name: r['name']!, type: r['designation_type']!, state: r['state']!, counties: counties(r['counties']!), withdrawnOn: move === 'withdrawn' ? r['event_date_iso']! : '',
    };
  });
});

export interface CareCount {
  care: Care | 'all';
  /** Marked Proposed For Withdrawal. */
  proposed: number;
  proposedSame: number;
  withdrawn: number;
  withdrawnSame: number;
}
/** The areas by kind of care, then all three together: how many, and how many have the same area designated beside them. */
export const byCare = once((): CareCount[] => {
  const count = (which: Care | 'all'): CareCount => {
    const of = (move: Move, same: boolean): number => movingAreas().filter((a) => a.move === move && (which === 'all' || a.care === which) && (!same || a.sameArea !== '')).length;
    return { care: which, proposed: of('proposed', false), proposedSame: of('proposed', true), withdrawn: of('withdrawn', false), withdrawnSame: of('withdrawn', true) };
  };
  return [...CARE.map(count), count('all')];
});

const statusChanges = once(() => parseCsv(areasFile('changes.csv')).filter((r) => r['to_day'] === getIndex().snapshot_day && r['file'] === 'hpsa' && r['field'] === 'status'));
/** Between HRSA's last two files that ClinX holds: the shortage designations that went from Proposed For Withdrawal back to Designated, and the ones that got the mark. */
export const markChanges = once((): { back: number; marked: number; from: string } => {
  const from = new Set(statusChanges().map((r) => r['from_day']!));
  if (from.size > 1) throw new Error('The changes to the last file start from more than one day');
  return {
    back: statusChanges().filter((r) => r['before'] === 'Proposed For Withdrawal' && r['after'] === 'Designated').length,
    marked: statusChanges().filter((r) => r['before'] !== 'Proposed For Withdrawal' && r['after'] === 'Proposed For Withdrawal').length,
    from: [...from][0] ?? '',
  };
});

const marked = once(() => parseCsv(areasFile('proposed.csv')).filter((r) => r['file'] === 'hpsa'));
/** Every shortage designation marked Proposed For Withdrawal, prisons and other facilities included; medically underserved areas are another list. */
export const proposedDesignations = (): number => marked().length;
/** The ones among them that HRSA last updated after a day. */
export const markedUpdatedAfter = (iso: string): number => marked().filter((r) => r['last_update_date_iso']! > iso).length;
/** The areas withdrawn on one day, and how many of them have the same area designated now. */
export function withdrawnOn(iso: string): { all: number; same: number } {
  const areas = movingAreas().filter((a) => a.move === 'withdrawn' && a.withdrawnOn === iso);
  return { all: areas.length, same: areas.filter((a) => a.sameArea !== '').length };
}
/** The marked areas in which Medicare's bonus can be paid: geographic, for primary care or mental health. */
export const bonusAreas = (): number => movingAreas().filter((a) => a.move === 'proposed' && a.kind === 'geographic' && a.care !== 'DH').length;
/** The one day every area withdrawal carries, or nothing when they carry several. */
export function withdrawalDay(): string {
  const days = new Set(movingAreas().filter((a) => a.move === 'withdrawn').map((a) => a.withdrawnOn));
  return days.size === 1 ? [...days][0]! : '';
}

// ---- The health centers' own designations ----

export interface Center {
  id: string;
  name: string;
  state: string;
  sites: number;
  firstSite: string;
  /** HRSA's status and score of its own designation, by kind of care; an empty status when the list has none. */
  own: Record<Care, { status: string; score: string }>;
}
export const centers = once((): Center[] =>
  parseCsv(held('centers.csv')).map((r) => ({
    id: r['organization_id']!, name: r['name']!, state: r['state']!, sites: whole(r['sites']!), firstSite: r['first_site_added']!,
    own: Object.fromEntries(CARE.map((c) => [c, { status: r[`own_${c.toLowerCase()}`]!, score: r[`own_${c.toLowerCase()}_score`]! }])) as Center['own'],
  })),
);
/** Has its own designation, marked Designated, in all three kinds of care. */
export const holdsAll = (c: Center): boolean => CARE.every((k) => c.own[k].status === 'Designated');
export const withoutAll = (): Center[] => centers().filter((c) => !holdsAll(c));

export interface OwnWithdrawn {
  id: string;
  name: string;
  city: string;
  state: string;
  lookAlike: boolean;
  care: Care[];
  on: string;
  /** Its own sites in HRSA's list on the day. */
  sites: number;
  /** Other health centers with a site at the address of its designation. */
  sameAddress: string[];
  /** Health center sites in the same city in the list. */
  citySites: number;
}
/** Health centers whose own designation HRSA withdrew in the last 365 days, by state and name. */
export const ownWithdrawn = once((): OwnWithdrawn[] =>
  parseCsv(held('own-withdrawn.csv')).map((r) => ({
    id: r['organization_id']!, name: r['name']!, city: r['city']!, state: r['state']!, lookAlike: r['type']!.endsWith('Look A Like'), care: r['disciplines']!.split(' ').map(care), on: r['withdrawn_on']!,
    sites: whole(r['sites_in_list']!), sameAddress: r['same_address_centers']!.split('; ').filter((s) => s !== ''), citySites: whole(r['other_sites_in_city']!),
  })),
);

/** The ones among them that the file before still showed as Designated: withdrawn with no mark before it that ClinX saw. */
export const withdrawnUnmarked = once((): OwnWithdrawn[] => {
  const straight = new Set(statusChanges().filter((r) => r['before'] === 'Designated' && r['after'] === 'Withdrawn').map((r) => r['key']!));
  const names = new Set(parseCsv(areasFile('recent.csv')).filter((r) => r['event'] === 'withdrawn' && straight.has(r['key']!)).map((r) => `${r['name']}|${r['state']}`));
  return ownWithdrawn().filter((g) => names.has(`${g.name}|${g.state}`));
});

// ---- The counties ----

export interface CountyChange {
  county: string;
  state: string;
  sites: number;
  centers: number;
  proposed: Record<Care, number>;
  withdrawn: Record<Care, number>;
  designated: Record<Care, number>;
  /** Of the ones marked Designated, the geographic ones, in the two kinds of care Medicare's bonus is paid for. */
  geographic: Record<BonusCare, number>;
  /** Geographic areas withdrawn in the last 365 days, in the same two kinds. */
  geographicWithdrawn: Record<BonusCare, number>;
}
/** The kinds of care whose geographic areas Medicare's bonus to physicians is paid in. */
export const BONUS_CARE = ['PC', 'MH'] as const;
export type BonusCare = (typeof BONUS_CARE)[number];
const paysBonus = (c: Care): c is BonusCare => c !== 'DH';
const zero = (): Record<Care, number> => ({ PC: 0, DH: 0, MH: 0 });

/** Every county that an area marked Proposed For Withdrawal or withdrawn in the last 365 days names, A to Z, with its health center sites. */
export const countyChanges = once((): CountyChange[] => {
  const rows = new Map<string, CountyChange>();
  for (const r of parseCsv(held('counties.csv'))) {
    rows.set(`${r['county']}, ${r['state']}`, {
      county: r['county']!, state: r['state']!, sites: whole(r['sites']!), centers: whole(r['health_centers']!), proposed: zero(), withdrawn: zero(),
      designated: { PC: whole(r['designated_pc']!), DH: whole(r['designated_dh']!), MH: whole(r['designated_mh']!) },
      geographic: { PC: whole(r['geographic_pc']!), MH: whole(r['geographic_mh']!) }, geographicWithdrawn: { PC: 0, MH: 0 },
    });
  }
  const left = sitesIndex().states_not_matched;
  for (const a of movingAreas()) {
    for (const name of a.counties) {
      const row = rows.get(name);
      if (row) {
        row[a.move][a.care]++;
        if (a.move === 'withdrawn' && a.kind === 'geographic' && paysBonus(a.care)) row.geographicWithdrawn[a.care]++;
      } else if (!left.some((st) => name.endsWith(`, ${st}`))) throw new Error(`${name}, named by ${a.key}, is not among the counted counties`);
    }
  }
  return [...rows.values()].filter((c) => CARE.some((k) => c.proposed[k] + c.withdrawn[k] > 0)).sort((a, b) => a.county.localeCompare(b.county, 'en') || nameOf(a.state).localeCompare(nameOf(b.state), 'en'));
});
export const withSites = (): CountyChange[] => countyChanges().filter((c) => c.sites > 0);
/** The kinds of care in which an area of the county is marked Proposed For Withdrawal and none is marked Designated. */
export const nothingElse = (c: CountyChange): Care[] => CARE.filter((k) => c.proposed[k] > 0 && c.designated[k] === 0);
/** The kinds of care in which an area of the county was withdrawn and none is marked Designated. */
export const goneFor = (c: CountyChange): Care[] => CARE.filter((k) => c.withdrawn[k] > 0 && c.designated[k] === 0);
/** The counties with a site in which an area that Medicare's bonus is paid in was withdrawn, and the ones among them with no such area designated now for that kind of care. */
export function bonusCounties(): { withdrawn: CountyChange[]; noneNow: CountyChange[] } {
  const withdrawn = withSites().filter((c) => BONUS_CARE.some((k) => c.geographicWithdrawn[k] > 0));
  return { withdrawn, noneNow: withdrawn.filter((c) => BONUS_CARE.some((k) => c.geographicWithdrawn[k] > 0 && c.geographic[k] === 0)) };
}
/** Of the counties with no such area now, the ones that still have a geographic primary care area: Medicare pays the bonus to psychiatrists there as it does to other physicians. */
export const stillPrimary = (): CountyChange[] => bonusCounties().noneNow.filter((c) => c.geographic.PC > 0);
export const has = (c: CountyChange, move: Move): boolean => CARE.some((k) => c[move][k] > 0);

/** "Primary care 2, dental health 1", or None. */
export function careWords(counts: Record<Care, number>): string {
  const words = CARE.filter((k) => counts[k] > 0).map((k) => `${CARE_NAMES[k].toLowerCase()} ${counts[k]}`).join(', ');
  return words === '' ? 'None' : words[0]!.toUpperCase() + words.slice(1);
}
/** "Primary care, dental health", or None. */
export function careList(list: readonly Care[]): string {
  const words = list.map((k) => CARE_NAMES[k].toLowerCase()).join(', ');
  return words === '' ? 'None' : words[0]!.toUpperCase() + words.slice(1);
}
/** The states that hold a county of the list, for the filter. */
export const countyStates = (): { value: string; label: string }[] => {
  const present = new Set(withSites().map((c) => c.state));
  return stateCodes().filter((code) => code !== NO_STATE && present.has(code)).map((code) => ({ value: code, label: nameOf(code) }));
};

// ---- The downloads ----

const cell = (v: string | number): string => (/[",\n\r]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
const csv = (head: readonly string[], rows: readonly (readonly (string | number)[])[]): string => [head, ...rows].map((r) => r.map(cell).join(',')).join('\n') + '\n';
const each = (name: string): string[] => CARE.map((k) => `${name}_${k.toLowerCase()}`);

const countiesCsv = (): string =>
  csv(
    ['county', 'state', 'health_center_sites', 'health_centers', ...each('proposed'), ...each('withdrawn_365_days'), ...each('designated'), 'designated_geographic_pc', 'designated_geographic_mh'],
    [...countyChanges()].sort((a, b) => a.state.localeCompare(b.state) || a.county.localeCompare(b.county, 'en')).map((c) => [c.county, c.state, c.sites, c.centers, ...CARE.map((k) => c.proposed[k]), ...CARE.map((k) => c.withdrawn[k]), ...CARE.map((k) => c.designated[k]), ...BONUS_CARE.map((k) => c.geographic[k])]),
  );
const areasCsv = (): string =>
  csv(
    ['key', 'name', 'discipline', 'status', 'designation_type', 'state', 'counties', 'whole_counties_only', 'withdrawn_on', 'same_area_designated_as'],
    movingAreas().map((a) => [a.key, a.name, a.care, a.move === 'proposed' ? 'Proposed For Withdrawal' : 'Withdrawn', a.type, a.state, a.counties.join('; '), a.wholeCounties ? 'yes' : 'no', a.withdrawnOn, a.sameArea]),
  );

export const CHANGE_FILES = [
  { name: 'counties.csv', what: 'Counties with a shortage area marked Proposed For Withdrawal, or withdrawn within 365 days, with their health center sites, the areas by kind of care, and the geographic areas designated now', text: countiesCsv },
  { name: 'areas.csv', what: 'The shortage areas marked or withdrawn, and the designation that covers exactly the same area, where there is one', text: areasCsv },
  { name: 'centers.csv', what: 'Each health center HRSA lists a site for, and the status and score of its own designation in each kind of care', text: () => held('centers.csv') },
  { name: 'own-withdrawn.csv', what: 'Own designations of health centers that HRSA withdrew within 365 days', text: () => held('own-withdrawn.csv') },
] as const;
const texts = new Map<string, string>();
export function changeFile(name: string): string {
  const file = CHANGE_FILES.find((f) => f.name === name);
  if (!file) throw new Error(`No file ${name}`);
  if (!texts.has(name)) texts.set(name, file.text());
  return texts.get(name)!;
}
