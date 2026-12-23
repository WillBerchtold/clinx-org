// Which column is which. The page makes a first guess from the headings and the person has the last word.
// Before that, any column that looks like one of patients is left out: it is not offered, not shown and not
// kept. No list of headings is ever complete, so the page never relies on this alone (see compare.ts and
// report.ts for what is named, and main.ts for the list of names the person sees first).
//
// The drug name column has no part here. A drug's name comes from the public price list, by its code.

export type Role = 'pharmacy' | 'payer' | 'code' | 'quantity' | 'unit' | 'paid' | 'patientPart' | 'fee' | 'date' | 'status';

/** Column numbers, as the reader counts them. A role with no column is left out. */
export type Choice = Partial<Record<Role, number>>;

/** Lower case, words apart, camelCase and under_scores opened up. */
export const plain = (heading: string): string =>
  heading
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z\d#]+/g, ' ')
    .trim();

/** Words that make a heading an amount of money, whoever pays it: "Patient Pay Amount" is not about who the patient is. */
const MONEY = /\b(?:pay|paid|pays|payment|amount|amt|cost|copay|co pay|coinsurance|deductible|responsibility|share|due|fee|total|revenue)\b|(?:pay|paid|copay|amt|amount)\b/;
const NOT_A_PERSON = /\b(?:pharmac(?:y|ies)|phcy|store|drug|product|ndc|payer|payor|plan|insurance|carrier|pbm|group|label|manufacturer|mfr|entity|clinic|facility|location|chain|site|file|program)\b/;

const PATIENT = [
  /\b(?:patient|patients|pt|pat|ptnt|recipient|resident|enrollee|insured|subscriber|cardholder|card holder|member|mbr|beneficiary|bene|dependent|guarantor|person|customer|cust)\b/,
  // The same words run together, as an old system writes them: PTNAME, PATDOB, MBRID.
  /\b(?:pt|pat|ptnt|patient|mbr|member|cust|customer|cardholder|subscriber)(?:l|f|last|first|full)?(?:name|nm|id|no|nbr|num|dob|mrn|addr|address|phone|zip|sex)\b/,
  /\b(?:first|last|middle|full|maiden|given|family|sur) ?(?:name|nm|initial)\b|\b(?:fname|lname|surname)\b|^(?:name|id|names|initials)$/,
  /\b(?:dob|birth|birthdate|birthday|birth date|date of birth|age|sex|gender|race|ethnicity)\b/,
  /\b(?:ssn|social security|mrn|medical record|chart|account|acct|policy|medicaid id|medicare id|mbi|hicn)\b/,
  /\b(?:address|addr|street|city|zip|zipcode|postal|phone|telephone|cell|mobile|fax|email|e mail)\b/,
  /\b(?:diagnosis|diag|dx|icd|icd10|allergy|allergies)\b/,
];
/** A prescription or claim number points at one person's prescription. Nothing here needs it, so it is left out as well. */
const NUMBERED = /^(?!.*\b(?:bin|pcn|group)\b).*\b(?:rx|prescription|script|claim|transaction|trans|auth|authorization|encounter|visit|refill auth)\b.*(?:\b(?:number|num|no|nbr|id|ref|reference|key)\b|#)|^(?:rx|prescription|script|claim)$|\brxnum\b|\brxnbr\b|\brxno\b|\brx ?id\b/;
/** Words that say a person, tested before anything that could excuse the heading: "Pharmacy Customer Name" is a customer's. */
const PERSON =
  /\b(?:patient|patients|pt|pat|ptnt|recipient|resident|enrollee|insured|subscriber|cardholder|card holder|member|mbr|mem|beneficiary|bene|dependent|guarantor|guardian|person|customer|cust|client|consumer|participant|individual|mrn|med rec|hrn|emr|dob|bdate|yob|birth|ssn|prescriber|provider|physician|doctor)\b|\bd o b\b|\bss ?#|\b(?:account|acct) ?(?:#|id|no|num|number)|\b(?:mem|ins|insurance|medicaid|medicare|card) ?(?:id|no|num|number|#)|^(?:last|first|id ?#?)$|\b(?:filled|rx|written|prescribed) (?:for|by)\b|\bresponsible party\b|^(?:paciente|nombre)\b/;
const NAME_OR_ID = /\b(?:name|nm|id|no|num|number|card)\b|#/;
/** The person who wrote the prescription is not a patient, but is a person, and no figure here needs the name. */
const PRESCRIBER = /\b(?:prescriber|provider|physician|doctor|dr|npi|dea|md)\b/;

/** True when a column looks like one about a person, by its heading. */
export function aboutPerson(heading: string): boolean {
  const words = plain(heading);
  if (words === '') return false;
  if (PERSON.test(words) && (!MONEY.test(words) || NAME_OR_ID.test(words))) return true;
  if (NUMBERED.test(words)) return true;
  if (MONEY.test(words)) return false;
  if (NOT_A_PERSON.test(words) && !/\b(?:patient|member|mbr|subscriber|cardholder|insured|beneficiary)\b/.test(words)) return false;
  return PRESCRIBER.test(words) || PATIENT.some((pattern) => pattern.test(words));
}

/** What cells of a column of people look like, whatever its heading says. */
const PERSON_CELL = {
  comma: /^\p{L}[\p{L}'’. -]*, ?\p{L}[\p{L}'’.-]*(?: \p{L}\.?)?$/u,
  name: /^\p{Lu}[\p{L}'’.-]+(?: \p{Lu}[\p{L}'’.-]*){1,2}$/u,
  number: /^\d{3}-\d{2}-\d{4}$|^\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}$|^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i,
};

