/**
 * State laws about 340B, read from the dataset's own file (340b-state-laws.json).
 *
 * In plain words: the dataset keeps a hand-checked table of enacted state laws whose text names the
 * 340B program. This file reads that table for the site: the laws of one state, the laws of one kind,
 * and a map of which states have one. Nothing here adds to
 * or changes what the table says.
 */
import { parseCsv } from './csv';
import { formatDate } from './data';
import { BUILD_DAY } from './freshness';
import { REPOSITORIES } from './site';
import { atlasMapSvg } from './atlas-map';
import type { MapCard } from './state-map';
import { STATES, stateName, type StateTile } from './states';

/** The kinds a law may have, in the order the dataset lists them. Must match KNOWN_LAW_KINDS in scripts/dataset-shape.mjs. */
export const LAW_KINDS = ['contract-pharmacy', 'payer-nondiscrimination', 'reporting', 'medicaid', 'use-of-savings', 'study', 'other'] as const;
export type LawKind = (typeof LAW_KINDS)[number];

export interface KindInfo {
  kind: LawKind;
  label: string;
  description: string;
}

/** The answers to "may this party go to court itself under this law". Must match KNOWN_SUE_ANSWERS in scripts/dataset-shape.mjs. */
export const SUE_ANSWERS = ['yes', 'no', 'not said', 'not settled'] as const;
export type SueAnswer = (typeof SUE_ANSWERS)[number];

/** A passage of the law, with its section and the saved text it stands in. */
export interface LawPassage {
  section: string;
  quote: string;
  /** Path of the saved text inside the dataset repository. */
  text: string;
}
/** What the law says about who can do something when it is broken. Everything is in the dataset's words. */
export interface WhoCanAct {
  clinic: SueAnswer;
  pharmacy: SueAnswer;
  /** What the clinic may ask a court for. Empty where the clinic's answer is not "yes". */
  sueFor: string;
  sue: readonly LawPassage[];
  agencies: readonly { name: string; can: string }[];
  /** Each amount with what it is counted by, as the law has it. */
  penalties: readonly (LawPassage & { what: string })[];
  /** Where a complaint goes, if a page of the agency was read. */
  complaint: { to: string; url: string; note: string } | null;
  /** What the text leaves open, or what a court has said about it. */
  openPoint: string;
  readOn: string;
}

export interface Law {
  lawId: string;
  state: string;
  kinds: readonly LawKind[];
  title: string;
  citation: string;
  bill: string;
  sessionYear: string;
  act: string;
  /** ISO dates. Empty where the official page does not print the date. */
  signedDate: string;
  effectiveDate: string;
  binds: string;
  summary: string;
  limits: string;
  enforcement: string;
  /** The passage of the law that names the program, as the saved text has it. */
  quote: string;
  sourceUrl: string;
  sourceForm: string;
  /** Path of the saved text inside the dataset repository. */
  sourceText: string;
  moreUrl: string;
  moreText: string;
  retrieved: string;
  /** The day the law's text was last compared with its saved text and found the same (ISO date). */
  textChecked: string;
  /** Who compared it: the dataset's monthly check, or a person, where the state's site does not allow automated checks. */
  checkedBy: CheckedBy;
  whoCanAct: WhoCanAct;
}

export type CheckedBy = 'machine' | 'by hand';

/** After this many days without a check, a law's page says its text may have changed. */
export const CHECK_DAYS = 45;

export interface NotListed {
  state: string;
  name: string;
  reason: string;
  sourceUrl: string;
}

export interface LawsData {
  version: string;
  kinds: readonly KindInfo[];
  laws: readonly Law[];
  notListed: readonly NotListed[];
  /** Who publishes each official site, by state and host. */
  owners: ReadonlyMap<string, string>;
}

type Raw = Record<string, unknown>;

const text = (row: Raw, key: string): string => {
  const value = row[key];
  if (typeof value !== 'string') throw new Error(`Laws file: "${key}" is not text`);
  return value;
};

