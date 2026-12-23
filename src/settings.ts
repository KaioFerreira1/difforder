import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { preferenceSchema, type Preferences, type Values } from './preferences.js';

const schema = preferenceSchema();
export const settingsFile = join(homedir(), '.difforder', 'settings.json');
const projectId = /^[a-f0-9-]{36}$/;
const blank = (): Preferences => ({ version: 1, values: {}, projects: {} });

export function parseSettings(input: unknown): Preferences {
  const data = input as Preferences;
  if (!data || data.version !== 1 || !data.projects || typeof data.projects !== 'object' ||
      Array.isArray(data.projects) || Object.keys(data.projects).length > 200) throw new Error('Unsupported settings file.');
  const result = blank();
  result.values = schema.validate(data.values);
  for (const [id, values] of Object.entries(data.projects)) {
    if (!projectId.test(id)) throw new Error('Invalid project ID.');
    result.projects[id] = schema.validate(values, true);
  }
  return result;
}

export function readSettings(file = settingsFile): Preferences {
  if (!existsSync(file)) return blank();
  if (statSync(file).size > 1024 * 1024) throw new Error('Settings file exceeds 1 MB.');
  const text = readFileSync(file, 'utf8');
  try {
    const parsed = JSON.parse(text);
    if (parsed?.version > 1) throw new RangeError('Settings are from a newer difforder version.');
    return parseSettings(parsed);
  } catch (error) {
    if (error instanceof RangeError) throw error;
    // Preserve user edits and recover from malformed data without losing project links.
    renameSync(file, file + '.' + randomUUID() + '.bak');
    return blank();
  }
}

export function writeSettings(data: Preferences, file = settingsFile) {
  const checked = parseSettings(data);
  const serialized = JSON.stringify(checked, null, 2) + '\n';
  if (Buffer.byteLength(serialized) > 1024 * 1024) throw new Error('Settings file exceeds 1 MB.');
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const temp = file + '.' + randomUUID() + '.tmp';
  writeFileSync(temp, serialized, { flag: 'wx', mode: 0o600 });
  try { renameSync(temp, file); }
  finally { rmSync(temp, { force: true }); }
  return checked;
}

// Merge only edited keys so two tabs can change unrelated settings safely.
export function patchSettings(file: string, changes: unknown, project?: string) {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw new Error('Expected settings changes.');
  if (project && !projectId.test(project)) throw new Error('Invalid project ID.');
  const data = readSettings(file);
  const target = project ? data.projects[project] ??= {} : data.values;
  for (const [key, value] of Object.entries(changes)) {
    if (!Object.hasOwn(schema.defaults, key)) throw new Error('Unknown setting ' + key);
    if (value === null) delete target[key];
    else target[key] = value;
  }
  if (project && !Object.keys(target).length) delete data.projects[project];
  return writeSettings(data, file);
}

export const settingsHelp = `difforder settings [open|list|set <key> <value>|reset [key]|export [file]|import <file>]
Open settings, print preferences, edit a value or transfer a profile.
Examples
  difforder settings set appearance.theme midnight
  difforder settings set accessibility.highContrast true
  difforder settings export preferences.json`;

export async function settingsCommand(args: string[]) {
  const [op = 'open', key, raw] = args;
  if (op === 'open' && args.length <= 1) {
    const { startDaemon, openUrl } = await import('./daemon.js');
    const { state } = await startDaemon({ open: false });
    openUrl(state.url + '/#settings');
    console.log(state.url + '/#settings');
    return;
  }
  const prefs = readSettings();
  if (op === 'list' && args.length === 1) {
    for (const [id, value] of Object.entries({ ...schema.defaults, ...prefs.values })) console.log(id + ' = ' + value);
    return;
  }
  if (op === 'set' && key && raw !== undefined && args.length === 3) {
    let value: Values[string] = raw;
    if (typeof schema.defaults[key] === 'number') value = raw.trim() ? Number(raw) : NaN;
    if (typeof schema.defaults[key] === 'boolean' && ['true','false'].includes(raw)) value = raw === 'true';
    patchSettings(settingsFile, { [key]: value });
  } else if (op === 'reset' && args.length <= 2) {
    if (key) patchSettings(settingsFile, { [key]: null });
    else writeSettings(blank());
  } else if (op === 'export' && args.length <= 2) {
    const output = JSON.stringify(prefs, null, 2) + '\n';
    if (!key) { process.stdout.write(output); return; }
    writeFileSync(key, output, { flag: 'wx', mode: 0o600 });
    return console.log('Exported settings to ' + key);
  } else if (op === 'import' && key && args.length === 2) {
    if (!statSync(key).isFile() || statSync(key).size > 1024 * 1024) throw new Error('Choose a settings file under 1 MB.');
    writeSettings(parseSettings(JSON.parse(readFileSync(key, 'utf8'))));
  } else throw new Error(settingsHelp);
  console.log('Settings saved. Reload open reviews to apply changes.');
}
