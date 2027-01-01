/** What the "clinics near you" files hold, for the build and the page's script alike. */
export const NEAR_DATA = '/data/health-centers/near/';
export const NEAR_VERSION = 1;
export const nearAddress = (zip: string): string => `${NEAR_DATA}${zip.slice(0, 2)}.js`;
/** A clinic: the health center that runs it, its own name where it has another, its address and town, and its hours a week. */
export type NearSite = readonly [center: string, name: string, address: string, town: string, hours: number | null];
/** One clinic for one ZIP code: its place in the list, miles in a straight line, the center's patients from the ZIP code, and those by insurance in HRSA's order. */
export type NearRow = readonly [site: number, miles: number, patients: number | null, kinds: readonly (number | null)[] | null];
export interface NearFile { v: number; year: number; sites: readonly NearSite[]; zips: Readonly<Record<string, readonly NearRow[]>> }
