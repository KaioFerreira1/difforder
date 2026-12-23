// Exercise the public installers and the installed CLI without writing to the user's profile.
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, writeFileSync
} from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { launchAgent, macCliPath } from './login.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const windows = process.platform === 'win32';
const mac = process.platform === 'darwin';
const home = realpathSync.native(mkdtempSync(join(tmpdir(), 'difforder install ')));
const roaming = join(home, 'AppData', 'Roaming');
const prefix = join(home, 'tools');
const data = join(home, '.difforder');
const app = join(data, 'desktop');
const projects = join(home, 'Code & tools');
const entry = join(app, 'dist', 'bin.js');
const state = () => JSON.parse(readFileSync(join(data, 'daemon.json'), 'utf8'));
const settings = () => JSON.parse(readFileSync(join(app, 'installation.json'), 'utf8'));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const env = {
  ...process.env, HOME: home, USERPROFILE: home, APPDATA: roaming,
  npm_config_prefix: prefix, PATH: [windows ? prefix : join(prefix, 'bin'), process.env.PATH].join(delimiter)
};
const opts = { env, cwd: home, windowsHide: true, encoding: 'utf8', timeout: 75000 };
const run = (file, args, expected = 0) => {
  // Windows PowerShell may pass inherited pipes on to detached processes.
  // Capture its console to a file so we can wait for just the installer.
  const log = join(home, 'command.log');
  const fd = openSync(log, 'w');
  try {
    const child = spawnSync(file, args, { ...opts, stdio: ['ignore', fd, fd] });
    const out = readFileSync(log, 'utf8');
    if (child.error) throw child.error;
    assert.equal(child.status, expected, `${file} ${args.join(' ')}\n${out}`);
    return out;
  } finally {
    closeSync(fd);
  }
};
const cli = (...args) => run(process.execPath, [entry, ...args]);
const sh = (folder, ...args) => windows
  ? run('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', join(folder, 'install.ps1'), ...args])
  : run('sh', [join(folder, 'install.sh'), ...args]);

function packageFixture(version, broken = false) {
  const folder = join(home, 'package ' + version);
  mkdirSync(folder);
  for (const file of ['dist', 'scripts', 'install.ps1', 'install.sh', 'LICENSE']) {
    cpSync(join(root, file), join(folder, file), { recursive: true });
  }
  writeFileSync(join(folder, 'package.json'), JSON.stringify({ ...pkg, version }));
  if (broken) {
    const file = join(folder, 'dist', 'daemon.js');
    const code = readFileSync(file, 'utf8').replace('export async function startDaemon(', 'async function unused(');
    assert.match(code, /async function unused/);
    writeFileSync(file, code + '\nexport async function startDaemon() { throw new Error("fixture start failure"); }\n');
  }
  return folder;
}

// Mock only the two GitHub responses. The tarball, digest verification,
// replacement, login settings, worker and rollback are real.
function updateFixture(version, broken) {
  const folder = packageFixture(version, broken);
  execFileSync(process.execPath, [join(folder, 'scripts', 'package-desktop.mjs')], {
    ...opts, env: { ...env, GITHUB_REF_TYPE: '' }
  });
  const file = join(folder, 'difforder-desktop.tar.gz');
  const archive = readFileSync(file);
  const release = { tag_name: 'v' + version, assets: [{
    name: 'difforder-desktop.tar.gz', size: archive.length,
    digest: 'sha256:' + createHash('sha256').update(archive).digest('hex')
  }] };
  const mock = join(folder, 'release.mjs');
  writeFileSync(mock, `import { readFileSync } from 'node:fs';
const fetchLocal = globalThis.fetch;
globalThis.fetch = (url, options) => {
  if (String(url).startsWith('http://127.0.0.1:')) return fetchLocal(url, options);
  if (url.endsWith('/releases/latest')) return Response.json(${JSON.stringify(release)});
  if (url.endsWith('/v${version}/difforder-desktop.tar.gz')) return new Response(readFileSync(${JSON.stringify(file)}));
  throw new Error('Unexpected URL');
};`);
  return run(process.execPath, ['--import', pathToFileURL(mock).href, entry, 'update'], broken ? 1 : 0);
}

