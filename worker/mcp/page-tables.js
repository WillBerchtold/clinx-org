// Six small files the site writes from its own pages, and the parts of an answer made from them.
//
// In plain words:
//   - the delivery and payment rules: for each state, whether the laws table holds a rule on
//     delivering 340B drugs to contract pharmacies, a rule on what a 340B pharmacy is paid, both or
//     neither, with the start dates, the rules that end and the court orders;
//   - where contract pharmacies are: for each state, how many of the arrangements registered with
//     HRSA are near the site, elsewhere in the state, next door or farther away;
//   - what H.R. 2290 says for 340B clinics and health centers, section by section;
//   - who can act when a state's 340B law is broken, law by law, and where the courts stand;
//   - the federal poverty guidelines, for each year the site holds;
//   - the 340B rebate pilot: its days, its drugs, the makers with an approved plan and the court case.
//
// Who can act and the poverty guidelines are read by the tools in src/clinic-tools.js. The others have no tool of their own. Each answers a question an older tool was already asked: a
// state at a glance (state_overview), the laws on the books (find_laws), one bill (get_bill) and one notice (get_notice). The
// words are the pages' own, and an answer says no more than its page.
//
// Each file is read only when it is asked for, and is optional: when one cannot be read, the answer
// says so in that part and the rest of it stands.

import { InputError, SITE, maybe, need, said, unread } from './inputs.js';

/** The files, by the names they have under clinx.org/data/. */
export const PAGE_FILES = {
  rules: '340b-delivery-and-payment-rules.json',
  reach: '340b-pharmacy-reach.json',
  act: 'hr-2290-sections.json',
  broken: '340b-when-broken.json',
  poverty: 'poverty-guidelines.json',
  pilot: 'rebate-pilot.json',
};
/** What a tool says when one of them cannot be read. */
export const PAGE_UNREAD = {
  rules: unread('The table of delivery and payment rules'),
  reach: unread('The table of where contract pharmacies are'),
  act: unread('The table of the bill\'s sections'),
  broken: unread('The table of who can act when a law is broken'),
  poverty: unread('The table of the federal poverty guidelines'),
  pilot: unread('The table of the rebate pilot'),
};

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const areWords = (list) => Array.isArray(list) && list.every((word) => typeof word === 'string');
const wrong = (what) => new Error(`${what} is not in the shape expected`);

export const STANDINGS = ['both', 'payment only', 'delivery only', 'neither listed'];

/** The delivery and payment rules, one row for each state. */
export function shapeRules(file) {
  if (!isObject(file) || !Array.isArray(file.states) || typeof file.read_on !== 'string' || !areWords(file.limits)
    || file.states.some((s) => !isObject(s) || typeof s.state !== 'string' || !STANDINGS.includes(s.rules))) throw wrong('the table of delivery and payment rules');
  return { ...file, byState: new Map(file.states.map((s) => [s.state, s])) };
}

/** Where contract pharmacies are, one row for each state or territory in the count. */
export function shapeReach(file) {
  if (!isObject(file) || !Array.isArray(file.states) || !isObject(file.country) || typeof file.day !== 'string' || !areWords(file.limits)
    || file.states.some((s) => !isObject(s) || typeof s.state !== 'string' || !Number.isInteger(s.arrangements))) throw wrong('the table of where contract pharmacies are');
  return { ...file, byState: new Map(file.states.map((s) => [s.state, s])) };
}

/** The sections of one bill in Congress, with where the bill stood on the day it was checked. */
export function shapeAct(file) {
  if (!isObject(file) || typeof file.bill_id !== 'string' || typeof file.checked !== 'string' || !areWords(file.limits)
    || !Array.isArray(file.sections) || file.sections.some((s) => !isObject(s) || typeof s.section !== 'string' || typeof s.what_it_does !== 'string')) throw wrong('the table of the bill\'s sections');
  return file;
}

/** The rebate pilot: what the notice asks, the approved plans and the court case, on the day it was checked. */
export function shapePilot(file) {
  const strings = ['notice_id', 'checked', 'page', 'cash_page', 'starts', 'what_changes', 'in_court', 'court_papers'];
  if (!isObject(file) || strings.some((name) => typeof file[name] !== 'string' || file[name] === '') || !isObject(file.calendar_days) || !isObject(file.approved_plans)
    || !Array.isArray(file.approved_plans.plans) || !isObject(file.drug_list) || !Array.isArray(file.drug_list.list) || !areWords(file.limits)) throw wrong('the table of the rebate pilot');
  return file;
}

