# difforder

Orders `git diff` and pull request reviews by static import dependencies instead of alphabetical order.

[![CI](https://github.com/KaioFerreira1/difforder/actions/workflows/ci.yml/badge.svg)](https://github.com/KaioFerreira1/difforder/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

When a PR changes 15+ files, GitHub and `git diff` sort them A to Z. You end up reading `App.tsx` or a route handler before seeing the types and core functions it imports. `difforder` parses local imports, runs Tarjan SCC + topological sort, and orders files bottom-up: configs and types first, then core modules, services, UI, tests, and lockfiles last.

No LLM calls, no network access (except when posting PR comments from the Action), and no runtime dependencies.

![Review queue, dependency graph and inline breaking export warning](docs/review.png)

### Reviewing changes

Run `difforder ui` in a repository or open a report generated with `--html`.
Choose a file in the queue or graph. Follow its imports in **Dependencies**,
inspect **Risks**, or toggle **Impact** to see direct consumers outside the diff.
The review checklist is local to the browser, repository and range. A changed
patch resets that file's checkmark. The standalone report includes source
patches, so share it only with people who should see the code.

| Key | Action |
| --- | --- |
| `J` / `K` | Next / previous file |
| `X` | Mark reviewed or unreviewed |
| `/` | Search files |
| `G` / `F` | Toggle the graph / focus on code |
| `S` / `W` | Switch unified and split views / wrap lines |
| `T` | Toggle dependency and alphabetical order |
| `R` | Refresh live analysis |
| `?` | Show shortcuts |

## Example output

```text
difforder · Guided Review Order (main...HEAD)
10 files (+84 -14) · ~5 min review · 12 alphabetical inversions → 0

⚠ BREAKING EXPORT REMOVALS (1)
  ✖ src/core/money.ts removed formatMoney
    still referenced by untouched: src/pages/AdminRevenueDashboard.tsx, src/pages/InvoicePdfPage.tsx
────────────────────────────────────────────────────────────────────────

1. Foundations, Config & Contracts
  01. [M] src/types/billing.ts          [types]      +9 -0   ★ high-impact
  02. [M] src/core/money.ts             [core]       +7 -1   ✖ -1 export ★ high-impact
  03. [A] src/core/tax.ts               [core]       +9 -0
  04. [A] src/core/coupons.ts           [core]      +10 -0
  05. [M] src/core/pricing.ts           [core]      +13 -3
  06. [M] src/services/checkout.service [service]    +8 -3   ★ high-impact
  07. [M] src/api/checkout.route.ts     [service]    +3 -2
  08. [M] src/components/CheckoutPanel  [ui]         +9 -4
  09. [A] tests/checkout.test.ts        [test]      +10 -0
  10. [M] package-lock.json             [generated]  +6 -1

Blast Radius (3 untouched files depend on these changes)
  • src/pages/InvoicePdfPage.tsx        (direct via money.ts, pricing.ts)
  • src/workers/StripeWebhookWorker.ts  (direct via checkout.service.ts)
  • src/pages/AdminRevenueDashboard.tsx (direct via money.ts)
```

## Install

**Windows (PowerShell) — installs CLI + starts local background UI (`127.0.0.1:4173`):**

```powershell
irm https://raw.githubusercontent.com/KaioFerreira1/difforder/main/install.ps1 | iex
```

**macOS / Linux:**

```bash
curl -fsSL https://raw.githubusercontent.com/KaioFerreira1/difforder/main/install.sh | sh
```

**Or via npm / npx:**

```bash
npx difforder ui
npm install -g difforder
```

## Usage

```bash
# Launch the local web UI (127.0.0.1) to pick any Git repo and diff range in your browser
npx difforder ui

# Or keep it running quietly in the background (start | stop | status)
difforder daemon start

# Print the reading order for the current branch vs main
npx difforder main...HEAD

# Open git diff directly in dependency order (preserves delta / difftastic)
npx difforder diff main...HEAD

# Interactive terminal walkthrough (j/k navigate, Enter opens file diff, x marks reviewed)
npx difforder review main...HEAD

# Check staged changes before committing
npx difforder --staged

# Generate a single-file interactive HTML report (SVG graph + unified/split diff)
npx difforder main...HEAD --html review.html

# Print a GitHub PR comment in Markdown with clickable #diff-<sha256> links
npx difforder main...HEAD --format markdown --pr-url https://github.com/owner/repo/pull/42

# Pipe into native git diff -O
npx difforder main...HEAD --orderfile > .gitorderfile
git diff -O .gitorderfile main...HEAD
```

Or install globally:

```bash
npm install -g difforder
```

## What it does

- Builds a repo-wide static import graph and sorts changed files bottom-up (dependencies before consumers).
- Detects import cycles via Tarjan's strongly connected components and groups cyclic files consecutively (optional `--fail-on-cycles` exit code `2`).
- Compares exported symbols at `base` vs `head` to flag removed exports still referenced by untouched files (optional `--fail-on-breaking` exit code `3`).
- Traverses reverse dependencies (up to `--blast-depth`, default 2 hops) to list untouched files affected by the diff.
- Pushes lockfiles, snapshots, and minified files to the end of the review queue.
- Outputs terminal, native `git diff -O`, Markdown (with Mermaid graph and GitHub diff anchors), standalone HTML, JSON, or raw orderfile.

## Supported languages

17 languages, plus script blocks in Vue and Svelte. These are static, best-effort
resolvers. Dynamic paths, custom build settings and compiler-specific resolution
can produce missing or extra edges. Use alerts alongside builds and tests.

| Language | What gets resolved |
| :--- | :--- |
| TypeScript / JavaScript | `import`, `import type`, `export ... from`, `require()`, dynamic `import()`, NodeNext `.js -> .ts`, `tsconfig.json` `paths`/`baseUrl`, monorepo workspaces |
| Vue / Svelte | `<script>` blocks via the TS/JS resolver |
| Python | `import`, `from ... import`, relative package imports, `src/` layout |
| Go | Internal package imports resolved via `go.mod` |
| Rust | `mod foo;`, `use crate::...`, `use super::...` |
| C# | `namespace` / `using` across `.cs` files |
| Java / Kotlin | `package` / `import` across `.java`, `.kt`, `.kts` |
| Ruby | `require_relative`, `require` under `lib/` and `app/` |
| PHP | `use` statements via `composer.json` PSR-4 and `namespace` fallback |
| C / C++ | Local `#include` directives (sibling, root, `include/`, `src/`) and named C++ module imports |
| Swift | Swift package targets under `Sources/<Target>/`, including `@testable import` |
| Dart | Relative `import`, `export`, `part` and local `package:` paths from `pubspec.yaml` |
| Elixir | `alias`, grouped aliases, `import`, `require` and `use` against local `defmodule` declarations |
| Lua / Luau | Literal `require` paths, dotted modules, `init` files, `script.Parent` chains, child lookups, `.luaurc` aliases and mapped `*.project.json` tree paths |

## GitHub Action

Add `.github/workflows/difforder.yml` to post and update a single sticky comment on every PR:

```yaml
name: difforder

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

Outputs exposed to later workflow steps: `files`, `inversions_fixed`, `cycles`, `blast_radius`, `breaking_exports`, `risk_signals`, and `estimated_minutes`.

## Configuration

Optional `.difforder.json` in the repo root (or a `"difforder"` field in `package.json`):

```json
{
  "ignore": ["**/*.snap", "src/generated/**"],
  "prioritize": ["docs/RFC.md", "prisma/schema.prisma"],
  "blastDepth": 2,
  "failOnCycles": false,
  "failOnBreaking": true
}
```

## CLI options

```text
Usage:
  difforder [ref] [options]
  difforder ui [options]
  difforder diff [ref] [options] [-- <git-diff-args>]
  difforder review [ref] [options]

Options:
  -s, --staged               Analyze staged changes (`git diff --cached`)
  -u, --untracked            Include untracked working-tree files
  -f, --format <fmt>         terminal | markdown | json | orderfile | html
      --orderfile            Shorthand for `--format orderfile`
      --html [file]          Write interactive HTML report (default: difforder-report.html)
  -o, --out <file>           Write output to a file instead of stdout
      --pr-url <url>         GitHub PR URL for clickable #diff-<sha256> links in markdown
      --no-mermaid           Omit Mermaid diagram from markdown output
      --no-color             Disable ANSI colors
      --blast-depth <n>      Max hops for untouched blast-radius scan (0-5, default: 2)
      --cwd <dir>            Target git repository or scan directory
      --port <n>             Port for `difforder ui` (default: 4173, localhost only)
      --no-open              Do not auto-open browser when running `difforder ui`
      --fail-on-cycles       Exit with code 2 if circular dependencies exist in the diff
      --fail-on-breaking     Exit with code 3 if removed exports are still used by untouched files
  -v, --version              Print version
  -h, --help                 Show help
```

## Programmatic API

```ts
import { analyzeDiff, formatMarkdown } from 'difforder';

const result = analyzeDiff({
  cwd: process.cwd(),
  ref: 'main...HEAD',
  maxBlastRadiusDepth: 2
});

console.log(result.steps.map((s) => s.path));
console.log(result.breakingExports);

const comment = formatMarkdown(result, {
  prUrl: 'https://github.com/owner/repo/pull/42'
});
```

## Local demo

Generates a small sample repo in `./demo-repo` (gitignored) and opens a realistic 10-file diff with a breaking export removal and untouched blast radius:

```bash
git clone https://github.com/KaioFerreira1/difforder.git
cd difforder
npm install
npm run build
npm run demo
```

## Contributing

PRs and issues are welcome, especially resolver fixtures for real-world projects. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
