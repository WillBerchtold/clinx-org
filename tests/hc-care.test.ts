import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import { CARE_FILES, careCenters, careFile, careHeadline, careStates, careYears, changesOf, dentalThroughout, everyYear, inYear, latestCare, notInLatest, onlyLatestZero, prenatalPair, schoolsFrom, tableFiveWithheld, titleOf, unnamed, type ChangeKind } from '../src/lib/hc-care';
import { nationalPatients } from '../src/lib/hc-national';

// These tests read every report of every health center; a hosted runner needs more than the default five seconds.
vi.setConfig({ testTimeout: 60_000 });

// The second count. It shares no code with src/lib/hc-care.ts: it reads every health center's file itself, finds the
// cells by HRSA's line numbers without regard to case, and keeps each cell as it stands in the file.
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'health-centers', 'records', 'centers');
type Cell = string | null | undefined;
type Row = { key: string; year: number; dental: Cell[]; fluoride: Cell; exams: Cell; school: Cell; sites: number; box: Cell; prenatal: Cell; births: Cell; opioid: Cell; trace: Cell[]; five: Cell };
const again: Row[] = [];
for (const name of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const doc = JSON.parse(readFileSync(join(dir, name), 'utf8')) as { key: string; years: Record<string, { values: Record<string, string | null>; sites: { columns: string[]; rows: string[][] } }> };
  for (const [year, report] of Object.entries(doc.years)) {
    const cells = new Map(Object.entries(report.values).map(([id, v]) => [id.toUpperCase(), v]));
    const place = report.sites.columns.indexOf('location_setting');
    again.push({
      key: doc.key, year: Number(year),
      dental: [27, 28, 29, 30, 32, 33, 34].map((n) => cells.get(`T6A_L${n}_CB`)), fluoride: cells.get('T6A_L31_CB'), exams: cells.get('T6A_L28_CB'),
      school: cells.get('T4_L24_CA'), sites: new Set(report.sites.rows.filter((r) => r[place] === 'School').map((r) => r.slice(1).join('|'))).size,
      box: cells.get('T6B_L0_C0'), prenatal: cells.get('T6B_L6_CA'), births: cells.get('T7_L2_C0'), opioid: cells.get('TODE_L1B_CA'),
      trace: ['T5_L19_CA', 'T5_L19_CB', 'T5_L19_CC', 'T8A_L5_CA', 'T8A_L5_CB', 'T8A_L5_CC'].map((id) => cells.get(id)), five: cells.get('T5_L20_CC'),
    });
  }
}
const years = [...new Set(again.map((r) => r.year))].sort((a, b) => a - b);
const [first, last] = [years[0]!, years[years.length - 1]!];
const of = (year: number): Row[] => again.filter((r) => r.year === year);
const big = (c: Cell): boolean => Number(c) > 15;
const held = (c: Cell): boolean => c === null || c === '--';
const total = (cells: Cell[]): number => cells.filter(big).reduce((t, c) => t + Number(c), 0);
const noDental = (r: Row): boolean => [...r.dental, r.fluoride].every((c) => c === '0');
const someDental = (r: Row): boolean => r.dental.some(big);
const dentalElsewhere = (r: Row): boolean => r.trace.some((c) => held(c) || Number(c) > 0);
const hasDental = (r: Row): boolean => r.dental.some((c) => big(c) || held(c));
const reportOf = (key: string, year: number): Row | undefined => again.find((r) => r.key === key && r.year === year);
// The second figure behind a named dental change: the report of the year before the latest, or the latest dental visits
// (Table 5) or costs (Table 8A), which are the second and the fourth of the traces.
const visitsAndCosts = (r: Row): Cell[] => [r.trace[1], r.trace[3]];
const backsNone = (r: Row): boolean => reportOf(r.key, last - 1)?.dental.every((c) => c === '0') === true || visitsAndCosts(r).some((c) => /^0+(?:\.0+)?$/.test(c ?? ''));
const backsSome = (r: Row): boolean => {
  const before = reportOf(r.key, last - 1);
  return (before !== undefined && hasDental(before)) || visitsAndCosts(r).some((c) => held(c) || Number(c) > 0);
};
const pairs = (from: number, to: number): [Row, Row][] => {
  const then = new Map(of(from).map((r) => [r.key, r]));
  return of(to).flatMap((r) => (then.has(r.key) ? [[then.get(r.key)!, r] as [Row, Row]] : []));
};
const keys = (rows: [Row, Row][]): string[] => rows.map(([a]) => a.key).sort();
const listed = (kind: ChangeKind, list: 'toSome' | 'toNone'): string[] => changesOf(kind)[list].map((c) => c.center.key).sort();

