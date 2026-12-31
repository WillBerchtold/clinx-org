/**
 * The states, and where each stands on this site.
 * A state is "live" only when its filings are in the dataset. A live state may still carry the facts about its law and its posting page. Nothing here is typed from memory
 * about a state's law: "watch" entries carry the state's own page as their source.
 */

import { STATES, stateMapSvg, type MapCard, type MapTile, type StateTile } from './state-map';

export { STATES, TILE, type StateTile } from './state-map';

/**
 * live: its filings are in the dataset.
 * law:  the state has a 340B reporting law in force, read from the law itself.
 * none: neither.
 */
export type StateStatus = 'live' | 'law' | 'none';

/** What the public can see of a state's filings, as far as the law or the state's own page says. */
export type Visibility = 'posted' | 'named' | 'partial' | 'planned' | 'totals' | 'none';

/**
 * The kind of reporting a state has, by what the state itself makes public.
 * own-reports:            each filer's own report is posted.
 * named-in-state-report:  one state report with a figure for each named entity.
 * state-totals:           one state report with totals only (or, by the law, one to come).
 * not-posted-yet:         reports are required and the state itself has posted none.
 */
export type ReportingGroup = 'own-reports' | 'named-in-state-report' | 'state-totals' | 'not-posted-yet';

export interface GroupInfo {
  id: ReportingGroup;
  label: string;
  /** What this kind of source can and cannot tell a reader. */
  description: string;
}

/** The four kinds, in the order the pages show them: from the most a reader can see to nothing yet. */
export const REPORTING_GROUPS: readonly GroupInfo[] = [
  {
    id: 'own-reports',
    label: "Each filer's own report is posted",
    description:
      'The state posts the report each covered entity sent in. A reader can see every line a filer reported, and the page it is on. Each state has its own form, so figures from two states are shown side by side only as each state printed them.',
  },
  {
    id: 'named-in-state-report',
    label: 'One state report with a figure for each named entity',
    description:
      "The state puts the figures in one report of its own and names the entities in it. A reader can see one figure for each entity named. The entities' own reports are not public, so the detail behind a figure is out of reach.",
  },
  {
    id: 'state-totals',
    label: 'One state report with totals only',
    description:
      'The state publishes figures added together for the whole state. A reader can see the state totals and nothing about any one hospital or health center. Where a law sets this up and no report has been posted yet, the entry says so.',
  },
  {
    id: 'not-posted-yet',
    label: 'Reports are required, the state has posted none of them',
    description:
      'A reporting law is in force or about to be, and covered entities must report. The state itself has posted none of these reports. Each entry names the official source to look at.',
  },
];

export const GROUP_IDS: readonly ReportingGroup[] = REPORTING_GROUPS.map((g) => g.id);

export interface StateSource {
  label: string;
  href: string;
}

export interface StateEntry {
  status: StateStatus;
  /** The kind of reporting the state has. Every state with a reporting law has one. */
  group: ReportingGroup;
  /** What a reader can get from the state today, in a sentence or two. */
  publicNow: string;
  /** For a live state: its page on this site. */
  href?: string;
  /** For a live state: what is in the scorecard, in a few words. */
  summary?: string;
  /** For a state with a reporting law: what the public can see. */
  visibility?: Visibility;
  /** For a state with a reporting law: who reports, to whom, and what is published. Facts from the sources only. */
  stands?: string;
  /** The law, and the state's own page where one was read. */
  sources?: readonly StateSource[];
  /** For a live state: a line the state's own page prints about a filer that is not in the scorecard, quoted exactly. */
  listingNote?: { quote: string; label: string; href: string };
  /**
   * Whether the state itself has posted a report under its law, as found when its sources were last read.
   * This is about the state, not about ClinX: a state can post a report that is not in the scorecard yet.
   */
  reportPosted: boolean;
  /** The day (YYYY-MM-DD) this entry's sources were last read. Entries read in the first round, 11 to 16 November 2026, carry its last day. */
  readOn: string;
  /** The state's short sentence on the Scorecard's map: the kind of report and its year. It says nothing publicNow does not. */
  mapNote: string;
}

/** The last day of the first round of reading the states' sources. */
const FIRST_ROUND = '2026-11-16';

export const VISIBILITY_LABEL: Readonly<Record<Visibility, string>> = {
  posted: 'Each report posted',
  named: 'Some filers named',
  partial: 'Some figures by filer, set by law',
  planned: 'Posting set by law',
  totals: 'State totals only',
  none: 'None public yet',
};

