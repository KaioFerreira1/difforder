import path from 'node:path';
import { matchesAnyGlob } from './config.js';
import { classifyLayer, getLayerRank, normalizePosixPath } from './layers.js';
import { extractCSharpNamespace } from './resolvers/csharp.js';
import { getResolverForFile } from './resolvers/index.js';
import { extractJvmPackage } from './resolvers/jvm.js';
import { indexModules } from './resolvers/modules.js';
import { extractPhpNamespace } from './resolvers/php.js';
import type {
  BlastRadiusEntry,
  ChangedFileInput,
  CycleGroup,
  DependencyEdge,
  ResolverContext,
  TsConfigPaths
} from './types.js';

export interface RepoDependencyGraph {
  importsMap: Map<string, DependencyEdge[]>;
  dependentsMap: Map<string, Set<string>>;
  exportsMap: Map<string, string[]>;
  languageMap: Map<string, string>;
}

function stripJsonCommentsAndTrailingCommas(raw: string): string {
  let out = '';
  let inString = false;
  let i = 0;

  while (i < raw.length) {
    const ch = raw[i]!;
    if (inString) {
      out += ch;
      if (ch === '\\' && i + 1 < raw.length) {
        out += raw[i + 1]!;
        i += 2;
        continue;
      }
      if (ch === '"') inString = false;
      i++;
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      i++;
      continue;
    }

    if (ch === '/' && raw[i + 1] === '/') {
      i += 2;
      while (i < raw.length && raw[i] !== '\n') i++;
      continue;
    }

    if (ch === '/' && raw[i + 1] === '*') {
      i += 2;
      while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i++;
      i += 2;
      continue;
    }

    out += ch;
    i++;
  }

  return out.replace(/,\s*([}\]])/g, '$1');
}

export function loadTsConfigPaths(
  allFiles: Set<string>,
  readFile: (relPath: string) => string | null
): TsConfigPaths | undefined {
  const candidates = ['tsconfig.json', 'tsconfig.base.json', 'jsconfig.json'];
  for (const cfgFile of candidates) {
    if (!allFiles.has(cfgFile)) continue;
    const raw = readFile(cfgFile);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(stripJsonCommentsAndTrailingCommas(raw)) as {
        compilerOptions?: {
          baseUrl?: string;
          paths?: Record<string, string[]>;
        };
      };
      const baseUrl = normalizePosixPath(parsed.compilerOptions?.baseUrl ?? '.');
      const rawPaths = parsed.compilerOptions?.paths ?? {};
      const paths = Object.entries(rawPaths).map(([pattern, targets]) => ({
        pattern,
        targets: Array.isArray(targets) ? targets : []
      }));
      if (paths.length > 0 || baseUrl !== '.') {
        return { baseUrl, paths };
      }
    } catch {
      // Malformed tsconfig should never crash analysis
    }
  }
  return undefined;
}

export function loadGoModulePath(
  allFiles: Set<string>,
  readFile: (relPath: string) => string | null
): string | null {
  if (!allFiles.has('go.mod')) return null;
  const raw = readFile('go.mod');
  if (!raw) return null;
  const match = /^\s*module\s+([^\s]+)/m.exec(raw);
  return match ? match[1]! : null;
}

export function loadWorkspacePackages(
  allFiles: Set<string>,
  readFile: (relPath: string) => string | null
): Map<string, string> {
  const map = new Map<string, string>();
  for (const file of allFiles) {
    if (file === 'package.json' || !file.endsWith('/package.json')) continue;
    if (file.includes('node_modules/')) continue;
    const raw = readFile(file);
    if (!raw) continue;
    try {
      const pkg = JSON.parse(raw) as {
        name?: string;
        main?: string;
        module?: string;
        exports?: unknown;
      };
      if (!pkg.name) continue;
      const pkgDir = path.posix.dirname(file);
      const preferredEntries = [
        path.posix.join(pkgDir, 'src/index.ts'),
        path.posix.join(pkgDir, 'src/index.tsx'),
        path.posix.join(pkgDir, 'src/index.js'),
        path.posix.join(pkgDir, 'index.ts'),
        path.posix.join(pkgDir, 'index.js')
      ];
      let chosen = preferredEntries.find((candidate) => allFiles.has(candidate));
      if (!chosen && typeof pkg.main === 'string') {
        chosen = normalizePosixPath(path.posix.join(pkgDir, pkg.main));
      }
      if (chosen) {
        map.set(pkg.name, chosen);
      }
    } catch {
      // Ignore malformed package.json
    }
  }
  return map;
}

