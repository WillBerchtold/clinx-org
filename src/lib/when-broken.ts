/**
 * Who can act when a 340B law is broken: what each law says of it, where the courts stand, and what the federal
 * dispute process covers.
 *
 * In plain words: whether a clinic or its pharmacy may go to court, which agency can act, the amounts and the page for a
 * complaint all come from the dataset (laws.ts, `whoCanAct`). What the dataset does not hold was read by hand and stands
 * in src/data/when-broken/when-broken.json: the court papers, the federal rule, one plain line on what a law leaves open
 * where the dataset's own is long, the passage each law's letter quotes and the section it stands in, and the laws that
 * give an office a part without saying who enforces them. Every paper carries its address, the day it was read and the
 * SHA-256 of the copy it was read in, where one was saved.
 *
 * It stops the build when the two disagree: when a law's own line on what it leaves open has changed since the short one
 * was written, or when a passage was taken from another copy of the law than the dataset's.
 */
import { createHash } from 'node:crypto';
import file from '../data/when-broken/when-broken.json';
import { getLaws, type Law, type LawPassage, type LawsData } from './laws';
import { STATES } from './states';

export const BROKEN_PATH = '/laws/when-broken/';
/** The part of a state's laws page, and of one law in it. */
export const BROKEN_PART = 'when-broken';
export const brokenId = (lawId: string): string => `broken-${lawId}`;

/** Where the courts stand on a law, by the last paper read. */
export const STANDINGS = {
  ordered: 'A court order limits it',
  hold: 'A ruling against it, reported to be on hold',
  part: 'A ruling on other parts of the act',
  upheld: 'Upheld, or judgment for the state',
  dismissed: 'Challenges dismissed',
  open: 'Not blocked, case open',
  again: 'Case open',
  suit: 'Case open',
} as const;
export type StandingKind = keyof typeof STANDINGS;

export interface Paper {
  /** What a link to it says. */
  what: string;
  href: string;
  /** The SHA-256 of the copy it was read in. Null where no copy was saved. */
  sha256: string | null;
  read: string;
}
/** Words of a paper, exactly as it prints them, and where in it they stand. */
export interface Quoted {
  paper: Paper;
  at: string;
  words: string;
}
export interface Standing {
  id: string;
  kind: StandingKind;
  /** The day of the paper that decides how the law stands (ISO). */
  day: string;
  /** A few words, for a table. */
  cell: string;
  /** The same in a sentence, and what happened. */
  lead: string;
  say: string;
  words: string;
  at: string;
  papers: readonly Paper[];
}
/** A court order against enforcing a law's delivery or payment rule, and how the law is counted. */
export interface Order {
  day: string;
  placed: string;
  why: string;
  words: string;
  at: string;
}
/** A passage of the law, and the section it stands in: "HRS 481N-2(a)". */
export interface Rule {
  words: string;
  at: string;
}
/** The passage of the law that a letter quotes: the rule on drug makers, the rule on payers, or both. */
export interface LetterRules {
  maker?: Rule;
  payer?: Rule;
  /** What a rule on payers is about, where it is not the payment by an insurer: Medicaid's payment, or a place in a network. */
  on?: 'medicaid' | 'network';
  /** The one office the letter goes to, where the law names others that act on something else. */
  office?: string;
  /** What to know before choosing the office, where the law names more than one that fits. */
  choice?: string;
}
export interface FederalFact {
  ask: string;
  say: string;
  from: readonly Quoted[];
}
/** One law, with everything the pages say about it when it is broken. */
export interface Broken {
  law: Law;
  /** The state's name. */
  name: string;
  standing: Standing | null;
  /** What the law leaves open, or what was not read, in one line. Empty where there is nothing to say. */
  open: string;
  /** True where that line limits a "no", and so stands beside the answer. */
  beside: boolean;
  /** The words on going to court. The parts of one sentence stand together. */
  sue: readonly LawPassage[];
  /** What the named office does, for a law that gives it a part and does not say who enforces the law. Empty elsewhere. */
  part: string;
  /** The amounts, each with a line on who sets it. The line is empty where the amount's own words say it. */
  penalties: readonly (LawPassage & { what: string; by: string })[];
  /** The rules its letter quotes. Null where the law binds neither a drug maker nor a payer. */
  letter: LetterRules | null;
}

