import { execFile, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { analyzeDiff } from './analyzer.js';
import { formatHtml } from './formatters/html.js';
import { formatMarkdown } from './formatters/markdown.js';
import { getRepoRoot } from './git.js';
import type { AnalysisResult } from './types.js';

export interface DiscoveredRepo {
  path: string;
  name: string;
  branch: string;
  dirtyCount: number;
}

export interface RepoRefsInfo {
  repo: string;
  name: string;
  currentBranch: string;
  defaultBranch: string | null;
  branches: string[];
  recentCommits: Array<{ sha: string; subject: string }>;
  presets: Array<{ id: string; label: string; ref?: string; staged?: boolean }>;
}

export interface UiServerOptions {
  initialRepo?: string;
  scanRoot?: string;
  port?: number;
  open?: boolean;
}

export interface RunningUiServer {
  url: string;
  port: number;
  token: string;
  close: () => Promise<void>;
}

const SKIP_SCAN_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  'target',
  'vendor',
  '.next',
  '.nuxt',
  '.venv',
  'venv',
  '__pycache__',
  'Library',
  'Temp',
  'Obj',
  'obj',
  'bin',
  'Packages',
  'Logs',
  'AppData',
  '$RECYCLE.BIN',
  'System Volume Information'
]);

function safeGit(cwd: string, args: string[]): string | null {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 4000,
      windowsHide: true
    }).trim();
  } catch {
    return null;
  }
}

/**
 * Reads branch name directly from `.git/HEAD` with zero subprocess spawns (instant & silent on Windows).
 */
function readBranchFast(repoDir: string): string {
  try {
    const dotGit = path.join(repoDir, '.git');
    let gitDir = dotGit;
    if (statSync(dotGit).isFile()) {
      const ptr = readFileSync(dotGit, 'utf8').trim();
      const match = /^gitdir:\s*(.+)$/i.exec(ptr);
      if (match) {
        gitDir = path.resolve(repoDir, match[1]!.trim());
      }
    }
    const headRaw = readFileSync(path.join(gitDir, 'HEAD'), 'utf8').trim();
    const refMatch = /^ref:\s*refs\/heads\/(.+)$/.exec(headRaw);
    if (refMatch) return refMatch[1]!;
    return headRaw.slice(0, 7) || 'HEAD';
  } catch {
    return 'HEAD';
  }
}

function inspectGitRepo(repoPath: string, withDirtyCount = false): DiscoveredRepo | null {
  const resolved = path.resolve(repoPath);
  if (!existsSync(path.join(resolved, '.git'))) {
    const root = safeGit(resolved, ['rev-parse', '--show-toplevel']);
    if (!root) return null;
    return inspectGitRepo(root, withDirtyCount);
  }
  const branch = readBranchFast(resolved);
  let dirtyCount = 0;
  if (withDirtyCount) {
    const porcelain = safeGit(resolved, ['status', '--porcelain']) || '';
    dirtyCount = porcelain ? porcelain.split(/\r?\n/).filter(Boolean).length : 0;
  }

  return {
    path: resolved,
    name: path.basename(resolved),
    branch,
    dirtyCount
  };
}

/**
 * Scans a directory up to `maxDepth` levels to find local Git repositories.
 */
export function discoverGitRepos(
  rootDir: string,
  maxDepth = 2,
  maxRepos = 60
): DiscoveredRepo[] {
  const resolvedRoot = path.resolve(rootDir);
  if (!existsSync(resolvedRoot)) return [];

  const found: DiscoveredRepo[] = [];
  const seen = new Set<string>();

  const walk = (dir: string, depth: number): void => {
    if (found.length >= maxRepos) return;

    const dotGit = path.join(dir, '.git');
    if (existsSync(dotGit)) {
      const info = inspectGitRepo(dir);
      if (info && !seen.has(info.path.toLowerCase())) {
        seen.add(info.path.toLowerCase());
        found.push(info);
      }
      // Continue one level down only if this is the top scan root (e.g. demo-repo inside difforder)
      if (depth > 0) return;
    }

    if (depth >= maxDepth) return;

    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (found.length >= maxRepos) break;
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.') || SKIP_SCAN_DIRS.has(entry.name)) continue;
      walk(path.join(dir, entry.name), depth + 1);
    }
  };

  walk(resolvedRoot, 0);

  found.sort((a, b) => a.name.localeCompare(b.name));
  return found;
}

