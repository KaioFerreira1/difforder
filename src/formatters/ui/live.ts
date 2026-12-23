import type { LiveSettings, ReviewData } from '../html.js';
import type { RepoRefsInfo, DiscoveredRepo } from '../../server.js';

export interface LiveHandlers {
  update: (data: ReviewData) => void;
  busy: (message: string, error?: boolean) => void;
  modal: (title: string, body: string) => void;
  escape: (s: string) => string;
}

export function connect(settings: LiveSettings, handlers: LiveHandlers): void {
  const get = (id: string) => document.getElementById(id)!;
  const repo = get('repoSelect') as HTMLSelectElement;
  const range = get('refSelect') as HTMLSelectElement;
  const refresh = get('refreshLiveBtn') as HTMLButtonElement;
  const modal = get('modal') as HTMLDialogElement;
  let root = settings.defaultScanRoot;
  let activeRepo = '';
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
  function openFolder() {
    handlers.modal('Open a repository', `<form id="scanForm">
      <label for="scanRootInput">Repository or parent folder</label>
      <input id="scanRootInput" type="text" spellcheck="false" required value="${handlers.escape(root)}">
      <p>Scan up to two levels of local folders for Git repositories.</p>
      <button class="primary" id="scanRootBtn">Scan folder</button></form>`);
    const input = get('scanRootInput') as HTMLInputElement;
    input.select();
    get('scanForm').onsubmit = (event) => {
      event.preventDefault();
      if (input.value.trim()) {
        modal.close();
        void scan(input.value.trim());
      }
    };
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
      handlers.update(data);
      get('liveStatus').textContent = 'Local · ' + Math.round(performance.now() - start) + ' ms';
    } catch (err) { fail(err, signal); }
  }
  async function load(path: string) {
    const signal = begin('Reading revisions…');
    activeRepo = path;
    range.disabled = refresh.disabled = true;
    range.replaceChildren();
    get('refLabel').textContent = 'Select range';
    get('repoLabel').textContent = repo.selectedOptions[0]?.text ?? 'Open repository';
    get('repoLabel').title = path;
    try {
      const info = await api<RepoRefsInfo>('refs', { repo: path }, signal);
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
      range.disabled = refresh.disabled = false;
      await analyze();
    } catch (err) { fail(err, signal); }
  }
  async function scan(folder: string, prefer?: string | null) {
    const signal = begin('Finding repositories…');
    root = folder;
    range.disabled = repo.disabled = refresh.disabled = true;
    get('repoLabel').textContent = 'Open repository';
    get('refLabel').textContent = 'Select range';
    try {
      const data = await api<{ repos: DiscoveredRepo[]; root: string }>('repos', { root: folder }, signal);
      root = data.root;
      repo.replaceChildren();
      if (!data.repos.length) {
        handlers.busy('No Git repositories found in ' + root, true);
        return;
      }
      const key = (path: string) => path.replace(/\\/g, '/').replace(/\/$/, '');
      for (const r of data.repos) {
        const entry = new Option(r.name, r.path);
        entry.title = r.path;
        repo.add(entry);
      }
      repo.add(new Option('Open folder…', 'open'));
      const target = data.repos.find((r) => key(r.path) === key(prefer || root)) ?? data.repos[0]!;
      repo.disabled = false;
      repo.value = target.path;
      await load(target.path);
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
  repo.onchange = () => {
    if (repo.value === 'open') {
      repo.value = activeRepo;
      openFolder();
    } else void load(repo.value);
  };
  get('openRepo').onclick = openFolder;
  refresh.onclick = () => void analyze();
  void scan(root, settings.initialRepo);
}
