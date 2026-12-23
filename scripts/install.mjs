import { execFileSync } from 'node:child_process';
import {
  chmodSync, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync,
  readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync
} from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { loginManager, macCliPath } from './login.mjs';
import {
  commandMatches, discardEngine, enginePath, hasBundle, managedCommand,
  portablePrefix, prepareBundle, writeCommand
} from './portable.mjs';

const windows = process.platform === 'win32';
const mac = process.platform === 'darwin';
const source = dirname(dirname(fileURLToPath(import.meta.url)));
const home = homedir();
const root = join(home, '.difforder');
const app = join(root, 'desktop');
const legacy = join(root, 'app');
const marker = 'installation.json';
const login = loginManager(app);
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const stat = (file) => lstatSync(file, { throwIfNoEntry: false });
const cli = (dir) => join(dir, 'dist', 'bin.js');
// A rollback puts a different module at the same path. Load the restored copy.
const runtime = (dir, version = '') => import(pathToFileURL(join(dir, 'dist', 'daemon.js')).href + '?' + encodeURIComponent(version));
const output = { windowsHide: true, encoding: 'utf8' };

function privateFolder(dir) {
  const info = stat(dir);
  if (info && !info.isDirectory()) throw new Error(`Expected a directory at ${dir}. Leaving it untouched.`);
  if (!info) mkdirSync(dir, { mode: 0o700 });
}

function settings() {
  if (!stat(app)) return null;
  const file = join(app, marker);
  if (stat(app).isDirectory() && stat(file)?.isFile()) {
    const config = json(file);
    if (config.owner === 'difforder-desktop' && insideHome(config.prefix)) return config;
  }
  throw new Error(`Unrecognized installation at ${app}. Leaving it untouched.`);
}

