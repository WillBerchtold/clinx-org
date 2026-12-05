import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * The record step pushes a commit made on the revision the run started from.
 * A commit that lands on the branch during the run has to be taken in first,
 * or the push is rejected and the tables the checks passed are left unrecorded.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(root, 'scripts/refresh/record-push.sh');
const dirs: string[] = [];

const git = (cwd: string, args: string[]): string =>
  execFileSync(
    'git',
    ['-C', cwd, '-c', 'user.name=Record Test', '-c', 'user.email=record-test@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  ).toString();

function setup(): { origin: string; local: string; other: string } {
  const dir = mkdtempSync(join(tmpdir(), 'record-push-'));
  dirs.push(dir);
  const origin = join(dir, 'origin.git');
  const local = join(dir, 'local');
  const other = join(dir, 'other');
  git(dir, ['init', '--bare', '-b', 'main', origin]);
  git(dir, ['clone', origin, local]);
  git(local, ['commit', '--allow-empty', '-m', 'start']);
  git(local, ['push', '-u', 'origin', 'main']);
  git(dir, ['clone', origin, other]);
  return { origin, local, other };
}

function run(local: string): string {
  return execFileSync(
    'sh',
    ['-c', 'cd "$1" && GITHUB_REF_NAME=main && export GITHUB_REF_NAME && sh "$2"', 'record-push', local, script],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  ).toString();
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('the record step push', () => {
  it('does not force the push', () => {
    const text = readFileSync(script, 'utf8');
    expect(text).not.toContain('--force');
    expect(text).not.toMatch(/\bgit push\b[^\n]*\s-f\b/);
  });

  it('replays its commit on top of a commit that landed during the run', () => {
    const { origin, local, other } = setup();
    writeFileSync(join(other, 'remote.txt'), 'landed during the run\n');
    git(other, ['add', 'remote.txt']);
    git(other, ['commit', '-m', 'landed during the run']);
    git(other, ['push', 'origin', 'main']);
    writeFileSync(join(local, 'recorded.txt'), 'the checked tables\n');
    git(local, ['add', 'recorded.txt']);
    git(local, ['commit', '-m', 'record the checked tables']);
    run(local);
    const tip = git(origin, ['rev-parse', 'main']).trim();
    expect(git(origin, ['log', '-1', '--format=%s', tip]).trim()).toBe('record the checked tables');
    expect(git(origin, ['log', '-1', '--format=%s', 'main~1']).trim()).toBe('landed during the run');
    expect(git(origin, ['show', 'main:recorded.txt'])).toBe('the checked tables\n');
    expect(git(origin, ['show', 'main:remote.txt'])).toBe('landed during the run\n');
  });

  it('does not push when the step made no commit', () => {
    const { origin, local, other } = setup();
    writeFileSync(join(other, 'remote.txt'), 'only the other commit\n');
    git(other, ['add', 'remote.txt']);
    git(other, ['commit', '-m', 'landed during the run']);
    git(other, ['push', 'origin', 'main']);
    const before = git(origin, ['rev-parse', 'main']).trim();
    run(local);
    expect(git(origin, ['rev-parse', 'main']).trim()).toBe(before);
  });

  it('stops when the two commits change the same lines, and leaves the branch as it was', () => {
    const { origin, local, other } = setup();
    writeFileSync(join(other, 'same.txt'), 'remote\n');
    git(other, ['add', 'same.txt']);
    git(other, ['commit', '-m', 'landed during the run']);
    git(other, ['push', 'origin', 'main']);
    writeFileSync(join(local, 'same.txt'), 'local\n');
    git(local, ['add', 'same.txt']);
    git(local, ['commit', '-m', 'record the checked tables']);
    const before = git(origin, ['rev-parse', 'main']).trim();
    expect(() => run(local)).toThrow();
    expect(git(origin, ['rev-parse', 'main']).trim()).toBe(before);
    expect(git(origin, ['show', 'main:same.txt'])).toBe('remote\n');
  });
});
