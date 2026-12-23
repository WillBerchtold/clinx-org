/**
 * Minnesota's 340B figures for 2023 beside those for 2024.
 *
 * The figures of the entities the two reports name come from the dataset (line_items.csv). The dataset does not
 * hold the reports' tables by kind of entity, so those cells are kept in src/data/minnesota-two-years/printed.csv
 * exactly as printed, each with the table and the PDF page it stands on. Every sum, share and difference is
 * worked out here when the site is built; no figure is typed into the page.
 */
import printedCsv from '../data/minnesota-two-years/printed.csv?raw';
import { parseCsv } from './csv';
import { earlierReportViewFor, entityAnchor, formatDate, getDataset, pdfHref, reportViewFor, type Entity, type Filing } from './data';
import { toCsv } from './drug-groups';
import { filedUsd } from './filed-usd';
import type { Source } from './kit';
import { formatPercentMicro, parseCents, ratioMicro, sumCents, type Cents } from './money';

export const TWO_YEARS_CSV = '/data/minnesota-340b-2023-2024.csv';
export const YEARS = ['2023', '2024'] as const;
export type Year = (typeof YEARS)[number];

/** The five kinds of entity the state sorts its tables by, in its order. */
export const GROUPS = [
  { id: 'dsh', label: 'General acute care hospitals', who: 'Disproportionate share hospitals', grantee: false },
  { id: 'cah', label: 'Critical access hospitals', who: 'Small hospitals, mostly rural', grantee: false },
  { id: 'other', label: 'Other hospitals', who: "Children's, sole community and rural referral hospitals", grantee: false },
  { id: 'disease', label: 'Disease-specific grantees', who: 'Such as clinics for HIV, hemophilia or sexually transmitted disease', grantee: true },
  { id: 'safety', label: 'Safety-net grantees', who: 'Health centers, look-alikes and tribal clinics', grantee: true },
] as const;
export type GroupId = (typeof GROUPS)[number]['id'];

// ---- The cells of the two reports ----
export interface Printed {
  /** Exactly as printed: "1,146,283,931", "16.8%", "$120 million". */
  text: string;
  page: number;
  table: string;
}
const cells = new Map<string, Printed>();
for (const r of parseCsv(printedCsv)) {
  const key = `${r['year']}|${r['group']}|${r['measure']}`;
  if (cells.has(key)) throw new Error(`Minnesota: ${key} is written twice`);
  cells.set(key, { text: r['as_printed']!, page: Number(r['pdf_page']), table: r['printed_in']! });
}
export const printedCount = cells.size;
/** One printed cell. A cell the file does not hold stops the build. */
export function printed(year: Year, group: GroupId | 'total', measure: string): Printed {
  const found = cells.get(`${year}|${group}|${measure}`);
  if (!found) throw new Error(`Minnesota: no printed ${measure} for ${group} in ${year}`);
  return found;
}
/** A printed whole-dollar cell, as cents. */
export const amount = (year: Year, group: GroupId | 'total', measure: string): Cents => {
  const value = parseCents(printed(year, group, measure).text);
  if (value === null) throw new Error(`Minnesota: ${measure} for ${group} in ${year} holds no amount`);
  return value;
};
/** "$120 million" as cents. */
export function aboutMillions(year: Year, measure: string): Cents {
  const m = /^\$(\d+) million$/.exec(printed(year, 'total', measure).text);
  if (!m) throw new Error(`Minnesota: ${measure} in ${year} is not a round amount in millions`);
  return Number(m[1]) * 100_000_000;
}

// ---- Showing amounts: the reports print whole dollars ----
/** Whole dollars, as the reports print them. */
export function dollars(cents: Cents): string {
  if (cents % 100 !== 0) throw new Error(`Minnesota's reports print whole dollars, not ${cents} cents`);
  return filedUsd(String(cents / 100));
}
/** A part as dollars and cents of each $100: "$49.44". */
export function perHundred(part: Cents, whole: Cents): string {
  const micro = ratioMicro(part, whole);
  if (micro === null) throw new Error('No whole to divide by');
  return `$${formatPercentMicro(micro, 2).replace('%', '')}`;
}
export function share(part: Cents, whole: Cents): string {
  const micro = ratioMicro(part, whole);
  if (micro === null || micro < 0) throw new Error('A share is a part of a whole above zero');
  return formatPercentMicro(micro, 1);
}
/** "$710 million", "$1.30 billion": an amount in round words, for a sentence that says "about". */
export function inWords(cents: Cents): string {
  const millions = Math.round(cents / 100_000_000);
  return millions < 1000 ? `$${millions} million` : `$${(cents / 100_000_000_000).toFixed(2)} billion`;
}

