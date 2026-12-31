/**
 * The newest pages, as JSON for the server that answers assistants (worker/mcp), which reads JSON only:
 *
 *   /data/340b-delivery-and-payment-rules.json   /laws/delivery-and-payment/
 *   /data/340b-pharmacy-reach.json               /registry/reach/
 *   /data/hr-2290-sections.json                  /bills/119-hr-2290/
 *   /data/rebate-pilot.json                      /rebate-pilot/ and /tools/rebate-cash/
 *   /data/health-centers/years/<state>.json      the grants, insurance, care and opioid pages, one file a state
 *   /data/health-centers/years/us.json           the same four pages for the country
 *   /data/health-centers/report/changes.json     /health-centers/report-changes/
 *
 * An answer must never say more than the page. So the health center figures are not counted here: each row is a row
 * of a download that its page offers, read back from the text of that download, with its withheld counts still
 * withheld. The law figures come from the same functions as their page. Each file carries the page, the download, the
 * day of the data and the limits the page prints, in short, so that an answer can carry them too.
 */
import { ACT_CSV, ACT_PATH, actFile, actNow, listed, section, startOf, sum } from './act-2290';
import { parseCsv } from './csv';
import { formatDate } from './data';
import { CARE_LIST, CARE_PATH, careFile, careYears, schoolsFrom, titleOf } from './hc-care';
import { CELLS, GRANTS_PATH, comparedYears, dollars, grantFile, grantStates, grantsStatePath } from './hc-grants';
import { AGE_FROM, INSURANCE_PATH, insuranceFile, insuranceStatePath, insuranceStates } from './hc-insurance';
import { OPIOID_PATH, WHOSE, opioidFile, questions } from './hc-opioid';
import { recordsSource } from './hc-records';
import { READINGS, REPORT_CHANGES_DATA, REPORT_CHANGES_PATH, ageDay, betweenWords, changeRows, endedLines, hiddenBreaks, otherCounts, reportYears, searchText, tableName, tally, whereWords, type Hidden } from './hc-report-changes';
import { PILOT_NOTICE, getNotices, pilotStart } from './notices';
import { CLOCKS, DRUG_LIST, HRSA_PILOT, PILOT_HOME, PILOT_STATUS, SELECTED_DRUGS, pilotInCourt, planDrugs } from './pilot';
import { BASIS_SAYS, COURTS_READ_ON, PAIRS_CSV, PAIRS_PATH, READ_ON, STANDINGS, neitherSays, places, type PairLaw, type Place, type StateRule } from './law-pairs';
import { FEW, KINDS, LAWS_READ_ON, REACH_CSV, REACH_DAY, REACH_PATH, SAYS_LABEL, allSites, byKind, nation, reachStates, type Reach, type Sites } from './reach';

/** Where the files are served. */
export const ASSISTANT_DATA = {
  rules: '/data/340b-delivery-and-payment-rules.json',
  reach: '/data/340b-pharmacy-reach.json',
  act: '/data/hr-2290-sections.json',
  pilot: '/data/rebate-pilot.json',
  years: '/data/health-centers/years/',
  changes: `${REPORT_CHANGES_DATA}changes.json`,
} as const;
/** The name of the file for the whole country, beside those of the states. */
export const COUNTRY = 'us';
export const yearsFile = (code: string): string => `${ASSISTANT_DATA.years}${code.toLowerCase()}.json`;

type Cell = string | number | null;
type Row = Record<string, Cell>;
export interface Block {
  columns: string[];
  rows: Cell[][];
}

// ---------------------------------------------------------------------------------------------
// Delivery and payment rules

/**
 * What the page says of a court beside the tags of its table. Each line is checked against the page by
 * tests/assistant-data.test.ts, so a court's next step that changes the page changes the line too.
 */
export const COURT_NOTES: Readonly<Record<string, string>> = {
  AR: "A federal appeals court let the state's delivery rule stand in 2024.",
  LA: "A federal appeals court let the state's delivery rule stand in 2026.",
  ND: "In April 2026 a federal court barred the state from enforcing its delivery rule against AbbVie and the members of PhRMA. A drug maker's filing at the Supreme Court says that an appeals court put that order on hold on 17 August 2026. So ClinX does not list this rule as under a court order.",
  OK: 'The order of 31 October 2025 binds the attorney general. It covers AbbVie, Novartis and AstraZeneca, while their cases are open.',
  WV: 'The order of 17 December 2024 covers Novartis, AbbVie and PhRMA, a trade group of drug makers, while their cases are open. On 28 May 2026 the full appeals court decided to hear the case again, and ClinX has found no ruling from it.',
};

