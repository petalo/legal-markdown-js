#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "Partial Imports"

echo "  Processing main-contract.md (it imports clauses/confidentiality.md)..."
legal_md main-contract.md main-contract.output.md
legal_md main-contract.md main-contract.output.html --html

example_done main-contract.output.md main-contract.output.html
