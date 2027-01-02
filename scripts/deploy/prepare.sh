#!/usr/bin/env bash
# Builds the site and the site as last published side by side, then checks the built site. It leaves the site in dist/
# and the site as last published in <folder>/published/dist. The tests, the types and the data have a job of their own.
#
#   scripts/deploy/prepare.sh <folder> [<the site as last published>] [--warn]
#
# The built site is scanned (every part of `npm run check:dist`) while its words are compared with the site as last
# published. --warn prints what the comparison finds and never stops on it (pull requests).
#
# With a second argument it takes the small lane: only the main pages are built (docs/publishing.md, "The two lanes").
# Everything after the two builds is the same in both lanes, and reads the whole site.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WORK="${1:?usage: scripts/deploy/prepare.sh <folder> [<the site as last published>] [--warn]}"; shift
KEPT="" WARN=""
for arg in "$@"; do if [[ "$arg" == --warn ]]; then WARN=--warn; else KEPT="$(cd "$arg" && pwd)"; fi; done
mkdir -p "$WORK/logs"
WORK="$(cd "$WORK" && pwd)"
cd "$ROOT"
export ASTRO_TELEMETRY_DISABLED=1

names=() pids=()
start() { # <name> <command...>: runs it beside the others and keeps what it prints
  local name="$1"; shift
  (SECONDS=0; code=0; "$@" > "$WORK/logs/$name.log" 2>&1 || code=$?; echo "$((SECONDS / 60))m$((SECONDS % 60))s" > "$WORK/logs/$name.time"; exit "$code") &
  names+=("$name") pids+=($!)
}
finish() { # waits for everything started, prints each log, and stops if any failed
  local failed="" i
  for i in "${!pids[@]}"; do
    local word=passed
    wait "${pids[$i]}" || { word=FAILED; failed="$failed ${names[$i]}"; }
    echo "::group::${names[$i]}: $word in $(cat "$WORK/logs/${names[$i]}.time")"
    cat "$WORK/logs/${names[$i]}.log"
    echo "::endgroup::"
  done
  names=() pids=()
  if [[ -n "$failed" ]]; then echo "::error::prepare: failed:$failed" >&2; exit 1; fi
}
published() { scripts/deploy/build-published.sh "$WORK/published" ${KEPT:+"$KEPT"} > "$WORK/commit"; }

start new-site scripts/deploy/build-at.sh "$WORK/new" "$(git rev-parse HEAD)" ${KEPT:+"$KEPT"}
start published-site published
finish
rm -rf dist
mv "$WORK/new/dist" dist

# The parts of check:dist, as package.json lists them.
while IFS= read -r part; do
  start "$(basename "${part#node }" .mjs)" bash -c "$part"
done < <(node -p "require('./package.json').scripts['check:dist'].split(' && ').join('\n')")
start changed-words npm run check:changes -- --old "$WORK/published/dist" --published "$(cat "$WORK/commit")" --list "$WORK/text-changes.txt" $WARN
finish