export function getRepoRefs(repoPath: string): RepoRefsInfo {
  const resolved = path.resolve(getRepoRoot(repoPath));
  const currentBranch = safeGit(resolved, ['rev-parse', '--abbrev-ref', 'HEAD']) || 'HEAD';

  const branchOut = safeGit(resolved, ['for-each-ref', '--format=%(refname:short)', 'refs/heads']) || '';
  const branches = branchOut
    .split(/\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  let defaultBranch: string | null = null;
  if (branches.includes('main')) defaultBranch = 'main';
  else if (branches.includes('master')) defaultBranch = 'master';
  else if (branches.includes('develop')) defaultBranch = 'develop';

  const logOut = safeGit(resolved, ['log', '-n', '12', '--pretty=format:%h\t%s']) || '';
  const recentCommits = logOut
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const tab = line.indexOf('\t');
      return {
        sha: tab >= 0 ? line.slice(0, tab) : line,
        subject: tab >= 0 ? line.slice(tab + 1) : ''
      };
    });

  const presets: RepoRefsInfo['presets'] = [];

  if (defaultBranch && currentBranch !== defaultBranch) {
    presets.push({
      id: `branch:${defaultBranch}...HEAD`,
      label: `Branch diff (${defaultBranch}...HEAD)`,
      ref: `${defaultBranch}...HEAD`
    });
  }

  presets.push(
    { id: 'working', label: 'Working tree (uncommitted)' },
    { id: 'staged', label: 'Staged changes (--staged)', staged: true }
  );

  if (recentCommits.length >= 2) {
    presets.push({ id: 'head1', label: 'Last commit (HEAD~1..HEAD)', ref: 'HEAD~1..HEAD' });
  }
  if (recentCommits.length >= 4) {
    presets.push({ id: 'head3', label: 'Last 3 commits (HEAD~3..HEAD)', ref: 'HEAD~3..HEAD' });
  }
  if (recentCommits.length >= 6) {
    presets.push({ id: 'head5', label: 'Last 5 commits (HEAD~5..HEAD)', ref: 'HEAD~5..HEAD' });
  }
  if (defaultBranch && currentBranch === defaultBranch && recentCommits.length >= 2) {
    // Already covered by HEAD~1..HEAD above
  } else if (defaultBranch && !presets.some((p) => p.ref === `${defaultBranch}...HEAD`)) {
    presets.push({
      id: `branch:${defaultBranch}...HEAD`,
      label: `Compare vs ${defaultBranch} (${defaultBranch}...HEAD)`,
      ref: `${defaultBranch}...HEAD`
    });
  }

  return {
    repo: resolved,
    name: path.basename(resolved),
    currentBranch,
    defaultBranch,
    branches,
    recentCommits,
    presets
  };
}

function defaultScanDirectory(): string {
  const docs = path.join(os.homedir(), 'Documents');
  if (existsSync(docs)) return docs;
  return os.homedir();
}

function emptyAnalysisPlaceholder(repoRoot: string): AnalysisResult {
  return {
    repoRoot,
    refSpec: 'select a repository',
    generatedAt: new Date().toISOString(),
    totalFiles: 0,
    reviewableFiles: 0,
    generatedFiles: 0,
    ignoredFilesCount: 0,
    totalAdditions: 0,
    totalDeletions: 0,
    estimatedMinutes: 0,
    steps: [],
    phases: [],
    edges: [],
    cycles: [],
    blastRadius: [],
    highImpactFiles: [],
    breakingExports: [],
    risks: [],
    untestedChangedFiles: [],
    alphabeticalInversions: 0,
    remainingInversions: 0
  };
}

function isAllowedHost(hostHeader: string | undefined): boolean {
  if (!hostHeader) return false;
  const host = hostHeader.split(':')[0]?.toLowerCase();
  return host === '127.0.0.1' || host === 'localhost';
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(payload);
}

function openBrowserUrl(url: string): void {
  try {
    if (process.platform === 'win32') {
      execFile('cmd', ['/c', 'start', '', url], { windowsHide: true }, () => {});
    } else if (process.platform === 'darwin') {
      execFile('open', [url], () => {});
    } else {
      execFile('xdg-open', [url], () => {});
    }
  } catch {
    // Best-effort browser open
  }
}

