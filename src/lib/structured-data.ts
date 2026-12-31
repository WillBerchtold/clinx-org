/**
 * Labels for search engines.
 *
 * A search engine reads a page's words, and it also reads one small block of data that says, in a
 * fixed vocabulary (schema.org), what the page is: a site, a person, a dataset, an article, a trail
 * of pages. This file builds those blocks. Base.astro writes them into the page.
 *
 * The block is data, not a program: the browser does not run it, and it says nothing a reader cannot
 * already see on the page. scripts/check-dist.mjs reads every block in the built site and fails the
 * build if one is malformed or names a page or file this site does not have.
 */
import type { Dataset } from './data';
import { shareCard } from './share-cards';
import { stateName } from './states';
import { ARTICLE_PUBLISHED, ARTICLE_TITLE, GITHUB_URL, LINKEDIN_URL, MAKER_NAME, REFERRALFINDERX_FOUNDER_URL, REFERRALFINDERX_URL, REPOSITORIES, SITE_NAME, SITE_URL, X_URL } from './site';

export type Node = Record<string, unknown>;

/** One name for each thing, so every page that mentions it points at the same thing. */
export const SITE_ID = `${SITE_URL}/#site`;
export const ORG_ID = `${SITE_URL}/#org`;
export const FOUNDER_ID = `${SITE_URL}/about/#will-berchtold`;
export const DATASET_ID = `${SITE_URL}/data/#dataset`;

const DATA_LICENSE = 'https://creativecommons.org/licenses/by/4.0/';

/** The site itself. Search engines take the site's name from this. */
export function siteNode(): Node {
  return {
    '@type': 'WebSite',
    '@id': SITE_ID,
    name: SITE_NAME,
    alternateName: ['ClinX.org', 'ClinX 340B Scorecard'],
    url: `${SITE_URL}/`,
    description: 'The 340B reports states have made public, and what health centers reported to HRSA, as open data. A filed figure links to the public file it was read from; a calculated figure links to the page it uses, and a group total to the method.',
    inLanguage: 'en-US',
    publisher: { '@id': ORG_ID },
  };
}

/**
 * ClinX itself, as an organization: the name a search for "clinx" should find, its mark, its founder,
 * and its public code. `sameAs` names only pages that are ClinX's own and that the site already links to.
 * The About page is its page (aboutPageNode).
 */
export function organizationNode(): Node {
  return {
    '@type': 'Organization',
    '@id': ORG_ID,
    name: SITE_NAME,
    alternateName: 'ClinX.org',
    url: `${SITE_URL}/`,
    logo: `${SITE_URL}/brand/clinx-mark-512.png`,
    description: 'ClinX publishes open healthcare data and builds small tools a clinic of any size can use: the 340B Scorecard, state laws and bills, health center records, Medicare payment, funding dates and shortage areas.',
    founder: { '@id': FOUNDER_ID },
    sameAs: [REPOSITORIES.site],
  };
}

/**
 * The person who builds the site. `sameAs` lists the other public pages about the same person, which
 * is how a search engine learns that the Will Berchtold here and the one on those pages are one person.
 */
export function founderNode(): Node {
  return {
    '@type': 'Person',
    '@id': FOUNDER_ID,
    name: MAKER_NAME,
    givenName: 'Will',
    familyName: 'Berchtold',
    alternateName: 'Will B.',
    jobTitle: 'Founder',
    description: 'Will Berchtold is the founder of ClinX and of ReferralFinderX, a directory of specialist offices for referral teams.',
    url: `${SITE_URL}/about/`,
    image: `${SITE_URL}/founder/will-berchtold-960.jpg`,
    homeLocation: { '@type': 'Place', name: 'New England' },
    worksFor: { '@type': 'Organization', '@id': `${REFERRALFINDERX_URL}/#org`, name: 'ReferralFinderX', url: `${REFERRALFINDERX_URL}/` },
    sameAs: [REFERRALFINDERX_FOUNDER_URL, LINKEDIN_URL, X_URL, GITHUB_URL],
  };
}

/**
 * Who made a dataset: the same person as above, by name, with the About page as his address. The Data
 * page does not carry the whole description of him, so a reader of that page alone still gets a name.
 */
export function creatorNode(): Node {
  return { '@type': 'Person', '@id': FOUNDER_ID, name: MAKER_NAME, url: `${SITE_URL}/about/` };
}

