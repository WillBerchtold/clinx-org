// Fails when a tracked file holds text about how the site is run behind the scenes: private folder
// paths, internal record numbers, people's roles in the team, or quotes of private messages. Everything
// in this repository is public, prose and data alike (JSON, CSV, review records, workflow comments), so
// every tracked text file is scanned. A use that is plainly fine (a pharmacy's owner, a page type called
// "hub") is either outside the patterns below or named in ALLOW, with the reason.
//
// Run: node scripts/check-public-text.mjs [--root <dir>] [--files a b c]
// The same file is in clinx-mcp; keep the two TERMS lists alike.

import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** What is not said in public, each with a pattern. */
export const TERMS = [
  { id: 'site-owner', re: /\b(?:the|site|site's|our) owner\b(?!\s+(?:of|and operator)\b)|\bowner's\b|\bOwner (?:standard|direction|rule|rulings?|decision|approval|choice)s?\b|\(owner,|\bowner approval\b/gi },
  // A numbered approvals line in any case ("Approvals lines 140 and 141"); the file's name in capitals only.
  { id: 'approvals-line', re: /\b[Aa][Pp][Pp][Rr][Oo][Vv][Aa][Ll][Ss]? [Ll][Ii][Nn][Ee][Ss]? \d|\bAPPROVALS\b/g },
  { id: 'hub', re: /\bthe hub's\b|\bhub's (?:instruction|request|note|independent|checker|call)|\bthe hub (?:decides|said|asked|chose)\b|\bhub-check(?:er)?\b/gi },
  { id: 'rulebook', re: /\brulebook\b/gi },
  // Model and product names, and version-like forms of them (company names such as Anthropic or xAI are fine).
  { id: 'model-name', re: /\b[Gg]rok\b|\b(?:Fable|Sonnet|Opus|Haiku|Muse)\b|\b(?:fable|sonnet|opus|haiku|muse)[\s-]?\d|\bclaude-(?:fable|sonnet|opus|haiku)\b|"(?:fable|sonnet|opus|haiku|muse)"/g },
  { id: 'claude-folder', re: /~\/\.claude\b|\.claude\/(?:projects|worktrees|skills)\b|memory folder/gi },
  { id: 'private-path', re: /owner's Mac|\/Users\/vvillb\b|-Users-vvillb\b|(?<![A-Za-z])vvillb\b|~\/AI Projects\b|\bAI Projects\/|\bclinx\/planning\/|\bDECISIONS-LOG\b/g },
  { id: 'session-id', re: /\blocal_[0-9a-f]{8}-[0-9a-f]{4}\b/g },
  { id: 'his-words', re: /\bhis (?:yes|call|words|rule|decision|approval)\b/gi },
];

/**
 * Plain, fine uses that a pattern would catch. Each names the file (a path, or a prefix ending in "/"),
 * the term ("*" for any), optionally the text on the line that is fine, and why.
 */
export const ALLOW = [
  // The check itself and its test describe the patterns.
  { path: 'scripts/check-public-text.mjs', term: '*', why: 'the patterns themselves' },
  { path: 'tests/public-text.test.ts', term: '*', why: 'the test of the patterns' },
  // A pharmacy's parent company, on the Whose pharmacies? page and its stylesheet.
  { path: 'src/pages/writing/whose-pharmacies/index.astro', term: 'site-owner', text: 'the owner names are in', why: "the pharmacies' parent companies" },
  { path: 'src/styles/whose-pharmacies.css', term: 'site-owner', text: 'the owner heads its names', why: "a pharmacy's parent company" },
  // State codes on the owner of a seized article or of a licensed facility, as printed.
  { path: 'src/data/wording/340b-wording.json', term: 'site-owner', text: 'The owner of the article or the owner\'s agent', why: 'the words of state laws and bills' },
  // The owner of a record, a pharmacy or a practice, in state laws and the plain words on them.
  { path: 'src/data/your-role/behavioral.json', term: 'site-owner', text: 'is the owner or custodian of client records', why: 'a state board’s rule on who keeps client records' },
  { path: 'src/data/your-role/rules-clinic.json', term: 'site-owner', text: 'tell the owner', why: 'the owner of the personal information a vendor holds, in state breach laws' },
  { path: 'src/data/your-role/rules-clinic.json', term: 'site-owner', text: 'owner or representative of the owner', why: 'the owner of a pharmacy, in a state licensing rule' },
  { path: 'src/data/your-role/rules-money.json', term: 'site-owner', text: 'the owner keeps that amount', why: 'the owner of a home, in a state debt law' },
  { path: 'src/data/your-role/rules-jobs.json', term: 'site-owner', text: 'need the owner’s written approval', why: 'the owner of a pharmacy, in a state rule' },
  { path: 'src/data/your-role/rules-jobs.json', term: 'site-owner', text: 'the owner or owners of the facility must also submit', why: 'the owner of a facility, in a state licensing law' },
  { path: 'src/data/your-role/rules-jobs.json', term: 'site-owner', text: 'unless the owner elects licensure', why: 'the owner of a practice, in a state licensing law' },
  // Two state Medicaid documents, quoted as printed.
  { path: 'src/data/health-centers/medicaid/medicaid-by-state.csv', term: 'site-owner', text: "the new owner will adopt the previous owner's Medicaid PPS encounter rate", why: "Florida's plan, on a health center that changes hands" },
  { path: 'src/data/health-centers/medicaid/medicaid-by-state.csv', term: 'rulebook', text: 'Pharmaceutical Services Program Rulebook', why: "the name of a set of Oregon's rules" },
  // Towns in Pennsylvania and Hawaii, in the Census Bureau's lists.
  { path: 'src/data/health-centers/picture/zip-areas.csv', term: 'model-name', text: ',Muse,Washington County,PA,', why: 'a town in Pennsylvania' },
  { path: 'src/data/health-centers/picture/towns.csv', term: 'model-name', text: 'Muse,-80', why: 'a town in Pennsylvania' },
  { path: 'src/data/health-centers/picture/towns.csv', term: 'model-name', text: 'Haiku-Pauwela,-156', why: 'a town in Hawaii' },
];

const TEXT = /\.(?:md|mdx|mjs|cjs|js|ts|mts|astro|css|html|json|jsonc|csv|tsv|txt|yml|yaml|toml|svg|xml|ics|sh|py)$|^[^.]+$/i;
const SKIP = new Set(['package-lock.json']);

function allowed(path, term, line) {
  return ALLOW.some((a) => (a.path.endsWith('/') ? path.startsWith(a.path) : path === a.path)
    && (a.term === '*' || a.term === term)
    && (!a.text || line.includes(a.text)));
}

/** Every hit in one file's text: { path, line, term, match }. */
export function scanText(path, text) {
  const hits = [];
  const terms = TERMS.filter((t) => { t.re.lastIndex = 0; const found = t.re.test(text); t.re.lastIndex = 0; return found; });
  if (!terms.length) return hits;
  text.split('\n').forEach((line, i) => {
    for (const t of terms) {
      for (const m of line.matchAll(t.re)) {
        if (!allowed(path, t.id, line)) hits.push({ path, line: i + 1, term: t.id, match: m[0] });
      }
    }
  });
  return hits;
}

function trackedFiles(root) {
  return execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }).split('\0').filter(Boolean);
}

export function scan(root, files = trackedFiles(root)) {
  const hits = [];
  for (const f of files) {
    if (SKIP.has(f) || !TEXT.test(f.split('/').pop())) continue;
    const full = join(root, f);
    let st;
    try { st = statSync(full); } catch { continue; }
    if (!st.isFile()) continue;
    hits.push(...scanText(f, readFileSync(full, 'utf8')));
  }
  return hits;
}

function main(argv) {
  const i = argv.indexOf('--root');
  const root = resolve(i >= 0 ? argv[i + 1] : fileURLToPath(new URL('..', import.meta.url)));
  const j = argv.indexOf('--files');
  const files = j >= 0 ? argv.slice(j + 1) : undefined;
  const hits = scan(root, files);
  for (const h of hits) console.log(`  ${h.path}:${h.line}  [${h.term}]  ${JSON.stringify(h.match)}`);
  console.log(`check-public-text: ${hits.length} ${hits.length === 1 ? 'line holds' : 'lines hold'} text that stays private${hits.length ? ' (see the top of scripts/check-public-text.mjs)' : ''}.`);
  return hits.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
