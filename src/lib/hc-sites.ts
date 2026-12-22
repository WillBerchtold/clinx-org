/**
 * Health center sites and the weekly hours each one lists: the one place the pages under /health-centers/sites/ and
 * their downloads get a number from. Everything is counted when the site is built, from two copies of HRSA's lists:
 *
 *   the list of today   HRSA's list of service sites of one day (src/data/health-centers/site-hours/, counted by
 *                       scripts/hc/site-hours.mjs). It has funded health centers and look-alikes.
 *   the yearly lists    the list of sites in each year's reports (src/data/health-centers/records/). It has funded
 *                       health centers only, so its totals are never set beside the list of today.
 *
 * The kind of a site (kindOf), read in this order:
 *   1. a van:               HRSA lists it as mobile, wherever it parks
 *   2. a site at a school:  HRSA's setting is a school, all year or part of it
 *   3. another seasonal site
 *   4. a clinic:            every other site. It is permanent and not at a school
 * A site whose hours are blank, 0 or more than the 168 hours of a week is counted as giving no usable hours.
 *
 * In plain words: the hours are one number for a week, as the health center entered it. The files do not say which
 * days or which hours of the day, so nothing here is called evening or weekend care. No health center is ranked, and
 * no sum of hours is made for one: a crisis line's 168 hours and a school clinic's 8 do not add up to anything a
 * reader can use. The yearly lists give a site no number that lasts, so a site is never followed from year to year:
 * only the totals of each year are compared.
 */
import { parseCsv } from './csv';
import { NO_STATE, day, nameOf } from './hc-areas';
import { centers as listedCenters } from './hc-area-changes';
import { centerKeys, centerPath, distinctSites, formatDay, lastYearOf, placeName, rawFile, recordsSource } from './hc-records';
import { count, percent } from './kit';
import { SITE_URL } from './site';

export const SITES_PATH = '/health-centers/sites/';
export const SITES_LIST = `${SITES_PATH}centers/`;
export const SITES_DATA = '/data/health-centers/sites/';
export const SITES_NAME = 'Sites and hours';
/** HRSA's page for its files, and the list of sites itself. */
export const LIST_ADDRESS = 'https://data.hrsa.gov/DataDownload/DD_Files/Health_Center_Service_Delivery_and_LookAlike_Sites.csv';

const once = <T>(make: () => T): (() => T) => {
  let made: { value: T } | null = null;
  return () => (made ??= { value: make() }).value;
};

// ---------------------------------------------------------------------------------------------
// The rule

export const KINDS = ['clinic', 'school', 'van', 'seasonal'] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_NAMES: Readonly<Record<Kind, string>> = { clinic: 'Clinics', school: 'At schools', van: 'Vans', seasonal: 'Other seasonal' };

/** HRSA's words for the type of a place, in the list of today and in the yearly lists. */
const PLACE_WORDS: Readonly<Record<string, 'permanent' | 'mobile' | 'seasonal'>> = { Permanent: 'permanent', Mobile: 'mobile', 'Mobile Van': 'mobile', Seasonal: 'seasonal' };
/** The settings of the yearly lists. */
const SETTINGS = ['School', 'All Other Clinic Types', 'Hospital', 'Nursing Home', 'Domestic Violence', 'Correctional Facility'];

export function kindOf(locationType: string, atSchool: boolean): Kind {
  const place = PLACE_WORDS[locationType];
  if (!place) throw new Error(`"${locationType}" is not a type of place the rule in src/lib/hc-sites.ts knows`);
  if (place === 'mobile') return 'van';
  if (atSchool) return 'school';
  return place === 'seasonal' ? 'seasonal' : 'clinic';
}

