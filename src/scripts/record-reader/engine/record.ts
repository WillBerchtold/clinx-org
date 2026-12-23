// One record, from its text to what the page draws: the head, the sections in the order of the file, the
// attachments, the counts, and the things a reader has to know before relying on it.
import { decode } from './decode';
import { readEntries, type Entry } from './entries';
import { coded, readHeader, type Header } from './header';
import { HL7, notRecord } from './kind';
import { readNarrative, type Mark, type Piece, type Shared } from './narrative';
import { all, attr, down, type El, isEl, one, readXml, tidy, under, wordsIn, type XmlFile, XmlProblem } from './xml';
import { PRIVACY, TITLES, sectionNull } from './words';

export interface Section {
  /** Its place in the file, from 1. */
  n: number;
  /** 1 for a section of the record, 2 for one inside it, and so on. */
  level: number;
  title: string | null;
  /** What its code says, for a section with no title. */
  code: string | null;
  /** The sender's own mark that there is nothing here, or why. */
  missing: { code: string; words: string } | null;
  text: Piece | null;
  /** There is not one letter to read. */
  blank: boolean;
  tables: number;
  rows: number;
  items: number;
  /** Tables with headings and no rows. */
  bare: number;
  entries: number;
  coded: Entry[];
  loose: Mark[];
  untold: string[];
  /** Allergies in the codes of a text that says there are none. */
  denied: string[];
  /** Entries the sender held back. */
  held: number;
  /** Marks set in the text of this section, by kind. */
  marks: Record<Mark['kind'], number>;
  /** Somebody other than the patient, when the section says it is about them. */
  about: string | null;
  privacy: string | null;
  attachments: number[];
  /** The file ends inside this section. */
  cut: boolean;
}

export interface Attachment {
  n: number;
  kind: 'pdf' | 'rtf' | 'jpg' | 'png' | 'gif' | 'tif' | 'text' | null;
  /** What the sender calls its type. */
  type: string;
  size: number;
  /** Plain text is shown on the page. */
  text: string | null;
  /** Why it can be neither shown nor saved, or null. */
  problem: string | null;
}

export interface Notice {
  /** stop: do not rely on this before you have sorted it out. look: it could mislead. know: good to know. */
  level: 'stop' | 'look' | 'know';
  words: string;
  /** The sections it is about. */
  at: number[];
}

export interface Counts {
  sections: number;
  tables: number;
  rows: number;
  items: number;
  entries: number;
}

export interface ReadRecord {
  header: Header;
  /** What the body is: sections, one attached file, or nothing. */
  body: 'sections' | 'file' | 'none';
  sections: Section[];
  attachments: Attachment[];
  notices: Notice[];
  counts: Counts;
  cut: boolean;
}

/** The record, and what the worker keeps to itself: the text for the second reading and the attachments' own bytes. */
export interface Held {
  record: ReadRecord;
  xml: XmlFile;
  bytes: (n: number) => Uint8Array | null;
}

export class NotARecord extends Error {}

const plural = (n: number, one_: string, many = `${one_}s`): string => `${n.toLocaleString('en-US')} ${n === 1 ? one_ : many}`;
const nameSection = (section: Section): string => section.title ?? (section.code ? `the section coded "${section.code}"` : 'a section with no title');
/** Names, then how many more, so a line about forty sections stays a line. */
function list(names: string[]): string {
  const some = names.slice(0, 6);
  const rest = names.length - some.length;
  return `${some.join(', ')}${rest > 0 ? `, and ${rest} more` : ''}`;
}

// ---------- Attachments ----------

