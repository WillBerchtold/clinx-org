/**
 * The site search's index, written once at build time and served as /search-index.js
 * (src/pages/search-index.js.ts). It holds public names, numbers and the address of each page, and
 * nothing else: no figure, no report cell. Every row is read from the same data and helpers that
 * build the pages it points to, so a row exists only where its page does.
 */
import { CONGRESS, billHref, billsPath, getBills, placeName as billPlaceName } from './bills';
import { buildReportViews, buildViews, buildWorkbookViews, entityAnchor, formatDate, getDataset } from './data';
import { getFunding, opportunityPath, statusLabel } from './hc-funding';
import { headerRows, listRows, RECORDS_PATH } from './hc-records';
import { KIND_PAGES, getLaws, kindPath, lawName, lawsPath } from './laws';
import { getNotices, noticeHref, typeLabel } from './notices';
import { TOOL_LINKS } from './site';
import { MAP_PLACES } from './state-map';
import { statePages } from './state-pages';
import { calendarPath, getCalendar, placesWithEvents } from './calendar';
import { SEARCH_GROUPS, SEARCH_SCHEMA, type SearchIndex, type SearchRow } from './search-match';
import { WRITING_PIECES } from './writing';
import { FROM_HOME, HAPPENED_PATH, HAPPENINGS, PLACES } from './patient-happened';
import { rulesPath } from './patient-state-rules';
import { ROLES, ROLE_HOME } from './your-role';
import { ASKS, QUESTIONS_PATH } from './your-role-questions';

const G = Object.fromEntries(SEARCH_GROUPS.map((name, i) => [name, i])) as Record<(typeof SEARCH_GROUPS)[number], number>;

