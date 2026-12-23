import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { available, ProjectStore, projectStatus } from '../src/projects.js';
import { startUiServer } from '../src/server.js';

describe('saved projects', () => {
  let dir: string;
  let project: string;
  let file: string;
  let db: ProjectStore;
  beforeEach(() => {
    dir = realpathSync.native(mkdtempSync(join(tmpdir(), 'difforder projects ')));
    file = join(dir, 'settings', 'projects.json');
    db = new ProjectStore(file);
    project = join(dir, 'sample & test');
    execFileSync('git', ['init', '-b', 'main', project], { stdio: 'ignore' });
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('deduplicates roots, persists styles and only removes the link', async () => {
    const { active: id } = db.change({ op: 'add', path: project });
    expect(db.change({ op: 'add', path: project }).projects).toHaveLength(1);
    db.change({ op: 'pin', id });
    db.change({ op: 'edit', id, name: 'First', icon: 'bolt', color: 'blue' });
    const saved = new ProjectStore(file).find(id);
    expect(saved).toMatchObject({ pinned: true, name: 'First', path: project });
    expect(await projectStatus(saved)).toMatchObject({ dirty: 0, branch: 'main' });
    db.change({ op: 'remove', id });
    expect(existsSync(join(project, '.git'))).toBe(true);
    expect(db.read()).toEqual({ active: null, projects: [] });
  });

  it('validates paths, style identifiers, ordering and progress before writing', () => {
    expect(() => db.change({ op: 'add', path: join(dir, 'missing') })).toThrow();
    expect(() => db.change({ op: 'add', path: '../other' })).toThrow();
    const { active: id } = db.change({ op: 'add', path: project });
    const original = readFileSync(file, 'utf8');
    expect(() => db.change({ op: 'edit', id, name: 'Test', color: 'blue', icon: '"><script>' })).toThrow();
    expect(() => db.change({ op: 'session', id, reviewed: ['bad'], total: 2 })).toThrow();
    expect(() => db.change({ op: 'order', id, ids: [id] })).toThrow();
    expect(readFileSync(file, 'utf8')).toBe(original);
    rmSync(project, { recursive: true });
    expect(available(db.find(id))).toBe(false);
    expect(() => db.change({ op: 'open', id })).toThrow(/unavailable/);
  });

  it('links a plain directory exactly as selected without creating a repository or using its parent', async () => {
    const child = join(project, 'Empty folder');
    mkdirSync(child);
    const { active } = db.change({ op: 'add', path: child });
    expect(db.find(active).path).toBe(child);
    expect(available(db.find(active))).toBe(true);
    expect(await projectStatus(db.find(active))).toEqual({ git: false });
    expect(existsSync(join(child, '.git'))).toBe(false);
    execFileSync('git', ['init', '-b', 'main', child], { stdio: 'ignore' });
    expect(await projectStatus(db.find(active))).toMatchObject({ git: true, branch: 'main' });
  });

  it('requires the UI token and same origin to manage linked repositories', async () => {
    const server = await startUiServer({ projectsFile: file, initialRepo: dir, port: 0, open: false });
    try {
      const post = (headers: Record<string, string>) => fetch(server.url + '/api/projects', {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ op: 'add', path: project })
      });
      const headers = { 'X-Difforder-Token': server.token };
      expect((await post({})).status).toBe(403);
      expect((await post({ ...headers, Origin: 'https://example.org' })).status).toBe(403);
      expect(existsSync(file)).toBe(false);
      expect((await post(headers)).status).toBe(200);
      expect((await fetch(server.url + '/api/projects')).status).toBe(403);
      expect((await fetch(server.url + '/api/refs?repo=' + encodeURIComponent(project), { headers })).status).toBe(200);
    } finally { await server.close(); }
  });
});
