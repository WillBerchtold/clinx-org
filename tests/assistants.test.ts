import { beforeEach, describe, expect, it } from 'vitest';
import { ASSISTANTS_PAGE, COUNT_COLUMNS, DOOR_AT, WAIT_SECONDS, forgetTables, handleAssistants, type AssistantsEnv } from '../worker/assistants';
import worker, { type SiteEnv } from '../worker/index';
import robots from '../src/pages/robots.txt.ts?raw';
import config from '../wrangler.jsonc?raw';
import { DOORS } from '../worker/mcp/core.js';
import { split } from '../worker/mcp/split.js';
import { FILES, reportFile } from '../worker/mcp/tables.js';
import { HC_FILES, areaFile, centerFile } from '../worker/mcp/health-centers.js';
import { ASSISTANT_DATA, COUNTRY, actSections, pilotFacts, countryYears, reachFile, reportChanges, rulesFile, stateYears, yearsFile, yearsStates, type Block } from '../src/lib/assistant-data';
import { ASSISTANT_FILES, linesIndex, recordsIndex, setsIndex } from '../src/lib/hc-assistant';
import { rawFile as areasFile } from '../src/lib/hc-areas';
import { fundingFile } from '../src/lib/hc-funding';
import { centerKeys, rawFile as recordsFile } from '../src/lib/hc-records';
import { medicareJson } from '../src/lib/hc-medicare';
import { PICTURE_ANSWERS, pictureAnswers } from '../src/lib/clinic-picture-answers';
import { tablesForScript } from '../src/lib/poverty-guidelines';
import { BROKEN_ANSWERS, brokenAnswers } from '../src/lib/when-broken-answers';
import { FAMILY_JSON, WORDING_JSON, familyText, wording, wordingCounts, wordingText } from '../src/lib/wording';

/**
 * The door for assistants, checked against the files this site was built from (public/data and src/data/health-centers).
 * No network is used: the made-up host below hands out the site's own files, as the real one does.
 */
