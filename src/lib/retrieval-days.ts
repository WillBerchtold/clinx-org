/**
 * The days some workbooks were retrieved, oldest first, each with how many were retrieved that day. A day is
 * the East Coast day the site prints everywhere (dayOf), not the UTC day of the timestamp. A workbook the
 * agency replaced is retrieved again, so a state's workbooks can have more than one day.
 */
import { dayOf } from './data';

export function retrievalDays(retrievedAt: readonly string[]): { day: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const at of retrievedAt) counts.set(dayOf(at), (counts.get(dayOf(at)) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([day, count]) => ({ day, count }));
}

/** Days or their counts in a sentence: "A", "A and B", "A, B and C". */
export const asList = (parts: readonly string[]): string => (parts.length < 3 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);
