/**
 * The sample fax: nine pages as a front desk might get them in one call. A cover sheet, a referral, a
 * blank page, a lab report with one page sideways, and a request for records. Every name, number and word
 * in it is invented.
 */
import type { PdfLib } from './pdf-lib';

export const SAMPLE_NAME = 'sample-fax.pdf';
export const SAMPLE_PAGES = 9;

interface Sheet {
  title: string;
  lines: readonly string[];
  sideways?: boolean;
}

const pat = 'Patient: Pat Example      Born: 01/01/1970';
const sam = 'Patient: Sam Sample      Born: 02/02/1980';
const lee = 'Patient: Lee Specimen      Born: 03/03/1990';

const SHEETS: readonly (Sheet | null)[] = [
  { title: 'Fax cover sheet', lines: ['To: Front desk, Example Clinic', 'From: Sample Street Medical Group', 'Pages: 9, with this one', '', 'Three patients are in this fax. Every name in it is invented.'] },
  { title: 'Referral to cardiology', lines: [pat, '', 'Reason: chest tightness when climbing stairs, for three weeks.', 'Asked for: visit and stress test.', 'How soon: within two weeks.', '', 'Page 1 of 2'] },
  { title: 'Referral, medicines and history', lines: [pat, '', 'Medicines: lisinopril 10 mg once a day.', 'Allergies: none known.', 'Insurance: Example Health Plan, member 000 000 000.', '', 'Page 2 of 2'] },
  null,
  { title: 'Lab report', lines: [sam, '', 'Collected: December 1', 'Hemoglobin A1c: 6.1 percent', 'Total cholesterol: 182 mg/dL', '', 'Page 1 of 2'] },
  { title: 'Lab report, table of results', sideways: true, lines: [sam, '', 'Sodium: 140        Potassium: 4.2        Chloride: 101', 'Glucose: 98         Creatinine: 0.9       Calcium: 9.4', '', 'Page 2 of 2'] },
  { title: 'Request for records', lines: [lee, '', 'Please send: visit notes and shot records.', 'For: care at a new clinic.', '', 'Page 1 of 3'] },
  { title: 'Request for records, what to send', lines: [lee, '', 'Visit notes from the last two years.', 'Shot records, all years.', '', 'Page 2 of 3'] },
  { title: 'Request for records, signature', lines: [lee, '', 'Signed: Lee Specimen', 'Date: December 1', '', 'Page 3 of 3'] },
];

/** What is on each page of the sample, for the drawing on the Tools page: the patient a page is about, if any, and how it lies. */
export const SAMPLE_SHEETS = SHEETS.map((sheet, i) => ({
  page: i + 1,
  patient: /^Patient: (.+?) {2}/.exec(sheet?.lines[0] ?? '')?.[1] ?? null,
  sideways: sheet?.sideways === true,
  blank: sheet === null,
}));

export async function sampleFax(lib: PdfLib): Promise<Uint8Array> {
  const doc = await lib.PDFDocument.create({ updateMetadata: false });
  const plain = await doc.embedFont(lib.StandardFonts['Helvetica']!);
  const bold = await doc.embedFont(lib.StandardFonts['HelveticaBold']!);
  SHEETS.forEach((sheet, i) => {
    const [w, h] = sheet?.sideways ? ([792, 612] as const) : ([612, 792] as const);
    const page = doc.addPage([w, h]);
    page.drawText(`DEC 01 09:14 AM     FROM 555 0100     TO 555 0199     P. ${i + 1}/${SHEETS.length}`, { x: 36, y: h - 24, size: 9, font: plain });
    if (!sheet) return;
    page.drawText(sheet.title, { x: 54, y: h - 100, size: 24, font: bold });
    page.drawLine({ start: { x: 54, y: h - 114 }, end: { x: w - 54, y: h - 114 }, thickness: 1.5 });
    sheet.lines.forEach((line, k) => page.drawText(line, { x: 54, y: h - 150 - k * 24, size: 14, font: k === 0 ? bold : plain }));
    // A page that went through the machine sideways: it is stored turned, and has to be turned back.
    if (sheet.sideways) page.setRotation(lib.degrees(270));
  });
  return doc.save({ objectsPerTick: Infinity });
}
