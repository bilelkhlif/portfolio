#!/usr/bin/env bash
# Build and publish dist/ to the gh-pages branch (keeps that branch's history).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
npm run build
REMOTE="$(git remote get-url origin)"
TMP="$(mktemp -d)"
if git ls-remote --exit-code --heads "$REMOTE" gh-pages >/dev/null 2>&1; then
  git clone --quiet --depth 1 --branch gh-pages "$REMOTE" "$TMP"
else
  git init --quiet "$TMP" && git -C "$TMP" checkout --quiet -b gh-pages && git -C "$TMP" remote add origin "$REMOTE"
fi
find "$TMP" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -R dist/. "$TMP/"
touch "$TMP/.nojekyll"
SRC="$(git rev-parse --short HEAD)"
git -C "$TMP" add -A
git -C "$TMP" -c user.name="$(git config user.name)" -c user.email="$(git config user.email)" commit --quiet -m "Deploy ${SRC}" || echo "nothing to deploy"
git -C "$TMP" push --quiet origin gh-pages
rm -rf "$TMP"
echo "deployed ${SRC}"
