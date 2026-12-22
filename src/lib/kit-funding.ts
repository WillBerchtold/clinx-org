/**
 * The funding pages' rows and words on the kit: where an opportunity stands (open, forecast, or past its
 * due date), and the rows of the tables that list it. Where it stands is worked out from two days: the day
 * of HRSA's file, which says forecast or posted, and the day the page is measured from (fromDay in
 * src/lib/hc-funding.ts), which says whether the due date is still ahead. A page always gives the day of
 * the file beside it, and never calls an opportunity closed: HRSA may have moved the date since.
 */
import { agencyNote, dayText, eventPage, flagLabels, foundByText, fromDay, kindLabel, longDayText, opportunityPath, statusLabel, type FundingData, type FundingEvent, type Opportunity, type RegisterDocument, type Stamp } from './hc-funding';
import { BUILD_DAY } from './freshness';
import type { Cell, Facets, Tag } from './kit';

/** Where an opportunity stands on a day: posted with its due date ahead, a forecast, or posted with its due date passed. */
export type Standing = 'open' | 'forecast' | 'past';

export const STANDING_TAGS: Readonly<Record<Standing, Tag>> = {
  open: { label: 'Open', tone: 'ok' },
  forecast: { label: 'Forecast', tone: 'accent' },
  past: { label: 'Due date passed', tone: 'plain' },
};
export const ESTIMATED: Tag = { label: 'Estimated', tone: 'warn' };
export const FIRM: Tag = { label: 'Firm', tone: 'ok' };

/** What Firm means, in the key of every funding page. */
export const FIRM_MEANS = 'a date the agency does not label as an estimate. The agency can still change it.';
/** What Open means on a page measured from `from`: what HRSA's file says, and the day the due date is compared with. */
export const openMeans = (from: string, data: FundingData): string =>
  `posted on Grants.gov in HRSA’s file, with a due date that had not passed on ${dayText(from)}${from > data.day ? ', the day this page was built' : ''}.`;

/** Said beside an estimated date, or a due date, that is before the day the page is measured from. */
export const DAY_PASSED = 'This day has passed';

/** The day applications are due: the notice's own when it is posted, else HRSA's estimate in the forecast. */
export function dueOf(o: Opportunity): { stamp: Stamp; estimated: boolean } | undefined {
  const firm = o.dates['application_due'];
  if (firm) return { stamp: firm, estimated: false };
  const estimate = o.dates['est_application_due'];
  return estimate ? { stamp: estimate, estimated: true } : undefined;
}

/** Where an opportunity stands, with the due date measured from `from`. A posted notice that gives no due date is open. */
export function standingOf(o: Opportunity, from: string): Standing {
  if (o.status === 'forecasted') return 'forecast';
  const due = o.dates['application_due'];
  return due && due.date < from ? 'past' : 'open';
}

/** The opportunities that stand in one place, earliest due first; one with no due date comes last. */
export function standing(data: FundingData, which: Standing, today: string = BUILD_DAY): Opportunity[] {
  const from = fromDay(data, today);
  const day = (o: Opportunity): string => dueOf(o)?.stamp.date ?? '9999-12-31';
  return data.opportunities
    .filter((o) => standingOf(o, from) === which)
    .sort((a, b) => day(a).localeCompare(day(b)) || a.title.localeCompare(b.title, 'en') || a.number.localeCompare(b.number));
}

/** Where an opportunity stands and by when, in sentences that name the day of the file. The first thing its page says. */
export function standingSentence(o: Opportunity, data: FundingData, today: string = BUILD_DAY): string {
  const from = fromDay(data, today);
  const file = dayText(data.day);
  const due = dueOf(o);
  const where = standingOf(o, from);
  if (where === 'open') {
    return due
      ? `Open in HRSA’s file of ${file}: applications are due on ${dayText(due.stamp.date)}.`
      : `Open in HRSA’s file of ${file}, which gives no due date for applications.`;
  }
  if (where === 'past') {
    return `The due date has passed: HRSA’s file of ${file} has applications due on ${dayText(due!.stamp.date)}. If HRSA has moved the date since, its Grants.gov page says so.`;
  }
  const by = !due ? 'It gives no due date for applications.' : due.stamp.date < from ? `Its estimated due date, ${dayText(due.stamp.date)}, has passed.` : `HRSA estimates that applications will be due on ${dayText(due.stamp.date)}.`;
  return `A forecast in HRSA’s file of ${file}, not yet posted there. ${by}`;
}

/**
 * The days a posted notice gives to apply: from the day it was posted to the day applications are due, as both stand in
 * the file. A forecast has none, since both of its days are estimates, and nor has a record whose days are out of order.
 */
export function daysToApply(o: Opportunity): number | undefined {
  const [posted, due] = [o.dates['notice_posted'], o.dates['application_due']];
  if (o.status !== 'posted' || !posted || !due) return undefined;
  const days = (Date.parse(`${due.date}T00:00:00Z`) - Date.parse(`${posted.date}T00:00:00Z`)) / 86_400_000;
  return days >= 0 ? days : undefined;
}
/** "30 days", "1 day". */
export const daysText = (n: number): string => `${n} ${n === 1 ? 'day' : 'days'}`;

/** A day as a number, so a table sorts by the calendar and not by the words: 2027-03-09 -> 20270309. */
export const dayValue = (iso: string): number => Number(iso.replaceAll('-', ''));