export interface RuleRow {
  /** A day, or the year of the session where the saved page prints no day. */
  since: string;
  since_is: string;
  /** The contracts the rule reaches, or that no start date is printed. */
  about_the_date?: string;
  ends?: string;
  ended?: true;
  court_order?: string;
  /** What the rule leaves out, in the page's sentence, where the page marks it. */
  covers_less?: string;
  laws: string[];
}
export interface RulesState {
  state: string;
  name: string;
  rules: string;
  delivery: RuleRow | null;
  payment: RuleRow | null;
  /** End dates in the text of these laws that do not end a whole rule, each with the rule it belongs to. */
  other_end_dates?: { rule: 'delivery' | 'payment'; day: string; what: string; law_id: string }[];
  hard_to_place?: { law_id: string; counted_as: string; why: string; words: string; at: string }[];
  court_note?: string;
  known?: string;
  page: string;
}
/** The page speaks as ClinX and says "we". An answer is read away from the page, so there ClinX goes by its name. */
export function inClinxsName(words: string): string {
  const named = words
    .replace(/\bOur\b|\bour\b/g, "ClinX's")
    .replace(/\b[Ww]e have\b/g, 'ClinX has')
    .replace(/\b[Ww]e do not\b/g, 'ClinX does not')
    .replace(/\bWe read\b/g, 'ClinX reads')
    .replace(/\bwe count\b/g, 'ClinX counts')
    .replace(/\b[Ww]e (could|found|saved|read)\b/g, 'ClinX $1');
  if (/\b(?:[Ww]e|us|ours)\b/.test(named)) throw new Error(`Say this in ClinX's name before an answer gives it: "${words}"`);
  return named;
}
const ruleRow = (rule: StateRule | null): RuleRow | null =>
  rule && {
    since: rule.start.day,
    since_is: BASIS_SAYS[rule.start.basis],
    ...(rule.start.sub ? { about_the_date: inClinxsName(rule.start.sub) } : {}),
    ...(rule.ends ? { ends: rule.ends } : {}),
    ...(rule.over ? { ended: true as const } : {}),
    ...(rule.court ? { court_order: rule.court } : {}),
    ...(rule.tag ? { covers_less: inClinxsName(rule.first.read.hard!.why) } : {}),
    laws: rule.laws.map((l) => l.law.lawId),
  };
const lawsOf = (p: Place): PairLaw[] => [...new Map([...(p.delivery?.laws ?? []), ...(p.payment?.laws ?? [])].map((l) => [l.law.lawId, l])).values()];

/** /data/340b-delivery-and-payment-rules.json: the table of states of /laws/delivery-and-payment/, and what the page says beside it. */
export function rulesFile() {
  const all = places();
  const known = new Map(neitherSays(all).map((n) => [n.place.code, n.say]));
  const states = all.map((p): RulesState => {
    const laws = lawsOf(p);
    const ends = laws.flatMap((l) => (l.read.ends && l.read.ends.scope !== 'rule' ? [{ rule: p.payment?.laws.some((own) => own.law.lawId === l.law.lawId) ? ('payment' as const) : ('delivery' as const), day: l.read.ends.day, what: inClinxsName(l.read.ends.what), law_id: l.law.lawId }] : []));
    const hard = laws.flatMap((l) => {
      const h = l.read.hard ?? l.read.court;
      return h ? [{ law_id: l.law.lawId, counted_as: h.placed, why: inClinxsName(h.why), words: h.words, at: h.at }] : [];
    });
    return {
      state: p.code,
      name: p.name,
      rules: STANDINGS[p.standing].toLowerCase(),
      delivery: ruleRow(p.delivery),
      payment: ruleRow(p.payment),
      ...(ends.length > 0 ? { other_end_dates: ends } : {}),
      ...(hard.length > 0 ? { hard_to_place: hard } : {}),
      ...(COURT_NOTES[p.code] ? { court_note: COURT_NOTES[p.code]! } : {}),
      ...(known.has(p.code) ? { known: inClinxsName(known.get(p.code)!) } : {}),
      page: p.href || PAIRS_PATH,
    };
  });
  return {
    about: 'Two kinds of state 340B rule, for the 50 states and the District of Columbia. A delivery rule says that a drug maker may not deny or restrict 340B drugs going to a pharmacy under contract with a hospital or clinic. A payment rule says that an insurer, a pharmacy benefit manager or both may not pay a pharmacy less or treat it differently because of 340B. In some states the payment rule binds only the pharmacy benefit manager.',
    read_on: READ_ON,
    courts_read_on: COURTS_READ_ON,
    page: PAIRS_PATH,
    file: PAIRS_CSV,
    limits: [
      '"Neither listed" means that ClinX\'s laws table holds neither rule. It does not mean that the state has none: a general law on pharmacy payment can also reach a 340B pharmacy.',
      'The date is that of the first law with the rule. Many payment rules reach only contracts made or renewed from a certain day.',
      `The court orders here are as of ${formatDate(COURTS_READ_ON)} and cover those who sued. A court can rule after that day.`,
      'The rows say what the laws say. They do not show whether anyone enforces a rule, or what any plan pays.',
      'This is a reading of the laws, not legal advice.',
    ],
    states,
  };
}

