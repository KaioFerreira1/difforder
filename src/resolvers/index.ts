import path from 'node:path';
import type { LanguageResolver } from '../types.js';
import { csharpResolver } from './csharp.js';
import { goResolver } from './go.js';
import { jsTsResolver } from './js-ts.js';
import { pythonResolver } from './python.js';
import { rustResolver } from './rust.js';

export const BUILTIN_RESOLVERS: readonly LanguageResolver[] = [
  jsTsResolver,
  pythonResolver,
  goResolver,
  rustResolver,
  csharpResolver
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
  jsTsResolver,
  pythonResolver,
  goResolver,
  rustResolver,
  csharpResolver
};
