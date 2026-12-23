import type { LiveSettings, ReviewData, RepoRefsInfo, ProjectSession, Project } from '../../review-types.js';
import type { icon } from './icons.js';
import type { projectPicker } from './projects.js';
import type { createMenus } from './menus.js';
import type { rangePicker } from './ranges.js';

export type ReviewView = Omit<ProjectSession, 'branch' | 'range'>;
export interface LiveHandlers {
  state: import('./preferences.js').PreferenceState;
  menus: ReturnType<typeof createMenus>;
  update: (data: ReviewData, session?: ProjectSession) => void;
  busy: (message: string, error?: boolean) => void;
  modal: (title: string, body: string) => void;
  escape: (s: string) => string;
  icon: typeof icon;
  toast: (message: string) => void;
  copy: (value: string, label: string) => Promise<void>;
}

export function connect(settings: LiveSettings, handlers: LiveHandlers, picker: typeof projectPicker,
  attachRange: typeof rangePicker) {
  const get = (id: string) => document.getElementById(id)!;
  const range = attachRange(handlers, () => void analyze());
  const refresh = get('refreshLiveBtn') as HTMLButtonElement;
  let project: Project | null = null;
  let branchName = '';
  let activeRepo = '';
  let pending = Promise.resolve();
  let dirty = false;
  let timer = 0;
  async function flush() {
    clearTimeout(timer);
    if (!dirty || !project?.session || !project.id) return pending;
    dirty = false;
    const body = JSON.stringify({ ...project.session, op: 'session', id: project.id });
    pending = pending.then(async () => {
      const res = await fetch('/api/projects', {
        method: 'POST', headers: { 'X-Difforder-Token': settings.token, 'Content-Type': 'application/json' },
        body, keepalive: body.length < 30000
      });
      if (!res.ok) throw new Error('Could not save the review session');
    }).catch(() => handlers.toast('Could not save the review session'));
    return pending;
  }
  window.addEventListener('pagehide', () => void flush());
  document.addEventListener('visibilitychange', () => { if (document.hidden) void flush(); });
  let controller: AbortController;
  function begin(message: string): AbortSignal {
    controller?.abort();
    controller = new AbortController();
    handlers.busy(message);
    return controller.signal;
  }
  async function api<T>(endpoint: string, params: Record<string, string>, signal: AbortSignal): Promise<T> {
    const res = await fetch('/api/' + endpoint + '?' + new URLSearchParams(params), {
      headers: { 'X-Difforder-Token': settings.token }, signal
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.error || 'Request failed');
    if (signal.aborted) throw new Error('Canceled');
    return payload;
  }
  function fail(error: unknown, signal: AbortSignal) {
    if (!signal.aborted) handlers.busy(error instanceof Error ? error.message : 'Could not read repository', true);
  }
  async function analyze() {
    if (!activeRepo || !range.value) return;
    const params = { repo: activeRepo, ...range.params() };
    const signal = begin('Analyzing changes…');
    const start = performance.now();
    try {
      const data = await api<ReviewData>('analyze', params, signal);
      handlers.update(data, project?.session);
      get('liveStatus').textContent = 'Local · ' + Math.round(performance.now() - start) + ' ms';
    } catch (err) { fail(err, signal); }
  }
  async function load(item: Project | null) {
    project = item;
    handlers.state.select(item?.id ?? '');
    activeRepo = item?.path || '';
    const path = activeRepo;
    const signal = begin('Reading revisions…');
    refresh.disabled = true;
    range.reset(item?.git === false ? 'No Git' : 'Select range');
    get('repoLabel').textContent = item?.name || 'Choose project';
    if (!item?.id) get('repoIcon').innerHTML = handlers.icon('folder');
    if (!item) {
      document.title = 'Projects · difforder';
      handlers.busy('Choose a project to start reviewing');
      document.body.classList.remove('busy');
      get('liveStatus').textContent = 'Local · Ready';
      get('empty').innerHTML = '<div class="project-welcome">' + handlers.icon('folder', 32) +
        '<h2>Choose a project</h2><p>Link a folder on your computer. You can connect Git later.</p>' +
        '<button class="primary" data-do="open">' + handlers.icon('plus') + 'Add project</button>' +
        '<button class="secondary" id="showProjects">Switch project <kbd>' + handlers.escape(String(handlers.state.values['keyboard.project']).replace('Mod', settings.platform === 'darwin' ? '⌘' : 'Ctrl')) + '</kbd></button></div>';
      get('showProjects').onclick = () => get('repoSelect').click();
      return;
    }
    get('repoLabel').title = path;
    if (item.git === false) {
      document.title = item.name + ' · difforder';
      document.body.classList.remove('busy');
      get('liveStatus').textContent = 'Local · Folder linked';
      get('empty').innerHTML = '<div class="project-welcome">' + handlers.icon('folder', 32) +
        '<h2>' + handlers.escape(item.name) + '</h2><p>This folder is linked. Git is not set up here yet.</p>' +
        '<button class="primary" id="scanInside">Find repositories</button>' +
        '<button class="secondary" id="checkGit">Check again</button></div>';
      get('scanInside').onclick = () => {
        get('addByPath').click();
        (get('scanRootInput') as HTMLInputElement).value = path;
        get('scanRootBtn').click();
      };
      get('checkGit').onclick = () => refresh.click();
      refresh.disabled = false;
      return;
    }
    try {
      const info = await api<RepoRefsInfo>('refs', { repo: path }, signal);
      branchName = info.currentBranch;
      range.load(info, handlers.state.values['projects.comparison'] && item.session?.branch === branchName ? item.session.range : undefined);
      refresh.disabled = false;
      await analyze();
    } catch (err) { fail(err, signal); }
  }
  refresh.onclick = async () => {
    if (project?.git !== false) return analyze();
    const signal = begin('Checking Git…');
    try {
      const item = await api<Project>('projects', { id: project.id }, signal);
      await load(item);
      if (item.git === false) handlers.toast('Git is not set up in this folder yet');
    } catch (err) { fail(err, signal); }
  };
  const initial = picker(settings, handlers, (item) => void load(item), flush);
  void initial().catch((err) => handlers.busy(err.message, true)).finally(() => {
    if (location.hash === '#settings') {
      history.replaceState(null, '', location.pathname);
      get('settingsBtn').click();
    }
  });
  return (view: ReviewView) => {
    if (!project?.id || !range.value) return;
    project.session = { ...view, branch: branchName, range: range.value };
    dirty = true;
    clearTimeout(timer);
    timer = window.setTimeout(() => void flush(), 150);
  };
}
