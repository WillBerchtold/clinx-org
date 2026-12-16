// Types for scripts/check-page-reviews.mjs, for the tests.
export const OWES_REVIEW_EXEMPTION: boolean;
export const START_PIN: string;
export const SHOT_KEYS: string[];
export const EXTRA_INPUTS: Record<string, string[]>;
export const FS_READS: Record<string, string[]>;
export const EXTRA_ROUTES: Record<string, string>;
export const EXTRA_ENDPOINTS: Record<string, string>;
export const LOOK_ONLY: RegExp;
export const SWEEP_BASE: string;
export const HISTORY_REWRITE: string;
export const REWRITE_PIN: string;
export function rewriteProblems(text: string | null, pin?: string): string[];
export function commitOf(commit: string): string;
export function asReviewed(path: string, digest: string): string;
export function builtAsReviewed(file: string, digest: string): string;
export function gitCommits(root: string): { show(commit: string, path: string): string | null; hashAt(commit: string, id: string, kind: string): string | null; contextAt(commit: string, id: string, kind: string): string | null; treeAt(commit: string): string | null; differs(a: string, b: string): boolean | null; landing(path: string): string | null; changedSince(commit: string): boolean; lastChange(path: string): string | null; memo<T>(key: string, fn: () => T): T; cachesFor(dir: string): [Record<string, string>, Map<string, string>]; done(): void };
export function gitAncestry(root: string, a: string, b: string): boolean | null;
export function buildDigest(dir: string): string;
export function provenanceProblems(root: string, commit: string, opts?: { sweepBase?: string; mainRef?: string; paths?: string[]; recordPath?: string | null; at?: string }): string[];
export const SHARED_UNIT: string;
export const SHARED_MIN: number;
export const SHARED_FLOOR: number;
export const SHARED_DIRS: RegExp[];
export const SHARED_FILES: string[];
export const ALWAYS_SHARED: RegExp[];
export function isShared(path: string): boolean;
export const SHARED_SAMPLES: string[];
export function sampleSlug(route: string): string;
export function sharedFiles(root: string): string[];
export function sharedInputs(root: string, versions?: Record<string, string>, shapes?: Map<string, string>): { files: string[]; dataFiles: string[]; packages: string[]; hash: string; textHash: string };
export function sharedCandidates(root: string): string[];
export function sharedUses(root: string): Map<string, number>;
export function sharedListProblems(uses: Map<string, number>, listed?: string[]): string[];
export const SWEEP_PIN: string;
export const SWEEP_BASELINE: string;
export const LAYOUT: RegExp[];
export function isLayoutFile(path: string): boolean;
export type SweepBaseline = {
  date?: string;
  source?: string;
  note: string;
  templates: Record<string, { hash: string; verdict: string; failed: string[]; inputs: string[]; packages: string[] }>;
  files: Record<string, { sha256: string; style?: string }>;
};
export function sweepBaseline(root: string, reviewsDir: string, meta?: { date?: string; source?: string }): SweepBaseline;
export function correctionProblems(
  record: unknown,
  ctx: { id: string; root: string; inputs: { files: string[]; packages: string[]; hash: string }; base: SweepBaseline | null; claimsOk: boolean; today?: string },
): string[];
export type Kind = 'template' | 'endpoint' | 'claims' | 'shared';
export const NO_REGRESSION_LABEL: string;
export function templateOfRoute(ids: string[], route: string): string | null;
export function noRegressionProblems(
  record: unknown,
  ctx: { kind: Kind; id: string; root: string; base: SweepBaseline | null; rubric: RubricItem[]; today?: string },
): { problems: string[]; owes: Record<string, string[]> };
export const CLAIMS: RegExp[];
export function isClaimsTemplate(id: string): boolean;
export const ATTACK_FAMILIES: string[];
export const ATTACK_ID: RegExp;
export function attackFile(id: string): string;
export const SUBSTITUTE_FAMILY: string;
export const SUBSTITUTE_MODELS: string[];
export const EMPTY_RUNS_NEEDED: number;
export const ATTACK_TIMEOUT: number;
export const RAW_ID: RegExp;
export function rawFile(id: string): string;
export const BRIEF_ID: RegExp;
export function substituteProblems(attack: Record<string, unknown>, opts?: { teamDir?: string | null; doer?: string[] }): string[];
export function claimsProblems(record: unknown, ctx: { id: string; hash: string; wasLive: boolean; field?: 'template' | 'shared'; teamDir?: string | null; today?: string }): string[];
export type RubricItem = { id: string; naAllowed: boolean; kind: Kind };
export function listTemplates(root: string): string[];
export function listEndpoints(root: string): string[];
export function isData(relPath: string): boolean;
export function shapeOf(value: unknown): string;
export function dataShape(absPath: string, cache?: Map<string, string>): string;
export function sourceOf(root: string, id: string): string | null;
export function templateInputs(root: string, id: string, versions?: Record<string, string>, shapes?: Map<string, string>, opts?: { split?: boolean }): { files: string[]; dataFiles: string[]; packages: string[]; hash: string; textHash: string };
export function hashTemplates(root: string): Map<string, string>;
export function hashEndpoints(root: string): Map<string, string>;
export function routeOf(id: string): string;
export function pagesByTemplate(ids: string[], dist: string): { pages: Map<string, { route: string; size: number; file: string }[]>; unmatched: string[] };
export function sampleOf(pages: { route: string; size: number; file: string }[]): string[];
export function readRubric(text: string): RubricItem[];
export function recordProblems(
  record: unknown,
  ctx: { id: string; hash: string; rubric: RubricItem[]; kind?: Kind; shotsHash?: string; shotsDir?: string | null; root?: string; sweepBase?: string; mainRef?: string; sharedPaths?: string[]; recordPath?: string | null; today?: string },
): string[];
export function recordPathOf(id: string, kind?: Kind): string;
export function checkReviews(opts: { root: string; reviewsDir: string; pin?: string; sweepPin?: string; sweepBase?: string; mainRef?: string; exemption?: boolean; today?: string; shotsDir?: string | null; teamDir?: string | null; dist?: string; datasetShape?: (files: Record<string, string>) => string[] }): {
  id: string;
  kind: Kind;
  state: 'pass' | 'owes' | 'block';
  problems: string[];
  /** Set when a page passed as a correction: its failed items, still owed, and "pass (correction; owes …)". */
  correction?: boolean;
  /** Set when the shared unit passed as "pass (shared; no regression vs sweep)"; its owes is then per template. */
  noRegression?: boolean;
  owes?: string[] | Record<string, string[]>;
  label?: string;
  /** Set when the record was carried forward across a change (see "Carry-forward"). */
  carried?: CarryOutput;
  /** A carried record or carried start (for its current hash) that this change adds or changes fails its checks: fails every run, --warn included. */
  carryFailed?: boolean;
}[];

