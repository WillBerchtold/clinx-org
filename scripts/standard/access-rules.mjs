// What a screen reader or a voice command needs from every built page and a script can read off its HTML.
// Used by scripts/check-standard.mjs on the whole site and by tests/accessibility.test.ts.
// Each rule has let a page through before: see the names of the rules in accessProblems.
import { decode } from './rules.mjs';

const attr = (tag, name) => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? decode(m[1]) : null;
};
/** The words a sighted reader sees in a piece of markup: hidden words and drawings' names left out. */
const seen = (html) =>
  decode(
    html
      .replace(/<(title|desc|style)\b[^>]*>[\s\S]*?<\/\1>/g, ' ')
      .replace(/<(span|small|b|i)\b[^>]*(?:visually-hidden|aria-hidden="true")[^>]*>[^<]*<\/\1>/g, ' ')
      .replace(/<[^>]+>/g, ' '),
  );
/** Letters and digits only, so spacing and signs do not matter. */
const bare = (words) => words.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '');

/** One sentence for each fault on a built page. */
export function accessProblems(html) {
  const problems = [];
  const body = html.slice(Math.max(0, html.indexOf('<body'))).replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/g, '');

  const ids = new Set();
  const twice = new Set();
  const landmarks = [];
  const levels = [];
  let nav = null;
  let current = 0;
  for (const [tag, close, name] of body.matchAll(/<(\/?)([a-z][a-z0-9]*)\b(?:[^>"]|"[^"]*")*>/gi)) {
    if (close) {
      if (name === 'nav') nav = null;
      continue;
    }
    const id = attr(tag, 'id');
    if (id !== null) {
      if (ids.has(id)) twice.add(id);
      ids.add(id);
    }
    if (name === 'nav' || name === 'aside' || name === 'section') {
      landmarks.push({ role: name, label: attr(tag, 'aria-label'), by: attr(tag, 'aria-labelledby') });
      if (name === 'nav') {
        nav = attr(tag, 'aria-label') ?? '';
        current = 0;
      }
    }
    if (nav !== null && attr(tag, 'aria-current') === 'page') {
      current += 1;
      if (current === 2) problems.push(`the list "${nav}" marks two links as the current page`);
    }
    if (/^h[1-6]$/.test(name)) {
      levels.push(Number(name[1]));
      const role = attr(tag, 'role');
      if (role !== null) problems.push(`a heading carries the role "${role}", so it is no longer read as a heading`);
    }
  }
  if (twice.size > 0) problems.push(`the same id is used twice: ${[...twice].slice(0, 4).join(', ')}`);

  // A list of the page's regions tells them apart by name. The two "Main" menus are one menu, drawn for a wide window and for a phone.
  const textOfId = (id) => {
    const m = new RegExp(`<([a-z0-9]+)\\b[^>]*\\sid="${id}"[^>]*>([\\s\\S]*?)</\\1>`).exec(body);
    return m ? decode(m[2].replace(/<[^>]+>/g, ' ')) : '';
  };
  const names = new Set();
  for (const { role, label, by } of landmarks) {
    const name = (label ?? (by ? by.split(/\s+/).map(textOfId).join(' ') : '')).replace(/\s+/g, ' ').trim();
    if (name === '' || (role === 'nav' && name === 'Main')) continue;
    const key = `${role} ${name}`;
    if (names.has(key)) problems.push(`two ${role} regions share the name "${name}"`);
    names.add(key);
  }

  const jump = levels.findIndex((level, i) => i > 0 && level > levels[i - 1] + 1);
  if (jump > 0) problems.push(`a heading goes from level ${levels[jump - 1]} to level ${levels[jump]}`);

  // Someone who speaks the words on a control must reach it: its name begins with, or holds, those words.
  for (const [, , tag, inner] of body.matchAll(/<(a|button)\b((?:[^>"]|"[^"]*")*\saria-label="[^"]*"(?:[^>"]|"[^"]*")*)>([\s\S]*?)<\/\1>/g)) {
    const words = bare(seen(inner));
    const label = attr(` ${tag}`, 'aria-label');
    if (words !== '' && !bare(label).includes(words)) problems.push(`a control that shows "${seen(inner).replace(/\s+/g, ' ').trim().slice(0, 60)}" is named "${label.slice(0, 60)}"`);
  }
  return problems;
}
