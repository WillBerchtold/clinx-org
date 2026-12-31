import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { BANNED, CATEGORY_WORDS, LANGUAGE_TITLE, RECORDS_TITLES, areasNames, fundingParagraphs, namesWithBannedWord, printedHcWords, recordsNames, withoutPrintedHcWords } from '../scripts/hc/printed-words.mjs';
import { CHANGES_PATH } from '../src/lib/hc-area-changes';
import { AREAS_PATH, getIndex, stateCodes } from '../src/lib/hc-areas';
import { GRANTS_PATH, bigDollars, grantYears } from '../src/lib/hc-grants';
import { CARE_PATH, dentalThroughout, everyYear } from '../src/lib/hc-care';
import { COST_PATH, lastWhole, nationalYear } from '../src/lib/hc-cost-visits';
import { INSURANCE_PATH, nationalLine } from '../src/lib/hc-insurance';
import { PAYERS_PATH, countryMiddle, forOne } from '../src/lib/hc-payers';
import { OPIOID_PATH, opioidYears } from '../src/lib/hc-opioid';
import { LINES, PATIENTS_PATH, mustCompare, pairChange } from '../src/lib/hc-patients';
import { SITES_PATH } from '../src/lib/hc-sites';
import { PICTURE_PATH } from '../src/lib/clinic-picture-shared';
import { PEERS_PATH, reachOf } from '../src/lib/hc-peers';
import { REPORT_CHANGES_PATH } from '../src/lib/hc-report-changes';
import { SYSTEMS_PATH, ofFamily, systemYears } from '../src/lib/hc-systems';
import { ZIPS_PATH, latestYear, tallyOf } from '../src/lib/hc-zips';
import { FUNDING_HOME, ahead, getFunding, paragraphs } from '../src/lib/hc-funding';
import { fileGroups, partCards, partDays } from '../src/lib/hc-hub';
import { RECORDS_PATH, listRows, recordsSource } from '../src/lib/hc-records';
import { WORK_RULE_PATH } from '../src/lib/hc-work-rule';
import { HC_HOME, HC_NAME } from '../src/lib/site';
import { NAV, pagesOf, type NavGroup } from '../src/lib/nav';
import hubPage from '../src/pages/health-centers/index.astro?raw';
import hubLib from '../src/lib/hc-hub.ts?raw';
import hubStyles from '../src/styles/hc-hub.css?raw';
import homePage from '../src/pages/index.astro?raw';
import dataPage from '../src/pages/data/index.astro?raw';
import methodsPage from '../src/pages/methods/index.astro?raw';
import recordsList from '../src/components/hc/RecordsListPage.astro?raw';
import recordsCenter from '../src/components/hc/RecordsCenterPage.astro?raw';
import areasState from '../src/components/hc/AreasStatePage.astro?raw';
import areasFront from '../src/pages/health-centers/shortage-areas/index.astro?raw';
import areasCare from '../src/components/hc/AreasCare.astro?raw';
import fundingFront from '../src/pages/health-centers/funding/index.astro?raw';
import fundingOne from '../src/pages/health-centers/funding/[id]/index.astro?raw';
import checkDist from '../scripts/check-dist.mjs?raw';

// These tests read every published cell of every health center; a hosted runner needs more than the default five seconds.
vi.setConfig({ testTimeout: 60_000 });

