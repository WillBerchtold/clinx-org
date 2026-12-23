/**
 * Fills the figures the draft takes from the site's own data, for one health center, when the site is built. It reads
 * the site's data files, so a page's front matter may use it and a script for the browser may not.
 *
 * A figure is held back by the site's own rules: hc-peers.ts leaves out a share that would give a withheld count away,
 * and hc-insurance.ts prints a state's share only where it holds up. The health center's total number of patients is
 * never handed over: beside its ZIP codes it could give a withheld count away.
 */
import { areaPath, getState, seriesOf } from '../../../lib/hc-areas';
import { insuranceCenterPath, insuranceStates, lastYear, nationalLine, stateShare, reportsIn } from '../../../lib/hc-insurance';
import { ENOUGH, centerByKey, hasPeersPage, peersCenterPath, peersYear, spotsOf } from '../../../lib/hc-peers';
import { centerKeys, formatDay, headerRows, linesOf, recordsSource, reportedValue } from '../../../lib/hc-records';
import { centerRows, checkSentence, isBroad, laterStartSentence, ownPage, sourceOf, statePagePath, stateSentence, statusOf } from '../../../lib/hc-work-rule';
import { isHere } from './area';
import type { Alike, AreaChange, Beside, Care, Center, OwnReport, SiteFigures } from './types';
import { ourDays, stateHead, stateName } from './words';

const SITE = 'https://clinx.org';
/** A state's share says something about a health center only beside a few others. */
const FEW_CENTERS = 3;
const tenths = (n: number): string => `${(n / 10).toFixed(1)}%`;
const copiedDay = (year: number): string => recordsSource().workbooks[String(year)]!.retrieved_utc.slice(0, 10);

/** What holds for a whole state or for the country is worked out once: every health center's file asks for it. */
const kept = new Map<string, unknown>();
function once<T>(id: string, make: () => T): T {
  if (!kept.has(id)) kept.set(id, make());
  return kept.get(id) as T;
}
function insuranceOf(key: string): SiteFigures['insurance'] {
  const year = lastYear();
  const state = insuranceStates().find((s) => s.code === centerByKey(key).row.state);
  const enough = state && reportsIn(state.centers, year) >= FEW_CENTERS;
  const beside = (figure: 'uninsured' | 'medicaid', kind: 'none' | 'medicaid'): Beside | undefined => {
    const own = centerByKey(key).figures[figure];
    // None at all is the place's rule and not its need: Palau has no Medicaid.
    if (typeof own !== 'number' || own === 0) return undefined;
    const share = enough ? once(`${state.code} ${kind}`, () => stateShare(state.centers, year, kind)) : undefined;
    return { own: tenths(own), ...(share?.value ? { state: share.text } : {}), country: once(kind, () => nationalLine(kind).years.find((y) => y.year === year)!.share) };
  };
  const [uninsured, medicaid] = [beside('uninsured', 'none'), beside('medicaid', 'medicaid')];
  if (!uninsured && !medicaid) return null;
  return { year, copied: copiedDay(year), url: SITE + insuranceCenterPath(key), uninsured, medicaid };
}

/** What fits the Need list: income, and the chronic and mental health conditions it names. Cost, grants and sites do not. */
const ALIKE: Readonly<Record<string, string>> = {
  poverty: 'income at or below the federal poverty guideline',
  bloodpressure: 'high blood pressure',
  diabetes: 'diabetes',
  depression: 'depression or another mood disorder',
  anxiety: 'anxiety or PTSD',
};
function alikeOf(key: string): SiteFigures['alike'] {
  const spots = spotsOf(key);
  const rows = Object.entries(ALIKE).flatMap(([id, label]): Alike[] => {
    const s = spots.find((x) => x.measure.id === id)!;
    if (typeof s.own !== 'number' || s.low === undefined || s.high === undefined || s.published < ENOUGH) return [];
    if (id === 'poverty' && centerByKey(key).incomeOfFew) return [];
    return [{ id, label, where: s.measure.where, own: tenths(s.own), low: tenths(s.low), high: tenths(s.high) }];
  });
  return rows.length ? { year: peersYear(), copied: copiedDay(peersYear()), url: SITE + peersCenterPath(key), peers: spots[0]!.peers, rows } : null;
}

