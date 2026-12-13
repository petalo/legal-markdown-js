#!/bin/sh
# Installs the legal-md macOS binary from a GitHub release.
#
# The binary is checked against the SHA256SUMS file published with the same
# release before it is installed.
#
# Environment:
#   INSTALL_DIR           Destination directory (default: /usr/local/bin)
#   LEGAL_MD_VERSION      Release tag to install, e.g. v5.0.0 (default: latest)
#   LEGAL_MD_BASE_URL     Override the download base URL (used by tests)
set -eu

REPO="petalo/legal-markdown-js"
BINARY_NAME="legal-md"
INSTALL_DIR="${INSTALL_DIR:-/usr/local/bin}"

fail() {
  echo "Error: $*" >&2
  exit 1
}

# Detect OS
OS=$(uname -s)
if [ "$OS" != "Darwin" ]; then
  fail "This installer only supports macOS."
fi

# Detect architecture
ARCH=$(uname -m)
if [ "$ARCH" = "arm64" ]; then
  ASSET="legal-md-macos-arm64"
elif [ "$ARCH" = "x86_64" ]; then
  ASSET="legal-md-macos-x64"
else
  fail "Unsupported architecture: $ARCH"
fi

if [ -n "${LEGAL_MD_BASE_URL:-}" ]; then
  BASE_URL="$LEGAL_MD_BASE_URL"
elif [ -n "${LEGAL_MD_VERSION:-}" ]; then
  BASE_URL="https://github.com/${REPO}/releases/download/${LEGAL_MD_VERSION}"
else
  BASE_URL="https://github.com/${REPO}/releases/latest/download"
fi

# Private temporary directory, removed on every exit path.
TMP_DIR=$(mktemp -d "${TMPDIR:-/tmp}/legal-md-install.XXXXXX")
trap 'rm -rf "$TMP_DIR"' EXIT INT TERM

sha256_of() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    fail "Neither shasum nor sha256sum is available to verify the download."
  fi
}

echo "Downloading ${BINARY_NAME} for macOS (${ARCH})..."
curl -fsSL "${BASE_URL}/SHA256SUMS" -o "${TMP_DIR}/SHA256SUMS" ||
  fail "Could not download SHA256SUMS from ${BASE_URL}."
curl -fsSL "${BASE_URL}/${ASSET}" -o "${TMP_DIR}/${ASSET}" ||
  fail "Could not download ${ASSET} from ${BASE_URL}."

EXPECTED=$(awk -v asset="$ASSET" '$2 == asset || $2 == "*" asset { print $1; exit }' "${TMP_DIR}/SHA256SUMS")
[ -n "$EXPECTED" ] || fail "SHA256SUMS has no entry for ${ASSET}."
ACTUAL=$(sha256_of "${TMP_DIR}/${ASSET}")
if [ "$EXPECTED" != "$ACTUAL" ]; then
  fail "Checksum mismatch for ${ASSET} (expected ${EXPECTED}, got ${ACTUAL}). Nothing was installed."
fi
echo "Checksum verified."

if [ ! -d "$INSTALL_DIR" ] || [ ! -w "$INSTALL_DIR" ]; then
  cat >&2 <<MSG
Error: cannot write to ${INSTALL_DIR}.
Either re-run with elevated permissions:
  curl -fsSL https://github.com/${REPO}/releases/latest/download/install.sh | sudo sh
or install into a directory you own:
  curl -fsSL https://github.com/${REPO}/releases/latest/download/install.sh | INSTALL_DIR="\$HOME/.local/bin" sh
(the directory must exist and be on your PATH).
MSG
  exit 1
fi

echo "Installing to ${INSTALL_DIR}/${BINARY_NAME}..."
chmod +x "${TMP_DIR}/${ASSET}"
mv -f "${TMP_DIR}/${ASSET}" "${INSTALL_DIR}/${BINARY_NAME}"

echo ""
echo "Done. Run '${BINARY_NAME} --help' to get started."
