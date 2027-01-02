/** The classes of src/styles/your-role-scale.css. The pages' policy blocks style attributes, so a picture names its places and lengths this way. */
const within = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));
/** How far along, in percent. */
export const atX = (percent: number): string => `sx-${within(Math.round(percent * 4), 0, 400)}`;
/** How long, in percent. */
export const wide = (percent: number): string => `sw-${within(Math.round(percent * 4), 0, 400)}`;
/** The room before the next mark, never more than there is. */
export const roomOf = (percent: number): string => `sr-${within(Math.floor(percent / 5) * 5, 0, 100)}`;
export const longest = (letters: number): string => `sl-${within(letters, 4, 14)}`;
export const manyOf = (n: number): string => `sn-${within(n, 1, 6)}`;
export const tallOf = (ratio: number): string => `st-${within(Math.round(ratio * 20), 4, 80)}`;
