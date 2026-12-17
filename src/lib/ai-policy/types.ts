/**
 * The shape of "Your first AI policy" (src/pages/preview/ai/policy/). The guide is data: every fact stands
 * once in ./facts.ts with its source, the day it was read and an ID; ./decisions.ts holds our own words
 * (the rules, the sample wording, our suggestions) and names the facts they rest on by ID.
 */

/** What a fact rests on. Law is official text. Everything else is drawn apart from it. */
export type FactKind = 'law' | 'contract' | 'study' | 'survey' | 'court' | 'guidance';

export interface Fact {
  /** Steady: a check of the sources names a fact by this. L law, T terms, S study or survey, C court, G guidance. */
  id: string;
  kind: FactKind;
  /** Whose rule or words: "Federal", "Rhode Island", "Nabla". */
  who: string;
  /** What it says, in plain words. */
  say: string;
  /** Its own words, exactly. " … " marks words left out between two parts. */
  words?: string;
  /** Where it stands, as a lawyer would cite it. */
  cite: string;
  href: string;
  /** The day we read it. */
  read: string;
  /** The day a law takes force, when that is recent or still to come. */
  from?: string;
  /** A day by which the source has to be read again, and why. Kept for upkeep, not shown. */
  recheck?: { by: string; why: string };
  /** How we read it, what we did not read, or what a reader should know beside it. */
  note?: string;
}

/** One of the two rules a clinic can choose between. */
export interface Choice {
  /** The rule in a few words, for the list at the head of the page. */
  short: string;
  rule: string;
  /** What it costs in a working day. */
  cost: string;
  /** What has to be true for the rule to hold up. */
  onlyIf: string;
  /** Wording for staff. Ours, copied from no template and no statute. */
  sample: string;
  /** What one state adds to the wording, set beside it and never copied with it. */
  place?: { where: string; say: string };
}

export interface LawGroup {
  title?: string;
  facts: readonly string[];
}

export interface Decision {
  n: number;
  slug: string;
  /** A name of a word or two, for the bar that moves between decisions. */
  name: string;
  question: string;
  point: string;
  room: string;
  stricter: Choice;
  looser: Choice;
  /** The side we suggest. Left out where either will do. */
  suggest?: 'stricter' | 'looser';
  /** Said first when the law is silent on the point. */
  silent?: string;
  law: readonly LawGroup[];
  advice: readonly string[];
  /** The facts our suggestion leans on. */
  why: readonly string[];
  /** Other pages of the section that go further. */
  see?: readonly { label: string; href: string }[];
  open: readonly string[];
  /** Facts behind an open question, listed with the sources only. */
  also?: readonly string[];
}

/** A question for an AI tool's maker, and what public terms answer. */
export interface VendorQuestion {
  ask: string;
  found: string;
  facts: readonly string[];
}

/** A policy or guide that others publish, read by us. */
export interface Published {
  id: string;
  who: string;
  title: string;
  date: string;
  href: string;
  length: string;
  good: string;
  read: string;
}