/** The pages of the site a reader may look for by a word, with the other words people use for them. */
export const SECTION_ROWS: readonly { href: string; title: string; meta: string; keys?: string }[] = [
  { href: '/ai/', title: 'AI in Healthcare', meta: 'What we know today, the rules by state and what comes next', keys: 'artificial intelligence|ai scribe|ambient|denied claim|claim denial|denials|insurance denial|prior authorization' },
  { href: '/ai/who-pays/', title: 'Who pays when AI goes wrong?', meta: 'What contracts, court papers and insurance rules say', keys: 'liability|indemnity|malpractice' },
  { href: '/ai/policy/', title: 'Your first AI policy', meta: 'Ten decisions for a clinic, with sample wording for staff', keys: 'ai policy|acceptable use|consent' },
  { href: '/ai/note-taking/texas/', title: 'Note-taking in Texas', meta: 'Whether the law says to tell the patient', keys: 'ai scribe|texas|disclosure' },
  ...[['Abridge', 'abridge'], ['athenaAmbient', 'athenaambient'], ['Freed', 'freed'], ['Greenway Clinical Assist', 'greenway'], ['Heidi', 'heidi'], ['Nabla', 'nabla'], ['NextGen Ambient Assist', 'nextgen'], ['Suki', 'suki'], ['Sunoh.ai', 'sunoh']].map(([name, slug]) => ({ href: `/ai/labels/${slug}/`, title: `${name}: tool label`, meta: 'What its public terms and trials say', keys: 'ai note-taker|ai scribe|terms|baa' })),
  { href: '/scorecard/', title: '340B Scorecard', meta: 'The 340B figures each state publishes', keys: 'scorecard|reporting states|state reports|hospital revenue|clinic revenue' },
  { href: '/laws/', title: 'State laws', meta: 'The 340B laws each state has passed', keys: 'statutes|law' },
  { href: kindPath('contract-pharmacy'), title: KIND_PAGES['contract-pharmacy'].heading, meta: 'The laws on drug makers that hold back 340B drugs from contract pharmacies', keys: 'contract pharmacy law|contract pharmacy access|drug maker|manufacturer' },
  { href: '/laws/delivery-and-payment/', title: 'Delivery and payment rules', meta: 'Which states have both, one or neither, and since when', keys: 'contract pharmacy law|pbm law|insurer|reimbursement|nondiscrimination|non-discrimination|drug maker|manufacturer|end date|sunset|repeal' },
  { href: '/laws/when-broken/', title: 'When a law is broken', meta: 'Who can act, state by state, and where a complaint goes', keys: 'enforcement|enforce|complaint|violation|sue|lawsuit|right of action|attorney general|insurance commissioner|board of pharmacy|court|injunction|dispute|adr|fine|penalty|letter|short payment|underpaid|refused order' },
  { href: '/scorecard/laws-compared/', title: 'Reporting laws compared', meta: 'What each state reporting law asks for' },
  { href: '/scorecard/reporting-laws/', title: 'Report due dates and penalties', meta: 'When state 340B reports are due, and what each law says if one is late', keys: 'deadline|due date|late report|missing report|fine|penalty|loss of license|reporting law|repeal' },
  { href: '/scorecard/oh/money/', title: 'Ohio: where does the money come in?', meta: "Ohio's 340B payments less drug cost, by pharmacy and clinic", keys: 'ohio|contract pharmacy|in-house pharmacy|infusion|dispensing fees|third-party administrator|tpa|uninsured|self-pay' },
  { href: '/scorecard/oh/accounting/', title: 'Ohio: where did the money go?', meta: "What Ohio's 340B filers gave as an accounting for 2025", keys: 'ohio|accounting|narrative|charity care' },
  { href: '/scorecard/oh/health-centers/', title: '340B beside the federal grant', meta: "What 340B left Ohio's health centers, next to their grants", keys: 'ohio|health center|fqhc|section 330|grant' },
  { href: '/scorecard/mn/two-years/', title: 'Minnesota 340B: 2023 beside 2024', meta: 'Why the state total doubled, and every hospital or clinic named in either report', keys: 'minnesota|mdh|net 340b revenue|year over year|growth|administered drugs|office-administered|two years' },
  { href: '/scorecard/in/', title: 'Indiana 340B report', meta: 'What Indiana hospitals reported for 2025, and what the public report leaves out', keys: 'indiana|idoh|statewide totals|use of savings|charity care|contract pharmacy' },
  { href: '/bills/', title: 'Bills', meta: 'The 340B bills in Congress and the states', keys: 'legislation|bill' },
  { href: '/bills/congress-119/', title: '340B bills of the 119th Congress', meta: 'How far each federal bill got, what it would do and who introduced it', keys: 'congress|federal bill|house|senate|new congress|rebate model|reintroduced' },
  { href: '/bills/119-hr-2290/', title: 'H.R. 2290, the health care extenders act', meta: 'What it says for 340B clinics and health centers, and when each part starts', keys: 'hr 2290|health care extenders and improvement act|extenders|memorial|nadac|pass-through|spread pricing|managed care|community health center fund|behavioral health|section 330' },
  { href: '/bills/family/', title: 'Bill family tree', meta: 'Which contract pharmacy bills and laws share their words', keys: 'model bill|contract pharmacy' },
  { href: '/notices/', title: 'Federal notices', meta: 'Federal rules and notices that name 340B', keys: 'federal register|rules|hrsa|notice' },
  { href: '/calendar/', title: 'Calendar', meta: 'Bill steps, hearings and federal deadlines', keys: 'dates|hearings|deadlines|sessions' },
  { href: '/registry/', title: 'Registry history', meta: 'Contract pharmacies, month by month since 2010', keys: 'contract pharmacies|opais|registry' },
  { href: '/registry/reach/', title: 'Where 340B contract pharmacies are', meta: 'Contract pharmacies near the clinic, in its state or beyond', keys: 'contract pharmacy|out of state|mail order|specialty pharmacy|distance|near|cvs|accredo|walmart|state line|contract pharmacy law' },
  { href: '/rebate-pilot/', title: 'Rebate pilot', meta: 'What the federal rebate pilot changes', keys: 'rebate model' },
  { href: '/health-centers/', title: 'Health centers', meta: 'Records, ZIP codes, patients, insurance, charges and payments, care, opioid use disorder, sites and hours, cost per visit, grants, record systems, peers, report changes, funding, shortage areas, Medicare and Medicaid, the work rule', keys: 'fqhc|community health centers' },
  { href: `${RECORDS_PATH}#by-name`, title: 'Health center records, A to Z', meta: 'What each health center reported to HRSA', keys: 'uds|uniform data system|hrsa|records' },
  { href: '/health-centers/picture/', title: 'Clinic Picture', meta: 'Where a health center’s patients live, who else serves them and what changed', keys: 'map|service area|service area map|patient origin|need section|needs assessment|sac|service area competition|letter of support|community needs|word draft|grant writing' },
  { href: '/health-centers/zip-codes/', title: 'Health center patients by ZIP code', meta: 'Which health centers report patients from a ZIP code', keys: 'zip code|zip|zipcode|service area|geocare|uds mapper|patient origin|nap|sac|new access point' },
  { href: '/health-centers/patients/', title: 'Health center patients, by year', meta: 'Which patients health centers reported more of, and fewer of', keys: 'patient mix|payer mix|uninsured|insurance|farmworkers|agricultural workers|msaw|homeless|veterans|children|seniors|race|ethnicity|income|poverty|uds trends' },
  { href: '/health-centers/insurance/', title: 'Health center patients by insurance', meta: 'Private insurance, Medicaid or none, year by year', keys: 'insurance|payer mix|uninsured|private insurance|medicaid|medicare|chip|marketplace|aca|commercial|coverage|children|adults' },
  { href: '/health-centers/payers/', title: 'Health center charges and payments', meta: 'What came in for each dollar charged, by who paid', keys: 'payer|payers|revenue|patient revenue|charges|collections|collection rate|reimbursement|medicaid|medicare|private insurance|self-pay|sliding fee|discount|bad debt|write-off|wraparound|table 9d|finance|cfo' },
  { href: '/health-centers/sites/', title: 'Health center sites and hours', meta: 'Weekly hours of clinics, sites at schools and vans, by state', keys: 'hours|opening hours|open|locations|clinics|school based|mobile|van|seasonal|service delivery sites|form 5b|look-alike' },
  { href: '/health-centers/sites/centers/', title: 'Sites of every health center', meta: 'Clinics, school sites and vans, and clinics over 40 hours', keys: 'locations|clinic list|number of sites|vans|school based' },
  { href: '/health-centers/care/', title: 'Care at health centers, by year', meta: 'Dental, school, prenatal and opioid care, as reported', keys: 'dental|dentist|school based|prenatal|pregnancy|moud|buprenorphine|opioid use disorder|services|oral health' },
  { href: '/health-centers/opioid-use-disorder/', title: 'Medication for opioid use disorder at health centers', meta: 'How many health centers reported patients on it, and how many none', keys: 'moud|mat|oud|buprenorphine|suboxone|methadone|naltrexone|opioid treatment|waiver|x-waiver|substance use disorder' },
  { href: '/health-centers/cost-per-visit/', title: 'What a visit costs health centers', meta: 'The cost per visit they file, beside Medicare’s rate', keys: 'medicare cost report|cost per visit|fqhc pps|pps rate|224-14|hcris|unit cost|encounter rate|allowable cost' },
  { href: '/health-centers/federal-grants/', title: 'Federal grants to health centers', meta: 'What each health center drew, year by year', keys: 'base grant|section 330|covid|per patient' },
  { href: '/health-centers/record-systems/', title: 'Record systems at health centers', meta: 'Epic, eClinicalWorks and the rest, year by year', keys: 'ehr|emr|electronic health record|epic|ochin|eclinicalworks|athenahealth|nextgen|greenway|vendor' },
  { href: '/health-centers/peers/', title: 'Health centers like yours', meta: 'A health center’s peers, by one written rule', keys: 'peers|peer group|compare|comparison|benchmark|similar|percentile' },
  { href: '/health-centers/report-changes/', title: 'Health center report changes', meta: 'Which lines of the report to HRSA changed, and which years compare', keys: 'uds changes|uds crosswalk|crosswalk|new uds measures|data dictionary|uds manual|what changed|compare years|trend break|table 6a|table 6b|table 7' },
  { href: '/health-centers/funding/', title: 'Funding and deadlines', meta: 'HRSA opportunities and Federal Register dates', keys: 'grants|nofo|hrsa|grants.gov' },
  { href: '/health-centers/shortage-areas/', title: 'Shortage areas', meta: 'What HRSA designates, marks Proposed For Withdrawal and changes', keys: 'hpsa|mua|shortage' },
  { href: '/health-centers/shortage-areas/changes/', title: 'Shortage area changes and health centers', meta: 'What a withdrawal means for a health center, and the sites in a marked area', keys: 'hpsa withdrawal|sites in a shortage area|proposed for withdrawal|automatic hpsa|facility hpsa|nhsc|medicare bonus' },
  { href: '/health-centers/medicare-medicaid/', title: 'Medicare payment to health centers', meta: 'The per-visit rate and the area factor', keys: 'pps|per visit rate|fqhc rate' },
  { href: '/health-centers/medicaid/', title: 'Medicaid payment to health centers', meta: 'State by state: the rate, updates, scope changes, visits', keys: 'fqhc medicaid rate|alternative payment methodology|apm|wrap payment|wraparound|change in scope|encounter rate' },
  { href: '/health-centers/work-rule/', title: 'Medicaid’s work rule', meta: 'Each state’s date, and each health center’s adult Medicaid patients', keys: 'work requirements|community engagement|80 hours|hold harmless' },
  { href: '/data/', title: 'Data', meta: 'The open data files, to download', keys: 'download|csv|json|open data' },
  { href: '/data/dictionary/', title: 'Data dictionary', meta: 'What each file of the 340B dataset holds, column by column', keys: 'columns|fields|schema|codebook' },
  { href: '/copilot/', title: 'ClinX in Copilot', meta: 'Paste finished figures into Microsoft Copilot, or ask your IT team to add ClinX', keys: 'microsoft copilot|ai assistant|copy for copilot' },
  { href: '/copilot/it/', title: 'Add ClinX to Copilot: for IT', meta: 'What the agent sees, how to add it and how to take it off', keys: 'microsoft 365|admin center|declarative agent|agent file|it admin' },
  { href: '/data/assistants/', title: 'Use ClinX with an AI assistant', meta: 'Look up the open tables from an AI assistant', keys: 'mcp|claude|chatgpt|connector' },
  { href: '/methods/', title: 'Methods', meta: 'How each figure is read and worked out', keys: 'methodology|how it works' },
  { href: '/tools/', title: 'Tools', meta: 'Tools that run in the browser', keys: 'tool' },
  { href: '/writing/', title: 'Writing', meta: 'Articles and guides', keys: 'articles|guides' },
  { href: '/about/', title: 'About', meta: 'Who makes ClinX and why' },
  { href: '/reporters/', title: 'For reporters', meta: 'One fact for each beat, how to look up a state, and how to cite', keys: 'press|media|journalist|newsroom|cite|citation|credit' },
  { href: '/privacy/', title: 'Privacy and security', meta: 'What the site keeps and sends', keys: 'privacy|security' },
  { href: '/corrections/', title: 'Corrections', meta: 'Revised figures and reported mistakes, dated' },
  { href: '/contact/', title: 'Contact', meta: 'Send a message or report a problem', keys: 'email|message' },
];

