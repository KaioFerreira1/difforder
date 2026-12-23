import path from 'node:path';
import type { LanguageResolver } from '../types.js';
import { csharpResolver } from './csharp.js';
import { goResolver } from './go.js';
import { jsTsResolver } from './js-ts.js';
import { jvmResolver } from './jvm.js';
import { luaResolver } from './lua.js';
import { cFamilyResolver, dartResolver, elixirResolver, swiftResolver } from './modules.js';
import { phpResolver } from './php.js';
import { pythonResolver } from './python.js';
import { rubyResolver } from './ruby.js';
import { rustResolver } from './rust.js';
import { sfcResolver } from './sfc.js';

export const BUILTIN_RESOLVERS: readonly LanguageResolver[] = [
  luaResolver,
  cFamilyResolver,
  dartResolver,
  swiftResolver,
  elixirResolver,
  jsTsResolver,
  sfcResolver,
  pythonResolver,
  goResolver,
  rustResolver,
  csharpResolver,
  jvmResolver,
  rubyResolver,
  phpResolver
];

const EXTENSION_MAP = new Map<string, LanguageResolver>();
for (const resolver of BUILTIN_RESOLVERS) {
  for (const ext of resolver.extensions) {
    EXTENSION_MAP.set(ext.toLowerCase(), resolver);
  }
}

export function getResolverForFile(filePath: string): LanguageResolver | null {
  const ext = path.posix.extname(filePath.replace(/\\/g, '/')).toLowerCase();
  return EXTENSION_MAP.get(ext) ?? null;
}

export {
  luaResolver,
  cFamilyResolver,
  dartResolver,
  swiftResolver,
  elixirResolver,
  jsTsResolver,
  sfcResolver,
  pythonResolver,
  goResolver,
  rustResolver,
  csharpResolver,
  jvmResolver,
  rubyResolver,
  phpResolver
};
