// What the page remembers while it is open: the files a person opened and what is on the desk. It is held in
// memory and nowhere else, and clearing the desk lets it go.
import { History } from './desk';
import type { FileNote, PageFacts } from './engine/pdf';
import { Queue, type Drawing } from './pictures';

export interface OpenFile {
  id: string;
  name: string;
  bytes: number;
  kind: 'pdf' | 'tiff';
  facts: PageFacts[];
  notes: FileNote[];
  drawing: Drawing;
  /** Whether each page looks blank. Undefined until it has been looked at. */
  blank: (boolean | undefined)[];
}

export const files = new Map<string, OpenFile>();
export const history = new History();
export const queue = new Queue();