const isCourt = (court) => isObject(court) && typeof court.lead === 'string' && court.lead !== '' && typeof court.says === 'string' && court.says !== '';
/** Who can act when a law is broken, one row for each law, with the states' names and pages. */
export function shapeBroken(file) {
  const strings = ['law_id', 'state', 'law', 'about', 'page', 'clinic_may_sue', 'pharmacy_may_sue', 'sue', 'sue_more', 'no_enforcer', 'complaint', 'complaint_note'];
  if (!isObject(file) || !Array.isArray(file.states) || !Array.isArray(file.laws) || !isCourt(file.no_ruling) || !isObject(file.federal) || typeof file.not_said !== 'string' || typeof file.court_rulings_looked_for_on !== 'string'
    || file.states.some((s) => !isObject(s) || typeof s.state !== 'string' || typeof s.name !== 'string' || typeof s.page !== 'string')
    // A law whose court standing is missing, and not said to be null, is not let through: an answer always gives it.
    || file.laws.some((law) => !isObject(law) || strings.some((name) => typeof law[name] !== 'string') || !(law.court === null || isCourt(law.court)) || !areWords(law.amounts) || !areWords(law.other_names) || !Array.isArray(law.agencies))) throw wrong('the table of who can act when a law is broken');
  return { ...file, byState: new Map(file.states.map((s) => [s.state, s])), byId: new Map(file.laws.map((law) => [law.law_id.toLowerCase(), law])) };
}

/** The federal poverty guidelines: the years held, newest first. */
export function shapePoverty(file) {
  const isPlace = (p) => isObject(p) && Array.isArray(p.figures) && p.figures.length > 0 && p.figures.every(Number.isInteger) && Number.isInteger(p.more);
  if (!isObject(file) || !Array.isArray(file.years) || file.years.length === 0
    || file.years.some((y) => !isObject(y) || !Number.isInteger(y.year) || typeof y.citation !== 'string' || typeof y.published !== 'string' || !isObject(y.places) || !['states', 'alaska', 'hawaii'].every((p) => isPlace(y.places[p])))) throw wrong('the table of the federal poverty guidelines');
  return file.years;
}

/** The six pieces, each a function that resolves to `{ value, problem }`. `keeper` and `read` come from src/tables.js. */
export function pageTables({ read, keeper }) {
  const piece = (name, shape) => keeper(async () => shape(await read(name)), { required: false });
  return {
    rules: piece(PAGE_FILES.rules, shapeRules),
    reach: piece(PAGE_FILES.reach, shapeReach),
    act: piece(PAGE_FILES.act, shapeAct),
    broken: piece(PAGE_FILES.broken, shapeBroken),
    poverty: piece(PAGE_FILES.poverty, shapePoverty),
    pilot: piece(PAGE_FILES.pilot, shapePilot),
  };
}

const page = (path) => `${SITE}${path}`;
/** One rule of a state, or null when the laws table holds none. */
const short = (rule) => {
  if (!rule) return null;
  const { laws, ...rest } = rule;
  return { ...rest, law_ids: laws };
};

/** For state_overview: a state's rules on delivery and on payment. */
export async function rulesOf(t, state) {
  const rules = await maybe(t.pages?.rules);
  if (!rules) return { unavailable: PAGE_UNREAD.rules };
  const row = rules.byState.get(state);
  if (!row) return { covered: false, note: `This table covers the 50 states and the District of Columbia. It has no row for ${state}.`, clinx_page: page(rules.page) };
  const { state: _code, name: _name, page: own, delivery, payment, ...rest } = row;
  return {
    what: rules.about,
    delivery: short(delivery),
    payment: short(payment),
    ...rest,
    laws_read_on: rules.read_on,
    court_orders_looked_for_on: rules.courts_read_on,
    clinx_page: page(rules.page),
    ...(own && own !== rules.page ? { state_page: page(own) } : {}),
    read_with_care: rules.limits,
  };
}

