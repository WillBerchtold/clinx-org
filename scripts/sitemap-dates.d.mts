// Types for scripts/sitemap-dates.mjs, for the tests.
import type { Entry } from './sitemap-files.mjs';
export function dated(entries: readonly Entry[], live: readonly Entry[], old: readonly Entry[], today: string): Entry[];
