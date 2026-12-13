#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "CLI Usage"

echo "  Basic processing..."
legal_md demo-contract.md demo-contract.output.md

echo "  HTML generation with a title..."
legal_md demo-contract.md demo-contract.output.html --html --title "Demo Contract"

echo "  PDF generation..."
legal_md demo-contract.md demo-contract.output.pdf --pdf

echo "  Processing with highlighting..."
legal_md simple-contract.md simple-contract.output.md --highlight
legal_md simple-contract.md simple-contract.output.html --html --highlight

echo "  Reading from standard input and writing to standard output..."
legal_md --stdin --stdout < simple-contract.md > simple-contract.stdout.output.md

echo "  Batch processing demonstration..."
outputs=()
for file in demo-contract.md simple-contract.md; do
    echo "    Processing $file..."
    legal_md "$file" "${file%.md}.batch.output.md"
    outputs+=("${file%.md}.batch.output.md")
done

example_done demo-contract.output.md demo-contract.output.html demo-contract.output.pdf \
    simple-contract.output.md simple-contract.output.html simple-contract.stdout.output.md \
    "${outputs[@]}"
