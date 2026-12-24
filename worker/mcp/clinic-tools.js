// Four questions a clinic asks, each answered in a few sentences that are ready to read out.
//
// In plain words:
//   - rebate_cash: how much of a clinic's own cash is out while a 340B rebate is on its way;
//   - poverty_level: a family's yearly income as a percent of the federal poverty guideline;
//   - health_center_picture: where one health center's patients live, and the page with its map;
//   - when_a_law_is_broken: who can act when a state's 340B law is broken.
//
// The other tools give rows for an assistant to put together. These do the work here, so that a small
// assistant only has to repeat `answer`. Beside it stand `figures` (the same numbers, for a table), `page` (where a
// person can check it), `source`, and `note` where one more sentence is needed.
//
// The sums are the pages' own: src/rebate-cash-*.js and src/sliding-fee-*.js are made from the site's files. The
// sentences on health centers and on laws are read from files the site writes from its pages.
//
// Nothing typed into the two sums is kept, counted or sent anywhere.

import { InputError, SITE, countOf, echo, need, unread } from './inputs.js';
import { PAGE_UNREAD } from './page-tables.js';
import { placeCode, placeName } from './places.js';
import { answer as workOut, dollars, read as readBoxes } from './rebate-cash-engine.js';
import { linkTo } from './rebate-cash-link.js';
import { RESTS_ON, reportOf, usd } from './rebate-cash-words.js';
import { PLACE_NAME, chooseYear, guideline, readFamily, within } from './sliding-fee-engine.js';
import { behindSay, incomeSum, payNote, percentText, usd as money, yearSay } from './sliding-fee-words.js';

/** What the picture tool says when its file cannot be read. */
export const PICTURES_UNREAD = unread('The file of health center pictures');

const given = (value) => value !== undefined && value !== null && value !== '';
/** Some assistants send 0 for every input a person did not mention. Where an input only goes with another one, 0 is read as not given. */
const isZero = (value) => /^\$?0+(?:\.0+)?%?$/.test(String(value ?? '').trim());
const beyondZero = (value) => given(value) && !isZero(value);
const listed = (names) => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const lower = (words) => words.charAt(0).toLowerCase() + words.slice(1);

/** An input as a person would type it into a box: a number, or text such as "$1,200". Blank when it is not given. */
function typed(value, name) {
  if (!given(value)) return '';
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'string') return value.slice(0, 60);
  throw new InputError(`${name} must be a number.`);
}

/** The rows of a list that came as text ("a | b; c | d"), as JSON text, or as a list. */
function rowsOf(value, name) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') throw new InputError(`${name} must be text.`);
  if (value.trim().startsWith('[')) {
    try {
      const list = JSON.parse(value);
      if (Array.isArray(list)) return list;
    } catch {
      // Not JSON after all: read as text below.
    }
  }
  return value.split(/[;\n]/).map((row) => row.trim()).filter(Boolean);
}

const finished = ({ answer, figures, page, source, note }) => ({ answer, figures, page, source, ...(note ? { note } : {}) });

// ---- rebate_cash --------------------------------------------------------------------------------

const REBATE_PAGE = `${SITE}/tools/rebate-cash/`;
/** The number the page starts with for the days from the claim to the money, and where it comes from. */
export const PAY_DAYS = 10;
export const PAY_DAYS_FROM = 'the federal pilot’s limit for a complete claim';
/** The page takes 60 drugs. An answer with its link stays short with this many. */
export const MOST_DRUGS_HERE = 10;
const DRUGS_FORM = 'name | packages a month | price now | full price, with ; between drugs';

/** One drug, from "Drug A | 100 | 100 | 500", from "Drug A, 100, 100, 500", or from an object. */
function drugOf(row, id) {
  if (row !== null && typeof row === 'object' && !Array.isArray(row)) {
    return { id, name: typed(row.name ?? row.drug, 'the name of a drug'), packages: typed(row.packages ?? row.packages_a_month, 'packages'), now: typed(row.price_now ?? row.now, 'price now'), full: typed(row.full_price ?? row.full, 'full price') };
  }
  const cells = Array.isArray(row) ? row.map((cell) => typed(cell, 'drugs')) : String(row).split(/[|\t]/).length > 1 ? String(row).split(/[|\t]/) : String(row).split(/,\s+/);
  if (cells.length !== 3 && cells.length !== 4) throw new InputError(`Send drugs as ${DRUGS_FORM}, such as: Drug A | 100 | 100 | 500; Drug B | 50 | 200 | 1200.`);
  const [name, packages, now, full] = (cells.length === 3 ? ['', ...cells] : cells).map((cell) => cell.trim().slice(0, 60));
  return { id, name, packages, now, full };
}

