/**
 * What a visit costs health centers, by their own Medicare cost reports: the one place the pages under
 * /health-centers/cost-per-visit/ and their downloads get a number from. Everything is counted when the site is built
 * from src/data/medicare-cost-reports/, which scripts/cost-reports.mjs makes from CMS's national file.
 *
 * The lines, all from Form CMS-224-14:
 *   Worksheet B, part I, line 13, column 6    cost per visit, as filed (line 11: column 5 over column 2)
 *   Worksheet B, part I, line 11, columns 9 and 10    Medicare's own visits, medical and mental health
 *   Worksheet E, line 1                       what was due for those visits under Medicare's rate, the patient's share included
 *   Worksheet S-1, lines 1 and 3              the name and the city
 *
 * The rules:
 *   1. Only full reports have costs. A year is CMS's table of that year: the reporting years that began in the federal
 *      fiscal year. Figures for the country, a state or a size count the full reports that cover 350 to 380 days.
 *   2. The year on the pages is the last table that is close to whole (WHOLE of the reports of the one before).
 *   3. A group is described by its middle report and its quarter points, never by an average: a few reports hold
 *      impossible figures, which stay as filed.
 *   4. "Above the rate" means above Medicare's base rate on the last day of the report's year, times the largest area
 *      factor in the state. Both choices make it harder for a report to count as above.
 *   5. No middle, quarter point or count above the rate for a group of fewer than SMALLEST_GROUP reports.
 *   6. A count of 1 to 10 visits is not in the data, nor any figure it could be worked out from.
 *   7. Nothing is ranked: lists are A to Z, and a health center's figures stand as filed.
 *   8. A list names a health center as its latest report does. Every report keeps its own name and city, which the
 *      state files give on each row. Whether two names are one organization is not said: the file does not tell.
 */
import { parseCsv } from './csv';
import { centerAnchor } from './hc-grants';
import { rateLine } from './hc-medicare';
import { MAP_PLACES } from './state-map';
import { formatDay, placeName } from './hc-records';
import { count } from './kit';

const texts = import.meta.glob('../data/medicare-cost-reports/*.{csv,json}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const text = (name: string): string => {
  const found = texts[`../data/medicare-cost-reports/${name}`];
  if (found === undefined) throw new Error(`No medicare-cost-reports/${name}`);
  return found;
};

export const COST_PATH = '/health-centers/cost-per-visit/';
export const COST_DATA = '/data/health-centers/costs/';
export const COST_NAME = 'Cost per visit';
export const costStatePath = (code: string): string => `${COST_PATH}${code.toLowerCase()}/`;
export const costStateFile = (code: string): string => `${COST_DATA}states/${code.toLowerCase()}.csv`;
export const MANUAL = 'https://www.cms.gov/regulations-and-guidance/guidance/manuals/downloads/p152_44.zip';
export const PAYMENT_RULE = 'https://www.govinfo.gov/content/pkg/CFR-2025-title42-vol2/xml/CFR-2025-title42-vol2-sec405-2462.xml';

interface TypeCounts {
  reports: number;
  medicare_numbers: number;
  F: number;
  L: number;
  N: number;
  V: number;
}
export interface CostSource {
  title: string;
  page: string;
  url: string;
  changed_at_cms: string;
  retrieved_on: string;
  sha256: string;
  area_factors_page: string;
  rate_2019: { calendar_year: number; base_rate_usd: string; quote: string; document: string; url: string };
  tables: Record<string, TypeCounts>;
}
export const costSource = (): CostSource => JSON.parse(text('SOURCE.json')) as CostSource;
/** The day CMS's file was copied. */
export const costDay = (): string => formatDay(costSource().retrieved_on);

// ---------------------------------------------------------------------------------------------
// The reports

export const UNDER = 'under 11';
export interface CostReport {
  table: number;
  number: string;
  begin: string;
  end: string;
  days: number;
  /** The name and city on this report, as filed. */
  filed: string;
  city: string;
  status: string;
  /** How many Medicare numbers the report covers: 1, or more where one report stands for several sites. */
  covers: number;
  /** 1 a section 330 grant, 2 a look-alike, 3 tribal or urban Indian, by the filer's own code. */
  kind: string;
  /** Visits of all patients: a count, `few` for 1 to 10, or null where none are reported. */
  visits: number | 'few' | null;
  cost: number | null;
  /** The cost per visit, as filed. */
  perVisit: number | null;
  medicareVisits: number | 'few' | null;
  payments: number | null;
}
export interface CostCenter {
  number: string;
  state: string;
  /** The name on the latest full report: as filed, in capitals, and as a page sets it. */
  filed: string;
  name: string;
  city: string;
  reports: CostReport[];
}

