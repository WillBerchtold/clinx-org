// Types for scripts/sitemap-files.mjs, for the tests.
export interface Entry {
  address: string;
  date?: string | undefined;
  mark?: string | undefined;
}
export const SITE: string;
export const INDEX: string;
export const PAGES: string;
export const RECORDS: string;
export function isRecord(address: string, pages?: string): boolean;
export function markOf(html: string): string;
export function comparable(a?: string, b?: string): boolean;
export function mapText(entries: readonly Entry[]): string;
export function indexText(names: readonly string[]): string;
export function entriesOf(xml: string): Entry[];
export function mapsNamed(xml: string): string[] | null;
export function builtMaps(dist?: string): string | null;
export function liveMaps(get?: (address: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>): Promise<string>;
