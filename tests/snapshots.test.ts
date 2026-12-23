import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { analyzeDiff } from '../src/analyzer.js';
import { jsImportedNames } from '../src/resolvers/js-ts.js';

const roots: string[] = [];
function fixture() {
  const cwd = mkdtempSync(path.join(os.tmpdir(), 'difforder-tree-'));
  roots.push(cwd);
  const git = (...args: string[]) => execFileSync('git', args, { cwd, stdio: 'ignore', windowsHide: true });
  const write = (file: string, source: string) => writeFileSync(path.join(cwd, file), source + '\n');
  const commit = () => {
    git('add', '-A');
    git('commit', '-m', 'snapshot');
  };
  git('init', '-b', 'main');
  git('config', 'user.name', 'Local Test');
  git('config', 'user.email', 'test@example.org');
  write('módulo útil.ts', 'export const price = 1;\nexport const cents = 100;');
  write('consumer.ts', 'import { price as total } from "./módulo útil";\nexport const value = total;');
  write('other.ts', 'import { cents } from "./módulo útil";\n// price\nexport const label = "price";');
  commit();
  return { cwd, git, write, commit };
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('Git snapshots', () => {
  it('resolves a historical range independently of checkout, config, comments and aliases', () => {
    const { cwd, git, write, commit } = fixture();
    write('módulo útil.ts', 'export const cents = 100;');
    commit();
    git('checkout', '-b', 'other');
    git('rm', 'consumer.ts');
    write('.difforder.json', '{"ignore":["*.ts"]}');
    commit();
    const result = analyzeDiff({ cwd, ref: 'main~1..main', includeDiffText: true, maxBlastRadiusDepth: 0 });
    expect(result.blastRadius).toEqual([]);
    expect(result.steps[0]?.diffText).toContain('-export const price');
    expect(result.breakingExports[0]?.referencedByUntouched).toEqual([
      { file: 'consumer.ts', symbols: ['price'] }
    ]);
  });

  it('keeps dependencies on deleted files and respects the index', () => {
    const { cwd, git, write } = fixture();
    git('rm', 'módulo útil.ts');
    write('módulo útil.ts', 'export const price = 3;');
    write('.difforder.json', '{"ignore":["*.ts"]}');
    const result = analyzeDiff({ cwd, staged: true });
    expect(result.steps[0]?.status).toBe('D');
    expect(result.blastRadius.map((b) => b.path)).toEqual(['consumer.ts', 'other.ts']);
    expect(result.breakingExports[0]?.referencedByUntouched).toHaveLength(2);
  });

  it('retains both paths in a renamed patch and reports consumers of the old path', () => {
    const { cwd, git, write, commit } = fixture();
    git('mv', 'módulo útil.ts', 'new.ts');
    write('other.ts', 'import { cents } from "./new";');
    commit();
    const result = analyzeDiff({ cwd, ref: 'HEAD~1...HEAD', includeDiffText: true });
    expect(result.steps.find((s) => s.status === 'R')?.diffText).toContain('rename to new.ts');
    expect(result.steps.find((s) => s.path === 'other.ts')?.diffText).toContain('from "./new"');
    expect(result.breakingExports[0]?.referencedByUntouched.map((r) => r.file)).toEqual(['consumer.ts']);
    expect(result.breakingExports[0]?.referencedByChanged).toEqual([]);
  });

  it('handles LF-terminated untracked files and keeps patches aligned', () => {
    const { cwd, write } = fixture();
    write('new file.ts', 'export const a = 1;');
    const result = analyzeDiff({ cwd, includeUntracked: true, includeDiffText: true });
    expect(result.steps[0]?.additions).toBe(1);
    expect(result.steps[0]?.diffText).toMatch(/\+export const a = 1;$/);
  });
});

it('finds exported names on the correct module in aliases, reexports, namespaces and require', () => {
  const source = [
    'import abc, { type Kind as K, value as val } from "./items";',
    'import * as items from "./items"; items.foo(); items["bar"]();',
    'import { unrelated } from "./other";',
    'export { original as alias } from "./items";',
    'const { count: n } = require("./items");',
    '// items.unrelated();'
  ].join('\n');
  expect([...jsImportedNames(source, './items')].sort()).toEqual(
    ['Kind', 'bar', 'count', 'default', 'foo', 'original', 'value']
  );
});
