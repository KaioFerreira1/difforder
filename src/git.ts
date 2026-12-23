import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { normalizePosixPath } from './layers.js';
import type { AnalysisOptions, ChangeStatus, ChangedFileInput } from './types.js';

function runGit(repoRoot: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  });
}

export function getRepoRoot(cwd: string = process.cwd()): string {
  const out = execFileSync('git', ['rev-parse', '--show-toplevel'], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  }).trim();
  return out;
}

export function hasCommits(repoRoot: string): boolean {
  try {
    runGit(repoRoot, ['rev-parse', '--verify', 'HEAD']);
    return true;
  } catch {
    return false;
  }
}

export function getTrackedFiles(repoRoot: string): Set<string> {
  const out = runGit(repoRoot, ['ls-files', '-z']);
  const files = new Set<string>();
  for (const entry of out.split('\0')) {
    if (entry.length > 0) {
      files.add(normalizePosixPath(entry));
    }
  }
  return files;
}

export function getUntrackedFiles(repoRoot: string): string[] {
  const out = runGit(repoRoot, ['ls-files', '--others', '--exclude-standard', '-z']);
  return out
    .split('\0')
    .filter((entry) => entry.length > 0)
    .map(normalizePosixPath);
}

export function validateGitRef(ref: string): string {
  const trimmed = ref.trim();
  if (!trimmed) {
    throw new Error('Git ref must not be empty.');
  }
  if (trimmed.startsWith('-')) {
    throw new Error(`Unsafe git ref "${trimmed}": refs cannot start with "-".`);
  }
  if (/[\0\r\n]/.test(trimmed)) {
    throw new Error('Unsafe git ref: control characters are not allowed.');
  }
  return trimmed;
}

function buildDiffBaseArgs(repoRoot: string, options: AnalysisOptions): {
  args: string[];
  refSpec: string;
} {
  if (options.staged) {
    return { args: ['--cached'], refSpec: 'staged' };
  }
  if (options.ref) {
    const safeRef = validateGitRef(options.ref);
    return { args: [safeRef], refSpec: safeRef };
  }
  if (hasCommits(repoRoot)) {
    return { args: ['HEAD'], refSpec: 'working-tree vs HEAD' };
  }
  return { args: [], refSpec: 'working-tree' };
}

function parseNameStatusZ(raw: string): Map<string, { status: ChangeStatus; oldPath?: string }> {
  const result = new Map<string, { status: ChangeStatus; oldPath?: string }>();
  const parts = raw.split('\0');
  let i = 0;

  while (i < parts.length) {
    const token = parts[i];
    if (!token) {
      i++;
      continue;
    }

    const code = token[0] as ChangeStatus;
    if (code === 'R' || code === 'C') {
      const oldPath = parts[i + 1];
      const newPath = parts[i + 2];
      if (newPath) {
        result.set(normalizePosixPath(newPath), {
          status: code,
          oldPath: oldPath ? normalizePosixPath(oldPath) : undefined
        });
      }
      i += 3;
    } else {
      const filePath = parts[i + 1];
      if (filePath) {
        result.set(normalizePosixPath(filePath), { status: code });
      }
      i += 2;
    }
  }

  return result;
}

function parseNumstatZ(
  raw: string
): Map<string, { additions: number; deletions: number; binary: boolean }> {
  const result = new Map<string, { additions: number; deletions: number; binary: boolean }>();
  const parts = raw.split('\0');
  let i = 0;

  while (i < parts.length) {
    const entry = parts[i];
    if (!entry) {
      i++;
      continue;
    }

    const tabParts = entry.split('\t');
    if (tabParts.length < 3) {
      i++;
      continue;
    }

    const addStr = tabParts[0]!;
    const delStr = tabParts[1]!;
    const binary = addStr === '-' || delStr === '-';
    const additions = binary ? 0 : Number.parseInt(addStr, 10) || 0;
    const deletions = binary ? 0 : Number.parseInt(delStr, 10) || 0;

    // For renames in `git diff --numstat -z`, path part is empty and next two NUL entries are oldPath, newPath
    if (tabParts[2] === '') {
      const newPath = parts[i + 2];
      if (newPath) {
        result.set(normalizePosixPath(newPath), { additions, deletions, binary });
      }
      i += 3;
    } else {
      const filePath = tabParts.slice(2).join('\t');
      result.set(normalizePosixPath(filePath), { additions, deletions, binary });
      i += 1;
    }
  }

  return result;
}

