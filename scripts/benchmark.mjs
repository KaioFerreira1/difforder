// End-to-end Git benchmark. Use fast-import to avoid timing filesystem
// checkout or creating thousands of files in a user's working tree.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { analyzeDiff } from '../dist/index.js';

function commit(branch, prefix, count, revision) {
  const lines = [
    'commit refs/heads/' + branch,
    'committer Benchmark <benchmark@example.org> ' + (1715000000 + revision) + ' +0000',
    'data 6', 'sample'
  ];
  for (let n = 0; n < count; n++) {
    const previous = n % 4 ? `import "./mod${n - 1}.js";\n` : '';
    const body = previous + `export const v${n} = ${revision}; // ${prefix}\n`;
    lines.push(`M 100644 inline src/mod${n}.ts`, 'data ' + Buffer.byteLength(body), body);
  }
  return lines.join('\n') + '\n\n';
}

for (const size of [200, 1000, 5000, 10000]) {
  const cwd = mkdtempSync(path.join(os.tmpdir(), 'difforder-bench-'));
  const git = (args, input) => execFileSync('git', args, { cwd, input, windowsHide: true, stdio: ['pipe','pipe','pipe'] });
  try {
    git(['init', '-b', 'main']);
    git(['fast-import', '--quiet'], commit('main', size, size, 1) + commit('main', size, 40, 2));
    // The index is intentionally empty. Only the two committed trees matter.
    const times = [];
    for (let run = 0; run < 2; run++) {
      const start = performance.now();
      const result = analyzeDiff({ cwd, ref: 'HEAD~1..HEAD', includeDiffText: true });
      times.push(Math.round(performance.now() - start));
      assert.equal(result.totalFiles, 40);
      assert.equal(result.edges.length, 30);
      assert.equal(result.remainingInversions, 0);
      assert.ok(result.steps.every((step) => step.diffText?.includes('@@')));
    }
    console.log(`${size} files, 40 changes, 0 inversions | first ${times[0]} ms | repeat ${times[1]} ms`);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
