/**
 * The facts the rebate pilot page needs that are not in the notices table: the drugs on the list
 * the notice points to, and the claim fields the notice allows a drug maker to ask for.
 *
 * In plain words: the 340B Rebate Model Pilot Program was opened by one notice in the Federal
 * Register (91 FR 48883, document 2026-15633). That notice says which drugs the pilot covers by
 * pointing to a list kept by the Centers for Medicare & Medicaid Services, and it prints a table of
 * the claim fields a plan may ask for. Both are copied here by hand, exactly as printed, so the
 * page can show them. If the notice or the list changes, this file is where to change them; the
 * dates on the page come from the notices table and need no change here.
 */
import { CONGRESS, isFinished, sessionsOf, stepOf, type Bill, type BillsData } from './bills';
import { ABOUT_REBATES } from './congress-bills';
import { formatDate } from './data';

/** The address of the page. */
export const PILOT_HOME = '/rebate-pilot/';

/** The list the notice names (its footnote 41) and the version of it copied below. */
export const DRUG_LIST = {
  name: 'Medicare Drug Price Negotiation Selected Drug List',
  /** The day printed on the list ("Version: 01/17/2025"). */
  version: '2025-01-17',
  url: 'https://www.cms.gov/files/zip/medicare-drug-price-negotiation-selected-drug-list.zip',
  program: 'https://www.cms.gov/priorities/medicare-prescription-drug-affordability/overview/medicare-drug-price-negotiation-program',
} as const;

export interface SelectedDrug {
  /** The brand names, as the list groups them. */
  name: string;
  /** The active ingredient, as the list names it. */
  ingredient: string;
}

/** The selected drugs by the first year their negotiated price applies, A to Z, as the list groups them. */
export const SELECTED_DRUGS: readonly { year: number; drugs: readonly SelectedDrug[] }[] = [
  {
    year: 2026,
    drugs: [
      { name: 'Eliquis', ingredient: 'apixaban' },
      { name: 'Enbrel', ingredient: 'etanercept' },
      { name: 'Entresto', ingredient: 'valsartan / sacubitrilat' },
      { name: 'Farxiga', ingredient: 'dapagliflozin' },
      { name: 'Imbruvica', ingredient: 'ibrutinib' },
      { name: 'Januvia', ingredient: 'sitagliptin' },
      { name: 'Jardiance', ingredient: 'empagliflozin' },
      { name: 'NovoLog, NovoLog FlexPen, NovoLog PenFill, Fiasp, Fiasp FlexTouch, Fiasp PenFill', ingredient: 'insulin aspart, human' },
      { name: 'Stelara', ingredient: 'ustekinumab' },
      { name: 'Xarelto', ingredient: 'rivaroxaban' },
    ],
  },
  {
    year: 2027,
    drugs: [
      { name: 'Austedo, Austedo XR', ingredient: 'deutetrabenazine' },
      { name: 'Breo Ellipta', ingredient: 'fluticasone; vilanterol' },
      { name: 'Calquence', ingredient: 'acalabrutinib' },
      { name: 'Ibrance', ingredient: 'palbociclib' },
      { name: 'Janumet, Janumet XR', ingredient: 'metformin; sitagliptin' },
      { name: 'Linzess', ingredient: 'linaclotide' },
      { name: 'Ofev', ingredient: 'nintedanib' },
      { name: 'Otezla', ingredient: 'apremilast' },
      { name: 'Ozempic, Rybelsus, Wegovy', ingredient: 'semaglutide' },
      { name: 'Pomalyst', ingredient: 'pomalidomide' },
      { name: 'Tradjenta', ingredient: 'linagliptin' },
      { name: 'Trelegy Ellipta', ingredient: 'fluticasone; umeclidinium; vilanterol' },
      { name: 'Vraylar', ingredient: 'cariprazine' },
      { name: 'Xifaxan', ingredient: 'rifaximin' },
      { name: 'Xtandi', ingredient: 'enzalutamide' },
    ],
  },
];

