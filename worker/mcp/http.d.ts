import type { Asked, Door, Tables } from './index.js';

/**
 * Answer one web request. `origins` is 'any' for a public host and 'local' on a person's own
 * computer. `door` is the address it came to: 'full' for /mcp, 'clinic' for /mcp/clinic. `counted`, when given, is handed a description of each request by kind.
 */
export declare function respond(request: Request, options: { tables: Tables; origins?: 'any' | 'local'; counted?: (asked: Asked) => void; door?: Door }): Promise<Response>;
