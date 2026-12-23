export const menuStyles = `
.menu-panel {
  position:fixed; z-index:50; display:flex; flex-direction:column; padding:6px; overflow:hidden;
  border-radius:15px; border:1px solid var(--border); background:color-mix(in srgb,var(--surface) 84%,var(--raised));
  box-shadow:0 0 0 1px #0001,var(--shadow); animation:menu-in .13s ease-out; transform-origin:top left
}
@keyframes menu-in { from { opacity:0; transform:translateY(-4px) scale(.99) } }
.picker[aria-expanded=true] { color:var(--ink); background:var(--hover); box-shadow:0 0 0 1px var(--border) }
.picker[aria-expanded=true]>.icon:last-child { transform:rotate(180deg); color:var(--accent) }
.picker>.icon:last-child { transition:transform .13s }
.menu-search,.menu-heading { flex:none; display:flex; align-items:center; gap:10px; padding:7px 8px 11px; margin:0 4px; color:var(--muted) }
.menu-search { border-bottom:1px solid var(--line) }
.menu-search input { flex:1; min-width:0; background:none; color:var(--ink); height:23px; outline:none; border:0; font:inherit }
.menu-search input::placeholder { color:var(--muted) }
.menu-search:focus-within>.icon { color:var(--accent) }
.menu-heading { justify-content:space-between; padding:5px 5px 7px }
.menu-heading kbd { font-weight:500; letter-spacing:0 }
#sortMenu { width:min(248px,calc(100vw - 16px)); transform-origin:top right }
#refSelectMenu { width:min(424px,calc(100vw - 16px)) }
.choices { overflow:auto; overscroll-behavior:contain; min-height:0; max-height:460px; padding:2px 0; outline:none }
.choices h3 { display:flex; align-items:center; padding:11px 10px 5px; gap:8px; letter-spacing:.09em }
.choices h3:not(:first-child) { margin-top:5px; border-top:1px solid var(--line); padding-top:10px }
.choice { display:flex; align-items:center; gap:10px; padding:7px 10px; min-height:34px; margin:1px 0; border-radius:9px; cursor:pointer; user-select:none }
.choice>.icon,.choice-hint { color:var(--muted) }
.choice-text { display:grid; flex:1; min-width:0; gap:1px; text-align:left; font-weight:500 }
.choice-text>*,.choice-hint,#branchList span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
.choice-text small { font-weight:400; font-size:11.5px; color:var(--muted) }
.choice-hint { font:11px/17px var(--mono); max-width:42% }
.choice-tick { width:16px; flex:none; color:var(--accent) }
.commit-hash { color:var(--blue); background:color-mix(in srgb,var(--blue) 10%,transparent); font:11px/19px var(--mono); border-radius:5px; padding:0 6px }
.commit-hash+.choice-text { font-weight:400; font-size:12.5px }
.choice.highlight { background:var(--hover); color:var(--ink) }
.choice[aria-selected=true] { background:var(--active); color:var(--ink) }
.choice[aria-selected=true]>.icon,.choice[aria-selected=true] .choice-hint { color:var(--accent) }
.choice-menu:has(:focus-visible) .choice.highlight { box-shadow:inset 0 0 0 1px var(--active-line) }
#sortOptions .choice { padding:9px 10px; gap:11px }
#sortOptions .choice>.icon { width:18px; height:18px }
#sortOptions .choice-text>span { color:var(--ink); font-size:13px; font-weight:600 }
.menu-footer { flex:none; border-top:1px solid var(--line); padding-top:5px; margin:3px 3px 0 }
.menu-footer button { width:100%; height:35px; justify-content:flex-start; padding:0 8px; gap:10px; font-weight:500 }
.menu-footer button>.icon:first-child { color:var(--accent) }
.menu-footer button>.icon:last-child { margin-left:auto; color:var(--muted) }
.no-choices { text-align:center; padding:23px 0; color:var(--muted) }
#branchSuggestions { margin:12px 0 17px; border-top:1px solid var(--line); padding-top:12px }
#branchList { max-height:min(26vh,184px); overflow:auto; overscroll-behavior:contain; margin:6px -5px 0 }
#branchList button { width:100%; height:35px; justify-content:flex-start; padding:0 8px; gap:9px; font:12px var(--mono) }
#branchList button>.icon:first-child { color:var(--accent) }
#branchList code,#branchList button>.icon:last-child { color:var(--muted) }
#branchList code { margin-left:-8px }
#branchList button>.icon:last-child { margin-left:auto }
@media(max-width:420px) {
  .menu-search { margin:0 2px; gap:7px }
  .menu-search kbd { display:none }
  .choice-hint { max-width:38%; font-size:10px }
  .choice { min-height:39px; gap:8px; padding:6px 8px }
}
@media(max-height:420px) {
  .choices { max-height:none }
  .menu-search { padding-block:4px 7px }
  .menu-footer button { height:30px }
}
`;
