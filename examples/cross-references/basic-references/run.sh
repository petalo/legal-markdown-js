#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "Basic Cross References"

echo "  Processing agreement.md and internal-references.md..."
legal_md agreement.md agreement.output.md
legal_md agreement.md agreement.output.html --html
legal_md internal-references.md internal-references.output.md
legal_md internal-references.md internal-references.output.html --html

example_done agreement.output.md agreement.output.html internal-references.output.md internal-references.output.html
