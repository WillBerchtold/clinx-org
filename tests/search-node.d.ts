// The Node function tests/search-dist.test.ts uses beyond those in tests/hc-records-node.d.ts; the
// project carries no Node type package.
declare module 'node:zlib' {
  /** Brotli-compressed bytes, to measure what a file costs over the wire. */
  export function brotliCompressSync(data: Uint8Array, options?: { params?: Record<number, number> }): Uint8Array;
  export const constants: { BROTLI_PARAM_QUALITY: number };
}
