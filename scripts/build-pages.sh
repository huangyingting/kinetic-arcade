#!/usr/bin/env bash
# Static export for GitHub Pages. API routes can't be exported, so they are
# moved aside (with the proxy, which only exists to fix 404 status codes) for the build and restored afterwards. Output: ./out
set -euo pipefail
cd "$(dirname "$0")/.."
export NEXT_PUBLIC_STATIC=1
export NEXT_PUBLIC_BASE_PATH="${NEXT_PUBLIC_BASE_PATH:-}"
stash="$(mktemp -d)"
mv src/app/api "$stash/api"; mv src/proxy.ts "$stash/proxy.ts"
trap 'mv "$stash/api" src/app/api; mv "$stash/proxy.ts" src/proxy.ts; rm -rf "$stash"' EXIT
npx next build
touch out/.nojekyll
