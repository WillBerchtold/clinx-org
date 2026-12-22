/**
 * The parts of pdf-lib (vendor/pdf-lib.min.js) the Fax Desk uses, as types. The library is passed in,
 * so the page uses the file the site serves and the tests use the same file from the folder.
 */
export interface PdfName {
  asString(): string;
}
export interface PdfRef {
  readonly tag: string;
}
export interface PdfNumber {
  asNumber(): number;
}
export interface PdfBool {
  asBoolean(): boolean;
}
export type PdfObject = object;

export interface PdfDict {
  entries(): [PdfName, PdfObject][];
  get(key: PdfName): PdfObject | undefined;
  set(key: PdfName, value: PdfObject): void;
  has(key: PdfName): boolean;
  delete(key: PdfName): boolean;
}
export interface PdfArray {
  asArray(): PdfObject[];
  push(value: PdfObject): void;
}
export interface PdfRawStream {
  readonly dict: PdfDict;
  readonly contents: Uint8Array;
}
export interface PdfContext {
  trailerInfo: { Root?: PdfObject; Encrypt?: PdfObject };
  lookup(value: PdfObject | undefined): PdfObject | undefined;
  nextRef(): PdfRef;
  assign(ref: PdfRef, value: PdfObject): void;
  register(value: PdfObject): PdfRef;
  /** Plain values as PDF objects: strings become names, arrays arrays, objects dictionaries. */
  obj(value: unknown): PdfObject;
  stream(contents: Uint8Array | string, dict: Record<string, unknown>): PdfRawStream;
  flateStream(contents: Uint8Array | string, dict?: Record<string, unknown>): PdfRawStream;
}
export interface PdfFont {
  widthOfTextAtSize(text: string, size: number): number;
}
export interface PdfPage {
  readonly node: PdfDict;
  drawText(text: string, options: Record<string, unknown>): void;
  drawLine(options: Record<string, unknown>): void;
  drawRectangle(options: Record<string, unknown>): void;
  setRotation(turn: object): void;
}
export interface PdfDocument {
  readonly context: PdfContext;
  readonly catalog: PdfDict | undefined;
  addPage(size: [number, number]): PdfPage;
  embedFont(name: string): Promise<PdfFont>;
  save(options?: { useObjectStreams?: boolean; objectsPerTick?: number }): Promise<Uint8Array>;
}

type Kind<T> = abstract new (...args: never[]) => T;

export interface PdfLib {
  PDFDocument: {
    load(bytes: Uint8Array, options: Record<string, unknown>): Promise<PdfDocument>;
    create(options: { updateMetadata: boolean }): Promise<PdfDocument>;
  };
  PDFName: Kind<PdfName> & { of(name: string): PdfName };
  PDFDict: Kind<PdfDict> & { withContext(context: PdfContext): PdfDict };
  PDFArray: Kind<PdfArray> & { withContext(context: PdfContext): PdfArray };
  PDFRawStream: Kind<PdfRawStream> & { of(dict: PdfDict, contents: Uint8Array): PdfRawStream };
  PDFRef: Kind<PdfRef>;
  PDFNumber: Kind<PdfNumber> & { of(value: number): PdfNumber };
  PDFBool: Kind<PdfBool>;
  PDFString: Kind<PdfObject>;
  PDFHexString: Kind<PdfObject> & { of(hex: string): PdfObject };
  PDFInvalidObject: Kind<PdfObject>;
  PDFNull: PdfObject;
  StandardFonts: Record<string, string>;
  rgb(red: number, green: number, blue: number): object;
  degrees(angle: number): object;
  decodePDFRawStream(stream: PdfRawStream): { decode(): Uint8Array };
}
