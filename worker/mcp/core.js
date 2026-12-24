// The server itself: one function that takes one message and gives back one answer.
//
// In plain words: an assistant such as Claude talks to a server like this one in small JSON
// messages ("what can you do?", "run this tool with these inputs"). This file reads one such
// message and writes the reply. It does not know or care how the message arrived; the two
// doors (src/stdio.js for a program on your own computer, src/http.js for the web) both hand
// their messages to `handle` below.
//
// On the web the server has two addresses: /mcp with every tool, and /mcp/clinic with five of them
// and a short introduction, for an assistant that has little room to read (see DOORS below).
//
// The Model Context Protocol changed shape in its 2026-07-28 revision: before it, a client
// opened with an `initialize` message and the two sides agreed a version once; since it, every
// request names its version inside `params._meta` and there is no opening handshake. Both kinds
// of client are in use, so this server answers both. A request that carries the newer `_meta`
// is answered the newer way; everything else is answered the older way.

import { TOOLS, InputError } from './tools.js';
import { healthCenterPicture, povertyLevel, rebateCash, whenALawIsBroken } from './clinic-tools.js';
import { medicareRate } from './medicare-tools.js';
import { echo } from './inputs.js';

// The picture a client may show beside the server's name: the ClinX mark, a purple dot on a pale
// square, as clinx.org serves it. The PNG is first because every client that shows icons reads PNG;
// the second is the same mark as a drawing that stays sharp at any size.
const ICONS = [
  { src: 'https://clinx.org/brand/clinx-mark-square-1024.png', mimeType: 'image/png', sizes: ['1024x1024'] },
  { src: 'https://clinx.org/brand/clinx-mark-square.svg', mimeType: 'image/svg+xml', sizes: ['any'] },
];

export const SERVER = {
  name: 'clinx-340b',
  title: 'ClinX open data: 340B and health centers',
  version: '0.7.1',
  description: 'ClinX\'s open data for clinics, in two groups. 340B: state laws on the books, bills in Congress and the state legislatures, federal rules and notices, the reports covered entities and states have filed, the states whose law requires reports, each state\'s rules on delivery and payment, where contract pharmacies are, a calendar of their dates, and a search of the words of the laws and bills themselves. Health centers: what each health center reported to HRSA and how it changed by year, HRSA\'s funding opportunities and their dates, shortage designations and health center sites by state, where each health center\'s patients live, Medicare\'s per-visit rate for health centers, the Rhode Island and Massachusetts Medicare cost reports, and the states\' Medicaid payment to health centers where confirmed. And finished answers to four questions a clinic asks: the cash tied up while a 340B rebate is on its way, an income as a percent of the federal poverty guideline, where a health center\'s patients live, and who can act when a state\'s 340B law is broken.',
  websiteUrl: 'https://clinx.org',
  icons: ICONS,
};

export const MODERN = ['2026-07-28'];
export const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const VERSION_KEY = 'io.modelcontextprotocol/protocolVersion';
const CAPABILITIES_KEY = 'io.modelcontextprotocol/clientCapabilities';
const SERVER_KEY = 'io.modelcontextprotocol/serverInfo';
const HOUR_MS = 60 * 60 * 1000;

export const INSTRUCTIONS = [
  'Read-only lookups over ClinX\'s open data for clinics, in two groups: the federal 340B drug pricing program, and federally funded health centers. It has no lookup for the 340B program\'s standing federal rules (who may take part, who counts as a patient, audits), the Health Center Program\'s rules, malpractice coverage or who is eligible for Medicaid: use the official sources for those.',
  'find_laws and get_law cover state laws already on the books, and find_laws with rule says which states have a rule on delivery to contract pharmacies or on what a 340B pharmacy is paid, with clinic_may_sue which laws let a clinic sue and which say they give no suit; find_bills and get_bill cover bills in Congress (state "US") and the state legislatures; find_wording searches the words of those laws and bills, gives each passage as printed, and says what two texts share word for word; find_notices and get_notice cover the rules, proposed rules and notices federal agencies publish in the Federal Register (place "FED"), with comment deadlines and effective dates; calendar gives dated steps, hearings, session days and federal dates; reporting_states lists the states whose law requires 340B reports, grouped by what the public can see; find_filings and get_filing cover the reports covered entities and states have filed, with every figure exactly as filed; state_overview gives one state, Congress or the federal agencies at a glance, with the state\'s delivery and payment rules and where the contract pharmacies that its sites use are; about_the_data says where the tables come from and when each was last brought up to date.',
  'The health center tools: find_health_centers lists the health centers whose yearly reports to HRSA (the Uniform Data System) are held; get_health_center_report gives one health center\'s report for a year, table by table, with every value exactly as HRSA published it; health_center_years gives grants, insurance, dental, school and prenatal care and medication for opioid use disorder by year for one health center, a state or the country, and says which lines of the report cannot be compared across years; find_funding_opportunities covers HRSA\'s funding opportunities on Grants.gov, forecasts and posted notices; health_center_calendar gives their dated lines and the Federal Register\'s; shortage_area_changes gives HRSA\'s shortage designations and health center sites for a state or territory, with what changed in the last 365 days.',
  'The Medicare and Medicaid tools: medicare_health_center_rate gives Medicare\'s per-visit rate for health centers each year with the sentence from CMS that states it; get_health_center_cost_report gives a Rhode Island or Massachusetts health center\'s Medicare cost reports, each figure as filed with its worksheet, line and column; state_medicaid_health_center_payment gives a state\'s Medicaid payment fields only where each was confirmed against a saved copy of the state\'s own document, and says plainly when a field or a state is not confirmed. None of it is billing advice.',
  'Four tools give a finished answer to read out as it is, with a page to check it on: rebate_cash works out the cash tied up while a 340B rebate is on its way; poverty_level turns a family\'s income into a percent of the federal poverty guideline (send no name or other details about a person); health_center_picture says where one health center\'s patients live; when_a_law_is_broken says who can act when a state\'s 340B law is broken and where the courts stand.',
  'Every row carries a link to the official page: cite it. Summaries are a reading aid written with Claude, Anthropic\'s AI model, from the official text. They are not legal advice. Words that find_wording does not find are not proof that no law has them, and words two texts share do not show who wrote them. A bill\'s summary can trail a newer version of its text. A bill at the stage Did not pass is finished. For a federal rule or notice the Federal Register governs. A filed report is given exactly as the official file prints it, a claim count of 1 to 5 is never given, and ClinX ranks no filer. Dates on the calendar can move.',
  'In a health center report a cell HRSA marked is given as the mark and its meaning, never as a number, and a withheld value is never worked out. Where an answer has read_with_care or across_years, pass on what it says with the figures. ClinX ranks no health center and compares none with another. A forecast date is HRSA\'s estimate and can move.',
].join(' ');

