// The menu and the footer's links: the site's chrome, drawn by the layout on every page. They live apart
// from site.ts so that the files and data the site serves (which read site.ts for its address and names) do
// not depend on the menu.
// Nothing outside src/layouts/, the side panel and the pages that list the sections should import this file.
import type { NavLink } from './site';

/** A menu entry that opens a short list of pages instead of going to one. */
export interface NavGroup {
  label: string;
  items: readonly NavLink[];
  /** A page of the group that is not one of its items (a section's front page): the group shows as the current one there too. */
  home?: string;
  /** What the front page holds, in a few words. With it the menu's list opens with a line to the front page. */
  front?: string;
  /** The name the menu gives that line. Left out, it is FRONT_LABEL. */
  frontLabel?: string;
  /** Where the menu lists only some of a section's pages: every page of the section, by subject, as its front page lists them. */
  pages?: readonly NavPart[];
  /**
   * The same pages under two to four short headings, where a section has more pages than one list reads
   * well: columns in the wide menu, short headed lists in the phone menu.
   * `items` is then every page of the parts, in their order (see `parted`).
   */
  parts?: readonly NavPart[];
}

/** A heading inside a section's list, and the pages under it: five at most, each with a note of 60 characters at most, so a column stays short. */
export interface NavPart {
  label: string;
  items: readonly NavLink[];
}

/** A section's pages under headings: the parts, and every page of them as one list for the code that wants one. */
function parted(parts: readonly NavPart[]): { parts: readonly NavPart[]; items: readonly NavLink[] } {
  return { parts, items: parts.flatMap((part) => part.items) };
}

/** Every page of a section, those the menu leaves to the front page included. */
export const pagesOf = (group: NavGroup): readonly NavLink[] => group.pages?.flatMap((part) => part.items) ?? group.items;

/** The name the menu gives a section's front page, at the head of the section's list. */
export const FRONT_LABEL = 'Overview';

/** The front page of 340B: the main pages of the section, under its four subjects. */
export const P340B_PATH = '/340b/';

/** Every page on 340B, by subject. The front page draws them all; the menu lists the six in SHORT_340B. */
const PAGES_340B: readonly NavPart[] = [
  {
    label: 'What states report',
    items: [
      { href: '/scorecard/', label: 'Scorecard', note: 'The 340B figures each state publishes' },
      { href: '/scorecard/reporting-laws/', label: 'Report due dates', note: 'When reports are due, and what each law says if one is late' },
      { href: '/scorecard/oh/money/', label: 'Ohio: where does the money come in?', note: "Ohio's 340B payments, by pharmacy and clinic" },
      { href: '/scorecard/oh/accounting/', label: 'Ohio: where did the money go?', note: "What Ohio's 340B filers gave as an accounting" },
      { href: '/scorecard/in/', label: "Indiana's first report", note: 'What the state adds up, and what it leaves out' },
    ],
  },
  {
    label: 'State laws',
    items: [
      { href: '/laws/', label: 'State laws', note: 'The 340B laws each state has passed' },
      { href: '/laws/delivery-and-payment/', label: 'Delivery and payment rules', note: 'Which states have both, one or neither, and since when' },
      { href: '/laws/when-broken/', label: 'When a law is broken', note: 'Who can act, state by state, and where a complaint goes' },
    ],
  },
  {
    label: 'Bills, notices and dates',
    items: [
      { href: '/bills/', label: 'Bills', note: 'The 340B bills in Congress and the states' },
      { href: '/notices/', label: 'Federal notices', note: 'Federal rules and notices that name 340B' },
      { href: '/calendar/', label: 'Calendar', note: 'Bill steps, hearings and federal deadlines' },
    ],
  },
  {
    label: 'The federal program',
    items: [
      { href: '/registry/', label: 'Registry history', note: 'Contract pharmacies, month by month since 2010' },
      { href: '/registry/reach/', label: 'Where the pharmacies are', note: 'Contract pharmacies near the clinic, in its state or beyond' },
      { href: '/rebate-pilot/', label: 'Rebate pilot', note: 'What the federal rebate pilot changes' },
      { href: '/tools/rebate-cash/', label: 'Rebate Cash', note: 'How much cash a later discount ties up' },
      { href: '/tools/pharmacy-payments/', label: 'Pharmacy Payments', note: 'What contract pharmacies were paid, compared' },
    ],
  },
];
const SHORT_340B: readonly string[] = ['/scorecard/', '/laws/', '/bills/', '/calendar/', '/registry/', '/rebate-pilot/'];