interface RawQuote {
  paper: string;
  at: string;
  words: string;
}
interface RawRule {
  at: string;
  words: string;
  file: string;
  sha256: string;
}
interface Raw {
  read: string;
  courts: string;
  papers: Record<string, Paper>;
  standings: { id: string; standing: string; day: string; cell: string; lead: string; say: string; papers: string[]; words: string; at: string; placed?: string; why?: string }[];
  federal: { process: { ask: string; say: string; from: RawQuote[] }[]; filing: RawQuote; start: RawQuote[]; suing: RawQuote[]; penalty: { most: number; from: RawQuote[] }; payers: RawQuote[] };
  open: { id: string; from: string; say: string; beside?: boolean }[];
  amountsBy: Record<string, string[]>;
  letters: { id: string; on?: 'medicaid' | 'network'; office?: string; choice?: string; maker?: RawRule; payer?: RawRule }[];
  whole: { id: string; words: string }[];
  notEnforcing: { id: string; card: string }[];
}
const raw = file as unknown as Raw;
const stop = (what: string): never => {
  throw new Error(`When a law is broken: ${what}`);
};
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const day = (value: string, where: string): string => (DAY.test(value) ? value : stop(`${where} has "${value}" where a date belongs`));
const filled = (value: string, where: string): string => (value.trim() === value && value !== '' ? value : stop(`${where} is empty, or has a space at its end`));

/** The day the federal papers and the sections of the laws were read, and the day court papers were last looked for (ISO). */
export const FACTS_READ_ON = day(raw.read, 'the file');
export const COURTS_READ_ON = day(raw.courts, 'the courts');

const papers = new Map(
  Object.entries(raw.papers).map(([key, p]) => {
    if (!p.href.startsWith('https://')) stop(`the paper ${key} has no address`);
    if (p.sha256 !== null && !/^[0-9a-f]{64}$/.test(p.sha256)) stop(`the paper ${key} has a fingerprint that is not one`);
    day(p.read, `the paper ${key}`);
    filled(p.what, `the name of the paper ${key}`);
    return [key, p] as const;
  }),
);
const paperOf = (key: string): Paper => papers.get(key) ?? stop(`there is no paper "${key}"`);
const quoted = (q: RawQuote): Quoted => ({ paper: paperOf(q.paper), at: filled(q.at, `a passage of ${q.paper}`), words: filled(q.words, `a passage of ${q.paper}`) });

const standings = new Map(
  raw.standings.map((s) => {
    if (!(s.standing in STANDINGS)) stop(`${s.id} has the standing "${s.standing}"`);
    for (const part of [s.cell, s.lead, s.say, s.words, s.at]) filled(part, `a part of the court paper on ${s.id}`);
    if (s.papers.length === 0) stop(`${s.id} names no court paper`);
    if ((s.standing === 'ordered') !== Boolean(s.placed && s.why)) stop(`${s.id}: an order, and only an order, says how the law is counted`);
    const standing: Standing = { id: s.id, kind: s.standing as StandingKind, day: day(s.day, s.id), cell: s.cell, lead: s.lead, say: s.say, words: s.words, at: s.at, papers: s.papers.map(paperOf) };
    return [s.id, { standing, order: s.placed && s.why ? { day: s.day, placed: s.placed, why: s.why, words: s.words, at: s.at } : undefined }] as const;
  }),
);
if (standings.size !== raw.standings.length) stop('a law has two court entries');

/** The court order against enforcing a law's rule, where one is known. */
export const orderAgainst = (lawId: string): Order | undefined => standings.get(lawId)?.order;

export const FEDERAL = {
  process: raw.federal.process.map((f): FederalFact => ({ ask: filled(f.ask, 'a federal fact'), say: filled(f.say, f.ask), from: f.from.map(quoted) })),
  filing: quoted(raw.federal.filing),
  start: raw.federal.start.map(quoted),
  suing: raw.federal.suing.map(quoted),
  penalty: { most: raw.federal.penalty.most, from: raw.federal.penalty.from.map(quoted) },
  payers: raw.federal.payers.map(quoted),
};
/** HRSA's own page on the dispute process. */
export const HRSA_PROCESS = 'https://www.hrsa.gov/opa/340b-administrative-dispute-resolution';

/** A letter is made for a law with a rule on delivery to a contract pharmacy or on payment, where it binds a drug maker or a payer. */
export const takesLetter = (law: Law): boolean =>
  law.kinds.some((k) => k === 'contract-pharmacy' || k === 'payer-nondiscrimination') && /manufactur|insurer|carrier|benefits? manager|payer|plan|issuer/i.test(law.binds);
export const letterPath = (lawId: string): string => `/laws/letters/${lawId}.docx`;

/** The longest line of the dataset on what a law leaves open that a page prints as it stands. */
const LONG = 160;
const finger = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 12);

const nameOf = new Map(STATES.map((s) => [s.code, s.name]));
let made: { of: LawsData; rows: readonly Broken[] } | undefined;