export function getChangedFilesFromGit(
  repoRoot: string,
  options: AnalysisOptions = {}
): { files: ChangedFileInput[]; refSpec: string } {
  const { args, refSpec } = buildDiffBaseArgs(repoRoot, options);

  const nameStatusRaw = runGit(repoRoot, ['diff', '--name-status', '-z', '--find-renames', ...args]);
  const numstatRaw = runGit(repoRoot, ['diff', '--numstat', '-z', '--find-renames', ...args]);

  const statusMap = parseNameStatusZ(nameStatusRaw);
  const numstatMap = parseNumstatZ(numstatRaw);

  const files: ChangedFileInput[] = [];
  const seen = new Set<string>();

  for (const [filePath, info] of statusMap.entries()) {
    seen.add(filePath);
    const stat = numstatMap.get(filePath) ?? { additions: 0, deletions: 0, binary: false };
    let diffText: string | undefined;
    if (options.includeDiffText) {
      diffText = getFileDiffText(repoRoot, filePath, args);
    }
    files.push({
      path: filePath,
      oldPath: info.oldPath,
      status: info.status,
      additions: stat.additions,
      deletions: stat.deletions,
      binary: stat.binary,
      diffText
    });
  }

  // Include untracked files when inspecting working tree and requested
  if (options.includeUntracked && !options.ref && !options.staged) {
    for (const relPath of getUntrackedFiles(repoRoot)) {
      if (seen.has(relPath)) continue;
      seen.add(relPath);
      const abs = path.join(repoRoot, relPath);
      let additions = 0;
      let binary = false;
      let diffText: string | undefined;

      try {
        const buf = readFileSync(abs);
        binary = buf.includes(0);
        if (!binary) {
          const text = buf.toString('utf8');
          const lines = text.length === 0 ? [] : text.split(/\r?\n/);
          additions = lines.length;
          if (options.includeDiffText) {
            diffText = [
              `diff --git a/${relPath} b/${relPath}`,
              'new file mode 100644',
              '--- /dev/null',
              `+++ b/${relPath}`,
              `@@ -0,0 +1,${lines.length} @@`,
              ...lines.map((l) => `+${l}`)
            ].join('\n');
          }
        }
      } catch {
        // Ignore unreadable files
      }

      files.push({
        path: relPath,
        status: 'A',
        additions,
        deletions: 0,
        binary,
        diffText
      });
    }
  }

  return { files, refSpec };
}

export function getFileDiffText(
  repoRoot: string,
  filePath: string,
  baseArgs: string[]
): string {
  try {
    return runGit(repoRoot, ['diff', '--no-color', '--find-renames', ...baseArgs, '--', filePath]);
  } catch {
    return '';
  }
}

export function extractTargetGitRef(ref?: string): string | null {
  if (!ref) return null;
  if (ref.includes('...')) {
    const right = ref.split('...')[1]?.trim();
    return right || 'HEAD';
  }
  if (ref.includes('..')) {
    const right = ref.split('..')[1]?.trim();
    return right || 'HEAD';
  }
  return null;
}

export function extractBaseGitRef(
  repoRoot: string,
  options: AnalysisOptions = {}
): string | null {
  if (options.staged || !options.ref) {
    return hasCommits(repoRoot) ? 'HEAD' : null;
  }

  const ref = validateGitRef(options.ref);
  if (ref.includes('...')) {
    const [leftRaw, rightRaw] = ref.split('...');
    const left = validateGitRef(leftRaw?.trim() || 'HEAD');
    const right = validateGitRef(rightRaw?.trim() || 'HEAD');
    try {
      return runGit(repoRoot, ['merge-base', left, right]).trim();
    } catch {
      return left;
    }
  }

  if (ref.includes('..')) {
    const left = validateGitRef(ref.split('..')[0]?.trim() || 'HEAD');
    return left;
  }

  return ref;
}

export function createBaseRepoFileReader(
  repoRoot: string,
  options: AnalysisOptions = {}
): (relPath: string) => string | null {
  const baseRef = extractBaseGitRef(repoRoot, options);
  const cache = new Map<string, string | null>();

  return (relPath: string): string | null => {
    if (!baseRef) return null;
    const normalized = normalizePosixPath(relPath);
    if (cache.has(normalized)) {
      return cache.get(normalized)!;
    }

    let content: string | null = null;
    try {
      content = runGit(repoRoot, ['show', `${baseRef}:${normalized}`]);
    } catch {
      content = null;
    }
    cache.set(normalized, content);
    return content;
  };
}

export function createRepoFileReader(
  repoRoot: string,
  options: AnalysisOptions = {}
): (relPath: string) => string | null {
  const targetRef = options.staged ? ':0' : extractTargetGitRef(options.ref);
  const cache = new Map<string, string | null>();

  return (relPath: string): string | null => {
    const normalized = normalizePosixPath(relPath);
    if (cache.has(normalized)) {
      return cache.get(normalized)!;
    }

    let content: string | null = null;

    if (targetRef === ':0') {
      try {
        content = runGit(repoRoot, ['show', `:${normalized}`]);
      } catch {
        content = null;
      }
    } else if (targetRef) {
      try {
        content = runGit(repoRoot, ['show', `${targetRef}:${normalized}`]);
      } catch {
        content = null;
      }
    }

    if (content === null) {
      const resolvedRoot = path.resolve(repoRoot);
      const absPath = path.resolve(resolvedRoot, normalized);
      const insideRepo =
        absPath === resolvedRoot || absPath.startsWith(`${resolvedRoot}${path.sep}`);
      if (insideRepo && existsSync(absPath)) {
        try {
          const buf = readFileSync(absPath);
          if (!buf.includes(0)) {
            content = buf.toString('utf8');
          }
        } catch {
          content = null;
        }
      }
    }

    cache.set(normalized, content);
    return content;
  };
}

export function runGitDiffWithOrder(
  repoRoot: string,
  orderedPaths: string[],
  options: AnalysisOptions = {},
  extraGitArgs: string[] = []
): number {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'difforder-'));
  const orderFilePath = path.join(tmpDir, 'orderfile');

  try {
    writeFileSync(orderFilePath, `${orderedPaths.join('\n')}\n`, 'utf8');
    const { args } = buildDiffBaseArgs(repoRoot, options);
    const gitArgs = ['diff', `-O${orderFilePath}`, ...args, ...extraGitArgs];

    const res = spawnSync('git', gitArgs, {
      cwd: repoRoot,
      stdio: 'inherit'
    });

    return res.status ?? 0;
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}
