import type { Field } from '../../preferences.js';
import type { PreferenceState } from './preferences.js';
import type { commands } from './commands.js';
import type { createMenus } from './menus.js';
import type { icon } from './icons.js';

export function settingsPanel(state: PreferenceState, keys: ReturnType<typeof commands>,
  menus: ReturnType<typeof createMenus>, i: typeof icon, esc: (s: string) => string) {
  const get = (id: string) => document.getElementById(id)!;
  const dialog = get('preferences') as HTMLDialogElement;
  const search = get('settingsSearch') as HTMLInputElement;
  const body = get('settingsBody');
  const { live, schema } = state;
  const sections = schema.sections.filter((s) => live || !s.live);
  const fields = sections.flatMap((s) => s.fields);
  const controls: Array<{ destroy(): void }> = [];
  let section = 'appearance', scoped = false, recording = '', confirm = '';
  const titles: Record<string, string> = { appearance: 'Personal', editor: 'Workspace', general: 'Application' };
  const pretty = (s: string) => s === 'oled' ? 'OLED' : s[0]!.toUpperCase() + s.slice(1);
  const action = (op: string, label: string, icon: string) =>
    `<button class="pref-action" data-op="${op}">${i(icon,15)}${label}</button>`;
  const display = () => scoped ? state.values : state.global();
  const notice = (message: string) => { get('saveStatus').textContent = message; };
  function choose(field: Field, value: string) {
    const selected = display()[field.key] === value;
    const attrs = `data-field="${field.key}" data-value="${esc(value)}" aria-pressed="${selected}"`;
    if (field.key === 'appearance.theme') {
      return `<button ${attrs} class="theme-option">
        <span class="mini-theme" data-sample="${value}"><b></b><b></b><b></b><b></b><b></b>
        ${selected ? '<em>' + i('check',12) + '</em>' : ''}</span>${pretty(value)}</button>`;
    }
    if (field.key === 'appearance.accent') return `<button ${attrs} class="swatch" data-accent="${value}"
      title="${pretty(value)}" aria-label="${pretty(value)}">${selected ? i('check',15) : ''}</button>`;
    return `<button ${attrs}>${pretty(value)}</button>`;
  }
  function control(field: Field) {
    const { key, label, options, limits } = field;
    const val = display()[key]!;
    const attrs = `data-field="${key}" aria-label="${esc(label)}"`;
    if (typeof val === 'boolean') return `<button ${attrs} class="pref-toggle" role="switch" aria-checked="${val}"><span></span></button>`;
    if (key.startsWith('keyboard.')) {
      return `<button ${attrs} class="record-key" aria-pressed="${recording === key}">${recording === key ? 'Press keys…'
        : keys.label(key.slice(9)).split('+').map((key) => '<kbd>' + esc(key) + '</kbd>').join('') + i('edit',13)}</button>`;
    }
    if (limits) {
      const [min, max, step] = limits;
      return `<div class="stepper-input"><button data-step="-1" aria-label="Decrease ${label}" ${val === min ? 'disabled' : ''}>${i('minus',13)}</button>
        <input ${attrs} type="number" min="${min}" max="${max}" step="${step}" value="${val}">
        <button data-step="1" aria-label="Increase ${label}" ${val === max ? 'disabled' : ''}>${i('plus',13)}</button></div>`;
    }
    if (!options) return '';
    const type = key === 'appearance.theme' ? 'themes' : key === 'appearance.accent' ? 'accents' :
      ['appearance.density','editor.layout','graph.direction'].includes(key) ? 'pills' : '';
    if (type) return `<div class="${type}">${options.map((v) => choose(field, v)).join('')}</div>`;
    return `<button class="pref-select" id="select-${key.replace('.', '-')}" ${attrs}
      value="${esc(String(val))}">${esc(pretty(String(val)))}${i('down',14)}</button>`;
  }
  function row(field: Field) {
    const { key, label, help } = field;
    const override = Object.hasOwn(state.target(scoped), key);
    const disabled = !live?.managed && key.startsWith('general.');
    const overridden = !scoped && state.project && Object.hasOwn(state.target(true), key);
    return `<div class="pref-row${key === 'appearance.theme' ? ' theme-row' : ''}" data-setting="${key}" ${disabled ? 'inert' : ''}>
      <div class="pref-name">${label}${overridden ? '<small>Overridden in this project</small>' : help ? '<small>' + help + '</small>' : ''}</div>
      <button class="pref-undo" data-reset="${key}" title="Reset ${label}" aria-label="Reset ${label}" ${override ? '' : 'hidden'}>${i('refresh',13)}</button>
      ${control(field)}</div>`;
  }
  function preview() {
    return `<div class="code-sample" aria-label="Code preview"><div>${i('code',14)}pricing.ts<span>Preview</span></div>
      <pre><span class="syn-key">const</span> total = (price, qty) => {</pre><pre class="del">−   return price * qty</pre><pre class="add">+   return price * (qty ?? <span class="syn-number">1</span>)</pre><pre>}</pre></div>`;
  }
  function extra(id: string) {
    if (id === 'keyboard') return '<p class="pref-note">Choose a shortcut, then press the new keys. Esc cancels recording. Browser and system shortcuts can take priority.</p>';
    if (id === 'projects') return action('manage','Manage projects','folder');
    if (id === 'about') return `<div class="about">${i('graph',32)}<h2>difforder</h2><p>${live ? 'Local review · ' + esc(live.version ?? 'dev') : 'Offline review'}</p>
      <p>Read changes in dependency order. Your review stays on this device.</p></div>`;
    if (id === 'general') return live?.managed ?
      `<div class="pref-row"><div class="pref-name">Start at login</div><button class="pref-toggle" role="switch" aria-label="Start at login"
        aria-checked="${!!live.startup}" data-op="startup"><span></span></button></div>
      <p class="pref-note">Port, browser and desktop menu changes apply on the next start.</p>
      <div class="pref-actions">${action('restart','Restart service','refresh')}${action('doctor','Run diagnostics','terminal')}
      ${action('logs','View log','list')}${action('folder','Settings folder','folder')}</div><pre id="serviceOutput" hidden></pre>`
      : '<p class="pref-note">Start the installed desktop app to manage the background service.</p>';
    if (id === 'updates') return action('check','Check for updates','refresh') + '<div id="release"></div>';
    return '';
  }
  const profile = () => `<h3>Global preferences</h3><div class="pref-actions">${action('export','Export','files')}${action('import','Import','open')}
    ${action('reset','Reset all','refresh')}</div><input type="file" id="settingsFile" accept=".json" hidden>`;

  function draw(keep = false) {
    const top = keep ? body.scrollTop : 0;
    const active = document.activeElement as HTMLElement | null;
    const focus = keep && active?.closest<HTMLElement>('[data-setting]')?.dataset.setting;
    controls.splice(0).forEach((item) => item.destroy());
    const query = search.value.trim().toLowerCase();
    const current = sections.find((s) => s.id === section)!;
    const perProject = !!state.project && current.fields.some((f) => f.local);
    if (!perProject) scoped = false;
    get('settingsGroups').innerHTML = sections.map((s) =>
      (titles[s.id] ? '<h3>' + titles[s.id] + '</h3>' : '') +
      `<button data-section="${s.id}" aria-current="${!query && s.id === section}">${i(s.icon,16)}${s.name}</button>`).join('');
    get('prefTitle').textContent = query ? 'Search results' : current.name;
    get('scope').innerHTML = !perProject ? '' : `<div class="pills"><button data-scope="all" aria-pressed="${!scoped}">Global</button>
      <button data-scope="project" aria-pressed="${scoped}" title="${esc(get('repoLabel').textContent || '')}">Project</button></div>`;
    get('resetSection').hidden = !!query || !current.fields.length;
    const visible = (field: Field) => (live || !['keyboard.project','keyboard.refresh','review.untracked','review.remember'].includes(field.key));
    if (query) {
      body.innerHTML = sections.map((s) => {
        const matches = s.fields.filter((f) => visible(f) && (!scoped || f.local) &&
          [s.name, f.label, f.key, f.help, ...(f.options || [])].join(' ').toLowerCase().includes(query));
        return matches.length ? '<h3>' + s.name + '</h3>' + matches.map(row).join('') : '';
      }).join('') || '<div class="no-choices">No matching settings</div>';
    } else {
      const headings: Record<string, string> = { 'appearance.density':'Layout & motion', 'appearance.interfaceFont':'Typography',
        'appearance.codeFont':'Code', 'editor.collapse':'Context', 'graph.direction':'Layout' };
      body.innerHTML = (scoped ? '<p class="pref-note">Overrides for ' + esc(get('repoLabel').textContent || '') + '</p>' : '') +
        extra(section) + current.fields.filter(visible).map((field) =>
          (headings[field.key] ? '<h3>' + headings[field.key] + '</h3>' : '') +
          (field.key === 'appearance.codeFont' ? preview() : '') + row(field)
        ).join('') + (section === 'general' || (!live && section === 'about') ? profile() : '');
    }
    for (const button of Array.from(body.querySelectorAll<HTMLButtonElement>('.pref-select'))) {
      const field = fields.find((f) => f.key === button.dataset.field)!;
      controls.push(menus.attach(button, {
        title: field.label, align: 'end', fontPreview: field.key.endsWith('Font'),
        choices: () => field.options!.map((value) => ({ value, label: pretty(value), icon: field.key.endsWith('Font') ? 'code' : 'settings' })),
        select: (value) => change({ [field.key]: value })
      }));
    }
    if (section === 'updates' && !query) releaseStatus();
    body.scrollTop = top;
    if (focus) {
      const parent = Array.from(body.querySelectorAll<HTMLElement>('[data-setting]')).find((el) => el.dataset.setting === focus);
      const target = active?.dataset.step ? '[data-step="' + active.dataset.step + '"]'
        : '[data-field][aria-pressed=true], [data-field]:not([aria-pressed])';
      parent?.querySelector<HTMLElement>(target)?.focus({ preventScroll:true });
    }
  }

  function change(patch: Record<string, unknown>) {
    try {
      state.save(patch, scoped);
      draw(true);
    } catch (error) { notice((error as Error).message); draw(true); }
  }
  let release: { latest?: string; available: boolean; notes: string } | undefined;
  let checked = '';
  function releaseStatus() {
    const out = get('release');
    if (!out) return;
    const message = !release ? '' : !release.latest ? 'No public stable release yet.' :
      release.available ? 'Version ' + release.latest + ' available' : 'Up to date';
    out.innerHTML = `<h3>Installed · v${esc(live?.version || 'dev')}</h3><strong>${esc(message)}</strong>
      <p class="pref-note">${esc(checked)}</p>` +
      (release?.available && live?.managed ? action('update','Update and restart','refresh') : '') +
      (release?.notes ? '<pre>' + esc(release.notes) + '</pre>' : '');
  }
  async function check() {
    release = await state.request('check');
    checked = 'Checked ' + new Date().toLocaleString();
    releaseStatus();
    try { localStorage.setItem('difforder:checked', String(Date.now())); } catch { /* optional */ }
    get('settingsBtn').classList.toggle('update-ready', !!release?.available);
  }
  if (live && state.values['updates.check']) {
    try {
      if (Date.now() - Number(localStorage.getItem('difforder:checked')) >= 86400000) void check().catch(() => {});
    } catch { /* manual checks still work */ }
  }
  function portable(key: string) { return !key.startsWith('general.') && key !== 'updates.check'; }
  async function operation(op: string, button: HTMLButtonElement) {
    if (['restart','update','reset','section'].includes(op) && confirm !== op) {
      confirm = op;
      notice('Click again to confirm ' + (op === 'section' ? 'reset' : op));
      return;
    }
    confirm = '';
    if (op === 'reset' || op === 'section') {
      const selected = op === 'reset' ? fields : sections.find((s) => s.id === section)!.fields;
      return change(Object.fromEntries(selected.map((f) => [f.key, null])));
    }
    if (op === 'manage') {
      dialog.close();
      get('repoSelect').click();
      get('manageProjects').click();
      return;
    }
    if (op === 'export') {
      const values = Object.fromEntries(Object.entries(state.target(false)).filter(([key]) => portable(key)));
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, values, projects: {} }, null, 2)], { type: 'application/json' }));
      link.download = 'difforder-settings.json';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      return;
    }
    if (op === 'import') return get('settingsFile').click();
    button.disabled = true;
    notice('Working…');
    try {
      await state.flush();
      if (op === 'check') await check();
      else if (op === 'startup') {
        await state.request(op, { enabled: !live!.startup });
        live!.startup = !live!.startup;
        button.setAttribute('aria-checked', String(live!.startup));
      } else {
        const result = await state.request(op, { version: release?.latest });
        if (op === 'doctor' || op === 'logs') {
          get('serviceOutput').hidden = false;
          get('serviceOutput').textContent = result.text;
        }
        if (op === 'restart' || op === 'update') {
          notice('Started. Open difforder again after the service restarts.');
          return;
        }
      }
      notice('Done');
    } catch (error) { notice((error as Error).message); }
    finally { button.disabled = false; }
  }
  body.onchange = async (event) => {
    const input = event.target as HTMLInputElement;
    if (input.dataset.field) {
      if (input.validity.valid && Number.isFinite(input.valueAsNumber)) change({ [input.dataset.field]: input.valueAsNumber });
      else { notice('Choose a valid number'); draw(true); }
    }
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > 1024 * 1024) throw new Error('File too large');
      const data = JSON.parse(await file.text());
      if (data.version !== 1) throw new Error('Unknown version');
      const imported = schema.validate(data.values);
      change(Object.fromEntries(Object.entries(imported).filter(([key]) => portable(key))));
    } catch { notice('Invalid difforder settings file'); }
  };
  dialog.onclick = (event) => {
    if (event.target === dialog) { dialog.close(); return; }
    const button = (event.target as Element).closest('button');
    if (!button) return;
    const d = button.dataset;
    if (button.id === 'closeSettings') { dialog.close(); return; }
    if (d.op || button.id === 'resetSection') { void operation(d.op || 'section', button); return; }
    confirm = '';
    if (d.section) {
      section = d.section; search.value = ''; recording = ''; draw();
      get('settingsGroups').querySelector<HTMLElement>('[aria-current=true]')?.focus({ preventScroll: true });
      return;
    }
    if (d.scope) { scoped = d.scope === 'project'; draw(); get('scope').querySelector<HTMLElement>('[aria-pressed=true]')?.focus(); return; }
    if (d.reset) { change({ [d.reset]: null }); return; }
    if (d.step) {
      const input = button.parentElement!.querySelector('input')!;
      input.stepUp(Number(d.step));
      change({ [input.dataset.field!]: input.valueAsNumber });
    }
    if (!d.field || button.classList.contains('pref-select')) return;
    if (d.field.startsWith('keyboard.')) { recording = d.field; draw(true); return; }
    change({ [d.field]: d.value ?? !display()[d.field] });
  };
  dialog.onkeydown = (event) => {
    if (!recording || ['Control','Meta','Shift','Alt'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const key = recording;
    recording = '';
    if (event.key === 'Escape') { draw(true); return; }
    change({ [key]: keys.combo(event) });
  };
  dialog.onclose = () => { controls.splice(0).forEach((item) => item.destroy()); };
  search.oninput = () => { recording = ''; draw(); };
  return (id = 'appearance', key?: string) => {
    section = sections.find((s) => s.id === id)?.id || 'appearance';
    scoped = false;
    confirm = recording = search.value = '';
    keys.showDialog(dialog, 'settingsBtn');
    draw();
    if (key) {
      const control = body.querySelector<HTMLElement>('[data-setting="' + key + '"] [data-field]');
      control?.scrollIntoView({ block: 'center' });
      if (control?.classList.contains('pref-select')) control.click();
    } else search.focus({ preventScroll:true });
  };
}
