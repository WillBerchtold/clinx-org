/**
 * Who can act when a 340B law is broken, as the kit draws it: the rows of one law on its state's page, the table of
 * every law, and the map that leads to a state. The words for each answer stand here once, so that a "no", a silence and
 * an open question read the same on every page. The facts come from when-broken.ts.
 */
import { atlasMapSvg, type MapTile } from './atlas-map';
import { formatDate } from './data';
import { facetValues, type Cell, type Facets, type Source } from './kit';
import { listWords } from './hc-records';
import { getLaws, lawsPath, type KindInfo, type Law, type LawsData, type SueAnswer } from './laws';
import type { MapCard } from './state-map';
import { STATES } from './states';
import { BROKEN_PART, brokenId, whenBroken, type Broken } from './when-broken';

/** The day of the table of who can act: the latest day a law was read for it. */
export const brokenDay = (data: LawsData = getLaws()): string => formatDate(data.laws.map((l) => l.whoCanAct.readOn).sort().at(-1)!);
/** The table every answer comes from. */
export const brokenSource = (data: LawsData = getLaws()): Source => ({ href: '/data/#filings', label: 'The table of who can act (state-laws-who-can-act.csv)', date: brokenDay(data) });

/** A law by its bill, else its act, with the year: "HB 712 (2025)". A second bill, or a note in brackets, is left out. */
export function shortName(law: Law): string {
  const name = law.bill.split(/;| \(/)[0] || (law.act.length <= 40 ? law.act : law.citation);
  return new RegExp(`\\b${law.sessionYear}\\b`).test(name) ? name : `${name} (${law.sessionYear})`;
}

/**
 * Why a law has no letter: a later act wrote its words again, it is about reports alone, or it binds someone else than a
 * drug maker or a payer. `again` is for the second law on a page that the same act rewrote.
 */
export function noLetter({ law, rewrittenBy }: Pick<Broken, 'law' | 'rewrittenBy'>, again = false): string {
  if (rewrittenBy) {
    const act = shortName(rewrittenBy);
    return again ? `No letter. ${act} rewrote these words too: use its letter.` : `No letter, because a later act rewrote these words. Use the letter for ${act}.`;
  }
  const reports = law.kinds.includes('reporting') && law.kinds.every((k) => k === 'reporting' || k === 'study');
  return `No letter, because this law ${reports ? 'is about reporting' : `binds ${law.binds.charAt(0).toLowerCase()}${law.binds.slice(1)}`}.`;
}

/** What the law is about, in the words of a reader with a letter or a remittance in hand. */
export function aboutOf(b: Broken, kinds: readonly Pick<KindInfo, 'kind' | 'label'>[]): string {
  if (b.letter) return b.letter.maker && b.letter.payer ? 'Drug makers and payers' : b.letter.maker ? 'Drug makers' : 'Payers';
  return b.law.kinds.map((k) => kinds.find((i) => i.kind === k)!.label).join(', ');
}

// ---------- One law on its state's page ----------

/** What the law says when the clinic or the pharmacy asks whether it may go to court; and the same for both at once. */
export const COURT_SAYS: Record<SueAnswer, { one: string; both: string }> = {
  yes: { one: 'Yes. The law lets it go to court.', both: 'Yes. The law lets either go to court.' },
  no: { one: 'No. The law gives it no right to sue.', both: 'No. The law gives neither a right to sue.' },
  'not settled': { one: 'Not settled.', both: 'Not settled.' },
  'not said': { one: 'This law does not say.', both: 'This law does not say whether either may go to court.' },
};
export const NO_AGENCY = 'This law names none.';
/** Under the name of an office that has a part in the law, where the law does not say who enforces it. */
export const NO_ENFORCER = 'The law does not say who enforces it.';
/** Where no page of the office is listed for complaints: whom to ask, or that the law names nobody. */
export const NO_COMPLAINT = 'The law names no office to send one to.';
export const ASK_OFFICE = 'Ask the office named in the law where to send one.';
export const noComplaint = (b: Broken): string => (b.law.whoCanAct.agencies.length > 0 ? ASK_OFFICE : NO_COMPLAINT);
const AMOUNTS = ['The amount', 'A second amount', 'A third amount', 'A fourth amount', 'A fifth amount'];
/** How the line on who sets an amount opens where the law names a crime. It is a row of its own, not an amount. */
const CRIME = 'A crime.';

const lower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);
/**
 * What an office can do, after its name: "can write rules…". The table opens each line with the verb; a condition in front
 * of the verb goes between commas. A line that is a sentence of its own is not one of these, and gives nothing.
 */