const DAY_MS = 86_400_000;
const daysOf = (begin: string, end: string): number => Math.round((Date.parse(end) - Date.parse(begin)) / DAY_MS) + 1;
const visitsOf = (v: string): number | 'few' | null => (v === UNDER ? 'few' : v === '' || v === '0' ? null : Number(v));
const amount = (v: string): number | null => (v === '' ? null : Number(v));

/** A city as a page sets it. Some reports put the state and ZIP code on the same line. */
const cityOf = (filed: string): string => ordinary(filed.replace(/ [A-Z]{2} \d{5}(-\d{4})?$/, ''));

let cache: CostCenter[] | undefined;
/** Every Medicare number with a full report in the tables read, by state in the map's order, then A to Z. */
export function costCenters(): CostCenter[] {
  if (cache) return cache;
  const centers = parseCsv(text('centers.csv'));
  const latest = new Map(centers.map((c) => [c['medicare_number']!, c]));
  // The reports whose own name or city is not the latest one's.
  const others = new Map(parseCsv(text('other-names.csv')).map((o) => [`${o['cms_table']} ${o['medicare_number']} ${o['begin']}`, o]));
  const of = new Map<string, CostReport[]>();
  for (const r of parseCsv(text('reports.csv'))) {
    const own = others.get(`${r['cms_table']} ${r['medicare_number']} ${r['begin']}`) ?? latest.get(r['medicare_number']!)!;
    const report: CostReport = {
      table: Number(r['cms_table']),
      number: r['medicare_number']!,
      begin: r['begin']!,
      end: r['end']!,
      days: daysOf(r['begin']!, r['end']!),
      filed: own['name_as_filed']!,
      city: cityOf(own['city_as_filed']!),
      status: r['status']!,
      covers: Number(r['numbers_covered']),
      kind: r['kind']!,
      visits: visitsOf(r['visits']!),
      cost: amount(r['cost_of_visits']!),
      perVisit: amount(r['cost_per_visit']!),
      medicareVisits: visitsOf(r['medicare_visits']!),
      payments: amount(r['medicare_payments']!),
    };
    of.set(report.number, [...(of.get(report.number) ?? []), report]);
  }
  cache = centers
    .map((c): CostCenter => ({ number: c['medicare_number']!, state: c['state']!, filed: c['name_as_filed']!, name: ordinary(c['name_as_filed']!), city: cityOf(c['city_as_filed']!), reports: of.get(c['medicare_number']!)! }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true }) || a.number.localeCompare(b.number, 'en'));
  return cache;
}
export const allReports = (): CostReport[] => costCenters().flatMap((c) => c.reports);
export const costAnchor = (c: CostCenter): string => centerAnchor(c.number);

/** Every table read, earliest first. */
export const tables = (): number[] => Object.keys(costSource().tables).map(Number).sort((a, b) => a - b);
/** A table counts as whole once it has this share of the full reports of the one before it (rule 2). */
const WHOLE = 0.9;
export function lastWhole(): number {
  const t = costSource().tables;
  const years = tables();
  const whole = years.filter((y, i) => i === 0 || t[y]!.F >= WHOLE * t[years[i - 1]!]!.F);
  return whole[whole.length - 1]!;
}
export const wholeTables = (): number[] => tables().filter((y) => y <= lastWhole());

/** 350 to 380 days: a report of about twelve months (rule 1). */
export const YEAR_LONG = [350, 380] as const;
export const yearLong = (r: CostReport): boolean => r.days >= YEAR_LONG[0] && r.days <= YEAR_LONG[1];
/** The reports behind a figure for a group, from any list of reports. */
export const counted = (reports: readonly CostReport[], table: number): CostReport[] => reports.filter((r) => r.table === table && r.perVisit !== null && yearLong(r));

/** The one report of a year a list shows for a Medicare number: the longer, where there are two. `months` is given when it is not for a whole year. */
export function listed(c: CostCenter, table: number): (CostReport & { months: number | null }) | null {
  const found = c.reports.filter((r) => r.table === table && r.perVisit !== null).sort((a, b) => b.days - a.days)[0];
  return found ? { ...found, months: yearLong(found) ? null : Math.max(1, Math.round(found.days / 30.44)) } : null;
}

