// The figures a share card may show. Every one is read from the same files the site is built from,
// so a card is redrawn from the data rather than from a number typed into the picture.
//
// scripts/brand/make-share-cards.mjs calls panels() and draws the result. tests/share-cards.test.ts
// fails when the pictures were drawn from an older copy of these figures.
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const json = (path) => JSON.parse(read(path));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** 232731 -> "232,731". */
export const num = (n) => Math.round(n).toLocaleString('en-US');
/** "2026-11" -> "1 November 2026", the day the registry page prints for that month. */
export const monthLong = (m) => `1 ${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
/** "2026-11-25" -> "November 2026", the form the notices page uses for "since". */
export const monthYear = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

/** A small CSV reader for the health-center list. Quoted fields may hold commas. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (c !== '\r') field += c;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** The part of a file from one piece of its text to the next, so a list is counted on its own. */
function part(path, from, to) {
  const text = read(path);
  const start = text.indexOf(from);
  const end = text.indexOf(to, start);
  if (start < 0 || end < 0) throw new Error(`${path} has no ${from}`);
  return text.slice(start, end);
}

/**
 * What the home card says under its headline, and the places its map is drawn from: the health centers of the latest
 * report year, the patients they reported (Table 3B, line 8, column d) and the places on HRSA's list that give care.
 * tests/share-cards.test.ts compares them with the home page's own (src/lib/hc-national.ts, src/lib/home-pictures.ts).
 */
export function national() {
  const year = json('src/data/health-centers/records/SOURCE.json').latest_year;
  const folder = 'src/data/health-centers/records/centers';
  let centers = 0;
  let patients = 0;
  for (const file of readdirSync(resolve(root, folder))) {
    if (!file.endsWith('.json')) continue;
    const report = json(`${folder}/${file}`).years[year];
    if (!report) continue;
    const value = report.values.T3b_L8_Cd;
    if (!/^\d+$/.test(value ?? '')) throw new Error(`${file} has no total of patients for ${year}`);
    centers += 1;
    patients += Number(value);
  }
  const [head, ...rows] = parseCsv(read('src/data/health-centers/picture/sites.csv'));
  const [role, lon] = [head.indexOf('role'), head.indexOf('lon')];
  const places = rows.filter((r) => r.length === head.length && r[role] !== 'Administrative' && r[lon] !== '').length;
  return { year, centers, patients, places };
}

/** The counts the cards draw, each from the file named beside it. */
export function proof() {
  const history = json('src/data/registry/history.json');
  const last = history.months.at(-1);
  const at = history.months.length - 1;
  const registry = 'src/data/registry/history.json';

  const billsDoc = json('src/data/bills/340b-bills.json');
  const bills = billsDoc.bills;
  const congress = bills.filter((b) => b.jurisdiction === 'US').length;

  const notices = json('src/data/bills/340b-notices.json').notices;
  const since = notices.map((n) => n.published).sort()[0];
  const role = (name) => notices.filter((n) => n.role === name).length;

  const events = json('src/data/bills/340b-events.json').events;
  // The same rule as isBillStep in src/lib/calendar.ts: a bill's own step, not a hearing.
  const steps = events.filter((e) => e.bill_id !== '' && e.kind !== 'hearing');
  const billsWithSteps = new Set(steps.map((e) => e.bill_id)).size;

  const lawsDoc = json('src/data/dataset/340b-state-laws.json');
  const lawStates = new Set(lawsDoc.laws.map((l) => l.state)).size;
  const ofKind = (kind) => lawsDoc.laws.filter((l) => l.kinds.includes(kind)).length;
  const kindLabel = (kind) => lawsDoc.kinds.find((k) => k.kind === kind)?.label ?? kind;

  const registryText = read('src/lib/states.ts');
  const block = registryText.slice(registryText.indexOf('export const STATE_REGISTRY'), registryText.indexOf('export function statesWith'));
  const live = [...block.matchAll(/status: 'live'/g)].length;
  const lawOnly = [...block.matchAll(/status: 'law'/g)].length;

  const source = json('src/data/health-centers/records/SOURCE.json');
  const table = parseCsv(read('src/data/health-centers/records/health-centers.csv'));
  const head = table[0];
  const col = (name) => head.indexOf(name);
  const keyCol = col('health_center');
  const yearCol = col('year');
  const stateCol = col('state');
  const lastYear = new Map();
  for (const cells of table.slice(1)) {
    const key = cells[keyCol];
    const year = Number(cells[yearCol]);
    if (key && (!lastYear.has(key) || year > lastYear.get(key))) lastYear.set(key, year);
  }
  const places = new Set();
  for (const cells of table.slice(1)) {
    if (Number(cells[yearCol]) === lastYear.get(cells[keyCol])) places.add(cells[stateCol]);
  }
  const centerFiles = readdirSync(resolve(root, 'src/data/health-centers/records/centers')).filter((f) => f.endsWith('.json')).length;

  const dataset = json('src/data/dataset/SOURCE.json').dataset_version;

  // AI in Healthcare keeps its records in TypeScript, so they are read as text. A test compares each count with the page's own.
  const labels = part('src/lib/ai-labels/index.ts', 'LABELS: readonly Label[] = [', '];').split('[').at(-1).split(',').filter((name) => name.trim() !== '');
  const aiLaws = [...part('src/lib/ai-samples.ts', 'export const LAWS', '\n];').matchAll(/^ {2}\{ state: '([^']+)'/gm)].map((m) => m[1]);
  const documents = [...part('src/lib/ai-who-pays.ts', 'export const SOURCES', '\n}').matchAll(/ short: '([^']+)'/g)].map((m) => m[1]);
  const courtNames = [...part('src/lib/ai-who-pays.ts', 'export const COURT_PAPERS', '.includes(').matchAll(/'([^']+)'/g)].map((m) => m[1]);

  return {
    arrangements: history.national.arrangements[at],
    arrangementsOn: monthLong(last),
    arrangementsFile: registry,
    pharmacies: history.national.pharmacies[at],
    entities: history.national.entities[at],
    bills: bills.length,
    congress,
    stateBills: bills.length - congress,
    billsFile: 'src/data/bills/340b-bills.json',
    notices: notices.length,
    noticesAbout: role('main'),
    noticesPart: role('part'),
    noticesMention: role('mention'),
    noticesUnread: role(''),
    noticesSince: monthYear(since),
    noticesFile: 'src/data/bills/340b-notices.json',
    datedSteps: steps.length,
    billsWithSteps,
    eventsFile: 'src/data/bills/340b-events.json',
    laws: lawsDoc.laws.length,
    lawStates,
    contractPharmacyLaws: ofKind('contract-pharmacy'),
    contractPharmacyLabel: kindLabel('contract-pharmacy'),
    lawsFile: 'src/data/dataset/340b-state-laws.json',
    scorecardStates: live,
    reportingLawOnly: lawOnly,
    statesFile: 'src/lib/states.ts',
    healthCenters: lastYear.size,
    healthCenterFiles: centerFiles,
    healthCenterPlaces: places.size,
    reportYears: `${source.years[0]} to ${source.latest_year}`,
    healthCentersFile: 'src/data/health-centers/records/health-centers.csv',
    datasetVersion: dataset,
    datasetFile: 'src/data/dataset/SOURCE.json',
    aiLabels: labels.length,
    aiLabelsFile: 'src/lib/ai-labels/index.ts',
    aiLaws: aiLaws.length,
    aiLawStates: new Set(aiLaws).size,
    aiLawsFile: 'src/lib/ai-samples.ts',
    aiCourtDocuments: documents.filter((name) => courtNames.includes(name)).length,
    aiWhoPaysDocuments: documents.length,
    aiWhoPaysFile: 'src/lib/ai-who-pays.ts',
  };
}

const stat = (figure, label) => ({ figure, label });

/** What the right-hand side of each card draws. */
export function panels() {
  const p = proof();
  const n = national();
  const site = {
    kind: 'stats',
    items: [
      stat(num(p.arrangements), `Contract pharmacy arrangements on ${p.arrangementsOn}`),
      stat(num(p.bills), '340B bills in Congress and the states'),
      stat(num(p.healthCenters), `Health centers with a report, ${p.reportYears}`),
    ],
  };
  return {
    home: {
      kind: 'map',
      line: `${num(n.centers)} health centers saw ${(Math.round(n.patients / 1e5) / 10).toFixed(1)}\u00a0million patients in\u00a0${n.year}. Find\u00a0yours.`,
      places: n.places,
    },
    support: site,
    scorecard: {
      kind: 'stats',
      items: [
        stat(num(p.scorecardStates), 'States whose filings are in the scorecard'),
        stat(num(p.reportingLawOnly), 'States with a reporting law and nothing in the scorecard yet'),
        stat(num(p.laws), 'State 340B laws read and kept'),
      ],
    },
    laws: {
      kind: 'stats',
      items: [
        stat(num(p.laws), 'State 340B laws in the table'),
        stat(num(p.lawStates), 'States with a law in the table'),
        stat(num(p.contractPharmacyLaws), `${p.contractPharmacyLabel} laws`),
      ],
    },
    bills: {
      kind: 'stats',
      items: [
        stat(num(p.bills), 'Bills that name 340B'),
        stat(num(p.congress), 'In Congress'),
        stat(num(p.stateBills), 'In the states'),
      ],
    },
    notices: {
      kind: 'stats',
      items: [
        stat(num(p.notices), `Federal Register documents since ${p.noticesSince}`),
        stat(num(p.noticesAbout), 'About the program'),
        stat(num(p.noticesPart), 'With a part on it'),
      ],
    },
    calendar: {
      kind: 'stats',
      items: [
        stat(num(p.datedSteps), 'Dated steps of bills that name 340B'),
        stat(num(p.billsWithSteps), 'Bills with a dated step'),
        stat(num(p.bills), 'Bills that name 340B'),
      ],
    },
    'health-centers': {
      kind: 'stats',
      items: [
        stat(num(p.healthCenters), 'Health centers with a report'),
        stat(p.reportYears, 'Report years'),
        stat(num(p.healthCenterPlaces), 'States and territories with a report'),
      ],
    },
    'ai-who-pays': {
      kind: 'stats',
      items: [
        stat(num(p.aiLabels), 'AI note-takers whose public terms we read'),
        stat(num(p.aiCourtDocuments), 'Court documents read'),
        stat(num(p.aiWhoPaysDocuments), 'Documents listed on the page, each one linked'),
      ],
    },
    ai: {
      kind: 'stats',
      items: [
        stat(num(p.aiLabels), 'AI note-takers with a label on their public terms'),
        stat(num(p.aiLaws), `State laws with AI rules read, in ${num(p.aiLawStates)} states`),
        stat(num(p.aiCourtDocuments), 'Court documents read on who pays'),
      ],
    },
    tools: {
      kind: 'notes',
      items: [
        'A template week, with the appointments and hours counted as you build it.',
        'A copy of a workbook with stand-in values in the columns you choose.',
        'A list of what will trip up a script or a pivot table, with the cells.',
      ],
    },
    // The map its page opens on: make-share-cards.mjs reads the shades and the key from the page's own code.
    'your-role': { kind: 'shades' },
    // The choices its page opens on, in the page's words and order.
    'what-happened': {
      kind: 'choices',
      items: [...part('src/lib/patient-happened.ts', 'export const HAPPENINGS', '\n];').matchAll(/^ {2}\{ slug: '[^']+', say: '([^']+)'/gm)].map((m) => m[1]),
    },
    data: {
      kind: 'stats',
      items: [
        stat(p.datasetVersion, 'Dataset version'),
        stat('CC BY 4.0', 'The data'),
        stat('MIT', 'The code'),
      ],
    },
    methods: {
      kind: 'notes',
      items: ['A filed figure stays as filed.', 'A small count is marked withheld.', 'An agency estimate is marked Estimated.'],
    },
    about: {
      kind: 'notes',
      items: ['Built by Will Berchtold.', 'The data is free under CC BY 4.0.', 'The code is free under MIT.'],
    },
    writing: {
      kind: 'notes',
      items: ['WHOSE_ARTICLE_TITLE', 'SCHEDULE_DESIGNER_ARTICLE_TITLE', 'RENTING_ARTICLE_TITLE'].map((name) => {
        const found = read('src/lib/site.ts').match(new RegExp(`export const ${name} = '([^']*)'`));
        if (!found) throw new Error(`src/lib/site.ts has no ${name}`);
        return found[1];
      }),
    },
  };
}
