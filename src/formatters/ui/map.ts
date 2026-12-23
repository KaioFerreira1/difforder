import type { AnalysisResult } from '../../types.js';

export interface MapOptions {
  prefs: import('../../preferences.js').Values;
  selected: string;
  alpha: boolean;
  impact: boolean;
  zoom: number;
  escape: (text: string) => string;
}

/** Compact layout for a review. Draw simple adjacent links through the
 * middle and route long links along the outer tracks, clear of node labels. */
export function drawMap(container: HTMLElement, data: Pick<AnalysisResult, 'steps' | 'edges' | 'blastRadius'>, options: MapOptions): void {
  const { escape: esc, alpha, impact, selected, zoom } = options;
  const parent = container.parentElement!;
  const prefs = options.prefs;
  const vertical = prefs['graph.direction'] === 'vertical';
  const spacing = prefs['graph.spacing'] === 'spacious' ? 1.35 : prefs['graph.spacing'] === 'compact' ? .8 : 1;
  const filename = (file: string) => {
    const base = file.split('/').pop()!;
    return prefs['graph.extensions'] ? base : base.replace(/\.[^.]+$/, '') || base;
  };
  const steps = data.steps.filter((step) => !step.generated);
  if (alpha) steps.sort((a, b) => a.path.localeCompare(b.path));
  const nodes = steps.map((s, i) => ({
    path: s.path, layer: String(s.layer), depth: alpha ? Math.floor(i / 2) : s.topologicalDepth,
    label: (prefs['graph.status'] ? s.status + '  ' : '') + filename(s.path), alert: !!prefs['review.risks'] && s.risks.some((risk) => risk.severity === 'high')
  }));
  const edges = data.edges.map((edge) => ({ from: edge.to, to: edge.from, external: false }));
  const depths = new Map(nodes.map((node) => [node.path, node.depth]));
  const maxDepth = nodes.reduce((max, node) => Math.max(max, node.depth), 0);
  if (impact) {
    for (const entry of data.blastRadius.filter((b) => b.distance === 1)) {
      nodes.push({ path: entry.path, layer: 'outside', depth: maxDepth + 1, label: filename(entry.path), alert: false });
      for (const path of entry.directDepsChanged) edges.push({ from: path, to: entry.path, external: true });
    }
  }
  const columns: (typeof nodes)[] = [];
  for (const node of nodes) (columns[node.depth] ??= []).push(node);
  const compact = columns.filter(Boolean);
  const n = compact.length;
  const width = Math.max(200, parent.clientWidth);
  const height = Math.max(120, parent.clientHeight);
  const widths = compact.map((col) => Math.min(208, col.reduce((w, node) =>
    Math.max(w, 43 + node.label.length * 7.5 + (node.alert ? 14 : 0)), 105)));
  const rows = compact.reduce((size, col) => Math.max(size, col.length), 0);
  const stride = Math.max(105, ...widths) + 24 * spacing;
  const minGap = 44 * spacing;
  const natural = vertical ? rows * stride + 64 : widths.reduce((sum, w) => sum + w, 0) + (n - 1) * minGap + 52;
  const scale = Math.max(.75, Math.min(1, width / natural)) * zoom;
  const gap = Math.max(minGap, Math.min(105 * spacing, (width / scale - natural) / Math.max(1, n - 1) + minGap));
  const fullWidth = vertical ? natural : natural + (gap - minGap) * Math.max(0, n - 1);
  const w = Math.max(width / scale, fullWidth);
  const levels = vertical ? n : rows;
  const stepY = Math.max(40, (vertical ? 78 : 48) * spacing, Math.min(110, (height / scale - 100) / Math.max(1, levels - 1)));
  const h = Math.max(height / scale, 100 + (levels - 1) * stepY);
  type Box = { x: number; y: number; w: number; index: number };
  const boxes = new Map<string, Box>();
  let x = (w - fullWidth) / 2 + 26;
  const buttons: string[] = [];
  for (const [d, column] of compact.entries()) {
    const colWidth = widths[d]!;
    for (const [r, node] of column.entries()) {
      const offset = r - (column.length - 1) / 2;
      const y = h / 2 + (vertical ? d - (n - 1) / 2 : offset) * stepY;
      if (vertical) x = w / 2 + offset * stride - colWidth / 2;
      const index = boxes.size;
      boxes.set(node.path, { x, y, w: colWidth, index });
      const key = node.layer === 'outside' ? 'data-affected' : 'data-jump';
      buttons.push(`<button class="node layer-${node.layer}" data-index="${index}" ${key}="${esc(node.path)}"
        title="${esc(node.path)}" aria-current="${selected === node.path}"
        style="left:${x}px;top:${y - 17}px;width:${colWidth}px">
        <i></i><span>${esc(node.label)}</span>${node.alert ? '<b>!</b>' : ''}</button>`);
    }
    x += colWidth + gap;
  }

  const links: string[] = [];
  const up = new Map<number, number[]>(), down = new Map<number, number[]>();
  const connect = (graph: Map<number, number[]>, a: number, b: number) => {
    const list = graph.get(a) ?? [];
    list.push(b);
    graph.set(a, list);
  };
  for (const edge of edges) {
    const a = boxes.get(edge.from), b = boxes.get(edge.to);
    if (!a || !b) continue;
    connect(down, a.index, b.index);
    connect(up, b.index, a.index);
    const reverse = alpha && b.index < a.index;
    const same = b.x === a.x;
    const far = Math.abs((depths.get(edge.to) ?? maxDepth + 1) - (depths.get(edge.from) ?? 0)) > 1;
    const start = a.x + (reverse && !same ? 0 : a.w);
    const end = b.x + (reverse || same ? b.w : 0);
    const mid = (start + end) / 2;
    let d = `M${start},${a.y}`;
    if (vertical) {
      const x1 = a.x + a.w / 2, x2 = b.x + b.w / 2;
      const sign = a.y <= b.y ? 1 : -1;
      const y1 = a.y + sign * 17, y2 = b.y - sign * 17;
      const track = (y1 + y2) / 2;
      const lane = 10 + ((a.index + b.index) % 4) * 6;
      const side = x2 < w / 2 || (x2 === w / 2 && b.index % 2 === 0) ? lane : w - lane;
      const turn = Math.min(24, (stepY - 34) * .46) * sign;
      const inset = side < w / 2 ? 20 : -20;
      d = a.y === b.y ? `M${x1},${y1} Q${(x1+x2)/2},${a.y+50} ${x2},${y1}`
        : far ? `M${x1},${y1} Q${x1},${y1+turn} ${x1-inset},${y1+turn} H${side+inset}
          Q${side},${y1+turn} ${side},${y1+2*turn} V${y2-2*turn}
          Q${side},${y2-turn} ${side+inset},${y2-turn} H${x2-inset} Q${x2},${y2-turn} ${x2},${y2}`
        : `M${x1},${y1} C${x1},${track} ${x2},${track} ${x2},${y2}`;
    } else if (same) {
      d += ` C${start + 26},${a.y} ${end + 26},${b.y} ${end},${b.y}`;
    } else if (far) {
      const track = Math.max(0, (h - (rows - 1) * stepY - 140) / 2) + 10 + ((a.index + b.index) % 4) * 5;
      const y = b.y < h / 2 || (b.y === h / 2 && a.index % 2 === 0) ? track : h - track;
      const bend = reverse ? -22 : 22;
      d += ` C${start + bend},${a.y} ${start + bend},${y} ${start + bend * 2},${y} H${end - bend * 2} C${end - bend},${y} ${end - bend},${b.y} ${end},${b.y}`;
    } else {
      d += ` C${mid},${a.y} ${mid},${b.y} ${end},${b.y}`;
    }
    links.push(`<path class="flow${far ? ' indirect' : ''}${reverse ? ' reverse' : ''}${edge.external ? ' external' : ''}"
      data-a="${a.index}" data-b="${b.index}" d="${d}" marker-end="url(#tip)"/>`);
  }
  container.style.width = Math.floor(w * scale) + 'px';
  container.style.height = Math.floor(h * scale) + 'px';
  container.innerHTML = `<div class="plot" style="width:${w}px;height:${h}px;transform:scale(${scale})">
    <svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs><marker id="tip" orient="auto" markerWidth="6" markerHeight="6" refX="5" refY="3" markerUnits="userSpaceOnUse"><path d="M0 0L6 3L0 6Z" fill="currentColor"/></marker></defs>${links.join('')}</svg>
    ${buttons.join('')}</div>`;

  const items = Array.from(container.querySelectorAll<HTMLButtonElement>('.node'));
  const lines = Array.from(container.querySelectorAll<SVGPathElement>('.flow'));
  const active = boxes.get(selected);
  function focus(index?: number) {
    const chain = new Set<number>();
    if (index !== undefined) {
      for (const graph of [up, down]) {
        const queue = new Set([index]);
        for (const current of queue) {
          chain.add(current);
          for (const next of graph.get(current) ?? []) queue.add(next);
        }
      }
    }
    for (const [i, item] of items.entries()) item.classList.toggle('muted', !!prefs['graph.dim'] && chain.size > 0 && !chain.has(i));
    for (const line of lines) {
      const a = Number(line.dataset.a), b = Number(line.dataset.b);
      line.classList.toggle('traced', !!prefs['graph.highlight'] && chain.has(a) && chain.has(b));
      line.classList.toggle('direct', !!prefs['graph.highlight'] && (a === index || b === index) && !line.classList.contains('indirect'));
      line.classList.toggle('muted', !!prefs['graph.dim'] && chain.size > 0 && (!chain.has(a) || !chain.has(b)));
    }
  }
  for (const [i, item] of items.entries()) {
    item.onmouseenter = item.onfocus = () => focus(i);
    item.onmouseleave = item.onblur = () => focus(active?.index);
  }
  focus(active?.index);
  parent.parentElement!.querySelector('.mini-map')?.remove();
  parent.onscroll = null;
  if (prefs['graph.minimap'] && (w * scale > width + 1 || h * scale > height + 1)) {
    const map = document.createElement('button');
    map.className = 'mini-map';
    map.setAttribute('aria-label', 'Center graph viewport');
    map.innerHTML = Array.from(boxes.values()).map((b) => `<b class="${b === active ? 'current' : ''}"
      style="left:${100*b.x/w}%;top:${100*b.y/h}%;width:${100*b.w/w}%"></b>`).join('') + '<span></span>';
    parent.after(map);
    const viewport = map.querySelector('span')!;
    const sync = () => {
      viewport.style.cssText = `width:${100*width/(w*scale)}%;height:${100*height/(h*scale)}%;left:${100*parent.scrollLeft/(w*scale)}%;top:${100*parent.scrollTop/(h*scale)}%`;
    };
    sync();
    parent.onscroll = sync;
    map.onclick = (e) => {
      const box = map.getBoundingClientRect();
      parent.scrollTo((e.detail ? (e.clientX - box.left) / box.width : .5) * w * scale - width / 2,
        (e.detail ? (e.clientY - box.top) / box.height : .5) * h * scale - height / 2);
    };
  }
  if (active) {
    if (active.x * scale < parent.scrollLeft || (active.x + active.w) * scale > parent.scrollLeft + width) {
      parent.scrollLeft = (active.x + active.w / 2) * scale - width / 2;
    }
    if ((active.y - 20) * scale < parent.scrollTop || (active.y + 20) * scale > parent.scrollTop + height) {
      parent.scrollTop = active.y * scale - height / 2;
    }
  }
}
