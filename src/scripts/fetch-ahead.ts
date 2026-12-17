/**
 * Once the home page, the Scorecard page or the health centers page has loaded, marks the two links
 * that lead its content (src/lib/fetch-ahead.json), and the site's rules for fetching ahead
 * (public/speculation-rules.json) fetch those two pages at once. A phone has nothing to point with
 * before a tap, so without this a tap would wait for the whole page. The pages are only fetched,
 * never run, and browsers skip it when the reader saves data or battery.
 */
import AHEAD from '../lib/fetch-ahead.json';

const urls: readonly string[] = (AHEAD as Record<string, string[]>)[location.pathname] ?? [];

// Only an HTML link counts for the browser's rules; a map's links are drawn in SVG, so the first
// HTML link to each page is the one marked.
function mark(): void {
  for (const url of urls) {
    const link = [...document.querySelectorAll(`main a[href="${url}"]`)].find((a) => a instanceof HTMLAnchorElement);
    link?.setAttribute('data-fetch-ahead', '');
  }
}

if (urls.length > 0) {
  if (document.readyState === 'complete') mark();
  else window.addEventListener('load', mark, { once: true });
}

// A page the browser prepared before the reader arrived (prerendered) holds its entrance motion,
// the map's tiles and rings and the growing bars, until the reader is here; otherwise it would have
// finished out of sight. src/styles/search-link.css pauses every animation while this mark is on.
if ((document as Document & { prerendering?: boolean }).prerendering) {
  const root = document.documentElement;
  root.dataset['arriving'] = '';
  document.addEventListener('prerenderingchange', () => delete root.dataset['arriving'], { once: true });
}