export function buildCSharpNamespaceMap(
  allFiles: Set<string>,
  readFile: (relPath: string) => string | null
): Map<string, string[]> | undefined {
  const csFiles = Array.from(allFiles).filter((f) => f.endsWith('.cs'));
  if (csFiles.length === 0) return undefined;

  const map = new Map<string, string[]>();
  for (const file of csFiles) {
    const content = readFile(file);
    if (!content) continue;
    const ns = extractCSharpNamespace(content);
    if (!ns) continue;
    const list = map.get(ns) ?? [];
    list.push(file);
    map.set(ns, list);
  }
  return map;
}

export function buildJvmPackageMap(
  allFiles: Set<string>,
  readFile: (relPath: string) => string | null
): Map<string, string[]> | undefined {
  const jvmFiles = Array.from(allFiles).filter(
    (f) => f.endsWith('.java') || f.endsWith('.kt') || f.endsWith('.kts')
  );
  if (jvmFiles.length === 0) return undefined;

  const map = new Map<string, string[]>();
  for (const file of jvmFiles) {
    const content = readFile(file);
    if (!content) continue;
    const pkg = extractJvmPackage(content);
    if (!pkg) continue;
    const list = map.get(pkg) ?? [];
    list.push(file);
    map.set(pkg, list);
  }
  return map;
}

export function loadPhpPsr4Map(
  allFiles: Set<string>,
  readFile: (relPath: string) => string | null
): Map<string, string> | undefined {
  if (!allFiles.has('composer.json')) return undefined;
  const raw = readFile('composer.json');
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as {
      autoload?: { 'psr-4'?: Record<string, string | string[]> };
      'autoload-dev'?: { 'psr-4'?: Record<string, string | string[]> };
    };
    const map = new Map<string, string>();
    const sections = [parsed.autoload?.['psr-4'], parsed['autoload-dev']?.['psr-4']];
    for (const section of sections) {
      if (!section) continue;
      for (const [prefix, dirVal] of Object.entries(section)) {
        const dir = Array.isArray(dirVal) ? dirVal[0] : dirVal;
        if (typeof dir === 'string') {
          map.set(prefix, normalizePosixPath(dir));
        }
      }
    }
    return map.size > 0 ? map : undefined;
  } catch {
    return undefined;
  }
}

export function buildPhpNamespaceMap(
  allFiles: Set<string>,
  readFile: (relPath: string) => string | null
): Map<string, string[]> | undefined {
  const phpFiles = Array.from(allFiles).filter((f) => f.endsWith('.php'));
  if (phpFiles.length === 0) return undefined;

  const map = new Map<string, string[]>();
  for (const file of phpFiles) {
    const content = readFile(file);
    if (!content) continue;
    const ns = extractPhpNamespace(content);
    if (!ns) continue;
    const list = map.get(ns) ?? [];
    list.push(file);
    map.set(ns, list);
  }
  return map;
}

export function buildDependencyGraph(
  repoRoot: string,
  allFiles: Set<string>,
  readFile: (relPath: string) => string | null
): RepoDependencyGraph {
  const importsMap = new Map<string, DependencyEdge[]>();
  const dependentsMap = new Map<string, Set<string>>();
  const exportsMap = new Map<string, string[]>();
  const languageMap = new Map<string, string>();

  const ctx: ResolverContext = {
    repoRoot,
    allFiles,
    readFile,
    tsconfigPaths: loadTsConfigPaths(allFiles, readFile),
    goModulePath: loadGoModulePath(allFiles, readFile),
    workspacePackages: loadWorkspacePackages(allFiles, readFile),
    csharpNamespaceMap: buildCSharpNamespaceMap(allFiles, readFile),
    jvmPackageMap: buildJvmPackageMap(allFiles, readFile),
    phpPsr4Map: loadPhpPsr4Map(allFiles, readFile),
    phpNamespaceMap: buildPhpNamespaceMap(allFiles, readFile)
  };
  indexModules(ctx);

  for (const file of allFiles) {
    const resolver = getResolverForFile(file);
    if (!resolver) continue;

    const content = readFile(file);
    if (content === null) continue;

    const parsed = resolver.parse(content, file);
    languageMap.set(file, parsed.language);
    exportsMap.set(file, parsed.exports);

    const edges: DependencyEdge[] = [];
    const seenTargets = new Set<string>();

    for (const imp of parsed.imports) {
      const resolvedTargets = resolver.resolve(imp.specifier, file, ctx);
      for (const target of resolvedTargets) {
        if (target === file || seenTargets.has(target)) continue;
        seenTargets.add(target);
        edges.push({
          from: file,
          to: target,
          specifier: imp.specifier,
          isTypeOnly: imp.isTypeOnly
        });

        let depSet = dependentsMap.get(target);
        if (!depSet) {
          depSet = new Set<string>();
          dependentsMap.set(target, depSet);
        }
        depSet.add(file);
      }
    }

    importsMap.set(file, edges);
  }

  return {
    importsMap,
    dependentsMap,
    exportsMap,
    languageMap
  };
}

