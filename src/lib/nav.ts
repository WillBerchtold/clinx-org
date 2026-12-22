// The menu and the footer's link lists: the site's chrome, drawn by the layout on every page. They live apart
// from site.ts so that the files and data the site serves (which read site.ts for its address and names) do
// not depend on the menu.
// Nothing outside src/layouts/ and the pages that list the sections should import this file.
import type { NavLink } from './site';

/** A menu entry that opens a short list of pages instead of going to one. */
export interface NavGroup {
  label: string;
  items: readonly NavLink[];
  /** A page of the group that is not one of its items (a section's front page): the group shows as the current one there too. */
  home?: string;
}

/** The main menu. AI in Healthcare is the first group: the investigation, the policy guide, the tool labels and the first answer by state. 340B is a group: the Scorecard, the state laws, the bills, the federal notices, the calendar and the rebate pilot sit side by side under it. Health centers is the second group: the records, the funding calendar, the shortage areas, and how Medicare and Medicaid pay. */
export const NAV: readonly (NavLink | NavGroup)[] = [
  {
    label: 'AI in Healthcare',
    home: '/ai/',
    items: [
      { href: '/ai/who-pays/', label: 'Who pays when AI goes wrong?', note: 'What contracts, court papers and insurance rules say' },
      { href: '/ai/policy/', label: 'Your first AI policy', note: 'Ten decisions for a clinic, with sample wording for staff' },
      { href: '/ai/#labels', label: 'Tool labels', note: 'Nine AI note-takers’ public terms and trials, each in the same form' },
      { href: '/ai/note-taking/texas/', label: 'Note-taking in Texas', note: 'Whether the law says to tell the patient' },
    ],
  },
  {
    label: '340B',
    items: [
      { href: '/scorecard/', label: 'Scorecard', note: 'The 340B figures each state publishes' },
      { href: '/scorecard/oh/money/', label: 'Where does the money come in?', note: "Ohio's 340B payments, by pharmacy and clinic" },
      { href: '/scorecard/oh/accounting/', label: 'Where did the money go?', note: "What Ohio's 340B filers gave as an accounting" },
      { href: '/scorecard/oh/health-centers/', label: '340B beside the federal grant', note: "Ohio's health centers, 340B and grants" },
      { href: '/laws/', label: 'State laws', note: 'The 340B laws each state has passed' },
      { href: '/bills/', label: 'Bills', note: 'The 340B bills in Congress and the states' },
      { href: '/notices/', label: 'Federal notices', note: 'Federal rules and notices that name 340B' },
      { href: '/calendar/', label: 'Calendar', note: 'Bill steps, hearings and federal deadlines' },
      { href: '/registry/', label: 'Registry history', note: 'Contract pharmacies, month by month since 2010' },
      { href: '/rebate-pilot/', label: 'Rebate pilot', note: 'What the federal rebate pilot changes' },
    ],
  },
  {
    label: 'Health centers',
    home: '/health-centers/',
    items: [
      { href: '/health-centers/records/', label: 'Records', note: 'What each health center reported to HRSA' },
      { href: '/health-centers/federal-grants/', label: 'Federal grants', note: 'What each health center drew, year by year' },
      { href: '/health-centers/record-systems/', label: 'Record systems', note: 'The electronic record system each health center names' },
      { href: '/health-centers/funding/', label: 'Funding', note: 'HRSA opportunities and Federal Register dates' },
      { href: '/health-centers/shortage-areas/', label: 'Shortage areas', note: 'What HRSA designates, proposes to withdraw and changes' },
      { href: '/health-centers/medicare-medicaid/', label: 'Medicare and Medicaid', note: 'Medicare’s per-visit rate, Medicaid in states read so far' },
      { href: '/health-centers/work-rule/', label: 'Work rule', note: 'Medicaid’s work rule: each state’s date, each center’s patients' },
    ],
  },
  { href: '/data/', label: 'Data' },
  { href: '/methods/', label: 'Methods' },
  { href: '/tools/', label: 'Tools' },
  { href: '/writing/', label: 'Writing' },
  { href: '/about/', label: 'About' },
  { href: '/contact/', label: 'Contact' },
];

/** What ClinX's maker sells, kept out of the main menu: the foot of every page lists these under their own heading. */
export const OTHER_PRODUCTS: readonly NavLink[] = [{ href: '/products/', label: 'ReferralFinderX' }];

/** The search link in the header, kept apart from NAV so the menus and the footer do not list it. */
export const SEARCH_LINK: NavLink = { href: '/search/', label: 'Search' };

/**
 * Pages where the search link stays a plain link: no search script, no shortcut, nothing loaded. The
 * tools and the demo count what a page loads, and the contact form times how long it is open.
 */
export function searchQuiet(path: string): boolean {
  return path.startsWith('/tools/') || path.startsWith('/writing/no-phi/demo') || path.startsWith('/contact/');
}
