import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { enginePath } from './portable.mjs';

const label = 'com.github.kaioferreira1.difforder';
const xml = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const string = (value) => `<string>${xml(value)}</string>`;

export function launchAgent({ app, node, git, port, scanRoot }) {
  const args = [node, posix.join(app, 'dist', 'bin.js'), 'ui', '--daemon-worker', '--no-open', '--port', port];
  if (scanRoot) args.push('--cwd', scanRoot);
  const path = [posix.dirname(git), posix.dirname(node), '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  ${string(label)}
  <key>ProgramArguments</key>
  <array>
    ${args.map(string).join('\n    ')}
  </array>
  <key>WorkingDirectory</key>
  ${string(app)}
  <key>EnvironmentVariables</key>
  <dict>
    <key>HOME</key>${string(posix.dirname(posix.dirname(app)))}
    <key>PATH</key>${string(path)}
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key>
  <dict><key>SuccessfulExit</key><false/></dict>
</dict>
</plist>
`;
}

function windowsLinks(app, mode, settings) {
  const script = fileURLToPath(new URL('windows-shortcuts.ps1', import.meta.url));
  const ps = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  execFileSync(ps, [
    '-NoProfile', '-NonInteractive', '-File', script, '-Mode', mode,
    '-NodePath', enginePath(settings), '-AppDirectory', app
  ], { stdio: 'inherit', windowsHide: true });
}

// Homebrew's global npm prefix may be shared. Keep the fallback CLI under
// the user's home and only remove the exact PATH line we added.
export function macCliPath(home, shell, remove = false) {
  const line = '\nexport PATH="$HOME/.local/bin:$PATH" # difforder desktop\n';
  const names = remove ? ['.zprofile', '.bash_profile', '.profile']
    : shell.endsWith('/zsh') ? ['.zprofile']
    : shell.endsWith('/bash') ? [existsSync(join(home, '.bash_profile')) ? '.bash_profile' : '.profile'] : [];
  for (const name of names) {
    const file = join(home, name);
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (stat && !stat.isFile()) continue;
    const contents = stat ? readFileSync(file) : Buffer.alloc(0);
    const at = contents.indexOf(line);
    if (!remove && at === -1) {
      appendFileSync(file, line, { mode: 0o600 });
      return name;
    }
    if (remove && at !== -1) {
      const rest = Buffer.concat([contents.subarray(0, at), contents.subarray(at + Buffer.byteLength(line))]);
      writeFileSync(file, rest);
    }
  }
}

function macLogin(app) {
  const domain = `gui/${process.getuid()}`;
  const service = `${domain}/${label}`;
  const folder = join(homedir(), 'Library', 'LaunchAgents');
  const file = join(folder, `${label}.plist`);
  const loaded = () => {
    const job = spawnSync('/bin/launchctl', ['print', service], { encoding: 'utf8' });
    if (job.status !== 0) return false;
    if (!job.stdout.includes(join(app, 'dist', 'bin.js'))) throw new Error(`Unrelated job at ${service}.`);
    return true;
  };
  const launchctl = (...args) => execFileSync('/bin/launchctl', args, { stdio: 'inherit' });
  return {
    check() {
      const stat = lstatSync(file, { throwIfNoEntry: false });
      if (stat) {
        if (stat.isFile() && readFileSync(file, 'utf8').includes(string(join(app, 'dist', 'bin.js')))) return;
      } else {
        loaded();
        return;
      }
      throw new Error(`Another login item uses ${label}. Leaving it untouched.`);
    },
    unload() {
      if (loaded()) launchctl('bootout', service);
    },
    verify(settings) {
      if (existsSync(file) !== settings.startup) throw new Error('Login item differs from installation settings.');
      if (settings.startup) execFileSync('/usr/bin/plutil', ['-lint', file]);
    },
    apply(settings, activate = true) {
      if (!settings?.startup) {
        rmSync(file, { force: true });
        return;
      }
      const git = execFileSync('/usr/bin/which', ['git'], { encoding: 'utf8' }).trim();
      const contents = launchAgent({ ...settings, app, node: enginePath(settings), git });
      mkdirSync(folder, { recursive: true });
      const pending = `${file}.${process.pid}.tmp`;
      writeFileSync(pending, contents, { flag: 'wx', mode: 0o600 });
      try {
        execFileSync('/usr/bin/plutil', ['-lint', pending], { stdio: 'inherit' });
        renameSync(pending, file);
      } finally {
        rmSync(pending, { force: true });
      }
      if (activate) launchctl('bootstrap', domain, file);
    }
  };
}

export function loginManager(app) {
  if (process.platform === 'darwin') return macLogin(app);
  if (process.platform === 'win32') {
    return {
      check: () => windowsLinks(app, 'Check'),
      verify: (settings) => windowsLinks(app, settings.startup ? 'VerifyOn' : 'VerifyOff', settings),
      unload() {},
      apply: (settings) => windowsLinks(app, settings ? settings.startup ? 'Enable' : 'Disable' : 'Remove', settings)
    };
  }
  return { check() {}, unload() {}, apply() {}, verify() {} };
}
