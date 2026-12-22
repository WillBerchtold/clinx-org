/**
 * What Indiana's first yearly 340B report shows for 2025, and what the law has each hospital send in that the
 * report does not carry. The report prints totals for groups of hospitals and for the state (its tables are in
 * forms.ts); every sum and share below is worked out from those cells when the site is built.
 *
 * Two things here are a reader's work and not a sum: which items of the law each column answers (LAW_ITEMS), and
 * what other states make public about the use of savings (USES_ELSEWHERE). A test holds the first to the
 * report's columns, so a column that answers no item, or an item that names no column, is an error.
 */
import { formatDate, getDataset, groupedTotalsViewFor, pdfHref, type GroupedCell, type GroupedTotalsView } from './data';
import { centsToDecimal, toCsv } from './drug-groups';
import type { Source } from './kit';
import { formatPercentMicro, ratioMicro, usdRounded, type Cents } from './money';

export const INDIANA_CSV = '/data/indiana-340b-report-2025.csv';

let held: GroupedTotalsView | undefined;
export const indiana = (): GroupedTotalsView => (held ??= groupedTotalsViewFor(getDataset(), 'IN'));

/** One cell of the report: the table's schedule, the group's id and the column's id. */
export function cellOf(schedule: string, group: string, column: string): GroupedCell {
  const found = indiana().tables.find((t) => t.spec.schedule === schedule)?.rows.find((r) => r.row.id === group)?.cells[column];
  if (!found) throw new Error(`Indiana: no cell ${schedule} ${group}_${column}`);
  return found;
}
/** A figure the report gives in a sentence. */
export function sentenceOf(line: string): GroupedCell {
  const found = indiana().sentences.find((s) => s.figure.line === line);
  if (!found) throw new Error(`Indiana: no sentence figure ${line}`);
  return found.cell;
}
/** One of the report's own sentences. */
export const noteOf = (line: string): { text: string; page: number } => {
  const found = indiana().notes.get(line);
  if (!found) throw new Error(`Indiana: no sentence ${line}`);
  return { text: found.labelAsFiled, page: found.page };
};

/** A share as the page prints it ("71.6%") and as a number. */
export function share(part: number, whole: number): { shown: string; value: number } {
  const micro = ratioMicro(part, whole);
  if (micro === null) throw new Error('Indiana: a share of nothing');
  return { shown: formatPercentMicro(micro), value: micro / 10_000 };
}
export const billions = (cents: Cents): string => {
  const r = usdRounded(cents);
  return `${r.figure} ${r.unit}`;
};
export const pdf = (page: number): string => pdfHref(indiana().filing, page);
/** The report as a table's source: the page or pages its figures stand on. The link opens the first. */
export const pageSource = (page: number, last = page): Source => ({ href: pdf(page), label: `Indiana report, ${last > page ? `pages ${page} to ${last}` : `page ${page}`}`, date: formatDate(indiana().filing.retrievedAt) });

// ---- The money ----

export interface GroupMoney {
  id: string;
  label: string;
  reports: number;
  cost: Cents;
  paid: Cents;
  /** Payments less drug cost. */
  left: Cents;
}
/** The report's groups: by federal designation (Tables 2 and 4) and by ownership (Tables 1 and 3). */
export function groupMoney(by: 'designation' | 'ownership'): GroupMoney[] {
  const [money, payers] = by === 'designation' ? ['table_2', 'table_4'] : ['table_1', 'table_3'];
  const table = indiana().tables.find((t) => t.spec.schedule === money)!;
  return table.rows
    .map(({ row }) => {
      const [cost, paid] = [cellOf(money!, row.id, 'acquisition_cost').value, cellOf(payers!, row.id, 'payments_all_payers').value];
      return { id: row.id, label: row.meaning, reports: cellOf(money!, row.id, 'reports').value, cost, paid, left: paid - cost };
    });
}
export const state = (): GroupMoney => groupMoney('ownership').at(-1)!;

