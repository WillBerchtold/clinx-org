import { describe, expect, it } from 'vitest';
import { NATIONAL_SOURCE, PATIENTS_FIELD, millions, nationalPatients } from '../src/lib/hc-national';

// HRSA's national totals for its Health Center Program awardees, as its national data page prints them
// (Table 3B, line 8, column d, and "Total Number of Reporting Program Awardees"). Read 16 December 2026 from
// https://data.hrsa.gov/topics/healthcenters/uds/overview/national/table?tableName=3B&year=<year>.
const HRSA: Record<number, { patients: number; awardees?: number }> = {
  2021: { patients: 30_193_278 },
  2022: { patients: 30_517_276 },
  2023: { patients: 31_277_341 },
  2024: { patients: 32_387_774 },
  2025: { patients: 32_746_392, awardees: 1356 },
};

describe('national total of health center patients', () => {
  const totals = nationalPatients();

  it('adds the total patients field of every health center in each year', () => {
    expect(PATIENTS_FIELD).toBe('T3b_L8_Cd');
    expect(totals.map((t) => t.year)).toEqual([2021, 2022, 2023, 2024, 2025]);
    expect(totals.map((t) => t.centers)).toEqual([1373, 1370, 1363, 1359, 1356]);
  });

  it("equals HRSA's published national total in every year", () => {
    expect(NATIONAL_SOURCE).toMatch(/^https:\/\/data\.hrsa\.gov\//);
    for (const t of totals) {
      expect(t.patients, String(t.year)).toBe(HRSA[t.year]!.patients);
      const awardees = HRSA[t.year]!.awardees;
      if (awardees !== undefined) expect(t.centers).toBe(awardees);
    }
  });

  it('rounds to a tenth of a million, half up', () => {
    expect(millions(32_746_392)).toBe('32.7');
    expect(millions(30_193_278)).toBe('30.2');
    expect(millions(32_350_000)).toBe('32.4');
    expect(millions(32_349_999)).toBe('32.3');
    expect(millions(999_999)).toBe('1.0');
    expect(() => millions(1.5)).toThrow();
  });
});
