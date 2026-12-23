// The few parts of a page that the report draws on, for tests that run without a browser. It keeps every
// text it is given, so a test can read all that the page would show, folds and small lines too.
class Part {
  readonly children: (Part | string)[] = [];
  readonly attributes = new Map<string, string>();
  constructor(readonly tag: string) {}
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  append(...children: (Part | string)[]): void {
    this.children.push(...children);
  }
  addEventListener(): void {}
}

/** Every text and every attribute of a part, in the order of the page. */
const wordsOf = (part: Part | string): string => (typeof part === 'string' ? part : [...part.attributes.values(), ...part.children.map(wordsOf)].join('\n'));

/** Draws with the parts above in place of a browser's, and gives the words of what was drawn. */
export function drawn(work: () => unknown[]): string {
  const page = globalThis as unknown as Record<string, unknown>;
  const make = (_: string, tag: string): Part => new Part(tag);
  page['document'] = { createElement: (tag: string) => new Part(tag), createElementNS: make };
  page['HTMLElement'] = Part;
  try {
    return (work() as Part[]).map(wordsOf).join('\n');
  } finally {
    delete page['document'];
    delete page['HTMLElement'];
  }
}
