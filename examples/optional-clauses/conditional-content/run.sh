#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "Conditional Content"

echo "  Processing nda-template.md..."
legal_md nda-template.md nda-template.output.md
legal_md nda-template.md nda-template.output.html --html

example_done nda-template.output.md nda-template.output.html