/** More words for the tools, by address. */
const TOOL_KEYS: Readonly<Record<string, string>> = {
  '/tools/schedule-designer/': 'schedule|template week|provider schedule',
  '/tools/cleaner-copy/': 'deidentify|randomize|cleaner copy',
  '/tools/file-check/': 'file check|pivot table|csv check',
  '/tools/fax-desk/': 'fax|split pdf|merge pdf|join pdf|rotate pdf|tiff to pdf',
  '/tools/record-reader/': 'ccda|c-cda|ccd|cda|xml|summary of care|continuity of care|health summary|direct message|outside records',
  '/tools/rebate-cash/': '340b rebate calculator|cash flow|cash tied up|working capital|float|wac|rebate model',
  '/tools/sliding-fee/': 'sliding fee calculator|sliding scale|sfds|poverty level|fpl|fpg|poverty guidelines|family income|household size|discount|front desk',
  '/tools/pharmacy-payments/': 'contract pharmacy|payments|reimbursement|nadac|claims|tpa|ndc',
};

/** Other words people use for a job at a clinic, by the job's address. */
const JOB_KEYS: Readonly<Record<string, string>> = {
  'front-desk': 'receptionist|registration|check-in|patient access|sliding fee|scheduler',
  enrollment: 'navigator|certified application counselor|medicaid application|eligibility|uninsured',
  referrals: 'referral coordinator|specialist|out of network',
  'prior-auth': 'prior auth|preauthorization|pre-certification|approval|step therapy|appeal',
  outreach: 'community outreach|uninsured',
  billing: 'biller|coder|coding|claims|unpaid claim|late payment|prompt pay|collections',
  finance: 'cfo|accounting|pps rate|encounter rate',
  pharmacy: '340b coordinator|contract pharmacy',
  grants: 'development|fundraising|grant writer|nofo',
  doctor: 'physician|md|do|prescriber|opioid limit|pdmp',
  'nurse-practitioner': 'np|aprn|collaborative agreement|full practice authority',
  'physician-assistant': 'pa|physician associate|supervision',
  nurse: 'rn|lpn|lvn|registered nurse|licensed practical nurse|scope of practice|delegation',
  'medical-assistant': 'ma|cma|injections|vaccines|scope of practice',
  'behavioral-health': 'therapist|counselor|social worker|lcsw|psychologist|duty to warn|emergency hold|mental health',
  pharmacist: 'vaccines|test and treat|pbm audit',
  dental: 'dentist|hygienist|dental assistant|dental therapist',
  'community-health-worker': 'chw|promotora|peer support|doula|midwife',
  telehealth: 'telemedicine|video visit|phone visit|licensure compact',
  manager: 'site manager|practice manager|clinic manager|operations',
  'medical-records': 'him|hipaa|privacy officer|release of information|breach',
  hiring: 'recruiter|human resources|credentialing|compact license',
  'yearly-report': 'quality|data analyst|uds|reporting',
  leadership: 'ceo|executive director|policy|advocacy|board',
};

