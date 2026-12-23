import path from 'node:path';
import { normalizePosixPath } from '../layers.js';
import type {
  LanguageResolver,
  ParsedFileInfo,
  ParsedImport,
  ResolverContext
} from '../types.js';

function stripPythonCommentsAndDocstrings(source: string): string {
  // Remove triple-quoted strings first, then line comments
  const withoutTriple = source.replace(/("""[\s\S]*?"""|'''[\s\S]*?''')/g, '');
  return withoutTriple
    .split('\n')
    .map((line) => {
      let inSingle = false;
      let inDouble = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i]!;
        if (ch === '\\') {
          i++;
          continue;
        }
        if (ch === "'" && !inDouble) inSingle = !inSingle;
        else if (ch === '"' && !inSingle) inDouble = !inDouble;
        else if (ch === '#' && !inSingle && !inDouble) {
          return line.slice(0, i);
        }
      }
      return line;
    })
    .join('\n');
}

export const pythonResolver: LanguageResolver = {
  id: 'python',
  extensions: ['.py'],

  parse(content: string): ParsedFileInfo {
    const clean = stripPythonCommentsAndDocstrings(content);
    const imports: ParsedImport[] = [];
    const seenImports = new Set<string>();
    const exports: string[] = [];
    const seenExports = new Set<string>();

    const addImp = (spec: string): void => {
      const trimmed = spec.trim();
      if (trimmed && !seenImports.has(trimmed)) {
        seenImports.add(trimmed);
        imports.push({ specifier: trimmed });
      }
    };

    const lines = clean.split('\n');
    for (const rawLine of lines) {
      const line = rawLine.trim();

      // from .foo.bar import baz, qux
      const fromMatch = /^from\s+(\.+[A-Za-z0-9_.]*|[A-Za-z_][A-Za-z0-9_.]*)\s+import\s+(.+)$/.exec(
        line
      );
      if (fromMatch) {
        const mod = fromMatch[1]!;
        const importedList = fromMatch[2]!.replace(/[()]/g, '');
        addImp(mod);
        // Also capture submodules for `from . import utils`
        if (/^\.+$/.test(mod)) {
          for (const part of importedList.split(',')) {
            const name = part.trim().split(/\s+as\s+/)[0]?.trim();
            if (name && name !== '*') {
              addImp(`${mod}${name}`);
            }
          }
        }
        continue;
      }

      // import a.b, c.d as e
      const importMatch = /^import\s+(.+)$/.exec(line);
      if (importMatch) {
        for (const part of importMatch[1]!.split(',')) {
          const mod = part.trim().split(/\s+as\s+/)[0]?.trim();
          if (mod) addImp(mod);
        }
        continue;
      }

      // Top-level exported def / async def / class (unindented, not private _)
      const exportMatch = /^(?:async\s+def|def|class)\s+([A-Za-z][A-Za-z0-9_]*)\b/.exec(rawLine);
      if (exportMatch && !exportMatch[1]!.startsWith('_')) {
        const name = exportMatch[1]!;
        if (!seenExports.has(name)) {
          seenExports.add(name);
          exports.push(name);
        }
      }
    }

    return {
      language: 'python',
      imports,
      exports
    };
  },

  resolve(specifier: string, fromFile: string, ctx: ResolverContext): string[] {
    const normalizedFrom = normalizePosixPath(fromFile);
    const fromDir = path.posix.dirname(normalizedFrom);

    const tryPythonPath = (basePath: string): string | null => {
      const clean = normalizePosixPath(basePath);
      if (ctx.allFiles.has(`${clean}.py`)) return `${clean}.py`;
      if (ctx.allFiles.has(`${clean}/__init__.py`)) return `${clean}/__init__.py`;
      return null;
    };

    // Relative Python imports: ., .., .utils, ..models.user
    const relMatch = /^(\.+)(.*)$/.exec(specifier);
    if (relMatch) {
      const dots = relMatch[1]!.length;
      const rest = relMatch[2]!;
      let targetDir = fromDir;
      for (let i = 1; i < dots; i++) {
        targetDir = path.posix.dirname(targetDir);
      }
      if (!rest) {
        const initPath = normalizePosixPath(path.posix.join(targetDir, '__init__.py'));
        return ctx.allFiles.has(initPath) ? [initPath] : [];
      }
      const relSub = rest.replace(/\./g, '/');
      const hit = tryPythonPath(path.posix.join(targetDir, relSub));
      return hit ? [hit] : [];
    }

    // Absolute intra-repo imports (repo root or src/ layout)
    const modPath = specifier.replace(/\./g, '/');
    const direct =
      tryPythonPath(modPath) ?? tryPythonPath(path.posix.join('src', modPath));
    return direct ? [direct] : [];
  }
};