/**
 * The front page of the health centers section, its place in the menu and the trail of its pages, and the one
 * allowance in scripts/check-dist.mjs for the agencies' own published words. What these tests hold fixed: every
 * number on the front page is read from the copies, the menu names the three pages, every trail links to the
 * front page, and the allowance covers the agencies' words only, never the site's own sentences.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cards = partCards();
const funding = getFunding();
const source = recordsSource();
const words = printedHcWords(root);
// Read once: it opens the file of every health center.
const names = recordsNames(root);

describe('the front page numbers', () => {
  it('are the counts in the copied files', () => {
    const [records, zips, patients, insurance, payers, care, opioid, sites, costs, grants, systems, peers, report, fund, areas] = cards;
    const zipTally = tallyOf(latestYear());
    expect(zips!.facts.map((f) => f.value)).toEqual([`${source.years[0]} to ${source.latest_year}`, zipTally.zips.toLocaleString('en-US'), zipTally.one.toLocaleString('en-US')]);
    const lastSystems = systemYears().at(-1)!;
    const all = mustCompare('all');
    expect(patients!.facts.map((f) => f.value)).toEqual([`${source.latest_year - 1} and ${source.latest_year}`, String(LINES.length), pairChange(all)]);
    expect(patients!.facts[2]!.label).toContain(all.centers.toLocaleString('en-US'));
    expect(insurance!.facts.map((f) => f.value)).toEqual([`${source.years[0]} to ${source.latest_year}`, nationalLine('private').years.at(-1)!.share, nationalLine('none').years.at(-1)!.share]);
    expect(payers!.facts.map((f) => f.value)).toEqual([`2022 to ${source.latest_year}`, forOne(countryMiddle(source.latest_year, 'medicaid').middle), forOne(countryMiddle(source.latest_year, 'patients').middle)]);
    const lastOpioid = opioidYears().at(-1)!;
    expect(opioid!.facts[0]!.value).toBe(`${lastOpioid.some.toLocaleString('en-US')} of ${lastOpioid.reports.toLocaleString('en-US')}`);
    expect(opioid!.facts[1]!.value).toBe(String(lastOpioid.none));
    // The list of sites, counted here from the file itself.
    const listed = readFileSync(join(root, 'src', 'data', 'health-centers', 'site-hours', 'sites.csv'), 'utf8').trimEnd().split('\n').slice(1).map((l) => l.split(','));
    const total = (rows: string[][]): number => rows.reduce((n, r) => n + Number(r[6]), 0);
    const clinics = listed.filter((r) => r[3] === 'Permanent' && r[4] === 'no');
    expect(sites!.facts.map((f) => f.value)).toEqual([total(listed).toLocaleString('en-US'), `${((100 * total(clinics.filter((r) => Number(r[5]) > 40))) / total(clinics)).toFixed(1)}%`, total(listed.filter((r) => r[3] !== 'Mobile' && r[4] === 'yes')).toLocaleString('en-US')]);
    expect(sites!.facts[0]!.label).toContain(new Set(listed.map((r) => r[0])).size.toLocaleString('en-US'));
    const visit = nationalYear(lastWhole());
    expect(costs!.facts.map((f) => f.value)).toEqual([`2019 to ${lastWhole()}`, `$${Math.round(visit.middle)}`, `${visit.above.toLocaleString('en-US')} of ${visit.reports.toLocaleString('en-US')}`]);
    const dental = dentalThroughout();
    expect(care!.facts.map((f) => f.value)).toEqual([`${source.years[0]} to ${source.latest_year}`, everyYear().at(-1)!.dental.centers.toLocaleString('en-US'), `${dental.dental.toLocaleString('en-US')} of ${dental.reporting.toLocaleString('en-US')}`]);
    expect(systems!.facts.map((f) => f.value)).toEqual([`${source.years[0]} to ${source.latest_year}`, String(ofFamily(lastSystems, 'ecw').centers), String(ofFamily(lastSystems, 'epic').centers)]);
    const reach = reachOf('page');
    expect(peers!.facts.map((f) => f.value)).toEqual([String(source.latest_year), reach.enough.toLocaleString('en-US'), String(reach.few + reach.none)]);
    // The lines of each report, counted here from the list of lines itself: the last part of a field's name is its column.
    const listOfLines = readFileSync(join(root, 'src', 'data', 'health-centers', 'records', 'lines.csv'), 'utf8').trimEnd().split('\n').slice(1);
    const linesIn = (year: number): number => new Set(listOfLines.filter((l) => l.startsWith(`${year},`)).map((l) => /(?:^|,)(T[0-9A-Za-z]+?_L[0-9A-Za-z.]+?)(?:_|,)/i.exec(l)![1]!.toLowerCase())).size;
    expect(report!.facts[0]!.value).toBe(`${source.years[0]} to ${source.latest_year}`);
    expect(report!.facts[1]!.value).toBe(String(linesIn(source.latest_year)));
    expect(report!.facts[2]!.value).toMatch(new RegExp(`^\\d+ of ${linesIn(source.years[0]!)}$`));
    expect(grants!.facts[0]!.value).toBe(`${source.years[0]} to ${source.latest_year}`);
    expect(grants!.facts[1]!.value).toBe(bigDollars(grantYears().at(-1)!.base));
    expect(grants!.facts[2]!.value).toBe(bigDollars(grantYears().at(-1)!.covid));
    expect(records!.facts[0]!.value).toBe(listRows().length.toLocaleString('en-US'));
    expect(records!.facts[1]!.value).toBe(`${source.years[0]} to ${source.latest_year}`);
    expect(fund!.facts[0]!.value).toBe(`${funding.opportunities.length} (${funding.opportunities.filter((o) => o.status === 'forecasted').length} forecast, ${funding.opportunities.filter((o) => o.status !== 'forecasted').length} posted)`);
    expect(fund!.facts[1]!.value).toBe(String(ahead(funding, funding.day).length));
    expect(fund!.facts[2]!.value).toBe(String(funding.register.length));
    const pc = getIndex().national_counts.designations['hpsa-pc'];
    expect(areas!.facts[0]!.value).toBe(String(stateCodes().filter((c) => c !== 'XX').length));
    expect(areas!.facts[1]!.value).toBe(pc.Designated.designations.toLocaleString('en-US'));
    expect(areas!.facts[2]!.value).toBe(pc['Proposed For Withdrawal'].designations.toLocaleString('en-US'));
  });

  it('name the day of each part\'s files, and each card links to its part', () => {
    expect(cards.map((c) => c.href)).toEqual([RECORDS_PATH, ZIPS_PATH, PATIENTS_PATH, INSURANCE_PATH, PAYERS_PATH, CARE_PATH, OPIOID_PATH, SITES_PATH, COST_PATH, GRANTS_PATH, SYSTEMS_PATH, PEERS_PATH, REPORT_CHANGES_PATH, FUNDING_HOME, AREAS_PATH]);
    const days = partDays();
    expect(days.funding).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(days.areas).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(days.grants).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(days.zips).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(days.patients).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(days.insurance).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(days.costs).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(days.payers).toBe(days.insurance);
    expect(days.sites).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(days.opioid).toBe(days.care);
    expect(days.care).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(days.systems).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(days.peers).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(days.report).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(days.records).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
  });

  it('list every download with its address and its text, and the addresses are unique and lower case', () => {
    const hrefs = fileGroups().flatMap((g) => g.files.map((f) => f.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs.length).toBe(3 + 2 + 3 + 5 + 4 + 4 + 3 + 3 + 3 + 3 + 5 + 1 + 2 + 6 + (5 + 5) + 6 + 3);
    for (const h of hrefs) expect(h).toMatch(/^\/data\/health-centers\/[a-z]+\/[a-z-]+\.(csv|json)$/);
    for (const g of fileGroups()) for (const f of g.files) expect(f.text.length).toBeGreaterThan(10);
  });

  it('hold no text typed by hand that goes out of date: no digit in the page or the cards\' sentences', () => {
    const page = hubPage.replace(/---[\s\S]*?---/, '').replace(/<style[\s\S]*?<\/style>/g, '');
    expect(page.replace(/\{[^}]*\}/g, '')).not.toMatch(/\b\d{2,}\b/);
    for (const c of cards) expect(`${c.label} ${c.title} ${c.say}`).not.toMatch(/\d/);
  });
});

describe('the menu', () => {
  const group = NAV.find((item): item is NavGroup => 'items' in item && item.label === HC_NAME);
  it('has AI in Healthcare first, then the 340B group, then the Health centers group, with its pages and a note for each', () => {
    const labels = NAV.map((item) => item.label);
    expect(labels.indexOf('AI in Healthcare')).toBe(0);
    expect(labels.indexOf('340B')).toBe(1);
    expect(labels.indexOf(HC_NAME)).toBe(2);
    expect(group!.items.map((i) => i.href)).toEqual([RECORDS_PATH, PEERS_PATH, GRANTS_PATH, SYSTEMS_PATH, REPORT_CHANGES_PATH, PICTURE_PATH, ZIPS_PATH, PATIENTS_PATH, INSURANCE_PATH, PAYERS_PATH, CARE_PATH, OPIOID_PATH, `${HC_HOME}sites/`, COST_PATH, '/tools/sliding-fee/', FUNDING_HOME, `${HC_HOME}medicare-medicaid/`, WORK_RULE_PATH, AREAS_PATH, '/bills/119-hr-2290/']);
    // A page under another is reached from its parent. Every other page of the section has its line.
    expect(group!.items.map((i) => i.href)).not.toContain(CHANGES_PATH);
    expect(group!.home).toBe(HC_HOME);
    for (const item of group!.items) expect(item.note!.length).toBeGreaterThan(10);
  });
  it('has notes that keep the site\'s words', () => {
    for (const item of group!.items) {
      expect(BANNED.test(item.note!)).toBe(false);
      expect(item.note).not.toContain('—');
    }
  });
});

describe('a section with many pages', () => {
  const parted = NAV.filter((item): item is NavGroup => 'items' in item && item.parts !== undefined);
  it('sets them under two to four short headings of five pages at most, so no list is a wall', () => {
    expect(parted.map((g) => g.label)).toEqual([HC_NAME]);
    for (const g of parted) {
      expect(g.parts!.length, g.label).toBeGreaterThanOrEqual(2);
      expect(g.parts!.length, g.label).toBeLessThanOrEqual(4);
      for (const part of g.parts!) {
        expect(part.items.length, part.label).toBeGreaterThanOrEqual(1);
        expect(part.items.length, part.label).toBeLessThanOrEqual(5);
        expect(part.label.length, part.label).toBeLessThanOrEqual(40);
        // In a column a longer note takes a third line; with five pages under each heading the panel would then run off a laptop's window.
        for (const page of part.items) expect(page.note!.length, page.note).toBeLessThanOrEqual(60);
      }
      // The flat list the About page and the marks read is the parts, in order.
      expect(g.items).toEqual(g.parts!.flatMap((part) => part.items));
      expect(new Set(g.items.map((i) => i.href)).size).toBe(g.items.length);
    }
    // A group of more than seven pages has headings.
    for (const item of NAV) if ('items' in item && item.items.length > 7) expect(item.parts, item.label).toBeDefined();
  });
  it('lists these pages of 340B, in this order', () => {
    const group = NAV.find((item): item is NavGroup => 'items' in item && item.label === '340B')!;
    // The menu lists six and a line to the front page, which draws every page under these headings.
    expect(group.items.map((i) => i.href)).toEqual(['/scorecard/', '/laws/', '/bills/', '/calendar/', '/registry/', '/rebate-pilot/']);
    expect(group.home).toBe('/340b/');
    for (const item of group.items) expect(pagesOf(group)).toContain(item);
    expect(pagesOf(group).map((i) => i.href)).toEqual(['/scorecard/', '/scorecard/reporting-laws/', '/scorecard/oh/money/', '/scorecard/oh/accounting/', '/scorecard/in/', '/laws/', '/laws/delivery-and-payment/', '/laws/when-broken/', '/bills/', '/notices/', '/calendar/', '/registry/', '/registry/reach/', '/rebate-pilot/', '/tools/rebate-cash/', '/tools/pharmacy-payments/']);
  });
  it('uses the headings of the health centers front page', () => {
    const hc = parted.find((g) => g.label === HC_NAME)!;
    for (const part of hc.parts!) expect(hubPage, part.label).toContain(`title: '${part.label}'`);
  });
  it('lists every page of the health centers section that has a card on the front page', () => {
    const hc = parted.find((g) => g.label === HC_NAME)!;
    const hrefs = hc.items.map((i) => i.href);
    for (const card of partCards()) expect(hrefs, card.href).toContain(card.href);
  });
  it('is drawn under its headings in the wide menu and the phone menu, and not at the foot of the page', () => {
    const layout = readFileSync(join(root, 'src', 'layouts', 'Base.astro'), 'utf8');
    expect(layout.match(/item\.parts\.map\(/g)?.length).toBe(2);
    // The foot of the page names the sections and never their pages (tests/footer.test.ts).
    expect(layout).not.toContain('group.parts.map(');
    // Each heading and its pages are one item of the list, so a screen reader says them together with no id to carry.
    expect(layout.match(/<li>\s*<p>\{part\.label\}<\/p>\s*<ul>/g)?.length).toBe(2);
  });
  it('names the section in its "Overview" link in both menus, and shuts one list of the wide menu as another opens, with no script', () => {
    const layout = readFileSync(join(root, 'src', 'layouts', 'Base.astro'), 'utf8');
    expect(layout.match(/\{FRONT_LABEL\}/g)?.length).toBe(4);
    expect(layout.match(/\{FRONT_LABEL\}<span class="visually-hidden"> of \{item\.label\}<\/span>/g)?.length).toBe(4);
    expect(layout).toContain('<details name="menu" class:list={[\'nav-drop\'');
  });
});

describe('the trail', () => {
  const pages: Record<string, string> = { recordsList, recordsCenter, areasState, areasFront, fundingFront, fundingOne };
  it('links "Health centers" to the front page and puts it in the trail of search engines on every page of the three parts', () => {
    for (const [name, text] of Object.entries(pages)) {
      expect(text, name).toContain('{ label: HC_NAME, href: HC_HOME }');
      expect(text, name).toContain('{ name: HC_NAME, path: HC_HOME }');
      expect(text, name).not.toContain("{ label: 'Health centers' }");
    }
    expect(HC_HOME).toBe('/health-centers/');
  });
  it('gives the three parts the same names for the same things', () => {
    for (const [name, text] of Object.entries({ ...pages, areasCare })) {
      expect(text, name).not.toMatch(/Read it with care/);
    }
    expect(areasCare).toContain('Read with care');
    expect(fundingFront).toContain('Read with care');
    expect(recordsCenter).toContain('Read with care');
    for (const text of [recordsList, areasFront, fundingFront]) expect(text).toContain('Source');
  });
});

describe('the mentions', () => {
  it('put the section on the home page beside 340B, with no new badge', () => {
    // The home page's three doors: health centers is the one right after 340B by state.
    const scorecard = homePage.indexOf("title: '340B by state'");
    const centers = homePage.indexOf('title: HC_NAME');
    expect(scorecard).toBeGreaterThan(-1);
    expect(centers).toBeGreaterThan(scorecard);
    expect(homePage.slice(scorecard + 1, centers)).not.toContain('title:');
    expect(homePage).toContain('class="home-areas"');
    expect(homePage.replaceAll('New England', '').toLowerCase()).not.toMatch(/\bnew\b/);
  });
  it('put the downloads on the Data page, grouped by part, and the three parts on the Methods page', () => {
    expect(dataPage).toContain("id: n === 0 ? 'health-centers' : `health-centers-${g.id}`");
    expect(dataPage).toContain('fileGroups()');
    expect(methodsPage).toContain('id="health-centers"');
    for (const id of ['health-centers-records', 'health-centers-funding', 'health-centers-areas']) expect(methodsPage).toContain(`id="${id}"`);
  });
});

describe('the page and its words', () => {
  it('keep the site\'s rules', () => {
    for (const [name, text] of Object.entries({ hubPage, hubLib, homePage, methodsPage })) {
      const own = text.replace(/\bBANNED\b/g, '');
      expect(own, name).not.toContain('—');
    }
    for (const [name, text] of Object.entries({ hubPage, hubLib })) {
      expect(BANNED.test(text.replace(/\/\*[\s\S]*?\*\//g, '')), name).toBe(false);
      expect(text, name).not.toMatch(/\b(?:simply|just|seamless|powerful|unlock|dive)\b/i);
      expect(text, name).not.toContain('innerHTML');
      expect(text, name).not.toContain('set:html');
      expect(text, name).not.toContain('<script is:inline');
    }
  });
  it('uses only tokens for colour', () => {
    expect(hubStyles).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(hubStyles).not.toMatch(/rgba?\(/);
  });
});

describe('the allowance in check-dist for the agencies\' own words', () => {
  const recordsPage = '/health-centers/records/010030/2024/index.html';
  const fundingPage = '/health-centers/funding/363532/index.html';

  it('is read from one place, shared with the check', () => {
    expect(checkDist).toContain("from './hc/printed-words.mjs'");
    expect(checkDist).toContain('withoutPrintedHcWords(page, checked, PRINTED_HC_WORDS)');
  });

  it('covers exactly the two titles HRSA prints, and both are in the copied lines.csv', () => {
    const lines = readFileSync(join(root, 'src', 'data', 'health-centers', 'records', 'lines.csv'), 'utf8');
    expect(RECORDS_TITLES.length).toBe(2);
    for (const title of RECORDS_TITLES) {
      expect(BANNED.test(title)).toBe(true);
      expect(lines, title).toContain(title);
    }
    // No other published title in the copy holds a banned word.
    const rest = RECORDS_TITLES.reduce((text, title) => text.replaceAll(title, ' '), lines);
    expect(BANNED.exec(rest)).toBeNull();
  });

  it('lets the title on language, and nothing else, through on the page of patients by year', () => {
    const page = '/health-centers/patients/index.html';
    expect(RECORDS_TITLES).toContain(LANGUAGE_TITLE);
    expect(BANNED.test(withoutPrintedHcWords(page, `“${LANGUAGE_TITLE}” became another title.`, words))).toBe(false);
    for (const own of [...RECORDS_TITLES.filter((t) => t !== LANGUAGE_TITLE), ...recordsNames(root).map((n) => `${n} `), `${LANGUAGE_TITLE} is the best title.`, 'the top state']) expect(BANNED.test(withoutPrintedHcWords(page, own, words)), own).toBe(true);
  });

  it('lets the title on language and the first words of the other title through on the page of report changes, and nothing else', () => {
    const page = '/health-centers/report-changes/index.html';
    expect(RECORDS_TITLES[0]).toContain(CATEGORY_WORDS);
    expect(BANNED.test(withoutPrintedHcWords(page, `<td>${LANGUAGE_TITLE}</td><td>If yes, ${CATEGORY_WORDS} …</td>`, words))).toBe(false);
    for (const own of [...recordsNames(root).map((n) => `${n} `), `${LANGUAGE_TITLE} is the best title.`, 'the category that best describes a health center', 'the top state']) expect(BANNED.test(withoutPrintedHcWords(page, own, words)), own).toBe(true);
    expect(BANNED.test(withoutPrintedHcWords('/health-centers/patients/index.html', CATEGORY_WORDS, words))).toBe(true);
  });

  it('lets a health center’s own name through in the list of every center’s sites, and not on the report beside it', () => {
    for (const name of areasNames(root).filter((n) => readFileSync(join(root, 'src', 'data', 'health-centers', 'area-sites', 'centers.csv'), 'utf8').includes(n))) {
      expect(BANNED.test(withoutPrintedHcWords('/health-centers/sites/centers/index.html', `${name} `, words)), name).toBe(false);
      expect(BANNED.test(withoutPrintedHcWords('/health-centers/sites/index.html', `${name} `, words)), name).toBe(true);
    }
    expect(BANNED.test(withoutPrintedHcWords('/health-centers/sites/centers/index.html', 'the top state', words))).toBe(true);
  });

  it('lets both titles through on a records page, and not on the section’s other pages', () => {
    for (const title of RECORDS_TITLES) {
      expect(BANNED.test(withoutPrintedHcWords(recordsPage, `<td>${title}</td>`, words))).toBe(false);
      expect(BANNED.test(withoutPrintedHcWords('/health-centers/funding/index.html', title, words))).toBe(true);
      expect(BANNED.test(withoutPrintedHcWords('/scorecard/ri/index.html', title, words))).toBe(true);
      expect(BANNED.test(withoutPrintedHcWords('/health-centers/index.html', title, words))).toBe(true);
    }
  });

  it('lets a name or place from HRSA’s shortage area files through on the shortage area pages, and nowhere else', () => {
    const names = areasNames(root);
    expect(names.length).toBeLessThan(40);
    for (const name of names) {
      expect(BANNED.test(`${name} `), name).toBe(true);
      expect(BANNED.test(withoutPrintedHcWords('/health-centers/shortage-areas/pa/index.html', `<td>${name} </td>`, words))).toBe(false);
      expect(BANNED.test(withoutPrintedHcWords('/health-centers/index.html', `${name} `, words))).toBe(true);
    }
    // The site's own sentences on those pages are still checked.
    expect(BANNED.test(withoutPrintedHcWords('/health-centers/shortage-areas/pa/index.html', 'the top state', words))).toBe(true);
  });

  it('lets a name or place HRSA prints for a health center or a site through on the records pages, and nowhere else', () => {
    const csv = 'health_center,name_as_published,street,address_line_2,city\n1,BROAD TOP AREA MEDICAL CENTER,1 Main St,-,Broad Top\n2,PLAIN HEALTH CENTER,2 Top St,-,Plainville\n';
    const docs = [{ years: { '2025': { sites: { columns: ['site_name', 'city'], rows: [['BEST Health Center', 'Hempstead'], ['A Plain Site', 'Plainville']] } } } }];
    expect(namesWithBannedWord(csv, docs).sort()).toEqual(['2 Top St', 'BEST Health Center', 'BROAD TOP AREA MEDICAL CENTER', 'Broad Top']);
    expect(names.length).toBeGreaterThan(0);
    expect(names.length).toBeLessThan(40);
    for (const name of names) {
      expect(BANNED.test(`${name} `), name).toBe(true);
      expect(BANNED.test(withoutPrintedHcWords(recordsPage, `Previous health center ${name} Next`, words)), name).toBe(false);
      expect(BANNED.test(withoutPrintedHcWords('/health-centers/index.html', `${name} `, words)), name).toBe(true);
    }
  });

  it('lets the same names through on the federal grants, insurance, charges and payments, care, record systems and peers pages, and no other word there', () => {
    for (const page of ['/health-centers/federal-grants/pa/index.html', '/health-centers/insurance/pa/index.html', '/health-centers/payers/pa/index.html', '/health-centers/care/centers/index.html', '/health-centers/record-systems/centers/index.html', '/health-centers/peers/index.html']) {
      for (const name of names) expect(BANNED.test(withoutPrintedHcWords(page, `<td>${name} </td>`, words)), name).toBe(false);
      for (const own of ['The highest grant is shown first.', 'the top state', 'the best system', RECORDS_TITLES[1]!]) expect(BANNED.test(withoutPrintedHcWords(page, own, words)), own).toBe(true);
    }
  });

  it('lets the same names through on the work rule pages, and none of HRSA’s titles', () => {
    const [name] = names as [string];
    expect(BANNED.test(withoutPrintedHcWords('/health-centers/work-rule/pa/index.html', `<td>${name} </td>`, words))).toBe(false);
    expect(BANNED.test(withoutPrintedHcWords('/health-centers/work-rule/pa/index.html', 'the top state', words))).toBe(true);
    for (const name of ['Rocky Top ', 'Broad Top Area Medical Center', 'On Top of the World ']) expect(BANNED.test(withoutPrintedHcWords('/health-centers/picture/093110/index.html', name, words)), name).toBe(false);
    for (const own of ['the top state', 'the best map', 'the highest count']) expect(BANNED.test(withoutPrintedHcWords('/health-centers/picture/093110/index.html', own, words)), own).toBe(true);
    expect(BANNED.test(withoutPrintedHcWords('/health-centers/index.html', 'Rocky Top ', words))).toBe(true);
    for (const title of RECORDS_TITLES) expect(BANNED.test(withoutPrintedHcWords('/health-centers/work-rule/index.html', title, words))).toBe(true);
  });

  it('still holds the site\'s own words on a records page to the rule', () => {
    const [title] = RECORDS_TITLES as [string];
    const own = ['These are the best results on the page.', 'The highest total is shown first.', 'See the top rows.'];
    for (const sentence of own) {
      expect(BANNED.test(withoutPrintedHcWords(recordsPage, sentence, words)), sentence).toBe(true);
      // Next to the allowed title the sentence still fails.
      expect(BANNED.test(withoutPrintedHcWords(recordsPage, `${title} ${sentence}`, words)), sentence).toBe(true);
    }
    // A phrase that only resembles a published title is not let through.
    expect(BANNED.test(withoutPrintedHcWords(recordsPage, 'Patients best served in a language other than English', words))).toBe(true);
  });

  it('covers the funding paragraphs that hold a banned word, as the agency wrote them, and no other text', () => {
    const blocked = [...new Set(funding.opportunities.flatMap((o) => [...paragraphs(o.description), ...paragraphs(o.eligibility)]).filter((p) => BANNED.test(p)))];
    expect(blocked.length).toBeGreaterThan(0);
    expect(fundingParagraphs(root).sort()).toEqual([...blocked].sort());
    for (const p of blocked) {
      expect(BANNED.test(withoutPrintedHcWords(fundingPage, `<p>${p}</p>`, words))).toBe(false);
      // The same paragraph on another page, or a changed paragraph on a funding page, fails.
      expect(BANNED.test(withoutPrintedHcWords('/health-centers/records/index.html', p, words))).toBe(true);
      expect(BANNED.test(withoutPrintedHcWords('/bills/index.html', p, words))).toBe(true);
      expect(BANNED.test(withoutPrintedHcWords(fundingPage, `${p} It is the best calendar.`, words))).toBe(true);
      expect(BANNED.test(withoutPrintedHcWords(fundingPage, p.replace(/\b(best|highest|lowest|worst)\b/i, (m) => `${m} of all`).replace(/^/, 'ClinX says: '), words))).toBe(true);
    }
  });

  it('holds the site\'s own sentences on the funding pages to the rule', () => {
    for (const sentence of ['The best opportunity is shown first.', 'This is the highest amount.', 'Look at the top rows']) {
      expect(BANNED.test(withoutPrintedHcWords(fundingPage, sentence, words)), sentence).toBe(true);
    }
  });
});