/** What a patient may type for a thing that happened, by its address. */
const HAPPENED_KEYS: Readonly<Record<string, string>> = {
  'claim-denied': 'denied claim|insurance denied|appeal|will not pay|won’t pay|eob|explanation of benefits|insurance said no',
  'surprise-bill': 'medical bill|hospital bill|balance billing|no surprises act|good faith estimate|too expensive|can’t pay',
  'care-refused': 'prior authorization|denied care|insurance said no|medication denied|surgery denied|test denied|appeal',
  equipment: 'wheelchair|oxygen|cpap|medical equipment|dme|supplies|walker|hospital bed',
  'out-of-network': 'can’t find a doctor|no appointments|long wait|specialist|network gap',
  'doctor-leaving': 'doctor left my insurance|continuity of care|keep my doctor|changing plans',
  'care-ending': 'home care cut|discharge|hospital stay ending|therapy stopped|nursing home|benefits reduced',
  [FROM_HOME.slug]: 'no ride|transportation|video visit|phone visit|telehealth|homebound',
};

/** The pages by job, by question and by what happened to a patient: each is found by its own name and by everyday words. */
function roleRows(): SearchRow[] {
  const at = G['Pages and tools'];
  return [
    row(at, 'What happened?', HAPPENED_PATH, 'For patients: trouble with insurance or getting care, and what to do next', keys('patient help', 'insurance problem', 'who to call', 'deadline')),
    ...[...HAPPENINGS, FROM_HOME].map((h) => row(at, h.say, `${HAPPENED_PATH}${h.slug}/`, 'For patients: what to do next and who to call', keys(h.hint, (HAPPENED_KEYS[h.slug] ?? '').split('|')))),
    row(at, 'What is your role?', ROLE_HOME, 'Pick your job at a clinic and your state, and read the rules that touch it', keys('clinic staff', 'job', 'scope of practice', 'state rules')),
    ...ROLES.map((r) => row(at, r.name, `${ROLE_HOME}${r.slug}/`, r.hint, keys((JOB_KEYS[r.slug] ?? '').split('|'), 'clinic job', 'state rules'))),
    ...ASKS.map((a) => row(at, a.ask, `${QUESTIONS_PATH}${a.slug}/`, 'Answers state by state, with the source for each')),
  ];
}

