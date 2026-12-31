import { parseCsv } from './csv';
import { filingSlug } from '../../worker/mcp/pages.js';
import { anyFormSpec, drugListsFormSpec, entityType as toEntityType, formSpec, groupedTotalsFormSpec, recordKind as toRecordKind, reportFormSpec, totalsFormSpec, type DrugListSpec, type DrugListsFormSpec, type DrugReportFigure, type DrugScheduleSpec, type EarlierGrouping, type EarlierPayer, type EarlierReportSpec, type EntityType, type FormSpec, type GroupedRow, type GroupedSentence, type GroupedTableSpec, type GroupedTotalsFormSpec, type RecordKind, type ReportFormSpec, type ReportGroup, type RowKey, type RowKind, type SubmissionRow, type TotalsFigure, type TotalsFormSpec, type TotalsRow, type TotalsTableSpec, type WorkbookFormSpec, workbookFormSpec, workbookSchedules } from './forms';
import { amountScale, claimsSortValue, largestBy, type AmountScale, type ClaimsStatus } from './drugs';
import { centsToDecimal, foldName, groupDrugRows, toCsv, type DrugGroup } from './drug-groups';
import { fdaNameFor, fdaTitle, getFdaNames, type FdaName, type FdaNames, type FdaSource } from './fda-names';
import { filedDrugShown } from './filed-drug-display';
import { groupDigits, parseCents, parseMicro, ratioMicro, sumCents, type Cents, type Micro } from './money';

export type { EntityType } from './forms';

/**
 * Loads the dataset copied into src/data/dataset by scripts/sync-data.mjs.
 *
 * Small numbers: a form's drug schedule (Rhode Island's Schedule G) is loaded into its own list, `drugRows`,
 * never into `lineItems`, so no other page can show a claim count by mistake. In `drugRows` a count of 1 to 5
 * is never held: the dataset leaves it out (METHODS section 9) and a row that still carries one stops the
 * build. Schedule I signer details are not in the data. For Rhode Island's form Schedules A, D and E are
 * loaded as rows (and G as drug rows); for
 * Vermont's form every printed row of the page is loaded (it has no claim counts); for Minnesota's
 * form the two tables and the page notes; for Idaho's form every printed cell of the statewide report
 * and its page notes (its claim counts are statewide totals in the amount column, never a drug row's);
 * for Indiana's form every cell of the report's tables, the figures in its sentences and its page notes.
 * Which rows a filing's form allows is set in forms.ts; a row outside the list stops the build. A
 * record's kind and its form's layout decide which view reads it: buildViews reads filings,
 * buildReportViews a state's report with a row for each entity, buildTotalsViews a state's report of
 * statewide totals only, buildGroupedTotalsViews a state's report of totals by group of filers.
 */

/** The two kinds of filer whose own filings carry the three measures. */
export type FilerType = 'health_center' | 'hospital';

export interface Entity {
  entityId: string;
  state: string;
  entityType: EntityType;
  nameAsFiled: string;
  opaisIdsAsFiled: string;
  /** Minnesota: the entity's type as the report prints it; blank otherwise. */
  entityTypeAsFiled: string;
  /** Minnesota: the entity's city as the report prints it; blank otherwise. */
  cityAsFiled: string;
  slug: string;
  path: string;
  /** Ohio: HRSA's name for the entity, from HRSA's list of the day in `hrsaListDate`. The workbook itself prints a 340B ID and no name. Blank otherwise. */
  hrsaName: string;
  /** Ohio: the 340B ID the way HRSA spells it, whose first letters say what kind of entity it is. */
  hrsaIdSpelling: string;
  hrsaListDate: string;
  hrsaMatch: string;
}

export interface Filing {
  filingId: string;
  entityId: string;
  state: string;
  reportingYear: string;
  formRevision: string;
  reportingBasisAsFiled: string;
  recertificationDateAsFiled: string;
  sourceUrl: string;
  retrievedAt: string;
  pdfSha256: string;
  pageCount: number;
  scanned: boolean;
  /** The form the filing was made on; it decides how its rows are read (see forms.ts). */
  form: string;
  /** Status the page prints ('draft' for Vermont); blank when the form prints none. */
  statusAsFiled: string;
  statusNoticeAsFiled: string;
  periodAsFiled: string;
  submissionAsFiled: string;
  /** The state web page that lists the document, when there is one. */
  coverPageUrl: string;
  /** An entity's own filing, a row a state printed about an entity, or a state's totals (see forms.ts). */
  recordKind: RecordKind;
  /** The file's own name at the state, and its size in bytes (the column in the dataset is named for PDFs). */
  sourceFile: string;
  pdfBytes: number;
  /** Ohio: the other entities a workbook that names several 340B IDs is the filing of, as entity ids. */
  otherEntityIds: string[];
  /** The address part and the address of a filer's own page: the same rule the assistants server uses (worker/mcp/pages.js). */
  slug: string;
  path: string;
}

export type Unit = 'usd' | 'percent' | 'count' | 'none';

export interface LineItem {
  filingId: string;
  /** Rhode Island: the schedule letter. Vermont: a key the dataset assigned (the page prints none). */
  schedule: string;
  line: string;
  rowKind: 'detail' | 'below_threshold' | 'total';
  labelAsFiled: string;
  nameAsFiled: string;
  normalizedVendor: string;
  category: string;
  descriptionAsFiled: string;
  /** Maine's drug lists: the drug's NDC as printed, with its leading zeros; blank on every other row. */
  ndcAsFiled: string;
  amountAsFiled: string;
  /** Whole cents for a dollar amount; null for a percentage, a cell with no figure (N/A, N/R) or text. */
  amountCents: Cents | null;
  /** A figure printed as words and letters ("$812.9M") or a note cell, exactly as printed; blank otherwise. */
  answerAsFiled: string;
  unit: Unit;
  page: number;
  note: string;
  /** A prescription count as the workbook stores it (Ohio), or words in its place; blank when withheld or on any other form. */
  claimsAsFiled: string;
  /** Why the figure is not given: fewer_than_6, beside_small or reveals_small; blank when it is. */
  claimsWithheld: string;
  /** Ohio: the workbook cell the row was read from. */
  sourceCell: string;
  verification: string;
}

/** One row of a drug schedule. A claim count that is left out has `claims` null and says so in `claimsStatus`. */
export interface DrugRow {
  filingId: string;
  schedule: string;
  line: string;
  rowKind: 'detail' | 'below_threshold' | 'total';
  /** The printed total's label, or the label of the "under $5,000" row; blank on a drug row. */
  labelAsFiled: string;
  /** The drug's name as filed; blank on 2 rows, where the NDC column holds the drug's description. */
  nameAsFiled: string;
  /** The NDC column as filed, punctuation kept. */
  ndcAsFiled: string;
  amountAsFiled: string;
  amountCents: Cents;
  /** The count as filed (digits and commas); blank when the count is left out. */
  claimsAsFiled: string;
  /** A count of 0 or 6 or more; null when the count is left out. Never 1 to 5. */
  claims: number | null;
  claimsStatus: ClaimsStatus;
  page: number;
  note: string;
}

export interface Measure {
  filingId: string;
  measure: string;
  formula: string;
  value: string;
}

export interface Discrepancy {
  filingId: string;
  rule: string;
  basis: 'form' | 'comparison';
  description: string;
  expected: string;
  filed: string;
  difference: string;
  unit: Unit;
  note: string;
}

export interface Attachment {
  filingId: string;
  firstPage: number;
  lastPage: number;
  kind: string;
  titleAsFiled: string;
  note: string;
  /** For a separate document the state lists beside the filing (Vermont's narrative); blank otherwise. */
  documentFile: string;
  documentUrl: string;
  documentCoverPageUrl: string;
  documentSha256: string;
  documentBytes: number | null;
  /** The data file that holds the pages line by line ("drug_lists.csv"); blank when they are not copied. */
  transcribedIn: string;
}

/** One printed line of the drug lists a filer added to its form (drug_lists.csv). Detail behind a schedule: never added to its totals. */
export interface DrugListLine {
  filingId: string;
  /** Which list: "walgreens" or "wellpartner". */
  list: string;
  line: number;
  rowKind: 'drug' | 'ndc' | 'total';
  labelAsFiled: string;
  drugNameAsFiled: string;
  /** Blank on the line that prints no figure. */
  amountAsFiled: string;
  amountCents: Cents | null;
  claimsAsFiled: string;
  claims: number | null;
  claimsStatus: ClaimsStatus;
  page: number;
}

/** A filled sheet of a workbook beside the one its filing is read from (other_sheets.csv). */
export interface OtherSheet {
  filingId: string;
  sheetNumber: number;
  name: string;
  kind: 'words' | 'income_and_expenses' | 'template_copy';
  relation: 'adds_words' | 'restates_figures' | 'part_of_filed_sheet' | 'other_340b_id';
  note: string;
}

/** A filled cell of a sheet that holds words (other_sheet_cells.csv). */
export interface OtherSheetWords {
  filingId: string;
  sheetNumber: number;
  label: string;
  text: string;
  cell: string;
}

export interface Dataset {
  version: string;
  commit: string;
  /** SHA-256 of each copied file, from SOURCE.json. */
  hashes: Record<string, string>;
  /** Size in bytes of each copied file, as the text is held (the files are UTF-8). */
  sizes: Record<string, number>;
  entities: Entity[];
  filings: Filing[];
  lineItems: LineItem[];
  /** Rows of each form's drug schedule (Rhode Island: Schedule G), apart from `lineItems`. */
  drugRows: DrugRow[];
  measures: Measure[];
  discrepancies: Discrepancy[];
  attachments: Attachment[];
  drugListLines: DrugListLine[];
  otherSheets: OtherSheet[];
  /** The cells of the sheets that hold words only, in the order of the sheet. */
  otherSheetWords: OtherSheetWords[];
  /** Every row in line_items.csv, all schedules. */
  rowCount: number;
  verificationCounts: Record<string, number>;
  /** Date of the latest retrieval, ISO `YYYY-MM-DD`. */
  dataDate: string;
  methodsMarkdown: string;
  dictionaryMarkdown: string;
  downloads: string[];
}

export interface RawDataset {
  /** File name (no folder) to text. */
  files: Record<string, string>;
}

function need(files: Record<string, string>, name: string): string {
  const text = files[name];
  if (text === undefined) throw new Error(`Dataset file missing: ${name}`);
  return text;
}

function slugFor(entityId: string, state: string): string {
  const prefix = `${state.toLowerCase()}-`;
  return entityId.startsWith(prefix) ? entityId.slice(prefix.length) : entityId;
}

function toUnit(text: string, what: string): Unit {
  if (text !== 'usd' && text !== 'percent' && text !== 'count' && text !== 'none') throw new Error(`${what}: unknown unit "${text}"`);
  return text;
}

function toPage(text: string, what: string): number {
  const n = Number(text);
  if (!Number.isInteger(n) || n < 1) throw new Error(`${what}: bad page "${text}"`);
  return n;
}

/** Reads one row of a drug schedule. A row it cannot read stops the build, naming the filing and the line. */
function readDrugRow(r: Record<string, string>, spec: DrugScheduleSpec, pageCount: number): DrugRow {
  const filingId = r['filing_id']!;
  const where = `${filingId} ${spec.scheduleName} line ${r['line']}`;
  const rowKind = r['row_kind'];
  if (rowKind !== 'detail' && rowKind !== 'below_threshold' && rowKind !== 'total') throw new Error(`${where}: unknown row kind "${rowKind}"`);
  if (r['unit'] !== 'usd') throw new Error(`${where}: the amount is not in dollars`);
  if (rowKind === 'below_threshold' && r['line'] !== spec.belowThresholdLine) throw new Error(`${where}: a below-threshold row on line "${r['line']}", expected "${spec.belowThresholdLine}"`);
  if (rowKind === 'total' && r['line'] !== spec.totalLine) throw new Error(`${where}: a total row on line "${r['line']}", expected "${spec.totalLine}"`);

  const amountAsFiled = r['amount_as_filed']!;
  let amountCents: Cents | null;
  try {
    amountCents = parseCents(amountAsFiled);
  } catch {
    throw new Error(`${where}: the amount "${amountAsFiled}" cannot be read`);
  }
  if (amountCents === null) throw new Error(`${where}: the amount is blank or not a figure`);
  if (amountCents < 0) throw new Error(`${where}: a negative amount "${amountAsFiled}"; the page has no way to draw it`);
  if (r['amount'] !== undefined && r['amount'] !== '' && parseCents(r['amount']!) !== amountCents) throw new Error(`${where}: "amount" differs from "amount_as_filed"`);

  const page = toPage(r['page']!, where);
  if (page > pageCount) throw new Error(`${where}: page ${page} is beyond the ${pageCount} pages of the filing`);

  // The claims cell. The dataset leaves out a count of 1 to 5 and marks the row; a count that is still there stops the build.
  const withheld = r['claims_withheld']!;
  const claimsAsFiled = r['claims_as_filed']!;
  const claimsText = r['claims']!;
  let claimsStatus: ClaimsStatus;
  let claims: number | null;
  if (withheld === 'fewer_than_6' || withheld === 'beside_small') {
    if (rowKind !== 'detail') throw new Error(`${where}: a ${rowKind} row cannot have its claim count left out`);
    if (claimsAsFiled !== '' || claimsText !== '') throw new Error(`${where}: the claim count is marked ${withheld} but a number is there`);
    claimsStatus = withheld;
    claims = null;
  } else if (withheld === '') {
    if (!/^\d{1,3}(,\d{3})*$|^\d+$/.test(claimsAsFiled)) throw new Error(`${where}: the claim count "${claimsAsFiled}" cannot be read`);
    claims = Number(claimsAsFiled.replaceAll(',', ''));
    if (String(claims) !== claimsText) throw new Error(`${where}: "claims" differs from "claims_as_filed"`);
    if (claims >= 1 && claims <= 5) throw new Error(`${where}: carries a claim count of 1 to 5; the dataset should have left it out (METHODS section 9)`);
    claimsStatus = 'count';
  } else {
    throw new Error(`${where}: unknown claims_withheld "${withheld}"`);
  }

  return {
    filingId,
    schedule: r['schedule']!,
    line: r['line']!,
    rowKind,
    labelAsFiled: r['label_as_filed']!,
    nameAsFiled: r['name_as_filed']!,
    ndcAsFiled: r['ndc_as_filed']!,
    amountAsFiled,
    amountCents,
    claimsAsFiled,
    claims,
    claimsStatus,
    page,
    note: r['note']!,
  };
}

