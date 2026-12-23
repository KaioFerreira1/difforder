# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0] - 2026-12-23

### Added
- Six additional language/framework resolvers: **Vue** (`.vue`), **Svelte** (`.svelte`), **Java**, **Kotlin**, **Ruby**, and **PHP** (with `composer.json` PSR-4 mapping).
- **Breaking Export Removal Detection:** Compares base vs. head exported symbols and flags removed exports still referenced by untouched repository files (`--fail-on-breaking`, exit code `3`, plus Action `fail-on-breaking` input and `breaking_exports` output).
- Deterministic **Review Risk Signals** (workflow changes, DB migrations, package manifests, circular dependencies, high blast radius, untested core/service changes).
- Repository configuration via `.difforder.json` or `package.json#difforder` (`ignore`, `prioritize`, `blastDepth`, `failOnCycles`, `failOnBreaking`).
- Interactive terminal walkthrough mode (`difforder review`) with keyboard navigation (`j`/`k`, `Enter`, `x`, `b`, `q`).
- Upgraded HTML walkthrough (`--html`) featuring a Sugiyama layered topological SVG DAG with a dedicated right-hand Blast Radius column, Unified vs. Side-by-Side Split Diff toggle, live file search, and risk filter pills.

## [0.1.0] - 2026-12-23

### Added
- Multi-language static import and exported-symbol resolvers for TypeScript/JavaScript (including NodeNext `.js -> .ts`, `tsconfig.json` `paths`/`baseUrl`, and monorepo workspaces), Python, Go (`go.mod`), Rust (`mod` / `crate::` / `super::`), and C# (`namespace` / `using`).
- Repo-wide dependency graph engine with Tarjan Strongly Connected Components (SCC) circular dependency detection and priority-queue Kahn topological sorting.
- Architectural layer classifier (`config → types → core → service → ui → test → docs → generated`) and lockfile/generated artifact demotion.
- Reverse-graph BFS **Blast Radius** analysis identifying untouched 1-hop and 2-hop downstream dependents.
- Alphabetical dependency inversion counter (`alphabeticalInversions` vs. `remainingInversions`).
- Five output modes: ANSI terminal review guide, native `git diff -O` integration (`difforder diff`), GitHub PR Markdown with SHA-256 `#diff` anchors and Mermaid graph, self-contained interactive HTML walkthrough (with Topological vs. Alphabetical toggle), and JSON / Git orderfile output.
- Zero-dependency GitHub Action (`action.yml`) with sticky PR comments, Job Summary output, and optional `--fail-on-cycles` gating.
