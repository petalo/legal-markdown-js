#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "Header Field Tracking"

echo "  Processing tracked-document.md with --highlight..."
legal_md tracked-document.md tracked-document.output.md --highlight
legal_md tracked-document.md tracked-document.output.html --html --highlight

example_done tracked-document.output.md tracked-document.output.html
