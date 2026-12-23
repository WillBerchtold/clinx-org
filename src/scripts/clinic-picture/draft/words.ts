/** Small helpers for the draft's sentences: numbers, days, lists, places, and the coarse words for a share. */
import type { CenterZip, Count, Estimate, Holds } from './types';

export const count = (n: number): string => n.toLocaleString('en-US');
const SMALL_NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** A small number in words, a larger one in figures: "six ZIP codes", "25 ZIP codes". */
export const inWords = (n: number): string => SMALL_NUMBERS[n] ?? count(n);
/** "all 25", and "both" for two. */
export const allOf = (n: number): string => (n === 2 ? 'both' : `all ${inWords(n)}`);
export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "02909, 02907 and 02908". */
export function list(items: readonly string[], last = 'and'): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${last} ${items.at(-1)}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** 2026-11-16 as "November 16, 2026". */
export function day(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  const month = m && MONTHS[Number(m[2]) - 1];
  if (!m || !month) throw new Error(`Not a day: ${iso}`);
  return `${month} ${Number(m[3])}, ${m[1]}`;
}

/** The site's pages write "On 21 December 2026 the"; the draft writes "On December 21, 2026, the". */
export const ourDays = (text: string): string =>
  text.replace(new RegExp(`\\b(\\d{1,2}) (${MONTHS.join('|')})(?: (\\d{4})( )?)?`, 'g'), (_, d: string, month: string, year?: string, more?: string) => `${month} ${d}${year ? `, ${year}` : ''}${more ? ', ' : ''}`);

export const isCount = (c: Count | undefined): c is number => typeof c === 'number';
const COUNT_WORDS: Readonly<Record<string, string>> = { withheld: 'Withheld', 'no entry': 'No entry', 'not listed': 'Not listed' };
/** A count as a table prints it. The words are the only thing said about a count that is not printed. */
export const countCell = (c: Count | undefined): string => (isCount(c) ? count(c) : (COUNT_WORDS[c ?? 'not listed'] ?? 'Not listed'));

/**
 * A share of the patients in ZIP codes with a printed count, in coarse words. The exact share is never printed: with
 * a health center's own total it would say how many patients are in the ZIP codes HRSA withholds.
 */
export const shareWords = (holds: Holds): string => ({ 100: 'all', 90: 'more than nine of every ten', 80: 'more than four of every five', 75: 'about three of every four' })[holds];
/** The step of a share, worked out where the counts are; only the step leaves the build. */
export const holdsOf = (share: number): Holds => (share === 1 ? 100 : share > 0.9 ? 90 : share > 0.8 ? 80 : 75);

/** A share holds up when its margin of error is under half of it. */
export const steady = (e: Estimate | undefined): e is readonly [number, number | null] => {
  if (!e || typeof e[0] !== 'number') return false;
  return e[0] > 0 && (e[1] === null || e[1] < e[0] / 2);
};
/** " (±1.4)", or nothing where the margin rounds to nothing or the Bureau gives none. */
export const margin = (m: number | null, decimals: number): string => {
  const text = m === null ? '' : decimals ? m.toFixed(decimals) : count(m);
  return text === '' || Number(text) === 0 ? '' : ` (±${text})`;
};
/** 76,640 as "76,600": three figures are enough for a sentence, and the footnote has them all. */
export const about = (n: number): string => count(Number(n.toPrecision(3)));
/** 18.4% (±1.4) */
export const percent = (e: readonly [number, number | null], withMargin = true): string => `${e[0].toFixed(1)}%${withMargin ? margin(e[1], 1) : ''}`;

const STATES: Readonly<Record<string, string>> = {
  AK: 'Alaska', AL: 'Alabama', AR: 'Arkansas', AS: 'American Samoa', AZ: 'Arizona', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DC: 'the District of Columbia', DE: 'Delaware',
  FL: 'Florida', FM: 'the Federated States of Micronesia', GA: 'Georgia', GU: 'Guam', HI: 'Hawaii', IA: 'Iowa', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', KS: 'Kansas', KY: 'Kentucky',
  LA: 'Louisiana', MA: 'Massachusetts', MD: 'Maryland', ME: 'Maine', MH: 'the Marshall Islands', MI: 'Michigan', MN: 'Minnesota', MO: 'Missouri', MP: 'the Northern Mariana Islands',
  MS: 'Mississippi', MT: 'Montana', NC: 'North Carolina', ND: 'North Dakota', NE: 'Nebraska', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NV: 'Nevada', NY: 'New York State',
  OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', PR: 'Puerto Rico', PW: 'Palau', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas',
  UT: 'Utah', VA: 'Virginia', VI: 'the U.S. Virgin Islands', VT: 'Vermont', WA: 'Washington State', WI: 'Wisconsin', WV: 'West Virginia', WY: 'Wyoming',
};
/** A state or territory as it reads after "in". New York and Washington are cities too, so those two are said in full. */
export const stateName = (code: string): string => STATES[code] ?? code;
/** The same as a column head or an address has it: "District of Columbia". */
export const stateHead = (code: string): string => stateName(code).replace(/^the /, '');

/** The five counties that make up New York City, by the names people use. */
const BOROUGHS: Readonly<Record<string, string>> = { 'New York County': 'Manhattan', 'Kings County': 'Brooklyn', 'Queens County': 'Queens', 'Bronx County': 'the Bronx', 'Richmond County': 'Staten Island' };
export const borough = (z: Pick<CenterZip, 'county' | 'county_state'>): string | undefined => (z.county_state === 'NY' && z.county ? BOROUGHS[z.county] : undefined);

/**
 * Counties in words: "Providence County", "Gallatin, Big Horn and Park counties in Montana and Sheridan County in
 * Wyoming". Parishes, boroughs and the rest keep their full names. The state is named only when there are two.
 */
export function counties(items: readonly { county: string; state: string }[]): string {
  const states = [...new Set(items.map((i) => i.state))];
  const parts = states.map((state) => {
    const names = [...new Set(items.filter((i) => i.state === state).map((i) => i.county))];
    const plain = names.length > 1 && names.every((n) => n.endsWith(' County'));
    const said = plain ? `${list(names.map((n) => n.slice(0, -' County'.length)))} counties` : list(names);
    return states.length > 1 ? `${said} in ${stateName(state)}` : said;
  });
  return parts.length === 2 ? parts.join(', and ') : list(parts);
}
