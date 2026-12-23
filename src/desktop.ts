import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { startDaemon, stopDaemon } from './daemon.js';
import { settingsCommand, settingsHelp } from './settings.js';
import { update } from './update.js';

const topics = new Map([
  ['settings', settingsHelp],
  ['help', 'difforder help [command]\nList commands or show the usage of one command.'],
  ['ui', 'difforder ui [--cwd PATH] [--port N] [--no-open] [--daemon]\nOpen a local review. Press Ctrl+C to stop a foreground session.'],
  ['daemon', 'difforder daemon <start|open|status|stop> [--no-open] [--port N] [--cwd PATH]\nStart or reopen the browser, inspect the local server or stop it until the next login.'],
  ['diff', 'difforder diff [ref] [-- <git options>]\nShow the Git patch in review order. Try "difforder diff main...HEAD -- --stat".'],
  ['review', 'difforder review [ref] [--staged]\nReview files in the terminal. Use j/k to move, Enter to open and q to quit.'],
  ['doctor', 'difforder doctor\nCheck Node.js, Git, npm, the CLI link, login settings and the local server.'],
  ['restart', 'difforder restart\nRestart the background server with your saved settings. The browser stays closed.'],
  ['startup', 'difforder startup <on|off>\nChange automatic startup at login on Windows or macOS. The current session keeps running.'],
  ['update', 'difforder update [--check]\nWith --check, compare versions without installing. Run "difforder update" to install a newer stable GitHub release and keep your settings.'],
  ['uninstall', 'difforder uninstall [--yes]\nRemove the managed CLI, login item and background server. Your repositories stay in place. Use --yes to skip confirmation.']
]);

export function commandHelp(topic: string): string {
  const text = topics.get(topic);
  if (!text) throw new Error(`Unknown command "${topic}". Run "difforder help".`);
  return text;
}

export function hasTopic(topic: string): boolean {
  return topics.has(topic);
}

export function isDesktopCommand(command: string): boolean {
  return ['settings', 'doctor', 'restart', 'startup', 'update', 'uninstall'].includes(command);
}

export async function desktopCommand(command: string, args: string[], version: string): Promise<void> {
  if (command === 'settings') return settingsCommand(args);
  const valid = command === 'startup'
    ? args.length === 1 && ['on', 'off'].includes(args[0]!)
    : !args.length || (args.length === 1 && (
      (command === 'update' && args[0] === '--check') ||
      (command === 'uninstall' && args[0] === '--yes')
    ));
  if (!valid) throw new Error(commandHelp(command));
  if (command === 'restart') {
    await stopDaemon();
    const { state } = await startDaemon({ open: false });
    console.log(`difforder restarted at ${state.url} (PID ${state.pid})`);
    return;
  }

  const root = join(homedir(), '.difforder', 'desktop');
  const installer = join(root, 'scripts', 'install.mjs');
  const managed = dirname(dirname(fileURLToPath(import.meta.url))) === root &&
    existsSync(join(root, 'installation.json')) && existsSync(installer);
  if (command === 'update') return update(version, args[0] === '--check', managed);
  if (!managed) throw new Error('This command requires the desktop installation. Run install.ps1 or sh install.sh first.');

  if (command === 'uninstall' && !args.length) {
    if (!process.stdin.isTTY) throw new Error('Run "difforder uninstall --yes" to confirm removal.');
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    try {
      const answer = await prompt.question('Remove difforder, its login item and background server? [y/N] ');
      if (!/^(y|yes|s|sim)$/i.test(answer.trim())) return;
    } finally {
      prompt.close();
    }
  }

  const options = command === 'startup' ? ['--startup', args[0]!] : [`--${command}`];
  try {
    execFileSync(process.execPath, [installer, ...options], { stdio: 'inherit', windowsHide: true });
  } catch (error) {
    if (!(error as { status?: number }).status) throw error;
    process.exitCode = 1; // The installer already printed a diagnostic.
  }
}
