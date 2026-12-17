import { describe, expect, it } from 'vitest';
import worker, { type SiteEnv } from '../worker/index';
import config from '../wrangler.jsonc?raw';

/**
 * An address with no file. The host hands it to the program, which sends the "Page not found" page
 * with status 404 and asks the browser not to keep it, so a file missing for a moment while the site
 * is published is not remembered as missing (the year-long rule for /_astro/ would otherwise apply).
 */
const SITE = 'https://clinx.org';
const PAGE = '<!DOCTYPE html><html lang="en"><title>Page not found</title></html>';
const SECURITY = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

/** A made-up host that has the 404 page at /404, as the real one does with its headers from public/_headers. */
function host(answer?: (url: URL) => Response): { env: SiteEnv; asked: string[] } {
  const asked: string[] = [];
  const env = {
    ASSETS: {
      async fetch(request: Request) {
        const url = new URL(request.url);
        asked.push(`${request.method} ${url.pathname}`);
        if (answer) return answer(url);
        if (url.pathname !== '/404') return new Response(null, { status: 404 });
        return new Response(request.method === 'HEAD' ? null : PAGE, {
          status: 200,
          headers: { ...SECURITY, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate', ETag: '"page"' },
        });
      },
    },
  } as unknown as SiteEnv;
  return { env, asked };
}

describe('an address with no file', () => {
  it('reaches the program: the host does not answer it with its own 404 page', () => {
    expect(config).toContain('"not_found_handling": "none"');
    expect(config).not.toContain('"404-page"');
  });

  it('gets the page, status 404, its headers, and is never kept', async () => {
    for (const path of ['/_astro/Base.BWC9vl0h.css', '/no-such-page/', '/laws/ri/no-such-page/', '/brand/no-such.png']) {
      const { env, asked } = host();
      const res = await worker.fetch(new Request(`${SITE}${path}`), env);
      expect(res.status, path).toBe(404);
      expect(await res.text()).toBe(PAGE);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      for (const [name, value] of Object.entries(SECURITY)) expect(res.headers.get(name), name).toBe(value);
      expect(res.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
      expect(asked).toEqual(['GET /404']);
    }
  });

  it('answers HEAD with no body, and asks the host without the visitor’s headers', async () => {
    const { env, asked } = host();
    const res = await worker.fetch(new Request(`${SITE}/_astro/x.js`, { method: 'HEAD', headers: { 'If-None-Match': '"page"' } }), env);
    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.text()).toBe('');
    expect(asked).toEqual(['HEAD /404']);
  });

  it('still answers 404 when the page cannot be read', async () => {
    const cases: SiteEnv[] = [
      {} as SiteEnv,
      host(() => new Response(null, { status: 307, headers: { Location: '/404/' } })).env,
      host(() => {
        throw new Error('the host is away');
      }).env,
    ];
    for (const env of cases) {
      const res = await worker.fetch(new Request(`${SITE}/_astro/x.js`), env);
      expect(res.status).toBe(404);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(await res.text()).toBe('Not found\n');
    }
  });

  it('leaves any other method to the host, at the address asked for', async () => {
    const { env, asked } = host();
    const res = await worker.fetch(new Request(`${SITE}/no-such-page/`, { method: 'POST' }), env);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe('');
    expect(asked).toEqual(['POST /no-such-page/']);
  });
});
