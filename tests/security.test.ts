import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { matchGlob } from '../src/config.js';
import { createRepoFileReader, validateGitRef } from '../src/git.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('security hardening', () => {
  it('rejects git refs that start with "-" or contain control characters (option injection)', () => {
    expect(() => validateGitRef('--output=/tmp/pwn')).toThrow(/Unsafe git ref/);
    expect(() => validateGitRef('-p')).toThrow(/Unsafe git ref/);
    expect(() => validateGitRef('main\n--ext-diff')).toThrow(/Unsafe git ref/);
    expect(validateGitRef('main...HEAD')).toBe('main...HEAD');
  });

  it('prevents reading files outside repoRoot via path traversal', () => {
    const parent = mkdtempSync(path.join(os.tmpdir(), 'difforder-sec-'));
    tempDirs.push(parent);
    const repoDir = path.join(parent, 'repo');
    mkdirSync(repoDir);
    const secretFile = path.join(parent, 'secret.txt');
    writeFileSync(secretFile, 'TOP_SECRET', 'utf8');

    const reader = createRepoFileReader(repoDir);
    expect(reader('../secret.txt')).toBeNull();
    expect(reader(secretFile)).toBeNull();
    const external = path.join(parent, 'external');
    mkdirSync(external);
    writeFileSync(path.join(external, 'outside.txt'), 'outside');
    symlinkSync(external, path.join(repoDir, 'linked'), process.platform === 'win32' ? 'junction' : 'dir');
    expect(reader('linked/outside.txt')).toBeNull();
  });

  it('matches nested directory wildcards and single-segment patterns', () => {
    expect(matchGlob('a/b.ts', 'a/**/b.ts')).toBe(true);
    expect(matchGlob('a/notb.ts', 'a/**/b.ts')).toBe(false);
    expect(matchGlob('x.ts', '**/?.ts')).toBe(true);
    expect(matchGlob('a/b/c.ts', 'a/*.ts')).toBe(false);
    expect(matchGlob('a/b/c.ts', 'a/**/*.ts')).toBe(true);
    expect(matchGlob('a/b/c.ts', '**/a/**/b/?*.ts')).toBe(true);
  });

  it('handles pathological repeated ** globs in linear time without ReDoS', () => {
    const evilGlob = `${'**/'.repeat(40)}target.ts`;
    const longNonMatch = `${'a/'.repeat(60)}other.js`;
    const start = performance.now();
    expect(matchGlob(longNonMatch, evilGlob)).toBe(false);
    expect(performance.now() - start).toBeLessThan(50);
  });
});
