export { analyzeChangedFiles, analyzeDiff } from './analyzer.js';
export { loadDifforderConfig, matchGlob, matchesAnyGlob } from './config.js';
export {
  STICKY_COMMENT_MARKER,
  formatHtml,
  formatJson,
  formatMarkdown,
  formatOrderfile,
  formatTerminal,
  getGitHubDiffAnchor
} from './formatters/index.js';
export type {
  JsonFormatOptions,
  MarkdownFormatOptions,
  TerminalFormatOptions
} from './formatters/index.js';
export {
  createBaseRepoFileReader,
  extractBaseGitRef,
  getChangedFilesFromGit,
  getRepoRoot,
  getTrackedFiles,
  runGitDiffWithOrder
} from './git.js';
export {
  buildDependencyGraph,
  computeBlastRadius,
  computeTopologicalOrder,
  countDependencyInversions,
  findStronglyConnectedComponents
} from './graph.js';
export {
  LAYER_METADATA,
  classifyLayer,
  estimateReadingMinutes,
  getLayerRank,
  isGeneratedFile,
  normalizePosixPath
} from './layers.js';
export { collectRiskSignals, detectBreakingExports } from './risks.js';
export { discoverGitRepos, getRepoRefs, startUiServer } from './server.js';
export type { DiscoveredRepo, RepoRefsInfo, RunningUiServer, UiServerOptions } from './server.js';
export {
  BUILTIN_RESOLVERS,
  luaResolver,
  cFamilyResolver,
  dartResolver,
  swiftResolver,
  elixirResolver,
  csharpResolver,
  getResolverForFile,
  goResolver,
  jsTsResolver,
  jvmResolver,
  phpResolver,
  pythonResolver,
  rubyResolver,
  rustResolver,
  sfcResolver
} from './resolvers/index.js';
export type {
  AnalysisOptions,
  AnalysisResult,
  ArchitecturalLayer,
  BlastRadiusEntry,
  BreakingExportAlert,
  ChangeStatus,
  ChangedFileInput,
  CycleGroup,
  DependencyEdge,
  DifforderConfig,
  LanguageResolver,
  LayerMetadata,
  OrderedStep,
  ParsedFileInfo,
  ParsedImport,
  ResolverContext,
  ReviewPhase,
  RiskKind,
  RiskSeverity,
  RiskSignal,
  TsConfigPaths
} from './types.js';
