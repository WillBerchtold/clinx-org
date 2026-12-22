/**
 * The pointer and scroll layer for the bill family tree (src/pages/bills/family/index.astro).
 * Progressive enhancement only: the map and the trees are drawn at build time and every link with its shared
 * words is printed in the list in part 3. This winds the map back to any month (a scrubber, a Play button
 * and the story cards as they pass), fills the readout cards, and folds the tree's branches, laid out again
 * by the same d3-hierarchy layout the page was built with. It writes text, attributes and classes, and
 * moves things with the Web Animations API, so the content security policy needs no exception.
 */
import { FOLD_BOX, foldPlace, layFamily, type LayoutKind, type LayoutRow } from '../lib/family-layout';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (m: string): string => `${MONTHS[Number(m.slice(5, 7)) - 1] ?? ''} ${m.slice(0, 4)}`;
const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

// ---------- The readout card, the same for the map and the tree ----------
interface Readout {
  /** The drawings, and the links in them that open the card, each with its key. */
  pictures: readonly SVGSVGElement[];
  marks: readonly { key: string; mark: SVGElement }[];
  card: HTMLElement;
  close: HTMLElement | null;
  /** Fill the card for a key and show it, or hide it; `held` when a press opened it. */
  show: (key: string | null, held: boolean) => void;
}
/** On a phone the map's card stands in the page's flow, under the map; everywhere else a card floats over the page. */
const inFlow = (card: HTMLElement): boolean => getComputedStyle(card).position === 'static';
/** Change the page, and scroll it so that this thing stays where it was on the screen. */
const hold = (thing: Element, change: () => void): void => {
  const top = thing.getBoundingClientRect().top;
  change();
  window.scrollBy({ top: thing.getBoundingClientRect().top - top, behavior: 'instant' });
};
/**
 * A press or Enter opens the card for a mark and moves the focus into it; the next press on that mark follows its
 * link. A mouse also opens a floating card by pointing, and can move onto it. Escape, the Close button, or the
 * focus moving on closes it. It returns the function that closes it.
 */
const readout = ({ pictures, marks, card, close, show }: Readout): (() => void) => {
  let key: string | null = null;
  let held: SVGElement | null = null;
  let from = 0;
  let wait = 0;
  const inDrawing = (n: EventTarget | null): boolean => pictures.some((p) => p.contains(n as Node | null));
  const put = (next: string | null, by: SVGElement | null): void => {
    window.clearTimeout(wait);
    key = next;
    held = by;
    for (const m of marks) m.mark.setAttribute('aria-expanded', String(m.mark === by));
    show(next, Boolean(by));
  };
  const shut = (): void => {
    if (key === null) return;
    const back = held;
    const inside = card.contains(document.activeElement);
    const flowed = inFlow(card);
    put(null, null);
    if (back && flowed) window.scrollTo({ top: from, behavior: 'instant' });
    if (back && inside) back.focus({ preventScroll: flowed });
  };
  const soon = (next: string | null, ms: number): void => {
    window.clearTimeout(wait);
    wait = window.setTimeout(() => {
      if (!held) put(next, null);
    }, ms);
  };
  card.tabIndex = -1;
  for (const { key: k, mark } of marks) {
    mark.setAttribute('aria-expanded', 'false');
    mark.addEventListener('pointerenter', (e) => {
      // Other marks on the pointer's way to an open card change it only when the pointer rests on one.
      if (e.pointerType !== 'touch' && !held && !inFlow(card)) soon(k, key === null ? 0 : 250);
    });
    mark.addEventListener('click', (e) => {
      if (held === mark) return put(null, null);
      e.preventDefault();
      if (!held) from = window.scrollY;
      hold(mark, () => put(k, mark));
      card.focus({ preventScroll: true });
      if (card.getBoundingClientRect().top > window.innerHeight - 120) card.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    });
  }
  const left = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch' && !held && !inDrawing(e.relatedTarget) && !card.contains(e.relatedTarget as Node | null)) soon(null, 250);
  };
  const gone = (e: FocusEvent): void => {
    const to = e.relatedTarget as Element | null;
    // Still in the card, back on its mark, or only the window that lost the focus: nothing to close.
    if (!held || to === held || card.contains(to) || document.activeElement === e.target) return;
    // In the page's flow the card covers nothing in the drawing, so it can stay while the focus is there.
    if (inFlow(card) && (!to || inDrawing(to))) return;
    if (to) hold(to, () => put(null, null));
    else put(null, null);
  };
  for (const p of pictures) {
    p.addEventListener('pointerleave', left);
    p.addEventListener('focusout', gone);
  }
  card.addEventListener('pointerleave', left);
  card.addEventListener('pointerenter', () => window.clearTimeout(wait));
  card.addEventListener('focusout', gone);
  card.addEventListener('focusin', () => {
    // A card opened by pointing, then used, stays as if its mark had been pressed.
    window.clearTimeout(wait);
    held ??= marks.find((m) => m.key === key && m.mark.getClientRects().length)?.mark ?? null;
    held?.setAttribute('aria-expanded', 'true');
  });
  close?.addEventListener('click', shut);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') shut();
  });
  return shut;
};

