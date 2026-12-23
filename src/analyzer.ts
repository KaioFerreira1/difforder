import path from 'node:path';
import { loadDifforderConfig, matchesAnyGlob } from './config.js';
import {
  getAnalysisSnapshot,
  getChangedFilesFromGit,
  getRepoRoot
} from './git.js';
import {
  buildDependencyGraph,
  computeBlastRadius,
  computeTopologicalOrder,
  countDependencyInversions
} from './graph.js';
import {
  LAYER_METADATA,
  classifyLayer,
  estimateReadingMinutes,
  isGeneratedFile,
  normalizePosixPath
} from './layers.js';
import { collectRiskSignals, detectBreakingExports } from './risks.js';
import type {
  AnalysisOptions,
  AnalysisResult,
  ChangedFileInput,
  DifforderConfig,
  OrderedStep,
  ReviewPhase
} from './types.js';

function buildStepReason(
  step: Omit<OrderedStep, 'reason'>,
  cycleFiles: string[]
): string {
  if (step.generated) {
    return 'Generated artifact or lockfile — safe to skim last';
  }
  if (step.cycleId !== null && cycleFiles.length > 1) {
    const others = cycleFiles
      .filter((f) => f !== step.path)
      .map((f) => path.posix.basename(f))
      .slice(0, 3);
    return `Circular dependency group with ${others.join(', ')}`;
  }

  const parts: string[] = [];

  if (step.dependedByInDiff.length > 0 && step.dependsOnInDiff.length === 0) {
    parts.push(
      `Foundation — imported by ${step.dependedByInDiff.length} changed ${
        step.dependedByInDiff.length === 1 ? 'file' : 'files'
      }`
    );
  } else if (step.dependsOnInDiff.length > 0) {
    const depNames = step.dependsOnInDiff
      .slice(0, 2)
      .map((p) => path.posix.basename(p));
    const extra =
      step.dependsOnInDiff.length > 2 ? ` +${step.dependsOnInDiff.length - 2} more` : '';
    parts.push(`Builds on ${depNames.join(', ')}${extra}`);
  } else {
    parts.push(LAYER_METADATA[step.layer].label);
  }

  if (step.untouchedDependentsCount > 0) {
    parts.push(
      `impacts ${step.untouchedDependentsCount} untouched ${
        step.untouchedDependentsCount === 1 ? 'file' : 'files'
      }`
    );
  }

  if (step.removedExports.length > 0) {
    parts.push(`removed exports: ${step.removedExports.slice(0, 3).join(', ')}`);
  }

  return parts.join(' • ');
}

function getPhaseBucket(layer: OrderedStep['layer']): {
  id: string;
  order: number;
  title: string;
  description: string;
} {
  switch (layer) {
    case 'config':
    case 'types':
      return {
        id: 'foundations',
        order: 0,
        title: 'Foundations, Config & Contracts',
        description: 'Schemas, manifests, and shared types imported by downstream modules.'
      };
    case 'core':
      return {
        id: 'core',
        order: 1,
        title: 'Core Logic & Domain',
        description: 'Core modules and internal utilities in bottom-up dependency order.'
      };
    case 'service':
    case 'ui':
      return {
        id: 'integration',
        order: 2,
        title: 'Services, Handlers & UI',
        description: 'Application workflows, API handlers, UI components, and entrypoints.'
      };
    case 'test':
    case 'docs':
      return {
        id: 'verification',
        order: 3,
        title: 'Tests & Documentation',
        description: 'Automated tests verifying the changes above, plus docs.'
      };
    case 'generated':
      return {
        id: 'generated',
        order: 4,
        title: 'Generated & Lockfiles',
        description: 'Auto-generated artifacts and lockfiles placed last.'
      };
  }
}

/**
 * Groups topologically sorted steps into readable review phases while strictly
 * preserving the 1..N dependency order (never emitting step #k before its dependencies).
 */
function groupStepsIntoPhases(steps: OrderedStep[]): ReviewPhase[] {
  const phases: Array<ReviewPhase & { _order: number }> = [];

  for (const step of steps) {
    const bucket = getPhaseBucket(step.layer);
    const current = phases[phases.length - 1];

    if (!current) {
      phases.push({
        id: bucket.id,
        title: bucket.title,
        description: bucket.description,
        steps: [step],
        _order: bucket.order
      });
      continue;
    }

    if (bucket.order <= current._order) {
      current.steps.push(step);
    } else {
      phases.push({
        id: bucket.id,
        title: bucket.title,
        description: bucket.description,
        steps: [step],
        _order: bucket.order
      });
    }
  }

  return phases.map((p, idx) => ({
    id: p.id,
    title: `${idx + 1}. ${p.title}`,
    description: p.description,
    steps: p.steps
  }));
}