/** The About page. */
export function aboutPageNode(): Node {
  return {
    '@type': 'AboutPage',
    '@id': `${SITE_URL}/about/`,
    url: `${SITE_URL}/about/`,
    name: 'About ClinX',
    inLanguage: 'en-US',
    isPartOf: { '@id': SITE_ID },
    about: { '@id': ORG_ID },
    mainEntity: { '@id': ORG_ID },
    mentions: { '@id': FOUNDER_ID },
  };
}

export interface Crumb {
  name: string;
  /** Path on this site, starting and ending with a slash. */
  path: string;
}

/** The trail from the home page to this page. A search result can show it in place of the bare address. */
export function trailNode(crumbs: readonly Crumb[]): Node {
  const all: Crumb[] = [{ name: SITE_NAME, path: '/' }, ...crumbs];
  return {
    '@type': 'BreadcrumbList',
    itemListElement: all.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: SITE_URL + c.path })),
  };
}

const FORMAT: Record<string, string> = { csv: 'text/csv', json: 'application/json' };

export interface ExtraFile {
  name: string;
  path: string;
  sha256: string;
}

/**
 * The dataset, in the form dataset search engines read. Everything here is taken from the dataset the
 * site was built from: its version, the states and years it covers, and the files on the Data page.
 */
export function datasetNode(data: Dataset, extraFiles: readonly ExtraFile[] = []): Node {
  const states = [...new Set(data.filings.map((f) => f.state))].map(stateName).sort();
  const years = [...new Set(data.filings.map((f) => f.reportingYear))].sort();
  const span = years.length > 1 ? `${years[0]}/${years[years.length - 1]}` : years[0];
  const stateList = states.length > 1 ? `${states.slice(0, -1).join(', ')} and ${states[states.length - 1]}` : states[0];
  const files = [
    ...data.downloads.map((name) => ({ name, path: `/data/${name}`, sha256: data.hashes[name] ?? '' })),
    ...extraFiles,
  ];
  return {
    '@type': 'Dataset',
    '@id': DATASET_ID,
    name: '340B state filings',
    alternateName: ['ClinX 340B state filings dataset', 'clinx-340b'],
    description:
      `The reports on the federal 340B drug program that states have made public, as structured open data: each filer's own report where the state posts it, and the state's own report where it writes one. ` +
      `This version covers ${stateList}. Filed figures are kept as filed or as the state printed them, and cite the page of the public PDF or the cell of the public workbook they were read from. Cells withheld to protect small numbers (claim and prescription counts, and percentages) are left blank, not estimated. Measures are calculated from the filed figures. ` +
      `The files hold the filings, the entities, every printed row, the calculated measures with their formulas, each place where two figures of one filing differ, vendor names as filed, and attachments.`,
    url: `${SITE_URL}/data/`,
    sameAs: REPOSITORIES.dataset,
    identifier: REPOSITORIES.dataset,
    version: data.version,
    license: DATA_LICENSE,
    isAccessibleForFree: true,
    inLanguage: 'en-US',
    creator: creatorNode(),
    publisher: { '@id': FOUNDER_ID },
    isPartOf: { '@id': SITE_ID },
    keywords: [
      '340B',
      '340B Drug Pricing Program',
      '340B covered entity',
      'contract pharmacy',
      'hospital',
      'community health center',
      'state 340B transparency report',
      ...states,
    ],
    spatialCoverage: states.map((name) => ({ '@type': 'Place', name: `${name}, United States` })),
    temporalCoverage: span,
    distribution: files.map((f) => ({
      '@type': 'DataDownload',
      name: f.name,
      contentUrl: SITE_URL + f.path,
      encodingFormat: FORMAT[f.name.split('.').pop() ?? ''] ?? 'application/octet-stream',
      ...(f.sha256 ? { sha256: f.sha256 } : {}),
    })),
  };
}

/** One group of the health centers files, as the Data page lists it. */
export interface HcDatasetGroup {
  id: 'records' | 'zips' | 'patients' | 'insurance' | 'payers' | 'care' | 'opioid' | 'sites' | 'costs' | 'grants' | 'systems' | 'peers' | 'report' | 'funding' | 'areas' | 'medicare' | 'medicaid' | 'workrule';
  files: readonly { name: string; href: string; what: string; sha256?: string }[];
}

/** The name of one health centers dataset, the same on every page that mentions it. */
export const hcDatasetId = (id: HcDatasetGroup['id']): string => `${SITE_URL}/data/#dataset-health-centers-${id}`;

