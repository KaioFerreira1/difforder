import path from 'node:path';
import type { LanguageResolver, ParsedFileInfo, ResolverContext } from '../types.js';

const posix = path.posix;

function parsed(language: string, imports: string[], names: string[]): ParsedFileInfo {
  return {
    language, imports: [...new Set(imports)].map((specifier) => ({ specifier })),
    exports: [...new Set(names)]
  };
}

function clean(source: string): string {
  return source.replace(/"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    (token) => token.startsWith('/') || token.startsWith('"""') || token.startsWith("'''")
      ? token.replace(/[^\n]/g, ' ') : token);
}

function matches(source: string, regex: RegExp): string[] {
  return [...source.matchAll(regex)].map((m) => m[1]!);
}

function lookup(files: string[] | undefined, from: string) {
  return files?.filter((file) => file !== from) ?? [];
}

export const cFamilyResolver: LanguageResolver = {
  id: 'c-cpp',
  extensions: ['.c', '.h', '.cc', '.cpp', '.cxx', '.hh', '.hpp', '.hxx', '.inl', '.ipp', '.cppm', '.ixx'],
  parse(source, file) {
    const text = clean(source);
    const imports = matches(text, /^\s*#\s*include\s*["<]([^">\r\n]+)[">]/gm);
    for (const name of matches(text, /^\s*(?:export\s+)?import\s+([\w.:]+)\s*;/gm)) {
      imports.push('module:' + name);
    }
    return parsed(/\.[ch]$/.test(file) ? 'c' : 'cpp', imports, [
      ...matches(text, /^\s*(?:export\s+)?(?:typedef\s+)?(?:class|struct|enum(?:\s+class)?|union)\s+([A-Za-z_]\w*)/gm),
      ...matches(text, /^\s*#\s*define\s+([A-Za-z_]\w*)/gm)
    ]);
  },
  resolve(spec, from, ctx) {
    if (spec.startsWith('module:')) return lookup(ctx.cppModules?.get(spec.slice(7)), from);
    for (const dir of [posix.dirname(from), '.', 'include', 'src']) {
      const file = posix.join(dir, spec);
      if (ctx.allFiles.has(file)) return [file];
    }
    return [];
  }
};

export const dartResolver: LanguageResolver = {
  id: 'dart',
  extensions: ['.dart'],
  parse(source) {
    const text = clean(source);
    return parsed('dart',
      matches(text, /^\s*(?:import|export|part)\s+['"]([^'"\r\n]+)['"]/gm),
      matches(text, /^\s*(?:(?:abstract|final|base|sealed|interface)\s+)*(?:class|mixin|enum|extension|typedef)\s+([A-Za-z]\w*)/gm));
  },
  resolve(spec, from, ctx) {
    if (spec.startsWith('dart:')) return [];
    const pkg = /^package:([^/]+)\/(.+)$/.exec(spec);
    const dir = pkg ? ctx.dartPackages?.get(pkg[1]!) : posix.dirname(from);
    if (!dir) return [];
    const target = posix.join(dir, pkg ? pkg[2]! : spec);
    return ctx.allFiles.has(target) ? [target] : [];
  }
};

export const swiftResolver: LanguageResolver = {
  id: 'swift',
  extensions: ['.swift'],
  parse(source) {
    const text = clean(source);
    return parsed('swift',
      matches(text, /^\s*(?:@\w+\s+)*(?:(?:public|internal|private)\s+)?import\s+(?:(?:class|enum|struct|func|var|let|typealias|protocol)\s+)?(\w+)/gm),
      matches(text, /^\s*(?:public|open)\s+(?:(?:final|static|indirect)\s+)*(?:class|struct|enum|func|actor|protocol|typealias)\s+(\w+)/gm));
  },
  resolve(spec, from, ctx) {
    return lookup(ctx.swiftTargets?.get(spec), from);
  }
};

function elixirSource(source: string): string {
  return source.replace(/"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|#[^\n]*/g, ' ');
}

export const elixirResolver: LanguageResolver = {
  id: 'elixir',
  extensions: ['.ex', '.exs'],
  parse(source) {
    const text = elixirSource(source);
    const imports: string[] = [];
    for (const m of text.matchAll(/^\s*(?:alias|import|require|use)\s+([A-Z]\w*(?:\.[A-Z]\w*)*)(?:\.\{([^}]+)\})?/gm)) {
      if (m[2]) {
        for (const part of m[2].split(',')) imports.push(m[1] + '.' + part.trim());
      } else imports.push(m[1]!);
    }
    return parsed('elixir', imports, matches(text, /^\s*(?:def|defmacro)\s+([a-z]\w*[?!]?)/gm));
  },
  resolve(spec, from, ctx) {
    return lookup(ctx.elixirModules?.get(spec), from);
  }
};

function append(map: Map<string, string[]>, name: string, file: string) {
  const list = map.get(name) ?? [];
  list.push(file);
  map.set(name, list);
}

/** Build indexes once per snapshot. Manifest paths are virtual lookups against
 * allFiles, never filesystem reads or executable configuration. */
export function indexModules(ctx: ResolverContext): void {
  ctx.swiftTargets = new Map();
  ctx.cppModules = new Map();
  ctx.dartPackages = new Map();
  ctx.elixirModules = new Map();
  ctx.luaTree = new Map();
  ctx.luaAliases = new Map();
  for (const file of ctx.allFiles) {
    const swift = /(?:^|\/)Sources\/([^/]+)\/.+\.swift$/.exec(file);
    if (swift) append(ctx.swiftTargets, swift[1]!, file);
    if (/\.(?:ixx|cppm|cpp|cc|cxx)$/.test(file)) {
      const name = /^\s*export\s+module\s+([\w.:]+)\s*;/m.exec(clean(ctx.readFile(file) ?? ''));
      if (name) append(ctx.cppModules, name[1]!, file);
    }
    if (/\.exs?$/.test(file)) {
      const names = matches(elixirSource(ctx.readFile(file) ?? ''), /^\s*defmodule\s+([A-Z][\w.]*)/gm);
      for (const name of names) append(ctx.elixirModules, name, file);
    }
    if (posix.basename(file) === 'pubspec.yaml') {
      const name = /^name:\s*['"]?([\w-]+)/m.exec(ctx.readFile(file) ?? '');
      if (name) ctx.dartPackages.set(name[1]!, posix.join(posix.dirname(file), 'lib'));
    }
    if (posix.basename(file) === '.luaurc' || file.endsWith('.project.json')) {
      const dir = posix.dirname(file);
      try {
        const json = JSON.parse(ctx.readFile(file) ?? '{}');
        if (posix.basename(file) === '.luaurc') {
          for (const [name, value] of Object.entries(json.aliases ?? {})) {
            if (typeof value === 'string') ctx.luaAliases.set(posix.join(dir, name), posix.join(dir, value));
          }
        } else {
          const visit = (node: unknown, prefix: string, depth: number): void => {
            if (!node || typeof node !== 'object' || depth > 64) return;
            for (const [key, value] of Object.entries(node)) {
              if (key === '$path' && typeof value === 'string') {
                ctx.luaTree!.set(prefix, posix.join(dir, value));
              } else if (!key.startsWith('$')) visit(value, posix.join(prefix, key), depth + 1);
            }
          };
          visit(json.tree, '', 0);
        }
      } catch {
        // Optional manifest. A malformed one must not prevent other imports resolving.
      }
    }
  }
}