/**
 * True when the cells of a column look like people's names, phone numbers, email addresses or Social
 * Security numbers. A column of names has a new one on almost every row; a column of pharmacies, payers
 * or drugs does not. It looks at the first 300 cells, and asks for at least 10.
 */
export function looksLikePeople(heading: string, cells: readonly string[]): boolean {
  const seen: string[] = [];
  for (const cell of cells) {
    const text = cell.trim();
    if (text === '') continue;
    seen.push(text);
    if (seen.length === 300) break;
  }
  const share = (pattern: RegExp): number => seen.filter((text) => pattern.test(text)).length / seen.length;
  if (seen.length < 10) return false;
  if (share(PERSON_CELL.number) > 0.6) return true;
  if (new Set(seen).size <= seen.length / 2) return false;
  if (share(PERSON_CELL.comma) > 0.6) return true;
  const words = plain(heading);
  return !THINGS.test(words) && !(Object.keys(NAMES) as Role[]).some((role) => NAMES[role].some((pattern) => says(role, pattern, words))) && share(PERSON_CELL.name) > 0.6;
}

/** Headings over names of things. "Lisinopril Tablet" is written as a person's name is, and is not one. */
const THINGS = /\b(?:drug|medication|medicine|product|item|label|description|carrier|insurer|insurance|third party|chain|phcy)\b/;