function readDrugListLine(r: Record<string, string>, pageCount: number): DrugListLine {
  const where = `${r['filing_id']} list ${r['list']} line ${r['line']}`;
  const rowKind = r['row_kind'];
  if (rowKind !== 'drug' && rowKind !== 'ndc' && rowKind !== 'total') throw new Error(`${where}: unknown row kind "${rowKind}"`);
  if (r['unit'] !== 'usd') throw new Error(`${where}: the amount is not in dollars`);
  const page = toPage(r['page']!, where);
  if (!(page <= pageCount)) throw new Error(`${where}: page ${page} is beyond the pages of the filing`);
  const withheld = r['claims_withheld']!;
  const claimsAsFiled = r['claims_as_filed']!;
  let claimsStatus: ClaimsStatus = 'count';
  let claims: number | null = null;
  if (withheld === 'fewer_than_6' || withheld === 'beside_small') {
    if (claimsAsFiled !== '' || r['claims'] !== '') throw new Error(`${where}: the claim count is marked ${withheld} but a number is there`);
    claimsStatus = withheld;
  } else if (withheld !== '') {
    throw new Error(`${where}: unknown claims_withheld "${withheld}"`);
  } else if (claimsAsFiled !== '') {
    claims = Number(claimsAsFiled.replaceAll(',', ''));
    if (String(claims) !== r['claims']) throw new Error(`${where}: "claims" differs from "claims_as_filed"`);
    if (claims >= 1 && claims <= 5) throw new Error(`${where}: carries a claim count of 1 to 5; the dataset should have left it out (METHODS section 9)`);
  }
  return {
    filingId: r['filing_id']!,
    list: r['list']!,
    line: Number(r['line']),
    rowKind,
    labelAsFiled: r['label_as_filed']!,
    drugNameAsFiled: r['drug_name_as_filed']!,
    amountAsFiled: r['amount_as_filed']!,
    amountCents: parseCents(r['amount']!),
    claimsAsFiled,
    claims,
    claimsStatus,
    page,
  };
}

export function buildDataset(raw: RawDataset): Dataset {
  const files = raw.files;
  const source = JSON.parse(need(files, 'SOURCE.json')) as {
    dataset_version: string;
    dataset_commit: string;
    files: Record<string, string>;
  };

  const entities: Entity[] = parseCsv(need(files, 'entities.csv')).map((r) => {
    const entityType = toEntityType(r['entity_type']!);
    const state = r['state']!;
    const entityId = r['entity_id']!;
    const slug = slugFor(entityId, state);
    return {
      entityId,
      state,
      entityType,
      nameAsFiled: r['name_as_filed']!,
      opaisIdsAsFiled: r['opais_ids_as_filed']!,
      entityTypeAsFiled: r['entity_type_as_filed']!,
      cityAsFiled: r['city_as_filed']!,
      slug,
      path: `/scorecard/${state.toLowerCase()}/${slug}/`,
      hrsaName: r['hrsa_name']!,
      hrsaIdSpelling: r['hrsa_id_spelling']!,
      hrsaListDate: r['hrsa_list_date']!,
      hrsaMatch: r['hrsa_match']!,
    };
  });

  const filings: Filing[] = parseCsv(need(files, 'filings.csv')).map((r) => {
    const filingId = r['filing_id']!;
    const slug = filingSlug({ filing_id: filingId, state: r['state']!, reporting_year: r['reporting_year']! });
    return {
    filingId,
    entityId: r['entity_id']!,
    state: r['state']!,
    reportingYear: r['reporting_year']!,
    formRevision: r['form_revision']!,
    reportingBasisAsFiled: r['reporting_basis_as_filed']!,
    recertificationDateAsFiled: r['recertification_date_as_filed']!,
    sourceUrl: r['source_url']!,
    retrievedAt: r['retrieved_at']!,
    pdfSha256: r['pdf_sha256']!,
    pageCount: toPage(r['page_count']!, r['filing_id']!),
    scanned: r['scanned'] === 'true',
    form: anyFormSpec(r['form']!).id,
    statusAsFiled: r['status_as_filed']!,
    statusNoticeAsFiled: r['status_notice_as_filed']!,
    periodAsFiled: r['period_as_filed']!,
    submissionAsFiled: r['submission_as_filed']!,
    coverPageUrl: r['cover_page_url']!,
    recordKind: toRecordKind(r['record_kind']!),
    sourceFile: r['source_file']!,
    pdfBytes: Number(r['pdf_bytes']),
    otherEntityIds: r['other_entity_ids']!.split(';').map((id) => id.trim()).filter((id) => id !== ''),
    slug,
    path: `/scorecard/${r['state']!.toLowerCase()}/${slug}/`,
  };
  });
  const specByFiling = new Map(filings.map((f) => [f.filingId, anyFormSpec(f.form)]));
  const entityById = new Map(entities.map((e) => [e.entityId, e]));
  for (const f of filings) {
    const spec = anyFormSpec(f.form);
    const entity = entityById.get(f.entityId);
    if (!entity) throw new Error(`Filing without entity: ${f.filingId}`);
    if (!spec.recordKinds.includes(f.recordKind)) throw new Error(`${f.filingId}: the form ${spec.id} does not allow a record of kind "${f.recordKind}"`);
    if (f.recordKind === 'state_report_totals' && entity.entityType !== 'state_total') throw new Error(`${f.filingId}: the totals record belongs to an entity of type "${entity.entityType}", expected state_total`);
    if (f.recordKind !== 'state_report_totals' && entity.entityType === 'state_total') throw new Error(`${f.filingId}: only a totals record may belong to the state_total entity`);
    if (f.recordKind === 'state_report_row') {
      const report = reportFormSpec(f.form);
      if (entity.entityTypeAsFiled === '' || entity.cityAsFiled === '') throw new Error(`${f.filingId}: the printed type or city is blank`);
      if (report.typeFor(entity.entityTypeAsFiled) !== entity.entityType) throw new Error(`${f.filingId}: the entity type "${entity.entityType}" does not follow the printed type "${entity.entityTypeAsFiled}"`);
    }
  }
  const measureOwners = parseCsv(need(files, 'measures.csv')).map((r) => r['filing_id']!);
  const kindById = new Map(filings.map((f) => [f.filingId, f.recordKind]));
  for (const id of measureOwners) {
    if (kindById.get(id) !== 'filing') throw new Error(`${id}: a measure belongs to a record that is not an entity's own filing`);
  }

  const allRows = parseCsv(need(files, 'line_items.csv'));
  const verificationCounts: Record<string, number> = {};
  for (const r of allRows) verificationCounts[r['verification']!] = (verificationCounts[r['verification']!] ?? 0) + 1;

  const lineItems: LineItem[] = [];
  const drugRows: DrugRow[] = [];
  const pageCountOf = new Map(filings.map((f) => [f.filingId, f.pageCount]));
  for (const r of allRows) {
    const schedule = r['schedule']!;
    const spec = specByFiling.get(r['filing_id']!);
    if (!spec) throw new Error(`Row without a filing: ${r['filing_id']}`);
    const drugSchedule = 'drugSchedule' in spec ? spec.drugSchedule : undefined;
    if (drugSchedule && schedule === drugSchedule.schedule) {
      drugRows.push(readDrugRow(r, drugSchedule, pageCountOf.get(r['filing_id']!)!));
      continue;
    }
    if (!(spec.layout === 'workbook' ? workbookSchedules(spec).has(schedule) : spec.shownSchedules.includes(schedule))) {
      if (spec.withheldSchedules.includes(schedule)) continue;
      throw new Error(`${r['filing_id']}: schedule "${schedule}" is not on the form ${spec.id}`);
    }
    const unit = toUnit(r['unit']!, `${r['filing_id']} schedule ${schedule}`);
    const rowKind = r['row_kind'];
    if (rowKind !== 'detail' && rowKind !== 'below_threshold' && rowKind !== 'total') throw new Error(`Unknown row kind: ${rowKind}`);
    const amountAsFiled = r['amount_as_filed']!;
    lineItems.push({
      filingId: r['filing_id']!,
      schedule: schedule as LineItem['schedule'],
      line: r['line']!,
      rowKind,
      labelAsFiled: r['label_as_filed']!,
      nameAsFiled: r['name_as_filed']!,
      normalizedVendor: r['normalized_vendor']!,
      category: r['category']!,
      descriptionAsFiled: r['description_as_filed']!,
      ndcAsFiled: r['ndc_as_filed']!,
      amountAsFiled,
      // A workbook stores its figures as floating-point numbers ("602.56000000000006"): they are shown as stored and never turned into cents.
      amountCents: unit === 'usd' && spec.layout !== 'workbook' ? parseCents(amountAsFiled) : null,
      answerAsFiled: r['answer_as_filed']!,
      unit,
      page: toPage(r['page']!, `${r['filing_id']} schedule ${schedule}`),
      note: r['note']!,
      claimsAsFiled: r['claims_as_filed']!,
      claimsWithheld: r['claims_withheld']!,
      sourceCell: r['source_cell']!,
      verification: r['verification']!,
    });
    const last = lineItems[lineItems.length - 1]!;
    // The small-number rule, again, on what the page can print: a whole count of 1 to 5 never gets this far, and a withheld cell holds no figure.
    if (/^\s*[1-5]\s*$/.test(last.claimsAsFiled.replaceAll(',', ''))) throw new Error(`${last.filingId} ${schedule} ${last.line}: carries a count of 1 to 5; the dataset should have left it out (METHODS section 9)`);
    if (last.claimsWithheld !== '' && (last.claimsAsFiled !== '' || (spec.layout === 'workbook' && (unit === 'count' || unit === 'percent') && amountAsFiled !== ''))) throw new Error(`${last.filingId} ${schedule} ${last.line}: marked ${last.claimsWithheld} but still carries a figure`);
  }

  const measures: Measure[] = parseCsv(need(files, 'measures.csv')).map((r) => ({
    filingId: r['filing_id']!,
    measure: r['measure']!,
    formula: r['formula']!,
    value: r['value']!,
  }));

  const discrepancies: Discrepancy[] = parseCsv(need(files, 'discrepancies.csv')).map((r) => {
    const basis = r['basis'];
    if (basis !== 'form' && basis !== 'comparison') throw new Error(`Unknown basis: ${basis}`);
    const rule = r['rule']!;
    const filingId = r['filing_id']!;
    return {
      filingId,
      rule,
      basis,
      description: r['description']!,
      expected: r['expected']!,
      filed: r['filed']!,
      difference: r['difference']!,
      unit: toUnit(r['unit']!, `${filingId} ${rule}`),
      note: r['note']!,
    };
  });

  const attachments: Attachment[] = parseCsv(need(files, 'attachments.csv')).map((r) => ({
    filingId: r['filing_id']!,
    firstPage: toPage(r['first_page']!, 'attachment'),
    lastPage: toPage(r['last_page']!, 'attachment'),
    kind: r['kind']!,
    titleAsFiled: r['title_as_filed']!,
    note: r['note']!,
    documentFile: r['document_file']!,
    documentUrl: r['document_url']!,
    documentCoverPageUrl: r['document_cover_page_url']!,
    documentSha256: r['document_sha256']!,
    documentBytes: r['document_bytes']! === '' ? null : Number(r['document_bytes']),
    transcribedIn: r['transcribed_in']!,
  }));

  const drugListLines: DrugListLine[] = parseCsv(need(files, 'drug_lists.csv')).map((r) => readDrugListLine(r, pageCountOf.get(r['filing_id']!)!));

  const otherSheets: OtherSheet[] = parseCsv(need(files, 'other_sheets.csv')).map((r) => {
    const where = `${r['filing_id']} sheet ${r['sheet_number']}`;
    if (!pageCountOf.has(r['filing_id']!)) throw new Error(`${where}: no such filing`);
    const kind = r['kind'];
    if (kind !== 'words' && kind !== 'income_and_expenses' && kind !== 'template_copy') throw new Error(`${where}: unknown kind "${kind}"`);
    const relation = r['relation'];
    if (relation !== 'adds_words' && relation !== 'restates_figures' && relation !== 'part_of_filed_sheet' && relation !== 'other_340b_id') throw new Error(`${where}: unknown relation "${relation}"`);
    return { filingId: r['filing_id']!, sheetNumber: Number(r['sheet_number']), name: r['sheet_name']!, kind, relation, note: r['note']! };
  });
  const wordSheets = new Set(otherSheets.filter((o) => o.kind === 'words').map((o) => `${o.filingId} ${o.sheetNumber}`));
  const otherSheetWords: OtherSheetWords[] = parseCsv(need(files, 'other_sheet_cells.csv'))
    .filter((r) => wordSheets.has(`${r['filing_id']} ${r['sheet_number']}`))
    .map((r) => ({ filingId: r['filing_id']!, sheetNumber: Number(r['sheet_number']), label: r['label_as_filed']!, text: r['answer_as_filed']!, cell: r['source_cell']! }));

  const dates = filings.map((f) => dayOf(f.retrievedAt)).sort();

  const dataset: Dataset = {
    version: source.dataset_version,
    commit: source.dataset_commit,
    hashes: source.files,
    sizes: Object.fromEntries(Object.entries(files).map(([name, text]) => [name, new TextEncoder().encode(text).length])),
    entities,
    filings,
    lineItems,
    drugRows,
    measures,
    discrepancies,
    attachments,
    drugListLines,
    otherSheets,
    otherSheetWords,
    rowCount: allRows.length,
    verificationCounts,
    dataDate: dates[dates.length - 1]!,
    methodsMarkdown: need(files, 'METHODS.md'),
    dictionaryMarkdown: need(files, 'DATA_DICTIONARY.md'),
    downloads: Object.keys(files).filter((n) => /\.(csv|json)$/.test(n) && n !== 'SOURCE.json').sort(),
  };
  return dataset;
}

