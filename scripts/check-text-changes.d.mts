// Types for scripts/check-text-changes.mjs, for the tests.
export interface Change { was: string | null; now: string | null }
export interface Group { id: string; kind: 'words' | 'removed' | 'added' | 'names' | 'numbers'; pairs: Map<string, Change & { files: string[] }>; more: number; files: Set<string> }
export function pageUnits(html: string): string[];
export function downloadUnits(file: string, text: string): string[];
export function pageChanges(oldUnits: string[], newUnits: string[]): Change[];
export function compareSites(oldDir: string | null, newDir: string): { problems: string[]; groups: Group[]; hash: string | null; pages: number };
export function recordProblems(dir: string, hash: string, groups: Group[]): string[];
export function owedClaimsRows(reviewsDir: string): string[];
export function sincePublished(root: string, published: string): { pub: string; dataOnly: boolean; looks: boolean };
export function reportLines(groups: Group[], pages: number, full?: boolean): string[];
export function plainGroup(group: Group): boolean;
