/**
 * The agent file for Microsoft 365 Copilot: it opens, holds the six files Microsoft asks for, and keeps to the
 * limits of Microsoft's published formats (app manifest 1.31, declarative agent v1.9, plugin v2.4), written out here.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AGENT_FILES, AGENT_PATH, CLINIC_ADDRESS, agentZip } from '../../src/lib/copilot-agent';
import { handle } from '../../worker/mcp/core.js';
import { ASSISTANTS_ADDRESS } from '../../src/lib/assistant-tools';
import { NAV, foot } from '../../src/lib/nav';
import { SECTION_ROWS } from '../../src/lib/search-index';
import { readZip, unpack } from '../../src/scripts/cleaner-copy/engine/zip.js';

const bytes = agentZip();
const parts = readZip(bytes);
const file = async (name: string): Promise<Uint8Array> => new Uint8Array(await unpack(parts.find((p: { name: string }) => p.name === name)!));
const json = async (name: string): Promise<any> => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await file(name)));
const read = (path: string): string => readFileSync(path, 'utf8');

/** Width, height and color type (2 plain color, 6 color with see-through) from a PNG's first block. */
const png = (b: Uint8Array): number[] => {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  expect(v.getUint32(0)).toBe(0x89504e47);
  return [v.getUint32(16), v.getUint32(20), b[25]!];
};

describe('the agent file', () => {
  it('opens, and holds the six files at its top and nothing else', () => {
    expect(parts.map((p: { name: string }) => p.name)).toEqual([...AGENT_FILES]);
  });

  it('is the same, byte for byte, each time it is made', () => {
    const print = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');
    expect(print(agentZip())).toBe(print(bytes));
  });

  it('has a manifest within the limits, and links that are pages of this site', async () => {
    const m = await json('manifest.json');
    expect(m.manifestVersion).toBe('1.31');
    expect(m.$schema).toContain('/v1.31/');
    expect(m.version).toMatch(/^\d+\.\d+\.\d+$/);
    // The id is how Microsoft 365 knows a newer file for the same agent, so it is written here and never changes.
    expect(m.id).toBe('29f6a55e-2bcc-4475-a44e-15b0fc035947');
    expect(m.developer.name.length).toBeLessThanOrEqual(32);
    expect(m.name.short.length).toBeLessThanOrEqual(30);
    expect(m.name.full.length).toBeLessThanOrEqual(100);
    expect(m.description.short.length).toBeLessThanOrEqual(80);
    expect(m.description.full.length).toBeLessThanOrEqual(4000);
    expect(m.accentColor).toMatch(/^#[0-9a-f]{6}$/i);
    expect(m.icons).toEqual({ color: 'color.png', outline: 'outline.png' });
    expect(m.copilotAgents.declarativeAgents).toEqual([{ id: 'clinx', file: 'declarativeAgent.json' }]);
    expect(m.developer).toMatchObject({ websiteUrl: 'https://clinx.org/copilot/it/', privacyUrl: 'https://clinx.org/privacy/', termsOfUseUrl: 'https://clinx.org/terms/' });
  });

  it('asks for no access to the reader’s files, mail or chats', async () => {
    const m = await json('manifest.json'), a = await json('declarativeAgent.json');
    for (const key of ['permissions', 'authorization', 'webApplicationInfo', 'devicePermissions', 'bots', 'validDomains']) expect(m, key).not.toHaveProperty(key);
    expect(a).not.toHaveProperty('capabilities');
  });

  it('has instructions within the limits that name the five lookups, with a question to start each', async () => {
    const a = await json('declarativeAgent.json');
    expect(a.version).toBe('v1.9');
    expect(a.name.length).toBeLessThanOrEqual(100);
    expect(a.description.length).toBeLessThanOrEqual(1000);
    expect(a.instructions.length).toBeLessThanOrEqual(8000);
    expect(JSON.stringify(a)).not.toMatch(/\[\[|\]\]/);
    const named = [...a.instructions.matchAll(/^- ([a-z_0-9]+):/gm)].map((m: RegExpMatchArray) => m[1]);
    expect(named).toEqual(['rebate_cash', 'poverty_level', 'health_center_picture', 'when_a_law_is_broken', 'medicare_health_center_rate']);
    expect(a.conversation_starters).toHaveLength(5);
    for (const s of a.conversation_starters) expect(s.title && s.text).toBeTruthy();
    expect(a.actions).toEqual([{ id: 'clinxLookups', file: 'ai-plugin.json' }]);
  });

  it('asks the light address, with no sign-in, for every lookup it offers', async () => {
    const p = await json('ai-plugin.json');
    expect(p.schema_version).toBe('v2.4');
    expect(p.name_for_human.length).toBeLessThanOrEqual(20);
    expect(p.namespace).toMatch(/^[A-Za-z0-9]+$/);
    expect(p.description_for_human.length).toBeLessThanOrEqual(100);
    expect(p.description_for_model.length).toBeLessThanOrEqual(2048);
    const names = (await json('mcp-tools.json')).tools.map((tool: { name: string }) => tool.name);
    expect(names).toHaveLength(5);
    expect(p.functions).toEqual(names.map((name: string) => ({ name })));
    expect(p.runtimes).toEqual([{ type: 'RemoteMCPServer', auth: { type: 'None' }, spec: { url: CLINIC_ADDRESS, mcp_tool_description: { file: 'mcp-tools.json' } }, run_for_functions: names }]);
    expect(CLINIC_ADDRESS).toBe(`${ASSISTANTS_ADDRESS}/clinic`);
  });

  it('carries the same lookups the address gives, each marked as one that only reads', async () => {
    const { tools } = await json('mcp-tools.json');
    const reply = (await handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, async () => ({}), 'clinic')) as { result: { tools: unknown[] } };
    // Not the same? Run node scripts/copilot-lookups.mjs, then raise "version" in src/copilot-agent/manifest.json.
    expect(tools).toEqual(JSON.parse(JSON.stringify(reply.result.tools)));
    for (const tool of tools) {
      expect(tool.name).toMatch(/^[A-Za-z0-9_]+$/);
      expect(tool.description && tool.inputSchema, tool.name).toBeTruthy();
      expect(tool.annotations, tool.name).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    }
  });

  it('has a color icon of 192 by 192 and a see-through outline of 32 by 32', async () => {
    expect(png(await file('color.png')).slice(0, 2)).toEqual([192, 192]);
    expect(png(await file('outline.png'))).toEqual([32, 32, 6]);
  });
});

