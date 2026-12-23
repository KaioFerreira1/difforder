import { normalizePosixPath } from './layers.js';
import type { DifforderConfig } from './types.js';

function escapeRegexChar(ch: string): string {
  return /[.+^${}()|[\]\\]/.test(ch) ? `\\${ch}` : ch;
}

/**
 * Zero-dependency POSIX glob matcher supporting `**`, `*`, and `?`.
 * Collapses repeated wildcards to prevent catastrophic regex backtracking (ReDoS).
 */
export function matchGlob(filePath: string, pattern: string): boolean {
  if (pattern.length > 256) return false;
  const normFile = normalizePosixPath(filePath);
  const normPat = normalizePosixPath(pattern)
    .replace(/\*{3,}/g, '**')
    .replace(/(\*\*\/)+/g, '**/');
  let regexStr = '^';
  let i = 0;

  while (i < normPat.length) {
    const ch = normPat[i]!;
    if (ch === '*' && normPat[i + 1] === '*') {
      if (normPat[i + 2] === '/') {
        regexStr += '(?:.*/)?';
        i += 3;
      } else {
        regexStr += '.*';
        i += 2;
      }
      continue;
    }
    if (ch === '*') {
      regexStr += '[^/]*';
      i++;
      continue;
    }
    if (ch === '?') {
      regexStr += '[^/]';
      i++;
      continue;
    }
    regexStr += escapeRegexChar(ch);
    i++;
  }

  regexStr += '$';
  return new RegExp(regexStr).test(normFile);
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