function toKind(value: unknown): LawKind {
  if (typeof value !== 'string' || !(LAW_KINDS as readonly string[]).includes(value)) throw new Error(`Laws file: unknown kind "${String(value)}"`);
  return value as LawKind;
}

const SPLIT = ' | ';

/** Reads what a law says about who can act. Cells with several entries belong together entry by entry, so unequal counts stop the build. */
function toWhoCanAct(lawId: string, value: unknown): WhoCanAct {
  const stop = (what: string): never => {
    throw new Error(`Laws file: ${lawId}, who can act: ${what}`);
  };
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return stop('there is no answer');
  const row = value as Raw;
  const answer = (key: string): SueAnswer => {
    const said = text(row, key);
    return (SUE_ANSWERS as readonly string[]).includes(said) ? (said as SueAnswer) : stop(`unknown answer "${said}"`);
  };
  const entries = (...keys: string[]): string[][] => {
    const cells = keys.map((k) => text(row, k)).map((cell) => (cell === '' ? [] : cell.split(SPLIT).map((e) => e.trim())));
    if (cells.some((c) => c.length !== cells[0]!.length)) stop(`${keys.join(', ')} do not have the same number of entries`);
    if (cells.some((c) => c.includes(''))) stop(`${keys.join(', ')} have an empty entry`);
    return cells[0]!.map((_, i) => cells.map((c) => c[i]!));
  };
  const clinic = answer('clinic_can_sue');
  const pharmacy = answer('pharmacy_can_sue');
  const sueFor = text(row, 'sue_for');
  if ((clinic === 'yes') !== (sueFor !== '')) stop('what the clinic may ask for belongs with the answer "yes"');
  const sue = entries('sue_section', 'sue_quote', 'sue_text').map(([section, quote, path]) => ({ section: section!, quote: quote!, text: path! }));
  if ([clinic, pharmacy].some((a) => a === 'yes' || a === 'no') && sue.length === 0) stop('a "yes" or "no" has no words of the law');
  const [to, url, note] = [text(row, 'complaint_to'), text(row, 'complaint_url'), text(row, 'complaint_note')];
  if ((to === '') !== (url === '')) stop('a complaint page needs an office and an address');
  if (url !== '' && !url.startsWith('https://')) stop('the complaint page is not https');
  const readOn = text(row, 'read_on');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(readOn)) stop('there is no day it was read');
  return {
    clinic,
    pharmacy,
    sueFor,
    sue,
    agencies: entries('agency', 'agency_can').map(([name, can]) => ({ name: name!, can: can! })),
    penalties: entries('penalty', 'penalty_section', 'penalty_quote', 'penalty_text').map(([what, section, quote, path]) => ({ what: what!, section: section!, quote: quote!, text: path! })),
    complaint: to === '' ? null : { to, url, note },
    openPoint: text(row, 'open_point'),
    readOn,
  };
}

/** Reads the record of when each law's text was last checked (the dataset's laws/checked.csv). */
function parseChecked(csv: string): Map<string, { checked: string; how: CheckedBy }> {
  const out = new Map<string, { checked: string; how: CheckedBy }>();
  for (const row of parseCsv(csv)) {
    const how = row['how'];
    const checked = row['checked'] ?? '';
    if (how !== 'machine' && how !== 'by hand') throw new Error(`Laws check record: ${row['law_id']} has the method "${String(how)}"`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(checked)) throw new Error(`Laws check record: ${row['law_id']} has no date checked`);
    out.set(row['law_id'] ?? '', { checked, how });
  }
  return out;
}

/**
 * Reads the dataset's laws document, and the record of when each law's text was last checked.
 * Throws on anything it does not expect, so a changed file stops the build. Without a record, a
 * law counts as checked on the day its page was saved.
 */
