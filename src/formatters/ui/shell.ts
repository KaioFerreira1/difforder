import { icon as i, iconSheet } from './icons.js';

function tool(id: string, name: string, label: string, text = ''): string {
  return `<button id="${id}" class="tool" title="${label}" aria-label="${label}">${i(name)}${text}</button>`;
}

const mark = `<svg class="mark" aria-hidden="true" width="28" height="28" viewBox="0 0 32 32" fill="none">
  <path d="M4 9h11c5.5 0 5 14 10 14h3M4 23h4c6 0 6-14 12-14h8" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
  <path d="m24 5 4 4-4 4m0 6 4 4-4 4" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export function shell(live: boolean): string {
  const shortcuts = [
    { name: 'Review', icon: 'list', keys: [
      ['Next / previous file', 'J', 'K'], ['Mark reviewed', 'X'], ['Find a file', '/'], ['Switch sort order', 'T']
    ] },
    { name: 'View', icon: 'split', keys: [
      ['Unified / split diff', 'S'], ['Wrap lines', 'W'], ['Toggle graph', 'G'], ['Focus mode', 'F']
    ] },
    { name: 'Workspace', icon: 'terminal', keys: [
      ...(live ? [['Refresh analysis', 'R'], ['Switch project', 'Ctrl / ⌘', 'P']] : []),
      ['Open settings', 'Ctrl', ','], ['Command palette', 'Ctrl', 'Shift', 'P'],
      ['Keyboard shortcuts', '?'], ['Close panel', 'Esc']
    ] }
  ];
  return `${iconSheet}
  <header class="appbar">
    <div class="brand">${mark}<span>difforder</span></div>
    <div class="context" id="liveBar">
      ${live ? `<button id="repoSelect" class="picker repo" aria-haspopup="dialog" aria-controls="projects" aria-expanded="false" title="Switch project (Ctrl+P)">
          <span id="repoIcon">${i('folder')}</span><span id="repoLabel">Choose project</span>${i('down',13)}
        </button>
        <section id="projects" class="menu-panel" role="dialog" aria-label="Projects" hidden>
          <div class="menu-search">${i('search',17)}<input id="projectSearch" autocomplete="off" spellcheck="false" type="search" aria-label="Search projects" placeholder="Search projects…"><kbd>Esc</kbd></div>
          <div id="projectList"></div>
          <div id="projectFooter">
            <button id="addProject">${i('folderPlus')}Add project</button>
            <button id="addByPath">${i('link')}Add by path…</button>
            <button id="manageProjects">${i('settings')}Manage projects</button>
          </div>
        </section>
        <button class="picker ref" id="refSelect" aria-label="Select diff range" disabled>
          ${i('branch',15)}<span id="refLabel">Select range</span>${i('down',13)}
        </button>
        ${tool('refreshLiveBtn','refresh','Refresh analysis (R)')}
        ${tool('openRepo','folderPlus','Add project')}` :
        `<span class="picker repo">${i('folder')}<span id="repoLabel"></span></span>
        <span class="picker ref">${i('branch',15)}<span id="refLabel"></span></span>`}
    </div>
    <div class="right-tools">
      ${tool('paletteBtn','command','Command palette (Ctrl+Shift+P)')}
      ${tool('helpBtn','keys','Keyboard shortcuts (?)')}
      ${tool('themeToggle','sun','Toggle theme')}
      ${tool('settingsBtn','gear','Settings (Ctrl+,)')}
      ${tool('copyMdBtn','clipboard','Copy review as Markdown','<span>Copy Markdown</span>')}
    </div>
  </header>
  <section class="overview" aria-label="Review overview">
    <div id="totals"></div>
    <div class="progress">
      <span id="progressText"></span>
      <progress id="progressBar" max="1" value="0" aria-label="Review progress"></progress>
    </div>
  </section>
  <div class="workspace">
    <div id="scrim"></div>
    <aside id="queue" aria-label="Review queue">
      <div class="sidebar-top">
        <div class="queue-title"><h2>Review queue</h2>
          <button class="picker sort" id="sort" value="topo" aria-label="Sort files" title="Sort files (T)">
            ${i('sort',15)}<span id="sortLabel">Dependency</span>${i('down',12)}
          </button>
          ${tool('closeQueue','close','Close review queue')}
        </div>
        <label class="search">${i('search')}<input type="search" id="searchBox" aria-label="Filter files" placeholder="Filter files…" autocomplete="off" spellcheck="false"><kbd data-key="search">/</kbd></label>
        <div class="filters" id="filters"></div>
      </div>
      <nav id="stepList" aria-label="Changed files"></nav>
    </aside>
    <main>
      <section class="map" id="graphShell" aria-label="Dependency graph">
        <div class="graph-head">
          <button id="toggleGraphBtn" title="Toggle dependency graph (G)" aria-expanded="true">${i('graph',17)}<h2>Dependency graph</h2><span id="graphArrow">${i('up',14)}</span></button>
          <span id="inv"></span>
          <div class="graph-tools">
            <button id="showImpact" title="Include affected files outside the diff">${i('impact')}<span>Impact</span></button>
            <span class="divider"></span>
            ${tool('zoomOut','minus','Zoom out')}
            <button id="fit" title="Reset zoom">100%</button>
            ${tool('zoomIn','plus','Zoom in')}
            ${tool('expand','expand','Expand dependency graph')}
          </div>
        </div>
        <div id="canvas" tabindex="0" aria-label="Scrollable dependency graph"><div id="network"></div></div>
      </section>
      <section id="filePane" aria-label="File review">
        <div id="fileHead">
          ${tool('queueBtn','list','Open review queue')}
          <div id="filename"></div>
          <div class="actions">
            <div class="stepper">${tool('prevBtn','left','Previous file (K)')}<span id="position"></span>${tool('nextBtn','right','Next file (J)')}</div>
            <button id="markBtn" class="primary"></button>
          </div>
        </div>
        <div class="bar">
          <div id="tabs"></div>
          <div class="view-tools">
            <div class="segment">
              ${tool('viewUnified','unified','Unified diff','<span>Unified</span>')}
              ${tool('viewSplit','split','Split diff','<span>Split</span>')}
            </div>
            ${tool('wrap','wrap','Wrap lines (W)')}
            ${tool('focus','expand','Focus mode (F)')}
          </div>
        </div>
        <div id="detailPane" tabindex="0"></div>
      </section>
      <div id="empty" hidden></div>
    </main>
  </div>
  <footer>
    <span class="status"><b></b><span id="liveStatus" role="status">${live ? 'Connecting' : 'Offline report'}</span></span>
    <button id="footerHelp"><kbd data-key="next">J</kbd><kbd data-key="previous">K</kbd> Navigate <kbd data-key="mark">X</kbd> Review <kbd data-key="search">/</kbd> Search <kbd data-key="help">?</kbd> Shortcuts</button>
    <span id="meta"></span>
  </footer>
  <dialog id="palette" aria-label="Command palette">
    <div class="menu-search">${i('command',18)}<input type="search" autocomplete="off" spellcheck="false" role="combobox"
      aria-expanded="true" aria-controls="commandList" aria-label="Search commands" placeholder="Type a command…"><kbd>Esc</kbd></div>
    <div id="commandList" role="listbox" aria-label="Commands"></div>
  </dialog>
  <dialog id="preferences" aria-label="Settings">
    <div class="settings-layout">
      <nav id="settingsNav" aria-label="Settings categories">
        <div class="settings-title">${i('gear',19)}Settings</div>
        <label class="search">${i('search',15)}<input id="settingsSearch" type="search" placeholder="Search settings…" aria-label="Search settings" autocomplete="off"></label>
        <div id="settingsGroups"></div>
      </nav>
      <section class="settings-content">
        <div class="pref-head"><h2 id="prefTitle"></h2><div id="scope"></div>${tool('closeSettings','close','Close settings')}</div>
        <div id="settingsBody"></div>
        <div class="pref-bottom"><span role="status" id="saveStatus">Changes save automatically</span><button id="resetSection">${i('refresh',13)}Reset section</button></div>
      </section>
    </div>
  </dialog>
  <dialog id="modal" aria-labelledby="modalTitle">
    <div class="modal-head"><h2 id="modalTitle"></h2>${tool('closeDialog','close','Close dialog')}</div>
    <div id="modalBody"></div>
  </dialog>
  <template id="shortcuts">${shortcuts.map((group) =>
    `<section class="shortcut-group"><h3>${i(group.icon,15)}${group.name}</h3>${group.keys.map(([title, ...keys]) =>
      `<div class="shortcut"><span>${title}</span>${keys.map((key) => '<kbd>' + key + '</kbd>').join('')}</div>`
    ).join('')}</section>`
  ).join('')}</template>
  <div id="toast" role="status" hidden></div>`;
}