describe('the yearly counts', () => {
  it('match a second count of every report', () => {
    expect(everyYear().map((y) => y.year)).toEqual(years);
    for (const y of everyYear()) {
      const rows = of(y.year);
      expect(y.all, String(y.year)).toBe(rows.length);
      const none = rows.filter(noDental).length;
      const some = rows.filter((r) => r.dental.some((c) => big(c) || held(c))).length;
      const fluoride = rows.filter((r) => !r.dental.some((c) => big(c) || held(c)) && (big(r.fluoride) || held(r.fluoride))).length;
      expect(y.dental, `dental ${y.year}`).toEqual({ centers: some, none, fluoride, blank: rows.length - some - none - fluoride, exams: total(rows.map((r) => r.exams)), small: rows.filter((r) => held(r.exams)).length });
      expect(y.schools, `schools ${y.year}`).toEqual({
        centers: rows.filter((r) => big(r.school) || held(r.school)).length, none: rows.filter((r) => r.school === '0').length, blank: rows.filter((r) => r.school === '-').length,
        patients: total(rows.map((r) => r.school)), sites: rows.reduce((t, r) => t + r.sites, 0), listing: rows.filter((r) => r.sites > 0).length,
        unlisted: rows.filter((r) => (big(r.school) || held(r.school)) && r.sites === 0).length, idle: rows.filter((r) => r.school === '0' && r.sites > 0).length,
      });
      const own = rows.filter((r) => r.box === 'False');
      expect(y.prenatal, `prenatal ${y.year}`).toEqual({
        own: own.filter((r) => big(r.prenatal) || held(r.prenatal)).length, referralOnly: rows.filter((r) => r.box === 'True').length,
        ownPatients: total(own.map((r) => r.prenatal)), delivering: rows.filter((r) => r.box === 'True' && big(r.births)).length,
      });
      expect(y.opioid, `opioid ${y.year}`).toEqual({ centers: rows.filter((r) => big(r.opioid) || held(r.opioid)).length, none: rows.filter((r) => r.opioid === '0').length, patients: total(rows.map((r) => r.opioid)) });
    }
  });
  it('count the same health centers as the national page of the section', () => {
    expect(everyYear().map((y) => [y.year, y.all])).toEqual(nationalPatients().map((t) => [t.year, t.centers]));
  });
  it('count the reports whose staff and visit table is withheld or missing', () => {
    for (const y of years) expect(tableFiveWithheld(y), String(y)).toBe(of(y).filter((r) => r.five === undefined || r.five === '---').length);
  });
});

