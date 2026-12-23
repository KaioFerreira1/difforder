import { execFile } from 'node:child_process';
import type { IncomingMessage } from 'node:http';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { available, ProjectStore, projectStatus } from './projects.js';
import type { ProjectList } from './review-types.js';

const run = promisify(execFile);

async function pickFolder(): Promise<string | null> {
  let tool: string;
  let args: string[];
  if (process.platform === 'win32') {
    tool = join(process.env.SystemRoot!, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    args = ['-NoProfile', '-NonInteractive', '-Sta', '-Command', [
      '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
      '$shell = New-Object -ComObject Shell.Application',
      '$folder = $shell.BrowseForFolder(0, "Choose a Git repository for difforder", 0x51, 0)',
      'if ($folder) { [Console]::Write($folder.Self.Path) }'
    ].join('; ')];
  } else if (process.platform === 'darwin') {
    tool = '/usr/bin/osascript';
    args = ['-e', 'try', '-e', 'POSIX path of (choose folder with prompt "Choose a Git repository for difforder")',
      '-e', 'on error number -128', '-e', 'return ""', '-e', 'end try'];
  } else {
    tool = 'zenity';
    args = ['--file-selection', '--directory', '--title=Choose a Git repository for difforder'];
  }
  try {
    const { stdout } = await run(tool, args, { windowsHide: true, timeout: 180000 });
    return stdout.trim() || null;
  } catch (error) {
    if (tool === 'zenity' && (error as { code?: number }).code === 1) return null;
    throw new Error('Folder picker unavailable. Paste an absolute path instead.');
  }
}

export async function readAction(req: IncomingMessage): Promise<Record<string, unknown>> {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) throw new Error('Expected JSON.');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 768 * 1024) throw new Error('Request too large.');
    chunks.push(chunk);
  }
  const body = JSON.parse(Buffer.concat(chunks).toString());
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid action.');
  return body;
}

export class ProjectApi {
  private picking = false;
  private readonly store: ProjectStore;

  constructor(file?: string) {
    this.store = new ProjectStore(file);
  }

  linked(folder: string) {
    return this.store.read().projects.some((item) => item.path === folder && available(item));
  }

  // Review fingerprints are only needed for the project being opened.
  private summary(list: ProjectList) {
    return { active: list.active, projects: list.projects.map(({ session, ...item }) => ({
      ...item, missing: !available(item),
      progress: session && { done: session.reviewed.length, total: session.total, branch: session.branch }
    })) };
  }

  async handle(req: IncomingMessage, url: URL) {
    const id = url.searchParams.get('id');
    if (req.method === 'GET') {
      if (url.pathname === '/api/project-status') return projectStatus(this.store.find(id));
      return id ? this.store.find(id) : this.summary(this.store.read());
    }
    if (req.method !== 'POST' || url.pathname !== '/api/projects') throw new Error('Unsupported request.');
    const input = await readAction(req);
    if (input.op === 'pick') {
      if (this.picking) throw new Error('A folder picker is already open.');
      this.picking = true;
      try { return { folder: await pickFolder() }; }
      finally { this.picking = false; }
    }
    if (input.op === 'reveal') {
      const project = this.store.find(input.id);
      if (!available(project)) throw new Error('Folder unavailable.');
      const tool = process.platform === 'win32' ? join(process.env.SystemRoot!, 'explorer.exe')
        : process.platform === 'darwin' ? '/usr/bin/open' : 'xdg-open';
      // Explorer can exit with status 1 when delegating to an existing window.
      await run(tool, [project.path], { timeout: 8000 }).catch((err) => {
        if (process.platform !== 'win32' || err.code !== 1) throw new Error('Could not open the folder.');
      });
      return { ok: true };
    }
    const list = this.store.change(input);
    return input.op === 'session' ? { ok: true } : this.summary(list);
  }
}
