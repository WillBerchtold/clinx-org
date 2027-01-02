#!/usr/bin/env bash
# After a publish: moves the tag "published" to the commit that is live, for the next review to compare with, and keeps
# where it was in the tag "published-before", for .github/workflows/undo.yml.
#
#   scripts/deploy/mark-published.sh <commit>        needs GH_TOKEN and GITHUB_REPOSITORY
set -euo pipefail
NOW="${1:?usage: scripts/deploy/mark-published.sh <commit>}"
refs="repos/$GITHUB_REPOSITORY/git"
WAS="$(gh api "$refs/ref/tags/published" --jq .object.sha)"
if [[ "$WAS" != "$NOW" ]]; then
  gh api -X PATCH "$refs/refs/tags/published-before" -f sha="$WAS" -F force=true > /dev/null 2>&1 ||
    gh api -X POST "$refs/refs" -f ref=refs/tags/published-before -f sha="$WAS" > /dev/null
  gh api -X PATCH "$refs/refs/tags/published" -f sha="$NOW" -F force=true > /dev/null
fi
echo "mark-published: live at $NOW, before it $WAS"
