import type { preferenceSchema, Preferences, Values } from '../../preferences.js';
import type { LiveSettings } from '../../review-types.js';

export function preferences(schema: ReturnType<typeof preferenceSchema>, live: LiveSettings | undefined,
  notify: (message: string) => void, onChange: (keys: string[]) => void) {
  const root = document.documentElement;
  const systemLight = matchMedia('(prefers-color-scheme: light)');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const prefs: Preferences = live?.preferences ?? { version: 1, values: {}, projects: {} };
  const localKey = 'difforder:preferences:1';
  try {
    if (!live) prefs.values = schema.validate(JSON.parse(localStorage.getItem(localKey) || '{}'));
    if (!prefs.values['appearance.theme'] && localStorage.getItem('difforder:theme') === 'light') {
      prefs.values['appearance.theme'] = 'light';
    }
    if (prefs.values['appearance.theme'] !== 'light') localStorage.removeItem('difforder:theme');
  } catch { /* Storage is optional for exported reports. */ }
  let project = '';
  const values: Values = {};
  const global = () => ({ ...schema.defaults, ...prefs.values });
  function apply() {
    Object.assign(values, global(), prefs.projects[project]);
    const look = (key: string) => String(values['appearance.' + key]);
    const theme = look('theme');
    root.dataset.theme = theme === 'system' ? (systemLight.matches ? 'light' : 'dark') : theme;
    root.dataset.accent = look('accent');
    root.dataset.density = look('density');
    root.dataset.motion = motion.matches && values['appearance.respectReducedMotion'] && look('motion') !== 'off'
      ? 'reduced' : look('motion');
    root.dataset.palette = String(values['accessibility.colorPalette']).split(' ')[0];
    for (const key of ['highContrast','focus','larger','opaque','underline','boldGraph','symbols']) {
      root.dataset[key] = String(values['accessibility.' + key]);
    }
    const font = (key: string, fallback: string) => (look(key) === 'System' ? '' : '"' + look(key) + '",') + fallback;
    const vars = {
      ui: font('interfaceFont', 'system-ui,sans-serif'), mono: font('codeFont', 'Consolas,monospace'),
      size: look('interfaceSize') + 'px', codeSize: look('codeFontSize') + 'px', weight: look('weight'),
      leading: look('lineHeight'), tracking: look('letterSpacing') + 'px', tabs: String(values['editor.tabSize']),
      ligatures: values['appearance.ligatures'] ? 'normal' : 'none'
    };
    for (const [key, value] of Object.entries(vars)) root.style.setProperty('--' + key, value);
    for (const key of ['lineNumbers','syntax','guides']) root.dataset[key] = String(values['editor.' + key]);
    root.dataset.connections = String(values['graph.animate']);
    const toggle = document.querySelector('#themeToggle use');
    toggle?.setAttribute('href', root.dataset.theme === 'light' ? '#i-moon' : '#i-sun');
  }
  async function request(op: string, props: Record<string, unknown> = {}) {
    if (!live) throw new Error('Requires the local app');
    const res = await fetch('/api/settings', { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Difforder-Token': live.token },
      body: JSON.stringify({ op, ...props }), keepalive: op === 'save'
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || 'Settings request failed');
    return result;
  }
  let queue = Promise.resolve();
  const status = (message: string) => {
    const el = document.getElementById('saveStatus');
    if (el) el.textContent = message;
    else if (message.startsWith('Could not')) notify(message);
  };
  const target = (scoped: boolean) => scoped && project ? prefs.projects[project] ?? {} : prefs.values;
  function save(changes: Record<string, unknown>, scoped = false) {
    const id = scoped && project || undefined;
    const next = { ...target(scoped) };
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) delete next[key];
      else next[key] = value as Values[string];
    }
    const checked = schema.validate(next, !!id);
    if (!id && Object.hasOwn(changes, 'appearance.theme')) {
      try { localStorage.removeItem('difforder:theme'); } catch { /* optional */ }
    }
    if (id) prefs.projects[id] = checked;
    else prefs.values = checked;
    apply();
    onChange(Object.keys(changes));
    if (!live) {
      try { localStorage.setItem(localKey, JSON.stringify(checked)); status('Saved in this browser'); }
      catch { status('Session only'); }
      return;
    }
    status('Saving…');
    queue = queue.then(async () => {
      await request('save', { changes, project: id });
      status('Changes saved');
    }).catch(() => status('Could not save settings. Reload and try again.'));
  }
  function select(id: string) {
    project = id;
    apply();
  }
  apply();
  motion.onchange = systemLight.onchange = apply;
  if (live?.managed) {
    const ping = () => void request('ping').catch(() => {});
    ping();
    setInterval(ping, 25000);
    window.addEventListener('pageshow', ping);
  }
  return { values, schema, save, select, target, global, request, live, flush: () => queue,
    get project() { return project; },
    toggleTheme() {
      const scoped = !!project && !!prefs.projects[project]?.['appearance.theme'];
      save({ 'appearance.theme': root.dataset.theme === 'light' ? 'dark' : 'light' }, scoped);
    }
  };
}

export type PreferenceState = ReturnType<typeof preferences>;
