// The comparison as the page shows it, prints it and saves it. Every average says how many claims stand
// behind it, and a group of a few claims gets none.
import { MONEY_PARTS } from './engine/amounts';
import type { Choice, Role } from './engine/columns';
import { APART, FEW, dashed, isNamed, type Comparison, type DrugLine, type Line, type Mixed, type Options, type Pair, type PriceEnd, type RowEnd, type Sums } from './engine/compare';
import type { Column } from './engine/table';
import { UNIT_WORDS, against, dayWords, each, num, periodWords, plural, usd } from './format';
import { el, fold, icon, smallTable, table, type TableCell, type TableColumn } from './ui';

export interface Context {
  fileName: string;
  sheetName: string | null;
  columns: readonly Column[];
  leftOut: readonly string[];
  choice: Choice;
  options: Options;
  prices: { first: number; last: number };
  /** The reader's own day, as a day number. */
  today: number;
}

/** The newest price list is called old when it is this many days behind the reader's own day. */
const OLD_LIST = 45;

export const ROLE_WORDS: Record<Role, string> = {
  pharmacy: 'Pharmacy',
  payer: 'Payer',
  code: 'Drug code (NDC)',
  quantity: 'Quantity',
  unit: 'Unit of the quantity',
  paid: 'Paid',
  patientPart: 'Patient’s part',
  fee: 'Fee',
  date: 'Fill date',
  status: 'Claim status',
};

const ROW_WORDS: Record<RowEnd, string> = {
  counted: 'Counted as claims',
  paired: 'Reversals and the claims they reverse, which cancel out',
  negative: 'Payments below zero with no claim to match in this file',
  marked: 'Marked reversed, void or canceled',
  rejected: 'Marked rejected or denied',
  noPaid: 'No paid amount written',
  badPaid: 'A paid amount that is not a number',
  total: 'Rows of totals',
  other: 'Blank rows, repeated headings and notes',
};

const PRICE_WORDS: Record<PriceEnd, string> = {
  priced: 'Set beside the public price',
  notListed: 'The drug code is not on the public list',
  noCode: 'No drug code written',
  badCode: 'What is written is not a drug code',
  rounded: 'A spreadsheet rounded the code, so digits are lost',
  twoReadings: 'Ten digits that fit two codes on the list',
  notThatWeek: 'The list had no price for the code that week',
  noQuantity: 'No quantity to multiply the price by',
  otherUnit: 'The file counts in another unit than the price',
  packages: 'The quantity looks like a count of packages',
  noDate: 'No fill date that can be read',
  before: 'Filled before the first price list held here',
};

const FEW_WORDS = 'Few claims';
const SHOWN_PAIRS = 10;
const SHOWN_DRUGS = 150;

const perClaim = (sums: Sums): string => (sums.claims < FEW ? FEW_WORDS : usd(sums.paid / sums.claims));

function againstCell(sums: Sums): TableCell {
  if (sums.priced === 0) return 'No price';
  if (sums.priced < FEW) return { text: FEW_WORDS, sub: `on ${num(sums.priced)}` };
  return { text: against(sums.pricedPaid, sums.publicValue), sub: `on ${plural(sums.priced, 'claim')}` };
}

const partly = (some: number, all: number): string | undefined => (some === all ? undefined : `on ${plural(some, 'claim')}`);

/** The groups by name, and those of a few claims added up in one line, so that no small group is named. */
function named(lines: Line[], one: string, many: string): Line[] {
  const few = lines.filter((line) => line.name !== '' && !isNamed(line));
  if (!few.length) return lines;
  const sum = { ...few[0]!, name: `${plural(few.length, one, many)} with fewer than ${FEW} claims` };
  for (const line of few.slice(1)) for (const key of Object.keys(line) as (keyof Line)[]) if (key !== 'name') sum[key] += line[key];
  return [...lines.filter((line) => !few.includes(line)), sum];
}
const pharmaciesOf = (result: Comparison): Line[] => named(result.pharmacies, 'pharmacy', 'pharmacies');
const payersOf = (result: Comparison): Line[] => named(result.payers, 'payer', 'payers');

