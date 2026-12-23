import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { analyzeChangedFiles, analyzeDiff } from '../src/analyzer.js';
import { runCli } from '../src/cli.js';
import { matchGlob } from '../src/config.js';
import { formatHtml, formatMarkdown, formatTerminal } from '../src/formatters/index.js';
import { jvmResolver } from '../src/resolvers/jvm.js';
import { phpResolver } from '../src/resolvers/php.js';
import { rubyResolver } from '../src/resolvers/ruby.js';
import { sfcResolver } from '../src/resolvers/sfc.js';
import type { ChangedFileInput, ResolverContext } from '../src/types.js';

const tempDirs: string[] = [];

function createTempRepo(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'difforder-v02-'));
  tempDirs.push(dir);
  execFileSync('git', ['init', '-b', 'main'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@difforder.dev'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'Difforder Test'], { cwd: dir, stdio: 'ignore' });
  return dir;
}

function writeFile(dir: string, rel: string, content: string): void {
  const abs = path.join(dir, rel);
  mkdirSync(path.dirname(abs), { recursive: true });
  writeFileSync(abs, content, 'utf8');
}

function commit(dir: string, msg: string): void {
  execFileSync('git', ['add', '-A'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', msg], { cwd: dir, stdio: 'ignore' });
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('v0.2.0 language resolvers (Vue, Svelte, Java/Kotlin, Ruby, PHP)', () => {
  it('extracts and resolves <script> imports from Vue and Svelte SFCs', () => {
    const vueSrc = `<template><button>{{ label }}</button></template>
<script setup lang="ts">
import { formatPrice } from '../utils/price';
import type { Product } from '../types';
export const label = formatPrice(10);
</script>`;
    const parsed = sfcResolver.parse(vueSrc, 'src/components/BuyButton.vue');
    expect(parsed.language).toBe('vue');
    expect(parsed.imports.map((i) => i.specifier)).toEqual(['../utils/price', '../types']);

    const ctx: ResolverContext = {
      repoRoot: '/repo',
      allFiles: new Set(['src/utils/price.ts', 'src/types.ts', 'src/components/BuyButton.vue']),
      readFile: () => ''
    };
    expect(sfcResolver.resolve('../utils/price', 'src/components/BuyButton.vue', ctx)).toEqual([
      'src/utils/price.ts'
    ]);
  });

  it('resolves Java/Kotlin package imports, Ruby require_relative, and PHP PSR-4 namespaces', () => {
    const javaCtx: ResolverContext = {
      repoRoot: '/repo',
      allFiles: new Set(['src/com/acme/Order.java', 'src/com/acme/Service.java']),
      readFile: () => '',
      jvmPackageMap: new Map([['com.acme', ['src/com/acme/Order.java', 'src/com/acme/Service.java']]])
    };
    const javaParsed = jvmResolver.parse(
      'package com.acme;\nimport com.acme.Order;\npublic class Service {}',
      'src/com/acme/Service.java'
    );
    expect(javaParsed.exports).toEqual(['Service']);
    expect(jvmResolver.resolve('com.acme.Order', 'src/com/acme/Service.java', javaCtx)).toEqual([
      'src/com/acme/Order.java'
    ]);

    const rbParsed = rubyResolver.parse(
      'require_relative "./money"\nclass Checkout\nend',
      'lib/checkout.rb'
    );
    expect(rbParsed.exports).toEqual(['Checkout']);
    const rbCtx: ResolverContext = {
      repoRoot: '/repo',
      allFiles: new Set(['lib/money.rb', 'lib/checkout.rb']),
      readFile: () => ''
    };
    expect(rubyResolver.resolve('rel:./money', 'lib/checkout.rb', rbCtx)).toEqual(['lib/money.rb']);

    const phpParsed = phpResolver.parse(
      '<?php\nnamespace App\\Http;\nuse App\\Models\\Invoice;\nclass BillingController {}',
      'app/Http/BillingController.php'
    );
    expect(phpParsed.exports).toEqual(['BillingController']);
    const phpCtx: ResolverContext = {
      repoRoot: '/repo',
      allFiles: new Set(['app/Models/Invoice.php', 'app/Http/BillingController.php']),
      readFile: () => '',
      phpPsr4Map: new Map([['App\\', 'app/']])
    };
    expect(
      phpResolver.resolve('App\\Models\\Invoice', 'app/Http/BillingController.php', phpCtx)
    ).toEqual(['app/Models/Invoice.php']);
  });
});

describe('.difforder.json config & glob matching', () => {
  it('matches globs accurately and respects ignore/prioritize config rules', () => {
    expect(matchGlob('src/generated/api.ts', '**/generated/**')).toBe(true);
    expect(matchGlob('docs/RFC.md', 'docs/*.md')).toBe(true);
    expect(matchGlob('src/a/b.ts', 'src/*.ts')).toBe(false);

    const files: Record<string, string> = {
      '.difforder.json': JSON.stringify({
        ignore: ['src/noise/**'],
        prioritize: ['docs/RFC.md']
      }),
      'docs/RFC.md': '# Architecture RFC',
      'src/core.ts': 'export const core = 1;',
      'src/noise/skip.ts': 'export const noise = 0;'
    };

    const result = analyzeChangedFiles({
      repoRoot: '/repo',
      refSpec: 'main...HEAD',
      changedFiles: [
        { path: 'docs/RFC.md', status: 'M', additions: 5, deletions: 0, binary: false },
        { path: 'src/core.ts', status: 'M', additions: 5, deletions: 0, binary: false },
        { path: 'src/noise/skip.ts', status: 'A', additions: 20, deletions: 0, binary: false }
      ],
      allFiles: new Set(Object.keys(files)),
      readFile: (p) => files[p] ?? null
    });

    expect(result.ignoredFilesCount).toBe(1);
    expect(result.steps.map((s) => s.path)).toEqual(['docs/RFC.md', 'src/core.ts']);
  });
});

describe('breaking export removal detection & CLI gating (real git)', () => {
  it('detects removed exports referenced by untouched files and fails with exit code 3 under --fail-on-breaking', () => {
    const repo = createTempRepo();
    writeFile(
      repo,
      'src/money.ts',
      'export function formatMoney(n: number) { return String(n); }\nexport function roundCents(n: number) { return Math.round(n); }\n'
    );
    writeFile(
      repo,
      'src/invoice.ts',
      'import { formatMoney } from "./money.js";\nexport const render = () => formatMoney(100);\n'
    );
    commit(repo, 'init');

    execFileSync('git', ['checkout', '-b', 'feat/rename-money'], { cwd: repo, stdio: 'ignore' });
    // Remove formatMoney without updating untouched src/invoice.ts!
    writeFile(
      repo,
      'src/money.ts',
      'export function formatCurrency(n: number) { return String(n); }\nexport function roundCents(n: number) { return Math.round(n); }\n'
    );
    commit(repo, 'refactor: rename formatMoney to formatCurrency');

    const result = analyzeDiff({ cwd: repo, ref: 'main...HEAD' });
    expect(result.breakingExports).toHaveLength(1);
    expect(result.breakingExports[0]!.file).toBe('src/money.ts');
    expect(result.breakingExports[0]!.removedExports).toEqual(['formatMoney']);
    expect(result.breakingExports[0]!.referencedByUntouched).toEqual([
      { file: 'src/invoice.ts', symbols: ['formatMoney'] }
    ]);

    expect(formatTerminal(result, { color: false })).toContain('BREAKING EXPORT REMOVALS');
    expect(formatMarkdown(result)).toContain('Potential Breaking Export Removal');
    expect(formatHtml(result)).toContain('renderSplitDiff');

    const code = runCli(['main...HEAD', '--cwd', repo, '--format', 'json', '-o', path.join(repo, 'r.json'), '--fail-on-breaking']);
    expect(code).toBe(3);
  });
});

describe('scale & performance benchmark (200-file repo, 40-file PR)', () => {
  it('analyzes a 200-file repository and 40-file layered PR in under 250ms with zero inversions', () => {
    const files: Record<string, string> = {};
    const changed: ChangedFileInput[] = [];

    // 4 layers x 50 files = 200 files with real cross-layer imports
    for (let i = 0; i < 50; i++) {
      const tPath = `src/types/model_${i}.ts`;
      const cPath = `src/core/calc_${i}.ts`;
      const sPath = `src/services/svc_${i}.ts`;
      const uPath = `src/components/View_${i}.tsx`;

      files[tPath] = `export interface Model${i} { id: number; }\n`;
      files[cPath] = `import type { Model${i} } from '../types/model_${i}.js';\nexport function calc${i}(m: Model${i}) { return m.id; }\n`;
      files[sPath] = `import { calc${i} } from '../core/calc_${i}.js';\nexport function run${i}() { return calc${i}({ id: ${i} }); }\n`;
      files[uPath] = `import { run${i} } from '../services/svc_${i}.js';\nexport const View${i} = () => run${i}();\n`;

      if (i < 10) {
        // 10 x 4 = 40 changed files across all 4 layers
        for (const p of [uPath, sPath, cPath, tPath]) {
          changed.push({ path: p, status: 'M', additions: 12, deletions: 4, binary: false });
        }
      }
    }

    const start = performance.now();
    const result = analyzeChangedFiles({
      repoRoot: '/bench',
      refSpec: 'main...HEAD',
      changedFiles: changed,
      allFiles: new Set(Object.keys(files)),
      readFile: (p) => files[p] ?? null
    });
    const elapsedMs = performance.now() - start;

    expect(result.totalFiles).toBe(40);
    expect(result.alphabeticalInversions).toBeGreaterThan(15);
    expect(result.remainingInversions).toBe(0);
    expect(elapsedMs).toBeLessThan(250);
  });
});
