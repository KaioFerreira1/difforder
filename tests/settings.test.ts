import { describe, expect, it, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { preferenceSchema } from '../src/preferences.js';
import { parseSettings, patchSettings, readSettings, writeSettings } from '../src/settings.js';
import { startUiServer } from '../src/server.js';
import { parseDiffLines, renderPatch } from '../src/formatters/ui/diff.js';

const work: string[] = [];
const dir = () => {
  const home = mkdtempSync(join(tmpdir(), 'difforder-settings-'));
  work.push(home);
  return home;
};
afterEach(() => { for (const root of work.splice(0)) rmSync(root, { recursive: true, force: true }); });

describe('Preferences', () => {
  it('validates every default and rejects unsafe or conflicting inputs', () => {
    const { defaults, validate } = preferenceSchema();
    expect(validate(defaults)).toEqual(defaults);
    for (const invalid of [
      { 'appearance.theme': 'banana' }, { 'appearance.codeFontSize': 9999 }, { 'appearance.letterSpacing': .23 },
      { 'appearance.motion': null }, { 'keyboard.graph': 'X' }, { 'keyboard.wrap': 'Mod+W' },
      { 'appearance.codeFont': 'url(https://example.com)' }, { 'general.background': 'true' },
      JSON.parse('{"__proto__":{"x":true}}'), { 'general.port': -1 }
    ]) expect(() => validate(invalid)).toThrow();
    expect(() => validate({ 'general.port': 9000 }, true)).toThrow();
    expect(() => parseSettings({ version: 2 })).toThrow();
  });
  it('merges external edits and resets a project without changing global settings', () => {
    const root = dir(), file = join(root, 'settings.json'), project = randomUUID();
    patchSettings(file, { 'appearance.theme': 'midnight' });
    patchSettings(file, { 'appearance.theme': 'oled' }, project);
    patchSettings(file, { 'keyboard.graph': 'V' });
    expect(readSettings(file).projects[project]).toEqual({ 'appearance.theme': 'oled' });
    patchSettings(file, { 'appearance.theme': null }, project);
    expect(readSettings(file)).toEqual({ version: 1, values: { 'appearance.theme':'midnight', 'keyboard.graph':'V' }, projects:{} });
    expect(readdirSync(root)).toEqual(['settings.json']);
  });
  it('refuses invalid writes, preserves newer versions and backs up malformed files', () => {
    const root = dir(), file = join(root, 'settings.json');
    writeFileSync(file, '{"version":2}');
    expect(() => readSettings(file)).toThrow(/newer/);
    expect(readFileSync(file, 'utf8')).toBe('{"version":2}');
    writeFileSync(file, '{bad');
    const prefs = readSettings(file);
    expect(prefs.values).toEqual({});
    expect(readdirSync(root)[0]).toMatch(/\.bak$/);
    expect(() => writeSettings({ ...prefs, values: { 'keyboard.graph':'S' } }, file)).toThrow();
  });
  it('requires a token and isolates browser settings by local profile', async () => {
    const root = dir(), app = await startUiServer({ port: 0, open: false, initialRepo: root, projectsFile: join(root, 'projects.json') });
    try {
      const send = (body: unknown, token = app.token) => fetch(app.url + '/api/settings', { method:'POST', body:JSON.stringify(body),
        headers: { 'X-Difforder-Token':token, 'Content-Type':'application/json' } });
      const save = { op:'save', changes: { 'accessibility.highContrast': true } };
      expect((await send(save, '')).status).toBe(403);
      expect((await send({ ...save, project: randomUUID() })).status).toBe(400);
      expect((await send({ op:'restart' })).status).toBe(400);
      expect((await send({ op:'update' })).status).toBe(400);
      expect((await send({ op:'save', changes: { 'keyboard.focus':'X' } })).status).toBe(400);
      expect((await send(save)).ok).toBe(true);
      expect(readSettings(join(root,'settings.json')).values).toEqual(save.changes);
    } finally { await app.close(); }
  });
});

it('marks changed tokens and folds context without changing line numbers or injecting markup', () => {
  const patch = '@@ -1,4 +1,4 @@\n line1\n line2\n-const t = 3000; // <img>\n+const t = 5000; // <img>\n line4\n';
  for (const split of [true, false]) {
    const html = renderPatch(parseDiffLines(patch), split, (text) => text.replaceAll('<','&lt;'), 'typescript', {
      'editor.words': true, 'editor.collapse': true, 'editor.context': 1
    });
    expect(html).toContain('<mark>5000</mark>');
    expect(html).toContain('<mark>3000</mark>');
    expect(html).toContain('Show 1 unchanged');
    expect(html).toContain('class="line">3');
    expect(html).not.toContain('<img>');
  }
});
