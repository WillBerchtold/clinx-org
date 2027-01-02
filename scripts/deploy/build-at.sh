#!/usr/bin/env bash
# Checks a commit out in <folder> and builds the site there, with today's clock.
#
#   scripts/deploy/build-at.sh <folder> <commit> [<the site as last published>]
#
# With a third argument it builds the main pages only, and takes the record pages from that site (docs/publishing.md,
# "The two lanes"). It reuses this checkout's node_modules when the lock file is the same, and installs from the
# commit's own lock file when it is not.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
OUT="${1:?}" SHA="${2:?}" KEPT="${3:-}"

rm -rf "$OUT"
git -C "$ROOT" worktree prune
git -C "$ROOT" worktree add --quiet --detach "$OUT" "$SHA"
if cmp -s "$ROOT/package-lock.json" "$OUT/package-lock.json" && [[ -d "$ROOT/node_modules" ]]; then
  ln -s "$ROOT/node_modules" "$OUT/node_modules"
else
  (cd "$OUT" && npm ci --no-audit --no-fund)
fi
if [[ -n "$KEPT" ]]; then node "$ROOT/scripts/deploy/record-pages.mjs" --take-out "$OUT"; fi
(cd "$OUT" && ASTRO_TELEMETRY_DISABLED=1 npm run build)
if [[ -n "$KEPT" ]]; then
  node "$ROOT/scripts/deploy/record-pages.mjs" --join "$KEPT" "$OUT/dist"
  (cd "$OUT" && node scripts/sitemap.mjs)
fi