/**
 * Only states that are in the dataset, or whose reporting law was read at its source.
 * Each "law" entry was checked against the pages in `sources` between 11 and 16 November 2026;
 * Hawaii and Illinois were added from the dataset's laws table on 15 November 2026, and Illinois,
 * Indiana, Maine, Ohio and Washington were read again on 16 November 2026. An entry read again later
 * carries that day in `readOn`.
 * This is the one place these facts are typed: the Scorecard's rows and map sentences, the state pages
 * and the open file 340b-reporting-states.json are all written from it, so they cannot disagree.
 */
export const STATE_REGISTRY: Readonly<Record<string, StateEntry>> = {
  RI: {
    status: 'live',
    reportPosted: true,
    readOn: FIRST_ROUND,
    mapNote: "Each covered entity's own report for calendar year 2025, with every schedule.",
    group: 'own-reports',
    href: '/scorecard/ri/',
    summary: 'Calendar year 2025',
    visibility: 'posted',
    publicNow: "Each covered entity's own report for calendar year 2025, as a PDF on the state's Form RIOAG-340B, with every schedule.",
    stands: "Rhode Island's law has each covered entity report by 1 April each year to the Governor, the Speaker of the House, the Senate President and the Auditor General. The Auditor General posts each report on its website.",
    sources: [{ label: 'R.I. Gen. Laws 5-19.3', href: 'https://webserver.rilegislature.gov/PublicLaws/law25/law25288.htm' }],
  },
  CO: {
    status: 'law',
    reportPosted: false,
    readOn: '2026-12-31',
    mapNote: 'The state posts none of the hospitals’ reports: each hospital posts its own. The first with 340B figures were due on 1 July 2026.',
    group: 'not-posted-yet',
    visibility: 'planned',
    publicNow: 'The state posts none of the hospitals’ reports: each hospital posts its own. The first with 340B figures were due on 1 July 2026, for fiscal year 2024. The state says to look on the hospital’s website, or to ask the state for a copy.',
    stands: "Hospitals add 340B figures to the community benefit report they send the Department of Health Care Policy and Financing each year, under a law passed in 2025. The figures are the hospital's 340B costs at market rates, its 340B purchase costs, its savings, and a description of how the savings are used. Each hospital must post that report on its own website, and the department must keep the hospitals' reports open to the public. Records that the state's open records act protects do not have to be disclosed.",
    sources: [
      { label: 'Senate Bill 25-071', href: 'https://content.leg.colorado.gov/sites/default/files/2025a_071_signed.pdf' },
      { label: 'C.R.S. 25.5-1-703', href: 'https://content.leg.colorado.gov/sites/default/files/images/olls/crs2024-title-25.5.pdf' },
      { label: "The department's page", href: 'https://hcpf.colorado.gov/hospital-community-benefit-accountability' },
    ],
  },
  HI: {
    status: 'law',
    reportPosted: false,
    readOn: '2026-11-15',
    mapNote: 'Nothing yet. The first yearly report is due no later than 1 October 2027.',
    group: 'state-totals',
    visibility: 'planned',
    publicNow: 'Nothing yet. The first yearly report of the figures added together is due no later than 1 October 2027.',
    stands: "From 1 July 2026, covered entities report each year to the state's hospital trade association on their use of contract pharmacies. The law has the association post a yearly report of the figures added together, the first no later than 1 October 2027.",
    sources: [{ label: 'HRS 481N-6', href: 'https://data.capitol.hawaii.gov/hrscurrent/Vol11_Ch0476-0490/HRS0481N/HRS_0481N-0006.htm' }],
  },
  ID: {
    status: 'live',
    reportPosted: true,
    readOn: FIRST_ROUND,
    mapNote: 'One report for 2025 from the State Controller: all covered entities added together.',
    group: 'state-totals',
    href: '/scorecard/id/',
    summary: "2025 data · statewide totals, from the state's report",
    visibility: 'totals',
    publicNow: "The State Controller's report for 2025, with the figures of all covered entities added together. It gives no figure for any one entity.",
    stands: "Idaho's law has covered entities report before 1 April each year and keeps those filings confidential. Before 15 November each year the State Controller publishes a report of the figures added together. What is public is that report.",
    sources: [
      { label: 'Idaho Code 41-351', href: 'https://legislature.idaho.gov/statutesrules/idstat/Title41/T41CH3/SECT41-351/' },
      { label: "The State Controller's report (PDF)", href: 'https://idaho-sco-central-registry-documents.s3.us-gov-west-1.amazonaws.com/340B+Program+Reports/CY2025+340B+Program+Report.pdf' },
      { label: 'Where the state lists it', href: 'https://transparent.idaho.gov/featured-resources' },
    ],
  },
  IL: {
    status: 'law',
    reportPosted: false,
    readOn: FIRST_ROUND,
    mapNote: 'Nothing is public yet. The first reports can be expected by 1 August 2027.',
    group: 'not-posted-yet',
    visibility: 'none',
    publicNow: 'Nothing is public yet. The first reports to the General Assembly can be expected by 1 August 2027.',
    stands:
      'Covered entities report to the General Assembly "On or before August 1, 2026 and each August 1 thereafter", under Section 20 of the act. The act was signed on 7 August 2026, after that first date, so the first reports can be expected by 1 August 2027. That is a reading of the dates; the act does not say it. Hospitals with fewer than 100 beds, critical access hospitals, safety-net hospitals and grantees start in 2029. Section 25 adds a report on 340B in Medicaid, which the Medicaid department makes by 1 January 2028.',
    sources: [{ label: 'Public Act 104-0758', href: 'https://www.ilga.gov/Legislation/PublicActs/View/104-0758' }],
  },
  IN: {
    status: 'live',
    reportPosted: true,
    readOn: '2026-12-22',
    mapNote: 'One report for 2025 from the Department of Health: totals by group of hospitals, and no hospital named.',
    group: 'state-totals',
    href: '/scorecard/in/',
    summary: "2025 data · statewide totals, from the state's report",
    visibility: 'totals',
    publicNow:
      "The Department of Health's first annual 340B report, dated 15 November 2026, for calendar year 2025. It gives the figures of 70 hospital reports added together, for the state and for groups of hospitals, and names no hospital. It does not say how hospitals used their savings.",
    stands: "Reports are due to the Department of Health before 1 April each year, for the calendar year before. The law keeps each hospital's filing confidential and has the department publish a yearly report of the figures added together.",
    sources: [
      { label: 'IC 16-40-6 (Senate Bill 118, 2025)', href: 'https://iga.in.gov/pdf-documents/124/2025/senate/bills/SB0118/SB0118.05.ENRH.pdf' },
      { label: "The department's report (PDF)", href: 'https://www.in.gov/health/cshcr/files/IDOH%20340B%20Report%20FINAL%2011-15-26.pdf' },
      { label: "The department's page", href: 'https://www.in.gov/health/cshcr/reports-on-healthcare-facilities/' },
    ],
  },
  ME: {
    status: 'live',
    reportPosted: true,
    readOn: FIRST_ROUND,
    mapNote: 'Four totals for the hospitals added together, and two lists of drugs, for fiscal year 2024.',
    group: 'state-totals',
    href: '/scorecard/me/',
    summary: "Fiscal year 2024 · statewide totals and drug lists, from the state's report",
    visibility: 'totals',
    publicNow:
      "The Maine Health Data Organization's first annual 340B report, dated 2 April 2026, for fiscal year 2024. It gives four totals for the 27 hospitals added together, a list of the most costly drugs and a list of the most frequently dispensed drugs, and each hospital's own description of how it uses the program. Its tables name no hospital, though a drug row with a hospital count of 1 gives one hospital's figures for that drug. One hospital's own description also gives dollar figures, such as the free care it gave. ClinX shows the totals and both lists, and lists the hospitals' descriptions without copying them.",
    stands: "Hospitals report each year to the Maine Health Data Organization. The law has the organization post each hospital's report, and also produce and post a report that summarizes what the hospitals sent.",
    sources: [
      { label: '22 M.R.S. 1728', href: 'https://legislature.maine.gov/statutes/22/title22sec1728.html' },
      { label: "The organization's first annual report (PDF)", href: 'https://mhdo.maine.gov/_pdf/340B_Annual_Report_260402.pdf' },
    ],
  },
  MN: {
    status: 'live',
    reportPosted: true,
    readOn: FIRST_ROUND,
    mapNote: "One net 340B revenue figure for each entity the state's reports name, for 2024 and for 2023.",
    group: 'named-in-state-report',
    href: '/scorecard/mn/',
    summary: "2024 data and 2023 data · one figure per entity, from the state's reports",
    visibility: 'named',
    publicNow: "The Department of Health's report to the legislature, with one net 340B revenue figure for each entity it names, and a table of statewide totals. ClinX shows two years: the report for 2024 data and the earlier one, of 25 November 2024, for 2023 data.",
    stands: "Minnesota's law has the Department of Health collect data from covered entities each year, keeps the data the entities send nonpublic, and has the department send a yearly report to the chairs and ranking minority members of the legislative committees on health care finance and policy. The law does not say the report is posted. In practice, the department posts the report on its website, where ClinX found both years' reports; each prints one net 340B revenue figure for each entity it names.",
    sources: [
      { label: 'Minn. Stat. 62J.461', href: 'https://www.revisor.mn.gov/statutes/cite/62J.461' },
      { label: "The department's report, 2024 data (PDF)", href: 'https://www.health.mn.gov/data/340b/docs/2025report.pdf' },
      { label: "The department's earlier report, 2023 data (PDF)", href: 'https://www.health.mn.gov/data/340b/docs/2024report.pdf' },
    ],
  },
  OH: {
    status: 'live',
    reportPosted: true,
    readOn: '2026-12-25',
    mapNote: "Each covered entity's report for calendar year 2025, posted as a workbook.",
    group: 'own-reports',
    href: '/scorecard/oh/',
    summary: 'Calendar year 2025 · 244 workbooks',
    visibility: 'posted',
    publicNow:
      "Since 1 October 2026 the Department of Health has posted each covered entity's report: 244 Excel workbooks for calendar year 2025, on the department's template. A workbook prints a 340B ID and no name, so ClinX names each filer as HRSA does.",
    stands: 'Covered entities report to the Department of Health by 1 July each year, starting in 2026. The law tells the department to post what is reported on its website, and it has.',
    sources: [
      { label: 'Ohio Revised Code 3701.88', href: 'https://codes.ohio.gov/ohio-revised-code/section-3701.88' },
      { label: "The department's collection of the reports", href: 'https://collection.cloudinary.com/stateofohio/c28ef875c34349e6d43fb68257a0d06d' },
    ],
  },
  VT: {
    status: 'live',
    reportPosted: true,
    readOn: FIRST_ROUND,
    mapNote: "Each reporting hospital's one-page financial detail for its 2025 fiscal year. The state marks it draft.",
    group: 'own-reports',
    href: '/scorecard/vt/',
    summary: 'Fiscal year 2025 · marked draft by the state',
    visibility: 'posted',
    publicNow: "Each hospital's one-page financial detail for fiscal year 2025, marked draft by the state, and a free-text narrative beside it.",
    stands: "Vermont's law asks hospitals to report. Health centers and other clinics in the 340B program are not covered by it. Hospitals report to the Green Mountain Care Board by 31 January each year, and the Board posts each hospital's report.",
    sources: [
      { label: '18 V.S.A. 9406', href: 'https://legislature.vermont.gov/statutes/section/18/221/09406' },
      { label: "The Board's list of the reports", href: 'https://gmcboard.vermont.gov/node/24841' },
      { label: "The Board's page", href: 'https://gmcboard.vermont.gov/prescription-drug-affordability' },
    ],
    listingNote: {
      quote: 'Brattleboro Memorial Hospital - did not report in 2026 for FY 2025',
      label: "The Board's list of the reports",
      href: 'https://gmcboard.vermont.gov/node/24841',
    },
  },
  WA: {
    status: 'law',
    reportPosted: false,
    readOn: FIRST_ROUND,
    mapNote: 'No report under the law yet. The law took effect on 11 June 2026.',
    group: 'not-posted-yet',
    visibility: 'partial',
    publicNow:
      "No report under the law yet. In December 2024 the Health Care Authority published a survey report by type of provider, from 109 answers out of 500. It is a sample, so it gives no state totals, and it was not a report under this law.",
    stands: "Federally qualified health centers and hospitals report to the Health Care Authority by 1 April after each fiscal year, under a law that took effect on 11 June 2026. The authority's yearly report is to show some items for each filer and the rest by type of filer.",
    sources: [{ label: 'Chapter 227, Laws of 2026', href: 'https://lawfilesext.leg.wa.gov/biennium/2025-26/Pdf/Bills/Session%20Laws/Senate/5981-S2.SL.pdf' }],
  },
};

