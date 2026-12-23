// Verify the published archive in a fresh home, with no Node or npm on PATH.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const win = process.platform === 'win32';
const archive = resolve(`difforder-${process.platform}-${process.arch}.tar.gz`);
const home = realpathSync.native(mkdtempSync(join(tmpdir(), 'difforder native ')));
const folder = join(home, 'download');
const roaming = join(home, 'AppData', 'Roaming');
const bin = win ? join(roaming, 'npm') : join(home, '.local', 'bin');
const git = win ? execFileSync('where.exe', ['git.exe'], { encoding: 'utf8' }).split(/\r?\n/)[0] : '/usr/bin/git';
const sys = join(process.env.SystemRoot || '/', 'System32');
const paths = win ? [bin, dirname(git), sys, join(sys, 'WindowsPowerShell', 'v1.0'), process.env.SystemRoot]
  : [bin, '/usr/bin', '/bin', '/usr/sbin', '/sbin'];
const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: roaming };
for (const key of Object.keys(env)) if (key.toUpperCase() === 'PATH') delete env[key];
env.PATH = paths.join(delimiter);
function run(file, args) {
  // A console pipe may stay open for the lifetime of a detached Windows process.
  const log = join(home, 'command.log');
  const fd = openSync(log, 'w');
  try {
    execFileSync(file, args, {
      cwd: folder, env, windowsHide: true, encoding: 'utf8', timeout: 40000, stdio: ['ignore', fd, 'inherit']
    });
    return readFileSync(log, 'utf8');
  } finally { closeSync(fd); }
}
const ps = (...args) => run(join(sys, 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', ...args]);
const cli = (...args) => win ? run(join(sys, 'cmd.exe'), ['/d', '/c', 'difforder.cmd', ...args]) : run(join(bin, 'difforder'), args);
const app = join(home, '.difforder', 'desktop');
const state = () => JSON.parse(readFileSync(join(home, '.difforder', 'daemon.json'), 'utf8'));
const install = () => win ? ps('-File', join(folder, 'install.ps1'), '-NoOpen', '-Port', '0')
  : run('/bin/sh', ['install.sh', '--no-open', '--no-startup', '--port', '0']);
async function checkDesktop() {
  assert.match(cli('doctor'), /\[ok\] Bundled runtime/);
  const info = state();
  const live = await fetch(info.url + '/api/health').then((res) => res.json());
  assert.equal(live.pid, info.pid);
  if (win) {
    await delay(1000);
    const details = ps('-Command', `Get-CimInstance -ClassName Win32_Process -Filter "ParentProcessId=${info.pid} AND Name='difforder.exe'" | Select-Object -ExpandProperty ExecutablePath`);
    assert.equal(details.trim(), join(app, 'native', 'difforder.exe'));
    assert.ok(live.trayPid);
    assert.ok(cli('daemon', 'status').includes('tray PID ' + live.trayPid));
  }
}
try {
  mkdirSync(folder);
  mkdirSync(bin, { recursive: true });
  execFileSync('tar', ['-xzf', archive, '-C', folder]);
  assert.equal(run(join(folder, 'engine', win ? 'node.exe' : 'node'), ['-p', 'require("os").homedir()']).trim(), home);
  assert.equal(paths.some((p) => existsSync(join(p, win ? 'node.exe' : 'node'))), false);
  console.log(install());
  await checkDesktop();
  const before = state();
  const html = await (await fetch(before.url)).text();
  const payload = JSON.parse(html.match(/<script id="difforder-data"[^>]*>([\s\S]+?)<\/script>/)[1]);
  assert.equal(payload.live.managed, true);
  assert.ok(html.includes('font/woff2;base64,'));
  const settings = async (params) => {
    const response = await fetch(before.url + '/api/settings', {
      method:'POST', headers:{ 'X-Difforder-Token': payload.live.token, 'Content-Type':'application/json' },
      body:JSON.stringify(params)
    });
    assert.equal(response.status, 200);
    return response.json();
  };
  await settings({ op:'save', changes: { 'appearance.theme':'midnight', 'graph.direction':'vertical' } });
  assert.match((await settings({ op:'doctor' })).text, /\[ok\] Bundled runtime/);
  assert.equal(typeof (await settings({ op:'logs' })).text,'string');
  if (win) {
    await settings({ op:'startup', enabled:false });
    assert.match(cli('doctor'), /Start at login: off/);
    await settings({ op:'startup', enabled:true });
  }
  cli('restart');
  assert.notEqual(state().pid, before.pid);
  await checkDesktop();
  console.log('Bundled server and restart passed.');
  console.log(install());
  await checkDesktop();
  assert.match(cli('settings','list'), /appearance.theme = midnight/);
  assert.match(cli('settings','list'), /graph.direction = vertical/);
  const config = JSON.parse(readFileSync(join(app, 'installation.json'), 'utf8'));
  console.log(cli('uninstall', '--yes'));
  assert.equal(existsSync(join(home, '.difforder', 'runtimes', config.engine)), false);
  assert.equal(existsSync(app), false);
  assert.equal(existsSync(join(bin, win ? 'difforder.cmd' : 'difforder')), false);
  assert.equal(existsSync(join(home, '.difforder', 'daemon.json')), false);
  console.log('Standalone install, reinstallation and removal passed.');

  if (win) {
    // Exercise migration from a managed npm junction, isolating its entire prefix.
    const portablePath = env.PATH;
    env.PATH = portablePath + delimiter + process.env.PATH;
    env.npm_config_prefix = bin;
    execFileSync(process.execPath, ['scripts/package-desktop.mjs']);
    const generic = resolve('difforder-desktop.tar.gz');
    const legacy = join(home, 'legacy');
    mkdirSync(legacy);
    execFileSync('tar', ['-xzf', generic, '-C', legacy]);
    run(process.execPath, [join(legacy, 'scripts', 'install.mjs'), '--no-open', '--port', '0']);
    assert.ok(existsSync(join(bin, 'node_modules', 'difforder')));
    console.log(install());
    env.PATH = portablePath;
    await checkDesktop();
    assert.equal(existsSync(join(bin, 'node_modules', 'difforder')), false);
    cli('uninstall', '--yes');
    assert.equal(existsSync(app), false);
    console.log('Migration from npm link passed.');
  }
} finally {
  if (existsSync(join(app, 'installation.json'))) {
    run(join(folder, 'engine', win ? 'node.exe' : 'node'), ['scripts/install.mjs', '--uninstall']);
  }
  rmSync(home, { recursive: true, force: true, maxRetries: 6 });
}
