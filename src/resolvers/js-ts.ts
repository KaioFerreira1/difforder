import path from 'node:path';
import { normalizePosixPath } from '../layers.js';
import type {
  LanguageResolver,
  ParsedFileInfo,
  ParsedImport,
  ResolverContext
} from '../types.js';

interface Token {
  type: 'ident' | 'string' | 'punct';
  value: string;
}

const JS_TS_EXTENSIONS = [
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs'
] as const;

const RESOLUTION_EXTENSIONS = [
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.d.ts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.vue',
  '.svelte',
  '.json'
];

const JS_TO_TS_EXT_MAP: Record<string, string[]> = {
  '.js': ['.ts', '.tsx', '.d.ts', '.js', '.jsx'],
  '.jsx': ['.tsx', '.ts', '.jsx', '.js'],
  '.mjs': ['.mts', '.d.mts', '.mjs'],
  '.cjs': ['.cts', '.d.cts', '.cjs']
};

const REGEX_PRECEDING_KEYWORDS = new Set([
  'return',
  'case',
  'throw',
  'in',
  'of',
  'typeof',
  'void',
  'delete',
  'new',
  'yield',
  'await',
  'else',
  'do',
  'export',
  'default'
]);

const REGEX_PRECEDING_PUNCT = new Set([
  '(',
  '[',
  '{',
  ',',
  ';',
  ':',
  '?',
  '=',
  '!',
  '&',
  '|',
  '^',
  '~',
  '+',
  '-',
  '*',
  '%',
  '<',
  '>'
]);

function canStartRegex(prevToken: Token | undefined): boolean {
  if (!prevToken) return true;
  if (prevToken.type === 'punct') {
    return REGEX_PRECEDING_PUNCT.has(prevToken.value);
  }
  if (prevToken.type === 'ident') {
    return REGEX_PRECEDING_KEYWORDS.has(prevToken.value);
  }
  return false;
}

/**
 * Lightweight JS/TS lexer that strips comments and properly tokenizes strings,
 * regex literals, and template literals so imports inside them are never matched.
 */
function tokenizeJsTs(source: string): Token[] {
  const tokens: Token[] = [];
  const len = source.length;
  let i = 0;

  while (i < len) {
    const ch = source[i]!;

    // Whitespace
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      i++;
      continue;
    }

    // Line comment
    if (ch === '/' && source[i + 1] === '/') {
      i += 2;
      while (i < len && source[i] !== '\n') i++;
      continue;
    }

    // Block comment
    if (ch === '/' && source[i + 1] === '*') {
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) i++;
      i += 2;
      continue;
    }

    // Regex literal (e.g. /"/g or /\/+$/) so quotes inside regexes never confuse string parsing
    if (ch === '/' && canStartRegex(tokens[tokens.length - 1])) {
      let j = i + 1;
      let inClass = false;
      let closed = false;
      while (j < len && source[j] !== '\n') {
        const rc = source[j]!;
        if (rc === '\\') {
          j += 2;
          continue;
        }
        if (rc === '[') inClass = true;
        else if (rc === ']') inClass = false;
        else if (rc === '/' && !inClass) {
          j++;
          while (j < len && /[a-z]/i.test(source[j]!)) j++;
          closed = true;
          break;
        }
        j++;
      }
      if (closed) {
        tokens.push({ type: 'punct', value: '/re/' });
        i = j;
        continue;
      }
    }

    // Single or double quoted string
    if (ch === "'" || ch === '"') {
      const quote = ch;
      i++;
      let value = '';
      while (i < len && source[i] !== quote) {
        if (source[i] === '\\' && i + 1 < len) {
          value += source[i + 1];
          i += 2;
        } else {
          value += source[i];
          i++;
        }
      }
      i++; // closing quote
      tokens.push({ type: 'string', value });
      continue;
    }

    // Template literal (consume safely without confusing inner text with imports)
    if (ch === '`') {
      i++;
      let depth = 0;
      while (i < len) {
        if (source[i] === '\\') {
          i += 2;
          continue;
        }
        if (source[i] === '`' && depth === 0) {
          i++;
          break;
        }
        if (source[i] === '$' && source[i + 1] === '{') {
          depth++;
          i += 2;
          continue;
        }
        if (source[i] === '}' && depth > 0) {
          depth--;
          i++;
          continue;
        }
        i++;
      }
      tokens.push({ type: 'punct', value: '`' });
      continue;
    }

    // Identifiers and keywords
    if (/[A-Za-z_$]/.test(ch)) {
      let start = i;
      i++;
      while (i < len && /[A-Za-z0-9_$]/.test(source[i]!)) i++;
      tokens.push({ type: 'ident', value: source.slice(start, i) });
      continue;
    }

    // Punctuation
    tokens.push({ type: 'punct', value: ch });
    i++;
  }

  return tokens;
}

