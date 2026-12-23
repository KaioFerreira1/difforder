import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { startUiServer } from '../src/server.js';
import type { RunningUiServer } from '../src/server.js';

const tempDirs: string[] = [];
const runningServers: RunningUiServer[] = [];

function createTempRepo(parentDir: string, name: string): string {
  const dir = path.join(parentDir, name);
  mkdirSync(dir, { recursive: true });
  execFileSync('git', ['init', '-b', 'main'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@difforder.dev'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'Difforder Test'], { cwd: dir, stdio: 'ignore' });

  writeFileSync(path.join(dir, 'types.ts'), 'export interface Item { id: string; }\n', 'utf8');
  writeFileSync(
    path.join(dir, 'app.ts'),
    'import type { Item } from "./types.js";\nexport const run = (x: Item) => x.id;\n',
    'utf8'
  );
  execFileSync('git', ['add', '-A'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'init'], { cwd: dir, stdio: 'ignore' });

  execFileSync('git', ['checkout', '-b', 'feat/ui-test'], { cwd: dir, stdio: 'ignore' });
  writeFileSync(path.join(dir, 'types.ts'), 'export interface Item { id: string; qty: number; }\n', 'utf8');
  writeFileSync(
    path.join(dir, 'app.ts'),
    'import type { Item } from "./types.js";\nexport const run = (x: Item) => x.qty;\n',
    'utf8'
  );
  execFileSync('git', ['add', '-A'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'feat: add qty'], { cwd: dir, stdio: 'ignore' });
  return dir;
}

afterEach(async () => {
  while (runningServers.length > 0) {
    await runningServers.pop()!.close();
  }
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('localhost UI server (difforder ui)', () => {
  it('binds to 127.0.0.1, requires session token on /api/*, discovers repos, and analyzes diffs live', async () => {
    const workspace = mkdtempSync(path.join(os.tmpdir(), 'difforder-ui-'));
    tempDirs.push(workspace);
    const repoPath = createTempRepo(workspace, 'sample-app');

    const srv = await startUiServer({
      scanRoot: workspace,
      initialRepo: repoPath,
      port: 0,
      open: false
    });
    runningServers.push(srv);

    expect(srv.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);

    // Health endpoint works without auth token
    const healthRes = await fetch(`${srv.url}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { ok: boolean; app: string };
    expect(health.ok).toBe(true);
    expect(health.app).toBe('difforder');

    // Root HTML serves valid interactive studio JS
    const htmlRes = await fetch(`${srv.url}/`);
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get('content-security-policy')).toContain("script-src 'sha256-");
    expect(htmlRes.headers.get('x-frame-options')).toBe('DENY');
    expect(htmlRes.headers.get('referrer-policy')).toBe('no-referrer');
    const html = await htmlRes.text();
    expect(html).toContain('liveBar');
    const scriptMatch = /<script>\s*([\s\S]*?)<\/script>\s*<\/body>/m.exec(html);
    expect(scriptMatch).not.toBeNull();
    expect(() => new Function(scriptMatch![1]!)).not.toThrow();

    // API rejects requests without valid X-Difforder-Token (blocks cross-origin tab snooping)
    const unauthRes = await fetch(`${srv.url}/api/repos?root=${encodeURIComponent(workspace)}`);
    expect(unauthRes.status).toBe(403);

    const headers = { 'X-Difforder-Token': srv.token };
    const otherOrigin = await fetch(`${srv.url}/api/repos`, {
      headers: { ...headers, Origin: 'https://example.org' }
    });
    expect(otherOrigin.status).toBe(403);
    const unknown = await fetch(`${srv.url}/api/refs?repo=${encodeURIComponent(workspace)}`, { headers });
    expect(unknown.status).toBe(403);

    // Discovers our temp git repo
    const reposRes = await fetch(`${srv.url}/api/repos?root=${encodeURIComponent(workspace)}`, {
      headers
    });
    expect(reposRes.status).toBe(200);
    const reposData = (await reposRes.json()) as { repos: Array<{ name: string; path: string }> };
    expect(reposData.repos.map((r) => r.name)).toContain('sample-app');

    // Loads refs and branch presets
    const refsRes = await fetch(`${srv.url}/api/refs?repo=${encodeURIComponent(repoPath)}`, {
      headers
    });
    expect(refsRes.status).toBe(200);
    const refsData = (await refsRes.json()) as { currentBranch: string; presets: Array<{ id: string }> };
    expect(refsData.currentBranch).toBe('feat/ui-test');
    expect(refsData.presets.some((p) => p.id === 'branch:main...HEAD')).toBe(true);

    // Analyzes diff live in topological order (types.ts before app.ts!)
    const analyzeRes = await fetch(
      `${srv.url}/api/analyze?repo=${encodeURIComponent(repoPath)}&ref=main...HEAD`,
      { headers }
    );
    expect(analyzeRes.status).toBe(200);
    const analyzeData = (await analyzeRes.json()) as {
      result: { steps: Array<{ path: string }>; alphabeticalInversions: number; remainingInversions: number };
      markdown: string;
    };
    expect(analyzeData.result.steps.map((s) => s.path)).toEqual(['types.ts', 'app.ts']);
    expect(analyzeData.result.alphabeticalInversions).toBe(1);
    expect(analyzeData.result.remainingInversions).toBe(0);
    expect(analyzeData.markdown).toContain('Guided Review Order');
    expect(JSON.stringify(analyzeData.result)).not.toContain('repoRoot');
  });
});
