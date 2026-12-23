import type { PreferenceState } from './preferences.js';
import type { icon } from './icons.js';

export function commands(state: PreferenceState, i: typeof icon, escape: (value: string) => string,
  execute: (action: string) => void, settings: (section?: string, key?: string) => void) {
  const mac = state.live?.platform === 'darwin' || navigator.platform.startsWith('Mac');
  const dialog = document.getElementById('palette') as HTMLDialogElement;
  const input = dialog.querySelector('input')!;
  const list = dialog.querySelector<HTMLElement>('#commandList')!;
  const fields = state.schema.sections.find((s) => s.id === 'keyboard')!.fields
    .filter((f) => state.live || !['keyboard.project','keyboard.refresh'].includes(f.key));
  function combo(event: KeyboardEvent) {
    const key = event.key.toUpperCase();
    return (event.ctrlKey || event.metaKey ? 'Mod+' : '') + (event.altKey ? 'Alt+' : '') +
      (event.shiftKey && key !== '?' ? 'Shift+' : '') + key;
  }
  const label = (id: string) => String(state.values['keyboard.' + id]).replace('Mod', mac ? '⌘' : 'Ctrl');
  const binding = (event: KeyboardEvent) => fields.find((field) =>
    state.values[field.key] === combo(event))?.key.slice(9);
  const rows = fields.filter((f) => f.key !== 'keyboard.palette').map((f) => {
    const id = f.key.slice(9);
    return { name: f.label, symbol: 'keys', id, run: () => execute(id) };
  });
  rows.push({ name: 'Toggle light and dark theme', symbol: 'sun', id: '', run: () => state.toggleTheme() });
  if (state.live) rows.push({ name: 'Add project', symbol: 'folderPlus', id: '', run: () => document.getElementById('openRepo')!.click() });
  for (const section of state.schema.sections) {
    if (section.live && !state.live) continue;
    rows.push({ name: section.name + ' settings', symbol: section.icon, id: '', run: () => settings(section.id) });
  }
  for (const [name, key, symbol] of [
    ['Change color theme','appearance.theme','sun'], ['Choose a code font','appearance.codeFont','code'],
    ['Change motion','appearance.motion','bolt'], ['Toggle high contrast','accessibility.highContrast','eye']
  ] as const) {
    rows.unshift({ name, id: '', symbol, run: () => key === 'accessibility.highContrast'
      ? state.save({ [key]: !state.values[key] }) : settings(key.split('.')[0], key) });
  }
  let matches = rows, index = 0;
  function focus(next: number) {
    list.children[index]?.setAttribute('aria-selected','false');
    index = next;
    const row = list.children[index];
    if (row && matches.length) {
      row.setAttribute('aria-selected','true');
      input.setAttribute('aria-activedescendant', row.id);
      row.scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }
  function render() {
    const words = input.value.toLowerCase().trim().split(/\s+/);
    matches = rows.filter((row) => words.every((word) => row.name.toLowerCase().includes(word)));
    list.innerHTML = matches.map((item, n) =>
      `<button role="option" id="cmd-${n}" data-index="${n}" aria-selected="false" tabindex="-1">${i(item.symbol)}
       ${escape(item.name)}${item.id ? '<kbd>' + escape(label(item.id)) + '</kbd>' : ''}</button>`
    ).join('') || '<div class="no-choices">No matching commands</div>';
    focus(0);
  }
  function run(n: number) {
    if (!matches[n]) return;
    dialog.close();
    matches[n]!.run();
  }
  input.oninput = render;
  input.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter') {
      // Closing the dialog restores focus before the browser activates the button under it.
      e.preventDefault();
      e.stopPropagation();
      run(index);
    } else if (matches.length && ['ArrowDown','ArrowUp'].includes(e.key)) {
      e.preventDefault();
      focus((index + matches.length + (e.key === 'ArrowDown' ? 1 : -1)) % matches.length);
    }
  };
  list.onclick = (e) => run(Number((e.target as Element).closest('button')?.dataset.index));
  dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); };
  function showDialog(panel: HTMLDialogElement, trigger: string) {
    // Deep links and shortcuts can open a dialog with no usable focus target to restore.
    if (document.activeElement === document.body || document.activeElement?.closest('dialog:not([open])')) {
      document.getElementById(trigger)?.focus({ preventScroll: true });
    }
    panel.showModal();
  }
  function open() {
    input.value = '';
    showDialog(dialog, 'paletteBtn');
    render();
    input.focus();
  }
  function refresh() {
    const shortcuts = document.getElementById('shortcuts') as HTMLTemplateElement;
    for (const entry of Array.from(shortcuts.content.querySelectorAll('.shortcut'))) {
      const name = entry.querySelector('span')!.textContent;
      const match = fields.find((f) => f.label === name);
      if (!match && name !== 'Next / previous file') continue;
      const keys = match ? label(match.key.slice(9)).split('+') : [label('next'),label('previous')];
      entry.innerHTML = '<span>' + escape(name!) + '</span>' + keys.map((key) => '<kbd>' + escape(key) + '</kbd>').join('');
    }
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-key]'))) {
      el.textContent = label(el.dataset.key!);
    }
    for (const [id, key] of Object.entries({ repoSelect:'project', refreshLiveBtn:'refresh', helpBtn:'help',
      prevBtn:'previous', nextBtn:'next', toggleGraphBtn:'graph', focus:'focus', wrap:'wrap', sort:'sort',
      settingsBtn:'settings', paletteBtn:'palette' })) {
      const el = document.getElementById(id);
      if (el) el.title = el.title.split(' (')[0] + ' (' + label(key) + ')';
    }
  }
  return { open, binding, combo, label, refresh, showDialog };
}