/** Imported names are those on the exporting side of an alias. Only inspect
 * bindings for the edge being checked, never comments or unrelated identifiers. */
export function jsImportedNames(source: string, specifier: string): Set<string> {
  const tokens = tokenizeJsTs(source);
  const names = new Set<string>();
  const namespaces = new Set<string>();
  const bindings = (start: number, end: number, commonJs = false): void => {
    let i = start;
    if (tokens[i]?.value === 'type' && tokens[i + 1]?.value !== ',' && i + 1 < end) i++;
    if (tokens[i]?.type === 'ident' && i < end) {
      if (commonJs) namespaces.add(tokens[i]!.value);
      else names.add('default');
      i++;
      if (tokens[i]?.value === ',') i++;
    }
    if (tokens[i]?.value === '*' && tokens[i + 1]?.value === 'as') {
      if (tokens[i + 2]) namespaces.add(tokens[i + 2]!.value);
      return;
    }
    if (tokens[i]?.value !== '{') return;
    for (i++; i < end && tokens[i]?.value !== '}'; i++) {
      if (tokens[i]?.value === 'type' && tokens[i + 1]?.type === 'ident' && tokens[i + 1]?.value !== 'as') i++;
      if (tokens[i]?.type === 'ident' || tokens[i]?.type === 'string') names.add(tokens[i]!.value);
      while (i < end && tokens[i]?.value !== ',' && tokens[i]?.value !== '}') i++;
    }
  };
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (token.type !== 'string' || token.value !== specifier) continue;
    if (tokens[i - 1]?.value === 'from') {
      let start = i - 2;
      while (start >= 0 && !['import', 'export', ';'].includes(tokens[start]!.value)) start--;
      if (start >= 0 && tokens[start]?.value !== ';') bindings(start + 1, i - 1);
    } else if (tokens[i - 1]?.value === '(' && ['require', 'import'].includes(tokens[i - 2]?.value ?? '')) {
      if (tokens[i + 2]?.value === '.' && tokens[i + 3]) names.add(tokens[i + 3]!.value);
      let assign = i - 3;
      if (tokens[assign]?.value === 'await') assign--;
      if (tokens[assign]?.value === '=') {
        let start = assign - 1;
        if (tokens[start]?.value === '}') while (start > 0 && tokens[start]?.value !== '{') start--;
        if (start >= 0) bindings(start, assign, true);
      }
    }
  }
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i]!.type !== 'ident' || !namespaces.has(tokens[i]!.value)) continue;
    const j = i + (tokens[i + 1]?.value === '?' ? 2 : 1);
    if (tokens[j]?.value === '.' && tokens[j + 1]?.type === 'ident') names.add(tokens[j + 1]!.value);
    if (tokens[j]?.value === '[' && tokens[j + 1]?.type === 'string') names.add(tokens[j + 1]!.value);
  }
  return names;
}

function addUniqueImport(
  imports: ParsedImport[],
  seen: Set<string>,
  specifier: string,
  isTypeOnly = false
): void {
  const key = `${specifier}|${isTypeOnly ? 't' : 'v'}`;
  if (!seen.has(key) && specifier.trim().length > 0) {
    seen.add(key);
    imports.push({ specifier, isTypeOnly });
  }
}