/** The cells read from the health center's own report, each with what its line's title has to say: a line that changes stops the build. */
const CELLS = {
  patients: ['T3b_L8_Cd', /^Total Patients\b/],
  english: ['T3b_L12_Ca', /^Patients with Limited English Proficiency/],
  farmworkers: ['T4_L16_Ca', /^Total Migratory and Seasonal Agricultural Workers/],
  homeless: ['T4_L23_Ca', /^Total Homeless/],
  incomeUnknown: ['T4_L5_Ca', /^Unknown/],
  incomeAll: ['T4_L6_Ca', /^TOTAL/i],
  colorectal: ['T6b_L19_Cc', /46 through 75 years of age .*colorectal cancer/],
  colorectalOf: ['T6b_L19_Cb', /46 through 75 years of age .*colorectal cancer/],
  breast: ['T6b_L11a_Cc', /women 52.74 years of age .*mammogram/],
  breastOf: ['T6b_L11a_Cb', /women 52.74 years of age .*mammogram/],
  cervical: ['T6b_L11_Cc', /women 24.64 years of age .*cervical cancer/],
  cervicalOf: ['T6b_L11_Cb', /women 24.64 years of age .*cervical cancer/],
} as const satisfies Record<string, readonly [string, RegExp]>;
type CellName = keyof typeof CELLS;
let checked = false;
function checkCells(year: number): void {
  if (checked) return;
  const lines = linesOf(year);
  for (const [name, [uiid, title]] of Object.entries(CELLS)) if (!title.test((lines.find((l) => l.uiid === uiid)?.lineTitle ?? '').replace(/^MEASURE: (?:Percentage of )?/, ''))) throw new Error(`${uiid} no longer says what the draft reads as "${name}" in ${year}`);
  checked = true;
}
/** Under this share of patients a special population is given as a number; above it, a number would be close to the total. */
const NEARLY_ALL = 0.9;
function ownOf(key: string): OwnReport {
  const year = recordsSource().latest_year;
  checkCells(year);
  const read = (name: CellName): number | undefined => {
    const value = reportedValue(key, year, CELLS[name][0]);
    return value !== undefined && /^\d+$/.test(value) ? Number(value) : undefined;
  };
  const share = (part: CellName, whole: CellName): string | undefined => {
    const [a, b] = [read(part), read(whole)];
    return a === undefined || !b || a > b ? undefined : tenths(Math.floor((a * 2000 + b) / (b * 2)));
  };
  const patients = read('patients') ?? 0;
  const served = (name: 'homeless' | 'farmworkers'): { served?: number } => {
    const n = read(name);
    return n && n < NEARLY_ALL * patients ? { served: n } : {};
  };
  const { flags } = headerRows().find((h) => h.key === key && h.year === year)!;
  const has = (...names: (keyof typeof flags)[]): boolean => names.some((n) => flags[n] === 'TRUE');
  const [colorectal, breast, cervical] = [share('colorectal', 'colorectalOf'), share('breast', 'breastOf'), share('cervical', 'cervicalOf')];
  return {
    year,
    english: share('english', 'patients'),
    // HRSA counts everyone seen at a site near public housing, not its residents, so that number is left to the clinic.
    special: [...(has('ho', 'hp') ? [{ id: 'homeless' as const, ...served('homeless') }] : []), ...(has('msaw') ? [{ id: 'farmworkers' as const, ...served('farmworkers') }] : []), ...(has('ph', 'rph') ? [{ id: 'housing' as const }] : [])],
    screening: { ...(colorectal && { colorectal }), ...(breast && { breast }), ...(cervical && { cervical }) },
    medicaidAdults: once('adults', () => new Map(centerRows().map((r) => [r.key, r.medicaid.n]))).get(key) || undefined,
    incomeUnknown: share('incomeUnknown', 'incomeAll'),
  };
}

function workRuleOf(state: string): SiteFigures['workRule'] {
  const s = statusOf(state);
  // What a state asked for is for the clinic to follow; it does not belong in an application.
  const { asked, ...standing } = s;
  // The draft says "New York State" and "Washington State" throughout: both are cities too.
  const full = (words: string): string => (stateName(state).endsWith(' State') ? words.replace(new RegExp(`\\b${stateHead(state).replace(/ State$/, '')}\\b(?! State)`, 'g'), stateName(state)) : words);
  const says = full(ourDays(stateSentence(standing)));
  const reaches = isBroad(s.group) || (s.group === 'waiver' && s.pause_end !== undefined);
  const page = ownPage(s);
  const tracker = sourceOf('tracker');
  const by = [page && `${page.label}${page.day ? `, ${ourDays(formatDay(page.day))}` : ''}`, (s.said_by === 'tracker' || !page) && `${tracker.who}, ${tracker.label}, ${ourDays(formatDay(tracker.day))}`].filter(Boolean).join('; ');
  const more = [!reaches && says, asked && full(ourDays(stateSentence(s))).slice(says.length).trim(), full(ourDays(laterStartSentence(s))), ourDays(checkSentence())].filter(Boolean).join(' ');
  // The first sentence is the one of the site's insurance page.
  const what = 'Under a 2025 law, many adults will have to show work, school or service to have Medicaid.';
  return { text: reaches ? `${what} ${says}` : '', by: `${sourceOf('law').label}; ${by}`, more, urls: [SITE + statePagePath(state), ...(page ? [page.url] : [])] };
}

