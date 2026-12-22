import { describe, expect, it } from 'vitest';
import { parseEvents, type CalendarData, type CalendarEvent, type EventKind } from '../src/lib/calendar';
import { BUILD_DAY, nextDue, reportWords, reportYear, reportYearMapSvg } from '../src/lib/report-year';
import { lastDay, reportingLaws } from '../src/lib/reporting-laws';

const modules = import.meta.glob('../src/data/bills/340b-events.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const real = parseEvents(Object.values(modules)[0]!);

let n = 0;
const event = (day: string, place: string, what: string, kind: EventKind = 'report due'): CalendarEvent => ({
  eventId: `t-${n++}`,
  day,
  time: '',
  place,
  kind,
  billId: '',
  bill: '',
  noticeId: '',
  what,
  body: '',
  where: '',
  link: `https://example.org/${place.toLowerCase()}`,
  source: '',
});
const table = (retrieved: string, events: CalendarEvent[]): CalendarData => ({ retrieved, kindNotes: new Map(), events });

describe('the words of a report', () => {
  it('drops the law it is under and keeps a sentence after it', () => {
    expect(reportWords("Each participating hospital's yearly report to the Green Mountain Care Board, under 18 V.S.A. 9406")).toBe(
      "Each participating hospital's yearly report to the Green Mountain Care Board",
    );
    expect(reportWords("Each 340B covered entity's yearly report to the General Assembly, under the Patient Access to Pharmacy Protection Act (HB 2371). Some kinds of entity report from 2029")).toBe(
      "Each 340B covered entity's yearly report to the General Assembly. Some kinds of entity report from 2029",
    );
    // A citation's own full stops do not start a sentence.
    expect(reportWords('A report, under 18 V.S.A. 9406. The board posts it.')).toBe('A report. The board posts it');
    expect(reportWords('A report with no law named')).toBe('A report with no law named');
  });
});

describe('the twelve months of reports', () => {
  const data = table('2026-12-04', [
    event('2026-12-01', 'VA', 'Before the table was made, under a law'),
    event('2026-12-04', 'OH', 'On the day the table was made, under a law'),
    event('2027-04-01', 'RI', 'Rhode Island, under a law'),
    event('2027-04-01', 'MN', 'Minnesota first, under a law'),
    event('2027-11-15', 'MN', 'Minnesota second, under a law'),
    event('2027-11-30', 'HI', 'The last day of the twelfth month, under a law'),
    event('2027-12-01', 'IL', 'The first day of the thirteenth month, under a law'),
    event('2027-02-01', 'VT', 'A hearing, not a report', 'hearing'),
    event('2027-03-01', 'US', 'Congress, under a law'),
  ]);
  const year = reportYear(data);

  it('runs from the table’s own day to the end of the twelfth month, and keeps only report due days of states in it', () => {
    expect(year.from).toBe('2026-12-04');
    expect(year.to).toBe('2027-11-30');
    expect(year.months.map((m) => m.month)).toEqual(['2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08', '2027-09', '2027-10', '2027-11']);
    expect(year.states.map((s) => s.code)).toEqual(['OH', 'MN', 'RI', 'HI']);
    expect(year.states.flatMap((s) => s.days.map((d) => d.day)).sort()).toEqual(['2026-12-04', '2027-04-01', '2027-04-01', '2027-11-15', '2027-11-30']);
  });

  it('writes each date as the site does and places it in its month', () => {
    const mn = year.states.find((s) => s.code === 'MN')!;
    expect(mn.days.map((d) => [d.date, d.month, d.index, d.dayOfMonth, d.report])).toEqual([
      ['1 April 2027', '2027-04', 4, 1, 'Minnesota first'],
      ['15 November 2027', '2027-11', 11, 15, 'Minnesota second'],
    ]);
    expect(year.months[4]!.frame).toBe('Minnesota and Rhode Island, 1 April');
    expect(year.months[1]!.frame).toBe('None on the calendar');
    expect(year.months[0]!.frame).toBe('Ohio, 4 December');
    expect(year.months[0]!.year).toBe('2026');
    expect(year.months[1]!.year).toBe('2027');
    expect(year.months[2]!.year).toBe('');
  });

  it('names every state with a reporting law and no due day in the twelve months, with what its law says', () => {
    const reporting = [...new Set(reportingLaws().map((l) => l.state))];
    const shown = new Set(year.states.map((s) => s.code));
    expect(year.without.map((s) => s.code).sort()).toEqual(reporting.filter((c) => !shown.has(c)).sort());
    // A law that names a day is never said to have none, even where the calendar has no row for it.
    expect(year.without.find((s) => s.code === 'ID')!.when).toBe('before 1 April 2027');
    expect(year.without.find((s) => s.code === 'CO')!.when).toBe('no day in the act');
  });

  it('draws one lit mark for each state and month, and does not draw a code over a state whose code sits off it', () => {
    const svg = reportYearMapSvg(year, 'test');
    expect(svg.match(/class="ry-due"/g)).toHaveLength(5);
    expect(svg).toContain('data-k-at="2027-11"');
    expect(svg).not.toMatch(/ry-code[^>]*>RI</);
    expect(svg).not.toMatch(/ry-code[^>]*>HI</);
    expect(svg).toMatch(/ry-code[^>]*>OH</);
    expect(svg.endsWith('</svg>')).toBe(true);
  });
});

describe('the twelve months of the real calendar table', () => {
  it('holds the day of every reporting law that names one, for the filers and for the body that reports next', () => {
    // The two calendars a reader can subscribe to must agree: the 340B calendar and the reporting laws' due dates.
    // Compared by month and day, so a table whose year has turned still passes.
    const held = new Set(real.events.filter((e) => e.kind === 'report due').map((e) => `${e.place} ${e.day.slice(5)}`));
    for (const law of reportingLaws()) {
      for (const rule of [law.due, law.next.rule]) {
        if (rule === null || rule.kind === 'open') continue;
        const day = rule.kind === 'once' ? rule.day : `2027-${String(rule.month).padStart(2, '0')}-${String(rule.day).padStart(2, '0')}`;
        expect(held.has(`${law.state} ${lastDay(rule, day).slice(5)}`), `${law.id}: ${rule.words}`).toBe(true);
      }
    }
  });

  it('takes every date from a report due row of the table, as the table writes it', () => {
    const year = reportYear(real);
    const rows = new Map(real.events.filter((e) => e.kind === 'report due').map((e) => [`${e.place} ${e.day}`, e]));
    for (const state of year.states) {
      for (const day of state.days) {
        const row = rows.get(`${state.code} ${day.day}`);
        expect(row, `${state.code} ${day.day}`).toBeDefined();
        expect(day.what).toBe(row!.what);
        expect(day.link).toBe(row!.link);
        expect(day.day >= year.from && day.day <= year.to).toBe(true);
      }
    }
    // A first month with no row from the table's day says so from that day, not of the whole month,
    // unless the table's day is the first of the month.
    const from = year.from.endsWith('-01') ? '' : ` from ${Number(year.from.slice(8, 10))} ${year.months[0]!.label.split(' ')[0]}`;
    if (year.months[0]!.frame.startsWith('None')) expect(year.months[0]!.frame).toBe(`None on the calendar${from}`);
  });
});

describe('the next report due in one state', () => {
  it('is the first due day on or after the table\'s own date, in the table\'s words', () => {
    const data = table('2026-12-14', [
      event('2026-11-15', 'MN', 'A report already due, under Minnesota Statutes 62J.461'),
      event('2027-11-15', 'MN', 'A later report, under Minnesota Statutes 62J.461'),
      event('2027-04-01', 'MN', "Each 340B covered entity's yearly report to the Commissioner of Health, under Minnesota Statutes 62J.461"),
      event('2027-01-31', 'VT', 'Another state'),
      event('2027-02-01', 'MN', 'A hearing', 'hearing'),
    ]);
    const due = nextDue(data, 'MN', '2026-12-14')!;
    expect(due.day).toBe('2027-04-01');
    expect(due.date).toBe('1 April 2027');
    expect(due.report).toBe("Each 340B covered entity's yearly report to the Commissioner of Health");
    expect(due.link).toBe('https://example.org/mn');
  });
  it('counts a day that falls on the table\'s own date', () => {
    expect(nextDue(table('2027-04-01', [event('2027-04-01', 'RI', 'Due today')]), 'RI', '2027-04-01')?.day).toBe('2027-04-01');
  });
  it('never offers a day that has passed by the build day, however old the table', () => {
    // The table was put together on 14 December 2026; the site is built long after.
    const stale = table('2026-12-14', [
      event('2027-01-31', 'VT', 'A report now past'),
      event('2028-01-31', 'VT', 'The next report'),
      event('2027-04-01', 'RI', 'Only a past day'),
    ]);
    expect(nextDue(stale, 'VT', '2027-06-01')?.day).toBe('2028-01-31');
    expect(nextDue(stale, 'RI', '2027-06-01')).toBeUndefined();
    // A day on the build day still counts; a build day before the table's own date changes nothing.
    expect(nextDue(stale, 'RI', '2027-04-01')?.day).toBe('2027-04-01');
    expect(nextDue(stale, 'VT', '2026-01-01')?.day).toBe('2027-01-31');
  });
  it('compares with the day of the build when no day is given', () => {
    expect(BUILD_DAY).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(nextDue(table('2000-01-01', [event('2000-06-01', 'RI', 'Long past')]), 'RI')).toBeUndefined();
  });
  it('gives nothing when the table has no date for the state, and guesses none', () => {
    expect(nextDue(table('2026-12-14', []), 'RI', '2026-12-14')).toBeUndefined();
    expect(nextDue(table('2026-12-14', [event('2026-04-01', 'RI', 'Only a past day')]), 'RI', '2026-12-14')).toBeUndefined();
  });
  it('finds the next day for each state the report pages show, in the real table', () => {
    // Asked as on 14 December 2026, on a table of that day: the table keeps every due day it has had,
    // and a state may have no day ahead of today until its next one is set.
    const day = '2026-12-14';
    for (const code of ['RI', 'VT', 'OH', 'MN']) {
      const due = nextDue({ ...real, retrieved: day }, code, day);
      expect(due, code).toBeDefined();
      expect(due!.day >= day).toBe(true);
    }
  });
});

describe('freshness', () => {
  it('measures from the later of the day of the files and the build day, and flags files over 35 days old', async () => {
    const { daysBetween, measuredFrom, staleAge, STALE_AFTER_DAYS } = await import('../src/lib/freshness');
    expect(STALE_AFTER_DAYS).toBe(35);
    expect(BUILD_DAY).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(daysBetween('2026-11-16', '2026-12-21')).toBe(35);
    expect(measuredFrom('2026-11-16', '2026-12-17')).toBe('2026-12-17');
    expect(measuredFrom('2026-11-16', '2026-11-01')).toBe('2026-11-16');
    expect(staleAge('2026-11-16', '2026-12-21')).toBeNull();
    expect(staleAge('2026-11-16', '2026-12-22')).toBe(36);
    expect(staleAge('2026-11-16', '2026-11-16')).toBeNull();
  });
  it('takes the day in U.S. Eastern time: 8 p.m. on a day is still that day, in winter and in summer', async () => {
    const { easternDay } = await import('../src/lib/freshness');
    expect(easternDay(new Date('2026-12-31T01:00:00Z'))).toBe('2026-12-30');
    expect(easternDay(new Date('2026-12-31T04:59:59Z'))).toBe('2026-12-30');
    expect(easternDay(new Date('2026-12-31T05:00:00Z'))).toBe('2026-12-31');
    expect(easternDay(new Date('2027-07-02T00:00:00Z'))).toBe('2027-07-01');
    expect(easternDay(new Date('2027-07-02T04:00:00Z'))).toBe('2027-07-02');
  });
});
