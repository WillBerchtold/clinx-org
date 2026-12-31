// The makers and approved plans in the rebate pilot page's table of drugs, against the table Rebate Cash reads.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HRSA_PILOT, OTHER_MAKERS, PILOT_STATUS, SELECTED_DRUGS, drugPlan } from '../src/lib/pilot';
import { getNotices, PILOT_NOTICE } from '../src/lib/notices';

const names = SELECTED_DRUGS.flatMap((g) => g.drugs.map((d) => d.name));

describe('the maker and plan beside each drug', () => {
  it('says yes for the 18 drugs in a plan, each with the maker whose plan it is', () => {
    const yes = names.filter((name) => drugPlan(name).approved);
    expect(yes).toHaveLength(18);
    for (const plan of PILOT_STATUS.plans) for (const name of plan.drugs) expect(drugPlan(name), name).toMatchObject({ maker: plan.maker, approved: true });
    expect(drugPlan('Otezla')).toEqual({ maker: 'Amgen', approved: true, including: 'Otezla XR' });
  });

  it('names the maker of each of the other seven, and says it has no plan', () => {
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

describe('the plans beside HRSA’s page', () => {
  // The rows of HRSA's table of approved plans, copied from the page saved on 31 December 2026: drugs, mailbox and files.
  const FILES = 'https://www.hrsa.gov/sites/default/files/hrsa/opa/';
  const POLICY = '-340b-rebate-model-pilot-program-policy.pdf';
  const hrsa: Record<string, [drugs: string, contact: string, files: string[]]> = {
    AbbVie: ['IMBRUVICA, LINZESS, VRAYLAR', '340BRebateModel@abbvie.com', [`imbruvica-abbvie${POLICY}`, `linzess-abbvie${POLICY}`, `vraylar-abbvie${POLICY}`]],
    Amgen: ['ENBREL, OTEZLA, OTEZLA XR', '340BRelations@amgen.com', [`amgen${POLICY}`]],
    Astellas: ['XTANDI', 'PHSInquiries-sm@astellas.com', [`astellas${POLICY}`]],
    AstraZeneca: ['FARXIGA', '340B@astrazeneca.com', [`astrazeneca${POLICY}`]],
    'Boehringer Ingelheim': ['JARDIANCE, OFEV, TRADJENTA', '340brebatemodel.rdg@boehringer-ingelheim.com', [`boehringer-ingleheim${POLICY}`]],
    'Bristol Myers Squibb': ['ELIQUIS, POMALYST', 'BMSRebateModel@bms.com', [`bms${POLICY}`]],
    GSK: ['BREO ELLIPTA, TRELEGY ELLIPTA', 'US.340B@gsk.com', [`gsk${POLICY}`]],
    Merck: ['JANUVIA, JANUMET, JANUMET XR', '340Brebate@merck.com', [`merck${POLICY}`]],
    Pfizer: ['IBRANCE', 'Pfizer340BRebates@pfizer.com', [`pfizer${POLICY}`]],
    Teva: ['AUSTEDO, AUSTEDO XR', 'Teva340B@tevapharm.com', ['teva-340b-rebate-model-public-plan.pdf']],
  };

  it('have the same makers, drugs, mailboxes and files', () => {
    const ours = PILOT_STATUS.plans.map((p) => [p.maker, [[...p.drugs, ...(p.including ? [p.including.form] : [])].join(', ').toUpperCase(), p.contact, p.files.map((f) => f.href.replace(FILES, ''))]]);
    expect(Object.fromEntries(ours)).toEqual(hrsa);
  });

  it('start on the day the notice sets', () => {
    expect(HRSA_PILOT.starts).toBe(getNotices().notices.find((n) => n.noticeId === PILOT_NOTICE)?.effective);
  });

  it('show no address that the check of the built site does not know', () => {
    const list = /const PILOT_ADDRESSES = \[([^\]]*)\]/.exec(readFileSync('scripts/check-dist.mjs', 'utf8'))![1]!;
    const known = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(known.sort()).toEqual([HRSA_PILOT.mailbox, ...PILOT_STATUS.plans.map((p) => p.contact)].sort());
  });
});
