import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
if (process.env.GITHUB_REF_TYPE === 'tag' && process.env.GITHUB_REF_NAME !== `v${pkg.version}`) {
  throw new Error('The release tag must match the version in package.json.');
}

const bundled = process.argv.includes('--native');
const file = bundled ? `difforder-${process.platform}-${process.arch}.tar.gz` : 'difforder-desktop.tar.gz';
const suffix = process.platform === 'win32' ? '.exe' : '';
const native = bundled ? ['native/difforder' + suffix, 'engine/node' + suffix, 'engine/LICENSE-' + process.version] : [];
execFileSync('tar', [
  '-czf', file, 'dist', 'package.json', 'LICENSE', 'install.ps1', 'install.sh', ...native,
  'scripts/install.mjs', 'scripts/login.mjs', 'scripts/portable.mjs',
  'scripts/windows-shortcuts.ps1', 'scripts/windows-path.ps1', 'scripts/windows-uninstall.ps1'
], { cwd: root, stdio: 'inherit', windowsHide: true, env: { ...process.env, COPYFILE_DISABLE: '1' } });
console.log(`Created ${file} for difforder v${pkg.version}`);
