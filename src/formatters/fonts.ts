import { readFileSync, existsSync } from 'node:fs';

let sheet: string | undefined;

// Keep exported reports portable, including the OFL notices for embedded fonts.
export function fontStyles() {
  if (sheet !== undefined) return sheet;
  const built = new URL('../fonts/', import.meta.url);
  const root = existsSync(built) ? built : new URL('../../fonts/', import.meta.url);
  const families = ['Inter', 'JetBrains Mono', 'Fira Code', 'Geist', 'Geist Mono', 'IBM Plex Mono', 'IBM Plex Sans', 'Source Code Pro'];
  sheet = families.map((family) => {
    const id = family.toLowerCase().replaceAll(' ', '-');
    const src = new URL(id + '.woff2', root);
    if (!existsSync(src)) return '';
    const license = readFileSync(new URL(id + '.txt', root), 'utf8').replaceAll('*/', '* /').replaceAll('<', '‹');
    const bytes = readFileSync(src).toString('base64');
    return `/* ${license} */\n@font-face{font-family:"${family}";font-style:normal;font-display:swap;font-weight:${id === 'ibm-plex-mono' ? '400' : '100 900'};src:url(data:font/woff2;base64,${bytes}) format('woff2')}`;
  }).join('\n');
  return sheet;
}