export const WEEK = 168;
/** Monday to Friday, 8 to 5: five days of nine hours. */
export const WORK_WEEK = 45;
/** The hours of a site as a number, or null where the file gives none that can be used. */
export function hoursOf(text: string): number | null {
  if (text === '' || text === '-') return null;
  if (!/^\d+(\.\d+)?$/.test(text)) throw new Error(`"${text}" is not a number of hours`);
  const hours = Number(text);
  return hours > 0 && hours <= WEEK ? hours : null;
}

export const BANDS = [
  { id: 'under20', label: 'Under 20 hours', holds: (h: number) => h < 20 },
  { id: 'to40', label: '20 to under 40', holds: (h: number) => h >= 20 && h < 40 },
  { id: 'at40', label: 'Exactly 40', holds: (h: number) => h === 40 },
  { id: 'to45', label: 'Over 40, up to 45', holds: (h: number) => h > 40 && h <= WORK_WEEK },
  { id: 'to60', label: 'Over 45, under 60', holds: (h: number) => h > WORK_WEEK && h < 60 },
  { id: 'from60', label: '60 or more', holds: (h: number) => h >= 60 },
] as const;
export type BandId = (typeof BANDS)[number]['id'] | 'none';

/** What is counted of any group of sites. */
export interface Tally {
  sites: number;
  bands: Record<BandId, number>;
}
const empty = (): Tally => ({ sites: 0, bands: { under20: 0, to40: 0, at40: 0, to45: 0, to60: 0, from60: 0, none: 0 } });
const bandOf = (hours: number | null): BandId => (hours === null ? 'none' : BANDS.find((b) => b.holds(hours))!.id);
const add = (to: Tally, hours: number | null, sites: number): void => {
  to.sites += sites;
  to.bands[bandOf(hours)] += sites;
};
export const over40 = (t: Tally): number => t.bands.to45 + t.bands.to60 + t.bands.from60;
export const over45 = (t: Tally): number => t.bands.to60 + t.bands.from60;
/** Exactly 40 hours and everything above it. */
export const from40 = (t: Tally): number => t.bands.at40 + over40(t);
/** A part of a tally as a share of all its sites, those that give no hours included: "52.1%". */
export const shareOf = (part: number, t: Tally): string => percent(part / t.sites);

// ---------------------------------------------------------------------------------------------
// The list of today

