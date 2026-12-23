import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface DaemonState {
  pid: number;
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
    if (
      typeof parsed.pid === 'number' &&
      typeof parsed.port === 'number' &&
      typeof parsed.url === 'string'
    ) {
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

export function writeDaemonState(state: DaemonState): void {
  const file = getDaemonStatePath();
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(state, null, 2) + '\n', 'utf8');
}

export function clearDaemonState(): void {
  const file = getDaemonStatePath();
  if (existsSync(file)) {
    rmSync(file, { force: true });
  }
}

async function checkDaemonHealth(url: string): Promise<{ ok: boolean; pid?: number }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const res = await fetch(`${url}/api/health`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as { ok?: boolean; app?: string; pid?: number };
    if (data.ok === true && data.app === 'difforder') {
      return { ok: true, pid: data.pid };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function getRunningDaemon(): Promise<DaemonState | null> {
  const state = readDaemonState();
  if (!state) return null;
  const health = await checkDaemonHealth(state.url);
  if (!health.ok) {
    clearDaemonState();
    return null;
  }
  return state;
}

function openUrl(url: string): void {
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

  const childArgs = [binScript, 'ui', '--no-open', '--daemon-worker'];
  if (options.port !== undefined) {
    childArgs.push('--port', String(options.port));
  }
  if (options.cwd) {
    childArgs.push('--cwd', options.cwd);
  }

  const child = spawn(process.execPath, childArgs, {
    detached: true,
    windowsHide: true,
    stdio: 'ignore'
  });
  child.unref();

  // Poll briefly until daemon writes its state and responds healthy (up to 4s)
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 150));
    const state = readDaemonState();
    if (state && state.pid === child.pid) {
      const health = await checkDaemonHealth(state.url);
      if (health.ok) {
        if (options.open !== false) {
          openUrl(state.url);
        }
        return { state, alreadyRunning: false };
      }
    }
  }

  throw new Error('Timed out waiting for difforder daemon to start.');
}

export async function stopDaemon(): Promise<{ stopped: boolean; state?: DaemonState }> {
  const state = await getRunningDaemon();
  if (!state) {
    clearDaemonState();
    return { stopped: false };
  }

  try {
    process.kill(state.pid, 'SIGTERM');
  } catch {
    // Process may already have exited
  }

  clearDaemonState();
  return { stopped: true, state };
}