export function parseLaws(json: string, checkedCsv?: string): LawsData {
  const checks = checkedCsv === undefined ? undefined : parseChecked(checkedCsv);
  const document = JSON.parse(json) as Raw;
  const list = (key: string): Raw[] => {
    const value = document[key];
    if (!Array.isArray(value)) throw new Error(`Laws file: "${key}" is not a list`);
    return value as Raw[];
  };
  const kinds = list('kinds').map((k) => ({ kind: toKind(k['kind']), label: text(k, 'label'), description: text(k, 'description') }));
  const laws = list('laws').map((r): Law => {
    const state = text(r, 'state');
    stateName(state);
    const lawKinds = r['kinds'];
    if (!Array.isArray(lawKinds) || lawKinds.length === 0) throw new Error(`Laws file: ${text(r, 'law_id')} has no kind`);
    return {
      lawId: text(r, 'law_id'),
      state,
      kinds: lawKinds.map(toKind),
      title: text(r, 'title'),
      citation: text(r, 'citation'),
      bill: text(r, 'bill'),
      sessionYear: text(r, 'session_year'),
      act: text(r, 'act'),
      signedDate: text(r, 'signed_date'),
      effectiveDate: text(r, 'effective_date'),
      binds: text(r, 'binds'),
      summary: text(r, 'summary'),
      limits: text(r, 'limits'),
      enforcement: text(r, 'enforcement'),
      quote: text(r, 'quote'),
      sourceUrl: text(r, 'source_url'),
      sourceForm: text(r, 'source_form'),
      sourceText: text(r, 'source_text'),
      moreUrl: text(r, 'more_url'),
      moreText: text(r, 'more_text'),
      retrieved: text(r, 'retrieved'),
      ...checkOf(checks, text(r, 'law_id'), text(r, 'retrieved')),
      whoCanAct: toWhoCanAct(text(r, 'law_id'), r['who_can_act']),
    };
  });
  if (checks !== undefined && checks.size !== laws.length) throw new Error('Laws check record: it does not have one row for each law');
  const notListed = list('not_listed').map((r) => {
    const state = text(r, 'state');
    stateName(state);
    return { state, name: text(r, 'name'), reason: text(r, 'reason'), sourceUrl: text(r, 'source_url') };
  });
  const owners = new Map(list('sites').map((s) => [`${text(s, 'state')} ${text(s, 'host')}`, text(s, 'owner')]));
  for (const law of laws) {
    for (const url of [law.sourceUrl, law.moreUrl]) {
      if (url !== '' && !url.startsWith('https://')) throw new Error(`Laws file: ${law.lawId} has a link that is not https`);
    }
  }
  return { version: text(document, 'dataset_version'), kinds, laws, notListed, owners };
}

function checkOf(checks: Map<string, { checked: string; how: CheckedBy }> | undefined, lawId: string, retrieved: string): { textChecked: string; checkedBy: CheckedBy } {
  if (checks === undefined) return { textChecked: retrieved, checkedBy: 'machine' };
  const found = checks.get(lawId);
  if (!found) throw new Error(`Laws check record: no row for ${lawId}`);
  return { textChecked: found.checked, checkedBy: found.how };
}

/** Whole days from one ISO date to another. */
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Whether a law's text was last checked more than CHECK_DAYS before `today` (an ISO date). */
export function checkIsOld(law: Law, today: string): boolean {
  return daysBetween(law.textChecked, today) > CHECK_DAYS;
}

/** The sentence on a law's page about when its text was last checked, saying plainly when it is old or done by hand. */
export function checkSentence(law: Law, today: string): string {
  const old = checkIsOld(law, today);
  const when = `Text last checked${law.checkedBy === 'by hand' ? ' by hand' : ''} ${formatDate(law.textChecked)}`;
  const parts = [when + (old ? `, more than ${CHECK_DAYS} days ago, so it may have changed since` : '')];
  if (law.checkedBy === 'by hand') parts.push("the state's site does not allow automated checks, so a person compares the text");
  return `${parts.join('; ')}.`;
}

/** The short line under a law in a list of laws. */
export function checkLine(law: Law, today: string): string {
  const old = checkIsOld(law, today) ? `, more than ${CHECK_DAYS} days ago` : '';
  const hand = law.checkedBy === 'by hand' ? ' by hand' : '';
  return `Text checked${hand} ${formatDate(law.textChecked)}${old}.`;
}