export type CarryOutput = 'identical' | 'reworded' | 'display' | 'restyled';
export interface Hunk { file: string; old: string; new: string }
/** A linked file's sha256 printed on a page, changed from its sha256 in the base build to this build's. */
export type DerivedChecksum = { file: string; of: string; old: string; new: string };
export type Comparison = { output: 'identical' } | { output: 'reworded'; hunks: Hunk[] } | { output: 'display'; pattern: DisplayPattern; wraps: Wrap[] } | { output: 'full'; why: string };
/** Display-only changes: a declared output pattern (reviews/README.md, "Display-only changes"). */
export type DisplayPattern = 'link-wrap';
export const DISPLAY_PATTERNS: DisplayPattern[];
/** One link the link-wrap pattern added: its file, its form, and its text and href as written in the page. */
export interface Wrap { file: string; form: 'url'; text: string; href: string }
/** The whole-site comparison under a pattern, as a carry records it. */
export interface DisplaySite { pattern: DisplayPattern; files: number; changed: number; count: number; wraps: string; baseDigest: string; digest: string }
export function decodeHtml(s: string): string;
/** A page as text and tags under the strict grammar (reviews/README.md), each text marked where a link may be added; null outside it. */
export function displayTokens(s: string): Array<{ text: string; linkable: boolean } | { tag: string }> | null;
export const SERVING: string[];
export function servingFiles(root: string): string[];
export function servingSame(root: string, base: string): boolean | null;
export function displayListPathOf(wrapsSha: string): string;
export function linkWrapRuns(file: string, a: string, b: string, wraps: Wrap[]): string | null;
export function siteDisplay(baseDist: string, headDist: string, pattern: string): { ok: boolean; why?: string; wraps?: Wrap[]; files?: number; changed?: number };
export const CARRY_OUTPUTS: CarryOutput[];
export function unitOutputs(root: string, dist: string): Map<string, string[]>;
export function outputDigest(dist: string, files: string[] | undefined): string | null;
export interface DatasetStamp { version: string; commit: string }
export function datasetStamp(s: DatasetStamp): string;
export function stampOf(sourceText: string): DatasetStamp | null;
export function stampProblems(stamp: unknown, opts: { root: string; base: string; commits: { show: (commit: string, path: string) => string | null }; datasetShape?: (files: Record<string, string>) => string[] }): string[];
export function compareOutputs(baseDist: string, headDist: string, baseFiles: string[] | undefined, headFiles: string[] | undefined, opts?: { stamp?: { from: DatasetStamp; to: DatasetStamp } | null; pattern?: string | null }): Comparison & { hunks?: Hunk[]; wraps?: Wrap[]; pattern?: DisplayPattern; why?: string; stamp?: { from: DatasetStamp; to: DatasetStamp }; checksums?: DerivedChecksum[]; styles?: StyleRun[] };
/** A page whose only difference is its stylesheet tags in <head>: the tags before and after. */
export interface StyleRun { file: string; old: string[]; new: string[] }
export interface RenderView { elements: number; rules: string; styles: string; boxes: string; png: string; scroll: number }
/** The render comparison a carry records (carry.render): every page of the unit in every view, from both builds. */
export interface RenderComparison { mode: 'same' | 'layout'; views: string[]; sheets: string; pages: { file: string; views: { view: string; base: RenderView; head: RenderView }[] }[] }
export const RENDER_VIEWS: string[];
export const RENDER_MODES: string[];
export const RENDER_MAX_PAGES: number;
export function restyleRun(file: string, a: string, b: string): StyleRun | null;
export function renderProblems(render: unknown, mode: string): string[];
export function sheetsDigest(dist: string, files: string[]): string | null;
export function endpointOf(outputs: Map<string, string[]> | null, file: string): string | null;
export function checksumProblems(list: unknown, opts: { dist: string; outputs: Map<string, string[]> | null; files?: string[] | null }): string[];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function carryProblems(record: Record<string, any>, opts: { kind: Kind; unitKind?: Kind; hashKind?: string; id: string; hash: string; root: string; recordRel: string; dist?: string; outputs?: Map<string, string[]>; context?: string; commits: unknown; mode?: 'record' | 'start'; startHash?: string; mainRef?: string; reviewsDir?: string; datasetShape?: (files: Record<string, string>) => string[]; teamDir?: string | null; today?: string }): string[];
export function sharedOutputs(outputs: Map<string, string[]>, covered: string[]): string[];
export function sharedCodeHash(root: string, versions?: Record<string, string>, shapes?: Map<string, string>): string;
export function hunkHasFigure(hunk: Hunk): boolean;
export function hunkInFile(dist: string, hunk: Hunk): boolean;
export function carriedPart(record: unknown): string;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function carryOutcome(carry: Record<string, any>): string;
export interface CarryPlanEntry {
  kind: 'template' | 'endpoint' | 'shared';
  /** Set on the shared unit's claims entry (keyed on its text hash). */
  claims?: boolean;
  /** Set when the footer's dataset stamp changed from the dataset synced at base to the one synced now. */
  stamp?: { from: DatasetStamp; to: DatasetStamp };
  /** Set when a page's printed sha256 of a linked file changed to that file's sha256 in this build. */
  checksums?: DerivedChecksum[];
  id: string;
  from: string;
  hash: string;
  output: CarryOutput | 'full';
  why?: string;
  hunks?: Hunk[];
  pattern?: DisplayPattern;
  wraps?: Wrap[];
  site?: DisplaySite;
  styles?: StyleRun[];
  render?: RenderComparison;
  baseDigest?: string;
  digest?: string;
  context?: string;
  /** The shared unit: templates re-keyed by this change with their own review or reviewed hunks; their pages are left out. */
  covered?: string[];
  records: { kind: Kind; path: string; base: Record<string, unknown> | null }[];
  /** Records that did not pass at base while another did: they are not carried and need their own review. */
  owes?: Kind[];
  /** Set when the unit owes its review and gets a carried start at this path (under reviews/). */
  start?: string;
}
export function planCarry(opts: { root: string; reviewsDir?: string; base: string; baseDist: string; headDist: string; pattern?: string | null }): CarryPlanEntry[] & { display?: { pattern: string; ok: boolean; why?: string; site?: DisplaySite; wraps?: Wrap[] } };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function carriedRecord(entry: CarryPlanEntry, baseRecord: Record<string, any> | null, opts: { base: string; head: string }): Record<string, any> & { carry: Record<string, any> };
export function startCarryPathOf(id: string, kind?: 'template' | 'endpoint'): string;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function carriedStart(entry: CarryPlanEntry, opts: { base: string; head: string; builder: { agent: string | null } }): Record<string, any> & { carry: Record<string, any> };
export const datasetShapeProblems: (files: Record<string, string>) => string[];
export const PLAIN_LABEL: string;
export const PLAIN_SHOT_KEYS: string[];
export const PLAIN_SHARED_SAMPLES: string[];
export const PLAIN_ITEMS: string[];
export function plainSourceOk(source: string, root: string): boolean;
export const plainLinkLine: (file: string, line: string) => boolean;
export function owedClaimsRows(reviewsDir: string): string[];
