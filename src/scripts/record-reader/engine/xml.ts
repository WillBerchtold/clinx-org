// A small, strict reader for XML. The browser's own reader cannot run in a worker, so this one reads the
// file there, and the page then has the browser read it a second time and compares the two (second.ts).
//
// It is strict on purpose. A file that breaks the rules of XML is refused with the line where it breaks,
// never mended. A file that says how it is to be put together (a DOCTYPE, which is where entities are
// declared) is refused whole: a clinical record has no use for one, and it is the way in for every known
// attack on a reader of XML. One thing is let through and said out loud: a file that ends too early.

export interface Attr {
  ns: string;
  name: string;
  value: string;
}
export interface El {
  ns: string;
  name: string;
  attrs: readonly Attr[];
  kids: (El | string)[];
  up: El | null;
}

export interface XmlFile {
  root: El;
  elements: number;
  /** What the browser is given for the second reading: the file's own text, or what there was of it with the open elements closed. */
  text: string;
  /** Set when the file ends before its last element is closed. */
  cut: { line: number; open: readonly El[] } | null;
}

export class XmlProblem extends Error {}

export const LIMITS = { depth: 200, elements: 3_000_000, attrs: 200 };

export const XSI = 'http://www.w3.org/2001/XMLSchema-instance';
const XML = 'http://www.w3.org/XML/1998/namespace';
const NONE: readonly Attr[] = [];
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const START = ':A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\u{10000}-\\u{EFFFF}';
const NAME = new RegExp(`[${START}][${START}\\-.0-9\\u00B7\\u0300-\\u036F\\u203F-\\u2040]*`, 'uy');
const SPACE = /[ \t\n]*/y;
// What XML never allows, also written as a number: control characters, half of a pair, and the two that are not characters.
const FORBIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF\uD800-\uDFFF]/u;

/** Thrown inside the reader when the file runs out. */
class End extends Error {}

