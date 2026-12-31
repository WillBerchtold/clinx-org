/**
 * What the page for reporters (/reporters/) is made from: one fact for each beat, the pages to open, the
 * readings the figures do not carry, and a row for every state. Each fact is worked out by the same helper
 * as the page it opens, when the site is built, so the two cannot differ.
 */
import { LABELS } from './ai-labels';
import { COMPARED } from './ai-samples';
import { CLAIMS } from './ai-who-pays';
import { billsPath, getBills, statesWithBills } from './bills';
import { formatDate } from './data';
import { change } from './hc-grants';
import { PATIENTS_PATH, insured, latestPair, patientsDay } from './hc-patients';
import { statePath as recordsStatePath } from './hc-records';
import { WORK_RULE_PATH, bites, centerRows, latestYear, ruleStatus, statePagePath } from './hc-work-rule';
import { count, percent, type Cell, type Finding, type LinkRow } from './kit';
import { getLaws, kindCounts, kindPath, lawsDay, lawsOf, lawsPath } from './laws';
import { billions, estimates, workbooksSource } from './ohio-accounting';
import { ACCOUNTING_PATH, MONEY_PATH } from './ohio-pages';
import { filerWays, isLargest, waysOf } from './ohio-ways';
import { WHOSE_ARTICLE_TITLE, numberWord, numberWordCap } from './site';
import { MAP_PLACES } from './state-map';
import { nameOf } from './hc-areas';
import { statesInGroup } from './states';
import { COURTS_READ_ON } from './when-broken';

export const REPORTERS_PATH = '/reporters/';
export const REPORTERS_NAME = 'For reporters';

const listDays = (days: readonly string[]): string => {
  const shown = [...new Set(days)].sort().map(formatDate);
  return shown.length === 1 ? shown[0]! : `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`;
};
const must = (test: boolean, why: string): void => {
  if (!test) throw new Error(`${REPORTERS_PATH}: ${why}`);
};

// ---- One fact for each beat ----

/** AI in healthcare: who promises to defend the clinic, or pay for it, when a patient sues over a wrong note. */
function aiFact(): Finding {
  const makers = Object.keys(COMPARED).length;
  const claim = CLAIMS.find((c) => c.title === 'A patient sues over a wrong note')!;
  const copying = CLAIMS.find((c) => c.title.startsWith('A claim that the product itself copies'))!;
  const silent = claim.silent.length;
  // Of the makers whose terms speak to it, one leaves its AI products out and the rest promise only for claims of copying.
  must(claim.by.length === 0 && LABELS.length === makers && copying.by.length === makers - silent - 1, 'the sentence on the AI terms no longer holds; read them again');
  return {
    figure: `${claim.by.length} of ${makers}`,
    say: `makers of AI note-takers promise, in the public terms ClinX read, to defend a clinic or pay for it if a patient sues over a wrong note. ${numberWordCap(silent)} makers’ terms do not address it. The other ${numberWord(makers - silent)} limit their promise to claims of copying, or leave AI products out of it. A clinic’s own contract may differ, and a gap in the terms does not settle who pays.`,
    source: { href: '/ai/who-pays/#five', label: 'Who pays when AI goes wrong?', date: `Makers’ public terms, read ${listDays(LABELS.map((l) => l.record.rechecked))}` },
    calculated: true,
  };
}

/** 340B money: how much of what Ohio's filers had left after drug costs came in on clinic drugs, with and without the largest filer. */
function moneyFact(): Finding {
  const all = filerWays();
  const counted = all.filter((r) => r.counted);
  const [ways, rest] = [waysOf(counted), waysOf(counted.filter((r) => !isLargest(r)))];
  const guess = estimates(all.map((r) => r.filer)).ofClinic.shown;
  must(counted.filter(isLargest).length === 1, 'Ohio’s largest filer is not one filer');
  const largest = percent(Number(ways.total - rest.total) / Number(ways.total));
  return {
    figure: ways.by.administered.shown,
    say: `of the ${billions(ways.total)} that ${counted.length} Ohio filers had left from 340B payments after drug costs came in on drugs given in a clinic or infusion room. Cleveland Clinic Hospital holds ${largest} of that money; without it the share is ${rest.by.administered.shown}. The filers estimated ${guess} of the payments for those drugs. In all, ${all.length} hospitals, clinics and state agencies filed a 340B report for 2025; the ${counted.length} are those with a table that gives both a cost and payments. What is left still has to cover staff, fees and care, so it is not profit.`,
    source: { href: MONEY_PATH, label: 'Where does the money come in?', date: `Ohio Department of Health workbooks, ${workbooksSource().date}` },
    calculated: true,
  };
}