describe('the health centers that changed', () => {
  it('are the ones a second count finds, in dental care', () => {
    const both = pairs(first, last);
    const c = changesOf('dental');
    expect([c.from, c.to, c.both]).toEqual([first, last, both.length]);
    const toNone = both.filter(([a, b]) => someDental(a) && noDental(b));
    const toSome = both.filter(([a, b]) => noDental(a) && someDental(b));
    const [cleanNone, cleanSome] = [toNone.filter(([, b]) => !dentalElsewhere(b)), toSome.filter(([a]) => !dentalElsewhere(a))];
    expect(listed('dental', 'toNone')).toEqual(keys(cleanNone.filter(([, b]) => backsNone(b))));
    expect(listed('dental', 'toSome')).toEqual(keys(cleanSome.filter(([, b]) => backsSome(b))));
    expect(c.against).toEqual({ toSome: toSome.length - cleanSome.length, toNone: toNone.length - cleanNone.length });
    expect(c.unconfirmed).toEqual({ toSome: cleanSome.filter(([, b]) => !backsSome(b)).length, toNone: cleanNone.filter(([, b]) => !backsNone(b)).length });
    expect(c.toSome.length + c.toNone.length + unnamed(c)).toBe(toSome.length + toNone.length);
    // The page says how many of the zeros behind the names have no staff, visit or cost figure beside them.
    const silent = (r: Row): boolean => r.trace.every((v) => v === undefined || v === '-' || v === '---');
    expect(c.toSome.filter((x) => !x.from.dental.checked).length).toBe(cleanSome.filter(([a, b]) => backsSome(b) && silent(a)).length);
    expect(c.toNone.filter((x) => !x.to.dental.checked).length).toBe(cleanNone.filter(([, b]) => backsNone(b) && silent(b)).length);
  });
  it('are few beside the health centers with dental patients in every year, and leave out those no longer in the file', () => {
    const every = [...new Set(again.map((r) => r.key))].filter((key) => years.every((y) => reportOf(key, y)));
    expect(dentalThroughout()).toEqual({ reporting: every.length, dental: every.filter((key) => years.every((y) => hasDental(reportOf(key, y)!))).length });
    const out = of(first).filter((r) => !reportOf(r.key, last));
    expect(notInLatest()).toEqual({ centers: out.length, dental: out.filter(hasDental).length });
    for (const kind of ['dental', 'schools'] as const) for (const x of [...changesOf(kind).toSome, ...changesOf(kind).toNone]) expect(out.some((r) => r.key === x.center.key), x.center.key).toBe(false);
  });
  it('are the ones a second count finds, in care at schools', () => {
    const both = pairs(schoolsFrom(), last);
    const c = changesOf('schools');
    expect(c.both).toBe(both.length);
    const toNone = both.filter(([a, b]) => big(a.school) && b.school === '0');
    const toSome = both.filter(([a, b]) => a.school === '0' && big(b.school));
    // Named only where the list of sites changes the same way as the patients.
    expect(listed('schools', 'toNone')).toEqual(keys(toNone.filter(([a, b]) => a.sites > 0 && b.sites === 0)));
    expect(listed('schools', 'toSome')).toEqual(keys(toSome.filter(([a, b]) => a.sites === 0 && b.sites > 0)));
    expect(c.unconfirmed).toEqual({ toSome: toSome.filter(([a, b]) => a.sites === 0 && b.sites === 0).length, toNone: toNone.filter(([a, b]) => a.sites === 0 && b.sites === 0).length });
    expect(c.against).toEqual({ toSome: toSome.filter(([a]) => a.sites > 0).length, toNone: toNone.filter(([, b]) => b.sites > 0).length });
  });
  it('have their patients added, and the small counts that keep a health center off a list', () => {
    const count = (from: number, of: (r: Row) => Cell): [number, number] => [total(pairs(from, last).map(([a]) => of(a))), total(pairs(from, last).map(([, b]) => of(b)))];
    const few = (r: Row): boolean => !someDental(r) && r.dental.some(held);
    const [dental, schools] = [changesOf('dental'), changesOf('schools')];
    // A list prints the oral exam count, or a word where another line holds patients.
    const shows = (r: Row, kind: ChangeKind): boolean => (kind === 'dental' ? r.exams === '0' && !r.dental.some((v) => big(v) || held(v)) : r.school === '0');
    for (const kind of ['dental', 'schools'] as const) {
      const c = changesOf(kind);
      expect(onlyLatestZero(kind), kind).toBe(c.toNone.filter((x) => again.filter((r) => r.key === x.center.key && r.year >= c.from && shows(r, kind)).length === 1).length);
    }
    expect([dental.patients.from, dental.patients.to]).toEqual(count(first, (r) => r.exams));
    expect([schools.patients.from, schools.patients.to]).toEqual(count(schoolsFrom(), (r) => r.school));
    expect([dental.small.toSome, dental.small.toNone]).toEqual([pairs(first, last).filter(([a, b]) => noDental(a) && few(b)).length, pairs(first, last).filter(([a, b]) => few(a) && noDental(b)).length]);
    expect([schools.small.toSome, schools.small.toNone]).toEqual([pairs(schoolsFrom(), last).filter(([a, b]) => a.school === '0' && held(b.school)).length, pairs(schoolsFrom(), last).filter(([a, b]) => held(a.school) && b.school === '0').length]);
  });
  it('are never listed on a blank, a withheld count or a missing report', () => {
    for (const kind of ['dental', 'schools'] as const) {
      const c = changesOf(kind);
      for (const x of c.toNone) expect([x.from[kind].answer, x.to[kind].answer], x.center.key).toEqual(['some', 'none']);
      for (const x of c.toSome) expect([x.from[kind].answer, x.to[kind].answer], x.center.key).toEqual(['none', 'some']);
      for (const x of [...c.toNone, ...c.toSome]) expect(x.zeros, x.center.key).toBe(again.filter((r) => r.key === x.center.key && r.year >= c.from && (kind === 'dental' ? noDental(r) : r.school === '0')).length);
    }
  });
});