// ---------------------------------------------------------------------------------------------
// Where contract pharmacies are

const bandsOf = (r: Reach) => ({
  arrangements: r.all.n,
  same_zip_area: r.all.zip,
  elsewhere_in_state: r.all.elsewhere,
  state_next_door: r.all.next,
  farther: r.all.far,
  insurer_owned: r.insurer.n,
  insurer_owned_in_state: r.insurer.inside,
});
const sitesOf = (s: Sites) => ({ sites: s.n, sites_one_in_state: s.inside, sites_one_in_zip_area: s.near, sites_none_in_state: s.onlyOut });

/** /data/340b-pharmacy-reach.json: the counts of /registry/reach/ for the country, each kind of site and each state. */
export function reachFile() {
  return {
    about: 'How far 340B contract pharmacies are from the hospitals and clinics that use them. An arrangement is one site’s contract with one pharmacy, as registered with HRSA. The names are those of the columns of the CSV file.',
    day: REACH_DAY,
    laws_read_on: LAWS_READ_ON,
    page: REACH_PATH,
    file: REACH_CSV,
    few: FEW,
    what_the_counts_are: {
      arrangements: 'Arrangements in force that day: one site, one contract pharmacy. A site is one 340B ID, so one organization can be many sites.',
      same_zip_area: 'Those whose pharmacy has the same first three ZIP code digits as the site, in the same state.',
      elsewhere_in_state: 'Those with a pharmacy elsewhere in the state.',
      state_next_door: 'Those whose pharmacy is over the border, in a neighboring state.',
      farther: 'Those with a pharmacy in any other state.',
      insurer_owned: 'Those with a mail, specialty or other pharmacy that an insurer or its parent company owns, matched by name or address line.',
      sites_one_in_state: 'Sites with at least one contract pharmacy in their own state.',
      sites_one_in_zip_area: 'Sites with at least one in their own ZIP code area, by the first three digits.',
      sites_none_in_state: 'Sites with contract pharmacies in other states only. Such a site may still have its own pharmacy in the building, which is not counted.',
    },
    limits: [
      `The count was made for ${formatDate(REACH_DAY)} and does not update by itself.`,
      'A registered contract may fill thousands of prescriptions or none. The registry has no prescriptions and no dollars.',
      'The registry gives one listed address for each pharmacy. It does not say where a drug was filled or sent, where the patients live or how many miles they travel.',
      'It does not say why a site chose a pharmacy, or whether a contract follows a state’s law or a drug maker’s rules.',
      'An owner is matched by name or address line, and one can be missed.',
    ],
    country: { ...bandsOf(nation()), ...sitesOf(allSites()) },
    by_kind: KINDS.map((kind, i) => ({ kind, ...bandsOf(byKind(i)) })),
    states: reachStates().map((s) => ({
      state: s.code,
      name: s.name,
      ...bandsOf(s),
      ...sitesOf(s.sites),
      ...(s.borders ? {} : { no_state_next_door: true }),
      law_on_place: s.law && { law_id: s.law.id, says: SAYS_LABEL[s.law.says], words: s.law.words, at: s.law.at, ...(s.law.note ? { note: inClinxsName(s.law.note) } : {}) },
    })),
  };
}

// ---------------------------------------------------------------------------------------------
// H.R. 2290