/** What is left when the report's other printed 340B costs come off as well, taking the larger of its two amounts for contract pharmacies. */
export function afterPrintedCosts(): Cents {
  const pharmacies = Math.max(sentenceOf('contract_pharmacy_payments').value, pharmacyColumns());
  return state().left - pharmacies - cellOf('table_1', 'total', 'management_fees').value - cellOf('table_1', 'total', 'other_admin').value;
}
export const PAYERS = [
  { id: 'commercial', label: 'Commercial insurance' },
  { id: 'medicare', label: 'Medicare' },
  { id: 'medicaid', label: 'Medicaid' },
  { id: 'uninsured', label: 'Uninsured, as the state groups it' },
] as const;
/** The four contract pharmacy cells of Table 1's state row, added. */
export const pharmacyColumns = (): Cents => PAYERS.reduce((sum, p) => sum + cellOf('table_1', 'total', `contract_pharmacy_${p.id}`).value, 0);

export interface PayerRow {
  id: string;
  label: string;
  paid: Cents;
  claims: number;
  /** Payments over claims, in cents, rounded half up. */
  each: Cents;
}
export const payerRows = (): PayerRow[] =>
  PAYERS.map((p) => {
    const [paid, claims] = [cellOf('table_3', 'total', `payments_${p.id}`).value, cellOf('table_5', 'total', `claims_${p.id}`).value];
    return { ...p, paid, claims, each: Math.floor((2 * paid + claims) / (2 * claims)) };
  });

// ---- The large systems' row ----

export interface SystemRow {
  id: string;
  label: string;
  unit: 'usd' | 'count';
  large: number;
  whole: number;
}
/** Payments in the large systems' row of Table 1.5, over the four payers. */
export const largePayments = (): Cents => PAYERS.reduce((sum, p) => sum + cellOf('table_1_5', 'lrg_np', `payments_${p.id}`).value, 0);
export function systemRows(): SystemRow[] {
  const from = (id: string, label: string, unit: 'usd' | 'count'): SystemRow => ({ id, label, unit, large: cellOf('table_1_5', 'lrg_np', id).value, whole: cellOf('table_1', 'total', id).value });
  const care = (id: string, label: string, unit: 'usd' | 'count'): SystemRow => ({ id, label, unit, large: cellOf('table_7_5', 'lrg_np', id).value, whole: cellOf('table_7', 'total', id).value });
  return [
    from('reports', 'Reports', 'count'),
    { id: 'payments', label: 'Payments for 340B drugs', unit: 'usd', large: largePayments(), whole: state().paid },
    from('acquisition_cost', 'What the drugs cost', 'usd'),
    from('operating_costs', 'Total operating costs', 'usd'),
    care('charity_care_costs', 'Charity care costs', 'usd'),
    care('sliding_fee_patients', 'Patients on a sliding fee', 'count'),
  ];
}
/**
 * The large systems' share of payments with every payment to a government-owned hospital taken out of their row.
 * Their own share is above it: government-owned hospitals had more in Medicaid payments than the row holds, so the row cannot hold all of their money.
 */
export const shareFloor = () => share(largePayments() - cellOf('table_3', 'gov', 'payments_all_payers').value, state().paid);
export const systemsCount = (): number => indiana().tables.find((t) => t.spec.schedule === 'table_1_5')!.second!.value;

// ---- The law's list beside the report ----

