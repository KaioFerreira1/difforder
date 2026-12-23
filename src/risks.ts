import path from 'node:path';
import type { RepoDependencyGraph } from './graph.js';
import { getResolverForFile } from './resolvers/index.js';
import { jsImportedNames } from './resolvers/js-ts.js';
import { extractScriptBlocks } from './resolvers/sfc.js';
import type {
  BreakingExportAlert,
  ChangedFileInput,
  OrderedStep,
  RiskSignal
} from './types.js';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findReferencedSymbols(source: string, symbols: string[]): string[] {
  const hits: string[] = [];
  for (const sym of symbols) {
    if (sym === 'default') continue;
    const re = new RegExp(`\\b${escapeRegExp(sym)}\\b`);
    if (re.test(source)) {
      hits.push(sym);
    }
  }
  return hits;
}

export interface BreakingExportScanResult {
  alerts: BreakingExportAlert[];
  removedByFile: Map<string, string[]>;
}

/**
 * Compares exported symbols at base ref vs. head ref for modified/deleted files and
 * verifies whether untouched (or changed) dependent files still reference removed symbols.
 */
export function detectBreakingExports(params: {
  changedFiles: ChangedFileInput[];
  changedSet: Set<string>;
  graph: RepoDependencyGraph;
  readHeadFile: (relPath: string) => string | null;
  readBaseFile?: (relPath: string) => string | null;
}): BreakingExportScanResult {
  const { changedFiles, changedSet, graph, readHeadFile, readBaseFile } = params;
  const alerts: BreakingExportAlert[] = [];
  const removedByFile = new Map<string, string[]>();

  if (!readBaseFile) {
    return { alerts, removedByFile };
  }

  for (const cf of changedFiles) {
    if (cf.status !== 'M' && cf.status !== 'D' && cf.status !== 'R') continue;
    const baseLookupPath = cf.oldPath ?? cf.path;
    const resolver = getResolverForFile(baseLookupPath);
    if (!resolver) continue;

    const baseContent = readBaseFile(baseLookupPath);
    if (!baseContent) continue;

    const baseExports = resolver.parse(baseContent, baseLookupPath).exports;
    if (baseExports.length === 0) continue;

    const headExports = cf.status === 'D' ? [] : (graph.exportsMap.get(cf.path) ?? []);
    const headSet = new Set(headExports);
    const dependents = Array.from(graph.dependentsMap.get(cf.path) ?? []).sort();
    const stalePath = cf.status === 'R' && dependents.some((dep) =>
      graph.importsMap.get(dep)?.some((edge) => edge.to === cf.path && edge.formerPath));
    const removedExports = baseExports.filter((sym) => stalePath || !headSet.has(sym));

    if (removedExports.length === 0) continue;
    removedByFile.set(cf.path, removedExports);

    const referencedByUntouched: Array<{ file: string; symbols: string[] }> = [];
    const referencedByChanged: Array<{ file: string; symbols: string[] }> = [];

    for (const depFile of dependents) {
      const depContent = readHeadFile(depFile);
      if (!depContent) continue;
      const edge = graph.importsMap.get(depFile)?.find((e) => e.to === cf.path);
      const candidates = edge?.formerPath ? removedExports : removedExports.filter((s) => !headSet.has(s));
      const resolverId = getResolverForFile(depFile)?.id;
      let refs: string[];
      if (edge && (resolverId === 'js-ts' || resolverId === 'vue-svelte')) {
        const source = resolverId === 'vue-svelte' ? extractScriptBlocks(depContent) : depContent;
        const imported = jsImportedNames(source, edge.specifier);
        refs = candidates.filter((sym) => imported.has(sym));
      } else {
        refs = findReferencedSymbols(depContent, candidates);
      }
      if (refs.length === 0) continue;
      if (changedSet.has(depFile)) {
        referencedByChanged.push({ file: depFile, symbols: refs });
      } else {
        referencedByUntouched.push({ file: depFile, symbols: refs });
      }
    }

    if (referencedByUntouched.length > 0) {
      alerts.push({
        file: cf.path,
        removedExports,
        referencedByUntouched,
        referencedByChanged
      });
    }
  }

  return { alerts, removedByFile };
}

