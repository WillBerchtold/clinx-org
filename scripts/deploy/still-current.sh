#!/usr/bin/env bash
# Run right before publishing. Stops (exit 1) if, since this run built the site, the tag "published" has moved
# (another run published in between, so this build could replace a newer one) or main has moved.
#
#   scripts/deploy/still-current.sh <commit built> <commit the tag pointed to> exact|ahead
#     exact  main must still be the commit built (the refresh jobs: their tables sit on that commit)
#     ahead  main may have moved on, but must still hold the commit built (publish.yml: each push to main
#            queues its own publish, which runs next and compares with this one; a rewound main stops)
set -euo pipefail
BUILT="${1:?}" WAS="${2:?}" MODE="${3:?}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
git -C "$ROOT" fetch --quiet --force origin "+refs/heads/main:refs/remotes/origin/main" "+refs/tags/published:refs/tags/published"
MAIN="$(git -C "$ROOT" rev-parse origin/main)"
TAG="$(git -C "$ROOT" rev-parse 'published^{commit}')"
if [[ "$TAG" != "$WAS" ]]; then
  echo "still-current: the tag \"published\" moved from $WAS to $TAG while this run built; not publishing." >&2
  exit 1
fi
if [[ "$TAG" != "$BUILT" ]] && git -C "$ROOT" merge-base --is-ancestor "$BUILT" "$TAG"; then
  echo "still-current: a newer commit ($TAG) is already published; not publishing $BUILT over it." >&2
  exit 1
fi
if [[ "$MODE" == exact && "$MAIN" != "$BUILT" ]]; then
  echo "still-current: main moved from $BUILT to $MAIN while this run built; not publishing." >&2
  exit 1
fi
if [[ "$MODE" == ahead ]] && ! git -C "$ROOT" merge-base --is-ancestor "$BUILT" "$MAIN"; then
  echo "still-current: main ($MAIN) no longer holds $BUILT; not publishing." >&2
  exit 1
fi
echo "still-current: the tag is where this run found it, and main still holds the commit built."
