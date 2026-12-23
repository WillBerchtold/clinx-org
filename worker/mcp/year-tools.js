// The yearly figures of health centers, and which lines of their report cannot be read across years.
//
// In plain words: get_health_center_report gives one report for one year, cell by cell. The question
// people bring is more often "how did this change?", and it has a trap: HRSA sometimes changes what a
// line counts. The site has pages that do that reading with care (grants, insurance, dental and other
// care, medication for opioid use disorder, and how the report itself changed). This tool gives the
// rows behind those pages, with the limits they print.
//
//   - A row is a row of a file the page offers for download. Nothing is worked out here.
//   - A total for a state or the country adds up printed counts only. A withheld count is given as
//     withheld and a line left empty as "no entry". A total the page leaves out is not in the files
//     this tool reads.
//   - No health center is put in the order of a figure, and a state's answer does not list its health
//     centers beside each other: it gives the state's rows, how many there are and where they are.
//
// The files are small ones the site writes for each state, one for the country and one for the changes
// of the report. Their names and shapes are in src/health-centers.js.

import { YEAR_TOPICS } from './health-centers.js';
import { InputError, SITE, clip, countOf, echo, fitRows, holds, leftOutForSize, maybe, need, oneOf, said, tally, text, unread, words } from './inputs.js';

export const YEARS_UNREAD = {
  years: unread('The file of yearly figures'),
  changes: unread('The list of how the report changed'),
};

const COUNTRY = 'us';
const CHANGES = 'report-changes';
export const TOPICS = [...YEAR_TOPICS, CHANGES];

const rowsOf = (block) => block.rows.map((row) => Object.fromEntries(block.columns.map((name, i) => [name, row[i]])));
const page = (path) => `${SITE}${path}`;
export const tableKey = (value) => text(value).trim().replace(/^table\s*/, '').replace(/\s+/g, '');
export const lineKey = (value) => text(value).trim().replace(/^(line|question)\s*/, '').replace(/^l(?=\d)/, '').replace(/\s+/g, '');
/** The line of the form that a cell belongs to, from HRSA's name for the cell: T6B_L19_Ca is on line 19. */
export const formLine = (uiid) => /^t[0-9a-z]+?_l([0-9a-z.]+?)(?:_.+)?$/.exec(text(uiid))?.[1];
const onLine = (row, table, line) => (table === undefined || tableKey(row.table) === table) && (line === undefined || row.lines.some((one) => lineKey(one) === line));

const CAUTION = 'Figures are as health centers reported them to HRSA. ClinX does not rank or judge a health center, and a withheld count stays withheld.';

async function yearsOf(t, code) {
  try {
    return await t.hc.years(code);
  } catch {
    throw new InputError(YEARS_UNREAD.years);
  }
}

