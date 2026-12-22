/**
 * The year of state reports: each day a state law sets for a 340B report, from the day the
 * calendar table was put together to the end of the twelfth month (that month and the eleven after it), drawn on the map of state outlines and along a strip
 * of the twelve months.
 *
 * In plain words: the calendar table (src/lib/calendar.ts) lists every day a report is due under a
 * law or a bill. This file keeps the ones that fall from its own date to the end of the twelfth month, groups them by state
 * and by month, and draws the map. Every date and every word about a report comes from that table
 * as it stands; nothing here adds a date. A state with a reporting law (src/lib/reporting-laws.ts) and no
 * due day in those months is drawn with a dashed edge, and what its law says about the day is given in words.
 *
 * The page shows the twelve months one at a time when its script runs (KLapse): each mark carries
 * the month it belongs to (`data-k-at`). With scripts off the map and the list below it read whole.
 */
import { atlasMapSvg, stateCentre } from './atlas-map';
import { formatDate } from './data';
import { BUILD_DAY } from './freshness';
import { type CalendarData, type CalendarEvent } from './calendar';
import { reportingLaws, whenText } from './reporting-laws';
import { STATE_SHAPES } from './state-shapes';
import { stateName } from './states';

/** States whose code the map draws beside them or on open water (atlas-map.ts, CODE_BESIDE and CODE_OFFSHORE): a lit fill does not cover it. */
const CODE_OFF_SHAPE: ReadonlySet<string> = new Set(['VT', 'NH', 'MA', 'RI', 'CT', 'NJ', 'DE', 'MD', 'DC', 'HI']);

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** One day a report is due. */
export interface DueDay {
  day: string;
  /** "2027-04": the month it falls in, the frame it shows in. */
  month: string;
  /** "1 April 2027". */
  date: string;
  /** The report, in the table's words, without the law it is under. */
  report: string;
  /** The table's whole description. */
  what: string;
  /** The law's own page. */
  link: string;
  /** Which of the twelve months it falls in, from 0. */
  index: number;
  /** The day of the month. */
  dayOfMonth: number;
}

/** One state and its due days, earliest first. */
export interface DueState {
  code: string;
  name: string;
  days: DueDay[];
}

/** One month of the twelve. */
export interface DueMonth {
  month: string;
  /** "April 2027". */
  label: string;
  /** "Apr". */
  short: string;
  /** "2027" on January and on the first month, else blank. */
  year: string;
  /** "Minnesota and Rhode Island, 1 April", or "None on the calendar". */
  frame: string;
}

export interface ReportYear {
  /** The day the table was put together: the months start on it, part way through the first. */
  from: string;
  /** The last day of the twelfth month. */
  to: string;
  months: DueMonth[];
  /** States with a due day, by their first one. */
  states: DueState[];
  /** States with a reporting law and no due day in the twelve months, A to Z by name, each with what its law says of the filers' day: "every quarter, no day named". */
  without: { code: string; name: string; when: string }[];
}

const addMonths = (month: string, n: number): string => {
  const total = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
};
const andList = (names: readonly string[]): string =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')}${names.length > 2 ? ',' : ''} and ${names[names.length - 1]}`;

/** The report a row names, without the law it is under: "Each participating hospital's yearly report to the Green Mountain Care Board". */
export function reportWords(what: string): string {
  const cut = what.indexOf(', under ');
  if (cut < 0) return what.trim();
  // A sentence after the law's name is kept: "Some kinds of entity report from 2029".
  // A new sentence starts with a capital and a small letter, so "18 V.S.A. 9406" is not one.
  const rest = what.slice(cut);
  const after = rest.search(/\. (?=[A-Z][a-z])/);
  return `${what.slice(0, cut)}${after >= 0 ? rest.slice(after) : ''}`.trim().replace(/\.$/, '');
}

