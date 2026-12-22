// How Medicare and Medicaid pay health centers: the questions the server can answer, from the files
// in src/health-centers.js (rate.json, cost-reports.json and medicaid.json under
// clinx.org/data/health-centers/medicare/).
//
// In plain words:
//   - medicare_health_center_rate gives Medicare's national per-visit rate for health centers each
//     year, with the sentence from CMS that states it. The one figure ClinX works out is the rate
//     times an area's factor, given in full and labelled as ClinX's arithmetic.
//   - get_health_center_cost_report gives a Rhode Island or Massachusetts health center's Medicare
//     cost reports, each number as filed with its worksheet, line and column. No number is added to
//     another and no health center is compared with another.
//   - state_medicaid_health_center_payment gives a state's Medicaid payment fields only where each
//     was confirmed against a saved copy of the state's own document. Every other field says it is
//     not confirmed, and a state not read says so. It never guesses.
//
// Every tool only reads. None of this is billing, coding or legal advice.

import { InputError, SITE, countOf, echo, fitRows, leftOutForSize, oneOf, said, wholeNumber, yearOf } from './inputs.js';

const unread = (what) => `${what} could not be read just now, so this question cannot be answered. The other tools still work. Try again in a minute.`;
export const MEDICARE_UNREAD = {
  rate: unread('The table of Medicare\'s rate'),
  reports: unread('The table of Medicare cost reports'),
  medicaid: unread('The table of Medicaid payment fields'),
};

const RATE_PAGE = `${SITE}/health-centers/medicare-medicaid/`;
const DATA = `${SITE}/data/health-centers/medicare/`;
const NOT_ADVICE = 'Public information about how Medicare and Medicaid pay health centers. Not billing, coding or legal advice.';
const GROUPS = ['cost', 'medicare', 'revenue', 'visits'];
const GROUP_MEANS = {
  cost: 'costs, Worksheet A',
  medicare: 'Medicare\'s payments, Worksheet E',
  revenue: 'revenue and other income, Worksheet F-1',
  visits: 'visits, Worksheet S-3 Part I',
};
const TIE_MEANS = {
  exact_grant: 'The report\'s grant number field holds this health center\'s exact grant number.',
  hand_checked: 'Tied by a check written down with its reason.',
  not_tied: 'Not tied to a health center in the ClinX records: the report names no grant number ClinX can match, and no check ties it.',
};

async function need(get, message) {
  let got;
  try {
    got = get ? await get() : null;
  } catch {
    got = null;
  }
  if (!got?.value) throw new InputError(message);
  return got.value;
}

/**
 * Two decimals written as text, multiplied exactly. Nothing is rounded: the answer keeps every
 * digit, so 224.89 × 1.044 is 234.78516.
 */
export function times(a, b) {
  const parts = (x) => {
    const [whole, frac = ''] = x.split('.');
    return { digits: BigInt(`${whole}${frac}`), places: frac.length };
  };
  const p = parts(a);
  const q = parts(b);
  const places = p.places + q.places;
  const all = (p.digits * q.digits).toString().padStart(places + 1, '0');
  const whole = all.slice(0, all.length - places);
  const frac = all.slice(all.length - places).replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : whole;
}

function stateOf(args, allowed) {
  if (args.state === undefined || args.state === '') return undefined;
  const code = typeof args.state === 'string' ? args.state.trim().toUpperCase() : '';
  if (!/^[A-Z]{2}$/.test(code)) throw new InputError('state must be a two-letter code, such as RI');
  if (allowed && !allowed.includes(code)) throw new InputError(`area factors are held for ${allowed.join(' and ')} only`);
  return code;
}

const localityName = (raw) => raw.replace(/^\d+\s+/, '').toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\bOf\b/g, 'of');

// ---- The rate ------------------------------------------------------------------------------------