/** The figures of one health center, a state or the country, on one topic. */
async function figures(t, topic, args) {
  let center;
  if (args.health_center !== undefined && args.health_center !== '') {
    if (typeof args.health_center !== 'string') throw new InputError('health_center must be text: a key or a grant number; find_health_centers returns both');
    const records = await need(t.hc?.records, unread('The list of health centers'));
    const asked = args.health_center.trim().toLowerCase();
    center = records.byKey.get(asked) ?? records.byGrant.get(asked);
    if (!center) throw new InputError(`no health center with the key or grant number ${echo(args.health_center)}; use find_health_centers to look one up`);
  }
  const code = center ? center.state : stateOf(args.state) ?? COUNTRY;
  if (!center && code !== COUNTRY) {
    const records = await need(t.hc?.records, unread('The list of health centers'));
    if (!records.states.includes(code)) throw new InputError(`ClinX holds no health center reports for ${code}. The states held are: ${records.states.join(', ')}`);
  }
  const file = await yearsOf(t, code);
  const held = file.topics[topic];
  // What a column counts, for the columns that are in the answer.
  const meant = (rows) => {
    const own = Object.entries(held.what_the_columns_are ?? {}).filter(([name]) => rows.some((row) => name in row));
    return own.length ? { what_the_columns_are: Object.fromEntries(own) } : {};
  };
  const closing = {
    ...(topic === 'opioid' ? { whose_patients_hrsa_asked_for: held.whose_patients } : {}),
    source: file.source,
    read_on: file.read_on,
    read_with_care: held.limits,
  };

  if (center) {
    const rows = rowsOf(held.centers).filter((row) => row.health_center === center.key).map(({ health_center: _key, ...row }) => row);
    if (rows.length === 0) throw new InputError(YEARS_UNREAD.years);
    const records = page(center.page ?? `/health-centers/records/${center.key.toLowerCase()}/`);
    return {
      topic,
      what: held.about,
      health_center: said({ key: center.key, grant_number: center.grant_number, name: center.name, city: center.city, state: center.state }),
      years: rows,
      ...meant(rows),
      clinx_page: topic === 'opioid' ? records : page(topic === 'care' ? held.centers_page : `${held.page}#c-${center.key.toLowerCase()}`),
      its_records: records,
      ...closing,
      note: CAUTION,
    };
  }
  const [first, last] = [file.years[0], file.years.at(-1)];
  return {
    topic,
    what: held.about,
    place: file.name,
    ...(held.state === null ? { not_shown: held.state_note } : { rows: rowsOf(held.state), about_the_rows: held.state_note, ...meant(rowsOf(held.state)) }),
    ...(held.changes ? { change_at_the_same_health_centers: held.changes.rows.length ? rowsOf(held.changes) : 'The page gives none for this state.' } : {}),
    ...(held.same_health_centers ? { same_health_centers: rowsOf(held.same_health_centers) } : {}),
    clinx_page: page(held.page),
    downloads: page(held.files),
    ...closing,
    next: code === COUNTRY
      ? 'Ask again with state for one state, or with health_center for one health center.'
      : `${countOf(file.health_centers, 'health center here has', 'health centers here have')} a report in at least one year from ${first} to ${last}. Ask again with health_center for one of them: find_health_centers with state ${code} gives their keys.`,
    note: CAUTION,
  };
}

function stateOf(value) {
  if (value === undefined || value === '') return undefined;
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!/^[A-Z]{2}$/.test(code)) throw new InputError('state must be a two-letter code, such as RI');
  return code === COUNTRY.toUpperCase() ? COUNTRY : code;
}

const CUT_NOTE = 'narrow it with table, line or text, or open the page for all of them';
const wholeChange = ({ find: _find, table: _table, lines: _lines, ...row }) => row;
const shortChange = ({ report_year, where, about, why }) => said({ report_year, where, about, why });
/** Rows that say the same thing are said once: a title and a column heading often changed for one reason. */
const once = (rows) => [...new Map(rows.map((row) => [JSON.stringify(row), row])).values()];

/** Which lines of the report changed, all in short or those asked about. */
async function changes(t, args) {
  for (const name of ['table', 'line']) if (args[name] !== undefined && typeof args[name] !== 'string') throw new InputError(`${name} must be text`);
  const needles = words(args);
  const table = args.table?.trim() ? tableKey(args.table) : undefined;
  const line = args.line?.trim() ? lineKey(args.line) : undefined;
  if (line !== undefined && table === undefined) throw new InputError('line goes with table: the same line number stands in several tables. For example table "Table 6B" and line "19"');
  const file = await need(t.hc?.changes, YEARS_UNREAD.changes);
  const other = file.readings.other;
  const narrowed = table !== undefined || needles.length > 0;
  const fits = (words_) => (row) => onLine(row, table, line) && holds(text(words_(row)), needles);
  const asked = file.changes.filter(narrowed ? fits((row) => `${row.where} ${row.about ?? ''} ${row.find ?? ''}`) : (row) => row.reading === other);
  const breaks = file.breaks_without_new_words.filter(fits((row) => `${row.table} ${row.about}`));
  const ended = file.ended.filter(fits((row) => `${row.table} ${row.asked}`));
  const all = narrowed ? asked.map(wholeChange) : once(asked.map(shortChange));
  const rows = clip(all, args.limit ?? 40);
  return fitRows(rows, (shown) => said({
    topic: CHANGES,
    what: file.about,
    years: file.years,
    ...(narrowed ? { matched: asked.length, by_reading: tally(asked, (row) => row.reading) } : { lines_of_the_first_year: file.lines_of_the_first_year }),
    [narrowed ? 'changes_in_hrsas_words' : 'lines_that_no_longer_count_the_same']: shown,
    same_words_but_a_break: breaks,
    lines_that_ended: ended,
    ...(narrowed && asked.length + breaks.length + ended.length === 0 ? { nothing_listed: 'The list has no change for this. That is not proof that every year counts the same thing.' } : {}),
    clinx_page: page(file.page),
    downloads: page(file.files),
    source: file.source,
    read_on: file.read_on,
    read_with_care: file.limits,
    note: [
      leftOutForSize(shown, rows, all.length, 'table, line or text'),
      rows.length < all.length && shown.length === rows.length ? `Showing ${rows.length} of ${all.length}: ${CUT_NOTE}.` : '',
      narrowed ? '' : `Only the changes read as "${other}" are here, in short. Give table, line or text for HRSA's words before and after, and for the new labels and the changes that can be read either way.`,
    ].filter(Boolean).join(' '),
  }));
}