export function canDo(can: string): string {
  if (/^The /.test(can)) return '';
  const first = /^((?:After|When|In) [^,]+), (.*)$/s.exec(can);
  return first ? `can, ${lower(first[1]!)}, ${first[2]!}` : `can ${lower(can)}`;
}
/** The same as a sentence: "Can write rules…". */
const canSay = (can: string): string => (canDo(can) ? `C${canDo(can).slice(1)}` : can);
/** The office that may look into a complaint, for a law whose complaint page was not found. */
export const looksInto = (b: Broken): string => (b.law.whoCanAct.complaint ? '' : b.law.whoCanAct.agencies.find((a) => /^(?:Look into|Take) .*complaint/.test(a.can))?.name ?? '');

/** What stands under the answer on going to court. A state's page says it once: a later law with the same words points to the `first`. */
const notSettled = (b: Broken, first?: Broken): string => (first ? `The same as for ${shortName(first.law)}, above.` : b.open);
/** Whether what a law leaves open stands under its answer on going to court, and not in the fold. */
export const openInAnswer = (b: Broken): boolean => b.beside || [b.law.whoCanAct.clinic, b.law.whoCanAct.pharmacy].includes('not settled');

/**
 * The rows of one law, in the order a reader needs them: the clinic, the pharmacy, who else can act, the amounts, where to
 * complain. `first` is an earlier law of the same page that leaves the same thing open, in the same words.
 */
export function lawRows(b: Broken, first?: Broken): { who: Cell; says: Cell }[] {
  const w = b.law.whoCanAct;
  const why = (a: SueAnswer): string => (a === 'yes' ? w.sueFor : a === 'not settled' || (a === 'no' && b.beside) ? notSettled(b, first) : '');
  const says = (a: SueAnswer, of: 'one' | 'both'): Cell => (why(a) ? { text: COURT_SAYS[a][of], sub: why(a) } : COURT_SAYS[a][of]);
  const rows: { who: Cell; says: Cell }[] =
    w.clinic === w.pharmacy
      ? [{ who: 'The clinic and the pharmacy', says: says(w.clinic, 'both') }]
      : [{ who: 'The clinic', says: says(w.clinic, 'one') }, { who: 'The pharmacy', says: says(w.pharmacy, 'one') }];
  if (w.agencies.length === 0) rows.push({ who: 'A state agency', says: NO_AGENCY });
  w.agencies.forEach((a, i) => {
    const sub = b.part ? NO_ENFORCER : b.agencyBy[i];
    rows.push({ who: a.name, says: sub ? { text: canSay(a.can), sub } : canSay(a.can) });
  });
  const [crimes, amounts] = [b.penalties.filter((p) => p.by.startsWith(CRIME)), b.penalties.filter((p) => !p.by.startsWith(CRIME))];
  amounts.forEach((p, i) => rows.push({ who: AMOUNTS[i]!, says: p.by ? { text: p.what, sub: p.by } : p.what }));
  if (crimes.length > 0) {
    const more = crimes[0]!.by.slice(CRIME.length).trim();
    // A crime whose own words hold a stop is a sentence of its own.
    const text = crimes.some((p) => /[;:]/.test(p.what)) ? crimes.map((p) => p.what).join('. ') : crimes.map((p, i) => (i === 0 ? p.what : lower(p.what))).join('; ');
    rows.push({ who: crimes.length === 1 ? 'A crime' : 'Crimes', says: more ? { text, sub: more } : text });
  }
  const asks = looksInto(b);
  rows.push({
    who: 'Where a complaint goes',
    says: w.complaint
      ? { text: w.complaint.to, href: w.complaint.url, label: `${w.complaint.to}, its page for complaints`, ...(w.complaint.note ? { sub: w.complaint.note } : {}) }
      : asks ? { text: `The ${asks} may look into one.`, sub: 'Ask that office where to send it.' } : noComplaint(b),
  });
  return rows;
}

