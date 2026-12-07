/**
 * The short address clinx.org/give, easy to type in a text message.
 *
 * A visitor is sent on to the sponsors page, which says what a gift pays for and holds the button
 * for a card payment. A service that draws a preview of a shared link reads this small page, so the
 * preview is the support card (public/brand/share/support.png, drawn with the other share cards).
 * The sponsors page uses that same card.
 */

/** Where a gift by card is made. The sponsors page links the same address. */
export const GIVE_ONCE_URL = 'https://buy.stripe.com/dRm5kD4WD9753L460wdZ600';

export const GIVE_PATHS = ['/give', '/give/'] as const;

const SPONSORS = '/sponsors/';
const TITLE = 'Keep open 340B data free for clinics';
const LINE = 'ClinX publishes open 340B and health-center data and free browser tools. Sponsors keep it free, with no ads.';
const CARD = { url: 'https://clinx.org/brand/share/support.png', width: 1200, height: 630, alt: 'Keep open 340B data free for clinics. ClinX publishes open 340B and health-center data and free browser tools. Sponsors keep it free, with no ads.' };

export const GIVE_PAGE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
    <meta name="robots" content="noindex, nofollow" />
    <meta name="referrer" content="no-referrer" />
    <title>${TITLE}</title>
    <meta name="description" content="${LINE}" />
    <meta property="og:site_name" content="ClinX" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${TITLE}" />
    <meta property="og:description" content="${LINE}" />
    <meta property="og:url" content="https://clinx.org/give" />
    <meta property="og:image" content="${CARD.url}" />
    <meta property="og:image:width" content="${CARD.width}" />
    <meta property="og:image:height" content="${CARD.height}" />
    <meta property="og:image:alt" content="${CARD.alt}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta http-equiv="refresh" content="0; url=${SPONSORS}" />
  </head>
  <body>
    <p><a href="${SPONSORS}">Support ClinX</a>.</p>
  </body>
</html>
`;

const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'public, max-age=300',
  'Content-Security-Policy': "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

export function handleGive(request: Request): Response {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed\n', { status: 405, headers: { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  return new Response(request.method === 'HEAD' ? null : GIVE_PAGE, { status: 200, headers: HEADERS });
}
