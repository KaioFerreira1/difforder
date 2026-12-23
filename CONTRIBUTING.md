# Contributing

## Local setup

Requires Node.js >= 18.18 and Git.

```bash
git clone https://github.com/KaioFerreira1/difforder.git
cd difforder
npm install
npm run typecheck
npm test
npm run build
```

## Layout

- `src/resolvers/` language import/export parsers and path resolvers
- `src/graph.ts` repo-wide graph builder, Tarjan SCC, Kahn topological sort, blast radius
- `src/risks.ts` base-vs-head removed export checks and risk signals
- `src/analyzer.ts` orchestrates git + config + graph + phases
- `src/formatters/` terminal, GitHub Markdown, standalone HTML, JSON/orderfile
- `src/cli.ts`, `src/tui.ts`, `src/action.ts` CLI, interactive review TUI, GitHub Action
- `tests/` Vitest unit and temporary-repo integration tests

## Adding a language resolver

1. Create `src/resolvers/<lang>.ts` implementing `LanguageResolver` from `src/types.ts`.
2. Register it in `BUILTIN_RESOLVERS` inside `src/resolvers/index.ts`.
3. Add unit tests in `tests/resolvers.test.ts` (make sure comments and strings do not produce false imports).
4. Run `npm run typecheck && npm test && npm run build`.

## Guidelines

- Keep `dependencies` in `package.json` empty (zero runtime dependencies).
- Run `git` only via `execFileSync` / `spawnSync` with argument arrays.
- Rebuild `action/index.mjs` (`npm run build`) whenever `src/` changes.
- Use Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `ci:`, `chore:`).
