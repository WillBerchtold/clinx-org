/** Opens the file of finer shapes (LiveFile in lib/clinic-picture-shared.ts) for the live map: its packed lines as paths a canvas draws. */
import { readLines, type LiveFile } from '../../lib/clinic-picture-shared';

/** `shore` is the outline without the sides a piece of water was cut at. */
export interface Piece { path: Path2D; box: [number, number, number, number]; shore?: () => Path2D }
/** Made when a frame first asks for it, so that the map is ready sooner. */
export const once = <T>(make: () => T): (() => T) => { let made: T | undefined; return () => (made ??= make()); };
type Layer = 'abroad' | 'land' | 'water' | 'rivers' | 'counties' | 'lines' | 'lanes' | 'roads';
const LAYERS: readonly Layer[] = ['abroad', 'land', 'water', 'rivers', 'counties', 'lines', 'lanes', 'roads'];
const RINGS: readonly Layer[] = ['abroad', 'land', 'water'];

function piece(lines: readonly Float64Array[], close: boolean): Piece {
  const path = new Path2D();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of lines) {
    for (let i = 0; i < l.length; i += 2) {
      const x = l[i]!, y = l[i + 1]!;
      if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (close) path.closePath();
  }
  return { path, box: [x0, y0, x1, y1] };
}

/** A tile of water is cut at the sides of its box: what runs along them is the cut, not a shore. */
function shoreOf(lines: readonly Float64Array[], [x0, y0, x1, y1]: Piece['box']): Path2D {
  const shore = new Path2D();
  for (const l of lines) for (let i = 0, j = l.length - 2, on = false; i < l.length; j = i, i += 2) {
    const ax = l[j]!, ay = l[j + 1]!, x = l[i]!, y = l[i + 1]!;
    if ((ax === x && (x === x0 || x === x1)) || (ay === y && (y === y0 || y === y1))) { on = false; continue; }
    if (!on) shore.moveTo(ax, ay);
    shore.lineTo(x, y);
    on = true;
  }
  return shore;
}

export interface Opened {
  layers: Record<Layer, Piece[]>;
  /** An area by its rings of edges. */
  area: (rings: LiveFile['zips'][number]['a']) => Piece;
  /** The line around a set of areas: every edge that only one of them has. */
  rim: (areas: readonly LiveFile['zips'][number]['a'][]) => Piece;
}
export function openLive(file: LiveFile): Opened {
  const arcs = readLines(file.arcs);
  return {
    layers: Object.fromEntries(LAYERS.map((k) => [k, file[k].map((t) => {
      const lines = readLines(t), p = piece(lines, RINGS.includes(k));
      return k === 'water' ? { ...p, shore: once(() => shoreOf(lines, p.box)) } : p;
    })])) as Record<Layer, Piece[]>,
    area: (rings) => piece(rings.map((ring) => {
      const steps = ring.map((e) => ({ arc: arcs[e < 0 ? ~e : e]!, back: e < 0 }));
      const out = new Float64Array(steps.reduce((n, s) => n + s.arc.length - 2, 0));
      let at = 0;
      for (const { arc, back } of steps) for (let i = 0; i < arc.length - 2; i += 2) { const j = back ? arc.length - 2 - i : i; out[at++] = arc[j]!; out[at++] = arc[j + 1]!; }
      return out;
    }), true),
    rim: (areas) => {
      const count = new Map<number, number>();
      for (const a of areas) for (const ring of a) for (const e of ring) { const n = e < 0 ? ~e : e; count.set(n, (count.get(n) ?? 0) + 1); }
      return piece([...count].filter(([, n]) => n === 1).map(([e]) => arcs[e]!), false);
    },
  };
}