export function stateStatus(code: string): StateStatus {
  return STATE_REGISTRY[code]?.status ?? 'none';
}

export function stateName(code: string): string {
  const s = STATES.find((x) => x.code === code.toUpperCase());
  if (!s) throw new Error(`Unknown state: ${code}`);
  return s.name;
}

/** The states of one kind of reporting, A to Z. Only states with a reporting law have one. */
export function statesInGroup(group: ReportingGroup): StateTile[] {
  return STATES.filter((s) => STATE_REGISTRY[s.code]?.group === group).sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

/** The first day the registry's sources were read, and the latest day any entry's sources were read again. */
export const REGISTRY_FIRST_READ = '2026-11-11';
export const REGISTRY_READ_ON = Object.values(STATE_REGISTRY)
  .map((e) => e.readOn)
  .sort()
  .at(-1)!;

export interface StatesFile {
  about: string;
  updated: string;
  groups: { id: ReportingGroup; label: string; description: string }[];
  states: {
    state: string;
    name: string;
    group: ReportingGroup;
    state_report_posted: boolean;
    on_clinx: boolean;
    read_on: string;
    what_is_public: string;
    where_it_stands: string;
    scorecard_url: string | null;
    sources: { label: string; url: string }[];
  }[];
}

/**
 * The open file /data/340b-reporting-states.json, written from the registry so the facts are typed once.
 * Only states with a reporting law and an entry in the registry are listed, in the order of their kind of
 * reporting and then A to Z. tests/states.test.ts holds the counts and the two names to the laws' own list.
 */
export function statesFile(siteUrl: string): StatesFile {
  return {
    about:
      'Eleven of the 13 states with a 340B reporting law, grouped by what each state makes public, with what is public today and where to read it. California and Virginia are left out, because neither law has the reports posted. state_report_posted says whether the state has posted a report under its law; on_clinx says whether the Scorecard holds its figures. read_on is the day the state\'s sources were last read.',
    updated: REGISTRY_READ_ON,
    groups: REPORTING_GROUPS.map((g) => ({ id: g.id, label: g.label, description: g.description })),
    states: REPORTING_GROUPS.flatMap((g) =>
      statesInGroup(g.id).map((tile) => {
        const e = STATE_REGISTRY[tile.code]!;
        const onClinx = e.status === 'live' && e.href !== undefined;
        return {
          state: tile.code,
          name: tile.name,
          group: g.id,
          state_report_posted: e.reportPosted,
          on_clinx: onClinx,
          read_on: e.readOn,
          what_is_public: e.publicNow,
          where_it_stands: e.stands ?? '',
          scorecard_url: onClinx ? `${siteUrl}${e.href}` : null,
          sources: (e.sources ?? []).map((src) => ({ label: src.label, url: src.href })),
        };
      }),
    ),
  };
}

/** The file exactly as it is served, so the page can print its SHA-256. */
export function statesFileText(siteUrl: string): string {
  return `${JSON.stringify(statesFile(siteUrl), null, 2)}\n`;
}

export function statesWith(status: StateStatus): StateTile[] {
  return STATES.filter((s) => stateStatus(s.code) === status).sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

/** How the Scorecard's map draws one state: filled with a ring when its filings are shown, outlined when it has a reporting law. */
function scorecardTile(place: StateTile): MapTile {
  const entry = STATE_REGISTRY[place.code];
  if (entry?.status === 'live' && entry.href) return { tone: 'has', href: entry.href, label: 'open the scorecard', ring: true, card: true };
  if (entry?.status === 'law') return { tone: 'next', card: true };
  return { tone: 'none' };
}

/**
 * The Scorecard's map as inline SVG. Live states are links. The same information is given as a list
 * next to the map, so the picture itself is one labelled image.
 */
export function tileMapSvg(id: string): string {
  const live = statesWith('live').map((s) => s.name);
  const law = statesWith('law').map((s) => s.name);
  const desc =
    `A grid of the 50 states and the District of Columbia. In the scorecard: ${live.join(', ') || 'none yet'}.` +
    (law.length > 0 ? ` With a 340B reporting law, not in the scorecard yet: ${law.join(', ')}.` : '');
  return stateMapSvg({ id, title: 'States in the 340B Scorecard', desc, tile: scorecardTile });
}

/** One line for each state on the Scorecard's map, shown under the map while its tile is pointed at. */
export function scorecardMapCards(): MapCard[] {
  return STATES.flatMap((s) => {
    const entry = STATE_REGISTRY[s.code];
    if (!entry || entry.status === 'none') return [];
    const kind = REPORTING_GROUPS.find((g) => g.id === entry.group)?.label ?? '';
    const note =
      entry.status === 'live'
        ? `In the scorecard. ${kind}. ${entry.summary ?? ''}`.trim()
        : entry.reportPosted
          ? `Has a 340B reporting law. The state has posted a report, which is not in the scorecard yet. ${kind}.`
          : `Has a 340B reporting law, and is not in the scorecard yet. ${kind}.`;
    return [{ code: s.code, name: s.name, note }];
  });
}
