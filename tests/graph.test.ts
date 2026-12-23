import { describe, expect, it } from 'vitest';
import { analyzeChangedFiles } from '../src/analyzer.js';
import { findStronglyConnectedComponents } from '../src/graph.js';
import type { ChangedFileInput } from '../src/types.js';

function makeChanged(path: string, additions = 20, deletions = 5): ChangedFileInput {
  return {
    path,
    status: 'M',
    additions,
    deletions,
    binary: false
  };
}

describe('topological sort, cycles, and blast radius', () => {
  it('processes a chain of 10,000 files ending in a cycle without consuming the call stack', () => {
    const nodes = Array.from({ length: 10000 }, (_, i) => String(i).padStart(5, '0'));
    const adjacency = new Map(nodes.map((node, i) => [node, [nodes[i + 1] ?? nodes[9998]!]]));
    const groups = findStronglyConnectedComponents(nodes, adjacency);
    expect(groups).toHaveLength(9999);
    expect(groups[0]).toEqual(['09998', '09999']);
    expect(groups.at(-1)).toEqual(['00000']);
  });

  it('preserves all shortest causes downstream and honors depth zero', () => {
    const files: Record<string, string> = {
      'a.ts': 'export const a = 1;',
      'b.ts': 'export const b = 2;',
      'both.ts': 'import "./a"; import "./b";',
      'end.ts': 'import "./both";'
    };
    const run = (maxBlastRadiusDepth: number) => analyzeChangedFiles({
      repoRoot: '/repo', refSpec: 'test', allFiles: new Set(Object.keys(files)),
      changedFiles: [makeChanged('a.ts'), makeChanged('b.ts')],
      readFile: (file) => files[file] ?? null, maxBlastRadiusDepth
    });
    expect(run(0).blastRadius).toEqual([]);
    expect(run(1).blastRadius.map((b) => b.path)).toEqual(['both.ts']);
    expect(run(2).blastRadius[1]?.directDepsChanged).toEqual(['a.ts', 'b.ts']);
  });

  it('orders a multi-layer chain strictly bottom-up and eliminates alphabetical inversions', () => {
    // Alphabetical order would be: App.tsx -> checkout.service.ts -> pricing.ts -> types.ts (completely backwards!)
    const files: Record<string, string> = {
      'src/App.tsx': `import { runCheckout } from './checkout.service.js';\nexport function App() { return runCheckout(); }`,
      'src/checkout.service.ts': `import { calcTotal } from './pricing.js';\nexport function runCheckout() { return calcTotal(); }`,
      'src/pricing.ts': `import type { LineItem } from './types.js';\nexport function calcTotal(items: LineItem[] = []) { return items.length; }`,
      'src/types.ts': `export interface LineItem { sku: string; cents: number; }`,
      'tests/checkout.test.ts': `import { runCheckout } from '../src/checkout.service.js';\nrunCheckout();`,
      'package-lock.json': `{}`
    };

    const changed = Object.keys(files).map((p) => makeChanged(p));

    const result = analyzeChangedFiles({
      repoRoot: '/repo',
      refSpec: 'main...HEAD',
      changedFiles: changed,
      allFiles: new Set(Object.keys(files)),
      readFile: (p) => files[p] ?? null
    });

    const order = result.steps.map((s) => s.path);

    expect(order).toEqual([
      'src/types.ts',
      'src/pricing.ts',
      'src/checkout.service.ts',
      'src/App.tsx',
      'tests/checkout.test.ts',
      'package-lock.json'
    ]);

    expect(result.alphabeticalInversions).toBeGreaterThanOrEqual(3);
    expect(result.remainingInversions).toBe(0);
    expect(result.cycles).toHaveLength(0);
    expect(result.generatedFiles).toBe(1);
    expect(result.reviewableFiles).toBe(5);
  });

  it('detects circular dependencies via Tarjan SCC and groups them without losing surrounding order', () => {
    const files: Record<string, string> = {
      'src/types.ts': `export type NodeId = string;`,
      'src/alpha.ts': `import type { NodeId } from './types.js';\nimport { beta } from './beta.js';\nexport function alpha(id: NodeId) { return beta(id); }`,
      'src/beta.ts': `import { alpha } from './alpha.js';\nexport function beta(id: string) { return alpha(id); }`,
      'src/entry.ts': `import { alpha } from './alpha.js';\nexport const out = alpha('1');`
    };

    const result = analyzeChangedFiles({
      repoRoot: '/repo',
      refSpec: 'HEAD~1',
      changedFiles: Object.keys(files).map((p) => makeChanged(p)),
      allFiles: new Set(Object.keys(files)),
      readFile: (p) => files[p] ?? null
    });

    expect(result.cycles).toHaveLength(1);
    expect(result.cycles[0]!.files).toEqual(['src/alpha.ts', 'src/beta.ts']);

    const order = result.steps.map((s) => s.path);
    // types.ts MUST be first, entry.ts MUST be last, alpha & beta grouped consecutively in the middle
    expect(order[0]).toBe('src/types.ts');
    expect(order[order.length - 1]).toBe('src/entry.ts');
    expect(order.slice(1, 3).sort()).toEqual(['src/alpha.ts', 'src/beta.ts']);

    const alphaStep = result.steps.find((s) => s.path === 'src/alpha.ts')!;
    const betaStep = result.steps.find((s) => s.path === 'src/beta.ts')!;
    expect(alphaStep.cycleId).toBe(1);
    expect(betaStep.cycleId).toBe(1);
  });

  it('computes direct (1-hop) and transitive (2-hop) untouched blast radius accurately', () => {
    const files: Record<string, string> = {
      'src/auth.ts': `export function verifyJwt() { return true; }`,
      'src/middleware.ts': `import { verifyJwt } from './auth.js';\nexport const mw = () => verifyJwt();`,
      'src/routes/billing.ts': `import { mw } from '../middleware.js';\nexport const route = mw;`,
      'src/routes/profile.ts': `import { verifyJwt } from '../auth.js';\nexport const profile = verifyJwt;`,
      'src/unrelated.ts': `export const x = 42;`
    };

    // Only src/auth.ts changed
    const result = analyzeChangedFiles({
      repoRoot: '/repo',
      refSpec: 'HEAD~1',
      changedFiles: [makeChanged('src/auth.ts')],
      allFiles: new Set(Object.keys(files)),
      readFile: (p) => files[p] ?? null,
      maxBlastRadiusDepth: 2
    });

    expect(result.blastRadius.map((b) => [b.path, b.distance])).toEqual([
      ['src/middleware.ts', 1],
      ['src/routes/profile.ts', 1],
      ['src/routes/billing.ts', 2]
    ]);
    expect(result.highImpactFiles).toEqual(['src/auth.ts']);
  });

  it('preserves strict 1..N numbering across review phases even with cross-layer imports', () => {
    // Unusual case: core module imports a service module
    const files: Record<string, string> = {
      'src/services/env.ts': `export const API_URL = 'https://example.com';`,
      'src/core/fetcher.ts': `import { API_URL } from '../services/env.js';\nexport const fetchApi = () => API_URL;`
    };

    const result = analyzeChangedFiles({
      repoRoot: '/repo',
      refSpec: 'HEAD~1',
      changedFiles: Object.keys(files).map((p) => makeChanged(p)),
      allFiles: new Set(Object.keys(files)),
      readFile: (p) => files[p] ?? null
    });

    const flattenedFromPhases = result.phases.flatMap((p) => p.steps.map((s) => s.index));
    expect(flattenedFromPhases).toEqual([1, 2]);
    expect(result.steps.map((s) => s.path)).toEqual([
      'src/services/env.ts',
      'src/core/fetcher.ts'
    ]);
  });
});
