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
- `tests/` Vitest unit and temporary-repo integration tests

## Adding a language resolver

1. Create `src/resolvers/<lang>.ts` implementing `LanguageResolver` from `src/types.ts`.
2. Register it in `BUILTIN_RESOLVERS` inside `src/resolvers/index.ts`.
3. Export the resolver from `src/index.ts`. Add examples in `tests/languages.test.ts` for real edges, comments, strings and unsupported dynamic imports.
4. Run `npm run typecheck && npm test && npm run build`.

## Guidelines

- Keep `dependencies` in `package.json` empty (zero runtime dependencies).
- Keep embedded browser functions self-contained. Test the generated HTML without a server.
- Run `git` only via `execFileSync` / `spawnSync` with argument arrays.
- Rebuild `action/index.mjs` (`npm run build`) whenever `src/` changes.
- Use Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `ci:`, `chore:`).
