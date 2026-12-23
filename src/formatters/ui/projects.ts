import type { DiscoveredRepo, LiveSettings, Project, ProjectSummary } from '../../review-types.js';
import type { LiveHandlers } from './live.js';

type Library = { active: string | null; projects: ProjectSummary[] };
type Status = { git?: boolean; dirty?: number; branch?: string; missing?: boolean; failed?: boolean };
type Action = Record<string, unknown>;

export function projectPicker(settings: LiveSettings, ui: LiveHandlers,
  select: (item: Project | null) => void, save: () => Promise<void>) {
  const get = (id: string) => document.getElementById(id)!;
  const { icon: i, escape: esc, toast } = ui;
  const prefs = ui.state.values;
  const panel = get('projects');
  const list = get('projectList');
  const trigger = get('repoSelect');
  const input = get('projectSearch') as HTMLInputElement;
  const dialog = get('modal') as HTMLDialogElement;
  const status = new Map<string, Status>();
  const recentFirst = (a: ProjectSummary, b: ProjectSummary) => b.opened - a.opened;
  let library: Library = { active: null, projects: [] };
  let current = '';
  let menu = '';
  let manage = false;
  let dragging = '';
  let generation = 0;
  let selecting = 0;

  async function request<T>(endpoint: string, action?: Action, signal?: AbortSignal): Promise<T> {
    const res = await fetch('/api/' + endpoint, {
      method: action ? 'POST' : 'GET', signal,
      headers: { 'X-Difforder-Token': settings.token, 'Content-Type': 'application/json' },
      body: action ? JSON.stringify(action) : undefined
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not load projects');
    return data;
  }
  const message = (err: unknown) => err instanceof Error ? err.message : 'Could not update project';
  const find = (id: string) => library.projects.find((p) => p.id === id);
  const glyph = (p: ProjectSummary) => `<span class="project-icon" data-color="${esc(p.color)}">${i(settings.projectIcons?.includes(p.icon) ? p.icon : 'folder',17)}</span>`;

  function label() {
    const item = find(current);
    if (!item) return;
    get('repoLabel').textContent = item.name;
    get('repoLabel').title = item.path;
    get('repoIcon').innerHTML = glyph(item);
  }
  function close() {
    generation++;
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    menu = '';
    manage = false;
    input.value = '';
  }
  function position() {
    if (!panel.hidden) ui.menus.position(panel, trigger);
  }
  function metadata(p: ProjectSummary) {
    const state = status.get(p.id);
    if (p.missing || state?.missing) return '<span class="warning">Folder unavailable</span>';
    if (manage || prefs['projects.path']) return '<span title="' + esc(p.path) + '">' + esc(p.path) + '</span>';
    if (!(state?.git ?? p.git)) return 'No Git';
    if (state?.failed) return 'Status unavailable';
    const branch = state?.branch || p.progress?.branch;
    if (!branch) return 'Checking status…';
    const progress = p.progress?.total && p.progress.branch === branch && p.progress.done < p.progress.total
      ? `<span class="pending">${p.progress.total - p.progress.done} to review</span>` : '';
    if (!prefs['projects.branch']) return progress || 'Git repository';
    return i('branch',12) + `<span>${esc(branch)}</span>${progress}`;
  }
  function badge(p: ProjectSummary) {
    const count = status.get(p.id)?.dirty;
    if (!prefs['projects.changes'] || count === undefined || p.missing || manage) return '';
    return count ? `<span class="change-count" title="${count} changed files">${count}</span>`
      : `<span class="clean-tree" title="Clean working tree">${i('circle',14)}</span>`;
  }
  async function refreshStatus(items: ProjectSummary[]) {
    const ticket = ++generation;
    const pending = items.filter((p) => !p.missing);
    async function worker() {
      while (ticket === generation && pending.length) {
        const p = pending.shift()!;
        let state: Status;
        try { state = await request<Status>('project-status?id=' + encodeURIComponent(p.id)); }
        catch { state = { failed: true }; }
        if (ticket !== generation) return;
        status.set(p.id, state);
        const row = get('project-' + p.id);
        if (row) {
          row.querySelector('small')!.innerHTML = metadata(p);
          row.querySelector('.project-state')!.innerHTML = badge(p);
        }
      }
    }
    await Promise.all([worker(), worker()]);
  }

  const action = (name: string, icon: string, title: string, extra = '') =>
    `<button data-project-action="${name}" class="${extra}">${i(icon)}${title}</button>`;
  function render() {
    const item = find(menu);
    input.parentElement!.hidden = !!item;
    get('projectFooter').hidden = !!item;
    get('manageProjects').innerHTML = manage ? i('check') + 'Done' : i('settings') + 'Manage projects';
    if (item) {
      list.innerHTML = `<div class="project-actions">
        <button data-project-action="back" class="project-back">${i('left')}${glyph(item)}<strong>${esc(item.name)}</strong></button>
        ${action('pin','pin',item.pinned ? 'Unpin project' : 'Pin project')}
        ${action('edit','edit','Rename & customize')}
        ${item.pinned ? action('up','up','Move up') + action('down','down','Move down') : ''}
        <hr>${item.missing ? action('reconnect','link','Reconnect folder') :
          action('reveal','open',settings.platform === 'darwin' ? 'Show in Finder' : settings.platform === 'win32' ? 'Open in Explorer' : 'Open folder')}
        ${action('copy','copy','Copy path')}<hr>
        ${action('remove','remove','Remove from difforder','neg')}</div>`;
      return;
    }
    const q = input.value.toLowerCase().trim();
    const items = library.projects.filter((p) => [p.name, p.path, status.get(p.id)?.branch ?? '']
      .some((v) => v.toLowerCase().includes(q)));
    function group(title: string, symbol: string, rows: ProjectSummary[]) {
      if (!rows.length) return '';
      return `<h3>${i(symbol,13)}${title}<span>${rows.length}</span></h3>` + rows.map((p) =>
        `<div class="project-row" id="project-${p.id}" data-project="${p.id}" draggable="${p.pinned && !q}">
          <button class="project-open" aria-current="${current === p.id}" title="${esc(p.path)}">
            ${glyph(p)}
            <span class="project-name"><strong>${esc(p.name)}</strong><small>${metadata(p)}</small></span>
            <span class="project-state">${badge(p)}</span>
            ${current === p.id ? i('check',15) : ''}
          </button>
          <button class="tool project-more" title="Project options" aria-label="Options for ${esc(p.name)}">${i('more',18)}</button>
        </div>`).join('');
    }
    list.innerHTML = group('Pinned', 'pin', items.filter((p) => p.pinned)) +
      group('Recent', 'time', items.filter((p) => !p.pinned)
        .sort(prefs['projects.order'] === 'recent' ? recentFirst : (a, b) => a.name.localeCompare(b.name))
        .slice(0, q || manage ? undefined : Number(prefs['projects.limit']))) ||
      `<div class="project-blank">${i(q ? 'search' : 'folder',24)}<strong>${q ? 'No matching projects' : 'No linked projects'}</strong>
        ${q ? 'Try a folder or branch name.' : 'Add a folder to keep it here.'}</div>`;
    if (current && !q) list.insertAdjacentHTML('beforeend', action('close','close','Close project','project-close'));
  }

  async function show() {
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    render();
    position();
    input.focus();
    try {
      await save();
      const next = await request<Library>('projects');
      if (panel.hidden) return;
      library = next;
      render();
      label();
      void refreshStatus(library.projects);
    } catch (err) { toast(message(err)); }
  }
  async function change(body: Action) {
    library = await request<Library>('projects', body);
    menu = '';
    label();
    render();
  }
  async function activate(body: Action) {
    const ticket = ++selecting;
    await save();
    if (ticket !== selecting) return;
    await change(body);
    const id = library.active;
    const item = id ? await request<Project>('projects?id=' + encodeURIComponent(id)) : null;
    if (ticket !== selecting) return;
    current = item?.id || '';
    close();
    if (dialog.open) dialog.close();
    label();
    select(item);
  }
  function formError(error: unknown) {
    const field = get('projectError');
    if (field && dialog.open) field.textContent = message(error);
    else toast(message(error));
  }
  async function linkFolder(folder: string, reconnect?: ProjectSummary) {
    if (reconnect) await change({ op: 'reconnect', id: reconnect.id, path: folder });
    await activate(reconnect ? { op: 'open', id: reconnect.id } : { op: 'add', path: folder });
  }

  let picker: AbortController | undefined;
  function cancelPicker() {
    picker?.abort();
    picker = undefined;
  }
  async function browse(reconnect?: ProjectSummary) {
    close();
    cancelPicker();
    const next = picker = new AbortController();
    ui.modal('Choose a folder', `<p>Choose a folder in the system window to link it here.</p>
      <div class="project-form-actions"><button id="pasteInstead" class="secondary">Paste a path instead</button>
      <button id="cancelPicker" class="secondary">Cancel</button></div>`);
    dialog.addEventListener('close', () => {
      if (picker === next) cancelPicker();
    }, { once: true });
    get('pasteInstead').onclick = () => folderDialog(reconnect);
    get('cancelPicker').onclick = () => dialog.close();
    try {
      const result = await request<{ folder: string | null }>('projects', { op: 'pick' }, next.signal);
      if (picker !== next || !dialog.open) return;
      picker = undefined;
      if (!result.folder) { dialog.close(); return; }
      await linkFolder(result.folder, reconnect);
    } catch (err) {
      if (next.signal.aborted) return;
      folderDialog(reconnect);
      formError(err);
    }
  }
  function folderDialog(reconnect?: ProjectSummary) {
    cancelPicker();
    close();
    ui.modal(reconnect ? 'Reconnect folder' : 'Add by path', `<form id="scanForm">
      <label for="scanRootInput">Local folder</label>
      <div class="folder-input"><input id="scanRootInput" type="text" spellcheck="false" autocomplete="off" required value="${esc(reconnect?.path || settings.defaultScanRoot)}">
        <button type="button" class="tool" id="browseProject" aria-label="Browse folders" title="Browse folders">${i('open',18)}</button></div>
      <p>Link this folder, or look for Git repositories inside it.</p>
      <div class="project-form-actions"><button type="button" class="secondary" id="scanRootBtn">${i('search',14)}Find repositories</button>
      <button class="primary" id="linkProject">${reconnect ? 'Reconnect' : 'Add project'}</button></div>
      <div role="alert" id="projectError"></div><div id="scanResults"></div></form>`);
    const path = get('scanRootInput') as HTMLInputElement;
    const results = get('scanResults');
    path.select();
    const add = (folder: string) => linkFolder(folder, reconnect);
    get('scanForm').onsubmit = (event) => {
      event.preventDefault();
      void add(path.value.trim()).catch(formError);
    };
    get('browseProject').onclick = () => void browse(reconnect);
    get('scanRootBtn').onclick = async () => {
      results.textContent = 'Looking for repositories…';
      get('projectError').textContent = '';
      try {
        const data = await request<{repos: DiscoveredRepo[]}>('repos?root=' + encodeURIComponent(path.value.trim()) + '&depth=' + prefs['projects.depth']);
        results.replaceChildren();
        for (const repo of data.repos) {
          const button = document.createElement('button');
          button.type = 'button';
          button.title = repo.path;
          button.innerHTML = `${i('folder',17)}<span class="choice-text"><strong>${esc(repo.name)}</strong>
            <small>${i('branch',12)}${esc(repo.branch || 'HEAD')}</small></span>${i('plus',15)}`;
          button.onclick = () => void add(repo.path).catch(formError);
          results.append(button);
        }
        if (!data.repos.length) results.textContent = 'No repositories found in this folder.';
      } catch (err) { results.replaceChildren(); formError(err); }
    };
  }

  function customize(p: ProjectSummary) {
    close();
    ui.modal('Customize project', `<form id="editProject">
      <label for="projectName">Display name</label>
      <input id="projectName" value="${esc(p.name)}" maxlength="72" required>
      <h3>Icon</h3><div class="swatches" id="projectIcons"></div>
      <h3>Color</h3><div class="swatches" id="projectColors"></div>
      <p class="project-path">${esc(p.path)}</p>
      <button class="primary">Save changes</button><div id="projectError" role="alert"></div></form>`);
    let icon = p.icon, color = p.color;
    function draw() {
      const options = (id: string, values: string[], selected: string, iconMode: boolean) => {
        get(id).innerHTML = values.map((v) =>
          `<button type="button" title="${v}" aria-label="${v}" data-color="${esc(iconMode ? color : v)}" aria-pressed="${v === selected}">${iconMode ? i(v,18) : '<b></b>'}</button>`).join('');
        get(id).onclick = (event) => {
          const v = (event.target as Element).closest('button')?.title;
          if (!v) return;
          if (iconMode) icon = v;
          else color = v;
          draw();
        };
      };
      options('projectIcons', settings.projectIcons!, icon, true);
      options('projectColors', settings.projectColors!, color, false);
    }
    draw();
    const name = get('projectName') as HTMLInputElement;
    name.select();
    get('editProject').onsubmit = (event) => {
      event.preventDefault();
      void change({ op: 'edit', id: p.id, name: name.value, icon, color }).then(() => dialog.close()).catch(formError);
    };
  }
  function reorder(id: string, index: number) {
    const ids = library.projects.filter((p) => p.pinned).map((p) => p.id);
    if (!ids.includes(id)) return;
    ids.splice(ids.indexOf(id), 1);
    ids.splice(Math.max(0, index), 0, id);
    void change({ op: 'order', id, ids }).catch(formError);
  }
  async function click(target: Element) {
    const row = target.closest<HTMLElement>('[data-project]');
    const p = find(row?.dataset.project || menu);
    const op = target.closest('button')?.dataset.projectAction;
    if (op === 'close') return activate({ op });
    if (!p) return;
    const id = p.id;
    if (row) {
      if (target.closest('.project-more') || p.missing || manage) {
        menu = id;
        render();
        list.querySelector('button')?.focus();
      } else await activate({ op: 'open', id });
      return;
    }
    if (op === 'back') { menu = ''; render(); input.focus(); }
    if (op === 'pin') await change({ op, id });
    if (op === 'edit') customize(p);
    if (op === 'reconnect') await browse(p);
    if (op === 'up' || op === 'down') {
      reorder(id, library.projects.filter((p) => p.pinned).indexOf(p) + (op === 'up' ? -1 : 1));
    }
    if (op === 'copy') { close(); await ui.copy(p.path, 'Path'); }
    if (op === 'reveal') { close(); await request('projects', { op, id }); }
    if (op === 'remove') {
      close();
      ui.modal('Remove project?', `<p class="project-path">Remove <strong>${esc(p.name)}</strong> from difforder? Your folder and Git history will stay on disk.</p>
        <div class="project-form-actions"><button id="cancelRemove" class="secondary">Cancel</button>
        <button id="confirmRemove" class="danger-button">Remove project</button></div><div id="projectError" role="alert"></div>`);
      get('cancelRemove').onclick = () => dialog.close();
      get('confirmRemove').onclick = async () => {
        try {
          await save();
          await change({ op, id });
          if (current === id) { current = ''; select(null); }
          dialog.close();
          toast('Project removed');
        } catch (err) { formError(err); }
      };
    }
  }
  list.onclick = (event) => { void click(event.target as Element).catch(formError); };
  const rowId = (event: DragEvent) => (event.target as Element).closest<HTMLElement>('[data-project]')?.dataset.project;
  list.ondragstart = (event) => {
    dragging = rowId(event) || '';
    event.dataTransfer?.setData('text/plain', dragging);
  };
  list.ondragover = (event) => {
    const id = rowId(event);
    if (!dragging || !id || !find(id)?.pinned) return;
    event.preventDefault();
    for (const el of Array.from(list.querySelectorAll<HTMLElement>('.project-row'))) {
      el.classList.toggle('drop-target', el.dataset.project === id && id !== dragging);
    }
  };
  list.ondragend = () => { dragging = ''; list.querySelector('.drop-target')?.classList.remove('drop-target'); };
  list.ondrop = (event) => {
    event.preventDefault();
    const index = library.projects.filter((p) => p.pinned).findIndex((p) => p.id === rowId(event));
    if (index >= 0 && dragging) reorder(dragging, index);
    dragging = '';
  };
  input.oninput = render;
  get('openRepo').onclick = get('addProject').onclick = () => void browse();
  get('addByPath').onclick = () => folderDialog();
  get('manageProjects').onclick = () => { manage = !manage; render(); };
  trigger.onclick = () => panel.hidden ? void show() : close();
  window.addEventListener('resize', position);
  window.visualViewport?.addEventListener('resize', position);
  document.addEventListener('pointerdown', (event) => {
    const node = event.target as Node;
    if (!panel.hidden && !panel.contains(node) && !trigger.contains(node)) close();
  });
  document.addEventListener('keydown', (event) => {
    if (document.querySelector('dialog[open]')) return;
    if (panel.hidden) return;
    event.stopImmediatePropagation();
    const controls = Array.from(list.querySelectorAll<HTMLButtonElement>('button:not(.project-more)'));
    const index = controls.findIndex((el) => el === document.activeElement);
    if (event.key === 'Escape') {
      if (menu) { menu = ''; render(); input.focus(); }
      else { close(); trigger.focus(); }
    } else if (event.key === 'Enter' && event.target === input) {
      list.querySelector<HTMLButtonElement>('.project-open')?.click();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = event.key === 'ArrowDown' ? index + 1 : index < 0 ? controls.length - 1 : index - 1;
      (controls[next] || input).focus();
    } else if (event.key === 'Tab') {
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>('input,button')).filter((el) => el.offsetWidth);
      const index = focusable.indexOf(document.activeElement as HTMLElement);
      if (index < 0 || (event.shiftKey ? index === 0 : index === focusable.length - 1)) {
        event.preventDefault();
        focusable[event.shiftKey ? focusable.length - 1 : 0]?.focus();
      }
    }
  }, true);

  return async () => {
    library = await request<Library>('projects');
    const hash = location.hash.slice(1);
    const fromTray = hash.startsWith('project=') && find(hash.slice(8));
    if (fromTray || hash === 'projects') history.replaceState(null, '', location.pathname);
    const preferred = settings.initialRepo;
    const item = fromTray || (preferred ? library.projects.find((p) => p.path === preferred) : prefs['projects.last'] ? find(library.active || '') : undefined);
    if (item && !item.missing) await activate({ op: 'open', id: item.id });
    else if (preferred) select({ id: '', name: preferred.split(/[/\\]/).pop() || preferred, path: preferred,
      pinned: false, opened: 0, color: 'accent', icon: 'folder' });
    else select(null);
    if (hash === 'projects' || item?.missing) await show();
  };
}
