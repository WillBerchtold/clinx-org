/**
 * The map of states drawn from their outlines: the United States with each state in its own shape,
 * and the District of Columbia.
 *
 * In plain words: a section says, for each state, how it is drawn (filled, outlined or plain),
 * where it leads and what a screen reader should say. This file turns that into one inline picture.
 * Each state carries its two-letter code. A state too small to hold its code (Rhode Island, Delaware,
 * the District of Columbia and their neighbours) has it beside the map, joined by a line. A section
 * can ask for a row of territories under the states, and for a sentence beside each of a few states
 * (the wide form). Each state has a short class with its own code (t-ri), which the line under the
 * map uses to show that state's sentence while the pointer or the keyboard is on it
 * (src/components/kit/KAtlasMap.astro, src/components/StateMap.astro). No script is involved.
 *
 * The outlines are in state-shapes.ts, written by scripts/make-state-shapes.mjs. The list of places,
 * and the grid of squares that the pages not yet moved to this map still draw, are in state-map.ts.
 */
import { STATES as GRID_STATES, TERRITORIES, TERRITORY_ROW_LABEL, type MapTile as GridTile, type StateTile } from './state-map';
import { SHAPE_FRAME, STATE_SHAPES } from './state-shapes';

/** The states and the District of Columbia, A to Z by code: the order they are read out in. */
const STATES: readonly StateTile[] = [...GRID_STATES].sort((a, b) => a.code.localeCompare(b.code, 'en'));

/** The size of a territory's square in the row under the map, in the picture's units. */
const TILE = { size: 64, gap: 10, radius: 6 } as const;

/** How a filled state is inked: solid (the default), ruled with fine lines, dotted, or crossed by broad stripes. */
export type MapShade = 'lines' | 'dots' | 'stripes';

/** How one state is drawn. The same as a square of the grid, with a second and third kind of "has". */
export interface MapTile extends GridTile {
  /** For a filled state: 'lines' or 'dots' draws it lighter than solid, and 'stripes' marks one that is not like the others of its kind. */
  shade?: MapShade;
}

const esc = (t: string): string => t.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export interface AtlasMapOptions {
  /** A unique id on the page, for the picture's title and description. */
  id: string;
  /** The picture's name, for a screen reader. */
  title: string;
  /** One or two sentences that say what the picture shows, for a screen reader. */
  desc: string;
  /** How each state is drawn. Called once for each place on the map. */
  tile: (place: StateTile) => MapTile;
  /** True to add the row of territories under the states. */
  territories?: boolean;
  /** Extra class names on the picture, for a section's own colours. */
  class?: string;
  /**
   * The wide form: a sentence beside the map for each of up to twelve states, joined to its state by a
   * line. A page that draws it also gives the same sentences as a list, for a narrow screen.
   */
  notes?: readonly MapNote[];
}

/** Where a section's own marks meet a state, in the picture's own units: the point its code sits on, or its middle when the code sits beside the map. */
export function stateCentre(code: string): [number, number] {
  const at = CODE_AT[code] ?? STATE_SHAPES[code]?.at;
  if (!at) throw new Error(`Unknown state: ${code}`);
  return [at[0], at[1]];
}

/** One sentence beside the map, about one state. */
export interface MapNote {
  code: string;
  text: string;
  /** The side of the map the sentence sits on, where the nearest side has no clear way to it. */
  side?: 'left' | 'right' | 'top' | 'bottom';
  /** Where the sentence leads, the same place as its state's shape; the sentence is then a link. */
  href?: string;
  /** Under the sentence, where the link goes in a few words ("Open the report on ClinX"). */
  go?: string;
}

/** States whose code sits on open water beside them: it keeps the ink of the page, with a clear box to point at. */
const CODE_OFFSHORE: ReadonlySet<string> = new Set(['HI']);
/** The space between the states and the row of territories, with its label. */
const TERRITORY_GAP = 56;
/** Room right of the outlines for the codes of the small states of the north-east. */
const WIDTH = SHAPE_FRAME.width + 25;

