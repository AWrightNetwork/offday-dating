#!/usr/bin/env bash
# One command for every release, web or native. Runs exactly what CI runs, plus the native checks, and prints the
# changes that would ship. A release goes out only when this prints "PRE-RELEASE: PASS". See docs/RELEASE-CHECKLIST.md.
# Usage: scripts/prerelease.sh <target-branch> [<candidate-ref>]   e.g. scripts/prerelease.sh mobile-app native-screens
set -euo pipefail
TARGET=${1:?target branch, e.g. mobile-app or main}; CAND=${2:-HEAD}
git fetch -q origin "$TARGET:refs/remotes/origin/$TARGET"
echo "== Changes that would ship to $TARGET:"; git log --oneline "origin/$TARGET..$CAND"
git merge-base --is-ancestor "origin/$TARGET" "$CAND" || { echo "FAIL: $CAND is not a fast-forward of $TARGET"; exit 1; }
echo "== Web: install, types, lint, CSS, privacy tests, unit tests (npm run check)"
npm ci --no-audit --no-fund >/dev/null && npm run check
echo "== Web: production build"
NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=ci-placeholder npx next build >/dev/null
echo "== Native: clean install exactly as the build server does, then types"
(cd mobile && npm ci --no-audit --no-fund >/dev/null && npx tsc --noEmit)
echo "== Native: sounds still match the web's notes"
node scripts/gen-native-sounds.mjs >/dev/null && git diff --quiet -- mobile/assets/sounds || { echo "FAIL: sound files out of date"; exit 1; }
echo "PRE-RELEASE: PASS"
