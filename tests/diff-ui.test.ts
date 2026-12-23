import { expect, it } from 'vitest';
import { parseDiffLines, renderPatch } from '../src/formatters/ui/diff.js';
import { reviewData } from '../src/formatters/html.js';
import { analyzeChangedFiles } from '../src/analyzer.js';

const patch = [
  'diff --git a/count.ts b/count.ts', '--- a/count.ts', '+++ b/count.ts',
  '@@ -1,3 +1,3 @@', ' let count = 0;', '---count;', '+++count;', ' console.log(count);',
  '@@ -42 +42 @@', '-old', '\\ No newline at end of file', '+new', ''
].join('\n');

it('does not confuse ++, --, empty final lines or a missing newline marker with headers or code', () => {
  const rows = parseDiffLines(patch);
  expect(rows.map((r) => [r.oldLn, r.newLn, r.text])).toEqual([
    ['', '', '@@ -1,3 +1,3 @@'], [1, 1, 'let count = 0;'],
    [2, '', '--count;'], ['', 2, '++count;'], [3, 3, 'console.log(count);'],
    ['', '', '@@ -42 +42 @@'], [42, '', 'old'], ['', '', '\\ No newline at end of file'], ['', 42, 'new']
  ]);
  for (const layout of [false, true]) {
    const html = renderPatch(rows, layout, (s) => s, 'typescript/javascript');
    expect(html).toContain('--count;');
    expect(html).toContain('++count;');
  }
});

it('uses per-file review keys and omits local paths and duplicate patches in reports', () => {
  const analyze = (repoRoot: string, diffText: string) => reviewData(analyzeChangedFiles({
    repoRoot, refSpec: 'working tree', readFile: () => '', allFiles: new Set(['counter.ts']),
    changedFiles: [{ path: 'counter.ts', status: 'M', additions: 1, deletions: 1, binary: false, diffText }]
  }));
  const first = analyze('/private/work/demo', patch);
  const next = analyze('/private/work/demo', patch.replace('++count', '++total'));
  expect(JSON.stringify(first)).not.toContain('/private/work');
  expect(JSON.stringify(first).match(/"diffText"/g)).toHaveLength(1);
  expect(first.reviewKey).toEqual(next.reviewKey);
  expect(first.result.steps[0]?.reviewId).not.toEqual(next.result.steps[0]?.reviewId);
  expect(first.reviewKey).not.toEqual(analyze('/elsewhere/demo', patch).reviewKey);
});