// ---------- 1. The map, month by month ----------
interface Text {
  id: string;
  name: string;
  year: string;
  month: string;
  status: string;
  law: boolean;
  href: string;
  parent: string;
  across: boolean;
  kind: string;
  shared: string;
  longest: string;
  passage: [string, string, string];
}
interface Card {
  code: string;
  name: string;
  first: string;
  law: string;
  texts: Text[];
}

for (const box of document.querySelectorAll<HTMLElement>('[data-fm]')) {
  let F: { months: string[]; cards: Record<string, Card> };
  try {
    F = JSON.parse(box.dataset['fmJson'] ?? '') as typeof F;
  } catch {
    continue;
  }
  const svg = box.querySelector<SVGSVGElement>('svg.fm');
  const controls = box.querySelector<HTMLElement>('[data-lapse-controls]');
  const range = box.querySelector<HTMLInputElement>('[data-year-range]');
  const play = box.querySelector<HTMLButtonElement>('[data-play]');
  const card = box.querySelector<HTMLElement>('[data-fm-card]');
  if (!svg || !controls || !range || !play || !card) continue;
  const playLabel = play.querySelector<HTMLElement>('[data-play-label]')!;
  const when = box.querySelector<HTMLElement>('[data-fm-when]')!;
  const count = box.querySelector<HTMLElement>('[data-fm-count]')!;
  const arcs = [...svg.querySelectorAll<SVGElement>('.fm-arc, .fm-end')];
  const tiles = new Map<string, SVGElement>();
  // Each state's label layer above the arcs (.fm-lab) takes the same tone as its tile.
  const labs = new Map<string, SVGElement>();
  for (const code of Object.keys(F.cards)) {
    const t = svg.querySelector<SVGElement>(`.tile-g.t-${code.toLowerCase()}:not(.fm-lab)`);
    if (t) tiles.set(code, t);
    const l = svg.querySelector<SVGElement>(`.fm-lab.t-${code.toLowerCase()}`);
    if (l) labs.set(code, l);
  }
  const last = F.months.length - 1;
  range.max = String(last);
  range.value = String(last);
  controls.hidden = false;
  box.classList.add('fm-on');
  let at = last;
  let focus: Set<string> | null = null;

  const show = (i: number, animate = true): void => {
    at = i;
    const m = F.months[i]!;
    when.textContent = i === last ? 'Today' : monthName(m);
    range.setAttribute('aria-valuetext', monthName(m));
    let texts = 0;
    let states = 0;
    let laws = 0;
    for (const [code, c] of Object.entries(F.cards)) {
      const t = tiles.get(code);
      const tone = c.law && c.law <= m ? 'has' : c.first <= m ? 'next' : 'none';
      if (tone !== 'none') states += 1;
      if (tone === 'has') laws += 1;
      texts += c.texts.filter((x) => x.month <= m).length;
      for (const e of [t, labs.get(code)]) {
        if (!e) continue;
        e.classList.remove('has', 'next', 'none');
        e.classList.add(tone);
      }
    }
    count.textContent = `${texts} ${texts === 1 ? 'text' : 'texts'}, ${states} ${states === 1 ? 'state' : 'states'}, ${laws} with a law`;
    for (const a of arcs) {
      const on = (a.dataset['when'] ?? '') <= m;
      const was = !a.classList.contains('later');
      a.classList.toggle('later', !on);
      a.classList.toggle('hot', Boolean(focus?.has(a.dataset['from'] ?? '')));
      // An arc that has just joined fades in whole: shared words have no direction to draw.
      if (on && !was && animate && !still && a.classList.contains('fm-arc')) {
        a.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-out' });
      }
    }
    svg.classList.toggle('focusing', Boolean(focus));
  };

  // The scrubber and Play, as on the registry page.
  let timer = 0;
  const stop = (): void => {
    if (!timer) return;
    window.clearInterval(timer);
    timer = 0;
    play.classList.remove('is-playing');
    playLabel.textContent = 'Play';
  };
  range.addEventListener('input', () => {
    stop();
    focus = null;
    show(Number(range.value));
  });
  play.addEventListener('click', () => {
    if (timer) return stop();
    focus = null;
    let i = at >= last ? 0 : at;
    range.value = String(i);
    show(i, false);
    play.classList.add('is-playing');
    playLabel.textContent = 'Pause';
    timer = window.setInterval(
      () => {
        i += 1;
        range.value = String(i);
        show(i);
        if (i >= last) stop();
      },
      still ? 1100 : 420,
    );
  });

  // The story: the card at the middle of the space under the pinned map sets the month.
  const pin = box.querySelector<HTMLElement>('.rx-story-pin')!;
  const steps = [...box.querySelectorAll<HTMLElement>('.rx-story-step')];
  box.classList.add('rx-story-on');
  let cur: HTMLElement | undefined;
  let queued = false;
  const pick = (): void => {
    queued = false;
    const b = box.getBoundingClientRect();
    if (b.bottom < 0 || b.top > window.innerHeight) return;
    // A state's card open in the page's flow moves the steps: the map keeps its month until the card closes.
    if (!card.hidden && inFlow(card)) return;
    // On a wide screen the cards run beside the map; on a phone they pass under it.
    const beside = steps[0] && steps[0].getBoundingClientRect().left > pin.getBoundingClientRect().left + 40;
    const under = beside ? 0 : Math.max(0, pin.getBoundingClientRect().bottom);
    const lineY = under + (window.innerHeight - under) / 2;
    let on = steps[0]!;
    for (const s of steps) if (s.getBoundingClientRect().top <= lineY) on = s;
    if (on === cur) return;
    cur = on;
    for (const s of steps) s.classList.toggle('is-on', s === on);
    const i = F.months.indexOf(on.dataset['month'] ?? '');
    if (i < 0) return;
    stop();
    focus = on.dataset['focus'] ? new Set(on.dataset['focus'].split(' ')) : null;
    range.value = String(i);
    show(i);
  };
  const ask = (): void => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(pick);
    }
  };
  window.addEventListener('scroll', ask, { passive: true });
  window.addEventListener('resize', ask, { passive: true });
  show(last, false);
  pick();
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('fm-ready')));

  // The readout card: a state's texts, each with the earlier text it sits under and the passage they share.
  const kicker = card.querySelector<HTMLElement>('[data-fm-kicker]')!;
  const name = card.querySelector<HTMLElement>('[data-fm-name]')!;
  const list = card.querySelector<HTMLElement>('[data-fm-texts]')!;
  const fill = (code: string | null): void => {
    const c = code ? F.cards[code] : undefined;
    for (const [k, t] of tiles) t.classList.toggle('pick', k === code);
    svg.classList.toggle('picking', Boolean(c));
    for (const a of arcs) a.classList.toggle('lit', Boolean(code && (a.dataset['states'] ?? '').split(' ').includes(code)));
    card.hidden = !c;
    if (!c) return;
    // The card sits over the side of the map away from the state, so the state stays in view.
    card.classList.toggle('on-left', Number(tiles.get(c.code)?.querySelector('.tile')?.getAttribute('x') ?? 0) > 280);
    const laws = c.texts.filter((t) => t.law).length;
    kicker.textContent = `${c.texts.length} ${c.texts.length === 1 ? 'text' : 'texts'}${laws ? ` · ${laws} ${laws === 1 ? 'law' : 'laws'}` : ''} · first ${monthName(c.first)}`;
    name.textContent = c.name;
    list.replaceChildren(
      ...c.texts.map((t) => {
        const li = el('li', t.law ? 'law' : '');
        const head = el('p', 'bf-s-head');
        const a = el('a', '', t.name);
        a.href = t.href;
        head.append(a, el('span', 'bf-s-meta', ` ${t.year} · ${t.status}`));
        li.append(head);
        if (t.parent) {
          li.append(el('p', 'bf-s-with', `Under ${t.parent}: ${t.shared} words shared, longest run ${t.longest}${t.across ? '' : ' (same state)'}`));
          const q = el('blockquote', 'bf-c-quote');
          const [pre, mark, post] = t.passage;
          q.append(document.createTextNode(`…${pre.replace(/^\s*(…|\.\.\.)\s*/, '')} `));
          if (mark) q.append(el('mark', '', mark));
          q.append(document.createTextNode(` ${post.replace(/\s*(…|\.\.\.)\s*$/, '')}…`));
          li.append(q);
        } else {
          li.append(el('p', 'bf-s-with', 'At the root of this tree: no earlier text in it.'));
        }
        return li;
      }),
    );
  };
  readout({
    pictures: [svg],
    marks: [...tiles].map(([key, mark]) => ({ key, mark })),
    card,
    close: card.querySelector<HTMLElement>('[data-fm-close]'),
    show: fill,
  });
}