/** Where a state's code is drawn when the middle of its largest piece is a poor place for it. */
const CODE_AT: Readonly<Record<string, readonly [number, number]>> = {
  FL: [771, 506], LA: [566, 462], ID: [203, 172], CA: [72, 300], MI: [676, 208], KY: [690, 318], WV: [758, 301], HI: [262, 560], OK: [470, 388], NY: [822, 172], VA: [806, 300], MN: [520, 140], TX: [440, 462], AK: [118, 500], MS: [612, 437], AL: [677, 432],
};
/** The states too small to hold a code: where it sits instead. A line joins it to the state. */
const CODE_BESIDE: Readonly<Record<string, readonly [number, number]>> = {
  VT: [846, 92], NH: [876, 68], MA: [948, 160], RI: [948, 194], CT: [948, 228], NJ: [948, 262], DE: [948, 296], MD: [948, 330], DC: [948, 364],
};

/** The column of codes at the right edge, and the gaps a line can pass through: above it, between its rows, below it. */
const BESIDE_X = 948;
const BESIDE_GAPS: readonly number[] = [138, 177, 211, 245, 279, 313, 347, 386];

const shapeOf = (code: string): { d: string; at: readonly [number, number] } => {
  const shape = STATE_SHAPES[code];
  if (!shape) throw new Error(`No outline for ${code}`);
  return shape;
};