function writeSettings(dir, config) {
  const pending = join(dir, `${marker}.${process.pid}.tmp`);
  writeFileSync(pending, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  renameSync(pending, join(dir, marker));
}

// Only fixed npm arguments go through cmd.exe. Paths are supplied via cwd and env.
function npm(args, cwd, prefix, quiet = false) {
  const options = { ...output, cwd, stdio: quiet ? 'pipe' : 'inherit',
    env: prefix ? { ...process.env, npm_config_prefix: prefix } : process.env };
  return windows
    ? execFileSync(join(process.env.SystemRoot, 'System32', 'cmd.exe'), ['/d', '/c', 'npm.cmd', ...args], options)
    : execFileSync('npm', args, options);
}

function insideHome(dir) {
  if (typeof dir !== 'string' || !isAbsolute(dir)) return false;
  const rel = relative(home, dir);
  return rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
}

function userPrefix() {
  const global = npm(['prefix', '--global'], root, null, true).trim();
  if (insideHome(global)) return global;
  return windows ? join(process.env.APPDATA, 'npm') : join(home, '.local');
}

const binDir = (prefix) => windows ? prefix : join(prefix, 'bin');

function linkedApp(prefix) {
  if (managedCommand(prefix)) return app;
  const pkg = join(prefix, windows ? '' : 'lib', 'node_modules', 'difforder');
  const info = stat(pkg);
  if (info?.isSymbolicLink()) {
    const target = realpathSync(pkg);
    if (target === app) return app;
    if (target === legacy && json(join(legacy, 'package.json')).name === 'difforder') return legacy;
  }
  const bins = windows ? ['difforder.cmd', 'difforder.ps1', 'difforder'] : ['difforder'];
  if (info || bins.some((name) => stat(join(binDir(prefix), name)))) {
    throw new Error(`A separate difforder command exists under ${prefix}. Unlink or uninstall it first.`);
  }
  return null;
}

function linkCommand(prefix, target) {
  const flags = ['--offline', '--ignore-scripts', '--no-fund', '--no-audit', '--silent'];
  if (target) npm(['link', ...flags], target, prefix);
  else if (linkedApp(prefix)) npm(['uninstall', '--global', 'difforder', ...flags], root, prefix);
  if (linkedApp(prefix) !== target) throw new Error('Could not verify the installed command.');
}

function prepare(work, config) {
  const next = join(work, 'next');
  const pkg = json(join(source, 'package.json'));
  if (pkg.name !== 'difforder' || pkg.bin?.difforder !== './dist/bin.js') throw new Error('Invalid difforder package.');
  mkdirSync(join(next, 'scripts'), { recursive: true });
  if (existsSync(join(source, 'src', 'bin.ts'))) {
    console.log('Building the local source in a temporary directory...');
    let project = source;
    const compiler = join('node_modules', 'typescript', 'bin', 'tsc');
    if (!existsSync(join(project, compiler))) {
      project = join(work, 'source');
      mkdirSync(project);
      for (const name of ['package.json', 'package-lock.json', 'tsconfig.json', 'src']) {
        cpSync(join(source, name), join(project, name), { recursive: true });
      }
      npm(['ci', '--include=dev', '--ignore-scripts', '--prefer-offline', '--no-audit', '--no-fund'], project);
    }
    execFileSync(process.execPath, [join(project, compiler), '--outDir', join(next, 'dist')],
      { ...output, cwd: project, stdio: 'inherit' });
  } else {
    cpSync(join(source, 'dist'), join(next, 'dist'), { recursive: true });
  }
  for (const file of ['LICENSE', 'install.ps1', 'install.sh', 'scripts/login.mjs', 'scripts/portable.mjs',
    'scripts/install.mjs', 'scripts/windows-path.ps1', 'scripts/windows-uninstall.ps1', 'scripts/windows-shortcuts.ps1']) {
    copyFileSync(join(source, file), join(next, file));
  }
  if (existsSync(join(source, 'fonts'))) cpSync(join(source, 'fonts'), join(next, 'dist', 'fonts'), { recursive: true });
  if (hasBundle(source)) prepareBundle(source, next, config);
  const { name, version, type, bin, license, main, exports } = pkg;
  writeFileSync(join(next, 'package.json'), JSON.stringify({ name, version, type, bin, license, main, exports, private: true }));
  if (!windows) chmodSync(cli(next), 0o755);
  config.version = version;
  writeSettings(next, config);
  const result = execFileSync(enginePath(config), [cli(next), '--version'], { ...output, cwd: next });
  if (result.trim() !== version) throw new Error('The new CLI failed its version check.');
  return next;
}

async function start(config, open) {
  login.apply(config);
  const daemon = await runtime(app, config.version);
  if (mac && config.startup) {
    // launchd owns the foreground worker. Wait for the actual HTTP endpoint.
    const deadline = Date.now() + 12000;
    while (Date.now() < deadline) {
      const state = await daemon.getRunningDaemon();
      if (state) {
        if (open) await daemon.startDaemon({ open: true });
        return state;
      }
      await delay(200);
    }
    throw new Error('The login item did not start. Check Login Items or run with --no-startup.');
  }
  return (await daemon.startDaemon({ open })).state;
}

function showStatus(config, state) {
  console.log(`difforder v${config.version}  |  Start at login: ${config.startup ? 'on' : 'off'}`);
  console.log(state ? `Running at ${state.url} (PID ${state.pid})` : 'Stopped. Run "difforder daemon start".');
}

async function doctor(config) {
  const daemon = await runtime(app);
  const checks = [
    ['Node.js', () => process.version],
    ['Git', () => execFileSync('git', ['--version'], output).trim()],
    config.engine ? ['Bundled runtime', () => execFileSync(enginePath(config), ['--version'], output).trim()]
      : ['npm', () => npm(['--version'], root, null, true).trim()],
    ['CLI', () => {
      if (linkedApp(config.prefix) !== app || (config.engine && !commandMatches(config)) ||
          !existsSync(join(binDir(config.prefix), windows ? 'difforder.cmd' : 'difforder'))) {
        throw new Error('Run the installer to restore the command.');
      }
      return cli(app);
    }],
    ['Start at login', () => {
      login.check();
      login.verify(config);
      return config.startup ? 'on' : 'off';
    }],
    ['Local server', async () => {
      const state = await daemon.getRunningDaemon();
      if (!state) throw new Error('Stopped. Run "difforder daemon start".');
      return `${state.url} (PID ${state.pid}, requested port ${config.port})`;
    }]
  ];
  for (const [name, check] of checks) {
    try { console.log(`[ok] ${name}: ${await check()}`); }
    catch (error) {
      console.error(`[!]  ${name}: ${error.message}`);
      process.exitCode = 1;
    }
  }
}

async function setup(options) {
  const previous = settings();
  if (options.status || options.doctor || options.startup || options.uninstall || options.upgrade) {
    if (!previous) {
      if (options.status || options.uninstall) return console.log('difforder desktop is not installed.');
      throw new Error('Run the desktop installer first.');
    }
    if (options.status) return showStatus(previous, await (await runtime(app)).getRunningDaemon());
    if (options.doctor) return doctor(previous);
  }

  privateFolder(root);
  const scanRoot = options['scan-root'] ? resolve(options['scan-root']) : previous?.scanRoot;
  process.chdir(root);
  const lock = join(root, 'setup.lock');
  try {
    writeFileSync(lock, String(process.pid), { flag: 'wx', mode: 0o600 });
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    throw new Error(`Setup is already running. If it was interrupted, check ${lock}.`);
  }
  try {
    login.check();
    if (options.startup) {
      if (!mac && !windows) throw new Error('Login items are supported on Windows and macOS.');
      if (!['on', 'off'].includes(options.startup)) throw new Error('Use "difforder startup on" or "difforder startup off".');
      const config = { ...previous, startup: options.startup === 'on' };
      try {
        login.apply(config, false);
        writeSettings(app, config);
      } catch (err) {
        login.apply(previous, false);
        throw err;
      }
      return console.log(`Start at login: ${options.startup}. Your current session is unchanged.`);
    }

    if (!options.uninstall && (mac || windows) && !hasBundle(source) &&
        existsSync(join(source, 'desktop', 'windows', 'Tray.cs'))) {
      execFileSync(process.execPath, [join(source, 'scripts', 'build-native.mjs')], { ...output, stdio: 'inherit' });
    }
    const bundled = hasBundle(source);
    if (!options.uninstall && previous?.engine && !bundled) {
      throw new Error('Use the desktop package for your operating system to update this installation.');
    }
    const prefix = previous?.prefix ?? (bundled ? portablePrefix() : userPrefix());
    const priorLink = linkedApp(prefix);
    if (options.uninstall) {
      login.unload();
      await (await runtime(app)).stopDaemon();
      login.apply(null);
      if (previous.engine) writeCommand(previous, true);
      else if (priorLink === app) linkCommand(prefix, null);
      if (mac && prefix === join(home, '.local')) macCliPath(home, '', true);
      if (settings()) rmSync(app, { recursive: true, force: true, maxRetries: 8, retryDelay: 120 });
      discardEngine(previous);
      return console.log('difforder uninstalled. Your repositories and previous checkout are untouched.');
    }

    try {
      execFileSync('git', ['--version'], output);
    } catch {
      throw new Error('Install Git from https://git-scm.com and try again.');
    }
    const port = options.port ?? String(previous?.port ?? 4173);
    if (!/^\d+$/.test(port) || Number(port) > 65535) throw new Error('Use a port from 0 through 65535.');
    if (options['scan-root'] && !statSync(scanRoot).isDirectory()) throw new Error('Expected a directory for --scan-root.');
    const config = {
      owner: 'difforder-desktop', prefix, port: Number(port), scanRoot,
      startup: options.upgrade ? previous.startup : (mac || windows) && !options['no-startup']
    };
    if (!insideHome(prefix)) throw new Error('Set the npm prefix to a directory under your home folder.');
    const work = mkdtempSync(join(root, 'setup-'));
    const backup = join(work, 'previous');
    let complete = false;
    try {
      const next = prepare(work, config);
      const control = await runtime(next);
      const running = await control.getRunningDaemon();
      const activate = !options.upgrade || !!running;
      console.log(`Installing difforder v${config.version} for this user...`);
      login.unload();
      if (running) await control.stopDaemon();
      if (windows && previous?.engine && running) await delay(400);
      let installed = false;
      let migrated = false;
      let state;
      try {
        if (previous) renameSync(app, backup);
        renameSync(next, app);
        installed = true;
        if (config.engine) {
          if (priorLink && !previous?.engine) {
            linkCommand(prefix, null);
            migrated = true;
          }
          writeCommand(config);
        } else if (priorLink !== app || !existsSync(join(binDir(prefix), windows ? 'difforder.cmd' : 'difforder'))) {
          linkCommand(prefix, app);
        }
        if (activate) state = await start(config, !options['no-open'] && !options.upgrade);
        else login.apply(config, false);
      } catch (err) {
        console.error('Could not activate this version. Restoring the previous installation...');
        if (installed) {
          login.unload();
          await control.stopDaemon();
          if (!previous) login.apply(null);
          if (config.engine) {
            if (previous?.engine) writeCommand(previous);
            else if (managedCommand(prefix)) writeCommand(config, true);
          } else if (priorLink !== app && linkedApp(prefix) === app) linkCommand(prefix, priorLink);
          renameSync(app, next);
        }
        if (existsSync(backup)) renameSync(backup, app);
        if (migrated) linkCommand(prefix, priorLink);
        if (previous) {
          if (running) await start(previous, false);
          else login.apply(previous, false);
        } else if (running) {
          const original = priorLink ?? source;
          if (existsSync(cli(original))) execFileSync(process.execPath, [cli(original), 'daemon', 'start', '--no-open'], output);
        }
        throw err;
      }
      complete = true;
      discardEngine(previous, config);
      showStatus(config, state);
      if (!process.env.PATH?.split(delimiter).some((p) => resolve(p) === binDir(prefix))) {
        let profile;
        if (mac && prefix === join(home, '.local')) {
          try {
            profile = macCliPath(home, process.env.SHELL ?? '/bin/zsh');
          } catch (err) {
            console.warn(`Could not update the shell profile: ${err.message}`);
          }
        }
        console.log(profile ? `Added ~/.local/bin to ~/${profile}. Open a new terminal to use difforder.`
          : `Add ${binDir(prefix)} to PATH to use the difforder command.`);
      }
      console.log('Use "difforder daemon open" for the browser or "difforder help" for all commands.');
    } finally {
      if (!complete && !existsSync(backup)) discardEngine(config, previous);
      // A failed rollback must leave the previous version available for recovery.
      if (complete || !existsSync(backup)) {
        rmSync(work, { recursive: true, force: true, maxRetries: 8, retryDelay: 120 });
      } else console.error(`Previous installation preserved at ${backup}`);
    }
  } finally {
    rmSync(lock, { force: true });
  }
}

try {
  const { values } = parseArgs({ options: {
    help: { type: 'boolean', short: 'h' }, status: { type: 'boolean' }, doctor: { type: 'boolean' },
    uninstall: { type: 'boolean' }, upgrade: { type: 'boolean' }, startup: { type: 'string' },
    'no-open': { type: 'boolean' }, 'no-startup': { type: 'boolean' },
    port: { type: 'string' }, 'scan-root': { type: 'string' }
  } });
  if (values.help) console.log('sh install.sh [--no-open] [--no-startup] [--port N] [--scan-root PATH] | --status | --uninstall');
  else await setup(values);
} catch (err) {
  console.error(`difforder setup: ${err.message}`);
  process.exitCode = 1;
}