export function readXml(source: string): XmlFile {
  // A blank line before the first tag breaks a rule of XML and harms nothing, so it is let go.
  const text = source.replace(/^\uFEFF?\s*(?=<)/, '').replace(/\r\n?/g, '\n');
  const size = text.length;
  const lineAt = (at: number): number => {
    let line = 1;
    for (let i = text.indexOf('\n'); i !== -1 && i < at; i = text.indexOf('\n', i + 1)) line++;
    return line;
  };
  const fail = (at: number, what: string): never => {
    throw new XmlProblem(`This file is damaged: ${what} on line ${lineAt(at).toLocaleString('en-US')}. Ask the sender for it again.`);
  };

  const odd = FORBIDDEN.exec(text);
  if (odd) fail(odd.index, 'it holds a character that XML does not allow');

  let at = 0;
  let root: El | null = null;
  let elements = 0;
  const open: El[] = [];
  const names: string[] = [];
  /** The prefixes in force, one map for each open element that declared any. */
  const scopes: Map<string, string>[] = [new Map([['xml', XML], ['', '']])];
  const scopeOf: Map<string, string>[] = [];

  const space = (): boolean => {
    SPACE.lastIndex = at;
    SPACE.exec(text);
    const moved = SPACE.lastIndex > at;
    at = SPACE.lastIndex;
    return moved;
  };
  const name = (): string => {
    if (at >= size) throw new End();
    NAME.lastIndex = at;
    const found = NAME.exec(text);
    if (!found) return fail(at, 'a name is missing or misspelled');
    at = NAME.lastIndex;
    return found[0];
  };
  const until = (mark: string): string => {
    const end = text.indexOf(mark, at);
    if (end === -1) throw new End();
    const between = text.slice(at, end);
    at = end + mark.length;
    return between;
  };
  /** Puts back the characters written as `&amp;` or `&#225;`. Any other entity would have to be declared, so it is refused. */
  const plain = (raw: string, from: number): string => {
    if (!raw.includes('&')) return raw;
    return raw.replace(/&([^;&\s]{0,12};)?/g, (_whole, body: string | undefined, offset: number) => {
      const code = body?.slice(0, -1) ?? '';
      const known = Object.hasOwn(ENTITIES, code) ? ENTITIES[code] : undefined;
      if (known) return known;
      const number = /^#x([0-9a-fA-F]+)$/.exec(code) ?? /^#([0-9]+)$/.exec(code);
      if (number) {
        const point = Number.parseInt(number[1]!, code[1] === 'x' ? 16 : 10);
        if (point > 0 && point <= 0x10ffff) {
          const character = String.fromCodePoint(point);
          if (!FORBIDDEN.test(character)) return character;
        }
      }
      return fail(from + offset, 'an "&" is not written the way XML asks');
    });
  };
  const split = (whole: string, from: number): [prefix: string, local: string] => {
    const colon = whole.indexOf(':');
    if (colon === -1) return ['', whole];
    if (colon === 0 || colon === whole.length - 1 || whole.indexOf(':', colon + 1) !== -1) fail(from, 'a name is missing or misspelled');
    return [whole.slice(0, colon), whole.slice(colon + 1)];
  };
  const bound = (scope: Map<string, string>, prefix: string, from: number): string => scope.get(prefix) ?? fail(from, `the prefix "${prefix.slice(0, 40)}" is used and never explained`);
  const add = (words: string): void => {
    const parent = open.at(-1);
    if (!parent || words === '') return;
    const last = parent.kids.length - 1;
    if (typeof parent.kids[last] === 'string') parent.kids[last] += words;
    else parent.kids.push(words);
  };

  const startTag = (from: number): void => {
    at = from + 1;
    const whole = name();
    const raw: { name: string; value: string; at: number }[] = [];
    let empty = false;
    for (;;) {
      const spaced = space();
      if (at >= size) throw new End();
      const next = text[at];
      if (next === '>') {
        at++;
        break;
      }
      if (next === '/') {
        if (at + 1 >= size) throw new End();
        if (text[at + 1] !== '>') fail(at, 'a tag is not finished');
        at += 2;
        empty = true;
        break;
      }
      if (!spaced) fail(at, 'a tag is not finished');
      const nameAt = at;
      const attr = name();
      space();
      if (at >= size) throw new End();
      if (text[at] !== '=') fail(at, 'a tag is not finished');
      at++;
      space();
      if (at >= size) throw new End();
      const quote = text[at]!;
      if (quote !== '"' && quote !== "'") fail(at, 'a value has no quotation marks');
      const valueAt = ++at;
      const value = until(quote);
      if (value.includes('<')) fail(valueAt, 'a value holds a "<"');
      if (raw.length >= LIMITS.attrs) fail(valueAt, 'one tag holds more values than any record needs');
      raw.push({ name: attr, value: plain(value.replace(/[\t\n]/g, ' '), valueAt), at: nameAt });
    }

    let scope = scopeOf.at(-1) ?? scopes[0]!;
    if (raw.some((one) => one.name === 'xmlns' || one.name.startsWith('xmlns:'))) {
      scope = new Map(scope);
      for (const one of raw) {
        if (one.name === 'xmlns') scope.set('', one.value);
        else if (one.name.startsWith('xmlns:')) {
          if (one.value === '') fail(one.at, 'a prefix is explained with nothing');
          scope.set(one.name.slice(6), one.value);
        }
      }
    }
    const attrs: Attr[] = [];
    const seen = new Set<string>();
    for (const one of raw) {
      const declares = one.name === 'xmlns' || one.name.startsWith('xmlns:');
      const [prefix, local] = declares ? ['', one.name] : split(one.name, one.at);
      const ns = declares || prefix === '' ? '' : bound(scope, prefix, one.at);
      const key = `${ns} ${local}`;
      if (seen.has(key)) fail(one.at, `a tag says "${local.slice(0, 40)}" twice`);
      seen.add(key);
      if (!declares) attrs.push({ ns, name: local, value: one.value });
    }
    const [prefix, local] = split(whole, from + 1);
    const parent = open.at(-1) ?? null;
    if (!parent && root) fail(from, 'more follows after the end of the record');
    if (++elements > LIMITS.elements) throw new XmlProblem('This file has more parts than this page can hold. Ask the sender for a shorter period.');
    const element: El = { ns: bound(scope, prefix, from), name: local, attrs: attrs.length ? attrs : NONE, kids: [], up: parent };
    if (parent) parent.kids.push(element);
    else root = element;
    if (empty) return;
    if (open.length >= LIMITS.depth) throw new XmlProblem('This file is nested far deeper than any clinical record, so the page did not read it.');
    open.push(element);
    names.push(whole);
    scopeOf.push(scope);
  };

  /** How far the file was whole: the start of the piece the file ran out in. */
  let whole = 0;
  let cut: XmlFile['cut'] = null;
  try {
    if (/^<\?xml[ \t\n]/.test(text)) until('?>');
    whole = at;
    while (at < size) {
      if (text[at] !== '<') {
        const end = text.indexOf('<', at);
        const stop = end === -1 ? size : end;
        const raw = text.slice(at, stop);
        if (open.length === 0) {
          if (raw.trim() !== '') fail(at + raw.search(/\S/), root ? 'more follows after the end of the record' : 'the file does not start as XML does');
        } else {
          if (raw.includes(']]>')) fail(at + raw.indexOf(']]>'), 'a "]]>" stands where it may not');
          // A file cut off inside "&amp;" keeps the words before it.
          const kept = end === -1 ? raw.replace(/&[^;\s]{0,12}$/, '') : raw;
          add(plain(kept, at));
          whole = at + kept.length;
        }
        at = stop;
        if (end !== -1) whole = at;
        continue;
      }
      const mark = text[at + 1];
      if (mark === undefined) throw new End();
      if (mark === '/') {
        const from = at;
        at += 2;
        const ended = name();
        space();
        if (at >= size) throw new End();
        if (text[at] !== '>') fail(at, 'a tag is not finished');
        at++;
        if (names.at(-1) !== ended) fail(from, `"${ended.slice(0, 40)}" is closed before it was opened, or out of turn`);
        open.pop();
        names.pop();
        scopeOf.pop();
      } else if (mark === '?') {
        at += 2;
        if (name().toLowerCase() === 'xml') fail(whole, 'a second file starts inside the first');
        until('?>');
      } else if (mark === '!') {
        const ahead = text.slice(at, at + 9);
        if (ahead.startsWith('<!--')) {
          at += 4;
          const comment = until('--');
          if (at >= size) throw new End();
          if (text[at] !== '>') fail(at - 2 - comment.length, 'a comment is not written the way XML asks');
          at++;
        } else if (ahead === '<![CDATA[') {
          at += 9;
          const words = until(']]>');
          if (open.length === 0) fail(whole, 'the file does not start as XML does');
          add(words);
        } else if (ahead.toUpperCase() === '<!DOCTYPE') {
          throw new XmlProblem('This file carries instructions of its own for how to put it together (a DOCTYPE). No clinical record needs them, and a harmful file can hide in them, so the page did not read it.');
        } else if ('<!--'.startsWith(ahead) || '<![CDATA['.startsWith(ahead) || '<!DOCTYPE'.startsWith(ahead)) throw new End();
        else fail(at, 'a tag is not finished');
      } else startTag(at);
      whole = at;
    }
    if (open.length > 0) throw new End();
  } catch (error) {
    if (!(error instanceof End)) throw error;
    if (!root) throw new XmlProblem('This file is empty, or was cut off before the record begins. Ask the sender for it again.');
    cut = { line: lineAt(whole), open: [...open] };
  }
  if (!root) throw new XmlProblem('This file is empty.');
  return { root, elements, cut, text: cut ? text.slice(0, whole) + [...names].reverse().map((one) => `</${one}>`).join('') : text };
}

