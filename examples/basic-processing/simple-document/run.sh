#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "Simple Document Processing"

echo "  Processing input.md and example.md..."
legal_md input.md input.output.md
legal_md input.md input.output.html --html
legal_md example.md example.output.md
legal_md example.md example.output.html --html

example_done input.output.md input.output.html example.output.md example.output.html
