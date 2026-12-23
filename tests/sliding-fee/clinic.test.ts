import { describe, expect, it } from 'vitest';
import { LONGEST, fileName, fileText, isDay, limitsDoubt, openFile, scheduleProblems, type Clinic } from '../../src/scripts/sliding-fee/clinic';

const clinic: Clinic = {
  clinic: 'River Town Health Center',
  place: 'alaska',
  classes: [
    { name: 'A', upTo: 1000n, pays: '$20 a visit' },
    { name: 'B', upTo: 1335n, pays: 'A quarter of the charge' },
    { name: 'C', upTo: 2000n, pays: 'Half of the charge' },
  ],
  above: { name: 'Full fee', pays: 'The full charge' },
  family: 'People who live together and share “income”.\nSecond line.',
  income: 'Pay before taxes.',
  guidelines: { 2025: '2025-03-01', 2026: '2026-02-15' },
  sheet: 'Policy 12, adopted by the board.',
  saved: '2026-12-23',
};
const changed = (change: (file: Record<string, unknown>) => void): string => {
  const file = JSON.parse(fileText(clinic)) as Record<string, unknown>;
  change(file);
  return JSON.stringify(file);
};
const refused = (text: string): string => {
  const opened = openFile(text);
  if (opened.kind === 'ok') throw new Error('the file was opened');
  return opened.say;
};

describe('the clinic’s file', () => {
  it('opens as it was saved, and saves the same again', () => {
    const opened = openFile(fileText(clinic));
    expect(opened).toEqual({ kind: 'ok', clinic });
    if (opened.kind === 'ok') expect(fileText(opened.clinic)).toBe(fileText(clinic));
    // An editor may put a mark at the start of the file.
    expect(openFile(`\uFEFF${fileText(clinic)}`).kind).toBe('ok');
  });
  it('is named after the clinic, with nothing a computer cannot keep', () => {
    expect(fileName('River Town Health Center')).toBe('river-town-health-center-sliding-fee-schedule.json');
    expect(fileName('')).toBe('sliding-fee-schedule.json');
    expect(fileName('../../Clínica / <Sol>')).toBe('clinica-sol-sliding-fee-schedule.json');
    expect(fileName('診療所')).toBe('sliding-fee-schedule.json');
    expect(fileName('a'.repeat(200)).length).toBeLessThan(120);
    // Two schedules of one clinic keep two files, also when only the end of a long name tells them apart.
    const long = 'River Town Community Health Center of the Lower Valley';
    expect(fileName(`${long}, dental`)).not.toBe(fileName(`${long}, medical`));
  });
  it('says it holds no patient information, and holds none', () => {
    expect(Object.keys(JSON.parse(fileText(clinic)) as object)).toEqual(['kind', 'version', 'note', 'clinic', 'place', 'classes', 'above', 'family', 'income', 'guidelines', 'sheet', 'saved']);
  });
});

