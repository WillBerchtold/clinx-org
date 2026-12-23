// The links from the laws pages to each law's saved text, checked against the dataset the site was built from.
// Pure functions, no Node imports, so tests/laws-links.test.ts can call them; scripts/check-laws-links.mjs
// reads the built pages and the files and runs them.

const LINK = /href="https:\/\/github\.com\/WillBerchtold\/clinx-340b\/blob\/([^/"]+)\/(sources\/[^"]+)"/g;

/** Every saved-text link in one page's HTML, as { ref, path }. */
export function savedTextLinks(html) {
  return [...html.matchAll(LINK)].map((m) => ({ ref: m[1], path: m[2] }));
}

/** The tree file: its tag, its commit and the set of paths it lists. */
export function parseTree(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n').filter((l) => l && !l.startsWith('#'));
  const tag = lines.find((l) => l.startsWith('tag '))?.slice(4) ?? '';
  const commit = lines.find((l) => l.startsWith('commit '))?.slice(7) ?? '';
  return { tag, commit, paths: new Set(lines.filter((l) => !l.startsWith('tag ') && !l.startsWith('commit '))) };
}

/**
 * What is wrong with the laws pages' saved-text links, as sentences; an empty list when nothing is.
 * pages: { name, html }[]; laws: the dataset's law rows (source_text, more_text, who_can_act); version: SOURCE.json's
 * dataset_version; commit: its dataset_commit; tree: parseTree() of scripts/dataset-saved-texts.txt.
 */
export function lawsLinkProblems({ pages, laws, version, commit, tree }) {
  const problems = [];
  const tag = `v${version}`;
  if (tree.tag !== tag) problems.push(`the tree file is for ${tree.tag || 'no tag'}, the site's dataset is ${tag}: list the files again`);
  if (tree.commit !== commit) problems.push(`the tree file's commit ${tree.commit || '(none)'} is not the dataset commit ${commit}`);
  const named = laws.flatMap((law) => [law.source_text, law.more_text].filter(Boolean));
  const expected = new Set(named);
  if (expected.size !== named.length) problems.push(`the laws table names ${named.length} saved texts but only ${expected.size} different files`);
  // The passages on who can act when a law is broken stand in saved copies of their own; a page may link them.
  const passages = new Set(laws.flatMap((law) => [law.who_can_act?.sue_text, law.who_can_act?.penalty_text].flatMap((cell) => (cell ? cell.split(' | ') : []))));
  const linked = new Set();
  for (const page of pages) {
    for (const link of savedTextLinks(page.html)) {
      linked.add(link.path);
      if (link.ref !== tag) problems.push(`${page.name}: ${link.path} is linked at ${link.ref}, not ${tag}`);
      if (!tree.paths.has(link.path)) problems.push(`${page.name}: ${link.path} is not in the dataset at ${tree.tag}`);
    }
  }
  for (const path of expected) if (!linked.has(path)) problems.push(`no laws page links ${path}, a saved text in the laws table`);
  for (const path of linked) if (!expected.has(path) && !passages.has(path)) problems.push(`a laws page links ${path}, which no row of the laws table names`);
  if (expected.size === 0) problems.push('the laws table names no saved text');
  return problems;
}
