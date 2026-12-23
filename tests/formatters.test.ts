import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { analyzeChangedFiles } from '../src/analyzer.js';
import {
  STICKY_COMMENT_MARKER,
  formatHtml,
  formatJson,
  formatMarkdown,
  formatOrderfile,
  formatTerminal,
  getGitHubDiffAnchor
} from '../src/formatters/index.js';

function createSampleResult() {
  const files: Record<string, string> = {
    'src/App.tsx': `import { auth } from './auth.js';\nexport const App = () => auth();`,
    'src/auth.ts': `import type { User } from './types.js';\nexport function auth(): User { return { id: '1' }; }`,
    'src/types.ts': `export interface User { id: string; }`,
    'src/admin.ts': `import { auth } from './auth.js';\nexport const admin = () => auth();`
  };

  return analyzeChangedFiles({
    repoRoot: '/repo',
    refSpec: 'main...HEAD',
    changedFiles: [
      {
        path: 'src/App.tsx',
        status: 'M',
        additions: 15,
        deletions: 3,
        binary: false,
        diffText: '@@ -1 +1 @@\n-old\n+new </script><img onerror=alert(1)>'
      },
      { path: 'src/auth.ts', status: 'M', additions: 22, deletions: 4, binary: false },
      { path: 'src/types.ts', status: 'A', additions: 10, deletions: 0, binary: false }
    ],
    allFiles: new Set(Object.keys(files)),
    readFile: (p) => files[p] ?? null
  });
}

describe('formatters', () => {
  it('keeps unusual filenames on one line and drops invalid link targets', () => {
    const result = createSampleResult();
    result.steps[0]!.path = 'src/a`b\nnotes.ts';
    const md = formatMarkdown(result, { prUrl: 'not a URL' });
    expect(md).toContain('`` src/a`b\\x0anotes.ts ``');
    expect(md).not.toContain('not a URL');
    expect(md).not.toContain('\nnotes.ts');
  });

  it('formats terminal output cleanly without ANSI codes when color=false', () => {
    const result = createSampleResult();
    const out = formatTerminal(result, { color: false });

    expect(out).not.toMatch(/\x1b\[/);
    expect(out).toContain('difforder · Guided Review Order (main...HEAD)');
    expect(out).toContain('01. [A] src/types.ts');
    expect(out).toContain('02. [M] src/auth.ts');
    expect(out).toContain('03. [M] src/App.tsx');
    expect(out).toContain('Blast Radius');
    expect(out).toContain('src/admin.ts');
  });

  it('formats GitHub PR markdown with sticky marker, SHA-256 diff anchors, and Mermaid graph', () => {
    const result = createSampleResult();
    const md = formatMarkdown(result, {
      prUrl: 'https://github.com/acme/repo/pull/99',
      includeMermaid: true
    });

    const expectedAnchor = `diff-${createHash('sha256').update('src/types.ts').digest('hex')}`;
    expect(getGitHubDiffAnchor('src/types.ts')).toBe(expectedAnchor);
    expect(md).toContain(STICKY_COMMENT_MARKER);
    expect(md).toContain(
      `[\`src/types.ts\`](https://github.com/acme/repo/pull/99/files#${expectedAnchor})`
    );
    expect(md).toContain('```mermaid');
    expect(md).toContain('flowchart LR');
    expect(md).toContain('- [ ] **1.**');
    expect(md).toContain('Blast Radius: 1 untouched file depends');
  });

  it('formats self-contained HTML safely escaping script-closing payloads and emitting valid JS', () => {
    const result = createSampleResult();
    const html = formatHtml(result);

    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('Dependency order');
    expect(html).toContain('Alphabetical');
    expect(html).toContain('role="listbox"');
    expect(html).not.toMatch(/<(select|datalist)\b/);
    // Must escape `</script>` inside embedded JSON data so it cannot break out of script tag
    expect(html).not.toContain('</script><img');
    expect(html).toContain('\\u003c/script\\u003e');

    // Verify embedded client JS parses cleanly with zero syntax errors
    const scriptMatch = /<script>\s*([\s\S]*?)<\/script>\s*<\/body>/m.exec(html);
    expect(scriptMatch).not.toBeNull();
    expect(() => new Function(scriptMatch![1]!)).not.toThrow();
  });

  it('formats valid JSON and Git orderfile', () => {
    const result = createSampleResult();
    const parsed = JSON.parse(formatJson(result)) as { steps: Array<{ path: string; diffText?: string }> };
    expect(parsed.steps.map((s) => s.path)).toEqual([
      'src/types.ts',
      'src/auth.ts',
      'src/App.tsx'
    ]);
    // Raw diffText omitted from JSON by default to keep stdout compact
    expect(parsed.steps[0]!.diffText).toBeUndefined();

    expect(formatOrderfile(result)).toBe('src/types.ts\nsrc/auth.ts\nsrc/App.tsx\n');
  });
});
