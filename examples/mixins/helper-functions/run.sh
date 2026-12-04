#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "Helper Functions"

echo "  Processing formatted-contract.md and formatted-contract-handlebars.md..."
legal_md formatted-contract.md formatted-contract.output.md
legal_md formatted-contract.md formatted-contract.output.html --html
legal_md formatted-contract-handlebars.md formatted-contract-handlebars.output.md
legal_md formatted-contract-handlebars.md formatted-contract-handlebars.output.html --html

example_done formatted-contract.output.md formatted-contract.output.html \
    formatted-contract-handlebars.output.md formatted-contract-handlebars.output.html
