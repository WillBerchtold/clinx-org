// The coded entries behind the text. A receiver need not read them all
// (hl7.org/cda/stds/core/overview.html, "Recipient Responsibilities"), and this page never puts them in
// place of the text. They are read for one purpose: to say where the codes tell a reader something the
// text does not. An entry marked "not", one entered in error, one that is no longer active, and one whose
// words are nowhere in the text.
import { type El, XSI, all, attr, down, isEl, one, tidy, under, wordsIn } from './xml';
import { type Mark, type Shared, lineOf } from './narrative';
import { coded, nameOf, span } from './header';
import { COMMON, linesOf, match, noAllergies, telling } from './match';
import { gives, when } from './time';
import { KINDS, MARKED, MOODS, STATES, isNothing, nullWords } from './words';

/** One coded statement, in the sender's own words. */
export interface Entry {
  /** How deep it stands inside another one. */
  depth: number;
  kind: string;
  name: string;
  value: string | null;
  status: string | null;
  dates: string | null;
  /** What else the sender put on it: free words, the place on the body, the condition for giving it. */
  more: string[];
  marks: Mark[];
}

export interface Coded {
  /** How many entries the section holds. */
  count: number;
  list: Entry[];
  /** Marks that no line of the text can carry: none is pointed to, or the one pointed to does not hold the name. */
  loose: Mark[];
  /** The names of entries that the text does not mention. */
  untold: string[];
  /** Allergies in the codes of a text that says there are none. */
  denied: string[];
  /** How many entries the sender held back. */
  held: number;
}

const STATEMENTS = new Set(Object.keys(KINDS));
const T = '2.16.840.1.113883.10.20.22.4.';
/** The entries inside another one that give the status of a problem or an allergy. */
const STATUS_OF = new Set([`${T}6`, `${T}28`]);
/** A problem and an allergy: observations whose own status word is about the thing, not about the paperwork. */
const CONDITIONS = new Set([`${T}4`, `${T}7`, `${T}9`]);
const CONCERNS = new Set([`${T}3`, `${T}30`]);
const ALLERGY = new Set([`${T}7`]);
const MEDICINE = new Set([`${T}16`]);
/** Status words that change nothing for a reader. */
const PLAIN = /\b(active|final|current|other|normal|new|chronic|alive|dead|living|deceased)\b/i;
/**
 * When a code says "not" and the text says "none", the two agree, and a flag would do harm: beside "No known
 * allergies", the words "the code says not" can be read as "has allergies". So a flag is left out only when the
 * entry names nothing but a kind of thing (GENERAL) and the line itself says there is none (NONE). A "not" on
 * anything named, such as penicillin or a flu shot, is always flagged, whatever else the line says.
 */
const NOUNS = 'allerg\\w*|medic\\w*|drugs?|problems?|immuni[sz]\\w*|vaccin\\w*|procedures?|devices?|implant\\w*|diagnos[ie]s|instructions?|health concerns?|surger\\w*';
const NONE = new RegExp(`^(patient )?(has |have )?(no|none|not|nil|denies)\\b|\\bno (known |current |active |past |recorded |significant )*(drug |health |food |medical |planned |hospital discharge )*(${NOUNS}|history|information|data)\\b|\\bexcluded/not available\\b`, 'i');
const GENERAL = /^(code \S+|(((known|drug|food|substance|allerg(y|ies)|allergic|intolerance|propensity|adverse|reactions?|to|or|of|and|the|problems?|disease|disorder|condition|clinical|finding|health|concerns?|medications?|medicine|vaccines?|vaccination|immunizations?|procedures?|implant|device|medical|treatment|plan|goals?|instructions?|providerinstructions|observation|assertion|diagnos[ie]s)|\((disorder|finding|procedure|substance|event|situation)\))\s*)+)$/i;
/** A name that is itself a "none known". With a "not" on top, the two can be read either way. */
const NONE_KNOWN = /^(no|none|not) (known|current|active|history)\b/i;
/** A name that only says the section was left empty. */
const LEFT_OUT = /\b(excluded|not (available|documented|recorded|applicable))\b|^no (information|data)\b/i;
/** Wrappers that say only "here is a concern", and nothing about which. */
const WRAPPER = /^(code )?(conc|concern|health concern|problem concern|problem|condition|assertion|status|no data|payment sources|instructions?|vaccination|clinical document)( \(.*\))?$/i;