// ---------- 3. The tree: folding branches ----------
for (const svg of document.querySelectorAll<SVGSVGElement>('svg.ft[data-ft]')) {
  const meta = JSON.parse(svg.dataset['ft'] ?? '{}') as { layout: LayoutKind; x0: number; width: number };
  const groups = new Map<string, SVGGElement>();
  for (const g of svg.querySelectorAll<SVGGElement>('.ft-g')) groups.set(g.dataset['id'] ?? '', g);
  const edges = new Map<string, SVGPathElement>();
  for (const e of svg.querySelectorAll<SVGPathElement>('.ft-e')) edges.set(e.dataset['edge'] ?? '', e);
  const rows: LayoutRow[] = [...groups.values()].map((g) => ({ id: g.dataset['id'] ?? '', parent: g.dataset['parent'] ?? '', order: g.dataset['order'] ?? '' }));
  const buttons = [...svg.querySelectorAll<SVGGElement>('.ft-fold')];
  if (!buttons.length) continue;
  svg.classList.add('ft-js');
  const folded = new Set<string>();
  // Measure the labels as drawn: each fold button goes just after its label, and in the tidy tree a
  // branch's lines leave from there. A tree that is hidden at this width is measured when it shows.
  const lead = new Map<string, number>();
  let measured = false;
  const measure = (): boolean => {
    const tidy = meta.layout === 'tidy';
    for (const [id, g] of groups) {
      const w = g.querySelector<SVGTextElement>('a text')?.getComputedTextLength() ?? 0;
      if (!w) return false;
      const btn = g.querySelector('.ft-fold');
      // The name's own link ends where its words end, so the button beside it is clear of it.
      g.querySelector('.ft-hit')?.setAttribute('width', (20 + w).toFixed(1));
      btn?.setAttribute('transform', `translate(${foldPlace(w).toFixed(1)},${tidy ? -7.5 : -15})`);
      if (tidy) lead.set(id, btn ? foldPlace(w) + FOLD_BOX + 4 : 16 + w);
    }
    measured = true;
    return true;
  };

  const relay = (animate = true): void => {
    const laid = layFamily(rows, meta.layout, folded, lead);
    const shown = new Set(laid.nodes.map((n) => n.id));
    svg.setAttribute('viewBox', `${meta.x0} ${Math.floor(laid.top)} ${meta.width} ${Math.ceil(laid.height)}`);
    svg.setAttribute('height', String(Math.ceil(laid.height)));
    for (const [id, g] of groups) g.classList.toggle('ft-off', !shown.has(id));
    for (const [id, e] of edges) e.classList.toggle('ft-off', !shown.has(id));
    for (const n of laid.nodes) {
      const g = groups.get(n.id)!;
      const old = (g.getAttribute('transform') ?? '').match(/-?[\d.]+/g)?.map(Number) ?? [n.x, n.y];
      g.setAttribute('transform', `translate(${n.x.toFixed(1)},${n.y.toFixed(1)})`);
      const dx = (old[0] ?? n.x) - n.x;
      const dy = (old[1] ?? n.y) - n.y;
      if (animate && !still && (dx || dy)) {
        g.querySelector('.ft-in')?.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], { duration: 380, easing: 'cubic-bezier(.2,.7,.2,1)' });
      }
    }
    for (const e of laid.edges) {
      const p = edges.get(e.id);
      if (!p) continue;
      const moved = p.getAttribute('d') !== e.d;
      p.setAttribute('d', e.d);
      if (animate && moved && !still) p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, delay: 120, easing: 'ease-out', fill: 'backwards' });
    }
  };

  const fit = (): void => {
    if (!measured && measure()) relay(false);
  };
  if (document.fonts?.ready) void document.fonts.ready.then(fit);
  else fit();
  window.addEventListener('resize', fit, { passive: true });

  for (const b of buttons) {
    const id = b.dataset['fold'] ?? '';
    const n = rows.filter((r) => r.parent === id).length;
    const toggle = (): void => {
      const open = folded.has(id);
      if (open) folded.delete(id);
      else folded.add(id);
      b.setAttribute('aria-expanded', String(open));
      b.setAttribute('aria-label', (b.getAttribute('aria-label') ?? '').replace(/^(Fold|Open)/, open ? 'Fold' : 'Open'));
      const c = b.querySelector('.ft-count');
      if (c) c.textContent = open ? '' : `+${b.getAttribute('aria-label')?.match(/\d+/)?.[0] ?? n}`;
      relay();
    };
    b.addEventListener('click', toggle);
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
  }
}

