import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const outFile = resolve(rootDir, 'action', 'index.mjs');

mkdirSync(dirname(outFile), { recursive: true });

await build({
  entryPoints: [resolve(rootDir, 'src', 'action.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  outfile: outFile,
  minify: false,
  sourcemap: false,
  banner: {
    js: '// Bundled GitHub Action entrypoint for difforder (zero runtime dependencies)\n'
  }
});

console.log(`Built GitHub Action bundle -> ${outFile}`);
