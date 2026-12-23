/**
 * The agent file for Microsoft 365 Copilot: /copilot/clinx-agent.zip.
 *
 * In plain words: a clinic's IT team adds this one file and Copilot can then look things up on ClinX. It is
 * six small files in a zip, as Microsoft asks for: who made it (manifest.json), how it should answer
 * (declarativeAgent.json), the address it asks (ai-plugin.json), the lookups it may use there (mcp-tools.json)
 * and two icons. They stand in src/copilot-agent and go in as they are, so the same files give the same zip,
 * byte for byte. The lookups are written into the file, not read from the address each time, so an IT admin sees
 * all of them before saying yes; scripts/copilot-lookups.mjs writes that list. The id in manifest.json never
 * changes: it is how Microsoft 365 knows a newer file for the same agent. A change to any file needs a
 * higher "version" there.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cwd } from 'node:process';
import { storeZip } from '../scripts/cleaner-copy/engine/zip.js';

export const COPILOT_PATH = '/copilot/';
export const COPILOT_IT_PATH = '/copilot/it/';
export const COPILOT_NAME = 'ClinX in Copilot';
/** Where the file stands, and the name it is saved under. */
export const AGENT_PATH = '/copilot/clinx-agent.zip';
/** The connector's light address: five lookups, each with a short finished answer. The same as in ai-plugin.json. */
export const CLINIC_ADDRESS = 'https://clinx.org/mcp/clinic';

export const AGENT_FILES = ['manifest.json', 'declarativeAgent.json', 'ai-plugin.json', 'mcp-tools.json', 'color.png', 'outline.png'] as const;
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(join(cwd(), 'src', 'copilot-agent', name)));

export const agentZip = (): Uint8Array => storeZip(AGENT_FILES.map((name) => ({ name, data: read(name) })));
