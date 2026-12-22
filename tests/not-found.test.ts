import { describe, expect, it } from 'vitest';
import worker, { type SiteEnv } from '../worker/index';
import config from '../wrangler.jsonc?raw';
import headersFile from '../public/_headers?raw';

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

describe('an address a reader reaches by shortening a longer one', () => {
  it('is sent on to the page that holds what it names, and the browser does not keep the answer', async () => {
    const { MOVED } = await import('../worker/index');
    const { env, asked } = host();
    for (const [from, to] of Object.entries(MOVED)) {
      const res = await worker.fetch(new Request(`${SITE}${from}`), env);
      expect(res.status, from).toBe(302);
      expect(res.headers.get('Location'), from).toBe(to);
      expect(res.headers.get('Cache-Control'), from).toBe('no-store');
      // The two security headers of public/_headers that mean something on an answer with no page.
      for (const name of ['Strict-Transport-Security', 'X-Content-Type-Options']) expect(headersFile, from).toContain(`  ${name}: ${res.headers.get(name)}\n`);
    }
    expect(asked).toEqual([]);
    expect(MOVED['/ai/labels/']).toBe('/ai/#labels');
  });
  it('has no page of its own, and leads to a page that has one', async () => {
    const { MOVED } = await import('../worker/index');
    const pages = Object.keys(import.meta.glob('../src/pages/**/index.astro'));
    const has = (path: string): boolean => pages.includes(`../src/pages${path.replace(/#.*$/, '').replace(/\/$/, '')}/index.astro`);
    for (const [from, to] of Object.entries(MOVED)) {
      expect(has(from.endsWith('/') ? from : `${from}/`), from).toBe(false);
      expect(has(to), to).toBe(true);
    }
  });
  it('still answers any other missing address, and a post to a moved one, as before', async () => {
    const { env } = host();
    expect((await worker.fetch(new Request(`${SITE}/ai/labels/nothing/`), env)).status).toBe(404);
    expect((await worker.fetch(new Request(`${SITE}/ai/labels/`, { method: 'POST' }), env)).status).toBe(404);
  });
});