/** What is said in place of a table, for a column that cannot be one of pharmacies or payers. */
export function mixedWords(which: 'pharmacy' | 'payer', { values, rows }: Mixed): string {
  const [one, many] = which === 'pharmacy' ? ['pharmacy', 'pharmacies'] : ['payer', 'payers'];
  return `The column chosen for the ${one} has ${num(values)} different values on ${num(rows)} rows. It looks like people or numbers, not ${many}, so no table is made of it. Choose another column, or none.`;
}

function groupTable(which: 'pharmacy' | 'payer', result: Comparison, context: Context): HTMLElement {
  const pharmacy = which === 'pharmacy';
  const mixed = result.mixed[which];
  if (mixed) return el('p', { class: 'k-note', id: `pp-by-${which}` }, mixedWords(which, mixed));
  const lines = pharmacy ? pharmaciesOf(result) : payersOf(result);
  const priced = result.total.priced > 0;
  const fees = context.choice.fee !== undefined;
  const columns: TableColumn[] = [{ label: pharmacy ? 'Pharmacy' : 'Payer' }, { label: 'Claims' }, { label: 'Paid' }, { label: 'Paid per claim' }];
  if (priced) columns.push({ label: 'Against public price' });
  if (fees) columns.push({ label: 'Fees' }, { label: 'Paid, less fees' });
  const row = (name: string, line: Sums): TableCell[] => {
    const cells: TableCell[] = [name, num(line.claims), usd(line.paid), perClaim(line)];
    if (priced) cells.push(againstCell(line));
    if (fees) {
      const sub = partly(line.withFee, line.claims);
      cells.push(line.withFee ? { text: usd(line.fees), sub } : 'None written', line.withFee ? { text: usd(line.afterFee), sub } : 'None written');
    }
    return cells;
  };
  const rows = lines.map((line: Line) => row(line.name || (pharmacy ? 'No pharmacy written' : 'No payer written'), line));
  if (lines.length > 1) rows.push(row('All claims', result.total));
  const point = pharmacy
    ? [
        'Paid per claim depends on which drugs a pharmacy fills.',
        priced && 'The column beside it depends on that less: it holds each claim against the price of its own drug.',
        fees && 'Paid, less fees still holds the cost of the drugs. It is not what the health center keeps.',
      ]
    : ['A plan pays under a contract, and this file does not hold the contract. A difference here is a question to ask, and no proof that a payment was wrong.'];
  return table(`pp-by-${which}`, pharmacy ? 'By pharmacy' : 'By payer', point.filter(Boolean).join(' '), columns, rows);
}

/** The codes under a drug's name. A drug that is not on the public list has its code for a name, so nothing stands under it. */
const codesOf = (drug: DrugLine): string => {
  const [first] = drug.codes;
  if (!first || dashed(first) === drug.name) return '';
  return drug.codeCount > 1 ? `${dashed(first)} and ${plural(drug.codeCount - 1, 'more code')}` : dashed(first);
};
const unitOf = (unit: DrugLine['unit']): string => (unit ? UNIT_WORDS[unit] : 'a unit');
const shortBy = (drug: DrugLine): number => drug.publicValue - drug.pricedPaid;

function underTable(result: Comparison): HTMLElement {
  const shown = result.under.slice(0, SHOWN_PAIRS);
  const rest = result.under.length - shown.length;
  return table(
    'pp-under',
    'Paid less than the public price',
    'All claims for the drug together, whoever filled or paid them. The largest difference in dollars comes first. A contract can set a payment below this price, so a gap is a question to ask and not a debt.',
    [{ label: 'Drug' }, { label: 'Claims' }, { label: 'Paid for a unit' }, { label: 'Public price' }, { label: 'Difference in all' }],
    shown.map((drug) => [
      { text: drug.name, sub: codesOf(drug) },
      num(drug.priced),
      { text: each(drug.pricedPaid / MONEY_PARTS / drug.pricedUnits), sub: unitOf(drug.unit) },
      { text: each(drug.publicValue / MONEY_PARTS / drug.pricedUnits), sub: unitOf(drug.unit) },
      usd(shortBy(drug)),
    ]),
    rest > 0 && el('p', { class: 'k-note' }, `${plural(rest, 'more drug')} ${rest === 1 ? 'is' : 'are'} in the saved tables.`),
  );
}

