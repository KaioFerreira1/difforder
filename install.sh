#!/bin/sh
# Per-user installer for macOS and Linux. Run "sh install.sh --help" for options.
set -eu

if ! command -v node >/dev/null 2>&1 ||
   ! node -e "const [a,b]=process.versions.node.split('.').map(Number);if(a<18||(a===18&&b<18))process.exit(1)"
then
  echo 'Install Node.js 18.18 or newer with npm from https://nodejs.org and try again.' >&2
  exit 1
fi

case "$0" in
  */*|*.sh) source_dir=$(CDPATH= cd -P "$(dirname "$0")" && pwd) ;;
  *) source_dir='' ;;
esac
if [ -n "$source_dir" ] && [ -f "$source_dir/scripts/install.mjs" ]; then
  exec node "$source_dir/scripts/install.mjs" "$@"
fi
case "${1-}" in
  --status|--uninstall)
    if [ -f "$HOME/.difforder/desktop/scripts/install.mjs" ]; then
      exec node "$HOME/.difforder/desktop/scripts/install.mjs" "$@"
    fi ;;
esac

if ! command -v git >/dev/null 2>&1; then
  echo 'Install Git from https://git-scm.com and try again.' >&2
  exit 1
fi
checkout=$(mktemp -d "${TMPDIR:-/tmp}/difforder.XXXXXXXX")
trap 'rm -rf -- "$checkout"' EXIT
trap 'exit 1' HUP INT TERM
echo 'Downloading difforder from GitHub...'
git clone --quiet --depth 1 --branch main https://github.com/KaioFerreira1/difforder.git "$checkout"
node "$checkout/scripts/install.mjs" "$@"