/** What the short door says of itself. It has a name of its own, so a client that uses both doors can tell them apart. */
export const CLINIC_SERVER = {
  ...SERVER,
  name: 'clinx-clinic',
  title: 'ClinX tools for clinics',
  description: 'Five tools for a clinic, each with a short answer: the cash tied up while a 340B rebate is on its way, an income as a percent of the federal poverty guideline, where a health center\'s patients live, who can act when a state\'s 340B law is broken, and Medicare\'s per-visit rate for health centers.',
};
export const CLINIC_INSTRUCTIONS = 'Short, finished answers for US health clinics from ClinX (clinx.org). Call the tool that fits, then read out its `answer` as it is and give the `page` link. Do no arithmetic of your own and add no facts. If a tool asks for something, ask the person for it. Never send a name or other details about a patient.';

/**
 * The two addresses of the web door. `full` has every tool. `clinic` has five, with less to read:
 * the whole list of an assistant's tools is read again with each question put to it.
 */
export const DOORS = {
  full: { path: '/mcp', server: SERVER, instructions: INSTRUCTIONS, tools: TOOLS },
  clinic: {
    path: '/mcp/clinic',
    server: CLINIC_SERVER,
    instructions: CLINIC_INSTRUCTIONS,
    tools: [rebateCash, povertyLevel, healthCenterPicture, whenALawIsBroken, medicareRate].map((tool) => {
      const whole = TOOLS.find((t) => t.name === tool.name);
      return tool === medicareRate
        ? { ...whole, description: 'Use this for Medicare’s national per-visit rate for federally qualified health centers (the FQHC PPS base rate) in a year, with the sentence from CMS that states it. Send the year. Read out `answer`. Not billing advice.' }
        : whole;
    }),
  },
};
/** The name of the door at a web address's path, or undefined when there is none there. */
export const doorAt = (pathname) => Object.keys(DOORS).find((name) => DOORS[name].path === pathname);

/** What a tool says when the tables cannot be fetched. */
export const UNREACHABLE = 'The tables at clinx.org could not be reached just now. Try again in a minute.';

/** Codes for the things that can go wrong, as the protocol numbers them. */
export const CODE = { parse: -32700, request: -32600, method: -32601, params: -32602, internal: -32603, headers: -32020, version: -32022 };

const fail = (id, code, message, data) => ({ jsonrpc: '2.0', id: id ?? null, error: data === undefined ? { code, message } : { code, message, data } });

// A tool's answer is sent once, as text. The same answer as an object is remembered here, beside
// the reply and never inside it, so nothing is added to what is sent. Whoever counts requests by
// kind (src/usage.js) reads the id of the row that was looked up from it, without reading a long
// text a second time. It is forgotten as soon as the reply is.
const answers = new WeakMap();
/** The answer a reply was written from, as an object. Undefined for a refusal or any other reply. */
export const answerOf = (reply) => (reply !== null && typeof reply === 'object' ? answers.get(reply) : undefined);

const describe = ({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations: { title, ...annotations } });

/** True when the message asks the newer, handshake-free way. */
export const isModern = (message) => typeof message?.params?._meta?.[VERSION_KEY] === 'string' && !LEGACY.includes(message.params._meta[VERSION_KEY]);