const DRUG_CELL = { packages: 'packages a month', now: 'price now', full: 'full price' };
/** The input a box of the page stands for. */
function inputOf(box, dispenses) {
  const drug = /^drug-(\d+)-(\w+)$/.exec(box);
  if (drug) return `drugs (drug ${drug[1]}, ${DRUG_CELL[drug[2]] ?? drug[2]})`;
  return {
    'total-now': 'cost_now', 'total-full': 'cost_full_price', send: 'days_to_send_claim', claim: 'days_to_send_claim', pay: 'days_to_be_paid', order: 'days_to_restock',
    terms: 'days_to_pay_wholesaler', refused: 'percent_refused', late: 'percent_late', 'late-days': 'days_late',
  }[box] ?? (dispenses ? 'the days' : box);
}

export const rebateCash = {
  name: 'rebate_cash',
  title: 'Cash tied up while a 340B rebate is on its way',
  description: 'Use this when a clinic asks how much cash it needs if 340B drugs are bought at full price and the discount comes back later as a rebate. Send cost_now and cost_full_price: two monthly totals are enough, and keep each drug’s 340B price inside the clinic. Send the days too. Read out `answer` and give the `page` link, which opens the same numbers.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['days_to_send_claim'],
    properties: {
      cost_now: { type: 'number', description: 'Ask for this first: the total for a month at the 340B price, in dollars.' },
      cost_full_price: { type: 'number', description: 'With cost_now: the total for the same month at full price (WAC).' },
      drugs: { type: 'string', description: `Only in place of the two totals. Up to ${MOST_DRUGS_HERE} drugs: ${DRUGS_FORM}. Example: Drug A | 100 | 100 | 500; Drug B | 50 | 200 | 1200` },
      days_to_send_claim: { type: 'integer', description: 'Days from buying to sending the claim.' },
      days_to_be_paid: { type: 'integer', description: `Days from the claim to money in the bank. Default ${PAY_DAYS}.` },
      days_to_pay_wholesaler: { type: 'integer', description: 'Days until the wholesaler’s bill is paid. Default 0.' },
      percent_refused: { type: 'number', description: 'Percent of claims refused for good, such as 2 for 2%. Default 0.' },
      percent_late: { type: 'number', description: 'Percent of claims paid late, such as 5 for 5%. Default 0.' },
      days_late: { type: 'integer', description: 'With percent_late: how many more days those take.' },
      pharmacy_dispenses_first: { type: 'boolean', description: 'True when a pharmacy dispenses first and the clinic restocks it later. Days then count from the dispense.' },
      days_to_restock: { type: 'integer', description: 'Then also: days from the dispense to the restocking order.' },
    },
  },
  light: true,
  private: true,
  run(_t, args) {
    const dispenses = args.pharmacy_dispenses_first === true || /^(true|yes)$/i.test(String(args.pharmacy_dispenses_first ?? ''));
    const byDrug = given(args.drugs);
    if (byDrug && (beyondZero(args.cost_now) || beyondZero(args.cost_full_price))) throw new InputError('Send cost_now and cost_full_price, or drugs, but not both.');
    if (!byDrug && !beyondZero(args.cost_now) && !beyondZero(args.cost_full_price)) throw new InputError(`Send cost_now and cost_full_price: the totals for a month at the 340B price and at full price, in dollars. Or send drugs (${DRUGS_FORM}).`);
    if (!dispenses && beyondZero(args.days_to_restock)) throw new InputError('days_to_restock goes with pharmacy_dispenses_first set to true.');
    if (beyondZero(args.days_late) && !beyondZero(args.percent_late)) throw new InputError('days_late goes with percent_late: send the percent of claims paid late as well, such as 5 for 5%.');
    const rows = byDrug ? rowsOf(args.drugs, 'drugs') : [];
    if (rows.length > MOST_DRUGS_HERE) throw new InputError(`Send cost_now and cost_full_price, the two monthly totals, or ${MOST_DRUGS_HERE} drugs or fewer. ${REBATE_PAGE} takes up to 60 drugs.`);
    const toClaim = typed(args.days_to_send_claim, 'days_to_send_claim');
    const boxes = {
      way: byDrug ? 'drugs' : 'total',
      totalNow: byDrug ? '' : typed(args.cost_now, 'cost_now'),
      totalFull: byDrug ? '' : typed(args.cost_full_price, 'cost_full_price'),
      drugs: rows.map((row, i) => drugOf(row, i + 1)),
      first: dispenses ? 'dispense' : 'buy',
      send: dispenses ? '' : toClaim,
      claim: dispenses ? toClaim : '',
      order: dispenses ? typed(args.days_to_restock, 'days_to_restock') : '',
      pay: typed(args.days_to_be_paid, 'days_to_be_paid') || String(PAY_DAYS),
      terms: typed(args.days_to_pay_wholesaler, 'days_to_pay_wholesaler'),
      refused: typed(args.percent_refused, 'percent_refused'),
      late: typed(args.percent_late, 'percent_late'),
      lateDays: beyondZero(args.days_late) ? typed(args.days_late, 'days_late') : '',
    };
    const { plan, wrong, needed } = readBoxes(boxes);
    if (wrong.length > 0) throw new InputError(`Check ${inputOf(wrong[0].box, dispenses)}: ${lower(wrong[0].say).replace(' Check the two boxes.', '')}`);
    if (!plan) throw new InputError(`Send ${listed([...new Set(needed.map((n) => inputOf(n.box, dispenses)))])} as well${needed.length === 1 ? `: ${lower(needed[0].say).replace(/^drug /, 'Drug ')}` : ''}.`);

    const a = workOut(plan);
    const report = reportOf(plan, a);
    const loses = a.refusedMonth > 0n;
    const zero = { terms: 'days to pay the wholesaler', refused: 'refused claims', late: 'late claims' };
    return finished({
      answer: [
        `${report.label}: ${report.figure}. ${report.under}`,
        report.uneven ?? '',
        dollars(a.week) > 0n ? `If every rebate comes a week later, ${usd(a.week)} more.` : '',
        loses ? `Refused claims cost ${usd(a.refusedMonth)} a month that does not come back.` : '',
        given(args.days_to_be_paid) ? '' : `Days to be paid were not given, so this uses ${PAY_DAYS}, ${PAY_DAYS_FROM}.`,
        plan.taken.length > 0 ? `Not given and counted as 0: ${listed(plan.taken.map((box) => zero[box]))}.` : '',
      ].filter(Boolean).join(' '),
      figures: {
        cash_on_hand: Number(dollars(a.peak)),
        reached_on_day: a.levelDay,
        one_more_week: Number(dollars(a.week)),
        month_now: Number(dollars(a.now)),
        month_full_price: Number(dollars(a.full)),
        ...(loses ? { refused_a_month: Number(dollars(a.refusedMonth)) } : {}),
        days_to_send_claim: plan.send,
        days_to_be_paid: plan.pay,
      },
      page: `${REBATE_PAGE}${linkTo(boxes)}`,
      source: `ClinX Rebate Cash. ${RESTS_ON} A planning estimate, not advice.`,
      note: report.keep,
    });
  },
};

