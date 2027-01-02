#!/usr/bin/env bash
# Puts the version published before the live one back on the host, and moves the tag "published" back with it
# (.github/workflows/undo.yml). Needs CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, GH_TOKEN and GITHUB_REPOSITORY.
#   DRY_RUN=true   says what it would put back, and changes nothing
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
refs="repos/$GITHUB_REPOSITORY/git"
NOW="$(gh api "$refs/ref/tags/published" --jq .object.sha)"
if ! BEFORE="$(gh api "$refs/ref/tags/published-before" --jq .object.sha 2> /dev/null)"; then
  echo "undo: there is no tag \"published-before\" yet; the next publish makes it." >&2
  exit 1
fi
if [[ "$NOW" == "$BEFORE" ]]; then
  echo "undo: the last publish was already undone, or the same commit was published twice. This goes back one publish only." >&2
  exit 1
fi
echo "undo: live is $NOW; going back to $BEFORE"
if [[ "${DRY_RUN:-false}" == "true" ]]; then exit 0; fi
npm ci --prefix "$ROOT/deploy" --ignore-scripts --no-audit --no-fund
cd "$ROOT"
WRANGLER_SEND_METRICS=false deploy/node_modules/.bin/wrangler rollback --config wrangler.jsonc --yes --message "undo: back to $BEFORE"
gh api -X PATCH "$refs/refs/tags/published" -f sha="$BEFORE" -F force=true > /dev/null
echo "::notice::clinx.org is back as it was at $BEFORE. Now take the change out of main, or the next publish brings it back."