const FILES = import.meta.glob('../data/health-centers/site-hours/*.{json,csv}', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const held = (name: string): string => {
  const text = FILES[`../data/health-centers/site-hours/${name}`];
  if (text === undefined) throw new Error(`no file ${name} in src/data/health-centers/site-hours`);
  return text;
};
const yes = (word: string): boolean => {
  if (word !== 'yes' && word !== 'no') throw new Error(`"${word}" is neither yes nor no`);
  return word === 'yes';
};

/** One line of the count: sites of one health center that agree in all of this. */
interface Line {
  center: string;
  lookAlike: boolean;
  state: string;
  kind: Kind;
  seasonal: boolean;
  hours: number | null;
  sites: number;
}
const index = once(() => JSON.parse(held('index.json')) as { snapshot_day: string; sites: number; health_centers: number });
const lines = once((): Line[] => {
  const read = parseCsv(held('sites.csv')).map((r) => ({
    center: r['organization_id']!,
    lookAlike: yes(r['look_alike']!),
    state: r['state']!,
    kind: kindOf(r['location_type']!, yes(r['at_school']!)),
    seasonal: r['location_type'] === 'Seasonal',
    hours: hoursOf(r['hours_per_week']!),
    sites: Number(r['sites']),
  }));
  if (read.reduce((n, l) => n + l.sites, 0) !== index().sites) throw new Error('src/data/health-centers/site-hours: the sites do not add up to the number in index.json');
  return read;
});
/** The day of HRSA's list, as shown. */
export const listDay = (): string => day(index().snapshot_day);

const tally = (of: readonly Line[]): Tally => {
  const t = empty();
  for (const l of of) add(t, l.hours, l.sites);
  return t;
};
const byKind = (of: readonly Line[]): Record<Kind, Tally> => Object.fromEntries(KINDS.map((k) => [k, tally(of.filter((l) => l.kind === k))])) as Record<Kind, Tally>;

export interface Counted {
  all: Tally;
  kinds: Record<Kind, Tally>;
}
const counted = (of: readonly Line[]): Counted => ({ all: tally(of), kinds: byKind(of) });

export interface Today extends Counted {
  centers: number;
  funded: Tally;
  lookAlike: Tally;
  /** Sites at schools that HRSA lists as seasonal. */
  schoolSeasonal: number;
  /** Sites that list all 168 hours of the week, and the health centers they belong to. */
  always: { sites: number; centers: number };
  /** Health centers with a site over 40 hours, and over 45. */
  centersOver40: number;
  centersOver45: number;
  /** Sites that list 40 hours or fewer, and those of them whose health center has a site over 40. */
  upTo40: { sites: number; besideLonger: number };
  /** The health center with the most school sites over 40 hours: how many of them it lists, and the school sites of all the others. */
  oneAtSchools: { over40: number; others: Tally };
  /** Health centers that list a clinic and none over 40 hours, and those of them whose every clinic lists exactly 40. */
  noClinicOver40: { centers: number; allAt40: number };
}
const centersWith = (test: (l: Line) => boolean): number => new Set(lines().filter(test).map((l) => l.center)).size;
const sitesWith = (test: (l: Line) => boolean): number => lines().filter(test).reduce((n, l) => n + l.sites, 0);
export const today = once((): Today => {
  const longer = new Set(lines().filter((l) => (l.hours ?? 0) > 40).map((l) => l.center));
  const byCenter = (kind: Kind): Map<string, Tally> => {
    const made = new Map<string, Tally>();
    for (const l of lines().filter((x) => x.kind === kind)) {
      const own = made.get(l.center) ?? empty();
      add(own, l.hours, l.sites);
      made.set(l.center, own);
    }
    return made;
  };
  const [one, own] = [...byCenter('school')].reduce((a, b) => (over40(b[1]) > over40(a[1]) ? b : a));
  const shorter = [...byCenter('clinic').values()].filter((t) => over40(t) === 0);
  return {
    ...counted(lines()),
    centers: index().health_centers,
    funded: tally(lines().filter((l) => !l.lookAlike)),
    lookAlike: tally(lines().filter((l) => l.lookAlike)),
    schoolSeasonal: sitesWith((l) => l.kind === 'school' && l.seasonal),
    always: { sites: sitesWith((l) => l.hours === WEEK), centers: centersWith((l) => l.hours === WEEK) },
    centersOver40: centersWith((l) => (l.hours ?? 0) > 40),
    centersOver45: centersWith((l) => (l.hours ?? 0) > WORK_WEEK),
    upTo40: { sites: sitesWith((l) => l.hours !== null && l.hours <= 40), besideLonger: sitesWith((l) => l.hours !== null && l.hours <= 40 && longer.has(l.center)) },
    oneAtSchools: { over40: over40(own), others: tally(lines().filter((l) => l.kind === 'school' && l.center !== one)) },
    noClinicOver40: { centers: shorter.length, allAt40: shorter.filter((t) => t.bands.at40 === t.sites).length },
  };
});

/** The page's title: the first finding, and the share of clinics that stand right at the line it draws. */
export const sitesHeadline = (): string => {
  const { clinic } = today().kinds;
  return `${percent(over40(clinic) / clinic.sites, 0)} of health center clinics list more than 40 hours a week, and ${percent(clinic.bands.at40 / clinic.sites, 0)} list exactly 40`;
};

/** Health centers with five sites or more that give one number of hours for all of them. */
export const sameForAll = once((): { centers: number; of: number; sites: number } => {
  const by = new Map<string, Line[]>();
  for (const l of lines()) by.set(l.center, [...(by.get(l.center) ?? []), l]);
  const large = [...by.values()].filter((of) => of.reduce((n, l) => n + l.sites, 0) >= 5);
  const same = large.filter((of) => new Set(of.map((l) => l.hours)).size === 1);
  return { centers: same.length, of: large.length, sites: same.flat().reduce((n, l) => n + l.sites, 0) };
});

// ---- The states ----

export interface StateSites extends Counted {
  code: string;
  name: string;
}
export const NO_STATE_NAME = 'No state given';
/** Every state and territory with a site in the list, A to Z, and the sites HRSA gives no state last. */
export const siteStates = once((): StateSites[] => {
  const codes = [...new Set(lines().map((l) => l.state))];
  return codes
    .map((code) => ({ code, name: stateWords(code), ...counted(lines().filter((l) => l.state === code)) }))
    .sort((a, b) => Number(a.code === NO_STATE) - Number(b.code === NO_STATE) || a.name.localeCompare(b.name, 'en'));
});
/** A share of fewer clinics than this is not given as a percentage: one clinic would move it by more than 10 points. */
export const FEW_CLINICS = 10;

// ---- The health centers ----

export type CenterType = 'funded' | 'look-alike' | 'both';
export const TYPE_NAMES: Readonly<Record<CenterType, string>> = { funded: 'Funded', 'look-alike': 'Look-alike', both: 'Sites of both types' };
export interface CenterSites extends Counted {
  id: string;
  name: string;
  /** The state most of its sites are in, and every state it has a site in. */
  state: string;
  states: string[];
  type: CenterType;
  /** The most weekly hours any of its sites lists, or null when none gives hours. */
  longest: number | null;
  /** The address of its record on ClinX, where HRSA's yearly reports have one. */
  href?: string;
}
/** Every health center with a site in the list, A to Z by the name HRSA's list gives it. */
export const siteCenters = once((): CenterSites[] => {
  const by = new Map<string, Line[]>();
  for (const l of lines()) {
    const own = by.get(l.center);
    if (own) own.push(l);
    else by.set(l.center, [l]);
  }
  const records = new Set(centerKeys());
  const all = listedCenters().map((c) => {
    const own = by.get(c.id);
    if (!own) throw new Error(`${c.id} has no line in src/data/health-centers/site-hours/sites.csv`);
    const alike = new Set(own.map((l) => l.lookAlike));
    const given = own.flatMap((l) => (l.hours === null ? [] : [l.hours]));
    return {
      id: c.id,
      name: c.name,
      state: c.state === '' ? NO_STATE : c.state,
      states: [...new Set(own.map((l) => l.state))].sort(),
      type: (alike.size === 2 ? 'both' : alike.has(true) ? 'look-alike' : 'funded') as CenterType,
      longest: given.length === 0 ? null : Math.max(...given),
      ...counted(own),
      ...(records.has(c.id) ? { href: centerPath(c.id, lastYearOf(c.id)) } : {}),
    };
  });
  if (all.length !== by.size || all.length !== index().health_centers) throw new Error('The health centers of site-hours and area-sites are not the same');
  return all.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true }) || a.id.localeCompare(b.id, 'en'));
});
/** The state as a row names it, in full, so a search for the name finds the row. */
export const stateWords = (code: string): string => (code === NO_STATE ? NO_STATE_NAME : nameOf(code));