// ---- poverty_level ------------------------------------------------------------------------------

const FEE_PAGE = `${SITE}/tools/sliding-fee/`;
const OFTEN = { weekly: 'week', 'every two weeks': 'two-weeks', 'twice a month': 'twice-month', monthly: 'month', yearly: 'year' };
/** Other ways of saying the five, as people and assistants write them. */
const ALSO = {
  week: ['week', 'a week', 'per week', 'every week', 'each week', 'once a week', '52'],
  'two-weeks': ['two weeks', '2 weeks', 'every 2 weeks', 'biweekly', 'bi weekly', 'every other week', 'fortnightly', '26'],
  'twice-month': ['twice month', 'twice monthly', 'two times a month', '2 times a month', 'semimonthly', 'semi monthly', '24'],
  month: ['month', 'a month', 'per month', 'every month', 'each month', 'once a month', '12'],
  year: ['year', 'a year', 'per year', 'every year', 'annual', 'annually', 'annum', 'per annum', 'once a year', '1'],
};
const OFTEN_BY = new Map([...Object.entries(OFTEN), ...Object.entries(ALSO).flatMap(([often, ways]) => ways.map((way) => [way, often]))]);
const OFTEN_LIST = Object.keys(OFTEN).join(', ');
function oftenOf(value) {
  if (!given(value)) return '';
  const found = OFTEN_BY.get(String(value).toLowerCase().replace(/[-_/]+/g, ' ').replace(/\s+/g, ' ').replace(/^paid /, '').trim());
  if (!found) throw new InputError(`Say how often it is paid as one of: ${OFTEN_LIST}.${/\b(?:hour|hourly|hr|hrs)\b/i.test(String(value)) ? ' For an hourly rate, send the rate times the hours in the pay period.' : ''}`);
  return found;
}
const PLACE_BY = new Map([['states', 'states'], ['48 states', 'states'], ['48 states and dc', 'states'], ['contiguous states', 'states']]);
/** The places the guidelines are not defined for. */
const OUTLYING = new Set(['AS', 'FM', 'GU', 'MH', 'MP', 'PR', 'PW', 'VI']);
function placeOf(value) {
  if (!given(value)) return 'states';
  const words = PLACE_BY.get(String(value).trim().toLowerCase()), code = placeCode(value);
  if (words) return words;
  if (!code) throw new InputError('Send place as states (the 48 states and DC), alaska or hawaii.');
  if (OUTLYING.has(code)) throw new InputError('The poverty guidelines are not defined for Puerto Rico or other outlying jurisdictions. Send place as states, alaska or hawaii.');
  return { AK: 'alaska', HI: 'hawaii' }[code] ?? 'states';
}
/** One income, from "1150 every two weeks" or from an object. */
function incomeOf(row, id) {
  if (row !== null && typeof row === 'object') return { id, label: '', amount: typed(row.income ?? row.amount, 'income'), often: oftenOf(row.paid ?? row.often) };
  const [, amount, often] = /^(\$?\s*[\d.,]+)\s*(.*)$/.exec(String(row).trim()) ?? [];
  if (amount === undefined) throw new InputError('Send incomes as an amount and how often it is paid, with ; between them, such as: 1150 every two weeks; 300 monthly.');
  return { id, label: '', amount: amount.replace(/,$/, ''), often: oftenOf(often.replace(/^[,|:\s]+/, '')) };
}

