# Type System

## Overview

The package is strict TypeScript, ESM only, compiled by `tsc` to `dist/` with type declarations. The types that cross a module boundary are exported from the package entry (`src/index.ts` re-exports `types`, `core`, `errors`, `constants`, `utils` and `extensions`), so a consumer sees the same types the pipeline uses.

## Branded Content Strings

`src/types/content-formats.ts` defines `MarkdownString`, `HtmlString` and `PlainTextString` as branded strings, with `asMarkdown`, `asHtml`, `asPlainText`, `toMarkdown`, `toHtml` and the guards `isMarkdown` and `isHtml`. `LegalMarkdownProcessorResult.content` is a `MarkdownString`, and a generator that receives HTML where Markdown is expected throws, so the two never mix silently. HTML is produced from the tree (`ast`), not from `content`.

## Options

| Type                            | Defined in                                          | Used for                                                       |
| ------------------------------- | --------------------------------------------------- | -------------------------------------------------------------- |
| `LegalMarkdownOptions`          | `src/types.ts`                                      | The options of the library: base path, flags, tracking, export |
| `ProcessingOptions`             | `src/types/pipeline.ts`                             | The options of a run: adds formats, CSS, title, output, PDF    |
| `LegalMarkdownProcessorOptions` | `src/extensions/remark/legal-markdown-processor.ts` | What `processLegalMarkdown` accepts                            |
| `CliOptions`                    | `src/cli/service.ts`                                | `ProcessingOptions` plus what only the CLI has                 |
| `LegalMdConfig`                 | `src/config/schema.ts`                              | The configuration: `paths`, `logging`, `processing`, `pdf`     |
| `ParsedCommands`                | `src/core/parsers/force-commands-parser.ts`         | The options a document may set in `force_commands`             |
| `OptionSources`                 | `src/core/options/resolve-options.ts`               | The input of `resolveOptions`: given, chosen, config, commands |

`resolveOptions` is generic over the options type, so the CLI keeps `CliOptions` through it and the library keeps its own.

## Pipeline Types

| Type                                                | Defined in                                          | Meaning                                                                         |
| --------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------- |
| `AssembledDocument`                                 | `src/core/imports/assemble-document.ts`             | The text, the metadata of the main document and the imports, and the source map |
| `SourceMap`, `LineOrigin`                           | the same                                            | Per line of the assembled text: file and 1-based line                           |
| `DocumentSource`                                    | `src/utils/path-confinement.ts`                     | A document: name, text, path, and the files it imports                          |
| `DocumentScope`                                     | the same                                            | Directory, roots and source: what a document may reach                          |
| `LiteralText`                                       | `src/core/pipeline/literal-text.ts`                 | The masked text and the functions that restore it                               |
| `ValueTable`, `ValueEntry`, `ValueSpan`             | `src/core/pipeline/value-table.ts`                  | The printed values and their tracking spans                                     |
| `ValueRules`                                        | `src/core/pipeline/render-value.ts`                 | How values are read (`bracketedAsPending`)                                      |
| `LegalMarkdownProcessorResult`                      | `src/extensions/remark/legal-markdown-processor.ts` | The result of a run, see `03_processing_pipeline.md`                            |
| `ProcessingContext`                                 | `src/types/pipeline.ts`                             | `content`, `rawContent`, `metadata`, `options`, `basePath`                      |
| `FormatGenerationOptions`, `FormatGenerationResult` | `src/core/pipeline/format-generator.ts`             | What to write, and what was written                                             |

`YamlValue` (`src/types.ts`) is the type of every value of the front matter. A date in it is a `CalendarDate` (`src/core/dates/calendar-date.ts`), not a `Date`.

## Tree Types

`src/plugins/remark/nodes.ts` adds to mdast:

- `LegalHeader`: `level`, `prefix`, `gap`; in `data.legalHeader` of a heading or paragraph
- `EscapedText`: a text node with `data.escapes`, the positions of escaped underscores
- `LiteralLink`: a link written as a bare URL
- `SignatureLine`, `TrackedSpan`, `SpanBoundary`, `TrackedHtml`: the nodes of signature lines and tracking spans

## Plugin Metadata Types

`src/plugins/remark/types.ts` defines `ProcessingPhase`, `PluginMetadata`, `PluginMetadataRegistry` and the validator's result types. They serve the debug-time order check (`plugin-capabilities.md`), not the run.

## Field Tracking Types

`FieldStatus` and `TrackedField` are in `src/core/tracking/field-state.ts`; `FieldTracker` is in `src/extensions/tracking/field-tracker.ts`. See `05_field_tracking.md`.

## Errors

All errors extend `LegalMarkdownError` (`src/errors/index.ts`), which has a `code` and an optional `context`.

| Class                   | `code`                    | Raised when                                          |
| ----------------------- | ------------------------- | ---------------------------------------------------- |
| `YamlParsingError`      | `YAML_PARSING_ERROR`      | The front matter is invalid or over a limit          |
| `ImportProcessingError` | `IMPORT_PROCESSING_ERROR` | An import is missing, circular, too deep or confined |
| `TemplateError`         | `TEMPLATE_ERROR`          | A template, a condition or a directive is wrong      |
| `ProcessingError`       | `PROCESSING_ERROR`        | An unknown failure of the run                        |
| `FileNotFoundError`     | `FILE_NOT_FOUND`          | The input does not exist                             |
| `InputReadError`        | `INPUT_READ_ERROR`        | A path is unreadable or outside the allowed roots    |
| `ConfigurationError`    | `USAGE_ERROR`             | A configuration is unreadable or has invalid values  |
| `UnsupportedInputError` | `UNSUPPORTED_INPUT`       | The input is a `.tex` or `.rst` file                 |
| `OutputCollisionError`  | `OUTPUT_COLLISION`        | An output would overwrite the input                  |
| `OutputWriteError`      | `OUTPUT_WRITE_ERROR`      | An output cannot be written                          |
| `MetadataExportError`   | `METADATA_EXPORT_ERROR`   | The metadata export cannot be written                |
| `UnresolvedFieldsError` | `UNRESOLVED_FIELDS`       | `--strict` and fields left unresolved                |
| `PdfDependencyError`    | `PIPELINE_ERROR`          | No PDF backend is available                          |
| `ValidationError`       | `VALIDATION_ERROR`        | An option or a value is invalid                      |

`src/cli/exit-codes.ts` maps these codes to exit codes (`03_processing_pipeline.md`, `07_cli_system.md`). `UsageError` (code `USAGE_ERROR`, exit 2) is defined there for invalid arguments.
