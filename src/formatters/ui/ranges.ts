import type { RepoRefsInfo } from '../../review-types.js';
import type { LiveHandlers } from './live.js';
import type { Choice } from './menus.js';

export function rangePicker(ui: LiveHandlers, onChange: () => void) {
  const { escape: esc, icon: i } = ui;
  const trigger = document.getElementById('refSelect') as HTMLButtonElement;
  const label = document.getElementById('refLabel')!;
  const modal = document.getElementById('modal') as HTMLDialogElement;
  let choices: Choice[] = [];
  let branches: string[] = [];
  let presets: RepoRefsInfo['presets'] = [];

  function select(value: string) {
    let choice = choices.find((item) => item.value === value);
    if (!choice && value.startsWith('custom:')) {
      choice = { value, group: 'Custom', label: value.slice(7), icon: 'compare' };
      choices.unshift(choice);
    }
    if (!choice) return;
    const ref = presets.find((p) => p.id === value)?.ref;
    trigger.value = value;
    label.textContent = ref || (value.startsWith('custom:') ? value.slice(7) : choice.label);
    trigger.title = label.textContent;
    trigger.setAttribute('aria-label', 'Select diff range, ' + label.textContent);
  }

  function custom() {
    ui.modal('Compare revisions', `<form id="rangeForm">
      <label for="customRange">Git revision or range</label>
      <input id="customRange" spellcheck="false" autocomplete="off" placeholder="main...HEAD" required>
      <p>Use two dots for a direct comparison or three dots to start at the common ancestor.</p>
      <section id="branchSuggestions"><h3>Local branches</h3><div id="branchList"></div></section>
      <button class="primary">Compare</button></form>`);
    const input = document.getElementById('customRange') as HTMLInputElement;
    const list = document.getElementById('branchList')!;
    function suggest() {
      const query = input.value.trim().toLowerCase();
      const hits = branches.filter((branch) => branch.toLowerCase().includes(query)).slice(0, 50);
      document.getElementById('branchSuggestions')!.hidden = !hits.length;
      list.innerHTML = hits.map((branch) =>
        `<button type="button" value="${esc(branch)}...HEAD">${i('branch',15)}
          <span>${esc(branch)}</span><code>...HEAD</code>${i('plus',14)}</button>`
      ).join('');
    }
    input.oninput = suggest;
    input.onkeydown = (event) => {
      if (event.key === 'ArrowDown' && list.firstElementChild) {
        event.preventDefault();
        list.querySelector('button')!.focus();
      }
    };
    list.onkeydown = (event) => {
      const row = event.target as HTMLButtonElement;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const next = event.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling;
        ((next as HTMLElement | null) ?? input).focus();
      }
    };
    list.onclick = (event) => {
      const row = (event.target as Element).closest('button');
      if (!row) return;
      input.value = row.value;
      suggest();
      input.focus();
    };
    suggest();
    input.focus();
    document.getElementById('rangeForm')!.onsubmit = (event) => {
      event.preventDefault();
      const ref = input.value.trim();
      if (!ref) return;
      select('custom:' + ref);
      modal.close();
      onChange();
    };
  }

  const close = ui.menus.attach(trigger, {
    title: 'Compare revisions', search: 'Search ranges, branches or commits…',
    choices: () => choices,
    select(value) { select(value); onChange(); },
    action: { label: 'Custom range…', icon: 'compare', run: custom }
  });
  function reset(text = 'Select range') {
    close();
    trigger.disabled = true;
    trigger.value = '';
    trigger.title = label.textContent = text;
    trigger.setAttribute('aria-label', text);
    choices = [];
  }
  function load(info: RepoRefsInfo, saved?: string) {
    presets = info.presets;
    branches = info.branches;
    choices = [
      { value: 'working', label: 'Working tree', icon: 'files', group: 'Local changes', hint: 'Uncommitted' },
      { value: 'untracked', label: 'Working tree + untracked', icon: 'folderPlus', group: 'Local changes' },
      { value: 'staged', label: 'Staged changes', icon: 'layers', group: 'Local changes', hint: '--staged' }
    ];
    for (const p of presets) {
      if (!p.ref) continue;
      choices.push({
        value: p.id, label: p.label.split(' (')[0]!, hint: p.ref,
        group: 'Compare', icon: p.id.startsWith('branch:') ? 'branch' : 'commit'
      });
    }
    // HEAD itself always yields an empty range when compared with HEAD.
    for (const { sha, subject } of info.recentCommits.slice(1)) {
      choices.push({ value: 'custom:' + sha + '..HEAD', label: subject || 'Untitled commit', hash: sha, group: 'Since commit' });
    }
    for (const name of branches) {
      const ref = name + '...HEAD';
      if (name === info.currentBranch || presets.some((p) => p.ref === ref)) continue;
      choices.push({ value: 'custom:' + ref, label: name, hint: '...HEAD', group: 'Branches', icon: 'branch' });
    }
    const branch = presets.find((p) => p.id.startsWith('branch:'));
    const fallback = presets.find((p) => p.id === 'head3') ?? presets.find((p) => p.id === 'head1');
    const initial = branch?.id ?? (info.dirtyCount ? 'working' : fallback?.id ?? 'working');
    const restore = saved && (saved.startsWith('custom:') || choices.some((item) => item.value === saved));
    select(restore ? saved : initial === 'working' && ui.state.values['review.untracked'] ? 'untracked' : initial);
    trigger.disabled = false;
  }
  function params(): Record<string, string> {
    const value = trigger.value;
    const preset = presets.find((p) => p.id === value);
    if (preset?.staged) return { staged: '1' };
    if (preset?.ref) return { ref: preset.ref };
    if (value === 'untracked') return { untracked: '1' };
    if (value.startsWith('custom:')) return { ref: value.slice(7) };
    return {};
  }
  return { get value() { return trigger.value; }, load, reset, params };
}