/** What each health centers dataset is, in words the pages already use. */
const HC_DATASETS: Record<HcDatasetGroup['id'], { name: string; alternateName: string; description: string; keywords: string[] }> = {
  records: {
    name: 'Health center reports to HRSA',
    alternateName: 'ClinX health centers: public records',
    description:
      'What federally funded health centers reported to HRSA in the Uniform Data System, as open files. ' +
      'One file has a row for each health center and year: its name, address, funding flags and number of rows in HRSA’s list of sites, as HRSA published them. ' +
      'One has a row for each state or territory and year: the number of health centers HRSA’s file lists there, and whether their reports are on ClinX. ' +
      'One has the lines and columns of the reports: HRSA’s table, line and column titles, and the kind of value each holds. ' +
      'Every value is kept as HRSA published it.',
    keywords: ['health center', 'community health center', 'federally qualified health center', 'Health Center Program', 'HRSA', 'Uniform Data System', 'UDS'],
  },
  zips: {
    name: 'Health center patients by ZIP code',
    alternateName: 'ClinX health centers: ZIP codes',
    description:
      'Which federally funded health centers reported patients from each ZIP code to HRSA, each year, as open tables. ' +
      'One has a row for each ZIP code: the state it is filed under and how many health centers named it in each year. ' +
      'One has a row for each state and territory: how many ZIP codes the files name, and how many are named by one health center only. ' +
      'Each state has a file of its own on the ZIP code page, with every health center and its patients. ' +
      'The patients are HRSA’s Uniform Data System values, with small counts hidden; the counts of health centers and the state of each ZIP code are ClinX’s.',
    keywords: ['health center', 'community health center', 'ZIP code', 'patient origin', 'Health Center Program', 'HRSA', 'Uniform Data System', 'UDS'],
  },
  patients: {
    name: 'Health center patients by year',
    alternateName: 'ClinX health centers: patients by year',
    description:
      'Which patients federally funded health centers reported more of and fewer of from one year to the next, as open tables: by age, insurance, income, race and ethnicity, and for agricultural workers, veterans, people without a home and patients at sites in schools. ' +
      'Each row compares the same health centers in two years, and gives the number counted and left out, their patients in both years, the change, and how many reported more or fewer. ' +
      'Years are compared only where HRSA’s title for the group kept its meaning. ' +
      'The values are HRSA’s Uniform Data System values; the totals and the changes are calculated by ClinX. A state’s figure is given only where the count is large enough. No table lists health centers.',
    keywords: ['health center', 'community health center', 'patient characteristics', 'uninsured', 'Medicaid', 'agricultural workers', 'HRSA', 'Uniform Data System', 'UDS'],
  },
  care: {
    name: 'Care reported by health centers by year',
    alternateName: 'ClinX health centers: care by year',
    description:
      'Which care each federally funded health center reported to HRSA, each year, as open tables: dental care, care at schools, prenatal care and medication for opioid use disorder. ' +
      'One has a row for each health center and year: its patients with an oral exam, its patients and sites at schools, whether prenatal care is by referral only, and its patients on opioid medication. ' +
      'The others hold the health centers and patients of each year and of each state and territory, and the health centers whose dental or school figures went from none to some or the other way, where a second figure agrees. ' +
      'The values are HRSA’s Uniform Data System values; the counts, the totals and the changes are calculated by ClinX. A count of 1 to 15 patients is withheld.',
    keywords: ['health center', 'community health center', 'dental care', 'school-based health center', 'prenatal care', 'medication for opioid use disorder', 'HRSA', 'Uniform Data System', 'UDS'],
  },
  opioid: {
    name: 'Medication for opioid use disorder at health centers',
    alternateName: 'ClinX health centers: opioid use disorder',
    description:
      'How many federally funded health centers reported to HRSA that patients got medication for opioid use disorder, and how many reported none, as open tables. ' +
      'One has a row for each year, with HRSA’s two questions word for word, because the words changed over the years. ' +
      'The others hold the latest year by rural or urban setting, by size, and by state or territory where one is large enough to show. ' +
      'The values are HRSA’s Uniform Data System values; the counts and the totals are calculated by ClinX. A count of 1 to 15 patients is withheld and is in no total. No table lists health centers.',
    keywords: ['health center', 'community health center', 'opioid use disorder', 'medication for opioid use disorder', 'MOUD', 'buprenorphine', 'HRSA', 'Uniform Data System', 'UDS'],
  },
  sites: {
    name: 'Health center sites and weekly hours',
    alternateName: 'ClinX health centers: sites and hours',
    description:
      'How many sites health centers have and how many hours a week each one lists, as open tables: clinics, sites at schools, vans and other seasonal sites, in seven groups by weekly hours. ' +
      'One has a row for each health center on HRSA’s list of service sites, with funded centers and look-alikes marked. ' +
      'The others hold the country and each state and territory, and the sites of funded health centers at the end of each report year. ' +
      'The hours are HRSA’s, as each health center entered them; the kinds and the counts are ClinX’s. No file has a street address or a telephone number.',
    keywords: ['health center', 'community health center', 'opening hours', 'service delivery site', 'school-based health center', 'mobile clinic', 'FQHC look-alike', 'HRSA'],
  },
  insurance: {
    name: 'Health center patients by insurance and year',
    alternateName: 'ClinX health centers: insurance by year',
    description:
      'How many patients federally funded health centers reported with private insurance, Medicaid, Medicare, other public insurance and no insurance each year, adults and children apart, as open tables. ' +
      'One has a row for each health center and year, with counts of 1 to 15 marked withheld as HRSA publishes them. ' +
      'The others hold the country, the same health centers from year to year, each state and territory, and the change in each state where it can be worked out. ' +
      'The counts are HRSA’s Uniform Data System values; the totals, the shares and the changes are calculated by ClinX.',
    keywords: ['health center', 'community health center', 'health insurance', 'uninsured patients', 'Medicaid', 'private insurance', 'payer mix', 'HRSA', 'Uniform Data System', 'UDS'],
  },
  costs: {
    name: 'Cost per visit at health centers, from Medicare cost reports',
    alternateName: 'ClinX health centers: cost per visit',
    description:
      'What a visit costs federally qualified health centers by their own Medicare cost reports (Form CMS-224-14), as open tables: the middle report and the quarter points of each year, and how many reports are above Medicare’s rate. ' +
      'The files hold the country, each state and territory, and groups by number of visits and by kind of organization. ' +
      'The cost per visit is each health center’s own figure for all its patients; the middles, the quarter points and the counts are calculated by ClinX. A cost above the rate is not proof of a loss or of waste.',
    keywords: ['federally qualified health center', 'FQHC', 'cost per visit', 'Medicare cost report', 'CMS-224-14', 'HCRIS', 'FQHC PPS', 'CMS'],
  },
  payers: {
    name: 'Health center charges and payments by payer and year',
    alternateName: 'ClinX health centers: charges and payments',
    description:
      'What federally funded health centers reported charging and collecting for care each year, by who paid: Medicaid, Medicare, other public programs, private insurance and patients, with sliding fee discounts and bad debt, as open tables. ' +
      'One has a row for each health center and year, marked withheld where HRSA does not publish the table, which is more than half of them over the five years. ' +
      'The others hold the number published each year, the middle health center of the country and of each state with enough published, and the same health centers from year to year. ' +
      'The dollars are HRSA’s Uniform Data System values; the amounts for each dollar charged, the middles and the sums are calculated by ClinX.',
    keywords: ['health center', 'community health center', 'patient revenue', 'charges and collections', 'Medicaid', 'Medicare', 'private insurance', 'sliding fee discount', 'bad debt', 'payer mix', 'HRSA', 'Uniform Data System', 'UDS'],
  },
  grants: {
    name: 'Federal grants to health centers by year',
    alternateName: 'ClinX health centers: federal grants',
    description:
      'What federally funded health centers reported drawing in federal health center grants each calendar year, as open tables. ' +
      'One has a row for each health center and year: the base grant, capital grants, the COVID-19 total, all health center grants, patients and dollars for each patient. ' +
      'The others hold the totals of each year and of each state and territory. ' +
      'The amounts are HRSA’s Uniform Data System values; the totals, the changes and the amounts for each patient are calculated by ClinX.',
    keywords: ['health center', 'community health center', 'Health Center Program', 'section 330 grant', 'federal grants', 'COVID-19', 'HRSA', 'Uniform Data System', 'UDS'],
  },
  systems: {
    name: 'Electronic record systems at health centers by year',
    alternateName: 'ClinX health centers: record systems',
    description:
      'Which electronic health record system each federally funded health center told HRSA it uses, each year, as open tables. ' +
      'One has a row for each health center and year: the company it picked from HRSA’s list, the product name it typed, whether it said it had switched that year, and its patients. ' +
      'The others hold the health centers and patients of each system by year and by state, where the answer changed, and the rule that groups the names. ' +
      'The answers are HRSA’s Uniform Data System values; the groups, the counts and the shares are ClinX’s.',
    keywords: ['health center', 'community health center', 'electronic health record', 'EHR', 'Epic', 'OCHIN', 'eClinicalWorks', 'Athenahealth', 'NextGen', 'HRSA', 'Uniform Data System', 'UDS'],
  },
  peers: {
    name: 'Health centers and their peers',
    alternateName: 'ClinX health centers: peers',
    description:
      'For each federally funded health center, how many others are like it by one written rule: the same setting, urban or rural, between half and twice the patients, and shares of uninsured and Medicaid patients within 10 percentage points. ' +
      'The table has one row for each health center in HRSA’s latest report year, with its own published figures and, where ten or more peers published a figure, the 25th and 75th percentile of the peers. ' +
      'It holds no rank and no grade. The figures are from HRSA’s Uniform Data System; the shares, the matches and the percentiles are calculated by ClinX.',
    keywords: ['health center', 'community health center', 'peer group', 'comparison', 'percentile', 'HRSA', 'Uniform Data System', 'UDS'],
  },
  report: {
    name: 'Changes in the health center report to HRSA',
    alternateName: 'ClinX health centers: report changes',
    description:
      'How the yearly report that federally funded health centers file with HRSA has changed, line by line, as open tables. ' +
      'One has a row for each change of a line from one report to the next: the table, line and column, HRSA’s words before and after, and ClinX’s reading of whether the line still counts the same thing, with the reason. ' +
      'One has a row for each line: the reports it was in, its latest title, and what became of it. ' +
      'The words are HRSA’s and the readings are ClinX’s. No table has a value that a health center reported.',
    keywords: ['health center', 'Uniform Data System', 'UDS', 'UDS changes', 'reporting requirements', 'data dictionary', 'HRSA'],
  },
  funding: {
    name: 'HRSA funding opportunities and dates for health centers',
    alternateName: 'ClinX health centers: funding and deadlines',
    description:
      'The funding opportunities HRSA lists on Grants.gov, forecast and posted, with every date, amount and text as published. ' +
      'With them, the dated events of the funding calendar: the day a notice is expected, the day applications are due, the day awards are expected, the day comments close and the day a document takes effect. ' +
      'And the Federal Register documents found for the Health Center Program. Each set is given as JSON and as a table.',
    keywords: ['health center', 'Health Center Program', 'HRSA', 'Grants.gov', 'funding opportunity', 'notice of funding opportunity', 'Federal Register'],
  },
  areas: {
    name: 'HRSA shortage areas and health center sites',
    alternateName: 'ClinX health centers: shortage areas',
    description:
      'HRSA’s shortage designations and its list of health center sites, as open files: the primary care, dental health and mental health professional shortage areas, and the medically underserved areas and populations. ' +
      'The files hold the counts for every state and territory, every designated, withdrawn and updated event of the last 365 days, every designation HRSA marks Proposed For Withdrawal, the health center sites added to scope in the last 365 days, and the changes between ClinX’s copies. ' +
      'With them, ClinX’s counts of the counties, areas and health centers that a withdrawal, or the mark Proposed For Withdrawal, touches.',
    keywords: ['health professional shortage area', 'HPSA', 'medically underserved area', 'MUA', 'medically underserved population', 'health center site', 'HRSA'],
  },
  medicare: {
    name: 'Medicare payment to health centers',
    alternateName: 'ClinX health centers: Medicare',
    description:
      'Medicare’s national per-visit rate for federally qualified health centers each year from 2020, each with the sentence from CMS that states it, with area factors and the physician fee schedule’s conversion factors beside it. ' +
      'And the Medicare cost reports of Rhode Island and Massachusetts health centers (Form CMS-224-14), one row each, with costs, Medicare’s payments, revenue by payer and visits as filed. ' +
      'Each number keeps its worksheet, line and column.',
    keywords: ['federally qualified health center', 'FQHC PPS', 'Medicare', 'cost report', 'CMS-224-14', 'HCRIS', 'CMS'],
  },
  medicaid: {
    name: 'Medicaid payment to health centers, state by state',
    alternateName: 'ClinX health centers: Medicaid',
    description:
      'How state Medicaid programs pay federally qualified health centers, as answers to seven questions: the method, how each center’s rate was first set, the yearly update, changes of services, managed care differences, what counts as a visit and where rates are posted. ' +
      'Each answer carries the words of the state’s own document, their pages, the document’s address and its date. A question the documents do not answer is marked, and a state not listed has not been read.',
    keywords: ['federally qualified health center', 'FQHC', 'Medicaid', 'prospective payment system', 'alternative payment method', 'wrap-around payment', 'state plan'],
  },
  workrule: {
    name: 'Medicaid’s work rule and health center patients',
    alternateName: 'ClinX health centers: the work rule',
    description:
      'How many adult Medicaid patients each federally funded health center reported to HRSA for its latest year, with all its patients and the share. ' +
      'With it, one row for each state and territory: where Medicaid’s work rule stands there, from when it can end a person’s coverage, who says so, the day that was checked, and the totals of its health centers. ' +
      'And adult patients by main insurance, year by year, for the same health centers. ' +
      'The numbers are as reported to HRSA; the totals and shares are ClinX’s.',
    keywords: ['Medicaid', 'work requirements', 'community engagement', 'health center', 'Uniform Data System', 'HRSA', 'CMS'],
  },
};

