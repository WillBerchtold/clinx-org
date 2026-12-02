export interface Hit { path: string; line: number; term: string; match: string }
export const TERMS: { id: string; re: RegExp }[];
export const ALLOW: { path: string; term: string; text?: string; why: string }[];
export function scanText(path: string, text: string): Hit[];
export function scan(root: string, files?: string[]): Hit[];
