# Force Commands

A document can ask for its own processing options with `force_commands` in its
YAML front matter. This example generates two PDFs from a single command, with
no option on the command line.

## 📋 What this example demonstrates

- `force_commands` in the front matter of a document
- `{{key}}` in an option value, replaced by the metadata of the document
- A stylesheet next to the document, applied with `--css`
- The file name of the output, set with `--output-name`

## 📁 Files

- **contract-with-forced-options.md** - The document and its `force_commands`
- **corporate-theme.css** - The stylesheet the document asks for
- **Contract_ACME_output.pdf** - The PDF
- **Contract_ACME_output.HIGHLIGHT.pdf** - The PDF with highlighting

## 🚀 Usage

```bash
./run.sh
```

Which runs:

```bash
legal-md contract-with-forced-options.md
```

Only the CLI honours `force_commands`. The options a document may set, how they
combine with the command line, and the paths they may reach are in
[Force Commands](../../docs/features/force-commands.md).

## 🔍 Key features shown

1. **Self-configuring documents**: no flags on the command line
2. **Metadata in options**: `--title "{{title}} - {{client_name}}"`
3. **Output naming**: `--output-name Contract_{{client_code}}_output`

## 💡 Learn more

- [Force Commands](../../docs/features/force-commands.md)