describe('prenatal care by referral', () => {
  it('matches a second count of the box', () => {
    const both = pairs(first, last);
    const n = (a: string, b: string): number => both.filter(([x, y]) => x.box === a && y.box === b).length;
    const flips = pairs(first, last).filter(([a]) => {
      const mine = again.filter((r) => r.key === a.key).sort((x, y) => x.year - y.year);
      return mine.filter((r, i) => i > 0 && r.box !== mine[i - 1]!.box).length > 1;
    }).length;
    expect(prenatalPair()).toEqual({ both: both.length, ownTwice: n('False', 'False'), referralTwice: n('True', 'True'), toReferral: n('False', 'True'), toOwn: n('True', 'False'), backAndForth: flips });
  });
});

describe('what the page takes as given', () => {
  it('holds in the files', () => {
    const h = careHeadline();
    expect([h.from.year, h.schools.year, h.to.year]).toEqual([careYears().from, schoolsFrom(), careYears().to]);
  });
  it('has the school line under a new title from its second year, and the opioid question in new words in each year since 2023', () => {
    expect(titleOf('schools', first)).not.toBe(titleOf('schools', last));
    expect(new Set(years.slice(1).map((y) => titleOf('schools', y))).size).toBe(1);
    const asked = years.map((y) => `${titleOf('opioidProviders', y)} ${titleOf('opioid', y)}`);
    expect(asked.map((t) => /DATA waiver/.test(t))).toEqual([true, true, false, false, false]);
    expect(asked.map((t, i) => i > 1 && t !== asked[i - 1])).toEqual([false, false, true, true, true]);
  });
});

describe('the states and the list', () => {
  it('add up to the country, year by year', () => {
    for (const [i, y] of everyYear().entries()) {
      const sum = (pick: (s: (typeof y)) => number): number => careStates().reduce((t, s) => t + pick(s.years[i]!), 0);
      expect([sum((s) => s.all), sum((s) => s.dental.centers), sum((s) => s.schools.patients), sum((s) => s.prenatal.referralOnly), sum((s) => s.opioid.patients)], String(y.year)).toEqual([y.all, y.dental.centers, y.schools.patients, y.prenatal.referralOnly, y.opioid.patients]);
    }
  });
  it('hold every health center of the latest year once', () => {
    const list = latestCare();
    expect(list.map((c) => c.center.key).sort()).toEqual(of(last).map((r) => r.key).sort());
    expect(careCenters().length).toBe(new Set(again.map((r) => r.key)).size);
    expect(list.every((c) => inYear(c.center, last) === c.now)).toBe(true);
  });
});

describe('the downloads', () => {
  it('hold every report, the counts the page shows and the lists of changes', () => {
    expect(CARE_FILES.map((f) => f.name)).toEqual(['centers.csv', 'years.csv', 'states.csv', 'changes.csv']);
    const rows = parseCsv(careFile('centers.csv'));
    expect(rows.length).toBe(again.length);
    expect(rows.filter((r) => r['year'] === String(last) && r['prenatal_by_referral_only'] === 'Yes').length).toBe(of(last).filter((r) => r.box === 'True').length);
    expect(parseCsv(careFile('years.csv')).length).toBe(years.length);
    expect(parseCsv(careFile('states.csv')).length).toBe(careStates().length * years.length);
    const [dental, schools] = [changesOf('dental'), changesOf('schools')];
    expect(parseCsv(careFile('changes.csv')).length).toBe(dental.toSome.length + dental.toNone.length + schools.toSome.length + schools.toNone.length);
  });
  it('never print a count of 1 to 15', () => {
    for (const r of parseCsv(careFile('centers.csv'))) {
      for (const k of ['oral_exam_patients', 'school_site_patients', 'prenatal_patients_own_and_referred', 'opioid_medication_patients']) expect(r[k], `${r['health_center']} ${r['year']} ${k}`).toMatch(/^(?:-|0|withheld \(1 to 15\)|1[6-9]|[2-9]\d|[1-9]\d{2,})$/);
    }
  });
});