export type Shown = 'yes' | 'part' | 'no';
export interface LawItem {
  /** The item's number in IC 16-40-6-3(a). */
  item: number;
  asks: string;
  shown: Shown;
  /** The report's columns that answer it. */
  columns: readonly string[];
  /** What the public report holds, or says, about it. */
  says: string;
  /** The page of the report to open. */
  page: number;
}
/** Items 2 to 14 of the law's list. Item 1 is who the hospital is, which the law keeps confidential with the rest of a filing. */
export const LAW_ITEMS: readonly LawItem[] = [
  { item: 2, asks: 'What its 340B drugs cost', shown: 'yes', columns: ['acquisition_cost'], says: 'Totals by group', page: 7 },
  { item: 3, asks: 'What it was paid for them', shown: 'yes', columns: ['payments_commercial', 'payments_medicaid', 'payments_medicare', 'payments_uninsured', 'payments_all_payers'], says: 'Totals by group and payer', page: 8 },
  { item: 4, asks: 'What it paid contract pharmacies', shown: 'yes', columns: ['contract_pharmacy_commercial', 'contract_pharmacy_medicaid', 'contract_pharmacy_medicare', 'contract_pharmacy_uninsured'], says: 'Two totals, which differ', page: 7 },
  { item: 5, asks: 'How many claims it had for them', shown: 'yes', columns: ['claims_commercial', 'claims_medicaid', 'claims_medicare', 'claims_uninsured', 'claims_all_payers'], says: 'Totals by group and payer', page: 9 },
  { item: 6, asks: 'How it uses any savings, with the amount used for charity care, community benefits or similar care', shown: 'no', columns: [], says: 'It says that its tables leave this out', page: 12 },
  { item: 7, asks: 'What it paid others to manage the program', shown: 'yes', columns: ['management_fees'], says: 'Totals by group', page: 7 },
  { item: 8, asks: 'What else it paid to run the program', shown: 'yes', columns: ['other_admin'], says: 'Totals by group', page: 7 },
  { item: 9, asks: 'How many of the drugs it was paid for', shown: 'yes', columns: ['prescriptions'], says: 'Totals by group', page: 7 },
  { item: 10, asks: 'What share of its claims were for 340B drugs', shown: 'no', columns: [], says: 'It says that its tables leave this out', page: 12 },
  { item: 11, asks: 'The number and percentage of its low-income patients served by a sliding fee', shown: 'part', columns: ['sliding_fee_patients'], says: 'The number. It says the filings had no one reliable basis for a percentage', page: 11 },
  { item: 12, asks: 'Its total operating costs', shown: 'yes', columns: ['operating_costs'], says: 'Totals by group', page: 7 },
  { item: 13, asks: 'Its total charity care costs', shown: 'yes', columns: ['charity_care_costs'], says: 'Totals by group', page: 11 },
  { item: 14, asks: 'A copy of its financial assistance policy', shown: 'no', columns: [], says: 'It says that its tables leave this out', page: 12 },
];
export const SHOWN_LABEL: Readonly<Record<Shown, string>> = { yes: 'Yes', part: 'In part', no: 'No' };
export const itemsThat = (shown: Shown): LawItem[] => LAW_ITEMS.filter((i) => i.shown === shown);

/** The other states with a public report, and what each makes public about the use of savings. `asks`: whether the state's law asks for it. */
export const USES_ELSEWHERE: ReadonlyArray<{ code: string; asks: boolean; sees: string; href: string }> = [
  { code: 'ID', asks: true, sees: 'An amount for each kind of use, all filers added together. Idaho keeps the filings confidential too.', href: '/scorecard/id/#savings' },
  { code: 'ME', asks: true, sees: "Each hospital's own description, inside the state's report.", href: '/scorecard/me/' },
  { code: 'OH', asks: true, sees: "Each filer's workbook, with an accounting or a narrative.", href: '/scorecard/oh/accounting/' },
  { code: 'RI', asks: true, sees: "Each filer's report, with a schedule for the programs its savings support.", href: '/scorecard/ri/' },
  { code: 'VT', asks: true, sees: "Each hospital's own description, posted beside its figures.", href: '/scorecard/vt/' },
  { code: 'MN', asks: false, sees: 'Nothing on uses. Its law does not ask.', href: '/scorecard/mn/' },
];

// ---- Every figure ----

