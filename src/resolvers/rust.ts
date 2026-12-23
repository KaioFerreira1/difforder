import path from 'node:path';
import { normalizePosixPath } from '../layers.js';
import type {
  LanguageResolver,
  ParsedFileInfo,
  ParsedImport,
  ResolverContext
} from '../types.js';

function stripRustComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

export const rustResolver: LanguageResolver = {
  id: 'rust',
  extensions: ['.rs'],

  parse(content: string): ParsedFileInfo {
    const clean = stripRustComments(content);
    const imports: ParsedImport[] = [];
    const seen = new Set<string>();
    const exports: string[] = [];
    const seenExports = new Set<string>();

    const addImp = (spec: string): void => {
      if (spec && !seen.has(spec)) {
        seen.add(spec);
        imports.push({ specifier: spec });
      }
    };

    // mod foo;
    const modRe = /\b(?:pub(?:\([^)]*\))?\s+)?mod\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*;/g;
    let m: RegExpExecArray | null;
    while ((m = modRe.exec(clean)) !== null) {
      addImp(`mod:${m[1]!}`);
    }

    // use crate::a::b or use super::a
    const useRe = /\b(?:pub(?:\([^)]*\))?\s+)?use\s+((?:crate|super|self)(?:::[a-zA-Z0-9_]+)+)/g;
    while ((m = useRe.exec(clean)) !== null) {
      addImp(m[1]!);
    }

    // pub fn/struct/enum/trait/type
    const pubRe =
      /^\s*pub(?:\([^)]*\))?\s+(?:async\s+)?(?:fn|struct|enum|trait|type|const)\s+([A-Za-z_][A-Za-z0-9_]*)\b/gm;
    while ((m = pubRe.exec(clean)) !== null) {
      const sym = m[1]!;
      if (!seenExports.has(sym)) {
        seenExports.add(sym);
        exports.push(sym);
      }
    }

    return {
      language: 'rust',
      imports,
      exports
    };
  },

  resolve(specifier: string, fromFile: string, ctx: ResolverContext): string[] {
    const normalizedFrom = normalizePosixPath(fromFile);
    const fromDir = path.posix.dirname(normalizedFrom);

    const tryRustMod = (dir: string, modName: string): string | null => {
      const fileCandidate = normalizePosixPath(path.posix.join(dir, `${modName}.rs`));
      if (ctx.allFiles.has(fileCandidate)) return fileCandidate;
      const modCandidate = normalizePosixPath(path.posix.join(dir, modName, 'mod.rs'));
      if (ctx.allFiles.has(modCandidate)) return modCandidate;
      return null;
    };

    if (specifier.startsWith('mod:')) {
      const modName = specifier.slice(4);
      const hit = tryRustMod(fromDir, modName);
      return hit ? [hit] : [];
    }

    const parts = specifier.split('::');
    if (parts[0] === 'crate' && parts.length >= 2) {
      // Find nearest src/ directory above fromFile
      const srcIdx = normalizedFrom.indexOf('src/');
      const crateSrc = srcIdx >= 0 ? normalizedFrom.slice(0, srcIdx + 3) : 'src';
      // Try progressively shorter module prefixes (because last segment may be a symbol)
      for (let len = parts.length - 1; len >= 1; len--) {
        const segs = parts.slice(1, len + 1);
        const modName = segs[segs.length - 1]!;
        const parent = path.posix.join(crateSrc, ...segs.slice(0, -1));
        const hit = tryRustMod(parent, modName);
        if (hit && hit !== normalizedFrom) return [hit];
      }
    }

    if (parts[0] === 'super' && parts.length >= 2) {
      const parentDir = path.posix.dirname(fromDir);
      const hit = tryRustMod(parentDir, parts[1]!);
      if (hit && hit !== normalizedFrom) return [hit];
    }

    return [];
  }
};
