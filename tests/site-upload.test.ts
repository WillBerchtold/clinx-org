// The scheduled publishes hand the built site from one job to the next as an upload. Without
// include-hidden-files the upload drops dist/.well-known/, and /.well-known/security.txt and
// /.well-known/mcp-registry-auth go missing from the live site.
import { describe, expect, it } from 'vitest';
import refreshYml from '../.github/workflows/refresh.yml?raw';
import billsRefreshYml from '../.github/workflows/bills-refresh.yml?raw';

/** The `with:` block of the step that keeps the built site (the upload named site). */
function siteUpload(yml: string): string {
  const steps = yml.split(/\n(?=\s*- (?:name|uses):)/);
  const found = steps.filter((s) => /upload-artifact@/.test(s) && /\n\s*name: site\s*\n/.test(s));
  expect(found, 'one upload step named site').toHaveLength(1);
  return found[0]!;
}

describe('the built site handed to publishing', () => {
  for (const [name, yml] of [['refresh.yml', refreshYml], ['bills-refresh.yml', billsRefreshYml]] as const) {
    it(`${name} keeps the dot folder in the upload`, () => {
      const step = siteUpload(yml);
      expect(step).toMatch(/\n\s*path: \|\n\s*dist\/\n/);
      expect(step).toMatch(/\n\s*include-hidden-files: true\s*(\n|$)/);
    });
    it(`${name} sets include-hidden-files at that upload only`, () => {
      expect(yml.match(/include-hidden-files:/g) ?? []).toHaveLength(1);
    });
  }
});