/** /data/hr-2290-sections.json: the table of /bills/119-hr-2290/ and where the bill stands. */
export function actSections() {
  const act = actFile();
  const now = actNow(act);
  // The amounts of earlier laws that section 401 takes the place of, and the months they were for.
  const { fund, corps } = act.earlier;
  const month = (day: string): string => formatDate(day).replace(/^\d+ /, '');
  const replaced = `${month(fund[0]!.from)} to ${month(fund.at(-1)!.through)}`;
  return {
    about: `What ${act.bill.division} of ${act.bill.number}, the ${act.bill.act}, says for clinics that use 340B and for federally funded health centers. The bill itself is named for a memorial. What a section does and whom it reaches are in ClinX’s words; "words" are the section’s own.`,
    bill_id: act.bill.id,
    checked: act.state.checked,
    page: ACT_PATH,
    file: ACT_CSV,
    text: { label: act.text.label, date: act.text.date, url: act.text.url },
    // Of the day in `checked`: the file does not follow the bill by itself.
    is_law_when_checked: now.law,
    stands: [now.stands, now.later, now.old, now.ahead].filter(Boolean).join(' '),
    start_dates: now.counted,
    limits: [
      ...(now.law || now.ahead ? [] : [`On ${now.checked} this was a bill, not a law. Say what a part would do, not what it does.`]),
      'Only the parts that reach a 340B clinic or a health center are here. The act has other sections.',
      `In section 401, each amount to ${formatDate(section('401(a)', act).money![0]!.through)} takes the place of what earlier laws gave for ${replaced}, and is not added to it: ${dollars(sum(fund))} for health centers and ${dollars(sum(corps))} for the corps. The money in section 405 is new.`,
      'The amounts are for the whole country. The act does not divide them among health centers.',
      "Section 113(b) covers two kinds of pharmacy, and both definitions leave out pharmacies of clinics, hospitals, governments and not-for-profit groups. So a clinic's own pharmacy may be outside the 340B ceiling.",
      `Some words are not in ${act.bill.division} at all: ${listed(act.text.absent)}.`,
      'ClinX does not say what any clinic would gain or lose. This is not legal advice.',
    ],
    sections: act.sections.map((s) => {
      const start = startOf(s, act);
      return {
        section: s.section,
        topic: s.topic,
        what_it_does: s.does,
        who_it_reaches: s.who,
        starts: start.text,
        ...(start.sub ? { about_the_start: start.sub } : {}),
        ...(s.money ? { amounts: s.money.map((m) => ({ dollars: m.dollars, from: m.from, through: m.through })), dollars_in_all: sum(s.money) } : {}),
        words: s.quote,
      };
    }),
  };
}

// ---------------------------------------------------------------------------------------------
// The 340B rebate pilot

/** /data/rebate-pilot.json: what /rebate-pilot/ and the pilot part of /tools/rebate-cash/ say, for one notice. */
export function pilotFacts() {
  const starts = pilotStart(getNotices());
  if (starts === '') throw new Error('The rebate pilot notice has no effective date in the notices table');
  const plans = PILOT_STATUS.plans.map((p) => ({ maker: p.maker, drugs: planDrugs(p), contact: p.contact, plan_files: p.files.map((f) => f.href) }));
  const planned = new Set(PILOT_STATUS.plans.flatMap((p) => p.drugs));
  const drugs = SELECTED_DRUGS.flatMap((g) => g.drugs.map((d) => ({ name: d.name, ingredient: d.ingredient, selected_for: g.year, in_an_approved_plan: planned.has(d.name) })));
  return {
    about: 'What the federal notice of the 340B rebate pilot asks of a clinic and of a drug maker, which makers have an approved plan, and where the court case stood on the day in `checked`.',
    notice_id: PILOT_NOTICE,
    checked: PILOT_STATUS.checked,
    page: PILOT_HOME,
    cash_page: '/tools/rebate-cash/',
    starts,
    what_changes: 'For a drug in the pilot, a covered entity orders at the maker’s list price, the wholesale acquisition cost (WAC). After the drug is dispensed it sends claim data to the maker’s platform, and the maker pays back the difference between WAC and the 340B ceiling price on the day of dispense. A maker may do this only once its plan is approved, and only for the drugs on the pilot’s list.',
    calendar_days: {
      notice_before_a_plan_starts: CLOCKS.notice,
      least_time_to_send_claim_data_after_dispensing: CLOCKS.claim,
      maker_pays_or_denies_after_complete_data: CLOCKS.pay,
      grace_before_the_start_day: CLOCKS.grace,
    },
    approved_plans: { announced: PILOT_STATUS.approved, announced_source: PILOT_STATUS.sources.announced.href, makers: plans.length, drugs: planned.size, start: HRSA_PILOT.starts, data_platform: HRSA_PILOT.platform, plans, read_on: HRSA_PILOT.read, source: HRSA_PILOT.url },
    denials_to: HRSA_PILOT.mailbox,
    drug_list: { drugs: drugs.length, version: DRUG_LIST.version, source: DRUG_LIST.program, list: drugs },
    in_court: pilotInCourt(),
    court_papers: PILOT_STATUS.sources.court.href,
    limits: [
      `The court case is as ClinX found it on ${formatDate(PILOT_STATUS.checked)}, and the approved plans are as HRSA’s page listed them on ${formatDate(HRSA_PILOT.read)}. A federal court paused the first version of this pilot three days before its start, so look at HRSA’s own page before you move money: ${HRSA_PILOT.url}`,
      'A maker may make exceptions for some kinds of covered entity, so look for yours in its plan. For a denied or late rebate HRSA says to go to the maker and the platform first, then to write to the address in `denials_to`.',
      'A drug is in the pilot only while its negotiated Medicare price is in effect, only for the package codes on the list, and only where its maker has an approved plan.',
      'The notice governs. This is not legal or financial advice.',
    ],
  };
}

