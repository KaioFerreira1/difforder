export const projectStyles = `
#projects { position:fixed; z-index:50; width:min(358px,calc(100vw - 16px)); border-radius:15px;
  background:color-mix(in srgb,var(--surface) 84%,var(--raised)); border:1px solid var(--border);
  padding:6px; display:flex; flex-direction:column; box-shadow:0 0 0 1px #0001,var(--shadow);
  animation:project-in .13s ease-out; transform-origin:top left; overflow:hidden }
@keyframes project-in { from { opacity:0; transform:translateY(-4px) scale(.99) } }
#repoSelect[aria-expanded=true] { background:var(--hover); box-shadow:0 0 0 1px var(--border) }
#repoSelect[aria-expanded=true]>.icon { transform:rotate(180deg) }
#repoIcon { flex:none; color:var(--accent) }
#repoIcon .icon,.project-icon .icon { color:inherit }
#repoIcon .project-icon { background:transparent; height:18px; width:18px }
.project-search { display:flex; align-items:center; gap:10px; border-bottom:1px solid var(--line); padding:7px 8px 11px; margin:0 4px; color:var(--muted) }
.project-search input { flex:1; min-width:0; background:none; color:var(--ink); height:23px; outline:none; border:0 }
.project-search input::placeholder { color:var(--muted) }
.project-search:focus-within>.icon { color:var(--accent) }
#projects h3 { display:flex; align-items:center; padding:13px 10px 6px; gap:7px; letter-spacing:.09em; font-size:10px }
#projects h3 span { font-size:11px; letter-spacing:0; font-weight:400; color:var(--soft); margin-left:auto }
#projectList { overflow:auto; overscroll-behavior:contain; max-height:415px; min-height:0; padding:1px 0 4px }
.project-row { display:flex; align-items:center; border-radius:9px; gap:5px; padding:0 6px 0 0; margin:2px 0; transition:background .12s }
.project-row:has([aria-current=true]) { background:var(--active) }
.project-row:hover,.project-row:focus-within { background:var(--hover) }
.project-row.drop-target { box-shadow:inset 0 2px var(--accent) }
.project-open { justify-content:flex-start; flex:1; min-width:0; padding:8px 4px 8px 10px; text-align:left; gap:11px }
#projects .project-open:hover { background:none }
.project-open>.icon { color:var(--accent) }
[data-color=accent] { --swatch:var(--accent) }
[data-color=blue] { --swatch:var(--blue) }
[data-color=green] { --swatch:var(--green) }
[data-color=orange] { --swatch:var(--orange) }
[data-color=red] { --swatch:var(--red) }
[data-color=purple] { --swatch:var(--purple) }
[data-color=muted] { --swatch:var(--muted) }
.project-icon { display:grid; place-items:center; width:31px; height:31px; flex-shrink:0; border-radius:8px; color:var(--swatch); background:color-mix(in srgb,var(--swatch) 12%,transparent) }
.project-name { flex:1; min-width:0; display:grid; gap:1px }
.project-name strong,.project-name small span,.project-back strong,#scanResults strong { overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.project-name strong { font-size:13px; line-height:18px; letter-spacing:-.012em }
.project-name small { display:flex; align-items:center; gap:4px; font:11px/16px var(--mono); color:var(--muted); overflow:hidden }
.project-name .pending { font:11px/16px system-ui; flex-shrink:0 }
.pending:before { content:"·"; padding:0 5px 0 1px }
.project-state { display:flex; align-items:center }
.change-count { padding:1px 6px; color:var(--orange); background:color-mix(in srgb,var(--orange) 10%,transparent); font:11px/16px var(--mono); border-radius:5px }
.clean-tree { color:var(--green); display:flex }
.project-more { height:26px; width:26px; color:var(--soft) }
.project-more .icon { stroke-width:3.4 }
#projects .project-more:hover { background:var(--border) }
#projectFooter { display:grid; border-top:1px solid var(--line); gap:1px; padding-top:5px; margin:0 3px }
#projectFooter button,.project-actions button,.project-close { width:100%; height:34px; padding:0 10px; gap:10px; justify-content:flex-start; font-weight:500 }
#addProject .icon { color:var(--accent) }
#manageProjects,.project-close { color:var(--muted) }
.project-actions .project-back { height:45px; margin-bottom:4px }
.project-actions hr { height:1px; background:var(--line); border:0; margin:5px 7px }
.project-blank,.project-welcome { padding:24px 12px; color:var(--muted); text-align:center }
.project-blank strong { display:block }
.project-blank>.icon,.project-welcome>.icon { margin:0 auto 12px; color:var(--accent) }
.project-welcome h2 { font-size:20px }
.project-welcome p { margin:5px 0 20px }
.project-welcome .secondary { margin-left:7px }
.secondary,.danger-button { height:32px; padding:0 11px; color:var(--text); border:1px solid var(--border); font-weight:500; font-size:12px }
.danger-button { color:var(--red); background:var(--del); border-color:transparent }
.project-form-actions,.swatches { display:flex; gap:7px; flex-wrap:wrap }
.swatches button { width:32px; height:32px; border:1px solid var(--line); color:var(--swatch); border-radius:8px }
.swatches button[aria-pressed=true] { border-color:var(--swatch); background:color-mix(in srgb,var(--swatch) 10%,transparent) }
.swatches b { width:15px; height:15px; border-radius:50%; background:var(--swatch) }
.project-path,#projectError { overflow-wrap:anywhere }
#projectError:not(:empty) { margin-top:10px; color:var(--red) }
.folder-input { position:relative }
#scanRootInput { padding-right:40px }
#browseProject { position:absolute; right:5px; bottom:3px; color:var(--accent) }
#scanResults:not(:empty) { margin-top:16px; border-top:1px solid var(--line); padding-top:6px; overflow:auto; max-height:32vh }
#scanResults button { height:38px; width:100%; justify-content:flex-start; padding:0 8px; gap:8px }
#scanResults small { margin-left:auto; color:var(--muted); overflow:hidden; text-overflow:ellipsis }
`;