// ---------------------------------------------------------------------------
// Loading from the copied files (Vite reads them at build time; nothing runs in the browser).

let cached: Dataset | undefined;

export function getDataset(): Dataset {
  if (cached) return cached;
  const modules = import.meta.glob(['../data/dataset/*.csv', '../data/dataset/*.json', '../data/dataset/*.md'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;
  const files: Record<string, string> = {};
  for (const [path, text] of Object.entries(modules)) files[path.slice(path.lastIndexOf('/') + 1)] = text;
  cached = buildDataset({ files });
  return cached;
}

// ---------------------------------------------------------------------------
// Views: the figures each page shows, computed from the rows (never typed).

export interface FilingView {
  entity: Entity;
  filing: Filing;
  /** The words and rows of this filing's form. */
  spec: FormSpec;
  /** The form's figure rows, in the order it prints them (Rhode Island: Schedule A lines 1 to 6). */
  printedRows: LineItem[];
  grossMarginCents: Cents;
  externalCostCents: Cents;
  /** Millionths; null when the margin is not above zero. */
  shareMicro: Micro | null;
  /** Page of the PDF where the lines used are printed (the first of them). */
  marginPage: number;
  externalPage: number;
  sharePage: number;
  /** What each linked figure's source is, in words (which rows, which page). */
  cite: { margin: string; external: string; share: string };
}

export interface GroupTotals {
  count: number;
  grossMarginCents: Cents;
  externalCostCents: Cents;
  shareMicro: Micro | null;
}

export const GROUP_ORDER: readonly FilerType[] = ['health_center', 'hospital'];
export const GROUP_LABEL: Record<FilerType, string> = { health_center: 'Health centers', hospital: 'Hospitals' };

/** "Hospital filing" or "Hospital report", by the word the filing's form uses. */
export function groupSingular(type: EntityType, spec: FormSpec): string {
  if (type === 'hospital') return `Hospital ${spec.noun}`;
  if (type === 'health_center') return 'Health center';
  throw new Error(`A ${type} has no filing of its own on this site`);
}

export function compareNames(a: string, b: string): number {
  return a.localeCompare(b, 'en', { sensitivity: 'base' }) || (a < b ? -1 : a > b ? 1 : 0);
}

function measureValue(data: Dataset, filingId: string, measure: string): string {
  const m = data.measures.find((x) => x.filingId === filingId && x.measure === measure);
  if (!m) throw new Error(`Measure missing: ${filingId} ${measure}`);
  return m.value;
}

/** The rows of a filing that the form's figure rows name, in printed order. Anything else on that page stops the build. */
function figureRowsOf(data: Dataset, filing: Filing, spec: FormSpec): LineItem[] {
  const own = data.lineItems.filter((r) => r.filingId === filing.filingId);
  const figureSchedules = new Set(spec.figureRows.map((k) => k.schedule));
  const candidates = own.filter((r) => figureSchedules.has(r.schedule) && spec.figureKinds.includes(r.rowKind as 'detail' | 'total'));
  if (candidates.length !== spec.figureRows.length) {
    throw new Error(`${filing.filingId}: the form ${spec.id} has ${spec.figureRows.length} figure rows, the data has ${candidates.length}`);
  }
  return spec.figureRows.map((key) => {
    const found = candidates.filter((r) => r.schedule === key.schedule && r.line === key.line);
    if (found.length !== 1) throw new Error(`${filing.filingId}: expected one row ${key.schedule} ${key.line}, found ${found.length}`);
    const row = found[0]!;
    if (row.rowKind !== key.kind) throw new Error(`${filing.filingId}: row ${key.schedule} ${key.line} is a ${row.rowKind} row, expected ${key.kind}`);
    if (key.label !== undefined && row.labelAsFiled !== key.label) {
      throw new Error(`${filing.filingId}: row ${key.schedule} ${key.line} is labelled "${row.labelAsFiled}", expected "${key.label}"`);
    }
    return row;
  });
}

export function buildViews(data: Dataset): FilingView[] {
  const entityById = new Map(data.entities.map((e) => [e.entityId, e]));
  return data.filings.filter((f) => f.recordKind === 'filing' && anyFormSpec(f.form).layout !== 'workbook').map((filing) => {
    const entity = entityById.get(filing.entityId);
    if (!entity) throw new Error(`Filing without entity: ${filing.filingId}`);
    const spec = formSpec(filing.form);
    const printedRows = figureRowsOf(data, filing, spec);
    const indexOf = (key: RowKey): number => {
      const i = spec.figureRows.findIndex((k) => k.schedule === key.schedule && k.line === key.line);
      if (i < 0) throw new Error(`${spec.id}: ${key.schedule} ${key.line} is not one of the form's figure rows`);
      return i;
    };
    const rowFor = (key: RowKey): LineItem => printedRows[indexOf(key)]!;
    const cents = (key: RowKey): Cents => {
      const row = rowFor(key);
      const v = row.amountCents;
      if (v === null) throw new Error(`${filing.filingId}: ${row.labelAsFiled} (${key.schedule} ${key.line}) has no amount`);
      return v;
    };

    const grossMarginCents = cents(spec.margin.plus) - cents(spec.margin.minus);
    const externalCostCents = sumCents(spec.external.map(cents));
    const shareMicro = ratioMicro(externalCostCents, grossMarginCents);

    // The measures file must agree with the rows it is calculated from.
    const filedMargin = parseCents(measureValue(data, filing.filingId, 'gross_margin'));
    const filedExternal = parseCents(measureValue(data, filing.filingId, 'external_cost'));
    const filedShare = parseMicro(measureValue(data, filing.filingId, 'external_share_of_margin'));
    if (filedMargin !== grossMarginCents) throw new Error(`${filing.filingId}: gross margin differs from measures.csv`);
    if (filedExternal !== externalCostCents) throw new Error(`${filing.filingId}: external cost differs from measures.csv`);
    if (filedShare !== shareMicro) throw new Error(`${filing.filingId}: share differs from measures.csv`);

    const marginKeys = [spec.margin.plus, spec.margin.minus];
    const shareKeys = [...marginKeys, ...spec.external].sort((a, b) => indexOf(a) - indexOf(b));
    const firstPage = (keys: readonly RowKey[]): number => Math.min(...keys.map((k) => rowFor(k).page));
    const marginPage = firstPage(marginKeys);
    const externalPage = firstPage(spec.external);
    const sharePage = firstPage(shareKeys);
    const where = (keys: readonly RowKey[], page: number): string => `${spec.describe(keys)}, page ${page} of the ${spec.noun} PDF`;

    return {
      entity,
      filing,
      spec,
      printedRows,
      grossMarginCents,
      externalCostCents,
      shareMicro,
      marginPage,
      externalPage,
      sharePage,
      cite: {
        margin: where(marginKeys, marginPage),
        external: where(spec.external, externalPage),
        share: where(shareKeys, sharePage),
      },
    };
  });
}

export function viewsInGroup(views: readonly FilingView[], group: FilerType): FilingView[] {
  return views.filter((v) => v.entity.entityType === group).sort((a, b) => compareNames(a.entity.nameAsFiled, b.entity.nameAsFiled));
}

export function groupTotals(views: readonly FilingView[]): GroupTotals {
  const grossMarginCents = sumCents(views.map((v) => v.grossMarginCents));
  const externalCostCents = sumCents(views.map((v) => v.externalCostCents));
  return { count: views.length, grossMarginCents, externalCostCents, shareMicro: ratioMicro(externalCostCents, grossMarginCents) };
}

export function pdfHref(filing: Filing, page: number): string {
  return `${filing.sourceUrl}#page=${page}`;
}

/** `2026-11-11` -> `11 November 2026`. */
/**
 * The calendar day of a date or a timestamp, as `YYYY-MM-DD`. The dataset stamps each retrieval in UTC,
 * and an evening retrieval in the United States falls on the next day in UTC. The site shows the day on
 * the US East Coast, where the work is done, so a page never shows a day that has not started there.
 */
export function dayOf(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T/.test(iso)) return iso.slice(0, 10);
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) throw new Error(`Not a timestamp: ${iso}`);
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at);
  const get = (type: string): string => parts.find((x) => x.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function formatDate(iso: string): string {
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dayOf(iso));
  if (!match) throw new Error(`Not a date: ${iso}`);
  return `${Number(match[3])} ${months[Number(match[2]) - 1]} ${match[1]}`;
}

/** The METHODS.md paragraph on why two filers' shares are not directly comparable (markdown, as written there). */
export function comparabilityParagraph(data: Dataset): string {
  const paragraph = data.methodsMarkdown.split(/\n\s*\n/).find((p) => p.startsWith("**Why two filers' shares are not directly comparable.**"));
  if (!paragraph) throw new Error('METHODS.md: comparability paragraph not found');
  return paragraph.trim();
}

export const CATEGORY_LABEL: Record<string, string> = {
  third_party_administrator: 'Third-party administrator',
  referral_capture: 'Referral capture',
  consulting_audit: 'Consulting and audit',
  other: 'Other',
};

export function findDifferences(data: Dataset, filingId?: string): Discrepancy[] {
  return data.discrepancies.filter((d) => filingId === undefined || d.filingId === filingId);
}

/** The one value every item shares. Pages that quote a notice must not hide a difference between filings, so a mix stops the build. */
export function sharedValue(values: readonly string[], what: string): string {
  const distinct = [...new Set(values)];
  if (distinct.length !== 1) throw new Error(`${what}: expected one value across the filings, found ${distinct.length}`);
  return distinct[0]!;
}

/** First and last retrieval date (ISO `YYYY-MM-DD`) among some filings. */
export function retrievalSpan(views: readonly FilingView[]): { first: string; last: string } {
  const dates = views.map((v) => dayOf(v.filing.retrievedAt)).sort();
  return { first: dates[0]!, last: dates[dates.length - 1]! };
}

/** A measure's formula as the dataset words it (measures.csv). */
export function measureFormula(data: Dataset, filingId: string, measure: string): string {
  const m = data.measures.find((x) => x.filingId === filingId && x.measure === measure);
  if (!m) throw new Error(`Measure missing: ${filingId} ${measure}`);
  return m.formula;
}

/** The "Printed note: " text kept on a row, without the prefix; blank when the row has none. */
export function printedNote(row: Pick<LineItem, 'filingId' | 'schedule' | 'line' | 'note'>): string {
  if (row.note === '') return '';
  const prefix = 'Printed note: ';
  if (!row.note.startsWith(prefix)) throw new Error(`${row.filingId}: note on ${row.schedule} ${row.line} does not start with "${prefix}"`);
  return row.note.slice(prefix.length);
}

/** "14 filings" or "13 reports": a state's count, in the word its form uses. */
export function countPhrase(views: readonly FilingView[]): string {
  const spec = views[0]?.spec;
  if (!spec || views.some((v) => v.spec.id !== spec.id)) throw new Error('A count is given for filings of one form only');
  return `${views.length} ${views.length === 1 ? spec.noun : spec.nounPlural}`;
}

