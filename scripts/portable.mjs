import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync,
  renameSync, rmSync, writeFileSync
} from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const windows = process.platform === 'win32';
const home = homedir();
const base = join(home, '.difforder');
const exe = windows ? 'node.exe' : 'node';
const native = windows ? 'difforder.exe' : 'difforder';
const engines = join(base, 'runtimes');
const marker = 'difforder managed desktop command';

export function hasBundle(source) {
  return existsSync(join(source, 'engine', exe)) && existsSync(join(source, 'native', native));
}

export function enginePath(config) {
  if (!config?.engine) return process.execPath;
  if (!/^[a-f0-9]{64}$/.test(config.engine)) throw new Error('Invalid runtime identifier.');
  return join(engines, config.engine, exe);
}

const digest = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

// Version the runtime separately. Windows locks the CLI's running executable
// while the installer swaps the application and its tray.
export function prepareBundle(source, next, config) {
  const node = join(source, 'engine', exe);
  const license = readdirSync(join(source, 'engine')).find((file) => /^LICENSE-v\d+\.\d+\.\d+$/.test(file));
  if (!license) throw new Error('Missing Node.js license.');
  config.engine = digest(node);
  const target = enginePath(config);
  const dir = dirname(target);
  for (const folder of [engines, dir]) {
    if (!existsSync(folder)) mkdirSync(folder, { mode: 0o700 });
    if (!lstatSync(folder).isDirectory()) throw new Error('Unexpected runtime directory.');
  }
  if (!existsSync(target)) {
    const staged = target + '.' + process.pid;
    copyFileSync(node, staged);
    if (!windows) chmodSync(staged, 0o755);
    renameSync(staged, target);
  }
  if (digest(target) !== config.engine) throw new Error('Runtime integrity check failed.');
  copyFileSync(join(source, 'engine', license), join(next, 'NODE-LICENSE'));
  mkdirSync(join(next, 'native'));
  copyFileSync(join(source, 'native', native), join(next, 'native', native));
  if (!windows) chmodSync(join(next, 'native', native), 0o755);
}

export function discardEngine(config, keep) {
  if (!config?.engine || config.engine === keep?.engine) return;
  const file = enginePath(config);
  if (windows && file === process.execPath) return; // Released by windows-uninstall.ps1 after exit.
  try {
    if (!existsSync(file) || !lstatSync(dirname(file)).isDirectory() || digest(file) !== config.engine) return;
    rmSync(file);
    if (!readdirSync(dirname(file)).length) rmSync(dirname(file), { recursive: true });
  } catch (err) {
    console.warn(`Runtime cache retained at ${file} (${err.code}).`);
  }
}

export function portablePrefix() {
  if (!windows) return join(home, '.local');
  const roaming = join(process.env.APPDATA, 'npm');
  return process.env.PATH?.split(delimiter).includes(roaming) ? roaming : join(base, 'bin');
}

export function commandFiles(prefix, config) {
  enginePath(config);
  const relative = '.difforder/runtimes/' + config.engine + '/' + exe;
  const shell = `#!/bin/sh
# ${marker}
exec "$HOME/${relative}" "$HOME/.difforder/desktop/dist/bin.js" "$@"
`;
  const files = new Map([[join(prefix, windows ? '' : 'bin', 'difforder'), shell]]);
  if (windows) {
    const path = relative.replaceAll('/', '\\');
    const command = [
      '@echo off', 'rem ' + marker,
      'if /i "%~1"=="uninstall" goto remove',
      // As in npm's cmd-shim, release the batch file before the child replaces it.
      `goto #_undefined_# 2>NUL || "%USERPROFILE%\\${path}" "%USERPROFILE%\\.difforder\\desktop\\dist\\bin.js" %*`,
      ':remove',
      'goto #_undefined_# 2>NUL || "%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -File "%USERPROFILE%\\.difforder\\desktop\\scripts\\windows-uninstall.ps1" %*',
      ''
    ];
    files.set(join(prefix, 'difforder.cmd'), command.join('\r\n'));
  }
  return files;
}

export function managedCommand(prefix) {
  const file = join(prefix, windows ? 'difforder.cmd' : 'bin/difforder');
  return lstatSync(file, { throwIfNoEntry: false })?.isFile() && readFileSync(file, 'utf8').includes(marker);
}

export function commandMatches(config) {
  for (const [file, data] of commandFiles(config.prefix, config)) {
    if (!lstatSync(file, { throwIfNoEntry: false })?.isFile() || readFileSync(file, 'utf8') !== data) return false;
  }
  return true;
}

export function writeCommand(config, remove = false) {
  const files = commandFiles(config.prefix, config);
  for (const file of files.keys()) {
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (stat && (!stat.isFile() || !readFileSync(file, 'utf8').includes(marker))) {
      throw new Error(`Another command is installed at ${file}. Leaving it untouched.`);
    }
  }
  for (const [file, data] of files) {
    if (remove) rmSync(file, { force: true });
    else {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, data, { mode: 0o755 });
    }
  }
  if (windows && config.prefix === join(base, 'bin')) {
    const script = fileURLToPath(new URL('windows-path.ps1', import.meta.url));
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', script, remove ? 'Remove' : 'Add'],
      { windowsHide: true, stdio: 'inherit' });
  }
}
