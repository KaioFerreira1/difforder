# Security Policy

## Threat Model & Design

`difforder` is designed to be safe to run on untrusted repositories and in CI pipelines:

- **Zero code execution:** `difforder` statically parses source files as text — it never evaluates or executes target repository code.
- **Zero runtime dependencies:** No third-party runtime packages are loaded when running `difforder` or its GitHub Action.
- **No command injection:** All Git invocations use `execFileSync` / `spawnSync` with explicit argument arrays (`shell: false`).
- **Offline by default:** The CLI never makes network requests. Only the GitHub Action (`src/action.ts`) calls the GitHub REST API using the caller-provided token to post/update PR comments.
- **Safe HTML output:** Embedded JSON and diff text in `--html` reports are escaped to prevent `</script>` breakout and HTML injection.

## Supported Versions

| Version | Supported |
| :--- | :---: |
| `0.1.x` | Yes |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately via GitHub Security Advisories:
- Go to the repository **Security** tab → **Advisories** → **Report a vulnerability**.

You can expect an initial acknowledgment within 72 hours and coordinated disclosure once a fix is ready.