// ---------- 3. The tree: readout card and state chips ----------
interface Row {
  name: string;
  state: string;
  year: string;
  status: string;
  title: string;
  href: string;
  parent: string;
  kind: string;
  shared: string;
  longest: string;
  width: number;
  passage: string;
  sponsor: string;
  kids: number;
  chain: string[];
}

for (const box of document.querySelectorAll<HTMLElement>('[data-bf]')) {
  let rows: Record<string, Row>;
  try {
    rows = JSON.parse(box.dataset['bfJson'] ?? '{}') as Record<string, Row>;
  } catch {
    continue;
  }
  const svgs = [...box.querySelectorAll<SVGSVGElement>('svg.ft')];
  const panel = box.querySelector<HTMLElement>('[data-bf-panel]');
  const chipBar = box.querySelector<HTMLElement>('[data-bf-chips]');
  if (!svgs.length || !panel) continue;
  if (chipBar) chipBar.hidden = false;
  const card = panel.querySelector<HTMLElement>('[data-bf-card]')!;
  const linkPart = panel.querySelector<HTMLElement>('[data-bf-link]')!;
  const rootPart = panel.querySelector<HTMLElement>('[data-bf-root]')!;
  const meter = panel.querySelector<SVGRectElement>('[data-f-meter]');
  const go = panel.querySelector<HTMLAnchorElement>('[data-f-href]');
  const field = (name: string): HTMLElement => panel.querySelector<HTMLElement>(`[data-f="${name}"]`)!;
  const nodes = svgs.flatMap((s) => [...s.querySelectorAll<SVGAElement>('.ft-n')]);
  const edges = svgs.flatMap((s) => [...s.querySelectorAll<SVGPathElement>('.ft-e')]);
  const chips = chipBar ? [...chipBar.querySelectorAll<HTMLButtonElement>('[data-state]')] : [];
  let chosen: string | null = null;

  /** Light a set of texts (and the links into them); none: everything as drawn. */
  const light = (ids: Set<string> | null): void => {
    for (const s of svgs) s.classList.toggle('tracing', Boolean(ids));
    for (const n of nodes) n.classList.toggle('on', Boolean(ids?.has(n.dataset['id'] ?? '')));
    for (const e of edges) e.classList.toggle('on', Boolean(ids?.has(e.dataset['edge'] ?? '')));
  };
  const stateSet = (code: string): Set<string> => {
    const out = new Set<string>();
    for (const r of Object.values(rows)) if (r.state === code) for (const c of r.chain) out.add(c);
    return out;
  };

  const show = (id: string | null, held = false): void => {
    const row = id ? rows[id] : undefined;
    for (const n of nodes) n.classList.toggle('pin', held && n.dataset['id'] === id);
    if (row) light(new Set(row.chain));
    else light(chosen ? stateSet(chosen) : null);
    panel.hidden = !row;
    card.hidden = !row;
    if (!row) return;
    field('state').textContent = row.state;
    field('year').textContent = row.year;
    field('status').textContent = row.status;
    field('name').textContent = row.name;
    field('title').textContent = row.title;
    field('title').hidden = !row.title;
    linkPart.hidden = !row.parent;
    rootPart.hidden = Boolean(row.parent);
    if (row.parent) {
      field('parent').textContent = row.parent;
      field('kind').textContent = row.sponsor ? `${row.kind}, same sponsor` : row.kind;
      field('shared').textContent = row.shared;
      field('longest').textContent = `${row.longest} words`;
      field('passage').textContent = row.passage;
      meter?.setAttribute('width', String(row.width));
    }
    if (go) go.href = row.href;
    field('kids').textContent = row.kids ? `${row.kids} ${row.kids === 1 ? 'text sits' : 'texts sit'} under it` : '';
  };

  const shut = readout({
    pictures: svgs,
    marks: nodes.map((mark) => ({ key: mark.dataset['id'] ?? '', mark })),
    card: panel,
    close: panel.querySelector<HTMLElement>('[data-bf-close]'),
    show,
  });
  for (const c of chips) {
    c.addEventListener('click', () => {
      const code = c.dataset['state'] ?? '';
      chosen = chosen === code ? null : code;
      for (const o of chips) o.setAttribute('aria-pressed', String(o.dataset['state'] === chosen));
      shut();
      show(null);
    });
  }
}
