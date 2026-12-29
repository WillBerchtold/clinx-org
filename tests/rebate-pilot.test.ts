// The makers and approved plans in the rebate pilot page's table of drugs, against the table Rebate Cash reads.
import { describe, expect, it } from 'vitest';
import { OTHER_MAKERS, PILOT_STATUS, SELECTED_DRUGS, drugPlan } from '../src/lib/pilot';

const names = SELECTED_DRUGS.flatMap((g) => g.drugs.map((d) => d.name));

describe('the maker and plan beside each drug', () => {
  it('says yes for the 18 drugs in a plan, each with the maker whose plan it is', () => {
    const yes = names.filter((name) => drugPlan(name).approved);
    expect(yes).toHaveLength(18);
    for (const plan of PILOT_STATUS.plans) for (const name of plan.drugs) expect(drugPlan(name), name).toMatchObject({ maker: plan.maker, approved: true });
    expect(drugPlan('Otezla')).toEqual({ maker: 'Amgen', approved: true, including: 'Otezla XR' });
  });

  it('names the maker of each of the other seven, and says no plan was found', () => {
    const none = names.filter((name) => !drugPlan(name).approved);
    expect(none).toHaveLength(7);
    expect(none.map((name) => [name.split(',')[0], drugPlan(name).maker])).toEqual([
      ['Entresto', 'Novartis'], ['NovoLog', 'Novo Nordisk'], ['Stelara', 'Janssen'], ['Xarelto', 'Janssen'],
      ['Calquence', 'AstraZeneca'], ['Ozempic', 'Novo Nordisk'], ['Xifaxan', 'Salix'],
    ]);
    // Rebate Cash counts makers from the plans alone, so none of these may stand there.
    expect(PILOT_STATUS.plans).toHaveLength(10);
    for (const { maker } of OTHER_MAKERS.makers) expect(PILOT_STATUS.plans.some((p) => (p.maker as string) === maker), maker).toBe(false);
    for (const { drug } of PILOT_STATUS.leftOut) expect(names).toContain(drug);
  });
});