/** The passages the answers rest on, each said once: the words on going to court, then the words on the amounts. */
export function lawPassages(b: Broken): { section: string; quote: string; text: string }[] {
  const seen = new Set<string>();
  return [...b.sue, ...b.penalties].filter((p) => p.quote !== '' && !seen.has(p.quote) && seen.add(p.quote)).map(({ section, quote, text }) => ({ section, quote, text }));
}
/** Passages of one saved text, together: the words, and the sections they stand in, in the order of the law. */
export interface QuotedText {
  text: string;
  words: string[];
  sections: string[];
  /** The sections as the source line prints them: the code's name once in a law, then "section" and the number. */
  at: string;
}
/** A section without the name of its code: "E2SSB 5981, section 5(4)", "HRS 481N-4" and "NMSA 1978, 26-1-27" each give the part before the number. */
const codeOf = (section: string): string => (/^(.*\bsection )\d/.exec(section) ?? /^(NMSA 1978, |\D*)\d/.exec(section))?.[1] ?? '';
/**
 * The passages of some laws of one page, by saved text. One that an earlier law shows is not shown again, and `again` is
 * that law; but a law whose every passage was shown shows them once more, so that no law stands there with a pointer alone.
 */
export function pagePassages(laws: readonly Broken[]): { quotes: QuotedText[]; again?: Broken }[] {
  const shown = new Map<string, Broken>();
  return laws.map((b) => {
    const quotes: QuotedText[] = [];
    let again: Broken | undefined;
    const passages = lawPassages(b);
    const repeat = passages.every((p) => shown.has(p.quote));
    for (const p of passages) {
      const before = repeat ? undefined : shown.get(p.quote);
      if (before) {
        again ??= before;
        continue;
      }
      if (!repeat) shown.set(p.quote, b);
      let q = quotes.find((x) => x.text === p.text);
      if (!q) quotes.push((q = { text: p.text, words: [], sections: [], at: '' }));
      q.words.push(p.quote);
      if (p.section !== '' && !q.sections.includes(p.section)) q.sections.push(p.section);
    }
    const codes = new Set<string>();
    for (const q of quotes) {
      q.at = q.sections.map((s) => {
        const code = codeOf(s);
        if (code === '' || !codes.has(code)) return codes.add(code), s;
        return `section ${s.slice(code.length)}`;
      }).join('; ');
    }
    return { quotes, ...(again ? { again } : {}) };
  });
}
/** What is left open, for the fold: nothing where the answer above already carries it. */
export const openInFold = (b: Broken): string => (openInAnswer(b) ? '' : b.open);

// ---------- Every law, in one table ----------

export const ANSWERS: Record<SueAnswer, string> = { yes: 'Yes', no: 'No', 'not settled': 'Not settled', 'not said': 'Not said' };
export const ORDER_TAG = 'Court order';
export const NONE_NAMED = 'None named';
export const NO_RULING = 'No ruling found';

export function brokenTable(data: LawsData = getLaws()): { rows: Record<string, Cell>[]; facets: Facets[] } {
  const all = whenBroken(data);
  return {
    rows: all.map((b) => {
      const s = b.standing;
      const agencies = b.law.whoCanAct.agencies.map((a) => a.name).join('; ');
      return {
        law: { text: b.name, href: `${lawsPath(b.law.state)}#${brokenId(b.law.lawId)}`, label: `${b.name}, ${shortName(b.law)}`, sub: shortName(b.law) },
        about: aboutOf(b, data.kinds),
        clinic: ANSWERS[b.law.whoCanAct.clinic],
        agency: b.part ? { text: agencies, sub: NO_ENFORCER } : agencies || NONE_NAMED,
        courts: s ? { text: s.cell, sub: formatDate(s.day), ...(s.kind === 'ordered' ? { tag: { label: ORDER_TAG, tone: 'warn' as const } } : {}) } : NO_RULING,
      };
    }),
    facets: all.map((b) => ({ clinic: b.law.whoCanAct.clinic.replace(' ', '-'), about: b.letter ? facetValues(...(b.letter.maker ? ['maker'] : []), ...(b.letter.payer ? ['payer'] : [])) : 'other' })),
  };
}

