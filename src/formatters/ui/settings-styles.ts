export const settingsStyles = `
#settingsBtn .icon { transition:transform .24s }
#settingsBtn:hover .icon { transform:rotate(38deg) }
#settingsBtn.update-ready { box-shadow:inset 0 0 0 1px var(--accent) }
#preferences { width:min(892px,96vw); height:min(700px,92dvh); max-width:96vw; max-height:96dvh; border-radius:18px; overflow:hidden; font-size:var(--size) }
#preferences::backdrop,#palette::backdrop { background:rgb(3 7 13 / 56%); backdrop-filter:blur(7px) }
.settings-layout { display:grid; grid-template-columns:222px minmax(0,1fr); height:100%; color:var(--text) }
#settingsNav { padding:22px 13px 16px; border-right:1px solid var(--line); background:var(--bg); min-height:0; display:flex; flex-direction:column }
.settings-title { padding:0 10px; display:flex; align-items:center; gap:10px; font-size:1.32em; color:var(--ink); font-weight:630; letter-spacing:-.04em }
.settings-title .icon { color:var(--accent) }
#settingsNav .search { margin:19px 3px 3px; background:var(--surface); border-radius:8px; flex:none }
#settingsSearch,#preferences .menu-search input { margin:0; color:var(--ink); width:auto; font:inherit; font-size:.94em; padding:0; outline:none }
#settingsGroups { overflow:auto; min-height:0; padding-bottom:8px }
#settingsGroups h3 { margin:22px 11px 7px; font-size:.77em; color:var(--soft) }
#settingsGroups button { justify-content:flex-start; width:100%; height:35px; padding:0 11px; gap:11px; border-radius:8px; margin:1px 0; font-weight:490 }
#settingsGroups .icon { color:var(--muted) }
#settingsGroups [aria-current=true] { color:var(--accent); background:var(--active); font-weight:600 }
#settingsGroups [aria-current=true] .icon { color:inherit }
.settings-content { display:flex; min-width:0; min-height:0; flex-direction:column }
.pref-head,.pref-bottom,.pref-row,.pref-actions,.stepper-input,.accents,.pills { display:flex; align-items:center; gap:10px }
.pref-head { padding:0 21px 0 29px; height:70px; flex:none; border-bottom:1px solid var(--line) }
.pref-head h2 { flex:1; font-size:1.38em; letter-spacing:-.035em }
#settingsBody { flex:1; padding:14px 30px 32px; overflow:auto; overscroll-behavior:contain; scrollbar-gutter:stable }
#settingsBody h3 { color:var(--muted); margin:25px 0 6px; font-size:.79em; letter-spacing:.09em }
#settingsBody h3:first-child { margin-top:6px }
.pref-row { min-height:55px; padding:10px 0; flex-wrap:wrap }
.pref-row+.pref-row { border-top:1px solid var(--line) }
.pref-row:has(.pref-select[aria-expanded=true]) { animation:none!important }
#preferences[open]:has(.pref-select[aria-expanded=true]) { animation:none }
.pref-row[inert] { opacity:.55 }
.pref-name { margin-right:auto; flex:1; color:var(--ink); font-weight:510; min-width:115px }
.pref-name small,.pref-note { display:block; font-size:.92em; font-weight:400; margin-top:4px; color:var(--muted); max-width:372px; overflow-wrap:anywhere }
.pref-undo { width:24px; height:24px; color:var(--muted) }
.pref-undo:hover { color:var(--accent) }
.pref-action,.pref-select,.stepper-input,.pills { border:1px solid var(--border); border-radius:8px; background:var(--bg); font-size:.94em; min-height:32px }
.pref-action,.pref-select { padding:0 10px; font-weight:500 }
.pref-select { min-width:170px; justify-content:space-between; gap:10px }
.pref-select .icon,.record-key .icon { color:var(--muted) }
#preferences .menu-panel { width:min(228px,90vw); box-shadow:var(--shadow); z-index:70 }
#preferences .menu-heading { margin-block:1px }
#settingsBody .pref-row .menu-heading { margin:0 4px }
#preferences .choice { font-size:.95em }
#preferences .choice-tick { margin-left:auto }
.pref-toggle { border-radius:14px; width:36px; height:21px; background:var(--border); justify-content:flex-start; padding:3px }
.pref-toggle span { background:var(--ink); width:15px; height:15px; border-radius:50%; transition:transform .16s }
.pref-toggle[aria-checked=true] { background:var(--accent) }
.pref-toggle[aria-checked=true] span { background:var(--bg); transform:translateX(15px) }
#preferences .pref-toggle:hover { background:var(--wire) }
#preferences .pref-toggle[aria-checked=true]:hover { background:var(--accent); filter:brightness(1.12) }
.pills { gap:1px; padding:3px; border-color:var(--line); min-height:0 }
.pills button { padding:4px 11px; font-size:.97em; font-weight:500; color:var(--muted); border-radius:5px }
.pills button[aria-pressed=true] { background:var(--hover); color:var(--ink); box-shadow:0 1px 3px #0002,0 0 0 1px var(--border) }
.pref-bottom { min-height:49px; padding:7px 28px; justify-content:space-between; border-top:1px solid var(--line); font-size:.89em; color:var(--muted) }
#saveStatus { display:flex; gap:7px; align-items:center }
#saveStatus::before { content:''; flex:none; background:var(--accent); width:6px; height:6px; border-radius:50% }
#resetSection,.record-key { padding:4px 6px }
.record-key[aria-pressed=true] { color:var(--accent); background:var(--active) }
.theme-row { padding:4px 0 17px; gap:12px }
.themes { flex-basis:100%; display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:12px }
#preferences .theme-option { display:grid; justify-content:stretch; gap:7px; padding:3px; font-size:.88em; font-weight:500; color:var(--muted); background:none }
.mini-theme { position:relative; display:block; aspect-ratio:1.32; overflow:hidden; background:var(--mini,#101216); border-radius:8px; box-shadow:0 0 0 1px var(--border) }
.mini-theme:before { content:""; position:absolute; inset:0 70% 0 0; background:var(--bar,#20252e); border-right:1px solid #8896b022 }
.mini-theme:after { content:""; position:absolute; left:6%; top:22%; width:17%; height:5%; background:var(--sample); border-radius:4px; box-shadow:0 9px #8691ab55,0 18px #8691ab55 }
.mini-theme b { display:block; position:absolute; left:40%; width:38%; height:5%; top:22%; border-radius:4px; background:var(--sample) }
.mini-theme b:nth-child(2) { left:48%; top:36%; width:40%; background:#8691abab }
.mini-theme b:nth-child(3) { left:48%; top:50%; width:29%; background:#bc91f7 }
.mini-theme b:nth-child(4) { top:64%; width:46%; background:#8691ab88 }
.mini-theme b:nth-child(5) { top:78%; width:22%; background:var(--sample) }
.mini-theme em { position:absolute; right:4px; bottom:4px; border-radius:50%; background:var(--accent); color:var(--bg); padding:2px }
.mini-theme .icon { stroke-width:2.6 }
[data-sample=light] { --mini:#fff; --bar:#e2e7ee; --sample:var(--dark-swatch) }
[data-sample=midnight] { --mini:#0d172a; --bar:#1c3154 }
[data-sample=graphite] { --mini:#222; --bar:#333 }
[data-sample=oled] { --mini:black; --bar:#121212 }
[data-sample=system] { --mini:linear-gradient(110deg,#111722 52%,#eef2f9 53%) }
.theme-option:hover .mini-theme { box-shadow:0 0 0 2px var(--muted) }
#preferences .theme-option[aria-pressed=true] { color:var(--accent) }
.theme-option[aria-pressed=true] .mini-theme { box-shadow:0 0 0 2px var(--surface),0 0 0 4px var(--accent) }
.accents { gap:12px; padding:4px }
#preferences .swatch { width:22px; height:22px; border-radius:50%; background:var(--sample); color:#101417 }
.swatch[aria-pressed=true] { box-shadow:0 0 0 2px var(--surface),0 0 0 4px var(--sample) }
.swatch:hover { transform:scale(1.12) }
.swatch .icon { stroke-width:2.75 }
.stepper-input { gap:2px; padding:2px }
.stepper-input button { width:26px; height:26px; color:var(--muted) }
#preferences .stepper-input input { width:55px; height:24px; text-align:center; padding:0; border:0; margin:0; font:12px var(--mono); color:var(--ink); appearance:textfield }
.stepper-input input::-webkit-inner-spin-button { appearance:none }
.pref-actions { flex-wrap:wrap; margin:11px 0 }
.about { padding:32px 16px; text-align:center }
.about .icon { color:var(--accent); margin:0 auto 10px }
.about h2 { font-size:24px }
.code-sample,#serviceOutput,#release pre { background:var(--bg); padding:10px 0; border:1px solid var(--line); border-radius:10px; overflow:auto; margin:12px 0 }
#serviceOutput,#release pre { padding:14px; white-space:pre-wrap; overflow-wrap:anywhere; font:12px/1.6 var(--mono) }
.code-sample>div { display:flex; align-items:center; gap:8px; font-size:12px; padding:0 14px 8px; color:var(--muted) }
.code-sample>div span { margin-left:auto }
.code-sample pre { margin:0; padding:0 14px; min-width:max-content }
.code-sample pre.add { background:var(--add); color:var(--green) }
.code-sample pre.del { background:var(--del); color:var(--red) }
#palette { width:min(530px,92vw); padding:7px; margin:14vh auto auto }
#palette .menu-search input { margin:0; font:14px var(--ui); padding:0 }
#commandList { margin-top:5px; overflow:auto; max-height:52dvh }
#commandList button { width:100%; justify-content:flex-start; padding:9px 11px; gap:10px; border-radius:8px }
#commandList .icon { color:var(--muted) }
#commandList kbd { margin-left:auto }
#commandList [aria-selected=true] { background:var(--active); color:var(--accent) }
@media(max-width:850px) { .themes { grid-template-columns:repeat(3,minmax(0,1fr)) } .mini-theme { aspect-ratio:1.9 } }
@media(max-width:710px) {
  .settings-layout { grid-template-columns:minmax(0,1fr); grid-template-rows:auto minmax(0,1fr) }
  #settingsNav { min-width:0; padding:10px 12px 6px; border-right:0; border-bottom:1px solid var(--line) }
  .settings-title,#settingsGroups h3 { display:none }
  #settingsNav .search { margin:0 38px 6px 0 }
  #settingsGroups { display:flex; overflow:auto; gap:4px; padding:0 }
  #settingsGroups button { width:auto; height:32px; font-size:12px; padding:0 9px; gap:6px }
  #closeSettings { position:absolute; right:8px; top:12px }
  .pref-head { height:49px; padding:0 13px }
  .pref-head h2 { font-size:15px }
  #settingsBody { padding:9px 14px 24px }
  .pref-row { min-height:48px; gap:7px }
  .pref-select { min-width:137px }
  .pref-name { min-width:85px }
  .pills button { padding:4px 6px; font-size:11.5px }
  .pref-bottom { padding:8px 12px }
  .accents { gap:10px; flex-wrap:wrap }
  .themes { gap:9px; min-width:0 }
  #settingsBody .stepper-input { margin-left:auto }
  #settingsBody .pills,#settingsBody .accents { margin-left:auto; max-width:100%; flex-wrap:wrap }
  .pref-head .pills button { font-size:11px }
  #preferences .pref-bottom { font-size:11px }
  .theme-option { min-width:0 }
  #settingsGroups button { flex:none }
}
`;
