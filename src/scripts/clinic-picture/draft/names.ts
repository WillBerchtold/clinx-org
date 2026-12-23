/**
 * Health center names as a colleague would type them. HRSA's file has them in capitals with short forms
 * ("THE PROVIDENCE COMMUNITY HLTH CENTERS, INC."). Only the capitals change, and a short form of an everyday word is
 * spelled out. No word is dropped or added. Two endings are moved to where they are read: "THE" to the front, and
 * "ERIE, COUNTY OF" becomes "County of Erie". What no rule settles stays as HRSA typed it.
 */
const SMALL = new Set(['a', 'and', 'at', 'by', 'for', 'in', 'of', 'on', 'the', 'to', 'de', 'del', 'en', 'y']);
/** Spanish articles: small after a small word ("Clinica de la Raza"), a capital on their own ("Greater Los Angeles", "Bayou La Batre"). */
const ARTICLES = new Set(['el', 'la', 'las', 'los']), BEFORE_ARTICLE = new Set(['de', 'en', 'para']);
const SPELLED: Readonly<Record<string, string>> = {
  HLTH: 'Health', CTR: 'Center', CNTR: 'Center', CTRS: 'Centers', CNTRS: 'Centers', SVCS: 'Services', SRVS: 'Services', SVC: 'Service', CMTY: 'Community',
  COMNTY: 'Community', COMM: 'Community', RIVERSTONE: 'RiverStone', NBHD: 'Neighborhood', DEPT: 'Department', CTY: 'County', INC: 'Inc.', CORP: 'Corp.', LLC: 'LLC', DBA: 'doing business as',
  'D/B/A': 'doing business as', 'D.B.A': 'doing business as',
};
/** Short words that are read as letters. A word with no vowel is taken for one too (JWCH, VNA has a vowel and is here). */
const LETTERS = new Set(
  'AAA AIDS APLA CAO CHC DFD DOH HC HCC HIV HPM II III IV JWCH LCH LGBT MA MCR MGH MQVN NE NEPA NFP NW NWA NY ODA PA PC PCC SAC SC SE SIHF SW SWLA TCA USA VNA WNY YMCA YWCA'.split(' '),
);
/** One piece of a name between spaces, slashes and hyphens. */
function word(piece: string, first: boolean, prior = '', initial = false): string {
  const [, before = '', core = '', after = ''] = /^([^A-Z0-9]*)(.*?)([^A-Z0-9]*)$/.exec(piece) ?? [];
  if (!core) return piece;
  const spelled = SPELLED[core];
  // "INC." and "INC" both become "Inc."; the full stop of the short form goes with it, a comma after it stays.
  if (spelled) return before + spelled + after.replace(/^\./, '');
  if (LETTERS.has(core) || /^(?:[A-Z]\.)+[A-Z]?$/.test(core) || (core.length > 1 && /^[A-Z]+$/.test(core) && !/[AEIOUY]/.test(core) && !['MT', 'ST', 'DR', 'JR', 'SR'].includes(core))) return piece;
  if (initial) return piece;
  if (/^\d/.test(core)) return before + core.toLowerCase() + after;
  if (!first && (SMALL.has(core.toLowerCase()) || (ARTICLES.has(core.toLowerCase()) && BEFORE_ARTICLE.has(prior.toLowerCase())))) return before + core.toLowerCase() + after;
  const cased = core.charAt(0) + core.slice(1).toLowerCase();
  return before + (/^Mc[a-z]{3}/.test(cased) ? `Mc${cased.charAt(2).toUpperCase()}${cased.slice(3)}` : cased) + after;
}
export function plainName(name: string): string {
  // "WHEELER CLINIC, INC. THE" has its first word last, "ERIE, COUNTY OF" and "HEALTH, TENNESSEE DEPARTMENT OF" their last word first.
  const tidy = name.replace(/\s+/g, ' ').trim().replace(/,(?=[A-Z])/g, ', ').replace(/^(?!THE )(.*?),? THE$/i, 'THE $1').replace(/^([A-Z ]+?),? ((?:CITY|COUNTY) OF)$/, '$2 $1').replace(/^([A-Z]+), ([A-Z ]+ OF)$/, '$2 $1');
  if (/[a-z]/.test(tidy)) return tidy;
  // "C A S S E DENTAL" is a name in single letters: its A is not the word "a".
  const lettered = /(?:^| )[A-Z]\.? [A-Z]\.? [A-Z]\.?(?: |$)/.test(tidy);
  let first = true;
  const parts = tidy.split(' ');
  return parts
    .map((part, at) => {
      if (lettered && /^[A-Z]\.?$/.test(part)) return part;
      const last = at === parts.length - 1 && part !== 'OF', before = parts[at - 1] ?? '';
      const whole = word(part, first, before);
      const spelledWhole = whole !== part && SPELLED[part.replace(/[^A-Z0-9]+$/, '')] !== undefined;
      // "A." is an initial, not the word "a"; in "CAMDEN-ON-GAULEY" the middle word is small.
      const done = spelledWhole ? whole : part.split(/([-/])/).map((p, i, all) => (/^[-/]$/.test(p) ? p : word(p, first || last || (i > 0 && !(all[i - 1] === '-' && all[i + 1] === '-')), before, /^[A-Z]\.$/.test(p)))).join('');
      first = /(?:doing business as|Inc\.|[,/])$/.test(done);
      return done;
    })
    .join(' ');
}
/** The name people know a health center by, and its legal name where HRSA's file has both ("X, INC. DBA Y"). */
export function shortName(name: string): { name: string; legal?: string } {
  const m = /^(.*?),?\s+D[./]?B[./]?A\.?\s+(.+)$/i.exec(name.replace(/\s+/g, ' ').trim());
  return m ? { name: plainName(m[2]!), legal: plainName(m[1]!) } : { name: plainName(name) };
}
/** A town's name: HRSA's file has a few in capitals. */
export const plainTown = (town: string): string => (/[a-z]/.test(town) ? town : town.toLowerCase().replace(/(^|[\s.'-])([a-z])/g, (_, gap: string, letter: string) => gap + letter.toUpperCase()));