/** A difference's figure with its unit: dollars as they are, a percentage with its sign, a gap in percentage points. */
export function formatFigure(text: string | null, unit: Unit, isDifference = false): string {
  const grouped = groupDigits(text);
  if (unit === 'percent') return isDifference ? `${grouped} percentage points` : `${grouped}%`;
  return grouped;
}

/** Paragraphs of METHODS.md that carry on from the comparability paragraph for another state ("The same holds for ..."). */
export function comparabilityFollowOns(data: Dataset): string[] {
  return data.methodsMarkdown
    .split(/\n\s*\n/)
    .filter((p) => p.startsWith('The same holds for '))
    .map((p) => p.trim());
}

// ---------------------------------------------------------------------------
// A state's own report about the entities it names (Minnesota): one row per entity, one record of totals.
// There is no filing of the entity's own, no cost rows and no measure. Nothing here branches on the state.

/** The two figures a state prints on an entity's row. */
export interface ReportEntityRow {
  entity: Entity;
  filing: Filing;
  /** Name, type and city exactly as the report prints them. */
  name: string;
  typeAsPrinted: string;
  cityAsPrinted: string;
  net: LineItem;
  pct: LineItem;
  /** Whole cents; null for a cell that prints no figure (never read as zero). */
  netCents: Cents | null;
  /** The printed percentage as a plain number string ("12.0"), for sorting; blank when the cell prints no figure. */
  pctValue: string;
  /** Says which column and page a link leads to. */
  cite: { net: string; pct: string };
  /** The same entity's row in the other year's report, when that report names it too. */
  otherYear: OtherYearRow | null;
  /** The anchor of this row on its page. */
  anchor: string;
}

/** Where the same entity is named in the other year's report. */
export interface OtherYearRow {
  year: string;
  /** The address of the other year's page, with the anchor of the row. */
  href: string;
}

/** One year of a state's report, for the switch between years. */
export interface ReportYear {
  year: string;
  path: string;
}

export interface ReportTotalRow {
  group: ReportGroup;
  net: LineItem;
  pct: LineItem;
  netCents: Cents | null;
  cite: { net: string; pct: string };
}

export interface ReportNotes {
  aboveEntityTable: LineItem;
  entityTableTitle: LineItem;
  entityTableSource: LineItem;
  aboveTotalsTable: LineItem;
  totalsTableTitle: LineItem;
  totalsTableSource: LineItem;
}

export interface ReportDifference {
  difference: Discrepancy;
  /** The entity a difference belongs to, as the report prints its name; null for the statewide record. */
  owner: string | null;
}

export interface ReportView {
  state: string;
  spec: ReportFormSpec;
  /** The statewide record's filing: the report PDF, its hash and the date it was retrieved. */
  filing: Filing;
  /** Entity rows, A to Z by name as printed. */
  entities: ReportEntityRow[];
  /** The six rows of the totals table, in the order the report prints them. */
  totals: ReportTotalRow[];
  notes: ReportNotes;
  /** The statewide differences first, then each entity's, A to Z. */
  differences: ReportDifference[];
  /** The entity rows' net revenue added together, in cents. */
  entitySumCents: Cents;
  /** Every year the dataset holds for this state's report, latest first, with this page's own year in it. */
  years: ReportYear[];
}

/** The anchor of an entity's row on a report page. */
export function entityAnchor(entity: Entity): string {
  return `entity-${entity.slug}`;
}

/** The address of a state's report page for one year: the latest year is the state's own address. */
export function reportPath(state: string, year: string, latest: string): string {
  return year === latest ? `/scorecard/${state.toLowerCase()}/` : `/scorecard/${state.toLowerCase()}/${year}/`;
}

function oneRow(rows: readonly LineItem[], schedule: string, line: string, who: string): LineItem {
  const found = rows.filter((r) => r.schedule === schedule && r.line === line);
  if (found.length !== 1) throw new Error(`${who}: expected one row ${schedule} ${line}, found ${found.length}`);
  return found[0]!;
}

export function buildReportViews(data: Dataset): ReportView[] {
  const entityById = new Map(data.entities.map((e) => [e.entityId, e]));
  // The latest year only: a form's earlier year has its own view (buildEarlierReportViews).
  const reportFilings = data.filings.filter((f) => {
    if (f.recordKind === 'filing') return false;
    const spec = anyFormSpec(f.form);
    return spec.layout === 'state-report' && f.reportingYear !== spec.earlier?.year;
  });
  const states = [...new Set(reportFilings.map((f) => f.state))].sort();
  return states.map((state) => {
    const mine = reportFilings.filter((f) => f.state === state);
    const years = reportYears(data, state);
    const spec = reportFormSpec(sharedValue(mine.map((f) => f.form), `${state}: form`));
    const totalsFilings = mine.filter((f) => f.recordKind === 'state_report_totals');
    if (totalsFilings.length !== 1) throw new Error(`${state}: expected one totals record, found ${totalsFilings.length}`);
    const statewide = totalsFilings[0]!;
    const pdfPage = (filing: Filing, page: number): number => {
      if (page > filing.pageCount) throw new Error(`${filing.filingId}: page ${page} is beyond the ${filing.pageCount} pages of the report`);
      return page;
    };

    const entities: ReportEntityRow[] = mine
      .filter((f) => f.recordKind === 'state_report_row')
      .map((filing) => {
        const entity = entityById.get(filing.entityId)!;
        const rows = data.lineItems.filter((r) => r.filingId === filing.filingId);
        const t = spec.entityTable;
        if (rows.length !== 2) throw new Error(`${filing.filingId}: expected two figure rows, found ${rows.length}`);
        const net = oneRow(rows, t.schedule, t.netLine, filing.filingId);
        const pct = oneRow(rows, t.schedule, t.pctLine, filing.filingId);
        if (net.unit !== 'usd' || pct.unit !== 'percent') throw new Error(`${filing.filingId}: a figure has the wrong unit`);
        if (net.descriptionAsFiled !== t.netHeading || pct.descriptionAsFiled !== t.pctHeading) throw new Error(`${filing.filingId}: a column heading is not the one the report prints`);
        if (net.labelAsFiled !== entity.nameAsFiled || pct.labelAsFiled !== entity.nameAsFiled) throw new Error(`${filing.filingId}: the row's label is not the entity's name`);
        if (net.page !== pct.page) throw new Error(`${filing.filingId}: the two figures are on different pages`);
        const page = pdfPage(filing, net.page);
        const pctText = pct.amountAsFiled.trim().replace(/%$/, '');
        return {
          entity,
          filing,
          name: entity.nameAsFiled,
          typeAsPrinted: entity.entityTypeAsFiled,
          cityAsPrinted: entity.cityAsFiled,
          net,
          pct,
          netCents: net.amountCents,
          pctValue: /^\d+(?:\.\d+)?$/.test(pctText) ? pctText : '',
          cite: {
            net: `${t.netHeading} for ${entity.nameAsFiled}, page ${page} of the report PDF`,
            pct: `${t.pctHeading} for ${entity.nameAsFiled}, page ${page} of the report PDF`,
          },
          otherYear: otherYearOf(data, entity, filing.reportingYear, years),
          anchor: entityAnchor(entity),
        };
      })
      .sort((a, b) => compareNames(a.name, b.name));

    const statewideRows = data.lineItems.filter((r) => r.filingId === statewide.filingId);
    const tt = spec.totalsTable;
    const totals: ReportTotalRow[] = tt.groups.map((group) => {
      const net = oneRow(statewideRows, tt.schedule, `${group.id}_${tt.netSuffix}`, statewide.filingId);
      const pct = oneRow(statewideRows, tt.schedule, `${group.id}_${tt.pctSuffix}`, statewide.filingId);
      for (const r of [net, pct]) {
        if (r.rowKind !== group.kind) throw new Error(`${statewide.filingId}: ${r.line} is a ${r.rowKind} row, expected ${group.kind}`);
        if (r.labelAsFiled !== group.label) throw new Error(`${statewide.filingId}: ${r.line} is labelled "${r.labelAsFiled}", expected "${group.label}"`);
      }
      if (net.unit !== 'usd' || pct.unit !== 'percent') throw new Error(`${statewide.filingId}: ${group.id} has a figure with the wrong unit`);
      if (net.descriptionAsFiled !== tt.netHeading || pct.descriptionAsFiled !== tt.pctHeading) throw new Error(`${statewide.filingId}: ${group.id} has a column heading the report does not print`);
      if (net.page !== pct.page) throw new Error(`${statewide.filingId}: ${group.id} is on two pages`);
      const page = pdfPage(statewide, net.page);
      return {
        group,
        net,
        pct,
        netCents: net.amountCents,
        cite: { net: `${group.label}, ${tt.netHeading}, page ${page} of the report PDF`, pct: `${group.label}, ${tt.pctHeading}, page ${page} of the report PDF` },
      };
    });
    if (statewideRows.length !== tt.groups.length * 2 + 6) throw new Error(`${statewide.filingId}: expected ${tt.groups.length * 2 + 6} rows, found ${statewideRows.length}`);

    const n = spec.notes;
    const note = (line: string): LineItem => oneRow(statewideRows, n.schedule, line, statewide.filingId);
    const notes: ReportNotes = {
      aboveEntityTable: note(n.aboveEntityTable),
      entityTableTitle: note(n.entityTableTitle),
      entityTableSource: note(n.entityTableSource),
      aboveTotalsTable: note(n.aboveTotalsTable),
      totalsTableTitle: note(n.totalsTableTitle),
      totalsTableSource: note(n.totalsTableSource),
    };
    for (const r of Object.values(notes)) pdfPage(statewide, r.page);

    // The sums the dataset lists as differences must be the ones this site's own rows give.
    const nets = entities.map((e) => e.netCents);
    const entitySumCents = sumCents(nets.map((c) => c ?? 0));
    const own = data.discrepancies.filter((d) => d.filingId === statewide.filingId);
    const rule = (name: string): Discrepancy | undefined => own.find((d) => d.rule === name);
    const rowsRule = rule('table_6_1.rows=stated_entities');
    if (rowsRule && Number(rowsRule.expected) !== entities.length) throw new Error(`${statewide.filingId}: the listed row count differs from the ${entities.length} rows`);
    const sumRule = rule('table_6_1.sum=table_6_2.top_unadjusted');
    if (sumRule && nets.every((c) => c !== null)) {
      const top = totals.find((t) => t.group.id === 'top_unadjusted')!;
      if (parseCents(sumRule.expected ?? '') !== entitySumCents) throw new Error(`${statewide.filingId}: the listed sum differs from the rows added together`);
      if (parseCents(sumRule.filed ?? '') !== top.netCents) throw new Error(`${statewide.filingId}: the listed printed figure differs from Table 6.2`);
    }

    const ownerOf = (filingId: string): string | null => {
      const filing = data.filings.find((f) => f.filingId === filingId);
      if (!filing) throw new Error(`Difference without a record: ${filingId}`);
      return filing.recordKind === 'state_report_totals' ? null : entityById.get(filing.entityId)!.nameAsFiled;
    };
    const ids = new Set(mine.map((f) => f.filingId));
    const differences: ReportDifference[] = data.discrepancies
      .filter((d) => ids.has(d.filingId))
      .map((difference) => ({ difference, owner: ownerOf(difference.filingId) }))
      .sort((a, b) => (a.owner === null ? 0 : 1) - (b.owner === null ? 0 : 1) || (a.owner !== null && b.owner !== null ? compareNames(a.owner, b.owner) : 0));

    return { state, spec, filing: statewide, entities, totals, notes, differences, entitySumCents, years };
  });
}

/** The years a state's report is held for, latest first. The form says which year is the earlier one. */
function reportYears(data: Dataset, state: string): ReportYear[] {
  const mine = data.filings.filter((f) => f.state === state && f.recordKind === 'state_report_totals' && anyFormSpec(f.form).layout === 'state-report');
  const spec = reportFormSpec(sharedValue(mine.map((f) => f.form), `${state}: form`));
  const latest = [...new Set(mine.map((f) => f.reportingYear))].filter((y) => y !== spec.earlier?.year);
  if (latest.length !== 1) throw new Error(`${state}: expected one latest year, found ${latest.length}`);
  const all = [latest[0]!, ...(spec.earlier && mine.some((f) => f.reportingYear === spec.earlier!.year) ? [spec.earlier.year] : [])];
  return all.map((year) => ({ year, path: reportPath(state, year, latest[0]!) }));
}

/** The same entity's row in the other year, when the other year's report names it (the entity id is the key). */
function otherYearOf(data: Dataset, entity: Entity, thisYear: string, years: readonly ReportYear[]): OtherYearRow | null {
  const other = years.find((y) => y.year !== thisYear);
  if (!other) return null;
  const has = data.filings.some((f) => f.entityId === entity.entityId && f.recordKind === 'state_report_row' && f.reportingYear === other.year);
  return has ? { year: other.year, href: `${other.path}#${entityAnchor(entity)}` } : null;
}

/** The report view of one state; a state without one stops the build. */
export function reportViewFor(data: Dataset, state: string): ReportView {
  const found = buildReportViews(data).find((v) => v.state === state);
  if (!found) throw new Error(`${state}: no state report in the dataset`);
  return found;
}

