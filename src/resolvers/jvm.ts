import { normalizePosixPath } from '../layers.js';
import type {
  LanguageResolver,
  ParsedFileInfo,
  ParsedImport,
  ResolverContext
} from '../types.js';

function stripJvmComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

export function extractJvmPackage(content: string): string | null {
  const clean = stripJvmComments(content);
  const m = /^\s*package\s+([A-Za-z_][A-Za-z0-9_.]*)\s*;?/m.exec(clean);
  return m ? m[1]! : null;
}

export const jvmResolver: LanguageResolver = {
  id: 'java-kotlin',
  extensions: ['.java', '.kt', '.kts'],

  parse(content: string, relPath: string): ParsedFileInfo {
    const clean = stripJvmComments(content);
    const imports: ParsedImport[] = [];
    const seen = new Set<string>();
    const exports: string[] = [];
    const seenExports = new Set<string>();

    const importRe = /^\s*import\s+(?:static\s+)?([A-Za-z_][A-Za-z0-9_.*]*)\s*;?/gm;
    let m: RegExpExecArray | null;
    while ((m = importRe.exec(clean)) !== null) {
      const spec = m[1]!;
      if (!seen.has(spec)) {
        seen.add(spec);
        imports.push({ specifier: spec });
      }
    }

    const typeRe =
      /\b(?:public\s+|open\s+|data\s+|sealed\s+|abstract\s+|final\s+)*(?:class|interface|enum|record|object)\s+([A-Za-z_][A-Za-z0-9_]*)\b/g;
    while ((m = typeRe.exec(clean)) !== null) {
      const sym = m[1]!;
      if (!seenExports.has(sym)) {
        seenExports.add(sym);
        exports.push(sym);
      }
    }

    const isKotlin = relPath.toLowerCase().endsWith('.kt') || relPath.toLowerCase().endsWith('.kts');
    return {
      language: isKotlin ? 'kotlin' : 'java',
      imports,
      exports
    };
  },

  resolve(specifier: string, fromFile: string, ctx: ResolverContext): string[] {
    if (!ctx.jvmPackageMap) return [];
    const normalizedFrom = normalizePosixPath(fromFile);

    // Wildcard import: com.acme.billing.*
    if (specifier.endsWith('.*')) {
      const pkg = specifier.slice(0, -2);
      return (ctx.jvmPackageMap.get(pkg) ?? []).filter((f) => f !== normalizedFrom);
    }

    // Specific type import: com.acme.billing.OrderService -> try exact class match in package, else package
    const lastDot = specifier.lastIndexOf('.');
    if (lastDot <= 0) return [];
    const pkg = specifier.slice(0, lastDot);
    const typeName = specifier.slice(lastDot + 1);

    const pkgFiles = ctx.jvmPackageMap.get(pkg);
    if (pkgFiles && pkgFiles.length > 0) {
      const exactMatch = pkgFiles.filter((f) => {
        const base = f.split('/').pop() ?? '';
        return base === `${typeName}.java` || base === `${typeName}.kt`;
      });
      const chosen = exactMatch.length > 0 ? exactMatch : pkgFiles;
      return chosen.filter((f) => f !== normalizedFrom);
    }

    // Handle static member import: com.acme.billing.Pricing.calc -> check outer class
    const prevDot = pkg.lastIndexOf('.');
    if (prevDot > 0) {
      const outerPkg = pkg.slice(0, prevDot);
      const outerClass = pkg.slice(prevDot + 1);
      const outerFiles = ctx.jvmPackageMap.get(outerPkg) ?? [];
      const exact = outerFiles.filter((f) => {
        const base = f.split('/').pop() ?? '';
        return base === `${outerClass}.java` || base === `${outerClass}.kt`;
      });
      return exact.filter((f) => f !== normalizedFrom);
    }

    return [];
  }
};
