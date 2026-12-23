# Security

## Scope

- The analyzers read source files as text. They do not import application modules or run a project's build.
- Git commands run via `execFileSync` / `spawnSync` with argument arrays (no shell interpolation).
- Local analysis requires no external service. The UI and daemon use loopback HTTP. The GitHub Action uses the GitHub REST API when posting PR comments.
- `--html` output escapes embedded JSON and diff content to prevent script breakout and HTML injection.
- Live review binds to loopback. The UI uses a per-session token, checks the host
  and origin, and analyzes repositories selected through the folder picker.
  Other local processes running as you can also access a loopback service.
- Review only trusted local repositories. Git may use local configuration and
  installed filters. Generated HTML contains source patches and should be
  treated as private code. The browser stores theme, layout and review fingerprints.

## Desktop installation

- The remote installers fetch the project's `main` branch. Inspect the script
  first, or run it from a checkout you have reviewed. Setup uses the current
  user's profile and creates a login item on Windows and macOS by default.
- The managed application lives in `~/.difforder/desktop`. Keep projects and
  personal files outside this directory. Setup replaces it during updates
  and removes it on uninstall.
- Release checks contact GitHub only when you run `difforder update` or
  `difforder update --check`. Updates compare the download with the size and
  SHA-256 digest reported by GitHub. This check relies on the GitHub account
  and release workflow being trustworthy.
- `difforder startup off` disables the next automatic start. Run
  `difforder daemon stop` to close the current listener.

## Reporting a vulnerability

Please use GitHub Security Advisories (**Security -> Advisories -> Report a vulnerability**) instead of opening a public issue.