/** The due days from the table's own date to the last day of the twelfth month. */
export function reportYear(data: CalendarData): ReportYear {
  const from = data.retrieved;
  const first = from.slice(0, 7);
  // The first day after the window: the first of the thirteenth month.
  const end = `${addMonths(first, 12)}-01`;
  const months = Array.from({ length: 12 }, (_, i) => addMonths(first, i));
  const rows: CalendarEvent[] = data.events.filter((e) => e.kind === 'report due' && e.day >= from && e.day < end && /^[A-Z]{2}$/.test(e.place) && STATE_SHAPES[e.place]);
  const byState = new Map<string, DueState>();
  for (const e of rows) {
    const month = e.day.slice(0, 7);
    const index = months.indexOf(month);
    if (index < 0) throw new Error(`Report year: ${e.eventId} falls outside the twelve months`);
    const state = byState.get(e.place) ?? { code: e.place, name: stateName(e.place), days: [] };
    state.days.push({
      day: e.day,
      month,
      date: formatDate(e.day),
      report: reportWords(e.what),
      what: e.what,
      link: e.link,
      index,
      dayOfMonth: Number(e.day.slice(8, 10)),
    });
    byState.set(e.place, state);
  }
  const states = [...byState.values()].sort((a, b) => a.days[0]!.day.localeCompare(b.days[0]!.day) || a.name.localeCompare(b.name, 'en'));
  // A law that does name a day and has no row here says so too ("by 1 April 2027"), so the page never says it has none.
  const without = reportingLaws()
    .filter((l, i, all) => !byState.has(l.state) && all.findIndex((o) => o.state === l.state) === i)
    .map((l) => {
      const when = whenText(l.due, from);
      return { code: l.state, name: l.name, when: `${when.charAt(0).toLowerCase()}${when.slice(1)}` };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  const dueMonths: DueMonth[] = months.map((month, i) => {
    const label = `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
    const here = states.flatMap((s) => s.days.filter((d) => d.month === month).map((d) => ({ name: s.name, day: Number(d.day.slice(8, 10)) })));
    const days = [...new Set(here.map((h) => h.day))].sort((a, b) => a - b);
    const words = days.map((day) => `${andList([...new Set(here.filter((h) => h.day === day).map((h) => h.name))])}, ${day} ${MONTHS[Number(month.slice(5)) - 1]}`);
    const short = SHORT[Number(month.slice(5)) - 1]!;
    // A month with no row says so of the calendar, not of the laws, under the month's own name (the first from the table's day).
    const none = i === 0 && !from.endsWith('-01') ? ` from ${Number(from.slice(8, 10))} ${MONTHS[Number(month.slice(5)) - 1]}` : '';
    return { month, label, short, year: i === 0 || month.endsWith('-01') ? month.slice(0, 4) : '', frame: words.length ? words.join('; ') : `None on the calendar${none}` };
  });
  const last = new Date(Date.UTC(Number(end.slice(0, 4)), Number(end.slice(5, 7)) - 1, 0));
  return { from, to: last.toISOString().slice(0, 10), months: dueMonths, states, without };
}

/**
 * The map: a state with a due day in solid ink, a state with a reporting law and none in dashed
 * edge. Over each state, one mark for each month it has a report due, lit by the time-lapse.
 */
export function reportYearMapSvg(year: ReportYear, id: string): string {
  const due = new Set(year.states.map((s) => s.code));
  const without = new Set(year.without.map((s) => s.code));
  const svg = atlasMapSvg({
    id,
    title: 'States with a 340B report due in the months shown',
    desc: `${andList(year.states.map((s) => s.name))} have a report due between ${formatDate(year.from)} and ${formatDate(year.to)}. ${andList(year.without.map((s) => s.name))} have a reporting law and no due day on the 340B calendar in those months. Every date is in the list after the map.`,
    tile: (place) => ({ tone: due.has(place.code) ? 'has' : without.has(place.code) ? 'next' : 'none' }),
    class: 'ry-map',
  });
  const marks = year.states.flatMap((s) => {
    const [x, y] = stateCentre(s.code);
    // A lit state is filled; its code is drawn again over the fill, unless it sits beside the map or on open water.
    const code = CODE_OFF_SHAPE.has(s.code) ? '' : `<text class="code ry-code" x="${x}" y="${y}" text-anchor="middle">${s.code}</text>`;
    return [...new Set(s.days.map((d) => d.month))].map((month) => `<g class="ry-due" data-k-at="${month}"><path d="${STATE_SHAPES[s.code]!.d}"/>${code}</g>`);
  });
  return svg.replace(/<\/svg>$/, `<g class="ry-marks" aria-hidden="true">${marks.join('')}</g></svg>`);
}

/** The next report due in one state: its day, the report in the table's words, and the official page the row cites. */
export interface NextDue {
  day: string;
  /** "1 April 2027". */
  date: string;
  /** The report, in the table's words, without the law it is under. */
  report: string;
  /** The official page the table's row cites. */
  link: string;
}

/** The day the site is built (YYYY-MM-DD, UTC). */
export { BUILD_DAY };

/**
 * The first day a report is due in one state on or after both the day the calendar table was put
 * together and the day the site is built, read from the table as it stands. So a table that has gone
 * stale never offers a passed day as the next one. None when the table lists no such day: nothing is
 * worked out from a law, and the page leaves the row out.
 */
export function nextDue(data: CalendarData, code: string, today: string = BUILD_DAY): NextDue | undefined {
  const from = today > data.retrieved ? today : data.retrieved;
  const next = data.events
    .filter((e) => e.kind === 'report due' && e.place === code && e.day >= from)
    .sort((a, b) => a.day.localeCompare(b.day) || a.eventId.localeCompare(b.eventId))[0];
  return next ? { day: next.day, date: formatDate(next.day), report: reportWords(next.what), link: next.link } : undefined;
}
