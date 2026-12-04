#!/bin/bash
# Shared by the run.sh of every example. Source it, do not run it:
#
#   SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
#   . "$SCRIPT_DIR/../../lib.sh"
#
# The examples run the CLI built in this repository (dist/cli/index.js), so run
# `npm run build` first. To try another build, set LEGAL_MD to its executable.
# Every output carries ".output" in its name and is ignored by git.

EXAMPLES_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$EXAMPLES_DIR/.." && pwd)"

legal_md() {
    if [ -n "${LEGAL_MD:-}" ]; then
        "$LEGAL_MD" "$@"
    else
        node "$PROJECT_ROOT/dist/cli/index.js" "$@"
    fi
}

example_start() {
    if [ -z "${LEGAL_MD:-}" ] && [ ! -f "$PROJECT_ROOT/dist/cli/index.js" ]; then
        echo "❌ Error: CLI not found at dist/cli/index.js. Run 'npm run build' first." >&2
        exit 1
    fi
    echo "🚀 $1 example..."
}

# example_done <file>...: every file the example promises must exist and not be empty.
example_done() {
    local missing=0 file
    echo "📁 Generated files:"
    for file in "$@"; do
        if [ -s "$file" ]; then
            echo "  - $file"
        else
            echo "  ❌ missing or empty: $file" >&2
            missing=1
        fi
    done
    if [ "$missing" -ne 0 ]; then
        exit 1
    fi
    echo "✅ Example completed successfully!"
}

# merge_data <data.json> <document.md> <merged.md>: writes <merged.md> with the
# keys of the JSON file as the YAML front matter, ahead of the front matter of the
# document. The CLI has no option to read data from a file.
merge_data() {
    node -e '
        const fs = require("fs");
        const [dataFile, docFile, outFile] = process.argv.slice(1);
        const data = JSON.parse(fs.readFileSync(dataFile, "utf8"));
        const keys = Object.keys(data).map((k) => k + ": " + JSON.stringify(data[k]));
        const doc = fs.readFileSync(docFile, "utf8");
        const body = doc.startsWith("---\n") ? doc.slice(4) : "---\n" + doc;
        fs.writeFileSync(outFile, "---\n" + keys.join("\n") + "\n" + body);
    ' "$1" "$2" "$3"
}
