# difforder

[![CI](https://github.com/KaioFerreira1/difforder/actions/workflows/ci.yml/badge.svg)](https://github.com/KaioFerreira1/difforder/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Review a Git diff in dependency order. If `CheckoutPanel.tsx` calls a service
that imports `pricing.ts`, difforder puts the pricing change first. It also
lists files outside the diff that depend on what changed.

![Reviewing a change to money.ts in difforder](docs/review.png)

[See the same change in the light theme with a split diff](docs/review-light.png)

## Get started

The CLI needs Git and Node.js 18.18 or later. Analysis runs locally with no
runtime packages. To try a published version in a Git repository, run
`npx difforder ui`. To use the features in this checkout, build from source
with Node.js 22.12+ (22.x) or 24.x.

```sh
npm ci
npm run build
node dist/bin.js ui
```

The browser opens on `127.0.0.1`. The default port is `4173`. If it is busy,
the server prints the port it picked. Press Ctrl+C to stop it.

For a sample review, run `npm run demo` after the build. It writes an offline
report and prints its path. The example changes ten files and removes
`formatMoney` while two unchanged pages still import it. An existing
`demo-repo` folder is left alone.

## Daily use

Install the CLI with `npm install -g difforder` or run `npm link` from a
built checkout. The examples below assume the `difforder` command is on your PATH.

```sh
difforder                            # Tracked changes against HEAD
difforder --untracked                # Include new files in the working tree
difforder --staged                   # Only the index
difforder main...HEAD                # Changes since the merge base
difforder HEAD~3..HEAD               # Compare two committed trees
difforder diff main...HEAD           # Native Git diff in review order
difforder review main...HEAD         # Interactive terminal review
difforder ui --cwd ../my-project     # Open the browser for a specific project
```

The terminal review uses `j` and `k` to move, Enter to open a patch, `x` to
mark a file reviewed, `b` to toggle affected files and `q` to quit.

For a background session, use `difforder daemon start`. You can reopen it
with `difforder daemon open`, check it with `difforder daemon status` and
stop it with `difforder daemon stop`. The optional [PowerShell](install.ps1)
and [shell](install.sh) installers clone the project under `~/.difforder/app`,
build it, link the command and start the background session. Review the
installer before running it.

## Browser review

Pick a repository and revision range. Click a file in the queue or graph.
**Dependencies** lists the files it imports and the files that import it.
**Impact** adds direct consumers outside the diff to the graph. **Risks**
explains the warnings for the selected file.

The browser remembers your checklist by repository and comparison. Updating
a text patch clears its checkmark. You can also review an exported HTML file
offline. The report includes source code, so share it only with people who
should have access to the diff.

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

## Reports

```sh
difforder main...HEAD --html review.html
difforder main...HEAD --format json -o review.json
difforder main...HEAD --format markdown --pr-url https://github.com/owner/repo/pull/42
difforder main...HEAD --orderfile -o .gitorderfile
git diff -O .gitorderfile main...HEAD
```

Use `--no-mermaid` for plain Markdown or `--no-color` for plain terminal
output. Run `difforder --help` for the complete option list.

## How the order works

An inversion means a reader sees a consumer before a dependency it imports.
In the demo, alphabetical order produces 12 inversions. Dependency order
reduces that count to zero.

1. Read static imports from the working tree, index or selected commit.
2. Keep edges between changed source files. Group import cycles with Tarjan's
   algorithm so a reviewer can read each cycle together.
3. Sort the groups topologically. Break ties using configured priorities,
   file category, number of consumers, size of the change and path.
4. Place generated files and lockfiles last. Follow reverse imports to find
   unchanged consumers up to the configured depth.

A cycle can leave inversions in the proposed order. Review time is a
rough estimate based on changed lines. A warning about test changes means
the diff lacks a matching test update. It says nothing about test coverage.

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

## Configuration

Put settings in `.difforder.json` at the repository root or in the `difforder`
field of `package.json`. The separate file takes precedence.

```json
{
  "ignore": ["**/*.snap", "src/generated/**"],
  "prioritize": ["docs/RFC.md", "prisma/schema.prisma"],
  "blastDepth": 2,
  "failOnCycles": false,
  "failOnBreaking": false
}
```

`prioritize` breaks ties among files whose dependencies are ready. Paths use
forward slashes and support `*`, `**` and `?`. Set `--blast-depth` from 0 to 5.
Zero hides the list of affected files. Breaking export checks still run.

The reporting command exits with `0` on success and `1` on errors. Use
`--fail-on-cycles` for exit code `2` on cycles or `--fail-on-breaking` for
`3` when an unchanged consumer still references a removed export. A breaking
export takes precedence if both checks fail. Start with warnings and check
the results on your codebase before making either check mandatory.

## GitHub Action

This workflow writes a job summary with read-only permissions. Replace
`COMMIT_SHA` with a reviewed commit from the action repository.

```yaml
name: Review order
on: pull_request

permissions:
  contents: read

jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: KaioFerreira1/difforder@COMMIT_SHA
        with:
          comment-mode: summary-only
          blast-depth: 2
```

For PR comments, grant `pull-requests: write` and choose `sticky` to update
the existing comment or `new` to post on every run. Use `summary-only` for
read-only tokens. The Action has its own `fail-on-cycles` and
`fail-on-breaking` inputs. Both default to `false`.

Other workflow steps can read `files`, `inversions_fixed`, `cycles`,
`blast_radius`, `breaking_exports`, `risk_signals` and `estimated_minutes`.
See [action.yml](action.yml) for the input and output definitions.

## JavaScript API

```js
import { analyzeDiff, formatMarkdown } from 'difforder';

const result = analyzeDiff({ ref: 'main...HEAD', maxBlastRadiusDepth: 2 });
console.log(result.steps.map((step) => step.path));
console.log(formatMarkdown(result));
```

Set `includeDiffText: true` when passing the result to `formatHtml`.
The JSON formatter omits patches by default.

## Project

[Contributing](CONTRIBUTING.md) · [Changes](CHANGELOG.md) · [Security](SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [MIT license](LICENSE)
