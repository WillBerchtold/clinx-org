/**
 * The clinic picture's live map. It adopts the picture the page already holds: it reads the path text of that
 * drawing, draws the same paths on a canvas laid exactly over it, and only then hides the drawing. From there it
 * answers the pointer, touch and the keyboard, redrawing the whole map for every frame (a few hundred areas: one to
 * two milliseconds).
 *
 * What leaves the browser: one request to this site for the health center's file of finer shapes and counts, as a
 * script file (/health-centers/picture/<key>.live.js). Nothing is stored and no other connection is opened.
 *
 * Why a canvas and not the drawing itself, a street map engine or WebGL: measured, see the page's method notes. The
 * canvas was the only one with no long frame on a computer without a graphics chip.
 */
import { HATCHED, NOW, PATIENT_STEPS, PICTURE_YEARS, SHADES, areaLine, changeFigure, changeLine, factsOf, keyOf, opening, othersLine, patientsOf, piecesOf, yearsWithout, readoutOf, shadeOf, type LiveFile, type LiveZip, type View } from '../../lib/clinic-picture-shared';
import { once, openLive, type Opened, type Piece } from './live-file';

/** The steps of scale at which a name may first show (the same list as in clinic-picture.ts). */
const STEPS = [0.36, 0.5, 0.7, 1, 1.4, 2, 2.8, 4, 5.6, 8, 11.2, 16];
const SVG = 'http://www.w3.org/2000/svg';
const still = window.matchMedia('(prefers-reduced-motion: reduce)');

interface Area { zip: string; first: Path2D; fine: (() => Path2D) | null; box: [number, number, number, number]; x: number; y: number; size: number; live: LiveZip | null; shade: string; dot: SVGRectElement | null }
/** A name: its place's true point, and for each step of scale where the text stands from it in pixels (null: not shown). */
interface Name { el: SVGTextElement; dot: SVGCircleElement | null; x: number; y: number; at: (readonly number[] | null)[]; rank: string; zip: string; wide: number }
interface Mark { el: SVGElement; x: number; y: number }