const medicareRate = {
  name: 'medicare_health_center_rate',
  title: 'Medicare\'s per-visit rate for health centers',
  description: 'Medicare\'s national per-visit rate for federally qualified health centers (the FQHC PPS base rate) each year from 2020, with the change from the year before and the sentence from CMS that states the rate, the document, its date and its address. With state (RI or MA), it also gives each area\'s factor (the FQHC geographic adjustment factor) where CMS\'s factor files for that year are held, and the rate times the factor, labelled as ClinX\'s arithmetic and not rounded. For 2026 and 2027 it also gives the physician fee schedule\'s conversion factor, quoted from the same rule.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      year: { type: 'integer', minimum: 1990, maximum: 2100, description: 'One calendar year, such as 2027. Default: every year held.' },
      state: { type: 'string', description: 'RI or MA, for the area factors.' },
    },
  },
  async run(t, args) {
    const year = yearOf(args);
    const rate = await need(t.hc?.medicareRate, MEDICARE_UNREAD.rate);
    const state = stateOf(args, [...new Set(rate.factors.map((f) => f.state))].sort());
    const held = rate.rates.map((r) => r.calendar_year);
    if (year !== undefined && !held.includes(year)) throw new InputError(`the rate is held for ${held[0]} to ${held[held.length - 1]}; ${echo(args.year)} is not among them`);
    const rows = rate.rates.filter((r) => year === undefined || r.calendar_year === year);
    const factorsFor = (y) => rate.factors.filter((f) => f.calendar_year === y && f.state === state);
    const answer = {
      rates: rows.map((r) => {
        const factors = state ? factorsFor(r.calendar_year) : [];
        return said({
          year: Number(r.calendar_year),
          base_rate_usd: r.base_rate_usd,
          change_percent: r.change_percent,
          update_percent_stated_by_cms: r.update_percent_stated,
          quote: r.quote,
          source_document: r.source_document,
          source_url: r.source_url,
          source_date: r.source_date,
          retrieved: r.retrieved_on,
          area_factors: factors.length > 0
            ? factors.map((f) => said({ area: localityName(f.locality), factor: f.gaf, rate_times_factor_usd: times(r.base_rate_usd, f.gaf), factor_file: f.source_file, factor_url: f.source_url }))
            : undefined,
          area_factors_held: state && factors.length === 0 ? `No area factor file is held for ${r.calendar_year}. Factors are held for ${[...new Set(rate.factors.map((f) => f.calendar_year))].join(' and ')}.` : undefined,
        });
      }),
    };
    const fees = rate.fees.filter((f) => year === undefined || f.calendar_year === year);
    return said({
      ...answer,
      physician_fee_schedule: fees.length > 0
        ? fees.map((f) => said({ year: Number(f.calendar_year), conversion_factor_usd: f.conversion_factor, which: f.which, change_percent_stated: f.change_percent_stated, quote: f.quote, source_document: f.source_document, source_url: f.source_url }))
        : undefined,
      change_means: 'change_percent is the change from the year before, worked out from the two rates to a tenth of a point. It is checked against the update CMS states for that year (update_percent_stated_by_cms).',
      rate_times_factor_means: state ? 'rate_times_factor_usd is ClinX\'s arithmetic: the base rate times the area factor, every digit kept, not rounded. CMS\'s payment for a visit also depends on other adjustments, such as a new patient or an initial Medicare visit, and on the health center\'s own charge.' : undefined,
      clinx_page: RATE_PAGE,
      download: `${DATA}rate.csv`,
      note: NOT_ADVICE,
    });
  },
};

// ---- The cost reports ----------------------------------------------------------------------------

function reportOut(r, kept) {
  const empty = kept.filter((m) => r[m.code] === '').map((m) => m.code);
  return said({
    ccn: r.ccn,
    fiscal_year_begin: r.fy_begin,
    fiscal_year_end: r.fy_end,
    report_status: r.status,
    cms_file_year: Number(r.file_year),
    cms_record: r.rpt_rec_num,
    filed_as: said({ name: r.name_as_filed, street: r.street_as_filed, city: r.city_as_filed, zip: r.zip_as_filed, grant_field: r.grant_field_as_filed }),
    health_center: r.health_center,
    grant_number: r.grant_number,
    tie: r.tie || 'not_tied',
    tie_reason: r.tie_reason,
    figures_as_filed: Object.fromEntries(kept.filter((m) => r[m.code] !== '').map((m) => [m.code, r[m.code]])),
    no_entry: empty.length > 0 ? empty : undefined,
  });
}