/** The days the notice counts, all calendar days: its sections VIII.B.1, C.3 and C.4, and the notice a plan gives before it starts. */
export const CLOCKS = {
  /** Before a plan starts, for covered entities to hear of it. */
  notice: 90,
  /** The least time from the day a drug is dispensed to send the claim data. */
  claim: 45,
  /** For the maker to pay the rebate or deny it, once the data is complete. */
  pay: 10,
  /** Before the start day, for packages dispensed and not yet replenished. */
  grace: 15,
} as const;

/**
 * Where the pilot stood on the day it was last checked, for the page of the Rebate Cash tool. It is copied by
 * hand and goes out of date: check it again when HRSA approves or ends a plan, or a court rules, and change
 * `checked` with it. HRSA's own list of approved plans could not be read (its site refused the request), so the
 * makers and drugs are as the hospitals' association, a law firm and the community health centers' association
 * give them, and the three agree.
 */
export const PILOT_STATUS = {
  checked: '2026-12-29',
  approved: '2026-10-01',
  /**
   * Each maker with an approved plan, and its drugs under the names SELECTED_DRUGS gives them. `including` is a
   * form of a drug that the plan's sources name and that list does not; it is no drug of its own in a count.
   */
  plans: [
    { maker: 'AbbVie', drugs: ['Imbruvica', 'Linzess', 'Vraylar'] },
    { maker: 'Amgen', drugs: ['Enbrel', 'Otezla'], including: { drug: 'Otezla', form: 'Otezla XR' } },
    { maker: 'Astellas', drugs: ['Xtandi'] },
    { maker: 'AstraZeneca', drugs: ['Farxiga'] },
    { maker: 'Boehringer Ingelheim', drugs: ['Jardiance', 'Ofev', 'Tradjenta'] },
    { maker: 'Bristol Myers Squibb', drugs: ['Eliquis', 'Pomalyst'] },
    { maker: 'GSK', drugs: ['Breo Ellipta', 'Trelegy Ellipta'] },
    { maker: 'Merck', drugs: ['Januvia', 'Janumet, Janumet XR'] },
    { maker: 'Pfizer', drugs: ['Ibrance'] },
    { maker: 'Teva', drugs: ['Austedo, Austedo XR'] },
  ],
  /** A drug on the list that a maker with an approved plan left out of it, as the community health centers' association says. */
  leftOut: [{ maker: 'AstraZeneca', drug: 'Calquence' }],
  /** The hospitals' case against this pilot: the federal court in Maine refused to block it, and the appeals court refused to halt it while the appeal is heard. */
  court: { refused: '2026-12-04', asked: '2026-12-18', denied: '2026-12-28' },
  sources: {
    plans: { label: 'American Hospital Association, the ten makers', href: 'https://www.aha.org/news/headline/2026-10-01-hrsa-approves-10-drug-companies-participation-340b-rebate-model-pilot-program' },
    drugs: { label: 'National Association of Community Health Centers, the drugs', href: 'https://www.nachc.org/policy-advocacy/policy-priorities/340b-drug-pricing-program/340b-rebate-model-pilot-program/' },
    court: { label: 'Georgetown University, the court papers', href: 'https://litigationtracker.law.georgetown.edu/litigation/american-hospital-association-et-al-v-kennedy-et-al-aha-ii/' },
  },
} as const;

/**
 * The makers with no approved plan found, and their drugs under the names SELECTED_DRUGS gives them. Each is the
 * "Participating Drug Company" of its row in the CMS fact sheet of its year, by its short name: Novartis Pharms Corp,
 * Janssen Pharms and Janssen Biotech, Inc., Novo Nordisk Inc, Salix Pharmaceuticals Inc.
 */
export const OTHER_MAKERS = {
  makers: [
    { maker: 'Janssen', drugs: ['Stelara', 'Xarelto'] },
    { maker: 'Novartis', drugs: ['Entresto'] },
    { maker: 'Novo Nordisk', drugs: ['NovoLog, NovoLog FlexPen, NovoLog PenFill, Fiasp, Fiasp FlexTouch, Fiasp PenFill', 'Ozempic, Rybelsus, Wegovy'] },
    { maker: 'Salix', drugs: ['Xifaxan'] },
  ],
  sources: {
    2026: 'https://www.cms.gov/files/document/fact-sheet-negotiated-prices-initial-price-applicability-year-2026.pdf',
    2027: 'https://www.cms.gov/files/document/fact-sheet-negotiated-prices-ipay-2027.pdf',
  },
} as const;