export function parseJsTsSource(source: string): ParsedFileInfo {
  const tokens = tokenizeJsTs(source);
  const imports: ParsedImport[] = [];
  const seenImports = new Set<string>();
  const exports: string[] = [];
  const seenExports = new Set<string>();

  const addExport = (name: string): void => {
    if (name && !seenExports.has(name)) {
      seenExports.add(name);
      exports.push(name);
    }
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    const prev = i > 0 ? tokens[i - 1] : undefined;

    // Static / dynamic / side-effect import
    if (tok.type === 'ident' && tok.value === 'import' && prev?.value !== '.') {
      const next = tokens[i + 1];
      if (!next) continue;

      // Dynamic import('spec')
      if (next.type === 'punct' && next.value === '(') {
        const arg = tokens[i + 2];
        const close = tokens[i + 3];
        if (arg?.type === 'string' && close?.value === ')') {
          addUniqueImport(imports, seenImports, arg.value, false);
          i += 3;
        }
        continue;
      }

      // Side-effect import 'spec'
      if (next.type === 'string') {
        addUniqueImport(imports, seenImports, next.value, false);
        i += 1;
        continue;
      }

      // import [type] ... from 'spec'
      let isTypeOnly = false;
      let j = i + 1;
      if (tokens[j]?.type === 'ident' && tokens[j]!.value === 'type') {
        isTypeOnly = true;
        j++;
      }

      let braceDepth = 0;
      const limit = Math.min(tokens.length, i + 200);
      while (j < limit) {
        const cur = tokens[j]!;
        if (cur.value === '{') braceDepth++;
        else if (cur.value === '}') braceDepth = Math.max(0, braceDepth - 1);
        else if (cur.value === ';' && braceDepth === 0) break;
        else if (
          braceDepth === 0 &&
          cur.type === 'ident' &&
          cur.value === 'from' &&
          tokens[j + 1]?.type === 'string'
        ) {
          addUniqueImport(imports, seenImports, tokens[j + 1]!.value, isTypeOnly);
          i = j + 1;
          break;
        }
        j++;
      }
      continue;
    }

    // require('spec')
    if (
      tok.type === 'ident' &&
      tok.value === 'require' &&
      prev?.value !== '.' &&
      tokens[i + 1]?.value === '(' &&
      tokens[i + 2]?.type === 'string' &&
      tokens[i + 3]?.value === ')'
    ) {
      addUniqueImport(imports, seenImports, tokens[i + 2]!.value, false);
      i += 3;
      continue;
    }

    // Export declarations & re-exports
    if (tok.type === 'ident' && tok.value === 'export' && prev?.value !== '.') {
      let j = i + 1;
      let isTypeOnly = false;
      if (tokens[j]?.type === 'ident' && tokens[j]!.value === 'type') {
        isTypeOnly = true;
        j++;
      }

      // export * [as ns] from 'spec'
      if (tokens[j]?.value === '*') {
        let k = j + 1;
        if (tokens[k]?.type === 'ident' && tokens[k]!.value === 'as') {
          if (tokens[k + 1]?.type === 'ident') {
            addExport(tokens[k + 1]!.value);
          }
          k += 2;
        }
        if (
          tokens[k]?.type === 'ident' &&
          tokens[k]!.value === 'from' &&
          tokens[k + 1]?.type === 'string'
        ) {
          addUniqueImport(imports, seenImports, tokens[k + 1]!.value, isTypeOnly);
          i = k + 1;
        }
        continue;
      }

      // export { a, b as c } [from 'spec']
      if (tokens[j]?.value === '{') {
        let k = j + 1;
        const exportedNames: string[] = [];
        while (k < tokens.length && tokens[k]!.value !== '}') {
          if (tokens[k]!.type === 'ident' && tokens[k]!.value !== 'type') {
            if (tokens[k + 1]?.type === 'ident' && tokens[k + 1]!.value === 'as') {
              if (tokens[k + 2]?.type === 'ident') {
                exportedNames.push(tokens[k + 2]!.value);
              }
              k += 3;
              continue;
            }
            exportedNames.push(tokens[k]!.value);
          }
          k++;
        }
        for (const name of exportedNames) addExport(name);
        if (
          tokens[k + 1]?.type === 'ident' &&
          tokens[k + 1]!.value === 'from' &&
          tokens[k + 2]?.type === 'string'
        ) {
          addUniqueImport(imports, seenImports, tokens[k + 2]!.value, isTypeOnly);
          i = k + 2;
        }
        continue;
      }

      // export [default] [declare] [async] [abstract] (function|class|interface|type|enum|const|let|var) Name
      let k = i + 1;
      let isDefault = false;
      while (
        k < tokens.length &&
        tokens[k]!.type === 'ident' &&
        ['default', 'declare', 'async', 'abstract', 'const'].includes(tokens[k]!.value)
      ) {
        if (tokens[k]!.value === 'default') isDefault = true;
        if (tokens[k]!.value === 'const' && tokens[k + 1]?.value !== 'enum') {
          break;
        }
        k++;
      }

      const decl = tokens[k];
      if (
        decl?.type === 'ident' &&
        ['function', 'class', 'interface', 'type', 'enum', 'const', 'let', 'var'].includes(
          decl.value
        )
      ) {
        let nameIdx = k + 1;
        if (tokens[nameIdx]?.value === '*') nameIdx++; // generator function*
        const nameTok = tokens[nameIdx];
        if (isDefault) addExport('default');
        else if (nameTok?.type === 'ident') addExport(nameTok.value);
      } else if (isDefault) {
        addExport('default');
      }
    }
  }

  return {
    language: 'typescript/javascript',
    imports,
    exports
  };
}

