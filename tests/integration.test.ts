import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { analyzeDiff } from '../src/analyzer.js';
import { runCli } from '../src/cli.js';

const tempDirs: string[] = [];

function createTempGitRepo(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'difforder-e2e-'));
  tempDirs.push(dir);
  execFileSync('git', ['init', '-b', 'main'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@difforder.dev'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'Difforder Test'], { cwd: dir, stdio: 'ignore' });
  return dir;
}

function writeRepoFile(repoDir: string, relPath: string, content: string): void {
  const full = path.join(repoDir, relPath);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content, 'utf8');
}

function commitAll(repoDir: string, message: string): void {
  execFileSync('git', ['add', '-A'], { cwd: repoDir, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', message], { cwd: repoDir, stdio: 'ignore' });
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('end-to-end git repository analysis & CLI', () => {
  it('analyzes a real multi-file feature branch with tsconfig aliases, blast radius, and ordered git diff', () => {
    const repo = createTempGitRepo();

    // Base commit on main
    writeRepoFile(
      repo,
      'tsconfig.json',
      JSON.stringify({ compilerOptions: { baseUrl: '.', paths: { '@/*': ['src/*'] } } }, null, 2)
    );
    writeRepoFile(repo, 'src/types.ts', 'export interface CartItem { id: string; price: number; }\n');
    writeRepoFile(
      repo,
      'src/pricing.ts',
      'import type { CartItem } from "@/types";\nexport const sum = (items: CartItem[]) => items.reduce((a, b) => a + b.price, 0);\n'
    );
    writeRepoFile(
      repo,
      'src/components/CartView.tsx',
      'import { sum } from "@/pricing";\nexport const CartView = () => sum([]);\n'
    );
    writeRepoFile(
      repo,
      'src/pages/InvoicePage.tsx',
      'import { sum } from "@/pricing";\nexport const InvoicePage = () => sum([]);\n'
    );
    commitAll(repo, 'chore: initial base');

    // Feature branch touching types -> pricing -> CartView (leaving InvoicePage untouched in blast radius!)
    execFileSync('git', ['checkout', '-b', 'feat/discounts'], { cwd: repo, stdio: 'ignore' });
    writeRepoFile(
      repo,
      'src/types.ts',
      'export interface CartItem { id: string; price: number; discountPct?: number; }\n'
    );
    writeRepoFile(
      repo,
      'src/pricing.ts',
      'import type { CartItem } from "@/types";\nexport const sum = (items: CartItem[]) => items.reduce((a, b) => a + b.price * (1 - (b.discountPct ?? 0)), 0);\n'
    );
    writeRepoFile(
      repo,
      'src/components/CartView.tsx',
      'import { sum } from "@/pricing";\nexport const CartView = () => ({ total: sum([]) });\n'
    );
    writeRepoFile(
      repo,
      'tests/pricing.test.ts',
      'import { sum } from "@/pricing";\nconsole.log(sum([]));\n'
    );
    commitAll(repo, 'feat: add item discounts');

    const result = analyzeDiff({ cwd: repo, ref: 'main...HEAD' });

    expect(result.steps.map((s) => s.path)).toEqual([
      'src/types.ts',
      'src/pricing.ts',
      'src/components/CartView.tsx',
      'tests/pricing.test.ts'
    ]);
    expect(result.alphabeticalInversions).toBeGreaterThanOrEqual(2);
    expect(result.remainingInversions).toBe(0);
    expect(result.blastRadius.map((b) => b.path)).toEqual(['src/pages/InvoicePage.tsx']);

    // Verify CLI HTML generation writes a valid file
    const htmlOut = path.join(repo, 'tour.html');
    const exitCode = runCli(['main...HEAD', '--cwd', repo, '--html', htmlOut]);
    expect(exitCode).toBe(0);
    expect(existsSync(htmlOut)).toBe(true);
    const htmlContent = readFileSync(htmlOut, 'utf8');
    expect(htmlContent).toContain('src/types.ts');
    expect(htmlContent).toContain('src/pages/InvoicePage.tsx');

    // Verify `git diff -O <orderfile>` produces exact topological order
    const orderFile = path.join(repo, '.tmp-order');
    const orderCode = runCli(['main...HEAD', '--cwd', repo, '--orderfile', '-o', orderFile]);
    expect(orderCode).toBe(0);
    const gitOrdered = execFileSync(
      'git',
      ['diff', `-O${orderFile}`, '--name-only', 'main...HEAD'],
      { cwd: repo, encoding: 'utf8' }
    )
      .trim()
      .split(/\r?\n/);

    expect(gitOrdered).toEqual([
      'src/types.ts',
      'src/pricing.ts',
      'src/components/CartView.tsx',
      'tests/pricing.test.ts'
    ]);
  });

  it('exits with code 2 when --fail-on-cycles is set and a cycle exists', () => {
    const repo = createTempGitRepo();
    writeRepoFile(repo, 'README.md', '# repo\n');
    commitAll(repo, 'init');

    writeRepoFile(repo, 'src/a.ts', 'import { b } from "./b.js";\nexport const a = () => b;\n');
    writeRepoFile(repo, 'src/b.ts', 'import { a } from "./a.js";\nexport const b = () => a;\n');
    commitAll(repo, 'feat: add cycle');

    const outJson = path.join(repo, 'out.json');
    const code = runCli([
      'HEAD~1..HEAD',
      '--cwd',
      repo,
      '--format',
      'json',
      '-o',
      outJson,
      '--fail-on-cycles'
    ]);

    expect(code).toBe(2);
    const report = JSON.parse(readFileSync(outJson, 'utf8')) as { cycles: unknown[] };
    expect(report.cycles).toHaveLength(1);
  });

  it('executes built bin entrypoint cleanly with --version', () => {
    const binPath = path.resolve(process.cwd(), 'dist', 'bin.js');
    if (!existsSync(binPath)) return;
    const out = execFileSync(process.execPath, [binPath, '--version'], { encoding: 'utf8' }).trim();
    expect(out).toMatch(/^\d+\.\d+\.\d+/);
  });
});