/** Health centers: patients with no insurance, at the health centers whose reports show the number for both years. */
function centersFact(): Finding {
  const { from, to } = latestPair();
  const { centers, none } = insured();
  must(none.b < none.a, 'the sentence on patients with no insurance no longer holds');
  return {
    figure: change(none.a, none.b).replace(/^[+−]/, ''),
    say: `fewer patients with no insurance in ${to} than in ${from}, at the ${count(centers)} health centers whose reports show the number for both years: ${count(none.b)}, against ${count(none.a)}. Someone who got insurance leaves this count and may still be a patient.`,
    source: { href: `${PATIENTS_PATH}#lines`, label: 'Patients by year', date: `Reports to HRSA, retrieved ${patientsDay()}` },
    calculated: true,
  };
}

/** State laws: how many states limit what a drug maker, and what an insurer, may do about 340B drugs. The page it opens says the same of court rulings. */
function lawsFact(): Finding {
  const laws = getLaws();
  const kinds = kindCounts(laws);
  const [maker, payer] = [kinds.find((k) => k.kind === 'contract-pharmacy')!, kinds.find((k) => k.kind === 'payer-nondiscrimination')!];
  return {
    figure: String(maker.states),
    say: `states have a law that limits what a drug maker may do about 340B drugs at contract pharmacies. In ${payer.states} states a law limits what an insurer or a pharmacy benefit manager may do about 340B drugs. Court rulings are the ones found by ${formatDate(COURTS_READ_ON)}.`,
    source: { href: kindPath('contract-pharmacy'), label: 'Contract pharmacy laws', date: `State laws, as of ${formatDate(lawsDay(laws))}` },
    calculated: true,
  };
}

export const reporterFacts = (): Finding[] => [aiFact(), moneyFact(), centersFact(), lawsFact()];

// ---- The pages, by beat ----

export interface Beat {
  id: string;
  label: string;
  rows: readonly LinkRow[];
}
export const BEATS: readonly Beat[] = [
  {
    id: 'ai',
    label: 'AI in healthcare',
    rows: [
      { href: '/ai/who-pays/', title: 'Who pays when AI goes wrong?', say: 'What contracts, court papers and insurance rules say about who carries the loss.' },
      { href: '/ai/#labels', title: 'Tool labels', say: `Public terms and trials of ${numberWord(LABELS.length)} AI note-takers, each read in the same form.` },
      { href: '/ai/note-taking/texas/', title: 'Note-taking in Texas', say: 'Whether state law says to tell the patient, with the passages.' },
    ],
  },
  {
    id: 'money',
    label: '340B money',
    rows: [
      { href: MONEY_PATH, title: 'Where does the money come in?', say: 'Ohio, filer by filer: payments at own pharmacies, at contract pharmacies and in the clinic.' },
      { href: ACCOUNTING_PATH, title: 'Where did the money go?', say: 'What each Ohio filer answered when the state asked for an accounting.' },
      { href: '/scorecard/in/', title: 'Indiana’s first report', say: 'State totals for groups of hospitals, beside the 13 things the law has each hospital report.' },
      { href: '/registry/', title: 'Registry history', say: 'Contract pharmacies in the federal registry, month by month since 2010.' },
      { href: '/registry/reach/', title: 'Where 340B contract pharmacies are', say: 'Arrangements by state: with a pharmacy near the clinic, elsewhere in its state, or across a state line.' },
      { href: '/writing/whose-pharmacies/', title: WHOSE_ARTICLE_TITLE, say: 'How many contract pharmacy arrangements are at the mail and specialty pharmacies of companies that also own a pharmacy benefit manager or an insurer.' },
    ],
  },
  {
    id: 'centers',
    label: 'Health centers',
    rows: [
      { href: PATIENTS_PATH, title: 'Patients by year', say: 'Which groups of patients grew and which shrank: by insurance, children, agricultural workers and more.' },
      { href: WORK_RULE_PATH, title: 'Medicaid’s work rule', say: 'When it can start to cost coverage in each state, and the adult Medicaid patients at every health center.' },
      { href: '/health-centers/federal-grants/', title: 'Federal grants', say: 'What each health center drew, and the pandemic money that is running out.' },
      { href: '/health-centers/record-systems/', title: 'Record systems', say: 'Which electronic record system each one names, and where the answer changed.' },
    ],
  },
  {
    id: 'laws',
    label: 'State laws and bills',
    rows: [
      { href: '/laws/', title: 'State laws', say: 'Every 340B law ClinX lists, by state and by kind, with its official text.' },
      { href: '/bills/', title: 'Bills', say: 'Bills in Congress and the states that name 340B, with the latest step of each.' },
      { href: '/scorecard/reporting-laws/', title: 'Report due dates', say: 'When hospitals and clinics must file, and what each law says about a late report.' },
      { href: '/calendar/', title: 'Calendar', say: 'Hearings, bill steps and federal deadlines, in date order.' },
    ],
  },
];

// ---- Looking up one place ----

