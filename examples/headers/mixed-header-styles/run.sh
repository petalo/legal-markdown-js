#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "Mixed Header Styles"

echo "  Processing document.md..."
legal_md document.md document.output.md
legal_md document.md document.output.html --html

example_done document.output.md document.output.html