// ---- The two reports ----
const data = getDataset();
const [first, second] = [earlierReportViewFor(data, 'MN'), reportViewFor(data, 'MN')];
if (first.year !== '2023' || second.filing.reportingYear !== '2024') throw new Error('Minnesota: the page about two years was written for 2023 and 2024');
/** The day each report carries: the first in its title, the second on its cover and its letter (pages 1 and 3). */
export const REPORTS: Readonly<Record<Year, { filing: Filing; path: string; dated: string }>> = {
  '2023': { filing: first.filing, path: first.years.find((y) => y.year === '2023')!.path, dated: '25 November 2024' },
  '2024': { filing: second.filing, path: second.years.find((y) => y.year === '2024')!.path, dated: '27 February 2026' },
};
if (!first.filing.formRevision.endsWith('November 25, 2024') || second.filing.formRevision !== '340B Covered Entity Report, 2025') throw new Error('Minnesota: a report was replaced; read its date again');
/** The report on a year's data, opened at a page: the source line of a table or a quotation. */
export const pageOf = (year: Year, page: number): Source & { date: string } => ({ href: pdfHref(REPORTS[year].filing, page), label: `${year} data report, page ${page}`, date: REPORTS[year].dated });
/** The days the two PDFs were saved, the earlier first: "11 and 16 November 2026". */
const saved = [first.filing.retrievedAt, second.filing.retrievedAt].sort().map(formatDate) as [string, string];
const monthOf = (day: string): string => day.slice(day.indexOf(' '));
export const readOn = saved[0] === saved[1] ? saved[0] : `${monthOf(saved[0]) === monthOf(saved[1]) ? saved[0].split(' ')[0] : saved[0]} and ${saved[1]}`;

// ---- The entities the reports name ----
export type Scope = 'dispensed' | 'both';
const SCOPES: Readonly<Record<string, Scope>> = { 'Dispensed Only': 'dispensed', 'Administered & Dispensed': 'both' };
export interface Cellular { cents: Cents; page: number }
export interface Named {
  entity: Entity;
  id: string;
  name: string;
  type: string;
  city: string;
  /** What the first report says the entity's figure covers. Null when that report does not name it; the second report has no such column. */
  scope: Scope | null;
  figures: Readonly<Record<Year, Cellular | null>>;
  /** The entity's row on the page of the later report that names it. */
  href: string;
  named: 'both' | Year;
}
const cellOf = (row: { netCents: Cents | null; net: { page: number } } | undefined): Cellular | null => {
  if (!row) return null;
  if (row.netCents === null) throw new Error('Minnesota: a named entity has no figure');
  return { cents: row.netCents, page: row.net.page };
};
const byId = new Map<string, Named>();
for (const entity of new Set([...first.entities, ...second.entities].map((e) => e.entity))) {
  const [a, b] = [first.entities.find((e) => e.entity === entity), second.entities.find((e) => e.entity === entity)];
  const scope = a ? SCOPES[a.scope.answerAsFiled] : null;
  if (scope === undefined) throw new Error(`Minnesota: unknown scope “${a!.scope.answerAsFiled}”`);
  byId.set(entity.entityId, {
    entity, id: entity.entityId, name: b?.name ?? a!.name, type: entity.entityTypeAsFiled, city: entity.cityAsFiled, scope,
    figures: { '2023': cellOf(a), '2024': cellOf(b) },
    href: `${REPORTS[b ? '2024' : '2023'].path}#${entityAnchor(entity)}`,
    named: a && b ? 'both' : a ? '2023' : '2024',
  });
}
/** Every entity named in either report, A to Z. */
export const NAMED: readonly Named[] = [...byId.values()].sort((x, y) => x.name.localeCompare(y.name, 'en') || x.type.localeCompare(y.type, 'en'));
export const inBoth = NAMED.filter((n) => n.named === 'both');
export const onlyIn = (year: Year): Named[] => NAMED.filter((n) => n.named === year);
export const listed = (year: Year): Named[] => NAMED.filter((n) => n.figures[year] !== null);
export const total = (list: readonly Named[], year: Year): Cents => sumCents(list.map((n) => { const c = n.figures[year]; if (!c) throw new Error(`${n.id} is not named for ${year}`); return c.cents; }));
export const change = (list: readonly Named[]): Cents => total(list, '2024') - total(list, '2023');
export const smallest = (year: Year): Named => listed(year).reduce((a, b) => (b.figures[year]!.cents < a.figures[year]!.cents ? b : a));
/** Named in both, the largest change up first. */
export const byChange = [...inBoth].sort((a, b) => change([b]) - change([a]));

/** The state's own totals of the rows of its 2024 list (its Table 6.2), before anything is added for missing payments. */
const totalsRow = (id: string) => {
  const found = second.totals.find((t) => t.group.id === id);
  if (!found || found.netCents === null) throw new Error(`Minnesota: no ${id} row in the 2024 report`);
  return { cents: found.netCents, page: found.net.page };
};
export const unadjusted2024 = totalsRow('total_unadjusted');
export const namedPrinted2024 = totalsRow('top_unadjusted');