/** The ways in that start from a place or a name. Every one opens with scripts off. */
export function lookups(): LinkRow[] {
  const posted = statesInGroup('own-reports').map((s) => s.name);
  must(posted.length >= 2, 'fewer than two states post each filer’s own report');
  return [
    { href: '#states', title: 'A state', say: 'One row for each state and territory, with the pages it has.' },
    { href: '/health-centers/zip-codes/', title: 'A town, by ZIP code', say: 'Which health centers reported patients from it, how many, and by which insurance.' },
    { href: '/health-centers/records/', title: 'One health center', say: 'Its yearly reports to HRSA: patients, services, staff, costs and revenue.' },
    { href: '/health-centers/sites/centers/', title: 'Sites and hours', say: 'How many sites a health center lists, and how many of its clinics list more than 40 hours a week.' },
    { href: '/scorecard/#own-reports', title: 'One hospital’s 340B report', say: `Where the state posts each filer’s own: ${posted.slice(0, -1).join(', ')} and ${posted.at(-1)}.` },
  ];
}

/** One row for each state and territory. A figure opens the list it counts. Health centers are those of the latest year’s file, as on the work rule pages. */
export function stateRows(): Record<string, Cell>[] {
  const laws = getLaws();
  const bills = getBills();
  const withBills = new Set(statesWithBills(bills).map((s) => s.code));
  const centers = new Map<string, number>();
  for (const r of centerRows()) centers.set(r.state, (centers.get(r.state) ?? 0) + 1);
  const rule = new Map(ruleStatus().states.map((s) => [s.state, s]));
  return MAP_PLACES.map(({ code }) => {
    const name = nameOf(code);
    const link = (n: number, thing: string, href: string): Cell => (n === 0 ? { text: 'None listed', value: 0 } : { text: count(n), value: n, href, label: `${count(n)} ${thing}${n === 1 ? '' : 's'}, ${name}` });
    const own = rule.get(code);
    must(centers.has(code) && own !== undefined, `${name} has no page of health centers or of the work rule`);
    const from = bites(own!);
    return {
      name,
      laws: link(lawsOf(laws, code).length, '340B law', lawsPath(code)),
      bills: link(withBills.has(code) ? bills.bills.filter((b) => b.place === code).length : 0, '340B bill', billsPath(code)),
      centers: link(centers.get(code)!, 'health center', recordsStatePath(code)),
      rule: { text: from, href: statePagePath(code), label: `${from}: Medicaid’s work rule, ${name}` },
    };
  }).sort((a, b) => (a.name as string).localeCompare(b.name as string, 'en', { sensitivity: 'base', numeric: true }));
}

// ---- What the figures cannot say ----

/** Readings that go wrong, each in the words of the page that explains it, with a sentence that is safe to print. */
export function limits(): Record<string, Cell>[] {
  const guess = estimates(filerWays().map((r) => r.filer)).ofAll.shown;
  const read = (text: string, href: string, about: string): Cell => ({ text, href, label: `${text}: ${about}` });
  return [
    {
      name: 'One state’s 340B total beside another’s',
      why: 'States publish different parts of their 340B reports, so their figures are not directly comparable and are not added up across states.',
      instead: '“This covers the hospitals and clinics that filed in Ohio for 2025.”',
      read: read('Four kinds of report', '/scorecard/#kinds', 'what each state publishes'),
    },
    {
      name: '340B payments less drug cost, called profit',
      why: `It is not profit, and it is not the 340B discount. In Ohio, ${guess} of the payments behind it are the filers’ own estimates, which the form allows.`,
      instead: '“This is what was left after drug costs, before staff, fees and care.”',
      read: read('How it is worked out', '/methods/#ohio-money', 'payments less drug cost'),
    },
    {
      name: 'A registered pharmacy, taken for a pharmacy with 340B sales',
      why: 'The federal registry records registrations. It holds no prescriptions, no patients, no prices and no money. An arrangement is not a pharmacy either: one pharmacy can have many.',
      instead: '“The pharmacy is registered as a 340B contract pharmacy.”',
      read: read('What it cannot say', '/writing/whose-pharmacies/#cannot-say', 'the registry'),
    },
    {
      name: 'A blank, read as zero',
      why: 'HRSA withholds some small counts, and ClinX withholds a published count of patients from 1 to 15. A blank is not a zero.',
      instead: '“No count is shown for this group.”',
      read: read('Withheld counts', '/methods/#health-centers-records', 'health center records'),
    },
    {
      name: 'Adult Medicaid patients, read as people who will lose coverage',
      why: 'The work rule covers fewer people than the reports count: the counts take in 18-year-olds and people 65 and older. ClinX makes no forecast.',
      instead: `“Health centers reported this many adult Medicaid patients in ${latestYear()}.”`,
      read: read('What the count holds', `${WORK_RULE_PATH}#count`, 'Medicaid’s work rule'),
    },
    {
      name: 'Public AI terms, taken for a clinic’s own contract',
      why: 'A label says what the documents said on the days they were read. A contract a clinic negotiated may differ.',
      instead: '“The maker’s public terms said this on the day they were read.”',
      read: read('What a label claims', '/methods/#ai-labels-claims', 'AI tool labels'),
    },
  ];
}
