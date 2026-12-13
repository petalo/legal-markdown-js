# LegalMarkdown Examples

This directory contains example files demonstrating various features of
LegalMarkdown.

## File Overview

Documents in this directory:

- `example.md` - Main example showing multiple features
- `simple-contract.md` - Simple contract template
- `demo-contract.md` - Contract used by the CLI usage example
- `metadata-example.md` - A template whose metadata is kept in a separate file
- `office-lease-with-data.md` - Lease with its data in the front matter
- `purchase-ticket.md`, `ticket.md`, `ticket-with-data.md` - Purchase ticket
  with loops and conditionals

Metadata files, in `../data/`:

- `agreement-metadata.json` - Software license agreement metadata
- `advanced-metadata.json` - Advanced features metadata example
- `ticket-data.json` - Data of the purchase ticket

## Usage

To process any example file:

```bash
# Basic processing
npx legal-md examples/example.md examples/output.md

# Process only the YAML front matter
npx legal-md examples/example.md examples/yaml-only.output.md --yaml

# Debug mode
npx legal-md examples/example.md examples/debug.output.md --debug

# Export metadata
npx legal-md examples/example.md --export-yaml
```

The metadata files of `data/` are not read by an option of the CLI: copy their
keys into the YAML front matter of the document. `merge_data` of
[`lib.sh`](../lib.sh) does it for a JSON file.

## Creating Your Own Examples

1. Start with YAML front matter (optional)
2. Use header notation: `l.`, `ll.`, `lll.`, etc.
3. Add optional clauses with `[clause]{condition}`
4. Include imports with `@import filename.md`
5. Reference other sections with `{{reference}}`