/** The three lines a clinic asks about, in tenths of a percent. */
const LINES = [1000n, 1380n, 2000n];
const lineNames = (lines) => `${listed(lines.map((line) => String(line / 10n)))} percent`;

/**
 * What the federal rule for health center grants says of a discount at this income: 42 CFR 51c.303(f), as the
 * Sliding Fee page quotes it. Between the two lines the rule names no amounts, so the clinic's schedule decides.
 */
function feeRule(over, under) {
  const [full, , most] = LINES;
  if (over.includes(most)) return 'For a federally funded health center, the federal rule gives no sliding fee discount over 200% of the guideline (42 CFR 51c.303(f)). Another clinic goes by its own policy.';
  if (under.includes(full)) return 'For a federally funded health center, the federal rule gives a full discount at or under 100% of the guideline, though a nominal fee may be collected (42 CFR 51c.303(f)). Another clinic goes by its own policy.';
  return 'The clinic decides the discount under its own policy.';
}

export const povertyLevel = {
  name: 'poverty_level',
  title: 'Income as a percent of the federal poverty guideline',
  description: 'Use this to turn a family’s income into a yearly amount and a percent of the federal poverty guideline (FPL), and to see if it is at or under 100, 138 and 200 percent. Send only the numbers: no names, dates of birth or other details about a person. Read out `answer`.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['people'],
    properties: {
      people: { type: 'integer', description: 'People in the family.' },
      income: { type: 'number', description: 'Dollars for one pay period, not the year to date. 0 for none.' },
      paid: { type: 'string', enum: Object.keys(OFTEN), description: 'How often that is paid.' },
      incomes: { type: 'string', description: 'In place of income and paid, for up to 10 incomes. Example: 1150 every two weeks; 300 monthly' },
      place: { type: 'string', enum: ['states', 'alaska', 'hawaii'], description: 'states is the 48 states and DC. Default states.' },
    },
  },
  light: true,
  private: true,
  async run(t, args) {
    const several = given(args.incomes);
    if (several && beyondZero(args.income)) throw new InputError('Send income and paid, or incomes, but not both.');
    const place = placeOf(args.place);
    const rows = several ? rowsOf(args.incomes, 'incomes') : [{ income: args.income, paid: args.paid }];
    if (rows.length > 10) throw new InputError('Send 10 incomes or fewer.');
    const { family, wrong, needed } = readFamily({ people: typed(args.people, 'people'), place, incomes: rows.map((row, i) => incomeOf(row, i + 1)) });
    if (wrong.length > 0) throw new InputError(`Check ${wrong[0].box === 'sf-people' ? 'people' : several ? 'incomes' : 'income'}: ${lower(wrong[0].say)}`);
    if (!family) {
      const box = needed[0].box;
      throw new InputError(box === 'sf-people' ? 'Send people: how many people are in the family.' : box.startsWith('sf-often') ? `Send ${several ? 'with each income' : 'paid:'} how often it is paid: ${OFTEN_LIST}.` : `Send ${several ? 'incomes' : 'income'}: the family’s income, or 0 if there is none.`);
    }
    const years = await need(t.pages?.poverty, PAGE_UNREAD.poverty);
    const held = years.map((y) => y.year);
    const choice = chooseYear(held, {}, t.today);
    const table = years.find((y) => y.year === choice.year);
    const line = guideline(table, place, family.people);
    const { total } = family;
    const percent = percentText(total, line, LINES);
    const under = LINES.filter((limit) => within(total, line, limit));
    const over = LINES.filter((limit) => !within(total, line, limit));
    const sums = family.incomes.filter((i) => i.amount > 0n && (i.often !== 'year' || family.incomes.length > 1));
    // The page's own question under a pay: an hourly rate, two weeks taken for half a month, a year to date. With several pays, only the first of these.
    const asks = family.incomes.map((i) => ({ i, say: payNote(i.amount, i.often) })).filter(({ say }) => say && (family.incomes.length === 1 || /hourly/.test(say)));
    const behind = behindSay(t.today, held);
    return finished({
      answer: [
        `${money(total)} a year for a family of ${family.people}.`,
        sums.length > 0 && sums.length < 4 ? `The sum: ${sums.map((i) => incomeSum(i.amount, i.often)).join('; ')}.` : '',
        ...asks.map(({ i, say }) => say.replace('Is this an', `Is ${money(i.amount)} an`).replace('Type the', 'Send the')),
        `The ${table.year} federal poverty guideline for ${place === 'states' ? 'the ' : ''}${PLACE_NAME[place]} is ${money(line)}, so that is ${lower(percent)} of the guideline.`,
        `It is ${[over.length > 0 ? `over ${lineNames(over)}` : '', under.length > 0 ? `at or under ${lineNames(under)}` : ''].filter(Boolean).join(', and ')}.`,
      ].filter(Boolean).join(' '),
      figures: {
        yearly_income: Number(total) / 100,
        percent_of_guideline: lower(percent),
        guideline: Number(line) / 100,
        guideline_year: table.year,
        at_or_under_100: under.includes(LINES[0]),
        at_or_under_138: under.includes(LINES[1]),
        at_or_under_200: under.includes(LINES[2]),
      },
      page: FEE_PAGE,
      source: yearSay(choice, table, null)[0],
      note: [behind ? behind.say.replace('this page', 'ClinX') : '', feeRule(over, under)].filter(Boolean).join(' '),
    });
  },
};

