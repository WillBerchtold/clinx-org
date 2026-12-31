// The patient sections and their staff pages: every answer shows one sheet, every deadline names its
// source, links land on a sheet, and the emergency line is there where care may be urgent.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARE } from '../src/lib/patient-care';
import { DOCTOR } from '../src/lib/patient-doctor';
import { EQUIPMENT } from '../src/lib/patient-equipment';
import { DOORS, FRONT_NOT_COVERED } from '../src/lib/patient-front';
import { INSURER } from '../src/lib/patient-insurer';
import { PLAN_RULES } from '../src/lib/patient-rules';
import { AXES, MOST_CHOICES, positions, type Rule, type Section } from '../src/lib/patient-types';

const SECTIONS: readonly Section[] = [INSURER, DOCTOR, CARE, EQUIPMENT, PLAN_RULES];
/** The sections about care a person may be waiting for. */
const URGENT: readonly Section[] = [INSURER, DOCTOR, CARE, EQUIPMENT];

const source = (path: string): string => readFileSync(`src/${path}`, 'utf8');

/** Words that set a time limit: a count of hours, days or months, a time of day, or a date of the year. */
const DEADLINE = /\b\d+\s*(?:business |calendar )?(?:hours?|days?|months?)\b|\bnoon\b|\b(?:January|March|October) \d+\b/i;

/** Every combination of answers, as choice ids. */
const combinations = (section: Section): string[][] =>
  section.questions.reduce<string[][]>((all, q) => all.flatMap((picked) => q.choices.map((c) => [...picked, c.id])), [[]]);

describe.each(SECTIONS.map((s) => [s.slug, s] as const))('%s', (_slug, section) => {
  it('has exactly one sheet for every combination of answers', () => {
    expect(section.questions.length).toBeLessThanOrEqual(AXES.length);
    for (const q of section.questions) expect(q.choices.length).toBeLessThanOrEqual(MOST_CHOICES);
    for (const picked of combinations(section)) {
      expect(section.sheets.filter((s) => s.picks.join('|') === picked.join('|')).map((s) => s.id), picked.join(', ')).toHaveLength(1);
    }
    expect(section.sheets).toHaveLength(combinations(section).length);
    expect(new Set(section.sheets.map((s) => s.id)).size).toBe(section.sheets.length);
    expect(new Set(section.sheets.map((s) => positions(section, s).join(' '))).size).toBe(section.sheets.length);
  });

  it('names a source for every deadline', () => {
    const bare: string[] = [];
    const check = (where: string, words: string, rules: readonly Rule[] | undefined): void => {
      if (DEADLINE.test(words) && !(rules && rules.length > 0)) bare.push(`${where}: ${words}`);
    };
    for (const s of section.sheets) {
      check(`${s.id} clock`, `${s.clock.figure} ${s.clock.say}`, s.clock.rules);
      check(`${s.id} staff clock`, `${s.clock.figure} ${s.clock.staff}`, s.clock.rules);
      for (const f of s.facts?.lines ?? []) check(`${s.id} fact`, f.say, f.rules);
      for (const step of s.steps) check(`${s.id} step`, `${step.do} ${step.say}`, step.rules);
      for (const row of s.staff.who) check(`${s.id} who`, `${row.ask} ${row.can}`, row.rules);
    }
    expect(bare).toEqual([]);
  });

  it('says at the top which coverage it does not cover', () => {
    expect(section.notCovered).toMatch(/military, veterans’ or federal employee coverage/);
    expect(section.notCovered).toMatch(/Medicare and Medicaid/);
  });

  it('links only to sheets that are there', () => {
    const targets = new Map(SECTIONS.map((s) => [`/patients/${s.slug}/`, new Set(s.sheets.map((sheet) => sheet.id))]));
    for (const s of section.sheets) {
      for (const step of s.steps) {
        const href = step.link?.href;
        if (!href?.startsWith('/')) continue;
        const [path, anchor] = href.split('#');
        expect(targets.get(path!)?.has(anchor!), `${s.id} links to ${href}`).toBe(true);
      }
    }
  });

  it('has a patient page and a staff page, and a door to both', () => {
    for (const who of ['patients', 'for-clinics']) expect(existsSync(`src/pages/${who}/${section.slug}/index.astro`)).toBe(true);
    expect(DOORS.map((d) => d.slug)).toContain(section.slug);
  });
});

describe('the emergency line', () => {
  it('is on the patient page of every section, and at the head of both front pages', () => {
    for (const s of SECTIONS) expect(`${s.urgent.strong} ${s.urgent.rest}`, s.slug).toContain('911');
    expect(source('components/patients/PatientPage.astro')).toContain('urgent={section.urgent}');
    expect(source('components/patients/Front.astro')).toContain('In an emergency, call 911.');
    expect(FRONT_NOT_COVERED).toContain('military');
  });

  // "If an insurer says no" keeps the words its staff page was published with.
  it('is on each other staff page where care may be urgent', () => {
    for (const s of URGENT.filter((s) => s !== INSURER)) {
      expect(source(`pages/for-clinics/${s.slug}/index.astro`), s.slug).toMatch(/urgent=\{[A-Z_]+\.urgent\}/);
    }
  });
});

describe('the stylesheet', () => {
  it('knows every place an answer can have, so a sheet that is not picked is hidden', () => {
    const css = source('styles/patients.css');
    for (const axis of AXES) {
      for (let n = 1; n <= MOST_CHOICES; n++) expect(css).toContain(`.pt-page:has(#${axis}${n}:checked) .pt-sheet:not(.${axis}${n})`);
    }
  });
});
