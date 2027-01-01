/** Dates on the pages by role and for patients: "June 30, 2027". Other pages of the site put the day first. */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function formatDay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) throw new Error(`Not a day: ${iso}`);
  return `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
}
/** The same day without its year: "June 30". */
export const dayOnly = (iso: string): string => formatDay(iso).replace(/, \d{4}$/, '');
const FIRST = new RegExp(`\\b(\\d{1,2}) (${MONTHS.join('|')})\\b(?: (\\d{4})\\b(?=(,|\\.|;|:|\\)|$| (?:and|or|to|for|through|at)\\b)|))?`, 'g');
/** A sentence made for the rest of the site, with its dates written the same way. Never for words quoted from a law. */
export const usDays = (text: string): string => text.replace(FIRST, (_all, day: string, month: string, year?: string, next?: string) => `${month} ${day}${year ? `, ${year}${next === undefined ? ',' : ''}` : ''}`);
