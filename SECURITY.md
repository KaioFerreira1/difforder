# Security

## Scope

- The analyzers read source files as text. They do not import application modules or run a project's build.
- Git commands use argument arrays without shell interpolation.
- Local analysis requires no external service. The UI and daemon use loopback HTTP. The GitHub Action uses the GitHub REST API when posting PR comments.
- `--html` output escapes embedded JSON and diff content to prevent script breakout and HTML injection.
- Live review binds to loopback. The UI uses a per-session token, checks the host
  and origin, and analyzes repositories selected through the folder picker.
  Other local processes running as you can also access a loopback service.
- Review only trusted local repositories. Git may use local configuration and
  installed filters. Generated HTML contains source patches and should be
  treated as private code. The browser stores theme, layout and review fingerprints.

## Desktop installation

- The remote installers check for the latest stable desktop package. With no
  compatible asset they build from `main`. Inspect the script or use a reviewed
  checkout. Setup creates a login item for the current user by default on
  Windows and macOS. Use `-NoStartup` or `--no-startup` to skip it.
- The managed application lives in `~/.difforder/desktop`. Keep projects and
  personal files outside this directory. Setup replaces it during updates
  and removes it on uninstall.
- The native package keeps the private Node.js runtime in `~/.difforder/runtimes`.
  The Windows tray and macOS menu bar read local metadata. The menu exits
  with its server. Downloaded builds are not code-signed by the project.
- Linked project names, local paths, branch and range, file selection, layout
  and patch fingerprints persist in `~/.difforder/projects.json`. The file
  stays in place across upgrades and uninstall. An unlink operation removes
  that entry without deleting files. The browser may retain local preferences.
- The remote installer and explicit update commands or desktop menu checks
  contact GitHub. Updates compare the download with the size and
  SHA-256 digest reported by GitHub. This check relies on the GitHub account
  and release workflow being trustworthy.
- `difforder startup off` disables the next automatic start. Run
  `difforder daemon stop` to close the current listener.

## Reporting a vulnerability

Please use GitHub Security Advisories (**Security -> Advisories -> Report a vulnerability**) instead of opening a public issue.