// ---------------------------------------------------------------------------------------------
// The yearly lists

interface YearDoc {
  key: string;
  years: Record<string, { sites: { columns: string[]; rows: string[][] } }>;
}
export interface YearSites extends Counted {
  year: number;
  /** Health centers with a list of sites that year, and those with a site at a school or a van on it. */
  centers: number;
  /** Health centers that reported and whose list has no site. */
  noList: number;
  withSchool: number;
  withVan: number;
  states: Map<string, Record<Kind | 'all', number>>;
  /** Sites of each kind by health center. */
  each: Map<string, Record<Kind, number>>;
  /** The weekly hours of each site at a school, by health center. */
  schoolHours: Map<string, (number | null)[]>;
  /** Addresses with a site at a school, one for each health center and address. A building listed under two names is one. */
  schoolDoors: number;
}
/** A street address as letters and digits, without a suite, and the first five digits of its ZIP code, so that two spellings of one door agree. */
export const doorOf = (street: string, zip: string): string => `${street.toLowerCase().split(/,|\b(?:suite|ste|unit|floor|fl|bldg|building|room|rm)\b|#/)[0]!.replace(/[^a-z0-9]/g, '')}|${zip.slice(0, 5)}`;
/** The day the yearly lists were copied from HRSA. */
export const yearsDay = (): string => formatDay(Object.values(recordsSource().workbooks).map((b) => b.retrieved_utc.slice(0, 10)).sort().pop()!);

