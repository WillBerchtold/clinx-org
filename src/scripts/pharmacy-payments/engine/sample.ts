// The made-up file the page offers for a first try. The pharmacies, payers, people, claims and amounts are
// invented. The drug codes are real ones, so the public price has something to match. It is written here, in
// the browser's memory, so the page needs no connection to fetch it.
import { PRICE_PARTS, listOn, priceAt, type PriceList } from './prices';

export const SAMPLE_NAME = 'made-up-pharmacy-payments.csv';

export interface SampleClaim {
  /** The day it was filled, as a day number. */
  day: number;
  pharmacy: string;
  payer: string;
  code: string;
  drug: string;
  quantity: number;
  /** What the plan paid, what the patient paid, and the pharmacy's fee, in cents. Null: left empty. */
  plan: number | null;
  patient: number;
  fee: number;
  /** An invented person: a number, from which the layouts make a name and a birth date. */
  person: number;
}

/** Code, name, the quantity of one fill, how often it is filled, and a price for a unit if the list has none. */
const DRUGS: [code: string, name: string, quantity: number, often: number, each: number][] = [
  ['00378718505', 'Metformin 500 mg tablet', 60, 36, 0.015],
  ['00591040701', 'Lisinopril 10 mg tablet', 30, 36, 0.018],
  ['00093505998', 'Atorvastatin 20 mg tablet', 90, 32, 0.03],
  ['00378180310', 'Levothyroxine 50 mcg tablet', 30, 28, 0.042],
  ['45802006405', 'Triamcinolone 0.1% cream', 80, 12, 0.027],
  ['00093317431', 'Albuterol HFA inhaler', 8.5, 24, 1.49],
  ['00904680861', 'Montelukast 10 mg tablet', 30, 20, 0.044],
  ['59762033302', 'Latanoprost 0.005% eye drops', 2.5, 8, 1.51],
  ['00003089421', 'Eliquis 5 mg tablet', 60, 24, 5.52],
  ['00597015330', 'Jardiance 25 mg tablet', 30, 20, 11.19],
  ['00310621030', 'Farxiga 10 mg tablet', 30, 12, 12.07],
  ['00088221905', 'Lantus SoloStar pen', 15, 20, 6.16],
  ['00002879959', 'Humalog KwikPen', 15, 16, 10.16],
  ['00169418113', 'Ozempic 0.25-0.5 mg pen', 3, 16, 332.07],
  ['00002143480', 'Trulicity 1.5 mg pen', 2, 12, 487.72],
  ['61958250101', 'Biktarvy tablet', 30, 12, 136.79],
  ['00228315303', 'Buprenorphine 8 mg tablet', 60, 12, 0.55],
  ['50458057930', 'Xarelto 20 mg tablet', 30, 12, 19.54],
  ['00904692561', 'Sertraline 50 mg tablet', 30, 20, 0.035],
  // Four that are seldom filled, so a few claims stand behind each.
  ['61958200201', 'Descovy 200-25 mg tablet', 30, 1, 74.95],
  ['00078065920', 'Entresto 24-26 mg tablet', 60, 1, 11.59],
  ['00378064201', 'Prednisone 20 mg tablet', 10, 1, 0.064],
  ['00093416173', 'Amoxicillin 400 mg/5 mL', 100, 1, 0.034],
  // Two codes in the form of a drug code that no list holds, as a store's own item number would be.
  ['99999000101', 'Compounded cream', 60, 4, 0.9],
  ['99999000202', 'Test strips, box', 50, 8, 0.4],
];
const PHARMACIES: [name: string, often: number, fee: number][] = [
  ['North Pharmacy', 6, 1200],
  ['South Pharmacy', 4, 1500],
  ['East Pharmacy', 3, 1350],
];
/** Name, how often, what it pays on a brand and on a generic for each dollar of the public price, its fee for a fill, and the patient's part. */
const PAYERS: [name: string, often: number, brand: number, generic: number, dispensing: number, copay: number][] = [
  ['Plan One Commercial', 5, 1.03, 1.9, 1.5, 1000],
  ['Plan Two Medicare', 5, 1.0, 1.4, 0.75, 450],
  ['Plan Three Medicaid', 4, 1.0, 1.0, 10.5, 0],
  ['Plan Four Commercial', 2, 0.96, 2.4, 1.0, 1500],
];

/** The same run of numbers every time, so the made-up file never changes. */
function dice(seed: number): (sides: number) => number {
  let at = seed;
  return (sides) => {
    at = (at * 48271) % 2147483647;
    return at % sides;
  };
}