// ---------------------------------------------------------------------------
// A state's own report that prints statewide totals only (Idaho): one record, no row that names an entity.
// There is no filing of an entity's own and no measure. Nothing here branches on the state.

/** One printed figure with where it is: the row, its value for drawing and what a link to it leads to. */
export interface TotalsCell {
  row: LineItem;
  /** The cell as the report prints it. */
  printed: string;
  /** Whole cents for dollars, the plain number for a count; null for a percentage or a figure printed in words. */
  value: number | null;
  cite: string;
}

export interface TotalsTableRow {
  row: TotalsRow;
  figure: TotalsCell;
  pct: TotalsCell;
}

export interface TotalsTableView {
  spec: TotalsTableSpec;
  rows: TotalsTableRow[];
  /** The printed total row's figure: the scale the table's bars are drawn to. */
  totalValue: number;
  /** The table's detail rows added together, in the unit of `totalValue`. */
  rowsSum: number;
  above: LineItem[];
  below: LineItem[];
  /** The one page of the PDF the table is on. */
  page: number;
}

export interface TotalsSubmissionRow {
  row: SubmissionRow;
  count: TotalsCell;
  pct: TotalsCell | null;
  notes: TotalsCell | null;
}

export interface TotalsView {
  state: string;
  spec: TotalsFormSpec;
  /** The statewide record: the report PDF, its hash and the date it was retrieved. */
  filing: Filing;
  highlights: { figure: TotalsFigure; cell: TotalsCell }[];
  chart: { title: LineItem; figures: { figure: TotalsFigure; cell: TotalsCell }[] };
  submissions: { rows: TotalsSubmissionRow[]; above: LineItem[] };
  /** The count the site's lists give for the state (the submissions the report says it received). */
  count: number;
  payerTables: TotalsTableView[];
  usesTable: TotalsTableView;
  summary: LineItem[];
  closing: LineItem[];
  differences: Discrepancy[];
  /** The first and last page of the PDF a figure or a quoted sentence comes from. */
  pages: { first: number; last: number };
}

/** A printed count ("1,916,995") as a number; anything else stops the build. */
function parseCount(text: string, what: string): number {
  if (!/^(\d{1,3}(,\d{3})+|\d+)$/.test(text.trim())) throw new Error(`${what}: the count "${text}" cannot be read`);
  return Number(text.trim().replaceAll(',', ''));
}

export function buildTotalsViews(data: Dataset): TotalsView[] {
  const records = data.filings.filter((f) => f.recordKind !== 'filing' && anyFormSpec(f.form).layout === 'state-totals');
  const states = [...new Set(records.map((f) => f.state))].sort();
  return states.map((state) => {
    const mine = records.filter((f) => f.state === state);
    if (mine.length !== 1 || mine[0]!.recordKind !== 'state_report_totals') throw new Error(`${state}: expected one statewide record, found ${mine.length}`);
    const filing = mine[0]!;
    const spec = totalsFormSpec(filing.form);
    const who = filing.filingId;
    const rows = data.lineItems.filter((r) => r.filingId === who);
    const used = new Set<LineItem>();
    const take = (schedule: string, line: string): LineItem => {
      const row = oneRow(rows, schedule, line, who);
      if (row.page > filing.pageCount) throw new Error(`${who}: page ${row.page} is beyond the ${filing.pageCount} pages of the report`);
      used.add(row);
      return row;
    };
    const cell = (row: LineItem, label: string, heading: string): TotalsCell => {
      const where = `${who} ${row.schedule} ${row.line}`;
      if (row.labelAsFiled !== label) throw new Error(`${where}: labelled "${row.labelAsFiled}", expected "${label}"`);
      if (row.descriptionAsFiled !== heading) throw new Error(`${where}: under the heading "${row.descriptionAsFiled}", expected "${heading}"`);
      const printed = row.unit === 'none' ? row.answerAsFiled : row.amountAsFiled;
      if (printed === '') throw new Error(`${where}: the cell is blank`);
      let value: number | null = null;
      if (row.unit === 'usd') {
        value = row.amountCents;
        if (value === null || value < 0) throw new Error(`${where}: the amount "${printed}" cannot be drawn`);
      } else if (row.unit === 'count') value = parseCount(printed, where);
      const what = heading === '' ? label : `${label}, ${heading}`;
      return { row, printed, value, cite: `${what}, page ${row.page} of the report PDF` };
    };
    const notes = (lines: readonly string[]): LineItem[] => lines.map((line) => take(spec.notes.schedule, line));
    const lone = (group: { schedule: string; figures: readonly TotalsFigure[] }) => group.figures.map((figure) => ({ figure, cell: cell(take(group.schedule, figure.line), figure.label, '') }));

    const table = (t: TotalsTableSpec): TotalsTableView => {
      const tableRows = t.rows.map((row) => {
        const figure = cell(take(t.schedule, `${row.id}_${t.figureSuffix}`), row.label, t.figureHeading);
        const pct = cell(take(t.schedule, `${row.id}_${t.pctSuffix}`), row.label, t.pctHeading);
        for (const c of [figure, pct]) if (c.row.rowKind !== row.kind) throw new Error(`${who}: ${c.row.schedule} ${c.row.line} is a ${c.row.rowKind} row, expected ${row.kind}`);
        if (figure.row.unit !== t.figureUnit || pct.row.unit !== 'percent') throw new Error(`${who}: ${t.schedule} ${row.id} has a figure with the wrong unit`);
        if (figure.row.page !== pct.row.page) throw new Error(`${who}: ${t.schedule} ${row.id} is on two pages`);
        return { row, figure, pct };
      });
      const totals = tableRows.filter((r) => r.row.kind === 'total');
      if (totals.length !== 1 || tableRows[tableRows.length - 1] !== totals[0]) throw new Error(`${who}: ${t.schedule} must end with its one total row`);
      const totalValue = totals[0]!.figure.value!;
      const details = tableRows.filter((r) => r.row.kind !== 'total').map((r) => r.figure.value!);
      if (totalValue <= 0 || details.some((v) => v > totalValue)) throw new Error(`${who}: ${t.schedule} has a row above its total, so its bars cannot share one scale`);
      const pagesOf = new Set(tableRows.map((r) => r.figure.row.page));
      if (pagesOf.size !== 1) throw new Error(`${who}: ${t.schedule} is on more than one page`);
      return { spec: t, rows: tableRows, totalValue, rowsSum: sumCents(details), above: notes(t.above), below: notes(t.below), page: [...pagesOf][0]! };
    };

    const s = spec.submissions;
    const submissions = {
      rows: s.rows.map((row) => ({
        row,
        count: cell(take(s.schedule, row.countLine), row.label, s.countHeading),
        pct: row.pctLine ? cell(take(s.schedule, row.pctLine), row.label, s.countHeading) : null,
        notes: row.notesLine ? cell(take(s.schedule, row.notesLine), row.label, s.notesHeading) : null,
      })),
      above: notes(s.above),
    };
    for (const r of submissions.rows) {
      if (r.count.row.unit !== 'count' || (r.pct && r.pct.row.unit !== 'percent') || (r.notes && r.notes.row.unit !== 'none')) throw new Error(`${who}: ${s.schedule}, "${r.row.label}" has a cell with the wrong unit`);
    }

    const highlights = lone(spec.highlights);
    const chart = { title: take(spec.notes.schedule, spec.chart.title), figures: lone(spec.chart) };
    if (chart.figures.some((f) => f.cell.row.unit !== 'usd')) throw new Error(`${who}: the chart has a label that is not in dollars`);
    const payerTables = spec.payerTables.map(table);
    const usesTable = table(spec.usesTable);
    const summary = notes(spec.notes.summary);
    const closing = notes(spec.notes.closing);
    const countRow = oneRow(rows, spec.countOf.schedule, spec.countOf.line, who);
    const count = parseCount(countRow.amountAsFiled, `${who} ${countRow.schedule} ${countRow.line}`);

    // Every row of the record is drawn, or named in the form as kept but not drawn. A row this page does not know stops the build.
    const drawn = [...used];
    for (const line of spec.notes.notDrawn) used.add(oneRow(rows, spec.notes.schedule, line, who));
    const stray = rows.filter((r) => !used.has(r));
    if (stray.length > 0) throw new Error(`${who}: ${stray.length} row(s) the page does not know, the first is ${stray[0]!.schedule} ${stray[0]!.line}`);

    // The sums the dataset lists as differences must be the ones this site's own rows give.
    const differences = data.discrepancies.filter((d) => d.filingId === who);
    for (const t of [...payerTables, usesTable]) {
      const listed = differences.find((d) => d.rule === `${t.spec.schedule}.rows=total`);
      const read = (text: string): number | null => (t.spec.figureUnit === 'usd' ? parseCents(text) : Number(text));
      if (t.rowsSum !== t.totalValue) {
        if (!listed) throw new Error(`${who}: the rows of ${t.spec.schedule} do not add up to its total, and the dataset lists no difference`);
        if (read(listed.expected) !== t.rowsSum || read(listed.filed) !== t.totalValue) throw new Error(`${who}: the listed sum of ${t.spec.schedule} differs from the rows added together`);
      } else if (listed) throw new Error(`${who}: the dataset lists a difference for ${t.spec.schedule}, but its rows add up to its total`);
    }

    const pagesUsed = drawn.map((r) => r.page).sort((a, b) => a - b);
    return { state, spec, filing, highlights, chart, submissions, count, payerTables, usesTable, summary, closing, differences, pages: { first: pagesUsed[0]!, last: pagesUsed[pagesUsed.length - 1]! } };
  });
}

/** The statewide-totals view of one state; a state without one stops the build. */
export function totalsViewFor(data: Dataset, state: string): TotalsView {
  const found = buildTotalsViews(data).find((v) => v.state === state);
  if (!found) throw new Error(`${state}: no report of statewide totals in the dataset`);
  return found;
}

// ---------------------------------------------------------------------------
// A state's own report that prints totals for groups of filers and for the state (Indiana): one record, no row
// that names a filer. Nothing here branches on the state: the tables, their rows and their columns are in forms.ts.

/** One printed figure of a table of grouped totals. */
export interface GroupedCell {
  row: LineItem;
  /** The cell as the report prints it. */
  printed: string;
  /** Whole cents for dollars, the plain number for a count. */
  value: number;
}

export interface GroupedTableView {
  spec: GroupedTableSpec;
  rows: { row: GroupedRow; cells: Readonly<Record<string, GroupedCell>> }[];
  /** The second figure printed inside a cell, when the table has one. */
  second: GroupedCell | null;
}

export interface GroupedTotalsView {
  state: string;
  spec: GroupedTotalsFormSpec;
  filing: Filing;
  tables: GroupedTableView[];
  /** The figures the report gives in sentences, by line. */
  sentences: { figure: GroupedSentence; cell: GroupedCell }[];
  /** The report's own sentences, by line (`note_1`). */
  notes: ReadonlyMap<string, LineItem>;
  count: number;
  differences: Discrepancy[];
  /** The first and last page of the PDF a figure or a quoted sentence comes from. */
  pages: { first: number; last: number };
}