const busy = createServer();
try {
  mkdirSync(roaming, { recursive: true });
  mkdirSync(projects);
  assert.equal(run(process.execPath, ['-p', 'require("node:os").homedir()']).trim(), home);
  assert.equal(run(process.execPath, ['-p', 'process.env.APPDATA']).trim(), roaming);
  const zprofile = join(home, '.zprofile');
  const original = 'export PROJECTS="$HOME/Code & tools"';
  writeFileSync(zprofile, original);
  assert.equal(macCliPath(home, '/bin/zsh'), '.zprofile');
  macCliPath(home, '/bin/zsh');
  assert.equal(readFileSync(zprofile, 'utf8').split('# difforder desktop').length, 2);
  macCliPath(home, '', true);
  assert.equal(readFileSync(zprofile, 'utf8'), original);
  const xml = launchAgent({
    app: '/Users/Dev Team/.difforder/desktop', node: '/opt/bin/node', git: '/opt/bin/git',
    port: 4310, scanRoot: '/Users/Dev Team/Code & tools'
  });
  assert.ok(xml.includes('<key>HOME</key><string>/Users/Dev Team</string>'));
  assert.ok(xml.includes('<string>/Users/Dev Team/.difforder/desktop/dist/bin.js</string>'));
  assert.match(xml, /Code &amp; tools/);
  assert.match(xml, /<string>--daemon-worker<\/string>/);
  assert.match(xml, /<key>RunAtLoad<\/key><true\/>/);
  if (mac) {
    const plist = join(home, 'test.plist');
    writeFileSync(plist, xml);
    run('/usr/bin/plutil', ['-lint', plist]);
  }

  const desktop = packageFixture(pkg.version);
  const automatic = windows || (mac && process.env.GITHUB_ACTIONS === 'true' &&
    spawnSync('/bin/launchctl', ['print', 'gui/' + process.getuid()], { stdio: 'ignore' }).status === 0);
  await new Promise((done) => busy.listen(0, '127.0.0.1', done));
  const port = String(busy.address().port);
  const args = windows ? ['-NoOpen', '-Port', port, '-ScanRoot', projects]
    : ['--no-open', '--port', port, '--scan-root', projects, ...automatic ? [] : ['--no-startup']];
  assert.match(sh(desktop, ...args), /Running at http:\/\/127\.0\.0\.1:/);
  assert.equal(settings().startup, automatic);
  assert.equal(settings().scanRoot, projects);
  assert.notEqual(state().port, Number(port));
  const first = state().pid;
  assert.match(cli('doctor'), /\[ok\] Local server/);
  assert.equal(cli('help'), cli('--help'));
  assert.equal(cli('help', 'update'), cli('update', '--help'));
  assert.match(cli('daemon', 'start', '--no-open'), /already running/);
  assert.equal(first, state().pid);
  assert.match(run(process.execPath, [entry, 'uninstall'], 1), /--yes/);
  assert.match(run(process.execPath, [entry, 'startup', 'bogus'], 1), /startup/);
  if (mac || windows) {
    cli('startup', 'on');
    assert.equal(settings().startup, true);
    cli('startup', 'off');
    assert.equal(settings().startup, false);
    assert.equal(state().pid, first);
  }
  await new Promise((done) => busy.close(done));
  assert.match(cli('restart'), /restarted/);
  assert.notEqual(first, state().pid);
  assert.equal(state().port, Number(port));
  console.log('Installation, port fallback, login settings, help and restart passed.');

  assert.match(updateFixture('88.0.0', false), /Installing difforder v88\.0\.0/);
  assert.equal(cli('--version').trim(), '88.0.0');
  assert.equal(settings().scanRoot, projects);
  assert.equal(settings().startup, false);
  assert.equal(state().port, Number(port));
  assert.match(updateFixture('89.0.0', true), /Restoring the previous installation/);
  assert.equal(cli('--version').trim(), '88.0.0');
  assert.match(cli('doctor'), /\[ok\] Local server/);
  assert.equal(state().port, Number(port));
  console.log('Verified release installation and rollback after a failed start.');

  cli('daemon', 'stop');
  assert.match(updateFixture('90.0.0', false), /Stopped/);
  assert.equal(cli('--version').trim(), '90.0.0');
  assert.equal(existsSync(join(data, 'daemon.json')), false);
  assert.match(run(process.execPath, [entry, 'doctor'], 1), /difforder daemon start/);
  const start = () => promisify(execFile)(process.execPath, [entry, 'daemon', 'start', '--no-open'], opts);
  const workers = await Promise.all([start(), start(), start()]);
  for (const worker of workers) assert.ok(worker.stdout.includes(`PID ${state().pid}`));
  const health = await fetch(state().url + '/api/health').then((response) => response.json());
  assert.equal(health.pid, state().pid);
  assert.match(cli('uninstall', '--yes'), /uninstalled/);
  assert.equal(existsSync(app), false);
  assert.equal(existsSync(join(data, 'daemon.json')), false);
  assert.equal(existsSync(join(prefix, windows ? 'difforder.cmd' : 'bin/difforder')), false);
  assert.ok(existsSync(projects));

  mkdirSync(app);
  writeFileSync(join(app, 'mine.txt'), 'untouched');
  assert.match(run(process.execPath, [join(desktop, 'scripts', 'install.mjs'), '--uninstall'], 1), /Unrecognized installation/);
  assert.equal(readFileSync(join(app, 'mine.txt'), 'utf8'), 'untouched');
  console.log('Concurrent starts, uninstall and unrelated directory protection passed.');
} finally {
  if (busy.listening) busy.close();
  if (existsSync(entry)) spawnSync(process.execPath, [entry, 'uninstall', '--yes'], opts);
  if (existsSync(join(data, 'daemon.json'))) {
    spawnSync(process.execPath, [join(root, 'dist', 'bin.js'), 'daemon', 'stop'], opts);
  }
  rmSync(home, { recursive: true, force: true, maxRetries: 3 });
}