/**
 * The health centers files, in the form dataset search engines read: one dataset for each part
 * (the records, the ZIP codes, the patients, the insurance, the charges and payments, the care, the opioid use disorder page, the sites, the cost per visit, the grants, the record systems, the peers, the changes of the report, the funding calendar, the shortage areas, Medicare, Medicaid, the work rule). The files are the ones the Data page
 * lists, so a file added there is added here. The years are given for the records only, because
 * only the records say which years they hold. No size and no date is stated that the files do not state.
 */
export function healthCenterDatasetNodes(groups: readonly HcDatasetGroup[], recordYears: readonly number[]): Node[] {
  const years = [...recordYears].sort((a, b) => a - b);
  const span = years.length > 1 ? `${years[0]}/${years[years.length - 1]}` : years.length === 1 ? String(years[0]) : undefined;
  return groups.map((g) => {
    const about = HC_DATASETS[g.id];
    return {
      '@type': 'Dataset',
      '@id': hcDatasetId(g.id),
      name: about.name,
      alternateName: about.alternateName,
      description: about.description,
      url: `${SITE_URL}/data/#health-centers-${g.id}`,
      license: DATA_LICENSE,
      isAccessibleForFree: true,
      inLanguage: 'en-US',
      creator: creatorNode(),
      publisher: { '@id': FOUNDER_ID },
      isPartOf: { '@id': SITE_ID },
      keywords: about.keywords,
      spatialCoverage: [{ '@type': 'Place', name: 'United States' }],
      ...(g.id === 'records' && span ? { temporalCoverage: span } : {}),
      distribution: g.files.map((f) => ({
        '@type': 'DataDownload',
        name: f.name,
        description: f.what,
        contentUrl: SITE_URL + f.href,
        encodingFormat: FORMAT[f.name.split('.').pop() ?? ''] ?? 'application/octet-stream',
        ...(f.sha256 ? { sha256: f.sha256 } : {}),
      })),
    };
  });
}

/** One article. Without a second argument it is the article on reading a sensitive file in the browser. */
export function articleNode(description: string, piece: { path: string; title: string; published: string } = { path: '/writing/no-phi/', title: ARTICLE_TITLE, published: ARTICLE_PUBLISHED }): Node {
  return {
    '@type': 'Article',
    '@id': `${SITE_URL}${piece.path}#article`,
    headline: piece.title,
    description,
    url: `${SITE_URL}${piece.path}`,
    mainEntityOfPage: `${SITE_URL}${piece.path}`,
    datePublished: piece.published,
    inLanguage: 'en-US',
    image: SITE_URL + shareCard('writing').path,
    author: { '@id': FOUNDER_ID },
    publisher: { '@id': FOUNDER_ID },
    isPartOf: { '@id': SITE_ID },
  };
}

/**
 * The block as text, ready to go inside the page. Every "<" is written as its escape, so nothing in
 * the data (a filer's name, say) can ever close the block early or open a tag.
 */
export function toBlock(nodes: readonly Node[]): string {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': nodes }).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}