/** The first four letters of words that many names share, so they do not tell two names apart. */
const SHARED = new Set('AND ASSN ASSO CARE CENT CHC CITY CLIN CMTY CNTR CNTY COMM CORP COUN CTR CTRS FAMI FHC FMLY FOR FOUN GROU HCC HEAL HLTH INC INCO LLC MED MEDI NETW PRIM PROG PROJ SERV SVCS SYST THE'.split(' '));
const telling = (filed: string): string[] => (filed.match(/[A-Z]{3,}/g) ?? []).map((w) => w.slice(0, 4)).filter((w) => !SHARED.has(w));
const opening = (filed: string): string => filed.replace(/[^A-Z]/g, '').slice(0, 8);
/** Whether two names are clearly different: no telling word in common, and another opening, which a misspelling keeps. A name of one word, or with no telling word, is never called different. */
const unlike = (a: string, b: string): boolean => {
  const [x, y] = [telling(a), telling(b)];
  return a.includes(' ') && b.includes(' ') && x.length > 0 && y.length > 0 && !x.some((w) => y.includes(w)) && opening(a) !== opening(b);
};
/** The years a list shows under a health center's name whose report has a clearly different one: "2021 and 2022 filed as North Georgia Healthcare Center". Null when there are none. */
export function filedAs(c: CostCenter, years: readonly number[]): string | null {
  const found: { name: string; years: number[] }[] = [];
  for (const y of years) {
    const filed = listed(c, y)?.filed;
    if (filed === undefined || !unlike(filed, c.filed)) continue;
    const same = found.find((f) => !unlike(f.name, filed));
    if (same) Object.assign(same, { name: filed, years: [...same.years, y] });
    else found.push({ name: filed, years: [y] });
  }
  return found.length === 0 ? null : found.map((f) => `${span(f.years)} filed as ${ordinary(f.name)}`).join('. ');
}
/** "2021", "2021 and 2022", "2021 to 2024", or a list where a year is missing in between. */
const span = (years: readonly number[]): string => {
  const [a, z] = [years[0]!, years.at(-1)!];
  if (years.length > 2 && z - a === years.length - 1) return `${a} to ${z}`;
  return years.length < 3 ? years.join(' and ') : `${years.slice(0, -1).join(', ')} and ${z}`;
};

// ---------------------------------------------------------------------------------------------
// Medicare's rate

const cents = (n: number): number => Math.round(n * 100) / 100;
let rates: Map<number, number> | undefined;
/** Medicare's national base rate in a calendar year: 2019 from the notice that states it, then the site's rate line. */
export function baseRate(year: number): number {
  if (!rates) {
    const first = costSource().rate_2019;
    if (!first.quote.includes(`$${first.base_rate_usd}`)) throw new Error('The sentence for the 2019 rate does not state it');
    rates = new Map([[first.calendar_year, Number(first.base_rate_usd)], ...rateLine().map((r): [number, number] => [r.year, Number(r.rate)])]);
  }
  const rate = rates.get(year);
  if (rate === undefined) throw new Error(`No base rate for ${year}`);
  return rate;
}
let factors: Map<string, { areas: number; smallest: number; largest: number }> | undefined;
/** The smallest and largest area factor in a state in a calendar year. */
export function areaFactor(state: string, year: number): { areas: number; smallest: number; largest: number } {
  factors ??= new Map(parseCsv(text('area-factors.csv')).map((f) => [`${f['state']} ${f['calendar_year']}`, { areas: Number(f['areas']), smallest: Number(f['smallest']), largest: Number(f['largest']) }]));
  const found = factors.get(`${state} ${year}`);
  if (!found) throw new Error(`No area factor for ${state} in ${year}`);
  return found;
}
export const largestRate = (state: string, year: number): number => cents(baseRate(year) * areaFactor(state, year).largest);
const lastYearOf = (r: CostReport): number => Number(r.end.slice(0, 4));
/** The rate a report is set beside: the base rate on its last day, times the largest area factor in its state (rule 4). */
export const rateBeside = (r: CostReport): number => largestRate(stateOf(r.number), lastYearOf(r));
/** What Medicare multiplies the rate by for a new patient or a first or yearly wellness visit (79 FR 25436, 2 May 2014). */
export const EXTRA = 1.3416;
export const EXTRA_RULE = 'https://www.govinfo.gov/content/pkg/FR-2014-05-02/html/2014-09908.htm';
/** Reports of a year above the rate even if every visit drew that extra. */
export const aboveWithExtra = (table: number): number => counted(allReports(), table).filter((r) => r.perVisit! > cents(rateBeside(r) * EXTRA)).length;
export const isAbove = (r: CostReport): boolean => r.perVisit !== null && r.perVisit > rateBeside(r);
/** The first year whose rate the site holds. A few short reports end before it and have no rate beside them. */
export const FIRST_RATE = 2019;

