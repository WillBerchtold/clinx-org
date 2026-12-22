/**
 * Calendar events as the rows of a kit dated list (KEvents). The same row the calendar pages have
 * always shown: the kind, the place where a page mixes places, the bill or the notice, the official
 * words, the details, and the link to the official page.
 */
import { getBills } from './bills';
import { calendarPath, calendarPlaceName, eventBillHref, eventNoticeHref, isNoticeDay, isSessionDay, kindLabel, localTime, type CalendarEvent } from './calendar';
import type { Dated } from './kit';
import { getNotices } from './notices';

export function datedEvents(events: readonly CalendarEvent[], options: { showPlace?: boolean } = {}): Dated[] {
  const titles = new Map(getBills().bills.map((b) => [b.billId, b.title]));
  const notices = new Map(getNotices().notices.map((n) => [n.noticeId, n]));
  return events.map((event) => {
    const session = isSessionDay(event);
    const notice = isNoticeDay(event) ? notices.get(event.noticeId) : undefined;
    const links: { href: string; label: string }[] = [];
    if (options.showPlace) links.push({ href: calendarPath(event.place), label: calendarPlaceName(event.place) });
    if (notice) links.push({ href: eventNoticeHref(event), label: notice.citation });
    else if (!session && event.bill !== '') links.push({ href: eventBillHref(event), label: event.bill });
    // A step of a bill carries the bill's title; a day a notice sets carries the document's title.
    const title = notice ? (event.kind === 'date set by a notice' ? notice.title : undefined) : session ? undefined : titles.get(event.billId);
    return {
      day: event.day,
      kind: kindLabel(event.kind),
      frame: session,
      links,
      ...(title ? { title } : {}),
      say: event.what,
      // A day a notice sets is named in a few words of ours.
      ours: event.kind === 'date set by a notice',
      more: [localTime(event), event.body, event.where].filter((part) => part !== ''),
      official: { href: event.link, label: session ? 'The legislature’s site' : notice ? 'Federal Register' : 'Official page' },
    };
  });
}
