#!/bin/sh
# Fails unless the given GitHub release carries both macOS binaries,
# install.sh and SHA256SUMS.
#
# Usage: scripts/verify-release-assets.sh <tag>
# Requires the GitHub CLI (`gh`) with a token that can read the release.
set -eu

TAG="${1:-}"
[ -n "$TAG" ] || {
  echo "Usage: $0 <tag>" >&2
  exit 2
}

ASSETS=$(gh release view "$TAG" --json assets --jq '.assets[].name')

missing=""
for expected in legal-md-macos-arm64 legal-md-macos-x64 install.sh SHA256SUMS; do
  if ! printf '%s\n' "$ASSETS" | grep -qx "$expected"; then
    missing="$missing $expected"
  fi
done

if [ -n "$missing" ]; then
  echo "Release $TAG is missing assets:$missing" >&2
  exit 1
fi
echo "Release $TAG has all expected assets."
