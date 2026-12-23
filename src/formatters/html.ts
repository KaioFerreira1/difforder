import { LAYER_METADATA } from '../layers.js';
import type { AnalysisResult } from '../types.js';

function safeJsonForScriptTag(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a self-contained, zero-CDN, single-file interactive HTML review walkthrough.
 * Features:
 *  - Interactive layered SVG dependency graph (click any node to inspect its diff)
 *  - 1-click Before/After toggle: Topological Order vs. Alphabetical Order (highlighting backwards edges in red)
 *  - Keyboard navigation (j/k next/prev, x mark reviewed) with localStorage progress persistence
 *  - Syntax-colored unified diff viewer + untouched blast-radius panel
 */
export function formatHtml(result: AnalysisResult): string {
  const payload = {
    refSpec: result.refSpec,
    generatedAt: result.generatedAt,
    totalFiles: result.totalFiles,
    reviewableFiles: result.reviewableFiles,
    generatedFiles: result.generatedFiles,
    totalAdditions: result.totalAdditions,
    totalDeletions: result.totalDeletions,
    estimatedMinutes: result.estimatedMinutes,
    alphabeticalInversions: result.alphabeticalInversions,
    remainingInversions: result.remainingInversions,
    highImpactFiles: result.highImpactFiles,
    cycles: result.cycles,
    edges: result.edges,
    blastRadius: result.blastRadius,
    layerMeta: LAYER_METADATA,
    steps: result.steps
  };

  const title = escapeHtml(`difforder — ${result.refSpec}`);

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <style>
    :root {
      --bg: #0b0f17;
      --bg-elev: #111827;
      --bg-card: #161f31;
      --border: #243047;
      --text: #e2e8f0;
      --muted: #94a3b8;
      --accent: #38bdf8;
      --green: #34d399;
      --green-bg: rgba(16, 185, 129, 0.14);
      --red: #f87171;
      --red-bg: rgba(239, 68, 68, 0.14);
      --amber: #fbbf24;
      --amber-bg: rgba(245, 158, 11, 0.14);
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    [data-theme="light"] {
      --bg: #f8fafc;
      --bg-elev: #ffffff;
      --bg-card: #f1f5f9;
      --border: #cbd5e1;
      --text: #0f172a;
      --muted: #475569;
      --accent: #0284c7;
      --green: #059669;
      --green-bg: rgba(16, 185, 129, 0.12);
      --red: #dc2626;
      --red-bg: rgba(239, 68, 68, 0.12);
      --amber: #d97706;
      --amber-bg: rgba(245, 158, 11, 0.14);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: var(--sans);
      line-height: 1.5;
    }
    header {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 22px;
      background: var(--bg-elev);
      border-bottom: 1px solid var(--border);
    }
    .brand { display: flex; align-items: center; gap: 10px; }
    .brand h1 { margin: 0; font-size: 18px; letter-spacing: -0.02em; }
    .brand .ref {
      font-family: var(--mono);
      font-size: 12px;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--bg-card);
      border: 1px solid var(--border);
      color: var(--accent);
    }
    .metrics { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .pill {
      font-size: 12px;
      padding: 4px 10px;
      border-radius: 999px;
      background: var(--bg-card);
      border: 1px solid var(--border);
      color: var(--text);
    }
    .pill.good { border-color: var(--green); color: var(--green); background: var(--green-bg); }
    .pill.warn { border-color: var(--amber); color: var(--amber); background: var(--amber-bg); }
    .pill.bad { border-color: var(--red); color: var(--red); background: var(--red-bg); }
    .controls { display: flex; gap: 8px; align-items: center; }
    button {
      cursor: pointer;
      font-family: var(--sans);
      font-size: 12px;
      font-weight: 600;
      padding: 6px 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--bg-card);
      color: var(--text);
      transition: border-color 0.15s, background 0.15s;
    }
    button:hover { border-color: var(--accent); }
    button.active {
      background: var(--accent);
      color: #0b0f17;
      border-color: var(--accent);
    }
    .graph-section {
      background: var(--bg-elev);
      border-bottom: 1px solid var(--border);
      padding: 14px 22px;
    }
    .graph-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
      font-size: 13px;
      color: var(--muted);
    }
    .graph-wrap {
      overflow-x: auto;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: var(--bg);
      padding: 8px;
    }
    .layout {
      display: grid;
      grid-template-columns: 340px 1fr;
      min-height: calc(100vh - 220px);
    }
    @media (max-width: 900px) {
      .layout { grid-template-columns: 1fr; }
    }
    aside {
      border-right: 1px solid var(--border);
      background: var(--bg-elev);
      padding: 14px;
      overflow-y: auto;
      max-height: calc(100vh - 70px);
    }
    .progress-bar {
      height: 6px;
      background: var(--bg-card);
      border-radius: 999px;
      overflow: hidden;
      margin: 6px 0 14px;
    }
    .progress-fill {
      height: 100%;
      background: var(--green);
      transition: width 0.2s;
    }
    .step-item {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 9px 10px;
      border-radius: 8px;
      margin-bottom: 6px;
      border: 1px solid transparent;
      cursor: pointer;
    }
    .step-item:hover { background: var(--bg-card); }
    .step-item.selected {
      background: var(--bg-card);
      border-color: var(--accent);
    }
    .step-item.reviewed { opacity: 0.62; }
    .step-num {
      font-family: var(--mono);
      font-size: 11px;
      color: var(--accent);
      min-width: 22px;
      padding-top: 2px;
    }
    .step-info { min-width: 0; flex: 1; }
    .step-path {
      font-family: var(--mono);
      font-size: 12px;
      word-break: break-all;
      font-weight: 600;
    }
    .step-sub {
      font-size: 11px;
      color: var(--muted);
      margin-top: 2px;
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .tag {
      font-size: 10px;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 4px;
      text-transform: uppercase;
    }
    main {
      padding: 20px 26px;
      overflow-x: auto;
    }
    .card {
      background: var(--bg-elev);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px 18px;
      margin-bottom: 16px;
    }
    .step-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .step-title {
      font-family: var(--mono);
      font-size: 16px;
      font-weight: 700;
      margin: 0;
    }
    .nav-btns { display: flex; gap: 8px; }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 10px;
      margin-top: 12px;
      font-size: 12px;
    }
    .meta-box {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 12px;
    }
    .meta-box h4 {
      margin: 0 0 6px;
      font-size: 11px;
      text-transform: uppercase;
      color: var(--muted);
      letter-spacing: 0.05em;
    }
    .chip-list { display: flex; flex-wrap: wrap; gap: 5px; }
    .chip {
      font-family: var(--mono);
      font-size: 11px;
      padding: 2px 7px;
      border-radius: 5px;
      background: var(--bg-elev);
      border: 1px solid var(--border);
      cursor: pointer;
    }
    .chip:hover { border-color: var(--accent); color: var(--accent); }
    .diff-box {
      font-family: var(--mono);
      font-size: 12px;
      line-height: 1.55;
      overflow-x: auto;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: var(--bg);
    }
    .diff-line {
      white-space: pre;
      padding: 0 12px;
      min-height: 19px;
    }
    .diff-add { background: var(--green-bg); color: var(--green); }
    .diff-del { background: var(--red-bg); color: var(--red); }
    .diff-hunk { background: rgba(56, 189, 248, 0.12); color: var(--accent); font-weight: 600; }
    .diff-meta { color: var(--muted); }
    .blast-list {
      margin: 0;
      padding-left: 18px;
      font-family: var(--mono);
      font-size: 12px;
    }
    .kbd {
      font-family: var(--mono);
      font-size: 11px;
      padding: 1px 5px;
      border: 1px solid var(--border);
      border-radius: 4px;
      background: var(--bg-card);
    }
  </style>
</head>
<body>
  <header>
    <div class="brand">
      <h1>difforder</h1>
      <span class="ref" id="refSpec"></span>
    </div>
    <div class="metrics" id="metrics"></div>
    <div class="controls">
      <button id="modeTopo" class="active" title="Dependency-ordered bottom-up review">Topological Order</button>
      <button id="modeAlpha" title="Compare against GitHub's default alphabetical A-Z order">Alphabetical (Before)</button>
      <button id="themeToggle" title="Toggle dark/light theme">Theme</button>
    </div>
  </header>

  <section class="graph-section">
    <div class="graph-header">
      <span id="graphCaption">Dependency graph — read left to right. Click any node to jump to its diff.</span>
      <span>Shortcuts: <span class="kbd">j</span> next · <span class="kbd">k</span> prev · <span class="kbd">x</span> mark reviewed</span>
    </div>
    <div class="graph-wrap">
      <svg id="depGraph" width="100%" height="180"></svg>
    </div>
  </section>

  <div class="layout">
    <aside>
      <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted);">
        <span id="sidebarTitle">Guided Review Queue</span>
        <span id="progressText">0 / 0 reviewed</span>
      </div>
      <div class="progress-bar"><div class="progress-fill" id="progressFill" style="width:0%"></div></div>
      <div id="stepList"></div>
    </aside>
    <main id="detailPane"></main>
  </div>

  <script id="difforder-data" type="application/json">${safeJsonForScriptTag(payload)}</script>
  <script>
    (function () {
      const DATA = JSON.parse(document.getElementById('difforder-data').textContent);
      const storageKey = 'difforder-reviewed:' + DATA.refSpec;
      let reviewed = new Set(JSON.parse(localStorage.getItem(storageKey) || '[]'));
      let mode = 'topo';
      let currentPath = DATA.steps[0] ? DATA.steps[0].path : null;

      function getOrderedSteps() {
        if (mode === 'topo') return DATA.steps;
        return [...DATA.steps].sort((a, b) => a.path.localeCompare(b.path));
      }

      function countInversions(steps) {
        const pos = new Map();
        steps.forEach((s, i) => pos.set(s.path, i));
        let inv = 0;
        for (const e of DATA.edges) {
          if (pos.has(e.from) && pos.has(e.to) && pos.get(e.from) < pos.get(e.to)) inv++;
        }
        return inv;
      }

      function saveReviewed() {
        localStorage.setItem(storageKey, JSON.stringify([...reviewed]));
      }

      function esc(str) {
        return String(str)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      function renderMetrics() {
        document.getElementById('refSpec').textContent = DATA.refSpec;
        const steps = getOrderedSteps();
        const inv = countInversions(steps);
        const invClass = inv === 0 ? 'good' : 'bad';
        const invLabel = mode === 'topo'
          ? (DATA.alphabeticalInversions > 0
              ? DATA.alphabeticalInversions + ' → ' + inv + ' inversions fixed'
              : '0 dependency inversions')
          : inv + ' backwards reads (A→Z)';

        const el = document.getElementById('metrics');
        el.innerHTML =
          '<span class="pill"><strong>' + DATA.totalFiles + '</strong> files</span>' +
          '<span class="pill" style="color:var(--green)">+' + DATA.totalAdditions + '</span>' +
          '<span class="pill" style="color:var(--red)">-' + DATA.totalDeletions + '</span>' +
          '<span class="pill">~' + DATA.estimatedMinutes + ' min</span>' +
          '<span class="pill ' + invClass + '">' + invLabel + '</span>' +
          (DATA.blastRadius.length > 0
            ? '<span class="pill warn">' + DATA.blastRadius.length + ' untouched blast radius</span>'
            : '');
      }

      function renderGraph() {
        const svg = document.getElementById('depGraph');
        const steps = getOrderedSteps().filter((s) => !s.generated);
        if (steps.length === 0) {
          svg.setAttribute('height', '60');
          svg.innerHTML = '<text x="16" y="34" fill="#94a3b8" font-size="13">No source files to graph.</text>';
          return;
        }

        const posIndex = new Map();
        steps.forEach((s, i) => posIndex.set(s.path, i));

        const nodeW = 166;
        const nodeH = 44;
        const gapX = 28;
        const padX = 24;
        const topY = 74;
        const totalW = Math.max(760, padX * 2 + steps.length * (nodeW + gapX));
        const totalH = 190;

        svg.setAttribute('width', String(totalW));
        svg.setAttribute('height', String(totalH));
        svg.setAttribute('viewBox', '0 0 ' + totalW + ' ' + totalH);

        const coords = new Map();
        steps.forEach((s, i) => {
          coords.set(s.path, {
            x: padX + i * (nodeW + gapX),
            y: topY
          });
        });

        let out =
          '<defs>' +
          '<marker id="arrow-ok" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">' +
          '<path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8"/></marker>' +
          '<marker id="arrow-bad" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">' +
          '<path d="M 0 1 L 10 5 L 0 9 z" fill="#f87171"/></marker>' +
          '</defs>';

        // Edges: draw prerequisite (to) -> consumer (from)
        let arcIdx = 0;
        for (const e of DATA.edges) {
          const fromPos = coords.get(e.to);   // dependency (should be earlier)
          const toPos = coords.get(e.from);   // consumer (should be later)
          if (!fromPos || !toPos) continue;
          const isBackwards = posIndex.get(e.from) < posIndex.get(e.to);
          const x1 = fromPos.x + nodeW / 2;
          const x2 = toPos.x + nodeW / 2;
          const dist = Math.abs(x2 - x1);
          const arcLift = Math.min(68, 22 + dist * 0.08 + (arcIdx % 3) * 8);
          arcIdx++;
          const yStart = isBackwards ? topY + nodeH : topY;
          const cy = isBackwards ? topY + nodeH + arcLift : topY - arcLift;
          const stroke = isBackwards ? '#f87171' : '#38bdf8';
          const marker = isBackwards ? 'url(#arrow-bad)' : 'url(#arrow-ok)';
          const dash = e.isTypeOnly ? ' stroke-dasharray="4 3"' : '';
          out +=
            '<path d="M ' + x1 + ' ' + yStart + ' Q ' + ((x1 + x2) / 2) + ' ' + cy + ' ' + x2 + ' ' + yStart +
            '" fill="none" stroke="' + stroke + '" stroke-width="1.8" opacity="0.85"' + dash +
            ' marker-end="' + marker + '"/>';
        }

        // Nodes
        steps.forEach((s, i) => {
          const p = coords.get(s.path);
          const meta = DATA.layerMeta[s.layer] || { color: '#64748b' };
          const selected = s.path === currentPath;
          const base = s.path.split('/').pop();
          const shortName = base.length > 18 ? base.slice(0, 17) + '…' : base;
          const stroke = selected ? 'var(--text)' : meta.color;
          const sw = selected ? 2.5 : 1.5;
          out +=
            '<g class="gnode" data-path="' + esc(s.path) + '" style="cursor:pointer">' +
            '<rect x="' + p.x + '" y="' + p.y + '" width="' + nodeW + '" height="' + nodeH +
            '" rx="8" fill="var(--bg-card)" stroke="' + stroke + '" stroke-width="' + sw + '"/>' +
            '<text x="' + (p.x + 10) + '" y="' + (p.y + 18) + '" fill="' + meta.color +
            '" font-size="10" font-family="monospace" font-weight="700">' + (i + 1) + '. ' + esc(s.layer.toUpperCase()) + '</text>' +
            '<text x="' + (p.x + 10) + '" y="' + (p.y + 34) + '" fill="var(--text)" font-size="12" font-family="monospace">' +
            esc(shortName) + '</text></g>';
        });

        svg.innerHTML = out;
        svg.querySelectorAll('.gnode').forEach((g) => {
          g.addEventListener('click', () => {
            currentPath = g.getAttribute('data-path');
            renderAll();
          });
        });

        const caption = document.getElementById('graphCaption');
        caption.textContent = mode === 'topo'
          ? 'Topological order (left → right): blue arcs flow forward in reading order.'
          : 'Alphabetical A→Z order (before difforder): red arcs below show dependencies read BACKWARDS!';
      }

      function renderSidebar() {
        const steps = getOrderedSteps();
        const doneCount = steps.filter((s) => reviewed.has(s.path)).length;
        document.getElementById('progressText').textContent = doneCount + ' / ' + steps.length + ' reviewed';
        document.getElementById('progressFill').style.width =
          steps.length ? Math.round((doneCount / steps.length) * 100) + '%' : '0%';
        document.getElementById('sidebarTitle').textContent =
          mode === 'topo' ? 'Guided Review Queue (Topological)' : 'Alphabetical Queue (A → Z)';

        const list = document.getElementById('stepList');
        list.innerHTML = steps.map((s, idx) => {
          const meta = DATA.layerMeta[s.layer] || { color: '#64748b' };
          const isSel = s.path === currentPath;
          const isRev = reviewed.has(s.path);
          return (
            '<div class="step-item' + (isSel ? ' selected' : '') + (isRev ? ' reviewed' : '') + '" data-path="' + esc(s.path) + '">' +
            '<input type="checkbox" class="rev-check" data-path="' + esc(s.path) + '"' + (isRev ? ' checked' : '') + '/>' +
            '<span class="step-num">' + String(idx + 1).padStart(2, '0') + '</span>' +
            '<div class="step-info">' +
            '<div class="step-path">' + esc(s.path) + '</div>' +
            '<div class="step-sub">' +
            '<span class="tag" style="background:' + meta.color + '22;color:' + meta.color + '">' + esc(s.layer) + '</span>' +
            '<span style="color:var(--green)">+' + s.additions + '</span>' +
            '<span style="color:var(--red)">-' + s.deletions + '</span>' +
            (s.untouchedDependentsCount > 0 ? '<span style="color:var(--amber)">' + s.untouchedDependentsCount + ' untouched</span>' : '') +
            '</div></div></div>'
          );
        }).join('');

        list.querySelectorAll('.step-item').forEach((el) => {
          el.addEventListener('click', (ev) => {
            if (ev.target && ev.target.classList.contains('rev-check')) return;
            currentPath = el.getAttribute('data-path');
            renderAll();
          });
        });

        list.querySelectorAll('.rev-check').forEach((cb) => {
          cb.addEventListener('change', () => {
            const p = cb.getAttribute('data-path');
            if (cb.checked) reviewed.add(p);
            else reviewed.delete(p);
            saveReviewed();
            renderSidebar();
          });
        });
      }

      function renderDiffText(diffText) {
        if (!diffText) {
          return '<div class="diff-line diff-meta">No textual diff captured (binary file or metadata-only run).</div>';
        }
        return diffText.split('\\n').map((line) => {
          let cls = 'diff-line';
          if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff --git') || line.startsWith('index ')) {
            cls += ' diff-meta';
          } else if (line.startsWith('@@')) {
            cls += ' diff-hunk';
          } else if (line.startsWith('+')) {
            cls += ' diff-add';
          } else if (line.startsWith('-')) {
            cls += ' diff-del';
          }
          return '<div class="' + cls + '">' + esc(line || ' ') + '</div>';
        }).join('');
      }

      function renderDetail() {
        const pane = document.getElementById('detailPane');
        const steps = getOrderedSteps();
        const idx = steps.findIndex((s) => s.path === currentPath);
        const step = idx >= 0 ? steps[idx] : steps[0];

        if (!step) {
          pane.innerHTML = '<div class="card">No changed files to display.</div>';
          return;
        }

        const depsHtml = step.dependsOnInDiff.length
          ? step.dependsOnInDiff.map((d) => '<span class="chip" data-jump="' + esc(d) + '">' + esc(d) + '</span>').join('')
          : '<span style="color:var(--muted)">None (foundation in this diff)</span>';

        const consumersHtml = step.dependedByInDiff.length
          ? step.dependedByInDiff.map((d) => '<span class="chip" data-jump="' + esc(d) + '">' + esc(d) + '</span>').join('')
          : '<span style="color:var(--muted)">None in this diff</span>';

        const exportsHtml = step.exportedSymbols.length
          ? step.exportedSymbols.map((sym) => '<span class="chip">' + esc(sym) + '</span>').join('')
          : '<span style="color:var(--muted)">—</span>';

        const directBlast = DATA.blastRadius.filter((b) => b.directDepsChanged.includes(step.path));
        const blastSection = directBlast.length
          ? '<div class="card"><h3 style="margin:0 0 8px;font-size:14px;color:var(--amber)">⚠ Untouched Blast Radius (' +
            directBlast.length + ' downstream files)</h3><ul class="blast-list">' +
            directBlast.slice(0, 15).map((b) => '<li>' + esc(b.path) + ' <span style="color:var(--muted)">(' + b.distance + '-hop)</span></li>').join('') +
            '</ul></div>'
          : '';

        pane.innerHTML =
          '<div class="card">' +
          '<div class="step-header">' +
          '<div>' +
          '<div style="font-size:12px;color:var(--muted);margin-bottom:4px;">Step ' + (idx + 1) + ' of ' + steps.length + ' · ' + esc(step.reason) + '</div>' +
          '<h2 class="step-title">' + esc(step.path) + '</h2>' +
          '</div>' +
          '<div class="nav-btns">' +
          '<button id="prevBtn"' + (idx <= 0 ? ' disabled' : '') + '>← Prev (k)</button>' +
          '<button id="markBtn">' + (reviewed.has(step.path) ? '✓ Reviewed (x)' : 'Mark Reviewed (x)') + '</button>' +
          '<button id="nextBtn"' + (idx >= steps.length - 1 ? ' disabled' : '') + '>Next (j) →</button>' +
          '</div></div>' +
          '<div class="meta-grid">' +
          '<div class="meta-box"><h4>Depends On (Read First)</h4><div class="chip-list">' + depsHtml + '</div></div>' +
          '<div class="meta-box"><h4>Imported By (Read Next)</h4><div class="chip-list">' + consumersHtml + '</div></div>' +
          '<div class="meta-box"><h4>Exported Symbols</h4><div class="chip-list">' + exportsHtml + '</div></div>' +
          '</div></div>' +
          blastSection +
          '<div class="diff-box">' + renderDiffText(step.diffText) + '</div>';

        pane.querySelectorAll('[data-jump]').forEach((el) => {
          el.addEventListener('click', () => {
            currentPath = el.getAttribute('data-jump');
            renderAll();
          });
        });

        const prevBtn = document.getElementById('prevBtn');
        const nextBtn = document.getElementById('nextBtn');
        const markBtn = document.getElementById('markBtn');

        if (prevBtn) prevBtn.addEventListener('click', () => moveStep(-1));
        if (nextBtn) nextBtn.addEventListener('click', () => moveStep(1));
        if (markBtn) markBtn.addEventListener('click', () => toggleReviewed());
      }

      function moveStep(delta) {
        const steps = getOrderedSteps();
        const idx = steps.findIndex((s) => s.path === currentPath);
        const nextIdx = Math.max(0, Math.min(steps.length - 1, idx + delta));
        if (steps[nextIdx]) {
          currentPath = steps[nextIdx].path;
          renderAll();
        }
      }

      function toggleReviewed() {
        if (!currentPath) return;
        if (reviewed.has(currentPath)) reviewed.delete(currentPath);
        else reviewed.add(currentPath);
        saveReviewed();
        renderAll();
      }

      function renderAll() {
        renderMetrics();
        renderGraph();
        renderSidebar();
        renderDetail();
      }

      document.getElementById('modeTopo').addEventListener('click', () => {
        mode = 'topo';
        document.getElementById('modeTopo').classList.add('active');
        document.getElementById('modeAlpha').classList.remove('active');
        renderAll();
      });

      document.getElementById('modeAlpha').addEventListener('click', () => {
        mode = 'alpha';
        document.getElementById('modeAlpha').classList.add('active');
        document.getElementById('modeTopo').classList.remove('active');
        renderAll();
      });

      document.getElementById('themeToggle').addEventListener('click', () => {
        const html = document.documentElement;
        html.setAttribute('data-theme', html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
      });

      document.addEventListener('keydown', (ev) => {
        if (ev.target && ['INPUT', 'TEXTAREA'].includes(ev.target.tagName)) return;
        if (ev.key === 'j' || ev.key === 'ArrowRight') moveStep(1);
        else if (ev.key === 'k' || ev.key === 'ArrowLeft') moveStep(-1);
        else if (ev.key === 'x') toggleReviewed();
      });

      renderAll();
    })();
  </script>
</body>
</html>
`;
}
