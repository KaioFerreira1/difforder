import path from 'node:path';
import type { LanguageResolver, ResolverContext } from '../types.js';

const posix = path.posix;
type Token = { value: string; string?: boolean };

// Read only the small subset needed for static paths. A long comment/string
// can use an arbitrary number of '=' delimiters and span multiple lines.
function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  const word = /[A-Za-z_]\w*/y;
  const long = /\[(=*)\[/y;
  for (let i = 0; i < text.length;) {
    const ch = text[i]!;
    if (/\s/.test(ch)) { i++; continue; }
    const comment = text.startsWith('--', i);
    if (comment) i += 2;
    long.lastIndex = i;
    const match = long.exec(text);
    if (match) {
      const close = ']' + match[1] + ']';
      const end = text.indexOf(close, long.lastIndex);
      if (end < 0) break;
      if (!comment) tokens.push({ value: text.slice(long.lastIndex, end), string: true });
      i = end + close.length;
    } else if (comment) {
      const end = text.indexOf('\n', i);
      if (end < 0) break;
      i = end + 1;
    } else if (ch === '"' || ch === "'" || ch === '`') {
      let value = '';
      for (i++; i < text.length && text[i] !== ch; i++) {
        if (text[i] === '\\') i++;
        value += text[i] ?? '';
      }
      i++;
      tokens.push({ value: ch === '`' ? '' : value, string: true });
    } else {
      word.lastIndex = i;
      const value = word.exec(text)?.[0] ?? ch;
      tokens.push({ value });
      i += value.length;
    }
  }
  return tokens;
}

function parseLua(text: string, file: string) {
  const tokens = tokenize(text);
  const at = (i: number) => tokens[i]?.string ? '' : tokens[i]?.value;
  const string = (i: number) => tokens[i]?.string ? tokens[i]!.value : '';
  const aliases = new Map([['script', 'script:'], ['game', 'tree:']]);
  const imports = new Set<string>();
  const exports = new Set<string>();
  const modules = new Set<string>();
  const ident = (i: number) => /^[A-Za-z_]\w*$/.test(at(i) ?? '');
  const chain = (i: number) => {
    let spec = aliases.get(at(i) ?? '');
    if (!spec) return null;
    i++;
    while (i < tokens.length) {
      let name: string;
      if (at(i) === '.' && ident(i + 1)) {
        name = at(i + 1) === 'Parent' ? '..' : at(i + 1)!;
        i += 2;
      } else if (at(i) === '[' && string(i + 1) && at(i + 2) === ']') {
        name = string(i + 1);
        i += 3;
      } else if (at(i) === ':' && ['WaitForChild', 'FindFirstChild', 'GetService'].includes(at(i + 1) ?? '')
        && at(i + 2) === '(' && string(i + 3) && at(i + 4) === ')') {
        name = string(i + 3);
        i += 5;
      } else break;
      spec += '/' + name;
    }
    return { spec, end: i };
  };

  for (let i = 0; i < tokens.length; i++) {
    if (at(i) === 'local' && ident(i + 1)) {
      const name = at(i + 1)!;
      const target = at(i + 2) === '=' ? chain(i + 3) : null;
      if (target) aliases.set(name, target.spec);
      else aliases.delete(name);
    }
    if (at(i) === 'require' && !['.', ':', 'function'].includes(at(i - 1) ?? '')) {
      if (string(i + 1)) imports.add(string(i + 1));
      if (at(i + 1) !== '(') continue;
      if (string(i + 2) && at(i + 3) === ')') imports.add(string(i + 2));
      else {
        const target = chain(i + 2);
        if (target && at(target.end) === ')') imports.add(target.spec);
      }
    }
    if (at(i) === 'export' && at(i + 1) === 'type' && ident(i + 2)) exports.add(at(i + 2)!);
    if (at(i) === 'return' && ident(i + 1)) modules.add(at(i + 1)!);
  }
  for (let i = 0; i < tokens.length; i++) {
    if (!modules.has(at(i) ?? '') || !['.', ':'].includes(at(i + 1) ?? '') || !ident(i + 2)) continue;
    if (at(i - 1) === 'function' || (at(i + 3) === '=' && at(i + 4) !== '=')) exports.add(at(i + 2)!);
  }
  return {
    language: file.endsWith('.luau') ? 'luau' : 'lua',
    imports: [...imports].map((specifier) => ({ specifier })),
    exports: [...exports]
  };
}

function findModule(candidates: string[], ctx: ResolverContext): string[] {
  for (const candidate of candidates) {
    const name = posix.normalize(candidate).replace(/\/$/, '');
    if (name.startsWith('../') || name.startsWith('/')) continue;
    const paths = /\.(lua|luau)$/.test(name) ? [name] :
      [name + '.luau', name + '.lua', name + '/init.luau', name + '/init.lua'];
    for (const file of paths) if (ctx.allFiles.has(file)) return [file];
  }
  return [];
}

export const luaResolver: LanguageResolver = {
  id: 'lua-luau',
  extensions: ['.lua', '.luau'],
  parse: parseLua,
  resolve(spec, from, ctx) {
    const dir = posix.dirname(from);
    const self = from.replace(/(?:\.(?:client|server))?\.luau?$/, '').replace(/(?:^|\/)init$/, '');
    if (spec.startsWith('script:')) {
      return findModule([posix.join(self, spec.slice(7))], ctx);
    }
    if (spec.startsWith('tree:')) {
      const rel = spec.slice(5).replace(/^\//, '');
      const parts = rel.split('/');
      for (let n = parts.length; n > 0; n--) {
        const mapped = ctx.luaTree?.get(parts.slice(0, n).join('/'));
        if (mapped) return findModule([posix.join(mapped, ...parts.slice(n))], ctx);
      }
      return findModule([rel, 'src/' + rel], ctx);
    }
    if (spec.startsWith('@self/')) return findModule([posix.join(self, spec.slice(6))], ctx);
    if (spec.startsWith('@')) {
      const [alias, ...rest] = spec.slice(1).split('/');
      let folder = dir;
      for (;;) {
        const prefix = ctx.luaAliases?.get(posix.join(folder, alias!));
        if (prefix) return findModule([posix.join(prefix, ...rest)], ctx);
        if (folder === '.') break;
        folder = posix.dirname(folder);
      }
      return [];
    }
    if (spec.startsWith('.')) return findModule([posix.join(dir, spec)], ctx);
    const module = spec.includes('/') || /\.luau?$/.test(spec) ? spec : spec.replace(/\./g, '/');
    return findModule([module, posix.join(dir, module), 'src/' + module], ctx);
  }
};
