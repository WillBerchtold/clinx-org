/** The site is ClinX; the 340B Scorecard is its first project. */
export const SITE_NAME = 'ClinX';

/** The site's public address, with no slash at the end. */
export const SITE_URL = 'https://clinx.org';

export const PROJECT_NAME = '340B Scorecard';

/**
 * The Content-Security-Policy. The same string is in public/_headers and in a meta tag on every page.
 * scripts/check-dist.mjs fails if the two differ. There is no 'unsafe-inline' anywhere.
 */
export const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** The meta-tag copy. Browsers ignore frame-ancestors in a meta tag (and log an error), so only the header carries it. */
export const CSP_META = CSP.replace("; frame-ancestors 'none'", '');

/**
 * The contact page alone may post its form, and only to this site. Every other page keeps form-action 'none'.
 * public/_headers carries the same policy for /contact/; scripts/check-dist.mjs fails if they differ.
 */
export const CSP_FORM = CSP.replace("form-action 'none'", "form-action 'self'");
export const CSP_FORM_META = CSP_FORM.replace("; frame-ancestors 'none'", '');

/** Where the contact form's mail goes, and the address shown beside it. */
export const CONTACT_EMAIL = 'will@clinx.org';

export interface NavLink {
  href: string;
  label: string;
  /** One line under the label, shown where the link sits inside a group. */
  note?: string;
}
/** A menu entry that opens a short list of pages instead of going to one. */
export interface NavGroup {
  label: string;
  items: readonly NavLink[];
}

/** The main menu. 340B is a group: the Scorecard, the state laws, the bills, the federal notices, the calendar and the rebate pilot sit side by side under it. */
export const NAV: readonly (NavLink | NavGroup)[] = [
  {
    label: '340B',
    items: [
      { href: '/scorecard/', label: 'Scorecard', note: 'The 340B figures each state publishes' },
      { href: '/laws/', label: 'State laws', note: 'The 340B laws each state has passed' },
      { href: '/bills/', label: 'Bills', note: 'The 340B bills in Congress and the states' },
      { href: '/notices/', label: 'Federal notices', note: 'Federal rules and notices that name 340B' },
      { href: '/calendar/', label: 'Calendar', note: 'Bill steps, hearings and federal deadlines' },
      { href: '/rebate-pilot/', label: 'Rebate pilot', note: 'What the federal rebate pilot changes' },
    ],
  },
  { href: '/data/', label: 'Data' },
  { href: '/methods/', label: 'Methods' },
  { href: '/tools/', label: 'Tools' },
  { href: '/writing/', label: 'Writing' },
  { href: '/about/', label: 'About' },
  { href: '/products/', label: 'Products' },
  { href: '/contact/', label: 'Contact' },
];

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** 7 -> "seven"; larger numbers stay as digits. */
export function numberWord(n: number): string {
  return WORDS[n] ?? n.toLocaleString('en-US');
}

/** The same, for the start of a sentence: 7 -> "Seven". */
export function numberWordCap(n: number): string {
  const w = numberWord(n);
  return w.charAt(0).toUpperCase() + w.slice(1);
}

/** Element id of a group's table on a state's page. */
export function groupId(group: string): string {
  return `table-${group.replace('_', '-')}`;
}

/** Title of the article on reading a sensitive file in the browser. */
export const ARTICLE_TITLE = 'Reading a sensitive file without receiving it';

/**
 * True while the site is a private preview. This one setting is the go-live switch. While it is true:
 * wording that waits for approval carries a small "Draft" tag, every page asks search
 * engines not to list it, and robots.txt turns every crawler away. Set it to false and the tags are
 * gone, robots.txt opens the site, and the build writes sitemap.xml.
 */
export const PREVIEW = false;

/** The four public repositories. The pages link to them only once the site is public (PREVIEW false). */
export const REPOSITORIES = {
  dataset: 'https://github.com/VVillBerchtold/clinx-340b',
  bills: 'https://github.com/VVillBerchtold/clinx-340b-bills',
  tracker: 'https://github.com/VVillBerchtold/clinx-radar',
  assistants: 'https://github.com/VVillBerchtold/clinx-mcp',
  site: 'https://github.com/VVillBerchtold/clinx-org',
} as const;

/** Where ReferralFinderX lives. */
export const REFERRALFINDERX_URL = 'https://referralfinderx.com';

/** The founder's public profiles. */
export const LINKEDIN_URL = 'https://www.linkedin.com/in/will-berchtold';
export const X_URL = 'https://x.com/willberch';
export const GITHUB_URL = 'https://github.com/VVillBerchtold';
/** The founder's page on the ReferralFinderX site. */
export const REFERRALFINDERX_FOUNDER_URL = 'https://referralfinderx.com/founder.html';

/** The day the article went public with the site. */
export const ARTICLE_PUBLISHED = '2026-11-12';

/** The file tool: its name is written here once, so every page says it the same way. */
export const CLEANER_COPY = 'Cleaner Copy';
/** The article about the file tool, and the day it goes public. */
export const CLEANER_COPY_ARTICLE_TITLE = 'Getting a clinic report ready for AI help';
export const CLEANER_COPY_ARTICLE_PUBLISHED = '2026-11-16';
/** The tool that looks through a report for what would trip up a script or a pivot table. */
export const FILE_CHECK = 'File Check';
/** The tool for designing a clinic's template week. The name is written here once. */
export const SCHEDULE_DESIGNER = 'Schedule Designer';
/** The version the standalone copy of the tool prints (scripts/standalone.mjs). Raise it when the tool changes in a way a person would notice. */
export const SCHEDULE_DESIGNER_VERSION = '1.0';
/**
 * The day that version was released, as the standalone copy prints it. It is written here, and
 * not taken from the clock at build time, so two builds of the same source give the same file
 * and the same checksum. Change it together with the version.
 */
export const SCHEDULE_DESIGNER_RELEASED = '19 November 2026';
/** The article about where the Schedule Designer keeps a schedule, and the day it goes public. */
export const SCHEDULE_DESIGNER_ARTICLE_TITLE = 'The workbook is the saved schedule';
export const SCHEDULE_DESIGNER_ARTICLE_PUBLISHED = '2026-11-19';
/** The article about what a workbook holds outside its cells, and the day it goes public. */
export const WORKBOOK_ARTICLE_TITLE = 'What an Excel workbook carries besides its cells';
export const WORKBOOK_ARTICLE_PUBLISHED = '2026-11-16';
/** The guide to checking that a page sends nothing, and the day it goes public. */
export const CHECKING_ARTICLE_TITLE = 'How to check that a page sends nothing';
export const CHECKING_ARTICLE_PUBLISHED = '2026-11-16';