const getCostReport = {
  name: 'get_health_center_cost_report',
  title: 'A health center\'s Medicare cost reports',
  description: 'The Medicare cost reports (Form CMS-224-14) of one Rhode Island or Massachusetts health center, newest fiscal year first, by its key or grant number from find_health_centers, or by a Medicare number (CCN). Each report gives its CCN, fiscal year, report status, how it is tied to the health center (exact_grant: the report\'s grant field holds the exact grant number; hand_checked: a written check with its reason) and each kept figure exactly as filed, keyed by a code that figures_mean explains with the form\'s own words and its worksheet, line and column: costs, Medicare\'s payments, revenue by payer and visits. No figure is added to another. A report covers the health center\'s own fiscal year, which is often July to June.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      health_center: { type: 'string', description: 'The health center\'s key (for example 010580) or its grant number (for example H80CS00001).' },
      ccn: { type: 'string', description: 'A Medicare number (CCN) of six digits, such as 411801. A report found by CCN alone may not be tied to a health center.' },
      year: { type: 'integer', minimum: 1990, maximum: 2100, description: 'Only reports whose fiscal year ends in this year.' },
      group: { type: 'string', enum: GROUPS, description: 'Only one group of figures: cost (Worksheet A), medicare (Worksheet E), revenue (Worksheet F-1) or visits (Worksheet S-3).' },
      limit: { type: 'integer', minimum: 1, maximum: 40, description: 'How many reports to return (default 10).' },
    },
  },
  async run(t, args) {
    const asked = typeof args.health_center === 'string' ? args.health_center.trim().toLowerCase() : '';
    const ccn = typeof args.ccn === 'string' ? args.ccn.trim() : '';
    if (args.health_center !== undefined && typeof args.health_center !== 'string') throw new InputError('health_center must be text');
    if (args.ccn !== undefined && typeof args.ccn !== 'string') throw new InputError('ccn must be text');
    if (!asked && !ccn) throw new InputError('give health_center (a key or grant number; find_health_centers returns both) or ccn (a Medicare number)');
    if (asked && ccn) throw new InputError('give health_center or ccn, not both');
    if (ccn && !/^\d{6}$/.test(ccn)) throw new InputError('ccn must be six digits, such as 411801');
    const year = yearOf(args);
    const group = oneOf(args, 'group', GROUPS);
    const limit = wholeNumber(args, 'limit', 1, 40, 10);
    const book = await need(t.hc?.costReports, MEDICARE_UNREAD.reports);
    const found = ccn ? book.byCcn.get(ccn) : book.byCenter.get(asked) ?? book.byGrant.get(asked);
    if (!found) {
      throw new InputError(ccn
        ? `no report with the Medicare number ${echo(args.ccn)} is in CMS's file for Rhode Island and Massachusetts`
        : `no Medicare cost report is tied to ${echo(args.health_center)}. Cost reports are held for Rhode Island and Massachusetts health centers, tied only by exact grant number or a written check; use find_health_centers for the key`);
    }
    const all = [...found].sort((a, b) => b.fy_end.localeCompare(a.fy_end) || a.ccn.localeCompare(b.ccn));
    const matched = all.filter((r) => year === undefined || r.fy_end.startsWith(year));
    if (matched.length === 0) throw new InputError(`no report ends its fiscal year in ${year}; the fiscal years end in: ${[...new Set(all.map((r) => r.fy_end.slice(0, 4)))].join(', ')}`);
    const wanted = matched.slice(0, limit);
    const centers = [...new Set(wanted.map((r) => r.health_center).filter(Boolean))];
    const kept = book.measures.filter((m) => group === undefined || m.group === group);
    const write = (rows) => said({
      health_center: centers.length === 1 ? said({ key: centers[0], grant_number: rows[0]?.grant_number, clinx_page: `${SITE}/health-centers/records/${centers[0].toLowerCase()}/#medicare` }) : undefined,
      reports_found: matched.length,
      figures_mean: Object.fromEntries(kept.map((m) => [m.code, `${m.label} (${m.where})`])),
      reports: rows.map((r) => reportOut(r, kept)),
      group: group ? GROUP_MEANS[group] : undefined,
      tie_means: TIE_MEANS,
      care: [
        'A cost report covers the health center\'s own fiscal year, which is often July to June. HRSA\'s reports cover a calendar year. They are not the same year.',
        'Each figure is as filed. A center can change how it fills in a line from one year to the next, so a jump between years can come from the form, not the money.',
        'No figure is added to another, across lines or across reports.',
      ],
      source: said({ document: 'CMS, Health center cost report file (Form CMS-224-14, HCRIS)', page: book.page, file: book.source.url, retrieved: book.source.retrieved_utc, sha256: book.source.sha256 }),
      download: `${DATA}cost-reports.csv`,
      note: [leftOutForSize(rows, wanted, matched.length, 'year, group or limit'), matched.length > wanted.length && rows.length === wanted.length ? `${countOf(matched.length - wanted.length, 'older report is', 'older reports are')} not given; raise limit or give year.` : '', NOT_ADVICE].filter(Boolean).join(' '),
    });
    return fitRows(wanted, write);
  },
};