function boundsOf(d: string): [number, number, number, number] {
  let x = 0, y = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const sub of d.split('M')) {
    if (!sub) continue;
    const n = sub.match(/-?\d*\.?\d+/g);
    if (!n) continue;
    for (let i = 0; i + 1 < n.length; i += 2) {
      if (i === 0) { x = Number(n[0]); y = Number(n[1]); } else { x += Number(n[i]); y += Number(n[i + 1]); }
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return [x0, y0, x1, y1];
}

export interface MapPicture { blob: Blob; alt: string; width: number; height: number }
export interface PictureMapHandle {
  /** The map as it is drawn now, as a sharp PNG, with words that say what it shows. */
  picture: (width?: number) => Promise<MapPicture>;
  /**
   * The still map for a document: the first view, patients in the latest year, in the light colours whatever the
   * screen shows, with the key inside the picture and names large enough to read when the picture is 6.5 inches wide.
   */
  still: (width?: number) => Promise<MapPicture>;
  /** The year changes are counted from, as the reader set it; and setting it by its place in the list of years. */
  startYear: () => number;
  setStartYear: (place: number) => void;
  /** The ZIP codes of the service area as the reader set it: the suggested ones until they change the list. */
  zips: () => string[];
  /** Replaces the list. ZIP codes that are not in the health center's file are left out and returned. */
  setZips: (list: readonly string[]) => string[];
  suggested: () => string[];
  /** Turns on or off the mode in which a click on an area adds it to the service area or takes it out. */
  pick: (on: boolean) => void;
}

function start(root: HTMLElement): PictureMapHandle {
  const box = root.querySelector<HTMLElement>('.cp-map')!;
  const cover = root.querySelector<HTMLElement>('.cp-cover')!;
  const pic = root.querySelector<SVGSVGElement>('.cp-pic')!;
  const over = root.querySelector<SVGSVGElement>('.cp-over')!;
  const VW = Number(root.dataset['w']), VH = Number(root.dataset['h']), SAFE = Number(root.dataset['safe']);
  const pathText = (name: string): string => pic.querySelector(`[data-l="${name}"]`)?.getAttribute('d') ?? '';
  const LAYERS = ['abroad', 'land', 'water', 'rivers', 'counties', 'lines', 'lanes', 'roads', 'core'] as const;
  type LayerName = (typeof LAYERS)[number];
  /**
   * A layer is kept in pieces, each with its box, so that a frame draws only the pieces in sight: zoomed in, most of
   * the water and the roads are outside the frame, and a path costs time even where nothing of it shows. Rings of the
   * page's own drawing, which is all in sight or nearly, stay together.
   */
  const pieces = (d: string): Piece[] =>
    d.endsWith('z') ? [{ path: new Path2D(d), box: boundsOf(d) }]
      : piecesOf(d.split('M').filter(Boolean).map((item) => ({ item, box: boundsOf(item) })), 220).map((p) => ({ path: new Path2D(p.items.map((t) => `M${t}`).join('')), box: [...p.box] }));
  const firstPaths = Object.fromEntries(LAYERS.map((k) => [k, pieces(pathText(k))])) as Record<LayerName, Piece[]>;
  let finePaths: Record<LayerName, Piece[]> | null = null;

  const dots = new Map([...over.querySelectorAll<SVGRectElement>('.cp-dot')].map((el) => [el.dataset['z'] ?? '', el]));
  const areas: Area[] = [...pic.querySelectorAll<SVGPathElement>('.cp-z')].map((el) => {
    const d = el.getAttribute('d') ?? '';
    const b = boundsOf(d);
    const zip = el.dataset['z'] ?? '';
    return { zip, first: new Path2D(d), fine: null, box: b, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, size: Math.max(b[2] - b[0], b[3] - b[1]), live: null, shade: [...el.classList].find((c) => /^[pod]\d$/.test(c)) ?? '', dot: dots.get(zip) ?? null };
  });
  const byZip = new Map(areas.map((a) => [a.zip, a]));
  const pct = (el: SVGElement, at: string, whole: number): number => (parseFloat(el.getAttribute(at) ?? '0') / 100) * whole;
  // The names the page holds: each piece of text stands for a run of steps, at one place from its point.
  const stepsOf = (el: Element): [number, number] => { const c = [...el.classList]; return [Number(c.find((q) => /^s\d+$/.test(q))?.slice(1) ?? 0), Number(c.find((q) => /^e\d+$/.test(q))?.slice(1) ?? STEPS.length)]; };
  const placeDots = [...over.querySelectorAll<SVGCircleElement>('.cp-place')];
  let names: Name[] = [...over.querySelectorAll<SVGTextElement>('text')].map((el) => {
    const [from, to] = stepsOf(el), rank = [...el.classList].find((q) => q.startsWith('cp-'))?.slice(3) ?? 'town';
    const off = [Number(el.getAttribute('dx') ?? 0), Number(el.getAttribute('dy') ?? 0)];
    const cx = el.getAttribute('x') ?? '', cy = el.getAttribute('y') ?? '';
    const dot = placeDots.find((d) => d.getAttribute('cx') === cx && d.getAttribute('cy') === cy && stepsOf(d)[0] === from) ?? null;
    // Past the steps a page can have before its script runs, the last place holds until the full list arrives.
    return { el, dot, x: pct(el, 'x', VW), y: pct(el, 'y', VH), at: STEPS.map((_, i) => (i >= from && i < to ? off : null)), rank, zip: rank === 'zip' ? (el.textContent ?? '') : '', wide: 0 };
  });
  const marks: Mark[] = [...over.querySelectorAll<SVGCircleElement>('.cp-site')].map((el) => ({ el, x: pct(el, 'cx', VW), y: pct(el, 'cy', VH) }));
  for (const a of areas) if (a.dot) { a.x = pct(a.dot, 'x', VW); a.y = pct(a.dot, 'y', VH); }

  // ---- colours, read from the stylesheet so light and dark stay in one place
  let ink: Record<string, string> = {};
  const canvas = document.createElement('canvas');
  canvas.className = 'cp-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d')!;
  const probe = new OffscreenCanvas(1, 1).getContext('2d')!;
  function readInk(): void {
    const css = getComputedStyle(root);
    const get = (n: string): string => css.getPropertyValue(n).trim();
    ink = { water: get('--cp-water'), shore: get('--cp-shore'), river: get('--cp-river'), land: get('--cp-land'), abroad: get('--cp-abroad'), edge: get('--cp-edge'), line: get('--cp-line'), road: get('--cp-road'), rim: get('--cp-rim'), under: get('--cp-rim-under'), hatch: get('--cp-hatch'), quiet: get('--cp-hatch-quiet') };
    for (const s of SHADES) ink[s] = get(`--${s}`);
    hatches['hatch'] = hatches['quiet'] = null;
  }
  const hatches: Record<string, CanvasPattern | null> = {};
  function hatchFor(dpr: number, tone: 'hatch' | 'quiet'): CanvasPattern | null {
    const have = hatches[tone];
    if (have) return have;
    const n = Math.round(6 * dpr);
    const t = new OffscreenCanvas(n, n), c = t.getContext('2d')!;
    c.strokeStyle = ink[tone]!;
    c.lineWidth = 0.8 * dpr;
    c.beginPath();
    for (const o of [-n, 0, n]) { c.moveTo(o, n); c.lineTo(o + n, 0); }
    c.stroke();
    return (hatches[tone] = ctx.createPattern(t, 'repeat'));
  }

  // ---- the camera: the middle of the view in the picture's units, and how many times the first view
  let W = 0, H = 0, dpr = 1, s = 1, ox = 0, oy = 0;
  let cam = { x: VW / 2, y: VH / 2, k: 1 };
  let most = 8, least = 0.6;
  let world: [number, number, number, number] = [0, 0, VW, VH];
  const share = root.dataset['share'] ?? '';
  let view: View = 'patients', year = NOW, from = Number(root.dataset['from'] ?? 0);
  const suggested = (root.dataset['core'] ?? '').split(' ').filter(Boolean);
  const known = new Set((root.dataset['all'] ?? '').split(' ').filter(Boolean));
  let picked = new Set(suggested), picking = false;
  /** The line around the picked areas, once the list is no longer the suggested one. */
  let rim: Path2D | null = null;
  const isSuggested = (): boolean => picked.size === suggested.length && suggested.every((z) => picked.has(z));
  let hot: Area | null = null, kept: Area | null = null;
  let queued = false, live: LiveFile | null = null, shapes: Opened | null = null;

  function measure(): void {
    dpr = Math.min(3, window.devicePixelRatio || 1);
    W = box.clientWidth;
    H = box.clientHeight;
    s = Math.min(W, H) / SAFE;
    ox = (W - s * VW) / 2;
    oy = (H - s * VH) / 2;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    // The canvas sits in the frame, not in the cover, so it is no larger than what shows.
    least = Math.max(0.35, Math.min(1, Math.max(W / (s * (world[2] - world[0])), H / (s * (world[3] - world[1])))));
  }
  /** Keeps the view inside the widest area the files hold. */
  function clamp(): void {
    cam.k = Math.min(most, Math.max(least, cam.k));
    const hw = W / (2 * s * cam.k), hh = H / (2 * s * cam.k);
    const lim = (v: number, lo: number, hi: number, half: number): number => (hi - lo <= 2 * half ? (lo + hi) / 2 : Math.min(hi - half, Math.max(lo + half, v)));
    cam.x = lim(cam.x, world[0], world[2], hw);
    cam.y = lim(cam.y, world[1], world[3], hh);
  }
  const toScreen = (ux: number, uy: number): [number, number] => [ox + s * (VW / 2 + (ux - cam.x) * cam.k), oy + s * (VH / 2 + (uy - cam.y) * cam.k)];
  const toUnits = (px: number, py: number): [number, number] => [cam.x + ((px - ox) / s - VW / 2) / cam.k, cam.y + ((py - oy) / s - VH / 2) / cam.k];

  function paint(c: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, ratio: number, w: number, h: number, scale: number, offX: number, offY: number): void {
    const a = scale * cam.k, e = offX + scale * (VW / 2 - cam.x * cam.k), f = offY + scale * (VH / 2 - cam.y * cam.k);
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    c.setTransform(ratio * a, 0, 0, ratio * a, ratio * e, ratio * f);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const fine = finePaths !== null && cam.k * scale >= 2;
    const x0 = -e / a, y0 = -f / a, x1 = (w - e) / a, y1 = (h - f) / a;
    // The page's own shapes end where its drawing ends. A frame that reaches past that takes the file's.
    const L = finePaths && (fine || x0 < 0 || y0 < 0 || x1 > VW || y1 > VH) ? finePaths : firstPaths;
    const seen = (p: Piece): boolean => !(p.box[2] < x0 || p.box[0] > x1 || p.box[3] < y0 || p.box[1] > y1);
    const fill = (layer: Piece[]): void => { for (const p of layer) if (seen(p)) c.fill(p.path, 'evenodd'); };
    const stroke = (layer: Piece[]): void => { for (const p of layer) if (seen(p)) c.stroke(p.shore?.() ?? p.path); };
    c.fillStyle = ink['land']!;
    fill(L.land);
    c.strokeStyle = ink['edge']!;
    c.lineWidth = 0.75 / a;
    // The fine lines over a withheld count keep their size on the screen: the pattern is set against the map's own scale.
    const still1 = new DOMMatrix([1 / (ratio * a), 0, 0, 1 / (ratio * a), 0, 0]);
    for (const z of areas) {
      if (!z.shade || z.box[2] < x0 || z.box[0] > x1 || z.box[3] < y0 || z.box[1] > y1) continue;
      const p = fine && z.fine ? z.fine() : z.first;
      c.fillStyle = ink[z.shade]!;
      c.fill(p);
      if (HATCHED.includes(z.shade)) {
        const pat = hatchFor(ratio, z.shade === 'd0' ? 'quiet' : 'hatch');
        if (pat) { pat.setTransform(still1); c.fillStyle = pat; c.fill(p); }
      }
      if (z.shade === 'd0') { c.strokeStyle = ink['line']!; c.setLineDash([1.5 / a, 2.5 / a]); c.stroke(p); c.setLineDash([]); c.strokeStyle = ink['edge']!; } else c.stroke(p);
    }
    // Zoomed out, shores and rivers soon get thin, or they would cover the land between them. A line under one pixel
    // is also drawn several times as fast, and that is where the most shore is in sight.
    const slim = Math.max(0.5, Math.min(1, 4 * cam.k - 3)) / a;
    // The shoreline: the water's edge, on land only. What is outside the land is wiped again, so no line shows out at
    // sea, and then what lies under it is laid there: the land across a border, then the sea.
    c.lineJoin = 'bevel';
    c.lineCap = 'butt';
    c.strokeStyle = ink['shore']!;
    c.lineWidth = 1.5 * slim;
    stroke(L.water);
    const outside = new Path2D();
    outside.rect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2);
    for (const p of L.land) outside.addPath(p.path);
    c.fillStyle = ink['water']!; // Any solid color wipes; the hatching, which may have been used last, would leave traces.
    c.globalCompositeOperation = 'destination-out';
    c.fill(outside, 'evenodd');
    c.globalCompositeOperation = 'destination-over';
    c.fillStyle = ink['abroad']!;
    fill(L.abroad);
    c.fillStyle = ink['water']!;
    c.fillRect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2);
    c.globalCompositeOperation = 'source-over';
    fill(L.water);
    c.strokeStyle = ink['river']!;
    c.lineWidth = 1.1 * slim;
    stroke(L.rivers);
    c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = ink['line']!;
    c.lineWidth = 0.6 / a;
    c.globalAlpha = 0.7;
    c.setLineDash([2 / a, 3 / a]);
    stroke(L.counties);
    c.globalAlpha = 1;
    c.lineWidth = 1 / a;
    c.setLineDash([6 / a, 3 / a]);
    stroke(L.lines);
    c.setLineDash([]);
    c.strokeStyle = ink['road']!;
    c.globalAlpha = 0.75;
    c.lineWidth = 0.5 / a;
    stroke(L.lanes);
    c.globalAlpha = 1;
    c.lineWidth = 1 / a;
    stroke(L.roads);
    // On the greens of the second view the outline needs a wider light edge to stand out on the deepest step.
    c.strokeStyle = ink['under']!;
    c.lineWidth = (view === 'others' ? 6 : 3.5) / a;
    if (rim) c.stroke(rim); else stroke(L.core);
    c.strokeStyle = ink['rim']!;
    c.lineWidth = (view === 'others' ? 2 : 1.5) / a;
    if (rim) c.stroke(rim); else stroke(L.core);
    for (const z of [hot, kept]) {
      if (!z) continue;
      const p = fine && z.fine ? z.fine() : z.first;
      c.strokeStyle = ink['under']!;
      c.lineWidth = 4.5 / a;
      c.stroke(p);
      c.strokeStyle = ink['rim']!;
      c.lineWidth = (z === kept ? 2.5 : 1.75) / a;
      c.stroke(p);
    }
  }
  /** The parts of the frame a name must keep clear of: the key, the buttons and the credit, as boxes in the frame. */
  let keepOut: [number, number, number, number][] = [];
  function fences(): void {
    const r = box.getBoundingClientRect();
    keepOut = [];
    for (const el of [key, root.querySelector<HTMLElement>('.cp-zoom'), root.querySelector<HTMLElement>('.cp-credit'), root.querySelector<HTMLElement>('.cp-picking')]) {
      if (!el) continue;
      const q = el.getBoundingClientRect();
      if (q.width && q.bottom > r.top && q.top < r.bottom) keepOut.push([q.left - r.left - 4, q.top - r.top - 3, q.right - r.left + 4, q.bottom - r.top + 3]);
    }
  }
  const smallSay = root.querySelector<HTMLElement>('.cp-key-small');
  /** Names, sites and the small squares: real text and marks over the canvas, moved with the camera. */
  function place(): void {
    const scale = s * cam.k;
    let step = 0;
    STEPS.forEach((v, i) => { if (v <= scale * 1.001) step = i; });
    for (const n of names) {
      const at = n.at[step] ?? null;
      const [px, py] = toScreen(n.x, n.y);
      const x = px + (at ? at[0]! : 0), y = py + (at ? at[1]! : 0);
      let show = at !== null && x > 0 && x < W && y > 8 && y < H - 8 && (n.zip === '' || (byZip.get(n.zip)?.shade ?? '') !== '');
      if (show) {
        if (!n.wide) { n.el.style.display = 'inline'; n.wide = n.el.getComputedTextLength() || 1; }
        const hw = n.wide / 2 + 2;
        // Never cut by the frame, never under the key, the buttons or the credit.
        show = x - hw > 2 && x + hw < W - 2 && !keepOut.some((k) => x + hw > k[0] && x - hw < k[2] && y + 7 > k[1] && y - 7 < k[3]);
      }
      n.el.style.display = show ? 'inline' : 'none';
      if (show) n.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      if (n.dot) { n.dot.style.display = show ? 'inline' : 'none'; if (show) n.dot.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`; }
    }
    for (const m of marks) { const [x, y] = toScreen(m.x, m.y); m.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
    let anySmall = false;
    for (const z of areas) {
      if (!z.dot) continue;
      const show = z.shade !== '' && z.size * scale < 9;
      if (show) anySmall = true;
      z.dot.style.display = show ? 'inline' : 'none';
      if (show) { const [x, y] = toScreen(z.x, z.y); z.dot.style.transform = `translate(${(x - 4.5).toFixed(1)}px,${(y - 4.5).toFixed(1)}px)`; z.dot.style.fill = ink[z.shade] ?? ''; }
    }
    // The key names the small squares only while the map shows any.
    if (smallSay && smallSay.hidden === anySmall) { smallSay.hidden = !anySmall; fences(); }
  }
  function draw(): void {
    queued = false;
    paint(ctx, dpr, W, H, s, ox, oy);
    place();
  }
  const ask = (): void => { if (!queued) { queued = true; requestAnimationFrame(draw); } };

  // ---- shades for the view and year in play
  function shadeAll(): void {
    for (const z of areas) {
      if (!z.live) continue;
      z.shade = shadeOf(view, z.live.p, z.live.o.map(([, p]) => p), view === 'change' ? from : year);
    }
  }
  const key = root.querySelector<HTMLElement>('.cp-key')!;
  function drawKey(): void {
    const k = keyOf(view, year, from);
    const el = (tag: string, cls: string, text = ''): HTMLElement => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
    const scale = el('div', 'cp-scale'), ticks = el('div', `cp-ticks${k.under ? ' under' : ''}`), more = el('p', 'cp-key-more');
    scale.append(...k.shades.map((c) => el('i', c)));
    ticks.append(...k.ticks.map((t) => el('span', '', t)));
    for (const e of k.extra) { const sp = el('span', ''); sp.append(el('i', e.shade), e.text); more.append(sp); }
    const marks = key.querySelector('.cp-key-marks');
    key.replaceChildren(el('p', 'cp-key-say', k.title), scale, ticks, more, ...(marks ? [marks] : []));
    fences();
  }

  // ---- the readout
  const read = root.querySelector<HTMLElement>('.cp-read')!;
  const part = (n: string): HTMLElement => read.querySelector<HTMLElement>(`[data-r="${n}"]`)!;
  const BAR_H = 30;
  let without: ReadonlySet<number> | undefined;
  function tell(z: Area | null, how: string): void {
    if (!z || !z.live || !live) return;
    const r = readoutOf(z.live, live.centers, view === 'change' ? NOW : year, from, without ??= yearsWithout(live.zips.map((l) => l.p)));
    part('zip').textContent = r.zip;
    part('town').textContent = r.town;
    part('how').textContent = how;
    const bars = part('bars');
    bars.setAttribute('aria-label', r.bars.map((b) => `${b.year}: ${b.text}`).join('. '));
    [...bars.querySelectorAll('g')].forEach((g, i) => {
      const b = r.bars[i]!;
      const rect = g.querySelector('rect')!, [num] = g.querySelectorAll('text');
      const tall = b.tall >= 0 ? Math.max(1, b.tall * BAR_H) : 6;
      rect.setAttribute('y', String(BAR_H - tall));
      rect.setAttribute('height', String(tall));
      rect.setAttribute('class', `cp-bar-b${b.tall === -1 ? ' held' : b.tall === -2 ? ' none' : ''}${i === (view === 'change' ? NOW : year) || (view === 'change' && i === from) ? ' now' : ''}`);
      num!.textContent = b.text;
      num!.setAttribute('class', `cp-bar-n${b.tall < 0 ? ' word' : ''}`);
    });
    part('change').textContent = r.change;
    const row = (tag: string, a: string, b: string, ta: string, tb: string): HTMLElement => { const el = document.createElement(tag), x = document.createElement(ta), y = document.createElement(tb); x.textContent = a; y.textContent = b; el.append(x, y); return el; };
    part('kinds').replaceChildren(...r.kinds.map((k) => row('div', k.label, k.text, 'dt', 'dd')));
    part('others').replaceChildren(...r.others.map((o) => row('li', o.name, o.text, 'span', 'b')));
    part('more').textContent = r.othersSay;
  }
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const HOW_POINT = coarse ? 'Tap an area.' : 'Click or press Enter to keep it.', HOW_KEPT = coarse ? 'Kept. Tap it again to let go.' : 'Kept. Click again to let go.', HOW_FIRST = coarse ? 'Tap an area.' : 'Point at any area.';
  function point(z: Area | null): void {
    if (z === hot) return;
    hot = z;
    if (z) tell(z, kept === z ? HOW_KEPT : HOW_POINT);
    else if (kept) tell(kept, HOW_KEPT);
    ask();
  }
  function keep(z: Area | null): void {
    kept = kept === z ? null : z;
    tell(kept ?? z, kept ? HOW_KEPT : HOW_POINT);
    ask();
  }
  function areaAt(px: number, py: number): Area | null {
    const [x, y] = toUnits(px, py);
    const scale = s * cam.k;
    let found: Area | null = null;
    for (let i = areas.length - 1; i >= 0; i--) {
      const z = areas[i]!;
      if (!z.shade) continue;
      // A small square counts as its area.
      if (z.size * scale < 9 && Math.abs(x - z.x) * scale <= 6 && Math.abs(y - z.y) * scale <= 6) return z;
      if (found || x < z.box[0] || x > z.box[2] || y < z.box[1] || y > z.box[3]) continue;
      if (probe.isPointInPath(z.first, x, y)) found = z;
    }
    return found;
  }

  // ---- moving
  let anim = 0;
  function go(to: { x: number; y: number; k: number }, ms = 180): void {
    cancelAnimationFrame(anim);
    if (still.matches || ms === 0) { cam = to; clamp(); ask(); buttons(); return; }
    const a = { ...cam }, t0 = performance.now();
    const step = (now: number): void => {
      const t = Math.min(1, (now - t0) / ms), e = 1 - (1 - t) ** 3;
      cam = { x: a.x + (to.x - a.x) * e, y: a.y + (to.y - a.y) * e, k: Math.exp(Math.log(a.k) + (Math.log(to.k) - Math.log(a.k)) * e) };
      clamp();
      draw();
      if (t < 1) anim = requestAnimationFrame(step); else buttons();
    };
    anim = requestAnimationFrame(step);
  }
  /** Zooms by a factor, keeping the point under the pointer where it is. */
  function zoomAt(px: number, py: number, factor: number, ms = 0): void {
    const k = Math.min(most, Math.max(least, cam.k * factor));
    const [ux, uy] = toUnits(px, py);
    const to = { k, x: ux - ((px - ox) / s - VW / 2) / k, y: uy - ((py - oy) / s - VH / 2) / k };
    if (ms) go(to, ms); else { cam = to; clamp(); ask(); buttons(); }
  }
  const zoomButtons = [...root.querySelectorAll<HTMLButtonElement>('.cp-zoom button')];
  function buttons(): void {
    for (const b of zoomButtons) {
      const w = b.dataset['zoom'];
      b.disabled = w === 'in' ? cam.k >= most - 1e-6 : w === 'out' ? cam.k <= least + 1e-6 : Math.abs(cam.k - 1) < 1e-3 && Math.abs(cam.x - VW / 2) < 0.5 && Math.abs(cam.y - VH / 2) < 0.5;
    }
  }
  const home = { x: VW / 2, y: VH / 2, k: 1 };
  for (const b of zoomButtons) b.addEventListener('click', () => { const w = b.dataset['zoom']; if (w === 'home') go(home, 260); else zoomAt(W / 2, H / 2, w === 'in' ? 1.6 : 1 / 1.6, 180); });

  const local = (e: { clientX: number; clientY: number }): [number, number] => { const r = box.getBoundingClientRect(); return [e.clientX - r.left - box.clientLeft, e.clientY - r.top - box.clientTop]; };
  const fingers = new Map<number, [number, number]>();
  let drag: { x: number; y: number; moved: number; pinch: number } | null = null;
  let touchSaid = -1e9;
  box.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('.cp-zoom, .cp-key a, .cp-credit a')) return;
    fingers.set(e.pointerId, local(e));
    if (e.pointerType === 'touch' && fingers.size < 2) { drag = { x: 0, y: 0, moved: 0, pinch: 0 }; return; }
    try { box.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ }
    const [x, y] = local(e);
    drag = { x, y, moved: 0, pinch: 0 };
    if (fingers.size === 2) { const [a, b] = [...fingers.values()]; drag.pinch = Math.hypot(a![0] - b![0], a![1] - b![1]); drag.x = (a![0] + b![0]) / 2; drag.y = (a![1] + b![1]) / 2; box.style.touchAction = 'none'; }
    cancelAnimationFrame(anim);
  });
  box.addEventListener('pointermove', (e) => {
    const [x, y] = local(e);
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [x, y]);
    if (drag && fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      const mxp = (a![0] + b![0]) / 2, myp = (a![1] + b![1]) / 2, dist = Math.hypot(a![0] - b![0], a![1] - b![1]);
      cam.x -= (mxp - drag.x) / (s * cam.k);
      cam.y -= (myp - drag.y) / (s * cam.k);
      if (drag.pinch > 0) zoomAt(mxp, myp, dist / drag.pinch);
      drag.x = mxp; drag.y = myp; drag.pinch = dist; drag.moved += 10;
      clamp(); ask();
      return;
    }
    if (e.pointerType === 'touch' && fingers.size === 1 && drag) {
      // One finger scrolls the page, always. Say once in a while that two move the map.
      drag.moved += 1;
      if (drag.moved === 4 && performance.now() - touchSaid > 8000) { touchSaid = performance.now(); hint.textContent = 'Use two fingers to move the map'; hint.hidden = false; window.setTimeout(() => { hint.hidden = true; }, 2600); }
      return;
    }
    if (drag && e.pointerType !== 'touch' && (e.buttons & 1)) {
      const dx = x - drag.x, dy = y - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved > 3) {
        box.classList.add('is-held');
        cam.x -= dx / (s * cam.k);
        cam.y -= dy / (s * cam.k);
        clamp(); ask();
      }
      drag.x = x; drag.y = y;
      return;
    }
    if (e.pointerType !== 'touch') point((e.target as Element).closest('.cp-zoom, .cp-key') ? null : areaAt(x, y));
  });
  const lift = (e: PointerEvent): void => {
    const was = drag;
    fingers.delete(e.pointerId);
    if (fingers.size < 2) box.style.touchAction = '';
    if (fingers.size === 0) drag = null;
    box.classList.remove('is-held');
    buttons();
    if (e.type === 'pointerup' && was && was.moved <= 3 && !(e.target as Element).closest('.cp-zoom, .cp-key, .cp-credit')) {
      const [x, y] = local(e);
      const z = areaAt(x, y);
      if (z && picking) toggle(z.zip);
      else if (z) { hot = e.pointerType === 'touch' ? null : z; keep(z); } else if (kept) keep(kept);
    }
  };
  box.addEventListener('pointerup', lift);
  box.addEventListener('pointercancel', lift);
  box.addEventListener('pointerleave', () => point(null));
  box.addEventListener('dblclick', (e) => { if ((e.target as Element).closest('.cp-zoom')) return; const [x, y] = local(e); zoomAt(x, y, e.shiftKey ? 0.5 : 2, 200); });
  // A plain wheel scrolls the page. With Ctrl or Cmd (and a pinch on a trackpad, which arrives the same way) it zooms.
  const hint = root.querySelector<HTMLElement>('.cp-hint')!;
  let hinted = 0;
  box.addEventListener('wheel', (e) => {
    if (!(e.ctrlKey || e.metaKey)) {
      if (!hinted) { hinted = 1; hint.textContent = `Hold ${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'} and scroll to zoom the map`; hint.hidden = false; window.setTimeout(() => { hint.hidden = true; }, 2600); }
      return;
    }
    e.preventDefault();
    const [x, y] = local(e);
    const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    zoomAt(x, y, Math.exp(-d * (e.ctrlKey && !e.metaKey && Math.abs(d) < 40 ? 0.012 : 0.0022)));
  }, { passive: false });

  // ---- the keyboard: everything the pointer does
  function stepTo(dx: number, dy: number): void {
    const at = hot ?? kept;
    const lit = areas.filter((z) => z.shade);
    if (!at) { const [ux, uy] = toUnits(W / 2, H / 2); let best: Area | null = null, bd = Infinity; for (const z of lit) { const d = Math.hypot(z.x - ux, z.y - uy); if (d < bd) { bd = d; best = z; } } if (best) show(best); return; }
    let best: Area | null = null, bd = Infinity;
    for (const z of lit) {
      if (z === at) continue;
      const vx = z.x - at.x, vy = z.y - at.y, along = vx * dx + vy * dy, across = Math.abs(vx * dy - vy * dx);
      if (along <= 0 || across > along * 1.6) continue;
      const d = along + across * 2;
      if (d < bd) { bd = d; best = z; }
    }
    if (best) show(best);
  }
  /** Points at an area from the keyboard, and brings it into view. */
  function show(z: Area): void {
    point(z);
    const [x, y] = toScreen(z.x, z.y);
    if (x < 40 || x > W - 40 || y < 40 || y > H - 40) go({ x: z.x, y: z.y, k: cam.k }, 180);
  }
  box.addEventListener('keydown', (e) => {
    if (e.target !== box || e.altKey || e.metaKey || e.ctrlKey) return;
    const arrow: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const a = arrow[e.key];
    if (a) { if (e.shiftKey) go({ x: cam.x + (a[0] * W * 0.25) / (s * cam.k), y: cam.y + (a[1] * H * 0.25) / (s * cam.k), k: cam.k }, 160); else stepTo(a[0], a[1]); }
    else if (e.key === '+' || e.key === '=') zoomAt(...(hot ? toScreen(hot.x, hot.y) : [W / 2, H / 2] as [number, number]), 1.6, 180);
    else if (e.key === '-' || e.key === '_') zoomAt(W / 2, H / 2, 1 / 1.6, 180);
    else if (e.key === '0') go(home, 260);
    else if (e.key === 'Enter' || e.key === ' ') { if (hot && picking) toggle(hot.zip); else if (hot) keep(hot); }
    else if (e.key === 'Escape') { if (kept) keep(kept); point(null); }
    else return;
    e.preventDefault();
  });
  box.addEventListener('blur', () => point(null));

  // ---- the controls
  const yearsSay = root.querySelector<HTMLElement>('.cp-years legend')!;
  const yearInputs = [...root.querySelectorAll<HTMLInputElement>('.cp-years input')];
  function controls(): void {
    yearsSay.textContent = view === 'change' ? 'Since' : 'Year';
    const changeWord = root.querySelector<HTMLElement>('[data-view="change"]');
    if (changeWord) changeWord.textContent = `Change since ${PICTURE_YEARS[from]}`;
    for (const i of yearInputs) { const n = Number(i.value); i.disabled = view === 'change' && n === NOW; i.checked = n === (view === 'change' ? from : year); }
    shadeAll();
    drawKey();
    const z = hot ?? kept ?? byZip.get(root.dataset['first'] ?? '') ?? null;
    tell(z, hot || kept ? (kept ? HOW_KEPT : HOW_POINT) : HOW_FIRST);
    root.dataset['view'] = view;
    root.dataset['from'] = String(PICTURE_YEARS[from]);
    area();
    ask();
  }
  /** Tells the page what the facts beside the map are for the picked areas and the year in play. Nothing here is a total or a share. */
  function area(): void {
    // From the file, not from the drawing: a picked ZIP code may have no area on the map.
    const { others, change: ch } = factsOf(live?.zips ?? [], picked, from);
    const own = !isSuggested();
    root.classList.toggle('is-own', own);
    const coreSay = key.querySelector('.cp-key-core');
    if (coreSay && coreSay.lastChild) coreSay.lastChild.textContent = own ? 'Your service area' : opening(patientsOf(share));
    root.dataset['view'] = view;
    root.dispatchEvent(new CustomEvent('cp:change', { detail: {
      view, year: PICTURE_YEARS[year], from: PICTURE_YEARS[from], fromPlace: from, zips: [...picked], own, ready: live !== null,
      area: areaLine(picked.size, own, share), others: String(others), othersLine: othersLine(others, picked.size, PICTURE_YEARS[NOW]), figure: changeFigure(ch), line: changeLine(ch, PICTURE_YEARS[from]!),
    } }));
  }
  /** The line around the picked areas: every edge that only one of them has. */
  function outline(): void {
    if (isSuggested()) { rim = null; return; }
    if (shapes) rim = shapes.rim(areas.filter((z) => picked.has(z.zip) && z.live).map((z) => z.live!.a)).path;
  }
  function toggle(zip: string): void {
    if (picked.has(zip)) picked.delete(zip); else picked.add(zip);
    outline();
    area();
    draw();
  }
  root.querySelector('.cp-views')!.addEventListener('change', (e) => { view = (e.target as HTMLInputElement).value as View; controls(); });
  root.querySelector('.cp-years')!.addEventListener('change', (e) => { const n = Number((e.target as HTMLInputElement).value); if (view === 'change') from = n; else year = n; controls(); });

  // ---- adopt the picture: the canvas and the names move into the frame, drawn before the next frame shows
  readInk();
  measure();
  box.insertBefore(canvas, cover.nextSibling);
  box.insertBefore(over, canvas.nextSibling);
  box.classList.add('is-live');
  // From here a name's place is a transform, which costs no new layout of its letters: its own x and y go to zero.
  const zero = (n: Name): void => { n.el.setAttribute('x', '0'); n.el.setAttribute('y', '0'); n.el.removeAttribute('dx'); n.el.removeAttribute('dy'); if (n.dot) { n.dot.setAttribute('cx', '0'); n.dot.setAttribute('cy', '0'); } };
  for (const n of names) zero(n);
  for (const m of marks) { m.el.setAttribute('cx', '0'); m.el.setAttribute('cy', '0'); }
  for (const z of areas) if (z.dot) { z.dot.setAttribute('x', '0'); z.dot.setAttribute('y', '0'); z.dot.removeAttribute('transform'); }
  fences();
  draw();
  performance.mark('cp-live');
  buttons();
  new ResizeObserver(() => { measure(); fences(); clamp(); draw(); }).observe(box);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readInk(); draw(); });

  // ---- the finer shapes and the counts
  const ready = import(/* @vite-ignore */ root.dataset['live']!).then((m: { default: LiveFile }) => {
    live = m.default;
    most = live.zoom;
    const file = live, opened = (shapes = openLive(file));
    finePaths = { ...opened.layers, core: [opened.rim(file.zips.filter((z) => suggested.includes(z.z)).map((z) => z.a))] };
    for (const { box: b } of finePaths.land) world = [Math.min(world[0], b[0]), Math.min(world[1], b[1]), Math.max(world[2], b[2]), Math.max(world[3], b[3])];
    for (const z of file.zips) {
      const a = byZip.get(z.z);
      if (a) { a.live = z; a.fine = once(() => opened.area(z.a).path); continue; }
      // An area with nothing to shade in the first view is not in the page's drawing. One with no shape stays in the tables.
      if (z.a.length === 0) continue;
      const { path, box: b } = opened.area(z.a);
      const more: Area = { zip: z.z, first: path, fine: null, box: b, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, size: Math.max(b[2] - b[0], b[3] - b[1]), live: z, shade: '', dot: null };
      areas.push(more);
      byZip.set(z.z, more);
    }
    // The full list of names takes the place of the ones the page came with: the same points and the same places
    // for the step in view, and now every later step too.
    for (const n of names) { n.el.remove(); n.dot?.remove(); }
    names = live.names.map((q) => {
      const el = document.createElementNS(SVG, 'text');
      el.setAttribute('class', `cp-${q.r}`);
      el.textContent = q.t;
      el.style.display = 'none';
      let dot: SVGCircleElement | null = null;
      if (q.d === 1) { dot = document.createElementNS(SVG, 'circle'); dot.setAttribute('class', 'cp-place'); dot.setAttribute('r', '2'); dot.style.display = 'none'; over.append(dot); }
      over.append(el);
      return { el, dot, x: q.x, y: q.y, at: q.a.map((v) => (v === 0 ? null : v)), rank: q.r, zip: q.r === 'zip' ? q.t : '', wide: 0 };
    });
    measure();
    shadeAll();
    outline();
    area();
    buttons();
    draw();
    performance.mark('cp-ready');
  });

  /** The still map for a document: see the handle. Drawn by the same code as the live map, on a canvas of its own. */
  async function stillPicture(width: number): Promise<MapPicture> {
    // The map is 760 by 470; the key stands in a band of its own under it, so it covers nothing of the map.
    const w = 760, h = 470, band = 86, ratio = width / w;
    const was = { cam, view, year, hot, kept, W, H, s, ox, oy, shades: areas.map((z) => z.shade) };
    root.classList.add('is-still');
    readInk();
    root.classList.remove('is-still');
    cam = { ...home }; view = 'patients'; year = NOW; hot = null; kept = null;
    W = w; H = h; s = Math.min(w, h) / SAFE; ox = (w - s * VW) / 2; oy = (h - s * VH) / 2;
    for (const z of areas) if (z.live) z.shade = shadeOf('patients', z.live.p, [], NOW);
    const off = new OffscreenCanvas(Math.round(w * ratio), Math.round((h + band) * ratio)), c = off.getContext('2d')!;
    paint(c, ratio, w, h, s, ox, oy);
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    const font = getComputedStyle(root).fontFamily;
    const INK = '#1b1e3c', SOFT = '#454a6c';
    // Sites, then names: each from its place's true point, at the place the step of this scale gives it.
    for (const m of marks) { const [x, y] = toScreen(m.x, m.y); c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fillStyle = '#0b0d24'; c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = 1.5; c.stroke(); }
    // Type in the document is a quarter larger than on the screen, so names take the places of the step a quarter down.
    const grow = 1.25;
    let step = 0;
    STEPS.forEach((v, i) => { if (v <= (s / grow) * 1.001) step = i; });
    const set: Record<string, [string, number]> = { country: ['600', 11], city: ['700', 14.5], base: ['700', 12.5], town: ['600', 11.5], faint: ['500', 10.5], zip: ['600', 10], water: ['italic 500', 11] };
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const n of names) {
      const at = n.at[step];
      if (!at || (n.zip && !(byZip.get(n.zip)?.shade))) continue;
      const [weight, px] = set[n.rank] ?? set['town']!;
      const [tx, ty] = toScreen(n.x, n.y);
      const x = tx + at[0]! * grow, y = ty + at[1]! * grow;
      c.font = `${weight} ${px * grow}px ${font}`;
      const text = n.el.textContent ?? '', hw = c.measureText(text).width / 2 + 3, hh = (px * grow) / 2 + 2;
      if (x - hw < 3 || x + hw > w - 3 || y - hh < 3 || y + hh > h - 3) continue;
      if (n.dot) { c.beginPath(); c.arc(tx, ty, 2.4, 0, Math.PI * 2); c.fillStyle = SOFT; c.fill(); c.strokeStyle = '#fdfdff'; c.lineWidth = 1; c.stroke(); }
      c.strokeStyle = '#fdfdff'; c.lineWidth = n.rank === 'city' ? 4.5 : 3.75; c.strokeText(text, x, y);
      c.fillStyle = n.rank === 'water' ? '#3f5269' : n.rank === 'faint' || n.rank === 'country' ? SOFT : INK;
      c.fillText(text, x, y);
    }
    // The band under the map: the key in one row, then where the drawing comes from.
    c.fillStyle = '#ffffff'; c.fillRect(0, h, w, band);
    c.strokeStyle = '#9096b4'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, h + 0.5); c.lineTo(w, h + 0.5); c.stroke();
    const k = keyOf('patients', NOW, from), ky = h + 10, kx = 12, sw = 46;
    c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillStyle = INK;
    c.font = `700 13px ${font}`; c.fillText(k.title, kx, ky + 12);
    k.shades.forEach((sh, i) => { c.fillStyle = ink[sh]!; c.fillRect(kx + i * sw, ky + 20, sw, 11); });
    c.strokeStyle = SOFT; c.lineWidth = 0.5; c.strokeRect(kx, ky + 20, sw * k.shades.length, 11);
    c.font = `600 11.5px ${font}`; c.fillStyle = INK; c.textAlign = 'center';
    PATIENT_STEPS.forEach((n, i) => c.fillText(n.toLocaleString('en-US'), kx + (i + 1) * sw, ky + 45));
    c.textAlign = 'left'; c.font = `500 11.5px ${font}`;
    const swatch = (x: number, y: number, shade: string): void => { c.fillStyle = shade === 'none' ? ink['land']! : ink[shade]!; c.fillRect(x, y - 9, 18, 10); if (shade === 'p1') { const pat = hatchFor(1, 'hatch'); if (pat) { pat.setTransform(new DOMMatrix()); c.fillStyle = pat; c.fillRect(x, y - 9, 18, 10); } } c.strokeStyle = SOFT; c.lineWidth = 0.5; c.strokeRect(x, y - 9, 18, 10); };
    const col2 = kx + sw * 5 + 34, col3 = col2 + 236;
    swatch(col2, ky + 12, 'p1'); c.fillStyle = INK; c.fillText('Count withheld by HRSA (1 to 15)', col2 + 25, ky + 12);
    swatch(col2, ky + 30, 'none'); c.fillStyle = INK; c.fillText('Not listed (10 or fewer, or none)', col2 + 25, ky + 30);
    c.strokeStyle = ink['rim']!; c.lineWidth = 2; c.beginPath(); c.moveTo(col3, ky + 8); c.lineTo(col3 + 18, ky + 8); c.stroke();
    c.fillStyle = INK; c.fillText(isSuggested() ? opening(patientsOf(share)) : 'Service area', col3 + 25, ky + 12);
    c.beginPath(); c.arc(col3 + 9, ky + 26, 4, 0, Math.PI * 2); c.fillStyle = '#0b0d24'; c.fill();
    c.fillStyle = INK; c.fillText('Its sites', col3 + 25, ky + 30);
    if (areas.some((z) => z.dot && z.shade !== '' && z.size * s < 9)) { c.fillStyle = ink['p3']!; c.fillRect(col3 + 4.5, ky + 39, 9, 9); c.strokeStyle = ink['rim']!; c.lineWidth = 1; c.strokeRect(col3 + 4.5, ky + 39, 9, 9); c.fillStyle = INK; c.fillText('Area too small to draw', col3 + 25, ky + 48); }
    hatches['hatch'] = hatches['quiet'] = null;
    c.font = `500 10px ${font}`; c.fillStyle = SOFT;
    c.fillText(`${root.querySelector('.cp-credit')?.textContent?.trim() ?? ''}. Drawn by clinx.org`, kx, h + band - 8);
    // Small areas get their square, as on the screen.
    for (const z of areas) { if (!z.dot || z.shade === '' || z.size * s >= 9) continue; const [x, y] = toScreen(z.x, z.y); if (y > h - 6) continue; c.fillStyle = ink[z.shade] ?? ink['land']!; c.strokeStyle = ink['rim']!; c.lineWidth = 1; c.fillRect(x - 4.5, y - 4.5, 9, 9); c.strokeRect(x - 4.5, y - 4.5, 9, 9); }
    const blob = await off.convertToBlob({ type: 'image/png' });
    // Back to what the reader sees.
    ({ cam, view, year, hot, kept, W, H, s, ox, oy } = was);
    areas.forEach((z, i) => { z.shade = was.shades[i]!; });
    readInk();
    draw();
    const name = document.querySelector('h1')?.textContent?.trim() ?? 'the health center';
    const lit = areas.filter((z) => z.live && shadeOf('patients', z.live.p, [], NOW)).length;
    return { blob, width: off.width, height: off.height, alt: `Map of the ZIP areas where patients of ${name} live, shaded by the number of patients in ${PICTURE_YEARS[NOW]} in five steps from under 100 to 10,000 or more. ${lit} ZIP areas are shaded. A line surrounds ${isSuggested() ? `the ${picked.size} ZIP codes where ${share} of its patients with a printed ZIP code live` : `the ${picked.size} ZIP codes of the service area`}: ${[...picked].join(', ')}. Dots mark its sites. Source: the health center's reports to HRSA; ZIP areas, water and roads from the U.S. Census Bureau.` };
  }

  return {
    startYear: () => PICTURE_YEARS[from]!,
    setStartYear: (place) => { if (place >= 0 && place < NOW) { from = place; controls(); } },
    zips: () => [...picked],
    suggested: () => [...suggested],
    setZips: (list) => {
      const bad = list.filter((z) => !known.has(z));
      picked = new Set(list.filter((z) => known.has(z)));
      outline();
      area();
      ask();
      return bad;
    },
    pick: (on) => {
      picking = on;
      box.classList.toggle('is-picking', on);
      const say = root.querySelector<HTMLElement>('.cp-picking');
      if (say) say.hidden = !on;
      fences();
      ask();
    },
    still: (width = 1600) => ready.then(() => stillPicture(width)),
    picture: async (width = 1600) => {
      await ready;
      const ratio = width / W, h = Math.round(H * ratio);
      const off = new OffscreenCanvas(width, h), c = off.getContext('2d')!;
      hatches['hatch'] = hatches['quiet'] = null;
      paint(c, ratio, W, H, s, ox, oy);
      hatches['hatch'] = hatches['quiet'] = null;
      // The names and marks, as the reader sees them.
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      const css = getComputedStyle(root);
      for (const z of areas) { if (!z.dot || z.dot.style.display === 'none') continue; const [x, y] = toScreen(z.x, z.y); c.fillStyle = ink[z.shade] ?? ink['land']!; c.strokeStyle = ink['rim']!; c.lineWidth = 1; c.fillRect(x - 4.5, y - 4.5, 9, 9); c.strokeRect(x - 4.5, y - 4.5, 9, 9); }
      for (const m of marks) { const [x, y] = toScreen(m.x, m.y); c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fillStyle = css.getPropertyValue('--cp-site').trim(); c.strokeStyle = css.getPropertyValue('--cp-site-ring').trim(); c.lineWidth = 1.75; c.fill(); c.stroke(); }
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      for (const n of names) {
        if (n.el.style.display === 'none' || getComputedStyle(n.el).display === 'none') continue;
        const st = getComputedStyle(n.el), [x, y] = toScreen(n.x, n.y);
        c.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
        c.strokeStyle = st.stroke; c.lineWidth = 3.25; c.strokeText(n.el.textContent ?? '', x, y);
        c.fillStyle = st.fill;
        c.fillText(n.el.textContent ?? '', x, y);
        c.globalAlpha = 1;
      }
      const blob = await off.convertToBlob({ type: 'image/png' });
      const name = document.querySelector('h1')?.textContent?.trim() ?? 'the health center';
      const lit = areas.filter((z) => z.shade).length;
      const what = view === 'patients' ? `its patients by ZIP code in ${PICTURE_YEARS[year]}` : view === 'others' ? `how many other health centers reported patients from each of its ZIP codes in ${PICTURE_YEARS[year]}` : `the change in its patients by ZIP code from ${PICTURE_YEARS[from]} to ${PICTURE_YEARS[NOW]}`;
      return { blob, alt: `Map of ${name}: ${what}. ${lit} ZIP areas are shaded; a line surrounds the ZIP codes where ${share} of its patients with a printed ZIP code live. Source: reports to HRSA; ZIP areas drawn by the Census Bureau.`, width, height: h };
    },
  };
}

declare global { interface Window { clinicPicture?: PictureMapHandle } }
const root = document.querySelector<HTMLElement>('.cp');
if (root) window.clinicPicture = start(root);
