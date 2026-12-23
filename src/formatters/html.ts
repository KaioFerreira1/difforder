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

export interface HtmlFormatOptions {
  liveServer?: {
    token: string;
    initialRepo: string | null;
    defaultScanRoot: string;
  };
}

/**
 * Generates a self-contained, zero-CDN, single-file interactive HTML review walkthrough.
 * When `options.liveServer` is provided, activates the localhost project & diff-range picker.
 */
export function formatHtml(
  result: AnalysisResult,
  options: HtmlFormatOptions = {}
): string {
  const payload = {
    refSpec: result.refSpec,
    generatedAt: result.generatedAt,
    totalFiles: result.totalFiles,
    reviewableFiles: result.reviewableFiles,
    generatedFiles: result.generatedFiles,
    ignoredFilesCount: result.ignoredFilesCount,
    totalAdditions: result.totalAdditions,
    totalDeletions: result.totalDeletions,
    estimatedMinutes: result.estimatedMinutes,
    alphabeticalInversions: result.alphabeticalInversions,
    remainingInversions: result.remainingInversions,
    highImpactFiles: result.highImpactFiles,
    breakingExports: result.breakingExports,
    risks: result.risks,
    untestedChangedFiles: result.untestedChangedFiles,
    cycles: result.cycles,
    edges: result.edges,
    blastRadius: result.blastRadius,
    phases: result.phases.map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      stepPaths: p.steps.map((s) => s.path)
    })),
    layerMeta: LAYER_METADATA,
    steps: result.steps,
    liveServer: options.liveServer ?? null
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
      --bg: #070a10;
      --bg-subtle: #0c111b;
      --bg-elev: #101725;
      --bg-card: #141d2e;
      --bg-hover: #1a253a;
      --border: rgba(148, 163, 184, 0.14);
      --border-strong: rgba(148, 163, 184, 0.26);
      --text: #eef2f8;
      --text-soft: #cbd5e1;
      --muted: #7c8ca5;
      --accent: #38bdf8;
      --accent-soft: rgba(56, 189, 248, 0.14);
      --green: #34d399;
      --green-bg: rgba(16, 185, 129, 0.12);
      --green-gutter: rgba(16, 185, 129, 0.22);
      --red: #f87171;
      --red-bg: rgba(239, 68, 68, 0.13);
      --red-gutter: rgba(239, 68, 68, 0.24);
      --amber: #fbbf24;
      --amber-bg: rgba(245, 158, 11, 0.12);
      --orange: #fb923c;
      --purple: #c084fc;
      --syn-kw: #c084fc;
      --syn-str: #86efac;
      --syn-num: #fdba74;
      --syn-com: #64748b;
      --syn-type: #7dd3fc;
      --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.35);
      --shadow-md: 0 10px 30px rgba(0, 0, 0, 0.45);
      --mono: "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    [data-theme="light"] {
      --bg: #f6f8fb;
      --bg-subtle: #ffffff;
      --bg-elev: #ffffff;
      --bg-card: #f8fafc;
      --bg-hover: #eef2f7;
      --border: rgba(15, 23, 42, 0.1);
      --border-strong: rgba(15, 23, 42, 0.2);
      --text: #0f172a;
      --text-soft: #334155;
      --muted: #64748b;
      --accent: #0284c7;
      --accent-soft: rgba(2, 132, 199, 0.1);
      --green: #059669;
      --green-bg: rgba(16, 185, 129, 0.11);
      --green-gutter: rgba(16, 185, 129, 0.2);
      --red: #dc2626;
      --red-bg: rgba(220, 38, 38, 0.1);
      --red-gutter: rgba(220, 38, 38, 0.18);
      --amber: #d97706;
      --amber-bg: rgba(217, 119, 6, 0.1);
      --orange: #ea580c;
      --purple: #7c3aed;
      --syn-kw: #7c3aed;
      --syn-str: #15803d;
      --syn-num: #c2410c;
      --syn-com: #94a3b8;
      --syn-type: #0369a1;
      --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.06);
      --shadow-md: 0 10px 28px rgba(15, 23, 42, 0.1);
    }

    * { box-sizing: border-box; }
    html, body { height: 100%; }
    body {
      margin: 0;
      background:
        radial-gradient(1200px 420px at 18% -10%, rgba(56, 189, 248, 0.09), transparent 60%),
        radial-gradient(900px 380px at 88% -15%, rgba(168, 85, 247, 0.07), transparent 60%),
        var(--bg);
      color: var(--text);
      font-family: var(--sans);
      font-size: 13.5px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
      font-variant-numeric: tabular-nums;
    }

    /* Top Bar */
    .topbar {
      position: sticky;
      top: 0;
      z-index: 30;
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 14px;
      padding: 10px 20px;
      background: color-mix(in srgb, var(--bg-elev) 88%, transparent);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border-bottom: 1px solid var(--border);
    }
    @media (max-width: 980px) {
      .topbar { grid-template-columns: 1fr; justify-items: start; }
    }
    .brand-group { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .logo-mark {
      width: 28px;
      height: 28px;
      border-radius: 8px;
      display: grid;
      place-items: center;
      background: linear-gradient(135deg, rgba(56, 189, 248, 0.2), rgba(168, 85, 247, 0.22));
      border: 1px solid var(--border-strong);
      flex-shrink: 0;
    }
    .brand-title {
      font-size: 15px;
      font-weight: 700;
      letter-spacing: -0.025em;
      margin: 0;
    }
    .ref-pill {
      font-family: var(--mono);
      font-size: 11.5px;
      color: var(--accent);
      background: var(--accent-soft);
      border: 1px solid rgba(56, 189, 248, 0.24);
      padding: 2px 8px;
      border-radius: 999px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 220px;
    }

    /* Segmented Order Switcher */
    .segmented {
      display: inline-flex;
      align-items: center;
      padding: 3px;
      border-radius: 10px;
      background: var(--bg);
      border: 1px solid var(--border-strong);
      gap: 2px;
      box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.2);
    }
    .seg-btn {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--muted);
      font-family: var(--sans);
      font-size: 12px;
      font-weight: 600;
      padding: 6px 12px;
      border-radius: 7px;
      cursor: pointer;
      transition: all 0.16s ease;
    }
    .seg-btn:hover { color: var(--text); }
    .seg-btn.active {
      background: var(--bg-card);
      color: var(--text);
      border-color: var(--border-strong);
      box-shadow: var(--shadow-sm);
    }
    .seg-btn.active.topo-active {
      border-color: rgba(56, 189, 248, 0.45);
      background: linear-gradient(180deg, rgba(56, 189, 248, 0.16), rgba(56, 189, 248, 0.06));
    }
    .seg-btn.active.alpha-active {
      border-color: rgba(248, 113, 113, 0.48);
      background: linear-gradient(180deg, rgba(248, 113, 113, 0.16), rgba(248, 113, 113, 0.06));
    }
    .inv-badge {
      font-family: var(--mono);
      font-size: 10.5px;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 999px;
    }
    .inv-badge.ok { background: var(--green-bg); color: var(--green); }
    .inv-badge.bad { background: var(--red-bg); color: var(--red); }

    .topbar-right {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      flex-wrap: wrap;
    }
    .stat-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 11.5px;
      padding: 4px 9px;
      border-radius: 8px;
      background: var(--bg-card);
      border: 1px solid var(--border);
      color: var(--text-soft);
    }
    .stat-chip strong { color: var(--text); }
    .icon-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      height: 30px;
      padding: 0 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--bg-card);
      color: var(--text-soft);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .icon-btn:hover:not(:disabled) {
      border-color: var(--border-strong);
      color: var(--text);
      background: var(--bg-hover);
    }
    .icon-btn:disabled { opacity: 0.4; cursor: not-allowed; }
    .icon-btn.primary {
      background: var(--accent-soft);
      border-color: rgba(56, 189, 248, 0.35);
      color: var(--accent);
    }
    .icon-btn.success {
      background: var(--green-bg);
      border-color: rgba(52, 211, 153, 0.35);
      color: var(--green);
    }

    /* Live Localhost Project Switcher Bar */
    .live-bar {
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      padding: 9px 20px;
      background: var(--bg-elev);
      border-bottom: 1px solid var(--border);
      font-size: 12px;
    }
    .live-bar.visible { display: flex; }
    .live-group {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      flex: 1;
      min-width: 260px;
    }
    .live-label {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted);
    }
    .live-select, .live-path-input {
      height: 30px;
      padding: 0 10px;
      border-radius: 8px;
      border: 1px solid var(--border-strong);
      background: var(--bg);
      color: var(--text);
      font-family: var(--mono);
      font-size: 11.5px;
      max-width: 340px;
    }
    .live-select:focus, .live-path-input:focus { outline: none; border-color: var(--accent); }
    .live-path-input { width: 260px; }
    .live-status {
      font-family: var(--mono);
      font-size: 11px;
      color: var(--muted);
    }
    .live-status.error { color: var(--red); }

    /* Breaking Export Alert Strip */
    .breaking-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      padding: 9px 20px;
      background: linear-gradient(90deg, rgba(239, 68, 68, 0.16), rgba(239, 68, 68, 0.06));
      border-bottom: 1px solid rgba(248, 113, 113, 0.35);
      font-size: 12.5px;
    }
    .breaking-strip .badge-red {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      padding: 2px 7px;
      border-radius: 6px;
      background: var(--red);
      color: #0b0f17;
      margin-right: 8px;
    }
    .breaking-strip code {
      font-family: var(--mono);
      font-size: 11.5px;
      padding: 1px 5px;
      border-radius: 4px;
      background: rgba(0, 0, 0, 0.24);
    }
    [data-theme="light"] .breaking-strip code { background: rgba(15, 23, 42, 0.08); }

    /* Graph Section */
    .graph-shell {
      border-bottom: 1px solid var(--border);
      background: var(--bg-subtle);
      padding: 12px 20px 14px;
    }
    .graph-shell.collapsed .graph-canvas-wrap { display: none; }
    .graph-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 10px;
    }
    .graph-shell.collapsed .graph-bar { margin-bottom: 0; }
    .graph-headline {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 12.5px;
      color: var(--text-soft);
    }
    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .status-dot.ok { background: var(--green); box-shadow: 0 0 10px var(--green); }
    .status-dot.bad { background: var(--red); box-shadow: 0 0 10px var(--red); }
    .legend {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      font-size: 11px;
      color: var(--muted);
    }
    .legend-item { display: inline-flex; align-items: center; gap: 5px; }
    .legend-line { width: 16px; height: 2px; border-radius: 2px; display: inline-block; }
    .legend-line.dashed { background: repeating-linear-gradient(90deg, currentColor 0 4px, transparent 4px 7px); height: 2px; }

    .graph-canvas-wrap {
      position: relative;
      overflow-x: auto;
      border-radius: 12px;
      border: 1px solid var(--border);
      background:
        radial-gradient(circle at 1px 1px, rgba(148, 163, 184, 0.12) 1px, transparent 0) 0 0 / 20px 20px,
        var(--bg);
      padding: 8px 6px;
    }
    .edge-path {
      transition: opacity 0.18s ease, stroke-width 0.18s ease;
    }
    .edge-path.dimmed { opacity: 0.1 !important; }
    .edge-path.highlighted {
      opacity: 1 !important;
      stroke-width: 2.3 !important;
      stroke-dasharray: 6 4;
      animation: flowDash 0.8s linear infinite;
    }
    @keyframes flowDash {
      from { stroke-dashoffset: 20; }
      to { stroke-dashoffset: 0; }
    }
    .gnode {
      cursor: pointer;
      transition: opacity 0.18s ease, transform 0.15s ease;
    }
    .gnode.dimmed { opacity: 0.22; }
    .gnode:hover rect.node-bg { filter: brightness(1.12); }

    /* Workspace Layout */
    .workspace {
      display: grid;
      grid-template-columns: 336px minmax(0, 1fr);
      min-height: calc(100vh - 280px);
    }
    @media (max-width: 960px) {
      .workspace { grid-template-columns: 1fr; }
    }

    /* Sidebar */
    aside {
      border-right: 1px solid var(--border);
      background: var(--bg-subtle);
      display: flex;
      flex-direction: column;
      max-height: calc(100vh - 56px);
      position: sticky;
      top: 56px;
    }
    .sidebar-top {
      padding: 12px 14px 10px;
      border-bottom: 1px solid var(--border);
    }
    .search-wrap { position: relative; margin-bottom: 8px; }
    .search-input {
      width: 100%;
      padding: 7px 28px 7px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--text);
      font-family: var(--mono);
      font-size: 11.5px;
      transition: border-color 0.15s;
    }
    .search-input:focus { outline: none; border-color: var(--accent); }
    .search-kbd {
      position: absolute;
      right: 7px;
      top: 50%;
      transform: translateY(-50%);
      font-family: var(--mono);
      font-size: 10px;
      color: var(--muted);
      padding: 0 5px;
      border: 1px solid var(--border);
      border-radius: 4px;
      pointer-events: none;
    }
    .filter-pills { display: flex; gap: 5px; margin-bottom: 10px; }
    .filter-pill {
      flex: 1;
      font-size: 11px;
      font-weight: 600;
      padding: 4px 8px;
      border-radius: 7px;
      border: 1px solid var(--border);
      background: transparent;
      color: var(--muted);
      cursor: pointer;
      transition: all 0.15s;
    }
    .filter-pill:hover { color: var(--text); background: var(--bg-card); }
    .filter-pill.active {
      background: var(--accent-soft);
      border-color: rgba(56, 189, 248, 0.35);
      color: var(--accent);
    }
    .progress-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11px;
      color: var(--muted);
      margin-bottom: 5px;
    }
    .progress-track {
      height: 5px;
      border-radius: 999px;
      background: var(--bg-card);
      overflow: hidden;
    }
    .progress-bar {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, var(--accent), var(--green));
      transition: width 0.25s ease;
    }
    .queue-scroll {
      overflow-y: auto;
      padding: 8px 10px 18px;
      flex: 1;
    }
    .phase-label {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      padding: 10px 8px 5px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .phase-label:first-child { padding-top: 4px; }
    .step-row {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 8px 9px;
      border-radius: 9px;
      margin-bottom: 3px;
      border: 1px solid transparent;
      cursor: pointer;
      transition: background 0.12s, border-color 0.12s;
    }
    .step-row:hover { background: var(--bg-card); }
    .step-row.selected {
      background: var(--bg-card);
      border-color: rgba(56, 189, 248, 0.45);
      box-shadow: inset 3px 0 0 var(--accent);
    }
    .step-row.reviewed { opacity: 0.55; }
    .check-btn {
      width: 16px;
      height: 16px;
      margin-top: 2px;
      border-radius: 5px;
      border: 1.5px solid var(--border-strong);
      background: transparent;
      color: transparent;
      display: grid;
      place-items: center;
      font-size: 10px;
      font-weight: 800;
      padding: 0;
      cursor: pointer;
      flex-shrink: 0;
      transition: all 0.15s;
    }
    .check-btn:hover { border-color: var(--green); }
    .check-btn.done {
      background: var(--green);
      border-color: var(--green);
      color: #062117;
    }
    .step-idx {
      font-family: var(--mono);
      font-size: 10.5px;
      color: var(--muted);
      min-width: 18px;
      padding-top: 2px;
    }
    .step-row.selected .step-idx { color: var(--accent); font-weight: 700; }
    .step-body { min-width: 0; flex: 1; }
    .file-name-line {
      font-family: var(--mono);
      font-size: 12px;
      line-height: 1.35;
      word-break: break-all;
    }
    .file-dir { color: var(--muted); font-weight: 400; }
    .file-base { color: var(--text); font-weight: 600; }
    .step-meta-row {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      margin-top: 3px;
      font-size: 10.5px;
    }
    .layer-pill {
      font-size: 9.5px;
      font-weight: 700;
      padding: 1px 5px;
      border-radius: 4px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .diffstat-bars { display: inline-flex; gap: 1.5px; align-items: center; }
    .ds-sq { width: 5px; height: 5px; border-radius: 1.5px; display: inline-block; }
    .ds-add { background: var(--green); }
    .ds-del { background: var(--red); }
    .ds-neu { background: var(--border-strong); }
    .risk-dot {
      font-size: 10px;
      font-weight: 700;
      color: var(--red);
    }

    /* Main Inspector */
    main {
      padding: 18px 24px 36px;
      min-width: 0;
    }
    .panel {
      background: var(--bg-elev);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px 18px;
      margin-bottom: 14px;
      box-shadow: var(--shadow-sm);
    }
    .panel.danger-panel {
      border-color: rgba(248, 113, 113, 0.42);
      background: linear-gradient(180deg, rgba(239, 68, 68, 0.1), rgba(239, 68, 68, 0.03));
    }
    .inspector-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 14px;
      flex-wrap: wrap;
    }
    .eyebrow {
      font-size: 11.5px;
      color: var(--muted);
      margin-bottom: 4px;
      display: flex;
      align-items: center;
      gap: 7px;
      flex-wrap: wrap;
    }
    .status-badge {
      font-family: var(--mono);
      font-size: 10.5px;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 5px;
    }
    .status-A { background: var(--green-bg); color: var(--green); }
    .status-M { background: var(--amber-bg); color: var(--amber); }
    .status-D { background: var(--red-bg); color: var(--red); }
    .status-R { background: rgba(192, 132, 252, 0.15); color: var(--purple); }
    .inspector-title {
      font-family: var(--mono);
      font-size: 16.5px;
      font-weight: 700;
      letter-spacing: -0.02em;
      margin: 0;
      word-break: break-all;
    }

    /* Dependency Context Flow Strip */
    .flow-strip {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin-top: 14px;
    }
    @media (max-width: 820px) {
      .flow-strip { grid-template-columns: 1fr; }
    }
    .flow-box {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 9px;
      padding: 10px 12px;
    }
    .flow-box h4 {
      margin: 0 0 7px;
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted);
    }
    .chips { display: flex; flex-wrap: wrap; gap: 5px; }
    .chip {
      font-family: var(--mono);
      font-size: 11px;
      padding: 2px 7px;
      border-radius: 6px;
      background: var(--bg);
      border: 1px solid var(--border);
      color: var(--text-soft);
      transition: all 0.12s;
    }
    .chip.jump { cursor: pointer; }
    .chip.jump:hover {
      border-color: var(--accent);
      color: var(--accent);
      background: var(--accent-soft);
    }
    .chip.removed {
      border-color: rgba(248, 113, 113, 0.5);
      background: var(--red-bg);
      color: var(--red);
      text-decoration: line-through;
    }

    .signal-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 6px;
      font-size: 12.5px;
    }
    .signal-list li {
      display: flex;
      align-items: baseline;
      gap: 8px;
      flex-wrap: wrap;
    }
    .sev-tag {
      font-family: var(--mono);
      font-size: 10px;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 4px;
      text-transform: uppercase;
    }
    .sev-high { background: var(--red-bg); color: var(--red); border: 1px solid rgba(248, 113, 113, 0.35); }
    .sev-medium { background: var(--amber-bg); color: var(--amber); border: 1px solid rgba(251, 191, 36, 0.35); }
    .sev-low { background: var(--bg-card); color: var(--muted); border: 1px solid var(--border); }

    /* Diff Viewer */
    .diff-card {
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow: hidden;
      background: var(--bg-elev);
      box-shadow: var(--shadow-sm);
    }
    .diff-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 14px;
      background: var(--bg-card);
      border-bottom: 1px solid var(--border);
      font-size: 12px;
      color: var(--muted);
    }
    .diff-scroll { overflow-x: auto; background: var(--bg); }
    .diff-table {
      width: 100%;
      border-collapse: collapse;
      font-family: var(--mono);
      font-size: 12px;
      line-height: 1.55;
    }
    .diff-table td { padding: 0 10px; vertical-align: top; }
    .diff-table .ln {
      width: 44px;
      min-width: 44px;
      text-align: right;
      color: var(--muted);
      user-select: none;
      opacity: 0.65;
      border-right: 1px solid var(--border);
      padding: 0 8px;
    }
    .diff-table .sig {
      width: 18px;
      min-width: 18px;
      text-align: center;
      user-select: none;
      padding: 0 2px;
    }
    .diff-table .code { white-space: pre; width: 100%; }
    .row-add { background: var(--green-bg); }
    .row-add .ln { background: var(--green-gutter); color: var(--green); opacity: 0.9; }
    .row-add .sig { color: var(--green); font-weight: 700; }
    .row-del { background: var(--red-bg); }
    .row-del .ln { background: var(--red-gutter); color: var(--red); opacity: 0.9; }
    .row-del .sig { color: var(--red); font-weight: 700; }
    .row-hunk td {
      background: rgba(56, 189, 248, 0.09);
      color: var(--accent);
      padding: 4px 10px;
      font-weight: 600;
      border-top: 1px solid var(--border);
      border-bottom: 1px solid var(--border);
    }
    .split-table { table-layout: fixed; }
    .split-table .code { white-space: pre-wrap; word-break: break-word; width: 50%; }
    .split-divider { border-right: 1px solid var(--border-strong); }

    .tok-kw { color: var(--syn-kw); }
    .tok-str { color: var(--syn-str); }
    .tok-num { color: var(--syn-num); }
    .tok-com { color: var(--syn-com); font-style: italic; }
    .tok-type { color: var(--syn-type); }

    /* Shortcuts Modal */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 60;
      background: rgba(2, 6, 15, 0.65);
      backdrop-filter: blur(4px);
      display: none;
      place-items: center;
      padding: 20px;
    }
    .modal-backdrop.open { display: grid; }
    .modal {
      width: 100%;
      max-width: 400px;
      background: var(--bg-elev);
      border: 1px solid var(--border-strong);
      border-radius: 14px;
      padding: 18px 20px;
      box-shadow: var(--shadow-md);
    }
    .modal h3 { margin: 0 0 12px; font-size: 14px; }
    .shortcut-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 6px 0;
      border-bottom: 1px solid var(--border);
      font-size: 12.5px;
    }
    .shortcut-row:last-child { border-bottom: none; }
    .kbd {
      font-family: var(--mono);
      font-size: 11px;
      padding: 2px 6px;
      border-radius: 5px;
      border: 1px solid var(--border-strong);
      background: var(--bg-card);
      color: var(--text);
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand-group">
      <div class="logo-mark" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
          <circle cx="5" cy="12" r="3" fill="#38bdf8"/>
          <circle cx="19" cy="6" r="3" fill="#34d399"/>
          <circle cx="19" cy="18" r="3" fill="#c084fc"/>
          <path d="M8 11L16 7M8 13L16 17" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/>
        </svg>
      </div>
      <h1 class="brand-title">difforder</h1>
      <span class="ref-pill" id="refSpec"></span>
    </div>

    <div class="segmented" role="tablist" aria-label="Diff order mode">
      <button id="modeTopo" class="seg-btn active topo-active" role="tab" aria-selected="true">
        <span>Topological Order</span>
        <span class="inv-badge ok" id="topoBadge">0 inversions</span>
      </button>
      <button id="modeAlpha" class="seg-btn" role="tab" aria-selected="false">
        <span>Alphabetical (A→Z)</span>
        <span class="inv-badge bad" id="alphaBadge">0 backwards</span>
      </button>
    </div>

    <div class="topbar-right">
      <div id="topStats" style="display:flex;gap:6px;flex-wrap:wrap;"></div>
      <button id="toggleGraphBtn" class="icon-btn" title="Show or hide dependency graph">Graph</button>
      <button id="themeToggle" class="icon-btn" title="Toggle dark/light theme">Theme</button>
      <button id="helpBtn" class="icon-btn" title="Keyboard shortcuts (?)">?</button>
    </div>
  </header>

  <div class="live-bar" id="liveBar">
    <div class="live-group">
      <span class="live-label">Project</span>
      <select id="repoSelect" class="live-select" aria-label="Select Git repository"></select>
      <span class="live-label">Diff</span>
      <select id="refSelect" class="live-select" aria-label="Select diff range"></select>
      <button id="refreshLiveBtn" class="icon-btn" title="Re-analyze repository (r)">↻ Refresh</button>
      <button id="copyMdBtn" class="icon-btn" title="Copy GitHub PR Markdown comment">Copy PR MD</button>
    </div>
    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
      <input id="scanRootInput" class="live-path-input" type="text" placeholder="Folder to scan or repo path…" />
      <button id="scanRootBtn" class="icon-btn primary">Scan / Open</button>
      <span id="liveStatus" class="live-status"></span>
    </div>
  </div>

  <div id="breakingBanner"></div>

  <section class="graph-shell" id="graphShell">
    <div class="graph-bar">
      <div class="graph-headline">
        <span class="status-dot ok" id="graphDot"></span>
        <span id="graphCaption">Layered topological DAG — hover any node to trace its full dependency chain.</span>
      </div>
      <div class="legend">
        <span class="legend-item"><span class="legend-line" style="background:#38bdf8"></span>Forward import</span>
        <span class="legend-item"><span class="legend-line" style="background:#f87171"></span>Backwards (A→Z)</span>
        <span class="legend-item"><span class="legend-line dashed" style="color:#fb923c"></span>Untouched blast radius</span>
      </div>
    </div>
    <div class="graph-canvas-wrap">
      <svg id="depGraph" width="100%" height="210"></svg>
    </div>
  </section>

  <div class="workspace">
    <aside>
      <div class="sidebar-top">
        <div class="search-wrap">
          <input id="searchBox" class="search-input" type="text" placeholder="Filter files…" />
          <span class="search-kbd">/</span>
        </div>
        <div class="filter-pills">
          <button class="filter-pill active" data-filter="all">All</button>
          <button class="filter-pill" data-filter="risky">Risks</button>
          <button class="filter-pill" data-filter="unreviewed">Left</button>
        </div>
        <div class="progress-meta">
          <span id="sidebarTitle">Guided Queue</span>
          <span id="progressText">0 / 0 reviewed</span>
        </div>
        <div class="progress-track"><div class="progress-bar" id="progressFill" style="width:0%"></div></div>
      </div>
      <div class="queue-scroll" id="stepList"></div>
    </aside>

    <main id="detailPane"></main>
  </div>

  <div class="modal-backdrop" id="helpModal">
    <div class="modal">
      <h3>Keyboard Shortcuts</h3>
      <div class="shortcut-row"><span>Next file in queue</span><span><span class="kbd">j</span> / <span class="kbd">→</span></span></div>
      <div class="shortcut-row"><span>Previous file in queue</span><span><span class="kbd">k</span> / <span class="kbd">←</span></span></div>
      <div class="shortcut-row"><span>Toggle reviewed</span><span><span class="kbd">x</span></span></div>
      <div class="shortcut-row"><span>Switch Topological / A→Z</span><span><span class="kbd">t</span></span></div>
      <div class="shortcut-row"><span>Switch Unified / Split diff</span><span><span class="kbd">s</span></span></div>
      <div class="shortcut-row"><span>Search files</span><span><span class="kbd">/</span></span></div>
      <div class="shortcut-row"><span>Close dialog</span><span><span class="kbd">Esc</span></span></div>
      <div style="margin-top:14px;text-align:right;">
        <button id="closeHelpBtn" class="icon-btn primary">Got it</button>
      </div>
    </div>
  </div>

  <script id="difforder-data" type="application/json">${safeJsonForScriptTag(payload)}</script>
  <script>
    (function () {
      let DATA = JSON.parse(document.getElementById('difforder-data').textContent);
      const LIVE = DATA.liveServer || null;
      let latestMarkdown = '';
      let storageKey = 'difforder-reviewed:' + DATA.refSpec;
      let reviewed = new Set(JSON.parse(localStorage.getItem(storageKey) || '[]'));
      let mode = 'topo';
      let diffView = 'unified';
      let filterMode = 'all';
      let searchTerm = '';
      let hoveredPath = null;
      let currentPath = DATA.steps[0] ? DATA.steps[0].path : null;

      let stepByPath = new Map(DATA.steps.map((s) => [s.path, s]));

      function esc(str) {
        return String(str)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      function saveReviewed() {
        localStorage.setItem(storageKey, JSON.stringify([...reviewed]));
      }

      function getFilteredSteps() {
        const base = mode === 'topo'
          ? DATA.steps
          : [...DATA.steps].sort((a, b) => a.path.localeCompare(b.path));
        return base.filter((s) => {
          if (searchTerm && !s.path.toLowerCase().includes(searchTerm.toLowerCase())) return false;
          if (filterMode === 'risky') {
            return (s.risks && s.risks.length > 0) || DATA.highImpactFiles.includes(s.path);
          }
          if (filterMode === 'unreviewed') return !reviewed.has(s.path);
          return true;
        });
      }

      function renderTopbar() {
        document.getElementById('refSpec').textContent = DATA.refSpec;
        document.getElementById('topoBadge').textContent = DATA.remainingInversions + ' inversions';
        const alphaBadge = document.getElementById('alphaBadge');
        alphaBadge.textContent = DATA.alphabeticalInversions + ' backwards';
        alphaBadge.className = 'inv-badge ' + (DATA.alphabeticalInversions > 0 ? 'bad' : 'ok');

        const statsEl = document.getElementById('topStats');
        statsEl.innerHTML =
          '<span class="stat-chip"><strong>' + DATA.totalFiles + '</strong> files</span>' +
          '<span class="stat-chip"><span style="color:var(--green)">+' + DATA.totalAdditions + '</span> <span style="color:var(--red)">-' + DATA.totalDeletions + '</span></span>' +
          '<span class="stat-chip">~' + DATA.estimatedMinutes + 'm</span>' +
          (DATA.blastRadius.length > 0
            ? '<span class="stat-chip" style="border-color:rgba(251,146,60,0.35);color:var(--orange)"><strong>' + DATA.blastRadius.length + '</strong> blast</span>'
            : '');
      }

      function renderBanner() {
        const el = document.getElementById('breakingBanner');
        if (!DATA.breakingExports || DATA.breakingExports.length === 0) {
          el.innerHTML = '';
          return;
        }
        el.innerHTML = DATA.breakingExports.map((b) => {
          const syms = b.removedExports.join(', ');
          const targets = b.referencedByUntouched.map((u) => u.file).join(', ');
          return (
            '<div class="breaking-strip">' +
            '<div><span class="badge-red">Breaking Export</span>' +
            '<code>' + esc(b.file) + '</code> removed <code>' + esc(syms) + '</code> — still referenced by untouched <code>' + esc(targets) + '</code></div>' +
            '<button class="icon-btn" data-jump="' + esc(b.file) + '">Inspect file →</button>' +
            '</div>'
          );
        }).join('');

        el.querySelectorAll('[data-jump]').forEach((btn) => {
          btn.addEventListener('click', () => {
            currentPath = btn.getAttribute('data-jump');
            renderAll();
          });
        });
      }

      function getRelatedChain(targetPath) {
        if (!targetPath) return null;
        const relatedNodes = new Set([targetPath]);
        const relatedEdgeKeys = new Set();

        // BFS upstream (dependencies) and downstream (consumers)
        const upQueue = [targetPath];
        while (upQueue.length > 0) {
          const cur = upQueue.shift();
          for (const e of DATA.edges) {
            if (e.from === cur) {
              relatedEdgeKeys.add(e.to + '->' + e.from);
              if (!relatedNodes.has(e.to)) {
                relatedNodes.add(e.to);
                upQueue.push(e.to);
              }
            }
          }
        }
        const downQueue = [targetPath];
        while (downQueue.length > 0) {
          const cur = downQueue.shift();
          for (const e of DATA.edges) {
            if (e.to === cur) {
              relatedEdgeKeys.add(e.to + '->' + e.from);
              if (!relatedNodes.has(e.from)) {
                relatedNodes.add(e.from);
                downQueue.push(e.from);
              }
            }
          }
        }
        for (const b of DATA.blastRadius || []) {
          if (b.distance === 1 && b.directDepsChanged.some((d) => relatedNodes.has(d))) {
            relatedNodes.add('blast:' + b.path);
            for (const d of b.directDepsChanged) {
              if (relatedNodes.has(d)) relatedEdgeKeys.add(d + '->blast:' + b.path);
            }
          }
        }
        return { relatedNodes, relatedEdgeKeys };
      }

      function applyGraphFocus(focusPath) {
        const svg = document.getElementById('depGraph');
        const chain = getRelatedChain(focusPath);
        svg.querySelectorAll('.gnode').forEach((node) => {
          const id = node.getAttribute('data-node-id');
          if (!chain) {
            node.classList.remove('dimmed');
          } else if (chain.relatedNodes.has(id)) {
            node.classList.remove('dimmed');
          } else {
            node.classList.add('dimmed');
          }
        });
        svg.querySelectorAll('.edge-path').forEach((edge) => {
          const key = edge.getAttribute('data-edge-key');
          if (!chain) {
            edge.classList.remove('dimmed', 'highlighted');
          } else if (chain.relatedEdgeKeys.has(key)) {
            edge.classList.remove('dimmed');
            edge.classList.add('highlighted');
          } else {
            edge.classList.remove('highlighted');
            edge.classList.add('dimmed');
          }
        });
      }

      function renderGraph() {
        const svg = document.getElementById('depGraph');
        const allSteps = (mode === 'topo'
          ? DATA.steps
          : [...DATA.steps].sort((a, b) => a.path.localeCompare(b.path))
        ).filter((s) => !s.generated);

        if (allSteps.length === 0) {
          svg.setAttribute('height', '64');
          svg.innerHTML = '<text x="16" y="36" fill="#7c8ca5" font-size="13">No source files to graph.</text>';
          return;
        }

        const nodeW = 186;
        const nodeH = 52;
        const defs =
          '<defs>' +
          '<filter id="nodeShadow" x="-10%" y="-10%" width="120%" height="130%">' +
          '<feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000000" flood-opacity="0.28"/></filter>' +
          '<marker id="arrow-ok" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">' +
          '<path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8"/></marker>' +
          '<marker id="arrow-bad" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">' +
          '<path d="M 0 1 L 10 5 L 0 9 z" fill="#f87171"/></marker>' +
          '<marker id="arrow-blast" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">' +
          '<path d="M 0 1 L 10 5 L 0 9 z" fill="#fb923c"/></marker>' +
          '</defs>';

        const breakingSet = new Set((DATA.breakingExports || []).map((b) => b.file));

        function drawNodeCard(x, y, s, labelPrefix) {
          const meta = DATA.layerMeta[s.layer] || { color: '#64748b' };
          const isSelected = s.path === currentPath;
          const isBreaking = breakingSet.has(s.path);
          const base = s.path.split('/').pop();
          const shortName = base.length > 20 ? base.slice(0, 19) + '…' : base;
          const border = isBreaking ? '#f87171' : (isSelected ? '#38bdf8' : 'rgba(148,163,184,0.24)');
          const bw = isSelected || isBreaking ? 2 : 1.1;
          const statText = '+' + s.additions + ' -' + s.deletions;

          return (
            '<g class="gnode" data-path="' + esc(s.path) + '" data-node-id="' + esc(s.path) + '" filter="url(#nodeShadow)">' +
            '<rect class="node-bg" x="' + x + '" y="' + y + '" width="' + nodeW + '" height="' + nodeH +
            '" rx="10" fill="var(--bg-elev)" stroke="' + border + '" stroke-width="' + bw + '"/>' +
            '<rect x="' + (x + 1) + '" y="' + (y + 8) + '" width="3.5" height="' + (nodeH - 16) +
            '" rx="2" fill="' + (isBreaking ? '#f87171' : meta.color) + '"/>' +
            '<text x="' + (x + 13) + '" y="' + (y + 19) + '" fill="' + (isBreaking ? '#f87171' : meta.color) +
            '" font-size="9.5" font-family="monospace" font-weight="700">' + esc(labelPrefix + ' ' + s.layer.toUpperCase()) +
            (isBreaking ? ' · BREAKING' : '') + '</text>' +
            '<text x="' + (x + 13) + '" y="' + (y + 37) + '" fill="var(--text)" font-size="12" font-family="monospace" font-weight="600">' +
            esc(shortName) + '</text>' +
            '<text x="' + (x + nodeW - 10) + '" y="' + (y + 19) + '" text-anchor="end" fill="var(--muted)" font-size="9.5" font-family="monospace">' +
            esc(statText) + '</text>' +
            '</g>'
          );
        }

        if (mode === 'topo') {
          const colMap = new Map();
          let maxCol = 0;
          allSteps.forEach((s) => {
            const col = typeof s.topologicalDepth === 'number' ? s.topologicalDepth : 0;
            if (col > maxCol) maxCol = col;
            if (!colMap.has(col)) colMap.set(col, []);
            colMap.get(col).push(s);
          });

          const directBlast = (DATA.blastRadius || []).filter((b) => b.distance === 1).slice(0, 5);
          const totalCols = maxCol + 1 + (directBlast.length > 0 ? 1 : 0);
          let maxRows = 1;
          colMap.forEach((arr) => { if (arr.length > maxRows) maxRows = arr.length; });
          if (directBlast.length > maxRows) maxRows = directBlast.length;

          const gapX = 56;
          const gapY = 16;
          const padX = 22;
          const padY = 38;
          const totalW = Math.max(820, padX * 2 + totalCols * nodeW + (totalCols - 1) * gapX);
          const totalH = Math.max(190, padY + maxRows * nodeH + (maxRows - 1) * gapY + 22);

          svg.setAttribute('width', String(totalW));
          svg.setAttribute('height', String(totalH));
          svg.setAttribute('viewBox', '0 0 ' + totalW + ' ' + totalH);

          const coords = new Map();
          let out = defs;

          for (let c = 0; c <= maxCol; c++) {
            const colItems = colMap.get(c) || [];
            const colX = padX + c * (nodeW + gapX);
            const colHeight = colItems.length * nodeH + Math.max(0, colItems.length - 1) * gapY;
            const startY = padY + Math.max(0, (totalH - padY - 18 - colHeight) / 2);

            out += '<text x="' + (colX + 4) + '" y="20" fill="var(--muted)" font-size="10" font-family="monospace" font-weight="700" letter-spacing="0.06em">STEP LAYER ' + (c + 1) + '</text>';
            colItems.forEach((s, r) => coords.set(s.path, { x: colX, y: startY + r * (nodeH + gapY) }));
          }

          const blastCoords = new Map();
          if (directBlast.length > 0) {
            const bColX = padX + (maxCol + 1) * (nodeW + gapX);
            const bHeight = directBlast.length * nodeH + Math.max(0, directBlast.length - 1) * gapY;
            const bStartY = padY + Math.max(0, (totalH - padY - 18 - bHeight) / 2);
            out += '<text x="' + (bColX + 4) + '" y="20" fill="var(--orange)" font-size="10" font-family="monospace" font-weight="700" letter-spacing="0.06em">BLAST RADIUS</text>';
            directBlast.forEach((b, r) => blastCoords.set(b.path, { x: bColX, y: bStartY + r * (nodeH + gapY) }));
          }

          for (const e of DATA.edges) {
            const fromPos = coords.get(e.to);
            const toPos = coords.get(e.from);
            if (!fromPos || !toPos) continue;
            const x1 = fromPos.x + nodeW;
            const y1 = fromPos.y + nodeH / 2;
            const x2 = toPos.x;
            const y2 = toPos.y + nodeH / 2;
            const dx = Math.max(32, Math.abs(x2 - x1) * 0.46);
            const dash = e.isTypeOnly ? ' stroke-dasharray="4 3"' : '';
            out +=
              '<path class="edge-path" data-edge-key="' + esc(e.to + '->' + e.from) + '" d="M ' + x1 + ' ' + y1 +
              ' C ' + (x1 + dx) + ' ' + y1 + ', ' + (x2 - dx) + ' ' + y2 + ', ' + x2 + ' ' + y2 +
              '" fill="none" stroke="#38bdf8" stroke-width="1.6" opacity="0.58"' + dash + ' marker-end="url(#arrow-ok)"/>';
          }

          for (const b of directBlast) {
            const toPos = blastCoords.get(b.path);
            if (!toPos) continue;
            for (const dep of b.directDepsChanged) {
              const fromPos = coords.get(dep);
              if (!fromPos) continue;
              const x1 = fromPos.x + nodeW;
              const y1 = fromPos.y + nodeH / 2;
              const x2 = toPos.x;
              const y2 = toPos.y + nodeH / 2;
              const dx = Math.max(28, Math.abs(x2 - x1) * 0.45);
              out +=
                '<path class="edge-path" data-edge-key="' + esc(dep + '->blast:' + b.path) + '" d="M ' + x1 + ' ' + y1 +
                ' C ' + (x1 + dx) + ' ' + y1 + ', ' + (x2 - dx) + ' ' + y2 + ', ' + x2 + ' ' + y2 +
                '" fill="none" stroke="#fb923c" stroke-width="1.5" opacity="0.65" stroke-dasharray="4 3" marker-end="url(#arrow-blast)"/>';
            }
          }

          allSteps.forEach((s) => {
            const p = coords.get(s.path);
            out += drawNodeCard(p.x, p.y, s, String(s.index).padStart(2, '0') + '.');
          });

          directBlast.forEach((b) => {
            const p = blastCoords.get(b.path);
            const base = b.path.split('/').pop();
            const shortName = base.length > 20 ? base.slice(0, 19) + '…' : base;
            out +=
              '<g class="gnode" data-node-id="' + esc('blast:' + b.path) + '" style="cursor:default">' +
              '<rect x="' + p.x + '" y="' + p.y + '" width="' + nodeW + '" height="' + nodeH +
              '" rx="10" fill="var(--bg)" stroke="rgba(251,146,60,0.65)" stroke-width="1.4" stroke-dasharray="5 3"/>' +
              '<text x="' + (p.x + 12) + '" y="' + (p.y + 19) + '" fill="#fb923c" font-size="9.5" font-family="monospace" font-weight="700">UNTOUCHED · 1-HOP</text>' +
              '<text x="' + (p.x + 12) + '" y="' + (p.y + 37) + '" fill="var(--text-soft)" font-size="12" font-family="monospace">' +
              esc(shortName) + '</text></g>';
          });

          svg.innerHTML = out;
        } else {
          const posIndex = new Map();
          allSteps.forEach((s, i) => posIndex.set(s.path, i));
          const gapX = 22;
          const padX = 22;
          const topY = 82;
          const totalW = Math.max(820, padX * 2 + allSteps.length * (nodeW + gapX));
          const totalH = 220;

          svg.setAttribute('width', String(totalW));
          svg.setAttribute('height', String(totalH));
          svg.setAttribute('viewBox', '0 0 ' + totalW + ' ' + totalH);

          const coords = new Map();
          allSteps.forEach((s, i) => coords.set(s.path, { x: padX + i * (nodeW + gapX), y: topY }));

          let out = defs;
          let arcIdx = 0;
          for (const e of DATA.edges) {
            const fromPos = coords.get(e.to);
            const toPos = coords.get(e.from);
            if (!fromPos || !toPos) continue;
            const isBackwards = posIndex.get(e.from) < posIndex.get(e.to);
            const x1 = fromPos.x + nodeW / 2;
            const x2 = toPos.x + nodeW / 2;
            const dist = Math.abs(x2 - x1);
            const arcLift = Math.min(78, 28 + dist * 0.08 + (arcIdx % 3) * 9);
            arcIdx++;
            const yStart = isBackwards ? topY + nodeH : topY;
            const cy = isBackwards ? topY + nodeH + arcLift : topY - arcLift;
            const stroke = isBackwards ? '#f87171' : '#38bdf8';
            const marker = isBackwards ? 'url(#arrow-bad)' : 'url(#arrow-ok)';
            out +=
              '<path class="edge-path" data-edge-key="' + esc(e.to + '->' + e.from) + '" d="M ' + x1 + ' ' + yStart +
              ' Q ' + ((x1 + x2) / 2) + ' ' + cy + ' ' + x2 + ' ' + yStart +
              '" fill="none" stroke="' + stroke + '" stroke-width="' + (isBackwards ? '2' : '1.4') +
              '" opacity="' + (isBackwards ? '0.88' : '0.45') + '" marker-end="' + marker + '"/>';
          }

          allSteps.forEach((s, i) => {
            const p = coords.get(s.path);
            out += drawNodeCard(p.x, p.y, s, 'A-Z #' + (i + 1) + ' ·');
          });

          svg.innerHTML = out;
        }

        svg.querySelectorAll('.gnode[data-path]').forEach((g) => {
          g.addEventListener('click', () => {
            currentPath = g.getAttribute('data-path');
            renderAll();
          });
          g.addEventListener('mouseenter', () => {
            hoveredPath = g.getAttribute('data-path');
            applyGraphFocus(hoveredPath);
          });
          g.addEventListener('mouseleave', () => {
            hoveredPath = null;
            applyGraphFocus(null);
          });
        });

        const dot = document.getElementById('graphDot');
        const caption = document.getElementById('graphCaption');
        if (mode === 'topo') {
          dot.className = 'status-dot ok';
          caption.textContent = DATA.alphabeticalInversions > 0
            ? 'Topological layers (left → right): ' + DATA.alphabeticalInversions + ' backwards reads eliminated. Hover a node to trace its chain.'
            : 'Topological layers (left → right): 0 dependency inversions. Hover a node to trace its chain.';
        } else {
          dot.className = 'status-dot bad';
          caption.textContent = 'Default GitHub A→Z order: ' + DATA.alphabeticalInversions + ' red arcs show dependencies read backwards.';
        }
      }

      function renderDiffstatSquares(add, del) {
        const total = add + del;
        if (total === 0) return '';
        const slots = 5;
        const addSlots = Math.min(slots, Math.round((add / total) * slots));
        const delSlots = Math.min(slots - addSlots, Math.round((del / total) * slots));
        let html = '<span class="diffstat-bars">';
        for (let i = 0; i < addSlots; i++) html += '<span class="ds-sq ds-add"></span>';
        for (let i = 0; i < delSlots; i++) html += '<span class="ds-sq ds-del"></span>';
        for (let i = addSlots + delSlots; i < slots; i++) html += '<span class="ds-sq ds-neu"></span>';
        return html + '</span>';
      }

      function renderStepRowHtml(s, displayNum) {
        const meta = DATA.layerMeta[s.layer] || { color: '#64748b' };
        const isSel = s.path === currentPath;
        const isRev = reviewed.has(s.path);
        const hasHighRisk = (s.risks || []).some((r) => r.severity === 'high');
        const slash = s.path.lastIndexOf('/');
        const dirPart = slash >= 0 ? s.path.slice(0, slash + 1) : '';
        const basePart = slash >= 0 ? s.path.slice(slash + 1) : s.path;

        return (
          '<div class="step-row' + (isSel ? ' selected' : '') + (isRev ? ' reviewed' : '') + '" data-path="' + esc(s.path) + '">' +
          '<button class="check-btn' + (isRev ? ' done' : '') + '" data-check="' + esc(s.path) + '" title="Mark reviewed">' + (isRev ? '✓' : '') + '</button>' +
          '<span class="step-idx">' + String(displayNum).padStart(2, '0') + '</span>' +
          '<div class="step-body">' +
          '<div class="file-name-line"><span class="file-dir">' + esc(dirPart) + '</span><span class="file-base">' + esc(basePart) + '</span></div>' +
          '<div class="step-meta-row">' +
          '<span class="layer-pill" style="background:' + meta.color + '20;color:' + meta.color + '">' + esc(s.layer) + '</span>' +
          renderDiffstatSquares(s.additions, s.deletions) +
          '<span style="color:var(--green)">+' + s.additions + '</span>' +
          '<span style="color:var(--red)">-' + s.deletions + '</span>' +
          (hasHighRisk ? '<span class="risk-dot">● risk</span>' : '') +
          (s.untouchedDependentsCount > 0 ? '<span style="color:var(--orange)">' + s.untouchedDependentsCount + ' blast</span>' : '') +
          '</div></div></div>'
        );
      }

      function renderSidebar() {
        const steps = getFilteredSteps();
        const doneCount = DATA.steps.filter((s) => reviewed.has(s.path)).length;
        document.getElementById('progressText').textContent = doneCount + ' / ' + DATA.steps.length + ' reviewed';
        document.getElementById('progressFill').style.width =
          DATA.steps.length ? Math.round((doneCount / DATA.steps.length) * 100) + '%' : '0%';
        document.getElementById('sidebarTitle').textContent =
          mode === 'topo' ? 'Guided Phases' : 'Alphabetical (A→Z)';

        const list = document.getElementById('stepList');
        if (steps.length === 0) {
          list.innerHTML = '<div style="font-size:12px;color:var(--muted);padding:16px 10px;">No files match this filter.</div>';
          return;
        }

        if (mode === 'topo' && DATA.phases && DATA.phases.length > 0) {
          const allowedSet = new Set(steps.map((s) => s.path));
          let html = '';
          for (const ph of DATA.phases) {
            const phSteps = ph.stepPaths.filter((p) => allowedSet.has(p)).map((p) => stepByPath.get(p)).filter(Boolean);
            if (phSteps.length === 0) continue;
            const phDone = phSteps.filter((s) => reviewed.has(s.path)).length;
            html += '<div class="phase-label"><span>' + esc(ph.title) + '</span><span>' + phDone + '/' + phSteps.length + '</span></div>';
            for (const s of phSteps) {
              html += renderStepRowHtml(s, s.index);
            }
          }
          list.innerHTML = html;
        } else {
          list.innerHTML = steps.map((s, idx) => renderStepRowHtml(s, idx + 1)).join('');
        }

        list.querySelectorAll('.step-row').forEach((el) => {
          el.addEventListener('click', (ev) => {
            if (ev.target && ev.target.closest('[data-check]')) return;
            currentPath = el.getAttribute('data-path');
            renderAll();
          });
        });

        list.querySelectorAll('[data-check]').forEach((btn) => {
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const p = btn.getAttribute('data-check');
            if (reviewed.has(p)) reviewed.delete(p);
            else reviewed.add(p);
            saveReviewed();
            renderSidebar();
            renderDetail();
          });
        });
      }

      // Single-pass syntax tinting on already HTML-escaped text (never re-scans emitted <span> tags)
      function highlightCode(rawText) {
        const escaped = esc(rawText);
        if (/^\\s*(\\/\\/|#|\\*)/.test(rawText)) {
          return '<span class="tok-com">' + escaped + '</span>';
        }
        const tokenRe = /(&quot;[^&]*?&quot;|'[^']*?')|\\b(import|export|from|type|interface|function|async|await|return|const|let|var|class|if|else|for|while|new|throw|def|pub|struct|enum|package|using|namespace)\\b|\\b(number|string|boolean|void|null|undefined|true|false)\\b|\\b(\\d+(?:\\.\\d+)?)\\b/g;
        return escaped.replace(tokenRe, (match, str, kw, ty, num) => {
          if (str) return '<span class="tok-str">' + str + '</span>';
          if (kw) return '<span class="tok-kw">' + kw + '</span>';
          if (ty) return '<span class="tok-type">' + ty + '</span>';
          if (num) return '<span class="tok-num">' + num + '</span>';
          return match;
        });
      }

      function parseDiffLines(diffText) {
        if (!diffText) return [];
        const raw = diffText.split('\\n');
        const parsed = [];
        let oldLn = 0;
        let newLn = 0;
        for (const line of raw) {
          if (line.startsWith('diff --git') || line.startsWith('index ') || line.startsWith('---') || line.startsWith('+++') || line.startsWith('new file') || line.startsWith('deleted file')) {
            continue;
          }
          if (line.startsWith('@@')) {
            const m = /@@ -(\\d+)(?:,\\d+)? \\+(\\d+)(?:,\\d+)? @@/.exec(line);
            if (m) {
              oldLn = Number(m[1]);
              newLn = Number(m[2]);
            }
            parsed.push({ type: 'hunk', text: line });
            continue;
          }
          if (line.startsWith('+')) {
            parsed.push({ type: 'add', oldLn: '', newLn: newLn++, text: line.slice(1) });
          } else if (line.startsWith('-')) {
            parsed.push({ type: 'del', oldLn: oldLn++, newLn: '', text: line.slice(1) });
          } else {
            const text = line.startsWith(' ') ? line.slice(1) : line;
            parsed.push({ type: 'ctx', oldLn: oldLn++, newLn: newLn++, text });
          }
        }
        return parsed;
      }

      function renderUnifiedDiff(diffText) {
        const lines = parseDiffLines(diffText);
        if (lines.length === 0) {
          return '<div style="padding:14px;color:var(--muted);font-family:var(--mono);font-size:12px;">No textual diff captured (binary file or metadata-only run).</div>';
        }
        const rows = lines.map((l) => {
          if (l.type === 'hunk') {
            return '<tr class="row-hunk"><td colspan="4">' + esc(l.text) + '</td></tr>';
          }
          const rowCls = l.type === 'add' ? 'row-add' : (l.type === 'del' ? 'row-del' : '');
          const sig = l.type === 'add' ? '+' : (l.type === 'del' ? '-' : ' ');
          return (
            '<tr class="' + rowCls + '">' +
            '<td class="ln">' + l.oldLn + '</td>' +
            '<td class="ln">' + l.newLn + '</td>' +
            '<td class="sig">' + sig + '</td>' +
            '<td class="code">' + highlightCode(l.text || ' ') + '</td>' +
            '</tr>'
          );
        });
        return '<table class="diff-table"><tbody>' + rows.join('') + '</tbody></table>';
      }

      function renderSplitDiff(diffText) {
        const lines = parseDiffLines(diffText);
        if (lines.length === 0) {
          return '<div style="padding:14px;color:var(--muted);font-family:var(--mono);font-size:12px;">No textual diff captured.</div>';
        }
        const rows = [];
        let i = 0;
        while (i < lines.length) {
          const l = lines[i];
          if (l.type === 'hunk') {
            rows.push('<tr class="row-hunk"><td colspan="4">' + esc(l.text) + '</td></tr>');
            i++;
            continue;
          }
          if (l.type === 'del') {
            const dels = [];
            const adds = [];
            while (i < lines.length && lines[i].type === 'del') dels.push(lines[i++]);
            while (i < lines.length && lines[i].type === 'add') adds.push(lines[i++]);
            const max = Math.max(dels.length, adds.length);
            for (let k = 0; k < max; k++) {
              const d = dels[k];
              const a = adds[k];
              rows.push(
                '<tr>' +
                '<td class="ln ' + (d ? 'row-del' : '') + '">' + (d ? d.oldLn : '') + '</td>' +
                '<td class="code split-divider ' + (d ? 'row-del' : '') + '">' + (d ? highlightCode(d.text) : '') + '</td>' +
                '<td class="ln ' + (a ? 'row-add' : '') + '">' + (a ? a.newLn : '') + '</td>' +
                '<td class="code ' + (a ? 'row-add' : '') + '">' + (a ? highlightCode(a.text) : '') + '</td>' +
                '</tr>'
              );
            }
            continue;
          }
          if (l.type === 'add') {
            rows.push(
              '<tr>' +
              '<td class="ln"></td><td class="code split-divider"></td>' +
              '<td class="ln row-add">' + l.newLn + '</td>' +
              '<td class="code row-add">' + highlightCode(l.text) + '</td>' +
              '</tr>'
            );
            i++;
            continue;
          }
          rows.push(
            '<tr>' +
            '<td class="ln">' + l.oldLn + '</td>' +
            '<td class="code split-divider">' + highlightCode(l.text) + '</td>' +
            '<td class="ln">' + l.newLn + '</td>' +
            '<td class="code">' + highlightCode(l.text) + '</td>' +
            '</tr>'
          );
          i++;
        }
        return '<table class="diff-table split-table"><tbody>' + rows.join('') + '</tbody></table>';
      }

      function renderDetail() {
        const pane = document.getElementById('detailPane');
        const steps = getFilteredSteps();
        const idx = steps.findIndex((s) => s.path === currentPath);
        const step = idx >= 0 ? steps[idx] : steps[0];

        if (!step) {
          pane.innerHTML = '<div class="panel">No changed files match the active filter.</div>';
          return;
        }
        currentPath = step.path;

        const depsHtml = step.dependsOnInDiff.length
          ? step.dependsOnInDiff.map((d) => '<span class="chip jump" data-jump="' + esc(d) + '">' + esc(d) + '</span>').join('')
          : '<span style="color:var(--muted);font-size:12px;">None — foundation in this diff</span>';

        const consumersHtml = step.dependedByInDiff.length
          ? step.dependedByInDiff.map((d) => '<span class="chip jump" data-jump="' + esc(d) + '">' + esc(d) + '</span>').join('')
          : '<span style="color:var(--muted);font-size:12px;">Leaf in this diff</span>';

        const exportsParts = [];
        for (const sym of step.exportedSymbols || []) {
          exportsParts.push('<span class="chip">' + esc(sym) + '</span>');
        }
        for (const rem of step.removedExports || []) {
          exportsParts.push('<span class="chip removed" title="Removed export">' + esc(rem) + '</span>');
        }
        const exportsHtml = exportsParts.length ? exportsParts.join('') : '<span style="color:var(--muted);font-size:12px;">—</span>';

        const riskPanel = (step.risks || []).length
          ? '<div class="panel ' + (step.risks.some((r) => r.severity === 'high') ? 'danger-panel' : '') + '">' +
            '<div style="font-size:12px;font-weight:700;margin-bottom:8px;">Review Signals</div>' +
            '<ul class="signal-list">' +
            step.risks.map((r) =>
              '<li><span class="sev-tag sev-' + esc(r.severity) + '">' + esc(r.severity) + '</span>' +
              '<span>' + esc(r.message) + (r.details && r.details.length ? ': <code>' + esc(r.details.join(', ')) + '</code>' : '') + '</span></li>'
            ).join('') +
            '</ul></div>'
          : '';

        const directBlast = (DATA.blastRadius || []).filter((b) => b.directDepsChanged.includes(step.path));
        const blastPanel = directBlast.length
          ? '<div class="panel" style="border-color:rgba(251,146,60,0.35)">' +
            '<div style="font-size:12px;font-weight:700;color:var(--orange);margin-bottom:8px;">Untouched Blast Radius (' + directBlast.length + ' downstream files)</div>' +
            '<div class="chips">' +
            directBlast.slice(0, 15).map((b) => '<span class="chip">' + esc(b.path) + ' <span style="color:var(--muted)">(' + b.distance + '-hop)</span></span>').join('') +
            '</div></div>'
          : '';

        const isRev = reviewed.has(step.path);
        const diffHtml = diffView === 'split'
          ? renderSplitDiff(step.diffText)
          : renderUnifiedDiff(step.diffText);

        pane.innerHTML =
          '<div class="panel">' +
          '<div class="inspector-head">' +
          '<div>' +
          '<div class="eyebrow">' +
          '<span class="status-badge status-' + esc(step.status) + '">' + esc(step.status) + '</span>' +
          '<span>Step ' + (idx + 1) + ' of ' + steps.length + '</span>' +
          '<span>·</span>' +
          '<span>' + esc(step.reason) + '</span>' +
          '</div>' +
          '<h2 class="inspector-title">' + esc(step.path) + '</h2>' +
          '</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
          '<button id="prevBtn" class="icon-btn"' + (idx <= 0 ? ' disabled' : '') + '>← Prev</button>' +
          '<button id="markBtn" class="icon-btn ' + (isRev ? 'success' : '') + '">' + (isRev ? '✓ Reviewed' : 'Mark Reviewed') + '</button>' +
          '<button id="nextBtn" class="icon-btn primary"' + (idx >= steps.length - 1 ? ' disabled' : '') + '>Next →</button>' +
          '</div></div>' +
          '<div class="flow-strip">' +
          '<div class="flow-box"><h4>Depends On (Read Earlier)</h4><div class="chips">' + depsHtml + '</div></div>' +
          '<div class="flow-box"><h4>Imported By (Read Next)</h4><div class="chips">' + consumersHtml + '</div></div>' +
          '<div class="flow-box"><h4>Exports (Strikethrough = Removed)</h4><div class="chips">' + exportsHtml + '</div></div>' +
          '</div></div>' +
          riskPanel +
          blastPanel +
          '<div class="diff-card">' +
          '<div class="diff-header">' +
          '<span><span style="color:var(--green);font-weight:600">+' + step.additions + '</span> <span style="color:var(--red);font-weight:600">-' + step.deletions + '</span> · ~' + step.estimatedMinutes + ' min</span>' +
          '<div class="segmented" style="padding:2px;">' +
          '<button id="viewUnified" class="seg-btn' + (diffView === 'unified' ? ' active' : '') + '" style="padding:3px 9px;font-size:11px;">Unified</button>' +
          '<button id="viewSplit" class="seg-btn' + (diffView === 'split' ? ' active' : '') + '" style="padding:3px 9px;font-size:11px;">Split</button>' +
          '</div></div>' +
          '<div class="diff-scroll">' + diffHtml + '</div>' +
          '</div>';

        pane.querySelectorAll('[data-jump]').forEach((el) => {
          el.addEventListener('click', () => {
            currentPath = el.getAttribute('data-jump');
            renderAll();
          });
        });

        const prevBtn = document.getElementById('prevBtn');
        const nextBtn = document.getElementById('nextBtn');
        const markBtn = document.getElementById('markBtn');
        const viewUnified = document.getElementById('viewUnified');
        const viewSplit = document.getElementById('viewSplit');

        if (prevBtn) prevBtn.addEventListener('click', () => moveStep(-1));
        if (nextBtn) nextBtn.addEventListener('click', () => moveStep(1));
        if (markBtn) markBtn.addEventListener('click', () => toggleReviewed());
        if (viewUnified) viewUnified.addEventListener('click', () => { diffView = 'unified'; renderDetail(); });
        if (viewSplit) viewSplit.addEventListener('click', () => { diffView = 'split'; renderDetail(); });
      }

      function moveStep(delta) {
        const steps = getFilteredSteps();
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
        renderSidebar();
        renderDetail();
      }

      function setMode(nextMode) {
        mode = nextMode;
        const topoBtn = document.getElementById('modeTopo');
        const alphaBtn = document.getElementById('modeAlpha');
        topoBtn.className = 'seg-btn' + (mode === 'topo' ? ' active topo-active' : '');
        alphaBtn.className = 'seg-btn' + (mode === 'alpha' ? ' active alpha-active' : '');
        topoBtn.setAttribute('aria-selected', String(mode === 'topo'));
        alphaBtn.setAttribute('aria-selected', String(mode === 'alpha'));
        renderAll();
      }

      function renderAll() {
        renderTopbar();
        renderBanner();
        renderGraph();
        renderSidebar();
        renderDetail();
      }

      document.getElementById('modeTopo').addEventListener('click', () => setMode('topo'));
      document.getElementById('modeAlpha').addEventListener('click', () => setMode('alpha'));

      document.getElementById('toggleGraphBtn').addEventListener('click', () => {
        document.getElementById('graphShell').classList.toggle('collapsed');
      });

      document.getElementById('themeToggle').addEventListener('click', () => {
        const html = document.documentElement;
        html.setAttribute('data-theme', html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
      });

      const helpModal = document.getElementById('helpModal');
      document.getElementById('helpBtn').addEventListener('click', () => helpModal.classList.add('open'));
      document.getElementById('closeHelpBtn').addEventListener('click', () => helpModal.classList.remove('open'));
      helpModal.addEventListener('click', (ev) => {
        if (ev.target === helpModal) helpModal.classList.remove('open');
      });

      const searchBox = document.getElementById('searchBox');
      searchBox.addEventListener('input', () => {
        searchTerm = searchBox.value.trim();
        renderSidebar();
      });

      document.querySelectorAll('.filter-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          filterMode = btn.getAttribute('data-filter') || 'all';
          document.querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          renderSidebar();
        });
      });

      document.addEventListener('keydown', (ev) => {
        if (ev.target && ['INPUT', 'TEXTAREA'].includes(ev.target.tagName)) {
          if (ev.key === 'Escape') ev.target.blur();
          return;
        }
        if (ev.key === 'Escape') {
          helpModal.classList.remove('open');
        } else if (ev.key === '?') {
          helpModal.classList.toggle('open');
        } else if (ev.key === '/') {
          ev.preventDefault();
          searchBox.focus();
        } else if (ev.key === 'j' || ev.key === 'ArrowRight') {
          moveStep(1);
        } else if (ev.key === 'k' || ev.key === 'ArrowLeft') {
          moveStep(-1);
        } else if (ev.key === 'x') {
          toggleReviewed();
        } else if (ev.key === 't') {
          setMode(mode === 'topo' ? 'alpha' : 'topo');
        } else if (ev.key === 's') {
          diffView = diffView === 'unified' ? 'split' : 'unified';
          renderDetail();
        }
      });

      function applyNewAnalysis(result, markdown) {
        DATA = {
          ...result,
          phases: (result.phases || []).map((p) => ({
            id: p.id,
            title: p.title,
            description: p.description,
            stepPaths: (p.steps || []).map((s) => s.path)
          })),
          layerMeta: DATA.layerMeta,
          liveServer: LIVE
        };
        latestMarkdown = markdown || '';
        stepByPath = new Map(DATA.steps.map((s) => [s.path, s]));
        storageKey = 'difforder-reviewed:' + (DATA.repoRoot || '') + ':' + DATA.refSpec;
        reviewed = new Set(JSON.parse(localStorage.getItem(storageKey) || '[]'));
        currentPath = DATA.steps[0] ? DATA.steps[0].path : null;
        renderAll();
      }

      async function apiGet(url) {
        const res = await fetch(url, {
          headers: { 'X-Difforder-Token': LIVE.token }
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || ('HTTP ' + res.status));
        return json;
      }

      function setLiveStatus(msg, isError) {
        const el = document.getElementById('liveStatus');
        if (!el) return;
        el.textContent = msg;
        el.className = 'live-status' + (isError ? ' error' : '');
      }

      async function initLiveStudio() {
        if (!LIVE) return;
        const bar = document.getElementById('liveBar');
        bar.classList.add('visible');

        const repoSelect = document.getElementById('repoSelect');
        const refSelect = document.getElementById('refSelect');
        const scanInput = document.getElementById('scanRootInput');
        const scanBtn = document.getElementById('scanRootBtn');
        const refreshBtn = document.getElementById('refreshLiveBtn');
        const copyMdBtn = document.getElementById('copyMdBtn');

        scanInput.value = LIVE.defaultScanRoot || '';

        let currentPresets = [];
        let currentCommits = [];

        async function runCurrentAnalysis() {
          const repo = repoSelect.value;
          if (!repo) return;
          const sel = refSelect.value;
          const preset = currentPresets.find((p) => p.id === sel);
          const params = new URLSearchParams({ repo });
          if (preset) {
            if (preset.staged) params.set('staged', '1');
            else if (preset.ref) params.set('ref', preset.ref);
          } else if (sel && sel.startsWith('commit:')) {
            params.set('ref', sel.slice(7));
          } else if (sel && sel.startsWith('branch:')) {
            params.set('ref', sel.slice(7));
          }
          setLiveStatus('Analyzing…', false);
          try {
            const t0 = performance.now();
            const data = await apiGet('/api/analyze?' + params.toString());
            const ms = Math.round(performance.now() - t0);
            applyNewAnalysis(data.result, data.markdown);
            setLiveStatus(data.result.totalFiles + ' files · ' + ms + 'ms', false);
          } catch (err) {
            setLiveStatus(err.message || 'Analysis failed', true);
          }
        }

        async function loadRefsForRepo(repoPath) {
          if (!repoPath) return;
          setLiveStatus('Loading refs…', false);
          try {
            const info = await apiGet('/api/refs?repo=' + encodeURIComponent(repoPath));
            currentPresets = info.presets || [];
            currentCommits = info.recentCommits || [];

            let opts = '<optgroup label="Quick Diffs">';
            for (const p of currentPresets) {
              opts += '<option value="' + esc(p.id) + '">' + esc(p.label) + '</option>';
            }
            opts += '</optgroup>';

            if (currentCommits.length > 1) {
              opts += '<optgroup label="Since Recent Commit">';
              for (const c of currentCommits.slice(1, 10)) {
                const sub = c.subject.length > 42 ? c.subject.slice(0, 41) + '…' : c.subject;
                opts += '<option value="' + esc('commit:' + c.sha + '..HEAD') + '">' +
                  esc(c.sha + '..HEAD · ' + sub) + '</option>';
              }
              opts += '</optgroup>';
            }

            refSelect.innerHTML = opts;

            // Smart default: if on a non-default branch, pick branch diff; else try working if dirty, else head3/head1
            const selectedOption = repoSelect.options[repoSelect.selectedIndex];
            const isDirty = selectedOption && selectedOption.getAttribute('data-dirty') === '1';
            const branchPreset = currentPresets.find((p) => p.id.startsWith('branch:'));
            const head3Preset = currentPresets.find((p) => p.id === 'head3');
            const head1Preset = currentPresets.find((p) => p.id === 'head1');

            if (branchPreset) refSelect.value = branchPreset.id;
            else if (isDirty) refSelect.value = 'working';
            else if (head3Preset) refSelect.value = head3Preset.id;
            else if (head1Preset) refSelect.value = head1Preset.id;

            await runCurrentAnalysis();
          } catch (err) {
            setLiveStatus(err.message || 'Failed to read repo refs', true);
          }
        }

        async function scanRepos(rootDir, preferPath) {
          setLiveStatus('Scanning repos…', false);
          try {
            const data = await apiGet('/api/repos?root=' + encodeURIComponent(rootDir));
            const repos = data.repos || [];
            if (repos.length === 0) {
              repoSelect.innerHTML = '<option value="">No Git repos found in folder</option>';
              setLiveStatus('No .git repos found in ' + data.root, true);
              return;
            }
            repoSelect.innerHTML = repos.map((r) => {
              const dirtyTag = r.dirtyCount > 0 ? ' · ' + r.dirtyCount + ' modified' : '';
              return '<option value="' + esc(r.path) + '" data-dirty="' + (r.dirtyCount > 0 ? '1' : '0') + '">' +
                esc(r.name + ' (' + r.branch + dirtyTag + ')') + '</option>';
            }).join('');

            const target = preferPath || LIVE.initialRepo;
            if (target) {
              const match = repos.find((r) => r.path.toLowerCase() === target.toLowerCase());
              if (match) repoSelect.value = match.path;
            }
            await loadRefsForRepo(repoSelect.value);
          } catch (err) {
            setLiveStatus(err.message || 'Failed to scan folder', true);
          }
        }

        repoSelect.addEventListener('change', () => loadRefsForRepo(repoSelect.value));
        refSelect.addEventListener('change', () => runCurrentAnalysis());
        refreshBtn.addEventListener('click', () => runCurrentAnalysis());

        scanBtn.addEventListener('click', () => {
          const val = scanInput.value.trim();
          if (val) scanRepos(val, val);
        });
        scanInput.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            const val = scanInput.value.trim();
            if (val) scanRepos(val, val);
          }
        });

        copyMdBtn.addEventListener('click', async () => {
          if (!latestMarkdown) return;
          try {
            await navigator.clipboard.writeText(latestMarkdown);
            copyMdBtn.textContent = '✓ Copied';
            setTimeout(() => { copyMdBtn.textContent = 'Copy PR MD'; }, 1600);
          } catch {
            setLiveStatus('Clipboard unavailable', true);
          }
        });

        document.addEventListener('keydown', (ev) => {
          if (ev.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ev.target.tagName)) return;
          if (ev.key === 'r') runCurrentAnalysis();
        });

        await scanRepos(LIVE.defaultScanRoot || '', LIVE.initialRepo);
      }

      if (LIVE) {
        renderAll();
        initLiveStudio();
      } else {
        renderAll();
      }
    })();
  </script>
</body>
</html>
`;
}