// ---- Medicaid --------------------------------------------------------------------------------------

const FIELD_MEANS = {
  method: 'How the state pays a health center: the prospective payment system, an alternative method, or both.',
  base_rate: 'How each health center\'s base rate was set.',
  yearly_update: 'How the rate is raised each year, and when.',
  scope_change: 'How a rate changes when a health center\'s services change.',
  managed_care: 'How the state makes up the difference when a managed care plan pays less (the wrap-around).',
  billable_visit: 'What counts as a visit the state pays for.',
  published_rates: 'Where the state publishes each health center\'s rate.',
};

const stateMedicaid = {
  name: 'state_medicaid_health_center_payment',
  title: 'How a state\'s Medicaid pays health centers',
  description: 'A state\'s Medicaid payment to federally qualified health centers, field by field: the method, how the base rate was set, the yearly update, scope changes, the managed care wrap-around, what counts as a visit, and where rates are published. A field is given with its value only when confirmed: its verbatim quote was matched against a saved copy of the state\'s own document and an independent checker agreed. Then it carries the document, state plan number, page, effective day, the day last verified and the day next due. A field not confirmed gives no value, only why. A state not yet read says so. It never guesses.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['state'],
    properties: {
      state: { type: 'string', description: 'A two-letter state code, such as RI.' },
    },
  },
  async run(t, args) {
    if (args.state === undefined || args.state === '') throw new InputError('state is required: a two-letter code, such as RI');
    const state = stateOf(args);
    const table = await need(t.hc?.medicaid, MEDICARE_UNREAD.medicaid);
    const rows = table.states[state];
    const read = Object.keys(table.states).sort();
    if (!rows) {
      return {
        state,
        status: 'not_read_yet',
        note: `ClinX has not read ${state}'s Medicaid payment to health centers yet, so nothing is given. States read so far: ${read.join(', ') || 'none'}. ${NOT_ADVICE}`,
      };
    }
    const confirmed = rows.filter((r) => r.status === 'confirmed').length;
    return {
      state,
      confirmed: `${confirmed} of ${rows.length} fields`,
      fields: rows.map((r) => (r.status === 'confirmed'
        ? said({
          field: r.field,
          means: FIELD_MEANS[r.field],
          status: 'confirmed',
          value: r.value,
          quote: r.quote,
          document: r.document,
          state_plan_amendment: r.spa,
          page: r.page,
          effective: r.effective_date,
          source_url: r.source_url,
          saved_copy_sha256: r.saved_copy_sha256,
          last_verified: r.last_verified,
          next_check: r.next_check,
        })
        : said({ field: r.field, means: FIELD_MEANS[r.field], status: 'not_confirmed', why: r.note }))),
      how_confirmed: 'A field is confirmed only when its verbatim quote is found in a saved copy of the state\'s own document, the value says no more than the quote, and an independent checker agreed. Two readers agreeing is not enough.',
      note: NOT_ADVICE,
    };
  },
};

export const MEDICARE_TOOLS = [medicareRate, getCostReport, stateMedicaid];

/** The part of about_the_data that describes the Medicare and Medicaid files. */
export async function aboutMedicare(t) {
  let rate;
  let book;
  let medicaid;
  try {
    rate = (await t.hc?.medicareRate?.())?.value;
  } catch { /* said below */ }
  try {
    book = (await t.hc?.costReports?.())?.value;
  } catch { /* said below */ }
  try {
    medicaid = (await t.hc?.medicaid?.())?.value;
  } catch { /* said below */ }
  return said({
    what: 'How Medicare and Medicaid pay health centers: Medicare\'s per-visit rate each year with CMS\'s own sentence for it, the Rhode Island and Massachusetts Medicare cost reports as filed, and each state\'s Medicaid payment fields read so far.',
    rate_years: rate ? rate.rates.map((r) => Number(r.calendar_year)) : MEDICARE_UNREAD.rate,
    cost_reports: book
      ? said({ reports: book.reports.length, states: book.source.states, tied_health_centers: book.byCenter.size, cms_file_retrieved: book.source.retrieved_utc })
      : MEDICARE_UNREAD.reports,
    medicaid_states_read: medicaid ? Object.keys(medicaid.states).sort() : MEDICARE_UNREAD.medicaid,
    tools: 'medicare_health_center_rate, get_health_center_cost_report, state_medicaid_health_center_payment',
    page: RATE_PAGE,
    downloads: DATA,
    note: NOT_ADVICE,
  });
}
