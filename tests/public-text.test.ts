import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { scan, scanText } from '../scripts/check-public-text.mjs';

const terms = (path: string, text: string): string[] => scanText(path, text).map((h) => h.term);

describe('check-public-text', () => {
  it('finds process text in prose and in data files alike', () => {
    expect(terms('docs/a.md', 'The wording was approved by the owner on 12 November.')).toEqual(['site-owner']);
    expect(terms('src/data/x.csv', 'MA,method,"Read from the owner\'s saved copy."')).toEqual(['site-owner']);
    expect(terms('reviews/x.json', '{"note": "at the hub\'s request (approvals line 145)"}')).toEqual(['approvals-line', 'hub']);
    expect(terms('a.md', 'Approved under Approvals lines 140 and 141; APPROVALS LINE 9.')).toEqual(['approvals-line', 'approvals-line']);
    expect(terms('a.md', 'Three approvals were needed.')).toEqual([]);
    expect(terms('a.md', 'See ~/.claude/projects/x/memory/a.md on the Mac at /Users/vvillb/AI Projects/clinx/')).toEqual(['claude-folder', 'private-path', 'private-path']);
    expect(terms('a.md', 'An attack by Grok, after his yes.')).toEqual(['model-name', 'his-words']);
    expect(terms('reviews/x.json', '{"family": "grok", "model": "opus", "agent": "checker (Sonnet)"}')).toEqual(['model-name', 'model-name', 'model-name']);
    expect(terms('a.md', 'grok-4 heavy, opus 5, claude-haiku-4-5, Fable and Muse')).toEqual(['model-name', 'model-name', 'model-name', 'model-name', 'model-name']);
    expect(terms('a.md', 'session local_18c54e3d-6b27-4479-a001-fb5955a74541')).toEqual(['session-id']);
    expect(terms('a.md', 'the RULEBOOK says')).toEqual(['rulebook']);
  });

  it('leaves plain uses alone', () => {
    expect(terms('a.md', 'A hub page, the hub cards, "family": "xai", owner names, owner_type, VVillBerchtold, a magnum opus.')).toEqual([]);
    expect(terms('a.md', 'being an owner and operator of housing; the owner of the pharmacy')).toEqual([]);
  });

  it('honours the allow-list only for the named file and text', () => {
    expect(terms('src/styles/whose-pharmacies.css', '/* the owner heads its names */')).toEqual([]);
    expect(terms('src/styles/other.css', '/* the owner heads its names */')).toEqual(['site-owner']);
  });

  it('passes on this repository', () => {
    expect(scan(fileURLToPath(new URL('..', import.meta.url).href))).toEqual([]);
  }, 60_000);
});
