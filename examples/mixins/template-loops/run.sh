#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "Template Loops"

echo "  Processing items-list.md..."
legal_md items-list.md items-list.output.md
legal_md items-list.md items-list.output.html --html

example_done items-list.output.md items-list.output.html
