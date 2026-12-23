#!/usr/bin/env sh
# difforder installer for macOS & Linux
# Usage: curl -fsSL https://raw.githubusercontent.com/KaioFerreira1/difforder/main/install.sh | sh

set -eu

REPO_URL="https://github.com/KaioFerreira1/difforder.git"
INSTALL_ROOT="${HOME}/.difforder"
APP_DIR="${INSTALL_ROOT}/app"

printf "\nInstalling difforder...\n"

if ! command -v node >/dev/null 2>&1; then
  printf "Error: Node.js (>= 18.18) is required. Install from https://nodejs.org\n" >&2
  exit 1
fi

if ! command -v git >/dev/null 2>&1; then
  printf "Error: Git is required.\n" >&2
  exit 1
fi

mkdir -p "$INSTALL_ROOT"

if [ -d "$APP_DIR/.git" ]; then
  if [ "$(git -C "$APP_DIR" remote get-url origin)" != "$REPO_URL" ]; then
    printf "Unexpected repository in %s. Leaving it untouched.\n" "$APP_DIR" >&2
    exit 1
  fi
  git -C "$APP_DIR" pull --ff-only origin main
else
  if [ -e "$APP_DIR" ] || [ -L "$APP_DIR" ]; then
    printf "Directory %s already exists. Leaving it untouched.\n" "$APP_DIR" >&2
    exit 1
  fi
  git clone --depth 1 "$REPO_URL" "$APP_DIR"
fi

(
  cd "$APP_DIR"
  npm ci --silent
  npm run build --silent
  npm link --silent
)

printf "\ndifforder installed!\n"
difforder daemon start
printf "\nCommands:\n"
printf "  difforder daemon status   # check background process\n"
printf "  difforder daemon open     # open UI in browser\n"
printf "  difforder daemon stop     # stop background process\n"
printf "  difforder main...HEAD     # CLI review order in any git repo\n\n"