function tryResolveCandidate(
  candidatePosix: string,
  allFiles: Set<string>
): string | null {
  const clean = normalizePosixPath(candidatePosix);
  if (allFiles.has(clean)) {
    return clean;
  }

  // Handle ESM .js -> .ts/.tsx mapping (NodeNext TypeScript imports)
  const ext = path.posix.extname(clean);
  if (ext && JS_TO_TS_EXT_MAP[ext]) {
    const stem = clean.slice(0, -ext.length);
    for (const mappedExt of JS_TO_TS_EXT_MAP[ext]!) {
      const candidate = stem + mappedExt;
      if (allFiles.has(candidate)) {
        return candidate;
      }
    }
  }

  // Try appending extensions
  for (const tryExt of RESOLUTION_EXTENSIONS) {
    const withExt = clean + tryExt;
    if (allFiles.has(withExt)) {
      return withExt;
    }
  }

  // Try directory index files
  for (const tryExt of RESOLUTION_EXTENSIONS) {
    const idx = `${clean}/index${tryExt}`;
    if (allFiles.has(idx)) {
      return idx;
    }
  }

  return null;
}

export const jsTsResolver: LanguageResolver = {
  id: 'js-ts',
  extensions: JS_TS_EXTENSIONS,

  parse(content: string): ParsedFileInfo {
    return parseJsTsSource(content);
  },

  resolve(specifier: string, fromFile: string, ctx: ResolverContext): string[] {
    const cleaned = specifier.split('?')[0]!.split('#')[0]!;
    if (!cleaned) return [];

    // 1. Relative imports
    if (cleaned.startsWith('.')) {
      const fromDir = path.posix.dirname(normalizePosixPath(fromFile));
      const joined = path.posix.normalize(path.posix.join(fromDir, cleaned));
      const hit = tryResolveCandidate(joined, ctx.allFiles);
      return hit ? [hit] : [];
    }

    // 2. tsconfig/jsconfig paths aliases (e.g. @/components/Foo)
    if (ctx.tsconfigPaths) {
      for (const rule of ctx.tsconfigPaths.paths) {
        const starIdx = rule.pattern.indexOf('*');
        if (starIdx === -1) {
          if (cleaned === rule.pattern) {
            for (const target of rule.targets) {
              const joined = path.posix.normalize(
                path.posix.join(ctx.tsconfigPaths.baseUrl, target)
              );
              const hit = tryResolveCandidate(joined, ctx.allFiles);
              if (hit) return [hit];
            }
          }
        } else {
          const prefix = rule.pattern.slice(0, starIdx);
          const suffix = rule.pattern.slice(starIdx + 1);
          if (
            cleaned.startsWith(prefix) &&
            cleaned.endsWith(suffix) &&
            cleaned.length >= prefix.length + suffix.length
          ) {
            const matched = cleaned.slice(prefix.length, cleaned.length - suffix.length);
            for (const target of rule.targets) {
              const replaced = target.replace('*', matched);
              const joined = path.posix.normalize(
                path.posix.join(ctx.tsconfigPaths.baseUrl, replaced)
              );
              const hit = tryResolveCandidate(joined, ctx.allFiles);
              if (hit) return [hit];
            }
          }
        }
      }

      // BaseUrl non-relative resolution (e.g. baseUrl: "src", import "utils/math")
      if (ctx.tsconfigPaths.baseUrl && ctx.tsconfigPaths.baseUrl !== '.') {
        const joined = path.posix.normalize(
          path.posix.join(ctx.tsconfigPaths.baseUrl, cleaned)
        );
        const hit = tryResolveCandidate(joined, ctx.allFiles);
        if (hit) return [hit];
      }
    }

    // 3. Monorepo workspace package resolution (e.g. @acme/shared -> packages/shared/src/index.ts)
    if (ctx.workspacePackages) {
      const exactEntry = ctx.workspacePackages.get(cleaned);
      if (exactEntry) {
        const hit = tryResolveCandidate(exactEntry, ctx.allFiles);
        if (hit) return [hit];
      }

      // Subpath import into workspace package (e.g. @acme/shared/utils)
      for (const [pkgName, entryPath] of ctx.workspacePackages.entries()) {
        if (cleaned.startsWith(`${pkgName}/`)) {
          const sub = cleaned.slice(pkgName.length + 1);
          const pkgRoot = path.posix.dirname(entryPath);
          const hit =
            tryResolveCandidate(path.posix.join(pkgRoot, sub), ctx.allFiles) ??
            tryResolveCandidate(path.posix.join(pkgRoot, 'src', sub), ctx.allFiles);
          if (hit) return [hit];
        }
      }
    }

    return [];
  }
};
