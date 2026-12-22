#!/usr/bin/env bash
# Commits only what passes. Checks exactly the staged files in a clean copy, so half-finished
# work elsewhere in the tree can neither break the check nor sneak into the commit.
#
#   scripts/commit-verified.sh "message" path...      (use . for everything)
#
# Takes a few minutes. On failure it unstages, prints what failed and keeps the copy.
set -u
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1
repo=$PWD; msg=$1; shift
git add -A -- "$@" || exit 1
copy=$(mktemp -d /tmp/hijack-verify.XXXX)
git archive "$(git write-tree)" | tar -x -C "$copy"
ln -s "$repo/node_modules" "$copy/node_modules"
cd "$copy" || exit 1
for job in typecheck test audit build; do
  (timeout 1700 npm run -s $job > $job.log 2>&1; echo "$job $?" >> results) &
done
wait
# Alone, because it is heavy: beside the others the game loads too slowly and looks broken.
timeout 1700 npm run -s check > check.log 2>&1; echo "check $?" >> results
cd "$repo" || exit 1
for p in $(pgrep -f vite); do case "$(readlink /proc/$p/cwd)" in "$copy"*) kill "$p" ;; esac; done
if [ "$(grep -c ' 0$' "$copy/results")" = 5 ]; then
  git commit -q -m "$msg" && git log --oneline -1
  rm -r "$copy"
else
  for job in $(grep -v ' 0$' "$copy/results" | cut -d' ' -f1); do echo "== $job"; tail -25 "$copy/$job.log"; done
  git reset -q
  echo "NOT COMMITTED. Copy kept in $copy"
  exit 1
fi