export function buildGroupedTotalsViews(data: Dataset): GroupedTotalsView[] {
  const records = data.filings.filter((f) => f.recordKind !== 'filing' && anyFormSpec(f.form).layout === 'state-grouped-totals');
  const states = [...new Set(records.map((f) => f.state))].sort();
  return states.map((state) => {
    const mine = records.filter((f) => f.state === state);
    if (mine.length !== 1 || mine[0]!.recordKind !== 'state_report_totals') throw new Error(`${state}: expected one statewide record, found ${mine.length}`);
    const filing = mine[0]!;
    const spec = groupedTotalsFormSpec(filing.form);
    const who = filing.filingId;
    const rows = data.lineItems.filter((r) => r.filingId === who);
    const used = new Set<LineItem>();
    const take = (schedule: string, line: string): LineItem => {
      const row = oneRow(rows, schedule, line, who);
      if (row.page > filing.pageCount) throw new Error(`${who}: page ${row.page} is beyond the ${filing.pageCount} pages of the report`);
      used.add(row);
      return row;
    };
    const cell = (row: LineItem, label: string, heading: string, unit: 'usd' | 'count', kind: RowKind): GroupedCell => {
      const where = `${who} ${row.schedule} ${row.line}`;
      if (row.labelAsFiled !== label) throw new Error(`${where}: labelled "${row.labelAsFiled}", expected "${label}"`);
      if (row.descriptionAsFiled !== heading) throw new Error(`${where}: under the heading "${row.descriptionAsFiled}", expected "${heading}"`);
      if (row.unit !== unit) throw new Error(`${where}: the unit is ${row.unit}, expected ${unit}`);
      if (row.rowKind !== kind) throw new Error(`${where}: a ${row.rowKind} row, expected ${kind}`);
      const value = unit === 'usd' ? row.amountCents : parseCount(row.amountAsFiled, where);
      if (value === null || value < 0) throw new Error(`${where}: the figure "${row.amountAsFiled}" cannot be read`);
      return { row, printed: row.amountAsFiled, value };
    };

    const tables = spec.tables.map((t): GroupedTableView => {
      const tableRows = t.rows.map((row) => {
        const cells = Object.fromEntries(t.columns.map((c) => [c.id, cell(take(t.schedule, `${row.id}_${c.id}`), row.label, c.heading, c.unit, row.kind)]));
        for (const c of Object.values(cells)) if (c.row.page !== t.page) throw new Error(`${who}: ${t.schedule} ${c.row.line} is on page ${c.row.page}, expected page ${t.page}`);
        return { row, cells };
      });
      const total = tableRows[tableRows.length - 1]!;
      if (total.row.kind !== 'total' || tableRows.filter((r) => r.row.kind === 'total').length !== 1) throw new Error(`${who}: ${t.schedule} must end with its one total row`);
      // The report's rows add up to its total row in every column, and its payer columns to its Total column.
      for (const c of t.columns) {
        const added = tableRows.slice(0, -1).reduce((sum, r) => sum + r.cells[c.id]!.value, 0);
        if (added !== total.cells[c.id]!.value) throw new Error(`${who}: the rows of ${t.schedule} do not add up to its total in the column ${c.id}`);
      }
      if (t.adds) {
        for (const r of tableRows) {
          if (t.adds.of.reduce((sum, id) => sum + r.cells[id]!.value, 0) !== r.cells[t.adds.to]!.value) throw new Error(`${who}: the payers of ${t.schedule}, row ${r.row.label}, do not add up to its Total`);
        }
      }
      let second: GroupedCell | null = null;
      if (t.second) {
        const on = tableRows.find((r) => r.row.id === t.second!.row)!.row;
        second = cell(take(t.schedule, t.second.line), on.label, t.second.heading, 'count', on.kind);
      }
      return { spec: t, rows: tableRows, second };
    });

    const valueOf = (keys: readonly (readonly [string, string])[]): number =>
      keys.reduce((sum, [schedule, line]) => {
        const row = oneRow(rows, schedule, line, who);
        return sum + (row.unit === 'usd' ? row.amountCents! : parseCount(row.amountAsFiled, `${who} ${schedule} ${line}`));
      }, 0);
    const sentences = spec.sentences.figures.map((figure) => {
      const c = cell(take(spec.sentences.schedule, figure.line), figure.label, '', figure.unit, 'detail');
      if (figure.repeats.length > 0 && valueOf(figure.repeats) !== c.value) throw new Error(`${who}: the sentence figure ${figure.line} differs from the table it repeats, and the form does not say so`);
      return { figure, cell: c };
    });
    const notes = new Map(Array.from({ length: spec.notes.count }, (_, i) => [`note_${i + 1}`, take(spec.notes.schedule, `note_${i + 1}`)] as const));
    const count = valueOf([[spec.countOf.schedule, spec.countOf.line]]);

    const stray = rows.filter((r) => !used.has(r));
    if (stray.length > 0) throw new Error(`${who}: ${stray.length} row(s) the page does not know, the first is ${stray[0]!.schedule} ${stray[0]!.line}`);

    // Every difference the dataset lists is worked out again here from the cells the form names for it.
    const differences = data.discrepancies.filter((d) => d.filingId === who);
    if (differences.length !== spec.comparisons.length) throw new Error(`${who}: the dataset lists ${differences.length} difference(s), and the form knows ${spec.comparisons.length}`);
    for (const d of differences) {
      const c = spec.comparisons.find((x) => x.rule === d.rule);
      if (!c) throw new Error(`${who}: the dataset lists a difference the form does not know, ${d.rule}`);
      const read = (text: string): number | null => (d.unit === 'usd' ? parseCents(text) : Number(text));
      if (read(d.expected) !== valueOf(c.expected) || read(d.filed) !== valueOf(c.filed)) throw new Error(`${who}: the listed difference ${d.rule} is not what the report's rows give`);
    }

    const pages = [...used].map((r) => r.page).sort((a, b) => a - b);
    return { state, spec, filing, tables, sentences, notes, count, differences, pages: { first: pages[0]!, last: pages[pages.length - 1]! } };
  });
}

/** The view of one state's report of totals by group; a state without one stops the build. */
export function groupedTotalsViewFor(data: Dataset, state: string): GroupedTotalsView {
  const found = buildGroupedTotalsViews(data).find((v) => v.state === state);
  if (!found) throw new Error(`${state}: no report of totals by group in the dataset`);
  return found;
}

// ---------------------------------------------------------------------------
// A state's page for an earlier year (Minnesota's 2023 data): the same kind of record as the latest
// year's, with other columns and other tables. Each year shows only what its own printed document has; no
// figure is carried from one year to the other.

export interface EarlierEntityRow {
  entity: Entity;
  filing: Filing;
  /** The name exactly as this year's document prints it (the entity's own name may be the latest year's). */
  name: string;
  scope: LineItem;
  net: LineItem;
  pct: LineItem;
  programs: LineItem;
  netCents: Cents | null;
  pctValue: string;
  programsValue: string;
  cite: { net: string; pct: string; programs: string };
  /** The same entity's row in the latest year, when that year names it too. */
  otherYear: OtherYearRow | null;
  anchor: string;
}

export interface EarlierGroupingRow {
  grouping: EarlierGrouping;
  /** The grouping's major type as printed; null on the Total row, which prints none. */
  majorType: LineItem | null;
  cells: { payer: EarlierPayer; row: LineItem; cite: string }[];
}

export interface EarlierReportView {
  state: string;
  spec: ReportFormSpec;
  earlier: EarlierReportSpec;
  year: string;
  filing: Filing;
  entities: EarlierEntityRow[];
  groupings: EarlierGroupingRow[];
  notes: Record<Exclude<keyof EarlierReportSpec['notes'], 'schedule'>, LineItem>;
  differences: Discrepancy[];
  years: ReportYear[];
  /** The first and last page of the PDF the figures come from. */
  pages: { first: number; last: number };
}

export function buildEarlierReportViews(data: Dataset): EarlierReportView[] {
  const entityById = new Map(data.entities.map((e) => [e.entityId, e]));
  const out: EarlierReportView[] = [];
  const states = [...new Set(data.filings.filter((f) => f.recordKind !== 'filing' && anyFormSpec(f.form).layout === 'state-report').map((f) => f.state))].sort();
  for (const state of states) {
    const mine = data.filings.filter((f) => f.state === state && f.recordKind !== 'filing' && anyFormSpec(f.form).layout === 'state-report');
    const spec = reportFormSpec(sharedValue(mine.map((f) => f.form), `${state}: form`));
    const e = spec.earlier;
    if (!e) continue;
    const records = mine.filter((f) => f.reportingYear === e.year);
    if (records.length === 0) continue;
    const years = reportYears(data, state);
    const totalsFilings = records.filter((f) => f.recordKind === 'state_report_totals');
    if (totalsFilings.length !== 1) throw new Error(`${state} ${e.year}: expected one totals record, found ${totalsFilings.length}`);
    const statewide = totalsFilings[0]!;
    const pdfPage = (filing: Filing, page: number): number => {
      if (page > filing.pageCount) throw new Error(`${filing.filingId}: page ${page} is beyond the ${filing.pageCount} pages of the PDF`);
      return page;
    };
    const usedPages: number[] = [];

    const t = e.entityTable;
    const entities: EarlierEntityRow[] = records
      .filter((f) => f.recordKind === 'state_report_row')
      .map((filing) => {
        const entity = entityById.get(filing.entityId)!;
        const rows = data.lineItems.filter((r) => r.filingId === filing.filingId);
        if (rows.length !== 4) throw new Error(`${filing.filingId}: expected four figure rows, found ${rows.length}`);
        const scope = oneRow(rows, t.schedule, t.scope.line, filing.filingId);
        const net = oneRow(rows, t.schedule, t.net.line, filing.filingId);
        const pct = oneRow(rows, t.schedule, t.pct.line, filing.filingId);
        const programs = oneRow(rows, t.schedule, t.programs.line, filing.filingId);
        for (const [row, column] of [[scope, t.scope], [net, t.net], [pct, t.pct], [programs, t.programs]] as const) {
          if (row.unit !== column.unit) throw new Error(`${filing.filingId}: ${column.line} has the wrong unit`);
          if (row.descriptionAsFiled !== column.heading) throw new Error(`${filing.filingId}: a column heading is not the one the document prints`);
          if (row.labelAsFiled !== scope.labelAsFiled) throw new Error(`${filing.filingId}: the four figures are not under one name`);
        }
        if (new Set(rows.map((r) => r.page)).size !== 1) throw new Error(`${filing.filingId}: the figures are on different pages`);
        if (scope.answerAsFiled === '') throw new Error(`${filing.filingId}: the scope is blank`);
        const page = pdfPage(filing, net.page);
        usedPages.push(page);
        const number = (row: LineItem): string => {
          const text = row.amountAsFiled.trim().replace(/%$/, '');
          return /^\d+(?:\.\d+)?$/.test(text) ? text : '';
        };
        const name = scope.labelAsFiled;
        return {
          entity,
          filing,
          name,
          scope,
          net,
          pct,
          programs,
          netCents: net.amountCents,
          pctValue: number(pct),
          programsValue: number(programs),
          cite: {
            net: `${t.net.heading} for ${name}, page ${page} of the report PDF`,
            pct: `${t.pct.heading} for ${name}, page ${page} of the report PDF`,
            programs: `${t.programs.heading} for ${name}, page ${page} of the report PDF`,
          },
          otherYear: otherYearOf(data, entity, e.year, years),
          anchor: entityAnchor(entity),
        };
      })
      .sort((a, b) => compareNames(a.name, b.name));

    const statewideRows = data.lineItems.filter((r) => r.filingId === statewide.filingId);
    const tt = e.totalsTable;
    const groupings: EarlierGroupingRow[] = tt.groupings.map((grouping) => {
      const typeRows = statewideRows.filter((r) => r.schedule === tt.schedule && r.line === `${grouping.id}_${tt.majorTypeSuffix}`);
      if (typeRows.length > 1) throw new Error(`${statewide.filingId}: ${grouping.id} has more than one major type`);
      const majorType = typeRows[0] ?? null;
      if ((grouping.kind === 'total') !== (majorType === null)) throw new Error(`${statewide.filingId}: ${grouping.id} should ${grouping.kind === 'total' ? 'not ' : ''}have a major type`);
      if (majorType && (majorType.labelAsFiled !== grouping.label || majorType.descriptionAsFiled !== tt.majorTypeHeading || majorType.answerAsFiled === '')) throw new Error(`${statewide.filingId}: the major type of ${grouping.id} is not as the document prints it`);
      const cells = tt.payers.map((payer) => {
        const row = oneRow(statewideRows, tt.schedule, `${grouping.id}_${payer.id}`, statewide.filingId);
        if (row.unit !== 'usd' || row.amountCents === null) throw new Error(`${statewide.filingId}: ${row.line} is not a dollar figure`);
        if (row.labelAsFiled !== grouping.label) throw new Error(`${statewide.filingId}: ${row.line} is labelled "${row.labelAsFiled}", expected "${grouping.label}"`);
        if (row.descriptionAsFiled !== payer.heading) throw new Error(`${statewide.filingId}: ${row.line} is under the heading "${row.descriptionAsFiled}", expected "${payer.heading}"`);
        if (row.rowKind !== grouping.kind) throw new Error(`${statewide.filingId}: ${row.line} is a ${row.rowKind} row, expected ${grouping.kind}`);
        usedPages.push(pdfPage(statewide, row.page));
        return { payer, row, cite: `${grouping.label}, ${payer.heading}, page ${row.page} of the report PDF` };
      });
      if (majorType) usedPages.push(pdfPage(statewide, majorType.page));
      return { grouping, majorType, cells };
    });
    const noteLines = Object.entries(e.notes).filter(([key]) => key !== 'schedule') as [Exclude<keyof EarlierReportSpec['notes'], 'schedule'>, string][];
    const expected = tt.groupings.length * tt.payers.length + (tt.groupings.length - 1) + noteLines.length;
    if (statewideRows.length !== expected) throw new Error(`${statewide.filingId}: expected ${expected} rows, found ${statewideRows.length}`);

    const notes = {} as EarlierReportView['notes'];
    for (const [key, line] of noteLines) {
      notes[key] = oneRow(statewideRows, e.notes.schedule, line, statewide.filingId);
      usedPages.push(pdfPage(statewide, notes[key].page));
    }

    // The sums the dataset lists must be the ones this site's own rows give.
    const own = data.discrepancies.filter((d) => records.some((r) => r.filingId === d.filingId));
    const rowsRule = own.find((d) => d.rule === `${t.schedule}.rows=stated_entities`);
    if (rowsRule && Number(rowsRule.expected) !== entities.length) throw new Error(`${statewide.filingId}: the listed row count differs from the ${entities.length} rows`);
    const grid = new Map(groupings.map((g) => [g.grouping.id, new Map(g.cells.map((c) => [c.payer.id, c.row.amountCents!]))]));
    for (const d of own.filter((x) => x.rule.startsWith(`${tt.schedule}.column_`))) {
      const payer = d.rule.slice(`${tt.schedule}.column_`.length).replace(/\.rows=total$/, '');
      const sum = sumCents(groupings.filter((g) => g.grouping.kind !== 'total').map((g) => grid.get(g.grouping.id)!.get(payer)!));
      if (parseCents(d.expected) !== sum || parseCents(d.filed) !== grid.get('total')!.get(payer)!) throw new Error(`${statewide.filingId}: the listed sum of ${payer} differs from the rows added together`);
    }

    const pagesSorted = usedPages.sort((a, b) => a - b);
    out.push({ state, spec, earlier: e, year: e.year, filing: statewide, entities, groupings, notes, differences: own, years, pages: { first: pagesSorted[0]!, last: pagesSorted[pagesSorted.length - 1]! } });
  }
  return out;
}