function pairTable(which: 'pharmacy' | 'payer', pairs: Pair[]): HTMLElement {
  const pharmacy = which === 'pharmacy';
  const shown = pairs.slice(0, SHOWN_PAIRS);
  const rest = pairs.length - shown.length;
  const side = (one: Pair['less']): TableCell => ({ text: each(one.perUnit), sub: [one.name, `on ${plural(one.claims, 'claim')}`] });
  return table(
    `pp-apart-${which}`,
    pharmacy ? 'One drug, paid differently by pharmacy' : 'One drug, paid differently by payer',
    `At least ${FEW} claims on each side, and at least ${Math.round(APART * 100)}% between the two. The difference in all is the difference for a unit times the units on the side paid less. Different plans, fill sizes and dates can explain it.`,
    [{ label: 'Drug' }, { label: 'Paid less for a unit', words: true }, { label: 'Paid more for a unit', words: true }, { label: 'Difference in all' }],
    shown.map((pair) => [{ text: pair.drug, sub: `Priced for ${pair.unit ? { EA: 'each one', ML: 'a milliliter', GM: 'a gram' }[pair.unit] : 'a unit'}` }, side(pair.less), side(pair.more), usd(pair.gap)]),
    rest > 0 && el('p', { class: 'k-note' }, `${plural(rest, 'more drug')} ${rest === 1 ? 'is' : 'are'} in the saved tables.`),
  );
}

function stat(label: string, value: string, note = ''): HTMLElement {
  return el('div', {}, el('dt', {}, label), el('dd', {}, value, note !== '' && el('span', { class: 'k-tool-stat-note' }, note)));
}

