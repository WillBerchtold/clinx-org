/**
 * The short address to give once by card: clinx.org/give, easy to type in a text message.
 *
 * A visitor is sent on to the card page at once. A service that draws a preview of a shared link
 * (a phone's messages, a chat, a social site) reads this small page instead, so the preview is
 * ClinX's own card and words, not the payment page's. The picture is drawn with the site's share-card
 * template (scripts/brand/make-share-cards.mjs, with the words below); it is not in that list because
 * no page of the site uses it.
 */

/** Where a gift by card is made. The sponsors page links the same address. */
export const GIVE_ONCE_URL = 'https://buy.stripe.com/dRm5kD4WD9753L460wdZ600';

export const GIVE_PATHS = ['/give', '/give/'] as const;

const TITLE = 'Support ClinX';
const LINE = 'ClinX is free to use, with no sign-up and no ads. Sponsors keep it that way.';
const CARD = { url: 'https://clinx.org/brand/share/support.png', width: 1200, height: 630, alt: 'Support ClinX. Free to use, with no sign-up and no ads. Sponsors keep it that way.' };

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
    <meta http-equiv="refresh" content="0; url=${GIVE_ONCE_URL}" />
  </head>
  <body>
    <p><a href="${GIVE_ONCE_URL}">Give once by card</a>, or see <a href="/sponsors/">every way to support ClinX</a>.</p>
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