/** A number in a citation or an ID ("5-19.3-1"), so a reader can type it with or without its marks. */
function numbersIn(text: string): string[] {
  return [...text.matchAll(/\d+(?:[.\-–§]+\d+)+/g)].map((m) => m[0]);
}

const keys = (...parts: (string | readonly string[] | undefined)[]): string =>
  [...new Set(parts.flat().filter((p): p is string => typeof p === 'string' && p.trim() !== '').map((p) => p.trim().replaceAll('|', ' ')))].join('|');

const yearOf = (text: string): number => Number(/\b(19|20)\d{2}\b/.exec(text)?.[0] ?? 0);

/** One row with its empty ends left off, to keep the file small. */
function row(group: number, title: string, href: string, meta = '', k = '', place = '', year = 0, sub = '', links?: [string, string][]): SearchRow {
  const out: unknown[] = [group, title, href, meta, k, place, year, sub, links];
  while (out.length > 3 && (out[out.length - 1] === undefined || out[out.length - 1] === '' || out[out.length - 1] === 0)) out.pop();
  return out as SearchRow;
}

/** The places with a page of clinic rules and a page of health plan rules. */
const COUNTED = new Set(PLACES.map((p) => p.code.toUpperCase()));

function stateRows(): SearchRow[] {
  const out: SearchRow[] = [];
  const CORE = ['340B report', '340B laws', '340B bills'];
  for (const place of MAP_PLACES) {
    const pages = statePages(place.code).map((p) => ({ ...p, label: p.label === '340B hospital report' ? '340B report' : p.label }));
    if (pages.length === 0) continue;
    const st = place.code.toLowerCase(), links: [string, string][] = pages.map((p) => [p.label, p.href]);
    if (COUNTED.has(place.code)) links.push(['Clinic rules by job', `${ROLE_HOME}states/${st}/`], ['Your health plan’s rules', rulesPath(st)]);
    const missing = CORE.filter((c) => !pages.some((p) => p.label === c)).map((c) => c.replace('340B ', ''));
    const meta = missing.length === 0 ? '' : `No 340B ${missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(', ')} or ${missing.at(-1)}`} on ClinX`;
    out.push(row(G['States'], place.name, '', meta, '', place.code, 0, '', links));
  }
  const congress: [string, string][] = [['340B bills', billsPath(CONGRESS)]];
  if (placesWithEvents(getCalendar()).includes(CONGRESS)) congress.push(['340B calendar', calendarPath(CONGRESS)]);
  congress.push(['Federal notices', '/notices/']);
  out.push(row(G['States'], 'Congress', '', 'United States', keys('US Congress', 'federal', 'House', 'Senate', 'new Congress', 'reintroduced'), 'US', 0, '', congress));
  return out;
}

function centerRows(): SearchRow[] {
  const grants = new Map<string, Set<string>>();
  for (const h of headerRows()) if (h.grant) (grants.get(h.key) ?? grants.set(h.key, new Set()).get(h.key)!).add(h.grant);
  return listRows().map((r) => {
    const first = r.years[0] ?? r.lastYear;
    const span = first === r.lastYear ? String(r.lastYear) : `${first} to ${r.lastYear}`;
    return row(G['Health centers'], r.name, r.path, `${r.city}, ${r.stateName} · ${span} · ID ${r.key}`, keys([...(grants.get(r.key) ?? [])]), r.state, r.lastYear);
  });
}

function filerRows(): SearchRow[] {
  const data = getDataset();
  const out: SearchRow[] = [];
  for (const v of buildViews(data)) {
    const e = v.entity;
    const ids = e.opaisIdsAsFiled.split(/\s*[;,]\s*/).filter(Boolean).join(', ');
    const meta = [`${billPlaceName(e.state)} · ${v.filing.reportingYear} report as filed`, ids && `340B ID ${ids}`].filter(Boolean).join(' · ');
    out.push(row(G['340B filers'], e.nameAsFiled, e.path, meta, keys(e.hrsaName !== e.nameAsFiled ? e.hrsaName : ''), e.state, Number(v.filing.reportingYear) || 0));
  }
  for (const w of buildWorkbookViews(data)) {
    const ids = w.entities.map((x) => x.id);
    const name = w.name !== '' ? w.name : ids.join(' and ');
    const meta = `${billPlaceName(w.filing.state)} · ${w.filing.reportingYear} workbook · 340B ID ${ids.join(' and ')}${w.name !== '' ? ' · Name from HRSA' : ''}`;
    out.push(row(G['340B filers'], name, w.path, meta, keys(w.entities.map((x) => x.entity.opaisIdsAsFiled).filter((id) => !ids.includes(id)), w.entities.slice(1).map((x) => x.entity.hrsaName)), w.filing.state, Number(w.filing.reportingYear) || 0));
  }
  for (const report of buildReportViews(data)) {
    const year = report.years[0]?.year ?? '';
    const path = report.years[0]?.path ?? `/scorecard/${report.state.toLowerCase()}/`;
    for (const r of report.entities) {
      const meta = [`${billPlaceName(report.state)} · Named in the state's ${year} report`, r.cityAsPrinted, r.entity.opaisIdsAsFiled && `340B ID ${r.entity.opaisIdsAsFiled}`].filter(Boolean).join(' · ');
      out.push(row(G['340B filers'], r.name, `${path}#${entityAnchor(r.entity)}`, meta, '', report.state, Number(year) || 0));
    }
  }
  return out;
}

