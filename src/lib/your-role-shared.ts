/** What the role pages and the patient pages ask for from this site once a job, a health center or a state is picked. Each is a script file, so a page carries only what it shows. */
import type { Center, Rules, StateFigures } from '../scripts/your-role-results';
import type { ZipRow } from './your-role-zips';
import type { Tone } from './your-role-map';
import type { RuleSets } from './patient-rule-sets';

/** Raise it when the shape of a file below changes, so a page already open never reads the new shape. */
export const ROLE_VERSION = 1;
export const centersAddress = (st: string): string => `/data/your-role/centers/${st}.js`;
export const zipsAddress = (st: string): string => `/data/your-role/zips/${st}.js`;
export const MAPS_ADDRESS = '/data/your-role/maps.js';
export const rulesAddress = (st: string): string => `/data/patients/state-rules/${st}.js`;

export interface CentersFile { v: number; centers: Center[]; state: StateFigures; rules: Rules }
export interface ZipsFile { v: number; zips: Record<string, ZipRow[]> }
/** One job's map: what it asks, its key, and each state's shade and answer. A state with no page for the job is not a link. */
export interface JobFile { title: string; phrase: string; q: string; key: [Tone, string][]; at: Record<string, [tone: Tone, say: string, open: 0 | 1]> }
export interface MapsFile { v: number; names: Record<string, string>; jobs: Record<string, JobFile> }
export interface RulesFile { v: number; name: string; sets: RuleSets }

/** A file of this site, or an error when it is of another shape. */
export async function load<T extends { v: number }>(address: string): Promise<T> {
  const file = ((await import(/* @vite-ignore */ address)) as { default: T }).default;
  if (file.v !== ROLE_VERSION) throw new Error('Unknown version');
  return file;
}