/** The short summary: what a person would say aloud at the meeting. */
export function sayings(result: Comparison, context: Context): string[] {
  const { total, rows, price } = result;
  const { choice, options, prices } = context;
  const out: string[] = [];
  // What "paid" means here comes before any figure that rests on it.
  if (choice.patientPart !== undefined) out.push('Paid here is what the plan and the patient paid together.');
  if (choice.fee !== undefined && options.fee === 'out') out.push('You said the fee was already taken out, so it was added back.');
  if (total.priced > 0) {
    out.push(
      `${num(total.priced)} of ${plural(total.claims, 'claim')} could be set beside the public price. ${total.priced === 1 ? 'It was' : 'They were'} paid ${usd(total.pricedPaid)}. The same units at the public price come to ${usd(total.publicValue)}.`,
    );
  } else if (choice.code === undefined) out.push('No drug code column was chosen, so no claim is set beside the public price.');
  else out.push('No claim could be set beside the public price. The list further down says why.');
  if (result.under.length) {
    const gap = result.under.reduce((sum, drug) => sum + shortBy(drug), 0);
    out.push(`${plural(result.under.length, 'drug')} with ${FEW} claims or more ${result.under.length === 1 ? 'was' : 'were'} paid less than the public price in all, by ${usd(gap)} together.`);
  }
  const apart = [
    [result.apart.pharmacy.length, 'from one pharmacy to another'],
    [result.apart.payer.length, 'from one payer to another'],
  ].filter(([count]) => (count as number) > 0) as [number, string][];
  if (apart.length) out.push(`Payment for the same drug differs by ${Math.round(APART * 100)}% or more ${apart.map(([count, words]) => `${words} for ${plural(count, 'drug')}`).join(', and ')}.`);
  if (total.withFee > 0) out.push(`Fees come to ${usd(total.fees)}${total.withFee >= FEW ? `, or ${usd(total.fees / total.withFee)} for each claim that has one` : ''}.`);
  if (rows.paired.rows || rows.negative.rows) {
    const parts: string[] = [];
    if (rows.paired.rows) parts.push(`${plural(rows.paired.rows / 2, 'reversal')} matched a claim, and both rows were set aside.`);
    if (rows.negative.rows) parts.push(`${plural(rows.negative.rows, 'reversal')} of ${usd(rows.negative.paid)} matched no claim in this file. ${rows.negative.rows === 1 ? 'It is in no average and is' : 'They are in no average and are'} not taken off the total paid.`);
    out.push(parts.join(' '));
  }
  if (rows.negative.rows > Math.max(4, total.claims / 50) && !(choice.fee !== undefined && options.fee === 'out')) {
    out.push('Many payments below zero match no claim. If the paid column holds what is left after a fee, go back, choose the fee column, and say it was paid after the fee.');
  }
  if (rows.badPaid.rows) out.push(`${plural(rows.badPaid.rows, 'row')} ${rows.badPaid.rows === 1 ? 'has' : 'have'} a paid amount that is not a number, so ${rows.badPaid.rows === 1 ? 'it is' : 'they are'} not counted.`);
  const unknown = result.status.filter((one) => !one.known);
  if (unknown.length) {
    const words = unknown.filter((one) => one.word !== '').map((one) => one.word);
    out.push(`The status column has words this page does not know${words.length ? ` (${words.join(', ')})` : ''}. Those rows are counted as claims.`);
  }
  if (price.packages.rows) out.push(`${plural(price.packages.rows, 'claim')} ${price.packages.rows === 1 ? 'has' : 'have'} a quantity that looks like a count of packages, so ${price.packages.rows === 1 ? 'it is' : 'they are'} not set beside the public price.`);
  if (result.afterLast) out.push(`${plural(result.afterLast, 'claim')} ${result.afterLast === 1 ? 'was' : 'were'} filled after the newest price list held here ran out, and ${result.afterLast === 1 ? 'is' : 'are'} compared with that list, of ${dayWords(prices.last)}.`);
  if (choice.date === undefined && total.priced > 0) out.push(`No fill date column was chosen, so every claim is compared with the newest list, of ${dayWords(prices.last)}.`);
  if (choice.code !== undefined && context.today - prices.last > OLD_LIST) out.push(`The newest list here is from ${dayWords(prices.last)}.`);
  return out;
}

/** Notes on the amounts themselves, each only where it applies. */
function amountNotes(result: Comparison): string[] {
  const out: string[] = [];
  if (result.noPatientPart) out.push(`On ${plural(result.noPatientPart, 'claim')} the patient’s part is blank. Nothing was added for ${result.noPatientPart === 1 ? 'it' : 'them'}.`);
  if (result.noFee) out.push(`On ${plural(result.noFee, 'claim')} the fee is blank. A blank is not a fee of zero, so ${result.noFee === 1 ? 'it is' : 'they are'} left out of the fee columns.`);
  if (result.feesNegative) out.push('The file writes its fees as amounts below zero. They are shown here without the minus sign.');
  if (result.zeroPaid) out.push(`${plural(result.zeroPaid, 'claim')} ${result.zeroPaid === 1 ? 'has' : 'have'} a payment of zero. ${result.zeroPaid === 1 ? 'It is' : 'They are'} counted.`);
  return out;
}

const CODE_WORDS: [keyof Comparison['codes'], string][] = [
  ['whole', 'Written as 11 digits'],
  ['dashes', 'Written with dashes, which say where the zeros go'],
  ['zeros', 'Short of 11 digits, with the zeros put back in front'],
  ['ten', 'Ten digits with one place for the missing zero that is on the list'],
];

