/// <reference lib="dom" />
import type { OrderedStep } from '../../types.js';
import type { ReviewData, ProjectSession } from '../../review-types.js';
import type { projectPicker } from './projects.js';
import type { rangePicker } from './ranges.js';
import type { renderPatch, parseDiffLines } from './diff.js';
import type { icon } from './icons.js';
import type { connect } from './live.js';
import type { createMenus } from './menus.js';
import type { drawMap } from './map.js';

// Runs in the browser. Every external value is passed explicitly because
// file:// reports must work offline without module imports or a build server.
export function mount(
  i: typeof icon, parse: typeof parseDiffLines, render: typeof renderPatch,
  graph: typeof drawMap, menusFor: typeof createMenus, live?: typeof connect,
  picker?: typeof projectPicker, ranges?: typeof rangePicker
) {
  const get = (id: string) => document.getElementById(id)!;
  const btn = (id: string) => get(id) as HTMLButtonElement;
  const esc = (value: string) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const base = (file: string) => file.split('/').pop()!;
  const dir = (file: string) => file.slice(0, -base(file).length).replace(/\/$/, '');
  const short = (n: number) => String(n).padStart(2, '0');
  const plural = (n: number, label: string) => n + ' ' + label + (n === 1 ? '' : 's');
  const storage = {
    get(key: string): string {
      try { return localStorage.getItem('difforder:' + key) || ''; } catch { return ''; }
    },
    set(key: string, value: string) {
      try { localStorage.setItem('difforder:' + key, value); } catch { /* storage can be disabled */ }
    }
  };
  const initial = JSON.parse(get('difforder-data').textContent!) as ReviewData;
  const search = get('searchBox') as HTMLInputElement;
  const sort = btn('sort');
  const menus = menusFor(i, esc);
  const dialog = get('modal') as HTMLDialogElement;
  const pane = get('detailPane');
  const body = document.body;
  let data = initial.result;
  let markdown = initial.markdown;
  let key = '', current = '', filter = 'all', tab = 'diff';
  let files = new Map<string, OrderedStep & {reviewId: string}>();
  let visible: OrderedStep[] = [];
  let reviewed = new Set<string>();
  let high = new Set<string>();
  let split = storage.get('layout') === 'split';
  let wrap = storage.get('wrap') ? storage.get('wrap') === '1' : matchMedia('(max-width: 620px)').matches;
  let collapsed = storage.get('graph') === 'closed', impact = false, zoom = 1;
  let loading = false;
  let timer = 0;
  let changed: ReturnType<typeof connect> | undefined;
  function remember() {
    if (loading || !key || !changed) return;
    changed({ key, file: current, reviewed: [...reviewed].map((p) => files.get(p)!.reviewId),
      total: files.size, split, wrap, collapsed, alpha: sort.value === 'alpha' });
  }

  function toast(message: string) {
    get('toast').textContent = message;
    get('toast').hidden = false;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { get('toast').hidden = true; }, 2100);
  }
  function modal(title: string, html: string) {
    get('modalTitle').textContent = title;
    get('modalBody').innerHTML = html;
    if (!dialog.open) dialog.showModal();
  }
  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast(label + ' copied');
    } catch {
      modal('Copy ' + label, '<textarea readonly id="manualCopy" aria-label="Copy manually">' + esc(value) + '</textarea>');
      (get('manualCopy') as HTMLTextAreaElement).select();
    }
  }
  function theme(value: string) {
    document.documentElement.dataset.theme = value;
    get('themeToggle').innerHTML = i(value === 'light' ? 'moon' : 'sun', 17);
    storage.set('theme', value);
  }
  function badge(file: string) {
    const ext = file.split('.').pop()?.toLowerCase() ?? '';
    const shortNames: Record<string, string> = {
      jsx: 'JS', mjs: 'JS', cjs: 'JS', tsx: 'TS', mts: 'TS', cts: 'TS',
      luau: 'Lu', lua: 'Lu', svelte: 'S', vue: 'V', swift: 'Sw', dart: 'D',
      java: 'J', cs: 'C#', cpp: 'C+', hpp: 'H+', json: '{}', md: 'M↓', yml: 'Y', yaml: 'Y'
    };
    const label = Object.hasOwn(shortNames, ext) ? shortNames[ext]! : /^[a-z0-9]{1,3}$/.test(ext) ? ext.toUpperCase() : '<>';
    const kind = /^[a-z0-9]+$/.test(ext) ? ext : '';
    return `<span class="file-type ext-${kind}" aria-hidden="true">${esc(label)}</span>`;
  }
  function fileLabel(file: string) {
    const folder = dir(file);
    return badge(file) + `<span class="file-text"><strong>${esc(base(file))}</strong>${folder ? '<small>' + esc(folder) + '</small>' : ''}</span>`;
  }
  const jump = (file: string) =>
    `<button class="jump" data-jump="${esc(file)}" title="${esc(file)}">${fileLabel(file)}${i('right',14)}</button>`;
  function affected(file?: string, only?: string) {
    return data.blastRadius.filter((item) => (!only || item.path === only) && (!file || item.directDepsChanged.includes(file)))
      .map((item) => `<section class="outside">
        <div title="${esc(item.path)}">${fileLabel(item.path)}<small>${item.distance === 1 ? 'Direct' : item.distance + ' hops'}</small></div>
        <p>Via ${item.directDepsChanged.map((dep) =>
          `<button data-jump="${esc(dep)}" title="${esc(dep)}">${esc(base(dep))}</button>`).join('')}</p>
      </section>`).join('');
  }
  function showAlerts() {
    modal('Breaking exports', data.breakingExports.map((alert) =>
      `<section class="issue">${jump(alert.file)}
        <h3>Referenced by</h3>${alert.referencedByUntouched.map((r) =>
          `<div class="reference" title="${esc(r.file)}">${fileLabel(r.file)}<code>${esc(r.symbols.join(', '))}</code></div>`
        ).join('')}</section>`
    ).join(''));
  }
  function stats() {
    const added = data.totalAdditions, deleted = data.totalDeletions;
    const percent = Math.round(100 * added / Math.max(1, added + deleted));
    const breaks = data.breakingExports.length;
    get('totals').innerHTML = `<span>${i('files')}<strong>${plural(data.totalFiles,'file')}</strong></span>
      <span class="numbers"><b class="pos">+${added}</b> <b class="neg">−${deleted}</b>
      <span class="mini" style="--added:${percent}%"></span></span>
      <span class="estimate">${i('time',15)}~${data.estimatedMinutes} min</span>
      ${data.blastRadius.length ? `<button data-do="affected">${i('impact',17)}${data.blastRadius.length} impacted</button>` : ''}
      ${breaks ? `<button class="danger" data-do="alerts">${i('alert',14)}${plural(breaks,'breaking export')}${i('right',12)}</button>` : ''}
      ${data.cycles.length ? `<button class="warning" data-do="cycles">${i('refresh',14)}${plural(data.cycles.length,'cycle')}</button>` : ''}`;
    get('inv').innerHTML = `<span title="Backwards dependency reads in alphabetical and dependency order">${data.alphabeticalInversions} ${i('arrow',13)} <b>${data.remainingInversions}</b> inversions</span>`;
    get('progressText').innerHTML = `<strong>${reviewed.size}</strong> / ${data.totalFiles} reviewed`;
    const bar = get('progressBar') as HTMLProgressElement;
    bar.max = Math.max(1, data.totalFiles);
    bar.value = reviewed.size;
  }
  function queue(scroll: boolean) {
    const alpha = sort.value === 'alpha';
    const term = search.value.trim().toLowerCase();
    const candidates = data.steps.filter((s) => s.path.toLowerCase().includes(term));
    const risky = (s: OrderedStep) => s.risks.length > 0 || high.has(s.path);
    const sets = [
      { id: 'all', label: 'All', steps: candidates },
      { id: 'unreviewed', label: 'Remaining', steps: candidates.filter((s) => !reviewed.has(s.path)) },
      { id: 'risky', label: 'Flagged', steps: candidates.filter(risky) }
    ];
    get('filters').innerHTML = sets.map(({ id, label, steps }) =>
      `<button data-filter="${id}" aria-pressed="${filter === id}">${label} <small>${steps.length}</small></button>`
    ).join('');
    visible = sets.find((set) => set.id === filter)!.steps;
    if (alpha) visible.sort((a, b) => a.path.localeCompare(b.path));
    if (visible.length && !visible.some((s) => s.path === current)) current = visible[0]!.path;
    get('sortLabel').textContent = alpha ? 'A → Z' : 'Dependency';
    sort.setAttribute('aria-label', 'Sort files, ' + (alpha ? 'alphabetical' : 'dependency order'));
    const groups: Record<string, string> = {
      foundations: 'Foundations', core: 'Core logic', integration: 'Integration', verification: 'Verification', generated: 'Generated'
    };
    const section = new Map<string, string>();
    if (!alpha) {
      for (const p of data.phases) {
        for (const path of p.stepPaths) section.set(path, groups[p.id] ?? p.title);
      }
    }
    let last = '';
    get('stepList').innerHTML = visible.map((file, idx) => {
      const path = esc(file.path);
      const title = section.get(file.path) || 'Alphabetical';
      const header = last !== title ? `<h3>${esc(title)}</h3>` : '';
      last = title;
      const done = reviewed.has(file.path);
      const flag = file.risks.some((risk) => risk.severity === 'high');
      const num = alpha ? idx + 1 : file.index;
      return `${header}<div class="entry" data-active="${current === file.path}" data-done="${done}">
        <button class="tick" data-review="${path}" aria-pressed="${done}" aria-label="Toggle reviewed for ${path}" title="Toggle reviewed">
          <span>${short(num)}</span>${i('check',14)}</button>
        <button class="file" data-jump="${path}" aria-current="${file.path === current}" title="${path}">
          ${fileLabel(file.path)}
          ${flag ? '<span class="neg" title="High risk">' + i('alert',14) + '</span>' : high.has(file.path) ? '<b class="impact-dot" title="High impact"></b>' : ''}
          <span class="status-${file.status} state">${file.status}</span>
        </button></div>`;
    }).join('') || (data.steps.length ? '<div class="blank">No matching files</div>' : '');
    if (scroll) get('stepList').querySelector('.entry[data-active=true]')?.scrollIntoView({ block: 'nearest' });
  }
  function draw() {
    const show = !!visible.length && data.steps.some((file) => !file.generated);
    get('graphShell').hidden = !show;
    const isClosed = collapsed || body.classList.contains('focused');
    get('graphShell').classList.toggle('closed', isClosed);
    get('graphArrow').innerHTML = i(isClosed ? 'down' : 'up', 14);
    get('toggleGraphBtn').setAttribute('aria-expanded', String(!isClosed));
    if (!show || isClosed || loading) return;
    get('showImpact').hidden = !data.blastRadius.some((item) => item.distance === 1);
    get('showImpact').setAttribute('aria-pressed', String(impact));
    get('fit').textContent = Math.round(zoom * 100) + '%';
    btn('zoomIn').disabled = zoom >= 2;
    btn('zoomOut').disabled = zoom <= .5;
    graph(get('network'), data, { selected: current, alpha: sort.value === 'alpha', impact, zoom, escape: esc });
  }
  function empty(message: string, action = '', label = '') {
    get('filePane').hidden = get('graphShell').hidden = true;
    get('empty').hidden = false;
    get('empty').innerHTML = i(loading ? 'refresh' : 'layers',28) + '<h2>' + esc(message) +
      '</h2>' + (action ? `<button class="primary" data-do="${action}">${label}</button>` : '');
  }
  function detail() {
    const file = files.get(current);
    if (!visible.length || !file) {
      if (!data.steps.length) empty('No changes in this comparison', initial.live ? 'open' : '', 'Open repository');
      else empty(filter === 'unreviewed' && reviewed.size === data.totalFiles ? 'All files reviewed' : 'No files match your filters', 'reset', 'Show all files');
      return;
    }
    get('empty').hidden = true;
    get('filePane').hidden = false;
    const index = visible.indexOf(file);
    const done = reviewed.has(current);
    const stat = file.binary ? 'Binary' : `<b class="pos">+${file.additions}</b><b class="neg">−${file.deletions}</b>`;
    get('filename').innerHTML = `${badge(current)}<div title="${esc(current)}" class="filepath"><span>${esc(dir(current))}${dir(current) ? '/' : ''}</span><strong>${esc(base(current))}</strong></div>
      <button class="tool" data-do="path" title="Copy file path" aria-label="Copy file path">${i('copy',14)}</button>
      <span class="numbers">${stat}</span>`;
    get('position').textContent = (index + 1) + ' / ' + visible.length;
    btn('prevBtn').disabled = index < 1;
    btn('nextBtn').disabled = index + 1 === visible.length;
    get('markBtn').innerHTML = i(done ? 'circle' : 'check') + '<span>' + (done ? 'Reviewed' : 'Mark reviewed') + '</span><kbd>X</kbd>';
    get('markBtn').setAttribute('aria-pressed', String(done));
    get('markBtn').setAttribute('aria-label', done ? 'Mark unreviewed' : 'Mark reviewed');
    const links = file.dependsOnInDiff.length + file.dependedByInDiff.length;
    const tabs = [
      ['diff','code','Changes',''],
      ['dependencies','graph','Dependencies',links],
      ['risks','alert','Risks',file.risks.length]
    ];
    get('tabs').innerHTML = tabs.map(([id, name, label, count]) =>
      `<button data-tab="${id}" aria-pressed="${id === tab}">${i(String(name),15)}${label}${count ? '<small>' + count + '</small>' : ''}</button>`
    ).join('');
    get('viewUnified').setAttribute('aria-pressed', String(!split));
    get('viewSplit').setAttribute('aria-pressed', String(split));
    get('wrap').setAttribute('aria-pressed', String(wrap));
    get('filePane').classList.toggle('context-tab', tab !== 'diff');
    pane.classList.toggle('wrapped', wrap);
    if (tab === 'diff') {
      const rows = parse(file.diffText ?? '');
      const fallback = file.binary ? 'Binary file' : file.oldPath ? 'Moved from ' + file.oldPath :
        !file.additions && !file.deletions ? 'No changed lines' : 'Patch unavailable in this report';
      const banner = file.risks.find((risk) => risk.severity === 'high');
      pane.innerHTML = (banner ? `<button class="inline-alert" data-tab="risks">${i('alert')}${esc(banner.message)}${i('right',13)}</button>` : '') +
        (rows.length ? render(rows, split, esc, file.language) : '<div class="blank">' + esc(fallback) + '</div>');
    } else if (tab === 'dependencies') {
      const outside = affected(file.path);
      pane.innerHTML = `<div class="info"><p>${esc(file.reason)}</p>${file.exportedSymbols.length ? `<h3>Exports</h3><div class="symbols">${file.exportedSymbols.map((sym) => '<code>' + esc(sym) + '</code>').join('')}</div>` : ''}
        <div class="related"><div><h3>Depends on · ${file.dependsOnInDiff.length}</h3>${file.dependsOnInDiff.map(jump).join('') || 'No changed dependencies'}</div>
        <div><h3>Imported by · ${file.dependedByInDiff.length}</h3>${file.dependedByInDiff.map(jump).join('') || 'No changed consumers'}</div></div>
        ${outside ? '<h3>Impacted outside this diff</h3>' + outside : ''}</div>`;
    } else {
      pane.innerHTML = `<div class="info">${file.risks.map((risk) =>
        `<section class="issue"><strong class="severity ${risk.severity === 'high' ? 'neg' : 'warning'}">
          ${i('alert',14)}${esc(risk.severity)} risk</strong>
          <p>${esc(risk.message)}</p>${(risk.details ?? []).map((text) => `<p><code>${esc(text)}</code></p>`).join('')}</section>`
      ).join('') || '<div class="clear-risk">' + i('circle',17) + 'No risk signals detected for this file.</div>'}
        <p>${esc(file.reason)}</p></div>`;
    }
    get('meta').textContent = (file.language || file.layer) + '  ·  ' + file.status + '  ·  ' + file.path;
  }
  function redraw(scroll = true) {
    if (loading) return;
    stats();
    queue(scroll);
    detail();
    draw();
    remember();
  }
  function select(file: string) {
    if (!files.has(file)) return;
    if (!visible.some((step) => step.path === file)) {
      search.value = '';
      filter = 'all';
    }
    current = file;
    tab = 'diff';
    body.classList.remove('queue-open');
    if (dialog.open) dialog.close();
    redraw();
    pane.scrollTo(0, 0);
  }
  function move(by: number) {
    const next = visible[visible.findIndex((s) => s.path === current) + by];
    if (next) select(next.path);
  }
  function review(file: string) {
    if (!files.has(file)) return;
    if (reviewed.has(file)) reviewed.delete(file);
    else reviewed.add(file);
    storage.set(key, JSON.stringify([...reviewed].map((path) => files.get(path)!.reviewId)));
    if (filter === 'unreviewed' && current === file) {
      const n = visible.findIndex((s) => s.path === current);
      current = visible[n + 1]?.path ?? visible[n - 1]?.path ?? '';
    }
    redraw();
  }
  function setSplit(value: boolean) {
    split = value;
    storage.set('layout', split ? 'split' : 'unified');
    remember();
    tab = 'diff';
    detail();
  }
  function setExpanded(value: boolean) {
    body.classList.toggle('expanded', value);
    get('expand').innerHTML = i(value ? 'shrink' : 'expand');
    get('expand').setAttribute('aria-label', value ? 'Restore dependency graph' : 'Expand dependency graph');
    draw();
  }
  function changeZoom(value: number) {
    zoom = Math.min(2, Math.max(.5, value));
    draw();
  }
  function update(value: ReviewData, session?: ProjectSession) {
    loading = false;
    body.classList.remove('busy');
    data = value.result;
    markdown = value.markdown;
    const same = key === value.reviewKey;
    key = value.reviewKey;
    files = new Map(data.steps.map((file) => [file.path, file]));
    high = new Set(data.highImpactFiles);
    if (!same) {
      current = data.steps[0]?.path || '';
      tab = 'diff';
      filter = 'all';
      search.value = '';
      zoom = 1;
      impact = false;
    }
    let ids = new Set<string>();
    try { ids = new Set(JSON.parse(storage.get(key) || '[]')); } catch { /* ignore broken state */ }
    if (session) {
      split = session.split;
      wrap = session.wrap;
      collapsed = session.collapsed;
      sort.value = session.alpha ? 'alpha' : 'topo';
      if (session.key === key) {
        if (files.has(session.file)) current = session.file;
        ids = new Set(session.reviewed);
      }
    } else if (!same && initial.live) {
      split = storage.get('layout') === 'split';
      wrap = storage.get('wrap') ? storage.get('wrap') === '1' : matchMedia('(max-width: 620px)').matches;
      collapsed = storage.get('graph') === 'closed';
      sort.value = 'topo';
    }
    reviewed = new Set(data.steps.filter((step) => ids.has(step.reviewId)).map((step) => step.path));
    btn('copyMdBtn').disabled = !markdown;
    document.title = value.name + ' · ' + data.refSpec + ' — difforder';
    redraw();
  }
  function busy(message: string, error = false) {
    loading = true;
    body.classList.toggle('busy', !error);
    body.classList.remove('expanded', 'queue-open', 'focused');
    btn('copyMdBtn').disabled = true;
    get('liveStatus').textContent = error ? 'Could not load' : message;
    for (const id of ['stepList','progressText','totals','filters','meta','network']) get(id).replaceChildren();
    (get('progressBar') as HTMLProgressElement).value = 0;
    visible = [];
    empty(message, error ? 'open' : '', 'Open folder');
  }

  get('closeDialog').onclick = () => dialog.close();
  dialog.onclick = (event) => {
    // Keyboard activation has no pointer coordinates. Only dismiss on the backdrop.
    if (event.target !== dialog || event.detail === 0) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  };
  get('footerHelp').onclick = get('helpBtn').onclick = () => modal('Keyboard shortcuts', get('shortcuts').innerHTML);
  get('themeToggle').onclick = () => theme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  get('copyMdBtn').onclick = () => void copy(markdown, 'Markdown');
  get('queueBtn').onclick = () => body.classList.add('queue-open');
  get('closeQueue').onclick = get('scrim').onclick = () => body.classList.remove('queue-open');
  get('prevBtn').onclick = () => move(-1);
  get('nextBtn').onclick = () => move(1);
  get('markBtn').onclick = () => review(current);
  get('viewSplit').onclick = () => setSplit(true);
  get('viewUnified').onclick = () => setSplit(false);
  get('wrap').onclick = () => {
    wrap = !wrap;
    storage.set('wrap', wrap ? '1' : '0');
    remember();
    pane.classList.toggle('wrapped', wrap);
    get('wrap').setAttribute('aria-pressed', String(wrap));
  };
  get('focus').onclick = () => {
    const on = body.classList.toggle('focused');
    get('focus').innerHTML = i(on ? 'shrink' : 'expand');
    draw();
  };
  get('toggleGraphBtn').onclick = () => {
    collapsed = !collapsed;
    if (collapsed) setExpanded(false);
    storage.set('graph', collapsed ? 'closed' : 'open');
    remember();
    draw();
  };
  get('expand').onclick = () => setExpanded(!body.classList.contains('expanded'));
  get('zoomIn').onclick = () => changeZoom(zoom + .25);
  get('zoomOut').onclick = () => changeZoom(zoom - .25);
  get('fit').onclick = () => changeZoom(1);
  get('showImpact').onclick = () => { impact = !impact; draw(); };
  menus.attach(sort, {
    title: 'Sort files', shortcut: 'T', align: 'end',
    choices: () => [
      { value: 'topo', icon: 'graph', label: 'Dependency order', description: 'Review dependencies first' },
      { value: 'alpha', icon: 'alphabet', label: 'Alphabetical', description: 'File path, A to Z' }
    ],
    select(value) { sort.value = value; redraw(); }
  });
  search.oninput = () => { tab = 'diff'; redraw(); };
  document.addEventListener('click', (event) => {
    const button = (event.target as Element).closest('button');
    if (!button) return;
    const d = button.dataset;
    if (d.do === 'open') { get('openRepo')?.click(); return; }
    if (loading) return;
    if (d.jump) select(d.jump);
    if (d.review) review(d.review);
    if (d.tab) { tab = d.tab; detail(); pane.scrollTo(0, 0); }
    if (d.filter) { filter = d.filter; tab = 'diff'; redraw(); }
    if (d.do === 'reset') { search.value = ''; filter = 'all'; redraw(); }
    if (d.do === 'path') void copy(current, 'Path');
    if (d.do === 'alerts') showAlerts();
    if (d.do === 'cycles') modal('Circular dependencies', data.cycles.map((c) =>
      '<h3>Group ' + c.id + '</h3>' + c.files.map(jump).join('')).join(''));
    if (d.do === 'affected') modal('Impacted outside this diff', affected());
    if (d.affected) modal('Impacted file', affected(undefined, d.affected));
  });
  document.addEventListener('keydown', (event) => {
    if (dialog.open || event.altKey || event.metaKey || event.ctrlKey) return;
    const k = event.key.toLowerCase();
    if (k === 'escape') {
      if (document.activeElement === search) { search.value = ''; search.blur(); redraw(); }
      else if (body.classList.contains('expanded')) setExpanded(false);
      else if (body.classList.contains('focused')) get('focus').click();
      else body.classList.remove('queue-open');
      return;
    }
    if ((event.target as HTMLElement).matches('input,textarea,select,[contenteditable]')) return;
    if (k === '?') { get('helpBtn').click(); return; }
    if (loading) return;
    if (k === '/' && data.steps.length) {
      event.preventDefault();
      body.classList.remove('focused', 'expanded');
      if (matchMedia('(max-width: 820px)').matches) body.classList.add('queue-open');
      search.focus();
    }
    if (k === 't') { sort.value = sort.value === 'topo' ? 'alpha' : 'topo'; redraw(); }
    if (k === 'r') get('refreshLiveBtn')?.click();
    if (!visible.length) return;
    if (k === 'j' || k === 'arrowright') move(1);
    if (k === 'k' || k === 'arrowleft') move(-1);
    if (k === 'x' && !event.repeat) review(current);
    if (k === 's') setSplit(!split);
    if (k === 'w') get('wrap').click();
    if (k === 'g') get('toggleGraphBtn').click();
    if (k === 'f') get('focus').click();
  });
  new ResizeObserver(() => { if (!loading) draw(); }).observe(get('canvas'));
  theme(storage.get('theme') === 'light' ? 'light' : 'dark');
  if (initial.live && live && picker && ranges) {
    changed = live(initial.live, { busy, update, modal, escape: esc, icon: i, toast, copy, menus }, picker, ranges);
  } else {
    get('repoLabel').textContent = initial.name;
    get('refLabel').textContent = data.refSpec;
    update(initial);
  }
}