describe('being found', () => {
  it('has a line in the menu under AI in Healthcare and two in the search, and none in the footer', () => {
    const group = NAV.find((item) => item.label === 'AI in Healthcare')!;
    expect('items' in group && group.items.find((i) => i.href === '/copilot/')).toMatchObject({ label: 'ClinX in Copilot' });
    expect(SECTION_ROWS.map((r) => r.href)).toEqual(expect.arrayContaining(['/copilot/', '/copilot/it/']));
    expect(JSON.stringify(foot())).not.toContain('/copilot/');
  });

  it('is sent as a file to save, under the name the page gives', () => {
    expect(read('public/_headers')).toContain(`${AGENT_PATH}\n  Content-Type: application/zip\n  Content-Disposition: attachment; filename="clinx-agent.zip"`);
    expect(read('src/pages/copilot/it/index.astro')).toContain('<strong>clinx-agent.zip</strong>');
  });

  it('is linked from the two pages with the button and the page for AI assistants, and named in llms.txt', () => {
    expect(read('src/scripts/rebate-cash/main.ts')).toContain("'/copilot/'");
    expect(read('src/pages/health-centers/picture/[key].astro')).toContain('/copilot/');
    expect(read('src/pages/data/assistants/index.astro')).toContain('COPILOT_PATH');
    for (const address of ['https://clinx.org/copilot/)', 'https://clinx.org/copilot/it/)', CLINIC_ADDRESS]) expect(read('public/llms.txt')).toContain(address);
  });
});