// ---------------------------------------------------------------------------------------------
// The health center pages with a figure for each year

/** A cell of a download: a plain number as a number, HRSA's mark for no entry in words, and everything else as it stands. */
const cell = (v: string): Cell => (v === '-' ? 'no entry' : v === '' ? null : /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(v) ? Number(v) : v);
const tableCache = new Map<string, Row[]>();
/** The rows of a download, by the name of its column. */
function rowsOf(name: string, text: () => string): Row[] {
  if (!tableCache.has(name)) tableCache.set(name, parseCsv(text()).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k === 'health_center' ? v : cell(v)]))));
  return tableCache.get(name)!;
}
const downloads = {
  grantCenters: () => rowsOf('grants/centers', () => grantFile('centers.csv')),
  grantYears: () => rowsOf('grants/years', () => grantFile('years.csv')),
  grantStates: () => rowsOf('grants/states', () => grantFile('states.csv')),
  insuranceCenters: () => rowsOf('insurance/centers', () => insuranceFile('centers.csv')),
  insuranceNation: () => rowsOf('insurance/national', () => insuranceFile('national.csv')),
  insuranceSame: () => rowsOf('insurance/same', () => insuranceFile('same-centers.csv')),
  insuranceStates: () => rowsOf('insurance/states', () => insuranceFile('states.csv')),
  insuranceChanges: () => rowsOf('insurance/changes', () => insuranceFile('state-changes.csv')),
  careCenters: () => rowsOf('care/centers', () => careFile('centers.csv')),
  careYears: () => rowsOf('care/years', () => careFile('years.csv')),
  careStates: () => rowsOf('care/states', () => careFile('states.csv')),
  opioidYears: () => rowsOf('opioid/years', () => opioidFile('years.csv')),
  opioidStates: () => rowsOf('opioid/states', () => opioidFile('states.csv')),
};
/** Some rows without some columns, each column's name written once. */
function block(rows: readonly Row[], without: readonly string[]): Block {
  const columns = rows.length === 0 ? [] : Object.keys(rows[0]!).filter((c) => !without.includes(c));
  return { columns, rows: rows.map((r) => columns.map((c) => r[c]!)) };
}
const PLACE = ['name', 'city', 'state', 'report_url'];
/** Columns of the grants downloads that these files leave out. They are on the grants pages. */
const GRANTS_LEFT_OUT = ['patients', 'base_grant_per_patient', 'all_grants_per_patient'];
const OPIOID = ['opioid_medication_centers', 'opioid_medication_none', 'opioid_medication_patients'];
const inState = (rows: readonly Row[], code: string): Row[] => rows.filter((r) => r['state'] === code);

export const TOPICS = ['grants', 'insurance', 'care', 'opioid'] as const;
export type Topic = (typeof TOPICS)[number];
interface TopicWords {
  about: string;
  page: string;
  /** Where the page offers its downloads. */
  files: string;
  /** What to know before reading a figure, in the page's order. */
  limits: string[];
  /** What a column counts, where its name does not say it. */
  what_the_columns_are?: Record<string, string>;
}

