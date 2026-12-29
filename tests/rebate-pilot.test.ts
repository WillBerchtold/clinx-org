// The makers and approved plans in the rebate pilot page's table of drugs, against the table Rebate Cash reads.
import { describe, expect, it } from 'vitest';
import { PILOT_STATUS, SELECTED_DRUGS, drugPlan } from '../src/lib/pilot';

const names = SELECTED_DRUGS.flatMap((g) => g.drugs.map((d) => d.name));

describe('the maker and plan beside each drug', () => {
  it('says yes for the 18 drugs in a plan, each with the maker whose plan it is', () => {
    const yes = names.filter((name) => drugPlan(name).approved);
    expect(yes).toHaveLength(18);
    for (const plan of PILOT_STATUS.plans) for (const name of plan.drugs) expect(drugPlan(name), name).toMatchObject({ maker: plan.maker, approved: true });
    expect(drugPlan('Otezla')).toEqual({ maker: 'Amgen', approved: true, including: 'Otezla XR' });
  });

  it('names no maker it has no source for, and says no plan for the other seven', () => {
    const none = names.filter((name) => !drugPlan(name).approved);
    expect(none).toHaveLength(7);
    expect(none.filter((name) => drugPlan(name).maker !== null)).toEqual(['Calquence']);
    for (const { drug } of PILOT_STATUS.leftOut) expect(names).toContain(drug);
  });
});
