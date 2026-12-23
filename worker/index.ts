/**
 * The only program that runs on the server for ClinX.org. The host serves every page and file by
 * itself and sends this program only the paths under /api/, the doors for assistants, /mcp and
 * /mcp/clinic, the short address to give, /give, and any address with no file (see wrangler.jsonc). A few of those
 * addresses are sent on to the page that holds what they name (MOVED); the rest get "Page not found".
 */
import { DOOR_AT, handleAssistants, type AssistantsEnv } from './assistants';
import { handleContact, type ContactEnv } from './contact';
import { GIVE_PATHS, handleGive } from './give';

/** Everything the host hands the program. The door for assistants needs the site's files to answer from. */
export type SiteEnv = ContactEnv & Partial<Pick<AssistantsEnv, 'ASSETS' | 'MCP_LIMIT' | 'MCP_USAGE'>>;

/**
 * Addresses with no file that a reader reaches by shortening a longer one, each with the page that holds
 * what they were looking for. An address listed here must have no file of its own: the host answers from a
 * file first, so a line for a page that exists never runs (tests/not-found.test.ts holds both).
 */
export const MOVED: Readonly<Record<string, string>> = {
  '/ai/labels/': '/ai/#labels',
  '/ai/labels': '/ai/#labels',
};
/** A browser does not keep the answer, and it carries the two headers of public/_headers that mean something without a page. */
const MOVED_HEADERS = { 'Cache-Control': 'no-store', 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains', 'X-Content-Type-Options': 'nosniff' };

export default {
  async fetch(request: Request, env: SiteEnv): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/contact') return handleContact(request, env);
    if ((GIVE_PATHS as readonly string[]).includes(pathname)) return handleGive(request);
    const door = Object.hasOwn(DOOR_AT, pathname) ? DOOR_AT[pathname] : undefined;
    if (door && env.ASSETS) return handleAssistants(request, { ...env, ASSETS: env.ASSETS }, door);
    const to = MOVED[pathname];
    if (to && (request.method === 'GET' || request.method === 'HEAD')) {
      return new Response(null, { status: 302, headers: { Location: to, ...MOVED_HEADERS } });
    }
    return notFound(request, env);
  },
};

/**
 * The answer for an address with no file: the site's "Page not found" page, status 404, with the
 * headers public/_headers gives that page. A browser is told not to keep it: while the site is
 * being published a file can be missing for a moment, and a browser that kept the answer would go
 * on treating it as missing. If the page cannot be read, a short plain answer says the same.
 */
export async function notFound(request: Request, env: SiteEnv): Promise<Response> {
  if (env.ASSETS) {
    try {
      // Any other method is answered by the host, for the address asked for, with that address's headers.
      if (request.method !== 'GET' && request.method !== 'HEAD') return await env.ASSETS.fetch(request);
      const page = await env.ASSETS.fetch(new Request(new URL('/404', request.url), { method: request.method }));
      if (page.status === 200) {
        const headers = new Headers(page.headers);
        headers.set('Cache-Control', 'no-store');
        return new Response(page.body, { status: 404, headers });
      }
    } catch {
      // The plain answer below.
    }
  }
  return new Response('Not found\n', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}