let stateIndex: Map<string, string> | undefined;
function stateOf(number: string): string {
  stateIndex ??= new Map(costCenters().map((c) => [c.number, c.state]));
  return stateIndex.get(number)!;
}

// ---------------------------------------------------------------------------------------------
// Groups of reports

export const SMALLEST_GROUP = 10;
/** The value a share `p` of the way through the sorted list, between two values where it falls between them. */
export function point(values: readonly number[], p: number): number {
  if (values.length === 0) throw new Error('No values to take a middle of');
  const sorted = [...values].sort((a, b) => a - b);
  const at = (sorted.length - 1) * p;
  const low = Math.floor(at);
  return sorted[low]! + ((sorted[low + 1] ?? sorted[low]!) - sorted[low]!) * (at - low);
}
export interface Group {
  reports: number;
  quarter: number;
  middle: number;
  threeQuarters: number;
  above: number;
}
/** A group of reports, or null when it is too small to describe (rule 5). */
export function group(reports: readonly CostReport[]): Group | null {
  if (reports.length < SMALLEST_GROUP) return null;
  const values = reports.map((r) => r.perVisit!);
  return { reports: reports.length, quarter: point(values, 0.25), middle: point(values, 0.5), threeQuarters: point(values, 0.75), above: reports.filter(isAbove).length };
}
export const nationalYear = (table: number): Group => group(counted(allReports(), table))!;

export interface Payment {
  reports: number;
  middle: number;
  costAbove: number;
}
/** What Medicare and the patient together owed for each Medicare visit, at the middle report. */
export function middlePayment(table: number): Payment {
  return paymentOf(paymentsOf(table));
}
/** The same without the reports whose payment is under half the year's base rate, where visits may be in the wrong column. */
export function withoutLowPayments(table: number): Payment & { low: number } {
  const all = paymentsOf(table);
  const rest = all.filter((b) => b.paid >= baseRate(table) / 2);
  return { ...paymentOf(rest), low: all.length - rest.length };
}
interface Paid {
  paid: number;
  cost: number;
}
const paymentsOf = (table: number): Paid[] => counted(allReports(), table).flatMap((r) => (typeof r.medicareVisits === 'number' && r.payments ? [{ paid: r.payments / r.medicareVisits, cost: r.perVisit! }] : []));
const paymentOf = (list: readonly Paid[]): Payment => ({ reports: list.length, middle: point(list.map((b) => b.paid), 0.5), costAbove: list.filter((b) => b.cost > b.paid).length });

/** The Medicare numbers with a year-long report in every whole table: the same filers, year by year. */
export function sameFilers(): { numbers: number; years: { table: number; middle: number }[] } {
  const years = wholeTables();
  const same = costCenters().filter((c) => years.every((y) => counted(c.reports, y).length > 0));
  // A number with two year-long reports in one table counts with its later one.
  const at = (c: CostCenter, y: number): CostReport => counted(c.reports, y).at(-1)!;
  return { numbers: same.length, years: years.map((table) => ({ table, middle: point(same.map((c) => at(c, table).perVisit!), 0.5) })) };
}

/** Pairs of year-long reports of the same number, one right after the other, and in how many the cost per visit moved by more than a quarter either way. */
export function yearPairs(): { pairs: number; moved: number } {
  const ratios = costCenters().flatMap((c) => {
    const years = c.reports.filter((r) => r.table <= lastWhole() && r.perVisit !== null && yearLong(r));
    return years.slice(1).flatMap((r, i) => (Date.parse(r.begin) - Date.parse(years[i]!.end) === DAY_MS ? [r.perVisit! / years[i]!.perVisit!] : []));
  });
  return { pairs: ratios.length, moved: ratios.filter((x) => x > 1.25 || x < 1 / 1.25).length };
}
/** How the reports behind a year's figures stand with CMS: settled without an audit, settled after one, and every other. */
export function standing(table: number): { reports: number; unaudited: number; audited: number; other: number } {
  const reports = counted(allReports(), table);
  const by = (code: string): number => reports.filter((r) => r.status === code).length;
  return { reports: reports.length, unaudited: by('2'), audited: by('3'), other: reports.length - by('2') - by('3') };
}

