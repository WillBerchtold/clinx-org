import { describe, expect, it } from 'vitest';
import { buildDrugViews, buildStateDrugViews, getDataset, noDrugsIn } from '../src/lib/data';

const data = getDataset();
const views = buildDrugViews(data);
const wellone = views.find((v) => v.filing.filingId === 'ri-2025-wellone')!;

describe('a schedule of drugs whose rows name no drug', () => {
  it('is found by its rows: WellOne\'s names two pharmacies and points to added pages of the PDF', () => {
    expect(wellone.noDrugs).toEqual({ names: 'Walgreens and Wellpartner', marked: 'see separate tab', lists: { firstPage: 9, lastPage: 80 } });
    expect(views.filter((v) => v.noDrugs !== null)).toEqual([wellone]);
  });

  it('is told by the cells alone, for any filer', () => {
    const [a, b] = wellone.rows;
    const drug = wellone.drug;
    expect(noDrugsIn([a!], drug, [])).toEqual({ names: 'Walgreens', marked: 'see separate tab', lists: null });
    expect(noDrugsIn([a!, { ...b!, ndcAsFiled: '00006302602' }], drug, [])).toBeNull();
    expect(noDrugsIn([{ ...a!, ndcAsFiled: '' }], drug, [])).toBeNull();
    expect(noDrugsIn([], drug, [])).toBeNull();
  });

  it('leaves those rows out of every group on the page of all filers', () => {
    const state = buildStateDrugViews(data)[0]!;
    expect(state.groups.some((g) => g.rows.some((r) => r.filingId === 'ri-2025-wellone') && g.rows.length > 1)).toBe(false);
  });

  it('dates the page of all filers by its own filings', () => {
    const state = buildStateDrugViews(data)[0]!;
    expect(state.views.map((v) => v.filing.retrievedAt.slice(0, 10)).sort().at(-1)).toBe('2026-11-11');
  });
});