// ---------- The map ----------

export type Reach = 'clinic' | 'agency' | 'neither' | 'none';
const TONES: Record<Reach, Pick<MapTile, 'tone' | 'shade'>> = { clinic: { tone: 'has' }, agency: { tone: 'has', shade: 'lines' }, neither: { tone: 'has', shade: 'dots' }, none: { tone: 'none' } };
export const REACH_SAYS: Record<Reach, string> = {
  clinic: 'A law lets the clinic go to court',
  agency: 'An agency can act under a law',
  neither: 'A law that does not say who enforces it',
  none: 'No law in our table: the federal part',
};
export const REACH_KEY = (Object.keys(TONES) as Reach[]).map((r) => ({ ...TONES[r], label: REACH_SAYS[r] }));

export interface BrokenPlace {
  code: string;
  name: string;
  reach: Reach;
  laws: readonly Broken[];
  href: string;
}
/** The offices that can act on a breach. An office that only has a part in the law is not one. */
const enforcers = (b: Broken): string[] => (b.part ? [] : b.law.whoCanAct.agencies.map((a) => a.name));
/** The 50 states and the District of Columbia, A to Z by name, each with the most a law of it offers a clinic. */
export function brokenPlaces(data: LawsData = getLaws()): BrokenPlace[] {
  const all = whenBroken(data);
  return [...STATES].sort((a, b) => a.name.localeCompare(b.name, 'en')).map((s) => {
    const laws = all.filter((b) => b.law.state === s.code);
    const reach: Reach = laws.length === 0 ? 'none' : laws.some((b) => b.law.whoCanAct.clinic === 'yes') ? 'clinic' : laws.some((b) => enforcers(b).length > 0) ? 'agency' : 'neither';
    return { code: s.code, name: s.name, reach, laws, href: laws.length === 0 ? '#federal' : `${lawsPath(s.code)}#${BROKEN_PART}` };
  });
}
const inSentence = (p: BrokenPlace): string => (p.code === 'DC' ? 'the District of Columbia' : p.name);
export const placesWith = (all: readonly BrokenPlace[], reach: Reach): string => listWords(all.filter((p) => p.reach === reach).map(inSentence));

export function brokenMapSvg(all: readonly BrokenPlace[], id: string): string {
  const by = new Map(all.map((p) => [p.code, p]));
  return atlasMapSvg({
    id,
    title: 'Who can act when a 340B law is broken, by state',
    desc: `A map of the 50 states and the District of Columbia. A law lets the clinic go to court: ${placesWith(all, 'clinic')}. No law in our table: ${placesWith(all, 'none')}.`,
    tile: (s) => {
      const p = by.get(s.code)!;
      return { ...TONES[p.reach], href: p.href, label: REACH_SAYS[p.reach], card: true };
    },
  });
}
export const brokenCards = (all: readonly BrokenPlace[]): MapCard[] =>
  all.map((p) => {
    if (p.reach === 'none') return { code: p.code, name: p.name, note: 'No 340B law in our table. The federal dispute process is open to a clinic here.' };
    const agencies = [...new Set(p.laws.flatMap(enforcers))];
    const parts = p.laws.filter((b) => b.part);
    const offices = agencies.length > 0 ? [] : [...new Set(p.laws.flatMap((b) => b.law.whoCanAct.complaint?.to ?? []))];
    const kinds = p.laws.map((b) => b.standing?.kind);
    const note = [
      p.reach === 'clinic' ? 'A law lets the clinic go to court.' : '',
      agencies.length > 0 ? `Can act: ${agencies.join('; ')}.` : parts.length > 0 ? [...parts.map((b) => b.part), NO_ENFORCER].join(' ') : 'No agency is named.',
      offices.length > 0 ? `Complaints go to: ${listWords(offices)}.` : '',
      kinds.includes('ordered') || kinds.includes('hold') ? 'A court has ruled against a law here.' : '',
      kinds.includes('hold') ? 'The order is reported to be on hold.' : '',
    ].filter(Boolean).join(' ');
    return { code: p.code, name: p.name, note };
  });