/** Words and signs by which a line itself says that a result is high, low or out of the ordinary. The L of mmol/L is none. */
const SAYS_SO = /[*↑↓]|(^|[\s([])(A|AA|H|HH|L|LL|HI|LO)([\s)\],;.]|$)|\b([Hh]igh|HIGH|[Ll]ow|LOW|[Aa]bn|ABN|[Aa]bove|[Bb]elow|[Ee]levated|[Cc]rit|CRIT|[Pp]anic|[Aa]lert|[Oo]ut of range)/u;
/** Words by which a line itself says that a medicine is over. */
const STOPPED = /\b(expired|past|former|previous|historical|until|through|for \d+ days?|x ?\d+ days?)\b/;

const templates = (el: El): string[] => all(el, 'templateId').map((id) => attr(id, 'root') ?? '');
const has = (el: El, set: ReadonlySet<string>): boolean => templates(el).some((root) => set.has(root));

/** The type a value says it is, without its prefix. */
const typeOf = (el: El): string => (attr(el, 'type', XSI) ?? '').split(':').at(-1) ?? '';

function amount(el: El | null): string | null {
  if (!el) return null;
  const value = attr(el, 'value');
  const unit = attr(el, 'unit');
  if (value) return `${value}${unit && unit !== '1' ? ` ${unit}` : ''}`;
  const [low, high] = [amount(one(el, 'low')), amount(one(el, 'high'))];
  if (low && high) return `${low} to ${high}`;
  if (low) return `from ${low}`;
  if (high) return `up to ${high}`;
  const none = attr(el, 'nullFlavor');
  return none ? nullWords(none) : null;
}