/** For state_overview: where the contract pharmacies of a state's sites are. */
export async function reachOf(t, state) {
  const reach = await maybe(t.pages?.reach);
  if (!reach) return { unavailable: PAGE_UNREAD.reach };
  const row = reach.byState.get(state);
  if (!row) return { counted: false, note: `The count of ${reach.day} has no row for ${state}.`, clinx_page: page(reach.page) };
  const { state: _code, name: _name, law_on_place: place, no_state_next_door: alone, ...counts } = row;
  return {
    what: 'Arrangements of the 340B sites in this state, wherever the pharmacy is. This is not a number of pharmacies, and not the pharmacies located in the state.',
    counted_for: reach.day,
    ...counts,
    ...(alone ? { no_state_next_door: true } : {}),
    ...(row.arrangements < reach.few ? { few: `Fewer than ${reach.few} arrangements, so a share of them would say little.` } : {}),
    what_the_counts_are: reach.what_the_counts_are,
    ...(place ? { what_the_delivery_law_says_about_place: { ...place, laws_read_on: reach.laws_read_on } } : {}),
    source: 'HRSA\'s registry of 340B contract pharmacies (340B OPAIS).',
    clinx_page: page(reach.page),
    read_with_care: reach.limits,
  };
}

export const RULES = ['delivery', 'payment', 'both', 'neither'];
const FITS = {
  delivery: (row) => row.delivery !== null,
  payment: (row) => row.payment !== null,
  both: (row) => row.rules === 'both',
  neither: (row) => row.rules === 'neither listed',
};
const placeName = (row) => (row.state === 'DC' ? `the ${row.name}` : row.name);
/** What "none" means when the one state asked about has no such rule in the table. */
const NOT_LISTED = {
  delivery: (row) => `ClinX's laws table lists no such rule for ${placeName(row)}. That is not proof that the state has none.`,
  payment: (row) => NOT_LISTED.delivery(row),
  both: (row) => `ClinX's laws table does not list both rules for ${placeName(row)}. That is not proof that the state lacks one.`,
  neither: (row) => `ClinX's laws table lists at least one of the two rules for ${placeName(row)}: this_state says which.`,
};
/** A state's row in short: its rules, and what ClinX knows of a state with neither. */
const brief = (row) => said({ state: row.state, name: row.name, rules: row.rules, delivery: short(row.delivery), payment: short(row.payment), known: row.known });

/** For find_laws with `rule`: the states with that rule, one short row each. */
export async function statesWithRule(t, rule, state) {
  const rules = await need(t.pages?.rules, PAGE_UNREAD.rules);
  if (state && !rules.byState.has(state)) throw new InputError(`rule covers the 50 states and the District of Columbia, and has no row for ${state}`);
  const found = rules.states.filter((row) => (!state || row.state === state) && FITS[rule](row));
  const other = state && found.length === 0 ? rules.byState.get(state) : undefined;
  // Asked about one kind of rule, the end dates and court orders are of that kind only.
  const asked = rule === 'delivery' || rule === 'payment' ? [rule] : ['delivery', 'payment'];
  const having = (key, write) => found.flatMap((row) => asked.filter((kind) => row[kind]?.[key]).map((kind) => said({ state: row.state, rule: kind, ...write(row[kind], row) })));
  return {
    what: rules.about,
    rule,
    matched: found.length,
    of_states_in_the_table: rules.states.length,
    states: found.map(brief),
    ...(other ? { nothing_listed: NOT_LISTED[rule](other), this_state: said({ ...brief(other), court_note: other.court_note }) } : {}),
    // The rules of these states that end or that a court order touches, gathered so that nobody has to look through every row.
    rules_that_end: [...having('ends', (one) => ({ day: one.ends, ended: one.ended })), ...found.flatMap((row) => (row.other_end_dates ?? []).filter((end) => asked.includes(end.rule)).map((end) => ({ state: row.state, ...end })))],
    rules_under_a_court_order: having('court_order', (one, row) => ({ order_of: one.court_order, note: row.court_note })),
    other_court_notes: found.filter((row) => row.court_note && !row.delivery?.court_order && !row.payment?.court_order).map((row) => ({ state: row.state, note: row.court_note })),
    laws_read_on: rules.read_on,
    court_orders_looked_for_on: rules.courts_read_on,
    clinx_page: page(rules.page),
    download: page(rules.file),
    read_with_care: rules.limits,
    next: 'state_overview gives one state\'s rules with the parts that were hard to place. get_law gives a law in full by its law_id.',
  };
}

