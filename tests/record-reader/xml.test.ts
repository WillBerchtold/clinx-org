import { describe, expect, it } from 'vitest';
import { decode } from '../../src/scripts/record-reader/engine/decode';
import { LIMITS, all, attr, one, readXml, wordsIn } from '../../src/scripts/record-reader/engine/xml';
import { bytesOf, read, record, section } from './make';

// The page's own XML reader. It is strict where a mistake could change a word, and it knows nothing of
// entities, addresses or style sheets, so a file has nothing to call.
const refused = (text: string): string => {
  try {
    readXml(text);
  } catch (error) {
    return (error as Error).message;
  }
  return 'it was read';
};

describe('reading XML', () => {
  it('reads tags, namespaces, both quotes, CDATA, comments and character references', () => {
    const { root } = readXml(`<?xml version="1.0"?><a:r xmlns:a="u:1" xmlns="u:2"><b c='1 "x"' a:d="&lt;&#x41;&#66;&amp;"/>t<![CDATA[<raw> & ]]><!-- gone --><?gone too?></a:r>`);
    expect([root.name, root.ns]).toEqual(['r', 'u:1']);
    const b = one(root, 'b')!;
    // A child in another namespace than its parent is not taken for one of its own.
    expect(b).toBeNull();
    const kid = root.kids[0] as Exclude<(typeof root.kids)[number], string>;
    expect([kid.ns, attr(kid, 'c'), attr(kid, 'd', 'u:1'), wordsIn(root)]).toEqual(['u:2', '1 "x"', '<AB&', 't<raw> & ']);
  });
  it('refuses any DOCTYPE, so no entity can be defined, near or far', () => {
    const bomb = `<!DOCTYPE lolz [<!ENTITY a "ha"><!ENTITY b "&a;&a;&a;&a;">]><r>&b;</r>`;
    const outside = `<!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><r>&x;</r>`;
    const web = `<!DOCTYPE r SYSTEM "https://example.invalid/x.dtd"><r/>`;
    for (const text of [bomb, outside, web, ` \n${bomb}`]) expect(refused(text)).toMatch(/DOCTYPE/);
  });
  it('refuses an entity nobody defined, and characters XML does not allow', () => {
    for (const text of ['<r>&nbsp;</r>', '<r>&#0;</r>', '<r>&#xFFFFFF;</r>', '<r>&</r>', '<r a="<"/>']) expect(refused(text), text).toMatch(/damaged/);
  });
  it('refuses tags out of turn, an attribute given twice, a prefix nobody explained and a second root', () => {
    for (const text of ['<a><b></a></b>', '<a b="1" b="2"/>', '<a x:b="1"/>', '<x:a/>', '<a/><b/>', '<a/>words', '</a>']) expect(refused(text), text).toMatch(/damaged/);
  });
  it('stops at a depth no record reaches', () => {
    expect(refused('<a>'.repeat(LIMITS.depth + 5) + '</a>'.repeat(LIMITS.depth + 5))).toMatch(/deep|nested/i);
    expect(refused('<a>'.repeat(LIMITS.depth - 1) + '</a>'.repeat(LIMITS.depth - 1))).toBe('it was read');
  });
  it('says where a cut-off file ends, and closes what was open', () => {
    const file = readXml('<a>\n<b>one</b>\n<c>two <d>thr');
    expect(file.cut?.line).toBe(3);
    expect(file.cut?.open.map((el) => el.name)).toEqual(['a', 'c', 'd']);
    expect(wordsIn(file.root)).toBe('\none\ntwo thr');
    expect(wordsIn(readXml(file.text).root)).toBe('\none\ntwo thr');
    expect(readXml(readXml('<a><b>one</b><c x="').text).cut).toBeNull();
  });
  it('finds only the children it is asked for, never one deeper', () => {
    const { root } = readXml('<a><b/><c><b/></c><b/></a>');
    expect(all(root, 'b')).toHaveLength(2);
  });
});

describe('letters', () => {
  const words = 'María Ñúñez, 38 °C, Zoë, 陳';
  it('reads accented and other names in UTF-8, with and without a mark at the start', () => {
    for (const start of [[], [0xef, 0xbb, 0xbf]]) expect(decode(new Uint8Array([...start, ...bytesOf(`<r>${words}</r>`)]))).toEqual({ text: `<r>${words}</r>`, warn: null });
  });
  it('reads UTF-16, both ways round', () => {
    const text = `<?xml version="1.0" encoding="UTF-16"?><r>${words}</r>`;
    for (const little of [true, false]) {
      const bytes = new Uint8Array(2 + text.length * 2);
      const view = new DataView(bytes.buffer);
      view.setUint16(0, 0xfeff, little);
      [...text].forEach((_, i) => view.setUint16(2 + i * 2, text.charCodeAt(i), little));
      expect(decode(bytes).text).toBe(text);
    }
  });
  it('reads the encoding a file declares, and warns when the letters do not fit it', () => {
    const latin = (head: string): Uint8Array => new Uint8Array([...bytesOf(head), 0xd1, ...bytesOf('</r>')]);
    expect(decode(latin('<?xml version="1.0" encoding="ISO-8859-1"?><r>')).text).toContain('Ñ');
    const wrong = decode(latin('<?xml version="1.0" encoding="UTF-8"?><r>'));
    expect(wrong.text).toContain('Ñ');
    expect(wrong.warn).toMatch(/letters/);
  });
  it('shows a Spanish name and an accented text as they stand', () => {
    const one_ = read(section('Alergias', 'Ninguna conocida. Niño, corazón, ¿dolor?'), { given: 'José María', family: 'Núñez de la Peña' });
    expect(one_.header.patients[0]!.name).toBe('José María Núñez de la Peña');
    expect(one_.sections[0]!.title).toBe('Alergias');
  });
});

describe('what is not a record', () => {
  const says = (text: string): string => {
    try {
      read('', { root: text });
    } catch (error) {
      return (error as Error).message;
    }
    return 'it was read';
  };
  it('refuses other XML with one plain sentence', async () => {
    const { readRecord } = await import('../../src/scripts/record-reader/engine/record');
    const told = (xml: string): string => {
      try {
        readRecord(xml);
      } catch (error) {
        return (error as Error).message;
      }
      return 'it was read';
    };
    expect(told('<rss><channel/></rss>')).toContain('not a clinical record');
    expect(told('<Bundle xmlns="http://hl7.org/fhir"/>')).toContain('FHIR');
    expect(told('<ContinuityOfCareRecord/>')).toContain('CCR');
    expect(told('<html><body/></html>')).toContain('web page');
    expect(told('<PRPA_IN201305UV02 xmlns="urn:hl7-org:v3"/>')).toContain('not a whole clinical document');
    expect(says('xmlns="urn:something-else"')).toContain('not a clinical record');
  });
  it('reads a very long record in a few seconds', () => {
    const rows = Array.from({ length: 40_000 }, (_, i) => `<tr ID="r${i}"><td>Reading ${i}</td><td>${i % 200} mmHg</td></tr>`).join('');
    const text = record(section('Results', `<table><tbody>${rows}</tbody></table>`));
    const started = performance.now();
    const { counts } = read(section('Results', `<table><tbody>${rows}</tbody></table>`));
    expect(counts.rows).toBe(40_000);
    expect(text.length).toBeGreaterThan(2_000_000);
    expect(performance.now() - started).toBeLessThan(8_000);
  });
});
