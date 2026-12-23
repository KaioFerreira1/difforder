import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const repo = 'KaioFerreira1/difforder';
const archive = 'difforder-desktop.tar.gz';
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const maxBytes = 128 * 1024 * 1024;

interface Release {
  tag_name: string;
  body?: string;
  draft: boolean;
  prerelease: boolean;
  assets: Array<{ name: string; digest: string; size: number }>;
}

export function isNewerVersion(current: string, next: string): boolean {
  if (!stable.test(current) || !stable.test(next)) throw new Error('Expected a stable version such as 1.2.3.');
  const before = current.split('.').map(BigInt);
  const after = next.split('.').map(BigInt);
  for (let i = 0; i < 3; i++) {
    if (before[i] !== after[i]) return after[i]! > before[i]!;
  }
  return false;
}

async function download(url: string, timeout: number): Promise<Response> {
  try {
    return await fetch(url, {
      headers: { 'User-Agent': 'difforder-updater' },
      signal: AbortSignal.timeout(timeout)
    });
  } catch {
    throw new Error('Cannot reach GitHub. Check your connection and try again.');
  }
}

async function getArchive(release: Release, archive: string): Promise<Buffer> {
  const asset = release.assets?.find((file) => file.name === archive);
  if (!asset || !/^sha256:[a-f0-9]{64}$/.test(asset.digest) ||
      !Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > maxBytes) {
    throw new Error('This release has no verifiable desktop package. The installation is unchanged.');
  }
  const url = `https://github.com/${repo}/releases/download/${release.tag_name}/${archive}`;
  const response = await download(url, 60000);
  if (!response.ok || !response.body) throw new Error(`Package download failed (HTTP ${response.status}).`);
  const bytes: Uint8Array[] = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > asset.size) {
      await reader.cancel();
      throw new Error('Package exceeds the expected size.');
    }
    bytes.push(value);
  }
  const contents = Buffer.concat(bytes);
  const digest = createHash('sha256').update(contents).digest('hex');
  if (size !== asset.size || `sha256:${digest}` !== asset.digest) {
    throw new Error('Package verification failed. The installation is unchanged.');
  }
  return contents;
}

export async function checkRelease() {
  const response = await download(`https://api.github.com/repos/${repo}/releases/latest`, 12000);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`GitHub release check failed (HTTP ${response.status}). Try again later.`);
  const release = await response.json() as Release;
  if (release.draft || release.prerelease || !/^v\d+\.\d+\.\d+$/.test(release.tag_name)) {
    throw new Error('GitHub did not return a stable vX.Y.Z release.');
  }
  return release;
}

export async function update(current: string, checkOnly: boolean, managed: boolean): Promise<void> {
  console.log(`Installed: v${current}`);
  const release = await checkRelease();
  if (!release) {
    console.log('No public stable release is available on GitHub yet.');
    return;
  }
  const version = release.tag_name.slice(1);
  if (process.env.DIFFORDER_EXPECT_RELEASE && version !== process.env.DIFFORDER_EXPECT_RELEASE) {
    throw new Error('Release changed. Check for updates again.');
  }
  const newer = isNewerVersion(current, version);
  console.log(`Latest stable release: v${version}`);
  if (!newer) {
    console.log('No newer stable version is available.');
    return;
  }
  if (!managed) {
    console.log('For an npm installation, run "npm install -g difforder@latest". For source, update your checkout and rebuild.');
    return;
  }
  if (checkOnly) {
    console.log('Run "difforder update" to install it.');
    return;
  }
  console.log('Downloading and checking the desktop package...');
  const native = `difforder-${process.platform}-${process.arch}.tar.gz`;
  const file = release.assets?.some((asset) => asset.name === native) ? native : archive;
  const contents = await getArchive(release, file);
  const work = mkdtempSync(join(tmpdir(), 'difforder-update-'));
  try {
    writeFileSync(join(work, archive), contents, { flag: 'wx', mode: 0o600 });
    const options = { cwd: work, windowsHide: true };
    const files = execFileSync('tar', ['-tzf', archive], { ...options, encoding: 'utf8' });
    for (const file of files.trimEnd().split(/\r?\n/)) {
      if (!/^(?:dist\/[\w./-]*|scripts\/[\w.-]+|native\/difforder(?:\.exe)?|engine\/(?:node(?:\.exe)?|LICENSE-v[\d.]+)|package\.json|install\.(?:ps1|sh)|LICENSE)$/.test(file) ||
          file.includes('..')) throw new Error('Unexpected file in the desktop package.');
    }
    execFileSync('tar', ['-xzf', archive], options);
    const pkg = JSON.parse(readFileSync(join(work, 'package.json'), 'utf8'));
    if (pkg.name !== 'difforder' || pkg.version !== version) {
      throw new Error('The package version does not match the release tag.');
    }
    execFileSync(process.execPath, [join(work, 'scripts', 'install.mjs'), '--upgrade'], {
      ...options, stdio: 'inherit'
    });
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
