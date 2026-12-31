import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import {
  CSV_COLUMNS, READ_ON, byNextDue, closeCall, dueCalendarFile, dueEvents, dueText, lastDay, namesNone, namesOne,
  nextDay, reportingLaws, reportingLawsCsv, stateList, weekendNote, whenText, type Yearly,
} from '../src/lib/reporting-laws';
import { STATE_REGISTRY } from '../src/lib/states';

// The figures of /scorecard/reporting-laws/ counted a second way: from the laws table as text, and from the laws'
// own words, and never from the flags the page counts.
const laws = reportingLaws();
type Line = Record<string, string>;
const table = parseCsv(readFileSync('src/data/dataset/state-laws.csv', 'utf8')) as Line[];
const cell = (line: Line, name: string): string => line[name] ?? '';
const tagged = table.filter((l) => /\breporting\b/.test(cell(l, 'kinds')));
const of = (id: string): Line => tagged.find((l) => cell(l, 'law_id') === id)!;
const states = (some: readonly { state: string }[]): string => [...new Set(some.map((l) => l.state))].sort().join(' ');

describe('the reporting laws, read for dates and penalties', () => {
  it('has a row for each law the table tags as reporting', () => {
    expect(tagged).toHaveLength(14);
    expect(laws.map((l) => l.id).sort()).toEqual(tagged.map((l) => cell(l, 'law_id')).sort());
    expect(new Set(tagged.map((l) => cell(l, 'state'))).size).toBe(13);
  });

  it('was read from the texts the dataset holds now; if this fails, read the law again before changing the hash', () => {
    for (const l of laws) expect([l.id, l.read.text, l.read.more]).toEqual([l.id, cell(of(l.id), 'source_sha256'), cell(of(l.id), 'more_sha256')]);
  });

  it('counts five laws that say a late report can bring a fine or the loss of a license, and nine that do not', () => {
    const inWords = laws.filter((l) => /per day|for each day|out of compliance/.test(l.late.words));
    expect(inWords.map((l) => l.id)).toEqual(laws.filter(namesOne).map((l) => l.id));
    expect(states(inWords)).toBe('CA IL IN MN WA');
    expect(laws.filter(namesNone)).toHaveLength(9);
    expect(states(laws.filter(namesNone))).toBe('CO HI ID IL ME OH RI VA VT');
  });

  it('agrees with the enforcement column of the laws table, which was filled on its own', () => {
    const late = tagged.filter((l) => /\blate\b|can lose [^.]*licen/.test(cell(l, 'enforcement'))).map((l) => cell(l, 'law_id')).sort();
    expect(late).toEqual(laws.filter(namesOne).map((l) => l.id).sort());
  });

  it('has five close calls among the nine, by the words of each row', () => {
    // An officer, an agreement, the wider code or another statute: read from the words and the note, not from the flag.
    const reached = /enforce this Act|ensure compliance with this chapter|condition of participation|a code with a general penalty|general penalty \(41-117\)|per week per violation/;
    const close = laws.filter((l) => !/per day|for each day|out of compliance/.test(l.late.words) && reached.test(`${l.late.words} ${l.late.say}`));
    expect(states(close)).toBe('CO ID IL RI VA');
    expect(close.map((l) => l.id)).toEqual(laws.filter(closeCall).map((l) => l.id));
    expect(states(laws.filter((l) => namesNone(l) && !closeCall(l)))).toBe('HI ME OH VT');
    // The two rows whose words are not in the law's saved text link the official page they were read on.
    expect(laws.filter((l) => l.late.href).map((l) => [l.state, l.late.at])).toEqual([['CO', 'C.R.S. 25.5-1-704(1)(b)'], ['ID', 'Idaho Code 41-117']]);
  });

  it('never says that nothing can follow', () => {
    for (const l of laws) expect(`${l.late.short} ${l.late.say}`, l.id).not.toMatch(/no penalty/i);
  });

  it('finds reports in the Scorecard for five of the nine', () => {
    const live = Object.entries(STATE_REGISTRY).filter(([, e]) => e.status === 'live').map(([code]) => code);
    const both = laws.filter((l) => !/per day|for each day|out of compliance/.test(l.late.words) && live.includes(l.state));
    expect(states(both)).toBe('ID ME OH RI VT');
    const group = (g: string): string => states(both.filter((l) => STATE_REGISTRY[l.state]!.group === g));
    expect([group('own-reports'), group('state-totals')]).toEqual(['OH RI VT', 'ID ME']);
  });

  it('takes a day of the year only from words that name one', () => {
    const month = /(January|February|March|April|May|June|July|August|September|October|November|December) \d+|first day of July/;
    const named = laws.filter((l) => month.test(l.due.words));
    expect(named.map((l) => l.id)).toEqual(laws.filter((l) => l.due.kind === 'yearly').map((l) => l.id));
    expect(named).toHaveLength(9);
    for (const l of laws) for (const rule of [l.due, l.next.rule]) {
      if (!rule || rule.kind === 'open') continue;
      expect(rule.before, `${l.id}: ${rule.words}`).toBe(/^before /i.test(rule.words));
      const day = rule.kind === 'once' ? rule.day : `2000-${String(rule.month).padStart(2, '0')}-${String(rule.day).padStart(2, '0')}`;
      const said = new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
      expect(rule.words.replace('the first day of July', 'July 1'), l.id).toContain(said);
    }
    expect(laws.filter((l) => l.next.rule && l.next.rule.kind !== 'open')).toHaveLength(8);
    expect(laws.filter((l) => l.next.rule)).toHaveLength(13);
  });

  it('has two laws with an end date, in their own words', () => {
    expect(laws.filter((l) => l.ends).map((l) => [l.state, l.ends!.day, /repealed on/.test(l.ends!.words)])).toEqual([['IL', '2032-07-01', true], ['VT', '2031-01-01', true]]);
  });
});