/**
 * Answer one message. `tables` is a function that resolves to the tables (see src/tables.js), and
 * `door` the name of the door it came to (see DOORS).
 * Returns the reply, or null when the message was a notification, which gets no reply.
 */
export async function handle(message, tables, door = 'full') {
  const { server: SERVED, instructions, tools } = DOORS[door];
  if (message === null || typeof message !== 'object' || Array.isArray(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return fail(message?.id, CODE.request, 'Not a JSON-RPC 2.0 request');
  }
  const { id, method } = message;
  if (id === undefined) return null; // a notification: nothing to answer
  if (typeof id !== 'string' && typeof id !== 'number') return fail(null, CODE.request, 'id must be a string or a number');
  const params = message.params ?? {};
  if (typeof params !== 'object' || Array.isArray(params)) return fail(id, CODE.params, 'params must be an object');

  const modern = isModern(message);
  if (modern) {
    const asked = params._meta[VERSION_KEY];
    if (!MODERN.includes(asked)) return fail(id, CODE.version, 'Unsupported protocol version', { supported: [...MODERN, ...LEGACY], requested: asked });
    const capabilities = params._meta[CAPABILITIES_KEY];
    if (capabilities === null || typeof capabilities !== 'object') return fail(id, CODE.params, `Missing ${CAPABILITIES_KEY} in params._meta`);
  }
  // The newer protocol wants two extra things on every answer: that it is complete, and who answered.
  const done = (result) => ({ jsonrpc: '2.0', id, result: modern ? { resultType: 'complete', ...result, _meta: { [SERVER_KEY]: SERVED } } : result });

  switch (method) {
    case 'server/discover':
      return { jsonrpc: '2.0', id, result: { resultType: 'complete', supportedVersions: MODERN, capabilities: { tools: {} }, instructions, ttlMs: HOUR_MS, cacheScope: 'public', _meta: { [SERVER_KEY]: SERVED } } };

    case 'initialize': {
      const asked = params.protocolVersion;
      const agreed = LEGACY.includes(asked) ? asked : LEGACY[0];
      // The website and the icon became part of what a server may say about itself in the
      // 2025-11-25 revision. A client that agreed an earlier one is told what it was told before.
      const more = agreed === '2025-11-25' ? { websiteUrl: SERVED.websiteUrl, icons: SERVED.icons } : {};
      return done({
        protocolVersion: agreed,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVED.name, title: SERVED.title, version: SERVED.version, ...more },
        instructions,
      });
    }

    case 'ping':
      return done({});

    case 'tools/list':
      return done({ tools: tools.map(describe), ...(modern ? { ttlMs: HOUR_MS, cacheScope: 'public' } : {}) });

    case 'tools/call': {
      const tool = typeof params.name === 'string' ? tools.find((t) => t.name === params.name) : undefined;
      if (!tool) return fail(id, CODE.params, `Unknown tool: ${echo(params.name)}`);
      const args = params.arguments ?? {};
      if (typeof args !== 'object' || Array.isArray(args)) return fail(id, CODE.params, 'arguments must be an object');
      const { said, answered } = await call(tool, args, tables);
      const reply = done(said);
      if (answered !== undefined) answers.set(reply, answered);
      return reply;
    }

    default:
      return fail(id, CODE.method, `Method not found: ${method}`);
  }
}

/**
 * Run one tool. A problem with the inputs, or with reaching the tables, is the tool's answer, marked as an error.
 * Gives back `said`, the result as it is sent, and for an answer `answered`, the same answer as an object.
 *
 * The answer is sent once, as JSON in a text block. The protocol also allows a second copy of it as
 * `structuredContent`, and asks for one only of a tool that declares an output schema, which none
 * of these do. A second copy doubled every reply, so it is not sent.
 */
async function call(tool, args, tables) {
  const said = (text) => ({ said: { content: [{ type: 'text', text }], isError: true } });
  const known = Object.keys(tool.inputSchema.properties ?? {});
  const extra = Object.keys(args).filter((key) => !known.includes(key));
  if (extra.length) return said(`${tool.name} does not take ${extra.map(echo).join(', ')}. It takes: ${known.join(', ') || 'nothing'}.`);
  let held;
  try {
    // A tool that needs none of the main tables does not wait for them (src/tables.js).
    held = tool.light && tables.light ? tables.light() : await tables();
  } catch {
    return said(UNREACHABLE);
  }
  try {
    const result = await tool.run(held, args);
    return { said: { content: [{ type: 'text', text: JSON.stringify(result) }], isError: false }, answered: result };
  } catch (error) {
    if (error instanceof InputError) return said(error.message);
    throw error;
  }
}

/** Answer a line of text (stdio) or a request body (HTTP): parse it, answer it, never throw. */
export async function answer(text, tables, door = 'full') {
  let message;
  try {
    message = JSON.parse(text);
  } catch {
    return fail(null, CODE.parse, 'Not valid JSON');
  }
  if (Array.isArray(message)) return fail(null, CODE.request, 'One message at a time: batches are not supported');
  try {
    return await handle(message, tables, door);
  } catch {
    return fail(message?.id, CODE.internal, 'The server could not answer this request');
  }
}
