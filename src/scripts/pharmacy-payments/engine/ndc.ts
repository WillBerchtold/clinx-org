// Drug codes. The National Drug Code is 11 digits on a claim: five for the company, four for the drug,
// two for the package. The code printed on a box has ten, in one of three patterns, and a spreadsheet
// that takes a code for a number drops the zeros in front. This file turns what a file holds into the
// 11 digits, and where that cannot be done for certain it says why instead of guessing.

/** How a code was read. The page counts each and says so. */
export type CodeHow = 'whole' | 'dashes' | 'zeros' | 'ten';
/** Why a code could not be read. */
export type CodeWhy = 'blank' | 'rounded' | 'not-a-code' | 'two-readings' | 'no-reading';

export type CodeRead = { code: string; how: CodeHow } | { why: CodeWhy };

/** The characters around a code that carry nothing: spaces, quotes, ="..." from a spreadsheet, the N4 mark of a claim form. */
function bare(raw: string): string {
  return raw
    .replace(/^\s*=?\s*["']?\s*|["'\s]+$/g, '')
    .replace(/^N4\s*(?=\d)/i, '')
    .replace(/^(\d+)\.0+$/, '$1');
}

/** 5.0090123401E10 holds every digit of the code. 5.00901E+10 has lost the last ones, and they cannot be got back. */
function fromPower(text: string): string | null {
  const m = /^(\d)(?:\.(\d+))?E\+?(\d{1,2})$/i.exec(text);
  if (!m) return null;
  const digits = m[1]! + (m[2] ?? '');
  const length = Number(m[3]) + 1;
  return digits.length >= length - 1 && digits.length <= length ? digits.padEnd(length, '0') : null;
}

const POWER = /^\d(?:\.\d+)?E\+?\d{1,2}$/i;

/** Digits of a code as a person would type them, before anything is said about the pattern. */
function digitsOf(raw: string): { digits: string } | { parts: string[] } | { why: CodeWhy } {
  let text = bare(raw);
  if (text === '') return { why: 'blank' };
  if (POWER.test(text)) {
    const whole = fromPower(text);
    if (whole === null) return { why: 'rounded' };
    text = whole;
  }
  if (/^\d+$/.test(text)) return { digits: text };
  const parts = text.split(/\s*[-*]\s*|\s+/);
  if (parts.length === 3 && parts.every((part) => /^\d+$/.test(part))) return { parts };
  return { why: 'not-a-code' };
}

/**
 * True when a column of codes has plainly lost its zeros: many different codes of 11 digits, none of
 * which starts with a zero, beside shorter ones. On the public list about one code in five starts with a
 * zero, so a list of whole codes would show some. In such a column a code of ten digits is one that lost
 * a zero, not one written in the pattern printed on a box.
 */
export function zerosLost(codes: Iterable<string>): boolean {
  let whole = 0;
  let short = 0;
  for (const raw of codes) {
    const read = digitsOf(raw);
    if (!('digits' in read)) continue;
    if (read.digits.length === 11) {
      if (read.digits.startsWith('0')) return false;
      whole++;
    } else if (read.digits.length >= 7 && read.digits.length < 11) short++;
  }
  return whole >= 20 && short > 0;
}

/** Reads one code. `known` says whether 11 digits are on the public list; `lost` is the answer of zerosLost for the column. */
export function readCode(raw: string, known: (code: string) => boolean, lost: boolean): CodeRead {
  const read = digitsOf(raw);
  if ('why' in read) return read;
  if ('parts' in read) {
    const [company, drug, pack] = read.parts as [string, string, string];
    const pattern = `${company.length}-${drug.length}-${pack.length}`;
    if (!['5-4-2', '4-4-2', '5-3-2', '5-4-1'].includes(pattern)) return { why: 'not-a-code' };
    return { code: company.padStart(5, '0') + drug.padStart(4, '0') + pack.padStart(2, '0'), how: 'dashes' };
  }
  const { digits } = read;
  if (digits.length === 11) return { code: digits, how: 'whole' };
  // Nine digits or fewer can only be a code that lost zeros: no pattern has so few.
  if (digits.length >= 7 && digits.length <= 9) return { code: digits.padStart(11, '0'), how: 'zeros' };
  if (digits.length !== 10) return { why: 'not-a-code' };
  if (lost) return { code: `0${digits}`, how: 'zeros' };
  // Ten digits with no dashes fit three patterns. The code is used only when one of the three is on the list.
  const fits = [`0${digits}`, `${digits.slice(0, 5)}0${digits.slice(5)}`, `${digits.slice(0, 9)}0${digits.slice(9)}`].filter((code, i, all) => known(code) && all.indexOf(code) === i);
  if (fits.length === 1) return { code: fits[0]!, how: 'ten' };
  return { why: fits.length ? 'two-readings' : 'no-reading' };
}
