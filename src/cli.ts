#!/usr/bin/env node
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeWithConfig } from './analyzer.js';
import { commandHelp, desktopCommand, hasTopic, isDesktopCommand } from './desktop.js';
import {
  clearDaemonState,
  getRunningDaemon,
  openUrl,
  claimDaemonState,
  startDaemon,
  stopDaemon
} from './daemon.js';
import {
  formatHtml,
  formatJson,
  formatMarkdown,
  formatOrderfile,
  formatTerminal
} from './formatters/index.js';
import { runGitDiffWithOrder } from './git.js';
import { startUiServer } from './server.js';
import { runInteractiveReview } from './tui.js';
import { readSettings } from './settings.js';
import { startTray } from './tray.js';
import type { AnalysisOptions, DifforderConfig } from './types.js';

type OutputFormat = 'terminal' | 'markdown' | 'json' | 'orderfile' | 'html';

export interface ParsedCliArgs {
  command: 'guide' | 'diff' | 'review' | 'ui' | 'daemon';
  daemonAction?: 'start' | 'stop' | 'status' | 'open';
  daemon: boolean;
  daemonWorker: boolean;
  ref?: string;
  staged: boolean;
  includeUntracked: boolean;
  format: OutputFormat;
  outPath?: string;
  prUrl?: string;
  includeMermaid: boolean;
  color?: boolean;
  blastDepth?: number;
  cwd?: string;
  port?: number;
  openBrowser: boolean;
  failOnCycles: boolean;
  failOnBreaking: boolean;
  showHelp: boolean;
  showVersion: boolean;
  extraGitArgs: string[];
}

function getPackageVersion(): string {
  try {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const pkgPath = path.resolve(__dirname, '..', 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version?: string };
    return pkg.version ?? '0.2.0';
  } catch {
    return '0.2.0';
  }
}

export function getHelpText(): string {
  return `
difforder v${getPackageVersion()}
Review changed files in dependency order and see which other files import them.

USAGE
  difforder [ref] [options]
  difforder ui [options]
  difforder help [command]

REVIEW
  (default)              Print the review plan for a Git diff
  ui                     Open a local browser review on 127.0.0.1
  diff [ref] [-- args]   Show the native Git patch in dependency order
  review [ref]           Walk through the patch in the terminal

BACKGROUND SERVER
  daemon open            Open the browser and start the server if needed
  daemon start           Start the server in the background
  daemon status          Show the URL, process ID and start time
  daemon stop            Stop the current session
  restart                Restart without opening a browser

INSTALLATION
  settings               Open preferences or manage them from the CLI
  doctor                 Check the installation and server health
  startup on|off         Change automatic startup at login
  update --check         Check for a newer stable release
  update                 Install the latest stable release
  uninstall              Remove the desktop installation
  help [command]         Show this list or help for one command

OPTIONS
  -s, --staged               Analyze staged changes (\`git diff --cached\`)
  -u, --untracked            Include untracked working-tree files
  -d, --daemon               Run \`difforder ui\` detached in the background
  -f, --format <fmt>         Output format: terminal | markdown | json | orderfile | html
      --orderfile            Shorthand for \`--format orderfile\`
      --html [file]          Write interactive HTML tour (default: difforder-report.html)
  -o, --out <file>           Write output to a file instead of stdout
      --pr-url <url>         GitHub PR URL for clickable #diff-<sha256> links in markdown
      --no-mermaid           Omit Mermaid diagram from markdown output
      --no-color             Disable ANSI terminal colors
      --blast-depth <n>      Max hops for untouched blast-radius scan (0-5, default: 2)
      --cwd <dir>            Target git repository or scan directory
      --port <n>             Port for \`difforder ui\` (default: 4173, binds 127.0.0.1 only)
      --no-open              Do not auto-open browser when running \`difforder ui\`
      --fail-on-cycles       Exit with code 2 if circular dependencies exist in the diff
      --fail-on-breaking     Exit with code 3 if removed exports are still used by untouched files
  -v, --version              Print version
  -h, --help                 Show help

EXAMPLES
  difforder daemon open
  difforder help update
  difforder ui --cwd ../my-project
  difforder main...HEAD
  difforder review main...HEAD
  difforder diff main...HEAD
  difforder --staged
  difforder main...HEAD --html review.html
`.trimStart();
}

