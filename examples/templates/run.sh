#!/bin/bash
# Template of the run.sh of a new example. Copy it next to the documents of the
# example, change the title and the commands, and list the files the example
# generates in example_done. run-all.sh skips this directory.
#
# Adjust the path to lib.sh to the depth of the example: examples/<category>/<name>
# uses "$SCRIPT_DIR/../../lib.sh".
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../lib.sh"
cd "$SCRIPT_DIR"

example_start "$(basename "$SCRIPT_DIR")"

# Name every output "<name>.output.<ext>": git ignores it.
# legal_md <input> <output> [options]; the options choose the format.
#
#   legal_md document.md document.output.md
#   legal_md document.md document.output.html --html
#   legal_md document.md document.output.pdf --pdf --highlight
#
# A template with its data in a JSON file:
#
#   merge_data data.json template.md template.merged.output.md
#   legal_md template.merged.output.md filled.output.md
#   rm -f template.merged.output.md

example_done
