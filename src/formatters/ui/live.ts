import type { LiveSettings, ReviewData, RepoRefsInfo, ProjectSession, Project } from '../../review-types.js';
import type { icon } from './icons.js';
import type { projectPicker } from './projects.js';

export type ReviewView = Omit<ProjectSession, 'branch' | 'range'>;
export interface LiveHandlers {
  update: (data: ReviewData, session?: ProjectSession) => void;
  busy: (message: string, error?: boolean) => void;
  modal: (title: string, body: string) => void;
  escape: (s: string) => string;
  icon: typeof icon;
  toast: (message: string) => void;
  copy: (value: string, label: string) => Promise<void>;
}

export function connect(settings: LiveSettings, handlers: LiveHandlers, picker: typeof projectPicker) {
  const get = (id: string) => document.getElementById(id)!;
  const range = get('refSelect') as HTMLSelectElement;
  const refresh = get('refreshLiveBtn') as HTMLButtonElement;
  const modal = get('modal') as HTMLDialogElement;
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
  let presets: RepoRefsInfo['presets'] = [];
  let branches: string[] = [];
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
  function openRange() {
    handlers.modal('Compare revisions', `<form id="rangeForm">
      <label for="customRange">Git revision or range</label>
      <input id="customRange" spellcheck="false" list="branches" placeholder="main...HEAD" required>
      <datalist id="branches">${branches.map((branch) =>
        '<option value="' + handlers.escape(branch) + '...HEAD"></option>').join('')}</datalist>
      <p>Use two dots for a direct comparison or three dots to start at the common ancestor.</p>
      <button class="primary">Compare</button></form>`);
    const input = get('customRange') as HTMLInputElement;
    input.focus();
    get('rangeForm').onsubmit = (event) => {
      event.preventDefault();
      const ref = input.value.trim();
      if (!ref) return;
      const choice = new Option(ref, 'custom:' + ref);
      range.add(choice, range.options.length - 1);
      choice.selected = true;
      lastRange = choice.value;
      modal.close();
      void analyze();
    };
  }
  async function analyze() {
    if (!activeRepo || !range.value) return;
    const preset = presets.find((p) => p.id === range.value);
    const params: Record<string, string> = { repo: activeRepo };
    if (preset?.staged) params.staged = '1';
    else if (preset?.ref) params.ref = preset.ref;
    else if (range.value === 'untracked') params.untracked = '1';
    else if (range.value.startsWith('custom:')) params.ref = range.value.slice(7);
    const label = params.ref || range.selectedOptions[0]!.text;
    get('refLabel').textContent = label;
    get('refLabel').title = label;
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
    activeRepo = item?.path || '';
    const path = activeRepo;
    const signal = begin('Reading revisions…');
    range.disabled = refresh.disabled = true;
    range.replaceChildren();
    get('refLabel').textContent = 'Select range';
    get('repoLabel').textContent = item?.name || 'Choose project';
    lastRange = '';
    if (!item?.id) get('repoIcon').innerHTML = handlers.icon('folder');
    if (!item) {
      document.title = 'Projects · difforder';
      handlers.busy('Choose a project to start reviewing');
      document.body.classList.remove('busy');
      get('liveStatus').textContent = 'Local · Ready';
      get('empty').innerHTML = '<div class="project-welcome">' + handlers.icon('folder', 32) +
        '<h2>Choose a project</h2><p>Link a folder on your computer. You can connect Git later.</p>' +
        '<button class="primary" data-do="open">' + handlers.icon('plus') + 'Add project</button>' +
        '<button class="secondary" id="showProjects">Switch project <kbd>Ctrl P</kbd></button></div>';
      get('showProjects').onclick = () => get('repoSelect').click();
      return;
    }
    get('repoLabel').title = path;
    if (item.git === false) {
      document.title = item.name + ' · difforder';
      document.body.classList.remove('busy');
      get('refLabel').textContent = 'No Git';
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
      presets = info.presets;
      branches = info.branches;
      for (const preset of presets) {
        range.add(new Option(preset.label, preset.id));
        if (preset.id === 'working') range.add(new Option('Working tree + untracked', 'untracked'));
      }
      const recent = document.createElement('optgroup');
      recent.label = 'Since commit';
      for (const c of info.recentCommits.slice(1, 10)) {
        recent.append(new Option(c.sha + '  ' + c.subject.slice(0, 55), 'custom:' + c.sha + '..HEAD'));
      }
      if (recent.childElementCount) range.append(recent);
      range.add(new Option('Custom range…', 'custom'));
      const branch = presets.find((p) => p.id.startsWith('branch:'));
      const fallback = presets.find((p) => p.id === 'head3') ?? presets.find((p) => p.id === 'head1');
      range.value = branch?.id ?? (info.dirtyCount ? 'working' : fallback?.id ?? 'working');
      const saved = item.session?.branch === branchName && item.session.range;
      if (saved && saved.startsWith('custom:') && !Array.from(range.options).some((o) => o.value === saved)) {
        range.add(new Option(saved.slice(7), saved), range.options.length - 1);
      }
      if (saved && saved !== 'custom' && Array.from(range.options).some((o) => o.value === saved)) range.value = saved;
      lastRange = range.value;
      range.disabled = refresh.disabled = false;
      await analyze();
    } catch (err) { fail(err, signal); }
  }
  let lastRange = '';
  range.onfocus = () => { lastRange = range.value; };
  range.onchange = () => {
    if (range.value === 'custom') {
      range.value = lastRange || range.options[0]!.value;
      openRange();
    } else {
      lastRange = range.value;
      void analyze();
    }
  };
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
  void initial().catch((err) => handlers.busy(err.message, true));
  return (view: ReviewView) => {
    if (!project?.id || !range.value) return;
    project.session = { ...view, branch: branchName, range: range.value };
    dirty = true;
    clearTimeout(timer);
    timer = window.setTimeout(() => void flush(), 150);
  };
}