export interface AnalyzeChangedFilesParams {
  repoRoot: string;
  refSpec: string;
  changedFiles: ChangedFileInput[];
  allFiles: Set<string>;
  readFile: (relPath: string) => string | null;
  readBaseFile?: (relPath: string) => string | null;
  maxBlastRadiusDepth?: number;
  config?: DifforderConfig;
}

/**
 * Pure analysis entry point usable both from git repos and in-memory test fixtures.
 */
export function analyzeChangedFiles(params: AnalyzeChangedFilesParams): AnalysisResult {
  const {
    repoRoot,
    refSpec,
    changedFiles,
    allFiles,
    readFile,
    readBaseFile
  } = params;

  const loadedConfig = params.config ?? loadDifforderConfig(readFile);
  const maxBlastRadiusDepth =
    params.maxBlastRadiusDepth ?? loadedConfig.blastDepth ?? 2;

  const effectiveAllFiles = new Set<string>(allFiles);
  const changedByPath = new Map<string, ChangedFileInput>();
  let ignoredFilesCount = 0;

  for (const cf of changedFiles) {
    const norm = normalizePosixPath(cf.path);
    if (matchesAnyGlob(norm, loadedConfig.ignore)) {
      ignoredFilesCount++;
      continue;
    }
    const normalizedInput: ChangedFileInput = { ...cf, path: norm };
    changedByPath.set(norm, normalizedInput);
    if (cf.status !== 'D') {
      effectiveAllFiles.add(norm);
    } else effectiveAllFiles.delete(norm);
    if (cf.status === 'R' && cf.oldPath) effectiveAllFiles.delete(cf.oldPath);
  }

  const graph = buildDependencyGraph(repoRoot, effectiveAllFiles, readFile);
  const normalizedChangedList = Array.from(changedByPath.values());
  // A deleted module cannot resolve in the new tree. Reconstruct the old
  // namespace only for moves/deletions and retain unresolved imports from
  // untouched consumers. A replacement module at the same specifier wins.
  if (readBaseFile && normalizedChangedList.some((file) => file.status === 'D' || file.status === 'R')) {
    const previousFiles = new Set(effectiveAllFiles);
    const oldNames = new Map<string, string>();
    const basePaths = new Set<string>();
    for (const change of changedFiles) {
      if (['A', 'R', 'C'].includes(change.status)) previousFiles.delete(change.path);
      if (change.status === 'A' || change.status === 'C') continue;
      const old = change.oldPath ?? change.path;
      basePaths.add(old);
      previousFiles.add(old);
      if (change.status === 'D' || change.status === 'R') oldNames.set(old, change.path);
    }
    const previous = buildDependencyGraph(repoRoot, previousFiles,
      (file) => basePaths.has(file) ? readBaseFile(file) : readFile(file));
    for (const [old, current] of oldNames) {
      if (!changedByPath.has(current)) continue;
      for (const consumer of previous.dependentsMap.get(old) ?? []) {
        if (basePaths.has(consumer) || !effectiveAllFiles.has(consumer)) continue;
        const imports = graph.importsMap.get(consumer) ?? [];
        const lost = previous.importsMap.get(consumer)?.find((edge) => edge.to === old);
        if (!lost || imports.some((edge) => edge.specifier === lost.specifier)) continue;
        imports.push({ ...lost, to: current, formerPath: old });
        graph.importsMap.set(consumer, imports);
        const consumers = graph.dependentsMap.get(current) ?? new Set<string>();
        consumers.add(consumer);
        graph.dependentsMap.set(current, consumers);
      }
    }
  }
  const topo = computeTopologicalOrder(
    normalizedChangedList,
    graph,
    loadedConfig.prioritize
  );

  const changedSet = new Set(changedByPath.keys());
  const blastRadius = computeBlastRadius(changedSet, graph, maxBlastRadiusDepth);

  const breakingScan = detectBreakingExports({
    changedFiles: normalizedChangedList,
    changedSet,
    graph,
    readHeadFile: readFile,
    readBaseFile
  });

  const dependsOnInDiffMap = new Map<string, string[]>();
  const dependedByInDiffMap = new Map<string, string[]>();
  for (const edge of topo.internalEdges) {
    const deps = dependsOnInDiffMap.get(edge.from) ?? [];
    deps.push(edge.to);
    dependsOnInDiffMap.set(edge.from, deps);

    const rev = dependedByInDiffMap.get(edge.to) ?? [];
    rev.push(edge.from);
    dependedByInDiffMap.set(edge.to, rev);
  }

  const cycleById = new Map<number, string[]>();
  for (const c of topo.cycles) {
    cycleById.set(c.id, c.files);
  }

  const stepsWithoutRisks: OrderedStep[] = topo.orderedPaths.map((filePath, idx) => {
    const input = changedByPath.get(filePath)!;
    const layer = classifyLayer(filePath);
    const generated = isGeneratedFile(filePath);
    const allDependents = graph.dependentsMap.get(filePath) ?? new Set<string>();
    const untouchedDependentsCount = Array.from(allDependents).filter(
      (d) => !changedSet.has(d)
    ).length;

    const cycleId = topo.fileToCycleId.get(filePath) ?? null;
    const dependsOnInDiff = (dependsOnInDiffMap.get(filePath) ?? []).sort();
    const dependedByInDiff = (dependedByInDiffMap.get(filePath) ?? []).sort();
    const removedExports = breakingScan.removedByFile.get(filePath) ?? [];
    const estimatedMinutes = estimateReadingMinutes(
      input.additions,
      input.deletions,
      generated,
      input.binary
    );

    const baseStep: Omit<OrderedStep, 'reason'> = {
      index: idx + 1,
      path: filePath,
      oldPath: input.oldPath,
      status: input.status,
      additions: input.additions,
      deletions: input.deletions,
      binary: input.binary,
      generated,
      layer,
      language: graph.languageMap.get(filePath) ?? null,
      cycleId,
      topologicalDepth: topo.depthByFile.get(filePath) ?? 0,
      dependsOnInDiff,
      dependedByInDiff,
      untouchedDependentsCount,
      exportedSymbols: (graph.exportsMap.get(filePath) ?? []).slice(0, 8),
      removedExports,
      risks: [],
      estimatedMinutes,
      diffText: input.diffText
    };

    return {
      ...baseStep,
      reason: buildStepReason(baseStep, cycleId ? (cycleById.get(cycleId) ?? []) : [])
    };
  });

  const { risks, risksByFile, untestedChangedFiles } = collectRiskSignals({
    steps: stepsWithoutRisks,
    breakingExports: breakingScan.alerts
  });

  const steps: OrderedStep[] = stepsWithoutRisks.map((step) => ({
    ...step,
    risks: risksByFile.get(step.path) ?? []
  }));

  const alphabeticalOrder = [...changedSet].sort((a, b) => a.localeCompare(b));
  const alphabeticalInversions = countDependencyInversions(
    alphabeticalOrder,
    topo.internalEdges
  );
  const remainingInversions = countDependencyInversions(
    topo.orderedPaths,
    topo.internalEdges
  );

  const totalAdditions = steps.reduce((acc, s) => acc + s.additions, 0);
  const totalDeletions = steps.reduce((acc, s) => acc + s.deletions, 0);
  const generatedFiles = steps.filter((s) => s.generated).length;
  const reviewableFiles = steps.length - generatedFiles;
  const estimatedMinutes = Math.max(
    steps.length > 0 ? 1 : 0,
    Math.round(steps.reduce((acc, s) => acc + s.estimatedMinutes, 0))
  );

  const highImpactFiles = steps
    .filter(
      (s) =>
        !s.generated &&
        (s.dependedByInDiff.length + s.untouchedDependentsCount >= 3 ||
          s.untouchedDependentsCount >= 2 ||
          breakingScan.alerts.some((a) => a.file === s.path))
    )
    .map((s) => s.path);

  return {
    repoRoot,
    refSpec,
    generatedAt: new Date().toISOString(),
    totalFiles: steps.length,
    reviewableFiles,
    generatedFiles,
    ignoredFilesCount,
    totalAdditions,
    totalDeletions,
    estimatedMinutes,
    steps,
    phases: groupStepsIntoPhases(steps),
    edges: topo.internalEdges,
    cycles: topo.cycles,
    blastRadius,
    highImpactFiles,
    breakingExports: breakingScan.alerts,
    risks,
    untestedChangedFiles,
    alphabeticalInversions,
    remainingInversions
  };
}

/**
 * Analyzes a Git repository diff and returns a dependency-ordered review guide.
 */
export function analyzeDiff(options: AnalysisOptions = {}): AnalysisResult {
  return analyzeWithConfig(options).result;
}

export function analyzeWithConfig(options: AnalysisOptions = {}) {
  const cwd = options.cwd ?? process.cwd();
  const repoRoot = getRepoRoot(cwd);
  const { files, refSpec } = getChangedFilesFromGit(repoRoot, options);
  const snapshot = getAnalysisSnapshot(repoRoot, options, files);
  const config = options.config ?? loadDifforderConfig(snapshot.readFile);

  const result = analyzeChangedFiles({
    repoRoot,
    refSpec,
    changedFiles: files,
    ...snapshot,
    maxBlastRadiusDepth: options.maxBlastRadiusDepth,
    config
  });
  return { result, config };
}
