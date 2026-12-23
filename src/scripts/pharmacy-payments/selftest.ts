// The tool's test of itself. Before it reads a person's file, the worker compares the made-up file with
// the short price list written here, and the page holds what comes back to the answer below. A copy of
// the tool that has been changed or damaged gives another answer, and the page stops before it reads
// anything. The short list is a part of Medicaid's own, five weeks of it for the drugs in the made-up
// file, and it stays as it is when the full list is brought up to date.
import type { Comparison } from './engine/compare';

export const TEST_LIST = `2026-11-04 2026-11-11 2026-11-18 2026-11-25 2026-12-02
TRULICITY 1.5 MG/0.5 ML PEN|M|0,t150x 2,72f|19xx4
HUMALOG 100 UNIT/ML KWIKPEN|M|0,lsb5 2,-51|1pq6v
ELIQUIS 5 MG TABLET|E|0,bu1c 2,-19|1u7t9
ENTRESTO 24 MG-26 MG TABLET|E|0,ougv 2,-46|1ah81s
LANTUS SOLOSTAR 100 UNIT/ML|M|0,d7n5 2,-3f|1giwgh
ALBUTEROL HFA 90 MCG INHALER|G|0,39fw 2,-22h|1jk46v
AMOXICILLIN 400 MG/5 ML SUSP|M|0,2lb 2,-5|1jm8dp
ATORVASTATIN 20 MG TABLET|E|0,27e 2,-h|1jo5ou
OZEMPIC 0.25-0.5 MG/DOSE (2 MG/3 ML) PEN|M|0,jrmyh 2,1mr|2sv7up
BUPRENORPHINE 8 MG TABLET SL|E|0,18cb 2,-13l|3rxl7r
FARXIGA 10 MG TABLET|E|0,pvtr 2,-5q|54xopy
PREDNISONE 20 MG TABLET|E|0,4z7 2,7|69387d
LEVOTHYROXINE 50 MCG TABLET|E|0,33a 2,6n|695psm
METFORMIN HCL 500 MG TABLET|E|0,157 2,-1|69h92h
LISINOPRIL 10 MG TABLET|E|0,1dx 2,9|9rw1x9
JARDIANCE 25 MG TABLET|E|0,nze5 2,-4h|9vg3z6
MONTELUKAST SOD 10 MG TABLET|E|0,3c1 2,-e|eymg7x
SERTRALINE HCL 50 MG TABLET|E|0,2os 2,1v|eymp8x
TRIAMCINOLONE 0.1% CREAM|G|0,22f 2,f|l1hbybp
XARELTO 20 MG TABLET|E|0,15vnz 2,-53|n6hfaoa
LATANOPROST 0.005% EYE DROPS|M|0,3dcb 2,-wa|rgcrs0m
DESCOVY 200-25 MG TABLET|E|0,4gmir 2,-g|sgob98p
BIKTARVY 50-200-25 MG TABLET|E|0,853xn 2,v|sgocbqt`;

/** One line for a comparison: its claims, its money and what it found. */
export function answerOf(result: Comparison): string {
  const { total, rows, price, apart } = result;
  return [
    `claims ${total.claims}`,
    `paid ${total.paid}`,
    `fees ${total.fees}`,
    `priced ${total.priced}`,
    `public ${Math.round(total.publicValue)}`,
    `paired ${rows.paired.rows}`,
    `negative ${rows.negative.rows}`,
    `not listed ${price.notListed.rows}`,
    `packages ${price.packages.rows}`,
    `drugs ${result.drugs.length}`,
    `under ${result.under.length}`,
    `apart ${apart.pharmacy.length} and ${apart.payer.length}`,
  ].join(', ');
}

/** What the made-up file must give with the short list. A test holds this line to what the comparison really finds. */
export const TEST_ANSWER =
  'claims 611, paid 1760325600, fees 80580000, priced 581, public 1720411655, paired 38, negative 1, not listed 20, packages 10, drugs 20, under 2, apart 11 and 13';
