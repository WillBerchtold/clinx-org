// The second reading. The page's own reader made what is on the screen. Here the browser's reader, a
// different program, reads the same file, and every section on the screen is held against it: the same
// letters in the same order, the same rows, the same items. Nothing it finds is drawn. It says only
// whether the two agree, and where they do not.
export interface Second {
  /** The browser could not read the file at all. */
  refused: boolean;
  sections: number;
  /** Rows of tables, without the rows of headings. */
  rows: number;
  items: number;
  /** The numbers of the sections that differ. */
  differ: number[];
}

/** Every letter, and no spaces: the two may break lines in other places. */
const letters = (words: string): string => words.replace(/[\s\u200B\uFEFF]+/g, '');

function shown(node: Element): string {
  const copy = node.cloneNode(true) as Element;
  for (const added of copy.querySelectorAll('[data-rr-own]')) added.remove();
  return letters(copy.textContent ?? '');
}
const inside = (nodes: Element[], name: string): Element[] => nodes.flatMap((node) => [...node.getElementsByTagNameNS('*', name)]);

export function secondReading(xml: string, drawn: ReadonlyMap<number, Element>): Second {
  const out: Second = { refused: false, sections: 0, rows: 0, items: 0, differ: [] };
  const file = new DOMParser().parseFromString(xml, 'application/xml');
  const root = file.documentElement;
  if (root.localName !== 'ClinicalDocument' || file.getElementsByTagName('parsererror').length > 0) return { ...out, refused: true };
  const sections = [...root.getElementsByTagNameNS(root.namespaceURI, 'section')];
  out.sections = sections.length;
  sections.forEach((section, i) => {
    const texts = [...section.children].filter((kid) => kid.localName === 'text' && kid.namespaceURI === root.namespaceURI);
    const [rows, items] = [inside(texts, 'tr'), inside(texts, 'item').length];
    out.rows += rows.filter((row) => row.parentElement?.localName !== 'thead').length;
    out.items += items;
    const mine = drawn.get(i + 1);
    const same =
      mine !== undefined &&
      shown(mine) === letters(texts.map((text) => text.textContent ?? '').join('')) &&
      mine.querySelectorAll('tr:not([data-rr-own])').length === rows.length &&
      mine.querySelectorAll('li').length === items;
    if (!same) out.differ.push(i + 1);
  });
  if (drawn.size > sections.length) for (const n of drawn.keys()) if (n > sections.length) out.differ.push(n);
  return out;
}
