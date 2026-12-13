# Overview

Legal Markdown JS turns a contract-friendly Markdown document with YAML front matter into Markdown, HTML, PDF, DOCX and metadata exports. This set of pages describes how the 5.0 code does it, module by module. The syntax and the options are in the user documentation (`docs/features/`, `docs/cli_reference.md`); here is what happens inside.

## System Purpose

The project exists to:

- give the same output from the CLI, the library and the browser bundle, for the same input and options
- read a document once, with one parser per syntax, and never rewrite its text with regular expressions after the template has run
- tell the author what could not be resolved, with the file and line, instead of printing a guess

## The Pipeline

One call of `processLegalMarkdown` (`src/extensions/remark/legal-markdown-processor.ts`) runs nine steps. Steps 1 to 3 build one text, steps 4 to 6 turn it into a template that prints markers, and steps 7 to 9 work on a Markdown tree.

```mermaid
flowchart TD
    A[1. Read and normalise line endings] --> B[2. Parse the front matter]
    B --> C[3. Assemble the imports and the source map]
    C --> D[4. Mask code and escapes]
    D --> E[5. Scan the optional clauses]
    E --> F[6. One Handlebars pass: values go to the value table]
    F --> G[7. Parse with remark, run the plugins]
    G --> H[8. Put the values in the tree]
    H --> I[9. Markdown from the tree, HTML from the same tree]
    I --> J[PDF and DOCX start from the HTML]
```

| Step | What it does                                                               | Where                                                                     |
| ---- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 1-3  | The document and its imports become one text, with a map of line origins   | `src/core/imports/assemble-document.ts`                                   |
| 4    | Code and `\{{ }}` escapes are hidden from every later step                 | `src/core/pipeline/literal-text.ts`                                       |
| 5    | `[text]{condition}` and `[{{key}}text]` become template blocks             | `src/core/pipeline/optional-clauses.ts`                                   |
| 6    | The template prints markers; the values wait in a table of the call        | `src/extensions/template-loops.ts`, `src/core/pipeline/value-table.ts`    |
| 7    | remark parses the text; plugins recognise legal headers, references, lines | `src/plugins/remark/`                                                     |
| 8    | `remarkValues` replaces each marker with its value, by node type           | `src/plugins/remark/values.ts`                                            |
| 9    | `remark-stringify` writes Markdown; `remark-rehype` writes HTML            | `src/core/pipeline/markdown-options.ts`, `src/core/pipeline/html-body.ts` |

The result of the call is a `LegalMarkdownProcessorResult`: the Markdown, the metadata, the source map, the tree (`ast`), the warnings and the unresolved fields. Every output format is made from that result, so a run that asks for Markdown, HTML and PDF processes the document once.

## Capability Highlights

### Document Processing

- YAML front matter with calendar dates (`@today`), merged with the front matter of the imports; the main document wins
- Fields (`{{field}}`), helpers, `{{#if}}` and `{{#each}}` through Handlebars
- Optional clauses, legal headers (`l.`, `ll.`, up to nine levels), cross-references (`|key|`) and signature lines
- Field tracking that marks every printed value for review

### Output Generation

- Markdown, with the numbering of the headers written in the text
- HTML from the same tree, with a review variant (`--highlight`)
- PDF through a browser or WeasyPrint, and DOCX, both from that HTML
- Metadata exports (YAML or JSON)

### Safety

- Paths that a document names are confined to its directory and the configured roots
- No output may overwrite its input
- Values printed by a template are never read as Markdown syntax, a directive or another template

## Document Map

| Document                    | Focus                                                                     |
| --------------------------- | ------------------------------------------------------------------------- |
| `02_core_system.md`         | Modules, shared utilities, the options resolver                           |
| `03_processing_pipeline.md` | The nine steps one by one, and the result they produce                    |
| `string-transformations.md` | Steps 4 to 6: masking, clauses, the template and the value table          |
| `04_remark_integration.md`  | Steps 7 to 9: plugins, the values plugin, Markdown and HTML from the tree |
| `plugin-capabilities.md`    | The order of the plugins and the debug-time check of it                   |
| `05_field_tracking.md`      | Tracking spans and the field report                                       |
| `06_web_interface.md`       | The browser bundle and the playground                                     |
| `07_cli_system.md`          | The CLI, the interactive UI and the service layer                         |
| `08_extensions.md`          | What can be extended and how                                              |
| `09_type_system.md`         | Shared types and errors                                                   |
| `10_build_deployment.md`    | Build targets and packaging                                               |
| `11_testing_strategy.md`    | Test layers and the golden fixtures                                       |
| `12_performance.md`         | Where the time goes                                                       |
| `13_security.md`            | Path confinement, temporary files, limits                                 |
| `14_migration_strategy.md`  | What the 5.0 pipeline replaced                                            |
| `15_troubleshooting.md`     | Symptoms, exit codes and how to look inside a run                         |