export function parseCliArgs(argv: string[]): ParsedCliArgs {
  const args: ParsedCliArgs = {
    command: 'guide',
    daemon: false,
    daemonWorker: false,
    staged: false,
    includeUntracked: false,
    format: 'terminal',
    includeMermaid: true,
    openBrowser: true,
    failOnCycles: false,
    failOnBreaking: false,
    showHelp: false,
    showVersion: false,
    extraGitArgs: []
  };

  const dashDashIdx = argv.indexOf('--');
  const ownArgs = dashDashIdx >= 0 ? argv.slice(0, dashDashIdx) : argv;
  if (dashDashIdx >= 0) {
    args.extraGitArgs = argv.slice(dashDashIdx + 1);
  }

  let i = 0;
  if (ownArgs[0] === 'diff') {
    args.command = 'diff';
    i = 1;
  } else if (ownArgs[0] === 'review') {
    args.command = 'review';
    i = 1;
  } else if (ownArgs[0] === 'ui' || ownArgs[0] === 'serve') {
    args.command = 'ui';
    i = 1;
  } else if (ownArgs[0] === 'daemon') {
    args.command = 'daemon';
    const sub = ownArgs[1];
    if (sub === 'start' || sub === 'stop' || sub === 'status' || sub === 'open') {
      args.daemonAction = sub;
      i = 2;
    } else if (!sub || sub.startsWith('-')) {
      args.daemonAction = 'status';
      i = 1;
    } else {
      throw new Error(`Unknown daemon action "${sub}". Use: start, stop, status, or open.`);
    }
  }

  while (i < ownArgs.length) {
    const token = ownArgs[i]!;
    switch (token) {
      case '-h':
      case '--help':
        args.showHelp = true;
        break;
      case '-v':
      case '--version':
        args.showVersion = true;
        break;
      case '-s':
      case '--staged':
        args.staged = true;
        break;
      case '-u':
      case '--untracked':
        args.includeUntracked = true;
        break;
      case '--orderfile':
        args.format = 'orderfile';
        break;
      case '--no-mermaid':
        args.includeMermaid = false;
        break;
      case '--no-color':
        args.color = false;
        break;
      case '--color':
        args.color = true;
        break;
      case '--fail-on-cycles':
        args.failOnCycles = true;
        break;
      case '--fail-on-breaking':
        args.failOnBreaking = true;
        break;
      case '--no-open':
        args.openBrowser = false;
        break;
      case '-d':
      case '--daemon':
        args.daemon = true;
        break;
      case '--daemon-worker':
        args.daemonWorker = true;
        break;
      case '--port': {
        const value = ownArgs[++i] ?? '';
        const val = Number(value);
        if (!/^\d+$/.test(value) || val > 65535) {
          throw new Error('Invalid --port value. Use an integer between 0 and 65535.');
        }
        args.port = val;
        break;
      }
      case '--html': {
        args.format = 'html';
        const maybeFile = ownArgs[i + 1];
        if (maybeFile && !maybeFile.startsWith('-')) {
          args.outPath = maybeFile;
          i++;
        } else if (!args.outPath) {
          args.outPath = 'difforder-report.html';
        }
        break;
      }
      case '-f':
      case '--format': {
        const val = ownArgs[++i]?.toLowerCase();
        if (val === 'md' || val === 'markdown') args.format = 'markdown';
        else if (
          val === 'terminal' ||
          val === 'json' ||
          val === 'orderfile' ||
          val === 'html'
        ) {
          args.format = val;
        } else {
          throw new Error(
            `Unknown format "${val ?? ''}". Expected: terminal, markdown, json, orderfile, or html.`
          );
        }
        break;
      }
      case '-o':
      case '--out': {
        const val = ownArgs[++i];
        if (!val) throw new Error('Missing file path after --out.');
        args.outPath = val;
        break;
      }
      case '--pr-url': {
        const val = ownArgs[++i];
        if (!val) throw new Error('Missing URL after --pr-url.');
        args.prUrl = val;
        break;
      }
      case '--blast-depth': {
        const val = Number.parseInt(ownArgs[++i] ?? '', 10);
        if (!Number.isFinite(val) || val < 0 || val > 5) {
          throw new Error('Invalid --blast-depth value. Use an integer between 0 and 5.');
        }
        args.blastDepth = val;
        break;
      }
      case '--cwd': {
        const val = ownArgs[++i];
        if (!val) throw new Error('Missing directory after --cwd.');
        args.cwd = val;
        break;
      }
      default: {
        if (token.startsWith('-')) {
          throw new Error(`Unknown option: ${token}. Run \`difforder --help\` for usage.`);
        }
        if (!args.ref) {
          args.ref = token;
        } else {
          throw new Error(`Unexpected positional argument: ${token}`);
        }
      }
    }
    i++;
  }

  return args;
}