/** What each page is, and the limits it prints, in short. */
export function topicWords(): Record<Topic, TopicWords> {
  const { to } = comparedYears();
  const schools = schoolsFrom();
  return {
    grants: {
      about: `Federal health center grants each health center reported drawing in the calendar year, in whole dollars, from ${CELLS.base.table} of its report to HRSA. base_grant_1g is line 1g, covid_19_total_1q is line 1q, all_health_center_grants_1 is line 1.`,
      page: GRANTS_PATH,
      files: `${GRANTS_PATH}#files`,
      limits: [
        'These are dollars drawn during the calendar year, not dollars awarded. Money awarded in one year can be drawn in a later one.',
        'COVID-19 money was one-time, so read the base grant on its own. No amount is adjusted for inflation.',
        'The COVID-19 line kept its name, but the lines it adds up changed as programs opened and closed. Read its fall as the end of those programs together.',
        'Grants are one part of a health center’s income. A fall in them does not show that a health center is short of money.',
        'Other federal grants, such as Ryan White Part C, are not in all_health_center_grants_1. For the country they stand in other_federal_grants_5.',
        'HRSA changed the title of the capital line, so capital grants are not compared across the years.',
        '"no entry" means that the health center left the line empty. It is not a zero.',
      ],
    },
    insurance: {
      about: 'Patients by their main medical insurance at the last visit of the year, from Table 4, lines 7 to 11, of the reports to HRSA. Children are ages 0 to 17. Children on Medicare are left out, because HRSA withholds that count at many health centers.',
      page: INSURANCE_PATH,
      files: `${INSURANCE_PATH}#files`,
      limits: [
        'HRSA withholds a count of 1 to 15. It is given as withheld and is not a zero. "not shown" is a total that ClinX leaves out, and it is not a zero either.',
        `Compare adults or children from ${AGE_FROM} on. HRSA's counts suggest that health centers used another date to work out a patient's age in ${AGE_FROM - 1}.`,
        'The rows are not all patients of a health center, so do not work out shares from them.',
        'These are the patients a health center saw, not the people of an area, and no person is followed. A share can move because different patients came.',
        'Patients with both Medicare and Medicaid are under Medicare. Children with CHIP are under Medicaid or other public, by how their state runs it.',
        'The figures do not say why a count moved.',
      ],
    },
    care: {
      about: 'Dental care, care at schools and prenatal care, as each health center reported them to HRSA for the year.',
      page: CARE_PATH,
      files: `${CARE_PATH}#files`,
      what_the_columns_are: {
        dental_care: 'What the eight dental lines of Table 6A say together. "some": a printed count on a line other than fluoride. "some, small count": only withheld counts of 1 to 15 on those lines. "fluoride only": patients on the fluoride line and on no other. "none": a 0 on all eight lines. "no entry": no count, and at least one line left empty.',
        dental_fluoride_only: 'Health centers with patients on the fluoride line and on no other dental line. A medical provider may give fluoride too, so they are not counted as giving dental care, and not as giving none.',
        oral_exam_patients: 'Patients with an oral exam, line 28 of Table 6A. This is not every dental patient. A total adds up the printed counts.',
        school_sites_listed: "Service sites that the report's own list of sites places in a school. A site can be listed in a year in which no patient was seen there.",
        prenatal_own_provider_centers: 'Health centers that did not mark the box "Prenatal Care Provided by Referral Only". The box alone does not show that a health center had prenatal patients that year.',
      },
      limits: [
        'HRSA withholds a patient count of 1 to 15. It is given as withheld and is not a zero.',
        `In ${careYears().from}, a pandemic year, a dental clinic may have been closed for a while. Some patients after a 0 may mean that it opened again.`,
        'A 0 is what stands on the form. It can be a mistake, or a clinic closed in the pandemic, and the form does not ask why. Another clinic may give the care, or the health center may send patients there.',
        `HRSA's title of the line for care at schools was different before ${schools}, so compare it from ${schools} on.`,
        'Prenatal patients include those the health center sent elsewhere. "prenatal_by_referral_only" says whether it gives prenatal care by referral only.',
        `The reports do not say what is offered today. The latest ones cover ${to}.`,
      ],
    },
    opioid: {
      about: 'Patients who received buprenorphine, methadone or naltrexone for opioid use disorder, as each health center reported them to HRSA.',
      page: OPIOID_PATH,
      files: `${OPIOID_PATH}#files`,
      limits: [
        'HRSA changed whose patients to count in 2023, 2024 and 2025. Read each year by itself: a rise from one year to the next is not proof of more care.',
        'The 2025 question counts providers who are eligible to treat, not those who treat, so the new words alone could raise the count of providers.',
        'A 0 means that the health center counted no patients on this medication on its form. It is not a finding that care is missing or that people were turned away.',
        'HRSA withholds a count of 1 to 15. It is given as withheld and is not a zero.',
        'The reports do not say how many people need this medication, or whether someone can start today. FindTreatment.gov is the federal finder.',
      ],
    },
  } satisfies Record<Topic, TopicWords>;
}
/** The two years the grants page compares, for the note beside a state's totals. */
const grantsNote = (centers: number): string => {
  const { from, to } = comparedYears();
  return centers >= 2 ? `Added up from the ${centers} health centers that reported in both ${from} and ${to}.` : `Fewer than two health centers here reported in both ${from} and ${to}, so there is no state total. Ask for the health center itself.`;
};
const HIDDEN_STATE = 'The page does not show this state: too few health centers or patients reported, or one health center holds more than half of the patients.';