/**
 * Tarjan's Strongly Connected Components (SCC) algorithm.
 * Returns components in deterministic order; any SCC with >1 file represents a circular dependency.
 */
export function findStronglyConnectedComponents(
  nodes: string[],
  adjacency: Map<string, string[]>
): string[][] {
  let indexCounter = 0;
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const components: string[][] = [];

  const sortedNodes = [...nodes].sort();

  // An explicit DFS stack keeps Tarjan safe for very long chains. A frame
  // stays active until all descendants have propagated their low links.
  const frames: Array<{ node: string; neighbors: string[]; next: number }> = [];
  function enter(node: string): void {
    indices.set(node, indexCounter);
    lowlink.set(node, indexCounter++);
    stack.push(node);
    onStack.add(node);
    frames.push({ node, neighbors: [...(adjacency.get(node) ?? [])].sort(), next: 0 });
  }

  for (const root of sortedNodes) {
    if (indices.has(root)) continue;
    enter(root);
    while (frames.length) {
      const frame = frames[frames.length - 1]!;
      const node = frame.node;
      if (frame.next < frame.neighbors.length) {
        const target = frame.neighbors[frame.next++]!;
        if (!indices.has(target)) enter(target);
        else if (onStack.has(target)) {
          lowlink.set(node, Math.min(lowlink.get(node)!, indices.get(target)!));
        }
        continue;
      }

      frames.pop();
      const parent = frames[frames.length - 1]?.node;
      if (parent !== undefined) {
        lowlink.set(parent, Math.min(lowlink.get(parent)!, lowlink.get(node)!));
      }
      if (lowlink.get(node) === indices.get(node)) {
        const component: string[] = [];
        let member: string;
        do {
          member = stack.pop()!;
          onStack.delete(member);
          component.push(member);
        } while (member !== node);
        components.push(component.sort());
      }
    }
  }

  return components;
}

export interface TopoSortOutput {
  orderedPaths: string[];
  cycles: CycleGroup[];
  fileToCycleId: Map<string, number>;
  depthByFile: Map<string, number>;
  internalEdges: DependencyEdge[];
}

/**
 * Computes a deterministic bottom-up topological reading order over changed files:
 * If file A imports file B, then B is guaranteed to appear before A (unless A and B
 * are mutually recursive in a strongly connected component).
 *
 * Ties among ready nodes are broken by prioritize globs -> architectural layer -> fan-in -> diff size -> path.
 */
