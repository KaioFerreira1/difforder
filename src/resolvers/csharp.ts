import { normalizePosixPath } from '../layers.js';
import type {
  LanguageResolver,
  ParsedFileInfo,
  ParsedImport,
  ResolverContext
} from '../types.js';

function stripCSharpComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

export function extractCSharpNamespace(content: string): string | null {
  const clean = stripCSharpComments(content);
  const m = /\bnamespace\s+([A-Za-z_][A-Za-z0-9_.]*)\s*[;{]/.exec(clean);
  return m ? m[1]! : null;
}

export const csharpResolver: LanguageResolver = {
  id: 'csharp',
  extensions: ['.cs'],

  parse(content: string): ParsedFileInfo {
    const clean = stripCSharpComments(content);
    const imports: ParsedImport[] = [];
    const seen = new Set<string>();
    const exports: string[] = [];
    const seenExports = new Set<string>();

    const usingRe = /^\s*(?:global\s+)?using\s+(?:static\s+)?(?:[A-Za-z_][A-Za-z0-9_]*\s*=\s*)?([A-Za-z_][A-Za-z0-9_.]*)\s*;/gm;
    let m: RegExpExecArray | null;
    while ((m = usingRe.exec(clean)) !== null) {
      const ns = m[1]!;
      if (!seen.has(ns)) {
        seen.add(ns);
        imports.push({ specifier: ns });
      }
    }

    const typeRe =
      /\bpublic\s+(?:(?:static|abstract|sealed|partial|readonly)\s+)*(?:class|interface|struct|record|enum)\s+([A-Za-z_][A-Za-z0-9_]*)\b/g;
    while ((m = typeRe.exec(clean)) !== null) {
      const sym = m[1]!;
      if (!seenExports.has(sym)) {
        seenExports.add(sym);
        exports.push(sym);
      }
    }

    return {
      language: 'csharp',
      imports,
      exports
    };
  },

  resolve(specifier: string, fromFile: string, ctx: ResolverContext): string[] {
    if (!ctx.csharpNamespaceMap) return [];
    const files = ctx.csharpNamespaceMap.get(specifier);
    if (!files) return [];
    const normalizedFrom = normalizePosixPath(fromFile);
    return files.filter((f) => f !== normalizedFrom);
  }
};