function billRows(): SearchRow[] {
  return getBills().bills.map((b) => {
    const where = b.place === CONGRESS ? `Congress · ${b.session}` : `${billPlaceName(b.place)}, ${b.session} session`;
    const meta = [where, b.stage].filter(Boolean).join(' · ');
    return row(G['Bills'], b.bill, billHref(b), meta, keys(`${b.place} ${b.bill}`, b.law, numbersIn(b.law)), b.place, yearOf(b.session) || yearOf(b.introducedDate), b.title);
  });
}

function lawRows(): SearchRow[] {
  return getLaws().laws.map((l) => {
    const title = lawName(l);
    const meta = [billPlaceName(l.state), l.citation !== title ? l.citation : '', l.sessionYear].filter(Boolean).join(' · ');
    return row(G['State laws'], title, `${lawsPath(l.state)}#${l.lawId}`, meta, keys(l.bill, l.act, numbersIn(l.citation)), l.state, yearOf(l.sessionYear));
  });
}

function noticeRows(): SearchRow[] {
  return getNotices().notices.map((n) => {
    const meta = [typeLabel(n.type), n.citation, n.published ? formatDate(n.published) : ''].filter(Boolean).join(' · ');
    return row(G['Federal notices'], n.title, noticeHref(n.noticeId), meta, keys(n.documentNumber, n.docket), '', yearOf(n.published));
  });
}