/** A cost per visit outside these is hard to believe. It is counted on the page, and it stays in every figure as filed. */
export const HARD_TO_BELIEVE = [25, 5000] as const;
export const oddReports = (table: number): number => counted(allReports(), table).filter((r) => r.perVisit! < HARD_TO_BELIEVE[0] || r.perVisit! > HARD_TO_BELIEVE[1]).length;

/** Year-long reports of a table that give the same total visits and the same cost of those visits as a report under another Medicare number. */
export function repeatedReports(table: number): number {
  const numbers = new Map<string, Set<string>>();
  const known = counted(allReports(), table).filter((r) => typeof r.visits === 'number' && r.cost !== null && r.cost > 0);
  const key = (r: CostReport): string => `${r.visits}|${r.cost}`;
  for (const r of known) numbers.set(key(r), (numbers.get(key(r)) ?? new Set()).add(r.number));
  return known.filter((r) => numbers.get(key(r))!.size > 1).length;
}

export const SIZES = [
  { id: 'under-5000', name: 'Under 5,000 visits', from: 0, below: 5_000 },
  { id: '5000', name: '5,000 to 19,999', from: 5_000, below: 20_000 },
  { id: '20000', name: '20,000 to 49,999', from: 20_000, below: 50_000 },
  { id: '50000', name: '50,000 to 99,999', from: 50_000, below: 100_000 },
  { id: '100000', name: '100,000 or more', from: 100_000, below: Infinity },
] as const;
export const bySize = (table: number): { name: string; group: Group }[] => {
  const reports = counted(allReports(), table);
  return SIZES.map((s) => ({ name: s.name, group: group(reports.filter((r) => (r.visits as number) >= s.from && (r.visits as number) < s.below))! }));
};
export const KINDS = [
  { code: '1', name: 'Section 330 grant' },
  { code: '2', name: 'Look-alike' },
  { code: '3', name: 'Tribal or urban Indian' },
] as const;
export const byKind = (table: number): { name: string; group: Group }[] => {
  const reports = counted(allReports(), table);
  return KINDS.map((k) => ({ name: k.name, group: group(reports.filter((r) => r.kind === k.code))! }));
};