const pick = <T extends [string, ...unknown[]]>(from: T[], often: (one: T) => number, roll: (sides: number) => number): T => {
  let left = roll(from.reduce((sum, one) => sum + often(one), 0));
  for (const one of from) if ((left -= often(one)) < 0) return one;
  return from[0]!;
};

/** The invented claims: about a month of them, up to the day of the newest price list. */
export function sampleClaims(list: PriceList, count = 620, seed = 20261): SampleClaim[] {
  const roll = dice(seed);
  const last = list.days.at(-1)!;
  const claims: SampleClaim[] = [];
  for (let i = 0; i < count; i++) {
    const [code, drug, quantity, , each] = pick(DRUGS, (one) => one[3], roll);
    const [pharmacy, , fee] = pick(PHARMACIES, (one) => one[1], roll);
    const [payer, , brand, generic, dispensing, copay] = pick(PAYERS, (one) => one[1], roll);
    const day = last - 27 + Math.floor((i * 28) / count);
    const run = list.runs.get(code);
    const at = listOn(list, day);
    const unitPrice = run && at >= 0 ? (priceAt(run, at) ?? 0) / PRICE_PARTS || each : each;
    const isBrand = unitPrice * quantity > 60;
    let factor = isBrand ? brand : generic;
    // Two things for the comparison to find: one plan pays little for one drug, and one pharmacy is paid less for another.
    if (drug.startsWith('Atorvastatin') && payer.startsWith('Plan One')) factor = 0.4;
    if (drug.startsWith('Eliquis') && pharmacy.startsWith('East')) factor = 0.91;
    if (drug.startsWith('Farxiga')) factor -= 0.07;
    const whole = Math.round((unitPrice * quantity * factor + dispensing) * 100) + (roll(9) - 4) * (isBrand ? 11 : 1);
    const patient = Math.min(copay, Math.max(0, whole));
    // One pharmacy counts an inhaler as 1. Medicaid prices it by the gram.
    const written = drug.startsWith('Albuterol') && pharmacy.startsWith('South') ? 1 : quantity;
    claims.push({ day, pharmacy, payer, code, drug, quantity: written, plan: whole - patient, patient, fee, person: 1 + roll(400) });
    // Some claims are reversed a few days on, and some of those are billed again.
    if (roll(40) === 0) {
      const claim = claims.at(-1)!;
      claims.push({ ...claim, day: Math.min(last, day + 3), plan: -claim.plan!, patient: -claim.patient, fee: 0 });
      if (roll(2) === 0) claims.push({ ...claim, day: Math.min(last, day + 3) });
    }
  }
  // A reversal of a claim from the month before, and two claims whose payment is not in yet.
  const [a, b, c] = [claims[11]!, claims[205]!, claims[480]!];
  claims.push({ ...a, day: last - 25, plan: -(a.plan! + 137), patient: 0, fee: 0 }, { ...b, plan: null, patient: 0 }, { ...c, plan: null, patient: 0 });
  return claims.sort((x, y) => x.day - y.day);
}

export function isoOf(day: number): string {
  return new Date(day * 86400000).toISOString().slice(0, 10);
}
const american = (day: number): string => {
  const [year, month, date] = isoOf(day).split('-');
  return `${month}/${date}/${year}`;
};
export const dollars = (cents: number): string => (cents / 100).toFixed(2);

/** One layout an export can have: a row for each claim, the patient's columns among the others, and the zeros gone from the front of the codes. */
export function sampleCsv(list: PriceList, count?: number): string {
  const rows = [['Fill Date', 'Store Name', 'Rx Number', 'Patient Last Name', 'Patient First Name', 'DOB', 'NDC', 'Drug Name', 'Qty Dispensed', 'Plan Name', 'Plan Paid', 'Patient Pay Amount', 'Dispensing Fee']];
  sampleClaims(list, count).forEach((claim, i) => {
    rows.push([
      american(claim.day),
      claim.pharmacy,
      String(700100 + i * 3),
      'Invented',
      `Person ${claim.person}`,
      american(3650 + claim.person * 29),
      String(Number(claim.code)),
      claim.drug,
      String(claim.quantity),
      claim.payer,
      claim.plan === null ? '' : dollars(claim.plan),
      dollars(claim.patient),
      dollars(claim.fee),
    ]);
  });
  return `${rows.map((row) => row.map((cell) => (/[",]/.test(cell) ? `"${cell}"` : cell)).join(',')).join('\r\n')}\r\n`;
}
