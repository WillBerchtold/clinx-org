import { describe, expect, it } from 'vitest';
import { lawsLinkProblems, parseTree, savedTextLinks } from '../scripts/laws-links.mjs';

const BASE = 'https://github.com/WillBerchtold/clinx-340b/blob';
const link = (ref: string, path: string) => `<a href="${BASE}/${ref}/${path}">Saved copy</a>`;
const TREE = parseTree('# files\ntag v1.2.0\ncommit abc\nsources/laws/ri/a.txt\nsources/laws/ri/a.more.txt\nsources/laws/ma/b.txt\n');
const LAWS = [
  { source_text: 'sources/laws/ri/a.txt', more_text: 'sources/laws/ri/a.more.txt' },
  { source_text: 'sources/laws/ma/b.txt', more_text: '' },
];
const good = () => [
  { name: '/laws/ri/', html: link('v1.2.0', 'sources/laws/ri/a.txt') + link('v1.2.0', 'sources/laws/ri/a.more.txt') },
  { name: '/laws/ma/', html: link('v1.2.0', 'sources/laws/ma/b.txt') },
];
const run = (pages: { name: string; html: string }[], over: Partial<{ version: string; commit: string }> = {}) =>
  lawsLinkProblems({ pages, laws: LAWS, version: over.version ?? '1.2.0', commit: over.commit ?? 'abc', tree: TREE });

/** The site's copy of the dataset and the list of its saved texts at its tag. */
function site() {
  const raw = (glob: Record<string, string>) => Object.values(glob)[0]!;
  const source = JSON.parse(raw(import.meta.glob('../src/data/dataset/SOURCE.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>));
  const laws = JSON.parse(raw(import.meta.glob('../src/data/dataset/340b-state-laws.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)).laws;
  const tree = parseTree(raw(import.meta.glob('../scripts/dataset-saved-texts.txt', { query: '?raw', import: 'default', eager: true }) as Record<string, string>));
  return { source, laws: laws as { source_text: string; more_text: string }[], tree };
}

describe('laws pages: links to the saved texts', () => {
  it('lists the saved texts at the tag and commit the site pins, and every saved text in the laws table is among them', () => {
    const { source, laws, tree } = site();
    expect(tree.tag).toBe(`v${source.dataset_version}`);
    expect(tree.commit).toBe(source.dataset_commit);
    const named = laws.flatMap((law) => [law.source_text, law.more_text].filter(Boolean));
    expect(named.length).toBeGreaterThan(0);
    expect(new Set(named).size).toBe(named.length);
    for (const path of named) expect(tree.paths.has(path), path).toBe(true);
  });

  it('reads the links and the tree file', () => {
    expect(savedTextLinks(link('v1.2.0', 'sources/laws/ri/a.txt') + '<a href="https://example.org/x">x</a>')).toEqual([{ ref: 'v1.2.0', path: 'sources/laws/ri/a.txt' }]);
    expect(TREE.tag).toBe('v1.2.0');
    expect(TREE.commit).toBe('abc');
    expect([...TREE.paths]).toEqual(['sources/laws/ri/a.txt', 'sources/laws/ri/a.more.txt', 'sources/laws/ma/b.txt']);
  });

  it('passes when every link is at the tag, in the tree, and the links are the table\'s saved texts', () => {
    expect(run(good())).toEqual([]);
  });

  it('fails a link at another tag', () => {
    const pages = good();
    pages[1]!.html = link('v1.1.0', 'sources/laws/ma/b.txt');
    expect(run(pages)).toEqual(['/laws/ma/: sources/laws/ma/b.txt is linked at v1.1.0, not v1.2.0']);
  });

  it('fails a link to a file that is not in the dataset at the tag', () => {
    const pages = good();
    pages[1]!.html += link('v1.2.0', 'sources/laws/ma/c.txt');
    expect(run(pages)).toEqual([
      '/laws/ma/: sources/laws/ma/c.txt is not in the dataset at v1.2.0',
      'a laws page links sources/laws/ma/c.txt, which no row of the laws table names',
    ]);
  });

  it('fails a saved text the table names that no page links', () => {
    expect(run(good().slice(0, 1))).toEqual(['no laws page links sources/laws/ma/b.txt, a saved text in the laws table']);
  });

  it('lets a page link the saved copies that the passages on who can act stand in, if they are in the dataset at the tag', () => {
    const passage = 'sources/laws/ma/code/9.txt';
    const laws = [LAWS[0]!, { ...LAWS[1]!, who_can_act: { sue_text: `${passage} | sources/laws/ma/b.txt`, penalty_text: '' } }];
    const pages = good();
    pages[1]!.html += link('v1.2.0', passage);
    const tree = parseTree(`tag v1.2.0\ncommit abc\n${[...TREE.paths, passage].join('\n')}\n`);
    expect(lawsLinkProblems({ pages, laws, version: '1.2.0', commit: 'abc', tree })).toEqual([]);
    expect(lawsLinkProblems({ pages, laws, version: '1.2.0', commit: 'abc', tree: TREE })).toEqual([`/laws/ma/: ${passage} is not in the dataset at v1.2.0`]);
  });

  it('fails a laws table that names one saved text twice', () => {
    const laws = [...LAWS, { source_text: 'sources/laws/ma/b.txt', more_text: '' }];
    expect(lawsLinkProblems({ pages: good(), laws, version: '1.2.0', commit: 'abc', tree: TREE })).toEqual(['the laws table names 4 saved texts but only 3 different files']);
  });

  it('fails a tree file listed for another tag or commit', () => {
    expect(run(good(), { version: '1.3.0' })).toContain('the tree file is for v1.2.0, the site\'s dataset is v1.3.0: list the files again');
    expect(run(good(), { commit: 'def' })).toEqual(['the tree file\'s commit abc is not the dataset commit def']);
  });
});