export function drawReport(result: Comparison, context: Context, act: { packages(): void; print(): void; save(): void }): HTMLElement[] {
  const { total, rows, price } = result;
  const from = context.sheetName ? `${context.fileName}, sheet ${context.sheetName}` : context.fileName;
  const notes = amountNotes(result);
  const button = (name: string, words: string, onClick: () => void, main = false): HTMLElement => {
    const made = el('button', { type: 'button', class: `btn ${main ? 'accent' : 'ghost'}` }, icon(name), words);
    made.addEventListener('click', onClick);
    return made;
  };

  const head = el(
    'div',
    { class: 'pp-head' },
    el('div', { class: 'pp-head-say' }, el('span', { class: 'pp-paper' }, 'Contract pharmacy payments'), el('strong', { class: 'pp-period' }, result.period ? `Claims filled ${periodWords(result.period.first, result.period.last)}` : 'Every claim in the file'), el('span', { class: 'small muted pp-from' }, `From ${from}`)),
    el('div', { class: 'pp-take' }, button('print', 'Print', act.print), button('save', 'Save the tables', act.save, true)),
  );
  const stats = el(
    'dl',
    { class: 'k-tool-stats' },
    stat('Claims counted', num(total.claims), `of ${plural(Object.values(rows).reduce((sum, one) => sum + one.rows, 0) - rows.other.rows, 'row')} with something in them`),
    stat('Paid', usd(total.paid)),
    stat('Paid per claim', perClaim(total)),
    stat('Against the public price', total.priced >= FEW ? against(total.pricedPaid, total.publicValue) : total.priced ? FEW_WORDS : 'No price', total.priced ? `on ${plural(total.priced, 'claim')}` : ''),
  );
  const summary = el('ul', { class: 'pp-said' }, ...sayings(result, context).map((line) => el('li', {}, line)));

  const out: (HTMLElement | false)[] = [head, stats, summary];
  if (context.choice.pharmacy !== undefined) out.push(groupTable('pharmacy', result, context));
  if (context.choice.payer !== undefined) out.push(groupTable('payer', result, context));

  if (context.choice.code !== undefined) {
    if (result.under.length) out.push(underTable(result));
    if (result.apart.pharmacy.length) out.push(pairTable('pharmacy', result.apart.pharmacy));
    if (result.apart.payer.length) out.push(pairTable('payer', result.apart.payer));
    if (!result.under.length && !result.apart.pharmacy.length && !result.apart.payer.length) {
      out.push(el('p', { class: 'k-note' }, `No drug with ${FEW} claims or more stands apart: none was paid less than the public price in all, and none differs by ${Math.round(APART * 100)}% or more between two pharmacies or two payers.`));
    }
  }

  // ---- The folds: what could not be matched, where every row went, and the whole list of drugs ----
  const priceRows = (Object.keys(PRICE_WORDS) as PriceEnd[]).filter((end) => price[end].rows > 0).map((end) => [PRICE_WORDS[end], num(price[end].rows), usd(price[end].paid)]);
  const canCount = price.packages.rows > 0 || context.options.packages;
  const packagesButton = canCount && el('button', { type: 'button', class: 'k-tool-link pp-packages' }, context.options.packages ? 'Set quantities that look like packages aside again' : 'Compare them all the same');
  if (packagesButton) packagesButton.addEventListener('click', act.packages);
  const codeRows = CODE_WORDS.filter(([how]) => result.codes[how] > 0).map(([how, words]) => [words, num(result.codes[how])]);
  const priceFold =
    context.choice.code !== undefined &&
    fold(
      'Claims with a public price, and claims without one',
      true,
      smallTable('Claims with a public price, and claims without one', ['What was found', 'Claims', 'Paid'], priceRows),
      price.packages.rows > 0 && el('p', { class: 'muted' }, 'Medicaid prices an inhaler by the gram and an insulin pen by the milliliter. A whole quantity of 10 or less, paid far above that price, is read as a count of packages. So is a whole number of small pens or syringes paid well under it.'),
      packagesButton,
      codeRows.length > 0 && el('h4', {}, 'How the drug codes were read'),
      codeRows.length > 0 && smallTable('How the drug codes were read', ['How the code is written', 'Claims'], codeRows),
      result.zerosLost && el('p', { class: 'muted' }, 'Many codes in this file are short and none starts with a zero. That is the mark of a spreadsheet that dropped the zeros in front, so they were put back.'),
    );
  const rowFold = fold(
    'Where every row of the file went',
    false,
    smallTable(
      'Where every row of the file went',
      ['Rows', 'How many', 'Paid column'],
      (Object.keys(ROW_WORDS) as RowEnd[]).filter((end) => rows[end].rows > 0).map((end) => [ROW_WORDS[end], num(rows[end].rows), end === 'total' || end === 'other' ? 'Not added' : usd(rows[end].paid)]),
    ),
    result.status.length > 0 && el('h4', {}, 'The claim status column'),
    result.status.length > 0 &&
      smallTable(
        'The claim status column',
        ['What it says', 'Rows', 'Read as'],
        result.status.map((one) => [one.word || `Other words, each on fewer than ${FEW} rows`, num(one.rows), one.read === 'counted' ? 'A claim' : one.read === 'marked' ? 'Reversed' : 'Rejected']),
      ),
  );
  const drugFold =
    result.drugs.length > 0 &&
    fold(
      `Every drug with ${FEW} claims or more`,
      false,
      table(
        'pp-drugs',
        `Every drug with ${FEW} claims or more`,
        null,
        [{ label: 'Drug' }, { label: 'Claims' }, { label: 'Paid' }, { label: 'Paid per claim' }, { label: 'Paid for a unit' }, { label: 'Public price' }],
        result.drugs.slice(0, SHOWN_DRUGS).map((drug) => [
          { text: drug.name, sub: codesOf(drug) },
          num(drug.claims),
          usd(drug.paid),
          perClaim(drug),
          drug.unitClaims >= FEW ? { text: each(drug.unitPaid / MONEY_PARTS / drug.units), sub: unitOf(drug.unit) } : drug.unitClaims ? FEW_WORDS : 'No quantity',
          drug.pricedUnits > 0 ? { text: each(drug.publicValue / MONEY_PARTS / drug.pricedUnits), sub: unitOf(drug.unit) } : 'No price',
        ]),
        el('p', { class: 'k-note' }, [result.drugs.length > SHOWN_DRUGS && `The first ${num(SHOWN_DRUGS)} of ${num(result.drugs.length)} drugs are shown. The rest are in the saved tables.`, fewDrugs(result)].filter(Boolean).join(' ')),
      ),
    );
  const made = (Object.keys(ROLE_WORDS) as Role[]).filter((role) => context.choice[role] !== undefined).map((role) => [ROLE_WORDS[role], context.columns.find((one) => one.column === context.choice[role])?.heading ?? '']);
  const madeFold = fold(
    'The columns this was made from',
    false,
    smallTable('The columns this was made from', ['Read as', 'Heading in the file'], made, true),
    ...notes.map((note) => el('p', { class: 'muted' }, note)),
    context.leftOut.length > 0 && el('p', { class: 'muted' }, `Left out, because they look like columns about people: ${context.leftOut.join(', ')}.`),
  );
  out.push(el('div', { class: 'k-tool-folds' }, priceFold, drugFold, rowFold, madeFold));
  out.push(
    el(
      'p',
      { class: 'k-note' },
      `Public price: NADAC, Medicaid’s average of what pharmacies pay to buy a drug, from the weekly lists of ${periodWords(context.prices.first, context.prices.last)}. It is not a 340B price, and it is not what a plan owes. No average is shown for fewer than ${FEW} claims.`,
    ),
  );
  return out.filter((part): part is HTMLElement => part instanceof HTMLElement);
}