// ---- What the page says of the state ----
/** Payments less the costs the report takes off, worked out here. */
export const paidLessCosts = (year: Year, group: GroupId | 'total'): Cents => amount(year, group, 'payments') - amount(year, group, 'drug_cost') - amount(year, group, 'running_costs');
export const groupsAdded = (year: Year, measure: string): Cents => sumCents(GROUPS.map((g) => amount(year, g.id, measure)));
/** 2024 by the rule of the 2023 report: nothing added for missing payments, and the entities' own inside costs not taken off (about, since that cost is printed in round millions). */
export const on2023Rule = unadjusted2024.cents + aboutMillions('2024', 'inside_costs_about');

/** Our sums less the printed ones: payments less costs in each year and with the missing payments, the five kinds in each year, and the entities named for 2024. */
export const sumGaps: readonly Cents[] = [
  paidLessCosts('2023', 'total') - amount('2023', 'total', 'net'),
  paidLessCosts('2024', 'total') - unadjusted2024.cents,
  paidLessCosts('2024', 'total') + amount('2024', 'total', 'missing_payments') - amount('2024', 'total', 'net'),
  groupsAdded('2023', 'net') - amount('2023', 'total', 'net'),
  groupsAdded('2024', 'net') - amount('2024', 'total', 'net'),
  total(listed('2024'), '2024') - namedPrinted2024.cents,
];
if (sumGaps.some((g) => Math.abs(g) > 100)) throw new Error('Minnesota: a sum differs from the printed one by more than a dollar, and the page says it does not');

// ---- The download ----
interface Line { level: string; name: string; type: string; city: string; year: Year; drugs: string; cells: Record<string, string>; page: string }
const plain = (cents: Cents): string => String(cents / 100);
const DRUGS: Record<Scope, string> = { dispensed: 'pharmacy drugs only', both: 'pharmacy and clinic drugs' };
const measures = ['payments', 'drug_cost', 'running_costs', 'missing_payments', 'net'] as const;
const lines: readonly Line[] = [
  ...NAMED.flatMap((n) => YEARS.flatMap((year): Line[] => {
    const c = n.figures[year];
    return c ? [{ level: 'entity', name: n.name, type: n.type, city: n.city, year, drugs: year === '2023' && n.scope ? DRUGS[n.scope] : '', cells: { net: plain(c.cents) }, page: pdfHref(REPORTS[year].filing, c.page) }] : [];
  })),
  ...[...GROUPS, { id: 'total', label: 'Minnesota' } as const].flatMap((g) => YEARS.map((year): Line => ({
    level: g.id === 'total' ? 'state' : 'group', name: g.label, type: '', city: '', year, drugs: '',
    cells: Object.fromEntries(measures.map((m) => [m, year === '2023' && m === 'missing_payments' ? '' : plain(amount(year, g.id, m))])),
    page: pdfHref(REPORTS[year].filing, printed(year, g.id, 'net').page),
  }))),
];
export const CSV_COLUMNS: ReadonlyArray<{ key: string; holds: string; value: (l: Line) => string }> = [
  { key: 'level', holds: 'entity: a hospital or clinic the report names. group: one of its five kinds. state: all of them.', value: (l) => l.level },
  { key: 'name', holds: "The name, as printed. An entity named twice has the later report's spelling. The groups have our plainer names.", value: (l) => l.name },
  { key: 'type_as_printed', holds: 'The kind of entity, in the words of the report. Entities only.', value: (l) => l.type },
  { key: 'city_as_printed', holds: 'The city beside the name. Entities only.', value: (l) => l.city },
  { key: 'data_year', holds: 'The year the money was received, 2023 or 2024.', value: (l) => l.year },
  { key: 'drugs_counted', holds: 'What the first report says an entity counted. Empty for 2024, which has no such column.', value: (l) => l.drugs },
  { key: 'payments', holds: 'Payments received for 340B drugs, in dollars. Empty for entities, because neither report prints it.', value: (l) => l.cells['payments'] ?? '' },
  { key: 'drug_cost', holds: 'What the drugs cost. Empty for entities.', value: (l) => l.cells['drug_cost'] ?? '' },
  { key: 'running_costs', holds: 'Contract pharmacies and other outside costs. For 2024 also costs inside the entity. Empty for entities.', value: (l) => l.cells['running_costs'] ?? '' },
  { key: 'missing_payments', holds: 'Payments the entities estimated were missing, which the state added for 2024. Empty for 2023.', value: (l) => l.cells['missing_payments'] ?? '' },
  { key: 'net_340b_revenue', holds: 'Net 340B revenue as printed. For entities nothing is added for missing payments.', value: (l) => l.cells['net'] ?? '' },
  { key: 'report_page', holds: "The page of the state's PDF the row was read from.", value: (l) => l.page },
];
export const csvRows = lines.length;
export const twoYearsCsv = (): string => toCsv(CSV_COLUMNS.map((c) => c.key), lines.map((l) => CSV_COLUMNS.map((c) => c.value(l))));
