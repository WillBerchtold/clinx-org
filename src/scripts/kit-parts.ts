/**
 * The bar of a long page's parts on a narrow window (KParts). Without this file the bar reads
 * "On this page" and opens to the list, as the browser's own disclosure.
 *
 * With it, the bar names the part being read and marks it in the list, and the list closes on
 * Escape (focus returns to the bar), on a tap outside it, and when a part is chosen.
 */

export {};

const nav = document.querySelector<HTMLElement>('[data-k-part="parts"]');
const box = nav?.querySelector('details');
const name = nav?.querySelector<HTMLElement>('[data-k-parts-name]');
const count = nav?.querySelector<HTMLElement>('[data-k-parts-count]');

if (nav && box && name && count) {
  const links = Array.from(nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'));
  const starts = links.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1))));
  const idle = { name: name.textContent, count: count.textContent };
  let at = -1;
  let queued = false;

  const mark = (): void => {
    queued = false;
    const bar = nav.getBoundingClientRect();
    if (bar.height === 0) return; // a wide window: the side panel lists the parts
    // The part being read: the last one whose start has reached the line a jump lands on.
    const line = bar.bottom + parseFloat(getComputedStyle(nav).fontSize) * 2;
    let now = -1;
    starts.forEach((start, i) => {
      if (start && start.getBoundingClientRect().top <= line) now = i;
    });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) now = starts.length - 1;
    if (now === at) return;
    at = now;
    links.forEach((a, i) => (i === now ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
    name.textContent = links[now]?.textContent ?? idle.name;
    count.textContent = now < 0 ? idle.count : `${now + 1} of ${links.length}`;
  };
  const queue = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(mark);
  };
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue, { passive: true });
  window.addEventListener('pageshow', queue);
  mark();

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !box.open) return;
    box.open = false;
    box.querySelector('summary')?.focus({ preventScroll: true });
  });
  document.addEventListener('click', (event) => {
    if (box.open && event.target instanceof Element && (!box.contains(event.target) || event.target.closest('a'))) box.open = false;
  });
  // The keyboard has left the bar: close the list, so it never covers what has focus. A press on a link in Safari
  // hands focus to the page around the bar, which is not leaving it.
  box.addEventListener('focusout', (event) => {
    const to = event.relatedTarget;
    if (to instanceof Node && !box.contains(to) && !to.contains(box)) box.open = false;
  });
}
