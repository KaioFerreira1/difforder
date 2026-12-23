# difforder

[![CI](https://github.com/KaioFerreira1/difforder/actions/workflows/ci.yml/badge.svg)](https://github.com/KaioFerreira1/difforder/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Review a Git diff in dependency order. If `CheckoutPanel.tsx` calls a service
that imports `pricing.ts`, difforder puts the pricing change first. It also
lists files outside the diff that depend on what changed.

![Dependency graph and unified diff for money.ts in the dark theme](docs/review.png)

<details>
<summary>Light theme with a side-by-side diff</summary>

![The same changes to money.ts with the old and new code side by side](docs/review-light.png)

</details>

## Install

Install Git first. The Windows and macOS desktop packages include a private
Node.js runtime. Run the installer as your regular user. Review the
[PowerShell](install.ps1) or [shell](install.sh) script before running it.

**Windows PowerShell**

```powershell
irm https://raw.githubusercontent.com/KaioFerreira1/difforder/main/install.ps1 | iex
```

**macOS**

```sh
curl -fsSL https://raw.githubusercontent.com/KaioFerreira1/difforder/main/install.sh | sh
```

The remote commands look for a compatible stable release on GitHub. If there
is no matching package yet, they build from `main`. A source build requires
Node.js 22.12+ (22.x) or 24.x with npm. On macOS, install the Xcode Command
Line Tools to build the Swift menu.

You can also extract a release and run `.\install.ps1` on Windows or
`sh install.sh` on macOS. Choose `difforder-win32-x64.tar.gz` for Windows x64,
`difforder-darwin-arm64.tar.gz` for Apple silicon or `difforder-darwin-x64.tar.gz`
for an Intel Mac. The generic `difforder-desktop.tar.gz` uses system Node.js
and npm. It has no native menu.

The installer starts the review server in the background and opens your browser.
You can close the terminal. On Windows, look for **difforder** in the Start menu.
By default the server starts at login without opening a tab. It listens on
`127.0.0.1` and tries port `4173` first. Run `difforder daemon status` for the
actual URL if that port was busy.

| Task | Command |
| --- | --- |
| See commands and examples | `difforder help` |
| Get help with one command | `difforder help update` |
| Personalize the workspace | `difforder settings` |
| Open the browser or start a stopped server | `difforder daemon open` |
| Check the runtime, Git, CLI, login and server | `difforder doctor` |
| Restart with saved settings | `difforder restart` |
| Stop this session | `difforder daemon stop` |
| Disable or enable startup at the next login | `difforder startup off` or `difforder startup on` |
| Compare installed and stable versions | `difforder update --check` |
| Install a newer stable release | `difforder update` |
| Remove the managed installation and login item | `difforder uninstall` |

### Desktop menu

Look for the difforder arrows in the Windows notification area or macOS
menu bar. Open a recent project, check for updates, change startup settings,
run diagnostics, restart the server or quit from the menu. Windows may put
the icon under **Show hidden icons**. In Task Manager, `difforder.exe` owns the
menu and `node.exe` runs the local server. `difforder daemon status` prints the
process IDs. Closing a browser tab leaves the server running by default.

### Settings and updates

The Windows installer creates per-user Start menu and Startup shortcuts.
On macOS it writes a [LaunchAgent](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/CreatingLaunchdJobs.html).
On a fresh desktop install, macOS uses `~/.local/bin` and can add a marked
PATH entry to your shell profile. Windows uses an existing per-user npm
command directory on PATH or adds `~/.difforder/bin` to your user PATH.
Open a new terminal to pick up a new PATH entry.
Linux supports `sh install.sh` and manual background sessions.

| Installer option | Windows | macOS |
| --- | --- | --- |
| Keep the browser closed | `-NoOpen` | `--no-open` |
| Skip automatic startup | `-NoStartup` | `--no-startup` |
| Set the preferred port | `-Port 4310` | `--port 4310` |
| Choose the initial folder | `-ScanRoot "$HOME\code"` | `--scan-root "$HOME/code"` |
| Show installation status | `-Status` | `--status` |
| Remove the installation | `-Uninstall` | `--uninstall` |

Updates use the [latest stable GitHub release](https://docs.github.com/en/rest/releases/releases#get-the-latest-release).
The updater checks the package size, SHA-256 digest and version before switching.
It preserves the port, folder, login preference and stopped or running state. If the
replacement fails to start, setup attempts to restore the previous version.
A previous checkout under `~/.difforder/app` is left in place.

### Run from source

For a single foreground session, run these commands from the checkout.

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

The desktop installer provides the `difforder` command. For CLI-only use,
you can also install a published version with `npm install -g difforder`.
Manage that installation through npm.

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

Run `difforder daemon start --no-open` to start a background session manually.
`difforder daemon open` reuses it.

## Projects

![Pinned and recent repositories in the project switcher](docs/projects.png)

<details>
<summary>Project switcher in the light theme</summary>

![Pinned and recent projects with Checkout API selected in the light theme](docs/projects-light.png)

</details>

Click the **folder with a plus** to open your system's folder picker.
Select a folder to link it immediately. The **project name** opens the
switcher. Press Ctrl+P or ⌘P to search by name, path or branch. Arrow keys
move through matches and Enter opens the selection.

You can link any local folder, including an empty folder. **No Git** means
the selected folder has no repository of its own. Use **Find repositories**
to look up to two levels inside it, or **Check again** after setting up Git.
The folder stays linked either way. To paste a path, use **Add by path…**
in the project switcher.

- Pin projects and drag to reorder them, or use **Move up** and **Move down**.
- Use the three-dot menu to rename a project, pick a color and icon, open
  the folder, copy its path or remove its link. Removing a link leaves Git
  and the files on disk alone.
- The count shows changed working-tree files. The review count comes from
  the last saved comparison. A check in a circle means a clean working tree.
- Select **Close project** to clear the active review. If a folder moves,
  select **Reconnect folder** to point its saved entry at the new location.

The local library lives in `~/.difforder/projects.json`. It remembers the
last project, comparison, file, patch fingerprints, sort and layout. A
changed patch needs another review. If the checked-out branch changes,
difforder chooses a comparison for that branch and leaves Git untouched.

## Preferences

Open the gear in the toolbar or run `difforder settings`. Search by name or
choose a category. Changes apply immediately and save on this computer.
**Project** overrides a global default for the linked folder. The reset
arrow next to a setting removes the override.

![Appearance settings with theme previews and accent colors](docs/settings.png)

- **Appearance** includes six themes, seven accents, three densities and
  four motion levels. The preview updates as you change the code font,
  size, weight, spacing and ligatures. Eight Latin font families come with
  their [licenses](fonts). Segoe UI, Cascadia Code and Consolas use local
  fonts where available.
- **Accessibility** offers high contrast, stronger focus rings, larger
  controls, alternate diff colors and patterned deletions in monochrome.
  Reduced motion follows the system by default.
- **Editor** controls line numbers, word highlights, indentation, whitespace
  and how many surrounding lines to keep when folding the available patch.
- **Review** can advance after marking a file, skip reviewed files and
  collapse lockfiles. **Graph** supports vertical layout, spacing, zoom,
  connection highlighting and an optional minimap for large graphs.
- **Keyboard** lets you reassign shortcuts. Press Esc to cancel recording.
  Browsers and window managers may reserve certain combinations. The
  command palette and toolbar remain available.

<details>
<summary>Code fonts and live preview</summary>

![Sample TypeScript diff beside the font menu with JetBrains Mono selected](docs/fonts.png)

</details>

<details>
<summary>High contrast and alternate diff colors</summary>

![Accessibility settings with high contrast enabled and blue and orange diff colors selected](docs/contrast.png)

</details>

<details>
<summary>Command palette and keyboard shortcuts</summary>

![Searchable commands for changing themes, navigating files and marking files as reviewed](docs/palette.png)

</details>

Desktop preferences and shortcuts live in `~/.difforder/settings.json`.
The desktop menu also opens this panel. **General** manages login, the
preferred port, the tray and the background service. If background mode
is off, the service stops after 90 seconds without a browser heartbeat.
Use `difforder daemon open` to start it again. **Updates** contacts GitHub
when requested. The optional automatic check is off by default. Installing
an update requires confirmation.

```sh
difforder settings list
difforder settings set appearance.theme midnight
difforder settings set appearance.codeFont "Fira Code"
difforder settings set accessibility.highContrast true
difforder settings export preferences.json
difforder settings import preferences.json
difforder settings reset appearance.theme
```

The CLI transfers a full profile, including project overrides keyed by local
IDs. `difforder settings reset` clears preferences and keeps the project
library. Reload open tabs after CLI edits. The in-app export transfers global
preferences without desktop controls, network preferences or project IDs.
Offline reports store their own preferences in browser storage when available.

## Browser review

Open the **comparison menu** beside the project name. Search by branch,
range, short commit hash or subject. Picking a commit
compares it with `HEAD`. For another comparison, choose **Custom range…**
and enter a Git range or pick a local branch. Use the arrow keys to move,
Enter to select and Esc to close the menu.

<details>
<summary>Comparison menu with branches and recent commits</summary>

![Branch diff selected with working tree, staged changes and recent commits available](docs/ranges.png)

</details>

Use the **sort menu** in the review queue to switch between dependency
order and alphabetical file paths. It also works offline.

<details>
<summary>Review queue sort options</summary>

![Sort menu with dependency order selected and alphabetical order available](docs/sort.png)

</details>

Click a file in the queue or graph to open its patch.
**Dependencies** lists the files it imports and the files that import it.
**Impact** adds direct consumers outside the diff to the graph. **Risks**
explains the warnings for the selected file.

The browser remembers your checklist by repository and comparison. Updating
a text patch clears its checkmark. You can also review an exported HTML file
offline. The report includes source code, so share it only with people who
should have access to the diff.

| Key | Action |
| --- | --- |
| `Ctrl+,` / `⌘,` | Open settings |
| `Ctrl+Shift+P` / `⌘⇧P` | Open the command palette |
| `Ctrl+P` / `⌘P` | Switch project in the live UI |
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
