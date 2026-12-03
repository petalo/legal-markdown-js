#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "Complex NDA"

echo "  Processing nda-with-data.md (the data is in its front matter)..."
legal_md nda-with-data.md nda-with-data.output.md
legal_md nda-with-data.md nda-with-data.output.html --html
# --highlight writes the PDF as it is sent and, next to it, the review PDF
legal_md nda-with-data.md nda-with-data.output.pdf --pdf --highlight

example_done nda-with-data.output.md nda-with-data.output.html nda-with-data.output.pdf \
    nda-with-data.output.HIGHLIGHT.pdf
