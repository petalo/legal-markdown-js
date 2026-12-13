#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "Boolean Logic"

echo "  Processing complex-conditions.md..."
legal_md complex-conditions.md complex-conditions.output.md
legal_md complex-conditions.md complex-conditions.output.html --html

example_done complex-conditions.output.md complex-conditions.output.html