function fewDrugs({ fewDrugs: few }: Comparison): string {
  return few.drugs ? `${plural(few.drugs, 'more drug')} had fewer than ${FEW} claims each: ${plural(few.claims, 'claim')} in all, paid ${usd(few.paid)}.` : '';
}

// ---------- The saved tables ----------

const plainMoney = (parts: number): string => (Math.round(parts / (MONEY_PARTS / 100)) / 100 || 0).toFixed(2);
const plainEach = (dollars: number): string => dollars.toFixed(5);

/** One row for each line of each table, all under one row of headings, so a spreadsheet can filter it. */
export function savedRows(result: Comparison, context: Context): string[][] {
  const headings = ['Table', 'Pharmacy or payer', 'Drug', 'Drug codes', 'Unit', 'Claims', 'Paid', 'Paid per claim', 'Units', 'Paid for a unit', 'Claims with a public price', 'Paid on those claims', 'Public price for the same units', 'Public price for a unit', 'Claims with a fee', 'Fees', 'Paid, less fees'];
  const some = (claims: number, value: () => string): string => (claims >= FEW ? value() : '');
  const sums = (line: Sums): Record<string, string> => ({
    Claims: String(line.claims),
    Paid: plainMoney(line.paid),
    'Paid per claim': some(line.claims, () => plainMoney(line.paid / line.claims)),
    'Claims with a public price': String(line.priced),
    'Paid on those claims': line.priced ? plainMoney(line.pricedPaid) : '',
    'Public price for the same units': line.priced ? plainMoney(line.publicValue) : '',
    ...(context.choice.fee === undefined ? {} : { 'Claims with a fee': String(line.withFee), Fees: line.withFee ? plainMoney(line.fees) : '', 'Paid, less fees': line.withFee ? plainMoney(line.afterFee) : '' }),
  });
  const rows: Record<string, string>[] = [];
  rows.push({ Table: 'All claims', ...sums(result.total) });
  for (const line of pharmaciesOf(result)) if (context.choice.pharmacy !== undefined) rows.push({ Table: 'By pharmacy', 'Pharmacy or payer': line.name || 'No pharmacy written', ...sums(line) });
  for (const line of payersOf(result)) if (context.choice.payer !== undefined) rows.push({ Table: 'By payer', 'Pharmacy or payer': line.name || 'No payer written', ...sums(line) });
  for (const drug of result.drugs) {
    rows.push({
      Table: 'By drug',
      Drug: drug.name,
      'Drug codes': drug.codeCount > drug.codes.length ? `${drug.codes.map(dashed).join(' ')} and ${drug.codeCount - drug.codes.length} more` : drug.codes.map(dashed).join(' '),
      Unit: drug.unit ?? '',
      ...sums(drug),
      Units: drug.unitClaims ? String(Math.round(drug.units * 1000) / 1000) : '',
      'Paid for a unit': some(drug.unitClaims, () => plainEach(drug.unitPaid / MONEY_PARTS / drug.units)),
      'Public price for a unit': drug.pricedUnits > 0 ? plainEach(drug.publicValue / MONEY_PARTS / drug.pricedUnits) : '',
    });
  }
  if (result.fewDrugs.drugs) rows.push({ Table: 'By drug', Drug: `${result.fewDrugs.drugs} drugs with fewer than ${FEW} claims`, Claims: String(result.fewDrugs.claims), Paid: plainMoney(result.fewDrugs.paid) });
  for (const [title, pairs] of [
    ['One drug, two pharmacies', result.apart.pharmacy],
    ['One drug, two payers', result.apart.payer],
  ] as const) {
    for (const pair of pairs) {
      for (const side of [pair.less, pair.more]) rows.push({ Table: title, 'Pharmacy or payer': side.name, Drug: pair.drug, Unit: pair.unit ?? '', Claims: String(side.claims), Units: String(Math.round(side.units * 1000) / 1000), 'Paid for a unit': plainEach(side.perUnit) });
    }
  }
  if (context.choice.code !== undefined) for (const end of Object.keys(PRICE_WORDS) as PriceEnd[]) if (result.price[end].rows) rows.push({ Table: 'Public price', Drug: PRICE_WORDS[end], Claims: String(result.price[end].rows), Paid: plainMoney(result.price[end].paid) });
  for (const end of Object.keys(ROW_WORDS) as RowEnd[]) if (result.rows[end].rows) rows.push({ Table: 'Rows of the file', Drug: ROW_WORDS[end], Claims: String(result.rows[end].rows), Paid: end === 'total' || end === 'other' ? '' : plainMoney(result.rows[end].paid) });
  return [headings, ...rows.map((row) => headings.map((heading) => row[heading] ?? ''))];
}

