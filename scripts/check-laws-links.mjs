// Every link from a laws page to a law's saved text points at the dataset's tag, the links are exactly the
// saved texts the laws table names, and each one is a file in the dataset at that tag. The files at the tag
// are listed in scripts/dataset-saved-texts.txt, so no connection is made.
//
// Usage: node scripts/check-laws-links.mjs [dist-folder]. Runs with `npm run check:dist`, after the build.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lawsLinkProblems, parseTree, savedTextLinks } from './laws-links.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(process.argv[2] ?? join(root, 'dist'));
const lawsDir = join(dist, 'laws');
if (!existsSync(lawsDir)) {
  console.error(`check-laws-links: ${lawsDir} does not exist. Run: npm run build`);
  process.exit(1);
}
const pages = readdirSync(lawsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(lawsDir, d.name, 'index.html')))
  .map((d) => ({ name: `/laws/${d.name}/`, html: readFileSync(join(lawsDir, d.name, 'index.html'), 'utf8') }));
const source = JSON.parse(readFileSync(join(root, 'src/data/dataset/SOURCE.json'), 'utf8'));
const { laws } = JSON.parse(readFileSync(join(root, 'src/data/dataset/340b-state-laws.json'), 'utf8'));
const tree = parseTree(readFileSync(join(root, 'scripts/dataset-saved-texts.txt'), 'utf8'));
const problems = lawsLinkProblems({ pages, laws, version: source.dataset_version, commit: source.dataset_commit, tree });
if (problems.length) {
  for (const p of problems) console.error(`check-laws-links: ${p}`);
  process.exit(1);
}
const count = new Set(pages.flatMap((p) => savedTextLinks(p.html).map((l) => l.path))).size;
console.log(`check-laws-links: ${pages.length} laws pages link ${count} saved texts, all at v${source.dataset_version} and all in the dataset there.`);