export const healthCenterYears = {
  name: 'health_center_years',
  title: 'Health centers, year by year',
  description: 'Yearly figures of one health center, a state or the country (give neither for the country), from the reports to HRSA. topic: grants (base grant, COVID-19 money, all health center grants), insurance (patients by kind of insurance), care (dental patients, care at schools, prenatal care given or only referred), opioid (patients on medication for opioid use disorder), or report-changes (which lines of the report cannot be compared across years, with HRSA\'s words before and after). Withheld counts stay withheld, and each answer says where a question changed. Use get_health_center_report for any other line of a report.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['topic'],
    properties: {
      topic: { type: 'string', enum: TOPICS },
      health_center: { type: 'string', description: 'A key or grant number from find_health_centers.' },
      state: { type: 'string', description: 'Two-letter code of a state or territory, instead of health_center.', pattern: '^[A-Za-z]{2}$' },
      table: { type: 'string', description: 'For report-changes: one table, such as Table 6B.' },
      line: { type: 'string', description: 'For report-changes, with table: one line, such as 19.' },
      text: { type: 'string', description: 'For report-changes: words to look for, such as mammogram.' },
      limit: { type: 'integer', minimum: 1, maximum: 100, description: 'For report-changes: how many changes to return (default 40).' },
    },
  },
  async run(t, args) {
    const topic = oneOf(args, 'topic', TOPICS);
    if (!topic) throw new InputError(`topic is required, one of: ${TOPICS.join(', ')}`);
    const given = (name) => args[name] !== undefined && args[name] !== '';
    if (topic === CHANGES) {
      if (given('health_center') || given('state')) throw new InputError('report-changes is about HRSA\'s form, which is the same for every health center: give it without health_center and state');
      return changes(t, args);
    }
    if (['table', 'line', 'text', 'limit'].some(given)) throw new InputError('table, line, text and limit go with topic report-changes. For one table of one report use get_health_center_report');
    if (given('health_center') && given('state')) throw new InputError('give health_center or state, not both');
    return figures(t, topic, args);
  },
};

/**
 * For get_health_center_report: what to know before setting the lines of an answer beside another
 * year. `lines` are the line names in the answer. Nothing when the list says nothing about them.
 */
export async function acrossYears(t, table, lines) {
  const file = await maybe(t.hc?.changes);
  if (!file) return { across_years: { unavailable: YEARS_UNREAD.changes } };
  const wanted = new Set(lines.map(lineKey));
  const here = (row) => tableKey(row.table) === tableKey(table) && row.lines.some((line) => wanted.has(lineKey(line)));
  const only = (row) => row.lines.filter((line) => wanted.has(lineKey(line)));
  const other = file.changes.filter((row) => here(row) && row.reading === file.readings.other);
  const breaks = file.breaks_without_new_words.filter(here);
  const ended = file.ended.filter(here);
  if (other.length + breaks.length + ended.length === 0) return {};
  // A line whose title and column heading both changed for one reason is said once.
  const notes = once([
    ...other.map((row) => ({ lines: only(row), from_report_year: row.report_year, why: row.why })),
    ...breaks.map((row) => ({ lines: only(row), when: row.when, why: row.why })),
    ...ended.map((row) => ({ lines: only(row), last_report: row.last_report, why: row.what_it_means })),
  ]);
  return { across_years: { what: 'These lines do not count the same thing in every year. The readings are ClinX\'s own.', lines: notes, clinx_page: page(file.page) } };
}

/** The part of about_the_data on the yearly figures. */
export const aboutYears = (sets) => (sets.years
  ? { ...sets.years, pages: sets.years.pages.map(page), tools: 'health_center_years' }
  : { unavailable: YEARS_UNREAD.years });
