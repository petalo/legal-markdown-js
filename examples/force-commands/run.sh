#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../lib.sh"
cd "$SCRIPT_DIR"

example_start "Force Commands"

# No output path on the command line: --output-name of the document names the files.
echo "  Processing contract-with-forced-options.md..."
legal_md contract-with-forced-options.md

example_done Contract_ACME_output.pdf Contract_ACME_output.HIGHLIGHT.pdf
