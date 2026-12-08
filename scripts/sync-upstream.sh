#!/usr/bin/env bash
# Pull new work from the original repo (slaveofcode/goodwebtools) into this fork,
# then re-apply the thetools.site brand. Run from a clean working tree on `main`.
#   scripts/sync-upstream.sh
set -euo pipefail
cd "$(dirname "$0")/.."

git remote get-url upstream >/dev/null 2>&1 || git remote add upstream https://github.com/slaveofcode/goodwebtools.git
git remote set-url --push upstream DISABLED   # never push to the original repo

if [ -n "$(git status --porcelain)" ]; then
  echo "Working tree not clean - commit or stash first." >&2; exit 1
fi

git config rerere.enabled true
git fetch upstream

# On conflicts prefer upstream's text: our changes are pattern-based and are
# re-applied by rebrand.mjs right after, so nothing of ours is lost.
git merge upstream/main -X theirs -m "Merge upstream/main" || {
  echo "Merge needs manual resolution (likely a modify/delete conflict). Resolve, commit, then run: npm run rebrand" >&2; exit 1; }

node scripts/rebrand.mjs
git add -A
if ! git diff --cached --quiet; then
  git commit -m "chore: re-apply thetools.site branding after upstream sync"
fi
echo "Done. Review with: git log --oneline -5 && npm test && npm run build"