/** Breaks a sentence into lines of at most `width` characters, at spaces. */
function lines(text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (line && line.length + 1 + word.length > width) {
      out.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  return out;
}

type Point = readonly [number, number];
type Segment = readonly [Point, Point];
const isEast = (beside: readonly [number, number]): boolean => beside[0] > SHAPE_FRAME.width - 60;
const codeAt = (code: string): readonly [number, number] => CODE_BESIDE[code] ?? CODE_AT[code] ?? shapeOf(code).at;
/** The room a state's code takes, with a little air round it: left, top, right, bottom. */
function codeRoom(code: string): readonly [number, number, number, number] {
  const [x, y] = codeAt(code);
  const beside = CODE_BESIDE[code];
  return beside && isEast(beside) ? [x - 10, y - 16, x + 44, y + 16] : [x - 26, y - 16, x + 26, y + 16];
}
/** Where the line from a small state reaches its code. */
function leadEnd(code: string): Point {
  const [x, y] = CODE_BESIDE[code]!;
  return isEast(CODE_BESIDE[code]!) ? [x - 6, y] : [x, y + 13];
}
function meet(a: Point, b: Point, c: Point, d: Point): boolean {
  const turn = (p: Point, q: Point, r: Point): number => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return turn(a, b, c) !== turn(a, b, d) && turn(c, d, a) !== turn(c, d, b);
}
/** What a sentence's line must keep clear of: the codes drawn on the map, the lines to the small states' codes and where each starts, and the lines already drawn. */
class Clear {
  private readonly rooms: (readonly [number, number, number, number])[];
  private readonly lines: Segment[];
  constructor(noted: ReadonlySet<string>) {
    const drawn = STATES.filter((place) => !noted.has(place.code));
    const beside = drawn.filter((place) => CODE_BESIDE[place.code]);
    // A line also keeps clear of the point in a small state where the line to its code starts.
    const starts = beside.map((place) => shapeOf(place.code).at);
    this.rooms = [...drawn.map((place) => codeRoom(place.code)), ...starts.map(([x, y]): readonly [number, number, number, number] => [x - 8, y - 8, x + 8, y + 8])];
    this.lines = beside.map((place) => [shapeOf(place.code).at, leadEnd(place.code)]);
  }
  blocked(a: Point, b: Point): boolean {
    if (this.lines.some(([c, d]) => meet(a, b, c, d))) return true;
    const steps = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
    for (let i = 0; i <= steps; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / steps;
      const y = a[1] + ((b[1] - a[1]) * i) / steps;
      if (this.rooms.some(([l, t, r, u]) => x > l && x < r && y > t && y < u)) return true;
    }
    return false;
  }
  /** From a state to the first point of its sentence's line: straight where that is clear, else bent once, as little as will do. */
  from(a: Point, b: Point, code: string): Point[] {
    if (!this.blocked(a, b)) return [a, b];
    let best: Point | undefined;
    let least = Infinity;
    const reach = 160;
    for (let x = Math.min(a[0], b[0]) - reach; x <= Math.max(a[0], b[0]) + reach; x += 6) {
      for (let y = Math.min(a[1], b[1]) - reach; y <= Math.max(a[1], b[1]) + reach; y += 6) {
        const length = Math.hypot(x - a[0], y - a[1]) + Math.hypot(b[0] - x, b[1] - y);
        if (length >= least) continue;
        const via: Point = [x, y];
        if (this.blocked(a, via) || this.blocked(via, b)) continue;
        best = via;
        least = length;
      }
    }
    if (!best) throw new Error(`The wide map finds no clear line to the sentence for ${code}`);
    return [a, best, b];
  }
  /** Records a finished line, so later ones keep clear of it, and refuses one that crosses anything. */
  add(points: readonly Point[], code: string): void {
    for (let i = 1; i < points.length; i++) {
      if (this.blocked(points[i - 1]!, points[i]!)) throw new Error(`The wide map's line to the sentence for ${code} crosses a code or another line`);
    }
    for (let i = 1; i < points.length; i++) this.lines.push([points[i - 1]!, points[i]!]);
  }
}

const NOTE_LINE = 21;
const NOTE_CHARS = 24;
const NOTE_GAP = 26;

/** The sentences of the wide form, each placed on the side of the map nearest its state, with its line. */
function notesLayer(notes: readonly MapNote[]): string {
  if (notes.length > 12) throw new Error('The wide map holds a sentence for at most twelve states');
  type Placed = { code: string; name: string; rows: string[]; x: number; y: number; href?: string; go?: string };
  const sides: Record<'left' | 'right' | 'top' | 'bottom', Placed[]> = { left: [], right: [], top: [], bottom: [] };
  const mid = SHAPE_FRAME.width / 2;
  const clear = new Clear(new Set(notes.map((n) => n.code)));
  for (const note of notes) {
    const place = STATES.find((s) => s.code === note.code);
    if (!place) throw new Error(`The wide map has a sentence for "${note.code}", which is not a state`);
    const [x, y] = shapeOf(note.code).at;
    const side = note.side ?? (x < 300 && y < 480 ? 'left' : x > 700 && y < 420 ? 'right' : y < 215 ? 'top' : 'bottom');
    const rows = lines(note.text, side === 'top' ? 44 : NOTE_CHARS);
    sides[side].push({ code: note.code, name: place.name, rows: note.go ? [...rows, note.go] : rows, x, y, ...(note.href ? { href: note.href } : {}), ...(note.go ? { go: note.go } : {}) });
  }
  // Above holds three and below four: the ones farthest from the middle move to the nearer side.
  for (const side of ['top', 'bottom'] as const) {
    sides[side].sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid));
    for (const extra of sides[side].splice(side === 'top' ? 3 : 4)) {
      const said = extra.go ? extra.rows.slice(0, -1) : extra.rows;
      extra.rows = [...lines(said.join(' '), NOTE_CHARS), ...(extra.go ? [extra.go] : [])];
      sides[extra.x < mid ? 'left' : 'right'].push(extra);
    }
  }
  const height = (n: Placed): number => (n.rows.length + 1) * NOTE_LINE;
  const out: string[] = [];
  // A sentence with a link: the words and a clear box around them, one target for the pointer and a finger.
  const linked: string[] = [];
  const block = (n: Placed, x: number, y: number, toX: number, toY: number, via: readonly (readonly [number, number])[] = [], width = 240): void => {
    // The first stretch, from the state, is the one that crosses the map: it keeps clear of the other states' codes.
    const rest: Point[] = [...via, [toX, toY]];
    const line = [...clear.from([n.x, n.y], rest[0]!, n.code), ...rest.slice(1)];
    clear.add(line, n.code);
    const points = line.map(([px, py]) => `${px},${py}`).join(' ');
    out.push(`<polyline class="note-lead" points="${points}"/><circle class="note-pin" cx="${n.x}" cy="${n.y}" r="3.5"/>`);
    const words = [
      `<text class="note-name" x="${x}" y="${y}">${esc(n.name)}</text>`,
      ...n.rows.map((row, i) => `<text class="${n.go && i === n.rows.length - 1 ? 'note-go' : 'note-text'}" x="${x}" y="${y + (i + 1) * NOTE_LINE}">${esc(row)}</text>`),
    ];
    if (!n.href) {
      out.push(...words);
      return;
    }
    const said = (n.go ? n.rows.slice(0, -1) : n.rows).join(' ');
    const label = `${n.name}: ${said}${n.go ? ` ${n.go}.` : ''}`;
    const hit = `<rect class="note-hit" x="${x - 8}" y="${y - 20}" width="${width}" height="${height(n) + 8}" rx="6"/>`;
    linked.push(`<a class="note-link" href="${esc(n.href)}" aria-label="${esc(label)}">${hit}${words.join('')}</a>`);
  };
  for (const side of ['left', 'right'] as const) {
    const list = sides[side].sort((a, b) => a.y - b.y);
    const total = list.reduce((sum, n) => sum + height(n) + NOTE_GAP, -NOTE_GAP);
    const middle = side === 'right' ? 250 : list.reduce((sum, n) => sum + n.y, 0) / Math.max(1, list.length) + 40;
    let y = Math.max(-60, middle - total / 2) + 14;
    if (y - 14 + total > SHAPE_FRAME.height + 170) throw new Error(`The wide map has too many sentences on its ${side} side`);
    // On the right a line passes the column of codes beside the map through a gap between two of them, or along the row of its own state.
    const lanes = [...BESIDE_GAPS, ...list.flatMap((n) => (CODE_BESIDE[n.code]?.[0] === BESIDE_X ? [CODE_BESIDE[n.code]![1]] : []))];
    for (const n of list) {
      if (side === 'left') block(n, -262, y, -30, y - 5);
      else if (y - 5 < BESIDE_GAPS[0]! - 8) block(n, WIDTH + 22, y, WIDTH + 12, y - 5);
      else {
        const own = CODE_BESIDE[n.code]?.[0] === BESIDE_X ? CODE_BESIDE[n.code]![1] : undefined;
        const lane = own ?? lanes.reduce((best, l) => (Math.abs(l - (y - 5)) < Math.abs(best - (y - 5)) ? l : best));
        lanes.splice(lanes.indexOf(lane), 1);
        block(n, WIDTH + 22, y, WIDTH + 12, y - 5, [[BESIDE_X - 12, lane], [WIDTH - 4, lane]]);
      }
      y += height(n) + NOTE_GAP;
    }
  }
  for (const side of ['top', 'bottom'] as const) {
    const list = sides[side].sort((a, b) => a.x - b.x);
    const wide = side === 'top' ? 400 : 230;
    // Each sentence starts under its state where it can; where two would meet, the row is spread about its middle.
    const xs: number[] = [];
    for (const n of list) xs.push(Math.max(xs.length ? xs[xs.length - 1]! + wide + 20 : -Infinity, n.x - 40));
    const pushed = xs.reduce((sum, x, i) => sum + x - (list[i]!.x - 40), 0) / Math.max(1, xs.length);
    // Kept inside the picture, then apart from left to right.
    const placed = xs.map((x) => Math.max(-262, Math.min(x - pushed, WIDTH + 262 - wide)));
    placed.forEach((x, i) => {
      if (i > 0 && x < placed[i - 1]! + wide + 20) placed[i] = placed[i - 1]! + wide + 20;
    });
    // Where the last would pass the right edge, the row is moved back from that edge.
    for (let i = placed.length - 1; i >= 0; i--) placed[i] = Math.min(placed[i]!, i === placed.length - 1 ? WIDTH + 262 - wide : placed[i + 1]! - wide - 20);
    if (placed.length && placed[0]! < -262) throw new Error(`The wide map has too many sentences on its ${side} side`);
    if (placed.length && placed[placed.length - 1]! > WIDTH + 262 - wide) throw new Error(`The wide map has too many sentences on its ${side} side`);
    list.forEach((n, i) => {
      const x = placed[i]!;
      const toY = side === 'top' ? -86 + n.rows.length * NOTE_LINE + 10 : SHAPE_FRAME.height + 30;
      // The line ends over its sentence, at the place that gives the shortest clear line.
      let toX = Math.max(x + 4, Math.min(n.x, x + wide - 60));
      let least = Infinity;
      for (let end = x + 4; end <= x + wide - 60; end += 6) {
        let length: number;
        try {
          length = clear.from([n.x, n.y], [end, toY], n.code).reduce((sum, p, k, all) => (k ? sum + Math.hypot(p[0] - all[k - 1]![0], p[1] - all[k - 1]![1]) : 0), 0);
        } catch {
          continue;
        }
        if (length < least) [least, toX] = [length, end];
      }
      block(n, x, side === 'top' ? -86 : SHAPE_FRAME.height + 52, toX, toY, [], wide);
    });
  }
  return `<g class="notes" aria-hidden="true">${out.join('')}</g>${linked.length ? `<g class="notes note-links">${linked.join('')}</g>` : ''}`;
}