describe('the next dates', () => {
  it('are right on the day the laws were read', () => {
    expect(byNextDue(laws, READ_ON).map((l) => `${l.state} ${nextDay(l.due, READ_ON)}`.trim())).toEqual([
      'VT 2027-01-31', 'ID 2027-04-01', 'IN 2027-04-01', 'MN 2027-04-01', 'RI 2027-04-01', 'WA 2027-04-01',
      'HI 2027-07-01', 'OH 2027-07-01', 'IL 2027-08-01', 'CA', 'CO', 'IL', 'ME', 'VA',
    ]);
  });

  it('turn over the day after the last day in time', () => {
    const rule = (state: string): Yearly => laws.find((l) => l.state === state)!.due as Yearly;
    expect(nextDay(rule('MN'), '2027-04-01')).toBe('2027-04-01');
    expect(nextDay(rule('MN'), '2027-04-02')).toBe('2028-04-01');
    // "Before April 1": the last day in time is 31 March.
    expect(nextDay(rule('ID'), '2027-03-31')).toBe('2027-04-01');
    expect(nextDay(rule('ID'), '2027-04-01')).toBe('2028-04-01');
    expect(lastDay(rule('ID'), '2027-04-01')).toBe('2027-03-31');
    expect(dueText(rule('ID'), '2027-04-01')).toBe('Before 1 April 2027');
    // A rule that starts later waits for its first date; a report made once does not come back.
    expect(nextDay(rule('WA'), '2026-06-12')).toBe('2027-04-01');
    const study = laws.find((l) => l.id === 'il-2026-hb4327')!.next.rule;
    expect(nextDay(study, '2028-07-01')).toBe('2028-07-01');
    expect(nextDay(study, '2028-07-02')).toBe('');
  });

  it('puts no publisher ahead of the first filings it would report on', () => {
    for (const l of laws) if (l.due.kind === 'yearly' && l.next.rule?.kind === 'yearly') expect(nextDay(l.next.rule, READ_ON) > l.due.first, l.id).toBe(true);
    const washington = laws.find((l) => l.state === 'WA')!.next.rule!;
    expect(whenText(washington, READ_ON)).toBe('By 1 January 2028, on our reading');
    expect(whenText(washington, '2028-01-02')).toBe('By 1 January 2029');
  });

  it('says so when a last day in time is on a weekend, since no text says whether the day moves', () => {
    const noted = laws.filter((l) => weekendNote(l.due, READ_ON));
    expect(noted.map((l) => [l.id, weekendNote(l.due, READ_ON)])).toEqual([['il-2026-hb2371', '1 August 2027'], ['vt-2025-h266', '31 January 2027']].map(([id, day]) => [id, `${day} is a Sunday. The law does not say whether the day moves.`]));
    expect(new Date('2027-01-31T00:00:00Z').getUTCDay() + new Date('2027-08-01T00:00:00Z').getUTCDay()).toBe(0);
  });

  it('has only dates behind the reading day among those that have passed', () => {
    for (const l of laws) for (const p of l.passed) if (p.day) expect(lastDay(p, p.day) < READ_ON, `${l.id} ${p.day}`).toBe(true);
    expect(laws.filter((l) => l.found)).toHaveLength(12);
  });
});

describe('the files', () => {
  it('writes one row a law, with a value or a blank in every column', () => {
    const rows = parseCsv(reportingLawsCsv()) as Line[];
    expect(Object.keys(rows[0]!)).toEqual(CSV_COLUMNS.map((c) => c.key));
    expect(rows).toHaveLength(14);
    expect(rows.filter((r) => r.names_fine_or_license_loss === 'no')).toHaveLength(9);
    expect(rows.filter((r) => r.filers_next_day === '')).toHaveLength(5);
  });

  it('writes the coming dates as a calendar, on the last day in time', () => {
    const events = dueEvents(laws, READ_ON);
    expect(events).toHaveLength(9 + 8);
    expect(new Set(events.map((e) => e.eventId)).size).toBe(events.length);
    expect(events.find((e) => e.place === 'ID')!.day).toBe('2027-03-31');
    expect(events.filter((e) => e.place === 'WA').map((e) => e.day)).toEqual(['2027-04-01', '2028-01-01']);
    expect(events.filter((e) => /is a Sunday/.test(e.body)).map((e) => e.day)).toEqual(['2027-01-31', '2027-08-01']);
    expect(events.every((e) => e.day >= READ_ON && e.link.startsWith('https://'))).toBe(true);
    const text = dueCalendarFile();
    expect(text.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(text.match(/BEGIN:VEVENT/g)!.length).toBe(dueEvents().length);
  });

  it('names a state with two laws by the bill', () => {
    expect(stateList(laws.filter((l) => l.state === 'IL'), laws)).toBe('Illinois (HB 2371) and Illinois (HB 4327)');
  });
});