const SITE = 'https://clinx.org';
const TABLES = import.meta.glob('../public/data/340b-*.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
// The site also writes an index of the filed reports and one file for each report at build time (src/pages/data), cut by the server's own `split`: the made-up host hands them out the same way.
const CUT = split(JSON.parse(TABLES['../public/data/340b-state-filings.json']!));
// The health center files are written at build time too (src/pages/data/health-centers): three small files made by src/lib/hc-assistant.ts, and the copied files as they are.
const made = new Map<string, string>();
const once = (name: string, make: () => unknown): string => {
  if (!made.has(name)) made.set(name, JSON.stringify(make()));
  return made.get(name)!;
};
const healthCenterText = (name: string): string | undefined => {
  if (name === HC_FILES.sets) return once(name, setsIndex);
  if (name === HC_FILES.records) return once(name, recordsIndex);
  if (name === HC_FILES.lines) return once(name, linesIndex);
  if (name === HC_FILES.opportunities) return fundingFile('opportunities.json');
  if (name === HC_FILES.deadlines) return fundingFile('deadlines.json');
  if (name === HC_FILES.areas) return areasFile('states.json');
  if (name === HC_FILES.medicareRate) return medicareJson('rate');
  if (name === HC_FILES.costReports) return medicareJson('cost-reports');
  if (name === HC_FILES.medicaid) return medicareJson('medicaid');
  if (`/data/${name}` === PICTURE_ANSWERS) return once(name, pictureAnswers);
  if (`/data/${name}` === ASSISTANT_DATA.changes) return once(name, reportChanges);
  if (`/data/${name}` === yearsFile(COUNTRY)) return once(name, countryYears);
  const place = yearsStates().find((code) => yearsFile(code) === `/data/${name}`);
  if (place !== undefined) return once(name, () => stateYears(place));
  const key = centerKeys().find((k) => centerFile(k) === name);
  if (key !== undefined) return recordsFile(`centers/${key}.json`);
  const state = /^health-centers\/areas\/states\/([a-z]{2})\.json$/.exec(name);
  if (state && areaFile(state[1]!) === name) {
    try {
      return areasFile(`states/${state[1]!.toUpperCase()}.json`);
    } catch {
      return undefined;
    }
  }
  return undefined;
};
const tableText = (name: string): string | undefined => {
  if (name.startsWith('health-centers/')) return healthCenterText(name);
  if (name === FILES.filingsIndex) return JSON.stringify(CUT.index);
  if (`/data/${name}` === ASSISTANT_DATA.rules) return once(name, rulesFile);
  if (`/data/${name}` === ASSISTANT_DATA.reach) return once(name, reachFile);
  if (`/data/${name}` === ASSISTANT_DATA.act) return once(name, actSections);
  if (`/data/${name}` === ASSISTANT_DATA.pilot) return once(name, pilotFacts);
  if (`/data/${name}` === BROKEN_ANSWERS) return once(name, brokenAnswers);
  if (name === 'poverty-guidelines.json') return once(name, () => ({ page: '/tools/sliding-fee/', years: tablesForScript() }));
  if (`/data/${name}` === WORDING_JSON) return wordingText();
  if (`/data/${name}` === FAMILY_JSON) return familyText();
  const id = Object.keys(CUT.reports).find((k) => reportFile(k) === name);
  if (id !== undefined) return JSON.stringify(CUT.reports[id]);
  return TABLES[`../public/data/${name}`];
};

interface Point {
  indexes: string[];
  blobs: string[];
  doubles: number[];
}

function makeEnv(options: { allow?: (key: string) => boolean; counts?: boolean; missing?: (pathname: string) => boolean } = {}) {
  const asked: string[] = [];
  const points: Point[] = [];
  const keys: string[] = [];
  const env: AssistantsEnv = {
    ASSETS: {
      fetch: async (request) => {
        const { pathname } = new URL(request.url);
        asked.push(pathname);
        const text = pathname.startsWith('/data/') && !options.missing?.(pathname) ? tableText(pathname.slice('/data/'.length)) : undefined;
        if (text === undefined) return new Response('Not found', { status: 404 });
        return new Response(text, { headers: { 'Content-Type': 'application/json' } });
      },
    },
    MCP_LIMIT: { limit: async ({ key }) => (keys.push(key), { success: options.allow ? options.allow(key) : true }) },
    ...(options.counts === false ? {} : { MCP_USAGE: { writeDataPoint: (point: Point) => void points.push(point) } }),
    SITE_ORIGIN: SITE,
  };
  return { env, asked, points, keys };
}

const ask = (body: unknown, headers: Record<string, string> = {}): Request =>
  new Request(`${SITE}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'CF-Connecting-IP': '203.0.113.7', ...headers }, body: JSON.stringify(body) });
const call = (name: string, args: Record<string, unknown> = {}) => ({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
const row = (point: Point) => Object.fromEntries(COUNT_COLUMNS.map((column, i) => [column, point.blobs[i]]));

interface Reply {
  result: { isError: boolean; content: { type: string; text: string }[]; tools: { name: string }[] };
  error?: { code: number; message: string };
}
/** A tool's answer as an object. The reply carries it once, as JSON in one block of text. */
const read = (result: Reply['result']): Record<string, any> => JSON.parse(result.content[0]!.text);

beforeEach(() => forgetTables());

describe('the door for assistants: answers', () => {
  it('lists the tools and answers a question from the site\'s own files', async () => {
    const { env, asked } = makeEnv();
    const listed = (await (await handleAssistants(ask({ jsonrpc: '2.0', id: 1, method: 'tools/list' }), env)).json()) as Reply;
    expect(listed.result.tools.map((t) => t.name)).toEqual(['find_bills', 'get_bill', 'find_laws', 'get_law', 'find_wording', 'find_notices', 'get_notice', 'calendar', 'reporting_states', 'find_filings', 'get_filing', 'state_overview', 'when_a_law_is_broken', 'rebate_cash', 'find_health_centers', 'get_health_center_report', 'health_center_years', 'find_funding_opportunities', 'health_center_calendar', 'shortage_area_changes', 'health_center_picture', 'poverty_level', 'medicare_health_center_rate', 'get_health_center_cost_report', 'state_medicaid_health_center_payment', 'about_the_data']);
    expect(asked).toEqual([]);

    const response = await handleAssistants(ask(call('about_the_data')), env);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const result = ((await response.json()) as Reply).result;
    // The answer is in the reply once, as text.
    expect(Object.keys(result)).toEqual(['content', 'isError']);
    const about = read(result);
    const built = JSON.parse(tableText('340b-notices.json')!) as { notices: unknown[] };
    expect(about.counts.notices).toBe(built.notices.length);
    expect(about.counts.bills).toBeGreaterThan(200);
    expect([...asked].sort()).toEqual([FAMILY_JSON, '/data/340b-bills.json', ASSISTANT_DATA.rules, '/data/340b-events.json', '/data/340b-filings-index.json', '/data/340b-notices.json', ASSISTANT_DATA.reach, '/data/340b-reporting-states.json', '/data/340b-state-laws.json', BROKEN_ANSWERS, WORDING_JSON, '/data/health-centers/index.json', '/data/health-centers/medicare/cost-reports.json', '/data/health-centers/medicare/medicaid.json', '/data/health-centers/medicare/rate.json', ASSISTANT_DATA.act, '/data/poverty-guidelines.json', ASSISTANT_DATA.pilot].sort());
    // Of the health center files, about_the_data reads the small page of facts about the three sets and the three Medicare files.
    expect(about.health_centers.records.health_centers).toBe(recordsIndex().health_centers.length);
    expect(about.health_centers.funding.read_on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(about.health_centers.shortage_areas.read_on).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    await handleAssistants(ask(call('find_bills', { state: 'RI' })), env);
    expect(asked).toHaveLength(18);
  });

  it('searches the words of the laws and bills in the file the site serves, and sets two texts side by side', async () => {
    const { env, asked } = makeEnv();
    const answer = async (name: string, args: Record<string, unknown> = {}) => {
      const reply = ((await (await handleAssistants(ask(call(name, args)), env)).json()) as Reply).result;
      expect(reply.isError, name).toBe(false);
      return read(reply);
    };
    const found = await answer('find_wording', { text: '"covered entity" "civil penalty"', limit: 50 });
    expect(asked).toContain(WORDING_JSON);
    expect(found.matched).toBeGreaterThan(5);
    for (const row of found.results as { official_text: string; passage: string }[]) {
      expect(row.official_text).toMatch(/^https?:\/\//);
      expect(row.passage).toMatch(/civil\s+penalt/i);
    }
    // The closest texts come from the table behind /bills/family/, with that table's own counts.
    const family = JSON.parse(familyText()) as { links: { a: string; b: string; shared_words: number }[] };
    const law = await answer('get_law', { law_id: 'ar-2021-hb1881' });
    expect(asked).toContain(FAMILY_JSON);
    const near = law.shares_wording_with.closest[0] as { law_id?: string; bill_id?: string; shared_words: number };
    const other = (near.law_id ?? near.bill_id)!;
    expect(family.links.some((l) => l.shared_words === near.shared_words && [l.a, l.b].includes('ar-2021-hb1881') && [l.a, l.b].includes(other))).toBe(true);
    const both = await answer('find_wording', { id: 'ar-2021-hb1881', compare_with: other });
    expect(both.shared_words).toBeGreaterThan(0);
    expect(both.shared_passages.length).toBeGreaterThan(0);

    // Every law in the table has its text, and every bill has one or is listed with the reason.
    const held = new Set([...wording().texts.flatMap((t) => [t.id, ...(t.same_text_as ?? []).map((twin) => twin.id)]), ...wording().not_held.map((n) => n.id)]);
    const laws = (JSON.parse(tableText('340b-state-laws.json')!) as { laws: { law_id: string }[] }).laws;
    expect(laws.filter((l) => !held.has(l.law_id))).toEqual([]);
    expect(wordingCounts().laws).toBe(laws.length);
    // Two bills with the very same words keep their own numbers and their own links.
    for (const t of wording().texts) for (const twin of t.same_text_as ?? []) expect(twin.url, twin.id).toMatch(/^https?:\/\//);
  });

  it('answers the health center questions from the site\'s own files, each value as the file holds it', async () => {
    const { env, asked } = makeEnv();
    const answer = async (name: string, args: Record<string, unknown> = {}) => {
      const reply = ((await (await handleAssistants(ask(call(name, args)), env)).json()) as Reply).result;
      expect(reply.isError, name).toBe(false);
      return read(reply);
    };
    // A 340B question reads no health center file.
    await answer('find_bills', { state: 'RI' });
    expect(asked.filter((path) => path.startsWith('/data/health-centers/'))).toEqual([]);

    const index = recordsIndex();
    const found = await answer('find_health_centers', { state: 'RI', limit: 100 });
    expect(found.matched).toBe(index.health_centers.filter((c) => c.state === 'RI').length);
    expect(found.matched).toBeGreaterThan(0);
    expect(asked.filter((path) => path.startsWith('/data/health-centers/'))).toEqual([ASSISTANT_FILES.records]);
    const names = (found.health_centers as { name: string }[]).map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));

    // One table of one report: every value and every mark is the one in the health center's own file.
    const first = found.health_centers[0] as { key: string; clinx_page: string };
    expect(first.clinx_page).toBe(`${SITE}${index.health_centers.find((c) => c.key === first.key)!.page}`);
    const listed = await answer('get_health_center_report', { health_center: first.key });
    expect(listed.year).toBe(index.latest_year);
    const tableName = (listed.tables as { table: string; status: string }[]).find((t) => t.status === 'present')!.table;
    const table = await answer('get_health_center_report', { health_center: first.key, table: tableName, limit: 200 });
    const own = JSON.parse(recordsFile(`centers/${first.key}.json`)) as { years: Record<string, { values: Record<string, string | null> }> };
    const published = new Set(Object.values(own.years[String(index.latest_year)]!.values));
    let cells = 0;
    for (const line of table.lines as { cells: { value?: string; mark?: string; means?: string }[] }[]) {
      for (const cell of line.cells) {
        cells += 1;
        if (cell.value !== undefined) expect(published.has(cell.value)).toBe(true);
        if (cell.mark !== undefined) expect(['-', '--', '---']).toContain(cell.mark), expect(cell.means).toBeTruthy();
      }
    }
    expect(cells).toBeGreaterThan(0);
    expect(asked).toContain(ASSISTANT_FILES.lines);
    expect(asked).toContain(`/data/${centerFile(first.key)}`);

    const sets = setsIndex();
    const funding = await answer('find_funding_opportunities', { limit: 100 });
    expect(funding.matched).toBe((sets.funding as { opportunities: number }).opportunities);
    expect(funding.read_on).toBe((sets.funding as { read_on: string }).read_on);
    const dates = await answer('health_center_calendar', { from: '2000-01-01', limit: 100 });
    expect(dates.matched).toBe((sets.funding as { dated_lines: number }).dated_lines);

    const states = JSON.parse(areasFile('states.json')) as { states: Record<string, unknown> };
    const nation = await answer('shortage_area_changes');
    expect(nation.national_counts).toEqual((sets.areas as { national_counts: unknown }).national_counts);
    const ri = await answer('shortage_area_changes', { state: 'RI' });
    expect(ri.counts).toEqual(states.states['RI']);
    const proposed = await answer('shortage_area_changes', { state: 'RI', show: 'proposed', limit: 100 });
    expect(proposed.matched).toBe((JSON.parse(areasFile('states/RI.json')) as { proposed: unknown[] }).proposed.length);
    expect(asked).toContain(`/data/${areaFile('RI')}`);

    // No answer holds an email address or a phone number.
    const said = JSON.stringify([found, listed, table, funding, dates, nation, ri, proposed]);
    expect(said).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
    expect(said).not.toMatch(/\(?\b\d{3}\)?[ .-]\d{3}[.-]\d{4}\b/);
  });

  it('goes on answering about 340B when the health center files cannot be read, and says so for a health center question', async () => {
    const { env, points } = makeEnv({ missing: (pathname) => pathname.startsWith('/data/health-centers/') });
    const reply = async (name: string, args: Record<string, unknown> = {}) => ((await (await handleAssistants(ask(call(name, args)), env)).json()) as Reply).result;
    for (const name of ['find_health_centers', 'health_center_years', 'find_funding_opportunities', 'health_center_calendar', 'shortage_area_changes', 'health_center_picture', 'medicare_health_center_rate', 'get_health_center_cost_report', 'state_medicaid_health_center_payment']) {
      const refused = await reply(name, ({ health_center_years: { topic: 'grants', state: 'RI' }, health_center_picture: { health_center: '010580' }, get_health_center_cost_report: { health_center: '010480' }, state_medicaid_health_center_payment: { state: 'RI' } } as Record<string, Record<string, unknown>>)[name] ?? {});
      expect(refused.isError, name).toBe(true);
      expect(refused.content[0]!.text, name).toMatch(/could not be read just now.*The other tools still work\. Try again in a minute\.$/);
    }
    expect((await reply('find_bills', { state: 'RI' })).isError).toBe(false);
    // Neither of these reads a health center file.
    expect((await reply('poverty_level', { people: 1, income: 100, paid: 'weekly' })).isError).toBe(false);
    expect((await reply('when_a_law_is_broken', { state: 'RI' })).isError).toBe(false);
    expect((await reply('get_notice', { notice_id: 'fr-2026-15633' })).isError).toBe(false);
    const about = read(await reply('about_the_data'));
    expect(about.counts.bills).toBeGreaterThan(200);
    expect(about.health_centers.unavailable).toMatch(/could not be read just now/);
    expect(points.map(row).map((r) => [r.tool, r.outcome])).toEqual([
      ['find_health_centers', 'tables unreachable'],
      ['health_center_years', 'tables unreachable'],
      ['find_funding_opportunities', 'tables unreachable'],
      ['health_center_calendar', 'tables unreachable'],
      ['shortage_area_changes', 'tables unreachable'],
      ['health_center_picture', 'tables unreachable'],
      ['medicare_health_center_rate', 'tables unreachable'],
      ['get_health_center_cost_report', 'tables unreachable'],
      ['state_medicaid_health_center_payment', 'tables unreachable'],
      ['find_bills', 'answered'],
      ['poverty_level', 'answered'],
      ['when_a_law_is_broken', 'answered'],
      ['get_notice', 'answered'],
      ['about_the_data', 'answered'],
    ]);
  });

  it('answers the Medicare and Medicaid tools from the site\'s own files, with no Medicaid value before one is confirmed', async () => {
    const { env, asked } = makeEnv();
    const answer = async (name: string, args: Record<string, unknown> = {}) => read(((await (await handleAssistants(ask(call(name, args)), env)).json()) as Reply).result);
    const rateFile = JSON.parse(medicareJson('rate')) as { rates: { calendar_year: string; base_rate_usd: string }[] };
    const rate = await answer('medicare_health_center_rate', { year: 2027, state: 'RI' });
    expect(rate.rates[0].year).toBe(2027);
    expect(JSON.stringify(rate)).toContain(rateFile.rates.find((r) => r.calendar_year === '2027')!.base_rate_usd);
    const reports = await answer('get_health_center_cost_report', { health_center: '010480' });
    expect(reports.reports_found).toBeGreaterThan(0);
    for (const r of reports.reports as { tie: string }[]) expect(['exact_grant', 'hand_checked']).toContain(r.tie);
    const medicaid = await answer('state_medicaid_health_center_payment', { state: 'RI' });
    const held = (JSON.parse(medicareJson('medicaid')) as { states: Record<string, { status: string }[]> }).states['RI']!;
    expect(medicaid.confirmed).toBe(`${held.filter((f) => f.status === 'confirmed').length} of 7 fields`);
    for (const f of medicaid.fields as { status: string; value?: string }[]) expect(f.value !== undefined).toBe(f.status === 'confirmed');
    expect((medicaid.fields as { field: string; status: string; value?: string }[]).find((f) => f.field === 'billable_visit')).toMatchObject({ status: 'not_confirmed' });
    expect(asked).toEqual(expect.arrayContaining([`/data/${HC_FILES.medicareRate}`, `/data/${HC_FILES.costReports}`, `/data/${HC_FILES.medicaid}`]));
  });

  it('answers one Ohio workbook from the index and that workbook\'s own file, without reading the whole filed reports file', async () => {
    const { env, asked } = makeEnv();
    const part = async (args: Record<string, unknown>) => read(((await (await handleAssistants(ask(call('get_filing', { filing_id: 'oh-2025-dsh360059', ...args })), env)).json()) as Reply).result);
    const out = await part({});
    expect(out.filing.filing_id).toBe('oh-2025-dsh360059');
    // One answer holds 100 lines. A longer report says how many are left and how to ask for them.
    expect(out.lines_total).toBe(168);
    expect(out.lines.length).toBe(100);
    expect(out.more).toMatch(/^68 more lines: ask again with offset 100 /);
    const rest = await part({ offset: 100 });
    expect(rest.lines.length).toBe(68);
    expect(rest.more).toBeUndefined();
    expect(out.official_file.url).toMatch(/\.xlsx/);
    expect(asked).toContain('/data/340b-filings-index.json');
    expect(asked).toContain('/data/filings/oh-2025-dsh360059.json');
    expect(asked).not.toContain('/data/340b-state-filings.json');
    // A count of 1 to 5 is never in the answer.
    for (const line of [...out.lines, ...rest.lines] as Record<string, string>[]) if (line.claims_withheld) expect(line.claims).toBeUndefined();
  });

  it('answers the ten questions the newest pages were added for, each figure as the site publishes it', async () => {
    const { env, asked } = makeEnv();
    const answer = async (name: string, args: Record<string, unknown> = {}) => {
      const reply = ((await (await handleAssistants(ask(call(name, args)), env)).json()) as Reply).result;
      expect(reply.isError, `${name} ${JSON.stringify(args)}`).toBe(false);
      // Short enough to be read in a conversation: about four characters to a word piece.
      expect(reply.content[0]!.text.length, `${name} ${JSON.stringify(args)}`).toBeLessThan(30_000);
      return read(reply);
    };
    const carries = (part: Record<string, any>, page: string): void => {
      expect(part.clinx_page).toBe(`${SITE}${page}`);
      expect(JSON.stringify(part)).toMatch(/"(?:\w*read_on|counted_for|checked)":"\d{4}-\d{2}-\d{2}"/);
      expect(part.read_with_care.length).toBeGreaterThan(2);
    };
    const table = (block: Block) => block.rows.map((cells) => Object.fromEntries(block.columns.map((name, i) => [name, cells[i]])));
    const [rules, reach, act, changes] = [rulesFile(), reachFile(), actSections(), reportChanges()];
    const [ri, ma] = [stateYears('RI'), stateYears('MA')];
    const own = (block: Block, key: string) => table(block).filter((y) => y['health_center'] === key).map(({ health_center: _key, ...year }) => year);

    // 1. Is there a rule on deliveries to contract pharmacies in a state, since when, and is it under a court order?
    const wv = (await answer('state_overview', { state: 'WV' })).delivery_and_payment_rules;
    const wvRow = rules.states.find((s) => s.state === 'WV')!;
    expect([wv.rules, wv.delivery.since, wv.delivery.since_is, wv.delivery.court_order]).toEqual([wvRow.rules, wvRow.delivery!.since, wvRow.delivery!.since_is, wvRow.delivery!.court_order]);
    carries(wv, '/laws/delivery-and-payment/');

    // 2. Which states have both rules?
    const both = await answer('find_laws', { rule: 'both' });
    expect(both.states.map((s: { state: string }) => s.state)).toEqual(rules.states.filter((s) => s.delivery && s.payment).map((s) => s.state));
    carries(both, '/laws/delivery-and-payment/');

    // 3. Which of those rules end, or are under a court order?
    const delivery = await answer('find_laws', { rule: 'delivery' });
    expect(delivery.rules_under_a_court_order.map((s: { state: string }) => s.state)).toEqual(rules.states.filter((s) => s.delivery?.court_order).map((s) => s.state));
    // A rule's end is listed only for the kind of rule asked for.
    expect(delivery.rules_that_end.every((s: { rule: string }) => s.rule === 'delivery')).toBe(true);
    const laterEnds = rules.states.flatMap((s) => (s.other_end_dates ?? []).map((e) => `${s.state} ${e.rule} ${e.day}`));
    expect((await answer('find_laws', { rule: 'payment' })).rules_that_end.map((e: { state: string; rule: string; day: string }) => `${e.state} ${e.rule} ${e.day}`)).toEqual(expect.arrayContaining(laterEnds));
    // A state without the rule asked for is not answered with nothing: its own row comes, and what the table can and cannot show.
    const alaska = await answer('find_laws', { rule: 'delivery', state: 'AK' });
    expect(alaska.nothing_listed).toBe("ClinX's laws table lists no such rule for Alaska. That is not proof that the state has none.");
    expect(alaska.this_state.known).toBe(rules.states.find((s) => s.state === 'AK')!.known);
    expect(delivery.rules_that_end.filter((s: { rule: string }) => s.rule === 'delivery').map((s: { state: string }) => s.state)).toEqual(rules.states.filter((s) => s.delivery?.ends).map((s) => s.state));

    // 4, 5 and 6. One health center's grants, insurance, and dental, school and prenatal care, year by year.
    const key = '010480';
    for (const [topic, page] of [['grants', `/health-centers/federal-grants/ri/#c-${key}`], ['insurance', `/health-centers/insurance/ri/#c-${key}`], ['care', '/health-centers/care/centers/'], ['opioid', `/health-centers/records/${key}/`]] as const) {
      const years = await answer('health_center_years', { topic, health_center: key });
      expect(years.years, topic).toEqual(own(ri.topics[topic].centers, key));
      expect(years.years.length, topic).toBeGreaterThan(3);
      carries(years, page);
    }

    // 7. How many health centers in a state reported no patients on medication for opioid use disorder?
    const opioid = await answer('health_center_years', { topic: 'opioid', state: 'MA' });
    expect(opioid.rows).toEqual(table(ma.topics.opioid.state!));
    expect(Object.values(opioid.whose_patients_hrsa_asked_for)).toEqual(Object.values(ma.topics.opioid.whose_patients));
    carries(opioid, '/health-centers/opioid-use-disorder/#states');
    // A state the page leaves out is left out here too, with no figure.
    expect(ri.topics.opioid.state).toBeNull();
    const hidden = await answer('health_center_years', { topic: 'opioid', state: 'RI' });
    expect(hidden.rows).toBeUndefined();
    expect(hidden.not_shown).toBe(ri.topics.opioid.state_note);

    // 8. Which lines of the yearly report cannot be compared across years?
    const lines = await answer('health_center_years', { topic: 'report-changes' });
    expect(new Set(lines.lines_that_no_longer_count_the_same.map((c: { where: string }) => c.where))).toEqual(new Set(changes.changes.filter((c) => c.reading === changes.readings.other).map((c) => c.where)));
    carries(lines, '/health-centers/report-changes/');

    // A 2021 report marks the lines that changed since, though HRSA's file for that year writes their names another way.
    for (const name of ['Table 6B', 'Table 7', 'ODE', 'Table HIT']) {
      const report = await answer('get_health_center_report', { health_center: key, year: 2021, table: name });
      expect(report.across_years?.lines.length, name).toBeGreaterThan(0);
      const told = new Set(report.across_years.lines.flatMap((note: { lines: string[] }) => note.lines));
      if (name === 'Table 6B') for (const line of ['14a', '17a', '19', '21']) expect(told, line).toContain(line);
    }

    // 9. Where are the contract pharmacies that sites in a state use?
    const where = (await answer('state_overview', { state: 'RI' })).where_contract_pharmacies_are;
    const riRow = reach.states.find((s) => s.state === 'RI')!;
    expect([where.arrangements, where.same_zip_area, where.elsewhere_in_state, where.state_next_door, where.farther]).toEqual([riRow.arrangements, riRow.same_zip_area, riRow.elsewhere_in_state, riRow.state_next_door, riRow.farther]);
    carries(where, '/registry/reach/');

    // 10. What would H.R. 2290 do for health centers, and when does each part start?
    const bill = (await answer('get_bill', { bill_id: act.bill_id })).section_by_section;
    expect(bill.sections).toEqual(JSON.parse(JSON.stringify(act.sections)));
    expect([bill.is_law_when_checked, bill.read_with_care]).toEqual([act.is_law_when_checked, act.limits]);
    carries(bill, '/bills/119-hr-2290/');

    // Each file was read once, and only the two states asked about.
    expect(asked.filter((path) => path.startsWith('/data/health-centers/years/')).sort()).toEqual([yearsFile('MA'), yearsFile('RI')]);
    for (const path of [ASSISTANT_DATA.rules, ASSISTANT_DATA.reach, ASSISTANT_DATA.act, ASSISTANT_DATA.changes]) expect(asked.filter((p) => p === path), path).toHaveLength(1);
    // The first yearly file reads every health center's downloads, which takes a busy machine longer than the usual limit.
  }, 120_000);

  it('gives every state, and a place the law tables do not cover, what is held and no more', async () => {
    const { env } = makeEnv();
    const answer = async (state: string) => ((await (await handleAssistants(ask(call('state_overview', { state })), env)).json()) as Reply).result;
    for (const { state, name } of reachFile().states) {
      const reply = await answer(state);
      expect(reply.isError, name).toBe(false);
      const out = read(reply);
      expect(out.where_contract_pharmacies_are.arrangements, name).toBe(reachFile().states.find((s) => s.state === state)!.arrangements);
      const row = rulesFile().states.find((s) => s.state === state);
      if (row) expect(out.delivery_and_payment_rules.rules, name).toBe(row.rules);
      else expect([out.delivery_and_payment_rules.covered, out.note], name).toEqual([false, expect.stringMatching(/That is not proof that it has no 340B law\./)]);
    }
  });

  it('answers the rebate pilot notice with its page on this site', async () => {
    const { env } = makeEnv();
    const out = read(((await (await handleAssistants(ask(call('get_notice', { notice_id: 'fr-2026-15633' })), env)).json()) as Reply).result);
    expect(out.notice.effective).toBe('2027-01-01');
    expect(out.notice.explained_at).toBe('https://clinx.org/rebate-pilot/');
  });

  it('is reached through the site\'s one program at /mcp, and nowhere else', async () => {
    const { env } = makeEnv();
    const whole: SiteEnv = { ...env, EMAIL: { send: async () => undefined }, CONTACT_TO: 'owner@example.org', CONTACT_FROM: 'form@example.org' };
    const response = await worker.fetch(ask({ jsonrpc: '2.0', id: 1, method: 'ping' }), whole);
    expect(response.status).toBe(200);
    for (const path of ['/mcp/', '/mcp/anything', '/mcp/clinic/', '/api/mcp']) {
      const other = await worker.fetch(new Request(`${SITE}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }), whole);
      expect(other.status).toBe(404);
    }
    const { ASSETS: _files, ...withoutFiles } = whole;
    expect((await worker.fetch(ask({ jsonrpc: '2.0', id: 1, method: 'ping' }), withoutFiles)).status).toBe(404);
  });

  it('lets a page on any site call it, since the tables are public and there is nothing to sign in to', async () => {
    const { env } = makeEnv();
    const response = await handleAssistants(ask({ jsonrpc: '2.0', id: 1, method: 'ping' }, { Origin: 'https://some.app' }), env);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(response.headers.get('Set-Cookie')).toBeNull();
  });

  it('sends a person who opens the address in a browser to the page that explains it', async () => {
    const { env, points } = makeEnv();
    const response = await handleAssistants(new Request(`${SITE}/mcp`, { headers: { Accept: 'text/html,application/xhtml+xml' } }), env);
    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe(ASSISTANTS_PAGE);
    expect(points).toEqual([]);
    const program = await handleAssistants(new Request(`${SITE}/mcp`, { headers: { Accept: 'text/event-stream' } }), env);
    expect(program.status).toBe(405);
  });
});

describe('the short door, /mcp/clinic', () => {
  const clinic = (body: unknown): Request => new Request(`${SITE}/mcp/clinic`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'CF-Connecting-IP': '203.0.113.7' }, body: JSON.stringify(body) });
  const whole = (env: AssistantsEnv): SiteEnv => ({ ...env, EMAIL: { send: async () => undefined }, CONTACT_TO: 'to@example.org', CONTACT_FROM: 'form@example.org' });
  const sent = async (env: AssistantsEnv, name: string, args: Record<string, unknown>): Promise<string> => {
    const text = await (await worker.fetch(clinic(call(name, args)), whole(env))).text();
    expect(text.length / 4, `${name} ${JSON.stringify(args)}`).toBeLessThan(450);
    return ((JSON.parse(text) as Reply).result.content[0]!).text;
  };

  it('is at the address the server gives it, and so is the other', () => {
    expect(DOOR_AT).toEqual(Object.fromEntries(Object.entries(DOORS).map(([name, { path }]) => [path, name])));
    for (const path of Object.keys(DOOR_AT)) expect(config).toContain(`"${path}"`);
  });

  it('lists five tools in at most 1,800 tokens, and answers each from the site\'s own files without the main tables', async () => {
    const { env, asked, points } = makeEnv();
    const text = await (await worker.fetch(clinic({ jsonrpc: '2.0', id: 1, method: 'tools/list' }), whole(env))).text();
    expect(text.length / 4).toBeLessThan(1800);
    expect((JSON.parse(text) as Reply).result.tools.map((t) => t.name)).toEqual(['rebate_cash', 'poverty_level', 'health_center_picture', 'when_a_law_is_broken', 'medicare_health_center_rate']);
    expect(await sent(env, 'rebate_cash', { drugs: 'Drug A | 100 | 100 | 500', days_to_send_claim: 20 })).toContain('https://clinx.org/tools/rebate-cash/#v1&');
    expect(await sent(env, 'poverty_level', { people: 4, income: 1150, paid: 'every two weeks' })).toContain('90.6% of the guideline');
    expect(await sent(env, 'health_center_picture', { health_center: '010580' })).toContain('about three of every four patients live in six ZIP codes');
    expect(await sent(env, 'when_a_law_is_broken', { state: 'ND' })).toContain('its order is reported to be on hold');
    expect([...asked].sort()).toEqual([BROKEN_ANSWERS, PICTURE_ANSWERS, '/data/poverty-guidelines.json'].sort());
    expect(points.map(row).map((r) => [r.method, r.tool, r.outcome, r.place, r.filters, r.door])).toEqual([
      ['tools/list', '', 'answered', '', '', 'clinic'],
      ['tools/call', 'rebate_cash', 'answered', '', '', 'clinic'],
      ['tools/call', 'poverty_level', 'answered', '', '', 'clinic'],
      ['tools/call', 'health_center_picture', 'answered', '', 'health_center', 'clinic'],
      ['tools/call', 'when_a_law_is_broken', 'answered', 'ND', '', 'clinic'],
    ]);
    expect(JSON.stringify(points)).not.toMatch(/1150|010580|Drug A/);
  });

  it('shares the limit, sends a browser to the page, and is closed to crawlers', async () => {
    const { env, points } = makeEnv({ allow: () => false });
    expect((await worker.fetch(clinic(call('poverty_level')), whole(env))).status).toBe(429);
    expect(row(points[0]!)).toMatchObject({ outcome: 'limited', door: 'clinic' });
    const seen = await worker.fetch(new Request(`${SITE}/mcp/clinic`, { headers: { Accept: 'text/html' } }), whole(env));
    expect([seen.status, seen.headers.get('Location')]).toEqual([303, ASSISTANTS_PAGE]);
    // A line of robots.txt closes every address that begins with it.
    const closed = [...robots.matchAll(/Disallow: (\/[a-z]+)/g)].map((m) => m[1]!);
    for (const path of Object.keys(DOOR_AT)) expect(closed.some((start) => path.startsWith(start)), path).toBe(true);
  });

  it('gives get_law\'s "who can act" only beside where the courts stand, for every law', async () => {
    const { env } = makeEnv();
    const standing = new Map(brokenAnswers().laws.map((law) => [law.law_id, law.court?.says ?? brokenAnswers().no_ruling.says]));
    for (const id of ['nd-2025-hb1473', 'wv-2024-sb325', 'md-2024-hb1056', 'al-2021-sb227']) {
      const { law } = read(((await (await handleAssistants(ask(call('get_law', { law_id: id })), env)).json()) as Reply).result);
      expect(law.who_can_act, id).toBeDefined();
      expect(law.where_the_courts_stand, id).toBe(standing.get(id));
    }
    forgetTables();
    const without = makeEnv({ missing: (pathname) => pathname === BROKEN_ANSWERS }).env;
    const { law } = read(((await (await handleAssistants(ask(call('get_law', { law_id: 'nd-2025-hb1473' })), without)).json()) as Reply).result);
    expect(law.who_can_act).toBeUndefined();
    expect(law.law_id).toBe('nd-2025-hb1473');
  });
});

describe('the door for assistants: an address that asks too often', () => {
  it('is turned away with a wait, and the others are not', async () => {
    const { env, keys, asked } = makeEnv({ allow: (key) => key !== '203.0.113.7' });
    const refused = await handleAssistants(ask(call('about_the_data')), env);
    expect(refused.status).toBe(429);
    expect(refused.headers.get('Retry-After')).toBe(String(WAIT_SECONDS));
    expect(((await refused.json()) as Reply).error?.message).toMatch(/Too many requests/);
    expect(asked).toEqual([]);
    const other = await handleAssistants(ask(call('about_the_data'), { 'CF-Connecting-IP': '198.51.100.2' }), env);
    expect(other.status).toBe(200);
    expect(keys).toEqual(['203.0.113.7', '198.51.100.2']);
  });

  it('works when the host gives no limiter and no counter', async () => {
    const { env } = makeEnv({ counts: false });
    delete env.MCP_LIMIT;
    expect((await handleAssistants(ask(call('about_the_data')), env)).status).toBe(200);
  });
});

describe('the door for assistants: what is counted', () => {
  it('counts a question by kind', async () => {
    const { env, points } = makeEnv();
    await handleAssistants(ask(call('find_bills', { state: 'tx', kind: 'contract-pharmacy', text: 'words nobody else should see' })), env);
    await handleAssistants(ask(call('get_notice', { notice_id: 'fr-2026-15633' })), env);
    expect(points.map(row)).toEqual([
      { method: 'tools/call', tool: 'find_bills', outcome: 'answered', place: 'TX', filters: 'kind=contract-pharmacy text', looked_up: '', client: '', version: '', door: 'full' },
      { method: 'tools/call', tool: 'get_notice', outcome: 'answered', place: '', filters: 'notice_id', looked_up: 'fr-2026-15633', client: '', version: '', door: 'full' },
    ]);
    expect(points.map((p) => [p.indexes, p.doubles])).toEqual([[['find_bills'], [1]], [['get_notice'], [1]]]);
  });

  it('counts a health center question by kind too, without the health center asked about', async () => {
    const { env, points } = makeEnv();
    const key = recordsIndex().health_centers[0]!.key;
    await handleAssistants(ask(call('get_health_center_report', { health_center: key, table: 'Table 3A', text: 'words nobody else should see' })), env);
    await handleAssistants(ask(call('shortage_area_changes', { state: 'ri', show: 'proposed', kind: 'hpsa-pc' })), env);
    await handleAssistants(ask(call('health_center_years', { topic: 'insurance', health_center: key })), env);
    expect(points.map(row)).toEqual([
      { method: 'tools/call', tool: 'get_health_center_report', outcome: 'answered', place: '', filters: 'health_center table text', looked_up: '', client: '', version: '', door: 'full' },
      { method: 'tools/call', tool: 'shortage_area_changes', outcome: 'answered', place: 'RI', filters: 'kind=hpsa-pc show=proposed', looked_up: '', client: '', version: '', door: 'full' },
      { method: 'tools/call', tool: 'health_center_years', outcome: 'answered', place: '', filters: 'health_center topic=insurance', looked_up: '', client: '', version: '', door: 'full' },
    ]);
    expect(JSON.stringify(points)).not.toContain(key);
  });

  it('never counts the words, the address, or anything else about the asker', async () => {
    const { env, points } = makeEnv({ allow: (key) => key !== '192.0.2.99' });
    const secret = 'Jane Doe 555-12-3456 jane@example.org';
    const headers = { 'CF-Connecting-IP': '203.0.113.7', 'User-Agent': 'SecretBrowser/9 (Jane Doe)', Referer: 'https://intranet.example.org/jane', Cookie: 'session=abc123', Authorization: 'Bearer abc123', 'X-Forwarded-For': '203.0.113.7' };
    await handleAssistants(ask(call('find_bills', { text: secret, state: 'RI' }), headers), env);
    await handleAssistants(ask(call('get_bill', { bill_id: secret }), headers), env);
    await handleAssistants(ask(call('calendar', { from: '2027-01-15', notice_id: secret }), headers), env);
    await handleAssistants(ask({ jsonrpc: '2.0', id: 1, method: secret }, headers), env);
    await handleAssistants(new Request(`${SITE}/mcp`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: secret }), env);
    await handleAssistants(ask(call('about_the_data'), { ...headers, 'CF-Connecting-IP': '192.0.2.99' }), env);
    expect(points).toHaveLength(6);
    const written = JSON.stringify(points);
    for (const piece of ['Jane', 'Doe', '555', 'jane@', 'example.org', '203.0.113', '192.0.2', 'SecretBrowser', 'intranet', 'abc123', '2027-01-15']) expect(written).not.toContain(piece);
    for (const point of points) {
      expect(point.blobs).toHaveLength(COUNT_COLUMNS.length);
      expect(point.indexes).toHaveLength(1);
    }
    expect(row(points[5]!)).toMatchObject({ outcome: 'limited', door: 'full' });
  });

  it('gives the answer even when the count cannot be written', async () => {
    const { env } = makeEnv();
    env.MCP_USAGE = { writeDataPoint: () => { throw new Error('the counter is down'); } };
    expect((await handleAssistants(ask(call('about_the_data')), env)).status).toBe(200);
  });
});

describe('the host configuration', () => {
  it('sends only /api/, the two doors and /give to the program, and names the files, the limiter and the counts as the program expects', () => {
    expect(config).toContain('"run_worker_first": ["/api/*", "/mcp", "/mcp/clinic", "/give", "/give/"]');
    expect(config).toContain('"binding": "ASSETS"');
    expect(config).toMatch(/"name": "MCP_LIMIT", "namespace_id": "1002", "simple": \{ "limit": 200, "period": 60 \}/);
    expect(config).toContain('"analytics_engine_datasets": [{ "binding": "MCP_USAGE", "dataset": "clinx_mcp_usage" }]');
    expect(config).toContain('"workers_dev": false');
  });
});