/** Every law, by state A to Z and then in the order of the table, oldest session first. */
export function whenBroken(data: LawsData = getLaws()): readonly Broken[] {
  if (made?.of === data) return made.rows;
  const byId = new Map(data.laws.map((l) => [l.lawId, l]));
  const known = (id: string): Law => byId.get(id) ?? stop(`${id} is not in the laws table`);
  for (const id of standings.keys()) known(id);
  const open = new Map(raw.open.map((o) => {
    const own = known(o.id).whoCanAct.openPoint;
    if (own === '' || finger(own) !== o.from) stop(`the dataset's line on what ${o.id} leaves open has changed: write the short one again`);
    return [o.id, { say: filled(o.say, `the line on ${o.id}`), beside: o.beside === true }] as const;
  }));
  const letters = new Map(raw.letters.map((r) => {
    const law = known(r.id);
    if (!takesLetter(law)) stop(`${r.id} takes no letter, and has a passage for one`);
    if (!r.maker && !r.payer) stop(`the letter of ${r.id} quotes nothing`);
    if (r.office && !law.whoCanAct.agencies.some((a) => a.name === r.office)) stop(`the letter of ${r.id} goes to an office that the law does not name`);
    const rules: LetterRules = { ...(r.on ? { on: r.on } : {}), ...(r.office ? { office: r.office } : {}), ...(r.choice ? { choice: filled(r.choice, `the choice in the letter of ${r.id}`) } : {}) };
    for (const key of ['maker', 'payer'] as const) {
      const rule = r[key];
      if (!rule) continue;
      if (!/^sources\/laws\/[a-z]{2}\/.+\.txt$/.test(rule.file) || !/^[0-9a-f]{64}$/.test(rule.sha256)) stop(`the letter of ${r.id} does not say where its passage stands`);
      rules[key] = { words: filled(rule.words, `the letter of ${r.id}`), at: filled(rule.at, `the section in the letter of ${r.id}`) };
    }
    return [r.id, rules] as const;
  }));
  if (open.size !== raw.open.length || letters.size !== raw.letters.length) stop('a law has two lines, or two letters');
  // One sentence that the table holds in parts, printed whole: every part has to stand in it.
  const whole = new Map(raw.whole.map((w) => {
    const sue = known(w.id).whoCanAct.sue;
    if (sue.length < 2 || sue.some((p) => !w.words.includes(p.quote) || p.section !== sue[0]!.section || p.text !== sue[0]!.text)) stop(`the whole sentence of ${w.id} does not hold its parts`);
    return [w.id, [{ ...sue[0]!, quote: w.words }]] as const;
  }));
  const parts = new Map(raw.notEnforcing.map((n) => {
    if (known(n.id).whoCanAct.agencies.length === 0) stop(`${n.id} names no office, and has a line on what one does`);
    return [n.id, filled(n.card, `the office of ${n.id}`)] as const;
  }));
  const rows = data.laws.map((law): Broken => {
    const { openPoint, penalties } = law.whoCanAct;
    if (openPoint.length > LONG && !open.has(law.lawId)) stop(`${law.lawId} needs a short line on what it leaves open`);
    if (takesLetter(law) && !letters.has(law.lawId)) stop(`${law.lawId} has no passage for its letter`);
    const by = raw.amountsBy[law.lawId] ?? [];
    if (by.length !== penalties.length) stop(`${law.lawId} has ${penalties.length} amounts, and the file says who sets ${by.length}`);
    return {
      law,
      name: nameOf.get(law.state)!,
      standing: standings.get(law.lawId)?.standing ?? null,
      open: open.get(law.lawId)?.say ?? openPoint,
      beside: open.get(law.lawId)?.beside ?? false,
      sue: whole.get(law.lawId) ?? law.whoCanAct.sue,
      part: parts.get(law.lawId) ?? '',
      penalties: penalties.map((p, i) => ({ ...p, by: by[i]! })),
      letter: letters.get(law.lawId) ?? null,
    };
  });
  for (const id of Object.keys(raw.amountsBy)) known(id);
  const placed = rows.map((row, i) => ({ row, i })).sort((a, b) => a.row.name.localeCompare(b.row.name, 'en') || a.i - b.i).map(({ row }) => row);
  made = { of: data, rows: placed };
  return placed;
}

/** The laws on drug makers first, then those on payers, then the rest. */
const group = (b: Broken): number => (b.letter?.maker ? 0 : b.letter?.payer ? 1 : 2);
/** The laws of one state in the order its page shows them: by group, and the newest first inside each. */
export const brokenIn = (code: string, data: LawsData = getLaws()): readonly Broken[] =>
  whenBroken(data).filter((b) => b.law.state === code).sort((a, b) => group(a) - group(b) || Number(b.law.sessionYear) - Number(a.law.sessionYear));
/** The passages of the letters with the saved text each was taken from, for the test that compares the fingerprints. */
export const letterSources = (): readonly { id: string; file: string; sha256: string }[] =>
  raw.letters.flatMap((r) => [r.maker, r.payer].filter((x): x is RawRule => x !== undefined).map((x) => ({ id: r.id, file: x.file, sha256: x.sha256 })));