/** What each column of the report holds, in plain words. The heading as printed stays on the row. */
export const COLUMN_NAMES: Readonly<Record<string, string>> = {
  reports: 'Reports',
  acquisition_cost: 'What the drugs cost',
  payments_commercial: 'Payments, commercial insurance',
  payments_medicaid: 'Payments, Medicaid',
  payments_medicare: 'Payments, Medicare',
  payments_uninsured: 'Payments, uninsured',
  payments_all_payers: 'Payments, all payers',
  contract_pharmacy_commercial: 'Paid to contract pharmacies, commercial insurance',
  contract_pharmacy_medicaid: 'Paid to contract pharmacies, Medicaid',
  contract_pharmacy_medicare: 'Paid to contract pharmacies, Medicare',
  contract_pharmacy_uninsured: 'Paid to contract pharmacies, uninsured',
  contract_pharmacy_payments: 'Paid to contract pharmacies',
  management_fees: 'Paid to others to manage the program',
  other_admin: 'Other costs of running the program',
  prescriptions: 'Paid prescriptions',
  operating_costs: 'Total operating costs',
  claims_commercial: 'Claims, commercial insurance',
  claims_medicaid: 'Claims, Medicaid',
  claims_medicare: 'Claims, Medicare',
  claims_uninsured: 'Claims, uninsured',
  claims_all_payers: 'Claims, all payers',
  charity_care_costs: 'Charity care costs',
  sliding_fee_patients: 'Low-income patients on a sliding fee',
};
export interface PrintedFigure {
  /** "Table 1.5", or "In the text" for a figure in a sentence. */
  table: string;
  title: string;
  group: string;
  groupAsPrinted: string;
  measure: string;
  headingAsPrinted: string;
  cell: GroupedCell;
}
/** Every figure the report prints in a table or in the sentences of its findings, in the order printed. */
export function printedFigures(): PrintedFigure[] {
  const view = indiana();
  const name = (id: string): string => {
    const found = COLUMN_NAMES[id];
    if (!found) throw new Error(`Indiana: the column ${id} has no plain name`);
    return found;
  };
  return [
    ...view.sentences.map(({ figure, cell }) => ({ table: 'In the text', title: '', group: 'Whole state', groupAsPrinted: '', measure: name(figure.line), headingAsPrinted: figure.label, cell })),
    ...view.tables.flatMap((t) =>
      t.rows.flatMap((r) => [
        ...t.spec.columns.map((c) => ({ table: t.spec.number, title: t.spec.heading, group: r.row.meaning, groupAsPrinted: r.row.label, measure: name(c.id), headingAsPrinted: c.heading, cell: r.cells[c.id]! })),
        ...(t.spec.second?.row === r.row.id && t.second ? [{ table: t.spec.number, title: t.spec.heading, group: r.row.meaning, groupAsPrinted: r.row.label, measure: t.spec.second.what, headingAsPrinted: t.spec.second.heading, cell: t.second }] : []),
      ]),
    ),
  ];
}

export const CSV_COLUMNS: ReadonlyArray<{ key: string; holds: string; value: (f: PrintedFigure) => string }> = [
  { key: 'table', holds: "The table's number in the report, or “In the text”.", value: (f) => f.table },
  { key: 'table_title', holds: "The table's title as printed. Empty for a figure from the text.", value: (f) => f.title },
  { key: 'page', holds: 'The page of the PDF.', value: (f) => String(f.cell.row.page) },
  { key: 'group', holds: 'The group of hospitals, in plain words.', value: (f) => f.group },
  { key: 'group_as_printed', holds: "The row's label as printed.", value: (f) => f.groupAsPrinted },
  { key: 'measure', holds: 'What the figure is, in plain words.', value: (f) => f.measure },
  { key: 'heading_as_printed', holds: "The column's heading as printed, or the words beside a figure in a sentence.", value: (f) => f.headingAsPrinted },
  { key: 'as_printed', holds: 'The figure as printed.', value: (f) => f.cell.printed },
  { key: 'value', holds: 'The same figure as a plain number.', value: (f) => (f.cell.row.unit === 'usd' ? centsToDecimal(f.cell.value) : String(f.cell.value)) },
  { key: 'unit', holds: 'usd for dollars, count for a number of things.', value: (f) => f.cell.row.unit },
];
export const indianaCsv = (): string => toCsv(CSV_COLUMNS.map((c) => c.key), printedFigures().map((f) => CSV_COLUMNS.map((c) => c.value(f))));
