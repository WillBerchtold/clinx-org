/**
 * What goes into the draft of the "Need" section: one health center's file as the clinic picture has it, the ZIP
 * codes the clinic picked on the map, a few figures the page takes from the site's own data (site.ts fills them when
 * the site is built) and, if the clinic asks for it, the map as a picture.
 */

/** A count of patients, or the word that stands where there is none. "withheld" is a count HRSA does not print. */
export type Count = number | 'withheld' | 'no entry' | 'not listed';
/** A Census estimate and its margin of error at 90% confidence. */
export type Estimate = readonly [number | null, number | null];

/** The steps a share of patients is said in: at least this many percent. */
export type Holds = 75 | 80 | 90 | 100;

export interface CenterZip {
  zip: string;
  /** One for each of the file's years, in the same order. */
  patients: readonly Count[];
  others: readonly { center: number; patients: readonly Count[] }[];
  /** The Census ZIP area with the same five digits, where there is one. */
  zcta: string | null;
  place: string | null;
  county?: string | null | undefined;
  county_state?: string | null | undefined;
}
/** The people of a place: each part with the whole it is a share of. */
export const PARTS = { below_100: 'income_known', below_200: 'income_known', uninsured: 'insurance_known', other_language: 'aged_5_up', english_less_than_very_well: 'aged_5_up' } as const;
export type ShareId = keyof typeof PARTS;
export type FigureId = 'total' | ShareId | (typeof PARTS)[ShareId];
/** A language group of the Census: its name, the people who speak it, and those of them who speak English less than very well. */
export type Language = readonly [name: string, people: Estimate, less: Estimate];
export type People = Readonly<Record<FigureId, Estimate>> & {
  shares: Readonly<Partial<Record<ShareId, Estimate>>>;
  /** Every language group of the ZIP area. Where a file leaves them out, a list of the clinic's own names no language. */
  languages?: readonly Language[] | null | undefined;
};
export interface Source {
  id: string;
  title: string;
  by: string;
  year: string;
  url: string;
  /** The day the source was copied, as 2026-11-16. */
  copied: string;
}
/** The parts of a health center's picture file the draft reads. A file has more; the draft does not look at it. */
export interface Center {
  key: string;
  /** The day the file was made, as 2026-12-23. It is the draft's date, so the same file always gives the same draft. */
  made: string;
  name: string;
  city: string;
  state: string;
  setting: string;
  years: readonly number[];
  report_years: readonly number[];
  zips: readonly CenterZip[];
  centers: readonly { key: string; name: string; city: string; state: string }[];
  /** `holds` is the least share of the patients in printed rows the core has, in percent and in steps: the exact share is not in the file. */
  core: { share_asked: number; zips: readonly string[]; holds: Holds } | null;
  /** By ZIP area, for every ZIP code of the file that has one. */
  people: Readonly<Record<string, People>> | null;
  /** Only the names of the largest languages in the core are read here; every figure is worked out from `people`. */
  people_core?: { languages?: readonly { name: string; people: Estimate; english_less_than_very_well: Estimate }[] | null | undefined } | null | undefined;
  people_places: { state: Pick<People, 'shares' | 'total'> | null; country: Pick<People, 'shares' | 'total'> | null } | null;
  sites?: readonly { name: string; role: string; hours_a_week: string; city: string; zip: string }[] | null | undefined;
  sources: readonly Source[];
}

/** One share of the health center's patients beside the reports of all health centers in the state and in the country, as text. */
export interface Beside {
  own: string;
  /** Left out where the site does not print the state's share, or the state has too few health centers to compare with. */
  state?: string | undefined;
  country: string;
}
/** One share of the health center's patients beside the middle half of similar health centers, in percent. */
export interface Alike {
  id: string;
  /** As it reads after "had a diagnosis of". */
  label: string;
  /** The line of HRSA's report the share is read from. */
  where: string;
  own: string;
  low: string;
  high: string;
}
export type SpecialId = 'homeless' | 'farmworkers' | 'housing';
/** What the health center's own report says beyond insurance and diagnoses. */
export interface OwnReport {
  year: number;
  /** Share of patients with limited English proficiency. */
  english?: string | undefined;
  /** The special populations HRSA's file says the health center has funds for, with the patients served where HRSA prints them. */
  special: readonly { id: SpecialId; served?: number | undefined }[];
  /** Shares of patients up to date on a screening. */
  screening: Readonly<Partial<Record<'colorectal' | 'breast' | 'cervical', string>>>;
  /** Adults whose main insurance was Medicaid. */
  medicaidAdults?: number | undefined;
  /** Share of patients whose income is not known. */
  incomeUnknown?: string | undefined;
}
export type Care = 'primary care' | 'dental health' | 'mental health' | 'medically underserved';
export interface AreaChange {
  /** The name as HRSA has it, without the letters in front that say who it is for. */
  name: string;
  /** Who the designation is for, as it reads before the name: "low-income residents of". Empty for everyone. */
  who: string;
  care: Care;
  what: 'withdrawn' | 'designated' | 'proposed';
  /** The day of the change; for one proposed for withdrawal, the day HRSA last updated its row. */
  day: string;
  /** Its counties that hold a ZIP code of the file, as "Gallatin County, MT". */
  counties: readonly string[];
  /** Whether it takes in more than one county, of the file's or not. */
  wide?: boolean | undefined;
}
/** Where Medicaid's work rule stands in the state, in the words of the site's own pages. */
export interface WorkRule {
  /** For the application. Empty where the rule does not apply in the state, or a state says everyone it reaches already meets it. */
  text: string;
  /** Who says so. */
  by: string;
  /** For the clinic: what else the site says about the state. */
  more: string;
  urls: readonly string[];
}
/** The figures the page takes from the site's own data for one health center. Any part may be missing; its sentences then are too. */
export interface SiteFigures {
  insurance: { year: number; copied: string; url: string; uninsured?: Beside | undefined; medicaid?: Beside | undefined } | null;
  alike: { year: number; copied: string; url: string; peers: number; rows: readonly Alike[] } | null;
  own: OwnReport | null;
  workRule: WorkRule | null;
  /** The other health centers of the file that are not in HRSA's latest reports, by key, with the year of their last one. */
  gone: Readonly<Record<string, number>>;
  /** Shortage designations of an area or a population that changed, in the counties of every ZIP code of the file. */
  areas: { copied: string; urls: Readonly<Record<string, string>>; changes: readonly AreaChange[] } | null;
}
export interface MapPicture {
  png: Uint8Array;
  /** What the map shows, in words, for a reader who cannot see it. */
  alt: string;
  /** Sources of what the map draws beyond the patient counts and the ZIP areas, such as roads or sites. */
  sources?: readonly Source[] | undefined;
}
export interface DraftInput {
  center: Center;
  site: SiteFigures | null;
  /** Left out unless the clinic asks for it: HRSA wants a map of its own in Attachment 1. */
  map?: MapPicture | null | undefined;
  /** The year to compare the latest one with. HRSA's own patient trend starts in 2022, so that is the usual one. */
  startYear?: number | undefined;
  /** The ZIP codes of the service area as the clinic picked them. With none, or with exactly the core, the draft is about the core. */
  zips?: readonly string[] | null | undefined;
}