/** The last year another health center of the file reported, where HRSA's latest reports do not have it. */
function goneOf(center: Center): SiteFigures['gone'] {
  const latest = recordsSource().latest_year;
  const last = new Map<string, number>();
  for (const h of headerRows()) last.set(h.key, Math.max(h.year, last.get(h.key) ?? 0));
  return Object.fromEntries(center.centers.flatMap((c) => ((last.get(c.key) ?? latest) < latest ? [[c.key, last.get(c.key)!]] : [])));
}

const CARE: Readonly<Record<string, Care>> = { 'hpsa-pc': 'primary care', 'hpsa-dh': 'dental health', 'hpsa-mh': 'mental health', mua: 'medically underserved' };
/** Designations of an area or of a population. Those of a single clinic, prison or hospital say nothing about the place. */
const OF_A_PLACE = /^(?:HPSA (?:Geographic|Population)|Medically Underserved)/;
/** The letters HRSA puts before a name for whom it covers. A mix of them is said in general words. */
const WHO: readonly [RegExp, string][] = [
  [/^(?:LI|Low[ -]Inc(?:ome)?)(?:\s*[-–:]\s*|\s+(?=[A-Z])|\/(?=MSSA))/, 'low-income residents of'],
  [/^ME\s*[-–:]\s*|^Medicaid Eligible\s*[-–:]\s*/i, 'people eligible for Medicaid in'],
  [/^(?:MI|MIP)\s*[-–:]\s*/, 'medically indigent residents of'],
  [/^(?:MSFW|MFW)\s*[-–:]\s*/i, 'migrant and seasonal farmworkers in'],
  [/^(?:HMLS|Homeless)\s*[-–:]\s*/i, 'people experiencing homelessness in'],
];
function whoAndWhere(published: string, type: string): { who: string; name: string } {
  const name = published.replaceAll('&amp;', '&').replace(/\s+/g, ' ').trim();
  const known = WHO.find(([letters]) => letters.test(name));
  if (known) return { who: known[1], name: name.replace(known[0], '') };
  return { who: /Population/.test(type) ? 'part of the population of' : '', name: name.replace(/^(?:[A-Z]{1,5}|Low Income)(?:\/[A-Z]{1,5})+(?:\s*[-–:]\s*|\s+(?=MSSA))|^HN\s*[-–]\s*/, '') };
}
function areasOf(center: Center): SiteFigures['areas'] {
  const homes = new Set(center.zips.flatMap((z) => (z.county && z.county_state ? [`${z.county}, ${z.county_state}`] : [])));
  const states = [...new Set([...homes].map((h) => h.slice(-2)))].sort();
  const changes = new Map<string, AreaChange>();
  let copied = '';
  for (const state of states) {
    const file = getState(state);
    copied = file.snapshot_day;
    const recent = file.recent.flatMap((r) => (r.event === 'updated' || (r.event === 'designated' && r.status !== 'Designated') ? [] : [{ r, what: r.event, day: r.event_date_iso }]));
    for (const { r, what, day } of [...recent, ...file.proposed.map((p) => ({ r: p, what: 'proposed' as const, day: p.last_update_date_iso }))]) {
      const counties = r.counties.split(';').map((c) => c.trim()).filter(Boolean);
      if (!OF_A_PLACE.test(r.designation_type) || !counties.some((c) => homes.has(c))) continue;
      const change: AreaChange = { ...whoAndWhere(r.name, r.designation_type), care: CARE[seriesOf(r)]!, what, day, counties: counties.filter((c) => homes.has(c)), ...(counties.length > 1 && { wide: true }) };
      if (!isHere(change, center.zips, center.sites)) continue;
      changes.set([what, change.care, change.who, change.name, r.counties].join('|'), change);
    }
  }
  return changes.size ? { copied, urls: Object.fromEntries(states.filter((s) => [...changes.values()].some((c) => c.counties.some((x) => x.endsWith(s)))).map((s) => [s, SITE + areaPath(s)])), changes: [...changes.values()] } : null;
}

export function siteFigures(center: Center): SiteFigures {
  const known = centerKeys().includes(center.key) && hasPeersPage(center.key);
  return {
    insurance: known ? insuranceOf(center.key) : null,
    alike: known ? alikeOf(center.key) : null,
    own: known ? ownOf(center.key) : null,
    workRule: workRuleOf(center.state),
    gone: goneOf(center),
    areas: areasOf(center),
  };
}
