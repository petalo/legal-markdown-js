#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "Metadata Export"

echo "  Processing document-with-meta.md..."
legal_md document-with-meta.md document-with-meta.output.md
legal_md document-with-meta.md document-with-meta.output.html --html

# -o names a directory here: the files are metadata.yaml and metadata.json.
echo "  Exporting its metadata to metadata-output/..."
legal_md document-with-meta.md --export-yaml -o metadata-output > /dev/null
legal_md document-with-meta.md --export-json -o metadata-output > /dev/null

example_done document-with-meta.output.md document-with-meta.output.html \
    metadata-output/metadata.yaml metadata-output/metadata.json