/** Each year's list of sites, each site once: rows HRSA prints alike are read as on the record pages (distinctSites). */
export const yearSites = once((): YearSites[] => {
  const years = recordsSource().years.map((year): YearSites => ({ year, all: empty(), kinds: { clinic: empty(), school: empty(), van: empty(), seasonal: empty() }, centers: 0, noList: 0, withSchool: 0, withVan: 0, states: new Map(), each: new Map(), schoolHours: new Map(), schoolDoors: 0 }));
  for (const key of centerKeys()) {
    const doc = JSON.parse(rawFile(`centers/${key}.json`)) as YearDoc;
    const lists = Object.fromEntries(Object.entries(doc.years).map(([y, d]) => [y, d.sites]));
    for (const y of years) {
      const list = lists[String(y.year)];
      if (!list) continue;
      if (list.rows.length === 0) {
        y.noList++;
        continue;
      }
      const at = (name: string): number => {
        const i = list.columns.indexOf(name);
        if (i < 0) throw new Error(`${key}, ${y.year}: the list of sites has no column ${name}`);
        return i;
      };
      const [type, setting, hours, state] = [at('location_type'), at('location_setting'), at('weekly_hours_as_published'), at('state')];
      const [street, zip] = [at('street'), at('zip')];
      const own: Record<Kind, number> = { clinic: 0, school: 0, van: 0, seasonal: 0 };
      const doors = new Set<string>();
      const atSchools: (number | null)[] = [];
      for (const { row } of distinctSites(y.year, lists).rows) {
        if (!SETTINGS.includes(row[setting]!)) throw new Error(`${key}, ${y.year}: "${row[setting]}" is not a setting the rule knows`);
        const kind = kindOf(row[type]!, row[setting] === 'School');
        const h = hoursOf(row[hours]!);
        add(y.all, h, 1);
        add(y.kinds[kind], h, 1);
        own[kind]++;
        if (kind === 'school') {
          doors.add(doorOf(row[street]!, row[zip]!));
          atSchools.push(h);
        }
        const place = y.states.get(row[state]!) ?? { all: 0, clinic: 0, school: 0, van: 0, seasonal: 0 };
        place.all++;
        place[kind]++;
        y.states.set(row[state]!, place);
      }
      y.centers++;
      y.schoolDoors += doors.size;
      if (own.school > 0) y.withSchool++;
      if (own.van > 0) y.withVan++;
      y.each.set(key, own);
      y.schoolHours.set(key, atSchools);
    }
  }
  return years;
});

