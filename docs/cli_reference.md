# CLI Reference

Complete command-line interface documentation for Legal Markdown JS.

## Table of Contents

- [Basic Usage](#basic-usage)
- [Command Syntax](#command-syntax)
- [Options Reference](#options-reference)
- [Processing Options](#processing-options)
- [Output Options](#output-options)
- [Format Options](#format-options)
- [Source File Archiving](#source-file-archiving)
- [Advanced Options](#advanced-options)
- [Input/Output Methods](#inputoutput-methods)
- [Examples](#examples)
- [Exit Codes](#exit-codes)
- [Terminal UI (`legal-md ui`)](#terminal-ui-legal-md-ui)
- [Configuration Files](#configuration-files)
- [Troubleshooting](#troubleshooting)

## Basic Usage

```bash
legal-md [options] [input] [output]
```

The CLI accepts an input file and optional output file. If no output file is
specified, the processed content is written to stdout.

## Command Syntax

### Positional Arguments

```bash
legal-md input.md output.md
```

- `input`: Path to the input file (required unless using `--stdin`). A relative path is
  looked up inside `paths.input` when the configuration sets it; see
  [Configuration](advanced/configuration.md#paths)
- `output`: Path to the output file (optional, defaults to stdout). With `--html`,
  `--pdf` or `--docx` each format adds its extension: only `.md`, `.markdown`, `.txt`,
  `.html`, `.htm`, `.pdf` and `.docx` are replaced, and any other dot is part of the
  name (`"contract v1.2" --html` writes `contract v1.2.html`)

### Global Options

```bash
legal-md --help
legal-md --version
```

## Options Reference

### Help and Version

| Option            | Description                          |
| ----------------- | ------------------------------------ |
| `--help`, `-h`    | Show help                            |
| `--version`, `-V` | Output the version number            |
| `--llms-txt`      | Print bundled llms.txt for AI agents |

### Processing Control

| Option                        | Description                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------ |
| `--debug`, `-d`               | Enable debug mode (prints the stack trace of an error)                         |
| `--strict`                    | Exit with code 7 when fields are left unresolved (outputs are still written)   |
| `--yaml`, `-y`                | Process only YAML front matter                                                 |
| `--headers`                   | Write the source with its front matter filled in with header patterns and stop |
| `--no-headers`                | Skip header processing                                                         |
| `--no-clauses`                | Skip optional clause processing                                                |
| `--no-references`             | Skip cross-reference processing                                                |
| `--no-imports`                | Skip import processing                                                         |
| `--no-mixins`                 | Do not substitute `{{fields}}` (they stay as written)                          |
| `--no-reset`                  | Disable header numbering reset (continuous numbering)                          |
| `--no-indent`                 | Disable header indentation in Markdown output                                  |
| `--enable-field-tracking`     | Add field tracking spans to markdown output                                    |
| `--ast-field-tracking`        | Over `processing.astFieldTracking: false`                                      |
| `--logic-branch-highlighting` | Over `processing.logicBranchHighlighting: false`                               |
| `--bracketed-as-pending`      | Count a value such as `[To be defined]` as an unresolved field                 |
| `--import-root <dir>`         | Directory the document may reach besides its own (repeatable)                  |
| `--disable-frontmatter-merge` | Do not merge the frontmatter of imported files                                 |
| `--import-tracing`            | Add HTML comments showing imported content boundaries                          |
| `--log-import-operations`     | Warn about imported frontmatter that is dropped                                |
| `--no-force-commands`         | Leave the `force_commands` of the document out, without a warning              |

### Output Control

| Option                              | Description                                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `--stdout`                          | Write output to standard output (text/HTML workflows only)                                                          |
| `--stdin`                           | Read input from standard input                                                                                      |
| `--to-markdown`                     | Write the processed Markdown to a file (`<name>.processed.md` without an output name; with `--stdout`, only prints) |
| `--export-yaml`                     | Export metadata as YAML                                                                                             |
| `--export-json`                     | Export metadata as JSON                                                                                             |
| `--output-path <path>`, `-o <path>` | Path of the metadata export: a directory, or a file (see below)                                                     |

### Format Generation

| Option                   | Description                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------- |
| `--pdf`                  | Generate PDF output                                                                   |
| `--pdf-connector <name>` | Select PDF backend: `auto`, `puppeteer`, `system-chrome`, `weasyprint`                |
| `--no-sandbox`           | Launch Chrome without its sandbox for PDF output                                      |
| `--html`                 | Generate HTML output                                                                  |
| `--docx`                 | Generate DOCX output                                                                  |
| `--format <size>`        | Page size of PDF/DOCX output: `A4` or `Letter` (default: `pdf.format`)                |
| `--highlight`            | Enable field highlighting in HTML/PDF/DOCX                                            |
| `--no-highlight`         | No highlighted variant, over `processing.highlight` (a document's `--highlight` wins) |
| `--css <path>`           | Path to custom CSS file                                                               |
| `--title <title>`        | Document title for HTML/PDF/DOCX                                                      |
| `--archive-source [dir]` | Move the source to an archive directory after processing (default: `paths.archive`)   |

## Processing Options

### Basic Processing

```bash
# Standard processing
legal-md input.md output.md

# Debug mode
legal-md --debug input.md output.md

# Process only specific parts
legal-md --yaml input.md output.md          # Only YAML front matter
legal-md --headers input.md output.md       # Write the source with its header patterns filled in
```

### Selective Processing

```bash
# Skip specific processors
legal-md --no-headers input.md output.md     # Skip headers
legal-md --no-mixins input.md output.md      # Leave {{fields}} as written
legal-md --no-clauses input.md output.md     # Skip optional clauses
legal-md --no-references input.md output.md  # Skip cross-references
legal-md --no-imports input.md output.md     # Skip imports

# Enable field tracking in markdown output
legal-md --enable-field-tracking input.md output.md  # Add HTML spans for tracking

# Combine multiple skip options
legal-md --no-headers --no-mixins input.md output.md
```

### Field Tracking Options

```bash
# Enable field tracking in markdown output (Ruby compatibility: disabled by default)
legal-md --enable-field-tracking input.md output.md

# Mark the branches of the conditions, whatever the configuration says
legal-md --enable-field-tracking --logic-branch-highlighting input.md output.md

# Field tracking is automatically enabled for HTML, PDF, and DOCX output
legal-md --html --highlight input.md        # HTML with field tracking
legal-md --pdf --highlight input.md         # PDF with field tracking
legal-md --docx --highlight input.md        # DOCX with field tracking
```

**Note**: Field tracking adds HTML `<span>` elements to mark template variables
and expressions in the output. This is useful for document review and debugging,
but may not be desired for clean markdown output. The feature maintains
compatibility with the original Ruby LegalMarkdown by being disabled by default
for markdown output.

### Frontmatter Merging Options

Legal Markdown JS automatically merges frontmatter (YAML metadata) from imported
files into the main document. This powerful feature allows template composition
and data inheritance.

```bash
# Default behavior: frontmatter merging enabled
legal-md contract-template.md output.md

# Disable frontmatter merging
legal-md contract-template.md --disable-frontmatter-merge output.md

# Enable import tracing for debugging
legal-md contract-template.md --import-tracing output.md

# Warn about imported frontmatter that is dropped
legal-md contract-template.md --log-import-operations output.md

# Combine multiple import options
legal-md template.md --import-tracing --log-import-operations output.md
```

**Frontmatter Merging Features:**

- **Automatic Merging**: Imported files' YAML frontmatter is automatically
  merged into the main document
- **Type Validation**: Optional validation ensures compatible data types during
  merging
- **Import Tracing**: HTML comments mark imported content boundaries for
  debugging
- **Detailed Logging**: Comprehensive logging of merge operations for
  troubleshooting
- **Conflict Resolution**: Smart handling of conflicting keys between documents

### Header Processing Options

```bash
# Continuous numbering (don't reset at each level)
legal-md --no-reset input.md output.md

# Flat formatting (no indentation)
legal-md --no-indent input.md output.md

# Both options
legal-md --no-reset --no-indent input.md output.md
```

## Output Options

### Standard Output

```bash
# Process to file
legal-md input.md output.md

# Process to stdout
legal-md input.md --stdout
legal-md input.md  # Same as above when no output file specified
```

Notes:

- `--pdf --stdout` and `--docx --stdout` are rejected (PDF and DOCX are binary), also with `--html`
  or `--highlight`.
- `--stdin --pdf --stdout` and `--stdin --docx --stdout` are rejected (binary
  outputs must go to files).

### Metadata Export

```bash
# Export metadata as YAML
legal-md --export-yaml input.md output.md

# Export metadata as JSON
legal-md --export-json input.md output.md

# In a directory: ./metadata/metadata.json
legal-md --export-json --output-path ./metadata input.md output.md

# In a file
legal-md --export-json -o input.json input.md output.md

# Both formats: ./metadata/metadata.yaml and ./metadata/metadata.json
legal-md --export-yaml --export-json -o ./metadata input.md output.md
```

`--output-path` (`-o`) is only the path of the metadata export. The document goes to
the second argument, or to stdout. Without `--export-yaml` or `--export-json` the
option is an error: exit code 2, and nothing is written.

- A path with no extension, with a final `/` or of a directory that exists is a
  directory. The files are `metadata.yaml` and `metadata.json`, or the ones the
  document names (`meta-yaml-output`, `meta-json-output`). The document only gives
  names: what is written is the format you export, and no other.
- Any other path is the file of the format you export, and it wins over the name in
  the document. With the two formats, or with the path of the document output, it is
  an error: exit code 2, and nothing is written.

## Format Options

### PDF Generation

```bash
# Generate PDF
legal-md input.md --pdf

# Generate PDF with a specific backend
legal-md input.md --pdf --pdf-connector system-chrome

# PDF with custom title
legal-md input.md --pdf --title "Legal Document"

# PDF with highlighting
legal-md input.md --pdf --highlight

# PDF with custom CSS
legal-md input.md --pdf --css ./styles/legal.css

# PDF with all options
legal-md input.md --pdf --highlight --title "Contract" --css ./styles/contract.css
```

### HTML Generation

```bash
# Generate HTML
legal-md input.md --html

# HTML with highlighting
legal-md input.md --html --highlight

# HTML with custom CSS
legal-md input.md --html --css ./styles/legal.css

# HTML with title
legal-md input.md --html --title "Legal Document"
```

### DOCX Generation

```bash
# Generate DOCX
legal-md input.md --docx

# DOCX with highlighting
legal-md input.md --docx --highlight

# DOCX with custom CSS
legal-md input.md --docx --css ./styles/legal.css

# DOCX with title
legal-md input.md --docx --title "Legal Document"

# DOCX from stdin (binary output must go to file)
cat input.md | legal-md --stdin --docx ./output/document.docx

# DOCX + HIGHLIGHT versions from stdin
cat input.md | legal-md --stdin --docx --highlight ./output/document.docx
```

DOCX CLI notes:

- Custom DOCX `headerTemplate` / `footerTemplate` are API options (not CLI
  flags).
- Use [DOCX Generation](output/docx-generation.md) for full mapping details
  (`list-style-type`, structural classes, page breaks, signatures/TOC behavior).

### Combined Output

```bash
# Generate PDF, HTML and DOCX in one run
legal-md input.md --pdf --html --docx --highlight --title "Contract"
```

### Source File Archiving

Legal Markdown JS features **smart archiving** that automatically moves source
files to a specified directory after successful processing. The system
intelligently handles different content scenarios to optimize file management.

```bash
# Archive to the default directory (paths.archive or ARCHIVE_DIR; ./processed otherwise)
legal-md input.md --archive-source

# Archive to custom directory
legal-md input.md --archive-source ./completed

# Archive with PDF generation
legal-md input.md --pdf --archive-source ./processed-pdfs

# Archive with custom directory path
legal-md input.md --archive-source "/path/to/archive"
```

#### Smart Archiving Logic

The archiving system compares the original file content with the processed
content to determine the optimal archiving strategy:

**The processed text is the same as the source** (no frontmatter, no template
syntax, nothing to resolve):

```bash
document.md → archive/document.md
```

Only the source is archived, moved as it is. This preserves reusable template
files.

**The processed text is different** (frontmatter, imports, `{{fields}}`,
headers...):

```bash
document.md → archive/document.ORIGINAL.md   # the source, moved
            → archive/document.PROCESSED.md  # the processed text
```

The frontmatter is not part of the processed text, so a document with frontmatter
and no template is archived as an original and a processed copy:

- `.ORIGINAL` - The source file
- `.PROCESSED` - The processed text

See [Smart archiving](features/smart-archiving.md) for the rules and examples.

#### Archive Features

- **Smart Content Comparison**: Detects whether processing changed the text
- **Dual Archiving**: Keeps both the source and the processed text when they
  differ
- **Template Preservation**: Keeps a source that processing leaves as it was
  intact
- **Automatic Directory Creation**: Archive directories are created if they
  don't exist
- **Conflict Resolution**: If files with the same name exist, they are
  automatically renamed (e.g., `document_1.md`, `document.ORIGINAL_1.md`)
- **Error Handling**: Processing continues even if archiving fails (with
  warnings)
- **Path Resolution**: Supports both relative and absolute archive paths

#### Configuration

The default archive directory can be configured via environment variables:

```bash
# Set default archive directory
export ARCHIVE_DIR="./processed"

# Use in command
legal-md input.md --archive-source  # Uses ./processed
```

See [Configuration Files](#configuration-files) for more details on environment
setup.

## Force Commands

Legal Markdown supports **document-driven configuration** through the
`force_commands` feature. This allows documents to specify their own processing
options directly in the YAML front matter, making documents self-configuring and
portable.

### Basic Usage

Add a `force_commands` field to your document's YAML front matter:

```yaml
---
title: Service Agreement
client: Acme Corp
force_commands: --pdf --highlight --css corporate.css
---
# {{title}}

This agreement is between us and {{client}}.
```

When processed, this document will automatically:

- Generate PDF output
- Enable field highlighting
- Apply corporate.css styling

### Syntax

```yaml
---
force_commands: >
  --css theme.css --pdf --highlight --output-name {{title}}_{{date}}.pdf
  --title "{{title}} - {{client}}"
---
```

### Supported Commands

| Command                       | Description                                               |
| ----------------------------- | --------------------------------------------------------- |
| `--css <file>`                | Stylesheet, inside the directories the document may reach |
| `--output-name <name>`        | Name of the output files, inside the output directory     |
| `--title <title>`             | Document title                                            |
| `--pdf`, `--html`, `--docx`   | Output formats                                            |
| `--highlight`                 | Field highlighting                                        |
| `--ast-field-tracking`        | As the flag of the same name                              |
| `--logic-branch-highlighting` | As the flag of the same name                              |
| `--format <size>`             | Page size, `A4` or `Letter`                               |
| `--landscape`                 | Landscape orientation                                     |
| `--debug`                     | Debug mode                                                |

Anything else is ignored with a warning, the metadata export included.
`--no-force-commands` on the command line leaves all of them out, without a
warning; a document cannot set it.

### Template Support

Values may hold metadata paths such as `{{client.name}}`. Helpers and conditions
are not evaluated: an option that uses them is ignored with a warning.

```yaml
---
client_name: Acme Corporation
force_commands: >
  --output-name Contract_{{client_name}} --title "Agreement - {{client_name}}"
  --pdf
---
```

This generates `Contract_Acme Corporation.pdf`.

### Alternative Field Names

The feature supports multiple naming conventions:

- `force_commands` (recommended)
- `force-commands`
- `forceCommands`
- `commands`

### Priority

Highest first: `force_commands`, command line, environment, project
configuration, global configuration, defaults. One exception: an output path on
the command line wins over `--output-name`. A warning names each option given on
the command line that `force_commands` replaces with another value.

Force commands override only the options they explicitly set:

```bash
legal-md document.md --html  # CLI says HTML

# Document has: force_commands: --pdf
# Result: both are generated
```

### Examples

```bash
# Document with force commands processes automatically
legal-md self-configuring-document.md

# No CLI flags needed - everything specified in document
# Force commands handle: --pdf --highlight --css --title
```

See the [Force Commands Guide](features/force-commands.md) for detailed
examples.

## Advanced Options

### Error Handling

```bash
# Debug mode for troubleshooting
legal-md --debug input.md output.md
```

### Input Formats

The input is Markdown. `.tex` and `.rst` files are rejected with exit code 3.

## Input/Output Methods

### File Processing

```bash
# Standard file processing
legal-md input.md output.md

# Process multiple files
legal-md contract.md processed-contract.md
legal-md brief.md processed-brief.md
```

### Standard Input/Output

```bash
# Read from stdin, write to stdout
cat input.md | legal-md --stdin --stdout

# Read from stdin, write to file
cat input.md | legal-md --stdin output.md

# Read from file, write to stdout
legal-md input.md --stdout

# Pipe processing
cat input.md | legal-md --stdin --stdout > output.md
```

### Standard Input with Formatted Output (HTML/PDF/DOCX)

```bash
# HTML from stdin to stdout
cat input.md | legal-md --stdin --html --stdout

# HTML from stdin to file
cat input.md | legal-md --stdin --html output.html

# PDF from stdin to file
cat input.md | legal-md --stdin --pdf output.pdf

# DOCX from stdin to file
cat input.md | legal-md --stdin --docx output.docx
```

Restrictions:

- Binary outputs (`--pdf`, `--docx`) cannot be streamed to stdout in stdin mode.
- When using `--stdin` with formatted output (`--html`, `--pdf`, `--docx`),
  provide an output file path unless you are explicitly using `--html --stdout`.

### Combining with Other Tools

```bash
# Process and convert with pandoc
legal-md input.md --stdout | pandoc -f markdown -t docx -o output.docx

# Process and format
legal-md input.md --stdout | prettier --parser markdown

# Process multiple files with find
find . -name "*.md" -exec legal-md {} {}.processed \;
```

## Examples

### Basic Document Processing

```bash
# Process a contract
legal-md contract.md processed-contract.md

# Process with debug output
legal-md --debug contract.md processed-contract.md

# Auto-populate header patterns into YAML metadata
legal-md --headers contract.md contract-with-auto-headers.md
```

### PDF Generation Examples

```bash
# Generate PDF with highlighting
legal-md contract.md --pdf --highlight

# Generate PDF with custom styling
legal-md contract.md --pdf --css ./styles/contract.css --title "Service Agreement"

# Generate both normal and highlighted PDFs
legal-md contract.md --pdf --highlight --title "Contract Review"
```

### Source File Archiving

```bash
# Archive source after processing (smart archiving)
legal-md contract.md --archive-source

# Archive to custom directory
legal-md contract.md --archive-source ./completed-contracts

# Process to PDF and archive source
legal-md contract.md --pdf --highlight --archive-source ./processed

# Archive with conflict resolution (automatic renaming)
legal-md duplicate.md --archive-source ./archive  # Creates duplicate_1.md if duplicate.md exists
```

#### Smart Archiving Examples

```bash
# Static document (no frontmatter, no template syntax)
legal-md static-clause.md --archive-source ./archive
# Result: archive/static-clause.md (single file)

# Document with frontmatter, imports or fields
legal-md contract-template.md --archive-source ./archive
# Result: archive/contract-template.ORIGINAL.md (template)
#         archive/contract-template.PROCESSED.md (processed)

# PDF generation with smart archiving
legal-md complex-document.md --pdf --highlight --archive-source ./processed
# Archives both template and processed versions if content differs

# Batch processing with smart archiving
for file in templates/*.md; do
  legal-md "$file" --pdf --archive-source ./archive
done
# Each file is intelligently archived based on content changes
```

### Batch Processing

```bash
# Process all markdown files in directory
for file in *.md; do
  legal-md "$file" "processed-$file"
done

# Process with consistent options and archive sources
for file in *.md; do
  legal-md "$file" --pdf --highlight --archive-source ./processed
done

# Process with find and archive
find ./documents -name "*.md" -exec legal-md --pdf --highlight --archive-source ./archive {} \;
```

### Metadata Export

```bash
# Export metadata for inspection
legal-md --export-json contract.md processed-contract.md

# Export to custom location
legal-md --export-yaml --output-path ./metadata contract.md processed-contract.md
```

### Field Tracking Examples

```bash
# Generate markdown with field tracking for review
legal-md --enable-field-tracking contract.md reviewed-contract.md

# Generate HTML with field tracking (automatic)
legal-md --html --highlight contract.md

# Generate PDF with field tracking (automatic)
legal-md --pdf --highlight contract.md

# Process with field tracking and export metadata
legal-md --enable-field-tracking --export-json contract.md processed-contract.md

# Process with frontmatter merging disabled
legal-md --disable-frontmatter-merge contract-template.md processed-contract.md

# Process with import tracing for debugging
legal-md --import-tracing contract-template.md debug-contract.md
```

### Pipeline Processing

```bash
# Process and generate PDF in one command
legal-md contract.md --pdf --highlight --title "Final Contract"

# Process from template with data
cat template.md | legal-md --stdin --stdout > final-document.md
```

## Exit Codes

The CLI returns standard exit codes:

| Code | Description                                                                                      |
| ---- | ------------------------------------------------------------------------------------------------ |
| 0    | Success (there may be warnings)                                                                  |
| 1    | General error                                                                                    |
| 2    | Invalid command line arguments, options or configuration; `init` without a terminal              |
| 3    | Input not found, unreadable or unsupported (`.tex`, `.rst`), or outside the allowed directories  |
| 4    | Output or metadata export cannot be written, is outside the allowed directories, or is the input |
| 5    | YAML parsing error in the frontmatter                                                            |
| 6    | Template error                                                                                   |
| 7    | `--strict` and fields left unresolved (the document is generated)                                |

### Example Error Handling

```bash
# Check exit code
legal-md input.md output.md
if [ $? -eq 0 ]; then
  echo "Processing successful"
else
  echo "Processing failed with code $?"
fi

# Use in scripts
legal-md input.md output.md || {
  echo "Processing failed"
  exit 1
}
```

## Terminal UI (`legal-md ui`)

`legal-md ui [document]` opens a document (or lets you choose one under `paths.input`, newest
first, typing to filter) and shows what a run would do:

```text
contract.md
  Formats    PDF                       automatic
  Highlight  no                        default
  Style      the included one          default
  Page       A4                        project configuration
  Document   --title "Marco" (used)
  Pending    2: provider, signing_date
  Writes     contract.pdf              EXISTS
  Command    legal-md contract.md --pdf
```

Each row says where its value comes from: chosen in the UI, the document, the environment, the
project or global configuration, or the default. The UI has no option of its own but the format it
picks when nothing asks for one (`ui.format`: `auto` is PDF if a PDF can be made, else DOCX). The
command is exactly the one it runs: what you choose is a `legal-md` command line, read by the same
parser as the CLI. Run it again to get the same files.

- If the document has `force_commands`, the UI shows them and asks whether to use them (Yes is
  preselected). No adds `--no-force-commands`. What the document sets cannot be edited in the UI;
  reject it to change it.
- From the summary you can change the formats (add to those of the document), highlighting
  (`--highlight`, `--no-highlight`), the stylesheet, the page size and the output name (a name goes to
  `paths.output`; a path with a directory is relative to the current directory).
- Before writing over a file that exists it asks, with No preselected.
- It generates what was reviewed: if the document or one of its imports changed after the summary,
  it shows the summary again.
- Prompts and messages go to stderr; the written files go to stdout, one per line.
- Esc goes back; Ctrl-C or Ctrl-D exit with 130 and write nothing (during generation, some files
  may already be written, as with the command).
- It needs a terminal: without one on stdin or stderr, or with `TERM=dumb`, it exits with 2 and
  writes nothing. Use `legal-md <document> --pdf` there. The other exit codes are those of the
  command. Archiving, metadata export and debug options are not in the UI: copy the command and add
  the flag. It is in English; Windows should work but is not tested.

## Configuration Files

Use the built-in commands:

```bash
# Interactive project config in current repo
legal-md init

# Interactive global config in ~/.config/legal-md/config.yaml
legal-md init --global

# Inspect active config and source files
legal-md config show

# Read one value
legal-md config get paths.input

# Set one value
legal-md config set processing.locale es-ES
```

### Supported project config files

`legal-md` looks in the current directory and then in its parents, up to the home
directory. In each, the first match wins:

- `package.json` (`legalmd` key)
- `.legalmdrc`
- `.legalmdrc.yaml`
- `.legalmdrc.json`
- `legalmd.config.js` and `legalmd.config.ts`, only in the current directory. The
  second needs the `typescript` package, which is not installed with legal-md

`config set` writes the file in effect, or creates `.legalmdrc.yaml` when there
is none. It rejects unknown keys and invalid values with exit code 2.

### Config shape (current)

```yaml
paths:
  images: .
  styles: .
  input: .
  output: .
  archive: ./processed
  imports: [] # other directories a document may reach

logging:
  level: warn # error | warn | info | debug (default: warn)
  debug: false

processing:
  highlight: false
  enableFieldTracking: false
  astFieldTracking: true
  logicBranchHighlighting: true
  bracketedAsPending: false
  locale: en

pdf:
  connector: auto # auto | puppeteer | system-chrome | weasyprint
  format: A4 # A4 | Letter
  margin:
    top: 1in
    bottom: 1in
    left: 1in
    right: 1in
```

## Troubleshooting

### Common Issues

#### Command Not Found

```bash
# Check installation
npm list -g legal-markdown-js

# Reinstall if needed
npm install -g legal-markdown-js

# Use npx as alternative
npx legal-md input.md output.md
```

#### Permission Errors

```bash
# Check file permissions
ls -la input.md

# Use sudo if needed (not recommended)
sudo legal-md input.md output.md

# Better: fix file permissions
chmod 644 input.md
```

#### Processing Errors

```bash
# Use debug mode
legal-md --debug input.md output.md

# Check YAML syntax
legal-md --yaml input.md

```

### Debug Output

Enable debug mode to see which file is processed and what the run ended with:

```bash
legal-md --debug input.md output.md
```

`--debug` prints which file is processed, the processor in use and the metadata
of the document, whatever the output format, and, when a run fails, the stack trace of the error. The detail
of the internal steps (field by field) is what `LOG_LEVEL=debug` shows:

```bash
LOG_LEVEL=debug legal-md input.md output.md
```

### Performance Issues

```bash
# Skip unnecessary processing
legal-md --no-mixins --no-imports input.md output.md

# Process only what you need
legal-md --no-references --no-clauses input.md output.md
```

### Memory Issues

```bash
# Increase Node.js memory limit
node --max-old-space-size=4096 $(which legal-md) input.md output.md
```

For more troubleshooting help, see the
[Getting Started](getting_started.md#troubleshooting) guide.