/** One drug of the list as the pilot's plans have it: its maker, whether a plan covers it, and a form of it that the plan names. */
export interface DrugPlan {
  maker: string;
  approved: boolean;
  including?: string;
}
export function drugPlan(name: string): DrugPlan {
  const plan = PILOT_STATUS.plans.find((p) => (p.drugs as readonly string[]).includes(name));
  if (plan) return { maker: plan.maker, approved: true, ...('including' in plan && plan.including.drug === name ? { including: plan.including.form } : {}) };
  const maker = PILOT_STATUS.leftOut.find((d) => d.drug === name)?.maker ?? OTHER_MAKERS.makers.find((m) => (m.drugs as readonly string[]).includes(name))?.maker;
  if (!maker) throw new Error(`No maker is written down for ${name}`);
  return { maker, approved: false };
}

/** Where the court case stood on the day in `checked`, for the Rebate Cash page and the file assistants read. */
export function pilotInCourt(): string {
  const { checked, court: { refused, asked, denied } } = PILOT_STATUS;
  return `The pilot is in court. Hospitals asked a federal court in Maine to block it, and the court declined on ${formatDate(refused)}. On ${formatDate(asked)} they asked the appeals court to halt it while their appeal is heard. That court declined on ${formatDate(denied)}. The appeal itself was still open on ${formatDate(checked)}, the day we checked.`;
}

/** The claim fields a plan may ask a covered entity for, as the notice's table prints them. */
export const CLAIM_FIELDS = {
  pharmacy: ['Date of Service', 'Date Prescribed', 'Rx number', 'Fill number', 'NDC-11', 'Quantity Dispensed', 'Prescriber ID', 'Service Provider ID', '340B ID', 'RX BIN', 'RX PCN'],
  medical: [
    'Date of Service',
    'Claim Line Number',
    'Claim Number',
    'Unit of Measure',
    'NDC-11',
    'Quantity',
    'Rendering Physician ID',
    'Service Provider ID',
    '340B ID',
    'Health Plan Name',
    'Health Plan ID',
    'Health Plan ID Qualifier (if available)',
  ],
} as const;

/** Where the agency says it posts approved plans and its findings. This site cannot read that page for you. */
export const HRSA_340B = 'https://www.hrsa.gov/opa';

/** The bills on rebates of one Congress that ended with it. */
export interface EndedBills {
  session: string;
  sessionEnd: string;
  /** The ones whose title names the rebate model. */
  bills: Bill[];
  /** The other ones on rebates in 340B. */
  wider: Bill[];
}

export interface RebateBills {
  /** Bills whose title names the rebate model that can still pass, or are law. */
  open: Bill[];
  /** Other bills whose sentence in the table is on rebates in 340B, the same way. */
  wider: Bill[];
  /** The bills of both sorts that ended with their Congress, by Congress. */
  ended: EndedBills[];
  /** True where bills of two Congresses stand together, so each is named with its own. */
  several: boolean;
}

/** The bills in Congress on rebates in 340B. A bill that ended is not told as one that would do something. */
export function rebateBills(data: BillsData): RebateBills {
  const inTitle = (b: Bill): boolean => /rebate model/i.test(b.title);
  const all = data.bills.filter((b) => b.place === CONGRESS && (inTitle(b) || ABOUT_REBATES.test(b.summary)));
  const over = (b: Bill): boolean => isFinished(data, b) && stepOf(b) < 5;
  const ended = sessionsOf(data, CONGRESS)
    .filter((s) => s.sessionEnd < data.retrieved)
    .map((s) => {
      const bills = all.filter((b) => b.session === s.session && over(b));
      return { session: s.session, sessionEnd: s.sessionEnd, bills: bills.filter(inTitle), wider: bills.filter((b) => !inTitle(b)) };
    })
    .filter((s) => s.bills.length + s.wider.length > 0);
  const open = all.filter((b) => !over(b));
  return { open: open.filter(inTitle), wider: open.filter((b) => !inTitle(b)), ended, several: new Set(all.map((b) => b.session)).size > 1 };
}
