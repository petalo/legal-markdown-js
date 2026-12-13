# 📚 Legal Markdown Examples

This directory contains comprehensive examples demonstrating all features of
Legal Markdown. Each example is self-contained with its own documentation,
executable script, and generated output files. The scripts run the CLI built in
this repository.

## 🗂️ Example Categories

### 🟢 Basic Processing

Perfect for getting started with Legal Markdown.

- **[simple-document](basic-processing/simple-document/)** - Basic document
  processing without special features
- **[yaml-frontmatter](basic-processing/yaml-frontmatter/)** - YAML metadata
  parsing and extraction

### 📋 Headers

Learn header processing and numbering systems.

- **[multiple-headers](headers/multiple-headers/)** - Multiple header levels
  with traditional syntax
- **[mixed-header-styles](headers/mixed-header-styles/)** - Mixing traditional
  and alternative header syntax
- **[header-tracking](headers/header-tracking/)** - Field tracking capabilities
  in headers

### 🔗 Cross References

Master cross-reference processing for internal section linking.

- **[basic-references](cross-references/basic-references/)** - Basic
  cross-reference syntax for internal section references

### ❓ Optional Clauses

Dynamic content with conditional logic.

- **[conditional-content](optional-clauses/conditional-content/)** - Basic
  conditional clauses with boolean logic
- **[boolean-logic](optional-clauses/boolean-logic/)** - Complex boolean
  expressions and AND/OR operations

### 🎨 Mixins & Templates

Advanced template features and data processing.

- **[helper-functions](mixins/helper-functions/)** - Date, currency, and string
  formatting functions
- **[template-loops](mixins/template-loops/)** - Array iteration and dynamic
  list generation

### 📥 Imports

Modular document construction.

- **[partial-imports](imports/partial-imports/)** - Importing external markdown
  files with @import syntax
- **[frontmatter-merging](imports/frontmatter-merging/)** - Merging the front
  matter of imported files, and `--import-root`

### 📄 Output Formats

Generate professional documents in multiple formats.

- **[pdf-generation](output-formats/pdf-generation/)** - PDF output with styling
  and field highlighting
- **[metadata-export](output-formats/metadata-export/)** - Exporting processed
  metadata to YAML/JSON

### 🏢 Advanced Examples

Real-world legal documents with complex features.

- **[office-lease-complete](advanced/office-lease-complete/)** - Complete office
  lease agreement with rich data
- **[complex-nda](advanced/complex-nda/)** - NDA with advanced conditional logic
  and multiple data sources

### 🔧 Integration

CLI usage and programmatic integration.

- **[cli-usage](integration/cli-usage/)** - Command-line interface examples and
  batch processing
- **[force-commands](force-commands/)** - A document that sets its own output
  options with `force_commands`

## 🚀 Quick Start

Build the CLI first. The PDF outputs also need Chrome or Chromium (set
`LEGAL_MD_NO_SANDBOX=1` when running as root, for example in a container).

```bash
npm run build
```

### Run a specific example

```bash
cd examples/basic-processing/simple-document
./run.sh
```

### Run all examples

```bash
examples/run-all.sh
```

`run-all.sh` runs every example even when one fails, prints the end of the
output of each failure, and exits with 1 when at least one failed. CI runs it on
every pull request.

### Run examples in a category

```bash
find headers -name run.sh -execdir ./run.sh \;
```

## 📁 File Conventions

- **`*.md`** - Input Legal Markdown files
- **`*.yaml`, `*.json`** - Metadata and data files
- **`*.output.md`** - Processed markdown output
- **`*.output.html`** - HTML output
- **`*.output.pdf`** - PDF output for printing/sharing
- **`*.output.HIGHLIGHT.pdf`**, **`*.output.HIGHLIGHT.html`** - The review
  variant of the output, with highlighting; `--highlight` writes it next to the
  normal one
- **`lib.sh`** - Shared by every `run.sh`: runs the CLI and checks the outputs
- **`run.sh`** - Executable script of the example
- **`README.md`** - Documentation of the example

Anything with `output` in its name is generated and ignored by git: the
repository keeps the sources, not the outputs. The `run.sh` of an example is the
source of truth for its commands; nothing generates them.

## 🎯 Learning Path

1. **Start with basics**: `basic-processing/simple-document`
2. **Learn YAML**: `basic-processing/yaml-frontmatter`
3. **Master headers**: `headers/multiple-headers`
4. **Add references**: `cross-references/basic-references`
5. **Try conditionals**: `optional-clauses/conditional-content`
6. **Use mixins**: `mixins/helper-functions`
7. **Generate PDFs**: `output-formats/pdf-generation`
8. **Build complex docs**: `advanced/office-lease-complete`

## 📊 What Each Example Generates

| Example          | `.md` | `.html` | `.pdf` | metadata files |
| ---------------- | ----- | ------- | ------ | -------------- |
| Basic Processing | ✅    | ✅      |        |                |
| Headers          | ✅    | ✅      |        |                |
| Cross References | ✅    | ✅      |        |                |
| Optional Clauses | ✅    | ✅      |        |                |
| Mixins           | ✅    | ✅      |        |                |
| Imports          | ✅    | ✅      |        | merging: ✅    |
| PDF Generation   | ✅    | ✅      | ✅     |                |
| Metadata Export  | ✅    | ✅      |        | ✅             |
| Advanced         | ✅    | ✅      | ✅     |                |
| CLI Usage        | ✅    | ✅      | ✅     |                |
| Force Commands   |       |         | ✅     |                |

## 🔍 Troubleshooting

**"CLI not found"**: run `npm run build` from the root of the repository.

**"Permission denied"**: `find examples -name run.sh -exec chmod +x {} \;`

**A PDF step fails**: the example needs Chrome or Chromium. See
[PDF generation](../docs/output/pdf-generation.md) in the documentation.

**More detail**: edit the `run.sh` and add `--debug` to a `legal_md` call to
print the stack trace of an error.

## 🎨 Customization

### Adding Your Own Example

1. Create the directory `examples/my-category/my-example/`.
2. Add the input documents.
3. Copy `examples/templates/run.sh` as its `run.sh` and write its commands.
4. Add a `README.md`, starting from `examples/templates/README.md`.
5. Run `./run.sh`: `run-all.sh` picks it up on its own.

### Custom Styling

```bash
legal-md input.md input.output.html --html --css custom-styles.css
```

## 📚 Documentation

- [Getting Started Guide](../docs/getting_started.md)
- [Documentation Hub](../docs/README.md)
- [CLI Reference](../docs/cli_reference.md)
- [Feature Documentation](../docs/)

---

🎉 **Happy documenting with Legal Markdown!**
