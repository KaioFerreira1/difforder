# Changelog

## Unreleased

### Added

- Settings, global defaults and per-project overrides for appearance,
  review, editor and graph preferences. The `difforder settings` command
  also supports listing, changing, exporting and restoring preferences.
- A searchable command palette, customizable shortcuts, bundled fonts,
  theme previews, motion controls, high contrast and alternate diff colors.
- Word-level highlights, folded context, review auto-advance, vertical
  graph layout, a minimap and desktop controls in the browser.
- Support for C, C++, Swift, Dart, Elixir, Lua and Luau.
- A local review server with a repository picker, custom Git ranges and
  background session controls.
- A shared browser interface for live and offline reviews. It includes a
  dependency map, file filters, focus mode, keyboard shortcuts, light and
  dark themes, and a checklist that tracks changes to each patch.
- Searchable comparison menu with branch suggestions, commit subjects and
  short hashes. Both live and offline reviews support keyboard navigation
  in the file sort menu.
- Browser tests for the live server and standalone reports.
- Per-user Windows and macOS installation with optional startup at login.
- `difforder help`, `doctor`, `restart`, `startup`, `update` and `uninstall`.
- Verified GitHub release downloads and recovery after failed updates.
- A project switcher with search, pins, drag ordering, custom labels and
  icons, working-tree status, folder reconnection and saved review sessions.
- The add-folder button opens the system folder picker directly. Plain
  folders stay linked without initializing Git. Canceling a selection
  releases the picker so it can open again.
- Windows notification area and macOS menu bar controls for projects,
  diagnostics, updates, login preferences and server management.
- Platform archives with a private runtime and a CLI that works without
  a system Node.js installation.

### Changed

- Git reads committed and staged sources in batches. The local server reuses
  a bounded cache of Git objects and runs analysis in a worker.
- Grouped keyboard shortcuts and clearer file paths in dependency, impact
  and breaking export lists.
- Ready groups use a priority queue during topological sorting.
- Installers stop when the destination contains an unrelated project.
  Repeated demo runs preserve the existing demo directory.

### Fixed

- Repositories with a single commit on their default branch now show local
  changes instead of comparing the branch with itself.
- Historical comparisons now read the target tree independently of the
  checked-out branch. Index comparisons no longer fall back to working files.
- The analyzer follows stale imports after a deletion or rename. JavaScript
  and TypeScript checks use import bindings, including aliases, to avoid
  counting comments as references.
- Concurrent launches share a background server. Restart waits for the
  previous listener to release its port.
- Zero impact depth returns an empty list. Equally short paths retain all
  triggering files.
- Both diff layouts preserve increment and decrement statements, line numbers
  and missing-newline markers.

## 0.2.0 · 2026-12-23

- Added Vue and Svelte script blocks, Java, Kotlin, Ruby and PHP imports.
- Added breaking export warnings, risk signals and repository configuration.
- Added an interactive terminal review, split diffs and an HTML dependency graph.

## 0.1.0 · 2026-12-23

- Introduced dependency ordering, import cycle detection, file categories
  and impact analysis for JavaScript, TypeScript, Python, Go, Rust and C#.
- Added terminal, Markdown, HTML, JSON and Git orderfile output.
- Added a GitHub Action for PR comments and job summaries.