export function readEntries(section: El, text: El | null, shared: Shared): Coded {
  const out: Coded = { count: 0, list: [], loose: [], untold: [], denied: [], held: 0 };
  const entries = all(section, 'entry');
  out.count = entries.length;
  if (entries.length === 0) return out;

  /** The words an entry points to, wherever in the record they stand. */
  const target = (el: El | null): { el: El; words: string } | null => {
    const to = attr(one(el, 'reference'), 'value');
    if (!to?.startsWith('#')) return null;
    const found = shared.ids.get(to.slice(1));
    const words = tidy(wordsIn(found));
    return found && words !== '' ? { el: found, words } : null;
  };
  const codeWords = (el: El | null): string | null => {
    if (!el) return null;
    const own = coded(el);
    if (own !== null && !own.startsWith('code ') && attr(el, 'displayName')) return own;
    return target(one(el, 'originalText'))?.words ?? own;
  };
  const valueWords = (el: El): string | null => {
    const type = typeOf(el);
    if (/^(PQ|IVL_PQ|INT|REAL|MO|IVL_INT|IVL_REAL)$/.test(type)) return amount(el);
    if (type === 'TS' || type === 'IVL_TS') return span(el);
    if (type === 'BL') return attr(el, 'value');
    if (type === 'RTO' || type.startsWith('RTO_')) return [amount(one(el, 'numerator')), amount(one(el, 'denominator'))].filter(Boolean).join(' / ') || null;
    if (type === 'ED' || type === 'ST') return attr(el, 'representation') === 'B64' ? 'an attachment' : tidy(wordsIn(el)) || target(el)?.words || (attr(el, 'nullFlavor') ? nullWords(attr(el, 'nullFlavor')!) : null);
    return codeWords(el) ?? amount(el) ?? (tidy(wordsIn(el)) || null);
  };
  const isAssertion = (code: El | null): boolean => (attr(code, 'code') ?? '').toUpperCase() === 'ASSERTION';
  const productOf = (el: El): string | null => {
    const product = down(el, 'consumable', 'manufacturedProduct') ?? down(el, 'product', 'manufacturedProduct');
    const material = one(product, 'manufacturedMaterial') ?? one(product, 'manufacturedLabeledDrug');
    return codeWords(one(material, 'code')) ?? nameOf(one(material, 'name'));
  };
  /** What or who takes part: the substance of an allergy, the device of a procedure. */
  const partsOf = (el: El): string[] => {
    const names: (string | null)[] = [];
    for (const part of all(el, 'participant')) {
      if (attr(part, 'typeCode') === 'LOC') continue;
      const role = one(part, 'participantRole');
      const entity = one(role, 'playingEntity') ?? one(role, 'playingDevice');
      if (entity) names.push(nameOf(one(entity, 'name')) ?? codeWords(one(entity, 'code')));
    }
    return names.filter((name): name is string => name !== null && name !== '');
  };

  /** The words of the text a statement itself points to. A statement inside it may be about something else. */
  const placeOf = (el: El): El | null => {
    for (const part of [one(el, 'text'), one(one(el, 'code'), 'originalText'), ...all(el, 'value').map((value) => one(value, 'originalText')), ...pointers(el)]) {
      const found = target(part)?.el;
      if (found) return found;
    }
    return null;
  };
  /** Every name the codes give a statement: its own, its translations', its product's, its values' and those of who or what takes part. */
  const namesOf = (el: El): string[] => {
    const goods = [down(el, 'consumable', 'manufacturedProduct'), down(el, 'product', 'manufacturedProduct')].flatMap((product) => [one(product, 'manufacturedMaterial'), one(product, 'manufacturedLabeledDrug')]);
    const parts = all(el, 'participant').flatMap((part) => ['playingEntity', 'playingDevice'].map((name) => down(part, 'participantRole', name)));
    const codes = [isAssertion(one(el, 'code')) ? null : one(el, 'code'), ...all(el, 'value'), ...[...goods, ...parts].map((thing) => one(thing, 'code'))].filter((code) => code !== null);
    const names = [...codes.flatMap((code) => [codeWords(code), ...all(code, 'translation').map(coded)]), ...[...goods, ...parts].map((thing) => nameOf(one(thing, 'name')))];
    return names.filter((name): name is string => name !== null && !/^(code |no |not |none$|null$|unknown)/i.test(name) && !isNothing(name));
  };
  const inner = (el: El): El[] => el.kids.filter(isEl).flatMap((kid) => kid.kids.filter(isEl).filter((one_) => STATEMENTS.has(one_.name) && one_.ns === el.ns));

  const written = text ? tidy(wordsIn(text)).toLowerCase() : '';
  const lineAt = (el: El): string => tidy(wordsIn(lineOf(el, text!), ' '));
  const lineWords = (el: El): string => lineAt(el).toLowerCase();
  // A text of one line, such as "No known allergies.", is the line every entry of the section is about.
  const alone = text && [...under(text)].filter((kid) => ['tr', 'item', 'paragraph'].includes(kid.name) && !(kid.name === 'tr' && kid.up?.name === 'thead')).length <= 1 ? written : '';

  /** Marks that say what the text says as well. */
  const agreed = new Set<Mark>();

  /** What was listed for each allergy and medicine, to hold against the lines of the text. */
  const things = new Map<El, { words: string; marks: Mark[] }>();

  const push = (el: El, depth: number, near: El | null, whose: string | null): void => {
    const code = one(el, 'code');
    const label = isAssertion(code) ? null : codeWords(code);
    const values = all(el, 'value').map(valueWords).filter((words): words is string => words !== null);
    const said = one(el, 'text') && !one(one(el, 'text'), 'reference') && attr(one(el, 'text'), 'representation') !== 'B64' ? tidy(wordsIn(one(el, 'text'))) : '';
    // An entry about a relative says so first, before what the relative had.
    const subject = one(el, 'subject') ? (coded(down(el, 'subject', 'relatedSubject', 'code')) ?? '') : null;
    const who = subject === null ? whose : subject === '' || isNothing(subject) ? 'Someone other than the patient' : subject;
    const names = [productOf(el), label, ...partsOf(el)].filter((name): name is string => name !== null && name !== '');
    const plain = names.join(', ') || (values.length ? '' : said) || 'No name given';
    const name = who === null ? plain : [who, values.join(', ') || (plain === 'No name given' ? '' : plain)].filter(Boolean).join(': ');
    const site = [...all(el, 'targetSiteCode'), ...all(el, 'approachSiteCode')].map((code) => [coded(code), ...all(code, 'qualifier').map((part) => coded(one(part, 'value')))].filter(Boolean).join(', ')).filter((words) => words !== '' && !isNothing(words)).join('; ');
    const only = all(el, 'precondition').map((part) => one(part, 'criterion')).map((rule) => [tidy(wordsIn(one(rule, 'text'))), ...all(rule, 'value').map(valueWords)].filter((words) => words && !isNothing(words)).join(', ')).filter(Boolean).join('; ');
    const more = [said === '' || said === plain ? '' : `In the sender’s words: ${said}`, site === '' ? '' : `Place on the body: ${site}`, only === '' ? '' : `Only in case of: ${only}`].filter(Boolean);
    if (attr(el, 'nullFlavor') === 'MSK' || (depth === 0 && attr(el.up, 'nullFlavor') === 'MSK')) out.held++;
    const doses = [amount(one(el, 'doseQuantity')), coded(one(el, 'routeCode'))].filter(Boolean).join(', ');
    const flags = all(el, 'interpretationCode').map(coded).filter((words) => words !== null && !isNothing(words)).join(', ');
    const range = all(el, 'referenceRange').map((one_) => tidy(wordsIn(down(one_, 'observationRange', 'text'))) || amount(down(one_, 'observationRange', 'value')) || '').filter((words) => words !== '' && !isNothing(words)).join('; ');
    const value = [...(who === null ? values : values.length && names.length ? names : []), doses, flags === '' ? '' : `the sender’s flag: ${flags}`, range === '' ? '' : `the sender’s range: ${range}`].filter(Boolean).join('. ');
    const times = all(el, 'effectiveTime').map((time) => span(time) ?? (one(time, 'period') ? `every ${amount(one(time, 'period')) ?? ''}`.trim() : null)).filter(Boolean).join(', ');
    const status = attr(one(el, 'statusCode'), 'code');
    const mood = attr(el, 'moodCode') ?? '';

    // Where in the text this entry stands: its own pointer, one of its parts', or the entry around it.
    let place = placeOf(el) ?? near;
    // An act around others, such as a concern, has no line of its own: it stands where they stand, when
    // they all stand on one line. If they do not, its mark goes to the foot of the section.
    if (!place && text && (el.name === 'act' || el.name === 'organizer')) {
      const inside = inner(el).map(placeOf).filter((found): found is El => found !== null);
      if (new Set(inside.map((found) => lineOf(found, text))).size === 1) place = inside[0]!;
    }

    // What the entry is about, in the sender's words. A value says it better than the label of the value.
    const real = (words: string | null): words is string => words !== null && words !== '' && !isNothing(words);
    const about = [productOf(el) ?? (values.some(real) ? null : label), ...partsOf(el), ...values].filter(real);
    const first = label !== null && values.some(real) && !has(el, CONDITIONS) && !WRAPPER.test(label) ? `${label}: ` : '';
    const what = `${who === null ? '' : `${who}: `}${first}${(about.length ? about : [said].filter(real)).join(', ')}`.slice(0, 300);
    const naming = what === '' ? ', and the entry names nothing more' : `: ${what}`;
    // One line of the text can carry the mark. A pointer to a whole table cannot say which row is meant.
    if (place && text && [...under(place)].filter((kid) => ['tr', 'item', 'paragraph'].includes(kid.name)).length > 1) place = null;
    const line = place && text ? lineWords(place) : '';
    // The words a reader can hold this entry against: its line, or the whole text when it has none.
    const beside = place ? line : written;
    const over = /completed|complete\b|resolved|inactive|no longer|stopped|discontinued|ended|finished/.test(line);

    const marks: Mark[] = [];
    // Where code and text agree that there is none, it stands in the list of coded entries only.
    if (attr(el, 'negationInd') === 'true') {
      const names = about.join(', ').split(', ').filter((name) => name !== '');
      const twice = names.find((name) => NONE_KNOWN.test(name));
      const mark: Mark = { kind: 'not', words: twice ? `The sender’s code puts "not" on "${twice}". That can be read both ways. Only the sender can say which is meant` : `The sender’s code says "not"${naming}` };
      const agrees = names.every((name) => LEFT_OUT.test(name) || GENERAL.test(name)) && NONE.test(place ? line : alone);
      if (agrees) agreed.add(mark);
      marks.push(mark);
    }
    const state = (status ?? '').toLowerCase().replace(/^canceled$/, 'cancelled');
    if (Object.hasOwn(STATES, state) && !line.includes(state) && !(state === 'held' && line.includes('on hold'))) {
      // A result can be cancelled after the test was run, so HL7's words for a cancelled act do not fit one.
      const means = state === 'cancelled' && el.name === 'observation' ? '' : ` (${STATES[state]!})`;
      marks.push({ kind: state === 'nullified' ? 'error' : 'state', words: `The sender’s code says "${state}"${means}${naming}` });
    }
    // HL7's guide: "completed" on a concern means nobody follows it any more. It does not say that the
    // condition itself has ended, so it is not held against a text or a code that calls it active.
    if (state === 'completed' && !over && !/\b(active|ongoing|current)\b/.test(line) && has(el, CONCERNS)) {
      const held = all(el, 'entryRelationship').flatMap((link) => all(link, 'observation'));
      const about_ = held.flatMap((one_) => [...partsOf(one_), ...all(one_, 'value').map(valueWords)]).filter(real);
      const active = held.some((one_) => all(one_, 'entryRelationship').some((link) => /^active$/i.test(valueWords(one(one(link, 'observation'), 'value') ?? one_) ?? '')));
      if (!active) marks.push({ kind: 'state', words: `The sender’s code says "completed" (no longer followed as a concern)${about_.length ? `: ${about_.join(', ').slice(0, 300)}` : naming}` });
    }
    for (const link of all(el, 'entryRelationship')) {
      const status_ = one(link, 'observation');
      if (!status_ || !(has(status_, STATUS_OF) || attr(one(status_, 'code'), 'code') === '33999-4')) continue;
      const now = all(status_, 'value').map(valueWords).find(real);
      if (!now || PLAIN.test(now) || line.includes(now.toLowerCase())) continue;
      if (/^completed$/i.test(now) && !has(el, CONDITIONS)) continue;
      marks.push({ kind: 'state', words: `The sender’s code says "${now}"${naming}` });
    }

    for (const code of all(el, 'interpretationCode')) {
      const sign = attr(code, 'code') ?? '';
      const words = tidy(attr(code, 'displayName') ?? '');
      if (!MARKED.has(sign) || (words !== '' && beside.includes(words.toLowerCase())) || SAYS_SO.test(place ? lineAt(place) : tidy(wordsIn(text)))) continue;
      marks.push({ kind: 'flag', words: `The sender’s code says "${sign}"${words === '' || words === sign ? '' : ` (${words})`}${naming}` });
    }
    const end = has(el, MEDICINE) ? all(el, 'effectiveTime').map((time) => attr(one(time, 'high'), 'value')?.trim() ?? '').find((value) => /^\d{4}/.test(value)) : undefined;
    if (end && shared.made !== '' && end.slice(0, 8) < shared.made.slice(0, Math.min(end.length, 8)) && !gives(beside, end) && !(place && (over || STOPPED.test(line)))) {
      marks.push({ kind: 'state', words: `The sender’s code gives an end date, ${when(end.slice(0, 8)).words}${naming}` });
    }

    // A flag under a line that does not hold a word of the entry's name would be read as being about something else.
    const mine = [...about, ...namesOf(el), ...(el.name === 'act' || el.name === 'organizer' ? inner(el).flatMap(namesOf) : [])].filter((words) => /^\D*\p{L}{3}/u.test(words));
    const fits = place !== null && (mine.some((words) => line.includes(words.toLowerCase())) || telling(mine).some((word) => line.includes(word)));
    for (const mark of marks) {
      if (agreed.has(mark)) continue;
      // At the foot of the section an entry with no name has only its pointer to be known by.
      if (place && mine.length === 0) mark.words += `. It points to this line: "${lineAt(place).slice(0, 120)}"`;
      const piece = place && fits ? shared.pieces.get(place) : undefined;
      const list = piece ? (piece.marks ??= []) : out.loose;
      if (!list.some((held) => held.words === mark.words)) list.push(mark);
    }
    out.list.push({
      depth,
      kind: `${KINDS[el.name] ?? el.name}${Object.hasOwn(MOODS, mood) ? `, ${MOODS[mood]!}` : ''}`,
      name,
      value: value === '' ? null : value,
      status,
      dates: times === '' ? null : times,
      more,
      marks,
    });
    if ((has(el, ALLERGY) || has(el, MEDICINE)) && attr(el, 'negationInd') !== 'true') things.set(el, { words: [name, ...(has(el, ALLERGY) ? values : [])].filter((words) => words !== 'No name given').join(': ').slice(0, 300), marks });
    for (const kid of inner(el)) push(kid, depth + 1, place, who);
  };

  const wanted: { el: El; words: string[]; allergy: boolean; points: string[] }[] = [];
  for (const entry of entries) {
    const first = out.list.length;
    const before = things.size;
    for (const kid of entry.kids) if (isEl(kid) && STATEMENTS.has(kid.name)) push(kid, 0, null, null);
    if (written === '') continue;
    if (things.size > before) {
      const points = (from: El): string[] => pointersIn(from).map((el) => target(el)?.el).filter((el) => el !== undefined).map(lineWords);
      const named = [...things.keys()].slice(before).map((el) => ({ el, words: telling(namesOf(el)), allergy: has(el, ALLERGY), points: points(entry) })).filter((one_) => one_.words.length > 0);
      wanted.push(...named);
      // With no name to look for, such an entry is held against the text like any other.
      if (named.length) continue;
    }
    if (pointersIn(entry).some((el) => target(el) !== null)) continue;
    const mine = out.list.slice(first);
    // A flag at the foot of the section names it already, and a "not" that agrees with the text is not missing.
    if (mine.some((held) => held.marks.some((mark) => agreed.has(mark) || out.loose.includes(mark)))) continue;
    // A label with no value says nothing that could be missing from the text.
    const says = mine.filter((held) => held.value !== null || !held.kind.startsWith(KINDS.observation!)).map((held) => [held.name, held.value ?? ''].filter((words) => words !== '' && words !== 'No name given' && !isNothing(words) && !WRAPPER.test(words))).filter((words) => words.length > 0);
    if (says.length === 0 || says.flat().some((words) => mentions(written, words))) continue;
    // The one that says most: a name with a value before a name alone.
    out.untold.push((says.find((words) => words.length > 1) ?? says[0]!).join(': ').slice(0, 300));
  }
  const lines = text ? linesOf(text) : [];
  const none = noAllergies(written) || lines.some(noAllergies);
  match(wanted, lines, written).forEach((found, i) => {
    const { el, words, allergy } = wanted[i]!;
    const thing = things.get(el)!;
    // A flag at the foot of the section names it already.
    if (found || thing.marks.some((mark) => out.loose.includes(mark))) return;
    (allergy && none && !words.some((word) => written.includes(word)) ? out.denied : out.untold).push(thing.words);
  });
  return out;
}

/** The parts of a statement, but not of the statements inside it, that can point to the text. */
function* pointers(el: El): Generator<El> {
  const stack = el.kids.filter(isEl).reverse();
  while (stack.length) {
    const next = stack.pop()!;
    if (STATEMENTS.has(next.name)) continue;
    if (one(next, 'reference')) yield next;
    for (let i = next.kids.length - 1; i >= 0; i--) {
      const kid = next.kids[i]!;
      if (isEl(kid)) stack.push(kid);
    }
  }
}
const pointersIn = (entry: El): El[] => [...under(entry)].filter((el) => one(el, 'reference') !== null);

/** Whether the text holds even one telling word of a name. It is a low bar on purpose: what fails it is not in the text at all. */
function mentions(text: string, words: string): boolean {
  const small = words.toLowerCase();
  if (small.length > 2 && text.includes(small)) return true;
  return (small.match(/[\p{L}\p{N}]{5,}/gu) ?? []).some((word) => !COMMON.has(word) && text.includes(word));
}