/** A date in a table: the day in words, sorted by the calendar, or the words for a date that is not given. */
export function dayCell(iso: string | undefined, none: string, more: { tag?: Tag; sub?: string } = {}): Cell {
  return iso === undefined || iso === '' ? none : { text: dayText(iso), value: dayValue(iso), ...more };
}

/** An opportunity in a row: its title, which opens its page here, then its number, a day of its own and its flags. */
function opportunityCell(o: Opportunity, note: string): Cell {
  return { text: o.title, href: opportunityPath(o.id), label: `${o.title}, ${o.number}`, sub: [o.number, note, ...flagLabels(o)].filter((s) => s !== '').join(' · ') };
}

/** The rows of the open notices, or of the ones whose due date has passed. */
export function postedRows(list: readonly Opportunity[], from: string): Record<string, Cell>[] {
  return list.map((o) => {
    const posted = o.dates['notice_posted'];
    const days = daysToApply(o);
    return {
      name: opportunityCell(o, posted ? `Posted ${dayText(posted.date)}` : ''),
      due: dayCell(dueOf(o)?.stamp.date, 'Not given', { tag: STANDING_TAGS[standingOf(o, from)], ...(days === undefined ? {} : { sub: `${daysText(days)} after posting` }) }),
    };
  });
}

/** The rows of the forecasts: both days are HRSA's estimates, and one that has passed says so. */
export function forecastRows(list: readonly Opportunity[], from: string): Record<string, Cell>[] {
  return list.map((o) => {
    const due = dueOf(o)?.stamp;
    const notice = o.dates['est_notice_posting'];
    return {
      name: opportunityCell(o, notice ? `Notice expected ${dayText(notice.date)}${notice.date < from ? ' (this day has passed)' : ''}` : ''),
      due: dayCell(due?.date, 'Not given', { tag: ESTIMATED, ...(due && due.date < from ? { sub: DAY_PASSED } : {}) }),
    };
  });
}

/** What a dated event belongs to, for the filter: each event is filed under the first that fits. */
export const EVENT_GROUPS = ['program', 'centers', 'other', 'register'] as const;
export type EventGroup = (typeof EVENT_GROUPS)[number];
const GROUP_LABELS: Readonly<Record<EventGroup, string>> = {
  program: 'Health Center Program listing',
  centers: 'Names health centers, other listings',
  other: 'Other opportunities',
  register: 'Federal Register',
};
const groupOf = (o: Opportunity | undefined): EventGroup => (!o ? 'register' : o.healthCenterProgram ? 'program' : o.namesHealthCenters ? 'centers' : 'other');

/** The filter's choices for a list of events, each with the number of rows it shows; a group with no row is left out. */
export function groupOptions(facets: readonly Facets[]): { value: EventGroup; label: string }[] {
  return EVENT_GROUPS.map((value) => ({ value, rows: facets.filter((f) => f['group'] === value).length }))
    .filter((g) => g.rows > 0)
    .map((g) => ({ value: g.value, label: `${GROUP_LABELS[g.value]} (${g.rows})` }));
}

/** The value a kind of date has in the filter: "application due" -> "application-due". */
export const kindValue = (kind: string): string => kind.replaceAll(' ', '-');

/** The rows of the dated events and what each is filed under. A row names the event, its title and the agency's own page. */
export function eventRows(events: readonly FundingEvent[], data: FundingData): { rows: Record<string, Cell>[]; facets: Facets[] } {
  const known = new Map(data.opportunities.map((o) => [o.id, o]));
  const opportunity = (e: FundingEvent): Opportunity | undefined => (e.source === 'grants.gov' ? known.get(e.sourceId) : undefined);
  return {
    rows: events.map((e) => {
      const o = opportunity(e);
      return {
        day: { text: dayText(e.day), value: dayValue(e.day), sub: `${kindLabel(e.kind)} · ${longDayText(e.day).split(' ')[0]!}`, tag: e.estimated ? ESTIMATED : FIRM },
        what: o
          ? { text: e.title, href: eventPage(e), label: `${e.title}, ${o.number}`, sub: [statusLabel(o.status), o.number, ...flagLabels(o)].join(' · ') }
          : { text: e.title, sub: [`Federal Register ${e.status.toLowerCase()}`, agencyNote(e)].filter((s) => s !== '').join('. ') },
        official: o
          ? { text: 'Grants.gov', href: e.url, label: `Grants.gov page of ${o.number}` }
          : { text: 'Federal Register', href: e.url, label: `Federal Register page of document ${e.sourceId}` },
      };
    }),
    facets: events.map((e) => ({ kind: kindValue(e.kind), group: groupOf(opportunity(e)) })),
  };
}

/** The rows of the Federal Register documents: the title opens the document there. */
export function registerRows(documents: readonly RegisterDocument[]): Record<string, Cell>[] {
  return documents.map((d) => ({
    name: { text: d.title, href: d.htmlUrl, label: `${d.title}, document ${d.documentNumber}`, sub: `${d.type} · ${d.agencyNames.join('; ')} · Document ${d.documentNumber} · ${foundByText(d.foundBy)}` },
    published: dayCell(d.publicationDate, 'Not given'),
    comments: dayCell(d.commentsCloseOn, 'No date given'),
    effective: dayCell(d.effectiveOn, 'No date given'),
  }));
}
