# Security

## Scope

- `difforder` reads source files as plain text and does not execute repository code.
- Zero runtime dependencies.
- Git commands run via `execFileSync` / `spawnSync` with argument arrays (no shell interpolation).
- The CLI makes no network requests. The GitHub Action (`src/action.ts`) only calls the GitHub REST API with the token passed to the job.
- `--html` output escapes embedded JSON and diff content to prevent script breakout and HTML injection.

## Reporting a vulnerability

Please use GitHub Security Advisories (**Security -> Advisories -> Report a vulnerability**) instead of opening a public issue.
