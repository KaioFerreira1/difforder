# difforder

**Stop reviewing pull requests in alphabetical order.**

`difforder` analyzes your repository's static import graph, runs Tarjan's SCC + topological sort, and gives you a **dependency-ordered bottom-up review plan** — so you read shared types and core utilities *before* the services, UI components, and tests that depend on them.

**Deterministic · AST-aware · Zero LLM · Zero runtime dependencies · Runs in <200ms**

[![CI](https://github.com/KaioFerreira1/difforder/actions/workflows/ci.yml/badge.svg)](https://github.com/KaioFerreira1/difforder/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18.18-brightgreen.svg)](package.json)

---

## Why `difforder`?

Modern pull requests — especially large refactors and AI-assisted PRs — frequently touch 15–50 files at once. GitHub and `git diff` still show them in **alphabetical order (`A → Z`)**:

```text
Alphabetical order (GitHub default):          Topological order (difforder):
  1. src/components/Checkout.tsx  ❌           1. src/types/order.ts          (foundation)
  2. src/hooks/useCart.ts         ❌           2. src/core/pricing.ts         (imports order.ts)
  3. src/core/pricing.ts          ❌           3. src/services/checkout.ts    (imports pricing.ts)
  4. src/services/checkout.ts     ❌           4. src/hooks/useCart.ts        (imports checkout.ts)
  5. src/types/order.ts                        5. src/components/Checkout.tsx (imports useCart.ts)
  6. package-lock.json                         6. tests/checkout.test.ts      (verifies all above)
                                               7. package-lock.json           (generated — last)

  ➜ 4 dependencies read backwards              ➜ 0 backwards reads + untouched blast radius
```

---

## Features

- **Strict Bottom-Up Topological Order:** If file `A` imports file `B`, `B` is guaranteed to appear before `A`, with architectural layer tie-breaking (`config → types → core → service → ui → test → docs → generated`).
- **Circular Dependency Detection (Tarjan SCC):** Real codebases have import cycles. `difforder` detects them, groups cyclic files atomically, and optionally enforces `--fail-on-cycles` in CI.
- **Breaking Export Removal Detection (Zero LLM):** Compares exported symbols at `base` vs. `head` and warns you when a changed file removes or renames an export that *untouched* files still reference — with optional `--fail-on-breaking` CI gating.
- **Untouched Blast Radius:** Scans the repository-wide reverse import graph to warn you which *untouched* files depend (1-hop or 2-hop) on the code you changed.
- **Interactive Terminal Walkthrough (`difforder review`):** Zero-dependency terminal UI (`j`/`k` navigate in topological order, `Enter` opens each file's `git diff`, `x` checks off reviewed).
- **Native `git diff -O` Integration:** `npx difforder diff main...HEAD` opens your actual `git diff` in topological order — preserving `delta`, `difftastic`, or `diff-so-fancy`.
- **Interactive HTML Review Walkthrough (`--html`):** Self-contained single-file HTML report with a **Sugiyama layered SVG DAG + Blast Radius column**, **Unified / Split Diff toggle**, live search/risk filters, keyboard navigation (`j`/`k`/`x`/`/`), and a **1-click Topological vs. Alphabetical toggle** that highlights backwards edges in red.
- **GitHub Action (`action.yml`):** Posts a sticky PR comment with a Mermaid dependency graph, breaking-export warnings, blast-radius table, and **clickable checklist links** (`#diff-<sha256>`) that jump straight to each file in GitHub's *Files changed* tab.
- **11 Languages & Frameworks:** TypeScript / JavaScript (ESM `.js → .ts`, `tsconfig.json` `paths`/`baseUrl`, monorepo workspaces), **Vue**, **Svelte**, Python, Go (`go.mod`), Rust (`mod` / `crate::` / `super::`), C#, **Java**, **Kotlin**, **Ruby**, and **PHP** (`composer.json` PSR-4).
- **Team Configuration (`.difforder.json`):** Configure `ignore` globs, `prioritize` pinned files, `blastDepth`, `failOnCycles`, and `failOnBreaking`.

---

## Quick Start

Run directly with `npx` (zero runtime dependencies, installs in under a second):

```bash
# Guided review order for your current branch vs main
npx difforder main...HEAD

# Interactive terminal walkthrough (j/k navigate, Enter views file diff, x marks reviewed)
npx difforder review main...HEAD

# Open `git diff` directly in topological order (works with delta / difftastic)
npx difforder diff main...HEAD

# Fail CI if a removed export breaks an untouched file or introduces a cycle
npx difforder main...HEAD --fail-on-breaking --fail-on-cycles

# Review staged changes before committing
npx difforder --staged

# Generate a self-contained interactive HTML walkthrough
npx difforder main...HEAD --html review-tour.html

# Generate a GitHub PR comment in Markdown
npx difforder main...HEAD --format markdown --pr-url https://github.com/owner/repo/pull/42

# Pipe into native git diff -O
npx difforder main...HEAD --orderfile > .gitorderfile
git diff -O .gitorderfile main...HEAD
```

Or install globally:

```bash
npm install -g difforder
```

---

## GitHub Action

Add `.github/workflows/difforder.yml` to automatically post (and update in-place) a **Guided Review Order** comment on every Pull Request:

```yaml
name: Guided PR Review Order

on:
  pull_request:
    types: [opened, synchronize, reopened]

permissions:
  contents: read
  pull-requests: write

jobs:
  difforder:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - uses: KaioFerreira1/difforder@v0.2.0
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          comment-mode: sticky # sticky | new | summary-only
          include-mermaid: true
          blast-depth: 2
          fail-on-cycles: false
          fail-on-breaking: false
```

### Action Outputs

| Output | Description |
| :--- | :--- |
| `files` | Total number of changed files analyzed |
| `inversions_fixed` | Alphabetical dependency inversions eliminated |
| `cycles` | Number of circular dependency groups found |
| `blast_radius` | Count of untouched repository files depending on changed files |
| `breaking_exports` | Count of changed files removing exports still referenced by untouched files |
| `risk_signals` | Total deterministic review risk signals emitted |
| `estimated_minutes` | Estimated review time in minutes |

---

## Configuration (`.difforder.json`)

Optionally place a `.difforder.json` in your repository root (or a `"difforder"` key in `package.json`):

```json
{
  "ignore": ["**/*.snap", "src/generated/**"],
  "prioritize": ["docs/RFC.md", "prisma/schema.prisma"],
  "blastDepth": 2,
  "failOnCycles": false,
  "failOnBreaking": true
}
```

---

## CLI Reference

```text
Usage:
  difforder [ref] [options]
  difforder diff [ref] [options] [-- <git-diff-args>]

Options:
  -s, --staged               Analyze staged changes (`git diff --cached`)
  -u, --untracked            Include untracked working-tree files
  -f, --format <fmt>         terminal | markdown | json | orderfile | html
      --orderfile            Shorthand for `--format orderfile`
      --html [file]          Write interactive HTML tour (default: difforder-report.html)
  -o, --out <file>           Write output to a file instead of stdout
      --pr-url <url>         GitHub PR URL for clickable #diff-<sha256> links
      --no-mermaid           Omit Mermaid diagram from markdown output
      --no-color             Disable ANSI colors
      --blast-depth <n>      Max hops for untouched blast-radius scan (0-5, default: 2)
      --cwd <dir>            Target git repository path
      --fail-on-cycles       Exit with code 2 if circular dependencies exist in the diff
  -v, --version              Print version
  -h, --help                 Show help
```

---

## How It Works

```mermaid
flowchart LR
  A["Git Diff + Tracked Files"] --> B["Multi-Language Import & Export Parsers"]
  B --> C["Repo-Wide Dependency Graph"]
  C --> D["Tarjan SCC (Cycle Grouping)"]
  D --> E["Priority-Queue Topological Sort"]
  C --> F["Reverse-Graph BFS (Blast Radius)"]
  E --> G["Terminal / git diff -O / PR Markdown / Interactive HTML / JSON"]
  F --> G
```

1. **Static Import Graph:** Scans tracked repository files locally using fast, comment/string/regex-safe language parsers — no code execution, no network calls, no LLM tokens.
2. **Cycle Condensation (Tarjan SCC):** Collapses strongly connected components so circular imports never break topological ordering.
3. **Priority-Queue Kahn Sort:** Emits files strictly after their dependencies. Ready files without mutual dependencies are tie-broken by:
   1. Architectural layer (`config → types → core → service → ui → test → docs → generated`)
   2. Fan-in (most depended-on modules first)
   3. Diff size (concise foundations before massive files)
   4. Path (100% deterministic)
4. **Inversion Score:** Measures how many dependency edges would have been read backwards in alphabetical order vs. `difforder`'s output.

---

## Programmatic API

```ts
import { analyzeDiff, formatMarkdown } from 'difforder';

const result = analyzeDiff({
  cwd: process.cwd(),
  ref: 'main...HEAD',
  maxBlastRadiusDepth: 2
});

console.log(result.steps.map((s) => `${s.index}. ${s.path}`));
console.log(`Eliminated ${result.alphabeticalInversions} alphabetical inversions`);
console.log(`Untouched blast radius: ${result.blastRadius.length} files`);

const prComment = formatMarkdown(result, {
  prUrl: 'https://github.com/org/repo/pull/42'
});
```

---

## Try the Built-In Demo

Want to see `difforder` on a realistic multi-file PR with `@/*` aliases, blast radius, and an interactive HTML tour?

```bash
git clone https://github.com/KaioFerreira1/difforder.git
cd difforder
npm install
npm run build
npm run demo
```

---

## Contributing

Contributions are very welcome! Adding support for a new language resolver (e.g., **Ruby, Java, Kotlin, PHP, Swift, Elixir**) takes ~60 lines in `src/resolvers/`. See [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

## Security

`difforder` runs 100% locally with zero runtime dependencies and never executes repository code or sends source code to external services. See [SECURITY.md](SECURITY.md) for reporting vulnerabilities.

## License

[MIT](LICENSE) © 2026 Kaio Ferreira
