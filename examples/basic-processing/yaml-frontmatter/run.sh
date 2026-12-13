#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "YAML Front Matter"

echo "  Processing document.md..."
legal_md document.md document.output.md
legal_md document.md document.output.html --html

echo "  Processing the YAML front matter only (-y)..."
legal_md document.md document.yaml-only.output.md --yaml

example_done document.output.md document.output.html document.yaml-only.output.md
