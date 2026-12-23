export const styles = `
:root {
  color-scheme: dark;
  --bg:#101216; --surface:#14171c; --raised:#1c2027; --hover:#20252d;
  --line:#282d35; --border:#363e4a; --ink:#ecf0f6; --text:#c9cfd9; --muted:#939eae;
  --soft:#818ea2; --accent:#66e3c0; --strong:#69e6bd; --active:#17312e; --active-line:#315e54;
  --green:#65db9e; --red:#ff8794; --orange:#f6bc71; --blue:#79baff; --purple:#ba9dff;
  --add:#123028; --del:#361f28; --hunk:#192331; --dots:#2a3039; --wire:#576576;
  --mono:"Cascadia Code","SFMono-Regular",Consolas,"Liberation Mono",monospace;
  --shadow:0 16px 50px #0005;
}
[data-theme=light] {
  color-scheme: light;
  --bg:#fff; --surface:#f7f9fb; --raised:#f0f3f7; --hover:#e9edf3;
  --line:#dce1e8; --border:#c9d1db; --ink:#171e2b; --text:#323e50; --muted:#576579;
  --soft:#627188; --accent:#06765d; --strong:#67e6bf; --active:#e2f6ee; --active-line:#88cdbb;
  --green:#067543; --red:#b72d42; --orange:#98521c; --blue:#1861ae; --purple:#7340b5;
  --add:#e4f8eb; --del:#ffe9ec; --hunk:#edf4fc; --dots:#dce2eb; --wire:#8b9aae;
  --shadow:0 16px 50px #1f334533;
}
* { box-sizing:border-box; scrollbar-width:thin; scrollbar-color:var(--border) transparent }
[hidden] { display:none!important }
body { background:var(--bg); color:var(--text); font:13px/1.5 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif; margin:0; height:100vh; height:100dvh; display:grid; grid-template-rows:auto auto minmax(0,1fr) auto; overflow:hidden; -webkit-font-smoothing:antialiased }
body { grid-template-columns:minmax(0,1fr) }
body>* { min-width:0 }
::selection { background:#509fea55 }
h2,h3,strong,b { color:var(--ink); font-weight:600; margin:0 }
h2 { font-size:14px; letter-spacing:-.02em }
h3 { font-size:10px; line-height:16px; letter-spacing:.105em; text-transform:uppercase; color:var(--muted) }
button,input,textarea { font:inherit; color:inherit }
button { cursor:pointer }
button { display:inline-flex; align-items:center; justify-content:center; gap:7px; background:none; padding:0; border:0; border-radius:6px; white-space:nowrap; transition:color .13s,background .13s,border-color .13s }
button:hover:not(:disabled) { color:var(--ink); background:var(--hover) }
button:disabled { opacity:.36; cursor:default }
button:focus-visible,.search:focus-within,input:focus-visible,[tabindex]:focus-visible { outline:2px solid var(--accent); outline-offset:-2px }
code,kbd { font-family:var(--mono) }
kbd { font-size:11px; line-height:17px; min-width:18px; text-align:center; padding:0 4px; border-radius:4px; border:1px solid var(--border); color:var(--muted) }
.icon { flex-shrink:0; stroke:currentColor; fill:none; stroke-width:1.75; stroke-linecap:round; stroke-linejoin:round; display:block }
.tool { width:30px; height:30px; flex-shrink:0; color:var(--muted) }
.tool[aria-pressed=true] { color:var(--accent); background:var(--active) }
.primary { background:var(--strong); border:1px solid transparent; color:#0b2922; padding:0 12px; font-size:12px; height:32px; font-weight:650 }
.primary:hover:not(:disabled) { color:#081e18; background:#8cf5d3 }
.primary[aria-pressed=true] { color:var(--accent); background:var(--active); border-color:var(--active-line) }
.primary kbd { border-color:currentColor; opacity:.65; color:inherit; font-size:10px; line-height:15px; min-width:16px }
.pos { color:var(--green) }
.neg { color:var(--red) }
.warning { color:var(--orange) }
.appbar,.brand,.context,.picker,.right-tools,.overview,#totals,#totals>span,.numbers,.progress,.queue-title,.search,.filters,.entry,.graph-head,.graph-tools,#inv span,#fileHead,.actions,.stepper,#filename,.bar,#tabs,.view-tools,.segment,footer,.status,.modal-head,.shortcut { display:flex; align-items:center }
.appbar { height:60px; border-bottom:1px solid var(--line); gap:20px; padding:0 22px; background:var(--surface) }
.brand { gap:9px; color:var(--ink); font-weight:700; letter-spacing:-.055em; font-size:20px; padding-right:22px; border-right:1px solid var(--border); line-height:26px }
.mark { color:var(--accent) }
.context { gap:9px; min-width:0; flex:1 }
.picker { position:relative; gap:9px; font-weight:500; border-radius:6px; min-width:0; height:32px; padding:0 7px }
.picker span,.file-text>*,.node span,#meta,.filepath>* { white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
.picker .icon { color:var(--muted) }
.repo { color:var(--ink); font-weight:600; max-width:30vw }
.ref { color:var(--text); font:12px var(--mono); background:var(--raised); border:1px solid var(--line); height:30px; padding:0 10px }
.ref .icon:first-child { color:var(--accent) }
.right-tools { margin-left:auto; gap:6px; flex-shrink:0 }
.right-tools .icon { width:17px; height:17px }
#copyMdBtn { width:auto; padding:0 11px; background:var(--raised); border:1px solid var(--border); margin-left:7px; color:var(--text); font-size:12px; font-weight:500; height:32px }
#copyMdBtn:hover { background:var(--hover); color:var(--ink) }
#copyMdBtn .icon { width:15px }
.overview { height:46px; padding:0 24px; justify-content:space-between; border-bottom:1px solid var(--line); gap:15px; font-size:12px }
#totals { gap:16px; color:var(--muted) }
#totals>span { gap:7px; white-space:nowrap }
#totals>button { padding:4px 7px; gap:6px }
#totals .danger,.inline-alert { color:var(--red); background:color-mix(in srgb,var(--red) 9%,transparent) }
#totals .danger { font-weight:550; font-size:11.5px; border:1px solid color-mix(in srgb,var(--red) 22%,transparent); padding:3px 8px }
#totals .danger:hover,.inline-alert:hover { background:color-mix(in srgb,var(--red) 15%,transparent); color:var(--red) }
.numbers { font:12px var(--mono); gap:7px }
.mini { display:block; width:48px; height:7px; margin-left:3px; background:linear-gradient(90deg,var(--green) var(--added),var(--red) 0); mask:repeating-linear-gradient(to right,black 0 6px,transparent 6px 8px); border-radius:2px }
#totals .estimate { border-left:1px solid var(--line); padding-left:17px }
.progress { color:var(--muted); white-space:nowrap; font-variant-numeric:tabular-nums; gap:13px }
progress { display:block; appearance:none; height:5px; width:clamp(84px,9vw,150px); border-radius:10px; background:var(--line); border:0; overflow:hidden }
progress::-webkit-progress-bar { background:var(--line) }
progress::-webkit-progress-value { background:var(--accent) }
progress::-moz-progress-bar { background:var(--accent) }
.workspace { display:grid; grid-template-columns:clamp(280px,22vw,344px) minmax(0,1fr); min-height:0 }
aside,main,#filePane,.map { display:flex; flex-direction:column; min-height:0; min-width:0 }
aside { background:var(--surface); border-right:1px solid var(--line) }
.sidebar-top { padding:17px 16px 12px; border-bottom:1px solid var(--line) }
.queue-title { justify-content:space-between; margin-bottom:14px }
.queue-title h2 { font-size:15px }
.sort { color:var(--text); height:28px; gap:5px; font-size:11.5px; padding:0 6px; background:var(--raised); border:1px solid var(--line); border-radius:8px }
.search { color:var(--muted); background:var(--bg); height:34px; border:1px solid var(--border); border-radius:7px; padding:0 9px; gap:8px }
.search input { width:100%; flex:1; min-width:0; font-size:12px; padding:0; border:0; background:none; color:var(--ink); outline:none }
.search input::placeholder { color:var(--soft) }
.filters { justify-content:space-between; margin-top:12px; gap:2px }
.filters button { font-size:11.5px; font-weight:500; gap:5px; height:26px; padding:0 7px; color:var(--muted) }
.filters button[aria-pressed=true] { background:var(--active); color:var(--accent) }
.filters small,#tabs small { font:11px var(--mono); opacity:.86 }
#stepList { padding:0 10px 18px; overflow:auto; flex:1 }
#stepList h3 { display:flex; align-items:center; margin:19px 10px 6px; gap:10px }
#stepList h3:after { content:""; height:1px; background:var(--line); flex:1 }
.entry { height:52px; margin:2px 0; border:1px solid transparent; padding:0 10px 0 5px; border-radius:8px; gap:5px }
.entry:hover { background:var(--hover) }
.entry[data-active=true] { background:var(--active); border-color:var(--active-line) }
.entry button:hover:not(:disabled) { background:none }
.tick { flex-shrink:0; width:26px; height:28px; color:var(--soft); font:11px var(--mono) }
.tick .icon,.entry[data-done=true] .tick span,.entry:hover .tick span { display:none }
.tick[aria-pressed=true] .icon,.entry:hover .tick .icon { display:block; color:var(--accent) }
.entry[data-done=true] .file-text { opacity:.65 }
.entry[data-active=true] .tick,.entry[data-active=true] .file-text strong { color:var(--accent) }
.file { justify-content:flex-start; flex:1; gap:10px; min-width:0; height:100%; text-align:left }
.file-type { display:inline-flex; justify-content:center; align-items:center; width:21px; height:21px; color:var(--blue); background:color-mix(in srgb,currentColor 11%,transparent); border-radius:5px; font:bold 10.5px var(--mono); letter-spacing:-.04em; flex-shrink:0 }
.ext-js,.ext-jsx,.ext-mjs,.ext-cjs,.ext-json,.ext-py { color:var(--orange) }
.ext-lua,.ext-luau,.ext-cs,.ext-php,.ext-css { color:var(--purple) }
.ext-vue,.ext-go,.ext-tsx { color:var(--accent) }
.ext-rs,.ext-swift,.ext-rb,.ext-svelte { color:var(--red) }
.file-text { flex:1; min-width:0; display:grid; gap:2px }
.file-text strong { font-size:12.5px; font-weight:550; line-height:17px }
.file-text small { font:11px/15px var(--mono); color:var(--muted) }
.state { font:600 11px var(--mono); color:var(--orange) }
.status-A { color:var(--green) }
.status-D { color:var(--red) }
.status-R { color:var(--purple) }
.impact-dot { width:5px; height:5px; border-radius:50%; background:var(--orange) }
#scrim,#closeQueue,#queueBtn { display:none }
.map { container:graph / inline-size; height:clamp(208px,29vh,350px); flex-shrink:0; border-bottom:1px solid var(--border); background:var(--bg) }
.graph-head { flex-shrink:0; height:44px; padding:0 20px; gap:16px; background:var(--surface); border-bottom:1px solid var(--line) }
#toggleGraphBtn { min-width:0; color:var(--muted); padding:5px 3px; gap:9px }
#toggleGraphBtn h2 { overflow:hidden; text-overflow:ellipsis }
#graphArrow { display:flex }
#inv span { gap:6px; font-size:11.5px; color:var(--muted) }
#inv b { color:var(--accent); font:600 12px var(--mono) }
@container graph (max-width:660px) { #inv { display:none } }
.graph-tools { margin-left:auto; gap:3px; font-size:11.5px; color:var(--muted) }
.graph-tools .tool { height:26px; width:26px }
.graph-tools #fit { width:44px; height:25px; font:11.5px var(--mono) }
#showImpact { padding:4px 7px }
#showImpact[aria-pressed=true] { color:var(--orange); background:var(--raised) }
.divider { background:var(--border); width:1px; height:15px; margin:0 7px }
.map.closed { height:44px }
.closed #canvas,.closed .graph-tools { display:none }
#canvas { flex:1; overflow:auto; background-image:radial-gradient(var(--dots) .9px,transparent 1px); background-size:17px 17px; background-position:5px 5px }
#network { position:relative; overflow:hidden }
.plot { position:absolute; transform-origin:0 0 }
.plot>svg { position:absolute; width:100%; height:100%; color:var(--wire) }
.flow { fill:none; stroke:var(--wire); stroke-width:1.5; opacity:.68; transition:stroke .15s,opacity .15s }
.flow.traced { stroke:color-mix(in srgb,var(--accent) 62%,var(--wire)); opacity:.88 }
.flow.direct { stroke:var(--accent); stroke-width:1.9 }
.flow.indirect { opacity:.32; stroke-width:1.2 }
.flow.muted { opacity:.13 }
.flow.reverse { stroke:var(--red) }
.flow.external { stroke:var(--orange); stroke-dasharray:4 5 }
.node { position:absolute; height:34px; justify-content:flex-start; padding:0 10px; border:1px solid var(--border); background:var(--raised); box-shadow:0 2px 5px #0001; color:var(--ink); font:11.5px var(--mono); gap:7px; border-radius:7px }
.node i { width:7px; height:7px; flex-shrink:0; background:var(--color,var(--accent)); border-radius:50% }
.node b { color:var(--red); margin-left:auto }
.layer-types,.layer-test { --color:var(--purple) }
.layer-service { --color:var(--blue) }
.layer-ui,.layer-config { --color:var(--orange) }
.layer-outside { --color:var(--orange); border-style:dashed }
.node.muted { color:var(--muted); background:var(--surface) }
.node[aria-current=true],.node:hover:not(:disabled) { color:var(--accent); background:var(--active); border-color:var(--accent); box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 10%,transparent),0 4px 20px #36cca01a }
.node[aria-current=true] i { background:var(--accent) }
.expanded .map { height:100% }
.expanded #filePane,.focused aside,.focused .map { display:none }
.focused .workspace { grid-template-columns:minmax(0,1fr) }

#filePane { flex:1 }
#fileHead { min-height:59px; flex-shrink:0; padding:0 22px; justify-content:space-between; gap:14px }
#filename { min-width:0; gap:9px }
.filepath { display:flex; min-width:0; font:14px var(--mono) }
.filepath span { color:var(--muted); min-width:0 }
.filepath strong { flex-shrink:0; max-width:100% }
.actions,.view-tools { gap:12px; margin-left:auto }
.stepper { color:var(--muted); font:12px var(--mono); white-space:nowrap; gap:3px }
.bar { border-bottom:1px solid var(--line); padding:0 22px; height:42px; flex-shrink:0; gap:10px }
#tabs { gap:21px; height:100% }
#tabs button { height:100%; border-bottom:2px solid transparent; border-radius:0; color:var(--muted); font-size:12.5px; font-weight:500 }
#tabs button:hover { background:none; color:var(--ink) }
#tabs [aria-pressed=true] { border-bottom-color:var(--accent); color:var(--accent) }
#tabs small { background:var(--raised); border-radius:4px; padding:2px 5px; font-size:10px }
.view-tools { gap:5px; padding-bottom:6px }
.segment { border:1px solid var(--line); border-radius:7px; padding:2px; gap:2px; margin-right:5px; background:var(--surface) }
.segment .tool { padding:0 9px; width:auto; font-size:11.5px; height:23px; border-radius:5px }
.segment .tool[aria-pressed=true] { background:var(--border); color:var(--ink) }
.segment .icon { width:14px; height:14px }
.context-tab .segment,.context-tab #wrap { display:none }
#detailPane { min-height:0; flex:1; overflow:auto; padding-bottom:12px }
.diff { border-collapse:collapse; width:100%; color:var(--text); font:13px/23px var(--mono); tab-size:2; font-variant-ligatures:none }
.diff td { padding:0; vertical-align:top }
.diff .line { text-align:right; min-width:42px; width:42px; user-select:none; color:var(--soft); font:12px/23px var(--mono); padding:0 10px 0 6px }
.diff .code { position:relative; padding:0 18px 0 33px; white-space:pre }
.diff .code:before { content:attr(data-sign); position:absolute; left:10px; color:var(--green); user-select:none }
.diff .del:before { color:var(--red) }
.diff .hunk td,.diff .note td { background:var(--hunk); font-size:12px; padding:3px 16px 3px 94px; color:var(--blue); white-space:pre-wrap; overflow-wrap:anywhere }
.diff .note td { color:var(--muted); padding-left:12px }
.diff .add,.unified-add .line,.line:has(+td.add) { background:var(--add) }
.diff .del,.unified-del .line,.line:has(+td.del) { background:var(--del) }
.unified-add .line:nth-child(2) { color:var(--green) }
.unified-del .line:first-child { color:var(--red) }
.diff tr:hover { background:var(--surface) }
.split td:nth-child(3) { border-left:1px solid var(--border) }
.split .code,.split .gap:not(.line) { width:50% }
.gap { background:var(--surface) }
.wrapped .diff { table-layout:fixed }
.diff .gutter { width:42px }
.wrapped .diff .code { white-space:pre-wrap; overflow-wrap:anywhere }
.wrapped .split .code { width:auto }
.syn-key { color:var(--purple) }
.syn-string { color:var(--green) }
.syn-number,.syn-func { color:var(--orange) }
.syn-type { color:var(--blue) }
.syn-comment { color:var(--muted); font-style:italic }
.inline-alert { padding:9px 20px; border-radius:0; width:100%; white-space:normal; text-align:left; font-size:12px; justify-content:flex-start }
.info { padding:18px 24px; color:var(--muted) }
.info h3,#modalBody>h3 { margin:20px 0 9px }
.info p,.issue p,.info code { overflow-wrap:anywhere }
.info>p:first-child { margin-top:0 }
.related { display:grid; grid-template-columns:1fr 1fr; gap:20px }
.related>div { min-width:0 }
.jump,.outside>div,.reference { display:flex; align-items:center; justify-content:flex-start; width:100%; gap:10px; padding:8px; border-radius:9px; color:var(--text); text-align:left }
.jump .icon { margin-left:auto; flex-shrink:0; color:var(--muted) }
.jump:hover .icon { color:var(--accent) }
.outside>div>small { color:var(--blue); font-size:11px; background:color-mix(in srgb,var(--blue) 10%,transparent); border-radius:5px; padding:2px 6px }
.symbols { display:flex; gap:5px; flex-wrap:wrap }
.symbols code { color:var(--blue); background:var(--raised); border-radius:4px; padding:4px 7px }
.outside p { display:flex; align-items:center; flex-wrap:wrap; gap:5px; color:var(--muted); margin:0 8px 5px 39px; font-size:12px }
.outside p button { color:var(--accent); background:var(--active); border-radius:5px; font:11px/18px var(--mono); padding:1px 6px; max-width:100%; white-space:normal; overflow-wrap:anywhere }
.issue,.outside { padding:6px 0 }
.issue+.issue,.outside+.outside { border-top:1px solid var(--line) }
.issue h3 { margin:14px 8px 4px }
.reference code { font-size:11.5px; color:var(--red); background:var(--del); padding:2px 6px; border-radius:5px; max-width:42%; overflow-wrap:anywhere }
.issue p { margin:7px 0; color:var(--text) }
.issue p code { font-size:12px; color:var(--muted) }
.severity,.clear-risk { display:inline-flex; align-items:center; gap:7px; font-weight:550 }
.severity { text-transform:uppercase; font-size:11px; letter-spacing:.055em }
.clear-risk { color:var(--green) }
footer { border-top:1px solid var(--line); height:32px; font-size:11.5px; color:var(--muted); padding:0 18px; gap:25px; background:var(--surface) }
#footerHelp { gap:5px; font-size:11px; margin-right:auto }
#footerHelp kbd { font-size:10px; min-width:14px; padding:0 3px; line-height:15px }
#footerHelp kbd:nth-child(n+3) { margin-left:8px }
.status { gap:7px; white-space:nowrap }
.status b { background:var(--accent); width:6px; height:6px; border-radius:50% }
#meta { font:11px var(--mono); direction:rtl; text-align:left; unicode-bidi:plaintext }
#empty,.blank { color:var(--muted); display:flex; flex-direction:column; gap:16px; align-items:center; justify-content:center; padding:24px; text-align:center; flex:1; overflow-wrap:anywhere }
.busy #empty .icon,.busy #refreshLiveBtn .icon { animation:spin 1s linear infinite }
@keyframes spin { to { transform:rotate(360deg) } }
dialog { border:1px solid var(--border); border-radius:14px; width:min(480px,94vw); padding:0; color:var(--text); background:var(--surface); box-shadow:var(--shadow) }
dialog::backdrop { background:#080b1088; backdrop-filter:blur(5px) }
.modal-head { justify-content:space-between; border-bottom:1px solid var(--line); padding:12px 18px }
.modal-head h2 { font-size:16px }
#modalBody { padding:12px 20px 20px; max-height:72vh; overflow:auto }
.shortcut-group h3 { display:flex; gap:8px; align-items:center; margin:4px 8px 5px }
.shortcut-group h3 .icon { color:var(--accent) }
.shortcut-group+.shortcut-group { border-top:1px solid var(--line); padding-top:10px; margin-top:8px }
.shortcut { gap:5px; padding:5px 8px; border-radius:7px }
.shortcut:hover { background:var(--hover) }
.shortcut span { margin-right:auto }
.shortcut kbd { padding:0 6px; min-width:22px; line-height:20px; background:var(--raised); color:var(--text); border-bottom-width:2px; border-radius:6px }
dialog input,dialog textarea { width:100%; margin-top:10px; border:1px solid var(--border); border-radius:7px; padding:9px; background:var(--bg); font:12px var(--mono) }
dialog textarea { height:200px }
dialog p { color:var(--muted); margin:10px 0 16px }
#toast { position:fixed; bottom:52px; left:50%; z-index:45; transform:translateX(-50%); padding:9px 16px; background:var(--raised); box-shadow:var(--shadow); border:1px solid var(--border); color:var(--ink); border-radius:8px }
@media(max-width:1100px) {
  .right-tools button span,.segment button span,.mini,.stepper span,#tabs .icon { display:none }
  #fileHead,.bar,.graph-head { padding:0 14px }
  #tabs { gap:14px }
  #fileHead,.actions { gap:6px }
  .segment .tool { padding:0 6px }
  .filepath { font-size:12px }
}
@media(max-width:820px) {
  .workspace { grid-template-columns:minmax(0,1fr) }
  aside { display:none; position:fixed; z-index:22; inset:0 auto 0 0; width:min(340px,96vw) }
  #queueBtn,#closeQueue,.queue-open aside { display:flex }
  .queue-open #scrim { display:block; position:fixed; z-index:21; inset:0; background:#060a1088 }
  .queue-open .sort { margin-left:auto }
  .appbar { gap:10px; padding:0 12px; height:52px }
  .brand { padding-right:12px; font-size:17px }
  .overview { padding:0 12px; height:40px }
  #totals { gap:9px }
  #totals .estimate,.progress progress,#footerHelp,#copyMdBtn span { display:none }
  #meta { margin-left:auto }
  .context { gap:2px }
  .ref { font-size:11px }
  .right-tools { gap:1px }
  .map { height:202px }
}
@media(max-width:620px) {
  .split { min-width:580px }
  .appbar { height:auto; padding:8px 10px; flex-wrap:wrap; gap:6px }
  .brand { border:0; gap:6px }
  .context { order:3; flex-basis:100% }
  .repo { max-width:36vw; font-size:12px }
  .ref { padding:0 6px; height:28px }
  .picker { gap:4px }
  .overview { overflow-x:auto; gap:18px; font-size:11px }
  #totals>button { font-size:11px }
  #totals>span,#totals { gap:6px }
  .progress { font-size:11px }
  .graph-head { height:39px; padding:0 10px; gap:7px }
  .graph-head h2 { font-size:12px }
  .graph-tools .divider,#showImpact span,#filename .numbers,#filename .tool,.primary kbd,.filepath span,.primary .icon,#tabs small { display:none }
  #fileHead,.bar { padding:0 8px; gap:3px }
  #fileHead { min-height:48px }
  #filename { gap:5px; flex:1 }
  #markBtn { font-size:11px; padding:0 7px; height:28px }
  #tabs { gap:11px }
  #tabs button { font-size:11px }
  .view-tools,.actions { gap:0 }
  .segment { margin:0 }
  .tool { width:26px }
  .diff,.diff .line { font-size:11.5px; line-height:21px }
  .diff .line,.diff .gutter { min-width:26px; width:26px; padding:0 4px }
  .diff .code { padding:0 6px 0 20px }
  .diff .code:before { left:5px }
  .diff .hunk td { padding-left:58px }
  .related { grid-template-columns:1fr }
  .map { height:178px }
  #stepList .file-text strong { font-size:14px }
  footer { padding:0 10px }
}
@media(max-width:380px) {
  #toggleGraphBtn { gap:4px }
  #toggleGraphBtn>.icon { display:none }
  .graph-tools { gap:1px }
  #tabs { gap:8px }
  #tabs button { font-size:10.5px }
  .segment .tool { padding:0 4px }
  #markBtn span { display:none }
  #markBtn .icon { display:block }
  .graph-head { padding:0 6px }
}
@media(max-height:650px) { .map { height:155px } }
@media(prefers-reduced-motion:reduce) { :root:not([data-motion]) * { transition:none!important; animation:none!important } }
`;