export function computeTopologicalOrder(
  changedFiles: ChangedFileInput[],
  graph: RepoDependencyGraph,
  prioritizePatterns?: string[]
): TopoSortOutput {
  const fileMap = new Map<string, ChangedFileInput>();
  for (const f of changedFiles) {
    fileMap.set(normalizePosixPath(f.path), f);
  }

  const allChangedPaths = Array.from(fileMap.keys());
  const changedSet = new Set(allChangedPaths);

  // Separate generated/lockfiles so they are always placed at the end
  const reviewablePaths: string[] = [];
  const generatedPaths: string[] = [];
  for (const p of allChangedPaths) {
    if (classifyLayer(p) === 'generated') {
      generatedPaths.push(p);
    } else {
      reviewablePaths.push(p);
    }
  }
  generatedPaths.sort();

  const reviewableSet = new Set(reviewablePaths);

  // Internal dependency edges among changed files (`from` imports `to`)
  const internalEdges: DependencyEdge[] = [];
  const importAdj = new Map<string, string[]>();

  for (const p of reviewablePaths) {
    const edges = graph.importsMap.get(p) ?? [];
    const targets: string[] = [];
    for (const edge of edges) {
      if (reviewableSet.has(edge.to)) {
        internalEdges.push(edge);
        targets.push(edge.to);
      }
    }
    importAdj.set(p, targets);
  }

  // Detect cycles via Tarjan SCC
  const sccs = findStronglyConnectedComponents(reviewablePaths, importAdj);
  const nodeToScc = new Map<string, number>();
  const cycles: CycleGroup[] = [];
  const fileToCycleId = new Map<string, number>();

  sccs.forEach((members, sccIdx) => {
    for (const m of members) {
      nodeToScc.set(m, sccIdx);
    }
    if (members.length > 1) {
      const cycleId = cycles.length + 1;
      cycles.push({ id: cycleId, files: members });
      for (const m of members) {
        fileToCycleId.set(m, cycleId);
      }
    }
  });

  // Build prerequisite DAG between SCCs:
  // If `from` imports `to`, then `scc(to)` MUST be read BEFORE `scc(from)` => edge `scc(to) -> scc(from)`.
  const sccNext = new Map<number, Set<number>>();
  const inDegree = new Map<number, number>();
  for (let i = 0; i < sccs.length; i++) {
    sccNext.set(i, new Set());
    inDegree.set(i, 0);
  }

  for (const edge of internalEdges) {
    const fromScc = nodeToScc.get(edge.from)!;
    const toScc = nodeToScc.get(edge.to)!;
    if (fromScc === toScc) continue;
    const nextSet = sccNext.get(toScc)!;
    if (!nextSet.has(fromScc)) {
      nextSet.add(fromScc);
      inDegree.set(fromScc, (inDegree.get(fromScc) ?? 0) + 1);
    }
  }

  // Precompute metrics per file for tie-breaking
  const filePriorityKey = (p: string): {
    pinned: number;
    layerRank: number;
    fanIn: number;
    churn: number;
    path: string;
  } => {
    const info = fileMap.get(p)!;
    const pinned = matchesAnyGlob(p, prioritizePatterns) ? 0 : 1;
    const layerRank = getLayerRank(classifyLayer(p));
    const totalDependents = graph.dependentsMap.get(p)?.size ?? 0;
    const inDiffDependents = Array.from(graph.dependentsMap.get(p) ?? []).filter((d) =>
      changedSet.has(d)
    ).length;
    // Weight in-diff dependents slightly more than untouched dependents
    const fanIn = inDiffDependents * 3 + totalDependents;
    const churn = info.additions + info.deletions;
    return { pinned, layerRank, fanIn, churn, path: p };
  };

  const compareFile = (a: string, b: string): number => {
    const ka = filePriorityKey(a);
    const kb = filePriorityKey(b);
    if (ka.pinned !== kb.pinned) return ka.pinned - kb.pinned;
    if (ka.layerRank !== kb.layerRank) return ka.layerRank - kb.layerRank;
    if (ka.fanIn !== kb.fanIn) return kb.fanIn - ka.fanIn;
    if (ka.churn !== kb.churn) return ka.churn - kb.churn;
    return ka.path.localeCompare(kb.path);
  };

  const sccPriorityKey = (sccIdx: number): {
    minPinned: number;
    minLayerRank: number;
    maxFanIn: number;
    totalChurn: number;
    firstPath: string;
  } => {
    const members = sccs[sccIdx]!;
    let minPinned = 1;
    let minLayerRank = Number.POSITIVE_INFINITY;
    let maxFanIn = 0;
    let totalChurn = 0;
    for (const m of members) {
      const k = filePriorityKey(m);
      if (k.pinned < minPinned) minPinned = k.pinned;
      if (k.layerRank < minLayerRank) minLayerRank = k.layerRank;
      if (k.fanIn > maxFanIn) maxFanIn = k.fanIn;
      totalChurn += k.churn;
    }
    return {
      minPinned,
      minLayerRank,
      maxFanIn,
      totalChurn,
      firstPath: members[0]!
    };
  };

  // Priorities depend only on the input graph. Compute them once, then keep
  // ready components in a binary min-heap even for wide independent diffs.
  const priorities = sccs.map((_, index) => sccPriorityKey(index));
  const compareScc = (a: number, b: number): number => {
    const ka = priorities[a]!;
    const kb = priorities[b]!;
    return ka.minPinned - kb.minPinned || ka.minLayerRank - kb.minLayerRank ||
      kb.maxFanIn - ka.maxFanIn || kb.totalChurn - ka.totalChurn ||
      ka.firstPath.localeCompare(kb.firstPath);
  };
  const ready: number[] = [];
  function enqueue(id: number): void {
    let i = ready.length;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (compareScc(ready[parent]!, id) <= 0) break;
      ready[i] = ready[parent]!;
      i = parent;
    }
    ready[i] = id;
  }

  function dequeue(): number {
    const first = ready[0]!;
    const last = ready.pop()!;
    if (!ready.length) return first;
    let i = 0;
    while (2 * i + 1 < ready.length) {
      let child = 2 * i + 1;
      if (child + 1 < ready.length && compareScc(ready[child + 1]!, ready[child]!) < 0) child++;
      if (compareScc(last, ready[child]!) <= 0) break;
      ready[i] = ready[child]!;
      i = child;
    }
    ready[i] = last;
    return first;
  }
  const sccDepth = new Map<number, number>();
  for (let i = 0; i < sccs.length; i++) {
    sccDepth.set(i, 0);
    if ((inDegree.get(i) ?? 0) === 0) {
      enqueue(i);
    }
  }

  const orderedPaths: string[] = [];
  const depthByFile = new Map<string, number>();

  while (ready.length > 0) {
    const current = dequeue();
    const currentDepth = sccDepth.get(current) ?? 0;
    const members = [...sccs[current]!].sort(compareFile);
    for (const m of members) {
      orderedPaths.push(m);
      depthByFile.set(m, currentDepth);
    }

    for (const nextScc of sccNext.get(current) ?? []) {
      const prevDepth = sccDepth.get(nextScc) ?? 0;
      if (currentDepth + 1 > prevDepth) {
        sccDepth.set(nextScc, currentDepth + 1);
      }
      const deg = (inDegree.get(nextScc) ?? 1) - 1;
      inDegree.set(nextScc, deg);
      if (deg === 0) {
        enqueue(nextScc);
      }
    }
  }

  // Append generated/lockfiles at the end
  let maxDepth = 0;
  for (const depth of depthByFile.values()) maxDepth = Math.max(maxDepth, depth);
  for (const gp of generatedPaths) {
    orderedPaths.push(gp);
    depthByFile.set(gp, maxDepth + 1);
  }

  return {
    orderedPaths,
    cycles,
    fileToCycleId,
    depthByFile,
    internalEdges
  };
}