/** The day the reports were last read, and the years they cover. */
const reports = () => {
  const { years, latest_year, workbooks } = recordsSource();
  const books = Object.values(workbooks);
  return { years: [...years], latest_year, read_on: books.map((b) => b.retrieved_utc.slice(0, 10)).sort().pop()!, source: 'HRSA, Health Center Program Uniform Data System, awardee workbooks' };
};

/** The states and territories with a file. */
export const yearsStates = (): string[] => grantStates().map((s) => s.code);

/** /data/health-centers/years/<state>.json: a state's own rows and those of each of its health centers, from the downloads of the four pages. */
export function stateYears(code: string) {
  const grants = grantStates().find((s) => s.code === code);
  if (!grants) throw new Error(`No health center reports for ${code}`);
  const words = topicWords();
  const both = grants.pair.centers.length;
  const opioid = inState(downloads.opioidStates(), code)[0]!;
  const shown = opioid['shown'] === 'yes';
  const without = ['state', 'name'];
  return {
    about: `The figures by year of the health centers in ${grants.name}, for four pages of ClinX. Each row is a row of a download that the page offers, and the names are its column names.`,
    state: code,
    name: grants.name,
    ...reports(),
    health_centers: insuranceStates().find((s) => s.code === code)!.centers.length,
    topics: {
      grants: {
        ...words.grants,
        page: grantsStatePath(code),
        state_note: grantsNote(both),
        state: both >= 2 ? block(inState(downloads.grantStates(), code), [...without, ...GRANTS_LEFT_OUT]) : null,
        centers: block(inState(downloads.grantCenters(), code), [...PLACE, ...GRANTS_LEFT_OUT]),
      },
      insurance: {
        ...words.insurance,
        page: insuranceStatePath(code),
        state_note: `The percents are shares of all patients. A change from ${AGE_FROM} is given only where it can be worked out, at the same health centers in both years.`,
        state: block(inState(downloads.insuranceStates(), code), without),
        changes: block(inState(downloads.insuranceChanges(), code), without),
        centers: block(inState(downloads.insuranceCenters(), code), PLACE),
      },
      care: {
        ...words.care,
        page: `${CARE_PATH}#states`,
        centers_page: CARE_LIST,
        state_note: 'A health center with a withheld count is counted among those that reported the care. Its patients are not in the patient totals.',
        state: block(inState(downloads.careStates(), code), [...without, ...OPIOID]),
        centers: block(inState(downloads.careCenters(), code), [...PLACE, 'opioid_medication_patients']),
      },
      opioid: {
        ...words.opioid,
        page: `${OPIOID_PATH}#states`,
        whose_patients: Object.fromEntries(reports().years.map((y) => [y, WHOSE[y]!])),
        state_note: shown ? 'The latest year by itself, and the health centers that gave the same answer in every year.' : HIDDEN_STATE,
        state: shown ? block([opioid], [...without, 'shown']) : null,
        centers: block(inState(downloads.careCenters(), code).map((r) => ({ health_center: r['health_center']!, year: r['year']!, opioid_medication_patients: r['opioid_medication_patients']! })), []),
      },
    },
  };
}

