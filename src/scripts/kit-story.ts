/**
 * A kit scroll story (KStory): the figure is pinned while the steps pass under it. The step in play
 * is the last one whose top has passed the middle of the space under the pinned figure, so a jump
 * (a link, a reload part way down) lands on the right step too.
 *
 * No style is written from here: the step in play and the figure's parts are marked with classes
 * and one data attribute, so the page's content security policy needs no exception.
 */
export {};

for (const story of document.querySelectorAll<HTMLElement>('[data-k-story]')) {
  const steps = [...story.querySelectorAll<HTMLElement>('[data-k-step]')];
  const pin = story.querySelector<HTMLElement>('[data-k-story-pin]');
  if (steps.length === 0 || !pin) continue;
  const order = steps.map((s) => s.dataset['kStep'] ?? '');
  const parts = [...pin.querySelectorAll<HTMLElement | SVGElement>('[data-k-at]')];
  story.classList.add('is-on');
  let current: HTMLElement | undefined;
  let queued = false;

  const play = (step: HTMLElement): void => {
    const at = step.dataset['kStep'] ?? '';
    const index = order.indexOf(at);
    for (const s of steps) {
      s.classList.toggle('is-on', s === step);
      if (s === step) s.setAttribute('aria-current', 'step');
      else s.removeAttribute('aria-current');
    }
    story.dataset['kAt'] = at;
    for (const part of parts) {
      const i = order.indexOf(part.getAttribute('data-k-at') ?? '');
      part.classList.toggle('is-on', i === index);
      part.classList.toggle('is-past', i >= 0 && i < index);
    }
    story.dispatchEvent(new CustomEvent('k-step', { bubbles: true, detail: { at, index } }));
  };

  const pick = (): void => {
    queued = false;
    const box = story.getBoundingClientRect();
    if (box.bottom < 0 || box.top > window.innerHeight) return; // only while the story is on screen
    const under = Math.max(0, pin.getBoundingClientRect().bottom);
    const line = under + (window.innerHeight - under) / 2;
    let on = steps[0]!;
    for (const s of steps) if (s.getBoundingClientRect().top <= line) on = s;
    if (on === current) return;
    current = on;
    play(on);
  };
  const ask = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(pick);
  };
  window.addEventListener('scroll', ask, { passive: true });
  window.addEventListener('resize', ask, { passive: true });
  play(steps[0]!);
  current = steps[0];
  pick();
}
