/**
 * Sheets of Ohio's workbooks that the dataset does not hold.
 *
 * The dataset copies one sheet of each workbook, the one that is the state's template. Eleven workbooks have
 * other sheets with something on them: words that go with the question on uses, or the template filled in again.
 * The dataset's methods name them (section 6), and a test holds this list to that paragraph. Each of those
 * filings' pages says so beside the part the sheet bears on, so an empty or short answer is not read as all the
 * filer gave. One sheet fills the table of drugs administered with its own in-house table again, with one cost changed.
 */
export interface OtherSheets {
  /** The workbook's file name. */
  file: string;
  /** For a workbook with filled copies of the template: the sheet the figures on the page were read from. */
  read?: string;
  /** The names of the other sheets that hold something. */
  sheets: readonly string[];
  /** Words for the question on uses, or the template filled in again. */
  hold: 'words' | 'copies';
  /**
   * A sheet that gives its in-house table a second time, in the table of another section: the same payments, to within
   * a cent, and the same prescription counts. `cost` is the one acquisition cost that differs there, for `payer`.
   */
  repeats?: { sheet: string; section: string; payer: string; cost: string };
}

export const OTHER_SHEETS: readonly OtherSheets[] = [
  { file: 'CAH361302.xlsx', sheets: ['Notes'], hold: 'words' },
  { file: 'CAH361309.xlsx', sheets: ['Use of 340B Funds'], hold: 'words' },
  { file: 'CAH361320.xlsx', sheets: ['LINE 23 Supplemental'], hold: 'words' },
  { file: 'CH050990.xlsx', sheets: ['Narrative -Section 23'], hold: 'words' },
  { file: 'DSH360054.xlsx', sheets: ['LINE 23 Supplemental'], hold: 'words' },
  { file: 'PED36330300.xlsx', sheets: ['Narrative'], hold: 'words' },
  { file: 'STD42304.xlsx', sheets: ['Narrative'], hold: 'words' },
  { file: 'STD44118.xlsx', sheets: ['Narrative'], hold: 'words' },
  { file: 'CH052900.xlsx', read: 'Submission', sheets: ['Omnicell', 'Pillr', 'WP'], hold: 'copies', repeats: { sheet: 'Omnicell', section: 'administered', payer: 'commercial', cost: '1130203.60' } },
  { file: 'CHC2268110.xlsx', read: 'Totals', sheets: ['Columbus', 'St. C'], hold: 'copies' },
  { file: 'STD44857.xlsx', read: 'STD44857.xlsx', sheets: ['FP448570.xlsx'], hold: 'copies' },
];

export const otherSheetsOf = (sourceFile: string): OtherSheets | undefined => OTHER_SHEETS.find((s) => s.file === sourceFile);

/** Sheet names in a sentence: “Omnicell”, “Pillr” and “WP”. */
export function sheetNames(sheets: readonly string[]): string {
  const quoted = sheets.map((s) => `“${s}”`);
  return quoted.length < 2 ? quoted.join('') : `${quoted.slice(0, -1).join(', ')} and ${quoted.at(-1)}`;
}

/** The one line a filing's page gives to the sheets it does not show. */
export function otherSheetsLine(o: OtherSheets): string {
  const [one, noun, they] = o.sheets.length === 1 ? [true, 'a sheet', 'it'] : [false, 'sheets', 'them'];
  return o.hold === 'words'
    ? `The workbook also has ${noun} named ${sheetNames(o.sheets)}, which ClinX has not copied. Open the file to read ${they}.`
    : `The workbook also has ${noun} named ${sheetNames(o.sheets)}, ${one ? 'another filled copy' : 'each another filled copy'} of the template. ClinX has not copied ${they}: the figures here are from the sheet named “${o.read}”.`;
}
