#!/bin/sh
# Per-user installer for macOS and Linux. Run "sh install.sh --help" for options.
set -eu
repo=KaioFerreira1/difforder
setup() {
  folder=$1
  shift
  runtime=node
  if [ -x "$folder/engine/node" ]; then
    runtime=$folder/engine/node
  elif [ -f "$HOME/.difforder/desktop/installation.json" ] && [ "$(uname -s)" = Darwin ]; then
    engine=$(/usr/bin/plutil -extract engine raw -o - "$HOME/.difforder/desktop/installation.json" 2>/dev/null || :)
    if printf '%s' "$engine" | grep -Eq '^[a-f0-9]{64}$' && [ -x "$HOME/.difforder/runtimes/$engine/node" ]; then
      runtime=$HOME/.difforder/runtimes/$engine/node
    fi
  fi
  if ! command -v "$runtime" >/dev/null 2>&1 ||
     ! "$runtime" -e "const [a,b]=process.versions.node.split('.').map(Number);if(a<18||(a===18&&b<18))process.exit(1)"
  then
    echo 'Use the macOS desktop package or install Node.js and npm to build from source.' >&2
    exit 1
  fi
  "$runtime" "$folder/scripts/install.mjs" "$@"
}

case "$0" in
  */*|*.sh) source_dir=$(CDPATH= cd -P "$(dirname "$0")" && pwd) ;;
  *) source_dir='' ;;
esac
if [ -n "$source_dir" ] && [ -f "$source_dir/scripts/install.mjs" ]; then
  setup "$source_dir" "$@"
  exit
fi
case "${1-}" in
  --status|--uninstall)
    if [ -f "$HOME/.difforder/desktop/scripts/install.mjs" ]; then
      setup "$HOME/.difforder/desktop" "$@"
      exit
    fi ;;
esac

checkout=$(mktemp -d "${TMPDIR:-/tmp}/difforder.XXXXXXXX")
trap 'rm -rf -- "$checkout"' EXIT
trap 'exit 1' HUP INT TERM
echo 'Downloading difforder from GitHub...'

if [ "$(uname -s)" = Darwin ]; then
  arch=x64
  if [ "$(uname -m)" = arm64 ]; then arch=arm64; fi
  name=difforder-darwin-$arch.tar.gz
  meta=$checkout/latest.json
  status=$(curl -sSL --max-time 30 -w '%{http_code}' -o "$meta" "https://api.github.com/repos/$repo/releases/latest")
  if [ "$status" = 200 ]; then
    field() { /usr/bin/plutil -extract "$1" raw -o - "$meta"; }
    tag=$(field tag_name)
    printf '%s' "$tag" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+$' || exit 1
    i=0
    while asset=$(field "assets.$i.name" 2>/dev/null); do
      if [ "$asset" = "$name" ]; then
        expected=$(field "assets.$i.digest")
        curl -fsSL --max-time 180 "https://github.com/$repo/releases/download/$tag/$name" -o "$checkout/$name"
        actual=$(shasum -a 256 "$checkout/$name" | cut -d ' ' -f 1)
        if [ "sha256:$actual" != "$expected" ]; then echo 'Package verification failed.' >&2; exit 1; fi
        tar -xzf "$checkout/$name" -C "$checkout"
        setup "$checkout" "$@"
        exit
      fi
      i=$((i+1))
    done
  elif [ "$status" != 404 ]; then
    echo "GitHub release check failed (HTTP $status)." >&2
    exit 1
  fi
fi
if ! command -v git >/dev/null 2>&1; then
  echo 'Install Git from https://git-scm.com and try again.' >&2
  exit 1
fi
git clone --quiet --depth 1 --branch main "https://github.com/$repo.git" "$checkout/source"
setup "$checkout/source" "$@"
