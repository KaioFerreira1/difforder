import path from 'node:path';
import { normalizePosixPath } from '../layers.js';
import type {
  LanguageResolver,
  ParsedFileInfo,
  ParsedImport,
  ResolverContext
} from '../types.js';

function stripPhpComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/#[^\n]*/g, '');
}

export function extractPhpNamespace(content: string): string | null {
  const clean = stripPhpComments(content);
  const m = /\bnamespace\s+([A-Za-z_][A-Za-z0-9_\\]*)\s*[;{]/.exec(clean);
  return m ? m[1]! : null;
}

export const phpResolver: LanguageResolver = {
  id: 'php',
  extensions: ['.php'],

  parse(content: string): ParsedFileInfo {
    const clean = stripPhpComments(content);
    const imports: ParsedImport[] = [];
    const seen = new Set<string>();
    const exports: string[] = [];
    const seenExports = new Set<string>();

    // `use App\Services\OrderService;` or `use App\Models\{User, Order};`
    const groupUseRe = /^\s*use\s+([A-Za-z_][A-Za-z0-9_\\]*)\\\{([^}]+)\}\s*;/gm;
    let m: RegExpExecArray | null;
    while ((m = groupUseRe.exec(clean)) !== null) {
      const prefix = m[1]!;
      for (const part of m[2]!.split(',')) {
        const sym = part.trim().split(/\s+as\s+/i)[0]?.trim();
        if (sym) {
          const full = `${prefix}\\${sym}`;
          if (!seen.has(full)) {
            seen.add(full);
            imports.push({ specifier: full });
          }
        }
      }
    }

    const useRe = /^\s*use\s+(?:function\s+|const\s+)?\\?([A-Za-z_][A-Za-z0-9_\\]*)(?:\s+as\s+[A-Za-z_][A-Za-z0-9_]*)?\s*;/gm;
    while ((m = useRe.exec(clean)) !== null) {
      const spec = m[1]!;
      if (!seen.has(spec)) {
        seen.add(spec);
        imports.push({ specifier: spec });
      }
    }

    const reqRe = /\b(?:require|require_once|include|include_once)\s*\(?\s*['"]([^'"]+)['"]\s*\)?/g;
    while ((m = reqRe.exec(clean)) !== null) {
      const spec = `file:${m[1]!}`;
      if (!seen.has(spec)) {
        seen.add(spec);
        imports.push({ specifier: spec });
      }
    }

    const symRe =
      /\b(?:final\s+|abstract\s+|readonly\s+)*(?:class|interface|trait|enum)\s+([A-Za-z_][A-Za-z0-9_]*)\b/g;
    while ((m = symRe.exec(clean)) !== null) {
      const sym = m[1]!;
      if (!seenExports.has(sym)) {
        seenExports.add(sym);
        exports.push(sym);
      }
    }

    return {
      language: 'php',
      imports,
      exports
    };
  },

  resolve(specifier: string, fromFile: string, ctx: ResolverContext): string[] {
    const normalizedFrom = normalizePosixPath(fromFile);
    const fromDir = path.posix.dirname(normalizedFrom);

    if (specifier.startsWith('file:')) {
      const rel = specifier.slice(5);
      const joined = normalizePosixPath(path.posix.join(fromDir, rel));
      if (ctx.allFiles.has(joined) && joined !== normalizedFrom) return [joined];
      return [];
    }

    // PSR-4 mapping from composer.json (e.g. "App\\": "app/")
    if (ctx.phpPsr4Map) {
      for (const [prefix, dir] of ctx.phpPsr4Map.entries()) {
        if (specifier.startsWith(prefix)) {
          const rest = specifier.slice(prefix.length).replace(/\\/g, '/');
          const candidate = normalizePosixPath(path.posix.join(dir, `${rest}.php`));
          if (ctx.allFiles.has(candidate) && candidate !== normalizedFrom) {
            return [candidate];
          }
        }
      }
    }

    // Fallback: match against extracted PHP namespace map
    if (ctx.phpNamespaceMap) {
      const lastSlash = specifier.lastIndexOf('\\');
      if (lastSlash > 0) {
        const ns = specifier.slice(0, lastSlash);
        const className = specifier.slice(lastSlash + 1);
        const files = ctx.phpNamespaceMap.get(ns) ?? [];
        const exact = files.filter((f) => (f.split('/').pop() ?? '') === `${className}.php`);
        const chosen = exact.length > 0 ? exact : files;
        return chosen.filter((f) => f !== normalizedFrom);
      }
    }

    return [];
  }
};
