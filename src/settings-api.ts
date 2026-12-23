import { execFile, spawn } from 'node:child_process';
import { closeSync, existsSync, openSync, readFileSync, statSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { checkRelease, isNewerVersion } from './update.js';
import { patchSettings, readSettings, settingsFile } from './settings.js';
import type { ProjectApi } from './project-api.js';

const run = promisify(execFile);
const desktop = join(homedir(), '.difforder', 'desktop');
const installed = join(desktop, 'installation.json');
const cli = join(desktop, 'dist', 'bin.js');
const log = join(dirname(desktop), 'desktop.log');

export class SettingsApi {
  readonly file: string;
  readonly managed: boolean;
  private update?: string;
  private lastSeen = Date.now();

  constructor(private projects: ProjectApi, private version: string, worker?: boolean, library?: string) {
    this.file = library ? join(dirname(library), 'settings.json') : settingsFile;
    this.managed = !!worker && !library && dirname(dirname(fileURLToPath(import.meta.url))) === desktop && existsSync(installed);
  }

  initial() {
    const installation = this.managed ? JSON.parse(readFileSync(installed, 'utf8')) : {};
    return { preferences: readSettings(this.file), managed: this.managed, startup: !!installation.startup, version: this.version };
  }

  idle() {
    return this.managed && Date.now() - this.lastSeen > 90000 && readSettings(this.file).values['general.background'] === false;
  }

  async handle(input: Record<string, unknown>) {
    const { op } = input;
    if (op === 'ping') {
      this.lastSeen = Date.now();
      return { ok: true };
    }
    if (op === 'save') {
      const id = input.project;
      if (id !== undefined && typeof id !== 'string') throw new Error('Invalid project ID.');
      if (id) this.projects.requireProject(id);
      const data = patchSettings(this.file, input.changes, id);
      this.lastSeen = Date.now();
      return data;
    }
    if (op === 'check') {
      const release = await checkRelease();
      const latest = release?.tag_name.slice(1);
      this.update = latest && isNewerVersion(this.version, latest) ? latest : undefined;
      return { latest, available: !!this.update, notes: release?.body?.slice(0, 8000) ?? '' };
    }
    if (!this.managed) throw new Error('Open the installed desktop app to manage the service.');
    if (op === 'startup' && typeof input.enabled === 'boolean') {
      await run(process.execPath, [cli, 'startup', input.enabled ? 'on' : 'off'], { windowsHide: true, timeout: 20000 });
      return { ok: true };
    }
    if (op === 'folder') {
      const tool = process.platform === 'win32' ? join(process.env.SystemRoot!, 'explorer.exe') : '/usr/bin/open';
      await run(tool, [dirname(desktop)], { windowsHide: true }).catch((err) => {
        if (process.platform !== 'win32' || err.code !== 1) throw err;
      });
      return { ok: true };
    }
    if (op === 'logs') return { text: existsSync(log) ? readFileSync(log, 'utf8').slice(-12000) : 'No service events yet.' };
    if (op === 'doctor') {
      const result = await run(process.execPath, [cli, 'doctor'], { windowsHide: true, timeout: 20000 })
        .catch((err) => ({ stdout: String(err.stdout || '') + String(err.stderr || err.message) }));
      return { text: result.stdout };
    }
    if (op === 'restart' || (op === 'update' && this.update && input.version === this.update)) {
      const update = op === 'update' ? this.update : undefined;
      this.update = undefined;
      if (existsSync(log) && statSync(log).size > 256000) renameSync(log, log + '.old');
      const fd = openSync(log, 'a', 0o600);
      try {
        const child = spawn(process.execPath, [cli, op], {
          cwd: homedir(), stdio: ['ignore', fd, fd], detached: true, windowsHide: true,
          env: { ...process.env, DIFFORDER_EXPECT_RELEASE: update }
        });
        await new Promise<void>((resolve, reject) => {
          child.once('error', reject);
          child.once('spawn', resolve);
        });
        child.unref();
      } finally { closeSync(fd); }
      return { ok: true };
    }
    throw new Error('Unsupported settings action.');
  }
}
