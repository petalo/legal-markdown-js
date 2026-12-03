#!/bin/bash
# Frontmatter merging demo: the YAML front matter of imported files is merged
# into the metadata of the main document (the main document wins).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/../../lib.sh"
cd "$SCRIPT_DIR"

example_start "Frontmatter Merging"

mkdir -p output

# 1. The main document imports three components; the metadata of each one is merged.
echo "  1. Processing main-contract.md with frontmatter merging (the default)..."
legal_md main-contract.md output/merged-contract.md

# 2. The merged metadata, exported. The names of the files come from the
#    meta-yaml-output and meta-json-output keys of main-contract.md.
echo "  2. Exporting the merged metadata..."
legal_md main-contract.md --export-json --export-yaml > /dev/null

# 3. Without the merge, the imported files add text but no metadata.
echo "  3. Processing main-contract.md without frontmatter merging (comparison)..."
legal_md main-contract.md output/no-merge.md --disable-frontmatter-merge 2>&1 | cut -c1-100

# 4. The templates import from ../components, outside their own directory, so
#    that directory is named with --import-root.
echo "  4. Processing the templates with --import-root components..."
legal_md templates/basic-service-agreement.md output/basic-agreement.md \
    --import-root components --log-import-operations
legal_md templates/complex-enterprise-contract.md output/enterprise-contract.md \
    --import-root components --log-import-operations

# 5. Imported front matter cannot set the reserved fields (level-*, force_commands, meta-*).
echo "  5. Importing front matter with reserved fields..."
cat > output/security-component.md <<'MD'
---
level-one: 'HACKED %n'
force_commands: '--pdf'
meta-yaml-output: 'hacked.yaml'
legitimate_field: 'safe value'
---

Imported text.
MD
cat > output/test-security.md <<'MD'
---
title: 'Security Test'
---

# Security Test

@import security-component.md

This is allowed: {{legitimate_field}}
MD
legal_md output/test-security.md output/security-filtered.md --log-import-operations

echo "  Merged metadata of main-contract.md:"
node -e '
    const meta = JSON.parse(require("fs").readFileSync("output/contract-metadata.json", "utf8"));
    console.log("   - top-level keys: " + Object.keys(meta).join(", "));
    console.log("   - title: " + meta.title);
    console.log("   - liability_cap: " + meta.liability_cap);
'

example_done output/merged-contract.md output/contract-metadata.yaml output/contract-metadata.json \
    output/no-merge.md output/basic-agreement.md output/enterprise-contract.md \
    output/security-filtered.md
