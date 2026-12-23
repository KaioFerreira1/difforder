import type { LanguageResolver, ParsedFileInfo, ResolverContext } from '../types.js';
import { jsTsResolver, parseJsTsSource } from './js-ts.js';

export function extractScriptBlocks(sfcSource: string): string {
  const blocks: string[] = [];
  const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRe.exec(sfcSource)) !== null) {
    blocks.push(match[1] ?? '');
  }
  return blocks.join('\n');
}

export const sfcResolver: LanguageResolver = {
  id: 'vue-svelte',
  extensions: ['.vue', '.svelte'],

  parse(content: string, relPath: string): ParsedFileInfo {
    const scriptBody = extractScriptBlocks(content);
    const parsed = parseJsTsSource(scriptBody);
    const isVue = relPath.toLowerCase().endsWith('.vue');
    return {
      language: isVue ? 'vue' : 'svelte',
      imports: parsed.imports,
      exports: parsed.exports
    };
  },

  resolve(specifier: string, fromFile: string, ctx: ResolverContext): string[] {
    return jsTsResolver.resolve(specifier, fromFile, ctx);
  }
};