/** The map as inline SVG. */
export function atlasMapSvg(options: AtlasMapOptions): string {
  const { id, title, desc, tile, territories = false, notes } = options;
  if (notes && territories) throw new Error('The wide map has no row of territories');
  const step = TILE.size + TILE.gap;
  const height = territories ? SHAPE_FRAME.height + TERRITORY_GAP + TILE.size + 4 : SHAPE_FRAME.height;
  const box = notes ? `-270 -110 ${WIDTH + 540} ${SHAPE_FRAME.height + 300}` : `0 0 ${WIDTH} ${height}`;
  // A map that marks only a few states can set their codes large on a phone and drop the rest.
  const marked = STATES.filter((place) => tile(place).tone !== 'none').length;
  const classes = ['atlas-map', 'statemap-svg', notes ? 'is-wide' : '', marked <= 14 ? 'is-few' : '', options.class].filter(Boolean).join(' ');

  const parts: string[] = [
    `<svg class="${classes}" viewBox="${box}" role="group" aria-labelledby="${id}-t ${id}-d">`,
    `<title id="${id}-t">${esc(title)}</title>`,
    `<desc id="${id}-d">${esc(desc)}</desc>`,
    `<defs><pattern id="${id}-lines" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="ink-ground" width="5" height="5"/><line class="ink-line" x1="0" y1="0" x2="0" y2="5"/></pattern>` +
      `<pattern id="${id}-dots" width="6" height="6" patternUnits="userSpaceOnUse"><rect class="ink-ground" width="6" height="6"/><circle class="ink-dot" cx="1.5" cy="1.5" r="1.15"/><circle class="ink-dot" cx="4.5" cy="4.5" r="1.15"/></pattern>` +
      // Few maps have stripes, so only they carry the pattern.
      (STATES.some((place) => tile(place).shade === 'stripes') ? `<pattern id="${id}-stripes" width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect class="ink-ground" width="13" height="13"/><rect class="ink-band" width="8" height="13"/></pattern>` : '') +
      '</defs>',
  ];
  const wrap = (place: StateTile, t: MapTile, names: string, inside: string): string => {
    if (!t.href) return `<g class="${names}">${inside}</g>`;
    const label = `${place.code}, ${esc(place.name)}${t.label ? `: ${esc(t.label)}` : ''}`;
    return `<a class="${names}" href="${esc(t.href)}" aria-label="${label}"${t.current ? ' aria-current="page"' : ''}>${inside}</a>`;
  };
  const classOf = (place: StateTile, t: MapTile, band: number): string =>
    ['tile-g', t.tone, t.tone === 'has' && t.shade ? `shade-${t.shade}` : '', t.current ? 'here' : '', t.card ? 'tip' : '', `t-${place.code.toLowerCase()}`, `r${band}`].filter(Boolean).join(' ');

  // Plain states first, then outlined, then filled, then the page's own: an edge is never under a neighbour.
  const order = (t: MapTile): number => (t.current ? 3 : t.tone === 'has' ? 2 : t.tone === 'next' ? 1 : 0);
  const drawn = STATES.map((place) => ({ place, t: tile(place) })).sort((a, b) => order(a.t) - order(b.t));
  const noted = new Set((notes ?? []).map((n) => n.code));
  // In the wide form the codes are drawn last, over the lines of the sentences, each with a clear edge, so a code stays readable where a line passes behind it.
  const codes: string[] = [];
  for (const { place, t } of drawn) {
    const shape = shapeOf(place.code);
    const beside = CODE_BESIDE[place.code];
    const [x, y] = beside ?? CODE_AT[place.code] ?? shape.at;
    const ring = t.ring ? `<path class="ring" d="${shape.d}"/>` : '';
    const shade = t.tone === 'has' && t.shade ? `<path class="shade" d="${shape.d}" fill="url(#${id}-${t.shade})"/>` : '';
    const east = beside !== undefined && beside[0] > SHAPE_FRAME.width - 60;
    const lead = beside ? `<line class="lead" x1="${shape.at[0]}" y1="${shape.at[1]}" x2="${east ? x - 6 : x}" y2="${east ? y : y + 13}"/>` : '';
    // A clear box around a code that sits beside the map, so the pointer and a finger can find it.
    const off = CODE_OFFSHORE.has(place.code);
    const reach = beside || off ? `<rect class="reach" x="${east ? x - 6 : x - 22}" y="${y - 16}" width="44" height="32"/>` : '';
    // The stripes are too broad to read a code on, so it stands on a clear plate.
    const plate = t.tone === 'has' && t.shade === 'stripes' && !t.current && !(beside || off) ? `<rect class="plate" x="${x - 23}" y="${y - 15}" width="46" height="29"/>` : '';
    const abbr = `${plate}<text class="code${beside || off ? ' beside' : ''}" x="${x}" y="${y}" text-anchor="${east ? 'start' : 'middle'}">${place.code}</text>`;
    const band = Math.min(7, Math.floor(shape.at[1] / 80));
    if (notes && !noted.has(place.code)) codes.push(`<g class="${t.tone}${t.tone === 'has' && t.shade ? ` shade-${t.shade}` : ''}${t.current ? ' here' : ''}">${lead}${abbr}</g>`);
    // In the wide form a state with a sentence has no code: a clear disc on its pin keeps a small state easy to point at.
    const pin = notes && noted.has(place.code) ? `<circle class="reach" cx="${shape.at[0]}" cy="${shape.at[1]}" r="14"/>` : '';
    parts.push(wrap(place, t, classOf(place, t, band), `${ring}<path class="land" d="${shape.d}"/>${shade}${notes ? pin : `${lead}${reach}${abbr}`}`));
  }
  if (territories) {
    const top = SHAPE_FRAME.height + TERRITORY_GAP;
    const left = (WIDTH - (TERRITORIES.length * step - TILE.gap)) / 2;
    parts.push(`<text class="terr-label" x="${left}" y="${top - 16}">${esc(TERRITORY_ROW_LABEL)}</text>`);
    TERRITORIES.forEach((place, i) => {
      const t = tile(place);
      const x = left + i * step;
      const half = TILE.gap / 2;
      const inside =
        `<rect class="reach" x="${x - half}" y="${top - half}" width="${step}" height="${step}"/>` +
        (t.ring ? `<rect class="ring" x="${x}" y="${top}" width="${TILE.size}" height="${TILE.size}" rx="${TILE.radius}"/>` : '') +
        `<rect class="land" x="${x}" y="${top}" width="${TILE.size}" height="${TILE.size}" rx="${TILE.radius}"/>` +
        `<text class="code" x="${x + TILE.size / 2}" y="${top + TILE.size / 2}" text-anchor="middle">${place.code}</text>`;
      parts.push(wrap(place, t, `${classOf(place, t, 8)} terr`, inside));
    });
  }
  if (notes) parts.push(notesLayer(notes), `<g class="codes" aria-hidden="true">${codes.join('')}</g>`);
  parts.push('</svg>');
  return parts.join('');
}