/** One line for the list of all laws: when their texts were checked, how many by hand, how many are old. */
export function checksSummary(data: LawsData, today: string): string {
  const days = [...new Set(data.laws.map((l) => l.textChecked))].sort();
  const first = days[0];
  const last = days[days.length - 1];
  if (first === undefined || last === undefined) return '';
  const when = first === last ? `on ${formatDate(first)}` : `between ${formatDate(first)} and ${formatDate(last)}`;
  const hand = data.laws.filter((l) => l.checkedBy === 'by hand').length;
  const old = data.laws.filter((l) => checkIsOld(l, today)).length;
  const words = [`Each law's text was last checked against its official page ${when}.`];
  if (hand > 0) words.push(hand === 1 ? '1 law is on a site that does not allow automated checks and is checked by a person.' : `${hand} laws are on sites that do not allow automated checks and are checked by a person.`);
  if (old > 0) words.push(`${old} ${old === 1 ? 'has' : 'have'} not been checked in the last ${CHECK_DAYS} days.`);
  return words.join(' ');
}

/** Today's date as the build sees it (ISO), the same day the rest of the site measures from. */
export function buildDay(): string {
  return BUILD_DAY;
}

let cached: LawsData | undefined;

/** The laws table of the copy of the dataset this site was built from. */
export function getLaws(): LawsData {
  if (cached) return cached;
  const modules = import.meta.glob('../data/dataset/340b-state-laws.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const json = Object.values(modules)[0];
  if (json === undefined) throw new Error('src/data/dataset/340b-state-laws.json is missing. Run: npm run sync');
  const records = import.meta.glob('../data/dataset/state-laws-checked.csv', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const checked = Object.values(records)[0];
  if (checked === undefined) throw new Error('src/data/dataset/state-laws-checked.csv is missing. Run: npm run sync');
  cached = parseLaws(json, checked);
  return cached;
}

/** The address of the page of all state laws. */
export const LAWS_HOME = '/laws/';

/** The address of a state's laws page. Only a state with a listed law has one. */
export function lawsPath(code: string): string {
  return `${LAWS_HOME}${code.toLowerCase()}/`;
}

/** The address of the page that lists every law of one kind. */
export function kindPath(kind: LawKind): string {
  return `${LAWS_HOME}${kind}/`;
}

/** What a kind's own page is called, and its opening line where the dataset's wording does not stand alone. */
export const KIND_PAGES: Record<LawKind, { heading: string; opening?: string }> = {
  'contract-pharmacy': { heading: 'Contract pharmacy laws' },
  'payer-nondiscrimination': { heading: 'Payer and PBM laws' },
  reporting: { heading: 'Reporting laws', opening: 'These laws have covered entities, or others, report 340B figures to the state or to a body the law names, or have the figures published.' },
  medicaid: { heading: 'Medicaid laws' },
  'use-of-savings': { heading: 'Use-of-savings laws' },
  study: { heading: 'Study and task force laws' },
  other: { heading: 'Other 340B laws', opening: 'These laws name 340B and do something the other kinds do not cover.' },
};

/** The line that opens a kind's page: what a law of that kind does. */
export function kindOpening(info: KindInfo): string {
  return KIND_PAGES[info.kind].opening ?? `A law of this kind ${info.description.charAt(0).toLowerCase()}${info.description.slice(1)}`;
}

/** What to call a law in a heading or a list: its short title, else its place in the code, else its bill or act. */
export function lawName(law: Law): string {
  return law.title || law.citation || law.bill || law.act;
}

/** A state's laws, oldest session first (the order of the table). */
export function lawsOf(data: LawsData, code: string): Law[] {
  return data.laws.filter((l) => l.state === code);
}

/** The laws of one kind, by state name A to Z, then oldest session first. */
export function lawsOfKind(data: LawsData, kind: LawKind): Law[] {
  return data.laws
    .filter((l) => l.kinds.includes(kind))
    .sort((a, b) => stateName(a.state).localeCompare(stateName(b.state), 'en') || a.sessionYear.localeCompare(b.sessionYear) || a.lawId.localeCompare(b.lawId));
}

/** The latest day any law in the table was read (ISO); each law has its own day. The data page dates the laws files by it. */
export function lawsDay(data: LawsData): string {
  return data.laws.reduce((day, l) => (l.retrieved > day ? l.retrieved : day), '');
}

/** The kinds with at least one listed law, in the order of the table, each with its count of laws and of states. */
export function kindCounts(data: LawsData): (KindInfo & { laws: number; states: number })[] {
  return data.kinds
    .map((k) => {
      const own = lawsOfKind(data, k.kind);
      return { ...k, laws: own.length, states: new Set(own.map((l) => l.state)).size };
    })
    .filter((k) => k.laws > 0);
}

/** States with at least one listed law, and states with none, each A to Z by name. */
export function statesByLaws(data: LawsData): { withLaws: StateTile[]; without: StateTile[] } {
  const has = new Set(data.laws.map((l) => l.state));
  const byName = [...STATES].sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return { withLaws: byName.filter((s) => has.has(s.code)), without: byName.filter((s) => !has.has(s.code)) };
}

/** The office that publishes the page a link goes to, for example "Arkansas General Assembly". */
export function ownerOf(data: LawsData, state: string, url: string): string {
  const host = new URL(url).hostname;
  const owner = data.owners.get(`${state} ${host}`);
  if (!owner) throw new Error(`No owner is recorded for ${host} (${state})`);
  return owner;
}

/** Where the saved text of a page can be read: the dataset's public repository, at this version. */
export function savedTextUrl(data: LawsData, path: string): string {
  return `${REPOSITORIES.dataset}/blob/v${data.version}/${path}`;
}

/**
 * The map of states as inline SVG, for the laws pages (KAtlasMap). A state with a listed law is drawn
 * filled and is a link to its page; a state with none is plain. With `kind`, only states with a
 * law of that kind are filled. `current` marks the state whose page the map is on.
 */
export function lawsMapSvg(data: LawsData, id: string, options: { current?: string; kind?: LawKind } = {}): string {
  const { current, kind } = options;
  const counts = lawCounts(data, kind);
  const filled = [...STATES].filter((s) => counts.has(s.code)).sort((a, b) => a.name.localeCompare(b.name, 'en'));
  const what = kind === undefined ? 'a 340B law' : 'a law of this kind';
  return atlasMapSvg({
    id,
    title: `States with ${what}`,
    desc: `A map of the 50 states and the District of Columbia. With ${what}: ${filled.map((s) => s.name).join(', ')}.`,
    tile: (s) => {
      const n = counts.get(s.code) ?? 0;
      if (n === 0) return { tone: 'none' };
      return { tone: 'has', href: lawsPath(s.code), label: lawCountWords(n, kind), current: s.code === current, card: true };
    },
  });
}

const lawCountWords = (n: number, kind?: LawKind): string => `${n} ${n === 1 ? 'law' : 'laws'}${kind === undefined ? '' : ' of this kind'}`;

function lawCounts(data: LawsData, kind?: LawKind): Map<string, number> {
  const counts = new Map<string, number>();
  for (const law of data.laws) {
    if (kind === undefined || law.kinds.includes(kind)) counts.set(law.state, (counts.get(law.state) ?? 0) + 1);
  }
  return counts;
}

/** One line for each state with a law, shown under the map while the state is pointed at. */
export function lawsMapCards(data: LawsData, options: { kind?: LawKind } = {}): MapCard[] {
  const counts = lawCounts(data, options.kind);
  return STATES.filter((s) => counts.has(s.code)).map((s) => ({ code: s.code, name: s.name, note: `${lawCountWords(counts.get(s.code)!, options.kind)}. Select the state to read ${counts.get(s.code) === 1 ? 'it' : 'them'}.` }));
}