export async function startUiServer(options: UiServerOptions = {}): Promise<RunningUiServer> {
  const token = randomBytes(24).toString('hex');
  const defaultScanRoot = path.resolve(options.scanRoot ?? defaultScanDirectory());

  let detectedInitialRepo: string | null = null;
  if (options.initialRepo) {
    try {
      detectedInitialRepo = path.resolve(getRepoRoot(options.initialRepo));
    } catch {
      detectedInitialRepo = null;
    }
  } else {
    try {
      detectedInitialRepo = path.resolve(getRepoRoot(process.cwd()));
    } catch {
      detectedInitialRepo = null;
    }
  }

  const server = http.createServer((req, res) => {
    if (!isAllowedHost(req.headers.host)) {
      sendJson(res, 403, { error: 'Forbidden host header.' });
      return;
    }

    const reqUrl = new URL(req.url || '/', `http://${req.headers.host}`);
    const pathname = reqUrl.pathname;

    if (req.method === 'GET' && pathname === '/') {
      const html = formatHtml(emptyAnalysisPlaceholder(detectedInitialRepo ?? defaultScanRoot), {
        liveServer: {
          token,
          initialRepo: detectedInitialRepo,
          defaultScanRoot
        }
      });
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:;"
      });
      res.end(html);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        app: 'difforder',
        pid: process.pid
      });
      return;
    }

    // All other /api/* endpoints require the per-session secret token header
    if (pathname.startsWith('/api/')) {
      const providedToken = req.headers['x-difforder-token'];
      if (providedToken !== token) {
        sendJson(res, 403, { error: 'Invalid or missing session token.' });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/repos') {
        const rootParam = reqUrl.searchParams.get('root')?.trim() || defaultScanRoot;
        const resolvedRoot = path.resolve(rootParam);
        if (!existsSync(resolvedRoot) || !statSync(resolvedRoot).isDirectory()) {
          sendJson(res, 400, { error: `Directory not found: ${resolvedRoot}` });
          return;
        }
        const repos = discoverGitRepos(resolvedRoot, 2, 60);
        // Ensure initialRepo is always included if valid
        if (detectedInitialRepo) {
          const existsInList = repos.some(
            (r) => r.path.toLowerCase() === detectedInitialRepo!.toLowerCase()
          );
          if (!existsInList) {
            const info = inspectGitRepo(detectedInitialRepo);
            if (info) repos.unshift(info);
          }
        }
        sendJson(res, 200, { root: resolvedRoot, repos });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/refs') {
        const repoParam = reqUrl.searchParams.get('repo')?.trim();
        if (!repoParam) {
          sendJson(res, 400, { error: 'Missing ?repo= query parameter.' });
          return;
        }
        try {
          const info = getRepoRefs(repoParam);
          sendJson(res, 200, info);
        } catch (err) {
          sendJson(res, 400, { error: (err as Error).message });
        }
        return;
      }

      if (req.method === 'GET' && pathname === '/api/analyze') {
        const repoParam = reqUrl.searchParams.get('repo')?.trim();
        if (!repoParam) {
          sendJson(res, 400, { error: 'Missing ?repo= query parameter.' });
          return;
        }
        const refParam = reqUrl.searchParams.get('ref')?.trim() || undefined;
        const staged = reqUrl.searchParams.get('staged') === '1';
        const includeUntracked = reqUrl.searchParams.get('untracked') === '1';
        const depthRaw = Number.parseInt(reqUrl.searchParams.get('blastDepth') ?? '2', 10);
        const maxBlastRadiusDepth = Number.isFinite(depthRaw)
          ? Math.max(0, Math.min(5, depthRaw))
          : 2;

        try {
          const result = analyzeDiff({
            cwd: repoParam,
            ref: staged ? undefined : refParam,
            staged,
            includeUntracked,
            includeDiffText: true,
            maxBlastRadiusDepth
          });
          const markdown = formatMarkdown(result, { includeMermaid: true });
          sendJson(res, 200, { result, markdown });
        } catch (err) {
          sendJson(res, 400, { error: (err as Error).message });
        }
        return;
      }

      sendJson(res, 404, { error: 'Unknown API endpoint.' });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  });

  const preferredPort = options.port ?? 4173;

  const actualPort = await new Promise<number>((resolve, reject) => {
    const onError = (err: NodeJS.ErrnoException): void => {
      if (err.code === 'EADDRINUSE' && preferredPort !== 0) {
        server.off('error', onError);
        server.listen(0, '127.0.0.1', () => {
          const addr = server.address();
          if (addr && typeof addr === 'object') resolve(addr.port);
          else reject(new Error('Failed to bind localhost port.'));
        });
      } else {
        reject(err);
      }
    };
    server.once('error', onError);
    server.listen(preferredPort, '127.0.0.1', () => {
      server.off('error', onError);
      const addr = server.address();
      if (addr && typeof addr === 'object') resolve(addr.port);
      else reject(new Error('Failed to bind localhost port.'));
    });
  });

  const url = `http://127.0.0.1:${actualPort}`;

  if (options.open !== false) {
    openBrowserUrl(url);
  }

  return {
    url,
    port: actualPort,
    token,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      })
  };
}
