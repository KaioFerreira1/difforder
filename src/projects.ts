import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Project, ProjectList, ProjectSession } from './review-types.js';

const run = promisify(execFile);
export const projectColors = ['accent', 'blue', 'purple', 'orange', 'red', 'green', 'muted'];
export const projectIcons = ['folder', 'code', 'layers', 'graph', 'cube', 'terminal', 'bolt'];

function text(value: unknown, limit = 256): string {
  if (typeof value !== 'string' || value.length > limit || /[\0\r\n]/.test(value)) {
    throw new Error('Invalid project field.');
  }
  return value;
}

function choice(value: unknown, allowed: string[]) {
  if (typeof value !== 'string' || !allowed.includes(value)) throw new Error('Unknown project style.');
  return value;
}

function session(input: Record<string, unknown>): ProjectSession {
  const { reviewed, total } = input;
  if (!Array.isArray(reviewed) || typeof total !== 'number' || !Number.isSafeInteger(total) ||
      total < reviewed.length || reviewed.length > 10000 ||
      !reviewed.every((v) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v))) {
    throw new Error('Invalid review progress.');
  }
  return {
    branch: text(input.branch, 1024), range: text(input.range, 2048), key: text(input.key),
    file: text(input.file, 4096), reviewed: [...new Set<string>(reviewed)], total,
    split: input.split === true, wrap: input.wrap === true,
    collapsed: input.collapsed === true, alpha: input.alpha === true
  };
}

export function projectRoot(value: unknown): string {
  const folder = text(value, 4096).trim();
  if (!path.isAbsolute(folder) || (process.platform === 'win32' && /^[/\\]{2}/.test(folder))) {
    throw new Error('Choose a local folder using its full path.');
  }
  try {
    const root = realpathSync.native(folder);
    if (statSync(root).isDirectory()) return root;
  } catch { /* Do not expose internal filesystem errors. */ }
  throw new Error('Folder not found or inaccessible. Choose a folder you can open.');
}

export function available(project: Project): boolean {
  try {
    return realpathSync.native(project.path) === project.path && statSync(project.path).isDirectory();
  } catch { return false; }
}

export function hasGit(project: Project): boolean {
  return available(project) && existsSync(path.join(project.path, '.git'));
}

export async function projectStatus(project: Project) {
  if (!available(project)) return { missing: true };
  if (!hasGit(project)) return { git: false };
  const args = ['--no-optional-locks', '-c', 'core.fsmonitor=false', 'status', '--porcelain=v1', '-z', '--branch'];
  const { stdout } = await run('git', args, {
    cwd: project.path, windowsHide: true, timeout: 6000, maxBuffer: 4 * 1024 * 1024,
    env: { ...process.env, LC_ALL: 'C' }
  });
  const entries = stdout.split('\0');
  const branch = entries.shift()?.replace(/^## (?:No commits yet on |Initial commit on )?/, '').split('...')[0];
  let dirty = 0;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    if (!entry) continue;
    dirty++;
    if (/[RC]/.test(entry.slice(0, 2))) i++; // -z adds the old path for renames and copies.
  }
  return { git: true, branch, dirty };
}

// Keep saved projects outside the replaceable application directory. Mutations
// read the latest file and do not yield until the new snapshot is published.
export class ProjectStore {
  constructor(private readonly file = path.join(homedir(), '.difforder', 'projects.json')) {}

  read(): ProjectList {
    if (!existsSync(this.file)) return { active: null, projects: [] };
    const list = JSON.parse(readFileSync(this.file, 'utf8')) as ProjectList;
    if (!Array.isArray(list.projects) || list.projects.some((p) => !p || typeof p.path !== 'string' ||
      !path.isAbsolute(p.path) || typeof p.id !== 'string' || !/^[a-f0-9-]{36}$/.test(p.id))) {
      throw new Error('Invalid projects.json. Check the saved file before continuing.');
    }
    return list;
  }

  find(id: unknown): Project {
    const item = this.read().projects.find((p) => p.id === id);
    if (!item) throw new Error('Project is no longer linked.');
    return item;
  }

  change(input: Record<string, unknown>): ProjectList {
    const list = this.read();
    const all = list.projects;
    const { op, id } = input;
    const item = all.find((p) => p.id === id);
    if (op === 'add') {
      const root = projectRoot(input.path);
      let project = all.find((p) => p.path === root);
      if (!project) {
        if (all.length >= 200) throw new Error('Remove a project before adding another.');
        project = { id: randomUUID(), path: root, name: path.basename(root) || root, icon: 'folder',
          color: projectColors[all.length % projectColors.length]!, pinned: false, opened: 0 };
        all.push(project);
      }
      list.active = project.id;
      project.opened = Date.now();
    } else if (op === 'close') {
      list.active = null;
    } else {
      if (!item) throw new Error('Project is no longer linked.');
      switch (op) {
        case 'open':
          if (!available(item)) throw new Error('Folder unavailable. Reconnect it from the project menu.');
          list.active = item.id;
          item.opened = Date.now();
          break;
        case 'edit': {
          const name = text(input.name, 72).trim();
          if (!name) throw new Error('Enter a project name.');
          item.name = name;
          item.icon = choice(input.icon, projectIcons);
          item.color = choice(input.color, projectColors);
          break;
        }
        case 'reconnect': {
          const root = projectRoot(input.path);
          if (all.some((p) => p !== item && p.path === root)) throw new Error('That project is already linked.');
          item.path = root;
          delete item.session;
          break;
        }
        case 'pin':
          item.pinned = !item.pinned;
          break;
        case 'order': {
          const ids = input.ids;
          const pins = all.filter((p) => p.pinned);
          if (!Array.isArray(ids) || ids.length !== pins.length || !pins.every((p) => ids.includes(p.id))) {
            throw new Error('Pinned projects changed. Reopen the menu.');
          }
          list.projects = [...pins.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)), ...all.filter((p) => !p.pinned)];
          break;
        }
        case 'remove':
          list.projects = all.filter((p) => p !== item);
          if (list.active === id) list.active = null;
          break;
        case 'session':
          item.session = session(input);
          break;
        default: throw new Error('Unknown project action.');
      }
    }
    mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
    const pending = this.file + '.' + randomUUID() + '.tmp';
    writeFileSync(pending, JSON.stringify(list) + '\n', { flag: 'wx', mode: 0o600 });
    try { renameSync(pending, this.file); }
    finally { rmSync(pending, { force: true }); }
    return list;
  }
}