export interface Growth {
  from: YearSites;
  to: YearSites;
  /** More sites in the last year than in the first, all together and by kind. */
  all: number;
  kinds: Record<Kind, number>;
  /** The part of the rise that is at schools and vans. */
  schoolsAndVans: number;
  /** Health centers with more sites, fewer and as many, where they are in both years. */
  up: number;
  down: number;
  same: number;
  /** Health centers in the first year only, and in the last only. */
  onlyFirst: number;
  onlyLast: number;
  /** The rise in sites at schools at the ten health centers where it is largest, and how many listed more of them and fewer. */
  tenSchools: number;
  moreSchools: number;
  fewerSchools: number;
}
export const growth = once((): Growth => {
  const years = yearSites();
  const [from, to] = [years[0]!, years[years.length - 1]!];
  const sum = (k: Record<Kind, number> | undefined): number => KINDS.reduce((n, kind) => n + (k?.[kind] ?? 0), 0);
  const both = [...to.each.keys()].filter((key) => from.each.has(key));
  const moves = both.map((key) => sum(to.each.get(key)) - sum(from.each.get(key)));
  const kinds = Object.fromEntries(KINDS.map((k) => [k, to.kinds[k].sites - from.kinds[k].sites])) as Record<Kind, number>;
  const schools = [...new Set([...from.each.keys(), ...to.each.keys()])].map((key) => (to.each.get(key)?.school ?? 0) - (from.each.get(key)?.school ?? 0)).sort((a, b) => b - a);
  return {
    from,
    to,
    all: to.all.sites - from.all.sites,
    kinds,
    schoolsAndVans: (kinds.school + kinds.van) / (to.all.sites - from.all.sites),
    up: moves.filter((m) => m > 0).length,
    down: moves.filter((m) => m < 0).length,
    same: moves.filter((m) => m === 0).length,
    onlyFirst: from.each.size - both.length,
    onlyLast: to.each.size - both.length,
    tenSchools: schools.slice(0, 10).reduce((a, b) => a + b, 0),
    moreSchools: schools.filter((n) => n > 0).length,
    fewerSchools: schools.filter((n) => n < 0).length,
  };
});

/** What one health center lists at schools in a year, and what all the others list there. */
export interface OneAtSchools {
  /** The hours most of its school sites list, and how many of them do. */
  hours: number;
  sites: number;
  others: Tally;
}
/**
 * The health center whose school sites over 40 hours rose the most from the first yearly list to the last. One large
 * health center can move the country's share alone, so the page gives the share without it. It is never named there.
 */
export const oneAtSchools = once((): { from: OneAtSchools; to: OneAtSchools } => {
  const { from, to } = growth();
  const long = (y: YearSites, key: string): number => (y.schoolHours.get(key) ?? []).filter((h) => (h ?? 0) > 40).length;
  const one = [...to.schoolHours.keys()].reduce((a, b) => (long(to, b) - long(from, b) > long(to, a) - long(from, a) ? b : a));
  const read = (y: YearSites): OneAtSchools => {
    const times = new Map<number, number>();
    for (const h of y.schoolHours.get(one) ?? []) if (h !== null) times.set(h, (times.get(h) ?? 0) + 1);
    if (times.size === 0) throw new Error(`The health center that moves the share at schools has no hours there in ${y.year}`);
    const [hours, sites] = [...times].reduce((a, b) => (b[1] > a[1] ? b : a));
    const others = empty();
    for (const [key, list] of y.schoolHours) if (key !== one) for (const h of list) add(others, h, 1);
    return { hours, sites, others };
  };
  return { from: read(from), to: read(to) };
});