/**
 * Counts how many dependency edges (`from` imports `to`) appear "backwards" in a given
 * review order — i.e., the consumer is read BEFORE its dependency.
 */
export function countDependencyInversions(
  order: string[],
  internalEdges: DependencyEdge[]
): number {
  const pos = new Map<string, number>();
  order.forEach((p, idx) => pos.set(p, idx));

  let inversions = 0;
  for (const edge of internalEdges) {
    const consumerPos = pos.get(edge.from);
    const depPos = pos.get(edge.to);
    if (consumerPos !== undefined && depPos !== undefined && consumerPos < depPos) {
      inversions++;
    }
  }
  return inversions;
}

/**
 * BFS over reverse dependency edges (`dependentsMap`) to find untouched files in the
 * repository that depend directly (distance 1) or transitively (distance <= maxDepth)
 * on the changed files.
 */
export function computeBlastRadius(
  changedPaths: Set<string>,
  graph: RepoDependencyGraph,
  maxDepth = 2
): BlastRadiusEntry[] {
  if (maxDepth <= 0) return [];
  const visitedDistance = new Map<string, number>();
  const directTriggers = new Map<string, Set<string>>();
  let frontier = [...changedPaths];
  // Finish each level before propagating it so diamonds preserve every
  // equally short cause, independent of input order.
  for (let distance = 1; distance <= maxDepth && frontier.length; distance++) {
    const next: string[] = [];
    for (const file of frontier) {
      const roots = directTriggers.get(file) ?? [file];
      for (const dep of graph.dependentsMap.get(file) ?? []) {
        if (changedPaths.has(dep) || (visitedDistance.get(dep) ?? distance) < distance) continue;
        if (!visitedDistance.has(dep)) {
          visitedDistance.set(dep, distance);
          directTriggers.set(dep, new Set());
          next.push(dep);
        }
        const triggers = directTriggers.get(dep)!;
        for (const root of roots) triggers.add(root);
      }
    }
    frontier = next;
  }

  const entries: BlastRadiusEntry[] = [];
  for (const [file, distance] of visitedDistance.entries()) {
    entries.push({
      path: file,
      directDepsChanged: Array.from(directTriggers.get(file) ?? []).sort(),
      distance,
      layer: classifyLayer(file)
    });
  }

  entries.sort((a, b) => {
    if (a.distance !== b.distance) return a.distance - b.distance;
    if (a.directDepsChanged.length !== b.directDepsChanged.length) {
      return b.directDepsChanged.length - a.directDepsChanged.length;
    }
    const rankDiff = getLayerRank(a.layer) - getLayerRank(b.layer);
    if (rankDiff !== 0) return rankDiff;
    return a.path.localeCompare(b.path);
  });

  return entries;
}
