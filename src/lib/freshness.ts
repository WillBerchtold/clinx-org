/**
 * The day the site is built, and how old a part's files are on that day. Pages that list dates "ahead" measure
 * from the later of the day of their files and this day, so a passed date is never shown as ahead because the
 * files are old. A part whose files are more than STALE_AFTER_DAYS old says so on its pages.
 */

/** The day a moment falls on (YYYY-MM-DD) in U.S. Eastern time, the zone HRSA states its deadlines in. */
export function easternDay(moment: Date): string {
  return moment.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}

/** The day the site is built (YYYY-MM-DD) in U.S. Eastern time, the zone HRSA states its deadlines in. */
export const BUILD_DAY = easternDay(new Date());

/** Files older than this many days get a plain notice on their pages. */
export const STALE_AFTER_DAYS = 35;

/** Whole days from one day (YYYY-MM-DD) to another; 0 or less when the second is not later. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** The later of the day of the files and the day of the build: the day "ahead" and "passed" are measured from. */
export function measuredFrom(fileDay: string, today: string = BUILD_DAY): string {
  return today > fileDay ? today : fileDay;
}

/** How many days old files of this day are on the build day, when that is more than STALE_AFTER_DAYS; otherwise null. */
export function staleAge(fileDay: string, today: string = BUILD_DAY): number | null {
  const age = daysBetween(fileDay, today);
  return age > STALE_AFTER_DAYS ? age : null;
}
