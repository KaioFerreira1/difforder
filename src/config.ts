import { normalizePosixPath } from './layers.js';
import type { DifforderConfig } from './types.js';

/**
 * Match POSIX globs using one reachability row per pattern token. Repeated
 * wildcards cannot cause regex backtracking. Time O(path × pattern), memory O(path).
 */
export function matchGlob(filePath: string, pattern: string): boolean {
  if (pattern.length > 256) return false;
  const file = normalizePosixPath(filePath);
  const glob = normalizePosixPath(pattern).replace(/\*{3,}/g, '**').replace(/(\*\*\/)+/g, '**/');
  if (!/[?*]/.test(glob)) return file === glob;
  let prev = new Uint8Array(file.length + 1);
  let curr = new Uint8Array(file.length + 1);
  prev[0] = 1;
  for (let p = 0; p < glob.length; p++) {
    const char = glob[p];
    const star = char === '*';
    const deep = star && glob[p + 1] === '*';
    if (deep) p++;
    const dirs = deep && glob[p + 1] === '/';
    if (dirs) p++;
    curr[0] = star ? prev[0]! : 0;
    let reachable = false;
    for (let i = 1; i <= file.length; i++) {
      const c = file[i - 1];
      if (dirs) {
        reachable ||= !!prev[i - 1];
        curr[i] = prev[i] || (reachable && c === '/' ? 1 : 0);
      } else if (star) {
        curr[i] = prev[i] || (deep || c !== '/' ? curr[i - 1]! : 0);
      } else {
        curr[i] = (char === '?' ? c !== '/' : char === c) ? prev[i - 1]! : 0;
      }
    }
    [prev, curr] = [curr, prev];
  }
  return !!prev[file.length];
}

export function matchesAnyGlob(filePath: string, patterns?: string[]): boolean {
  if (!patterns || patterns.length === 0) return false;
  return patterns.some((pat) => matchGlob(filePath, pat));
}

function sanitizeConfig(raw: unknown): DifforderConfig {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const cfg: DifforderConfig = {};

  if (Array.isArray(obj.ignore)) {
    cfg.ignore = obj.ignore.filter((x): x is string => typeof x === 'string');
  }
  if (Array.isArray(obj.prioritize)) {
    cfg.prioritize = obj.prioritize.filter((x): x is string => typeof x === 'string');
  }
  if (typeof obj.blastDepth === 'number' && Number.isFinite(obj.blastDepth)) {
    cfg.blastDepth = Math.max(0, Math.min(5, Math.floor(obj.blastDepth)));
  }
  if (typeof obj.failOnCycles === 'boolean') {
    cfg.failOnCycles = obj.failOnCycles;
  }
  if (typeof obj.failOnBreaking === 'boolean') {
    cfg.failOnBreaking = obj.failOnBreaking;
  }

  return cfg;
}

export function loadDifforderConfig(
  readFile: (relPath: string) => string | null
): DifforderConfig {
  const dotConfig = readFile('.difforder.json');
  if (dotConfig) {
    try {
      return sanitizeConfig(JSON.parse(dotConfig));
    } catch {
      return {};
    }
  }

  const pkgRaw = readFile('package.json');
  if (pkgRaw) {
    try {
      const pkg = JSON.parse(pkgRaw) as { difforder?: unknown };
      if (pkg.difforder) {
        return sanitizeConfig(pkg.difforder);
      }
    } catch {
      return {};
    }
  }

  return {};
}