function stemWithoutExt(filePath: string): string {
  const base = path.posix.basename(filePath).toLowerCase();
  return base.replace(/\.(test|spec)\.[a-z0-9]+$/i, '').replace(/\.[^.]+$/, '');
}

/**
 * Collects risk signals from the changed files and their consumers.
 */
export function collectRiskSignals(params: {
  steps: OrderedStep[];
  breakingExports: BreakingExportAlert[];
}): { risks: RiskSignal[]; risksByFile: Map<string, RiskSignal[]>; untestedChangedFiles: string[] } {
  const { steps, breakingExports } = params;
  const risks: RiskSignal[] = [];
  const risksByFile = new Map<string, RiskSignal[]>();
  const untestedChangedFiles: string[] = [];

  const addRisk = (signal: RiskSignal): void => {
    risks.push(signal);
    const list = risksByFile.get(signal.file) ?? [];
    list.push(signal);
    risksByFile.set(signal.file, list);
  };

  // Breaking export removals impacting untouched files
  for (const alert of breakingExports) {
    const untouchedNames = alert.referencedByUntouched.map((u) => u.file);
    const symbols = Array.from(
      new Set(alert.referencedByUntouched.flatMap((u) => u.symbols))
    );
    addRisk({
      kind: 'breaking-export',
      severity: 'high',
      file: alert.file,
      message: `${untouchedNames.length} unchanged ${untouchedNames.length === 1 ? 'file still references' : 'files still reference'} ${symbols.join(', ')}`,
      details: untouchedNames
    });
  }

  const changedTestSteps = steps.filter((s) => s.layer === 'test');
  const testStems = new Set(changedTestSteps.map((s) => stemWithoutExt(s.path)));
  const testImportedFiles = new Set(changedTestSteps.flatMap((s) => s.dependsOnInDiff));

  for (const step of steps) {
    if (step.generated) continue;
    const lower = step.path.toLowerCase();

    if (lower.startsWith('.github/workflows/')) {
      addRisk({
        kind: 'workflow-change',
        severity: 'high',
        file: step.path,
        message: 'CI/CD workflow modified — verify permissions and secrets handling'
      });
    }

    if (/\.(sql|prisma)$/i.test(lower) || /(^|\/)migrations?\//i.test(lower)) {
      addRisk({
        kind: 'migration-change',
        severity: 'high',
        file: step.path,
        message: 'Database schema or migration modified — verify backwards compatibility and locks'
      });
    }

    if (
      /^(package\.json|cargo\.toml|go\.mod|pyproject\.toml|composer\.json)$/i.test(
        path.posix.basename(lower)
      )
    ) {
      addRisk({
        kind: 'dependency-change',
        severity: 'medium',
        file: step.path,
        message: 'Package manifest changed — audit added/updated dependencies'
      });
    }

    if (step.cycleId !== null) {
      addRisk({
        kind: 'circular-dep',
        severity: 'medium',
        file: step.path,
        message: `Participates in circular dependency group #${step.cycleId}`
      });
    }

    if (step.untouchedDependentsCount >= 3) {
      addRisk({
        kind: 'high-blast-radius',
        severity: 'medium',
        file: step.path,
        message: `${step.untouchedDependentsCount} untouched files depend directly on this module`
      });
    }

    // Flag modified core/service source files when no matching test changed in the diff
    if (
      (step.layer === 'core' || step.layer === 'service') &&
      step.additions + step.deletions >= 15 &&
      !testImportedFiles.has(step.path) &&
      !testStems.has(stemWithoutExt(step.path))
    ) {
      untestedChangedFiles.push(step.path);
      if (changedTestSteps.length === 0) {
        addRisk({
          kind: 'no-test-changes',
          severity: 'low',
          file: step.path,
          message: 'Core/service logic changed without test updates in this diff'
        });
      }
    }
  }

  // Sort PR-level risks by severity (high -> medium -> low)
  const sevRank = { high: 0, medium: 1, low: 2 };
  risks.sort((a, b) => sevRank[a.severity] - sevRank[b.severity] || a.file.localeCompare(b.file));

  return { risks, risksByFile, untestedChangedFiles };
}