/** /data/health-centers/years/us.json: the same four pages for the country. */
export function countryYears() {
  const words = topicWords();
  const years = reports();
  return {
    about: 'The figures by year of all health centers in HRSA’s files, for four pages of ClinX. Each row is a row of a download that the page offers, and the names are its column names.',
    state: COUNTRY.toUpperCase(),
    name: 'The country, with the territories',
    ...years,
    states: yearsStates(),
    topics: {
      grants: { ...words.grants, state_note: 'Two sets of rows: every report of the year, and only the health centers with a report in both of the years the page compares.', state: block(downloads.grantYears(), []) },
      insurance: {
        ...words.insurance,
        state_note: 'The percents are shares of all patients. same_health_centers follows only those whose count HRSA printed in every year.',
        state: block(downloads.insuranceNation(), []),
        same_health_centers: block(downloads.insuranceSame(), []),
      },
      care: { ...words.care, state_note: 'A health center with a withheld count is counted among those that reported the care. Its patients are not in the patient totals.', state: block(downloads.careYears(), OPIOID) },
      opioid: {
        ...words.opioid,
        whose_patients: Object.fromEntries(years.years.map((y) => [y, WHOSE[y]!])),
        questions: Object.fromEntries(years.years.map((y) => [y, questions(y).patients])),
        state_note: 'patients_where_printed leaves out the health centers whose count is withheld.',
        state: block(downloads.opioidYears(), ['question_1a_providers', 'question_1b_patients']),
      },
    },
  };
}
/** HRSA's title of the line on care at schools, for a test of the words above. */
export const schoolTitle = (year: number): string => titleOf('schools', year);

// ---------------------------------------------------------------------------------------------
// The yearly report's own changes

/** /data/health-centers/report/changes.json: the rows of /health-centers/report-changes/. */
export function reportChanges() {
  const years = reportYears();
  const [first, last] = [years[0]!, years[years.length - 1]!];
  const all = tally();
  // What a line that counts something else now is about: the page's table of those lines says it, and the full list does not.
  const topics = new Map(otherCounts().map((g) => [`${g.year}|${g.table}|${g.lines.join(',')}`, g.topic]));
  const broken = (h: Hidden, about: string) => ({ table: h.table, lines: h.lines, about, when: betweenWords(h), from: h.from, to: h.to, why: h.why, ...(h.source ? { source: h.source } : {}) });
  return {
    about: `How the lines of the report that health centers send HRSA each year changed from ${first} to ${last}. HRSA’s words before and after come from its files. The readings are ClinX’s own, not HRSA’s.`,
    ...reports(),
    page: REPORT_CHANGES_PATH,
    files: `${REPORT_CHANGES_PATH}#files`,
    readings: { ...READINGS },
    lines_of_the_first_year: { year: first, lines: all.lines, same_words: all.same, new_label: all.label, can_be_read_either_way: all.check, not_the_same_count: all.other, ended: all.ended, new_lines_since: all.added },
    limits: [
      'The list shows where the words, or the manuals ClinX read, point to a break. It cannot promise that there is none on another line.',
      'ClinX has read HRSA’s manuals for 2020, 2023, 2024 and 2025. The manuals for 2021 and 2022 are not among them.',
      'It does not say how much a change moved a count. New words can move it a lot or not at all.',
      'A line that ended has no figure after that. A missing figure is not a zero.',
    ],
    tables: Object.fromEntries([...new Set(changeRows().map((r) => r.table))].map((t) => [t, tableName(t)])),
    breaks_without_new_words: [...hiddenBreaks().map((h) => broken(h, h.topic)), ...ageDay().map((h) => broken(h, 'The day for taking a patient’s age'))],
    ended: endedLines().map((e) => ({ table: e.table, lines: e.lines, last_report: e.last, asked: e.asked, what_it_means: e.means })),
    changes: changeRows().map((r) => {
      const about = r.subject ?? topics.get(`${r.year}|${r.table}|${r.lines.join(',')}`);
      return {
        report_year: r.year,
        table: r.table,
        lines: [...r.lines],
        where: whereWords(r.table, r.lines, r.form),
        what_changed: r.part,
        ...(about ? { about } : {}),
        before: r.before,
        after: r.after,
        reading: r.reading,
        why: r.why,
        find: searchText(r),
      };
    }),
  };
}

/** For /data/health-centers/index.json: what the yearly files are made from, and the pages that set them out for readers. */
export function yearsFacts() {
  return {
    what: 'Figures by year for one health center, a state or the country, made from the same reports: grants, insurance, dental care, care at schools, prenatal care and medication for opioid use disorder. With them, which lines of the report cannot be compared across years.',
    ...reports(),
    pages: [...TOPICS.map((topic) => topicWords()[topic].page), REPORT_CHANGES_PATH],
    files: ASSISTANT_DATA.years,
    changes: ASSISTANT_DATA.changes,
  };
}

/** The text of a file as it is served. */
export const jsonText = (value: unknown): string => `${JSON.stringify(value)}\n`;
