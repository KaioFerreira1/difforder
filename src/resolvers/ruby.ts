import path from 'node:path';
import { normalizePosixPath } from '../layers.js';
import type {
  LanguageResolver,
  ParsedFileInfo,
  ParsedImport,
  ResolverContext
} from '../types.js';

function stripRubyComments(source: string): string {
  return source
    .replace(/^=begin[\s\S]*?^=end\s*$/gm, '')
    .replace(/#[^\n]*/g, '');
}

export const rubyResolver: LanguageResolver = {
  id: 'ruby',
  extensions: ['.rb'],

  parse(content: string): ParsedFileInfo {
    const clean = stripRubyComments(content);
    const imports: ParsedImport[] = [];
    const seen = new Set<string>();
    const exports: string[] = [];
    const seenExports = new Set<string>();

    const reqRelRe = /\brequire_relative\s*\(?\s*['"]([^'"]+)['"]\s*\)?/g;
    let m: RegExpExecArray | null;
    while ((m = reqRelRe.exec(clean)) !== null) {
      const spec = `rel:${m[1]!}`;
      if (!seen.has(spec)) {
        seen.add(spec);
        imports.push({ specifier: spec });
      }
    }

    const reqRe = /\brequire\s*\(?\s*['"]([^'"]+)['"]\s*\)?/g;
    while ((m = reqRe.exec(clean)) !== null) {
      const spec = m[1]!;
      if (!seen.has(spec)) {
        seen.add(spec);
        imports.push({ specifier: spec });
      }
    }

    const symRe = /^\s*(?:class|module)\s+([A-Z][A-Za-z0-9_:]*)/gm;
    while ((m = symRe.exec(clean)) !== null) {
      const sym = m[1]!;
      if (!seenExports.has(sym)) {
        seenExports.add(sym);
        exports.push(sym);
      }
    }

    return {
      language: 'ruby',
      imports,
      exports
    };
  },

  resolve(specifier: string, fromFile: string, ctx: ResolverContext): string[] {
    const normalizedFrom = normalizePosixPath(fromFile);
    const fromDir = path.posix.dirname(normalizedFrom);

    const tryRb = (candidate: string): string | null => {
      const clean = normalizePosixPath(candidate);
      if (ctx.allFiles.has(clean)) return clean;
      if (ctx.allFiles.has(`${clean}.rb`)) return `${clean}.rb`;
      return null;
    };

    if (specifier.startsWith('rel:')) {
      const relTarget = specifier.slice(4);
      const hit = tryRb(path.posix.join(fromDir, relTarget));
      return hit && hit !== normalizedFrom ? [hit] : [];
    }

    const candidates = [
      specifier,
      path.posix.join('lib', specifier),
      path.posix.join('app', specifier),
      path.posix.join('app/models', specifier),
      path.posix.join('app/services', specifier)
    ];

    for (const c of candidates) {
      const hit = tryRb(c);
      if (hit && hit !== normalizedFrom) return [hit];
    }

    return [];
  }
};
