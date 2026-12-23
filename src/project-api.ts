import { execFile } from 'node:child_process';
import type { IncomingMessage } from 'node:http';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { available, hasGit, ProjectStore, projectStatus } from './projects.js';
import { FolderPicker } from './folder-picker.js';
import type { ProjectList } from './review-types.js';

const run = promisify(execFile);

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
  readonly picker = new FolderPicker();
  private readonly store: ProjectStore;

  constructor(file?: string) {
    this.store = new ProjectStore(file);
  }

  requireProject(id: string) { this.store.find(id); }

  linked(folder: string) {
    return this.store.read().projects.some((item) => item.path === folder && hasGit(item));
  }

  // Review fingerprints are only needed for the project being opened.
  private summary(list: ProjectList) {
    return { active: list.active, projects: list.projects.map(({ session, ...item }) => ({
      ...item, missing: !available(item), git: hasGit(item),
      progress: session && { done: session.reviewed.length, total: session.total, branch: session.branch }
    })) };
  }

  async handle(req: IncomingMessage, url: URL, signal: AbortSignal) {
    const id = url.searchParams.get('id');
    if (req.method === 'GET') {
      if (url.pathname === '/api/project-status') return projectStatus(this.store.find(id));
      if (!id) return this.summary(this.store.read());
      const project = this.store.find(id);
      return { ...project, git: hasGit(project) };
    }
    if (req.method !== 'POST' || url.pathname !== '/api/projects') throw new Error('Unsupported request.');
    const input = await readAction(req);
    if (input.op === 'pick') {
      return { folder: await this.picker.open(signal) };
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