/** The earlier year's view of one state; a state without one stops the build. */
export function earlierReportViewFor(data: Dataset, state: string): EarlierReportView {
  const found = buildEarlierReportViews(data).find((v) => v.state === state);
  if (!found) throw new Error(`${state}: no earlier year in the dataset`);
  return found;
}

// ---------------------------------------------------------------------------
// A state's own document of statewide figures and lists of drugs (Maine): one record, no row that names a
// hospital, and no measure. Nothing here branches on the state.

/** One of the summary's figures: the row, how it is printed and where it is. */
export interface DrugReportFigureCell {
  figure: DrugReportFigure;
  row: LineItem;
  /** The figure exactly as printed ("27", "$409.9M", "60.0%"). */
  printed: string;
  /** The sentence the figure is printed in. */
  sentence: string;
  cite: string;
}

export interface DrugListRow {
  /** The NDC as printed, leading zeros kept. */
  ndc: string;
  /** The drug's description and its therapeutic class, as printed. */
  drug: string;
  drugClass: string;
  cost: LineItem;
  savings: LineItem;
  hospitals: LineItem;
  /** The number of hospitals that named the drug, as a number. */
  hospitalCount: number;
  page: number;
}

export interface DrugListView {
  spec: DrugListSpec;
  /** The title and sub-title printed above the list, and the sentence that gives the share. */
  title: LineItem;
  subtitle: LineItem;
  share: LineItem;
  rows: DrugListRow[];
  /** The first and last page of the PDF the list is printed on. */
  pages: { first: number; last: number };
}

export interface DrugReportView {
  state: string;
  spec: DrugListsFormSpec;
  filing: Filing;
  summaryTitle: LineItem;
  summary: DrugReportFigureCell[];
  lists: DrugListView[];
  /** The hospitals named, in the order the pages print them. */
  hospitals: string[];
  /** The dataset's description of the pages where each hospital describes its programs. */
  descriptions: Attachment;
  /** The count the site's lists give for the state. */
  count: number;
  differences: Discrepancy[];
  pages: { first: number; last: number };
}

/** The hospital names in the attachment's note: the words between "in the order the pages print them: " and the sentence after the list. */
export function hospitalNames(note: string): string[] {
  const start = 'in the order the pages print them: ';
  const from = note.indexOf(start);
  const to = note.indexOf('. The descriptions');
  if (from < 0 || to < from) throw new Error('The attachment note does not list the hospitals the way this site reads it');
  return note.slice(from + start.length, to).split('; ');
}

export function buildDrugReportViews(data: Dataset): DrugReportView[] {
  const records = data.filings.filter((f) => f.recordKind !== 'filing' && anyFormSpec(f.form).layout === 'state-drug-lists');
  const states = [...new Set(records.map((f) => f.state))].sort();
  return states.map((state) => {
    const mine = records.filter((f) => f.state === state);
    if (mine.length !== 1 || mine[0]!.recordKind !== 'state_report_totals') throw new Error(`${state}: expected one statewide record, found ${mine.length}`);
    const filing = mine[0]!;
    const spec = drugListsFormSpec(filing.form);
    const who = filing.filingId;
    const rows = data.lineItems.filter((r) => r.filingId === who);
    const used = new Set<LineItem>();
    const take = (schedule: string, line: string): LineItem => {
      const row = oneRow(rows, schedule, line, who);
      if (row.page > filing.pageCount) throw new Error(`${who}: page ${row.page} is beyond the ${filing.pageCount} pages of the PDF`);
      used.add(row);
      return row;
    };

    const summaryTitle = take(spec.notes.schedule, spec.summary.titleNote);
    const summary: DrugReportFigureCell[] = spec.summary.figures.map((figure) => {
      const row = take(spec.summary.schedule, figure.line);
      const printed = figure.kind === 'text' ? row.answerAsFiled : row.amountAsFiled;
      if (printed === '') throw new Error(`${who}: ${figure.line} is blank`);
      if (figure.kind === 'text' && row.unit !== 'none') throw new Error(`${who}: ${figure.line} should be kept as printed text`);
      if (figure.kind === 'count' && (row.unit !== 'count' || !/^\d+$/.test(printed))) throw new Error(`${who}: ${figure.line} is not a count`);
      if (figure.kind === 'percent' && (row.unit !== 'percent' || !printed.endsWith('%'))) throw new Error(`${who}: ${figure.line} is not a percentage`);
      if (row.labelAsFiled === '') throw new Error(`${who}: the sentence of ${figure.line} is blank`);
      return { figure, row, printed, sentence: row.labelAsFiled, cite: `${figure.caption}, page ${row.page} of the report PDF` };
    });

    const lists: DrugListView[] = spec.lists.map((list) => {
      const listRows = rows.filter((r) => r.schedule === list.schedule);
      const share = take(list.schedule, list.shareLine);
      if (share.unit !== 'percent') throw new Error(`${who}: the share of ${list.schedule} is not a percentage`);
      const ndcs: string[] = [];
      for (const r of listRows) if (r.line !== list.shareLine && !ndcs.includes(r.ndcAsFiled)) ndcs.push(r.ndcAsFiled);
      if (ndcs.length !== list.drugs) throw new Error(`${who}: ${list.schedule} holds ${ndcs.length} drugs, the form says ${list.drugs}`);
      const drugRows: DrugListRow[] = ndcs.map((ndc) => {
        if (!/^\d{11}$/.test(ndc)) throw new Error(`${who}: "${ndc}" is not an eleven-digit NDC`);
        const cost = take(list.schedule, `${ndc}_${list.costSuffix}`);
        const savings = take(list.schedule, `${ndc}_${list.savingsSuffix}`);
        const hospitals = take(list.schedule, `${ndc}_${list.hospitalsSuffix}`);
        if (cost.unit !== 'usd' || savings.unit !== 'usd' || hospitals.unit !== 'count') throw new Error(`${who}: ${ndc} has a figure with the wrong unit`);
        if (cost.labelAsFiled === '' || cost.nameAsFiled === '') throw new Error(`${who}: ${ndc} has no drug or no class`);
        for (const r of [savings, hospitals]) {
          if (r.labelAsFiled !== cost.labelAsFiled || r.nameAsFiled !== cost.nameAsFiled || r.ndcAsFiled !== ndc) throw new Error(`${who}: the three figures of ${ndc} do not name one drug`);
        }
        if (cost.page !== savings.page || cost.page !== hospitals.page) throw new Error(`${who}: ${ndc} is on more than one page`);
        return { ndc, drug: cost.labelAsFiled, drugClass: cost.nameAsFiled, cost, savings, hospitals, hospitalCount: parseCount(hospitals.amountAsFiled, `${who} ${hospitals.line}`), page: cost.page };
      });
      const pages = drugRows.map((r) => r.page).sort((a, b) => a - b);
      return { spec: list, title: take(spec.notes.schedule, list.titleNote), subtitle: take(spec.notes.schedule, list.subtitleNote), share, rows: drugRows, pages: { first: pages[0]!, last: pages[pages.length - 1]! } };
    });

    // Every row of the record is drawn; a row this page does not know stops the build.
    const stray = rows.filter((r) => !used.has(r));
    if (stray.length > 0) throw new Error(`${who}: ${stray.length} row(s) the page does not know, the first is ${stray[0]!.schedule} ${stray[0]!.line}`);

    const countRow = oneRow(rows, spec.countOf.schedule, spec.countOf.line, who);
    const count = parseCount(countRow.amountAsFiled, `${who} ${countRow.schedule} ${countRow.line}`);
    const attachments = data.attachments.filter((a) => a.filingId === who && a.kind === 'narrative');
    if (attachments.length !== 1) throw new Error(`${who}: expected one attachment of hospital descriptions, found ${attachments.length}`);
    const descriptions = attachments[0]!;
    const hospitals = hospitalNames(descriptions.note);
    if (hospitals.length !== count) throw new Error(`${who}: the attachment names ${hospitals.length} hospitals, the summary says ${count}`);
    if (new Set(hospitals).size !== hospitals.length) throw new Error(`${who}: a hospital is named twice`);
    if (descriptions.lastPage > filing.pageCount) throw new Error(`${who}: the descriptions end beyond the PDF`);
    const pages = [...used].map((r) => r.page).sort((a, b) => a - b);
    return { state, spec, filing, summaryTitle, summary, lists, hospitals, descriptions, count, differences: data.discrepancies.filter((d) => d.filingId === who), pages: { first: pages[0]!, last: pages[pages.length - 1]! } };
  });
}

/** The drug-list view of one state; a state without one stops the build. */
export function drugReportViewFor(data: Dataset, state: string): DrugReportView {
  const found = buildDrugReportViews(data).find((v) => v.state === state);
  if (!found) throw new Error(`${state}: no statewide figures with lists of drugs in the dataset`);
  return found;
}

// ---------------------------------------------------------------------------
// The drug pages: one per filing whose form has a drug schedule and at least one row on it.

export interface DrugView {
  entity: Entity;
  filing: Filing;
  spec: FormSpec;
  drug: DrugScheduleSpec;
  /** The drugs, in the order filed. */
  rows: DrugRow[];
  /** The row that adds up the drugs below the form's threshold; null when the filing prints none. */
  below: DrugRow | null;
  /** The printed total. */
  total: DrugRow;
  /** Rows whose count is shown as "fewer than 6". */
  fewerThan6: number;
  /** Rows whose count is marked "not shown". */
  notShown: number;
  /** The five largest amounts, largest first. */
  largest: DrugRow[];
  /** The largest amount on the page, in cents: the bars are drawn to it. */
  maxCents: Cents;
  /** Whole dollars or cents, as the filer printed them. */
  scale: AmountScale;
  /** The first and last PDF page the schedule is printed on. */
  firstPage: number;
  lastPage: number;
  /** Set when the rows name no drug; null for every filing that lists its drugs. */
  noDrugs: NoDrugs | null;
  path: string;
}

/** A schedule whose rows point somewhere else for the drugs, as filed. */
export interface NoDrugs {
  /** What the rows name, without the words that point elsewhere: "Walgreens and Wellpartner". */
  names: string;
  /** The words typed where a drug's code goes, for example "see separate tab". */
  marked: string;
  /** The added pages of the same PDF that hold the filer's drug lists, when the dataset records them. */
  lists: { firstPage: number; lastPage: number } | null;
}

