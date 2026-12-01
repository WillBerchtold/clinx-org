// Types for scripts/check-page-reviews.mjs, for the tests.
export const OWES_REVIEW_EXEMPTION: boolean;
export const START_PIN: string;
export const SHOT_KEYS: string[];
export const EXTRA_INPUTS: Record<string, string[]>;
export const FS_READS: Record<string, string[]>;
export const EXTRA_ROUTES: Record<string, string>;
export type Kind = 'template' | 'endpoint' | 'claims';
export const CLAIMS: RegExp[];
export function isClaimsTemplate(id: string): boolean;
export const ATTACK_FAMILIES: string[];
export const ATTACK_PATH: RegExp;
export function claimsProblems(record: unknown, ctx: { id: string; hash: string; wasLive: boolean; teamDir?: string | null; today?: string }): string[];
export type RubricItem = { id: string; naAllowed: boolean; kind: Kind };
export function listTemplates(root: string): string[];
export function listEndpoints(root: string): string[];
export function isData(relPath: string): boolean;
export function shapeOf(value: unknown): string;
export function dataShape(absPath: string, cache?: Map<string, string>): string;
export function sourceOf(root: string, id: string): string | null;
export function templateInputs(root: string, id: string, versions?: Record<string, string>, shapes?: Map<string, string>): { files: string[]; dataFiles: string[]; packages: string[]; hash: string };
export function hashTemplates(root: string): Map<string, string>;
export function hashEndpoints(root: string): Map<string, string>;
export function routeOf(id: string): string;
export function pagesByTemplate(ids: string[], dist: string): { pages: Map<string, { route: string; size: number; file: string }[]>; unmatched: string[] };
export function sampleOf(pages: { route: string; size: number; file: string }[]): string[];
export function readRubric(text: string): RubricItem[];
export function recordProblems(
  record: unknown,
  ctx: { id: string; hash: string; rubric: RubricItem[]; kind?: Kind; shotsDir?: string | null; today?: string },
): string[];
export function recordPathOf(id: string, kind?: Kind): string;
export function checkReviews(opts: { root: string; reviewsDir: string; pin?: string; exemption?: boolean; today?: string; shotsDir?: string | null; teamDir?: string | null }): {
  id: string;
  kind: Kind;
  state: 'pass' | 'owes' | 'block';
  problems: string[];
}[];
