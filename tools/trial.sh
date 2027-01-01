#!/usr/bin/env bash
# Puts the branch one is on at /trial/ of the live site, without touching the real pages: a commit on main that only changes trial/.
#   tools/trial.sh 1     → https://…/chuanmen/trial/ , which leads to trial/v1/ (a new number each time, so no browser mixes old and new files)
# What is being tried out is the list in js/features.js. The admin publishes one thing at a time inside the trial; the same code has to be on main for that.
set -e
n=$1; [[ "$n" =~ ^([0-9]+|off)$ ]] || { echo "tools/trial.sh <number>|off"; exit 1; }
top=$(git rev-parse --show-toplevel); from=$(git rev-parse HEAD); tmp=$(mktemp -d)
[ -z "$(git -C "$top" status --porcelain --untracked-files=no)" ] || { echo "commit first"; exit 1; }
git -C "$top" fetch -q origin
git -C "$top" worktree add -q --detach "$tmp/w" origin/main
cd "$tmp/w"; rm -rf trial
if [ "$n" != off ]; then
  mkdir -p "trial/v$n"
  git archive "$from" index.html plaza.html ideas.html admin.html card.html admin.webmanifest icon-512.png css js tips $(git ls-tree --name-only "$from" | grep -xE 'content|assets') | tar -x -C "trial/v$n"
  printf '<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><title>串门 试用版</title><script>location.replace("v%s/" + location.search + location.hash)</script><a href="v%s/">试用版</a>\n' "$n" "$n" > trial/index.html
  for p in plaza ideas admin card; do printf '<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><title>串门 试用版</title><script>location.replace("v%s/%s.html" + location.search + location.hash)</script><a href="v%s/%s.html">试用版</a>\n' "$n" "$p" "$n" "$p" > "trial/$p.html"; done # the other pages without a number, too
else # whoever still has a link to it gets to the real site
  for v in $(git ls-tree --name-only HEAD:trial 2>/dev/null | grep -E '^v[0-9]+$'); do mkdir -p "trial/$v"; printf '<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><title>串门</title><script>location.replace("../../" + location.search + location.hash)</script><a href="../../">串门</a>\n' > "trial/$v/index.html"; done
  mkdir -p trial; printf '<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><title>串门</title><script>location.replace("../" + location.search + location.hash)</script><a href="../">串门</a>\n' > trial/index.html
fi
git add -A trial
git commit -q -m "Trial version: ${n} (from ${from:0:7}); the real pages are unchanged" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
git diff --name-only HEAD~1 | grep -v '^trial/' && { echo "something outside trial/ changed"; exit 1; }
echo "ready in $tmp/w: git -C $tmp/w push origin HEAD:main"