// ---- health_center_picture ----------------------------------------------------------------------

/** How many health centers are named when several fit a name or a place. */
export const MOST_NAMED = 6;
/** How many are named for a ZIP code. Past this the first of them are named, and the page of ZIP codes has them all. */
export const MOST_FOR_A_ZIP = 12;
const ZIPS_PAGE = `${SITE}/health-centers/zip-codes/`;
const plain = (words) => String(words).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’.]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Short forms in the names HRSA prints, as whole words. */
const SHORT = {
  hlth: 'health', ctr: 'center', cntr: 'center', ctrs: 'centers', cntrs: 'centers', svc: 'service', svcs: 'services', srvs: 'services',
  dept: 'department', comm: 'community', cmty: 'community', comnty: 'community', nbhd: 'neighborhood',
};
/** Words a name is written with or without. */
const LEFT_OUT = new Set(['the', 'and', 'inc', 'incorporated', 'corp', 'corporation', 'llc', 'ltd']);
/** Words that many health centers share. They do not tell one center from another. */
const SHARED = new Set('health healthcare community center centers care clinic clinics family medical service services primary department county city state area regional rural neighborhood network association foundation system systems hospital wellness first action program agency of for in at'.split(' '));
/**
 * The words of a health center's name that count: "The Providence Community Hlth Ctrs, Inc." is providence, community, health and
 * centers. "The" counts where it is all that tells a name from any other: "The Health Center".
 */
function nameWords(name) {
  const all = plain(name).split(' ').filter(Boolean).map((word) => SHORT[word] ?? word), words = all.filter((word) => !LEFT_OUT.has(word));
  return all[0] === 'the' && words.length < 3 && words.every((word) => SHARED.has(word)) ? ['the', ...words] : words;
}
/** A name that ends in Inc., LLC or Corp., or holds "doing business as", is the full name of one organization. */
const isFullName = (name) => /\b(?:inc|incorporated|corp|corporation|llc|ltd|dba|d b a)\b/.test(plain(name));
/** True when the words typed are the whole name of this health center, with or without its city and state behind it. */
function isNamed(typed, c) {
  const name = nameWords(c.name).join(' '), said = typed.join(' ');
  // HRSA also prints "PHILADELPHIA, CITY OF" and "HEALTH, TENNESSEE DEPT OF". In every other name the order counts.
  if (typed.at(-1) === 'of') return [...typed].sort().join(' ') === name.split(' ').sort().join(' ');
  if (said === name) return true;
  const short = name.replace(/^the /, '');
  if (!said.startsWith(`${short} `)) return false;
  const place = said.slice(short.length + 1);
  return [c.city, c.state, placeName(c.state), `${c.city} ${c.state}`, `${c.city} ${placeName(c.state)}`].some((words) => nameWords(words).join(' ') === place);
}
/**
 * True when part of a name is enough to know one health center by: a word that sets its name apart was typed, and the name begins
 * with what was typed or has only shared words more. "Thundermist" is enough, and "County of Lake" is not enough for "Citizens of Lake County".
 */
function isKnownBy(typed, c) {
  const name = nameWords(c.name);
  return name.some((word) => typed.includes(word) && !SHARED.has(word)) && (name.join(' ').startsWith(typed.join(' ')) || name.every((word) => typed.includes(word) || SHARED.has(word)));
}
/** The health centers a whole name belongs to. Of "A, Inc. DBA B", B is the name in use, and A is not in the file. */
function namedSo(asked, all) {
  const inUse = nameWords(plain(asked).replace(/^.*\b(?:dba|d b a)\b/, ''));
  return inUse.length > 0 ? all.filter((c) => isNamed(inUse, c)) : [];
}
const where = (c) => `${c.name} (${[c.city, c.state].filter(Boolean).join(', ')})`;
const textOf = (args, name) => {
  if (!given(args[name])) return '';
  if (typeof args[name] !== 'string' && typeof args[name] !== 'number') throw new InputError(`${name} must be text.`);
  return String(args[name]).trim().slice(0, 120);
};