// ---------- Finding things in what was read ----------

export const isEl = (kid: El | string): kid is El => typeof kid !== 'string';
export const attr = (el: El | null | undefined, name: string, ns = ''): string | null => el?.attrs.find((one) => one.name === name && one.ns === ns)?.value ?? null;
/** The children of that name in the element's own namespace. */
export const all = (el: El | null | undefined, name: string): El[] => (el ? (el.kids.filter((kid) => isEl(kid) && kid.name === name && kid.ns === el.ns) as El[]) : []);
export const one = (el: El | null | undefined, name: string): El | null => (el?.kids.find((kid) => isEl(kid) && kid.name === name && kid.ns === el.ns) as El | undefined) ?? null;
/** The first element down a path of names. */
export const down = (el: El | null | undefined, ...path: string[]): El | null => path.reduce<El | null>((from, name) => one(from, name), el ?? null);

/** Every element under this one, in the order of the file. No recursion, so depth is no danger. */
export function* under(el: El): Generator<El> {
  const stack: El[] = [el];
  while (stack.length) {
    const next = stack.pop()!;
    if (next !== el) yield next;
    for (let i = next.kids.length - 1; i >= 0; i--) {
      const kid = next.kids[i]!;
      if (isEl(kid)) stack.push(kid);
    }
  }
}

/** All the words inside, as the file has them. `between` keeps the words of two cells apart, for looking things up. */
export function wordsIn(el: El | null | undefined, between = ''): string {
  if (!el) return '';
  const out: string[] = [];
  const stack: (El | string)[] = [el];
  while (stack.length) {
    const next = stack.pop()!;
    if (typeof next === 'string') out.push(next);
    else for (let i = next.kids.length - 1; i >= 0; i--) stack.push(next.kids[i]!);
  }
  return out.join(between);
}

export const tidy = (words: string): string => words.replace(/[\s\u00A0]+/g, ' ').trim();
