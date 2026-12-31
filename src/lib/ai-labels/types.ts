/**
 * The shape of one tool's label in "AI in Healthcare" (src/pages/ai/labels/). A label is data only:
 * src/components/ai/LabelPage.astro draws every part of it, so a new tool needs one file of this shape
 * and a line in ./index.ts.
 */
import type { Compared, Piece } from '../ai-samples';

/** Words of ours with some of them bold or linked. */
export type Rich = string | readonly (string | { b: string } | { a: string; href: string })[];

/** A duty in the dark label: what it is in plain words, where it stands, and the row that quotes it. */
export interface Duty {
  say: string;
  at: string;
  href: string;
}

/** One quotation from the contract, read closely. */
export interface Row {
  id?: string;
  /** What the words do, in plain words. */
  title: string;
  /** The contract's own words. Joined with every cut restored, they stand in the saved contract as they are. */
  words: readonly Piece[];
  at: string;
  /** A line in our words under the quotation. */
  note?: string;
  /** The original is in capital letters; the page sets it in ordinary letters. */
  caps?: boolean;
}

/** A study, as the trials section draws it. */
export interface Study {
  id: string;
  name: string;
  about: string;
  /** Where it was published. Left out where there is no study to cite. */
  cite?: { label: string; href: string };
  /** Results against usual care, drawn as ranges. */
  effect?: readonly { name: string; at: number; from: number; to: number; figure: string; say: string; hi?: boolean }[];
  /** A share of 100, drawn as a bar of 100 ticks. */
  hundred?: { n: number; label: string; say: Rich };
  /** Paragraphs, each with an optional lead in bold ("In its favor."). */
  says: readonly { lead?: string; text: Rich }[];
  /** A last, quieter line. */
  quiet?: string;
}

export interface Label {
  /** The address part: /ai/labels/<slug>/. */
  slug: string;
  name: Compared;
  /** The page's title, where "what its public terms say" would not be true of the documents read. */
  title?: string;
  /** The page's opening line, where "its public terms" or the figure alone would not be true or plain. */
  limit?: string;
  kind: string;
  maker: string;
  /** "Terms of 22 June 2026", or what stands in for a date. */
  terms: string;
  read: string;
  description: string;
  /** The terms' address. */
  href: string;
  /** The terms' title, as the source note names them. */
  source: string;
  head: {
    /** The first figure: the most useful true fact, in the largest type. */
    lead: { figure: string; say: string; href: string };
    /** The fact that must sit beside it. */
    beside: { title: string; say: string; href: string };
    /** What trials found, or that we have not yet looked. */
    found: readonly { figure: string; say: string; href: string }[];
  };
  /** Who signs: "Your clinic", or "The clinician" where the terms bind a person. */
  party: string;
  /** The company that agrees to the second list, where the product's name is not the company's. */
  by?: string;
  user: readonly Duty[];
  makes: readonly Duty[];
  contract: {
    groups: readonly { title: string; rows: readonly Row[] }[];
    note: Rich;
  };
  trials: { point?: string; studies: readonly Study[] };
  data: {
    point: string;
    sides: readonly { id: string; title: string; rows: readonly { dt: string; dd: string; at?: string }[] }[];
    note: Rich;
  };
  missing: { looked: readonly string[]; notYet: readonly string[] };
  /** One question the public documents leave open, asked at the foot of the card. */
  ask: { say: string; at: string; href: string };
  /** The label's dated record. Every date is a day in the form 2026-12-17. */
  record: {
    /** Each document read, with the day it was read. */
    read: readonly { doc: string; on: string }[];
    /** The day the maker was told of the page. Nothing is shown until it is set. */
    notified?: string;
    /** The day the documents were last checked against the label. */
    rechecked: string;
    /** Changes to the label, and what the maker wrote back, newest first. A maker's response is printed as sent, up to 150 words. */
    log: readonly { on: string; say: string; from?: 'maker' }[];
  };
  /** A tie between ClinX's sources and this maker that a reader should know, printed at the foot of the label. */
  tie?: string;
  /** Replaces the card's footer note when this label needs its own. */
  why?: string;
}
