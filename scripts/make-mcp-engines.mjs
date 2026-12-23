// Writes the arithmetic of two tools' pages as plain JavaScript for the server that answers assistants.
// Usage: node scripts/make-mcp-engines.mjs <path-to-the-server-folder>
//
// In plain words: Rebate Cash and Sliding Fee work their answers out in the browser, from the files under
// src/scripts/. The server at clinx.org/mcp gives the same answers, and it is plain JavaScript. So its copies are
// made here from the pages' own files, with the types taken off and nothing else changed, and are never written by
// hand. tests/mcp-engines.test.ts makes them again and compares.
//
// After a change to one of the files below: run this, commit in the server's folder, then run scripts/sync-mcp.mjs.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Which of the server's files is made from which of the site's. */
export const ENGINES = {
  'rebate-cash-engine.js': 'src/scripts/rebate-cash/engine.ts',
  'rebate-cash-words.js': 'src/scripts/rebate-cash/words.ts',
  'rebate-cash-link.js': 'src/scripts/rebate-cash/link.ts',
  'sliding-fee-engine.js': 'src/scripts/sliding-fee/engine.ts',
  'sliding-fee-clinic.js': 'src/scripts/sliding-fee/clinic.ts',
  'sliding-fee-words.js': 'src/scripts/sliding-fee/words.ts',
};

/** One file as plain JavaScript. */
export function makeEngine(name) {
  const source = ENGINES[name];
  if (!source) throw new Error(`${name} is not one of the files made here`);
  const text = readFileSync(join(root, source), 'utf8');
  const { outputText, diagnostics } = ts.transpileModule(text, {
    fileName: source,
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, newLine: ts.NewLineKind.LineFeed, removeComments: false, verbatimModuleSyntax: true },
  });
  if (diagnostics?.length) throw new Error(`${source}: ${ts.flattenDiagnosticMessageText(diagnostics[0].messageText, ' ')}`);
  const folder = dirname(source);
  const body = outputText.replace(/(from\s+['"])(\.[^'"]+)(['"])/g, (_, before, path, after) => {
    const wanted = `${join(folder, path)}.ts`;
    const made = Object.keys(ENGINES).find((key) => ENGINES[key] === wanted);
    if (!made) throw new Error(`${source} imports ${path}, which is not made here`);
    return `${before}./${made}${after}`;
  });
  return `// Made from ${source} of the site (clinx-org) by its scripts/make-mcp-engines.mjs. Do not edit it here.\n${body}`;
}

function main() {
  const to = process.argv[2] && resolve(process.argv[2]);
  if (!to || !existsSync(join(to, 'src', 'core.js'))) {
    console.error('make-mcp-engines: give the path to the server folder, the one with src/core.js in it');
    process.exit(1);
  }
  for (const name of Object.keys(ENGINES)) writeFileSync(join(to, 'src', name), makeEngine(name));
  console.log(`make-mcp-engines: wrote ${Object.keys(ENGINES).length} files into ${join(to, 'src')}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
