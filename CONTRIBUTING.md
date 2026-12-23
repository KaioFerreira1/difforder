# Contributing to `difforder`

Thank you for your interest in contributing to `difforder`! We welcome bug reports, documentation improvements, new language resolvers, and feature pull requests.

## Development Setup

Requirements:
- Node.js `>= 18.18.0` (Node 20+ recommended)
- Git

```bash
git clone https://github.com/KaioFerreira1/difforder.git
cd difforder
npm install
npm run typecheck
npm test
npm run build
```

## Project Structure

```text
src/
├── types.ts             # Core domain types
├── layers.ts            # Architectural layer classifier & generated-file detector
├── git.ts               # Safe git CLI wrappers (execFileSync, NUL-delimited parsing)
├── graph.ts             # Repo-wide graph builder, Tarjan SCC, Kahn topo sort, blast radius
├── analyzer.ts          # Main orchestration & phase grouping
├── cli.ts               # CLI argument parser and command runner
├── action.ts            # Zero-dependency GitHub Action entrypoint
├── resolvers/           # Language-specific import/export parsers & path resolvers
│   ├── js-ts.ts
│   ├── python.ts
│   ├── go.ts
│   ├── rust.ts
│   ├── csharp.ts
│   └── index.ts
└── formatters/          # Terminal, GitHub Markdown, interactive HTML, JSON/orderfile
    ├── terminal.ts
    ├── markdown.ts
    ├── html.ts
    └── json.ts
tests/                   # Vitest unit and end-to-end git integration tests
```

## Adding a New Language Resolver

Adding a language resolver is one of the best ways to contribute!

1. Create `src/resolvers/<language>.ts` implementing the `LanguageResolver` interface from `src/types.ts`:
   - `id`: short lowercase language identifier (e.g., `'ruby'`, `'java'`)
   - `extensions`: array of lowercase file extensions (e.g., `['.rb']`)
   - `parse(content, relPath)`: strip comments/strings safely and extract `{ language, imports, exports }`
   - `resolve(specifier, fromFile, ctx)`: resolve internal repository paths against `ctx.allFiles`
2. Register your resolver in `BUILTIN_RESOLVERS` inside `src/resolvers/index.ts`.
3. Add comprehensive unit tests in `tests/resolvers.test.ts` (including comments/strings false-positive checks and relative/package path resolution).
4. Run `npm run typecheck && npm test && npm run build`.

## Design Principles

- **Zero runtime dependencies:** Keep `dependencies` in `package.json` empty so `npx difforder` installs fast and has minimal supply-chain risk.
- **Deterministic & local-first:** Same git state must always produce the exact same reading order without external API calls.
- **Safe git execution:** Always use `execFileSync` / `spawnSync` with argument arrays — never shell string interpolation.
- **Clean commit history:** Follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `test:`, `docs:`, `ci:`, `chore:`).

## Pull Request Checklist

- [ ] `npm run typecheck` passes with zero errors
- [ ] `npm test` passes (and new behavior is covered by tests)
- [ ] `npm run build` succeeds (including `action/index.mjs` if `src/` changed)
- [ ] Documentation / `README.md` updated if CLI flags or Action inputs changed
