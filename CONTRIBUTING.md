# Contributing

## Local setup

Use Node.js 22.12+ (22.x) or 24.x and Git for development. The built CLI supports Node 18.18+.

```bash
git clone https://github.com/KaioFerreira1/difforder.git
cd difforder
npm ci
npm run typecheck
npm test
npm run build
```

Run `npx playwright-core install chromium --only-shell` once, then `npm run test:ui`
to check the live server and static HTML in Chromium. You can also set
`CHROMIUM_PATH` to an existing Chromium executable.

Run `npm run test:install` to exercise setup in an isolated home directory.
It tests port fallback, startup settings, CLI help, concurrent launches,
a simulated GitHub release, rollback after a failed start and removal.
The macOS CI job checks the plist with `plutil` and uses the login agent
when a GUI session is available.

Run `npm run bench` to measure two Git comparisons for each repository size
from 200 to 10,000 files. Each run includes patches for 40 changed files and
checks the dependency order. Compare timings on the same machine.

## Layout

- `src/resolvers/` language import/export parsers and path resolvers
- `src/graph.ts` repo-wide graph builder, Tarjan SCC, Kahn topological sort, blast radius
- `src/risks.ts` base-vs-head removed export checks and risk signals
- `src/analyzer.ts` orchestrates git + config + graph + phases
- `src/formatters/` terminal, GitHub Markdown, standalone HTML, JSON/orderfile
- `src/formatters/ui/` shared browser components for live and offline review
- `src/server.ts` and `src/analysis-worker.ts` local API and analysis worker
- `src/cli.ts`, `src/tui.ts`, `src/action.ts` CLI, interactive review TUI, GitHub Action
- `src/projects.ts` and `src/project-api.ts` local library and authenticated project routes
- `desktop/` native Windows notification area and macOS status menu
- `src/desktop.ts` and `src/update.ts` desktop commands and release checks
- `scripts/install.mjs` and `scripts/login.mjs` setup, rollback and user login items
- `tests/` Vitest unit and temporary-repo integration tests

## Desktop releases

Run `npm run package:desktop` to build `difforder-desktop.tar.gz`. It contains
the compiled CLI, installer scripts, package metadata and license. Test the
archive in a separate profile before publishing.

On Windows or macOS, `npm run package:native` compiles the menu and bundles
the current Node executable with its upstream license. Windows uses the .NET
Framework C# compiler and macOS uses `xcrun swiftc`. The generated `native/`
and `engine/` directories and archives stay out of version control.

Run `node scripts/test-native.mjs` after packaging. It tests the extracted archive
with a private home directory and a PATH without Node or npm. The Windows
test also exercises migration from the original npm link. Browser coverage
includes project switching, customization, reordering and session restoration.
Pass `--screenshots` to `node scripts/test-projects.mjs` to refresh both previews.

Use a stable tag matching the version in `package.json`, such as `v1.2.3`.
The release workflow checks the version and attaches the generic archive
and platform builds to GitHub. The updater selects a matching build and checks the
[asset digest](https://docs.github.com/en/rest/releases/assets#get-a-release-asset).
It ignores unpublished commits and never installs an older version.

## Adding a language resolver

1. Create `src/resolvers/<lang>.ts` implementing `LanguageResolver` from `src/types.ts`.
2. Register it in `BUILTIN_RESOLVERS` inside `src/resolvers/index.ts`.
3. Export the resolver from `src/index.ts`. Add examples in `tests/languages.test.ts` for real edges, comments, strings and unsupported dynamic imports.
4. Run `npm run typecheck && npm test && npm run build`.

## Guidelines

- Keep `dependencies` in `package.json` empty (zero runtime dependencies).
- Keep embedded browser functions self-contained. Test the generated HTML without a server.
- Run `git` with argument arrays and no shell interpolation.
- Rebuild `action/index.mjs` (`npm run build`) whenever `src/` changes.
- Use Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `ci:`, `chore:`).
