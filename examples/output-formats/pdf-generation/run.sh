#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "PDF Generation"

echo "  Processing printable-agreement.md..."
legal_md printable-agreement.md printable-agreement.output.md
legal_md printable-agreement.md printable-agreement.output.html --html
# --highlight writes the PDF as it is sent and, next to it, the review PDF
# (printable-agreement.output.HIGHLIGHT.pdf)
legal_md printable-agreement.md printable-agreement.output.pdf --pdf --highlight

example_done printable-agreement.output.md printable-agreement.output.html \
    printable-agreement.output.pdf printable-agreement.output.HIGHLIGHT.pdf
