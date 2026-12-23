export const themes = `
[data-theme=midnight] {
  --bg:#0b1220; --surface:#101a2c; --raised:#18253c; --hover:#203151; --line:#20304a; --border:#354765;
  --muted:#a0afc8; --ink:#f2f6ff; --text:#cfdaec; --soft:#8d9fbb; --hunk:#182843; --dots:#24334e; --wire:#5a7197
}
[data-theme=graphite] {
  --bg:#191919; --surface:#202020; --raised:#282828; --hover:#323232; --line:#353535; --border:#484848;
  --muted:#aaa; --ink:#f5f5f5; --text:#d3d3d3; --soft:#9e9e9e; --hunk:#272a2e; --dots:#353535; --wire:#777
}
[data-theme=oled] { --bg:#000; --surface:#070707; --raised:#131313; --hover:#191919; --line:#222; --border:#383838; --ink:#fff; --dots:#181818; --hunk:#101722 }
[data-accent=mint] { --sample:#66e3c0; --dark-swatch:#06765d }
[data-accent=blue] { --sample:#79baff; --dark-swatch:#175cbb }
[data-accent=violet] { --sample:#b8a0ff; --dark-swatch:#6b42bf }
[data-accent=amber] { --sample:#ffc365; --dark-swatch:#925100 }
[data-accent=rose] { --sample:#ff8daa; --dark-swatch:#b22453 }
[data-accent=cyan] { --sample:#4edbf1; --dark-swatch:#006d82 }
[data-accent=neutral] { --sample:#ced6e0; --dark-swatch:#3e4b60 }
:root { --accent:var(--sample); --strong:var(--sample); --active:color-mix(in srgb,var(--accent) 13%,var(--surface)); --active-line:color-mix(in srgb,var(--accent) 40%,var(--surface)) }
:root[data-theme=light] { --accent:var(--dark-swatch) }
.primary:hover:not(:disabled) { background:color-mix(in srgb,var(--strong) 77%,white) }
:root[data-high-contrast=true] { --bg:#000; --surface:#0c0c0c; --raised:#181818; --hover:#323232; --ink:#fff; --muted:#e0e4eb; --soft:#ccd3df; --text:white; --line:#687386; --border:#a9b3c3; --wire:#cad5eb; --green:#81ff94; --red:#ff9ca9; --hunk:#16213a; --add:#0b4024; --del:#521828 }
:root[data-high-contrast=true][data-theme=light] { --bg:#fff; --surface:#fff; --raised:#f4f5fa; --hover:#dde4f0; --ink:black; --text:black; --muted:#212631; --soft:#272e39; --border:#38414b; --line:#747d89; --wire:#111; --green:#005321; --red:#8a0020; --hunk:#e8efff; --add:#c7f8d5; --del:#ffd0d7 }
:root[data-palette=blue] { --green:var(--blue); --red:var(--orange) }
:root[data-palette=cyan] { --green:#58e1ee; --red:#ff93bf }
:root[data-theme=light][data-palette=cyan] { --green:#006577; --red:#ac1754 }
:root[data-palette=monochrome] { --green:var(--ink); --red:var(--ink) }
:root:not([data-palette=default]) { --add:color-mix(in srgb,var(--green) 15%,var(--bg)); --del:color-mix(in srgb,var(--red) 14%,var(--bg)) }
[data-palette=monochrome] .diff .del,[data-palette=monochrome] .code-sample .del { background-image:repeating-linear-gradient(135deg,transparent 0 5px,#8883 5px 7px) }
[data-symbols=false]:not([data-palette=monochrome]) .diff .code:before { content:none }
[data-focus=true] :focus-visible,[data-focus=true] button:focus,[data-focus=true] input:focus { outline:2px solid var(--accent)!important; outline-offset:-2px }
[data-larger=true] :is(.tool,.filters button,.choice,.pref-select,.pills button,.tick,.pref-action) { min-height:36px; min-width:34px }
[data-larger=true] .pref-toggle { transform:scale(1.16); margin-right:4px }
[data-opaque=true] dialog::backdrop { background:var(--bg)!important; backdrop-filter:none!important }
[data-underline=true] :is(a,.jump,.outside button,[data-jump] strong) { text-decoration:underline; text-underline-offset:3px }
[data-bold-graph=true] .plot .flow,[data-high-contrast=true] .plot .flow { stroke-width:2.6; opacity:.9 }
[data-high-contrast=true] .entry[data-done=true] .file-text { opacity:1 }
body { font-family:var(--ui); font-size:var(--size) }
#stepList .file-text strong,.pref-name,.project-name strong { font-size:1em }
#stepList .file-text small { font-size:.86em }
[data-density=compact] .entry { height:41px; margin:0 }
[data-density=compact] .sidebar-top { padding-block:9px }
[data-density=compact] .project-open { padding-block:4px }
[data-density=spacious] .entry { height:64px; margin:4px 0 }
[data-density=spacious] .project-open { padding-block:12px }
.diff,.code-sample pre { font:var(--weight) var(--codeSize)/var(--leading) var(--mono); letter-spacing:var(--tracking); tab-size:var(--tabs); font-variant-ligatures:var(--ligatures) }
.diff .line { line-height:calc(var(--codeSize) * var(--leading)) }
[data-line-numbers=false] .diff :is(.gutter,.line) { width:0; min-width:0; padding:0; font-size:0; border:0 }
[data-syntax=false] :is(.diff,.code-sample) [class^=syn-] { color:inherit; font-style:normal }
.diff mark { background:color-mix(in srgb,var(--green) 24%,transparent); border-radius:3px; color:inherit }
.diff .del mark { background:color-mix(in srgb,var(--red) 28%,transparent) }
.diff .space { color:var(--soft); opacity:.75 }
.diff .indent { background:repeating-linear-gradient(to right,var(--border) 0 1px,transparent 1px calc(var(--tabs) * 1ch)) }
.diff .fold td { text-align:center; padding:4px; background:var(--surface); color:var(--muted); font:12px var(--ui) }
.diff .fold button { width:100%; padding:3px }
.map { position:relative }
.mini-map { position:absolute; right:12px; bottom:9px; width:126px; height:71px; border-radius:7px; background:var(--bg); border:1px solid var(--border); cursor:crosshair; overflow:hidden }
.mini-map b { position:absolute; border-radius:2px; background:var(--soft); min-width:3px; height:3px }
.mini-map b.current { background:var(--accent); height:5px }
.mini-map span { position:absolute; border:1px solid var(--accent); background:color-mix(in srgb,var(--accent) 10%,transparent) }
.closed .mini-map { display:none }
@media(max-width:620px) {
  .mini-map { width:72px; height:42px; right:4px; bottom:4px; opacity:.78 }
  .mini-map:hover,.mini-map:focus-visible { opacity:1 }
  .mini-map b { height:2px }
}
@keyframes panel-rise { from { opacity:0; transform:translateY(5px) scale(.995) } }
@keyframes trace { from { stroke-dashoffset:28 } to { stroke-dashoffset:0 } }
@keyframes settle { from { opacity:.45; transform:translateY(4px) } }
@keyframes checked { 50% { transform:scale(1.18) } }
dialog[open] { animation:panel-rise .15s ease-out }
[data-motion=enhanced] :is(#filePane .diff,.plot .node,.project-row,.pref-row) { animation:settle .22s ease-out }
[data-motion=enhanced] .tick[aria-pressed=true] .icon { animation:checked .26s ease-out }
[data-motion=enhanced] progress::-webkit-progress-value { transition:width .28s ease-out }
[data-motion=enhanced] :is(body,.appbar,aside,main,.pref-row,.entry) { transition:color .2s,background-color .2s }
[data-connections=true] .flow.direct { stroke-dasharray:9 5; animation:trace 1.35s linear 1 }
[data-motion=enhanced][data-connections=true] .flow.direct { animation-iteration-count:3 }
[data-connections=false] .flow { transition:none }
[data-motion=reduced] *,[data-motion=off] *,[data-motion=off] *::before,[data-motion=off] *::after { animation:none!important; transition:none!important }
[data-motion=reduced] :is(button,.entry) { transition:background-color .08s!important }
[data-motion=off] #settingsBtn:hover .icon,[data-motion=reduced] #settingsBtn:hover .icon { transform:none }
@media(max-width:420px) { [data-larger=true] .brand { font-size:15px; padding:0 } [data-larger=true] .right-tools { gap:0 } [data-larger=true] #copyMdBtn { margin-left:1px; padding-inline:5px } }
@media(max-width:380px) { #helpBtn { display:none } .appbar { column-gap:1px } }
`;
