// The comparison worked out a second time, for the tests only. It shares no code with the tool. It takes
// Medicaid's own rows as Medicaid writes them (fixtures/nadac-rows.csv), and counts in whole numbers of a
// ten-millionth of a dollar, so nothing is rounded on the way.
import type { PlainClaim } from './layouts';

interface Price {
  asOf: string;
  name: string;
  unit: string;
  each: bigint;
}
const TEN_MILLIONTHS = 10_000_000n;

/** "487.62033" as ten-millionths. */
function exact(text: string): bigint {
  const [whole = '0', part = ''] = text.split('.');
  return BigInt(whole) * TEN_MILLIONTHS + BigInt(part.padEnd(7, '0').slice(0, 7));
}

export function readRows(csvText: string): Map<string, Price[]> {
  const out = new Map<string, Price[]>();
  for (const line of csvText.trim().split(/\r?\n/).slice(1)) {
    const cells = [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => m[1]?.replaceAll('""', '"') ?? m[2] ?? '');
    const [name = '', code = '', price = '', , unit = '', asOf = ''] = cells;
    const [month, day, year] = asOf.split('/');
    out.set(code, [...(out.get(code) ?? []), { asOf: `${year}-${month}-${day}`, name, unit, each: exact(price) }]);
  }
  for (const prices of out.values()) prices.sort((a, b) => a.asOf.localeCompare(b.asOf));
  return out;
}

/** What one pen holds, in thousandths of a milliliter, from the end of its name: "TRULICITY 1.5 MG/0.5 ML PEN". A whole one when the name does not say. */
function penSize(name: string): bigint {
  const [size, unit] = name.slice(name.lastIndexOf('/') + 1).split(' ');
  return unit === 'ML' && Number(size) > 0 ? BigInt(Math.round(Number(size) * 1000)) : 1000n;
}

interface Tally {
  claims: number;
  paid: bigint;
  priced: number;
  pricedPaid: bigint;
  worth: bigint;
  fees: bigint;
}
interface UnitTally {
  claims: number;
  /** Thousandths of a unit. */
  units: bigint;
  paid: bigint;
}
export interface Second {
  all: Tally;
  pharmacy: Map<string, Tally>;
  payer: Map<string, Tally>;
  drug: Map<string, Tally>;
  /** Drug, then pharmacy or payer. */
  byUnit: { pharmacy: Map<string, Map<string, UnitTally>>; payer: Map<string, Map<string, UnitTally>> };
  setAside: { reversalPairs: number; reversalsLeft: number; reversedMark: number; rejected: number; noPayment: number };
  notPriced: { notListed: number; packages: number; otherUnit: number };
}

export interface How {
  /** The patient's part is a column of its own, and has to be added. */
  addPatient: boolean;
  /** The fee was already taken out of the payment. */
  feeOut: boolean;
}

export function second(claims: readonly PlainClaim[], prices: Map<string, Price[]>, how: How): Second {
  const cents = (value: number): bigint => BigInt(value) * 100_000n;
  const whole = (c: PlainClaim): bigint => cents(c.paid!) + (how.addPatient ? cents(c.patient) : 0n) + (how.feeOut ? cents(c.fee) : 0n);
  const aside = { reversalPairs: 0, reversalsLeft: 0, reversedMark: 0, rejected: 0, noPayment: 0 };
  const notPriced = { notListed: 0, packages: 0, otherUnit: 0 };

  // Sort the rows into those that count, one kind at a time.
  let rest = claims.filter((c) => c.paid !== null);
  aside.noPayment = claims.length - rest.length;
  const refused = rest.filter((c) => c.status === 'Rejected');
  aside.rejected = refused.length;
  rest = rest.filter((c) => !refused.includes(c));
  const isBack = (c: PlainClaim): boolean => whole(c) < 0n || Number(c.quantity) < 0;
  const back = rest.filter(isBack);
  let kept = rest.filter((c) => !isBack(c));
  const marked = kept.filter((c) => c.status === 'Reversed');
  kept = kept.filter((c) => !marked.includes(c));

  const gone = new Set<PlainClaim>();
  for (const reversal of back) {
    const like = (c: PlainClaim): boolean => !gone.has(c) && c.pharmacy === reversal.pharmacy && c.payer === reversal.payer && c.code === reversal.code && Math.abs(Number(c.quantity)) === Math.abs(Number(reversal.quantity)) && Math.abs(c.paid!) === Math.abs(reversal.paid!);
    // A claim the file marks as reversed is the one a reversal belongs to.
    const alike = marked.some(like) ? marked.filter(like) : kept.filter(like);
    const before = alike.filter((c) => c.day <= reversal.day);
    const newest = before.reduce<PlainClaim | undefined>((a, b) => (a && a.day > b.day ? a : b), undefined) ?? alike.at(-1);
    if (newest) {
      gone.add(newest);
      aside.reversalPairs++;
    } else aside.reversalsLeft++;
  }
  aside.reversedMark = marked.filter((c) => !gone.has(c)).length;

  const none = (): Tally => ({ claims: 0, paid: 0n, priced: 0, pricedPaid: 0n, worth: 0n, fees: 0n });
  const out: Second = { all: none(), pharmacy: new Map(), payer: new Map(), drug: new Map(), byUnit: { pharmacy: new Map(), payer: new Map() }, setAside: aside, notPriced };
  const at = <T>(map: Map<string, T>, key: string, make: () => T): T => {
    if (!map.has(key)) map.set(key, make());
    return map.get(key)!;
  };
  for (const claim of kept) {
    if (gone.has(claim)) continue;
    const paid = whole(claim);
    const thousandths = BigInt(Math.round(Number(claim.quantity) * 1000));
    const onList = prices.get(claim.code);
    let worth: bigint | null = null;
    let usable = true;
    if (!onList) notPriced.notListed++;
    else {
      const inForce = onList.filter((p) => p.asOf <= claim.day).at(-1)!;
      const value = (inForce.each * thousandths) / 1000n;
      if (claim.unit && claim.unit !== inForce.unit) {
        notPriced.otherUnit++;
        usable = false;
      } else if (!claim.unit && inForce.unit !== 'EA' && thousandths % 1000n === 0n && thousandths <= 10_000n && paid - 15n * TEN_MILLIONTHS >= 2n * value) {
        notPriced.packages++;
        usable = false;
      } else if (!claim.unit && inForce.unit === 'ML' && thousandths % 1000n === 0n && penSize(onList[0]!.name) < 1000n && 2000n * paid < value * (1000n + penSize(onList[0]!.name))) {
        // Counted in pens of less than a milliliter: the payment is nearer to what the pens hold.
        notPriced.packages++;
        usable = false;
      } else worth = value;
    }
    const drug = onList ? onList[0]!.name : claim.code;
    for (const tally of [out.all, at(out.pharmacy, claim.pharmacy, none), at(out.payer, claim.payer, none), at(out.drug, drug, none)]) {
      tally.claims++;
      tally.paid += paid;
      tally.fees += cents(claim.fee);
      if (worth !== null) {
        tally.priced++;
        tally.pricedPaid += paid;
        tally.worth += worth;
      }
    }
    if (!usable) continue;
    for (const side of ['pharmacy', 'payer'] as const) {
      const unit = at(at(out.byUnit[side], drug, () => new Map<string, UnitTally>()), claim[side], () => ({ claims: 0, units: 0n, paid: 0n }));
      unit.claims++;
      unit.units += thousandths;
      unit.paid += paid;
    }
  }
  return out;
}

/** Ten-millionths as dollars. */
export const inDollars = (value: bigint): number => Number(value) / 1e7;
