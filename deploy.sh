#!/usr/bin/env bash
# Pushes main, then publishes site/ to the gh-pages branch.
set -euo pipefail
cd "$(dirname "$0")"
node build.mjs
if [ -n "$(git status --porcelain)" ]; then echo "Commit your changes first (the build may have updated site/sw.js)."; exit 1; fi
git push origin main
git push origin "$(git subtree split --prefix site)":refs/heads/gh-pages
