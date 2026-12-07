import { describe, expect, it } from 'vitest';
import worker from '../worker/index';
import { GIVE_ONCE_URL, GIVE_PAGE, handleGive } from '../worker/give';

const pictures = import.meta.glob('../public/brand/share/support.png', { query: '?inline', import: 'default', eager: true }) as Record<string, string>;
const env = {} as Parameters<typeof worker.fetch>[1];

describe('clinx.org/give', () => {
  it('answers /give and /give/ with the small page, and nothing else', async () => {
    for (const path of ['/give', '/give/']) {
      const res = await worker.fetch(new Request(`https://clinx.org${path}`), env);
      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
      expect(await res.text()).toBe(GIVE_PAGE);
    }
    for (const path of ['/give/x', '/giveaway', '/Give']) expect((await worker.fetch(new Request(`https://clinx.org${path}`), env)).status).toBe(404);
  });

  it('sends a visitor to the sponsors page, where the card payment is, with a link if the browser does not follow', () => {
    expect(GIVE_ONCE_URL).toMatch(/^https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+$/);
    expect(GIVE_PAGE).toContain('<meta http-equiv="refresh" content="0; url=/sponsors/" />');
    expect(GIVE_PAGE).toContain('<a href="/sponsors/">Support ClinX</a>');
    expect(GIVE_PAGE).not.toContain(GIVE_ONCE_URL);
    expect(GIVE_PAGE).not.toMatch(/<script|<style|style=/i);
  });

  it("shows ClinX's own card when the link is shared, and is never listed by a search engine", () => {
    expect(GIVE_PAGE).toContain('<meta property="og:title" content="Keep open 340B data free for clinics" />');
    expect(GIVE_PAGE).toContain('<meta property="og:image" content="https://clinx.org/brand/share/support.png" />');
    expect(GIVE_PAGE).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(GIVE_PAGE).toContain('<meta name="robots" content="noindex, nofollow" />');
    const url = pictures['../public/brand/share/support.png'];
    expect(url).toBeDefined();
    const bytes = Uint8Array.from(atob(url!.slice(url!.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    const word = (at: number) => ((bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!) >>> 0;
    expect([word(16), word(20)]).toEqual([1200, 630]);
    expect(bytes.length).toBeLessThan(120 * 1024);
  });

  it('answers HEAD with no body and refuses a post', async () => {
    const head = handleGive(new Request('https://clinx.org/give', { method: 'HEAD' }));
    expect(head.status).toBe(200);
    expect(await head.text()).toBe('');
    const post = handleGive(new Request('https://clinx.org/give', { method: 'POST', body: 'x' }));
    expect(post.status).toBe(405);
    expect(post.headers.get('Allow')).toBe('GET, HEAD');
  });

  it('keeps the page locked down: no scripts, no frames, no outside requests', () => {
    const res = handleGive(new Request('https://clinx.org/give'));
    expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });
});
