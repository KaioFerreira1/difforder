import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
if (process.env.GITHUB_REF_TYPE === 'tag' && process.env.GITHUB_REF_NAME !== `v${pkg.version}`) {
  throw new Error('The release tag must match the version in package.json.');
}

const file = 'difforder-desktop.tar.gz';
execFileSync('tar', [
  '-czf', file, 'dist', 'package.json', 'LICENSE', 'install.ps1', 'install.sh',
  'scripts/install.mjs', 'scripts/login.mjs', 'scripts/windows-shortcuts.ps1'
], { cwd: root, stdio: 'inherit', windowsHide: true });
console.log(`Created ${file} for difforder v${pkg.version}`);
