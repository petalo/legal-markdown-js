#!/bin/bash
# Runs the run.sh of every example, one after another. A failing example does
# not stop the rest: the summary lists the failures and the exit code is 1 when
# there is at least one. Needs the CLI built (npm run build) and, for the PDF
# outputs, Chrome or Chromium (LEGAL_MD_NO_SANDBOX=1 for a runner as root).

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

if [ -z "${LEGAL_MD:-}" ] && [ ! -f "$PROJECT_ROOT/dist/cli/index.js" ]; then
    echo "❌ Error: CLI not found at dist/cli/index.js. Run 'npm run build' first." >&2
    exit 1
fi

# macOS has no timeout(1) unless coreutils is installed.
TIMEOUT=()
if command -v timeout > /dev/null 2>&1; then
    TIMEOUT=(timeout 120)
elif command -v gtimeout > /dev/null 2>&1; then
    TIMEOUT=(gtimeout 120)
fi

LOG_DIR="$(mktemp -d)"
trap 'rm -rf "$LOG_DIR"' EXIT

EXAMPLE_DIRS=()
while IFS= read -r dir; do
    EXAMPLE_DIRS+=("$dir")
done < <(find "$SCRIPT_DIR" -name run.sh -type f -not -path "*/templates/*" -exec dirname {} \; | sort)

echo "🚀 Running ${#EXAMPLE_DIRS[@]} Legal Markdown examples..."
echo

FAILED_EXAMPLES=()
SUCCESS_COUNT=0

for example_dir in "${EXAMPLE_DIRS[@]}"; do
    name="${example_dir#"$SCRIPT_DIR"/}"
    log="$LOG_DIR/${name//\//_}.log"

    if (cd "$example_dir" && ${TIMEOUT[@]+"${TIMEOUT[@]}"} ./run.sh > "$log" 2>&1); then
        echo "✅ $name"
        SUCCESS_COUNT=$((SUCCESS_COUNT + 1))
    else
        echo "❌ $name"
        FAILED_EXAMPLES+=("$name")
        sed 's/^/     /' "$log" | tail -n 15
    fi
done

echo
echo "📊 Summary:"
echo "  Successful: $SUCCESS_COUNT"
echo "  Failed: ${#FAILED_EXAMPLES[@]}"
echo "  Total: ${#EXAMPLE_DIRS[@]}"

if [ "${#FAILED_EXAMPLES[@]}" -gt 0 ]; then
    echo
    echo "Failed examples:"
    printf '  - %s\n' "${FAILED_EXAMPLES[@]}"
    echo
    echo "To debug one: cd examples/<category>/<example> && ./run.sh"
    exit 1
fi

echo
echo "🎉 All examples completed successfully."
