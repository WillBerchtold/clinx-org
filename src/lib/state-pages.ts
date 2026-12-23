/**
 * Every page the site has for one state, across its sections, so each state page can link to the others.
 * The list is read from the same data that builds the pages: a state gets a link only where its page is built.
 */
import { billsPath, getBills, statesWithBills } from './bills';
import { calendarPath, getCalendar, placesWithEvents } from './calendar';
import { areaPath, getIndex as getAreasIndex } from './hc-areas';
import { grantsStatePath } from './hc-grants';
import { listByState, statePath as recordsStatePath } from './hc-records';
import { ruleStatus, statePagePath } from './hc-work-rule';
import { getLaws, lawsOf, lawsPath } from './laws';
import { MINNESOTA_PAGES } from './minnesota-pages';
import { OHIO_PAGES } from './ohio-pages';
import { STATE_REGISTRY } from './states';

export interface StatePage {
  href: string;
  label: string;
}

/**
 * The title of a state's 340B report page in the Scorecard: "Minnesota 340B hospital report". The page's
 * title and its heading both start with it, and every state added to the Scorecard is given it by its page's layout.
 */
export function stateReportTitle(name: string): string {
  return `${name} 340B hospital report`;
}

/** A state's pages, in the order of the main menu: the 340B section first, then health centers. */
export function statePages(code: string): StatePage[] {
  const entry = STATE_REGISTRY[code];
  const pages: (StatePage | false)[] = [
    entry?.status === 'live' && !!entry.href && { href: entry.href, label: '340B hospital report' },
    ...(code === 'OH' ? OHIO_PAGES.map((p) => ({ href: p.href, label: p.label })) : []),
    ...(code === 'MN' ? MINNESOTA_PAGES.map((p) => ({ href: p.href, label: p.label })) : []),
    lawsOf(getLaws(), code).length > 0 && { href: lawsPath(code), label: '340B laws' },
    statesWithBills(getBills()).some((s) => s.code === code) && { href: billsPath(code), label: '340B bills' },
    placesWithEvents(getCalendar()).includes(code) && { href: calendarPath(code), label: '340B calendar' },
    listByState().some((g) => g.code === code) && { href: recordsStatePath(code), label: 'Health center records' },
    // Every place in the records has a grants page.
    listByState().some((g) => g.code === code) && { href: grantsStatePath(code), label: 'Health center grants' },
    getAreasIndex().states.includes(code) && { href: areaPath(code), label: 'Shortage areas' },
    ruleStatus().states.some((s) => s.state === code) && { href: statePagePath(code), label: 'Medicaid’s work rule' },
  ];
  return pages.filter((p): p is StatePage => p !== false);
}
