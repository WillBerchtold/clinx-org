#!/usr/bin/env node
// Usage: node scripts/copilot-lookups.mjs
//
// Writes the list of lookups the Copilot agent file carries: src/copilot-agent/mcp-tools.json, and their names
// in ai-plugin.json. In plain words: the agent's lookups are written into the file an IT admin uploads, so the
// admin sees all of them before saying yes and none can be added later without a new file. The list is the one
// the light address gives (/mcp/clinic). Run this after a change to that list, and raise "version" in
// src/copilot-agent/manifest.json; tests/copilot/agent.test.ts fails until both are done.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../worker/mcp/core.js';

const FOLDER = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'copilot-agent');
const write = (name, value) => writeFileSync(join(FOLDER, name), `${JSON.stringify(value, null, 2)}\n`);

const { result } = await handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, async () => ({}), 'clinic');
write('mcp-tools.json', { tools: result.tools });

const plugin = JSON.parse(readFileSync(join(FOLDER, 'ai-plugin.json'), 'utf8'));
const names = result.tools.map((tool) => tool.name);
plugin.functions = names.map((name) => ({ name }));
plugin.runtimes[0].spec.mcp_tool_description = { file: 'mcp-tools.json' };
plugin.runtimes[0].run_for_functions = names;
write('ai-plugin.json', plugin);
console.log(`copilot-lookups: ${names.length} lookups written: ${names.join(', ')}`);
