#!/usr/bin/env bash
# Builds the site as last published, for the review gate (scripts/check-text-changes.mjs) to compare with.
#
# The commit last published is the one the tag "published" points to. Each job that publishes moves the tag
# after it publishes (publish.yml to the commit it built; the refresh jobs to the commit that records the data
# they published). This checks that commit out in <folder> and builds it there, with today's clock, so dates
# that follow the clock read the same in both builds. It reuses this checkout's node_modules when the lock
# file is the same, and installs from the old lock file when it is not.
#
#   scripts/deploy/build-published.sh <folder>    builds <folder>/dist; prints only the commit
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
OUT="${1:?usage: scripts/deploy/build-published.sh <folder>}"

# The tag as the repository holds it now, not as the checkout found it.
git -C "$ROOT" fetch --quiet --force origin "+refs/tags/published:refs/tags/published" 2>/dev/null || true
if ! SHA="$(git -C "$ROOT" rev-parse --verify --quiet 'published^{commit}')"; then
  echo "build-published: there is no tag \"published\", so the site as last published cannot be built." >&2
  echo "build-published: create it once at the commit that is live: git tag published <commit> && git push origin published" >&2
  exit 2
fi

rm -rf "$OUT"
git -C "$ROOT" worktree add --quiet --detach "$OUT" "$SHA"
if cmp -s "$ROOT/package-lock.json" "$OUT/package-lock.json" && [[ -d "$ROOT/node_modules" ]]; then
  ln -s "$ROOT/node_modules" "$OUT/node_modules"
else
  (cd "$OUT" && npm ci --no-audit --no-fund >&2)
fi
if ! (cd "$OUT" && ASTRO_TELEMETRY_DISABLED=1 npm run build >&2); then
  echo "build-published: the commit last published ($SHA) did not build, so there is nothing to compare with." >&2
  exit 3
fi
echo "$SHA"