/** For each role, the headings that name it, the surest first. */
const NAMES: Record<Role, RegExp[]> = {
  pharmacy: [/\b(?:pharmacy|store|ncpdp)\b.*\b(?:name|nm|desc|description)\b/, /\b(?:pharmacy|store)\b(?!.*(?:\b(?:id|number|num|no|nbr|npi|code)\b|#))|^dispensing location\b/, /\b(?:pharmacy|store|ncpdp)\b/],
  payer: [/\b(?:payer|payor|plan|insurance|pbm)\b.*\b(?:name|nm|desc|description)\b/, /^(?:primary )?(?:payer|payor|plan|pbm)$/, /\b(?:bin|group)\b.*\b(?:name|nm|desc|description)\b/, /\b(?:payer|payor|plan|pbm|(?:rx)?(?:bin|pcn|group))\b/],
  code: [/^ndc(?: ?-? ?11)?(?: (?:code|number|no|num|#))?$/, /\bndc\b/, /^(?:national drug code|drug code|product (?:id|code|cd)|prod cd)$/],
  quantity: [/^(?:qty|quantity)$/, /\b(?:qty|quantity)\b.*\b(?:disp|dsp|dispensed|filled|metric|dec|decimal|billed)\b|\b(?:disp|dsp|dispensed|filled|metric|decimal|billed)\b.*\b(?:qty|quantity)\b/, /\b(?:qty|quantity)\b(?!.*\b(?:unit|uom|prescribed|written|package|pkg)\b)/, /^(?:units|units dispensed)$/],
  unit: [/^(?:uom|unit of measure|unit|qty unit|quantity unit|billing unit|metric unit)$/, /\b(?:uom|unit of measure)\b/, /\bunit (?:type|cd|code)\b/],
  paid: [
    /^(?:total|tot) (?:amount |amt )?(?:paid|payment|reimbursement|reimbursed)(?: amount| amt)?$/,
    /\b(?:plan|payer|payor|insurance|third party|pbm|tp|net|primary)\b.*\b(?:paid|payment|remit|remitted|pd|reimbursement)\b/,
    /^(?:amount |amt )?(?:paid|reimbursed|reimbursement|payment|collected|remitted)(?: amount| amt)?$/,
    /\b(?:paid|reimbursement|reimbursed|payment|remittance|remit|collected|revenue|pd)\b(?!.*\b(?:date|dt|patient|copay|fee|status|to|by|type|method)\b)/,
  ],
  patientPart: [/\b(?:patient|pt|pat|member|mbr|cust|customer)\b.*\b(?:pay|paid|pd|amount|amt|cost|share|responsibility|portion)\b/, /\b(?:copay|co pay|copayment|coinsurance)\b/],
  fee: [/\b(?:pharmacy|dispensing|dispense|disp|admin|administrative|administrator|tpa|service|contract pharmacy)\b.*\bfees?\b/, /^(?:total )?fees?$/, /\bfees?\b/],
  status: [/^(?:claim |rx |transaction |trans |adjudication )?status$/, /^(?:claim|transaction|trans) (?:type|cd|code)$/],
  date: [/\b(?:fill|filled|dispensed|dispense|disp|service)\b.*\b(?:date|dt)\b|\b(?:date|dt)\b.*\b(?:filled|fill|dispensed|service|of service)\b|^dos$|\b(?:fill|svc|serv|service|disp|dispense)d?(?:dt|date)\b/, /\b(?:claim|adjudication|adjudicated|processed|transaction|sold)\b.*\b(?:date|dt)\b/, /^date$/, /\b(?:paid|payment)\b.*\b(?:date|dt)\b/],
};

/**
 * Pharmacies and payers are named on the page, on paper and in the saved file. So the page takes a column for
 * them only when every word of its heading is one of these, and leaves any other to the person: "Pharmacy
 * Contact" says pharmacy too, and holds people.
 */
const NUMBER_WORDS = ['id', 'number', 'num', 'no', 'nbr', 'code', '#'];
const ONLY: Partial<Record<Role, Set<string>>> = {
  pharmacy: new Set(['pharmacy', 'store', 'ncpdp', 'dispensing', 'location', 'contract', 'name', 'nm', 'desc', 'description', 'npi', ...NUMBER_WORDS]),
  payer: new Set(['payer', 'payor', 'plan', 'insurance', 'pbm', 'bin', 'pcn', 'group', 'rxbin', 'rxpcn', 'rxgroup', 'primary', 'rx', 'name', 'nm', 'desc', 'description', 'type', ...NUMBER_WORDS]),
};

function says(role: Role, pattern: RegExp, words: string): boolean {
  const only = ONLY[role];
  return pattern.test(words) && (!only || (words.split(' ').every((word) => only.has(word)) && !aboutPerson(words)));
}

/** The order in which roles take their column, so a heading that fits two goes to the one that needs it more. */
const ORDER: Role[] = ['code', 'date', 'unit', 'quantity', 'patientPart', 'fee', 'paid', 'pharmacy', 'payer', 'status'];

/** A first guess at the columns, from the headings alone. The person changes what is wrong. */
export function guess(columns: readonly { column: number; heading: string }[]): Choice {
  const free = new Map(columns.map(({ column, heading }) => [column, plain(heading)]));
  const choice: Choice = {};
  for (const role of ORDER) {
    for (const pattern of NAMES[role]) {
      const found = [...free].find(([, words]) => says(role, pattern, words));
      if (!found) continue;
      choice[role] = found[0];
      free.delete(found[0]);
      break;
    }
  }
  // "Total paid" already holds the patient's part, so that part is added only beside what a plan paid.
  if (choice.patientPart !== undefined && choice.paid !== undefined) {
    const paid = plain(columns.find((c) => c.column === choice.paid)!.heading);
    if (!/\b(?:plan|payer|payor|insurance|third party|pbm|tp|primary)\b/.test(paid)) delete choice.patientPart;
  }
  return choice;
}
