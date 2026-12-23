import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { normalizePosixPath } from './layers.js';
import { getResolverForFile } from './resolvers/index.js';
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
  if (/[\x00-\x1f\x7f]/.test(ref)) {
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
  // A new repository can already have files in the index.
  return { args: ['--cached'], refSpec: 'working-tree' };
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

  const common = ['--no-ext-diff', '--no-textconv', '--find-renames', ...args, '--'];
  const nameStatusRaw = runGit(repoRoot, ['diff', '--name-status', '-z', ...common]);
  const numstatRaw = runGit(repoRoot, ['diff', '--numstat', '-z', ...common]);

  const statusMap = parseNameStatusZ(nameStatusRaw);
  const numstatMap = parseNumstatZ(numstatRaw);

  const files: ChangedFileInput[] = [];
  const seen = new Set<string>();
  // All three outputs follow Git's diff order. Never parse the (potentially quoted)
  // filenames in patch headers. Fall back to literal paths if counts differ.
  const patches = options.includeDiffText && statusMap.size
    ? runGit(repoRoot, ['diff', '--patch', '--no-color', ...common]).split(/(?=^diff --git )/m)
    : [];

  for (const [filePath, info] of statusMap.entries()) {
    seen.add(filePath);
    const stat = numstatMap.get(filePath) ?? { additions: 0, deletions: 0, binary: false };
    let diffText: string | undefined;
    if (options.includeDiffText) {
      diffText = patches.length === statusMap.size
        ? patches[files.length]
        : getFileDiffText(repoRoot, filePath, args, info.oldPath);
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
      let additions = 0;
      let binary = false;
      let diffText: string | undefined;

      try {
        const buf = readLocalFile(repoRoot, relPath);
        if (!buf) continue;
        binary = buf.includes(0);
        if (!binary) {
          const text = buf.toString('utf8');
          const lines = text.length === 0 ? [] : text.replace(/\r?\n$/, '').split(/\r?\n/);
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
  baseArgs: string[],
  oldPath?: string
): string {
  try {
    return runGit(repoRoot, ['--literal-pathspecs', 'diff', '--no-color', '--no-textconv',
      '--no-ext-diff', '--find-renames', ...baseArgs, '--', ...(oldPath ? [oldPath] : []), filePath]);
  } catch {
    return '';
  }
}

export function extractTargetGitRef(ref?: string): string | null {
  if (!ref) return null;
  if (ref.includes('...')) {
    const right = ref.split('...')[1]?.trim();
    return validateGitRef(right || 'HEAD');
  }
  if (ref.includes('..')) {
    const right = ref.split('..')[1]?.trim();
    return validateGitRef(right || 'HEAD');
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

type Reader = (file: string) => string | null;

function readLocalFile(root: string, file: string): Buffer | null {
  try {
    const absolute = realpathSync(path.resolve(root, file));
    const relative = path.relative(root, absolute);
    if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) return null;
    if (!statSync(absolute).isFile()) return null;
    return readFileSync(absolute);
  } catch {
    return null;
  }
}

function cachedReader(read: Reader): Reader {
  const files = new Map<string, string | null>();
  return (path) => {
    const file = normalizePosixPath(path);
    if (!files.has(file)) files.set(file, read(file));
    return files.get(file)!;
  };
}

// Keep the public single-file readers usable independently of a full analysis.
function objectReader(root: string, ref: string): Reader {
  return cachedReader((file) => {
    try {
      return runGit(root, ['cat-file', 'blob', ref + ':' + file]);
    } catch {
      return null;
    }
  });
}

export function createBaseRepoFileReader(root: string, options: AnalysisOptions = {}): Reader {
  const base = extractBaseGitRef(root, options);
  return base ? objectReader(root, base) : () => null;
}

export function createRepoFileReader(root: string, options: AnalysisOptions = {}): Reader {
  const target = options.staged ? '' : extractTargetGitRef(options.ref);
  if (target !== null) return objectReader(root, target);
  return cachedReader((file) => {
    const bytes = readLocalFile(root, file);
    return bytes && !bytes.includes(0) ? bytes.toString('utf8') : null;
  });
}

// Empty ref identifies the index. Use immutable object IDs, so paths with
// whitespace (including line breaks) never enter the batch command stream.
function listBlobs(root: string, ref: string): Map<string, string> {
  const entries = runGit(root, ref
    ? ['ls-tree', '-rz', '--full-tree', validateGitRef(ref), '--']
    : ['ls-files', '-sz']);
  const blobs = new Map<string, string>();
  for (const entry of entries.split('\0')) {
    const tab = entry.indexOf('\t');
    if (tab < 0) continue;
    const [mode, second, third] = entry.slice(0, tab).split(' ');
    if (!mode?.startsWith('100') || (!ref && third !== '0')) continue;
    const oid = ref ? third : second;
    if (oid) blobs.set(normalizePosixPath(entry.slice(tab + 1)), oid);
  }
  return blobs;
}

// Reuse small, immutable source blobs between live UI refreshes. Bound both
// the number of entries and the memory held by strings.
const blobCache = new Map<string, string | null>();
let cachedUnits = 0;
function rememberBlob(id: string, source: string | null): void {
  const size = source?.length ?? 0;
  if (size > 512 * 1024) return;
  while (blobCache.size >= 16000 || cachedUnits + size > 16 * 1024 * 1024) {
    const first = blobCache.keys().next().value!;
    cachedUnits -= blobCache.get(first)?.length ?? 0;
    blobCache.delete(first);
  }
  blobCache.set(id, source);
  cachedUnits += size;
}

function readBatch(root: string, ids: string[], output: Map<string, string | null>): void {
  let bytes: Buffer;
  try {
    bytes = execFileSync('git', ['cat-file', '--batch'], {
      cwd: root, input: ids.join('\n') + '\n', maxBuffer: 64 * 1024 * 1024,
      windowsHide: true, stdio: ['pipe', 'pipe', 'pipe']
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOBUFS' || ids.length <= 1) throw error;
    const mid = Math.floor(ids.length / 2);
    readBatch(root, ids.slice(0, mid), output);
    readBatch(root, ids.slice(mid), output);
    return;
  }
  let start = 0;
  for (const id of ids) {
    const end = bytes.indexOf(10, start);
    const [oid, type, size] = bytes.toString('ascii', start, end).split(' ');
    const stop = end + 1 + Number(size);
    if (oid !== id || type !== 'blob' || bytes[stop] !== 10) {
      throw new Error('Invalid Git batch output for ' + id);
    }
    const content = bytes.subarray(end + 1, stop);
    const source = content.includes(0) ? null : content.toString('utf8');
    output.set(id, source);
    rememberBlob(id, source);
    start = stop + 1;
  }
}

function batchReader(root: string, blobs: Map<string, string>, include: (file: string) => boolean): Reader {
  const byId = new Map<string, string | null>();
  const wanted = new Set<string>();
  for (const [file, id] of blobs) {
    if (!include(file)) continue;
    if (blobCache.has(id)) byId.set(id, blobCache.get(id)!);
    else wanted.add(id);
  }
  const ids = [...wanted];
  for (let i = 0; i < ids.length; i += 512) readBatch(root, ids.slice(i, i + 512), byId);
  return (file) => byId.get(blobs.get(normalizePosixPath(file)) ?? '') ?? null;
}

function isAnalysisInput(file: string): boolean {
  return !!getResolverForFile(file) || /(?:^|\/)(?:package\.json|tsconfig(?:\.base)?\.json|jsconfig\.json|composer\.json|go\.mod|\.difforder\.json|pubspec\.yaml|\.luaurc|[^/]+\.project\.json)$/.test(file);
}

export function getAnalysisSnapshot(root: string, options: AnalysisOptions, changes: ChangedFileInput[]) {
  const target = options.staged ? '' : extractTargetGitRef(options.ref);
  const tree = target === null ? null : listBlobs(root, target);
  const allFiles = tree ? new Set(tree.keys()) : getTrackedFiles(root);
  const readFile = tree ? batchReader(root, tree, isAnalysisInput) : createRepoFileReader(root, options);
  const wanted = new Set(changes.filter((f) => ['D', 'M', 'R'].includes(f.status))
    .map((f) => f.oldPath ?? f.path).filter(isAnalysisInput));
  const base = wanted.size ? extractBaseGitRef(root, options) : null;
  const readBaseFile = base
    ? batchReader(root, listBlobs(root, base), (file) => wanted.has(file))
    : () => null;
  return { allFiles, readFile, readBaseFile };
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
      windowsHide: true,
      stdio: 'inherit'
    });

    return res.status ?? 1;
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}
