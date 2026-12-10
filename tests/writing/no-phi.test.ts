import { describe, expect, it } from 'vitest';
import page from '../../src/pages/writing/no-phi/index.astro?raw';
import { ARTICLE_PUBLISHED, ARTICLE_TITLE, REPOSITORIES } from '../../src/lib/site';
import { NEEDED_COLUMNS } from '../../src/scripts/no-phi/totals';
import { generateLines } from '../../src/scripts/no-phi/sample';

// The article describes the demo beside it, so these checks hold its counts to the demo's code and
// keep the sentences that say where the design stops.
// The article is written in its page file. Its text is what the page draws between the head and the
// side panel, with the tags taken out.
const template = page.slice(page.indexOf('</KHead>'), page.indexOf('<KSideNav'));
const plain = (source: string): string =>
  source
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const article = plain(template);
const words = article.match(/[A-Za-z0-9'’-]+/g) ?? [];

describe('The article "Reading a sensitive file without receiving it"', () => {
  it('carries the title the Writing page shows, and a day it went public', () => {
    expect(page).toContain('title={ARTICLE_TITLE}');
    expect(ARTICLE_TITLE).toBe('Reading a sensitive file without receiving it');
    expect(ARTICLE_PUBLISHED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('has its parts in order, ending with the demo', () => {
    const drawn = [...template.matchAll(/<KSection id="([^"]+)"/g)].map((m) => m[1]);
    const labels = new Map([...page.matchAll(/\{ id: '([^']+)', label: '([^']+)' \}/g)].map((m) => [m[1], m[2]]));
    expect(drawn.map((id) => labels.get(id))).toEqual([
      'The page does the work on your computer',
      'Only five columns are used',
      'The browser stops the page from opening connections',
      'How to check it yourself',
      'Where this stops helping',
      'Try it',
    ]);
    expect(page).toContain("const demo = '/writing/no-phi/demo/'");
  });

  it('counts the columns as the demo has them', () => {
    const header = generateLines(1).next().value as string;
    expect(header.split(',')).toHaveLength(13);
    expect(NEEDED_COLUMNS).toHaveLength(5);
    expect(article).toContain("The demo's sample file has thirteen columns");
    expect(article).toContain('The code that keeps the totals receives five: fill date, payer type, amount paid, acquisition cost and dispensing fee.');
    expect(article).toContain('The other eight are read with the row and dropped before that code runs');
  });

  it('says what the connection rule covers, and what it does not', () => {
    expect(template).toContain("<code>connect-src 'none'</code>");
    expect(article).toContain("refuse the requests the page's code makes itself, such as fetch, XMLHttpRequest, WebSocket and sendBeacon");
    expect(article).toContain('It does not stop a redirect of the whole tab or a WebRTC connection');
    expect(article).toContain("Everything that runs is four files for the totals plus the site's four layout scripts, and all of them are public.");
  });

  it('links the public code where it says the code is public', () => {
    expect(REPOSITORIES.site).toMatch(/^https:\/\/github\.com\//);
    expect(template).toContain('<a href={`${REPOSITORIES.site}/tree/main/src/scripts/no-phi`}>The source code is public</a> for anyone who wants to read it.');
  });

  it('keeps the limits of the design, and leaves the decision with the organization', () => {
    for (const said of [
      'This approach does not protect a computer that is already compromised.',
      'Code could, for example, redirect the whole tab to another website with data attached to the address.',
      'A site can change.',
      'Totals are not automatically safe.',
      'a total for that drug and month describes those three people',
      "Whether a tool like this meets a privacy law, a contract or your organization's policy is a decision for whoever is responsible for that at your organization.",
    ]) {
      expect(article, said).toContain(said);
    }
  });

  it('takes about as long to read as its page says', () => {
    const minutes = Number(page.match(/(\d+) minute read/)?.[1]);
    expect(Math.abs(words.length / 230 - minutes)).toBeLessThan(1);
  });
});