export const healthCenterPicture = {
  name: 'health_center_picture',
  title: 'Where one health center’s patients live',
  description: 'Use this for one federally funded health center’s service area: the ZIP codes most of its patients live in, how many other health centers report patients from them, and what changed. Send a name or HRSA grant number, or a ZIP code to see who serves it. The `page` has the map and a Word draft of the need section.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      health_center: { type: 'string', description: 'Name, or HRSA grant number such as H80CS00057.' },
      city: { type: 'string' },
      state: { type: 'string', description: 'RI or Rhode Island.' },
      zip: { type: 'string', description: 'Five digits: health centers with patients from there.' },
    },
  },
  light: true,
  async run(t, args) {
    const asked = textOf(args, 'health_center');
    const city = plain(textOf(args, 'city'));
    const state = placeCode(textOf(args, 'state')) ?? textOf(args, 'state').toUpperCase();
    const zip = textOf(args, 'zip').replace(/-\d{4}$/, '').padStart(given(args.zip) ? 5 : 0, '0');
    if (!asked && !city && !zip) throw new InputError('Send health_center (a name or an HRSA grant number), or a city and state, or a zip.');
    if (state && !/^[A-Z]{2}$/.test(state)) throw new InputError('Send state as two letters, such as RI.');
    if (zip && !/^\d{5}$/.test(zip)) throw new InputError('Send zip as five digits, such as 02909.');
    const file = await need(t.hc?.pictures, PICTURES_UNREAD);
    const all = [...file.centers, ...file.without];
    const id = asked.toLowerCase().replace(/[\s-]+/g, '');
    const byId = asked ? all.find((c) => c.key.toLowerCase() === id || c.grant_number.toLowerCase() === id) : undefined;
    if (byId) return byId.say ? pictureOf(byId, file) : withoutOf(byId, file);

    const there = [city && textOf(args, 'city'), state, zip].filter(Boolean).join(', ');
    const inPlace = (c) => (!state || c.state === state) && (!city || plain(c.city) === city);
    const fromZip = zip ? new Set((file.zip_codes[zip] ?? '').split(' ').filter(Boolean).map((i) => file.centers[Number(i)])) : null;
    const from = fromZip ? [...fromZip].filter(inPlace) : all.filter(inPlace);
    // A name typed whole is that health center and no other, though a longer name holds the same words.
    const called = asked ? namedSo(asked, all) : [];
    let found = called.filter((c) => from.includes(c));
    if (asked && found.length === 0) {
      const words = nameWords(asked);
      if (words.length === 0) throw new InputError('Send more of the health center’s name, or its grant number, or its city and state.');
      const elsewhere = called.length > 0 ? ` ${called.length === 1 ? 'The one' : 'Some'} with that name: ${called.slice(0, MOST_NAMED).map(numbered).join('; ')}.` : '';
      const no = (named) => `No health center here has the ${named} ${echo(asked)}${there && called.length > 0 ? ` in ${echo(there)}` : ''}.${elsewhere}`;
      if (isFullName(asked)) throw new InputError(`${no('full name')} ${called.length > 0 ? 'Ask again with the grant number if it is the one meant.' : 'Send the words that set the name apart, or its city and state.'}`);
      const holds = (c) => { const whole = ` ${nameWords(`${c.name} ${c.city} ${c.state}`).join(' ')}`; return words.every((word) => whole.includes(` ${word}`)); };
      found = from.filter(holds);
      // One center left may still not be the one meant. It is then named, with its grant number, and its picture is not given.
      if (found.length === 1 && (called.length > 0 || !isKnownBy(words, found[0]))) {
        throw new InputError(`${no('name')} The nearest${there ? ' there' : ''}: ${numbered(found[0])}. Ask again with the grant number of the one meant.`);
      }
    } else if (!asked) {
      found = from;
    }
    if (found.length === 0) {
      if (zip && !asked && !city && !state) throw new InputError(`No health center with a picture reported patients from ${zip} in ${file.year}. Send a name, or a city and state.`);
      throw new InputError(`No health center here matches ${echo([asked, there].filter(Boolean).join(', '))}. Send fewer words of the name, or a city and state.`);
    }
    if (found.length === 1) return found[0].say ? pictureOf(found[0], file) : withoutOf(found[0], file);
    if (zip) return fromOf(found, zip, Boolean(asked || city || state), file);
    const shown = found.slice(0, MOST_NAMED);
    return finished({
      answer: `${found.length} health centers fit. ${found.length > shown.length ? `The first ${shown.length}: ` : ''}${shown.map(where).join('; ')}. Which one?`,
      figures: Object.fromEntries(shown.map((c) => [c.grant_number || c.key, c.name])),
      page: `${SITE}${file.page}`,
      source: file.source,
      note: 'Ask again with the grant number of one of them.',
    });
  },
};

