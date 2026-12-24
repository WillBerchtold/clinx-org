// Leaves a saved page's own printing out of the text of a bill or a law.
//
// In plain words: the official text of a bill or a law is saved from a web page or a PDF, so the saved
// words also hold things that are not the text: a site's menus, the header and number of every page, the
// numbers down the margin. A sentence that runs over the foot of a page is then broken by them, and a
// count of the words two texts share comes out too low. This leaves those things out and changes nothing
// else: no word of the text itself is corrected, added or put in another order.
//
// The rules are the ones the ClinX connector's wording search uses (scripts/wording-text.mjs in
// clinx-mcp). A new state, or a legislature that changes how it prints a page, needs its line in both.

/** Where the text begins and ends on a page that prints a menu around it, by place. The first pair that fits is used. */
const BOUNDS = {
  DE: [[/TITLE \d+ Insurance Code Insurance/, /Delaware General Assembly Judicial/]],
  FL: [[/(?:Florida Senate - \d{4} |F L O R I D A H O U S E O F )/, null]],
  HI: [[/HOUSE OF REPRESENTATIVES H\.B\. NO\.|THE SENATE S\.B\. NO\.|(?<=X-NONE X-NONE )/, /Report Title ?:|The summary description of legislation appearing on this page/]],
  IL: [[/(?:Public Act \d+-\d+ [HS]B\d+ Enrolled LRB\w+ \d+ [A-Z]+ \d+ b )?AN ACT concerning/, /Effective Date: \d+\/\d+\/\d{4} Footer|Footer Disclaimer This site/]],
  KS: [[/(?:\{?As Amended by (?:Senate|House) Committee(?: of the Whole)?\}? )*Session of \d{4}/, /search keyboard_arrow_up/]],
  MD: [[/(?<=PreviousNext )§/, /PreviousNext Validation/]],
  ME: [[/(?<=§\d[\w-]* )§\d+[\w-]*\. [A-Z]/, /SECTION HISTORY|The Revisor's Office cannot provide/]],
  MN: [[/(?<=c \d+ (?:art \d+ )?s \d+ )\d+[A-Z]\.\d+ [A-Z0-9]/, /Official Publication of the State of Minnesota/]],
  MO: [[/(?<=• )Effective - /, /(?:Copyright )?©Missouri Legislature|---- end of effective|View Chapter \d+/]],
  MT: [[/(?<=Montana Code Annotated \d{4} )TITLE/, /Disclaimer: The Internet version/]],
  NE: [[/\d+-\d+\. [A-Z][a-z]+[ ;]/, /View Statute [\d-]+ Chapter/]],
  NY: [[/STATE OF NEW YORK/, /Go to top Sitemap/]],
  OH: [[/Section [\d.]+ \| /, /Available Versions of this Section/]],
  PA: [[/PRINTER'S NO\./, null]],
  VA: [[/(?:CHAPTER \d+ )?An Act to [a-z]/, null]],
  WI: [[/\d{4} (?:ASSEMBLY|SENATE) BILL \d+|An Act to|AN ACT to/, /Down Down \/|true proposaltext/]],
  WV: [[/(?:HB|SB|House Bill|Senate Bill) \d+ (?:Text|History)? ?(?:Introduced Version|Enrolled|Committee Substitute|Engrossed)|WEST VIRGINIA LEGISLATURE/, /Bill Status \| Bill Tracking/], [/(?<=ARTICLE \d+\w*\. [^§]{0,200})§\d+\w*-\d+\w*-\d+\w*\. /, /Previous§|Next§|Bill History For §/]],
};

/** What a page prints at its head and foot, by place. */
const PAGE_LINES = {
  AL: [/\bPage \d+ SB227\b(?: SB227 ENROLLED,)?/g, /\bSB227 Page \d+\b/g],
  AR: [/(?<=APPROVED: \d+\/\d+\/\d+ )(?:\d+ )?\d\d-\d\d-\d{4} \d+:\d+:\d+ [A-Z]{3}\d+/g, /(?:\*[A-Z]{3}\d+\* )?\b(?:\d{1,2} )?\d\d-\d\d-\d{4} \d+:\d\d:\d\d [A-Z]{3}\d+(?: As Engrossed: [HS]\S+(?: [HS]\d\S*)* [HS]B\d+)?/g, /\b\d+ (?:\d+ )?\d\d\/\d\d\/\d{4} \d+:\d+:\d+ [AP]M [A-Z]{3}\d+(?: [HS]B\d+)?/g, /\b(?:As Engrossed: [HS]\S+(?: [HS]\S+)* )?[HS]B\d+ \d+ \d\d-\d\d-\d{4} \d+:\d+:\d+ [A-Z]{3}\d+/g, /\b\d+ \d\d-\d\d-\d{4} \d+:\d+:\d+ [A-Z]{3}\d+/g],
  CO: [/\bBill Summary (?=.{0,200}\(Note: ).*?(?=Be it enacted by the General Assembly)/g, /(?<= )-\d+- \d{3,4}(?= |$)/g, /\bPAGE \d+-(?:SENATE|HOUSE) BILL \d+-\d+/g, /\b\d{4} Consumer and Commercial Transactions Ch\. \d+/g, /\bCh\. \d+ (?:Consumer and Commercial Transactions|Insurance) \d{4}/g, /\b\d{4} Insurance Ch\. \d+/g],
  CT: [/\b(?:Substitute House Bill No\. \d+ )?Public Act No\. \d+-\d+ \d+ of \d+/g, /\bSubstitute House Bill No\. 6669 (?=[a-z])/g],
  FL: [/\bPage \d+ of \d+ CODING: Words stricken are deletions; words underlined are additions\. \S+(?: F L O R I D A (?:[A-Z] )*[A-Z] (?:CS\/)*[HS]B \d+,? ?(?:Engrossed \d )?\d{4})?/g],
  GA: [/\bS\. B\. 313 -\d+- SB 313\/ ?AP\b/g, /\bH\. B\. \d+ -\d+-(?: \d+ LC \d+ \d+(?:\/[A-Z]+)?)?/g, /\b\d+ SB 313\/AP\b|\bSB 313\/AP\b|\bS\. B\. 313 - \d+ -/g],
  IA: [/\bHouse File \d+, p\. \d+/g, / -\d+- LSB \w+ \(\d+\) \d+ \S+ \d+\/ ?\d+/g],
  IL: [/\b\d+[HS]B\d+[hs]am\d+ - \d+ - LRB\w+ \d+ [A-Z]+ \d+ [a-z]\b/g, /\b(?:Public Act \d+-\d+ )?(?:SB|HB)\d+(?: (?:Enrolled|Engrossed|[A-Z]\w*))? - \d+ - LRB\w+ \d+ [A-Z]+ \d+ [a-z]\b/g, /\bPublic Act \d+-\d+ [HS]B\d+ Enrolled LRB\w+ \d+ [A-Z]+ \d+ b\b/g],
  IN: [/\b[HS]EA \d+ — (?:Concur|CC \d+|Concur\+?)(?: \d+)?/g],
  KY: [/^UNOFFICIAL COPY \d+ RS \S+ \S+(?= AN ACT)/, /\bLegislative Research Commission PDF Version \d+ ACTS OF THE GENERAL ASSEMBLY\b/g, /(?<=\S )CHAPTER 70 \d+(?= )/g, /\bSB\d+\.\d+ - \d+ - XXXX \S+ \S+ [AP]M \w+(?: UNOFFICIAL COPY \d+ RS \S+ \S+(?: 1(?= [a-z]))?)?/g, /\bPage \d+ of \d+ XXXX \S+ \S+ [AP]M Jacketed(?: UNOFFICIAL COPY \d+ RS BR \d+)?/g, /\bUNOFFICIAL COPY \d+ RS \S+(?: \S+)? Page \d+ of \d+ \S+/g],
  LA: [/\bPage \d+ of \d+ CODING: Words in struck through type are deletions from existing law; words underscored are additions\.(?: [HS]B NO\. \d+ (?:ENROLLED|ORIGINAL|ENGROSSED|REENGROSSED))?/g, /\bPage \d+ of \d+ HLS \S+ ORIGINAL H[RB] NO\. \d+/g],
  ME: [/\bPage \d+ - \d+LR\d+\(\d+\)/g],
  MO: [/\b(?:C?CS |HS )?(?:SS |SCS |HCS |HB |SB )+(?:Nos?\. )?\d+(?: & \d+)*(?: \d{1,2})(?= [a-z(])/g],
  MS: [/(?:\b[HS]\. B\. No\. \d+ \S+ )?~ OFFICIAL ~ \S+ ST: .{0,300}$/g, /~ OFFICIAL ~ (?:G\d\/\d )?\d+\/HR\d+\/R\d+\S* (?:PAGE \d+ )?\(\S+\)/g, /\b[HS]\. B\. No\. \d+ \S+ (?:PAGE \d+(?: \(\S+\))? )?/g, /\bST: [A-Z].{0,200}?(?=SECTION|\()/g],
  MT: [/\bLegislature \d{4} [HS]B \d+\.\d+(?= )/g, /- \d+ - Authorized Print Version – [HS]B \d+ \w+(?: \d+(?:st|nd|rd|th) Legislature \d{4} [HS]B \d+)?/g],
  NC: [/\bPage \d+ (?:Session Law \d+-\d+ (?:Senate|House) Bill \d+|(?:Senate|House) Bill \d+-\w+ Edition)/g, /\b(?:Senate|House) Bill \d+ Session Law \d+-\d+ Page \d+/g, /\b(?:Senate|House) Bill \d+-\w+ Edition Page \d+/g, /\bGeneral Assembly Of North Carolina Session \d{4}\b/g],
  NE: [/ -\d+- LB\d+ LB\d+ \d{4} \d{4}(?= )/g, / -\d+-$/g],
  NH: [/\b[HS]B \d+(?:-[A-Z]+)* - AS [A-Z ]+ - Page \d+ -/g],
  NM: [/(?<= )[A-Z]+(?:\/[A-Z]+)*\/[HS]B \d+(?:\/a)? Page \d+\b/g],
  ND: [/\b[HS]\. B\. NO\. \d+ - PAGE \d+/g],
  NV: [/ ?- (?:82nd|83rd) Session \(\d{4}\)|– \d+ – /g],
  NY: [/\bEXPLANATION--Matter in italics \(underscored\) is new; matter in brackets \[ \] is old law to be omitted\. (?:LBD\S+ )?(?:[AS]\. \d+(?:--[A-Z])? \d+ )?/g, /\b[AS]\. \d{3,5}(?:--[A-Z])? \d+ (?=[a-z])/g],
  OK: [/\bENR\. [HS]\. B\. NO\. \d+ Page \d+/g, /\b(?:HOUSE|SENATE) FLOOR VERSION - \w+ (?:BILL )?NO\. \d+ Page \d+/g, /\bReq\. No\. \d+ Page \d+/g],
  OR: [/\bEnrolled (?:House|Senate) Bill \d+ \([HS]B \d+-\w+\) Page \d+/g],
  PA: [/\b\d{5}[HS][BR]\d+PN\d+ - \d+ -/g],
  RI: [/\bLC\d+(?:\/SUB [A-Z](?:\/\d)?)? - Page \d+ of \d+/g],
  SD: [/\b[HS]B No\. \d+ Page \d+\b/g, /\bSB154 ENROLLED \d+\.\d+\.\d+ \d+\b/g],
  TN: [/ ?- \d+ - \d{6}\b/g, /\b[HS]B\d{4} \d{6} -\d+-/g, /(?<= )-\d+- \d{6}(?: [HS]B\d{4})?/g],
  UT: [/(?<= )-\d+- (?:Enrolled Copy [HS]\.B\. \d+|[HS]\.B\. \d+ Enrolled Copy)/g, /\b[HS]\.B\. \d+ Enrolled Copy(?= \S)|(?<=\. )Enrolled Copy [HS]\.B\. \d+(?= [a-z(\d])/g, / -\d+-$/g, / - \d+ - (?:Enrolled Copy )?[HS]\.B\. \d+(?: Enrolled Copy)?/g, / - \d+ - +(?=[a-z(0-9])/g],
  VT: [/\bVT LEG #\d+ v\.\d+(?: (?:No\. \d+|BILL AS \w+(?: BY \w+)?(?: AND \w+)? [HS]\.\d+) (?:\d{4} )?Page \d+ of \d+(?: \d{4})?)?/g, /\bNo\. \d+ Page \d+ of \d+ \d{4}\b/g],
  WA: [/\bp\. \d+ (?:\dSSB|E\dSSB|E?S?SB|E?S?HB|\dSHB) \d+(?:\.\w+)*|\b(?:E?\d?S?[SH]B) \d+(?:\.\w+)* p\. \d+/g],
  WV: [/\bEnr CS for [HS]B \d+\b/g],
  WY: [/\b(?:\d+ )?HB\d+ \d{4} STATE OF WYOMING \d+LSO-\d+|\b\d+ HB\d{4}\b/g],
};

/**
 * The summary a legislature prints with a bill, by place: its own heading, and the words of the text that follow it.
 * A summary printed last has no words after it. When the words after it are not found, nothing is left out.
 * Wisconsin's analysis is not here: a Wisconsin bill saved without its enacted words would keep nothing but its title.
 */
const SUMMARIES = {
  CA: [[/LEGISLATIVE COUNSEL.S DIGEST/, /(?:BILL TEXT )?THE PEOPLE OF THE STATE OF CALIFORNIA DO ENACT AS FOLLOWS/i]],
  IA: [[/EXPLANATION The inclusion of this explanation does not constitute agreement/, null]],
  ME: [[/SUMMARY This (?:bill|amendment|resolve) /, null]],
  NH: [[/(?:AMENDED )?ANALYSIS This (?:bill|resolution) /, /STATE OF NEW HAMPSHIRE In the Year/]],
  NJ: [[/SYNOPSIS /, /An Act concerning/i], [/STATEMENT This bill /, null]],
  OR: [[/SUMMARY The following summary is not prepared by the sponsors/, /A BILL FOR AN ACT/]],
  RI: [[/EXPLANATION BY THE LEGISLATIVE COUNCIL OF AN ACT/, null]],
  VT: [[/Statement of purpose of bill as introduced:/, /An act relating to/]],
  WV: [[/NOTE: The purpose of this bill is /, null]],
};

/** On any page: "Page 3 of 12". */
const ANY_PAGE = [/\bPage \d+ of \d+\b/g];

/** Numbers down the margin that were read as one run: "1 2 3 4 5 6 7 8 …", eight or more that count up by one. */
export function withoutRuns(text) {
  return text.replace(/(?:\b\d{1,2} ){8,}(?:\d{1,2}\b)?/g, (run) => {
    const numbers = run.trim().split(' ').map(Number);
    return numbers.every((n, i) => i === 0 || n === numbers[i - 1] + 1 || n === 1) ? '' : run;
  });
}

const spaces = (text) => text.replace(/\s+/g, ' ').trim();

/** The document properties a word processor leaves at the head of a saved page end at its last language code. */
function withoutProperties(text) {
  const at = text.slice(0, 4000).lastIndexOf('X-NONE');
  return at < 0 ? text : text.slice(at + 'X-NONE'.length);
}

/** The text between two phrases, when the first is found. `end` may be missing. */
function between(text, start, end) {
  const from = text.search(start);
  if (from < 0) return null;
  const kept = text.slice(from);
  const to = end ? kept.slice(1).search(end) : -1;
  return to < 0 ? kept : kept.slice(0, to + 1);
}

/** The text without the summary printed with it. */
function withoutSummary(text, place) {
  let kept = text;
  for (const [start, end] of SUMMARIES[place] ?? []) {
    const from = kept.search(start);
    if (from < 0) continue;
    const to = end ? kept.slice(from).search(end) : kept.length - from;
    if (to > 0) kept = `${kept.slice(0, from)}${kept.slice(from + to)}`;
  }
  return kept;
}

/** The words of the text itself, on one line. `bounds` are the first words and the words after the end, when a table gives them. */
export function clean(raw, place, bounds) {
  // Lines the dataset wrote about a saved page, marked [ClinX], are not the page's words.
  let text = spaces(withoutProperties(raw.replace(/^﻿/, '').split('\n').filter((line) => !line.startsWith('[ClinX]')).join(' ')));
  if (bounds) {
    const from = text.indexOf(bounds.starts);
    const kept = from < 0 ? text : text.slice(from);
    const to = kept.indexOf(bounds.ends);
    text = to < 0 ? kept : kept.slice(0, to);
  } else {
    for (const [start, end] of BOUNDS[place] ?? []) {
      const kept = between(text, start, end);
      if (kept !== null) { text = kept; break; }
    }
  }
  text = withoutSummary(text, place);
  for (const line of [...(PAGE_LINES[place] ?? []), ...ANY_PAGE]) text = text.replace(line, ' ');
  return spaces(withoutRuns(spaces(text)));
}
