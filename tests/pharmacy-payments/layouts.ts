// The invented claims written in three layouts. No real layout of these exports is public, so the three
// differ in what the tool has to cope with: headings, dates, forms of the drug code, forms of an amount,
// rows of totals, and whether a payment holds the patient's part and the fee.
import type { PriceList } from '../../src/scripts/pharmacy-payments/engine/prices';
import { dollars, isoOf, sampleClaims, sampleCsv, type SampleClaim } from '../../src/scripts/pharmacy-payments/engine/sample';
import { type Cell, csv, workbook } from '../file-check/fixtures/workbooks';

/** One claim as the second calculation takes it, straight from the texts of one layout. */
export interface PlainClaim {
  day: string;
  pharmacy: string;
  payer: string;
  /** Eleven digits, worked out by the layout's own rule and not by the tool's. */
  code: string;
  quantity: string;
  unit?: string;
  /** Cents. Null when the cell is empty. */
  paid: number | null;
  patient: number;
  fee: number;
  status?: string;
}

const person = (claim: SampleClaim): string => `Person ${claim.person}`;
/** A row that takes a payment back, whether the plan or only the patient had paid. */
const goesBack = (claim: SampleClaim): boolean => claim.plan !== null && claim.plan + claim.patient < 0;
const dashed = (code: string): string => `${code.slice(0, 5)}-${code.slice(5, 9)}-${code.slice(9)}`;

/** The code as a box prints it: ten digits, with the one zero that an 11-digit code adds taken out. */
function onTheBox(code: string): string {
  const [company, drug, pack] = [code.slice(0, 5), code.slice(5, 9), code.slice(9)];
  if (company.startsWith('0')) return `${company.slice(1)}-${drug}-${pack}`;
  if (drug.startsWith('0')) return `${company}-${drug.slice(1)}-${pack}`;
  if (pack.startsWith('0')) return `${company}-${drug}-${pack.slice(1)}`;
  return `${company}-${drug}-${pack}`;
}

/** 1. The made-up file the page offers: a CSV file, American dates, codes with their zeros lost, and what the plan paid. */
export function first(list: PriceList, count?: number): { bytes: Uint8Array; claims: PlainClaim[] } {
  const claims = sampleClaims(list, count).map((c): PlainClaim => ({ day: isoOf(c.day), pharmacy: c.pharmacy, payer: c.payer, code: c.code, quantity: String(c.quantity), paid: c.plan, patient: c.patient, fee: c.fee }));
  return { bytes: new TextEncoder().encode(sampleCsv(list, count)), claims };
}

const UNIT: Record<string, string> = { '45802006405': 'GM', '00093317431': 'GM', '59762033302': 'ML', '00088221905': 'ML', '00002879959': 'ML', '00169418113': 'ML', '00002143480': 'ML', '00093416173': 'ML', '99999000101': 'GM' };

/** 2. An administrator's workbook: a title, a block for each pharmacy with its subtotal, real dates, a unit, a status, and the whole payment. */
export async function second(list: PriceList): Promise<{ bytes: Uint8Array; claims: PlainClaim[] }> {
  const all = sampleClaims(list);
  const rows: Cell[][] = [['Contract Pharmacy Detail (invented)'], ['Report period', 'One month'], [], ['Claim ID', 'Pharmacy Name', 'Patient MRN', 'Service Date', 'NDC-11', 'Drug Description', 'Metric Qty', 'UOM', 'Carrier', 'Total Reimbursement', 'TPA Fee', 'Claim Status']];
  const claims: PlainClaim[] = [];
  let id = 88001;
  let grand = 0;
  for (const pharmacy of [...new Set(all.map((c) => c.pharmacy))].sort()) {
    let sum = 0;
    all.forEach((c, i) => {
      if (c.pharmacy !== pharmacy) return;
      // This file marks some claims reversed or rejected without a second row below zero.
      const status = goesBack(c) ? 'Reversed' : i % 53 === 7 ? 'Reversed' : i % 47 === 5 ? 'Rejected' : 'Paid';
      const paid = c.plan === null ? null : status === 'Rejected' ? 0 : c.plan + c.patient;
      // An inhaler counted as 1 is written with the unit it was counted in.
      const unit = c.drug.startsWith('Albuterol') && c.quantity === 1 ? 'EA' : (UNIT[c.code] ?? 'EA');
      rows.push([id++, pharmacy, `M${40000 + c.person}`, { date: isoOf(c.day) }, dashed(c.code), c.drug, c.quantity, unit, c.payer, paid === null ? null : paid / 100, c.fee / 100, status]);
      claims.push({ day: isoOf(c.day), pharmacy, payer: c.payer, code: c.code, quantity: String(c.quantity), unit, paid, patient: 0, fee: c.fee, status });
      sum += paid ?? 0;
    });
    rows.push([null, `${pharmacy} subtotal`, null, null, null, null, null, null, null, sum / 100, null, null], []);
    grand += sum;
  }
  rows.push([null, 'Grand total', null, null, null, null, null, null, null, grand / 100, null, null]);
  return { bytes: await workbook([{ name: 'Detail', rows }]), claims };
}

const inDollars = (cents: number): string => {
  const text = `$${dollars(Math.abs(cents)).replace(/\B(?=(\d{3})+\.)/g, ',')}`;
  return cents < 0 ? `(${text})` : text;
};

/** 3. An old system's CSV file: short headings, dates with no marks, codes as a box prints them, and what is left after the fee. */
export function third(list: PriceList): { bytes: Uint8Array; claims: PlainClaim[] } {
  const rows = [['FILLDT', 'PHCY_NM', 'PTNAME', 'PATDOB', 'RX_NBR', 'NDC', 'DRUG_DESC', 'QTY_DISP', 'PLAN_NM', 'NET_PD', 'COPAY', 'DISP_FEE']];
  const all = sampleClaims(list);
  const claims: PlainClaim[] = [];
  all.forEach((c, i) => {
    const reversal = goesBack(c);
    // The fee goes back with the claim when a claim is reversed.
    const fee = reversal ? -all.find((one) => one.pharmacy === c.pharmacy && one.fee > 0)!.fee : c.fee;
    const net = c.plan === null ? null : c.plan - fee;
    rows.push([isoOf(c.day).replaceAll('-', ''), c.pharmacy.toUpperCase(), person(c), '19700101', String(500000 + i), onTheBox(c.code), c.drug.toUpperCase(), c.quantity.toFixed(3), c.payer.toUpperCase(), net === null ? '' : inDollars(net), inDollars(c.patient), inDollars(fee)]);
    claims.push({ day: isoOf(c.day), pharmacy: c.pharmacy.toUpperCase(), payer: c.payer.toUpperCase(), code: c.code, quantity: c.quantity.toFixed(3), paid: net, patient: c.patient, fee });
  });
  return { bytes: csv(rows), claims };
}