const numbered = (c) => `${where(c)}, grant number ${c.grant_number || c.key}`;
/** The health centers that reported patients from one ZIP code: all by name, or the first of them and the page that has them all. */
function fromOf(found, zip, narrowed, file) {
  const all = found.length <= MOST_FOR_A_ZIP;
  const shown = all ? found : found.slice(0, MOST_NAMED);
  return finished({
    answer: `${found.length} health centers${narrowed ? ' that fit' : ''} reported patients from ${zip} in ${file.year}${all ? ': ' : `. The first ${shown.length}: `}${shown.map(where).join('; ')}.${all ? '' : ` The page lists every health center that reported patients from ${zip}.`}`,
    figures: { zip, year: file.year, health_centers: found.length },
    page: `${ZIPS_PAGE}#${zip}`,
    source: file.source,
    note: 'Ask again with one name to see where its patients live.',
  });
}

const SHARE_OF = 'The share is of patients in ZIP codes with a printed count.';
function pictureOf(c, file) {
  const [lives, others, change] = c.say;
  const town = ([zip, name, count]) => `${zip}${name ? ` ${name}` : ''} ${count.toLocaleString('en-US')}`;
  return finished({
    answer: `${where(c)}: ${lower(lives)} Patients in ${file.year}${c.first.length > 1 ? ', largest first' : ''}: ${c.first.map(town).join(', ')}. ${others} ${change} The page has the map and a Word draft of the need section.`,
    figures: {
      grant_number: c.grant_number,
      year: file.year,
      zip_codes: c.zip_codes,
      ...Object.fromEntries(c.first.map(([zip, , count]) => [`patients_${zip}`, count])),
      other_health_centers: c.others,
    },
    page: `${SITE}${file.page}${c.key.toLowerCase()}/`,
    source: file.source,
    note: SHARE_OF,
  });
}
function withoutOf(c, file) {
  const late = c.last_year < file.year;
  return finished({
    answer: `${where(c)}: ClinX has no map of where its patients live. ${late ? `ClinX holds no ${file.year} report for it; the last one is for ${c.last_year}.` : `${c.why}.`} Its reports are on the page.`,
    figures: { grant_number: c.grant_number, last_report: c.last_year },
    page: `${SITE}${c.page}`,
    source: file.source,
  });
}

// ---- when_a_law_is_broken -----------------------------------------------------------------------

/** Where the courts stand on a law, in the page's words. It is part of every answer about a law. */
const courtOf = (law, file) => law.court ?? file.no_ruling;
const courtsSay = (law, file) => (law.court ? `The courts: ${lower(law.court.says)}` : file.no_ruling.says);
const named = (law) => (law.agencies.length > 0 ? `It names ${listed(law.agencies.map(({ name }) => (/^(District|State's) attorney$/i.test(name) ? `a ${lower(name)}` : /^the /i.test(name) ? name : `the ${name}`)))}.` : law.no_enforcer);

/**
 * The ways of telling one law, from the fullest to the shortest. The page has what a shorter one leaves out: what each agency
 * can do, and the amounts past the first. What a suit can win, why there is none, and who an office takes complaints from are never left out.
 */
const TELLINGS = [
  (law) => [law.sue, law.sue_more, ...law.agencies.map((a) => a.says), law.no_enforcer, ...law.amounts, law.complaint, law.complaint_note],
  (law) => [law.sue, law.sue_more, named(law), ...law.amounts, law.complaint, law.complaint_note],
  (law) => [law.sue, law.sue_more, named(law), ...law.amounts.slice(0, 1), law.amounts.length > 1 ? 'The page has the other amounts.' : '', law.complaint, law.complaint_note],
];
const joined = (parts) => parts.filter(Boolean).join(' ');
/** The most words before a shorter telling is taken. Some parts are never cut, so an answer can be longer. */
const MOST_WORDS = 90;
const wordsIn = (words) => words.split(/\s+/).length;
/** "Reporting, Medicaid" as the end of "a law about". */
const kinds = (law) => listed(law.about.split(', ').map((kind) => (kind === 'Study' ? 'a study' : kind.startsWith('Medicaid') ? kind : lower(kind))));
/** One law among several, in a line or two. */
const brief = (law, file) => `${law.law}, about ${kinds(law)}. May the clinic sue: ${law.clinic_may_sue}. The pharmacy: ${law.pharmacy_may_sue}. ${named(law)} Courts: ${courtOf(law, file).lead}`;