function fromBase64(raw: string): Uint8Array | null {
  try {
    const packed = atob(raw.replace(/\s+/g, ''));
    const out = new Uint8Array(packed.length);
    for (let i = 0; i < packed.length; i++) out[i] = packed.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/** The kind by the file's own first bytes. What the sender calls it is not trusted. */
function kindOf(bytes: Uint8Array, type: string): Attachment['kind'] {
  const head = String.fromCharCode(...bytes.subarray(0, 8));
  if (head.startsWith('%PDF')) return 'pdf';
  if (head.startsWith('{\\rtf')) return 'rtf';
  if (head.startsWith('\u00FF\u00D8\u00FF')) return 'jpg';
  if (head.startsWith('\u0089PNG')) return 'png';
  if (head.startsWith('GIF8')) return 'gif';
  if (head.startsWith('II*\0') || head.startsWith('MM\0*')) return 'tif';
  return type === 'text/plain' ? 'text' : null;
}

function attach(el: El, n: number): { told: Attachment; raw: string } {
  const type = tidy(attr(el, 'mediaType') ?? '').toLowerCase();
  const raw = wordsIn(el);
  const base = { n, type: type === '' ? 'a type the sender does not name' : type, text: null };
  if (attr(el, 'representation') !== 'B64') {
    const text = raw.trim();
    return { told: { ...base, kind: 'text', size: text.length, text, problem: null }, raw };
  }
  const bytes = attr(el, 'compression') ? null : fromBase64(raw);
  if (!bytes || bytes.length === 0) return { told: { ...base, kind: null, size: 0, problem: bytes ? 'It is empty.' : 'It is packed or damaged, and this page cannot open it.' }, raw: '' };
  const kind = kindOf(bytes, type);
  return {
    told: { ...base, kind, size: bytes.length, text: kind === 'text' ? decode(bytes).text : null, problem: kind ? null : 'This page gives back only PDF, RTF, plain text and picture files, and this is none of them. Ask the sender for it in another form.' },
    raw,
  };
}

// ---------- The record ----------

export function readRecord(text: string, warn: string | null = null): Held {
  const xml = readXml(text);
  const { root } = xml;
  const refused = notRecord(root);
  if (refused) throw new NotARecord(refused);
  const targets = all(root, 'recordTarget');
  if (xml.cut && (!one(root, 'component') || targets.length === 0)) throw new XmlProblem('This file is cut off before the record itself begins. Ask the sender for it again.');

  const header = readHeader(root);
  const body = one(root, 'component');
  // The standard has one body. A second one, or a section outside it, is a mistake of the sender's, and is read too.
  const everything = root.kids.filter(isEl).filter((kid) => ['component', 'structuredBody', 'section'].includes(kid.name)).flatMap((kid) => [kid, ...under(kid)]);

  // The attachments come first, so the text can name them where it refers to them.
  const attachments: Attachment[] = [];
  const raws: string[] = [];
  const holders = new Map<El, number>();
  const media = new Map<string, number>();
  const attached = (el: El): number => {
    const { told, raw } = attach(el, attachments.length + 1);
    attachments.push(told);
    raws.push(raw);
    holders.set(el, told.n);
    return told.n;
  };
  const loose = down(body, 'nonXMLBody', 'text');
  const away = loose ? attr(one(loose, 'reference'), 'value') : null;
  if (loose && away === null && tidy(wordsIn(loose)) !== '') attached(loose);
  for (const el of everything) if (el !== loose && attr(el, 'representation') === 'B64' && tidy(wordsIn(el)) !== '') attached(el);
  for (const el of everything) {
    if (el.name !== 'observationMedia' && el.name !== 'regionOfInterest') continue;
    const id = attr(el, 'ID') ?? attr(el, 'id');
    const inside = el.name === 'observationMedia' ? el : [...under(el)].find((kid) => kid.name === 'observationMedia');
    const value = one(inside, 'value');
    if (id !== null && value && holders.has(value)) media.set(id, holders.get(value)!);
  }

  // Every section, wherever it stands, so that none can be missed for standing in an odd place.
  const shared: Shared = { ids: new Map(), pieces: new Map(), notes: 0, media, made: (attr(one(root, 'effectiveTime'), 'value') ?? '').trim(), waiting: [] };
  const found = everything.filter((el) => el.name === 'section' && el.ns === root.ns);
  const numbers = new Map(found.map((el, i) => [el, i + 1]));
  const ending = (xml.cut?.open ?? []).filter((el) => numbers.has(el)).at(-1);
  const odd = new Set<string>();
  let deleted = 0;
  let plain = 0;
  const sections = found.map((el, i): Section => {
    let level = 1;
    for (let up = el.up; up; up = up.up) if (numbers.has(up)) level++;
    const texts = all(el, 'text');
    // HL7 allows one text. A second one is a mistake of the sender's, and its words are kept.
    const told = texts.map((one_) => readNarrative(one_, shared));
    const missing = attr(el, 'nullFlavor');
    const about = down(el, 'subject', 'relatedSubject');
    const level_ = attr(one(el, 'confidentialityCode'), 'code');
    const sum = (key: 'tables' | 'rows' | 'items' | 'bare'): number => told.reduce((n, one_) => n + one_[key], 0);
    for (const one_ of told) for (const name of one_.odd) odd.add(name);
    deleted += told.reduce((n, one_) => n + one_.deleted, 0);
    plain += told.reduce((n, one_) => n + one_.plain, 0);
    return {
      n: i + 1,
      level,
      title: tidy(wordsIn(one(el, 'title'))) || null,
      code: coded(one(el, 'code')),
      missing: missing ? { code: missing, words: sectionNull(missing) } : null,
      text: told.length > 1 ? { t: 'block', k: told.map((one_) => one_.piece) } : (told[0]?.piece ?? null),
      blank: texts.every((one_) => tidy(wordsIn(one_)) === ''),
      tables: sum('tables'),
      rows: sum('rows'),
      items: sum('items'),
      bare: sum('bare'),
      entries: 0,
      coded: [],
      loose: [],
      untold: [],
      denied: [],
      held: 0,
      marks: { not: 0, error: 0, state: 0, flag: 0 },
      about: one(el, 'subject') ? (coded(one(about, 'code')) ?? 'someone the file does not describe') : null,
      privacy: level_ && level_ !== 'N' ? (PRIVACY[level_] ?? level_) : null,
      attachments: [],
      cut: el === ending,
    };
  });
  for (const { piece, id } of shared.waiting) {
    const target = shared.ids.get(id);
    piece.n = (target && shared.pieces.get(target)?.n) ?? 0;
  }

  // The codes, once every line they may point to is known.
  found.forEach((el, i) => {
    const section = sections[i]!;
    const read = readEntries(el, one(el, 'text'), shared);
    Object.assign(section, { entries: read.count, coded: read.list, loose: read.loose, untold: read.untold, denied: read.denied, held: read.held });
    const mine = all(el, 'entry').flatMap((entry) => [...under(entry)]);
    section.attachments = mine.flatMap((kid) => holders.get(kid) ?? []);
  });
  for (const section of sections) {
    for (const mark of section.loose) section.marks[mark.kind]++;
    const stack: Piece[] = section.text ? [section.text] : [];
    while (stack.length) {
      const piece = stack.pop()!;
      for (const mark of piece.marks ?? []) section.marks[mark.kind]++;
      for (const kid of piece.k) if (typeof kid !== 'string') stack.push(kid);
    }
  }

  const counts: Counts = {
    sections: sections.length,
    tables: sections.reduce((n, one_) => n + one_.tables, 0),
    rows: sections.reduce((n, one_) => n + one_.rows, 0),
    items: sections.reduce((n, one_) => n + one_.items, 0),
    entries: sections.reduce((n, one_) => n + one_.entries, 0),
  };

  // ---------- What to know before relying on it ----------
  const notices: Notice[] = [];
  const say = (level: Notice['level'], words: string, at: Section[] = []): void => {
    notices.push({ level, words, at: at.map((section) => section.n) });
  };
  const where = (test: (section: Section) => boolean): Section[] => sections.filter(test);
  if (xml.cut) {
    const last = where((section) => section.cut);
    say('stop', `This file is cut off. It ends on line ${xml.cut.line.toLocaleString('en-US')}${last[0] ? `, inside "${nameSection(last[0])}"` : ''}. Anything after that is missing here. Ask the sender for the whole file.`, last);
  }
  if (header.patients.length > 1) say('stop', `This one file names ${header.patients.length} patients: ${header.patients.map((patient) => patient.name ?? 'one with no name').join(' and ')}. Ask the sender whose record it is.`);
  if (header.patients.length === 0 || !header.patients[0]!.name) say('stop', 'The file does not name the patient.');
  if (header.status && !/^(completed|active|normal)$/i.test(header.status)) say('stop', `The sender gives the status of the whole document as "${header.status}".`);
  const wrong = where((section) => section.marks.error > 0);
  if (wrong.length) say('stop', `${plural(wrong.reduce((n, one_) => n + one_.marks.error, 0), 'entry is', 'entries are')} marked in the codes as entered in error. The text may show ${wrong.length === 1 && wrong[0]!.marks.error === 1 ? 'it' : 'them'} like any other.`, wrong);
  const denied = where((section) => section.denied.length > 0);
  if (denied.length) say('stop', `The text says there are no known allergies. The codes name ${denied.flatMap((section) => section.denied).length === 1 ? 'one' : 'some'}: ${list(denied.flatMap((section) => section.denied))}. Ask the sender.`, denied);
  const not = where((section) => section.marks.not > 0);
  const nots = not.reduce((n, one_) => n + one_.marks.not, 0);
  if (not.length) say('look', `${plural(nots, 'entry is flagged because its code says', 'entries are flagged because their codes say')} "not": it did not happen, or it is not there. Compare ${nots === 1 ? 'it' : 'each'} with the text.`, not);
  const state = where((section) => section.marks.state > 0);
  if (state.length) say('look', `${plural(state.reduce((n, one_) => n + one_.marks.state, 0), 'entry has', 'entries have')} a status or an end date in the codes, such as resolved, completed or paused, that the text does not give.`, state);
  const flagged = where((section) => section.marks.flag > 0);
  if (flagged.length) say('look', `${plural(flagged.reduce((n, one_) => n + one_.marks.flag, 0), 'entry is', 'entries are')} marked by the sender’s code as high, low or abnormal, and the text does not say so.`, flagged);
  const silent = where((section) => section.blank && section.entries > 0);
  if (silent.length) say('look', `${plural(silent.length, 'section has', 'sections have')} coded entries and no text a person can read: ${list(silent.map(nameSection))}. What the codes say is listed there.`, silent);
  const untold = where((section) => section.untold.length > 0);
  const missed = untold.reduce((n, one_) => n + one_.untold.length, 0);
  if (missed) say('look', `The page could not match ${plural(missed, 'coded entry', 'coded entries')} with the text by name. ${untold.length > 1 ? 'Each section names its own' : `The section names ${missed === 1 ? 'it' : 'them'}`} at its end.`, untold);
  const masked = where((section) => section.missing?.code === 'MSK');
  if (masked.length) say('look', `The sender held back what is in: ${list(masked.map(nameSection))}.`, masked);
  const kept = where((section) => section.held > 0);
  if (kept.length) say('look', `The sender held back ${plural(kept.reduce((n, one_) => n + one_.held, 0), 'entry', 'entries')} in: ${list(kept.map(nameSection))}. The text may not say so.`, kept);
  const others = where((section) => section.about !== null);
  if (others.length) say('look', `${plural(others.length, 'section is', 'sections are')} about someone other than the patient: ${list(others.map((section) => `${nameSection(section)} (${section.about})`))}.`, others);
  if (header.restricted) say('look', `The sender marked this record "${PRIVACY[header.restricted]!.toLowerCase()}". Follow your clinic’s rule for such records before you print or share it.`);
  if (warn) say('look', warn);
  if (away !== null) say('stop', `The record itself is in another file, "${tidy(away).slice(0, 200)}". This one only points to it. Look for that file beside this one, or ask the sender for it.`);
  else if (sections.length === 0 && attachments.length === 0) say('stop', 'This record has a head and no body. There is nothing in it to read.');
  if (attachments.some((one_) => one_.text === null)) {
    const files = attachments.filter((one_) => one_.text === null);
    say('look', `${plural(files.length, 'attachment is', 'attachments are')} inside this file. The page cannot show ${files.length === 1 ? 'it' : 'them'}. ${files.some((one_) => !one_.problem) ? 'You can save what it can give back, and open that on your computer.' : ''}`.trim(), where((section) => section.attachments.some((n) => files.some((file) => file.n === n))));
  }
  if (deleted > 0) say('look', 'The sender marked words as deleted since the last version. They are shown crossed out.');
  for (const words of header.related) say('know', words);
  if (plain > 0) say('know', 'The sender marked some words with a style this page does not show.');
  // A title that is the usual one of another kind of section than the code says.
  const crossed = found.flatMap((el, i) => {
    const [title, own] = [sections[i]!.title ?? '', TITLES[attr(one(el, 'code'), 'code') ?? '']];
    return own && !own[1].test(title) && Object.values(TITLES).some(([, words]) => words.test(title)) ? [{ section: sections[i]!, words: `"${title}" is coded as ${own[0]}` }] : [];
  });
  if (crossed.length) say('look', `The title and the code of a section do not agree: ${list(crossed.map(({ words }) => words))}. Read what is in it before you rely on its title.`, crossed.map(({ section }) => section));
  const headless = where((section) => section.title === null);
  if (headless.length) say('know', `${plural(headless.length, 'section has', 'sections have')} no title of the sender’s.`, headless);
  if (odd.size) say('know', `The text uses tags that are not part of the standard (${list([...odd].map((name) => name.slice(0, 30)))}). Their words are shown without their layout.`);
  if (root.ns !== HL7) say('know', 'The file leaves out the line that says which standard it follows. The page read it as C-CDA.');

  return {
    record: { header, body: sections.length ? 'sections' : attachments.length || away !== null ? 'file' : 'none', sections, attachments, notices, counts, cut: xml.cut !== null },
    xml,
    bytes: (n) => {
      const told = attachments[n - 1];
      return told && told.kind && !told.problem ? (told.text !== null ? new TextEncoder().encode(told.text) : fromBase64(raws[n - 1]!)) : null;
    },
  };
}