export interface StateGrowth {
  code: string;
  name: string;
  from: Record<Kind | 'all', number>;
  to: Record<Kind | 'all', number>;
}
/** Sites by the state each year's list gives them, in the first year and the last, A to Z. */
export const stateGrowth = once((): StateGrowth[] => {
  const { from, to } = growth();
  const none = { all: 0, clinic: 0, school: 0, van: 0, seasonal: 0 };
  return [...new Set([...from.states.keys(), ...to.states.keys()])]
    .map((code) => ({ code, name: placeName(code), from: from.states.get(code) ?? none, to: to.states.get(code) ?? none }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
});
/** "+1,152", "−178", "0". */
export const moved = (n: number): string => (n === 0 ? '0' : `${n > 0 ? '+' : '−'}${count(Math.abs(n))}`);

// ---------------------------------------------------------------------------------------------
// The downloads

const cell = (v: string | number): string => (/[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
const csv = (columns: readonly string[], rows: readonly (readonly (string | number)[])[]): string => `${[columns.join(','), ...rows.map((r) => r.map(cell).join(','))].join('\n')}\n`;
const BAND_COLUMNS = ['under_20_hours', '20_to_under_40_hours', 'exactly_40_hours', 'over_40_to_45_hours', 'over_45_to_under_60_hours', '60_hours_or_more', 'no_usable_hours'];
const bandCells = (t: Tally): number[] => [...BANDS.map((b) => t.bands[b.id]), t.bands.none];
const kindRows = (c: Counted): [string, Tally][] => [['all', c.all], ...KINDS.map((k): [string, Tally] => [k, c.kinds[k]])];
const source = (path: string): string => `${SITE_URL}${path}`;

const centersCsv = (): string =>
  csv(
    ['hrsa_organization_id', 'health_center', 'state', 'states_with_a_site', 'type', 'list_day', 'sites', 'clinics', 'clinics_over_40_hours', 'clinics_over_45_hours', 'school_sites', 'vans', 'other_seasonal_sites', ...BAND_COLUMNS.map((b) => `sites_${b}`), 'most_weekly_hours_at_one_site', 'page'],
    siteCenters().map((c) => [c.id, c.name, c.state, c.states.join(' '), c.type, index().snapshot_day, c.all.sites, c.kinds.clinic.sites, over40(c.kinds.clinic), over45(c.kinds.clinic), c.kinds.school.sites, c.kinds.van.sites, c.kinds.seasonal.sites, ...bandCells(c.all), c.longest ?? '', source(SITES_LIST)]),
  );
const statesCsv = (): string =>
  csv(
    ['state', 'state_name', 'kind', 'list_day', 'sites', ...BAND_COLUMNS, 'page'],
    [{ code: 'US', name: 'All sites in the list', ...counted(lines()) }, ...siteStates()].flatMap((s) => kindRows(s).map(([kind, t]) => [s.code, s.name, kind, index().snapshot_day, t.sites, ...bandCells(t), source(SITES_PATH)])),
  );
const yearsCsv = (): string => {
  const years = yearSites();
  const codes = [...new Set(years.flatMap((y) => [...y.states.keys()]))].sort();
  return csv(
    ['year', 'state', 'kind', 'sites', ...BAND_COLUMNS, 'page'],
    years.flatMap((y) => [
      ...kindRows(y).map(([kind, t]) => [y.year, 'US', kind, t.sites, ...bandCells(t), source(`${SITES_PATH}#change`)]),
      // A state's rows have the number of sites and no hours: the list of today has those.
      ...codes.flatMap((code) => (['all', ...KINDS] as const).map((kind) => [y.year, code === '-' ? 'not given' : code, kind, y.states.get(code)?.[kind] ?? 0, ...BAND_COLUMNS.map(() => ''), source(`${SITES_PATH}#change`)])),
    ]),
  );
};

export const SITE_FILES = [
  { name: 'centers.csv', what: 'Every health center in the list: its sites by kind and by weekly hours, and the most hours any one of them lists', text: centersCsv },
  { name: 'states.csv', what: 'The country, every state and territory, and the sites with no state: sites by kind and by weekly hours', text: statesCsv },
  { name: 'years.csv', what: 'Sites of funded health centers at the end of each report year, by kind, for the country with their hours and for each state', text: yearsCsv },
] as const;
const textCache = new Map<string, string>();
export function siteFile(name: string): string {
  const file = SITE_FILES.find((f) => f.name === name);
  if (!file) throw new Error(`No file ${name}`);
  if (!textCache.has(name)) textCache.set(name, file.text());
  return textCache.get(name)!;
}
