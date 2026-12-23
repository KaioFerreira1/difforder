import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface DaemonState {
  pid: number;
  trayPid?: number;
  port: number;
  url: string;
  startedAt: string;
}

export function getDaemonStatePath(): string {
  return path.join(os.homedir(), '.difforder', 'daemon.json');
}

export function readDaemonState(): DaemonState | null {
  const file = getDaemonStatePath();
  if (!existsSync(file)) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<DaemonState>;
    if (typeof parsed.pid === 'number' && Number.isSafeInteger(parsed.pid) && parsed.pid > 0 &&
      typeof parsed.port === 'number' && Number.isInteger(parsed.port) && parsed.port > 0 &&
      parsed.port <= 65535 && parsed.url === `http://127.0.0.1:${parsed.port}`) {
      return {
        pid: parsed.pid,
        port: parsed.port,
        url: parsed.url,
        startedAt: parsed.startedAt ?? ''
      };
    }
    return null;
  } catch {
    return null;
  }
}

// At login, the OS and a manual launch can both reach listen() before
// either server has published its port. Publish a complete file exactly once.
export function claimDaemonState(state: DaemonState): boolean {
  const file = getDaemonStatePath();
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const pending = `${file}.${randomUUID()}.tmp`;
  writeFileSync(pending, JSON.stringify(state, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  try {
    linkSync(pending, file);
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw err;
  } finally {
    rmSync(pending, { force: true });
  }
}

export function clearDaemonState(pid: number): void {
  if (readDaemonState()?.pid === pid) rmSync(getDaemonStatePath(), { force: true });
}

async function checkDaemonHealth(url: string): Promise<{ ok: boolean; pid?: number; trayPid?: number }> {
  try {
    const res = await fetch(`${url}/api/health`, {
      signal: AbortSignal.timeout(1500),
      redirect: 'error'
    });
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as { ok?: boolean; app?: string; pid?: number; trayPid?: number };
    if (data.ok === true && data.app === 'difforder') {
      return { ok: true, pid: data.pid, trayPid: Number.isSafeInteger(data.trayPid) ? data.trayPid : undefined };
    }
    return { ok: false };
  } catch (err) {
    // A slow repo scan can block the event loop. Keep the existing state
    // instead of starting a second server when the probe times out.
    if ((err as Error).name === 'TimeoutError') {
      throw new Error('The difforder daemon is busy. Try again in a moment.');
    }
    return { ok: false };
  }
}

export async function getRunningDaemon(): Promise<DaemonState | null> {
  const state = readDaemonState();
  if (!state) {
    const file = getDaemonStatePath();
    if (existsSync(file) && !readDaemonState()) rmSync(file, { force: true });
    return null;
  }
  const health = await checkDaemonHealth(state.url);
  if (!health.ok || health.pid !== state.pid) {
    clearDaemonState(state.pid);
    return null;
  }
  return { ...state, trayPid: health.trayPid };
}

export function openUrl(url: string): void {
  try {
    if (process.platform === 'win32') {
      execFile('cmd', ['/c', 'start', '', url], { windowsHide: true }, () => {});
    } else if (process.platform === 'darwin') {
      execFile('open', [url], () => {});
    } else {
      execFile('xdg-open', [url], () => {});
    }
  } catch {
    // Best-effort browser open
  }
}

export async function startDaemon(options: {
  port?: number;
  cwd?: string;
  open?: boolean;
} = {}): Promise<{ state: DaemonState; alreadyRunning: boolean }> {
  const existing = await getRunningDaemon();
  if (existing) {
    if (options.open !== false) {
      openUrl(existing.url);
    }
    return { state: existing, alreadyRunning: true };
  }

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const binScript = path.resolve(__dirname, 'bin.js');

  const settingsFile = path.join(os.homedir(), '.difforder', 'desktop', 'installation.json');
  const defaults = existsSync(settingsFile) && path.dirname(settingsFile) === path.dirname(__dirname)
    ? JSON.parse(readFileSync(settingsFile, 'utf8'))
    : {};
  const port = options.port ?? defaults.port;
  const cwd = options.cwd ?? defaults.scanRoot;
  const childArgs = [binScript, 'ui', '--no-open', '--daemon-worker'];
  if (port !== undefined) childArgs.push('--port', String(port));
  if (cwd) childArgs.push('--cwd', path.resolve(cwd));

  const engine = typeof defaults.engine === 'string' && /^[a-f0-9]{64}$/.test(defaults.engine)
    ? path.join(os.homedir(), '.difforder', 'runtimes', defaults.engine, process.platform === 'win32' ? 'node.exe' : 'node')
    : process.execPath;
  const child = spawn(engine, childArgs, {
    // A terminal restart inside another Git checkout should restore the
    // managed session, not silently switch to that checkout.
    cwd: defaults.owner === 'difforder-desktop' ? os.homedir() : undefined,
    detached: true,
    windowsHide: true,
    stdio: 'ignore'
  });
  let spawnError: Error | undefined;
  child.on('error', (error) => { spawnError = error; });
  child.unref();

  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 150));
    if (spawnError) throw spawnError;
    const state = readDaemonState();
    if (state) {
      const health = await checkDaemonHealth(state.url);
      if (health.ok && health.pid === state.pid) {
        if (options.open !== false) {
          openUrl(state.url);
        }
        return { state, alreadyRunning: state.pid !== child.pid };
      }
    }
  }

  throw new Error('Timed out waiting for difforder daemon to start.');
}

export async function stopDaemon(): Promise<{ stopped: boolean; state?: DaemonState }> {
  const state = await getRunningDaemon();
  if (!state) return { stopped: false };

  try {
    process.kill(state.pid, 'SIGTERM');
  } catch {
    return { stopped: false };
  }

  // Wait for the listener to release its port before an update restarts it.
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 50));
    const health = await checkDaemonHealth(state.url);
    if (health.pid !== state.pid) {
      clearDaemonState(state.pid);
      return { stopped: true, state };
    }
  }
  throw new Error('Timed out waiting for difforder to stop.');
}
