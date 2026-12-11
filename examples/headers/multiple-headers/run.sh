#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "Multiple Header Levels"

echo "  Processing contract.md..."
legal_md contract.md contract.output.md
legal_md contract.md contract.output.html --html

example_done contract.output.md contract.output.html