export interface CostState {
  code: string;
  name: string;
  centers: CostCenter[];
}
let stateCache: CostState[] | undefined;
/** The states and territories with a full report in any table read, A to Z. */
export function costStates(): CostState[] {
  if (stateCache) return stateCache;
  const codes = [...new Set(costCenters().map((c) => c.state))];
  for (const code of codes) if (!MAP_PLACES.some((p) => p.code === code)) throw new Error(`${code} is not a place on the map`);
  stateCache = codes
    .map((code) => ({ code, name: placeName(code), centers: costCenters().filter((c) => c.state === code) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return stateCache;
}
export const stateReports = (s: CostState, table: number): CostReport[] => counted(s.centers.flatMap((c) => c.reports), table);
export const stateYear = (s: CostState, table: number): Group | null => group(stateReports(s, table));
/** The states whose middle can be compared with the year before, and those where it moved by more than 5 percent. */
export function stateMoves(table: number): { states: number; moved: number } {
  const ratios = costStates().flatMap((s) => {
    const [before, after] = [stateYear(s, table - 1), stateYear(s, table)];
    return before && after ? [after.middle / before.middle] : [];
  });
  return { states: ratios.length, moved: ratios.filter((x) => Math.abs(x - 1) > 0.05).length };
}

// ---------------------------------------------------------------------------------------------
// Figures and names as the pages write them

/** A middle or a quarter point, which no one filed: whole dollars. */
export const whole = (n: number): string => `$${count(Math.round(n))}`;
/** A figure as filed, or a rate as CMS states it: dollars and cents. */
export const exact = (n: number): string => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const percent = (n: number, of: number): string => `${Math.round((n / of) * 100)}%`;
/** "28%", from one amount to a later one. */
export const grew = (a: number, b: number): string => `${Math.round((b / a - 1) * 100)}%`;
/** Two moves in one sentence, each from an amount to a later one: "the rate rose 5% and the middle under 1%". The second says rose or fell only where it differs. */
const moves = (one: string, [a, b]: readonly [number, number], two: string, [c, d]: readonly [number, number]): string => {
  const verb = (x: number, y: number): string => (y >= x ? 'rose' : 'fell');
  const size = (x: number, y: number): string => (Math.abs(y / x - 1) < 0.01 ? 'under 1%' : `${Math.round(Math.abs(y / x - 1) * 100)}%`);
  return `${one} ${verb(a, b)} ${size(a, b)} and ${two} ${verb(c, d) === verb(a, b) ? '' : `${verb(c, d)} `}${size(c, d)}`;
};
/** The middle cost beside the base rate, over all the years and in the last one, and the share above the rate: every word follows from the figures. */
export function yearsInWords(): string {
  const years = wholeTables();
  const [from, before, to] = [years[0]!, years.at(-2)!, years.at(-1)!];
  const middle = (y: number): number => nationalYear(y).middle;
  const share = (y: number): string => `${percent(nationalYear(y).above, nationalYear(y).reports)} in ${y}`;
  const costFaster = (a: number, b: number): boolean => middle(b) / middle(a) > baseRate(b) / baseRate(a);
  const turned = costFaster(from, to) !== costFaster(before, to);
  return [
    `From ${from} to ${to} ${moves('the middle cost', [middle(from), middle(to)], 'the base rate', [baseRate(from), baseRate(to)])}.`,
    `In the last year ${turned ? 'it went the other way: ' : ''}${moves('the rate', [baseRate(before), baseRate(to)], 'the middle', [middle(before), middle(to)])}.`,
    `The share above the rate was ${share(from)}, ${share(before)} and ${share(to)}.`,
  ].join(' ');
}

/** Words the file prints in capitals that stay so: the names people know by their letters. A word with no vowel does too, unless it is in SHORT. */
const LETTERS = new Set(
  'AAA ACU AHL AIDS AIH AMA AMH BMA CAA CBHA CCIS CHA CHI CHAS CI COFMC CSI DAP DTLA EAFHC ECC EHS ESBC FIU HASC IHC II III IA INA ISD IV JAMHI JWCH LA LAC LGBT MACT MAHEC MEHOP MHEDS NECC NEOMED NWA NY NYU OCE ODA OHSU OIC OMC OSU PEPV RHI RI SAC SAMC SEK SIHF SIU STEP SYH TAPM TCA UC UCHC UCI UHC UIC UMMA US USA USD VA VNA VNACJ WNY YCEA YMCA AZ GA IL KY MO OK'.split(' '),
);
/** Shortened words, which read as words. */
const SHORT = new Set('BLDG BLVD CNTR CNTY CNT CT CTR CTRS CTY DR FMLY FNDTN FT HLT HLTH HLTHCARE HWY INC JR LN LTD MED MT MTN MSR PKWY RD RSRC SCVS SR SRV SRVC ST STE SVC SVCS TRTMT'.split(' '));
const SMALL = new Set(['and', 'at', 'by', 'de', 'del', 'for', 'in', 'of', 'on', 'the', 'to']);
/** "WOOD RIVER HEALTH SERVICES INC." as a page sets it: "Wood River Health Services Inc." The downloads keep it as filed. */
export function ordinary(filed: string): string {
  let first = true;
  // LA is a city or an article, and it is an article after a space only in Spanish names: it stays capitalized as a word.
  return filed.replace(/[A-Z0-9]+(?:'[A-Z]+)?/g, (word, at: number) => {
    const start = first;
    first = false;
    if (/\d/.test(word)) return /^\d+(ST|ND|RD|TH)$/.test(word) ? word.toLowerCase() : word;
    if (word.length === 1) return word;
    if (word === 'LA') return 'La';
    const dotted = filed[at - 1] === '.' && filed[at - 2] !== undefined;
    if (LETTERS.has(word) || (!SHORT.has(word) && !/[AEIOUY]/.test(word))) return word;
    if (!start && !dotted && SMALL.has(word.toLowerCase()) && /\s/.test(filed[at - 1] ?? '')) return word.toLowerCase();
    if (/^MC[A-Z]{3,}$/.test(word)) return `Mc${word[2]}${word.slice(3).toLowerCase()}`;
    return word[0] + word.slice(1).toLowerCase();
  });
}

// ---------------------------------------------------------------------------------------------
// The downloads

const quote = (v: string | number): string => {
  const t = String(v);
  return /[",\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};
const csv = (rows: readonly (readonly (string | number)[])[]): string => `${rows.map((r) => r.map(quote).join(',')).join('\n')}\n`;
const GROUP_HEAD = ['reports_counted', 'quarter_point', 'middle', 'three_quarter_point', 'reports_above_rate'];
const groupCells = (g: Group | null, reports: number): (string | number)[] => (g ? [g.reports, g.quarter.toFixed(2), g.middle.toFixed(2), g.threeQuarters.toFixed(2), g.above] : [reports, '', '', '', '']);

function nationalCsv(): string {
  const t = costSource().tables;
  return csv([
    ['cms_table', 'all_reports', 'full_reports', 'low_medicare_use', 'no_medicare_use', 'vaccines_only', ...GROUP_HEAD, 'medicare_base_rate_that_calendar_year', 'middle_medicare_payment_per_medicare_visit'],
    ...wholeTables().map((y) => [y, t[y]!.reports, t[y]!.F, t[y]!.L, t[y]!.N, t[y]!.V, ...groupCells(nationalYear(y), 0), baseRate(y).toFixed(2), middlePayment(y).middle.toFixed(2)]),
  ]);
}
const groupsCsv = (): string =>
  csv([
    ['cms_table', 'grouped_by', 'group', ...GROUP_HEAD],
    ...wholeTables().flatMap((y) => [...bySize(y).map((s) => [y, 'visits in the year', s.name, ...groupCells(s.group, 0)]), ...byKind(y).map((k) => [y, 'kind of organization, as filed', k.name, ...groupCells(k.group, 0)])]),
  ]);
const statesCsv = (): string =>
  csv([
    ['state', 'name', 'cms_table', ...GROUP_HEAD, 'largest_medicare_rate_in_the_state_that_calendar_year'],
    ...costStates().flatMap((s) => wholeTables().map((y) => [s.code, s.name, y, ...groupCells(stateYear(s, y), stateReports(s, y).length), largestRate(s.code, y).toFixed(2)])),
  ]);

const FILE_VISITS = (v: number | 'few' | null): string | number => (v === 'few' ? UNDER : (v ?? ''));
/** Every full report of a state's health centers: the name and city on that report, and each figure as filed. */
export function stateCsv(code: string): string {
  const state = costStates().find((s) => s.code === code)!;
  return csv([
    ['medicare_number', 'name_as_filed', 'city', 'cms_table', 'begin', 'end', 'days', 'status_code', 'medicare_numbers_covered', 'visits_B_I_line_11_col_2', 'cost_of_visits_B_I_line_11_col_5', 'cost_per_visit_B_I_line_13_col_6', 'medicare_visits_B_I_line_11_cols_9_10', 'medicare_payments_E_line_1', 'medicare_base_rate_on_last_day', 'largest_area_rate_in_state_on_last_day'],
    ...state.centers.flatMap((c) =>
      c.reports.map((r) => [c.number, r.filed, r.city, r.table, r.begin, r.end, r.days, r.status, r.covers, FILE_VISITS(r.visits), r.cost ?? '', r.perVisit === null ? '' : r.perVisit.toFixed(2), FILE_VISITS(r.medicareVisits), r.payments ?? '', ...(lastYearOf(r) < FIRST_RATE ? ['', ''] : [baseRate(lastYearOf(r)).toFixed(2), rateBeside(r).toFixed(2)])]),
    ),
  ]);
}

export interface CostFile {
  name: string;
  what: string;
  text: () => string;
}
/** The files offered for the country. Each state's own file is on its page. */
export const COST_FILES: readonly CostFile[] = [
  { name: 'national.csv', what: 'Each year from 2019: the reports filed by type, and the middle and quarter points of the cost per visit', text: nationalCsv },
  { name: 'states.csv', what: 'The same by state and territory, with its largest Medicare rate', text: statesCsv },
  { name: 'groups.csv', what: 'The same by number of visits and by kind of organization', text: groupsCsv },
];
const textCache = new Map<string, string>();
export function costFile(name: string): string {
  const file = COST_FILES.find((f) => f.name === name);
  if (!file) throw new Error(`No file ${name}`);
  if (!textCache.has(name)) textCache.set(name, file.text());
  return textCache.get(name)!;
}
