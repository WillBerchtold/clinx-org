import type { Asked, Door } from './index.js';

export declare const NOT_A_REQUEST: Readonly<Asked>;
export declare function describeRequest(message: unknown, reply: unknown, door?: Door): Asked;
