/**
 * The calendar's map of states, drawn from state outlines (atlas-map.ts). A state with a date on the
 * calendar is filled and leads to its calendar; a state with none is plain. The dates themselves are
 * in calendar.ts; this file only draws them.
 */
import { atlasMapSvg } from './atlas-map';
import { STATES, type MapCard } from './state-map';
import { calendarPath, isBillStep, type CalendarData } from './calendar';

function dateCounts(data: CalendarData): Map<string, number> {
  const counts = new Map<string, number>();
  for (const event of data.events) counts.set(event.place, (counts.get(event.place) ?? 0) + 1);
  return counts;
}

/** The map as inline SVG. `current` marks the state whose page the map is on. */
export function calendarAtlasSvg(data: CalendarData, id: string, options: { current?: string } = {}): string {
  const { current } = options;
  const counts = dateCounts(data);
  const filled = STATES.filter((s) => counts.has(s.code));
  return atlasMapSvg({
    id,
    title: 'States with dates on the 340B calendar',
    desc: `A map of the 50 states and the District of Columbia. On the calendar: ${[...filled].sort((a, b) => a.name.localeCompare(b.name, 'en')).map((s) => s.name).join(', ')}.`,
    tile: (s) => (counts.has(s.code) ? { tone: 'has', href: calendarPath(s.code), label: '340B calendar', current: s.code === current, card: true } : { tone: 'none' }),
  });
}

/**
 * One line for each state with dates, shown under the map while the pointer or the keyboard is on it.
 * It counts the dated steps of the state's bills, as the head of the state's page does; a session's
 * first and last day, a hearing and the day a report is due are on the calendar but are not steps.
 */
export function calendarAtlasCards(data: CalendarData): MapCard[] {
  const counts = dateCounts(data);
  const steps = new Map<string, number>();
  for (const event of data.events) if (isBillStep(event)) steps.set(event.place, (steps.get(event.place) ?? 0) + 1);
  return STATES.filter((s) => counts.has(s.code)).map((s) => {
    const n = steps.get(s.code) ?? 0;
    const note =
      n === 0
        ? 'The days its sessions start and end are on the calendar. Select the state to see them.'
        : `${n} dated ${n === 1 ? 'step' : 'steps'} of its 340B bills on the calendar. Select the state to see ${n === 1 ? 'it' : 'them'}.`;
    return { code: s.code, name: s.name, note };
  });
}
