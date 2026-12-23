// The Node functions tests/search-dist.test.ts, tests/pharmacy-payments/prices.test.ts and
// tests/record-reader/open.test.ts use beyond those in tests/hc-records-node.d.ts; the project carries no Node type package.
declare module 'node:zlib' {
  export function brotliDecompressSync(data: Uint8Array): Uint8Array;
  /** Brotli-compressed bytes, to measure what a file costs over the wire. */
  export function brotliCompressSync(data: Uint8Array, options?: { params?: Record<number, number> }): Uint8Array;
  /** The same in the older form that every browser takes. */
  export function gzipSync(data: string): Uint8Array;
  /** The way a zip packs a file. */
  export function deflateRawSync(data: Uint8Array): Uint8Array;
  export const constants: { BROTLI_PARAM_QUALITY: number };
}
