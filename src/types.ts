export type ChangeStatus = 'A' | 'M' | 'D' | 'R' | 'C' | 'T' | 'U';

export type ArchitecturalLayer =
  | 'config'
  | 'types'
  | 'core'
  | 'service'
  | 'ui'
  | 'test'
  | 'docs'
  | 'generated';

export interface LayerMetadata {
  id: ArchitecturalLayer;
  rank: number;
  label: string;
  phaseTitle: string;
  phaseDescription: string;
  color: string;
}

export interface ChangedFileInput {
  path: string;
  oldPath?: string;
  status: ChangeStatus;
  additions: number;
  deletions: number;
  binary: boolean;
  diffText?: string;
}

export interface ParsedImport {
  specifier: string;
  isTypeOnly?: boolean;
}

export interface ParsedFileInfo {
  language: string;
  imports: ParsedImport[];
  exports: string[];
}

export interface DependencyEdge {
  from: string;
  to: string;
  formerPath?: string;
  specifier: string;
  isTypeOnly?: boolean;
}

export interface CycleGroup {
  id: number;
  files: string[];
}

export interface BlastRadiusEntry {
  path: string;
  directDepsChanged: string[];
  distance: number;
  layer: ArchitecturalLayer;
}

export type RiskSeverity = 'high' | 'medium' | 'low';

export type RiskKind =
  | 'breaking-export'
  | 'circular-dep'
  | 'high-blast-radius'
  | 'no-test-changes'
  | 'workflow-change'
  | 'migration-change'
  | 'dependency-change';

export interface RiskSignal {
  kind: RiskKind;
  severity: RiskSeverity;
  file: string;
  message: string;
  details?: string[];
}

export interface BreakingExportAlert {
  file: string;
  removedExports: string[];
  referencedByUntouched: Array<{ file: string; symbols: string[] }>;
  referencedByChanged: Array<{ file: string; symbols: string[] }>;
}

export interface DifforderConfig {
  ignore?: string[];
  prioritize?: string[];
  blastDepth?: number;
  failOnCycles?: boolean;
  failOnBreaking?: boolean;
}

export interface OrderedStep {
  index: number;
  path: string;
  oldPath?: string;
  status: ChangeStatus;
  additions: number;
  deletions: number;
  binary: boolean;
  generated: boolean;
  layer: ArchitecturalLayer;
  language: string | null;
  cycleId: number | null;
  topologicalDepth: number;
  dependsOnInDiff: string[];
  dependedByInDiff: string[];
  untouchedDependentsCount: number;
  exportedSymbols: string[];
  removedExports: string[];
  risks: RiskSignal[];
  estimatedMinutes: number;
  reason: string;
  diffText?: string;
}

export interface ReviewPhase {
  id: string;
  title: string;
  description: string;
  steps: OrderedStep[];
}

export interface AnalysisOptions {
  cwd?: string;
  ref?: string;
  staged?: boolean;
  includeUntracked?: boolean;
  includeDiffText?: boolean;
  maxBlastRadiusDepth?: number;
  config?: DifforderConfig;
}

export interface AnalysisResult {
  repoRoot: string;
  refSpec: string;
  generatedAt: string;
  totalFiles: number;
  reviewableFiles: number;
  generatedFiles: number;
  ignoredFilesCount: number;
  totalAdditions: number;
  totalDeletions: number;
  estimatedMinutes: number;
  steps: OrderedStep[];
  phases: ReviewPhase[];
  edges: DependencyEdge[];
  cycles: CycleGroup[];
  blastRadius: BlastRadiusEntry[];
  highImpactFiles: string[];
  breakingExports: BreakingExportAlert[];
  risks: RiskSignal[];
  untestedChangedFiles: string[];
  alphabeticalInversions: number;
  remainingInversions: number;
}

export interface ResolverContext {
  repoRoot: string;
  allFiles: Set<string>;
  readFile: (relPath: string) => string | null;
  tsconfigPaths?: TsConfigPaths;
  goModulePath?: string | null;
  csharpNamespaceMap?: Map<string, string[]>;
  jvmPackageMap?: Map<string, string[]>;
  phpPsr4Map?: Map<string, string>;
  phpNamespaceMap?: Map<string, string[]>;
  workspacePackages?: Map<string, string>;
  swiftTargets?: Map<string, string[]>;
  cppModules?: Map<string, string[]>;
  dartPackages?: Map<string, string>;
  elixirModules?: Map<string, string[]>;
  luaTree?: Map<string, string>;
  luaAliases?: Map<string, string>;
}

export interface TsConfigPaths {
  baseUrl: string;
  paths: Array<{ pattern: string; targets: string[] }>;
}

export interface LanguageResolver {
  readonly id: string;
  readonly extensions: readonly string[];
  parse(content: string, relPath: string): ParsedFileInfo;
  resolve(
    specifier: string,
    fromFile: string,
    ctx: ResolverContext
  ): string[];
}
