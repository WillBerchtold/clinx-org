#!/bin/sh
# Push the commit the record step just made.
#
# The job checks out the revision it started from. Another commit can land on
# the same branch before this step pushes, and a plain push is then rejected.
# Fetch the branch, replay this commit on top of it, and push. If the branch
# moves again in that moment, try twice more. If this step made no commit,
# there is nothing to push.
#
# Never forces the push. A conflict stops the run, and yesterday's files stay
# as they were.
set -eu
branch=${GITHUB_REF_NAME:?}
git fetch origin "$branch"
if git merge-base --is-ancestor HEAD "origin/$branch"; then
  exit 0
fi
git rebase "origin/$branch"
attempt=0
while [ "$attempt" -lt 3 ]; do
  attempt=$((attempt + 1))
  if git push origin "HEAD:$branch"; then
    exit 0
  fi
  git fetch origin "$branch"
  git rebase "origin/$branch"
done
echo "record-push: the branch moved and the push was still rejected" >&2
exit 1
