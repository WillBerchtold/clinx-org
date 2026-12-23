// HL7 writes a moment as one run of digits, from the year down: 201206272359-0500. This writes it in
// words, as exact as the file has it and no more. No moment is moved to another time zone.

export interface When {
  words: string;
  /** Year, month and day as one number, for telling whether two are the same. Null when the day is not given. */
  day: number | null;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function when(raw: string): When {
  const value = raw.trim();
  const found = /^(\d{4})(?:(\d{2})(?:(\d{2})(?:(\d{2})(?:(\d{2})(?:(\d{2})(?:\.\d+)?)?)?)?)?)?([+-]\d{2}:?\d{2}|Z)?$/.exec(value);
  const asWritten: When = { words: `"${value.slice(0, 60)}", as written in the file`, day: null };
  if (!found) return asWritten;
  const [, y, m, d, h, min, , zone] = found;
  const year = Number(y);
  const month = Number(m ?? 1);
  const day = Number(d ?? 1);
  if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return asWritten;
  if (m === undefined) return { words: String(year), day: null };
  if (d === undefined) return { words: `${MONTHS[month - 1]} ${year}`, day: null };
  const date = `${day} ${MONTHS[month - 1]} ${year}`;
  const at = { words: date, day: year * 10000 + month * 100 + day };
  if (h === undefined || min === undefined) return at;
  const hour = Number(h);
  if (hour > 23 || Number(min) > 59) return asWritten;
  // Many systems write a date with no time as midnight, with zeros. Those zeros say nothing.
  if (hour === 0 && min === '00' && (zone === undefined || /^[+-]00/.test(zone))) return at;
  const offset = zone && zone !== 'Z' ? `, UTC${zone[0] === '-' ? '\u2212' : '+'}${Number(zone.slice(1, 3))}${zone.slice(-2) === '00' ? '' : `:${zone.slice(-2)}`}` : zone === 'Z' ? ', UTC' : '';
  return { ...at, words: `${date}, ${hour % 12 || 12}:${min} ${hour < 12 ? 'am' : 'pm'}${offset}` };
}

/** Whether a line gives this day (20250301, or as much of it as there is), in any of the usual ways to write one. */
export function gives(line: string, value: string): boolean {
  const flat = ` ${line.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\b0+(?=\d)/g, '')} `;
  const [y, m, d] = [value.slice(0, 4), Number(value.slice(4, 6)), Number(value.slice(6, 8))];
  if (!m || !d) return flat.includes(` ${y} `);
  const months = [String(m), MONTHS[m - 1]!.toLowerCase(), MONTHS[m - 1]!.slice(0, 3).toLowerCase()];
  return flat.includes(value.slice(0, 8)) || [y, y.slice(2)].some((year) => months.some((month) => [`${month} ${d} ${year}`, `${d} ${month} ${year}`, `${year} ${month} ${d}`].some((way) => flat.includes(` ${way} `))));
}