/** The words of a law's name, however it is written: "HB1473", "H.B. 1473" and "House Bill 1473" are the same, and so are "ch. 319" and "chapter 319". */
const lawWords = (value) =>
  plain(value)
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/\bhouse bill\b/g, 'hb').replace(/\bsenate bill\b/g, 'sb').replace(/\bch\b/g, 'chapter').replace(/\bpa\b/g, 'public act').replace(/\bpl\b/g, 'public law')
    .split(' ')
    .filter((word) => word && !['of', 'the', 'no'].includes(word));
const isYear = (word) => /^(?:19|20)\d\d$/.test(word);
/** True when the words stand side by side in the name. A year may stand anywhere, in the name or beside the law's number. */
function isCalled(words, name, law) {
  const whole = lawWords(name), run = words.filter((word) => !isYear(word));
  return run.length > 0 && ` ${whole.filter((word) => !isYear(word)).join(' ')} `.includes(` ${run.join(' ')} `) && words.filter(isYear).every((year) => whole.includes(year) || lawWords(law.law).includes(year));
}
/**
 * The laws a person means, each with the other name it was found by. The number the table goes by comes first: "HB 1881".
 * Only when no law has it are the other names in the table read: "Act 1103", a place in the code, a short title.
 */
export function lawsCalled(laws, asked) {
  const words = lawWords(asked);
  if (words.length === 0) return laws.map((law) => ({ law }));
  const byNumber = laws.filter((law) => law.law_id === asked.toLowerCase() || words.every((word) => lawWords(law.law).includes(word)));
  if (byNumber.length > 0) return byNumber.map((law) => ({ law }));
  return laws.map((law) => ({ law, name: law.other_names.find((name) => isCalled(words, name, law)) })).filter(({ name }) => name);
}

export const whenALawIsBroken = {
  name: 'when_a_law_is_broken',
  title: 'Who can act when a state’s 340B law is broken',
  description: 'Use this when a drug maker, insurer or benefit manager may have broken a state’s 340B law. Says for each law whether the clinic or the pharmacy may sue, which agency can act, the amounts, where a complaint goes, and where the courts stand. Read out `answer`, the part on the courts included.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['state'],
    properties: {
      state: { type: 'string', description: 'ND or North Dakota.' },
      law: { type: 'string', description: 'One law by its bill or act number, such as HB 1473 or Act 1103, when the state has several.' },
    },
  },
  light: true,
  async run(t, args) {
    const asked = textOf(args, 'state');
    if (!asked) throw new InputError('Send state: two letters, such as ND.');
    const file = await need(t.pages?.broken, PAGE_UNREAD.broken);
    const state = file.byState.get(placeCode(asked));
    if (!state) throw new InputError('This covers the 50 states and the District of Columbia. Send state as two letters, such as ND.');
    const laws = file.laws.filter((law) => law.state === state.state);
    const source = `ClinX’s reading of the laws and rulings, ${dayWords(file.court_rulings_looked_for_on)}. Not legal advice.`;
    if (laws.length === 0) {
      return finished({ answer: `${state.name}: no 340B law in ClinX’s table. ${file.federal.say}`, figures: { state: state.state, laws: 0 }, page: `${SITE}${file.federal.page}`, source });
    }
    const called = lawsCalled(laws, textOf(args, 'law'));
    const found = called.map(({ law }) => law);
    if (found.length === 0) throw new InputError(`${state.name} has no law ${echo(textOf(args, 'law'))} in the table. It has: ${laws.map((law) => law.law).join('; ')}.`);
    const silent = found.some((law) => [law.clinic_may_sue, law.pharmacy_may_sue].includes('not said'));
    const note = silent ? file.not_said : undefined;
    if (found.length === 1) {
      const { law, name } = called[0];
      const told = TELLINGS.map((tell) => joined([`ClinX on ${state.name}’s ${law.law}${name ? `, ${name}` : ''}, about ${kinds(law)}.`, ...tell(law), courtsSay(law, file)]));
      return finished({
        answer: told.find((words) => wordsIn(words) <= MOST_WORDS) ?? told[told.length - 1],
        figures: { law_id: law.law_id, clinic_may_sue: law.clinic_may_sue, pharmacy_may_sue: law.pharmacy_may_sue, ...(law.complaint_page ? { complaint_page: law.complaint_page } : {}) },
        page: `${SITE}${law.page}`,
        source,
        note,
      });
    }
    return finished({
      answer: `ClinX’s table has ${countOf(found.length, 'law', 'laws')} of ${state.name}. ${found.map((law) => brief(law, file)).join(' ')} Ask about one law for the amounts and where a complaint goes.`,
      figures: { laws: found.length },
      page: `${SITE}${state.page}`,
      source,
      note,
    });
  },
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dayWords = (day) => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