/** The rows name no drug when every one of them says "see ..." where the code of a drug goes. */
export function noDrugsIn(rows: readonly DrugRow[], drug: Pick<DrugScheduleSpec, 'schedule'>, attachments: readonly Attachment[]): NoDrugs | null {
  const marked = rows[0]?.ndcAsFiled.trim() ?? '';
  if (!/^see\s/i.test(marked) || rows.some((r) => r.ndcAsFiled.trim() !== marked)) return null;
  const lists = attachments.find((a) => a.documentUrl === '' && new RegExp(`\\b(Schedule|Tab) ${drug.schedule}\\b`).test(a.titleAsFiled));
  const names = rows.map((r) => r.nameAsFiled.replace(`(${marked})`, '').trim());
  return { names: names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`, marked, lists: lists ? { firstPage: lists.firstPage, lastPage: lists.lastPage } : null };
}

export const LARGEST_COUNT = 5;

export function buildDrugViews(data: Dataset): DrugView[] {
  const entityById = new Map(data.entities.map((e) => [e.entityId, e]));
  const views: DrugView[] = [];
  for (const filing of data.filings) {
    if (filing.recordKind !== 'filing' || anyFormSpec(filing.form).layout === 'workbook') continue;
    const spec = formSpec(filing.form);
    const drug = spec.drugSchedule;
    if (!drug) continue;
    const own = data.drugRows.filter((r) => r.filingId === filing.filingId);
    if (own.length === 0) continue;
    const entity = entityById.get(filing.entityId);
    if (!entity) throw new Error(`Filing without entity: ${filing.filingId}`);
    const who = `${filing.filingId} ${drug.scheduleName}`;
    const rows = own.filter((r) => r.rowKind === 'detail');
    const belowRows = own.filter((r) => r.rowKind === 'below_threshold');
    const totalRows = own.filter((r) => r.rowKind === 'total');
    if (totalRows.length !== 1) throw new Error(`${who}: expected one printed total, found ${totalRows.length}`);
    if (belowRows.length > 1) throw new Error(`${who}: expected at most one below-threshold row, found ${belowRows.length}`);
    if (rows.length === 0) throw new Error(`${who}: no drug rows, only ${own.length} closing row(s)`);
    if (new Set(rows.map((r) => r.line)).size !== rows.length) throw new Error(`${who}: two drug rows share a line`);
    const total = totalRows[0]!;
    const below = belowRows[0] ?? null;
    const pages = own.map((r) => r.page);
    views.push({
      entity,
      filing,
      spec,
      drug,
      rows,
      below,
      total,
      fewerThan6: rows.filter((r) => r.claimsStatus === 'fewer_than_6').length,
      notShown: rows.filter((r) => r.claimsStatus === 'beside_small').length,
      largest: largestBy(rows, LARGEST_COUNT),
      maxCents: Math.max(...rows.map((r) => r.amountCents)),
      scale: amountScale(own.map((r) => r.amountAsFiled)),
      firstPage: Math.min(...pages),
      lastPage: Math.max(...pages),
      noDrugs: noDrugsIn(rows, drug, data.attachments.filter((a) => a.filingId === filing.filingId)),
      path: `${entity.path}drugs/`,
    });
    // Stops the build on a shown count of 1 to 5 (readDrugRow has already refused one).
    for (const r of own) claimsSortValue(r.claimsStatus, r.claims);
  }
  return views.sort((a, b) => compareNames(a.entity.nameAsFiled, b.entity.nameAsFiled));
}

/** The drug view of one filing, or null when its form has no drug schedule or the filing lists no drug. */
export function drugViewFor(data: Dataset, filingId: string): DrugView | null {
  return buildDrugViews(data).find((v) => v.filing.filingId === filingId) ?? null;
}

// ---------------------------------------------------------------------------
// Every filer's drug rows side by side: one page and one download per state, for its latest reporting year
// with drug rows. The grouping is in drug-groups.ts.

/** A drug on the page of all filers: the rows as filed, and the name the FDA's directory lists for the code, if any. */
export type StateDrugGroup = DrugGroup<DrugRow> & {
  /** The FDA's listing for the code; null for a code it does not list and for a row that is not grouped. */
  fda: FdaName | null;
  /** The name at the head of the drug: the FDA's when the code is listed, else the name filed most often, drawn the way the pages draw a filer's name. */
  shownName: string;
};

export interface StateDrugView {
  /** The state's two-letter code. */
  state: string;
  reportingYear: string;
  spec: FormSpec;
  drug: DrugScheduleSpec;
  /** The filings with drug rows, by filer name. */
  views: DrugView[];
  /** The drugs, in the page's first order: most filers first, then the name shown A to Z, then code. */
  groups: StateDrugGroup[];
  /** Where the FDA names come from, and how many codes it names. */
  fda: { source: FdaSource; named: number; byProduct: number; notListed: number; /** Named codes a later copy of the directory dropped: the name is kept. */ kept: number };
  rowCount: number;
  /** Groups whose rows share an 11-digit code. */
  codeCount: number;
  /** Of those, the codes on two or more filings. */
  sharedCount: number;
  /** Rows that stay on their own: the NDC cell is not one 11-digit code. */
  aloneCount: number;
  fewerThan6: number;
  notShown: number;
  /** The largest group amount, in cents: the bars are drawn to it. */
  maxCents: Cents;
  path: string;
  csvName: string;
  csvPath: string;
}

export function buildStateDrugViews(data: Dataset, names: FdaNames = getFdaNames()): StateDrugView[] {
  const all = buildDrugViews(data);
  const out: StateDrugView[] = [];
  for (const state of [...new Set(all.map((v) => v.entity.state))].sort()) {
    const ofState = all.filter((v) => v.entity.state === state);
    const reportingYear = ofState.map((v) => v.filing.reportingYear).sort().at(-1)!;
    const views = ofState.filter((v) => v.filing.reportingYear === reportingYear);
    const forms = new Set(views.map((v) => v.spec.id));
    if (forms.size !== 1) throw new Error(`${state} ${reportingYear}: drug rows on more than one form (${[...forms].join(', ')})`);
    if (views.some((v) => v.entity.slug === 'drugs')) throw new Error(`${state}: a filer's page would take the address of the page of all drug rows`);
    const first = views[0]!;
    const rows = views.flatMap((v) => v.rows);
    const groups: StateDrugGroup[] = groupDrugRows(rows, views.map((v) => v.filing.filingId))
      .map((g) => {
        const fda = g.key === null ? null : fdaNameFor(names, g.key);
        return { ...g, fda, shownName: fda ? fdaTitle(fda) : filedDrugShown(g.name) };
      })
      .sort(
        (a, b) =>
          b.filingIds.length - a.filingIds.length ||
          Number(a.shownName === '') - Number(b.shownName === '') ||
          foldName(a.shownName).localeCompare(foldName(b.shownName), 'en') ||
          (a.key ?? a.id).localeCompare(b.key ?? b.id, 'en'),
      );
    const coded = groups.filter((g) => g.key !== null);
    const named = coded.filter((g) => g.fda !== null);
    const code = state.toLowerCase();
    const csvName = `drug-rows-${code}-${reportingYear}.csv`;
    out.push({
      state,
      reportingYear,
      spec: first.spec,
      drug: first.drug,
      views,
      groups,
      fda: { source: names.source, named: named.length, byProduct: named.filter((g) => g.fda!.match === 'product').length, notListed: coded.length - named.length, kept: named.filter((g) => g.fda!.kept).length },
      rowCount: rows.length,
      codeCount: coded.length,
      sharedCount: coded.filter((g) => g.filingIds.length > 1).length,
      aloneCount: groups.length - coded.length,
      fewerThan6: rows.filter((r) => r.claimsStatus === 'fewer_than_6').length,
      notShown: rows.filter((r) => r.claimsStatus === 'beside_small').length,
      maxCents: Math.max(0, ...groups.map((g) => g.amountCents)),
      path: `/scorecard/${code}/drugs/`,
      csvName,
      csvPath: `/data/${csvName}`,
    });
  }
  return out;
}

export function stateDrugViewFor(data: Dataset, state: string): StateDrugView | null {
  return buildStateDrugViews(data).find((v) => v.state === state) ?? null;
}

export const DRUG_CSV_HEADER = [
  'state',
  'reporting_year',
  'filing_id',
  'entity_name_as_filed',
  'schedule',
  'line',
  'ndc_as_filed',
  'ndc_11',
  'group_name',
  'fda_proprietary_name',
  'fda_proprietary_name_suffix',
  'fda_nonproprietary_name',
  'fda_dosage_form',
  'fda_strength',
  'fda_labeler',
  'fda_match',
  'fda_listed_on',
  'name_as_filed',
  'amount_as_filed',
  'amount',
  'claims_as_filed',
  'claims',
  'claims_withheld',
  'page',
  'source_url',
] as const;

/**
 * The download: one line per drug row as filed, in the page's order (group by group). `ndc_11` and `group_name`
 * are the site's; the `fda_` fields are the FDA directory's listing for the code (blank when it lists none), with the day of the
 * copy of the directory that listed it;
 * every other field is the filing's. A count that is left out is blank in both claims fields
 * and named in `claims_withheld`, as in line_items.csv.
 */
export function stateDrugCsv(view: StateDrugView): string {
  const byFiling = new Map(view.views.map((v) => [v.filing.filingId, v]));
  const lines: string[][] = [];
  for (const group of view.groups) {
    for (const row of group.rows) {
      const filer = byFiling.get(row.filingId)!;
      claimsSortValue(row.claimsStatus, row.claims); // stops the build on a shown count of 1 to 5
      const shown = row.claimsStatus === 'count';
      lines.push([
        view.state,
        view.reportingYear,
        row.filingId,
        filer.entity.nameAsFiled,
        row.schedule,
        row.line,
        row.ndcAsFiled,
        group.key ?? '',
        group.name,
        group.fda?.proprietaryName ?? '',
        group.fda?.proprietaryNameSuffix ?? '',
        group.fda?.nonproprietaryName ?? '',
        group.fda?.dosageForm ?? '',
        group.fda?.strength ?? '',
        group.fda?.labeler ?? '',
        group.fda?.match ?? '',
        group.fda?.listedOn ?? '',
        row.nameAsFiled,
        row.amountAsFiled,
        centsToDecimal(row.amountCents),
        shown ? row.claimsAsFiled : '',
        shown ? String(row.claims) : '',
        shown ? '' : row.claimsStatus,
        String(row.page),
        pdfHref(filer.filing, row.page),
      ]);
    }
  }
  return toCsv(DRUG_CSV_HEADER, lines);
}

// ---------------------------------------------------------------------------
// Workbook filers (Ohio): one Excel workbook for each filer, a 340B ID and no name.

/** One entity a workbook is the filing of: its 340B ID as HRSA spells it and HRSA's name, which may be blank. */
export interface WorkbookEntity {
  entity: Entity;
  /** HRSA's spelling of the ID when HRSA's list holds it; otherwise the ID as typed in the workbook. */
  id: string;
  /** The letters the ID starts with and the name HRSA gives that kind of entity; blank when the ID is not in HRSA's list. */
  kindCode: string;
  kindName: string;
}

export interface WorkbookView {
  filing: Filing;
  spec: WorkbookFormSpec;
  /** The entity the workbook is filed under, then any other IDs it names. */
  entities: WorkbookEntity[];
  /** HRSA's name for the first entity, or blank. */
  name: string;
  /** The page title: HRSA's name and the ID, or the ID alone. */
  title: string;
  /** The 340B ID as the workbook gives it. */
  idAsGiven: string;
  rows: LineItem[];
  /** The row at a schedule and line, if the workbook has one. */
  cell: (schedule: string, line: string) => LineItem | undefined;
  path: string;
}

/** The kind of entity, from the letters at the start of an ID: the longest known code that is followed by a digit. */
export function kindOfId(spec: WorkbookFormSpec, id: string): { code: string; name: string } {
  const upper = id.trim().toUpperCase();
  let best = '';
  for (const code of Object.keys(spec.kinds)) {
    if (upper.startsWith(code) && /^\d/.test(upper.slice(code.length)) && code.length > best.length) best = code;
  }
  return best === '' ? { code: '', name: '' } : { code: best, name: spec.kinds[best]! };
}

export function buildWorkbookViews(data: Dataset): WorkbookView[] {
  const entityById = new Map(data.entities.map((e) => [e.entityId, e]));
  const rowsByFiling = new Map<string, LineItem[]>();
  for (const r of data.lineItems) {
    if (!rowsByFiling.has(r.filingId)) rowsByFiling.set(r.filingId, []);
    rowsByFiling.get(r.filingId)!.push(r);
  }
  const views: WorkbookView[] = [];
  for (const filing of data.filings) {
    if (filing.recordKind !== 'filing' || anyFormSpec(filing.form).layout !== 'workbook') continue;
    const spec = workbookFormSpec(filing.form);
    const entities = [filing.entityId, ...filing.otherEntityIds].map((id) => {
      const entity = entityById.get(id);
      if (!entity) throw new Error(`${filing.filingId}: no entity ${id}`);
      const spelled = entity.hrsaIdSpelling !== '' ? entity.hrsaIdSpelling : entity.opaisIdsAsFiled;
      const kind = entity.hrsaIdSpelling !== '' ? kindOfId(spec, entity.hrsaIdSpelling) : { code: '', name: '' };
      return { entity, id: spelled, kindCode: kind.code, kindName: kind.name };
    });
    const first = entities[0]!;
    const rows = rowsByFiling.get(filing.filingId) ?? [];
    const byKey = new Map(rows.map((r) => [`${r.schedule}\u0000${r.line}`, r]));
    const name = first.entity.hrsaName;
    const ids = entities.map((e) => e.id).join(' and ');
    const idAsGiven = first.entity.opaisIdsAsFiled !== '' ? first.entity.opaisIdsAsFiled : first.id;
    views.push({
      filing,
      spec,
      entities,
      name,
      title: name !== '' ? `${name} (${ids})` : ids,
      idAsGiven,
      rows,
      cell: (schedule, line) => byKey.get(`${schedule}\u0000${line}`),
      path: filing.path,
    });
  }
  return views.sort((a, b) => compareNames(a.title, b.title));
}

/**
 * A percentage the workbook stores as a fraction of one, as the cell shows it: the decimal point
 * moves two places and no digit is dropped. "0.25" is "25"; "7.2222E-2" is "7.2222". Null when the text is not a plain number.
 */
export function shiftTwoPlaces(text: string): string | null {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(text.trim());
  if (!m) return null;
  let all = `${m[2]}${m[3] ?? ''}`;
  let point = m[2]!.length + Number(m[4] ?? 0) + 2;
  if (point <= 0) {
    all = '0'.repeat(1 - point) + all;
    point = 1;
  } else if (point > all.length) all = all + '0'.repeat(point - all.length);
  const whole = all.slice(0, point).replace(/^0+(?=\d)/, '');
  const fraction = all.slice(point).replace(/0+$/, '');
  return `${m[1]}${whole}${fraction === '' ? '' : `.${fraction}`}`;
}
