export type Preference = string | number | boolean;
export type Values = Record<string, Preference>;
export interface Preferences {
  version: 1;
  values: Values;
  projects: Record<string, Values>;
}
export interface Field {
  key: string;
  label: string;
  initial: Preference;
  options?: string[];
  limits?: [number, number, number];
  help?: string;
  local?: boolean;
}
export interface Section {
  id: string;
  name: string;
  icon: string;
  fields: Field[];
  live?: boolean;
}

// Shared by the CLI, local API and the offline HTML export.
export function preferenceSchema() {
  const sections: Section[] = [];
  function group(id: string, name: string, icon: string, live = false) {
    const fields: Field[] = [];
    sections.push({ id, name, icon, fields, live });
    return (key: string, label: string, initial: Preference, choices?: string | Field['limits'], help?: string) => {
      fields.push({ key: id + '.' + key, label, initial, help,
        options: typeof choices === 'string' ? choices.split('|') : undefined,
        limits: Array.isArray(choices) ? choices : undefined,
        local: ['appearance','editor','review','graph'].includes(id)
      });
    };
  }
  const look = group('appearance', 'Appearance', 'sun');
  look('theme', 'Theme', 'dark', 'dark|light|midnight|graphite|oled|system');
  look('accent', 'Accent color', 'mint', 'mint|blue|violet|amber|rose|cyan|neutral');
  look('density', 'Density', 'comfortable', 'compact|comfortable|spacious');
  look('motion', 'Motion', 'standard', 'off|reduced|standard|enhanced');
  look('respectReducedMotion', 'Respect system motion preferences', true);
  look('interfaceFont', 'Interface font', 'System', 'System|Inter|Geist|IBM Plex Sans|Segoe UI');
  look('interfaceSize', 'Interface size', 13, [11, 18, 1]);
  look('codeFont', 'Code font', 'JetBrains Mono', 'JetBrains Mono|Geist Mono|Fira Code|IBM Plex Mono|Source Code Pro|Cascadia Code|Consolas|System');
  look('codeFontSize', 'Code size', 13, [10, 26, 1]);
  look('weight', 'Font weight', 400, [300, 700, 100]);
  look('lineHeight', 'Line height', 1.7, [1.1, 2.5, 0.1]);
  look('letterSpacing', 'Letter spacing', 0, [-1, 3, 0.1]);
  look('ligatures', 'Programming ligatures', false);

  const access = group('accessibility', 'Accessibility', 'eye');
  access('highContrast', 'High contrast', false, undefined, 'Stronger outlines, labels and diff colors in every theme.');
  access('colorPalette', 'Diff colors', 'default', 'default|blue / orange|cyan / rose|monochrome');
  access('focus', 'Always show focus rings', false);
  access('larger', 'Larger controls', false);
  access('opaque', 'Reduce transparency', false);
  access('underline', 'Underline links', false);
  access('boldGraph', 'Stronger graph connections', false);
  access('symbols', 'Show change symbols', true);
  const keys = group('keyboard', 'Keyboard', 'keys');
  for (const [id, label, key] of [
    ['next','Next file','J'], ['previous','Previous file','K'], ['mark','Mark reviewed','X'],
    ['search','Find a file','/'], ['sort','Switch sort order','T'], ['split','Unified / split diff','S'],
    ['wrap','Wrap lines','W'], ['graph','Toggle graph','G'], ['focus','Focus mode','F'],
    ['refresh','Refresh analysis','R'], ['project','Switch project','Mod+P'], ['help','Keyboard shortcuts','?'],
    ['settings','Open settings','Mod+,'], ['palette','Command palette','Mod+Shift+P']
  ] as const) keys(id, label, key);
  const editor = group('editor', 'Editor', 'code');
  editor('layout', 'Default layout', 'unified', 'unified|split');
  editor('wordWrap', 'Wrap long lines', false);
  editor('lineNumbers', 'Line numbers', true);
  editor('syntax', 'Syntax highlighting', true);
  editor('words', 'Highlight changed words', true);
  editor('whitespace', 'Show whitespace', false);
  editor('guides', 'Indentation guides', false);
  editor('tabSize', 'Tab width', 2, [2, 8, 2]);
  editor('collapse', 'Fold unchanged lines', false);
  editor('context', 'Context lines', 3, [0, 3, 1], 'Surrounding lines from the Git patch. Enable folding to limit them.');
  const review = group('review', 'Review', 'list');
  review('order', 'File order', 'dependency', 'dependency|alphabetical');
  review('autoAdvance', 'Open next file after review', false);
  review('skip', 'Skip reviewed files when navigating', false);
  review('generated', 'Hide generated files', false);
  review('locks', 'Collapse lockfiles', true);
  review('risks', 'Show risk indicators', true);
  review('estimate', 'Show reading time', true);
  review('remember', 'Remember last file', true);
  review('restore', 'Restore review progress', true);
  review('breaking', 'Highlight breaking exports', true);
  review('untracked', 'Include untracked files by default', false, undefined, 'Applies to new working tree comparisons.');
  const graph = group('graph', 'Graph', 'graph');
  graph('visible', 'Show graph by default', true);
  graph('affected', 'Show affected files', false);
  graph('highlight', 'Highlight dependency paths', true);
  graph('animate', 'Animate connections', true);
  graph('extensions', 'Show file extensions', true);
  graph('status', 'Show file status', false);
  graph('dim', 'Dim unrelated nodes', true);
  graph('direction', 'Direction', 'horizontal', 'horizontal|vertical');
  graph('spacing', 'Node spacing', 'comfortable', 'compact|comfortable|spacious');
  graph('zoom', 'Default zoom', 100, [50, 200, 25]);
  graph('minimap', 'Show minimap on large graphs', false);
  const projects = group('projects', 'Projects', 'folder', true);
  projects('last', 'Reopen last project', true);
  projects('comparison', 'Restore comparison', true);
  projects('branch', 'Show branch names', true);
  projects('changes', 'Show change counts', true);
  projects('path', 'Show full paths', false);
  projects('order', 'Recent projects', 'recent', 'recent|alphabetical');
  projects('limit', 'Recent project limit', 12, [1, 100, 1]);
  projects('depth', 'Folder scan depth', 2, [0, 4, 1]);
  const general = group('general', 'General', 'settings', true);
  general('browser', 'Open browser when the service starts', false);
  general('tray', 'Show desktop menu', true);
  general('background', 'Keep running in the background', true, undefined, 'When off, stop 90 seconds after the last connected tab closes.');
  general('port', 'Preferred port', 0, [0, 65535, 1], '0 uses the installation default. Takes effect on restart.');
  const updates = group('updates', 'Updates', 'refresh', true);
  updates('check', 'Check for updates automatically', false, undefined, 'Contact GitHub at most once a day while the app is open.');
  group('about', 'About', 'info');
  const fields = sections.flatMap((section) => section.fields);
  const defaults: Values = Object.fromEntries(fields.map((f) => [f.key, f.initial]));
  function validate(values: unknown, project = false): Values {
    if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error('Expected a settings object.');
    const valid: Values = {};
    for (const [key, value] of Object.entries(values)) {
      const field = fields.find((f) => f.key === key);
      if (!field || (project && !field.local)) throw new Error('Unknown setting ' + key);
      const limits = field.limits;
      if (typeof value !== typeof field.initial || (field.options && !field.options.includes(value)) ||
          (limits && (!Number.isFinite(value) || value < limits[0] || value > limits[1] ||
          Math.abs((value - limits[0]) / limits[2] - Math.round((value - limits[0]) / limits[2])) > 1e-6))) {
        throw new Error('Invalid value for ' + key);
      }
      valid[key] = value;
    }
    const shortcuts = new Set<string>();
    for (const f of sections.find((s) => s.id === 'keyboard')!.fields) {
      const key = String(valid[f.key] ?? f.initial);
      if (!/^(Mod\+)?(Alt\+)?(Shift\+)?[A-Z0-9,./?;=\\\[\]'-]$/.test(key) ||
          /^(Mod\+(?:[WTNRLQ]|Shift\+[TWN])|Alt\+F)$/.test(key)) throw new Error('Unsupported or reserved shortcut ' + key);
      if (shortcuts.has(key)) throw new Error('Shortcut already assigned: ' + key);
      shortcuts.add(key);
    }
    return valid;
  }
  return { sections, defaults, validate };
}
