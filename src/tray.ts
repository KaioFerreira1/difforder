import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export let trayPid: number | undefined;

// Only the managed desktop worker owns a tray. Running a checkout, a portable
// HTML report or a foreground server never creates a second menu.
export function startTray(port: number, version: string): void {
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  if (root !== path.join(homedir(), '.difforder', 'desktop')) return;
  const tray = path.join(root, 'native', process.platform === 'win32' ? 'difforder.exe' : 'difforder');
  if (!existsSync(tray)) return;
  const child = spawn(tray, [String(process.pid), String(port), version, process.execPath], {
    cwd: homedir(), stdio: 'ignore', detached: true, windowsHide: true
  });
  child.on('error', (error) => process.stderr.write('difforder tray: ' + error.message + '\n'));
  trayPid = child.pid;
  child.once('exit', () => { trayPid = undefined; });
  child.unref();
}