/** The main menu. AI in Healthcare is the first group: the investigation, the policy guide, the tool labels and the first answer by state. 340B is a group of six pages and a line to its front page, which lists the rest. Health centers is the second group: the records, the funding calendar, the shortage areas, and how Medicare and Medicaid pay. */
export const NAV: readonly (NavLink | NavGroup)[] = [
  {
    label: 'AI in Healthcare',
    home: '/ai/',
    front: 'What we know today, the rules by state and what comes next',
    items: [
      { href: '/ai/who-pays/', label: 'Who pays when AI goes wrong?', note: 'What contracts, court papers and insurance rules say' },
      { href: '/ai/policy/', label: 'Your first AI policy', note: 'Ten decisions for a clinic, with sample wording for staff' },
      { href: '/ai/#labels', label: 'Tool labels', note: 'Nine AI note-takers’ public terms and trials, each in the same form' },
      { href: '/ai/note-taking/texas/', label: 'Note-taking in Texas', note: 'Whether the law says to tell the patient' },
      { href: '/copilot/', label: 'ClinX in Copilot', note: 'Paste finished figures, or have IT add ClinX' },
    ],
  },
  {
    label: '340B',
    home: P340B_PATH,
    front: 'The main 340B pages, by subject',
    frontLabel: '340B overview',
    items: SHORT_340B.map((href) => PAGES_340B.flatMap((part) => part.items).find((link) => link.href === href)!),
    pages: PAGES_340B,
  },
  {
    label: 'Health centers',
    home: '/health-centers/',
    front: 'Where to start, and every part of the section',
    // The four headings are the ones the section's front page groups its parts under.
    ...parted([
      {
        label: 'One health center, and those like it',
        items: [
          { href: '/health-centers/records/', label: 'Records', note: 'What each health center reported to HRSA' },
          { href: '/health-centers/peers/', label: 'Peers', note: 'Health centers of like size, setting and patients' },
          { href: '/health-centers/federal-grants/', label: 'Federal grants', note: 'What each health center drew, year by year' },
          { href: '/health-centers/record-systems/', label: 'Record systems', note: 'The electronic record system each health center names' },
          { href: '/health-centers/report-changes/', label: 'Report changes', note: 'Which lines changed, and what cannot be compared' },
        ],
      },
      {
        label: 'Who comes and who pays',
        items: [
          { href: '/health-centers/picture/', label: 'Clinic Picture', note: 'Where a health center’s patients live, on one map' },
          { href: '/health-centers/zip-codes/', label: 'ZIP codes', note: 'Which health centers report patients from a ZIP code' },
          { href: '/health-centers/patients/', label: 'Patients by year', note: 'Patients by group, from one year to the next' },
          { href: '/health-centers/insurance/', label: 'Insurance by year', note: 'Private, Medicaid or none, adults and children apart' },
          { href: '/health-centers/payers/', label: 'Charges and payments', note: 'Collected for each dollar charged, by who paid' },
        ],
      },
      {
        label: 'Care and its cost',
        items: [
          { href: '/health-centers/care/', label: 'Care by year', note: 'Dental, school, prenatal and opioid care, as reported' },
          { href: '/health-centers/opioid-use-disorder/', label: 'Opioid use disorder', note: 'How many centers reported patients on medication for it' },
          { href: '/health-centers/sites/', label: 'Sites and hours', note: 'Weekly hours of clinics, school sites and vans' },
          { href: '/health-centers/cost-per-visit/', label: 'Cost per visit', note: 'What a visit costs, beside Medicare’s rate' },
          { href: '/tools/sliding-fee/', label: 'Sliding Fee', note: 'Pay stubs to a percent of the poverty guideline' },
        ],
      },
      {
        label: 'Funding, payment and rules',
        items: [
          { href: '/health-centers/funding/', label: 'Funding', note: 'HRSA opportunities and Federal Register dates' },
          { href: '/health-centers/medicare-medicaid/', label: 'Medicare', note: 'Medicare’s per-visit rate for health centers' },
          { href: '/health-centers/medicaid/', label: 'Medicaid', note: 'How each state’s program pays health centers' },
          { href: '/health-centers/work-rule/', label: 'Work rule', note: 'Each state’s date, and each center’s patients' },
          { href: '/health-centers/shortage-areas/', label: 'Shortage areas', note: 'What HRSA designates, and what it changes' },
          { href: '/bills/119-hr-2290/', label: 'Health care extenders act', note: 'What H.R. 2290 says for 340B and health centers' },
        ],
      },
    ]),
  },
  { href: '/your-role/', label: 'Your role' },
  { href: '/patients/', label: 'For patients' },
  { href: '/tools/', label: 'Tools' },
  { href: '/writing/', label: 'Writing' },
  { href: '/about/', label: 'About' },
];

