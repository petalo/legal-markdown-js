#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "Office Lease Agreement"

echo "  Processing lease-agreement.md (a template: its fields stay unresolved)..."
legal_md lease-agreement.md lease-agreement.output.md
legal_md lease-agreement.md lease-agreement.output.html --html
legal_md lease-agreement.md lease-agreement.output.pdf --pdf

echo "  Processing lease-agreement.md with the data of lease-data.json..."
merged="lease-with-data.merged.output.md"
merge_data lease-data.json lease-agreement.md "$merged"
legal_md "$merged" lease-with-data.output.md
legal_md "$merged" lease-with-data.output.html --html
# --highlight writes the PDF as it is sent and, next to it, the review PDF
legal_md "$merged" lease-with-data.output.pdf --pdf --highlight
rm -f "$merged"

echo "  Processing lease-with-data.md (the data is in its front matter)..."
legal_md lease-with-data.md lease-with-data-frontmatter.output.md

example_done lease-agreement.output.md lease-agreement.output.html lease-agreement.output.pdf \
    lease-with-data.output.md lease-with-data.output.html lease-with-data.output.pdf \
    lease-with-data.output.HIGHLIGHT.pdf \
    lease-with-data-frontmatter.output.md
