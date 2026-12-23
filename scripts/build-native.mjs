import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const windows = process.platform === 'win32';
const native = join(root, 'native');
const engine = join(root, 'engine');
const options = { cwd: root, windowsHide: true, stdio: 'inherit' };
mkdirSync(native, { recursive: true });
if (windows) {
  const icon = join(native, 'difforder.ico');
  const compiler = join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File',
    'desktop/windows/icon.ps1', '-OutputFile', icon], options);
  execFileSync(compiler, ['/nologo', '/target:winexe', '/optimize+', '/codepage:65001',
    '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', '/r:System.Web.Extensions.dll',
    '/win32icon:' + icon, '/out:' + join(native, 'difforder.exe'),
    join(root, 'desktop', 'windows', 'Tray.cs'), join(root, 'desktop', 'windows', 'FolderPicker.cs')], options);
} else if (process.platform === 'darwin') {
  execFileSync('xcrun', ['swiftc', '-O', '-swift-version', '5', 'desktop/macos/main.swift',
    '-o', join(native, 'difforder')], options);
} else throw new Error('Build native menus on Windows or macOS.');

mkdirSync(engine, { recursive: true });
const license = join(engine, 'LICENSE-' + process.version);
if (!existsSync(license)) {
  const response = await fetch(`https://raw.githubusercontent.com/nodejs/node/${process.version}/LICENSE`,
    { signal: AbortSignal.timeout(30000) });
  const contents = await response.text();
  if (!response.ok || !contents.includes('Node.js') || !contents.includes('Permission is hereby granted')) {
    throw new Error('Could not obtain the license for the bundled Node.js runtime.');
  }
  writeFileSync(license, contents);
}
const runtime = join(engine, windows ? 'node.exe' : 'node');
copyFileSync(process.execPath, runtime);
if (!windows) chmodSync(runtime, 0o755);
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
console.log(`Built difforder ${version} for ${process.platform}-${process.arch} with Node ${process.version}`);
