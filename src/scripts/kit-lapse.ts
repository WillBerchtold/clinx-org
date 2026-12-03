/**
 * A kit time-lapse (KLapse): a slider over named frames and a Play button, for one block of the
 * page. The frame in play is written on the block (`data-k-at`), its parts are marked with classes,
 * and the block gets a `k-step` event. No style is written from here.
 */
export {};

interface Frame {
  at: string;
  label: string;
}
const STEP_MS = 900;
const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

for (const lapse of document.querySelectorAll<HTMLElement>('[data-k-lapse]')) {
  const block = document.getElementById(lapse.dataset['kLapse'] ?? '');
  const range = lapse.querySelector<HTMLInputElement>('input[type="range"]');
  const play = lapse.querySelector<HTMLButtonElement>('[data-k-play]');
  const now = lapse.querySelector<HTMLElement>('[data-k-now]');
  let frames: Frame[] = [];
  try {
    frames = JSON.parse(lapse.dataset['kFrames'] ?? '[]') as Frame[];
  } catch {
    frames = [];
  }
  if (!block || !range || !play || !now || frames.length < 2) continue;
  const order = frames.map((f) => f.at);
  const parts = [...block.querySelectorAll<HTMLElement | SVGElement>('[data-k-at]')];
  let timer = 0;

  const show = (index: number): void => {
    const frame = frames[index];
    if (!frame) return;
    range.value = String(index);
    range.setAttribute('aria-valuetext', frame.label);
    now.textContent = frame.label;
    block.dataset['kAt'] = frame.at;
    for (const part of parts) {
      const i = order.indexOf(part.getAttribute('data-k-at') ?? '');
      part.classList.toggle('is-on', i === index);
      part.classList.toggle('is-past', i >= 0 && i < index);
    }
    block.dispatchEvent(new CustomEvent('k-step', { bubbles: true, detail: { at: frame.at, index } }));
  };
  const stop = (): void => {
    if (!timer) return;
    window.clearInterval(timer);
    timer = 0;
    play.textContent = 'Play';
  };
  range.addEventListener('input', () => {
    stop();
    show(Number(range.value));
  });
  play.addEventListener('click', () => {
    if (timer) {
      stop();
      return;
    }
    // From the end, Play starts over.
    if (Number(range.value) >= frames.length - 1) show(0);
    play.textContent = 'Pause';
    timer = window.setInterval(() => {
      const next = Number(range.value) + 1;
      show(next);
      if (next >= frames.length - 1) stop();
    }, STEP_MS);
  });
  // A page's own script can set the frame: block.dispatchEvent(new CustomEvent('k-goto', { detail: { at } })).
  block.addEventListener('k-goto', (event) => {
    const i = order.indexOf(String((event as CustomEvent<{ at?: string }>).detail?.at ?? ''));
    if (i < 0) return;
    stop();
    show(i);
  });
  if (still) play.hidden = true;
  lapse.hidden = false;
  show(Number(range.value));
}