/** The bill whose sections ClinX set out on a page of its own. */
export const ACT_BILL = 'us-119-hr2290';
/** The notice that opened the rebate pilot of 2027. */
export const PILOT_NOTICE = 'fr-2026-15633';

/** For get_bill: what the bill says, section by section, or nothing for any other bill. */
export async function sectionsOf(t, billId) {
  if (billId !== ACT_BILL) return {};
  const act = await maybe(t.pages?.act);
  if (!act || act.bill_id !== billId) return { section_by_section: { unavailable: PAGE_UNREAD.act } };
  return {
    section_by_section: {
      what: act.about,
      checked: act.checked,
      is_law_when_checked: act.is_law_when_checked,
      where_it_stands: act.stands,
      start_dates: act.start_dates,
      sections: act.sections,
      text_read: act.text,
      clinx_page: page(act.page),
      download: page(act.file),
      read_with_care: act.limits,
    },
  };
}

/** For get_notice: what came of the rebate pilot since its notice, as its two pages say it. Any other notice gives nothing. */
export async function pilotOf(t, noticeId) {
  if (noticeId !== PILOT_NOTICE) return {};
  const pilot = await maybe(t.pages?.pilot);
  if (!pilot || pilot.notice_id !== noticeId) return { rebate_pilot: { unavailable: PAGE_UNREAD.pilot, page: page('/rebate-pilot/') } };
  const { about, notice_id, page: path, cash_page, limits, ...facts } = pilot;
  return { rebate_pilot: { what: about, ...facts, clinx_page: page(path), cash_tied_up: `rebate_cash works out the cash a rebate ties up; the page is ${page(cash_page)}`, read_with_care: limits } };
}

/**
 * For get_law: who can act on a law never goes out without where the courts stand on it. When that cannot be read,
 * or holds nothing on this law, both are left out.
 */
export async function withStanding(t, law) {
  if (law.who_can_act === undefined) return law;
  const { who_can_act: who, ...rest } = law;
  const broken = await maybe(t.pages?.broken);
  const row = broken?.byId.get(String(law.law_id).toLowerCase());
  return row ? { ...rest, who_can_act: who, where_the_courts_stand: (row.court ?? broken.no_ruling).says } : rest;
}

/** The part of about_the_data that describes the six files. */
export async function aboutPageTables(t) {
  const [rules, reach, act, broken, poverty, pilot] = await Promise.all(['rules', 'reach', 'act', 'broken', 'poverty', 'pilot'].map((name) => maybe(t.pages?.[name])));
  return {
    delivery_and_payment_rules: rules
      ? { about: rules.about, states: rules.states.length, laws_read_on: rules.read_on, court_orders_looked_for_on: rules.courts_read_on, tools: 'find_laws with rule, state_overview', page: page(rules.page) }
      : { unavailable: PAGE_UNREAD.rules },
    where_contract_pharmacies_are: reach
      ? { about: reach.about, counted_for: reach.day, country: reach.country, by_kind: reach.by_kind, what_the_counts_are: reach.what_the_counts_are, tools: 'state_overview', page: page(reach.page) }
      : { unavailable: PAGE_UNREAD.reach },
    bill_section_by_section: act
      ? { about: act.about, bill_id: act.bill_id, checked: act.checked, tools: 'get_bill', page: page(act.page) }
      : { unavailable: PAGE_UNREAD.act },
    who_can_act_when_a_law_is_broken: broken
      ? { about: broken.about, laws: broken.laws.length, laws_read_on: broken.laws_read_on, court_rulings_looked_for_on: broken.court_rulings_looked_for_on, tools: 'when_a_law_is_broken, get_law', page: page(broken.page) }
      : { unavailable: PAGE_UNREAD.broken },
    poverty_guidelines: poverty
      ? { years: poverty.map((y) => y.year), source: poverty.map((y) => y.citation).join('; '), tools: 'poverty_level', page: page('/tools/sliding-fee/') }
      : { unavailable: PAGE_UNREAD.poverty },
    rebate_pilot: pilot
      ? { about: pilot.about, checked: pilot.checked, tools: `get_notice with ${PILOT_NOTICE}, rebate_cash`, page: page(pilot.page) }
      : { unavailable: PAGE_UNREAD.pilot },
  };
}
