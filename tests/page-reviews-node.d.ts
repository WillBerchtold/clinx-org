// The Node functions tests/page-reviews.test.ts uses beyond those in tests/hc-records-node.d.ts; the
// project carries no Node type package.
declare module 'node:fs' {
  export function mkdirSync(path: string, options: { recursive: true }): void;
  export function mkdtempSync(prefix: string): string;
  export function rmSync(path: string, options?: { recursive?: boolean; force?: boolean }): void;
  export function writeFileSync(path: string, data: string): void;
  export function readdirSync(path: string, options: { withFileTypes: true }): { name: string; isDirectory(): boolean }[];
}
declare module 'node:os' {
  export function tmpdir(): string;
}
declare module 'node:child_process' {
  export function execFileSync(file: string, args: string[], options?: { stdio?: string[] }): { toString(): string };
}
