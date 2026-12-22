/** The copy of pdf-lib the site serves, for the tests. */
import source from '../../vendor/pdf-lib.min.js?raw';
import type { PdfLib } from '../../src/scripts/fax-desk/engine/pdf-lib';

const held = { exports: {} };
new Function('module', 'exports', source)(held, held.exports);
export const lib = held.exports as PdfLib;
