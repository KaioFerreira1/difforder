import type { icon } from './icons.js';

export interface Choice {
  value: string;
  label: string;
  icon?: string;
  group?: string;
  description?: string;
  hint?: string;
  hash?: string;
}

interface MenuOptions {
  title: string;
  search?: string;
  shortcut?: string;
  align?: 'start' | 'end';
  choices: () => Choice[];
  select: (value: string) => void;
  action?: { label: string; icon: string; run: () => void };
}

// Shared between live sessions and self-contained reports. Keep focus on the
// search field (or listbox) while arrows move through the filtered choices.
export function createMenus(i: typeof icon, esc: (text: string) => string) {
  function position(panel: HTMLElement, trigger: HTMLElement, alignEnd = false) {
    const rect = trigger.getBoundingClientRect();
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft ?? 0;
    const right = left + (viewport?.width ?? innerWidth);
    const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight);
    const x = alignEnd ? rect.right - panel.offsetWidth : rect.left;
    panel.style.left = Math.max(left + 8, Math.min(x, right - panel.offsetWidth - 8)) + 'px';
    panel.style.top = rect.bottom + 8 + 'px';
    panel.style.maxHeight = Math.max(0, bottom - rect.bottom - 16) + 'px';
  }

  function attach(trigger: HTMLButtonElement, options: MenuOptions) {
    const { title, search, shortcut, action } = options;
    const panel = document.createElement('div');
    panel.id = trigger.id + 'Menu';
    panel.className = 'menu-panel choice-menu';
    panel.hidden = true;
    const listId = trigger.id + 'Options';
    const name = esc(title);
    panel.innerHTML = (search
      ? `<div class="menu-search">${i('search',17)}<input type="search" role="combobox" aria-autocomplete="list"
          aria-expanded="true" aria-controls="${listId}" aria-label="${esc(search)}" placeholder="${esc(search)}"
          autocomplete="off" spellcheck="false"><kbd>Esc</kbd></div>`
      : `<h3 class="menu-heading">${name}${shortcut ? '<kbd>' + esc(shortcut) + '</kbd>' : ''}</h3>`) +
      `<div class="choices" id="${listId}" role="listbox" aria-label="${name}"></div>
      <div class="no-choices" role="status" hidden>No matches found</div>` +
      (action ? `<div class="menu-footer"><button type="button">${i(action.icon)}${esc(action.label)}${i('right',14)}</button></div>` : '');
    const input = panel.querySelector('input');
    const list = panel.querySelector<HTMLElement>('.choices')!;
    const empty = panel.querySelector<HTMLElement>('.no-choices')!;
    const focus = input ?? list;
    if (!input) list.tabIndex = 0;
    else {
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-label', title);
    }
    trigger.setAttribute('aria-haspopup', input ? 'dialog' : 'listbox');
    trigger.setAttribute('aria-controls', input ? panel.id : listId);
    trigger.setAttribute('aria-expanded', 'false');
    trigger.after(panel);
    let rows: HTMLElement[] = [];
    let cursor = -1;

    function highlight(index: number, scroll = true) {
      rows[cursor]?.classList.remove('highlight');
      cursor = index;
      const row = rows[cursor];
      if (!row) {
        focus.removeAttribute('aria-activedescendant');
        return;
      }
      row.classList.add('highlight');
      focus.setAttribute('aria-activedescendant', row.id);
      if (scroll) row.scrollIntoView({ block: 'nearest' });
    }

    function render() {
      const query = input?.value.trim().toLowerCase() || '';
      const items = options.choices().filter((item) => !query ||
        [item.label, item.group, item.hash, item.hint, item.value].join(' ').toLowerCase().includes(query));
      let group = '';
      list.innerHTML = items.map((item, index) => {
        const selected = item.value === trigger.value;
        const heading = item.group && group !== item.group ? `<h3 role="presentation">${esc(item.group)}</h3>` : '';
        group = item.group ?? '';
        const glyph = item.hash ? `<code class="commit-hash">${esc(item.hash)}</code>` : i(item.icon || 'branch', 16);
        return `${heading}<div id="${listId}-${index}" class="choice" role="option" aria-selected="${selected}"
            data-value="${esc(item.value)}" title="${esc([item.hash, item.label, item.hint].filter(Boolean).join('  '))}">
          ${glyph}<span class="choice-text"><span>${esc(item.label)}</span>
          ${item.description ? '<small>' + esc(item.description) + '</small>' : ''}</span>
          ${item.hint ? '<code class="choice-hint">' + esc(item.hint) + '</code>' : ''}
          <span class="choice-tick">${selected ? i('check',16) : ''}</span></div>`;
      }).join('');
      rows = Array.from(list.querySelectorAll<HTMLElement>('[role=option]'));
      empty.hidden = rows.length > 0;
      list.scrollTop = 0;
      const selected = rows.findIndex((row) => row.dataset.value === trigger.value);
      highlight(query || selected < 0 ? 0 : selected);
    }
    function close(restore = false) {
      panel.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      if (restore) trigger.focus({ preventScroll: true });
    }
    function place() {
      if (panel.hidden) return;
      if (!trigger.offsetWidth) { close(); return; }
      position(panel, trigger, options.align === 'end');
    }
    function open() {
      panel.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      if (input) input.value = '';
      place();
      render();
      focus.focus({ preventScroll: true });
    }
    function choose(row?: HTMLElement) {
      if (!row) return;
      close(true);
      options.select(row.dataset.value!);
    }
    trigger.onclick = () => panel.hidden ? open() : close();
    trigger.onkeydown = (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        open();
      }
    };
    if (input) input.oninput = render;
    if (action) panel.querySelector('button')!.onclick = () => { close(true); action.run(); };
    // Keep keyboard navigation active after clicking a group heading or a choice.
    panel.onmousedown = (event) => {
      if (!(event.target as Element).closest('input, button')) event.preventDefault();
    };
    list.onclick = (event) => choose((event.target as Element).closest<HTMLElement>('.choice') ?? undefined);
    list.onpointermove = (event) => {
      const row = (event.target as Element).closest<HTMLElement>('.choice');
      if (row && row !== rows[cursor]) highlight(rows.indexOf(row), false);
    };
    panel.onkeydown = (event) => {
      const key = event.key;
      if (shortcut && !event.isComposing && !event.ctrlKey && !event.metaKey && !event.altKey &&
          key.toUpperCase() === shortcut) {
        close(true);
        return; // Let the page handle its existing keyboard shortcut.
      }
      event.stopPropagation();
      if (event.isComposing) return;
      if (key === 'Escape') {
        event.preventDefault();
        close(true);
        return;
      }
      if (event.target !== focus || event.ctrlKey || event.metaKey || event.altKey) return;
      if (key === 'Enter' || (!input && key === ' ')) choose(rows[cursor]);
      else if ((key === 'ArrowDown' || key === 'ArrowUp') && rows.length) {
        highlight((cursor + rows.length + (key === 'ArrowUp' ? -1 : 1)) % rows.length);
      } else if (!input && (key === 'Home' || key === 'End')) highlight(key === 'Home' ? 0 : rows.length - 1);
      else return;
      event.preventDefault();
    };
    const outside = (event: Event) => {
      const node = event.target as Node;
      if (!panel.hidden && !trigger.contains(node) && !panel.contains(node)) close();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    window.addEventListener('resize', place);
    window.visualViewport?.addEventListener('resize', place);
    return close;
  }
  return { attach, position };
}