async function runUiCommand(parsed: ParsedCliArgs): Promise<void> {
  const action = parsed.command === 'daemon' ? parsed.daemonAction ?? 'status' : undefined;
  if (action === 'stop') {
    const { stopped, state } = await stopDaemon();
    process.stdout.write(stopped && state
      ? `difforder daemon stopped (PID ${state.pid})\n`
      : 'difforder daemon is not running.\n');
    return;
  }
  if (action === 'status') {
    const state = await getRunningDaemon();
    process.stdout.write(state
      ? `difforder daemon is running at ${state.url} (PID ${state.pid}, started ${state.startedAt})\n`
      : 'difforder daemon is not running. Start it with: difforder daemon start\n');
    if (state?.trayPid) process.stdout.write(`difforder tray PID ${state.trayPid}\n`);
    return;
  }
  if (action === 'start' || action === 'open' || (parsed.daemon && !parsed.daemonWorker)) {
    const { state, alreadyRunning } = await startDaemon({
      port: parsed.port,
      cwd: parsed.cwd,
      open: parsed.openBrowser
    });
    const status = alreadyRunning ? 'already running' : 'started in background';
    process.stdout.write(`difforder daemon ${status} at ${state.url} (PID ${state.pid})\n`);
    return;
  }

  // launchd starts the worker directly so it can supervise the server.
  if (parsed.daemonWorker && await getRunningDaemon()) return;
  const prefs = parsed.daemonWorker ? readSettings().values : {};
  const srv = await startUiServer({
    worker: parsed.daemonWorker, version: getPackageVersion(),
    initialRepo: parsed.cwd,
    scanRoot: parsed.cwd,
    port: Number(prefs['general.port']) || parsed.port,
    open: !parsed.daemonWorker && parsed.openBrowser
  });
  if (parsed.daemonWorker) {
    try {
      const claimed = claimDaemonState({
        pid: process.pid,
        port: srv.port,
        url: srv.url,
        startedAt: new Date().toISOString()
      });
      if (!claimed) return await srv.close();
      if (prefs['general.tray'] !== false) startTray(srv.port, getPackageVersion());
      if (prefs['general.browser']) openUrl(srv.url);
    } catch (error) {
      await srv.close();
      throw error;
    }
  } else {
    process.stdout.write(`\ndifforder UI running at ${srv.url} (localhost only)\n`);
    process.stdout.write('Press Ctrl+C to stop.\n');
  }
  const shutdown = (): void => {
    void srv.close().finally(() => {
      if (parsed.daemonWorker) clearDaemonState(process.pid);
      process.exit(0);
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

export function runCli(argv: string[]): number {
  let parsed: ParsedCliArgs;
  try {
    const [command = '', ...args] = argv;
    if (command === 'help' || (hasTopic(command) && ['-h', '--help'].includes(args[0] ?? ''))) {
      const topic = command === 'help' ? args[0] : command;
      process.stdout.write(topic ? commandHelp(topic) + '\n' : getHelpText());
      return 0;
    }
    if (isDesktopCommand(command)) {
      void desktopCommand(command, args, getPackageVersion()).catch((err) => {
        process.stderr.write(`difforder: ${(err as Error).message}\n`);
        process.exitCode = 1;
      });
      return 0;
    }
    parsed = parseCliArgs(argv);
  } catch (err) {
    process.stderr.write(`difforder: ${(err as Error).message}\n`);
    return 1;
  }

  if (parsed.showHelp) {
    process.stdout.write(getHelpText());
    return 0;
  }

  if (parsed.showVersion) {
    process.stdout.write(`${getPackageVersion()}\n`);
    return 0;
  }

  if (parsed.command === 'daemon' || parsed.command === 'ui') {
    void runUiCommand(parsed).catch((err) => {
      process.stderr.write(`difforder: ${(err as Error).message}\n`);
      process.exitCode = 1;
    });
    return 0;
  }

  const analysisOptions: AnalysisOptions = {
    cwd: parsed.cwd,
    ref: parsed.ref,
    staged: parsed.staged,
    includeUntracked: parsed.includeUntracked,
    includeDiffText: parsed.format === 'html',
    maxBlastRadiusDepth: parsed.blastDepth
  };

  let result;
  let repoConfig: DifforderConfig;
  try {
    ({ result, config: repoConfig } = analyzeWithConfig(analysisOptions));
  } catch (err) {
    const msg = (err as Error).message || String(err);
    process.stderr.write(`difforder: failed to analyze git diff — ${msg}\n`);
    return 1;
  }

  if (parsed.command === 'diff') {
    if (result.totalFiles === 0) {
      process.stderr.write(`difforder: no changed files found for "${result.refSpec}".\n`);
      return 0;
    }
    const orderedPaths = result.steps.map((s) => s.path);
    return runGitDiffWithOrder(
      result.repoRoot,
      orderedPaths,
      analysisOptions,
      parsed.extraGitArgs
    );
  }

  if (parsed.command === 'review') {
    void runInteractiveReview(result, analysisOptions).then((code) => {
      process.exitCode = code;
    });
    return 0;
  }

  let output: string;
  switch (parsed.format) {
    case 'markdown':
      output = formatMarkdown(result, {
        prUrl: parsed.prUrl,
        includeMermaid: parsed.includeMermaid
      });
      break;
    case 'json':
      output = formatJson(result);
      break;
    case 'orderfile':
      output = formatOrderfile(result);
      break;
    case 'html':
      output = formatHtml(result);
      break;
    case 'terminal':
    default:
      output = formatTerminal(result, { color: parsed.color });
      break;
  }

  if (parsed.outPath) {
    const resolvedOut = path.resolve(parsed.cwd ?? process.cwd(), parsed.outPath);
    writeFileSync(resolvedOut, output, 'utf8');
    process.stderr.write(`difforder: wrote ${parsed.format} report to ${resolvedOut}\n`);
  } else {
    process.stdout.write(output);
    if (!output.endsWith('\n')) {
      process.stdout.write('\n');
    }
  }

  const shouldFailCycles =
    parsed.failOnCycles || repoConfig.failOnCycles === true;
  const shouldFailBreaking =
    parsed.failOnBreaking || repoConfig.failOnBreaking === true;

  if (shouldFailBreaking && result.breakingExports.length > 0) {
    process.stderr.write(
      `difforder: failing due to --fail-on-breaking (${result.breakingExports.length} breaking export removal(s) detected)\n`
    );
    return 3;
  }

  if (shouldFailCycles && result.cycles.length > 0) {
    process.stderr.write(
      `difforder: failing due to --fail-on-cycles (${result.cycles.length} cycle group(s) detected)\n`
    );
    return 2;
  }

  return 0;
}

function isDirectCliExecution(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    const a = realpathSync(entry);
    const b = realpathSync(fileURLToPath(import.meta.url));
    return process.platform === 'win32'
      ? a.toLowerCase() === b.toLowerCase()
      : a === b;
  } catch {
    const a = path.resolve(entry);
    const b = path.resolve(fileURLToPath(import.meta.url));
    return process.platform === 'win32'
      ? a.toLowerCase() === b.toLowerCase()
      : a === b;
  }
}

if (isDirectCliExecution()) {
  const code = runCli(process.argv.slice(2));
  if (code !== 0) {
    process.exitCode = code;
  }
}
