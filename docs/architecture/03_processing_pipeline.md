# Processing Pipeline

`processLegalMarkdown` (`src/extensions/remark/legal-markdown-processor.ts`) takes a document and its options and returns one result. This page follows a document through the nine steps, says what each step hands to the next, and what fails where. Steps 4 to 6 are detailed in `string-transformations.md`, steps 7 to 9 in `04_remark_integration.md`.

## Why This Shape

Text that a template or a regular expression has rewritten cannot be told apart from text the author wrote. In earlier versions a value that looked like a header or an `@import` was read as one. The pipeline avoids that with one rule: **nothing reads text that something else has produced.**

- the imports are resolved before any template runs, on the text of the files
- code and escapes are hidden before any step looks for syntax
- the template prints markers, not values; the values stay in a table of the call
- directives are recognised on the Markdown tree, by node type, and the values are put in the tree last

## The Nine Steps

### 1. Read the input and normalise line endings

`normalizeLineEndings` turns `\r\n` and `\r` into `\n`. The CLI reads the file or standard input; the library receives a string.

### 2. Parse the front matter

`parseYamlFrontMatter` (`src/core/parsers/yaml-parser.ts`) reads the YAML with `js-yaml` and a schema that knows calendar dates: an unquoted `2026-03-04` is a `CalendarDate`, a day with no time zone, and `@today` is the local day of whoever runs the tool. Size, depth and alias limits apply (see `13_security.md`). Invalid YAML, and a block that looks like front matter after blank lines or between padded fences, throws `YamlParsingError`, which the CLI reports with exit code 5.

### 3. Assemble the imports and the source map

`assembleDocument` (`src/core/imports/assemble-document.ts`) replaces each `@import` line with the text of its file, recursively, and returns an `AssembledDocument`:

- `content`: one text, without front matter
- `metadata`: the front matter of the main document
- `importedMetadata`: the front matter of each imported file, in order of appearance
- `sourceMap`: for each line of `content`, the file and the line it came from

Rules of the directive:

- `@import path`, `@import "path with spaces"` and `@import path#Section` are directives only on a line that holds nothing else. A line that starts like one but carries more text throws `TemplateError`. In a sentence, a list item, a quote, code or a comment, `@import` is plain text.
- every path goes through `resolveWithinRoots`; a path outside the document directory and the configured roots throws `ImportProcessingError`
- a circular import, a chain deeper than `MAX_IMPORT_DEPTH` (10), a missing file and a missing section throw `ImportProcessingError`, with the file and line of the directive
- an imported block is a block of its own: blank lines separate it from the text around it
- `--no-imports` leaves the directives as written; `--import-tracing` surrounds each block with HTML comments

The front matter of the imports is merged into the main one by `mergeSequentially` (`src/core/utils/frontmatter-merger.ts`): what is already there wins, the main document over its imports and an import over the ones after it, key by key for mappings. Fields that only the main document may set are dropped from imports. `--disable-frontmatter-merge` skips the merge.

The source map describes the assembled text. A step that adds or removes lines (clauses, templates) must look a line up before it does; `locateLine` turns an entry into `contract.md:12`. The error of any later step uses it, so a mistake in an imported file points to that file.

### 4. Mask code and escapes

`maskLiteralText` replaces every punctuation character inside a fence, an inline code span or a `\{{ }}` escape with a private character that is in neither the document nor its metadata. No later step sees a template, a clause or a directive there, and the Markdown parser still sees the same code in the same place. Lines are kept, so the source map stays valid.

### 5. Scan the optional clauses

`translateClauses` (`src/core/pipeline/optional-clauses.ts`) finds `[text]{condition}` and `[{{key}}text]` with a linear scan over a stack of brackets, with no regular expression over the whole text, and writes each as a block of the template. A `[` without pair in front of a clause is checked against the blocks of the text (`src/core/pipeline/unpaired-brackets.ts`): an error when it has cut the clause, a warning when it may have. A `]{condition}` that has no `[` left is checked in the same way.

### 6. One template pass

`applyStringTransformations` (`src/core/pipeline/string-transformations.ts`) runs Handlebars once over the assembled text (`renderTemplate` in `src/extensions/template-loops.ts`). Clauses and `{{#if}}` share one evaluator. Every printed value comes out as an opaque marker; the value is kept in a `ValueTable` that belongs to the call. The marks of a tracked branch are taken out of the text, with their offsets, so the Markdown is the same with and without field tracking. With `--no-mixins` only the clauses use the template engine, and every other `{{ }}` stays as written.