/** Pages the foot of every page lists and the main menu does not, so the menu stays short. */
const FOOT_ONLY: readonly NavLink[] = [
  { href: '/data/', label: 'Data' },
  { href: '/methods/', label: 'Methods' },
];
const CONTACT: NavLink = { href: '/contact/', label: 'Contact' };

/** What ClinX's maker sells, kept out of the main menu: the foot of every page names it in one short line. */
export const OTHER_PRODUCTS: readonly NavLink[] = [{ href: '/products/', label: 'ReferralFinderX' }];

/** A section as the foot of the page names it: where its name leads, and what the section holds, in one line. */
export interface FootSection {
  href: string;
  label: string;
  note: string;
}

/** The foot of the page: the sections, the pages of the work (Data, Methods, Your role, For patients, Tools, Writing), who makes the site, and the terms. */
export interface Foot {
  sections: readonly FootSection[];
  work: readonly NavLink[];
  maker: readonly NavLink[];
  terms: readonly NavLink[];
}

/**
 * What the foot says of each section of the menu, by the section's name: one line of 64 characters at most.
 * A section leads to its own front page.
 */
const FOOT_SECTIONS: Readonly<Record<string, { note: string }>> = {
  'AI in Healthcare': { note: 'What tool makers’ terms say, a first policy, the rules by state' },
  '340B': { note: 'What each state reports, with the laws, the bills and the dates' },
  'Health centers': { note: 'Each center’s records, who comes and who pays, care and funding' },
};

/** The pages of the work, set beside the sections. Every other plain link of the menu goes with the maker. */
const FOOT_WORK: readonly string[] = ['/data/', '/methods/', '/your-role/', '/patients/', '/tools/', '/writing/'];

/**
 * The foot of every page. It names the sections of the menu and never their pages, so it is the same size
 * however many pages a section holds: the menu at the top of the page is the list of pages. The names and
 * addresses come from the menu, so the two cannot disagree. A new section needs its line in FOOT_SECTIONS.
 */
export function foot(nav: readonly (NavLink | NavGroup)[] = NAV): Foot {
  const sections = nav.flatMap((item) => {
    if (!('items' in item)) return [];
    const said = FOOT_SECTIONS[item.label];
    const href = item.home;
    if (said === undefined || href === undefined) throw new Error(`The foot of the page has no line for the section "${item.label}"`);
    return [{ href, label: item.label, note: said.note }];
  });
  const links = [...FOOT_ONLY, ...nav.flatMap((item) => ('href' in item ? [item] : []))];
  return {
    sections,
    work: links.filter((link) => FOOT_WORK.includes(link.href)),
    maker: [...links.filter((link) => !FOOT_WORK.includes(link.href)), CONTACT, { href: '/reporters/', label: 'For reporters' }, { href: '/corrections/', label: 'Corrections' }, { href: '/sponsors/', label: 'Support ClinX' }],
    terms: [
      { href: '/privacy/', label: 'Privacy and security' },
      { href: '/terms/', label: 'Terms of use' },
    ],
  };
}

/** The names of the footer's lists. The side panel gives none of its groups one of these names (KSideNav). */
export const FOOT_LISTS: readonly string[] = ['Sections', 'About ClinX', 'Terms and privacy'];

/**
 * How the menu marks the page a reader is on: "page" on the link to that very page, "true" on the link of
 * the section it sits in, and nothing on the others. Of two sections that hold it (the Scorecard, and its
 * page of report due dates) only the closer one is marked.
 */
export function currentIn(path: string): (link: { href: string }) => 'page' | 'true' | undefined {
  const holds = NAV.flatMap((item) => ('items' in item ? pagesOf(item) : [item]))
    .map((link) => link.href)
    .filter((href) => path.startsWith(href));
  const closest = holds.reduce((a, b) => (b.length > a.length ? b : a), '');
  return ({ href }) => (closest === '' || href !== closest ? undefined : href === path ? 'page' : 'true');
}

/** The search link in the header, kept apart from NAV so the menus and the footer do not list it. */
export const SEARCH_LINK: NavLink = { href: '/search/', label: 'Search' };

/**
 * Pages where the search link stays a plain link: no search script, no shortcut, nothing loaded. The
 * tools and the demo count what a page loads, and the contact form times how long it is open.
 */
export function searchQuiet(path: string): boolean {
  return path.startsWith('/tools/') || path.startsWith('/writing/no-phi/demo') || path.startsWith('/contact/');
}