function fundingRows(): SearchRow[] {
  return getFunding().opportunities.map((o) => {
    const meta = [o.number, statusLabel(o.status), o.fiscalYear ? `Fiscal year ${o.fiscalYear}` : ''].filter(Boolean).join(' · ');
    return row(G['Funding'], o.title, opportunityPath(o.id), meta, keys(o.number, o.listings.map((l) => l.number)), '', o.fiscalYear ?? 0);
  });
}

function pageRows(): SearchRow[] {
  const out: SearchRow[] = SECTION_ROWS.map((s) => row(G['Pages and tools'], s.title, s.href, s.meta, s.keys ?? ''));
  for (const t of TOOL_LINKS) out.push(row(G['Pages and tools'], t.label, t.href, t.note ?? 'Tool', keys(TOOL_KEYS[t.href], 'tool')));
  for (const w of WRITING_PIECES) out.push(row(G['Pages and tools'], w.label, w.href, 'Writing'));
  return [...out, ...roleRows()];
}

/** Throws unless an address is a path on this site: no scheme, no other host. */
export function assertLocal(href: string, where: string): void {
  if (!/^\/(?!\/)[^\s\\]*$/.test(href) || /^\/[a-z][a-z0-9+.-]*:/i.test(href)) throw new Error(`search index: ${where} points outside the site: ${href}`);
}

let cached: SearchIndex | undefined;
/** The index: every group's rows, in the order of SEARCH_GROUPS. */
export function buildSearchIndex(): SearchIndex {
  if (cached) return cached;
  const rows = [...stateRows(), ...centerRows(), ...filerRows(), ...billRows(), ...lawRows(), ...noticeRows(), ...fundingRows(), ...pageRows()];
  for (const r of rows) {
    if (r[2] !== '') assertLocal(r[2], r[1]);
    for (const [, href] of r[8] ?? []) assertLocal(href, r[1]);
  }
  cached = { v: SEARCH_SCHEMA, rows };
  return cached;
}

/**
 * The index as a JavaScript module. JSON is a JavaScript expression; the characters that could end
 * a script or a line inside a string are escaped, so a name can only ever be read as a name.
 */
export function searchIndexModule(index: SearchIndex = buildSearchIndex()): string {
  const json = JSON.stringify(index)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/[\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16)}`);
  return `export default ${json};\n`;
}