### 7. Parse with remark and run the plugins

`unified().use(remarkParse).use(legalMarkdownSyntax)` parses the text with GitHub Flavored Markdown plus the rules of this project (a run of ten or more underscores is a signature line, never emphasis). Then `remarkSpanBoundaries` puts the limits of the tracked branches in the tree, as data that no other plugin reads, and the plugins run in a fixed order:

1. `remarkLegalHeadersParser`: `l.` to `lllllllll.` lines become headings (levels 1 to 6) or paragraphs (7 to 9), marked with `data.legalHeader`
2. `remarkHeaderNumbers`: the numbering of every legal header, in `data.legalHeader.prefix`
3. `remarkSignatureLines`
4. `remarkCrossReferences`: `|key|` becomes the prefix of the header that defines it
5. `remarkHeaders`: writes the numbering before each title
6. the masked code and escapes come back (`literals.restoreTree`)
7. `remarkValues`

`--no-headers` leaves out 1, 2 and 5; `--no-references` leaves out 4.

### 8. Put the values in the tree

`remarkValues` (`src/plugins/remark/values.ts`) replaces each marker with its value, deciding by the type of the node the marker is in. In text the value is literal text; `{{{field}}}` is read as inline Markdown; in code and in a link destination it is the text alone. With field tracking it makes a second tree from the same reading, the one of the review variant, in `data.highlighted`.

### 9. Write the outputs

- Markdown: `stringifyMarkdown` (`remark-stringify` with the project's handlers) writes the tree
- HTML: `renderHtmlBody` (`src/core/pipeline/html-body.ts`) writes the same tree with `remark-rehype`. The tree is never written as Markdown and read again.
- PDF and DOCX start from that HTML

## The Result

`processLegalMarkdown` returns a `LegalMarkdownProcessorResult`:

| Field              | Content                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------- |
| `content`          | The processed Markdown                                                                                  |
| `metadata`         | The merged front matter, plus `_cross_references` when there are references                             |
| `sourceMap`        | Where each line of the assembled document comes from                                                    |
| `ast`              | The tree; HTML, PDF and DOCX are made from it                                                           |
| `warnings`         | Non-fatal problems: replaced options, doubtful clauses, plugin messages, one entry per unresolved field |
| `unresolvedFields` | Fields (`a.b`), helper calls (`upper a.b`) and references (`\|key\|`) that stay literal                 |
| `fieldReport`      | With field tracking: every field with its status                                                        |
| `exportedFiles`    | With `exportMetadata`: the files written                                                                |
| `stats`            | Time, plugins used, references found, fields tracked                                                    |

Two early returns skip steps 4 to 9: `yamlOnly` (`--yaml`) and the combination of `noHeaders`, `noReferences` and `noMixins`. Both return the assembled text.

An absent or `null` field stays literal and is reported as unresolved; an empty one prints nothing. With `--strict` the CLI exits with code 7 when `unresolvedFields` is not empty, after writing the outputs.

## Around the Pipeline

`buildProcessingContext` (`src/core/pipeline/context-builder.ts`) is not one of the nine steps. The formatted branch of `CliService` calls it before `processLegalMarkdown`: it parses the front matter, resolves the options with `resolveOptions` and returns a `ProcessingContext` (`rawContent`, `metadata`, `options`). `processLegalMarkdown` does not need it; the library and the Markdown-only branch of the CLI call `processLegalMarkdown` directly.

## Format Generation

`generateAllFormats` (`src/core/pipeline/format-generator.ts`) takes a result and writes the requested files. Before anything is written it asserts that no output is the input and that every planned path is writable. When HTML is requested together with PDF or DOCX, the HTML is rendered once and reused. Each format has a normal and a highlight variant. `renderHtmlContent` renders the HTML in memory, for `--html --stdout`.

## Errors

| Error                       | Raised by                            | Exit code |
| --------------------------- | ------------------------------------ | --------- |
| `YamlParsingError`          | step 2, also for an imported file    | 5         |
| `ImportProcessingError`     | step 3                               | 3         |
| `TemplateError`             | steps 3, 5 and 6, with file and line | 6         |
| `OutputCollisionError`      | `assertOutputsAreNotInput`           | 4         |
| `OutputWriteError`          | format generation, metadata export   | 4         |
| `UnresolvedFieldsError`     | the CLI, with `--strict`             | 7         |
| any other `ProcessingError` | wraps an unknown failure             | 1         |

The mapping is in `src/cli/exit-codes.ts`.
