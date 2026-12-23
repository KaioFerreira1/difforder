import path from 'node:path';
import { normalizePosixPath } from '../layers.js';
import type {
  LanguageResolver,
  ParsedFileInfo,
  ParsedImport,
  ResolverContext
} from '../types.js';

function stripGoComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

export const goResolver: LanguageResolver = {
  id: 'go',
  extensions: ['.go'],

  parse(content: string): ParsedFileInfo {
    const clean = stripGoComments(content);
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

    // Grouped imports: import ( "a/b" \n alias "c/d" )
    const blockRe = /import\s*\(([\s\S]*?)\)/g;
    let m: RegExpExecArray | null;
    while ((m = blockRe.exec(clean)) !== null) {
      const inner = m[1]!;
      const strRe = /"([^"]+)"/g;
      let sm: RegExpExecArray | null;
      while ((sm = strRe.exec(inner)) !== null) {
        addImp(sm[1]!);
      }
    }

    // Single imports: import "a/b" or import alias "a/b"
    const singleRe = /^import\s+(?:[A-Za-z0-9_.]+\s+)?"([^"]+)"/gm;
    while ((m = singleRe.exec(clean)) !== null) {
      addImp(m[1]!);
    }

    // Exported top-level symbols (capitalized in Go)
    const expRe = /^(?:func\s+(?:\([^)]*\)\s*)?|type\s+|var\s+|const\s+)([A-Z][A-Za-z0-9_]*)\b/gm;
    while ((m = expRe.exec(clean)) !== null) {
      const sym = m[1]!;
      if (!seenExports.has(sym)) {
        seenExports.add(sym);
        exports.push(sym);
      }
    }

    return {
      language: 'go',
      imports,
      exports
    };
  },

  resolve(specifier: string, fromFile: string, ctx: ResolverContext): string[] {
    if (!ctx.goModulePath) return [];
    const modPrefix = `${ctx.goModulePath}/`;
    if (!specifier.startsWith(modPrefix)) return [];

    const pkgDir = normalizePosixPath(specifier.slice(modPrefix.length));
    const normalizedFrom = normalizePosixPath(fromFile);
    const matches: string[] = [];

    for (const candidate of ctx.allFiles) {
      if (!candidate.endsWith('.go') || candidate.endsWith('_test.go')) continue;
      if (candidate === normalizedFrom) continue;
      if (path.posix.dirname(candidate) === pkgDir) {
        matches.push(candidate);
      }
    }

    return matches.sort();
  }
};