describe('a file that is not a whole schedule', () => {
  it('is refused as not ours', () => {
    for (const text of ['', 'hello', '{}', '[]', 'null', '7', '{"kind":"something-else"}', '<html></html>', 'PK\u0003\u0004']) expect(openFile(text), text).toEqual({ kind: 'bad', foreign: true, say: expect.stringMatching(/^This is not a schedule saved by this page\./) as string });
    expect(openFile(fileText(clinic).slice(0, 300))).not.toHaveProperty('foreign');
  });
  it('is refused as damaged, with what is wrong and that nothing was taken', () => {
    const whole = fileText(clinic);
    expect(refused(whole.slice(0, whole.length / 2))).toContain('part of it is missing');
    const cases: [string, (file: Record<string, unknown>) => void][] = [
      ['which version', (f) => delete f.version],
      ['which guidelines', (f) => (f.place = 'guam')],
      ['1 to 10 classes', (f) => (f.classes = [])],
      ['1 to 10 classes', (f) => (f.classes = Array.from({ length: 11 }, () => ({})))],
      ['class 2 is not whole', (f) => delete (f.classes as Record<string, unknown>[])[1]!.pays],
      ['class 2 has a wrong limit', (f) => ((f.classes as Record<string, unknown>[])[1]!.upToPercent = '90')],
      ['class 1 has a wrong limit', (f) => ((f.classes as Record<string, unknown>[])[0]!.upToPercent = '-100')],
      ['class 1 is not whole', (f) => ((f.classes as Record<string, unknown>[])[0]!.upToPercent = 100)],
      ['class 3 has a wrong name', (f) => ((f.classes as Record<string, unknown>[])[2]!.name = ' a ')],
      ['the class above the last limit', (f) => delete f.above],
      ['the class above the last limit has a wrong name', (f) => (f.above = { name: '', pays: '' })],
      ['“sheet”', (f) => (f.sheet = 'x'.repeat(LONGEST.sheet + 1))],
      ['“income”', (f) => (f.income = 5)],
      ['days for the guidelines', (f) => delete f.guidelines],
      ['not a date', (f) => (f.guidelines = { 2026: '2026-02-30' })],
      ['not a date', (f) => (f.guidelines = { soon: '2026-02-20' })],
      ['the day it was saved', (f) => (f.saved = 'today')],
    ];
    for (const [what, change] of cases) {
      const say = refused(changed(change));
      expect(say).toContain(what);
      expect(say).toContain('Nothing was taken from it.');
    }
  });
  it('is refused when a later version of the page saved it', () => {
    expect(refused(changed((f) => (f.version = 2)))).toContain('newer copy of this page');
  });
  it('takes no notice of parts it does not know', () => {
    const opened = openFile(changed((f) => (f.patient = 'Someone')));
    expect(opened.kind).toBe('ok');
    if (opened.kind === 'ok') expect(fileText(opened.clinic)).not.toContain('Someone');
  });
});

describe('limits that look like a slip', () => {
  const doubt = (...limits: number[]): string | null => limitsDoubt(limits.map((n) => ({ upTo: BigInt(Math.round(n * 10)) })));
  const ENDING = 'The federal rule for health centers sets limits at 100% and 200%. A clinic outside that rule may use others. Check this schedule against your policy.';
  it('are named when no class ends at 100%, or the last one does not end at 200%', () => {
    expect(doubt(10, 125, 150, 200)).toBe(`No class ends at 100%. ${ENDING}`);
    expect(doubt(100, 125, 150, 175)).toBe(`The last class ends at 175%. ${ENDING}`);
    expect(doubt(100, 200, 400)).toBe(`The last class ends at 400%. ${ENDING}`);
    // Where a class starts typed for where it ends, dollars a visit typed for percents, and parts of one for percents.
    expect(doubt(101, 126, 151, 201)).toBe(`No class ends at 100%. The last class ends at 201%. ${ENDING}`);
    expect(doubt(20, 30, 40, 60)).toBe(`No class ends at 100%. The last class ends at 60%. ${ENDING}`);
    expect(doubt(1, 1.2, 2)).toBe(`No class ends at 100%. The last class ends at 2%. ${ENDING}`);
  });
  it('are not named for a schedule with both limits, however many classes stand between or below them', () => {
    for (const limits of [[100, 200], [100, 125, 150, 200], [100, 133.5, 166.5, 200], [50, 100, 200]]) expect(doubt(...limits), limits.join()).toBeNull();
  });
});

describe('the rules of a schedule', () => {
  it('are a name for each class and limits that rise', () => {
    expect(scheduleProblems([{ name: 'A', upTo: '100', pays: '' }], { name: 'Full' })).toEqual([]);
    const problems = scheduleProblems([{ name: '', upTo: '100', pays: '' }, { name: 'B', upTo: '100', pays: '' }, { name: 'b', upTo: '', pays: '' }], { name: '' });
    expect(problems.map((p) => [p.at, p.part])).toEqual([[0, 'name'], [1, 'upTo'], [2, 'name'], [2, 'upTo'], [3, 'name']]);
    expect(problems[1]!.say).toBe('Type more than 100, where the class before it ends.');
  });
  it('know a day of the calendar', () => {
    expect(isDay('2028-02-29')).toBe(true);
    for (const text of ['2026-02-29', '2026-13-01', '1 March 2026', '2026-3-1', '']) expect(isDay(text), text).toBe(false);
  });
});
