// From the bytes of a file to its text. XML says in its first line how its letters are written; when the
// bytes do not agree with that line, the page reads them the likelier way and says so, because it is the
// accents in a name that go wrong.

export interface Decoded {
  text: string;
  /** What the person should know about the letters, or null. */
  warn: string | null;
}

const LABELS: Record<string, string> = {
  'utf-8': 'utf-8',
  utf8: 'utf-8',
  'us-ascii': 'utf-8',
  ascii: 'utf-8',
  'utf-16': 'utf-16le',
  'utf-16le': 'utf-16le',
  'utf-16be': 'utf-16be',
  'iso-8859-1': 'windows-1252',
  latin1: 'windows-1252',
  'windows-1252': 'windows-1252',
  'iso-8859-15': 'iso-8859-15',
  'windows-1250': 'windows-1250',
  'iso-8859-2': 'iso-8859-2',
};

/** The encoding the first line names, in small letters, or an empty string. */
function named(bytes: Uint8Array): string {
  const head = String.fromCharCode(...bytes.subarray(0, 400)).replace(/\0/g, '');
  return /^\s*<\?xml[^>]*?\sencoding\s*=\s*["']([A-Za-z0-9._-]+)["']/.exec(head)?.[1]?.toLowerCase() ?? '';
}

export function decode(bytes: Uint8Array): Decoded {
  const [a, b, c, d] = bytes;
  if (a === 0xff && b === 0xfe) return { text: new TextDecoder('utf-16le').decode(bytes), warn: null };
  if (a === 0xfe && b === 0xff) return { text: new TextDecoder('utf-16be').decode(bytes), warn: null };
  // No mark in front: a file of two-byte letters still shows it in its first two, "<" and "?".
  if (a === 0x3c && b === 0 && d === 0) return { text: new TextDecoder('utf-16le').decode(bytes), warn: null };
  if (a === 0 && b === 0x3c && c === 0) return { text: new TextDecoder('utf-16be').decode(bytes), warn: null };

  const says = named(bytes);
  const label = says === '' || says.startsWith('utf-16') ? 'utf-8' : LABELS[says];
  if (label && label !== 'utf-8') {
    const text = new TextDecoder(label).decode(bytes);
    // Accents written in UTF-8 follow a pattern that text in the older sets practically never has.
    if (/[\u0080-\uFFFF]/.test(text)) {
      try {
        return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true }), warn: `The file says its letters are written as "${says}", and they are written as UTF-8. The page read them as UTF-8. Check the accented letters in names.` };
      } catch {
        // They are what the file says they are.
      }
    }
    return { text, warn: null };
  }
  try {
    // "stream" lets a letter cut in half at the very end pass: the reader of XML then says the file is cut off.
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true });
    return { text, warn: label ? null : `The file says its letters are written as "${says}", which this page does not know. It read them as UTF-8. Check the accented letters.` };
  } catch {
    const text = new TextDecoder('utf-8').decode(bytes);
    const lost = text.split('\uFFFD').length - 1;
    // Real accented letters read this way mean the file is UTF-8 with a few bad bytes in it.
    if (/[\u0080-\uFFFC]/.test(text)) return { text, warn: `${lost === 1 ? 'One letter' : `${lost.toLocaleString('en-US')} letters`} in this file could not be read. ${lost === 1 ? 'It is' : 'Each is'} shown as \uFFFD.` };
    return { text: new TextDecoder('windows-1252').decode(bytes), warn: 'The file is not written in the letters it says it is. The page read it as Windows-1252, the usual mistake. Check the accented letters in names.' };
  }
}
