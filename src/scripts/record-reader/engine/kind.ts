// What a file is, when it is not a clinical record this page can read: one plain sentence for each kind,
// so the person knows what to do next.
import { isZip } from './unzip';
import type { El } from './xml';

export const HL7 = 'urn:hl7-org:v3';

const starts = (bytes: Uint8Array, ...values: number[]): boolean => values.every((value, i) => bytes[i] === value);

/** Null when the bytes may be XML or a zip. */
export function notXml(bytes: Uint8Array): string | null {
  if (bytes.length === 0) return 'This file is empty.';
  if (isZip(bytes)) return null;
  if (starts(bytes, 0x25, 0x50, 0x44, 0x46)) return 'This is a PDF. It opens as it is: double-click it on your computer.';
  if (starts(bytes, 0x37, 0x7a, 0xbc, 0xaf) || starts(bytes, 0x52, 0x61, 0x72, 0x21) || starts(bytes, 0x1f, 0x8b)) return 'This file is packed in a way this page cannot undo. Unpack it on your computer and open the .xml file.';
  if (starts(bytes, 0xd0, 0xcf, 0x11, 0xe0)) return 'This is an Office or Outlook file, not a clinical record in XML. If it is a message, save its attachment and open that.';
  if (starts(bytes, 0xff, 0xd8) || starts(bytes, 0x89, 0x50, 0x4e, 0x47) || starts(bytes, 0x49, 0x49, 0x2a) || starts(bytes, 0x4d, 0x4d, 0, 0x2a)) return 'This is a picture, not a clinical record in XML.';
  const head = new TextDecoder('windows-1252').decode(bytes.subarray(0, 600)).replace(/^(\u00EF\u00BB\u00BF|\u00FF\u00FE|\u00FE\u00FF)/, '').replace(/\0/g, '').trimStart();
  if (head.startsWith('<')) return null;
  if (/^(MSH|FHS|BHS)\|/.test(head)) return 'This is an HL7 version 2 message, made for one system to send another. This page reads C-CDA records, which are XML.';
  if (/^[{[]/.test(head)) return /resourceType/.test(head) ? 'This is a FHIR file in JSON. This page reads C-CDA records, which are XML.' : 'This is a JSON file. This page reads C-CDA records, which are XML.';
  if (/^(ISA\*|{\\rtf)/.test(head)) return head.startsWith('ISA') ? 'This is an insurance transaction file, not a clinical record.' : 'This is a document for a word processor, not a clinical record in XML.';
  if (/^(Received|Return-Path|From|To|Subject|Date|Message-ID|MIME-Version|Delivered-To|Content-Type):/i.test(head)) return 'This is a saved email message. Save its attachment first, then open that.';
  return 'This is not an XML file. The record an outside hospital sends ends in .xml, or is a .zip that holds one.';
}

/** Null when the first element is a clinical record in the form this page reads. */
export function notRecord(root: El): string | null {
  // HL7's own examples sometimes leave the namespace out, and nothing else is called ClinicalDocument.
  if (root.name === 'ClinicalDocument' && (root.ns === HL7 || root.ns === '')) return null;
  if (root.name === 'ContinuityOfCareRecord') return 'This is a CCR, an older kind of record that came before C-CDA. This page reads C-CDA records only. Ask the sender for a C-CDA or a PDF.';
  if (root.ns.endsWith('//hl7.org/fhir')) return 'This is a FHIR file. This page reads C-CDA records only.';
  if (root.name === 'SubmitObjectsRequest') return 'This is the packing list that came with a record, not the record. Open the other .xml file that came with it, or the whole .zip.';
  if (root.name === 'stylesheet' || root.name === 'transform') return 'This is a style sheet that came with a record, not the record. Open the other .xml file that came with it.';
  if (root.name.toLowerCase() === 'html') return 'This is a web page, not a clinical record.';
  if (root.ns === HL7) return `This is an HL7 message or a piece of a record ("${root.name.slice(0, 60)}"), not a whole clinical document.`;
  return `This XML file is not a clinical record. A C-CDA begins with "ClinicalDocument", and this one begins with "${root.name.slice(0, 60)}".`;
}
